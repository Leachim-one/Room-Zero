"""
Non-blocking Igbo Speech Worker (TTS + ASR) communicating via JSON lines on stdin/stdout.
- TTS: Shinzmann/soro-tts-ibo (VitsModel trained on Google WAXAL ibo_tts)
- ASR: theelvace/whisper-small-igbo-25k (3-stage KV-cache INT8 ONNX with <|yo|> token 50325)
All warnings and HF download logs are routed to stderr so stdout carries strictly JSON lines.
"""

import json
import math
import os
import sys
import traceback
import unicodedata
import wave

os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

import warnings
warnings.filterwarnings("ignore")

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

TTS_MODEL_ID = os.environ.get("IGBO_TTS_MODEL", "Shinzmann/soro-tts-ibo")
ASR_MODEL_ID = os.environ.get("IGBO_ASR_MODEL", "theelvace/whisper-small-igbo-25k")

_tts_model = None
_tts_tokenizer = None
_asr_processor = None
_asr_enc = None
_asr_cross = None
_asr_dec = None


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def ensure_tts():
    global _tts_model, _tts_tokenizer
    if _tts_model is not None and _tts_tokenizer is not None:
        return _tts_model, _tts_tokenizer
    import torch
    from transformers import AutoTokenizer, VitsModel

    sys.stderr.write(f"[igboSpeechWorker] Loading TTS model: {TTS_MODEL_ID}\n")
    sys.stderr.flush()
    _tts_tokenizer = AutoTokenizer.from_pretrained(TTS_MODEL_ID)
    _tts_model = VitsModel.from_pretrained(TTS_MODEL_ID).eval()
    # Keep torch deterministic & thread-bounded so Node server remains snappy
    try:
        torch.set_num_threads(min(4, max(1, os.cpu_count() or 2)))
    except Exception:
        pass
    return _tts_model, _tts_tokenizer


def ensure_asr():
    global _asr_processor, _asr_enc, _asr_cross, _asr_dec
    if all(x is not None for x in (_asr_processor, _asr_enc, _asr_cross, _asr_dec)):
        return _asr_processor, _asr_enc, _asr_cross, _asr_dec
    import onnxruntime as ort
    from huggingface_hub import hf_hub_download
    from transformers import WhisperProcessor

    sys.stderr.write(f"[igboSpeechWorker] Loading ASR INT8 ONNX model: {ASR_MODEL_ID}\n")
    sys.stderr.flush()
    _asr_processor = WhisperProcessor.from_pretrained("openai/whisper-small")
    enc_path = hf_hub_download(ASR_MODEL_ID, "onnx/whisper_encoder_int8.onnx")
    cross_path = hf_hub_download(ASR_MODEL_ID, "onnx/whisper_cross_attn_init_int8.onnx")
    dec_path = hf_hub_download(ASR_MODEL_ID, "onnx/whisper_decoder_kvcache_int8.onnx")

    sess_opts = ort.SessionOptions()
    sess_opts.intra_op_num_threads = min(4, max(1, os.cpu_count() or 2))
    providers = ["CPUExecutionProvider"]
    _asr_enc = ort.InferenceSession(enc_path, sess_options=sess_opts, providers=providers)
    _asr_cross = ort.InferenceSession(cross_path, sess_options=sess_opts, providers=providers)
    _asr_dec = ort.InferenceSession(dec_path, sess_options=sess_opts, providers=providers)
    return _asr_processor, _asr_enc, _asr_cross, _asr_dec


def normalize_igbo_for_tts(text: str) -> str:
    # Preserve every sub-dot and tone mark using NFC Unicode!
    clean = unicodedata.normalize("NFC", str(text or "").strip())
    # Normalize curly quotes / smart apostrophes
    clean = clean.replace("\u2018", "'").replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    # Collapse whitespace
    clean = " ".join(clean.split())
    return clean


def save_wav_pcm16(path: str, waveform_1d, sample_rate: int = 16000):
    import numpy as np

    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    arr = np.asarray(waveform_1d, dtype=np.float32).flatten()
    if arr.size == 0:
        raise ValueError("Generated waveform is empty")
    peak = float(np.max(np.abs(arr)))
    if peak > 1.0:
        arr = arr / peak * 0.96
    elif peak > 0.01 and peak < 0.25:
        # Mild normalization for soft VITS utterances
        arr = np.clip(arr * (0.7 / peak), -0.98, 0.98)
    pcm = (np.clip(arr, -1.0, 1.0) * 32767.0).astype("<i2")
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(sample_rate))
        wf.writeframes(pcm.tobytes())
    return round(float(arr.size) / float(sample_rate), 3)


def handle_tts(req: dict) -> dict:
    import torch

    text = normalize_igbo_for_tts(req.get("text", ""))
    output_path = req.get("outputPath", "")
    if not text or not output_path:
        return {"ok": False, "error": "text and outputPath are required"}

    model, tokenizer = ensure_tts()
    # Add short trailing pause punctuation if none so VITS doesn't rush final vowel
    tts_input = text if text[-1] in ".?!," else f"{text}."
    inputs = tokenizer(tts_input, return_tensors="pt")
    with torch.no_grad():
        output = model(**inputs).waveform
    wav = output[0].cpu().numpy()
    sr = int(getattr(model.config, "sampling_rate", 16000) or 16000)
    duration_sec = save_wav_pcm16(output_path, wav, sample_rate=sr)
    return {
        "ok": True,
        "outputPath": output_path,
        "sampleRate": sr,
        "durationSec": duration_sec,
        "model": TTS_MODEL_ID,
    }


