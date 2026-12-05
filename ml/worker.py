"""Local inference adapter for the pinned, externally supplied multimodal checkpoints.

Architecture and preprocessing compatibility: ml/UPSTREAM.md. No model weights are
embedded in this module. This service binds to loopback and requires a shared token.
"""
from __future__ import annotations

import asyncio
import os
import secrets
import shutil
import subprocess
import tempfile
import time
import logging
from pathlib import Path

import numpy as np
import torch
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field
from torch import nn

ROOT = Path(os.getenv("LENS_MODEL_DIR", ".local/lens-models")).resolve()
CACHE = Path(os.getenv("LENS_CACHE_DIR", ".local/lens-cache")).resolve()
CACHE.mkdir(parents=True, exist_ok=True)
app = FastAPI(title="Compound Lens local model adapter", docs_url=None, redoc_url=None)
guard = asyncio.Lock()
runtime: dict = {}
torch.set_num_threads(min(8, os.cpu_count() or 4))


def authorize(token: str | None):
    expected = os.getenv("LENS_WORKER_TOKEN", "")
    if not expected or not token or not secrets.compare_digest(expected, token):
        raise HTTPException(401, "Worker authentication required.")


class Projector(nn.Module):
    def __init__(self, width: int):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(width, 256), nn.LayerNorm(256), nn.GELU(), nn.Dropout(0.3))

    def forward(self, value):
        return self.net(value.mean(1) if value.ndim == 3 else value)


class Gate(nn.Module):
    def __init__(self):
        super().__init__()
        self.attn = nn.Linear(768, 3)
        self.last_weights = None

    def forward(self, parts):
        self.last_weights = self.attn(torch.cat(parts, -1)).softmax(-1)
        return (torch.stack(parts, 1) * self.last_weights.unsqueeze(-1)).sum(1)


class CheckpointNetwork(nn.Module):
    def __init__(self):
        super().__init__()
        self.visual_proj = Projector(1280)
        self.audio_proj = Projector(2048)
        self.text_proj = Projector(768)
        self.fusion = Gate()
        self.classifier = nn.Sequential(nn.Linear(256, 128), nn.GELU(), nn.Dropout(0.3), nn.Linear(128, 2))

    def forward(self, visual, audio, text):
        return self.classifier(self.fusion([self.visual_proj(visual), self.audio_proj(audio), self.text_proj(text)]))


def checkpoint(version: str, fold: int = 1):
    key = f"{version}-{fold}"
    if key not in runtime:
        folder = "model2_checkpoints" if version == "no_yt" else "model1_checkpoints"
        filename = ROOT / folder / f"BEST_fold{fold}.pt"
        data = torch.load(filename, map_location="cpu", weights_only=True)
        model = CheckpointNetwork()
        model.load_state_dict(data["model"], strict=True)
        model.eval()
        runtime[key] = model
    return runtime[key]


