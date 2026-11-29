import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { buildingArt } from "../../art/buildings.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { canPay, duration } from "../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../internal/types.ts"
import { buildCostForLevel } from "../../balance/wp13.ts"
import { FACILITIES, capFor, capTiersOf, facilityLevel, productionDelta, productionPerHour, upgradeBlock } from "../../config/facilities.ts"
import { barrackCapFor, coinCapFor, taxPerBatch, wallDurability, wallReduction, type PeerageRow } from "../../config/economy.ts"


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

/** 建築詳情／升級確認：先睇現級→下級、所需資源、耗時；按 B5 曲線校驗，不足即禁用。 */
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
}: {
  building: BuildingDef
  internal: InternalState
  scale: number
  onConfirm: () => void
  onClose: () => void
  /** 開發預覽用。官方呼叫不傳，仍走資源／隊列判斷。人口滿不是官方升級曲線。 */
  forceReason?: string | null
  onCollectTax?: () => void
  onClaimSalary?: () => void
  taxReady?: number
  peerage?: PeerageRow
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
          <h3 style={{ margin: 0, color: STYLE.border, fontSize: Math.round(18 * scale) }}>{building.label}</h3>
          <span style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.border }}>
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
        ) : facility ? (
          <p data-ui-id="upgrade_cap" style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.textMuted }}>
            {facility.popPerLevel ? `人口上限 +${facility.popPerLevel}／級　` : ""}等級上限 Lv.{cap}（官府 Lv.{gov} 支撐）
          </p>
        ) : null}
        {facility?.id === "gov" ? (
          <div
            data-ui-id="upgrade_gov_caps"
            style={{ marginTop: Math.round(10 * scale), padding: "8px 10px", background: STYLE.panelRaise, boxShadow: `inset 0 0 0 1px ${STYLE.border}`, color: STYLE.text }}
          >
            <p style={{ margin: "0 0 4px", color: STYLE.gold, fontSize: Math.round(12 * scale) }}>
              建築等級上限對照　本級 Lv.{gov} → 下級 Lv.{Math.min(next, capFor("gov", gov))}
            </p>
            {(() => {
              const now = capTiersOf(gov)
              const nextTiers = capTiersOf(Math.min(next, capFor("gov", gov)))
              const rows: { label: string; a: number; b: number }[] = [
                { label: "資源類（林／礦／農／石）", a: now.resource, b: nextTiers.resource },
                { label: "民居／徵兵營", a: now.population, b: nextTiers.population },
                { label: "軍事／城牆（點兵校場／北門）", a: now.military, b: nextTiers.military },
                { label: "特殊建築（市集／酒館／池塘等）", a: now.special, b: nextTiers.special },
              ]
              const unlocked = FACILITIES.filter((item) => item.unlockGov === next).map((item) => item.label)
              return (
                <>
                  {rows.map((row) => (
                    <p key={row.label} style={{ margin: "1px 0", fontFamily: STYLE.fontValue, fontSize: Math.round(11 * scale) }}>
                      {row.label}：Lv.{row.a} → <span style={{ color: row.b > row.a ? STYLE.complete : STYLE.textMuted }}>Lv.{row.b}</span>
                    </p>
                  ))}
                  <p style={{ margin: "4px 0 0", fontSize: Math.round(11 * scale), color: STYLE.textMuted }}>
                    下級解鎖：{unlocked.length > 0 ? unlocked.join("、") : "無新增建築（上限續升）"}　·　公式：資源 min(30,Gov×3)／民居·徵兵 min(25,Gov×2+2)／軍事 min(20,⌊Gov×1.5⌋+1)／特殊 = Gov
                  </p>
                </>
              )
            })()}
          </div>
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
              onClick={taxReady > 0 ? onCollectTax : undefined}
              style={{ background: taxReady > 0 ? STYLE.gold : STYLE.queued, backgroundImage: `url(${taxReady > 0 ? HUD.btnPrimary : HUD.btnDisabled})`, backgroundSize: "100% 100%", color: taxReady > 0 ? STYLE.border : STYLE.textMuted, border: 0, padding: "4px 12px", fontFamily: STYLE.fontTitle, fontSize: Math.round(12 * scale), cursor: taxReady > 0 ? "pointer" : "not-allowed", whiteSpace: "nowrap", minWidth: Math.round(110 * scale) }}
            >
              {taxReady > 0 ? `立即收稅 ${(taxReady * taxPerBatch(level)).toLocaleString()}` : "城稅累積中"}
            </button>
          </div>
        ) : null}
        {facility?.id === "barrack" ? (
          <p data-ui-id="upgrade_barrack_storage" style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text }}>
            儲兵上限：現 {barrackCapFor(level).toLocaleString()} → 下 {barrackCapFor(next).toLocaleString()}（2,000＋(Lv−1)×1,200）
          </p>
        ) : null}
        {facility?.id === "gate_n" ? (
          <p data-ui-id="upgrade_wall_defence" style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text }}>
            城牆耐久 {wallDurability(level).toLocaleString()} → {wallDurability(next).toLocaleString()}　守城減傷 {(wallReduction(level) * 100).toFixed(1)}% → {(wallReduction(next) * 100).toFixed(1)}%
          </p>
        ) : null}
        {facility?.id === "gov" ? (
          <div data-ui-id="upgrade_gov_salary" style={{ marginTop: Math.round(10 * scale), display: "flex", alignItems: "center", gap: Math.round(8 * scale), flexWrap: "wrap" }}>
            <span style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text }}>
              {peerage ? `${peerage.name}（第 ${peerage.rank} 階）今日俸祿 刀幣 ${peerage.coin}／玉石 ${peerage.jade}` : "九階俸祿"}
            </span>
            <button
              type="button"
              data-ui-id="gov_claim_salary"
              onClick={onClaimSalary}
              style={{ background: STYLE.gold, backgroundImage: `url(${HUD.btnPrimary})`, backgroundSize: "100% 100%", color: STYLE.border, border: 0, padding: "4px 12px", fontFamily: STYLE.fontTitle, fontSize: Math.round(12 * scale), cursor: "pointer" }}
            >
              領今日俸祿
            </button>
          </div>
        ) : null}
        <div style={{ marginTop: Math.round(10 * scale), borderTop: `1px solid ${STYLE.border}` }}>
          {Object.entries(cost).map(([key, amount]) => {
            const have = Math.floor(internal.resources[key as ResourceKey] ?? 0)
            const need = amount ?? 0
            const short = have < need
            return (
              <div
                key={key}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: `${Math.round(6 * scale)}px 0`,
                  borderBottom: `1px solid ${STYLE.border}`,
                  fontFamily: STYLE.fontValue,
                  fontSize: Math.round(13 * scale),
                }}
              >
                <span>{LABEL[key as ResourceKey]}</span>
                <span style={{ color: short ? STYLE.cinnabar : STYLE.text }}>
                  需 {need.toLocaleString()}　庫 {have.toLocaleString()}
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
            marginTop: Math.round(10 * scale),
            minHeight: Math.round(34 * scale),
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
          {reason ? reason : `確認升級（扣 ${Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0)}）`}
        </button>
        <p style={{ margin: `${Math.round(8 * scale)}px 0 0`, fontSize: Math.round(11 * scale), color: STYLE.textMuted }}>
          資源曲線：{INTERNAL_CONFIG.buildings.length} 類建築共用 B5 曲線；每次升級 +15% 工期。上限公式見 WP-18 facilities.ts。
        </p>
      </section>
  )
}
