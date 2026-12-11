/**
 * WP-61A 2.5D 七兵種序列幀（PixiJS 包裝層）。
 *
 * 只負責「把 SquadAnimator 的幀號映射到貼圖」＋錨點、翻轉、深度排序；
 * 所有時間推進由外部 ticker 呼叫 `update(dtMs)`，避免與 Pixi AnimatedSprite 的內建時鐘打架。
 */
import { Container, Sprite } from "pixi.js"
import type { Side } from "../types.ts"
import { SquadAnimator, stateDurationMs, type PlayOptions } from "./squadAnimator.ts"
import { SPRITE_GRID, SQUAD_ANIM, type SquadAnimState, type UnitSpriteSet } from "./unitSpriteManifest.ts"

export interface SquadSpriteOptions {
  set: UnitSpriteSet
  side: Side
  /** 顯示高度（像素），寬度依單格比例換算。 */
  displayHeight: number
  /** 額外鏡像（敵方預設鏡像）。 */
  mirror?: boolean
  onImpact?: () => void
}

export class MogongSquadSprite {
  readonly container: Container
  private readonly sprite: Sprite
  private readonly set: UnitSpriteSet
  private readonly animator: SquadAnimator
  private readonly mirrored: boolean
  private readonly displayHeight: number
  private onImpact?: () => void
  private destroyed = false

  constructor(options: SquadSpriteOptions) {
    this.set = options.set
    this.displayHeight = options.displayHeight
    this.mirrored = options.mirror ?? options.side === "defender"
    this.onImpact = options.onImpact
    this.animator = new SquadAnimator("idle")

    this.sprite = new Sprite(this.set.frames.idle[0])
    this.sprite.anchor.set(SPRITE_GRID.anchorX, SPRITE_GRID.anchorY)
    if (this.mirrored) this.sprite.scale.x *= -1
    this.applySize()

    this.container = new Container()
    this.container.addChild(this.sprite)
  }

  private applySize(): void {
    const cell = this.set.cell
    const ratio = cell.width > 0 && cell.height > 0 ? cell.width / cell.height : SPRITE_GRID.cellWidth / SPRITE_GRID.cellHeight
    this.sprite.height = this.displayHeight
    this.sprite.width = this.displayHeight * ratio
    if (this.mirrored) this.sprite.scale.x *= -1
  }

  get state(): SquadAnimState {
    return this.animator.currentState
  }

  get frame(): number {
    return this.animator.currentFrame
  }

  /** 切換狀態；die 之後不可轉出。 */
  play(next: SquadAnimState, options?: PlayOptions): boolean {
    if (this.destroyed) return false
    const changed = this.animator.play(next, options)
    if (changed || next === this.animator.currentState) this.applyFrame()
    return changed
  }

  /** 推進動畫；回傳本步是否跨過 impact 幀。 */
  update(dtMs: number): boolean {
    if (this.destroyed) return false
    const step = this.animator.update(dtMs)
    this.applyFrame(step.frame)
    if (step.impact) {
      try {
        this.onImpact?.()
      } catch {
        /* 回呼出錯不得拖垮戰鬥畫面 */
      }
    }
    return step.impact
  }

  private applyFrame(frame = this.animator.currentFrame): void {
    const list = this.set.frames[this.animator.currentState]
    if (!list || list.length === 0) return
    const index = Math.max(0, Math.min(list.length - 1, frame))
    const texture = list[index]
    if (!texture) return
    const before = this.sprite.texture
    this.sprite.texture = texture
    if (before !== texture) this.applySize()
  }

  /** 依腳底 y 設深度；配合 `applyDepthSort()` 生效。 */
  setDepth(feetY: number): void {
    this.container.zIndex = Math.floor(feetY)
  }

  /** 死亡動畫總長，供淡出排程。 */
  static dieDurationMs(): number {
    return stateDurationMs("die")
  }

  /** 播完死亡（或已被外部判定結束）時不應再更新。 */
  get isDieFinished(): boolean {
    return this.animator.currentState === "die" && this.animator.isFinished
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.onImpact = undefined
    this.container.destroy({ children: true })
  }
}

/** 開啟容器深度排序（以 zIndex 為準）。 */
export function applyDepthSort(root: Container): void {
  root.sortableChildren = true
}

export const ANIM_ROW_ORDER: readonly SquadAnimState[] = (Object.keys(SQUAD_ANIM) as SquadAnimState[]).slice()
