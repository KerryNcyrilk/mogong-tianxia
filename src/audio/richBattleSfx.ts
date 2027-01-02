/**
 * WP-31B：多層次擬音引擎（告別單調五聲）。
 *
 * 全部用 Web Audio 即時合成，零外部素材；任何環境（含 jsdom、無 AudioContext）
 * 一律靜默返回，**保證零拋錯、零 console**。真實 `.ogg` 音效優先由
 * `audioManager.playBattleStrike()` 嘗試播放，缺檔才落到這裡。
 *
 * 兵種音色設計：
 * - `blade` 刀：帶通噪聲破空（1400→3200Hz）＋金屬高頻交擊（2800Hz）
 * - `spear` 戟：更低頻帶破空＋木桿低頻＋金屬短鳴
 * - `archer` 弓：短促弦震（420Hz 三角）＋高頻箭風（2000→4000Hz）
 * - `shield` 盾：低頻厚悶木鐵撞擊（70Hz 正弦＋380Hz 低通噪聲）
 * - `cavalry` 騎：連環低頻踏蹄（四連 260Hz 低通）＋重撞
 * - `scholar` 學者：濾波掃頻蓄力（180→1400Hz）＋雷火爆破噪聲＋鐘鳴
 * - `beast` 神獸：鋸齒低頻咆哮（62→38Hz）＋重震低通噪聲
 * - `crit` 暴擊：金屬鈸響（5200Hz 高通）＋重鼓低頻衝擊（55Hz）
 * - `drum` 進場戰鼓：雙連低音大鼓
 */

import { sfxContext, sfxPeak } from "../ui/city/sfx.ts"

export const UNIT_ROLES = ["blade", "spear", "archer", "shield", "cavalry", "scholar", "beast"] as const
export type UnitRole = (typeof UNIT_ROLES)[number]

export type StrikePhase = "atk" | "hit"

interface NoiseOptions {
  dur: number
  gain: number
  type: BiquadFilterType
  freq: number
  sweepTo?: number
  q?: number
  delay?: number
}

interface ToneOptions {
  from: number
  to?: number
  dur: number
  gain: number
  type?: OscillatorType
  delay?: number
}

/** 帶通／高通／低通噪聲層：負責「破空」「撞擊」「風」質感。 */
function noiseLayer(options: NoiseOptions): void {
  try {
    const audio = sfxContext()
    const peak = sfxPeak(options.gain)
    if (!audio || peak <= 0) return
    const rate = audio.sampleRate
    const length = Math.max(1, Math.round(rate * Math.max(0.01, options.dur)))
    const buffer = audio.createBuffer(1, length, rate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1
    const source = audio.createBufferSource()
    source.buffer = buffer
    const filter = audio.createBiquadFilter()
    filter.type = options.type
    const start = audio.currentTime + (options.delay ?? 0)
    filter.frequency.setValueAtTime(Math.max(40, options.freq), start)
    if (options.sweepTo !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, options.sweepTo), start + options.dur)
    }
    filter.Q.value = options.q ?? 1
    const amp = audio.createGain()
    amp.gain.setValueAtTime(0.0001, start)
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + 0.004)
    amp.gain.exponentialRampToValueAtTime(0.0001, start + options.dur)
    source.connect(filter).connect(amp).connect(audio.destination)
    source.start(start)
    source.stop(start + options.dur + 0.02)
  } catch {
    // 合成屬加分項：任何失敗都靜默
  }
}

/** 正弦／三角／鋸齒層：負責「金屬共鳴」「弦震」「咆哮」質感。 */
function toneLayer(options: ToneOptions): void {
  try {
    const audio = sfxContext()
    const peak = sfxPeak(options.gain)
    if (!audio || peak <= 0) return
    const oscillator = audio.createOscillator()
    const amp = audio.createGain()
    const start = audio.currentTime + (options.delay ?? 0)
    oscillator.type = options.type ?? "sine"
    oscillator.frequency.setValueAtTime(Math.max(20, options.from), start)
    if (options.to !== undefined) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, options.to), start + options.dur)
    }
    amp.gain.setValueAtTime(0.0001, start)
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + Math.min(0.02, options.dur * 0.2))
    amp.gain.exponentialRampToValueAtTime(0.0001, start + options.dur)
    oscillator.connect(amp).connect(audio.destination)
    oscillator.start(start)
    oscillator.stop(start + options.dur + 0.02)
  } catch {
    // 同上
  }
}

/** 低頻鼓：先噪聲衝擊，再正弦下墜，做出「有body的」撞擊感。 */
function thump(frequency: number, dur: number, gain: number, delay = 0): void {
  toneLayer({ from: frequency * 1.6, to: frequency, dur, gain, type: "sine", delay })
  noiseLayer({ dur: dur * 0.6, gain: gain * 0.6, type: "lowpass", freq: frequency * 4, delay })
}

