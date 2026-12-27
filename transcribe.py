"""Speech to timed words. Usage: transcribe.py audio.wav out.json language model, or transcribe.py get model to only download the model, or transcribe.py check"""
import json
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")
if sys.argv[1] == "get":  # the installer. The same files as below, but with a progress bar
    import huggingface_hub
    from faster_whisper.utils import _MODELS

    huggingface_hub.snapshot_download(_MODELS[sys.argv[2]], allow_patterns=["config.json", "preprocessor_config.json", "model.bin", "tokenizer.json", "vocabulary.*"])
    sys.exit()


def stuck(text, ratio=0):
    """The same sound over and over: the model is lost, not hearing words. Nepali letters are long in bytes, so the usual limit for the ratio (2.4) would throw good Nepali away"""
    w = text.split()
    return ratio > 4 or (len(w) > 7 and len(set(w)) < len(w) * 0.4)


def bare(pieces, words):
    """The pieces of voice, as (start, end), that have words on less than a third of them"""
    return [(a, b) for a, b in pieces if b - a > 0.6 and sum(max(0, min(b, w["e"]) - max(a, w["s"])) for w in words) < (b - a) / 3]


if sys.argv[1] == "check":
    assert stuck("आप पिजा " + "आप " * 60) and stuck("ha" * 400, 9) and not stuck("हाम्रो नयाँ class को लागि laptop चाहिन्छ कि phone भए पनि पुग्छ", 2.6) and not stuck("no no no")
    assert bare([(0, 11), (11.2, 22), (22.4, 22.8)], [{"s": 11.5, "e": 21}]) == [(0, 11)]
    sys.exit()
audio, out, language, model_name = sys.argv[1:5]

print("STATUS Loading the speech model (the first time, it downloads)", flush=True)
from faster_whisper import WhisperModel, decode_audio  # noqa: E402
from faster_whisper.vad import VadOptions, get_speech_timestamps  # noqa: E402

model = WhisperModel(model_name, device="cpu", compute_type="int8", cpu_threads=max(4, (os.cpu_count() or 8) // 2))
print("STATUS Listening", flush=True)
sound, rate = decode_audio(audio), 16000


def listen(part, start, lang, **more):
    """The words of one part of the sound, and the language"""
    found = []
    segments, info = model.transcribe(
        part,
        language=lang,
        word_timestamps=True,
        condition_on_previous_text=False,  # stops one mistake repeating through the whole clip
        temperature=[0],  # what stays unclear is heard again below, which is quicker than the usual retries
        **more,
    )
    for seg in segments:
        if not stuck(seg.text, seg.compression_ratio):
            found += [{"t": t, "s": round(start + w.start, 3), "e": round(start + w.end, 3)} for w in seg.words or [] if (t := w.word.replace("\ufffd", "").strip())]
        yield found, info.language, min(seg.end / max(info.duration, 0.1), 1)


words, spoken = [], None if language == "auto" else language
for words, spoken, done in listen(sound, 0, spoken, vad_filter=True):
    print(f"PROGRESS {done:.3f}", flush=True)
# A voice that got no words is heard again in shorter pieces, where the model gets lost less often
pieces = [(x["start"] / rate, x["end"] / rate) for x in get_speech_timestamps(sound, VadOptions(max_speech_duration_s=12, min_silence_duration_ms=250))]
again = bare(pieces, words)
for i, (a, b) in enumerate(again):
    print("STATUS Listening again where no words were found", flush=True)
    print(f"PROGRESS {i / len(again):.3f}", flush=True)
    for more in {}, {"no_repeat_ngram_size": 3}:  # the second one cannot get stuck, but it also spoils phrases that come twice
        found = []
        for found, _, _ in listen(sound[int(a * rate) : int(b * rate)], a, spoken, **more):
            pass
        if not bare([(a, b)], found):
            break
    if found:
        words = [w for w in words if not a <= (w["s"] + w["e"]) / 2 < b] + found
words.sort(key=lambda w: w["s"])
with open(out, "w", encoding="utf-8") as f:
    json.dump({"language": spoken, "words": words}, f, ensure_ascii=False)
