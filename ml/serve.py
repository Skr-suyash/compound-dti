"""Run the local adapter with an owner-created stop marker for graceful shutdown."""
import argparse
import os
from pathlib import Path
import threading
import time

import uvicorn


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8001)
    args = parser.parse_args()
    server = uvicorn.Server(uvicorn.Config(
        "ml.worker:app", host=args.host, port=args.port,
        timeout_graceful_shutdown=5,
    ))

    stop_file = Path(os.environ["LENS_STOP_FILE"]) if os.getenv("LENS_STOP_FILE") else None

    def control():
        while not server.should_exit:
            if stop_file.exists():
                server.should_exit = True
                break
            time.sleep(0.2)

    if stop_file:
        threading.Thread(target=control, daemon=True).start()
    try:
        server.run()
    finally:
        server.should_exit = True
        if stop_file:
            stop_file.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
