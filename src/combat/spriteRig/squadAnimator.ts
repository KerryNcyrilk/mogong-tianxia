/**
 * WP-61A 動畫狀態機（純邏輯，零 Pixi 依賴，便於單測）。
 *
 * 五態：idle / move / attack / hit / die。
 * - attack、hit 為一次性（Once），播畢自動回 idle。
 * - die 為 Clamp：進入後鎖定，停在末幀，不可再轉出（除 `reset()`）。
 * - attack 播到第 3 幀（索引 2）觸發一次 `impact`，供刀光／彈道／扣血銜接。
 * - move 的步頻依單格移動耗時動態鎖定，避免 6 幀動畫比 1 格位移快／慢造成滑步。
 */
import { SQUAD_ANIM, type SquadAnimState } from "./unitSpriteManifest.ts"

export const DEFAULT_MOVE_MS = 300
/** 步頻上下限（幀／秒）：低於下限拖沓、高於上限閃爍。 */
export const MOVE_FPS_MIN = 10
export const MOVE_FPS_MAX = 12

export function moveFpsFor(moveMs: number): number {
  const span = moveMs > 0 ? moveMs : DEFAULT_MOVE_MS
  const fps = SQUAD_ANIM.move.frames / (span / 1000)
  return Math.min(MOVE_FPS_MAX, Math.max(MOVE_FPS_MIN, fps))
}

/** 該狀態單幀時長（毫秒）。 */
export function frameDurationMs(state: SquadAnimState, moveMs = DEFAULT_MOVE_MS): number {
  const fps = state === "move" ? moveFpsFor(moveMs) : SQUAD_ANIM[state].fps
  return 1000 / fps
}

/** 狀態總時長（毫秒）。die 用於淡出排程。 */
export function stateDurationMs(state: SquadAnimState, moveMs = DEFAULT_MOVE_MS): number {
  return frameDurationMs(state, moveMs) * SQUAD_ANIM[state].frames
}

export interface AnimatorFrame {
  state: SquadAnimState
  frame: number
  elapsedMs: number
  finished: boolean
  impact: boolean
}

export interface PlayOptions {
  /** 單格移動耗時，僅 move 用。 */
  moveMs?: number
  /** 強制由第 0 幀重播（連續攻擊用）。 */
  restart?: boolean
}

export class SquadAnimator {
  private state: SquadAnimState = "idle"
  private elapsed = 0
  private frame = 0
  private finished = false
  private impactFired = false
  private moveMs = DEFAULT_MOVE_MS

  constructor(initial: SquadAnimState = "idle") {
    this.reset(initial)
  }

  get currentState(): SquadAnimState {
    return this.state
  }

  get currentFrame(): number {
    return this.frame
  }

  get isFinished(): boolean {
    return this.finished
  }

  /** 回到指定狀態（測試／重生用）。 */
  reset(state: SquadAnimState = "idle"): void {
    this.state = state
    this.elapsed = 0
    this.frame = 0
    this.finished = false
    this.impactFired = false
    this.moveMs = DEFAULT_MOVE_MS
  }

  /** 請求轉移。回傳是否真的切換了狀態。 */
  play(next: SquadAnimState, options?: PlayOptions): boolean {
    if (options?.moveMs != null && options.moveMs > 0) this.moveMs = options.moveMs
    if (this.state === "die" && next !== "die") return false
    if (next === "die") {
      if (this.state !== "die") {
        this.state = "die"
        this.elapsed = 0
        this.frame = 0
        this.finished = false
        this.impactFired = false
      }
      return true
    }
    if (next === this.state) {
      // 一次性動作允許重播（連擊／連打），循環態不重啟以免抖動。
      const spec = SQUAD_ANIM[next]
      const replayable = !spec.loop && (this.finished || !!options?.restart)
      if (!replayable) return false
      this.elapsed = 0
      this.frame = 0
      this.finished = false
      this.impactFired = false
      return true
    }
    this.state = next
    this.elapsed = 0
    this.frame = 0
    this.finished = false
    this.impactFired = false
    return true
  }

  /** 推進 dtMs，回傳本步是否跨過 impact 幀。 */
  update(dtMs: number): AnimatorFrame {
    const spec = SQUAD_ANIM[this.state]
    let impact = false
    if (dtMs > 0) {
      if (this.state === "die" && this.finished) {
        return { state: this.state, frame: this.frame, elapsedMs: this.elapsed, finished: true, impact: false }
      }
      const duration = frameDurationMs(this.state, this.moveMs)
      const before = this.frame
      this.elapsed += dtMs
      const advanced = Math.floor(this.elapsed / duration)
      this.elapsed -= advanced * duration
      let index = before + advanced
      if (spec.loop) {
        index %= spec.frames
      } else if (index >= spec.frames) {
        index = spec.clamp ? spec.frames - 1 : 0
        this.finished = true
      }
      this.frame = index
      if (spec.impactFrame != null && !this.impactFired && index >= spec.impactFrame && before <= spec.impactFrame) {
        this.impactFired = true
        impact = true
      }
      // 一次性動作播畢：自動回落 idle（die 除外）。
      if (this.finished && this.state !== "die") {
        const afterFinish: AnimatorFrame = {
          state: this.state,
          frame: this.frame,
          elapsedMs: this.elapsed,
          finished: true,
          impact,
        }
        this.play("idle", { restart: true })
        return afterFinish
      }
    }
    return { state: this.state, frame: this.frame, elapsedMs: this.elapsed, finished: this.finished, impact }
  }

  /** 直接指定幀（DevConsole 預覽／測試用，不推進時間）。 */
  seek(frame: number): void {
    const spec = SQUAD_ANIM[this.state]
    this.frame = Math.max(0, Math.min(spec.frames - 1, Math.floor(frame)))
    this.elapsed = 0
  }
}