/** 刀：破空 + 金屬高頻交擊。 */
function bladeAtk(): void {
  noiseLayer({ dur: 0.17, gain: 0.15, type: "bandpass", freq: 1400, sweepTo: 3400, q: 1.4 })
  toneLayer({ from: 2800, dur: 0.1, gain: 0.07, type: "triangle" })
  toneLayer({ from: 1900, dur: 0.07, gain: 0.05, type: "square", delay: 0.02 })
}

/** 刀受擊：短促金屬擦擊。 */
function bladeHit(): void {
  noiseLayer({ dur: 0.11, gain: 0.12, type: "highpass", freq: 3200 })
  toneLayer({ from: 2200, dur: 0.07, gain: 0.06, type: "square" })
}

/** 戟：更低沉的破空 + 木桿 + 金屬短鳴。 */
function spearAtk(): void {
  noiseLayer({ dur: 0.22, gain: 0.14, type: "bandpass", freq: 900, sweepTo: 2100, q: 2.2 })
  noiseLayer({ dur: 0.12, gain: 0.08, type: "lowpass", freq: 260 })
  toneLayer({ from: 1900, dur: 0.08, gain: 0.05, type: "triangle", delay: 0.03 })
}

/** 戟受擊：悶聲木鐵。 */
function spearHit(): void {
  noiseLayer({ dur: 0.17, gain: 0.12, type: "lowpass", freq: 820 })
  toneLayer({ from: 1700, to: 900, dur: 0.1, gain: 0.05, type: "triangle" })
}

/** 弓：弦震 + 高頻箭風。 */
function archerAtk(): void {
  toneLayer({ from: 430, dur: 0.08, gain: 0.09, type: "triangle" })
  noiseLayer({ dur: 0.19, gain: 0.1, type: "bandpass", freq: 2000, sweepTo: 4200, q: 2.6 })
}

/** 弓受擊：短木聲 + 低頻。 */
function archerHit(): void {
  noiseLayer({ dur: 0.1, gain: 0.1, type: "lowpass", freq: 620 })
  toneLayer({ from: 340, dur: 0.07, gain: 0.06, type: "triangle" })
}

/** 盾出擊：厚實木鐵前撞。 */
function shieldAtk(): void {
  thump(92, 0.26, 0.18)
  noiseLayer({ dur: 0.2, gain: 0.12, type: "lowpass", freq: 430 })
}

/** 盾受擊：低頻厚悶木鐵撞擊（最悶的一層）。 */
function shieldHit(): void {
  thump(68, 0.32, 0.2)
  noiseLayer({ dur: 0.24, gain: 0.13, type: "lowpass", freq: 380 })
  toneLayer({ from: 240, to: 150, dur: 0.18, gain: 0.06, type: "triangle" })
}

/** 騎兵：四連低頻踏蹄 + 重撞。 */
function cavalryAtk(): void {
  for (let index = 0; index < 4; index += 1) {
    noiseLayer({ dur: 0.055, gain: 0.11, type: "lowpass", freq: 280, delay: index * 0.056 })
    toneLayer({ from: 130, to: 92, dur: 0.06, gain: 0.05, type: "sine", delay: index * 0.056 })
  }
  thump(88, 0.3, 0.16, 0.2)
}

/** 騎兵受擊：馬嘶低頻 + 撞擊。 */
function cavalryHit(): void {
  toneLayer({ from: 320, to: 150, dur: 0.22, gain: 0.09, type: "sawtooth" })
  noiseLayer({ dur: 0.18, gain: 0.12, type: "lowpass", freq: 520 })
}

/** 學者／武將技：掃頻蓄力 + 雷火爆破 + 鐘鳴。 */
function scholarAtk(): void {
  toneLayer({ from: 180, to: 1400, dur: 0.28, gain: 0.07, type: "sine" })
  noiseLayer({ dur: 0.3, gain: 0.12, type: "highpass", freq: 1800, delay: 0.16 })
  toneLayer({ from: 880, dur: 0.5, gain: 0.08, type: "sine", delay: 0.18 })
  toneLayer({ from: 1320, dur: 0.42, gain: 0.05, type: "sine", delay: 0.26 })
}

/** 學者受擊：濾波掃頻下沉。 */
function scholarHit(): void {
  noiseLayer({ dur: 0.2, gain: 0.1, type: "lowpass", freq: 900, sweepTo: 300 })
  toneLayer({ from: 380, to: 240, dur: 0.15, gain: 0.06, type: "triangle" })
}

