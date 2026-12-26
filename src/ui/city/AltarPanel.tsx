/**
 * WP-57B：起神壇面板（羊皮紙／深木／青銅包角，寬度上限 780px，置中於主城可視區）。
 *
 * 三段玩法：
 * ① 建成 Lv.1 即開啟四季天時，Lv.1→Lv.5 線性放大加成幅度（1.0× → 1.6×）。
 * ② 祈天轉季（Lv.3）：扣少量祭品立即切到下一季，冷卻 4 小時（牆鐘持久化）。
 * ③ 香火獻祭（Lv.4–5）：奉獻糧／木／石累積香火值，滿格兌換寶庫道具或啟動神獸祝福。
 *
 * 純展示：所有結算交回 `src/config/altar.ts` 的純函式，由主城寫入存檔。
 */
import type { CSSProperties, ReactNode } from "react"
import { PARCHMENT } from "./skins/parchment/ParchmentUpgradeFrame.tsx"
import {
  ALTAR_BLESSING,
  ALTAR_BLESSING_UNITS,
  ALTAR_INCENSE,
  ALTAR_MAX_LEVEL,
  ALTAR_PRAYER,
  ALTAR_REDEEM_OPTIONS,
  altarLevelOf,
  altarSeasonAmplitude,
  altarUpgradeSpec,
  blessingOf,
  canPray,
  incenseValueOf,
  type BlessingUnit,
  type IncenseKey,
} from "../../config/altar.ts"
import { SEASON_META, formatCountdownHMS, type Season } from "../../config/seasons.ts"
import type { InternalState, ResourceKey } from "../../internal/types.ts"

const SERIF = '"Noto Serif TC", "Source Han Serif TC", "Songti TC", serif'

const LABEL: Record<string, string> = { coin: "刀幣", wood: "木材", stone: "石頭", iron: "生鐵", food: "糧食" }

const OFFER_LABEL: Record<IncenseKey, string> = { food: "奉獻糧食", wood: "奉獻木材", stone: "奉獻石頭" }

