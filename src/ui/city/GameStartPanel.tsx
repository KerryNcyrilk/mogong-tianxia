import { useEffect, useState } from "react"
import { SKIN, STYLE } from "./tokens.ts"
import { GAME_START_ART, GAME_START_CROWN } from "../../art/gameStartArt.ts"
import { LordIntroBurnOverlay } from "./LordIntroBurnOverlay.tsx"
import { shouldPlayIntro } from "./lordIntro.ts"
import {
  DEFAULT_MONARCH,
  MONARCH_AVATARS,
  monarchBonusFor,
  MONARCH_NAME_MAX,
  clampMonarchName,
  rollMonarchName,
  type Monarch,
} from "../../config/monarch.ts"

/**
 * 開局立號（全屏電影版）：清晨山城城牆上三位君主全身企位，選中者金框光效，
 * 頭上加金冠與「已選定」牌（跟隨選擇、按各人框頂定位）。
 * 底圖為無金框、無底欄、無名號框／開局掣版本嵌入，選中金框只疊在所選君主，
 * 互動熱區、名號輸入與開局掣以百分比疊在底圖對應位置，舞台保持底圖比例，
 * 窄屏以 letterbox 收放，熱區永遠對位。
 *
 * 三位視覺君主對應既有 MONARCH_AVATARS（不新增存檔欄位）：
 * 左藍衣謀士 = 公輸般 g75_03（strategist）、中金甲君主 = 墨翟 g75_01
 * （commander，預設）、右黑甲猛將 = 禽滑釐 g75_02（commander）。
 * 確認後由 CityScreen 關閉本面板，隨即顯示墨氏·青禾新手引導第一步。
 */
// 金框按每位君主實際身高大細逐個量度（頭頂至腳底，底圖百分比），不統一高度：
// 左藍衣頭飾 y27.0%–腳 85.1%（高 58.1%）、中金甲紅纓 y24.0%–85.6%（高 61.6%，最高）、
// 右黑甲 y28.7%–85.5%（高 56.8%，最矮）；框上下各留 0.5% 呼吸位。
const STAGE_LORDS: readonly { avatarId: string; left: string; top: string; width: string; height: string }[] = [
  { avatarId: "g75_03", left: "16.5%", top: "26.5%", width: "16%", height: "59.1%" },
  { avatarId: "g75_01", left: "41%", top: "23.5%", width: "18%", height: "62.6%" },
  { avatarId: "g75_02", left: "67.5%", top: "28.2%", width: "16.5%", height: "57.8%" },
]

/** 開場前奏只看一次；新局重置時一併清除（見 newGameReset.ts）。 */
const CINEMATIC_KEY = "mogong.cinematic.v1"

function cinematicSeen(): boolean {
  try {
    return localStorage.getItem(CINEMATIC_KEY) === "seen"
  } catch {
    return true
  }
}

