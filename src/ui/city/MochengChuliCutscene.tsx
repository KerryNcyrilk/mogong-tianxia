import { useEffect, useMemo, useRef, useState } from "react"
import { asset } from "../../lib/asset.ts"
import { portraitOf } from "../../art/portraits.ts"
import { TUTORIAL_HEROINE } from "../../art/tutorialHeroine.ts"
import { STYLE, SKIN } from "./tokens.ts"
import { getAudioSettings, setBgmVolume } from "../../audio/audioManager.ts"
import "./mochengPrologue.css"
import { markPrologueSeen, lordLineFor, type LordLine } from "./mochengPrologue.ts"

/**
 * WP-68 序章《墨城初立》：選角確認之後、真正落地主城之前的一段七幕短劇。
 *
 * 幕次：01 旁白→02 青禾北門→03 青禾非攻→04 遞令牌→05 斥候→06 主公（依所選主公分歧）→07 引君入城。
 * 每幕配一條語音（`/assets/audio/intro/*.ogg`），缺檔就靜默只走文字，不擋流程。
 * 操作：點畫面推進一句（未打完先出齊全句），右上「跳過劇情」、`?prologue=1` 強制重播。
 * 全部播完寫 `mogong.prologue.v1`，之後不再自動播。
 *
 * 美術紅線：本目錄 tsx 不得出現半透明色值與透明度屬性——淡入淡出全部改用
 * transform／clip-path 的 CSS 動畫，見 `mochengPrologue.css`。
 */
interface Scene extends LordLine {
  /** 背景由第幾幕開始露城主底圖。 */
  backdrop?: boolean
  /** 是否把青禾立繪推進來。 */
  heroine?: boolean
  /** 第 4 幕：中央墨家令牌。 */
  token?: boolean
  /** 第 6 幕：黑邊拉開、鏡頭落地。 */
  reveal?: boolean
  /** 第 7 幕：準備進城。 */
  enter?: boolean
}

const BASE_SCENES: Scene[] = [
  {
    speaker: "旁白",
    text: "戰國末年，群雄逐鹿，烽煙蔽日。墨家弟子流散四方，兼愛非攻之道，幾近斷絕。唯餘孤城一隅，尚待明主。",
    audio: "/assets/audio/intro/01_narrator.ogg",
  },
  {
    speaker: "青禾",
    text: "主公，北門烽火已起，流民日增。此城雖破，地勢可守；百姓雖苦，人心未散。",
    audio: "/assets/audio/intro/02_qinghe_beimen.ogg",
    backdrop: true,
    heroine: true,
  },
  {
    speaker: "青禾",
    text: "墨家主張兼愛非攻。非攻，並非不戰，而是令敵人不敢來犯。",
    audio: "/assets/audio/intro/03_qinghe_feigong.ogg",
    backdrop: true,
    heroine: true,
  },
  {
    speaker: "青禾",
    text: "自今日起，青禾願追隨主公守城。如今官府年久失修，田地荒廢，武庫空虛，城牆亦多處破損。",
    audio: "/assets/audio/intro/04_qinghe_token.ogg",
    backdrop: true,
    heroine: true,
    token: true,
  },
  {
    speaker: "青禾",
    text: "城外諸侯互相攻伐，敵軍斥候已屢現城下；百姓惶恐不安，只盼有人主持大局。",
    audio: "/assets/audio/intro/05_qinghe_scouts.ogg",
    backdrop: true,
    heroine: true,
  },
  {
    speaker: "青禾",
    text: "請隨我來，先看一看這座城。",
    audio: "/assets/audio/intro/07_qinghe_enter_city.ogg",
    backdrop: true,
    heroine: true,
    enter: true,
  },
]


function barStyle(side: "top" | "bottom", revealed: boolean, animate: boolean) {
  return {
    position: "absolute" as const,
    left: 0,
    right: 0,
    [side]: 0,
    height: revealed ? 0 : "13vh",
    background: SKIN.deepShadow,
    animation: animate ? "mc-letterbox-open 720ms ease-in forwards" : undefined,
    zIndex: 3,
  }
}

