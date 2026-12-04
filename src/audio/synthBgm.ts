/**
 * BGM 合成兜底：`public/audio/bgm/*.mp3` 未放入或解碼失敗時使用。
 * 五聲音階（宮商角徵羽）＋低音 drone，每場景不同基音／節奏，循環播放。
 * 純 Web Audio，零外部素材；音量由 audioManager 傳入。
 */
import type { BgmScene } from "./audioManager.ts"

/** 五聲：宮 商 角 徵 羽（半音）。 */
const SCALE = [0, 2, 4, 7, 9]

interface SceneMusic {
  root: number
  bpm: number
  notes: number[]
  drone?: number
}

export const SCENE_MUSIC: Record<BgmScene, SceneMusic> = {
  city: { root: 261.63, bpm: 66, notes: [0, 2, 4, 2, 0, 4, 7, 4], drone: 130.81 },
  strategy: { root: 293.66, bpm: 72, notes: [0, 4, 2, 4, 7, 4, 2, 0], drone: 146.83 },
  worldmap: { root: 220, bpm: 80, notes: [0, 2, 7, 4, 2, 0, 2, 4], drone: 110 },
  battle: { root: 329.63, bpm: 126, notes: [0, 0, 4, 2, 7, 4, 2, 0], drone: 110 },
  boss_siege: { root: 196, bpm: 108, notes: [0, 2, 0, 4, 2, 0, 7, 4], drone: 98 },
  victory: { root: 392, bpm: 132, notes: [0, 4, 7, 9, 7, 4, 0] },
  defeat: { root: 196, bpm: 58, notes: [7, 4, 2, 0, 0] },
}

let ctx: AudioContext | null = null
let master: GainNode | null = null
let timer: ReturnType<typeof setInterval> | null = null
let oneShotTimer: ReturnType<typeof setTimeout> | null = null
let playing: BgmScene | null = null
let step = 0

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return null
    ctx = new Ctor()
  }
  if (ctx.state === "suspended") void ctx.resume()
  return ctx
}

function note(freq: number, when: number, length: number, peak: number): void {
  const ac = audio()
  if (!ac || peak <= 0) return
  const osc = ac.createOscillator()
  const amp = ac.createGain()
  osc.type = "triangle"
  osc.frequency.value = freq
  amp.gain.setValueAtTime(0, when)
  amp.gain.linearRampToValueAtTime(peak, when + 0.04)
  amp.gain.exponentialRampToValueAtTime(0.001, when + length)
  osc.connect(amp).connect(master ?? ac.destination)
  osc.start(when)
  osc.stop(when + length + 0.05)
}

function droneNote(freq: number, when: number, length: number, peak: number): void {
  const ac = audio()
  if (!ac || peak <= 0) return
  const osc = ac.createOscillator()
  const amp = ac.createGain()
  osc.type = "sine"
  osc.frequency.value = freq
  amp.gain.setValueAtTime(0, when)
  amp.gain.linearRampToValueAtTime(peak, when + 0.6)
  amp.gain.linearRampToValueAtTime(peak * 0.7, when + length - 0.6)
  amp.gain.linearRampToValueAtTime(0, when + length)
  osc.connect(amp).connect(master ?? ac.destination)
  osc.start(when)
  osc.stop(when + length + 0.05)
}

export function synthBgmPlaying(): BgmScene | null {
  return playing
}

export function setSynthBgmVolume(volume: number): void {
  if (master) master.gain.value = Math.min(1, Math.max(0, volume)) * 0.16
}

/**
 * 開始／切換合成 BGM。`onEnd` 只在一次性場景（victory／defeat）播完一整段後觸發。
 */
export function startSynthBgm(scene: BgmScene, volume: number, onEnd?: () => void): void {
  const ac = audio()
  if (!ac) return
  if (playing === scene && timer !== null) {
    setSynthBgmVolume(volume)
    return
  }
  stopSynthBgm()
  if (!master) {
    master = ac.createGain()
    master.connect(ac.destination)
  }
  setSynthBgmVolume(volume)
  playing = scene
  step = 0
  const cfg = SCENE_MUSIC[scene]
  const beat = 60 / cfg.bpm
  const verse = cfg.notes.length

  const tick = () => {
    const ac2 = audio()
    if (!ac2 || playing !== scene) return
    const idx = step % verse
    const semi = SCALE[cfg.notes[idx] % SCALE.length] + (cfg.notes[idx] >= SCALE.length ? 12 : 0)
    const freq = cfg.root * Math.pow(2, semi / 12)
    const at = ac2.currentTime + 0.02
    note(freq, at, beat * 0.9, 0.55)
    if (idx === 0) note(cfg.root * 2, at, beat * 1.4, 0.28)
    if (cfg.drone && idx === 0) droneNote(cfg.drone, at, beat * verse, 0.22)
    step += 1
    if (cfg.notes.length && step > verse * 3) {
      // 三段後停：一次性短樂；循環場景由 setInterval 無限跑，不會到這裡
      if (scene === "victory" || scene === "defeat") {
        stopSynthBgm()
        onEnd?.()
      }
    }
  }

  tick()
  timer = setInterval(tick, beat * 1000)
  if (scene === "victory" || scene === "defeat") {
    // 一次性短樂最多跑三段，之後自動收
    oneShotTimer = setTimeout(() => {
      oneShotTimer = null
      if (playing === scene) {
        stopSynthBgm()
        onEnd?.()
      }
    }, beat * 1000 * verse * 3)
  }
}

export function stopSynthBgm(): void {
  if (timer !== null) {
    clearInterval(timer)
    timer = null
  }
  if (oneShotTimer !== null) {
    clearTimeout(oneShotTimer)
    oneShotTimer = null
  }
  if (master) master.gain.value = 0
  playing = null
  step = 0
}
