import type { CSSProperties } from "react"
import { portraitOf } from "../../art/portraits.ts"
import { TUTORIAL_LAST_STEP } from "../../config/tutorial.ts"
import { STARTER_GENERAL_ID } from "../../general/engine.ts"
import type { TutorialState } from "../../general/types.ts"
import avatarFrameAUrl from "./skins/hud/assets/sanguo-avatar-frame-a.webp"
import inkScrollDarkUrl from "./skins/hud/assets/sanguo-ink-scroll-dark.webp"
import bronzeCornerBlUrl from "./skins/parchment/assets/bronze-corner-bl-v2.webp"
import bronzeCornerBrUrl from "./skins/parchment/assets/bronze-corner-br-v2.webp"
import bronzeCornerTlUrl from "./skins/parchment/assets/bronze-corner-tl-v2.webp"
import bronzeCornerTrUrl from "./skins/parchment/assets/bronze-corner-tr-v2.webp"

/** 玄甲親衛長請纓登場儀式已展示鍵（新局重置時由 newGameReset.ts 清除）。 */
export const STARTER_GENERAL_INTRO_KEY = "mogong.starterGeneralIntro.v1"

/** 判斷目前查詢字串是否處於 ?dev=1 開發測試模式。 */
export function isDevProfileSearch(search?: string): boolean {
  try {
    const raw = search ?? (typeof window !== "undefined" ? window.location.search : "")
    if (!raw) return false
    return new URLSearchParams(raw).get("dev") === "1"
  } catch {
    return false
  }
}

/** 讀取玄甲親衛長請纓登場儀式是否已播畢。 */
export function starterGeneralIntroSeen(
  storage: Pick<Storage, "getItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): boolean {
  try {
    return storage?.getItem(STARTER_GENERAL_INTRO_KEY) === "1"
  } catch {
    return false
  }
}

/** 記錄玄甲親衛長請纓登場儀式已播畢。 */
export function markStarterGeneralIntroSeen(
  storage: Pick<Storage, "setItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): void {
  try {
    storage?.setItem(STARTER_GENERAL_INTRO_KEY, "1")
  } catch {
    // 私隱模式忽略
  }
}

/**
 * 判斷是否應觸發「玄甲親衛長請纓登場儀式」（純函式）。
 * 僅於正常新手引導進入第 10 步「點兵入伍」、名冊武將由 0 → 1 時觸發一次。
 * ?dev=1、測試全開、跳過引導、已完成引導或舊檔已有武將一律不觸發。
 */
export function shouldOpenStarterGeneralIntro(
  prevGeneralCount: number,
  nextGeneralCount: number,
  opts: {
    tutorial?: TutorialState | null
    testUnlockAll?: boolean
    devMode?: boolean
    alreadyShown?: boolean
  },
): boolean {
  if (opts.alreadyShown) return false
  if (opts.devMode || opts.testUnlockAll) return false
  if (prevGeneralCount !== 0 || nextGeneralCount !== 1) return false
  const tutorial = opts.tutorial
  if (!tutorial) return false
  if (tutorial.completed || tutorial.skipped) return false
  return tutorial.step === TUTORIAL_LAST_STEP
}

export interface StarterGeneralIntroModalProps {
  useSanguoSkin?: boolean
  onAccept: () => void
  onClose: () => void
}

/**
 * 玄甲親衛長請纓登場儀式彈窗。
 * 樣式全數收斂於 src/starterGeneralIntro.css，避免 translucent/hex 違規並保留 ?skin=classic 回退。
 */
export function StarterGeneralIntroModal({
  useSanguoSkin = true,
  onAccept,
  onClose,
}: StarterGeneralIntroModalProps) {
  const portraitSrc = portraitOf(STARTER_GENERAL_ID, "brawler", useSanguoSkin)
  const cardStyle = useSanguoSkin
    ? ({ "--sgi-scroll-bg": `url("${inkScrollDarkUrl}")` } as CSSProperties)
    : undefined

  return (
    <div
      data-ui-id="starter_general_intro"
      className="sgi-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sgi-title"
    >
      <div
        className={useSanguoSkin ? "sgi-card" : "sgi-card sgi-classic"}
        data-skin={useSanguoSkin ? "sanguo" : "classic"}
        style={cardStyle}
      >
        {useSanguoSkin ? (
          <>
            <img className="sgi-corner sgi-corner-tl" src={bronzeCornerTlUrl} alt="" aria-hidden="true" />
            <img className="sgi-corner sgi-corner-tr" src={bronzeCornerTrUrl} alt="" aria-hidden="true" />
            <img className="sgi-corner sgi-corner-bl" src={bronzeCornerBlUrl} alt="" aria-hidden="true" />
            <img className="sgi-corner sgi-corner-br" src={bronzeCornerBrUrl} alt="" aria-hidden="true" />
          </>
        ) : null}

        <div className="sgi-header">
          <div className="sgi-header-left">
            <span className="sgi-chop">請纓入陣</span>
            <h2 id="sgi-title" className="sgi-title">
              玄甲親衛長 · 請纓登場
            </h2>
          </div>
          <button
            type="button"
            data-ui-id="starter_general_close"
            className="sgi-close-btn"
            onClick={onClose}
          >
            關閉
          </button>
        </div>

        <div className="sgi-body">
          <div className="sgi-portrait-col">
            <div className={useSanguoSkin ? "sgi-avatar-wrap" : "sgi-avatar-wrap is-classic"}>
              <img className="sgi-avatar-img" src={portraitSrc} alt="玄甲親衛長" />
              {useSanguoSkin ? (
                <img className="sgi-avatar-frame" src={avatarFrameAUrl} alt="" aria-hidden="true" />
              ) : null}
            </div>
            <span className="sgi-tier-badge">白階猛將 · Lv.1</span>
          </div>

          <div className="sgi-info-col">
            <div className="sgi-name-row">
              <h3 className="sgi-general-name">玄甲親衛長</h3>
              <span className="sgi-skill-pill">首招主動技：奮迅強擊（Lv.1 已啟）</span>
            </div>

            <div className="sgi-dialogue-stack">
              <p className="sgi-quote">
                <span className="sgi-speaker">青禾引見：</span>
                「主公，城中百名刀兵已募齊，然軍中尚乏領陣之將。這位乃原守城校尉——玄甲親衛長，特來請纓入陣！」
              </p>
              <p className="sgi-quote is-general">
                <span className="sgi-speaker">玄甲親衛長抱拳請纓：</span>
                「末將久駐墨城，見主公興築官署、招募義勇，願率所部刀兵列陣守關，死而後已！」
              </p>
            </div>
          </div>
        </div>

        <div className="sgi-footer">
          <button
            type="button"
            data-ui-id="starter_general_accept"
            className="sgi-accept-btn"
            onClick={onAccept}
          >
            授印納將 · 前往點兵
          </button>
        </div>
      </div>
    </div>
  )
}