def read_wav_float32(path: str):
    import numpy as np

    with wave.open(path, "rb") as wf:
        channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        sr = wf.getframerate()
        nframes = wf.getnframes()
        raw = wf.readframes(nframes)

    if sampwidth != 2:
        raise ValueError(f"Expected 16-bit PCM WAV, got sampwidth={sampwidth}")
    samples = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if channels > 1:
        samples = samples.reshape(-1, channels).mean(axis=1)
    if sr != 16000 and samples.size > 0:
        # Linear resample fallback if caller didn't convert via ffmpeg
        target_len = max(1, int(round(samples.size * (16000.0 / sr))))
        x_old = np.linspace(0.0, 1.0, num=samples.size, endpoint=False)
        x_new = np.linspace(0.0, 1.0, num=target_len, endpoint=False)
        samples = np.interp(x_new, x_old, samples).astype(np.float32)
        sr = 16000
    return samples, sr


def handle_asr(req: dict) -> dict:
    import numpy as np

    wav_path = req.get("wavPath", "")
    if not wav_path or not os.path.exists(wav_path):
        return {"ok": False, "error": "wavPath missing or does not exist"}

    audio, sr = read_wav_float32(wav_path)
    duration_sec = round(float(audio.size) / float(sr), 2) if sr else 0.0
    if audio.size < int(sr * 0.2):
        return {
            "ok": True,
            "transcript": "",
            "silent": True,
            "durationSec": duration_sec,
            "rms": 0.0,
            "model": ASR_MODEL_ID,
        }

    rms = float(math.sqrt(float(np.mean(np.square(audio)))))
    if rms < 0.004:
        return {
            "ok": True,
            "transcript": "",
            "silent": True,
            "durationSec": duration_sec,
            "rms": round(rms, 5),
            "model": ASR_MODEL_ID,
        }

    processor, enc, cross, dec = ensure_asr()
    feats = processor.feature_extractor(
        audio, sampling_rate=16000, return_tensors="np", padding=True
    ).input_features[0]
    if feats.shape[-1] < 3000:
        feats = np.pad(feats, ((0, 0), (0, 3000 - feats.shape[-1])))
    else:
        feats = feats[:, :3000]
    feats = feats[np.newaxis, :, :].astype(np.float32)

    enc_out = enc.run(None, {"input_features": feats})[0]
    cross_out = cross.run(None, {"encoder_hidden_states": enc_out})

    num_layers, num_heads, head_dim = 12, 12, 64
    cross_k = [cross_out[i * 2] for i in range(num_layers)]
    cross_v = [cross_out[i * 2 + 1] for i in range(num_layers)]
    self_k = [np.zeros((1, num_heads, 0, head_dim), dtype=np.float32) for _ in range(num_layers)]
    self_v = [np.zeros((1, num_heads, 0, head_dim), dtype=np.float32) for _ in range(num_layers)]

    def step(tok_id: int):
        feeds = {"input_ids": np.array([[tok_id]], dtype=np.int64)}
        for i in range(num_layers):
            feeds[f"past_self_k_{i}"] = self_k[i]
            feeds[f"past_self_v_{i}"] = self_v[i]
            feeds[f"past_cross_k_{i}"] = cross_k[i]
            feeds[f"past_cross_v_{i}"] = cross_v[i]
        out = dec.run(None, feeds)
        for i in range(num_layers):
            b = 1 + i * 2
            self_k[i] = out[b]
            self_v[i] = out[b + 1]
        return out[0]

    # <|startoftranscript|>, <|yo|> (Igbo proxy in whisper-small-igbo-25k), <|transcribe|>, <|notimestamps|>
    prefix = [50258, 50325, 50359, 50363]
    eos = int(processor.tokenizer.eos_token_id)
    logits = None
    for ptok in prefix:
        logits = step(ptok)

    generated = []
    max_tokens = int(req.get("maxTokens", 64) or 64)
    for _ in range(max_tokens):
        nxt = int(np.argmax(logits[0, -1, :]))
        if nxt == eos:
            break
        generated.append(nxt)
        # Repetition guard for noisy/unclear live-mic audio
        if len(generated) >= 8 and len(set(generated[-6:])) <= 2:
            break
        logits = step(nxt)

    transcript = processor.tokenizer.decode(generated, skip_special_tokens=True).strip()
    transcript = unicodedata.normalize("NFC", transcript)
    return {
        "ok": True,
        "transcript": transcript,
        "silent": False,
        "durationSec": duration_sec,
        "rms": round(rms, 5),
        "model": ASR_MODEL_ID,
    }


def main():
    emit({"ready": True, "ttsModel": TTS_MODEL_ID, "asrModel": ASR_MODEL_ID})
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            op = req.get("op")
            if op == "health":
                res = {"ok": True, "ttsModel": TTS_MODEL_ID, "asrModel": ASR_MODEL_ID}
            elif op == "warmup_tts":
                ensure_tts()
                res = {"ok": True, "warmed": "tts"}
            elif op == "tts":
                res = handle_tts(req)
            elif op == "asr":
                res = handle_asr(req)
            else:
                res = {"ok": False, "error": f"Unknown op: {op}"}
            emit({"id": req_id, **res})
        except Exception as exc:
            emit({
                "id": req_id,
                "ok": False,
                "error": str(exc),
                "trace": traceback.format_exc()[-500:],
            })


if __name__ == "__main__":
    main()