def feature_models():
    if "visual" not in runtime:
        import torchvision.models as vision
        from torchvision import transforms
        from transformers import DistilBertModel, DistilBertTokenizer

        visual = vision.efficientnet_b0(weights=vision.EfficientNet_B0_Weights.DEFAULT)
        visual.classifier = nn.Identity()
        transform = transforms.Compose([transforms.ToPILImage(), transforms.Resize((224, 224)), transforms.ToTensor(), transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
        bert_id = "distilbert/distilbert-base-uncased"
        tokenizer = DistilBertTokenizer.from_pretrained(bert_id)
        bert = DistilBertModel.from_pretrained(bert_id).eval()
        runtime.update(visual=visual.eval(), transform=transform, tokenizer=tokenizer, bert=bert)


def infer(filename: Path, version: str):
    import cv2
    import imageio_ffmpeg
    import librosa
    import whisper

    started = time.monotonic()
    feature_models()
    capture = cv2.VideoCapture(str(filename))
    count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = float(capture.get(cv2.CAP_PROP_FPS))
    duration = count / fps if fps > 0 else 0
    if count <= 0 or duration < 1 or duration > 180:
        capture.release()
        raise ValueError("Upload a readable video between 1 and 180 seconds.")
    frames = []
    for index in np.linspace(0, count - 1, min(16, count)).astype(int):
        capture.set(cv2.CAP_PROP_POS_FRAMES, int(index))
        ok, frame = capture.read()
        if ok:
            frames.append(runtime["transform"](cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)))
    capture.release()
    if not frames:
        raise ValueError("No video frames could be decoded.")
    with torch.inference_mode():
        visual_sequence = runtime["visual"](torch.stack(frames))
        visual = visual_sequence.mean(0, keepdim=True)
    visual_time = time.monotonic()
    warnings = []
    audio_path = filename.with_suffix(".wav")
    result = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-y", "-i", str(filename), "-t", "180", "-vn", "-ac", "1", "-ar", "22050", str(audio_path)], capture_output=True, timeout=90)
    if result.returncode == 0 and audio_path.exists():
        samples, sr = librosa.load(str(audio_path), sr=22050, mono=True)
        mel = librosa.power_to_db(librosa.feature.melspectrogram(y=samples, sr=sr, n_mels=128), ref=np.max).T
        padded = np.zeros((300, 128), dtype=np.float32)
        padded[: min(len(mel), 300)] = mel[:300]
        audio = torch.from_numpy(padded.reshape(1, -1)[:, :2048].copy())
    else:
        audio = torch.zeros((1, 2048))
        warnings.append("No readable audio track; the audio input is missing.")
    audio_time = time.monotonic()
    transcript = ""
    segments = []
    if result.returncode == 0 and audio_path.exists():
        if "whisper" not in runtime:
            runtime["whisper"] = whisper.load_model("tiny", device="cpu", download_root=str(CACHE / "whisper"))
        # Pass decoded 16 kHz samples: Whisper's filename loader otherwise requires
        # an unrelated system ffmpeg executable in PATH.
        speech_samples = librosa.resample(samples, orig_sr=sr, target_sr=16000)
        speech = runtime["whisper"].transcribe(speech_samples, language="en", fp16=False, verbose=False)
        transcript = speech.get("text", "").strip()
        segments = [{"id": i, "text": s["text"].strip(), "start": float(s["start"]), "end": float(s["end"])} for i, s in enumerate(speech.get("segments", [])) if s["text"].strip()]
    if not transcript:
        warnings.append("No reliable speech transcript. Visual entertainment needs additional context.")
    encoded = runtime["tokenizer"]([transcript or "no speech detected"], padding="max_length", truncation=True, max_length=128, return_tensors="pt")
    with torch.inference_mode():
        text = runtime["bert"](**encoded).last_hidden_state[:, 0, :]
    text_time = time.monotonic()
    predictions, gates = [], []
    for fold in [1, 2, 3]:
        network = checkpoint(version, fold)
        with torch.inference_mode():
            probability = network(visual, audio, text).softmax(-1)[0, 1].item()
        predictions.append(probability)
        gates.append(network.fusion.last_weights[0].tolist())
    with torch.inference_mode():
        network = checkpoint(version, 1)
        frame_scores = network(visual_sequence, audio.repeat(len(frames), 1), text.repeat(len(frames), 1)).softmax(-1)[:, 1].tolist()
    warnings.append("Experimental upstream checkpoint; its score is not a calibrated probability of harm or addiction.")
    return {"probability": float(np.mean(predictions)), "folds": predictions, "modalityWeights": np.mean(gates, axis=0).tolist(), "frameScores": frame_scores,
            "modelVersion": version, "checkpoint": "Normalcable/Brainrot-Classifier-Fullstack@2bd00529e2a8", "transcript": transcript, "segments": segments,
            "warnings": warnings, "duration": duration, "frames": len(frames),
            "timings": {"visual": visual_time-started, "audio": audio_time-visual_time, "transcription": text_time-audio_time, "fusion": time.monotonic()-text_time, "total": time.monotonic()-started}}


@app.get("/health")
async def health(x_lens_token: str | None = Header(default=None)):
    authorize(x_lens_token)
    return {"status": "ok", "checkpoints": all((ROOT / folder / f"BEST_fold{fold}.pt").exists() for folder in ["model1_checkpoints", "model2_checkpoints"] for fold in [1, 2, 3]), "loaded": list(runtime.keys())}


@app.post("/inspect-checkpoints")
async def inspect(x_lens_token: str | None = Header(default=None)):
    authorize(x_lens_token)
    async with guard:
        for version in ["default", "no_yt"]:
            for fold in [1, 2, 3]:
                await asyncio.to_thread(checkpoint, version, fold)
    return {"status": "ok", "loadedFolds": 6, "restrictedLoader": True}


class CaptionRequest(BaseModel):
    videoId: str = Field(pattern=r"^[A-Za-z0-9_-]{11}$")


@app.post("/captions")
async def captions(data: CaptionRequest, x_lens_token: str | None = Header(default=None)):
    authorize(x_lens_token)
    def fetch():
        from youtube_transcript_api import YouTubeTranscriptApi
        transcript = YouTubeTranscriptApi().fetch(data.videoId, languages=["en"])
        return {"segments": [{"id": i, "text": s.text, "start": s.start, "end": s.start+s.duration} for i, s in enumerate(transcript)], "generated": transcript.is_generated}
    try:
        return await asyncio.to_thread(fetch)
    except Exception:
        raise HTTPException(422, "English captions could not be fetched. Paste a transcript or upload a video instead.")


@app.post("/predict")
async def predict(video: UploadFile = File(...), version: str = "default", x_lens_token: str | None = Header(default=None)):
    authorize(x_lens_token)
    if version not in {"default", "no_yt"}:
        raise HTTPException(400, "Unknown model version.")
    folder = Path(tempfile.mkdtemp(prefix="clip-", dir=CACHE))
    filename = folder / "video.mp4"
    try:
        total = 0
        with filename.open("wb") as stream:
            while data := await video.read(1024*1024):
                total += len(data)
                if total > 50*1024*1024:
                    raise HTTPException(413, "Videos must be under 50 MB.")
                stream.write(data)
        async with guard:
            return await asyncio.to_thread(infer, filename, version)
    except HTTPException:
        raise
    except Exception as error:
        logging.exception("Local video inference failed")
        raise HTTPException(422, f"Video analysis failed: {type(error).__name__}. Check the local worker logs and model assets.")
    finally:
        await video.close()
        resolved = folder.resolve()
        if resolved.is_relative_to(CACHE) and resolved.name.startswith("clip-"):
            shutil.rmtree(resolved)
