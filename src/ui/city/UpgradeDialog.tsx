import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { buildingArt } from "../../art/buildings.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { canPay, duration } from "../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../internal/types.ts"
import { buildCostForLevel } from "../../balance/wp13.ts"
import { FACILITIES, capFor, capTiersOf, facilityLevel, popCapacity, productionDelta, productionPerHour, upgradeBlock } from "../../config/facilities.ts"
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
          <h3
            data-ui-id={facility?.id === "gov" ? "gov_banner" : undefined}
            style={{
              margin: 0,
              color: facility?.id === "gov" ? STYLE.gold : STYLE.border,
              background: facility?.id === "gov" ? STYLE.panel : undefined,
              boxShadow: facility?.id === "gov" ? `inset 0 0 0 1px ${STYLE.gold}` : undefined,
              padding: facility?.id === "gov" ? "2px 10px" : undefined,
              fontSize: Math.round(18 * scale),
            }}
          >
            {facility?.id === "gov" ? `官府 · ${level}級 → ${next}級` : building.label}
          </h3>
          <span
            data-ui-id={facility?.id === "gov" ? "gov_duration" : undefined}
            style={{
              fontFamily: STYLE.fontValue,
              fontSize: Math.round(12 * scale),
              color: facility?.id === "gov" ? STYLE.gold : STYLE.border,
              background: facility?.id === "gov" ? STYLE.border : undefined,
              padding: facility?.id === "gov" ? "2px 8px" : undefined,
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
            {(() => {
              const nowTiers = capTiersOf(gov)
              const nextGov = Math.min(next, capFor("gov", gov))
              const nextTiers = capTiersOf(nextGov)
              const houseLevel = facilityLevel(internal.levels, "house")
              const popNow = popCapacity(gov, houseLevel)
              const popNext = popCapacity(nextGov, houseLevel)
              const maxOther = Math.max(nowTiers.resource, nowTiers.population, nowTiers.military, nowTiers.special)
              const unlocked = FACILITIES.filter((item) => item.unlockGov === nextGov).map((item) => item.label)
              const cells = [
                { id: "gov_cap_resource", label: "資源（林／礦／農／石）", a: nowTiers.resource, b: nextTiers.resource },
                { id: "gov_cap_pop", label: "民居／徵兵營", a: nowTiers.population, b: nextTiers.population },
                { id: "gov_cap_military", label: "軍事／城牆", a: nowTiers.military, b: nextTiers.military },
                { id: "gov_cap_special", label: "市集等", a: nowTiers.special, b: nextTiers.special },
              ]
              return (
                <>
                  <div data-ui-id="gov_pop_big" style={{ textAlign: "center", marginBottom: Math.round(6 * scale) }}>
                    <div style={{ color: STYLE.gold, fontSize: Math.round(22 * scale), letterSpacing: 2 }}>
                      人口上限 {popNow.toLocaleString()} → {popNext.toLocaleString()}
                    </div>
                    <div style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.textMuted }}>
                      +{150}／級（另由民居等級續加）
                    </div>
                  </div>
                  <p data-ui-id="gov_cap_note" style={{ margin: "2px 0", fontSize: Math.round(11 * scale), color: STYLE.text }}>
                    本級可將其他建築升至 Lv.{maxOther} 級
                  </p>
                  <p data-ui-id="gov_unlock_note" style={{ margin: "2px 0 6px", fontSize: Math.round(11 * scale), color: STYLE.textMuted }}>
                    下級解鎖（升級後將解鎖）：{unlocked.length > 0 ? unlocked.join("、") : "無新增建築（上限續升）"}
                  </p>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 5 }}>
                    {cells.map((cell) => (
                      <div
                        key={cell.id}
                        data-ui-id={cell.id}
                        style={{ background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, padding: "5px 7px" }}
                      >
                        <div style={{ fontSize: Math.round(10 * scale), color: STYLE.textMuted }}>{cell.label}</div>
                        <div style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text }}>
                          Lv.{cell.a} → <span style={{ color: cell.b > cell.a ? STYLE.complete : STYLE.textMuted }}>Lv.{cell.b}</span>
                        </div>
                      </div>
                    ))}
                  </div>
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
                data-ui-id={facility?.id === "gov" ? `gov_cost_${key}` : undefined}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: `${Math.round(6 * scale)}px 0`,
                  borderBottom: `1px solid ${STYLE.border}`,
                  fontFamily: STYLE.fontValue,
                  fontSize: Math.round(13 * scale),
                }}
              >
                <span>{LABEL[key]}</span>
                <span style={{ color: short ? STYLE.cinnabar : STYLE.text }}>
                  需 {need.toLocaleString()}　庫 {have.toLocaleString()}
                  {short ? "　不足" : ""}
                </span>
              </div>
            )
          })}
        </div>
        <p style={{ margin: `${Math.round(10 * scale)}px 0 0`, fontSize: Math.round(12 * scale), color: reason ? STYLE.cinnabar : STYLE.textMuted }}>
          {reason ||
            (facility?.id === "gov"
              ? "確認後會先扣除資源，並加入建造隊列，完成後自動升級。"
              : "確認後即時扣資源並入營造隊列；完成後自動升級。")}
        </p>
        {facility?.id === "gov" ? (
          <p data-ui-id="gov_confirm_sum" style={{ margin: `${Math.round(8 * scale)}px 0 0`, fontFamily: STYLE.fontValue, fontSize: Math.round(11 * scale), color: STYLE.textMuted }}>
            扣除總額：刀幣 {(cost.coin ?? 0).toLocaleString()} · 木材 {(cost.wood ?? 0).toLocaleString()} · 石頭 {(cost.stone ?? 0).toLocaleString()} · 生鐵 {(cost.iron ?? 0).toLocaleString()}
          </p>
        ) : null}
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
          {reason
            ? reason
            : facility?.id === "gov"
              ? "確認升級"
              : `確認升級（扣 ${Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0)}）`}
        </button>
        <p style={{ margin: `${Math.round(8 * scale)}px 0 0`, fontSize: Math.round(11 * scale), color: STYLE.textMuted }}>
          資源曲線：{INTERNAL_CONFIG.buildings.length} 類建築共用 B5 曲線；每次升級 +15% 工期。上限公式見 WP-18 facilities.ts。
        </p>
      </section>
  )
}