/** 神獸：鋸齒低頻咆哮 + 重震。 */
function beastAtk(): void {
  toneLayer({ from: 62, to: 38, dur: 0.72, gain: 0.16, type: "sawtooth" })
  toneLayer({ from: 124, to: 76, dur: 0.6, gain: 0.07, type: "square" })
  noiseLayer({ dur: 0.55, gain: 0.11, type: "lowpass", freq: 190 })
}

/** 神獸受擊：更深的重震。 */
function beastHit(): void {
  thump(52, 0.7, 0.2)
  noiseLayer({ dur: 0.42, gain: 0.12, type: "lowpass", freq: 160 })
}

/** 暴擊：金屬鈸響 + 重鼓低頻衝擊。 */
function critHit(): void {
  noiseLayer({ dur: 0.32, gain: 0.16, type: "highpass", freq: 5200 })
  thump(55, 0.42, 0.22)
  toneLayer({ from: 880, dur: 0.3, gain: 0.06, type: "triangle" })
}

/** 進場戰鼓：雙連低音大鼓。 */
function battleDrum(): void {
  thump(62, 0.36, 0.2)
  thump(62, 0.44, 0.18, 0.24)
  noiseLayer({ dur: 0.5, gain: 0.07, type: "lowpass", freq: 240, delay: 0.02 })
}

/** 行軍腳步：兩步木石聲。 */
function footSteps(): void {
  for (let index = 0; index < 2; index += 1) {
    noiseLayer({ dur: 0.07, gain: 0.09, type: "lowpass", freq: 520, delay: index * 0.1 })
  }
}

/** 單位倒下：悶響 + 倒地。 */
function unitDown(): void {
  thump(74, 0.4, 0.18)
  noiseLayer({ dur: 0.3, gain: 0.09, type: "lowpass", freq: 360, delay: 0.04 })
}

/** 拾取：清脆鈴。 */
function lootChime(): void {
  toneLayer({ from: 990, dur: 0.3, gain: 0.08, type: "sine" })
  toneLayer({ from: 1480, dur: 0.4, gain: 0.05, type: "sine", delay: 0.09 })
}

/** 治療／增益：柔和雙鐘。 */
function healChime(): void {
  toneLayer({ from: 660, dur: 0.36, gain: 0.07, type: "sine" })
  toneLayer({ from: 990, dur: 0.5, gain: 0.05, type: "sine", delay: 0.12 })
}

/** 北門機關：猛火油罐投擲呼嘯＋點火。 */
function siegeOilCast(): void {
  noiseLayer({ dur: 0.28, gain: 0.14, type: "bandpass", freq: 340, sweepTo: 1550, q: 1.5 })
  toneLayer({ from: 260, to: 140, dur: 0.22, gain: 0.07, type: "triangle", delay: 0.04 })
}

/** 北門機關：猛火油罐爆裂轟燃（碎裂＋低頻火浪）。 */
function siegeOilImpact(): void {
  noiseLayer({ dur: 0.14, gain: 0.15, type: "highpass", freq: 3200 })
  thump(72, 0.38, 0.22)
  noiseLayer({ dur: 0.52, gain: 0.17, type: "bandpass", freq: 480, sweepTo: 1280, q: 1.1, delay: 0.04 })
}

/** 北門機關：滾木礌石齊墜雷鳴滾動。 */
function siegeLogRoll(): void {
  thump(58, 0.34, 0.21)
  noiseLayer({ dur: 0.55, gain: 0.16, type: "lowpass", freq: 360, sweepTo: 190 })
  thump(66, 0.3, 0.17, 0.16)
  thump(52, 0.34, 0.16, 0.32)
}

/** 北門機關：滾木撞擊敵陣沉重木石衝擊。 */
function siegeLogHit(): void {
  thump(62, 0.26, 0.19)
  noiseLayer({ dur: 0.2, gain: 0.14, type: "lowpass", freq: 520 })
}

/** 北門機關：全軍鼓舞（三連戰鼓＋高亢銅號）。 */
function siegeRallyHorn(): void {
  thump(64, 0.28, 0.2)
  thump(64, 0.28, 0.19, 0.16)
  thump(58, 0.38, 0.22, 0.32)
  toneLayer({ from: 220, to: 330, dur: 0.42, gain: 0.09, type: "sawtooth", delay: 0.08 })
  toneLayer({ from: 330, to: 440, dur: 0.55, gain: 0.08, type: "triangle", delay: 0.26 })
}

/** 北門重器：破門衝車撞擊城門巨響。 */
function siegeRamWallHit(): void {
  thump(46, 0.54, 0.24)
  noiseLayer({ dur: 0.42, gain: 0.18, type: "lowpass", freq: 310 })
  toneLayer({ from: 190, to: 85, dur: 0.28, gain: 0.09, type: "square", delay: 0.02 })
}