function fmt(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

export function AltarPanel({
  internal,
  season,
  scale = 1,
  reason,
  nowMs = Date.now(),
  onConfirm,
  onClose,
  onPray,
  onOffer,
  onRedeem,
  onBless,
}: {
  internal: InternalState
  season: Season
  scale?: number
  /** 升級按鈕的停用原因（null＝可升級）。 */
  reason: string | null
  nowMs?: number
  onConfirm: () => void
  onClose: () => void
  onPray?: () => void
  onOffer?: (key: IncenseKey) => void
  onRedeem?: (optionId: string) => void
  onBless?: (unit: BlessingUnit) => void
}) {
  // WP-57A：內部尺寸與外框同一上限，避免放大時擠壓。
  const s = Math.min(scale, 1)
  const level = altarLevelOf(internal)
  const built = level > 0
  const nextLevel = Math.min(ALTAR_MAX_LEVEL, level + 1)
  const spec = altarUpgradeSpec(nextLevel)
  const amplitude = altarSeasonAmplitude(level)
  const nextAmplitude = altarSeasonAmplitude(nextLevel)
  const meta = SEASON_META[season]
  const prayer = canPray(internal, nowMs)
  const incense = incenseValueOf(internal)
  const blessing = blessingOf(internal, nowMs)

  const box: CSSProperties = {
    boxSizing: "border-box",
    width: Math.round(780 * s),
    maxWidth: "100%",
    maxHeight: "100%",
    padding: Math.round(10 * s),
    background: PARCHMENT.wood,
    boxShadow: `inset 0 0 0 ${Math.round(2 * s)}px ${PARCHMENT.woodHighlight}, inset 0 0 0 ${Math.round(6 * s)}px ${PARCHMENT.wood}`,
    fontFamily: SERIF,
    color: PARCHMENT.ink,
  }

  const paper: CSSProperties = {
    background: `linear-gradient(160deg, ${PARCHMENT.paper} 0%, ${PARCHMENT.paper} 58%, ${PARCHMENT.paperShade} 100%)`,
    boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}`,
    padding: `${Math.round(16 * s)}px ${Math.round(22 * s)}px`,
    overflowY: "auto",
    maxHeight: "100%",
  }

  const cell: CSSProperties = {
    background: PARCHMENT.statCell,
    boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}`,
    padding: `${Math.round(6 * s)}px ${Math.round(8 * s)}px`,
    fontSize: Math.round(12 * s),
  }

  const sectionTitle: CSSProperties = {
    fontSize: Math.round(13 * s),
    letterSpacing: Math.round(2 * s),
    color: PARCHMENT.wood,
    margin: `${Math.round(12 * s)}px 0 ${Math.round(6 * s)}px`,
  }

  const button = (on: boolean): CSSProperties => ({
    minHeight: Math.round(34 * s),
    background: on ? PARCHMENT.buttonOn : PARCHMENT.buttonOff,
    color: on ? PARCHMENT.paper : PARCHMENT.paperShade,
    border: 0,
    fontFamily: SERIF,
    fontSize: Math.round(13 * s),
    letterSpacing: Math.round(1 * s),
    cursor: on ? "pointer" : "not-allowed",
    boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.gold}`,
    padding: `0 ${Math.round(10 * s)}px`,
  })

  const lockNote = (unlockLevel: number, children: ReactNode) =>
    level >= unlockLevel ? (
      children
    ) : (
      <div style={{ ...cell, color: PARCHMENT.timer }}>🔒 神壇 Lv.{unlockLevel} 解鎖</div>
    )

  return (
    <section data-ui-id="altar_panel" style={box}>
      <div style={paper}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: Math.round(10 * s) }}>
          <div
            data-ui-id="altar_panel_plaque"
            style={{
              minWidth: Math.round(220 * s),
              padding: `${Math.round(5 * s)}px ${Math.round(30 * s)}px`,
              background: PARCHMENT.plaque,
              color: PARCHMENT.gold,
              fontSize: Math.round(18 * s),
              letterSpacing: Math.round(3 * s),
              textAlign: "center",
              clipPath: "polygon(7% 0, 93% 0, 100% 50%, 93% 100%, 7% 100%, 0 50%)",
              boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.bronzeEdge}`,
            }}
          >
            起神壇
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: Math.round(10 * s) }}>
          <span
            data-ui-id="altar_panel_level"
            style={{
              fontSize: Math.round(13 * s),
              padding: `${Math.round(1 * s)}px ${Math.round(8 * s)}px`,
              background: PARCHMENT.statCell,
              boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}`,
            }}
          >
            {built ? `Lv.${level}` : "未興建"}
            {built && level < ALTAR_MAX_LEVEL ? ` → Lv.${nextLevel}` : ""}
          </span>
          <span style={{ fontSize: Math.round(12 * s), color: PARCHMENT.value }}>
            天時加成幅度 {amplitude.toFixed(2)}×
            {built && level < ALTAR_MAX_LEVEL ? ` → ${nextAmplitude.toFixed(2)}×` : ""}
          </span>
          <button
            type="button"
            data-ui-id="altar_panel_close"
            onClick={onClose}
            title="關閉"
            style={{
              marginLeft: "auto",
              width: Math.round(28 * s),
              height: Math.round(28 * s),
              background: PARCHMENT.paper,
              color: PARCHMENT.wood,
              border: 0,
              boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.gold}, inset 0 0 0 ${Math.round(3 * s)}px ${PARCHMENT.wood}`,
              fontFamily: SERIF,
              fontSize: Math.round(13 * s),
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>

        {/* ① 四季天時 */}
        <div style={sectionTitle}>四季天時</div>
        <div data-ui-id="altar_season_note" style={cell}>
          {built ? (
            <>
              <div style={{ fontSize: Math.round(13 * s), color: PARCHMENT.value }}>{meta.title}</div>
              {meta.effects.map((effect) => (
                <div key={effect} style={{ lineHeight: 1.5 }}>
                  · {effect}（幅度 {amplitude.toFixed(2)}×）
                </div>
              ))}
            </>
          ) : (
            <div style={{ color: PARCHMENT.timer }}>神壇未立，天時不應：建成前只顯示季節名稱，季節加成不生效。</div>
          )}
        </div>

        {/* 升級／興建 */}
        <div style={sectionTitle}>{built ? "神壇升級" : "興建神壇"}</div>
        {level >= ALTAR_MAX_LEVEL ? (
          <div data-ui-id="altar_max_note" style={cell}>
            神壇已達 Lv.{ALTAR_MAX_LEVEL}，天時庇佑圓滿。
          </div>
        ) : (
          <>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(auto-fit, minmax(${Math.round(110 * s)}px, 1fr))`,
                gap: Math.round(8 * s),
              }}
            >
              {(Object.entries(spec.cost) as [ResourceKey, number][]).map(([key, need]) => {
                const have = Math.floor(internal.resources[key] ?? 0)
                const short = have < need
                return (
                  <div
                    key={key}
                    data-ui-id={`altar_cost_${key}`}
                    style={{
                      ...cell,
                      boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${short ? PARCHMENT.warn : PARCHMENT.woodHighlight}`,
                    }}
                  >
                    <div style={{ fontSize: Math.round(10 * s) }}>{LABEL[key] ?? key}</div>
                    <div style={{ fontSize: Math.round(13 * s), fontWeight: 700, color: short ? PARCHMENT.warn : PARCHMENT.value }}>
                      {need.toLocaleString()}
                      {short ? " · 不足" : ""}
                    </div>
                  </div>
                )
              })}
              <div style={cell}>
                <div style={{ fontSize: Math.round(10 * s) }}>建造工時</div>
                <div style={{ fontSize: Math.round(13 * s), fontWeight: 700, color: PARCHMENT.value }}>{fmt(spec.seconds)}</div>
              </div>
            </div>
            <button
              type="button"
              data-ui-id="altar_build_confirm"
              disabled={Boolean(reason)}
              onClick={reason ? undefined : onConfirm}
              style={{
                ...button(!reason),
                width: "100%",
                marginTop: Math.round(10 * s),
                minHeight: Math.round(40 * s),
                fontSize: Math.round(15 * s),
                letterSpacing: Math.round(4 * s),
              }}
            >
              {reason ?? (built ? `開始營造（升至 Lv.${nextLevel}）` : "開始營造（起神壇）")}
            </button>
          </>
        )}

        {/* ② 祈天轉季 */}
        <div style={sectionTitle}>祈天轉季</div>
        {lockNote(
          ALTAR_PRAYER.unlockLevel,
          <div data-ui-id="altar_prayer" style={{ display: "flex", alignItems: "center", gap: Math.round(10 * s), flexWrap: "wrap" }}>
            <span style={{ fontSize: Math.round(12 * s) }}>
              祭品：糧食 {ALTAR_PRAYER.cost.food}、木材 {ALTAR_PRAYER.cost.wood}、石頭 {ALTAR_PRAYER.cost.stone}
            </span>
            <button
              type="button"
              data-ui-id="altar_pray_confirm"
              disabled={!prayer.ok}
              onClick={prayer.ok ? onPray : undefined}
              style={{ ...button(prayer.ok), marginLeft: "auto" }}
            >
              {prayer.reason === "cooldown"
                ? `冷卻中 ${formatCountdownHMS(prayer.remainingMs)}`
                : prayer.reason === "not-enough-resource"
                  ? "祭品不足"
                  : "祈天轉季"}
            </button>
          </div>,
        )}

        {/* ③ 香火獻祭 */}
        <div style={sectionTitle}>香火獻祭</div>
        {lockNote(
          ALTAR_INCENSE.unlockLevel,
          <>
            <div style={{ display: "flex", gap: Math.round(8 * s), flexWrap: "wrap" }}>
              {(["food", "wood", "stone"] as IncenseKey[]).map((key) => {
                const have = Math.floor(internal.resources[key] ?? 0)
                const need = ALTAR_INCENSE.offer[key] ?? 0
                const on = have >= need
                return (
                  <button
                    key={key}
                    type="button"
                    data-ui-id={`altar_offer_${key}`}
                    disabled={!on}
                    onClick={on ? () => onOffer?.(key) : undefined}
                    style={button(on)}
                  >
                    {OFFER_LABEL[key]} {need.toLocaleString()}
                  </button>
                )
              })}
              <span
                data-ui-id="altar_incense_value"
                style={{ marginLeft: "auto", alignSelf: "center", fontSize: Math.round(12 * s), color: PARCHMENT.value }}
              >
                香火 {incense}／{ALTAR_INCENSE.full}
              </span>
            </div>
            <div
              data-ui-id="altar_incense_bar"
              style={{
                marginTop: Math.round(6 * s),
                height: Math.round(10 * s),
                background: PARCHMENT.insetLight,
                boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}`,
              }}
            >
              <div style={{ width: `${Math.round((incense / ALTAR_INCENSE.full) * 100)}%`, height: "100%", background: PARCHMENT.value }} />
            </div>
            <div style={{ display: "flex", gap: Math.round(8 * s), flexWrap: "wrap", marginTop: Math.round(8 * s) }}>
              {ALTAR_REDEEM_OPTIONS.map((option) => {
                const on = incense >= ALTAR_INCENSE.full
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-ui-id={`altar_redeem_${option.id}`}
                    disabled={!on}
                    onClick={on ? () => onRedeem?.(option.id) : undefined}
                    title={option.desc}
                    style={button(on)}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
            <div style={{ marginTop: Math.round(10 * s) }}>
              {lockNote(
                ALTAR_BLESSING.unlockLevel,
                <div data-ui-id="altar_blessing">
                  <div style={{ fontSize: Math.round(12 * s), marginBottom: Math.round(6 * s) }}>
                    神獸祝福：指定兵種於 {Math.round(ALTAR_BLESSING.durationMs / 3600000)} 小時內攻防各 +
                    {Math.round(ALTAR_BLESSING.atk * 100)}%（消耗滿格香火）。
                  </div>
                  <div style={{ display: "flex", gap: Math.round(6 * s), flexWrap: "wrap" }}>
                    {ALTAR_BLESSING_UNITS.map((unit) => {
                      const on = incense >= ALTAR_INCENSE.full
                      return (
                        <button
                          key={unit.id}
                          type="button"
                          data-ui-id={`altar_bless_${unit.id}`}
                          disabled={!on}
                          onClick={on ? () => onBless?.(unit.id) : undefined}
                          style={button(on)}
                        >
                          {unit.label}
                        </button>
                      )
                    })}
                  </div>
                  {blessing ? (
                    <div
                      data-ui-id="altar_blessing_active"
                      style={{ fontSize: Math.round(12 * s), color: PARCHMENT.value, marginTop: Math.round(6 * s) }}
                    >
                      現有祝福：{ALTAR_BLESSING_UNITS.find((item) => item.id === blessing.unit)?.label ?? blessing.unit} · 餘{" "}
                      {formatCountdownHMS(blessing.remainingMs)}
                    </div>
                  ) : null}
                </div>,
              )}
            </div>
          </>,
        )}
      </div>
    </section>
  )
}