export function GameStartPanel({
  onConfirm,
  dev = false,
  replayIntro = 0,
}: {
  onConfirm: (monarch: Monarch) => void
  dev?: boolean
  /** WP-69／WP-84：主城「重開新局」後要再播一次開場；不靠網址參數也能強制重播。
   * 由 boolean 改為遞增序號：連按兩次重開局（立號面板已開著時）亦要重播。 */
  replayIntro?: number
}) {
  const [name, setName] = useState(DEFAULT_MONARCH.name)
  // WP-63C：玩家未自行改過名號時，選主公即跟隨該主公本名（公輸般／墨翟／禽滑釐）；
  // 一旦手動輸入或按隨機古名即視為 override，之後換主公不再覆寫。
  const [nameEdited, setNameEdited] = useState(false)
  // 未選定主公唔俾過：初始無選中、無金框金冠，確認掣停用直至揀咗一位。
  const [avatarId, setAvatarId] = useState<string | null>(null)
  // WP-67 開場燃燒轉場：正式首次進場自動播一次；dev 下不自動播（免得擋 e2e）。
  // `?intro=1` 可強制重播方便調參；素材缺失／超時會自行降級，直接進選角。
  const urlIntro = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("intro")
  const forceIntro = urlIntro || replayIntro > 0
  const [burn, setBurn] = useState(() => (dev ? forceIntro : shouldPlayIntro(cinematicSeen(), forceIntro)))
  // WP-75／WP-84：立號面板已經開著時再按「重開新局」，replayIntro 序號 +1 亦要重播，
  // 唔可以只靠 mount 初值（之前正是這樣，玩家按了完全冇反應）。
  useEffect(() => {
    if (replayIntro > 0) setBurn(true)
  }, [replayIntro])
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [prompt, setPrompt] = useState<{ key: number; text: string }>({ key: 0, text: "" })
  const picked = avatarId ? MONARCH_AVATARS.find((item) => item.avatarId === avatarId) ?? null : null
  const nameReady = clampMonarchName(name).length >= 1
  // WP-63C：直向窄屏（< 760px）舞台只剩 260px 高，三君主木牌與名號欄必然互疊，
  // 故舞台只留人物與選中金框，名號／加成／立號掣改由舞台下方獨立操作區顯示。
  const [portraitNarrow, setPortraitNarrow] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 760 && window.innerHeight > window.innerWidth,
  )
  useEffect(() => {
    const onResize = () => setPortraitNarrow(window.innerWidth < 760 && window.innerHeight > window.innerWidth)
    window.addEventListener("resize", onResize)
    window.addEventListener("orientationchange", onResize)
    return () => {
      window.removeEventListener("resize", onResize)
      window.removeEventListener("orientationchange", onResize)
    }
  }, [])

  // 低於 900px 寬（手機橫屏、小平板）時舞台僅約 585px 寬，百分比定位的木牌與按鈕
  // 會被壓成逐字直排；切換 compact 字級與比例，保文字可讀。
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && window.innerWidth < 900)
  useEffect(() => {
    const onResize = () => setCompact(window.innerWidth < 900)
    window.addEventListener("resize", onResize)
    window.addEventListener("orientationchange", onResize)
    return () => {
      window.removeEventListener("resize", onResize)
      window.removeEventListener("orientationchange", onResize)
    }
  }, [])

  const ready = Boolean(picked) && nameReady
  const nudgeSelect = () => { if (!picked) setPrompt((p) => ({ key: p.key + 1, text: "選擇一位主公，方可立號開局" })) }
  const nudgeName = () => setPrompt((p) => ({ key: p.key + 1, text: "請輸入名號" }))

  return (
    <div
      data-ui-id="game_start_panel"
      style={{
        position: "absolute",
        inset: 0,
        display: portraitNarrow ? "flex" : "grid",
        ...(portraitNarrow
          ? { flexDirection: "column", justifyContent: "center", alignItems: "center", gap: 14 }
          : { placeItems: "center" }),
        backgroundColor: STYLE.border,
        fontFamily: STYLE.fontTitle,
        color: STYLE.text,
        overflow: "hidden",
      }}
    >
      {/* 寬螢幕（16:9 等）下舞台按底圖 3:2 收放，左右本會留黑邊；
          此層以同一張底圖 cover + 虛化壓暗補滿四周，舞台再壓內陰影過渡，不再出現硬黑條。 */}
      <div
        aria-hidden
        data-ui-id="game_start_backdrop_art"
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: `url(${GAME_START_ART})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
          filter: "blur(22px) brightness(0.88)",
          zIndex: 0,
        }}
      />
      <div
        data-ui-id="game_start_stage"
        style={{
          position: "relative",
          width: portraitNarrow ? "100%" : "min(100%, calc(100vh * 1.5))",
          aspectRatio: "1440 / 960",
          maxHeight: portraitNarrow ? "none" : "100%",
          flexShrink: 0,
          backgroundImage: `url(${GAME_START_ART})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
          zIndex: 1,
          boxShadow: `0 0 ${Math.round(20)}px 0 ${STYLE.border}`,
        }}
      >
        {/* 標題已在底圖（開局立號雙龍金字）；保留 plaque id 供檢查定位 */}
        <span data-ui-id="game_start_plaque" style={{ position: "absolute", left: "38%", top: "2%", width: "24%", height: "10%" }} />
        <span data-ui-id="game_start_header" style={{ position: "absolute", left: "28%", top: "1%", width: "44%", height: "13%" }} />

        <style>{`@keyframes gameStartShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}@keyframes gameStartCrownFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}@keyframes gameStartRingPulse{0%,100%{transform:translateX(-50%) scaleX(1)}50%{transform:translateX(-50%) scaleX(1.06)}}`}</style>
        {prompt.key > 0 && prompt.text ? (
          <div
            key={prompt.key}
            data-ui-id="game_start_select_prompt"
            role="alert"
            style={{
              position: "absolute", left: "50%", top: "16%", transform: "translateX(-50%)",
              background: SKIN.card, color: SKIN.skinGold, border: `1px solid ${SKIN.skinGold}`,
              padding: "6px 18px", fontFamily: STYLE.fontTitle,
              fontSize: "clamp(12px, 1.6vw, 18px)", letterSpacing: "0.18em", whiteSpace: "nowrap", zIndex: 5,
            }}
          >
            {prompt.text}
          </div>
        ) : null}
        <div data-ui-id="game_start_avatars">
          {STAGE_LORDS.map((lord) => {
            const row = MONARCH_AVATARS.find((item) => item.avatarId === lord.avatarId) ?? MONARCH_AVATARS[0]!
            const active = row.avatarId === avatarId
            const hovered = row.avatarId === hoverId && !active
            const focusId = hoverId ?? avatarId
            const dimmed = Boolean(focusId) && focusId !== row.avatarId
            const lit = active || hovered
            return (
              <button
                key={row.avatarId}
                type="button"
                data-ui-id={`game_start_avatar_${row.avatarId}`}
                data-picked={active ? "1" : "0"}
                aria-label={`選擇君主形貌：${row.name}`}
                onClick={() => {
                  setAvatarId(row.avatarId)
                  setHoverId(null)
                  if (!nameEdited) setName(row.name)
                  setPrompt((p) => ({ ...p, text: "" }))
                }}
                onMouseEnter={() => setHoverId(row.avatarId)}
                onMouseLeave={() => setHoverId(null)}
                onFocus={() => setHoverId(row.avatarId)}
                onBlur={() => setHoverId(null)}
                onTouchStart={() => setHoverId(row.avatarId)}
                style={{
                  position: "absolute",
                  left: lord.left,
                  top: lord.top,
                  width: lord.width,
                  height: lord.height,
                  background: "transparent",
                  border: "none",
                  outline: "none",
                  boxShadow: "none",
                  transition: "all 0.25s ease",
                  cursor: "pointer",
                  padding: 0,
                  animation: !picked && prompt.key > 0 ? "gameStartShake 0.3s ease 2" : undefined,
                }}
              >
                {/* 暖光暈：選中／hover 時人物背後透光，唔用生硬全框 */}
                <span aria-hidden="true" style={{ position: "absolute", left: "-18%", right: "-18%", top: "-4%", bottom: "2%", pointerEvents: "none", transition: "all 0.25s ease", background: lit ? `radial-gradient(ellipse at 50% 42%, color-mix(in srgb, ${STYLE.complete} ${active ? 34 : 22}%, transparent) 0%, transparent 68%)` : "transparent" }} />
                {/* 非焦點人物壓暗，突出選擇感；唔遮標題同名號 UI */}
                <span aria-hidden="true" style={{ position: "absolute", inset: "-2% -6%", pointerEvents: "none", transition: "all 0.25s ease", background: dimmed ? `radial-gradient(ellipse at 50% 46%, color-mix(in srgb, ${STYLE.border} 46%, transparent) 0%, color-mix(in srgb, ${STYLE.border} 28%, transparent) 58%, transparent 78%)` : "transparent" }} />
                {/* 四角金括號：取代完整矩形框，hover 縮入、選中定位 */}
                {([["0","0","Top","Left"],["0","auto","Top","Right"],["auto","0","Bottom","Left"],["auto","auto","Bottom","Right"]] as const).map(([t,l,v,h],i) => (
                  <span key={i} aria-hidden="true" style={{ position: "absolute", top: t === "0" ? 0 : undefined, bottom: t === "auto" ? 0 : undefined, left: l === "0" ? 0 : undefined, right: l === "auto" ? 0 : undefined, width: active ? 34 : 26, height: active ? 34 : 26, pointerEvents: "none", transition: "all 0.25s ease", transform: lit ? "translate(0,0)" : `translate(${h === "Left" ? -8 : 8}px, ${v === "Top" ? -8 : 8}px)`, borderTop: v === "Top" ? `3px solid ${lit ? SKIN.skinGold : "transparent"}` : undefined, borderBottom: v === "Bottom" ? `3px solid ${lit ? SKIN.skinGold : "transparent"}` : undefined, borderLeft: h === "Left" ? `3px solid ${lit ? SKIN.skinGold : "transparent"}` : undefined, borderRight: h === "Right" ? `3px solid ${lit ? SKIN.skinGold : "transparent"}` : undefined, filter: lit ? `drop-shadow(0 0 5px ${STYLE.complete})` : undefined }} />
                ))}
                {/* 腳下金光環 */}
                <span aria-hidden="true" style={{ position: "absolute", left: "50%", bottom: "8.5%", width: active ? "112%" : "96%", height: "6%", borderRadius: "50%", pointerEvents: "none", transition: "all 0.25s ease", transform: "translateX(-50%)", border: `3px solid ${lit ? SKIN.skinGold : "transparent"}`, background: lit ? `radial-gradient(ellipse at center, color-mix(in srgb, ${STYLE.complete} ${active ? 42 : 26}%, transparent) 0%, transparent 72%)` : "transparent", boxShadow: lit ? `0 0 18px ${STYLE.complete}` : "none", animation: active ? "gameStartRingPulse 2.2s ease-in-out infinite" : undefined }} />
                {active ? (
                  <span
                    data-ui-id="game_start_crown"
                    aria-hidden="true"
                    style={{
                      position: "absolute",
                      left: "50%",
                      bottom: "calc(100% + 6px)",
                      transform: "translateX(-50%)",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 2,
                      pointerEvents: "none",
                      animation: "gameStartCrownFloat 2.4s ease-in-out infinite",
                    }}
                  >
                    <img
                      src={GAME_START_CROWN}
                      alt=""
                      draggable={false}
                      style={{
                        width: "clamp(44px, 4.2vw, 62px)",
                        height: "auto",
                        display: "block",
                        filter: `drop-shadow(0 0 8px ${STYLE.complete}) drop-shadow(0 2px 4px ${STYLE.border})`,
                      }}
                    />
                    <span
                      style={{
                        background: SKIN.card,
                        color: SKIN.skinGold,
                        border: `1px solid ${SKIN.skinGold}`,
                        padding: "2px 12px",
                        fontFamily: STYLE.fontTitle,
                        fontSize: "clamp(10px, 1.3vw, 14px)",
                        letterSpacing: "0.24em",
                        whiteSpace: "nowrap",
                      }}
                    >
                      已選定
                    </span>
                  </span>
                ) : null}
                <span
                  data-ui-id={active ? "game_start_bonus" : undefined}
                  style={{
                    position: "absolute",
                    left: "50%",
                    bottom: "1%",
                    transform: `translateX(-50%) translateY(${lit ? -4 : 0}px)`,
                    transition: "all 0.25s ease",
                    display: portraitNarrow ? "none" : "block",
                    background: SKIN.card,
                    color: lit ? SKIN.skinGold : STYLE.textMuted,
                    border: `1px solid ${lit ? SKIN.skinGold : STYLE.border}`,
                    boxShadow: lit ? `0 4px 14px ${STYLE.border}, 0 0 10px ${STYLE.complete}` : "none",
                    padding: compact ? "1px 3px" : "2px 8px",
                    fontFamily: STYLE.fontTitle,
                    fontSize: compact ? "10px" : "clamp(9px, 1.4vw, 15px)",
                    letterSpacing: compact ? "0.02em" : "0.12em",
                    whiteSpace: "normal",
                    maxWidth: compact ? "100%" : "92%",
                    boxSizing: "border-box",
                    textAlign: "center",
                    lineHeight: 1.35,
                  }}
                >
                  <span style={{ display: "block", whiteSpace: "nowrap" }}>
                    {row.name} · {monarchBonusFor(row.avatarId).title}
                  </span>
                  <span style={{ display: "block", fontSize: compact ? "8px" : "clamp(8px, 1vw, 11px)", letterSpacing: compact ? "0.02em" : "0.06em", lineHeight: compact ? 1.25 : 1.35, color: lit ? SKIN.skinGold : STYLE.textMuted }}>
                    {monarchBonusFor(row.avatarId).text}
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        {/* 名號輸入：疊在石台階梯中央，不遮人物面部 */}
        <input
          data-ui-id="game_start_name_input"
          value={name}
          maxLength={MONARCH_NAME_MAX}
          onChange={(event) => { const v = clampMonarchName(event.target.value); setName(v); setNameEdited(Boolean(v)); if (v) setPrompt((p) => ({ ...p, text: "" })) }}
          onClick={nudgeSelect}
          placeholder="1–8 字"
          aria-label="君主名號"
          style={{
            position: "absolute",
            display: portraitNarrow ? "none" : "block",
            left: compact ? "36%" : "38%",
            top: "88.2%",
            width: compact ? "24%" : "20%",
            height: "4.2%",
            boxSizing: "border-box",
            background: SKIN.card,
            color: SKIN.skinGold,
            border: `1px solid ${STYLE.gold}`,
            outline: "none",
            fontFamily: STYLE.fontTitle,
            fontSize: compact ? "13px" : "clamp(13px, 1.8vw, 22px)",
            letterSpacing: compact ? "0.08em" : "0.2em",
            textAlign: "center",
            padding: compact ? "0 2px" : "0 8px",
          }}
        />
        <button
          type="button"
          data-ui-id="game_start_name_random"
          onClick={() => { setName(rollMonarchName()); setNameEdited(true) }}
          style={{
            position: "absolute",
            display: portraitNarrow ? "none" : "block",
            left: compact ? "61.5%" : "58.5%",
            top: "88.2%",
            width: compact ? "14%" : "7%",
            minWidth: compact ? "0" : "clamp(40px, 7%, 64px)",
            height: "4.2%",
            background: STYLE.panelRaise,
            color: STYLE.text,
            border: `1px solid ${STYLE.gold}`,
            fontFamily: STYLE.fontTitle,
            fontSize: compact ? "9px" : "clamp(10px, 1.1vw, 13px)",
            letterSpacing: compact ? "0" : undefined,
            cursor: "pointer",
            padding: 0,
            whiteSpace: "nowrap",
          }}
        >
          {compact ? "隨機" : "隨機古名"}
        </button>
        <span
          data-ui-id="game_start_name_count"
          style={{
            position: "absolute",
            display: portraitNarrow ? "none" : "block",
            left: compact ? "33%" : "35%",
            top: "89.3%",
            fontFamily: STYLE.fontValue,
            fontSize: compact ? "8px" : "clamp(9px, 1vw, 12px)",
            color: STYLE.textMuted,
          }}
        >
          {Array.from(clampMonarchName(name)).length}/{MONARCH_NAME_MAX}
        </span>

        {/* 立號開局：疊在石台底部中央；確認後直入女俠引導 */}
        <button
          type="button"
          data-ui-id="game_start_confirm"
          aria-disabled={!ready}
          onClick={() => {
            if (!picked) { nudgeSelect(); return }
            if (!nameReady) { nudgeName(); return }
            onConfirm({ name: clampMonarchName(name), avatarId: picked.avatarId, system: picked.system })
          }}
          style={{
            position: "absolute",
            display: portraitNarrow ? "none" : "block",
            left: compact ? "27%" : "40%",
            top: "93.2%",
            width: compact ? "46%" : "20%",
            minWidth: compact ? "0" : "clamp(96px, 20%, 180px)",
            height: "5.2%",
            background: ready ? SKIN.buttonOn : STYLE.queued,
            color: ready ? SKIN.insetLight : STYLE.textMuted,
            border: `2px solid ${ready ? SKIN.skinGold : STYLE.border}`,
            boxShadow: ready ? `0 0 16px ${STYLE.complete}` : "none",
            fontFamily: STYLE.fontTitle,
            fontSize: compact ? "14px" : "clamp(14px, 2vw, 24px)",
            letterSpacing: compact ? "0.08em" : "0.24em",
            cursor: ready ? "pointer" : "not-allowed",
            padding: 0,
          }}
        >
          {!picked ? "請先選擇主公" : !nameReady ? "請輸入名號" : "立號開局"}
        </button>
        {dev ? (
          <button
            type="button"
            data-ui-id="game_start_skip"
            onClick={() => onConfirm({ ...DEFAULT_MONARCH, name: clampMonarchName(name) || DEFAULT_MONARCH.name })}
            style={{
              position: "absolute",
              right: "2%",
              top: "2%",
              minWidth: 96,
              height: 34,
              background: STYLE.panelRaise,
              color: STYLE.text,
              border: `1px solid ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            略過（測試）
          </button>
        ) : null}
        {dev ? (
          <button
            type="button"
            data-ui-id="game_start_cinematic_replay"
            onClick={() => setBurn(true)}
            style={{
              position: "absolute",
              right: "2%",
              top: "7%",
              minWidth: 96,
              height: 34,
              background: STYLE.panelRaise,
              color: STYLE.text,
              border: `1px solid ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            重播開場
          </button>
        ) : null}
      </div>
      {portraitNarrow ? (
        <div
          data-ui-id="game_start_mobile_panel"
          style={{
            position: "relative",
            zIndex: 2,
            width: "100%",
            padding: "0 18px 8px",
            boxSizing: "border-box",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 13, letterSpacing: 1.5, color: picked ? SKIN.skinGold : STYLE.textMuted }}>
            {picked ? `${picked.name} · ${monarchBonusFor(picked.avatarId).title}` : "點上方君主以選主公"}
          </div>
          <div style={{ fontSize: 11, lineHeight: 1.6, color: picked ? STYLE.text : STYLE.textMuted }}>
            {picked ? monarchBonusFor(picked.avatarId).text : "三位主公加成不同，選定後即套用至新局"}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 2 }}>
            <input
              data-ui-id="game_start_name_input_mobile"
              value={name}
              maxLength={MONARCH_NAME_MAX}
              onChange={(event) => { const v = clampMonarchName(event.target.value); setName(v); setNameEdited(Boolean(v)); if (v) setPrompt((p) => ({ ...p, text: "" })) }}
              onClick={nudgeSelect}
              placeholder="1–8 字"
              aria-label="君主名號"
              style={{
                width: 150,
                height: 40,
                boxSizing: "border-box",
                background: SKIN.card,
                color: SKIN.skinGold,
                border: `1px solid ${STYLE.gold}`,
                outline: "none",
                fontFamily: STYLE.fontTitle,
                fontSize: 14,
                letterSpacing: "0.1em",
                textAlign: "center",
                padding: "0 6px",
              }}
            />
            <button
              type="button"
              data-ui-id="game_start_name_random_mobile"
              onClick={() => { setName(rollMonarchName()); setNameEdited(true) }}
              style={{
                height: 40,
                padding: "0 12px",
                background: STYLE.panelRaise,
                color: STYLE.text,
                border: `1px solid ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              隨機古名
            </button>
            <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}>
              {Array.from(clampMonarchName(name)).length}/{MONARCH_NAME_MAX}
            </span>
          </div>
          <button
            type="button"
            data-ui-id="game_start_confirm_mobile"
            aria-disabled={!ready}
            onClick={() => {
              if (!picked) { nudgeSelect(); return }
              if (!nameReady) { nudgeName(); return }
              onConfirm({ name: clampMonarchName(name), avatarId: picked.avatarId, system: picked.system })
            }}
            style={{
              marginTop: 2,
              width: "100%",
              maxWidth: 340,
              height: 46,
              background: ready ? SKIN.buttonOn : STYLE.queued,
              color: ready ? SKIN.insetLight : STYLE.textMuted,
              border: `2px solid ${ready ? SKIN.skinGold : STYLE.border}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 15,
              letterSpacing: "0.1em",
              cursor: ready ? "pointer" : "not-allowed",
              padding: 0,
            }}
          >
            {!picked ? "請先選擇主公" : !nameReady ? "請輸入名號" : "立號開局"}
          </button>
        </div>
      ) : null}
      {burn ? (
        <LordIntroBurnOverlay
          onComplete={() => {
            setBurn(false)
            try {
              localStorage.setItem(CINEMATIC_KEY, "seen")
            } catch {
              /* 私密模式下寫入失敗不影響進場 */
            }
          }}
        />
      ) : null}
    </div>
  )
}
