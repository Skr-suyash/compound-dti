# Upstream model research and provenance

The video adapter targets the checkpoint architecture published by [Normalcable/Brainrot-Classifier-Fullstack](https://github.com/Normalcable/Brainrot-Classifier-Fullstack), pinned to commit `2bd00529e2a8fc5322b0f0a85deda329c0c1723b`.

The repository contains actual 13,060,203-byte fold checkpoints at its root: `model1_checkpoints/BEST_fold{1,2,3}.pt` and `model2_checkpoints/BEST_fold{1,2,3}.pt`. Similarly named files in its nested API folder are Git LFS pointers, not the weights. Compound downloads the root weights to ignored local storage, records SHA-256 digests, and loads them with PyTorch's restricted `weights_only=True` loader.

The source describes EfficientNet-B0 visual features, flattened mel-spectrogram audio features, DistilBERT transcript features, learned modality projectors, an attention gate, and a binary classification head. This is a reusable prototype checkpoint, not evidence of universal or clinically meaningful brainrot detection. Its transcript encoder uses only the first 128 tokens. Frame-conditioned scores share global audio and transcript features; they are not independent timestamp-level explanations. Attention weights are fusion gates, not causal explanations.

The root repository has no declared GitHub license. A nested Hugging Face README says `license: mit`, and the frontend has an MIT license, but the scope of checkpoint permissions is not explicit. We keep downloaded weights outside the committed app and preserve source attribution; confirm upstream terms before redistributing the weights or shipping them commercially.

Other candidates inspected:

- [DeepRot](https://github.com/loulyp/DeepRot): EfficientNetB0 plus GRU training notebook. Its README reports 98% on its own evaluation. No ready checkpoint was present in the inspected tree; that number does not establish performance on Compound content.
- [text-brainrot-classifier-models](https://github.com/zjefersound/text-brainrot-classifier-models): BERT/BERTweet training scripts; no committed pretrained weights in the inspected tree.
- [brainrot-classifier-prototype](https://github.com/prasanshhha/brainrot-classifier-prototype): Gemini prompting and heuristic signals, rather than a standalone trained checkpoint.
- [TruthLens](https://github.com/pt2710/TruthLens): related multimodal analysis and human-review architecture; a larger beta application rather than a small checkpoint to drop into Compound.
- [fugue-labs/brainrot-detection](https://github.com/fugue-labs/brainrot-detection): an LLM-driven parental filter whose policy differs from Compound's approach to entertainment.

Compound's transcript reviewer defaults to [Gemini](https://ai.google.dev/gemini-api/docs) with `gemini-3.5-flash-lite` and [Tavily](https://docs.tavily.com/documentation/api-reference/endpoint/search) for fact-check searches. [Ollama](https://github.com/ollama/ollama) with `llama3.1:8b` remains an explicitly configured offline alternative. The community classifier still uses local `nomic-embed-text` embeddings and a fitted logistic head. Runtime source licenses and model-weight licenses are separate; no base-model weights are committed here.