const TYPE_INTERVAL_MS = 26
const TYPE_CHARS_PER_TICK = 2

export function MochengChuliCutscene({
  lord,
  backdrop,
  onDone,
}: {
  lord: { name: string; avatarId: string; system: string }
  backdrop: string
  onDone: () => void
}) {
  const scenes = useMemo<Scene[]>(() => {
    const lordScene: Scene = { ...lordLineFor(lord.avatarId, lord.system), backdrop: true, reveal: true }
    return [...BASE_SCENES.slice(0, 5), lordScene, ...BASE_SCENES.slice(5)]
  }, [lord.avatarId, lord.system])

  const [index, setIndex] = useState(0)
  const advanceRef = useRef<() => void>(() => {})
  const [typed, setTyped] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const doneRef = useRef(false)
  const scene = scenes[index]
  const text = scene.text
  const typing = typed < text.length

  // 進場先壓低 BGM，離場復原（序章語音要聽得清）。
  useEffect(() => {
    const prev = getAudioSettings().bgm
    setBgmVolume(Math.max(0, Math.min(1, prev * 0.35)))
    return () => {
      setBgmVolume(prev)
    }
  }, [])

  // 每幕換一條語音：先停舊軌，缺檔／被瀏覽器攔就靜默。
  useEffect(() => {
    audioRef.current?.pause()
    audioRef.current = null
    setTyped(0)
    const audio = new Audio(asset(scene.audio))
    audioRef.current = audio
    void audio.play().catch(() => {})
    if (scene.reveal) setRevealed(true)
    return () => {
      audio.pause()
    }
  }, [scene])

  // 打字機：一次出全句（逐字），點一下就補齊。
  useEffect(() => {
    if (!typing) return
    const timer = window.setInterval(() => {
      setTyped((n) => Math.min(text.length, n + TYPE_CHARS_PER_TICK))
    }, TYPE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [typing, text])

  const finish = () => {
    if (doneRef.current) return
    doneRef.current = true
    audioRef.current?.pause()
    markPrologueSeen()
    onDone()
  }

  const advance = () => {
    if (typing) {
      setTyped(text.length)
      return
    }
    if (index < scenes.length - 1) {
      setIndex(index + 1)
      return
    }
    finish()
  }

  // 主城層有大量熱區 handler，React 的冒泡容易被上面的層吃掉；
  // 序章改由單一 window capture click 統一推進，避免 mousedown+onClick 雙重跳幕；並放過跳過鈕。
  advanceRef.current = advance
  useEffect(() => {
    const onCaptureClick = (event: Event) => {
      const target = event.target as Element | null
      if (!target?.closest('[data-ui-id="mocheng_prologue"]')) return
      if (target.closest('[data-ui-id="mocheng_prologue_skip"]')) return
      advanceRef.current()
    }
    window.addEventListener("click", onCaptureClick, true)
    return () => {
      window.removeEventListener("click", onCaptureClick, true)
    }
  }, [])

  const lordArt = portraitOf(lord.avatarId, lord.system)

  return (
    <div
      data-ui-id="mocheng_prologue"
      data-step={index}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9001,
        background: SKIN.deepShadow,
        overflow: "hidden",
        cursor: "pointer",
        fontFamily: STYLE.fontValue,
      }}
    >
      {/* 主城底圖：第 2 幕起露，慢推鏡（Ken Burns）。 */}
      <div
        data-ui-id="mocheng_prologue_backdrop"
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: scene.backdrop ? `url(${backdrop})` : "none",
          backgroundSize: "cover",
          backgroundPosition: "center",
          filter: revealed ? "brightness(0.72)" : "brightness(0.5)",
          animation: scene.backdrop ? "mc-kenburns 9s ease-out forwards" : undefined,
          transformOrigin: "58% 62%",
        }}
      />
      {/* 黑邊：第 6 幕拉開，象徵「幕落、入城」。 */}
      <div
        data-ui-id="mocheng_prologue_bar_top"
        style={barStyle("top", revealed, Boolean(scene.reveal))}
      />
      <div
        data-ui-id="mocheng_prologue_bar_bottom"
        style={barStyle("bottom", revealed, Boolean(scene.reveal))}
      />

      {scene.token ? (
        <img
          data-ui-id="mocheng_prologue_token"
          src={asset("/assets/art/intro/mohist_token.png")}
          alt="墨家令牌"
          style={{
            position: "absolute",
            left: "50%",
            top: "34%",
            width: "min(19vw, 168px)",
            transform: "translate(-50%, -50%)",
            animation: "mc-token-pulse 2.4s ease-in-out infinite",
            zIndex: 2,
            pointerEvents: "none",
          }}
        />
      ) : null}

      {scene.heroine ? (
        <img
          data-ui-id="mocheng_prologue_heroine"
          src={TUTORIAL_HEROINE}
          alt="青禾"
          style={{
            position: "absolute",
            left: scene.enter ? "6%" : "3%",
            bottom: 0,
            height: "78%",
            animation: "mc-slide-in 520ms ease-out both",
            zIndex: 2,
            pointerEvents: "none",
          }}
        />
      ) : null}

      {scene.reveal ? (
        <img
          data-ui-id="mocheng_prologue_lord"
          src={lordArt}
          alt={lord.name}
          style={{
            position: "absolute",
            right: "8%",
            bottom: 0,
            height: "72%",
            animation: "mc-slide-in 620ms ease-out both",
            zIndex: 2,
            pointerEvents: "none",
          }}
        />
      ) : null}

      <button
        type="button"
        data-ui-id="mocheng_prologue_skip"
        onPointerDown={(event) => {
          event.stopPropagation()
        }}
        onMouseDown={(event) => {
          event.stopPropagation()
        }}
        onTouchStart={(event) => {
          event.stopPropagation()
        }}
        onClick={(event) => {
          event.stopPropagation()
          finish()
        }}
        style={{
          position: "absolute",
          right: 18,
          top: 16,
          padding: "6px 14px",
          background: SKIN.plaque,
          color: SKIN.skinGold,
          border: `1px solid ${SKIN.skinGold}`,
          fontFamily: STYLE.fontTitle,
          fontSize: 13,
          letterSpacing: 2,
          cursor: "pointer",
          zIndex: 4,
        }}
      >
        跳過劇情
      </button>

      {/* 字幕：底部羊皮紙條，逐字打出；點一下先補齊再進下一幕。 */}
      <div
        data-ui-id="mocheng_prologue_caption"
        style={{
          position: "absolute",
          left: "50%",
          bottom: "13vh",
          transform: "translateX(-50%)",
          width: "min(76vw, 860px)",
          padding: "16px 22px 18px",
          background: SKIN.paper,
          border: `1px solid ${SKIN.cardEdge}`,
          boxShadow: `0 6px 0 ${SKIN.deepShadow}`,
          zIndex: 5,
        }}
      >
        <div
          style={{
            fontFamily: STYLE.fontTitle,
            fontSize: 14,
            letterSpacing: 3,
            color: SKIN.warn,
            marginBottom: 8,
          }}
        >
          {scene.speaker}
          <span style={{ color: SKIN.timer, marginLeft: 12, letterSpacing: 1, fontSize: 12 }}>
            {index + 1} / {scenes.length}
          </span>
        </div>
        <div
          style={{
            fontFamily: STYLE.fontValue,
            fontSize: 18,
            lineHeight: 1.7,
            color: SKIN.ink,
            minHeight: "3.4em",
            animation: "mc-line-rise 220ms ease-out both",
          }}
        >
          {text.slice(0, typed)}
          {typing ? <span style={{ borderBottom: `2px solid ${SKIN.warn}` }}>&nbsp;</span> : null}
        </div>
        <div style={{ textAlign: "right", fontSize: 12, letterSpacing: 1, color: SKIN.timer, marginTop: 6 }}>
          {typing ? "點擊畫面顯示全句" : index < scenes.length - 1 ? "點擊繼續" : "點擊入城"}
        </div>
      </div>
    </div>
  )
}
