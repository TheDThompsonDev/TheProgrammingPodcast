"""Optional local transcription for episodes without public captions."""
import argparse
import os
import sys
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import tempfile
import time
import numpy as np
import onnxruntime as ort
import onnx_asr

ROOT = Path(__file__).resolve().parents[1] / "content"


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


def audio(entry):
    ep = read(ROOT / "episodes" / f"{entry['number']}.json")
    with tempfile.TemporaryDirectory() as tmp:
        source = Path(tmp) / "episode.mp3"
        download = ["curl", "-fsSL", "--proto", "=https", ep["audio"], "-o", source]
        # Retry slow CDN connections once with a fresh redirect and a longer timeout.
        result = subprocess.run([*download, "--speed-limit", "160000", "--speed-time", "20",
                                 "--max-time", "300"])
        if result.returncode:
            subprocess.run([*download, "--max-time", "900", "--retry", "1"], check=True)
        raw = subprocess.check_output(["ffmpeg", "-loglevel", "error", "-i", source,
                "-ac", "1", "-ar", "16000", "-f", "s16le", "-"])
    samples = np.frombuffer(raw, dtype="<i2")
    if abs(len(samples)/16000 - ep["seconds"]) > max(60, ep["seconds"] * .05):
        raise ValueError("Audio duration differs from podcast feed")
    return samples


def transcribe(model, entry, samples, batch):
    # Cut at the quietest 200ms in a window, with no discarded or repeated audio.
    segments, starts, windows = [], [], []
    start = 0
    while start < len(samples):
        end = start + 30 * 16000
        if end + 16000 < len(samples):
            lower = end - 7 * 16000
            quiet = np.abs(samples[lower:end].astype("f").reshape(-1,3200)).mean(axis=1)
            end = lower + int(quiet.argmin()) * 3200 + 1600
        else:
            end = len(samples)
        starts.append(round(start / 16000, 1))
        windows.append(samples[start:end].astype("f") / 32768)
        start = end
        if len(windows) == batch or start >= len(samples):
            texts = model.recognize(windows, sample_rate=16000)
            segments.extend([s, t.strip()] for s, t in zip(starts, texts, strict=True) if t.strip())
            starts, windows = [], []
            if len(segments) % 20 == 0:
                print(entry["number"], f"{start/len(samples):.0%} transcribed", flush=True)
    if not segments:
        raise ValueError("Empty output")
    dest = ROOT / "transcripts" / f"{entry['number']}.json"
    dest.parent.mkdir(exist_ok=True)
    tmp = dest.with_suffix(".tmp")
    tmp.write_text(json.dumps({"video": entry["id"], "generated": True, "source": "audio",
                              "end": round(len(samples)/16000), "segments": segments},
                             ensure_ascii=False) + "\n", encoding="utf8")
    tmp.replace(dest)
    print(entry["number"],len(segments), "segments",segments[0][1][:86],flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--batch", default=1, type=int)
    parser.add_argument("--cuda", action="store_true")
    parser.add_argument("numbers", nargs="*", type=int)
    args = parser.parse_args()
    pending = [e for e in read(ROOT / "catalog.json") if
               (not args.numbers or e["number"] in args.numbers)
               and not (ROOT / "transcripts" / f"{e['number']}.json").exists()]
    if not pending:
        raise SystemExit()
    if args.cuda:
        for folder in Path(sys.prefix, "Lib/site-packages/nvidia").glob("*/bin"):
            os.environ["PATH"] = str(folder) + os.pathsep + os.environ["PATH"]
        ort.preload_dlls(directory="")
    with ThreadPoolExecutor(max_workers=1) as pool:
        future = pool.submit(audio, pending[0])
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.log_severity_level = 3
        model = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v2", path=args.model,
                    sess_options=options, providers=[("CUDAExecutionProvider", {"cudnn_conv_algo_search": "HEURISTIC", "arena_extend_strategy": "kSameAsRequested"})] if args.cuda else ["CPUExecutionProvider"])
        print("Loaded", flush=True)
        failed = []
        for i, row in enumerate(pending):
            current = future
            if i+1 < len(pending):
                future = pool.submit(audio, pending[i+1])
            start = time.time()
            try:
                transcribe(model, row, current.result(), args.batch)
            except Exception as exc:
                print("Failed",row["number"],repr(exc)[:350], flush=True)
                failed.append(row["number"])
                if len(failed) >= 3:
                    raise
            print(round(time.time()-start,1),"seconds",flush=True)
        if failed:
            raise SystemExit(f"Check episodes {failed}")