/** 北門波次：新一波敵軍抵近低沉號角警示。 */
function siegeWaveWarn(): void {
  toneLayer({ from: 165, to: 196, dur: 0.55, gain: 0.1, type: "sawtooth" })
  toneLayer({ from: 247, to: 220, dur: 0.45, gain: 0.06, type: "triangle", delay: 0.2 })
}

export const SIEGE_SFX_KINDS = [
  "oil_cast",
  "oil_impact",
  "log_roll",
  "log_hit",
  "rally_horn",
  "ram_wall_hit",
  "wave_warn",
] as const
export type SiegeSfxKind = (typeof SIEGE_SFX_KINDS)[number]

const SIEGE_SFX_TABLE: Record<SiegeSfxKind, () => void> = {
  oil_cast: siegeOilCast,
  oil_impact: siegeOilImpact,
  log_roll: siegeLogRoll,
  log_hit: siegeLogHit,
  rally_horn: siegeRallyHorn,
  ram_wall_hit: siegeRamWallHit,
  wave_warn: siegeWaveWarn,
}

/** 守城專屬分層擬音（三大機關／衝車撞門／波次號角），零拋錯。 */
export function playSiegeSynth(kind: SiegeSfxKind): boolean {
  const fn = SIEGE_SFX_TABLE[kind]
  if (!fn) return false
  try {
    fn()
    return true
  } catch {
    return false
  }
}

const STRIKE_TABLE: Record<UnitRole, { atk: () => void; hit: () => void }> = {
  blade: { atk: bladeAtk, hit: bladeHit },
  spear: { atk: spearAtk, hit: spearHit },
  archer: { atk: archerAtk, hit: archerHit },
  shield: { atk: shieldAtk, hit: shieldHit },
  cavalry: { atk: cavalryAtk, hit: cavalryHit },
  scholar: { atk: scholarAtk, hit: scholarHit },
  beast: { atk: beastAtk, hit: beastHit },
}

/** 兵種出擊／受擊音色。未知兵種靜默返回 false，零拋錯。 */
export function playStrike(role: string, phase: StrikePhase): boolean {
  const entry = STRIKE_TABLE[role as UnitRole]
  if (!entry) return false
  try {
    entry[phase]()
    return true
  } catch {
    return false
  }
}

/** 戰鬥單位型別（`UnitType`：blade/halberd/bow/shield/cavalry/scholar/beast）→ 擬音角色。 */
const UNIT_TYPE_ROLE: Record<string, UnitRole> = {
  blade: "blade",
  halberd: "spear",
  bow: "archer",
  shield: "shield",
  cavalry: "cavalry",
  scholar: "scholar",
  beast: "beast",
}

export function roleOfType(type: string | undefined | null): UnitRole | null {
  if (!type) return null
  return UNIT_TYPE_ROLE[type] ?? roleOf(type)
}

/** 兵種字串（中英混合）→ 標準角色。 */
export function roleOf(raw: string | undefined | null): UnitRole | null {
  if (!raw) return null
  const text = String(raw).toLowerCase()
  if (UNIT_ROLES.includes(text as UnitRole)) return text as UnitRole
  if (text.includes("刀")) return "blade"
  if (text.includes("戟") || text.includes("槍") || text.includes("枪")) return "spear"
  if (text.includes("弓")) return "archer"
  if (text.includes("盾")) return "shield"
  if (text.includes("騎") || text.includes("骑") || text.includes("馬")) return "cavalry"
  if (text.includes("學") || text.includes("学") || text.includes("將") || text.includes("将")) return "scholar"
  if (text.includes("獸") || text.includes("兽") || text.includes("鳶") || text.includes("鸢")) return "beast"
  return null
}

/** 14 個戰鬥 SFX 掛點的合成兜底（`audioManager.SFX_SYNTH` 用）。 */
export const RICH_BATTLE_SFX: Record<string, () => void> = {
  battle_start: battleDrum,
  battle_select: bladeHit,
  unit_move_foot: footSteps,
  atk_blade: bladeAtk,
  atk_archer: archerAtk,
  hit_shield: shieldHit,
  atk_cavalry: cavalryAtk,
  skill_cast: scholarAtk,
  atk_beast: beastAtk,
  hit_normal: bladeHit,
  hit_crit: critHit,
  skill_buff_heal: healChime,
  unit_down: unitDown,
  loot_drop: lootChime,
}

/** 全部擬音鍵（供測試覆核覆蓋率）。 */
export const RICH_SFX_KEYS = Object.keys(RICH_BATTLE_SFX)
