#!/usr/bin/env python3
"""
Regenerate《墨城初立》序章配音（public/assets/audio/intro/*.ogg）以對齊 PR #202 定稿文案。

- 01_narrator.ogg: zh-CN-YunjianNeural (-10%, -15Hz)
- 02~05, 06_qinghe_pledge, 07: zh-CN-XiaoxiaoNeural (-6%, +0Hz)
- 06_lord_{modi,qinhuali,gongshuban}.ogg 已與 PR #202 逐字一致，保持原檔不動。

Usage:
  pip install edge-tts av soundfile numpy scipy
  python scripts/gen-prologue-voice.py
"""
from __future__ import annotations

import asyncio
import os
import tempfile
import av
import edge_tts
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "public", "assets", "audio", "intro")
TARGET_SR = 44100
TARGET_ACTIVE_RMS = 0.152

# (檔名, edge-tts 聲線, rate, pitch, 定稿對應讀音文本)
CLIPS: list[tuple[str, str, str, str, str]] = [
    (
        "01_narrator.ogg",
        "zh-CN-YunjianNeural",
        "-10%",
        "-15Hz",
        "战国之末，列国相攻。墨者散于天下，守城之术，几乎失传。",
    ),
    (
        "02_qinghe_beimen.ogg",
        "zh-CN-XiaoxiaoNeural",
        "-6%",
        "+0Hz",
        "主公，北门烽火已举，流民日众。此城虽残，地势可守；百姓虽困，人心未散。",
    ),
    (
        "03_qinghe_feigong.ogg",
        "zh-CN-XiaoxiaoNeural",
        "-6%",
        "+0Hz",
        "墨家所倡，在于兼爱非攻。非攻者，非不备战，乃使敌不敢轻犯。",
    ),
    (
        "04_qinghe_token.ogg",
        "zh-CN-XiaoxiaoNeural",
        "-6%",
        "+0Hz",
        "城中官署久失修葺，田亩荒芜，武库空虚，城垣多有颓坏。",
    ),
    (
        "05_qinghe_scouts.ogg",
        "zh-CN-XiaoxiaoNeural",
        "-6%",
        "+0Hz",
        "城外列国相攻，流民相继而入；北门之外，敌骑斥候屡现。百姓惶惶，唯望主公主持大局。",
    ),
    (
        "06_qinghe_pledge.ogg",
        "zh-CN-XiaoxiaoNeural",
        "-6%",
        "+0Hz",
        "自今日始，青禾愿随主公，守此一城。",
    ),
    (
        "07_qinghe_enter_city.ogg",
        "zh-CN-XiaoxiaoNeural",
        "-6%",
        "+0Hz",
        "请主公随我入城，一观此城之貌。",
    ),
]


def soft_limit(x: np.ndarray, thresh: float = 0.76, ceil: float = 0.89) -> np.ndarray:
    over = np.abs(x) > thresh
    if not np.any(over):
        return x
    y = x.copy()
    s = np.sign(x[over])
    mag = np.abs(x[over]) - thresh
    span = ceil - thresh
    y[over] = s * (thresh + span * np.tanh(mag / span))
    return y


async def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, voice, rate, pitch, text in CLIPS:
            mp3_path = os.path.join(tmp, name + ".mp3")
            ogg_path = os.path.join(OUT_DIR, name)
            comm = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
            await comm.save(mp3_path)

            c = av.open(mp3_path)
            try:
                s = c.streams.audio[0]
                frames = [f.to_ndarray() for f in c.decode(audio=0)]
                src_sr = s.sample_rate
            finally:
                c.close()

            arr = np.concatenate(frames, axis=1)
            if arr.ndim == 2:
                arr = arr.mean(axis=0)
            arr = arr.astype(np.float32)
            if np.issubdtype(frames[0].dtype, np.integer):
                arr = arr / float(np.iinfo(frames[0].dtype).max)
            if src_sr != TARGET_SR:
                arr = resample_poly(arr, TARGET_SR // 100, src_sr // 100).astype(np.float32)

            nz = np.where(np.abs(arr) > 0.008)[0]
            if len(nz) > 0:
                pad = int(0.06 * TARGET_SR)
                arr = arr[max(0, int(nz[0]) - pad) : min(len(arr), int(nz[-1]) + pad)]

            peak0 = np.max(np.abs(arr))
            active = arr[np.abs(arr) > peak0 * 0.02]
            active_rms = float(np.sqrt(np.mean(active**2))) if len(active) else float(np.sqrt(np.mean(arr**2)))
            if active_rms > 1e-6:
                arr = arr * (TARGET_ACTIVE_RMS / active_rms)
            arr = soft_limit(arr)

            sf.write(ogg_path, arr, TARGET_SR, format="OGG", subtype="VORBIS")
            info = sf.info(ogg_path)
            print(f"{name:26s} dur={info.duration:5.2f}s sr={info.samplerate} bytes={os.path.getsize(ogg_path)}")


if __name__ == "__main__":
    asyncio.run(main())
