import { STYLE } from "../city/tokens.ts"
import { HUD } from "../city/hudAssets.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { RECRUIT_BATCH, troopCapOf } from "../../demo/recruit.ts"
import { priceRecruit } from "../../dev/devOverrides.ts"
import type { RosterState } from "../../general/types.ts"
import type { InternalState } from "../../internal/types.ts"

/** B7 §2.1 徵兵：每 100 兵扣刀幣 300／糧 120／人口 1，受人口上限與兵種上限約束。 */
export function RecruitPanel({
  roster,
  internal,
  notice,
  onRecruit,
  onClose,
}: {
  roster: RosterState
  internal: InternalState
  notice: string
  onRecruit: (unit: string, amount: number) => void
  onClose: () => void
}) {
  return (
    <div
      data-ui-id="recruit_panel"
      style={{
        width: 560,
        maxWidth: "100%",
        maxHeight: "100%",
        overflow: "auto",
        background: STYLE.panel,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        fontSize: 12,
        padding: 12,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "2px 8px",
          backgroundImage: `url(${HUD.modalHeader})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
        }}
      >
        <span style={{ color: STYLE.border, fontSize: 14 }}>點兵場 ｜ 徵兵</span>
        <button
          type="button"
          onClick={onClose}
          style={{
            marginLeft: "auto",
            minWidth: 64,
            minHeight: 32,
            background: STYLE.panelRaise,
            color: STYLE.text,
            border: 0,
            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
            fontFamily: STYLE.fontValue,
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          收兵
        </button>
      </div>
      <p style={{ margin: "6px 0 10px", color: STYLE.textMuted, lineHeight: 1.6 }}>
        每 {RECRUIT_BATCH} 兵造價各兵種不同（盾／騎另扣生鐵）；神獸上限 20，其餘＝人口上限×4。存糧{" "}
        {Math.floor(internal.resources.food)}　刀幣 {Math.floor(internal.resources.coin)}　人口 {Math.floor(internal.resources.pop)}
      </p>
      {GENERAL_CONFIG.troops.map((troupe) => {
        const current = Math.floor(roster.troops[troupe.id] ?? 0)
        const cap = troopCapOf(INTERNAL_CONFIG, troupe.id)
        const quote = priceRecruit(troupe.id, 1)
        return (
          <div
            key={troupe.id}
            data-troop-id={troupe.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              minHeight: 36,
              borderBottom: `1px solid ${STYLE.border}`,
            }}
          >
            <span style={{ width: 48 }}>{troupe.name}</span>
            <span style={{ width: 110, fontFamily: STYLE.fontValue }}>
              {current}／{Number.isFinite(cap) ? cap : "∞"}
            </span>
            <span style={{ color: STYLE.textMuted }}>最多 {RECRUIT_BATCH * 5}</span>
            <span style={{ color: STYLE.complete, fontFamily: STYLE.fontValue, fontSize: 11 }}>
              每 {RECRUIT_BATCH}：刀幣 {quote.coin} 糧 {quote.food}
              {quote.iron > 0 ? ` 鐵 ${quote.iron}` : ""}
            </span>
            {[RECRUIT_BATCH, RECRUIT_BATCH * 5].map((amount) => (
              <button
                key={amount}
                type="button"
                data-recruit={`${troupe.id}:${amount}`}
                onClick={() => onRecruit(troupe.id, amount)}
                style={{
                  minWidth: 44,
                  minHeight: 32,
                  background: STYLE.panelRaise,
                  color: STYLE.text,
                  border: 0,
                  boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                  fontFamily: STYLE.fontValue,
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                +{amount}
              </button>
            ))}
          </div>
        )
      })}
      <p style={{ margin: "8px 0 0", color: notice ? STYLE.cinnabar : STYLE.textMuted }}>{notice || "選兵種加兵；兵力即時寫回左欄七行。"}</p>
    </div>
  )
}
