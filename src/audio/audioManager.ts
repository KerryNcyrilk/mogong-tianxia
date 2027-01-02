/**
 * WP-31 統一音訊管理器。
 *
 * 設計原則：
 * 1. 7 個 BGM 場景 + 23 個 SFX 掛點，檔名約定放 `public/audio/bgm|sfx`，路徑一律用
 *    `import.meta.env.BASE_URL` 拼接（GitHub Pages 子路徑下唔會走錯）。
 * 2. 缺檔、載入失敗、瀏覽器未解鎖音訊：全部靜默，退回 `src/ui/city/sfx.ts` 的
 *    Web Audio 合成音，絕不 throw、亦唔會寫任何除錯訊息。
 * 3. 音量／靜音持久化在 `localStorage["mogong.audio.v1"]`，同時同步舊 `mogong.sfx.*` 鍵，
 *    令合成兜底同新音檔用同一條音量。
 * 4. 首次 pointerdown／keydown 自動解鎖；解鎖前所有播放請求都吞掉（避免瀏覽器警告）。
 */

import { setSynthBgmVolume, startSynthBgm, stopSynthBgm, synthBgmPlaying } from "./synthBgm.ts"
import { RICH_BATTLE_SFX, playSiegeSynth, playStrike, roleOfType, type SiegeSfxKind, type StrikePhase } from "./richBattleSfx.ts"
import {
  sfxBell,
  sfxClick,
  sfxClash,
  sfxDrum,
  sfxHorn,
  setMuted as setSynthMuted,
  setSfxVolume as setSynthVolume,
} from "../ui/city/sfx.ts"

export const BGM_SCENES = ["city", "strategy", "worldmap", "battle", "boss_siege", "victory", "defeat"] as const
export type BgmScene = (typeof BGM_SCENES)[number]

/**
 * 場景 → 檔案（相對 `public/audio/`）。
 * 一律 MP3（44.1kHz 立體聲），Safari / iOS 先可播；檔名無 `bgm_` 前綴。
 */
export const BGM_FILES: Record<BgmScene, string> = {
  city: "bgm/city.mp3",
  strategy: "bgm/strategy.mp3",
  worldmap: "bgm/worldmap.mp3",
  battle: "bgm/battle.mp3",
  boss_siege: "bgm/boss_siege.mp3",
  victory: "bgm/victory.mp3",
  defeat: "bgm/defeat.mp3",
}

