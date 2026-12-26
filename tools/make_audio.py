#!/usr/bin/env python3
"""Record every viewpoint's text (先找這個 + short) as an AAC file.

Voice: Kokoro v1.1-zh (Apache-2.0) run locally with sherpa-onnx; only the
public guide text is used. Writes audio/<slug>-<n>-<hash>.m4a and
tools/audio.json, which curate.py attaches to data.json.

Usage: python3 tools/make_audio.py MODEL_DIR SPEAKER_ID [slug/n ...]
"""
import hashlib, json, os, re, subprocess, sys, tempfile
from pathlib import Path
import opencc, sherpa_onnx, soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
# Characters the engine reads with the wrong reading in this text.
FIX = {"杓": "勺"}


def tts_for(d):
    d = d.rstrip("/") + "/"
    cfg = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=d + "model.onnx", voices=d + "voices.bin", tokens=d + "tokens.txt", data_dir=d + "espeak-ng-data",
        dict_dir=d + "dict", lexicon=d + "lexicon-us-en.txt," + d + "lexicon-zh.txt"), num_threads=os.cpu_count() or 4),
        rule_fsts=d + "phone-zh.fst," + d + "date-zh.fst," + d + "number-zh.fst", max_num_sentences=1)
    return sherpa_onnx.OfflineTts(cfg)


def main():
    model, sid, only = sys.argv[1], int(sys.argv[2]), set(sys.argv[3:])
    tmp = Path(tempfile.mkdtemp())
    subprocess.run(["node", str(ROOT / "tools/audio_text.js"), str(tmp / "texts.json")], check=True)
    texts = json.loads((tmp / "texts.json").read_text(encoding="utf-8"))
    cc = opencc.OpenCC("t2s")  # the engine's lexicon is in simplified characters
    tts = tts_for(model)
    out_json = ROOT / "tools/audio.json"
    audio = json.loads(out_json.read_text(encoding="utf-8")) if out_json.exists() else {}
    (ROOT / "audio").mkdir(exist_ok=True)
    for key, v in texts.items():
        if only and key not in only:
            continue
        t = v["text"]
        for a, b in FIX.items():
            t = t.replace(a, b)
        t = cc.convert(t)
        g = tts.generate(t, sid=sid, speed=1.0)
        wav = tmp / "x.wav"
        sf.write(wav, g.samples, g.sample_rate)
        h = hashlib.sha256((str(sid) + t).encode("utf-8")).hexdigest()[:6]
        name = f"audio/{key.replace('/', '-')}-{h}.m4a"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-ac", "1", "-c:a", "aac", "-b:a", "32k",
                        "-movflags", "+faststart", str(ROOT / name)], check=True)
        old = audio.get(key, {}).get("src")
        if old and old != name and (ROOT / old).exists():
            (ROOT / old).unlink()
        audio[key] = {"src": name, "dur": round(len(g.samples) / g.sample_rate, 1), "text": v["h"], "voice": sid}
        print(key, audio[key]["dur"], "s", flush=True)
    out_json.write_text(json.dumps(audio, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
