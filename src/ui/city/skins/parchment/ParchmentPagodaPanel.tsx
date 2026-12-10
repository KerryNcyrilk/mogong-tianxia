import { useState } from "react"
import { buildingArt } from "../../../../art/buildings.ts"
import { canPay, duration } from "../../../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../../../internal/types.ts"
import { buildCostForLevel } from "../../../../balance/wp13.ts"
import { FACILITIES, capFor, facilityLevel, upgradeBlock } from "../../../../config/facilities.ts"
import { TOWER_FLOORS, towerAura, towerFloor } from "../../../../config/scenic.ts"
import { GENERAL_CONFIG } from "../../../../general/config.ts"
import { tutorialBuildSpec, type TutorialSnapshot } from "../../../../config/tutorial.ts"
import type { ProgressionInput } from "../../../../config/progression.ts"
import { PARCHMENT, ParchmentUpgradeFrame } from "./ParchmentUpgradeFrame.tsx"

const LABEL: Record<ResourceKey, string> = {
  pop: "人口",
  jade: "玉石",
  coin: "刀幣",
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石頭",
}

/** 兵種 id → 繁體中文名；塔層敵軍編制一律不露英文。 */
function unitName(id: string): string {
  return (
    GENERAL_CONFIG.troops.find((row) => row.id === id)?.name ??
    ({ blade: "刀兵", halberd: "戟兵", bow: "弓兵", shield: "盾兵", cavalry: "騎兵", scholar: "學者", beast: "神獸" } as Record<string, string>)[id] ??
    "部隊"
  )
}

