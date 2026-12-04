import { STYLE } from "./tokens.ts"
import { HUD, PANEL } from "./hudAssets.ts"
import { buildingArt } from "../../art/buildings.ts"
import { canPay, duration } from "../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../internal/types.ts"
import { buildCostForLevel } from "../../balance/wp13.ts"
import { FACILITIES, capFor, capTiersOf, facilityLevel, productionDelta, productionPerHour, upgradeBlock } from "../../config/facilities.ts"
import { coinCapFor, taxPerBatch, wallDurability, wallReduction, type PeerageRow } from "../../config/economy.ts"
import { troopCapFor } from "../../config/troopCaps.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { textureButton, woodFrameStyle } from "./panelChrome.tsx"

function fmt(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

const LABEL: Record<ResourceKey, string> = {
  pop: "人口",
  jade: "玉石",
  coin: "刀幣",
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石頭",
}

const RANK_CN = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"] as const

function rankLabel(rank: number): string {
  const n = Math.max(0, Math.round(rank))
  return `第${RANK_CN[n] ?? String(n)}階`
}

/** 建築詳情／升級確認：先睇現級→下級、所需資源、耗時；不足即禁用。 */
export function UpgradeDialog({
  building,
  internal,
  scale,
  onConfirm,
  onClose,
  forceReason = null,
  onCollectTax,
  onClaimSalary,
  taxReady = 0,
  peerage,
  tech,
}: {
  building: BuildingDef
  internal: InternalState
  scale: number
  onConfirm: () => void
  onClose: () => void
  /** 可選阻擋原因。正式呼叫不傳，仍走資源／隊列判斷。 */
  forceReason?: string | null
  onCollectTax?: (origin?: HTMLElement | null) => void
  onClaimSalary?: (origin?: HTMLElement | null) => void
  taxReady?: number
  peerage?: PeerageRow
  /** 書院科技乘數，用於「科技加成」標示。 */
  tech?: { farm: number; forest: number; mine: number; tax: number; command: number }
  /** 聲望仍由主城傳入，開將門檻改在酒館顯示。 */
  prestige?: number
}) {
  const facility = FACILITIES.find((item) => item.id === building.kind || (building.kind === "gate" && item.id === "gate_n"))
  const gov = facilityLevel(internal.levels, "gov")
  const cap = facility ? capFor(facility.id, gov) : Number.POSITIVE_INFINITY
  const capped = facility ? upgradeBlock(building.kind, internal.levels) : ""
  const level = internal.levels[building.kind] ?? 1
  const next = level + 1
  const seconds = duration(building, next)
  const cost = buildCostForLevel(building.cost as Record<string, number>, next) as Partial<Record<ResourceKey, number>>
  const affordable = canPay(internal, cost)
  const building2 = internal.slots.some((slot) => slot.kind === building.kind && slot.status !== "queued")
  const queueFull = !internal.slots.some((slot) => slot.kind === "" || slot.status === "queued")
  const computed = building2 ? "同一建築已在施工" : queueFull ? "營造隊列已滿" : affordable ? "" : "資源不足"
  const reason = forceReason ? forceReason : capped || computed
  const px = (n: number) => Math.round(n * scale)

  if (facility?.id === "gov") {
    const nowTiers = capTiersOf(gov)
    const nextGov = Math.min(next, capFor("gov", gov))
    const nextTiers = capTiersOf(nextGov)
    const maxOther = Math.max(nextTiers.resource, nextTiers.population, nextTiers.military, nextTiers.special)
    const unlocked = FACILITIES.filter((item) => item.unlockGov === nextGov).map((item) => item.label)
    const popStep = facility.popPerLevel ?? 0
    const total = (["coin", "wood", "stone", "iron"] as const).reduce((sum, key) => sum + (cost[key] ?? 0), 0)
    const capRows: { id: string; label: string; a: number; b: number }[][] = [
      [
        { id: "gov_cap_resource", label: "資源", a: nowTiers.resource, b: nextTiers.resource },
        { id: "gov_cap_pop", label: "民居／兵營", a: nowTiers.population, b: nextTiers.population },
      ],
      [
        { id: "gov_cap_military", label: "軍事／城牆", a: nowTiers.military, b: nextTiers.military },
        { id: "gov_cap_special", label: "市集等", a: nowTiers.special, b: nextTiers.special },
      ],
    ]
    return (
      <section
        data-ui-id="upgrade_dialog"
        style={{
          ...woodFrameStyle(px(16)),
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          color: STYLE.text,
          fontFamily: STYLE.fontTitle,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: px(10),
            height: px(66),
            flex: "0 0 auto",
            padding: `0 ${px(10)}px`,
            backgroundImage: `url(${PANEL.silkHeader})`,
            backgroundSize: "100% 100%",
            backgroundRepeat: "no-repeat",
          }}
        >
          <span
            data-ui-id="gov_banner"
            style={{
              ...textureButton(PANEL.btnWood, STYLE.gold),
              cursor: "default",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minWidth: px(72),
              height: px(32),
              padding: `0 ${px(8)}px`,
              fontSize: px(16),
              letterSpacing: "0.2em",
            }}
          >
            官府
          </span>
          <div style={{ minWidth: 0, color: STYLE.border, lineHeight: 1.15 }}>
            <div style={{ fontSize: px(16), letterSpacing: "0.06em" }}>
              {level}級 <span style={{ color: STYLE.panelRaise }}>→</span> {next}級
            </div>
            <div data-ui-id="gov_duration" style={{ marginTop: px(2), fontFamily: STYLE.fontValue, fontSize: px(12) }}>
              工期 {fmt(seconds)}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              ...textureButton(PANEL.btnWood, STYLE.gold),
              marginLeft: "auto",
              width: px(72),
              height: px(32),
              fontSize: px(13),
              letterSpacing: "0.12em",
            }}
          >
            關閉
          </button>
        </div>

        <div style={{ flex: "1 1 auto", minHeight: 0, overflow: "auto", padding: `${px(6)}px ${px(12)}px 0` }}>
          <div data-ui-id="upgrade_gov_caps">
            <div data-ui-id="gov_pop_big" style={{ textAlign: "center" }}>
              <div style={{ fontSize: px(12), color: STYLE.textMuted, letterSpacing: "0.28em" }}>人口上限</div>
              <div style={{ fontFamily: STYLE.fontValue, fontSize: px(28), color: STYLE.complete, lineHeight: 1.15, letterSpacing: 1 }}>
                +{popStep}／級
              </div>
            </div>
            <p data-ui-id="gov_cap_note" style={{ margin: `${px(4)}px 0 0`, textAlign: "center", fontSize: px(13), color: STYLE.text }}>
              本級可將其他建築升至 {maxOther}級
            </p>
            <p data-ui-id="gov_unlock_note" style={{ margin: `${px(2)}px 0 ${px(6)}px`, textAlign: "center", fontSize: px(13), color: STYLE.complete }}>
              升級後將解鎖　{unlocked.length > 0 ? unlocked.join(" · ") : "上限續升"}
            </p>
            {capRows.map((row, rowIndex) => (
              <div
                key={`gov_cap_row_${rowIndex}`}
                style={{ display: "flex", gap: 0, marginBottom: rowIndex === 0 ? px(2) : 0 }}
              >
                {row.map((cell, cellIndex) => (
                  <div
                    key={cell.id}
                    data-ui-id={cell.id}
                    style={{
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: px(6),
                      padding: `${px(5)}px ${px(8)}px`,
                      background: STYLE.border,
                      borderLeft: cellIndex === 1 ? `1px solid ${STYLE.panelRaise}` : undefined,
                    }}
                  >
                    <span style={{ fontSize: px(12), color: STYLE.textMuted, whiteSpace: "nowrap" }}>{cell.label}</span>
                    <span style={{ fontFamily: STYLE.fontValue, fontSize: px(13), whiteSpace: "nowrap" }}>
                      {cell.a} <span style={{ color: STYLE.textMuted }}>→</span>{" "}
                      <span style={{ color: cell.b > cell.a ? STYLE.complete : STYLE.textMuted }}>{cell.b}</span>
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div data-ui-id="upgrade_gov_salary" style={{ marginTop: px(8), display: "flex", alignItems: "center", gap: px(8) }}>
            <span style={{ flex: 1, minWidth: 0, fontFamily: STYLE.fontValue, fontSize: px(12), color: STYLE.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {peerage
                ? `${peerage.name} · ${rankLabel(peerage.rank)}　今日俸祿 刀幣 ${peerage.coin.toLocaleString()}　玉石 ${peerage.jade.toLocaleString()}`
                : "九階俸祿"}
            </span>
            <button
              type="button"
              data-ui-id="gov_claim_salary"
              onClick={(event) => onClaimSalary?.(event.currentTarget)}
              style={{
                ...textureButton(PANEL.btnGoldChip, STYLE.border),
                flex: "0 0 auto",
                width: px(96),
                height: px(28),
                fontSize: px(12),
                letterSpacing: "0.08em",
              }}
            >
              領取俸祿
            </button>
          </div>

          <div style={{ marginTop: px(6) }}>
            {(facility?.id === "gov"
              ? (["coin", "wood", "stone", "iron"] as ResourceKey[])
              : (Object.keys(cost) as ResourceKey[])
            ).map((key) => {
              const amount = cost[key]
              const have = Math.floor(internal.resources[key] ?? 0)
              const need = amount ?? 0
              const short = have < need
              return (
                <div
                  key={key}
                  data-ui-id={`gov_cost_${key}`}
                  style={{
                    display: "flex",
                    alignItems: "baseline",
                    padding: `${px(3)}px 0`,
                    borderBottom: `1px solid ${STYLE.panelRaise}`,
                    fontFamily: STYLE.fontValue,
                    fontSize: px(13),
                  }}
                >
                  <span style={{ flex: "0 0 auto", fontFamily: STYLE.fontTitle, fontSize: px(13), color: STYLE.text }}>{LABEL[key]}</span>
                  <span style={{ flex: 1 }} />
                  <span style={{ flex: "0 0 auto", color: short ? STYLE.cinnabar : STYLE.text, minWidth: px(118), textAlign: "right" }}>
                    需 {need.toLocaleString()}
                  </span>
                  <span style={{ flex: "0 0 auto", color: short ? STYLE.cinnabar : STYLE.textMuted, minWidth: px(108), textAlign: "right" }}>
                    庫 {have.toLocaleString()}
                    {short ? "　不足" : ""}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        <p style={{ margin: `${px(6)}px ${px(12)}px 0`, textAlign: "center", fontSize: px(12), color: reason ? STYLE.cinnabar : STYLE.textMuted }}>
          確認後會先扣除資源，並加入建造隊列，完成後自動升級。
        </p>
        <div style={{ flex: "0 0 auto", padding: `${px(6)}px ${px(12)}px ${px(10)}px` }}>
          <button
            type="button"
            data-ui-id="upgrade_confirm"
            disabled={Boolean(reason)}
            onClick={reason ? undefined : onConfirm}
            style={{
              ...textureButton(reason ? PANEL.btnGoldPlaqueDisabled : PANEL.btnGoldPlaque, reason ? STYLE.textMuted : STYLE.border),
              width: "100%",
              minHeight: px(58),
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 1,
              cursor: reason ? "not-allowed" : "pointer",
              fontSize: px(18),
              letterSpacing: "0.22em",
            }}
          >
            <span>{reason || "確認升級"}</span>
            {!reason ? (
              <span data-ui-id="gov_confirm_sub" style={{ fontFamily: STYLE.fontValue, fontSize: px(12), letterSpacing: 0 }}>
                扣 {total.toLocaleString()}
              </span>
            ) : null}
          </button>
        </div>
      </section>
    )
  }

  return (
      <section
        data-ui-id="upgrade_dialog"
        style={{
          width: Math.round(420 * scale),
          maxWidth: "100%",
          background: STYLE.panel,
          color: STYLE.text,
          fontFamily: STYLE.fontTitle,
          padding: Math.round(14 * scale),
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 8,
            padding: "2px 8px",
            backgroundImage: `url(${HUD.modalHeader})`,
            backgroundSize: "100% 100%",
            backgroundRepeat: "no-repeat",
          }}
        >
          {buildingArt(building.kind) ? (
            <img
              data-ui-id="upgrade_art"
              src={buildingArt(building.kind)!}
              alt=""
              style={{ width: Math.round(44 * scale), height: Math.round(44 * scale), objectFit: "contain", flex: "0 0 auto" }}
            />
          ) : null}
          <h3
            style={{
              margin: 0,
              color: STYLE.border,
              fontSize: Math.round(18 * scale),
            }}
          >
            {building.label}
          </h3>
          <span
            style={{
              fontFamily: STYLE.fontValue,
              fontSize: Math.round(12 * scale),
              color: STYLE.border,
            }}
          >
            Lv.{level} → Lv.{next}　工期 {fmt(seconds)}
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{ marginLeft: "auto", background: STYLE.panelRaise, color: STYLE.text, border: 0, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: "4px 10px", cursor: "pointer", fontSize: Math.round(12 * scale) }}
          >
            關閉
          </button>
        </div>
        {facility?.product ? (
          <p data-ui-id="upgrade_product" style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text }}>
            {facility.label}產出：現 Lv.{level} +{productionPerHour(facility.id, level)}／時 → 下 Lv.{Math.min(next, cap)} +{productionPerHour(facility.id, Math.min(next, cap))}／時（+{productionDelta(facility.id, Math.min(next, cap))}/時）
          </p>
        ) : null}
        {facility && tech ? (
          <p data-ui-id="upgrade_tech" style={{ margin: `${Math.round(6 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(11 * scale), color: STYLE.gold }}>
            科技加成：
            {facility.id === "farm"
              ? `水利屯田 產量 +${Math.round((tech.farm - 1) * 100)}%`
              : facility.id === "forest"
                ? `伐木巧械 產量 +${Math.round((tech.forest - 1) * 100)}%`
                : facility.id === "mine" || facility.id === "quarry"
                  ? `鼓風冶礦 產量 +${Math.round((tech.mine - 1) * 100)}%`
                  : facility.id === "house"
                    ? `均輸稅法 稅收 +${Math.round((tech.tax - 1) * 100)}%`
                    : facility.id === "drill" || facility.id === "barrack" || facility.id === "tavern"
                      ? `兵法統御 帶兵 +${Math.round((tech.command - 1) * 100)}%`
                      : "本建築無對應科技"}
          </p>
        ) : null}
        {facility ? (
          <p data-ui-id="upgrade_cap" style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.textMuted }}>
            {facility.popPerLevel ? `人口上限 +${facility.popPerLevel}／級　` : ""}等級上限 Lv.{cap}（官府 Lv.{gov} 支撐）
          </p>
        ) : null}
        {facility?.id === "house" ? (
          <div data-ui-id="upgrade_house_tax" style={{ marginTop: Math.round(10 * scale), display: "flex", alignItems: "center", gap: Math.round(8 * scale), flexWrap: "wrap" }}>
            <span style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text }}>
              城稅 Lv.{level} × 350／4 時（可囤 12 時）　刀幣上限 {coinCapFor(level).toLocaleString()} → {coinCapFor(next).toLocaleString()}
            </span>
            <button
              type="button"
              data-ui-id="house_collect_tax"
              disabled={taxReady <= 0}
              onClick={taxReady > 0 ? (event) => onCollectTax?.(event.currentTarget) : undefined}
              style={{ background: taxReady > 0 ? STYLE.gold : STYLE.queued, backgroundImage: `url(${taxReady > 0 ? HUD.btnPrimary : HUD.btnDisabled})`, backgroundSize: "100% 100%", color: taxReady > 0 ? STYLE.border : STYLE.textMuted, border: 0, padding: "4px 12px", fontFamily: STYLE.fontTitle, fontSize: Math.round(12 * scale), cursor: taxReady > 0 ? "pointer" : "not-allowed", whiteSpace: "nowrap", minWidth: Math.round(110 * scale) }}
            >
              {taxReady > 0 ? `立即收稅 ${(taxReady * taxPerBatch(level)).toLocaleString()}` : "城稅累積中"}
            </button>
          </div>
        ) : null}
        {facility?.id === "barrack" ? (
          <p data-ui-id="upgrade_barrack_storage" style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text, lineHeight: 1.6 }}>
            七兵種上限：刀兵 {troopCapFor(GENERAL_CONFIG, "blade", level).toLocaleString()} → {troopCapFor(GENERAL_CONFIG, "blade", next).toLocaleString()}　戟兵{" "}
            {troopCapFor(GENERAL_CONFIG, "halberd", level).toLocaleString()} → {troopCapFor(GENERAL_CONFIG, "halberd", next).toLocaleString()}　騎兵{" "}
            {troopCapFor(GENERAL_CONFIG, "cavalry", level).toLocaleString()} → {troopCapFor(GENERAL_CONFIG, "cavalry", next).toLocaleString()}　學者{" "}
            {troopCapFor(GENERAL_CONFIG, "scholar", level).toLocaleString()} → {troopCapFor(GENERAL_CONFIG, "scholar", next).toLocaleString()}
            <br />
            神獸維持 20；每升 1 級徵兵工期再減 3%（最高加速 50%）
          </p>
        ) : null}
        {facility?.id === "gate_n" ? (
          <p data-ui-id="upgrade_wall_defence" style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text }}>
            城牆耐久 {wallDurability(level).toLocaleString()} → {wallDurability(next).toLocaleString()}　守城減傷 {(wallReduction(level) * 100).toFixed(1)}% → {(wallReduction(next) * 100).toFixed(1)}%
          </p>
        ) : null}
        <div style={{ marginTop: Math.round(10 * scale), borderTop: `1px solid ${STYLE.border}` }}>
          {(Object.keys(cost) as ResourceKey[]).map((key) => {
            const amount = cost[key]
            const have = Math.floor(internal.resources[key] ?? 0)
            const need = amount ?? 0
            const short = have < need
            return (
              <div
                key={key}
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  padding: `${Math.round(4 * scale)}px 0`,
                  fontFamily: STYLE.fontValue,
                  fontSize: Math.round(13 * scale),
                }}
              >
                <span style={{ flex: "0 0 auto", fontFamily: STYLE.fontTitle, fontSize: Math.round(12 * scale), color: STYLE.text }}>{LABEL[key]}</span>
                <span style={{ flex: 1 }} />
                <span style={{ flex: "0 0 auto", color: short ? STYLE.cinnabar : STYLE.text, minWidth: Math.round(118 * scale), textAlign: "right" }}>
                  需 {need.toLocaleString()}
                </span>
                <span style={{ flex: "0 0 auto", color: short ? STYLE.cinnabar : STYLE.textMuted, minWidth: Math.round(104 * scale), textAlign: "right" }}>
                  庫 {have.toLocaleString()}
                  {short ? "　不足" : ""}
                </span>
              </div>
            )
          })}
        </div>
        <p style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontSize: Math.round(12 * scale), color: reason ? STYLE.cinnabar : STYLE.textMuted }}>
          {reason || "確認後即時扣資源並入營造隊列；完成後自動升級。"}
        </p>
        <button
          type="button"
          data-ui-id="upgrade_confirm"
          disabled={Boolean(reason)}
          onClick={reason ? undefined : onConfirm}
          style={{
            width: "100%",
            marginTop: Math.round(9 * scale),
            minHeight: Math.round(34 * scale),
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 1,
            background: reason ? STYLE.queued : STYLE.gold,
            backgroundImage: `url(${reason ? HUD.btnDisabled : HUD.btnPrimary})`,
            backgroundSize: "100% 100%",
            backgroundRepeat: "no-repeat",
            color: reason ? STYLE.textMuted : STYLE.border,
            border: 0,
            boxShadow: reason ? `inset 0 0 0 1px ${STYLE.gold}` : "none",
            fontFamily: STYLE.fontTitle,
            fontSize: Math.round(14 * scale),
            cursor: reason ? "not-allowed" : "pointer",
          }}
        >
          <span>
            {reason ? reason : `確認升級（扣 ${Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0)}）`}
          </span>
        </button>
      </section>
  )
}