/** 遊戲內署名。全部 Kevin MacLeod／incompetech，CC BY 4.0。 */
export const BGM_CREDITS: Record<BgmScene, { title: string; artist: string; license: string; source: string }> = {
  city: { title: "Ishikari Lore", artist: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com" },
  strategy: { title: "Eastminster", artist: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com" },
  worldmap: { title: "Crusade", artist: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com" },
  battle: { title: "Clash Defiant", artist: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com" },
  boss_siege: { title: "The Descent", artist: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com" },
  victory: { title: "Call to Adventure", artist: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com" },
  defeat: { title: "Anguish", artist: "Kevin MacLeod", license: "CC BY 4.0", source: "https://incompetech.com" },
}

/** 單次短樂：播完即停，不 loop。 */
export const ONE_SHOT_SCENES: readonly BgmScene[] = ["victory", "defeat"]

/**
 * 每場景響度補償：各曲本身母帶音量差好遠（ffmpeg volumedetect 實測平均音量）：
 * city -26.2dB、strategy -27.2、worldmap -16.6、battle -12.9、boss_siege -15.5、victory -24.0、defeat -24.2。
 * 直接同一 volume 播，battle 會比主城響近 13dB，所以逐場景換算去 -22dB 基準；主城與策略曲保持 1.0 做基準。
 */
export const BGM_SCENE_GAIN: Record<BgmScene, number> = {
  city: 1,
  strategy: 1,
  worldmap: 0.54,
  battle: 0.35,
  boss_siege: 0.47,
  victory: 1,
  defeat: 1,
}

/** 當前場景的實際播放音量：使用者音量 × 場景補償。 */
export function bgmPlayVolume(bgm: number, scene: BgmScene | null): number {
  const gain = scene ? BGM_SCENE_GAIN[scene] : 1
  return clamp01(bgm * gain)
}


export const SFX_IDS = [
  // 14 戰鬥
  "battle_start",
  "battle_select",
  "unit_move_foot",
  "atk_blade",
  "atk_archer",
  "hit_shield",
  "atk_cavalry",
  "skill_cast",
  "atk_beast",
  "hit_normal",
  "hit_crit",
  "skill_buff_heal",
  "unit_down",
  "loot_drop",
  // 9 主城 UI
  "ui_click",
  "ui_close",
  "ui_denied",
  "city_build",
  "city_coin",
  "city_recruit",
  "equip_toggle",
  "forge_hit",
  "quest_complete",
] as const
export type SfxId = (typeof SFX_IDS)[number]

export const SFX_FILES: Record<SfxId, string> = Object.fromEntries(
  SFX_IDS.map((id) => [id, `sfx/${id}.ogg`]),
) as Record<SfxId, string>

/** 缺檔／失敗時的合成兜底：對應 `sfx.ts` 既有五聲。 */
export const SFX_SYNTH: Record<SfxId, () => void> = {
  battle_start: RICH_BATTLE_SFX.battle_start,
  battle_select: RICH_BATTLE_SFX.battle_select,
  unit_move_foot: RICH_BATTLE_SFX.unit_move_foot,
  atk_blade: RICH_BATTLE_SFX.atk_blade,
  atk_archer: RICH_BATTLE_SFX.atk_archer,
  hit_shield: RICH_BATTLE_SFX.hit_shield,
  atk_cavalry: RICH_BATTLE_SFX.atk_cavalry,
  skill_cast: RICH_BATTLE_SFX.skill_cast,
  atk_beast: RICH_BATTLE_SFX.atk_beast,
  hit_normal: RICH_BATTLE_SFX.hit_normal,
  hit_crit: RICH_BATTLE_SFX.hit_crit,
  skill_buff_heal: RICH_BATTLE_SFX.skill_buff_heal,
  unit_down: RICH_BATTLE_SFX.unit_down,
  loot_drop: RICH_BATTLE_SFX.loot_drop,
  ui_click: sfxClick,
  ui_close: sfxClick,
  ui_denied: sfxDrum,
  city_build: sfxHorn,
  city_coin: sfxBell,
  city_recruit: sfxHorn,
  equip_toggle: sfxClick,
  forge_hit: sfxClash,
  quest_complete: sfxBell,
}

export interface AudioSettings {
  muted: boolean
  bgm: number
  sfx: number
}

export const AUDIO_KEY = "mogong.audio.v1"
export const DEFAULT_AUDIO: AudioSettings = { muted: false, bgm: 0.55, sfx: 0.75 }

/** 500ms 交叉淡入淡出。 */
export const FADE_MS = 500

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

/** 任何殘缺／壞 JSON 都回預設，唔 throw。 */
export function normalizeAudioSettings(raw: unknown): AudioSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AUDIO }
  const source = raw as Partial<Record<keyof AudioSettings, unknown>>
  return {
    muted: source.muted === true,
    bgm: typeof source.bgm === "number" ? clamp01(source.bgm) : DEFAULT_AUDIO.bgm,
    sfx: typeof source.sfx === "number" ? clamp01(source.sfx) : DEFAULT_AUDIO.sfx,
  }
}

export function decodeAudioSettings(text: string | null): AudioSettings {
  if (!text) return { ...DEFAULT_AUDIO }
  try {
    return normalizeAudioSettings(JSON.parse(text))
  } catch {
    return { ...DEFAULT_AUDIO }
  }
}

export function encodeAudioSettings(settings: AudioSettings): string {
  return JSON.stringify(normalizeAudioSettings(settings))
}

/** `BASE_URL` 已帶結尾斜線；再守一層，避免雙斜線。 */
export function audioUrl(relative: string): string {
  const base = typeof import.meta !== "undefined" && import.meta.env && import.meta.env.BASE_URL ? import.meta.env.BASE_URL : "/"
  const prefix = base.endsWith("/") ? base : `${base}/`
  return `${prefix}audio/${relative.replace(/^\/+/, "")}`
}

function browser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined" && typeof Audio !== "undefined"
}

let settings: AudioSettings = readSettings()
let currentScene: BgmScene | null = null
let currentAudio: HTMLAudioElement | null = null
let fadeTimer: ReturnType<typeof setInterval> | null = null
let bgmGeneration = 0
let unlocked = false
let hooked = false
const trackedAudios = new Set<HTMLAudioElement>()
const failedFiles = new Set<string>()
/**
 * 目前 `public/audio/sfx/` 尚無 `.ogg` 素材，預設直接走 `SFX_SYNTH`／`richBattleSfx` 合成，
 * 避免每場戰鬥引發 404 風暴；放入真實音檔後呼叫 `registerAvailableSfxFile()` 註冊即改播音檔。
 */
const availableSfxFiles = new Set<string>()
const listeners = new Set<(state: AudioSettings, scene: BgmScene | null) => void>()

export function registerAvailableSfxFile(relative: string): void {
  const normalized = relative.replace(/^\/+/, "")
  if (normalized) availableSfxFiles.add(normalized)
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null
    return localStorage
  } catch {
    return null
  }
}

export function readSettings(): AudioSettings {
  const store = storage()
  if (!store) return { ...DEFAULT_AUDIO }
  return decodeAudioSettings(store.getItem(AUDIO_KEY))
}

export function getAudioSettings(): AudioSettings {
  return { ...settings }
}

export function currentBgmScene(): BgmScene | null {
  return currentScene
}

export function isAudioUnlocked(): boolean {
  return unlocked
}

export function subscribeAudio(listener: (state: AudioSettings, scene: BgmScene | null) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function emit(): void {
  for (const listener of listeners) listener({ ...settings }, currentScene)
}

function persist(next: AudioSettings): AudioSettings {
  settings = normalizeAudioSettings(next)
  const store = storage()
  try {
    if (store) store.setItem(AUDIO_KEY, encodeAudioSettings(settings))
  } catch {
    // 私隱模式忽略
  }
  // 舊鍵同步：合成兜底跟同一條音量
  setSynthMuted(settings.muted)
  setSynthVolume(settings.sfx)
  setSynthBgmVolume(settings.muted ? 0 : settings.bgm)
  if (currentAudio) currentAudio.volume = settings.muted ? 0 : bgmPlayVolume(settings.bgm, currentScene)
  emit()
  return { ...settings }
}

export function setAudioMuted(value: boolean): AudioSettings {
  const next = persist({ ...settings, muted: value })
  if (next.muted) {
    stopFade()
    stopSynthBgm()
    stopOtherAudios(currentAudio)
    if (currentAudio) {
      currentAudio.volume = 0
      currentAudio.pause()
    }
  } else if (currentAudio && unlocked) {
    stopFade()
    stopOtherAudios(currentAudio)
    currentAudio.volume = bgmPlayVolume(next.bgm, currentScene)
    safePlayAudio(currentAudio, bgmGeneration)
  } else if (!currentAudio && currentScene && unlocked) {
    stopOtherAudios(null)
    synthFallback(currentScene)
  }
  return next
}

export function setBgmVolume(value: number): AudioSettings {
  return persist({ ...settings, bgm: clamp01(value) })
}

export function setSfxVolume(value: number): AudioSettings {
  return persist({ ...settings, sfx: clamp01(value) })
}

/** 首次手勢：停掉合成兜底，補播已備好的真音檔並淡入到目標音量。 */
export function markAudioUnlocked(): void {
  if (unlocked) return
  unlocked = true
  stopOtherAudios(currentAudio)
  if (settings.muted) return
  if (currentAudio) {
    stopSynthBgm()
    safePlayAudio(currentAudio, bgmGeneration)
    fade(0, bgmPlayVolume(settings.bgm, currentScene), currentAudio)
    return
  }
  if (currentScene) synthFallback(currentScene)
}

function ensureUnlockHook(): void {
  if (hooked || !browser()) return
  hooked = true
  const unlock = () => {
    document.removeEventListener("pointerdown", unlock, true)
    document.removeEventListener("keydown", unlock, true)
    markAudioUnlocked()
  }
  document.addEventListener("pointerdown", unlock, true)
  document.addEventListener("keydown", unlock, true)
  // 已解鎖過（例如開發者手動呼叫）唔留重複 listener
  if (unlocked) {
    document.removeEventListener("pointerdown", unlock, true)
    document.removeEventListener("keydown", unlock, true)
  }
}

function stopFade(): void {
  if (fadeTimer !== null) {
    clearInterval(fadeTimer)
    fadeTimer = null
  }
}

function hardStopAudio(audio: HTMLAudioElement, clear: boolean): void {
  audio.volume = 0
  audio.pause()
  audio.currentTime = 0
  if (clear) {
    audio.removeAttribute("src")
    audio.load()
  }
  trackedAudios.delete(audio)
}

function stopOtherAudios(keep: HTMLAudioElement | null): void {
  for (const audio of [...trackedAudios]) {
    if (audio !== keep) hardStopAudio(audio, true)
  }
}

function safePlayAudio(audio: HTMLAudioElement, generation: number): void {
  const result = audio.play()
  if (result && typeof result.then === "function") {
    void result
      .then(() => {
        if (currentAudio !== audio || bgmGeneration !== generation || settings.muted || !unlocked) {
          hardStopAudio(audio, currentAudio !== audio)
        }
      })
      .catch(() => undefined)
  }
}

function fade(from: number, to: number, audio: HTMLAudioElement, done?: () => void): void {
  stopFade()
  const started = Date.now()
  const step = 20
  fadeTimer = setInterval(() => {
    if (currentAudio !== audio || settings.muted || !unlocked) {
      stopFade()
      audio.volume = 0
      audio.pause()
      return
    }
    const k = Math.min(1, (Date.now() - started) / FADE_MS)
    audio.volume = clamp01(from + (to - from) * k)
    if (k >= 1) {
      stopFade()
      done?.()
    }
  }, step)
}

/** 缺檔／解碼失敗：同一場景改用五聲音階合成兜底，絕不響錯場景。未解鎖時不啟動。 */
function synthFallback(scene: BgmScene, onEnd?: () => void): void {
  if (!unlocked) return
  if (currentScene !== scene) return
  if (settings.muted) return
  stopOtherAudios(null)
  startSynthBgm(scene, settings.bgm, () => {
    if (currentScene === scene) {
      currentScene = null
      currentAudio = null
      emit()
    }
    onEnd?.()
  })
}

/** 切場景時立即停播並釋放舊音軌，確保任何時刻最多只有一條 active BGM 音軌在播放。 */
function quietStop(audio: HTMLAudioElement | null, clear: boolean): void {
  if (!audio) return
  stopFade()
  hardStopAudio(audio, clear)
}

/**
 * 切場景。同場景重複呼叫唔會重播（除非 one-shot 已停）。
 * 靜音、未解鎖、缺檔：全部靜默。
 */
export function playBgm(scene: BgmScene): void {
  ensureUnlockHook()
  if (!browser()) {
    currentScene = scene
    return
  }
  const oneShot = ONE_SHOT_SCENES.includes(scene)
  if (scene === currentScene && !oneShot && (currentAudio || synthBgmPlaying() === scene)) {
    stopOtherAudios(currentAudio)
    if (currentAudio && unlocked && !settings.muted && currentAudio.paused) {
      safePlayAudio(currentAudio, bgmGeneration)
    }
    return
  }
  bgmGeneration += 1
  const generation = bgmGeneration
  stopFade()
  stopSynthBgm()
  const previous = currentAudio
  currentAudio = null
  if (previous) quietStop(previous, true)
  stopOtherAudios(null)
  currentScene = scene
  const file = BGM_FILES[scene]
  if (failedFiles.has(file)) {
    currentAudio = null
    emit()
    synthFallback(scene, oneShot ? () => undefined : undefined)
    return
  }
  const el = new Audio(audioUrl(file))
  trackedAudios.add(el)
  el.loop = !oneShot
  el.preload = "auto"
  el.volume = 0
  el.addEventListener("error", () => {
    failedFiles.add(file)
    hardStopAudio(el, true)
    if (currentAudio === el && bgmGeneration === generation) {
      currentAudio = null
      emit()
      synthFallback(scene)
    }
  })
  if (oneShot) {
    el.addEventListener("ended", () => {
      trackedAudios.delete(el)
      if (currentAudio === el && bgmGeneration === generation) {
        currentAudio = null
        currentScene = null
        emit()
      }
    })
  }
  currentAudio = el
  stopSynthBgm()
  emit()
  if (settings.muted || !unlocked) {
    // 未解鎖：真音檔留在 currentAudio，等首次手勢再播，唔好先疊合成音。
    // 靜音：保持暫停，同樣唔啟動合成。
    return
  }
  safePlayAudio(el, generation)
  fade(0, bgmPlayVolume(settings.bgm, scene), el)
}

export function stopBgm(): void {
  bgmGeneration += 1
  stopFade()
  stopSynthBgm()
  const el = currentAudio
  currentAudio = null
  currentScene = null
  if (el) hardStopAudio(el, true)
  stopOtherAudios(null)
  emit()
}

/** 播 SFX；未註冊或已失敗直接走合成，避免 404 風暴。未解鎖或靜音時直接吞掉。 */
export function playSfx(id: SfxId, gain = 1): void {
  ensureUnlockHook()
  if (!browser()) return
  if (settings.muted) return
  if (!unlocked) return
  const file = SFX_FILES[id]
  const fallback = SFX_SYNTH[id] ?? sfxClick
  if (!availableSfxFiles.has(file) || failedFiles.has(file)) {
    fallback()
    return
  }
  const el = new Audio(audioUrl(file))
  el.volume = clamp01(settings.sfx * gain)
  let settled = false
  const fallbackOnce = () => {
    if (settled) return
    settled = true
    fallback()
  }
  el.addEventListener("error", () => {
    failedFiles.add(file)
    fallbackOnce()
  })
  void el.play().catch(() => {
    if (el.error) failedFiles.add(file)
    fallbackOnce()
  })
}

/** 兵種專屬音效檔：`sfx/strike/<role>_<phase>.ogg`。放檔即生效，缺檔落多層次擬音。 */
export function strikeFile(role: string, phase: StrikePhase): string {
  return `sfx/strike/${role}_${phase}.ogg`
}

/** 兵種出擊／受擊：僅在音檔已註冊時試播真音檔，否則直接走 `playStrike` 多層次擬音。 */
export function playBattleStrike(role: string | undefined | null, phase: StrikePhase, gain = 1): void {
  ensureUnlockHook()
  if (!browser()) return
  if (settings.muted) return
  if (!unlocked) return
  const resolved = roleOfType(role)
  const file = strikeFile(resolved ?? "blade", phase)
  const fallback = () => {
    if (resolved) playStrike(resolved, phase)
  }
  if (!availableSfxFiles.has(file) || failedFiles.has(file)) {
    fallback()
    return
  }
  const el = new Audio(audioUrl(file))
  el.volume = clamp01(settings.sfx * gain)
  let settled = false
  const fallbackOnce = () => {
    if (settled) return
    settled = true
    fallback()
  }
  el.addEventListener("error", () => {
    failedFiles.add(file)
    fallbackOnce()
  })
  void el.play().catch(() => {
    if (el.error) failedFiles.add(file)
    fallbackOnce()
  })
}

/** 北門 2.5D 守城專屬分層音效（火油／滾木／鼓舞／衝車撞門／波次警示），同步連動靜音與解鎖閘門。 */
export function playSiegeSfx(kind: SiegeSfxKind): void {
  ensureUnlockHook()
  if (!browser()) return
  if (settings.muted) return
  if (!unlocked) return
  playSiegeSynth(kind)
}

/** 測試／DevConsole 用：清掉缺檔快取與內部狀態。 */
export function resetAudioManagerForTest(): void {
  bgmGeneration += 1
  stopFade()
  if (currentAudio) {
    hardStopAudio(currentAudio, true)
    currentAudio = null
  }
  stopOtherAudios(null)
  currentScene = null
  unlocked = false
  hooked = false
  failedFiles.clear()
  availableSfxFiles.clear()
  listeners.clear()
  stopSynthBgm()
  settings = { ...DEFAULT_AUDIO }
}
