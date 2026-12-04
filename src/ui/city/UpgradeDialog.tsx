import { STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { buildingArt } from "../../art/buildings.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { canPay, duration } from "../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../internal/types.ts"
import { buildCostForLevel } from "../../balance/wp13.ts"
import { FACILITIES, capFor, capTiersOf, facilityLevel, popCapacity, productionDelta, productionPerHour, upgradeBlock } from "../../config/facilities.ts"
import { coinCapFor, taxPerBatch, wallDurability, wallReduction, type PeerageRow } from "../../config/economy.ts"
import { troopCapFor } from "../../config/troopCaps.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { nextGeneralSlotText } from "../../config/generalSlots.ts"
import {
  PROGRESSION_STAGES,
  currentStageLabel,
  currentStageOf,
  facilityUnlockInfo,
  unlockedGeneralSlots,
  type ProgressionInput,
} from "../../config/progression.ts"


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
  progression,
  onConfirm,
  onClose,
  forceReason = null,
  onCollectTax,
  onClaimSalary,
  taxReady = 0,
  peerage,
  tech,
  prestige = 0,
}: {
  building: BuildingDef
  internal: InternalState
  scale: number
  /** 四階段解鎖；未傳時退回單純官府等級判斷（舊呼叫端相容）。 */
  progression?: ProgressionInput
  onConfirm: () => void
  onClose: () => void
  /** 開發預覽用。官方呼叫不傳，仍走資源／隊列判斷。人口滿不是官方升級曲線。 */
  forceReason?: string | null
  onCollectTax?: (origin?: HTMLElement | null) => void
  onClaimSalary?: (origin?: HTMLElement | null) => void
  taxReady?: number
  peerage?: PeerageRow
  /** WP-34：書院科技乘數，用於「科技加成」標示。 */
  tech?: { farm: number; forest: number; mine: number; tax: number; command: number }
  /** WP-37B：聲望（官府顯示下一將門檻 200／800／2000）。 */
  prestige?: number
}) {
  const facility = FACILITIES.find((item) => item.id === building.kind || (building.kind === "gate" && item.id === "gate_n"))
  const gov = facilityLevel(internal.levels, "gov")
  const cap = facility ? capFor(facility.id, gov) : Number.POSITIVE_INFINITY
  const capped = facility ? upgradeBlock(facility.id, internal.levels, progression) : ""
  const lockInfo = facility && progression ? facilityUnlockInfo(facility.id, progression) : null
  const locked = lockInfo !== null && !lockInfo.unlocked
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
        {locked ? (
          <div
            data-ui-id="upgrade_lock_bar"
            title={`🔒 ${lockInfo?.reason ?? ""}`}
            style={{
              marginTop: Math.round(8 * scale),
              padding: `${Math.round(5 * scale)}px ${Math.round(8 * scale)}px`,
              background: STYLE.border,
              border: `1px solid ${STYLE.cinnabar}`,
              boxShadow: `inset 0 0 0 1px ${STYLE.queued}`,
              color: STYLE.cinnabar,
              fontFamily: STYLE.fontTitle,
              fontSize: Math.round(12 * scale),
              lineHeight: 1.45,
            }}
          >
            🔒 未解鎖：{lockInfo?.reason}
            <span style={{ display: "block", color: STYLE.textMuted, fontFamily: STYLE.fontValue, fontSize: Math.round(10 * scale), marginTop: 2 }}>
              仍可打開面板預覽，升級／建造要等條件達成。
            </span>
          </div>
        ) : null}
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
        {facility?.id === "gov" && progression ? (
          (() => {
            const stage = currentStageOf(progression)
            const nextDef = PROGRESSION_STAGES[stage]
            const preview = nextDef
              ? nextDef.facilities.map((id) => FACILITIES.find((item) => item.id === id)?.label ?? id).join(" · ")
              : ""
            return (
              <div
                data-ui-id="gov_stage_panel"
                style={{
                  marginTop: Math.round(9 * scale),
                  padding: `${Math.round(6 * scale)}px ${Math.round(8 * scale)}px`,
                  background: STYLE.border,
                  boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: Math.round(11 * scale),
                  lineHeight: 1.55,
                }}
              >
                <div style={{ color: STYLE.gold }}>現在：{currentStageLabel(progression)}　（武將位 {unlockedGeneralSlots(progression)} 位）</div>
                {nextDef ? (
                  <>
                    <div style={{ color: STYLE.complete }}>
                      下一階段 {nextDef.title}：需 {nextDef.requirement}
                    </div>
                    <div style={{ color: STYLE.textMuted }}>解鎖預覽：{preview}</div>
                  </>
                ) : (
                  <div style={{ color: STYLE.textMuted }}>已達最終階段（階段四・墨攻），全力備戰北門烽火。</div>
                )}
              </div>
            )
          })()
        ) : null}
        {facility?.id === "gov" ? (
          (() => {
            const nowTiers = capTiersOf(gov)
            const nextGov = Math.min(next, capFor("gov", gov))
            const nextTiers = capTiersOf(nextGov)
            const houseLevel = facilityLevel(internal.levels, "house")
            const popNow = popCapacity(gov, houseLevel)
            const popNext = popCapacity(nextGov, houseLevel)
            const maxOther = Math.max(nowTiers.resource, nowTiers.population, nowTiers.military, nowTiers.special)
            const unlocked = FACILITIES.filter((item) => item.unlockGov === nextGov).map((item) => item.label)
            const capRows: { id: string; label: string; a: number; b: number }[][] = [
              [
                { id: "gov_cap_resource", label: "資源", a: nowTiers.resource, b: nextTiers.resource },
                { id: "gov_cap_pop", label: "民居／徵兵營", a: nowTiers.population, b: nextTiers.population },
              ],
              [
                { id: "gov_cap_military", label: "軍事／城牆", a: nowTiers.military, b: nextTiers.military },
                { id: "gov_cap_special", label: "市集等", a: nowTiers.special, b: nextTiers.special },
              ],
            ]
            return (
              <div data-ui-id="upgrade_gov_caps" style={{ marginTop: Math.round(4 * scale), color: STYLE.text }}>
                <div data-ui-id="gov_pop_big" style={{ textAlign: "center" }}>
                  <div style={{ fontSize: Math.round(11 * scale), color: STYLE.textMuted, letterSpacing: 4, lineHeight: 1.6 }}>人口上限</div>
                  <div style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(27 * scale), color: STYLE.gold, lineHeight: 1.15, letterSpacing: 1 }}>
                    +{150}／級
                  </div>
                  <div data-ui-id="gov_pop_now" style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(10 * scale), color: STYLE.textMuted, lineHeight: 1.7 }}>
                    現 {popNow.toLocaleString()} → {popNext.toLocaleString()}
                  </div>
                </div>
                <p data-ui-id="gov_cap_note" style={{ margin: `${Math.round(5 * scale)}px 0 0`, textAlign: "center", fontSize: Math.round(11 * scale), color: STYLE.text }}>
                  本級可將其他建築升至 Lv.{maxOther}
                </p>
                <p data-ui-id="gov_unlock_note" style={{ margin: `${Math.round(3 * scale)}px 0 ${Math.round(4 * scale)}px`, textAlign: "center", fontSize: Math.round(11 * scale), color: STYLE.complete }}>
                  升級後將解鎖　{unlocked.length > 0 ? unlocked.join(" · ") : "上限續升"}
                </p>
                <p data-ui-id="gov_general_slot" style={{ margin: `0 0 ${Math.round(9 * scale)}px`, textAlign: "center", fontSize: Math.round(11 * scale), color: STYLE.gold }}>
                  麾下開將：{progression ? `四階段 ${unlockedGeneralSlots(progression)} 位（階段一 1 → 階段四 4）` : nextGeneralSlotText(prestige)}
                </p>
                {capRows.map((row, rowIndex) => (
                  <div
                    key={`gov_cap_row_${rowIndex}`}
                    style={{ display: "flex", gap: 0, marginBottom: rowIndex === 0 ? Math.round(2 * scale) : 0 }}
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
                          gap: Math.round(6 * scale),
                          padding: `${Math.round(6 * scale)}px ${Math.round(8 * scale)}px`,
                          background: STYLE.border,
                          borderLeft: cellIndex === 1 ? `1px solid ${STYLE.panelRaise}` : undefined,
                        }}
                      >
                        <span style={{ fontSize: Math.round(11 * scale), color: STYLE.textMuted, whiteSpace: "nowrap" }}>{cell.label}</span>
                        <span style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), whiteSpace: "nowrap" }}>
                          {cell.a} <span style={{ color: STYLE.textMuted }}>→</span>{" "}
                          <span style={{ color: cell.b > cell.a ? STYLE.complete : STYLE.textMuted }}>{cell.b}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )
          })()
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
        {facility?.id === "gov" ? (
          <div data-ui-id="upgrade_gov_salary" style={{ marginTop: Math.round(9 * scale), display: "flex", alignItems: "center", gap: Math.round(8 * scale) }}>
            <span style={{ flex: 1, minWidth: 0, fontFamily: STYLE.fontValue, fontSize: Math.round(12 * scale), color: STYLE.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {peerage ? `${peerage.name} · 第 ${peerage.rank} 階　今日俸祿 刀幣 ${peerage.coin}　玉石 ${peerage.jade}` : "九階俸祿"}
            </span>
            <button
              type="button"
              data-ui-id="gov_claim_salary"
              onClick={(event) => onClaimSalary?.(event.currentTarget)}
              style={{ flex: "0 0 auto", background: STYLE.gold, backgroundImage: `url(${HUD.btnPrimary})`, backgroundSize: "100% 100%", color: STYLE.border, border: 0, padding: `${Math.round(3 * scale)}px ${Math.round(14 * scale)}px`, fontFamily: STYLE.fontTitle, fontSize: Math.round(12 * scale), cursor: "pointer", whiteSpace: "nowrap" }}
            >
              領取俸祿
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
            marginTop: Math.round(9 * scale),
            minHeight: Math.round(facility?.id === "gov" ? 52 * scale : 34 * scale),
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
            fontSize: Math.round(facility?.id === "gov" ? 17 * scale : 14 * scale),
            letterSpacing: facility?.id === "gov" ? 3 : 0,
            cursor: reason ? "not-allowed" : "pointer",
          }}
        >
          <span>
            {reason
              ? reason
              : facility?.id === "gov"
                ? "確認升級"
                : `確認升級（扣 ${Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0)}）`}
          </span>
          {!reason && facility?.id === "gov" ? (
            <span data-ui-id="gov_confirm_sub" style={{ fontFamily: STYLE.fontValue, fontSize: Math.round(11 * scale), letterSpacing: 0 }}>
              扣 {Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0).toLocaleString()}
            </span>
          ) : null}
        </button>
        <p style={{ margin: `${Math.round(8 * scale)}px 0 0`, fontSize: Math.round(11 * scale), color: STYLE.textMuted }}>
          資源曲線：{INTERNAL_CONFIG.buildings.length} 類建築共用 B5 曲線；每次升級 +15% 工期。上限公式見 WP-18 facilities.ts。
        </p>
      </section>
  )
}
