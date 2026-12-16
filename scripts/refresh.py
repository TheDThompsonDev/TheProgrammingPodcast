"""Update the catalog, reuse captions and transcribe missing recordings locally."""
import hashlib
from importlib.util import find_spec
import os
from pathlib import Path
import subprocess
import sys
import venv

from sync import CONTENT, ROOT, read
from ratings import refresh_ratings

MODEL_URL = "https://huggingface.co/istupakov/parakeet-tdt-0.6b-v2-onnx/resolve/main/"
MODEL_HASHES = {
    "config.json": "7bca5613d27a6afbd685bc7fed04a216e75370c5e62db1d14dbd97bbdc8b29cd",
    "decoder_joint-model.onnx": "cbb52a07bd70ab5b67f8439d4b3cd8704b18467b4430bcacb5adabe154b8d191",
    "encoder-model.onnx": "3987bcd28175d829d12888a996a84e8f62a0e374d9ffd640662c1515adc679d3",
    "encoder-model.onnx.data": "4dab7362d4874d85965045b1e41b2d61dd2cc0fb25671a7f6b3dc47bf120cc41",
    "nemo128.onnx": "a9fde1486ebfcc08f328d75ad4610c67835fea58c73ba57e3209a6f6cf019e9f",
    "vocab.txt": "ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d",
}


def model_files():
    folder = Path(os.environ.get("PODCAST_MODEL", ROOT / ".models" / "parakeet"))
    folder.mkdir(exist_ok=True, parents=True)
    for name, expected in MODEL_HASHES.items():
        dest = folder / name
        path = dest if dest.exists() else dest.with_suffix(".part")
        if path != dest:
            print(f"Downloading {name}", flush=True)
            subprocess.run(["curl", "-fsSL", "--proto", "=https", "--max-time", "900",
                            "--retry", "2", MODEL_URL + name, "-o", path], check=True)
        with path.open("rb") as binary:
            if hashlib.file_digest(binary, "sha256").hexdigest() != expected:
                raise ValueError(f"Unexpected model file hash for {path}")
        if path != dest:
            path.replace(dest)
    return folder


def pending():
    return [str(e["number"]) for e in read(CONTENT / "catalog.json")
            if not (CONTENT / "transcripts" / f"{e['number']}.json").exists()]


def transcription_python():
    if all(find_spec(name) for name in ("youtube_transcript_api", "onnx_asr", "onnxruntime", "numpy")):
        return sys.executable
    # Keep the fallback dependencies isolated from the system's Python installation.
    folder = ROOT / ".venv"
    executable = folder / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not executable.exists():
        venv.create(folder, with_pip=True)
    requirements = ROOT / "scripts/requirements.txt"
    marker = folder / ".podcast-requirements"
    if not marker.exists() or marker.read_bytes() != requirements.read_bytes():
        subprocess.run([executable, "-m", "pip", "install", "-r", requirements], check=True)
        marker.write_bytes(requirements.read_bytes())
    return executable


def main():
    python = [sys.executable, "-X", "utf8"]
    subprocess.run([*python, ROOT / "scripts/sync.py"], check=True)
    refresh_ratings()
    if not pending():
        print("All transcripts present")
        return
    python[0] = transcription_python()
    subprocess.run([*python, ROOT / "scripts/captions.py", *pending()], check=False)
    if missing := pending():
        print("Using the podcast audio for", ", ".join(missing), flush=True)
        options = ["--cuda"] if os.environ.get("PODCAST_CUDA") == "1" else ["--batch", "2"]
        subprocess.run([*python, ROOT / "scripts/transcribe.py", "--model", model_files(),
                        *options, *missing], check=True)


if __name__ == "__main__":
    main()
