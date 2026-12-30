"""Reads a script aloud on this PC with a Piper voice.  speak.py job.json out.wav
job: {"voice": "ne", "slow": 1.0, "lines": ["...", ...]}.  Voices are public domain or CC0, so they may be used in paid work."""
import hashlib
import json
import os
import sys
import urllib.request
import wave

BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/b35e8d70c72a6e090b48d2886a80bce91d8a9593/"
VOICES = {  # path, sha256 of the voice and of its settings
    "ne": ("ne/ne_NP/chitwan/medium/ne_NP-chitwan-medium", "093c497b0cbe9385bb3af2f2cf3fbc400fe1e07803b2ab43e369c49991ba7e82", "809d4d4b8656e85d9cb3aa48c716f3459e2c585609a22918558f2367e627e7b3"),
    "woman": ("en/en_US/kristin/medium/en_US-kristin-medium", "5849957f929cbf720c258f8458692d6103fff2f0e3d3b19c8259474bb06a18d4", "5681426d4aead22195de70531eeeeddb46493cfaffc5764b2ea3db73428b651c"),
    "man": ("en/en_US/john/medium/en_US-john-medium", "789c6c875726e627ddee93d51d8727859abe9c091c3d141591f4b83c2072e988", "af60f177b6b550f3d7a302720c0fb89e7f94a82b5dca464775ef63b1c69ba09a"),
}
HOME = os.path.join(os.path.expanduser("~"), ".caption-panel")


def status(text):
    print("STATUS " + text, flush=True)


def fetch(name, ending, digest):
    file = os.path.join(HOME, os.path.basename(name) + ending)
    if not os.path.exists(file):
        os.makedirs(HOME, exist_ok=True)
        part = f"{file}.{os.getpid()}.part"
        urllib.request.urlretrieve(BASE + name + ending, part, lambda n, b, t: n % 200 == 0 and status(f"Downloading the voice, once ({min(100, n * b * 100 // max(t, 1))}%)"))
        with open(part, "rb") as f:
            good = hashlib.sha256(f.read()).hexdigest() == digest
        if not good:
            os.remove(part)
            raise SystemExit("The voice arrived damaged. Try again.")
        os.replace(part, file)
    return file


def main(job, out):
    job = json.load(open(job, encoding="utf8"))
    name, a, b = VOICES[job["voice"]]
    model, config = fetch(name, ".onnx", a), fetch(name, ".onnx.json", b)
    from piper_tts import PiperVoice, SynthesisConfig
    status("Starting the voice")
    voice = PiperVoice.load(model, config_path=config)
    how = SynthesisConfig(length_scale=job.get("slow", 1.0))
    rate = voice.config.sample_rate
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(bytes(2 * int(rate * 0.1)))
        for i, line in enumerate(job["lines"]):
            for part in voice.synthesize(line, how):
                w.writeframes(part.audio_int16_bytes)
            w.writeframes(bytes(2 * int(rate * 0.32)))  # a breath
            print(f"PROGRESS {(i + 1) / len(job['lines']):.3f}", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:3])