function fmt(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

/**
 * WP-54B 試點二：寶塔（墨家鎮城塔）羊皮紙面板。
 * 只重繪外觀：塔階選擇、開戰／掃蕩、升級扣費全部沿用 CityScreen 原有 handler。
 */
export function ParchmentPagodaPanel({
  building,
  internal,
  scale = 1,
  progression,
  towerBest,
  lastTower,
  locked = false,
  lockReason,
  dev = false,
  onFightTower,
  onUpgrade,
  onClose,
}: {
  building: BuildingDef
  internal: InternalState
  scale?: number
  progression?: ProgressionInput
  towerBest: number
  lastTower: string
  locked?: boolean
  lockReason?: string
  dev?: boolean
  onFightTower: (floor: number) => void
  onUpgrade: () => void
  onClose: () => void
}) {
  // WP-57A：面板內部尺寸與羊皮紙殼同一上限，避免 780px 外框內擠壓。
  const s = Math.min(scale, 1)
  const [floor, setFloor] = useState(() => Math.min(TOWER_FLOORS, towerBest + 1))
  const facility = FACILITIES.find((item) => item.id === "shrine")
  const gov = facilityLevel(internal.levels, "gov")
  const level = internal.levels[building.kind] ?? 1
  const next = level + 1
  const cap = capFor("shrine", gov)
  const capped = upgradeBlock("shrine", internal.levels, progression)
  const tutorialInput: TutorialSnapshot | undefined = progression
    ? { step: progression.tutorialStep, completed: progression.tutorialCompleted }
    : undefined
  const tutorialSpec = tutorialBuildSpec("shrine", next, tutorialInput)
  const seconds = tutorialSpec?.seconds ?? duration(building, next)
  const cost = (tutorialSpec?.cost ?? buildCostForLevel(building.cost as Record<string, number>, next, building.kind, facilityLevel(internal.levels, "gov"))) as Partial<Record<ResourceKey, number>>
  const building2 = internal.slots.some((slot) => slot.kind === building.kind && slot.status !== "queued")
  const queueFull = !internal.slots.some((slot) => slot.kind === "" || slot.status === "queued")
  const affordable = canPay(internal, cost)
  const computed = locked
    ? (lockReason ?? "尚未解鎖")
    : building2
      ? "同一建築已在施工"
      : queueFull
        ? "營造隊列已滿"
        : level >= cap
          ? "已達當前等級上限（需先升官府）"
          : affordable
            ? ""
            : "資源不足"
  const reason = capped || computed || null

  const costs = (Object.keys(LABEL) as ResourceKey[])
    .filter((key) => (cost[key] ?? 0) > 0)
    .map((key) => ({ key, label: LABEL[key], need: cost[key] ?? 0, have: internal.resources[key] }))

  const aura = towerAura(level)
  const nextAura = towerAura(next)
  const auraText = `暴擊 +${(aura.crit * 100).toFixed(1)}%／防禦 +${(aura.defBonus * 100).toFixed(1)}%`
  const row = towerFloor(floor)
  const cleared = floor <= towerBest
  const open = floor === towerBest + 1

  const floors = (
    <div style={{ marginTop: Math.round(8 * s), display: "flex", flexDirection: "column", gap: Math.round(6 * s) }}>
      {Array.from({ length: 5 }, (_, seg) => {
        const from = seg * 3 + 1
        const to = Math.min(TOWER_FLOORS, from + 2)
        return (
          <div
            key={seg}
            data-ui-id={`parchment_tower_seg_${seg + 1}`}
            style={{ display: "flex", alignItems: "center", gap: Math.round(6 * s) }}
          >
            <span
              style={{
                flex: "0 0 auto",
                width: Math.round(62 * s),
                fontSize: Math.round(10 * s),
                color: PARCHMENT.ink,
                letterSpacing: Math.round(1 * s),
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {from}–{to} 層
            </span>
            <div style={{ flex: "1 1 auto", minWidth: 0, display: "grid", gridTemplateColumns: `repeat(${to - from + 1}, minmax(0, 1fr))`, gap: Math.round(3 * s) }}>
              {Array.from({ length: to - from + 1 }, (_, offset) => {
                const n = from + offset
                const done = n <= towerBest
                const can = n === towerBest + 1
                const picked = n === floor
                return (
                  <button
                    key={n}
                    type="button"
                    data-ui-id={`parchment_tower_floor_${n}`}
                    data-state={done ? "cleared" : can ? "open" : "locked"}
                    onClick={() => setFloor(n)}
                    title={`第 ${n} 層`}
                    style={{
                      height: Math.round(24 * s),
                      border: 0,
                      padding: 0,
                      cursor: "pointer",
                      fontFamily: '"Noto Serif TC", serif',
                      fontSize: Math.round(11 * s),
                      fontVariantNumeric: "tabular-nums",
                      color: picked ? PARCHMENT.wood : done ? PARCHMENT.value : can ? PARCHMENT.gold : PARCHMENT.ink,
                      background: picked ? PARCHMENT.buttonOn : done ? PARCHMENT.statCell : PARCHMENT.paperShade,
                      boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${picked ? PARCHMENT.gold : can ? PARCHMENT.gold : PARCHMENT.woodHighlight}`,
                    }}
                  >
                    {n}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}

      <div
        data-ui-id="parchment_tower_detail"
        style={{
          marginTop: Math.round(4 * s),
          padding: Math.round(8 * s),
          background: PARCHMENT.paperShade,
          boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.gold}`,
          display: "flex",
          flexDirection: "column",
          gap: Math.round(5 * s),
          fontSize: Math.round(11 * s),
        }}
      >
        <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: Math.round(8 * s) }}>
          <span style={{ color: PARCHMENT.value, fontSize: Math.round(14 * s), letterSpacing: Math.round(1 * s) }}>{row.name}</span>
          <span style={{ color: PARCHMENT.ink, whiteSpace: "nowrap" }}>第 {row.floor} 層</span>
          <span style={{ marginLeft: "auto", whiteSpace: "nowrap", color: cleared || open ? PARCHMENT.value : PARCHMENT.ink }}>
            {cleared ? "已通關" : open ? "可挑戰" : "未解鎖"}
          </span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: Math.round(4 * s) }}>
          {row.enemy.map((draft, index) => (
            <span
              key={`${draft.type}_${index}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: Math.round(4 * s),
                padding: `${Math.round(1 * s)}px ${Math.round(6 * s)}px`,
                background: PARCHMENT.statCell,
                boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.woodHighlight}`,
              }}
            >
              <span>{unitName(draft.type)}</span>
              <span style={{ color: PARCHMENT.warn, fontVariantNumeric: "tabular-nums" }}>×{draft.count}</span>
            </span>
          ))}
        </div>
        <div style={{ display: "flex", gap: Math.round(12 * s), color: PARCHMENT.ink }}>
          <span>首通聲望 <b style={{ color: PARCHMENT.value }}>+{row.prestige}</b></span>
          <span>玉石 <b style={{ color: PARCHMENT.value }}>{row.jade}</b></span>
          <span>生鐵 <b style={{ color: PARCHMENT.value }}>{row.iron}</b></span>
        </div>
        <div style={{ display: "flex", gap: Math.round(6 * s), flexWrap: "wrap", alignItems: "center" }}>
          {open ? (
            <button
              type="button"
              data-ui-id="parchment_tower_fight"
              disabled={locked}
              onClick={() => onFightTower(floor)}
              style={{
                minHeight: Math.round(30 * s),
                padding: `0 ${Math.round(14 * s)}px`,
                border: 0,
                background: locked ? PARCHMENT.buttonOff : PARCHMENT.buttonOn,
                color: locked ? PARCHMENT.paperShade : PARCHMENT.paper,
                fontFamily: '"Noto Serif TC", serif',
                fontSize: Math.round(12 * s),
                cursor: locked ? "not-allowed" : "pointer",
                boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.gold}`,
              }}
            >
              挑戰本層
            </button>
          ) : null}
          {cleared ? (
            <button
              type="button"
              data-ui-id="parchment_tower_sweep"
              disabled={locked}
              onClick={() => onFightTower(floor)}
              style={{
                minHeight: Math.round(30 * s),
                padding: `0 ${Math.round(14 * s)}px`,
                border: 0,
                background: locked ? PARCHMENT.buttonOff : PARCHMENT.buttonOn,
                color: locked ? PARCHMENT.paperShade : PARCHMENT.paper,
                fontFamily: '"Noto Serif TC", serif',
                fontSize: Math.round(12 * s),
                cursor: locked ? "not-allowed" : "pointer",
                boxShadow: `inset 0 0 0 ${Math.round(1 * s)}px ${PARCHMENT.gold}`,
              }}
            >
              一鍵掃蕩（重複通關）
            </button>
          ) : null}
          {!cleared && !open ? <span style={{ color: PARCHMENT.ink }}>先通第 {floor - 1} 層方可挑戰</span> : null}
          {dev ? (
            <select
              value={floor}
              onChange={(event) => setFloor(Number(event.target.value))}
              style={{ minHeight: Math.round(28 * s), fontFamily: '"Noto Serif TC", serif', fontSize: Math.round(11 * s) }}
            >
              {Array.from({ length: TOWER_FLOORS }, (_, index) => index + 1).map((value) => (
                <option key={value} value={value}>
                  第 {value} 層
                </option>
              ))}
            </select>
          ) : null}
        </div>
        {lastTower ? <p data-ui-id="parchment_tower_result" style={{ margin: 0, color: PARCHMENT.value }}>{lastTower}</p> : null}
      </div>
    </div>
  )

  return (
    <ParchmentUpgradeFrame
      uiId="parchment_pagoda_panel"
      category={`寶塔 · 墨家鎮城塔${locked ? " · 未解鎖" : ""}`}
      title="墨家鎮城塔"
      level={level}
      nextLevel={next}
      artSrc={buildingArt(building.kind) ?? ""}
      secondsText={fmt(seconds)}
      gainLabel="全軍光環"
      gainValue={`暴擊 +${(aura.crit * 100).toFixed(1)}%`}
      gainNote={`防禦 +${(aura.defBonus * 100).toFixed(1)}%　·　升級後 ${(nextAura.crit * 100).toFixed(1)}%／${(nextAura.defBonus * 100).toFixed(1)}%`}
      stats={[
        { label: "已通層數", value: `${towerBest}／${TOWER_FLOORS}` },
        { label: "守城防禦", value: `+${(aura.defBonus * 100).toFixed(1)}%` },
        { label: "解鎖官府", value: `Lv.${facility?.unlockGov ?? "—"}` },
        { label: "等級上限", value: `Lv.${cap}` },
      ]}
      rows={[
        <>
          全軍光環 {auraText} → <strong style={{ color: PARCHMENT.value }}>暴擊 +{(nextAura.crit * 100).toFixed(1)}%／防禦 +{(nextAura.defBonus * 100).toFixed(1)}%</strong>
        </>,
        <>每級 +0.8% 暴擊、+1.5% 防禦，塔階與掃蕩獎勵隨等級沿用。</>,
        <>1–15 層共 5 段；已通層可一鍵掃蕩，重複通關不再給聲望。</>,
      ]}
      costs={costs}
      reason={reason}
      onConfirm={onUpgrade}
      onClose={onClose}
      scale={s}
      aside={floors}
      footerNote="升級與掃蕩沿用原有結算；羊皮紙外觀可於設定或 ?dev=1 控制台切回經典原版。"
    />
  )
}
