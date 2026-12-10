import { buildingArt } from "../../../../art/buildings.ts"
import { canPay, duration } from "../../../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../../../internal/types.ts"
import { buildCostForLevel } from "../../../../balance/wp13.ts"
import { FACILITIES, capFor, facilityLevel, upgradeBlock } from "../../../../config/facilities.ts"
import { wallDurability, wallReduction } from "../../../../config/economy.ts"
import { SEASON_META, type Season } from "../../../../config/seasons.ts"
import { tutorialBuildSpec, type TutorialSnapshot } from "../../../../config/tutorial.ts"
import { facilityUnlockInfo, type ProgressionInput } from "../../../../config/progression.ts"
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

function fmt(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

/**
 * WP-54A 試點一：北城門（北門塔）升級面板 · 羊皮紙版。
 * 只讀升級資料並把「開始營造」交回原有的 `confirmUpgrade`；出征／駐防／烽火邏輯完全不變。
 * 關閉 `parchmentUpgradeUi` 時整個目錄不會被掛載。
 */
export function ParchmentNorthGatePanel({
  building,
  internal,
  scale = 1,
  progression,
  forceReason = null,
  season = null,
  onConfirm,
  onClose,
}: {
  building: BuildingDef
  internal: InternalState
  scale?: number
  progression?: ProgressionInput
  forceReason?: string | null
  season?: Season | null
  onConfirm: () => void
  onClose: () => void
}) {
  // WP-57A：面板內部尺寸與羊皮紙殼同一上限。
  const s = Math.min(scale, 1)
  const facility = FACILITIES.find((item) => item.id === "gate_n")
  const gov = facilityLevel(internal.levels, "gov")
  const level = internal.levels[building.kind] ?? 1
  const next = level + 1
  const cap = capFor("gate_n", gov)
  const capped = facility ? upgradeBlock("gate_n", internal.levels, progression) : ""
  const lockInfo = progression ? facilityUnlockInfo("gate_n", progression) : null
  const locked = lockInfo !== null && !lockInfo.unlocked

  const tutorialInput: TutorialSnapshot | undefined = progression
    ? { step: progression.tutorialStep, completed: progression.tutorialCompleted }
    : undefined
  const tutorialSpec = tutorialBuildSpec("gate_n", next, tutorialInput)
  const seconds = tutorialSpec?.seconds ?? duration(building, next)
  const cost = (tutorialSpec?.cost ?? buildCostForLevel(building.cost as Record<string, number>, next, building.kind, facilityLevel(internal.levels, "gov"))) as Partial<Record<ResourceKey, number>>

  const building2 = internal.slots.some((slot) => slot.kind === building.kind && slot.status !== "queued")
  const queueFull = !internal.slots.some((slot) => slot.kind === "" || slot.status === "queued")
  const affordable = canPay(internal, cost)
  const computed = locked
    ? (lockInfo?.reason ?? "尚未解鎖")
    : building2
      ? "同一建築已在施工"
      : queueFull
        ? "營造隊列已滿"
        : level >= cap
          ? "已達當前等級上限（需先升官府）"
          : affordable
            ? ""
            : "資源不足"
  const reason = forceReason ?? (capped || computed || null)

  const costs = (Object.keys(LABEL) as ResourceKey[])
    .filter((key) => (cost[key] ?? 0) > 0)
    .map((key) => ({ key, label: LABEL[key], need: cost[key] ?? 0, have: internal.resources[key] }))

  const wallA = wallDurability(level)
  const wallB = wallDurability(next)
  const reduceA = (wallReduction(level) * 100).toFixed(1)
  const reduceB = (wallReduction(next) * 100).toFixed(1)
  const winter = season === "winter"

  return (
    <ParchmentUpgradeFrame
      uiId="parchment_northgate_panel"
      category={`北城門 · 北門塔${locked ? " · 未解鎖" : ""}`}
      title="北門塔"
      level={level}
      nextLevel={next}
      artSrc={buildingArt(building.kind) ?? ""}
      secondsText={fmt(seconds)}
      gainLabel="城牆耐久"
      gainValue={`${wallA.toLocaleString()} → ${wallB.toLocaleString()}`}
      gainNote={`守城減傷 ${reduceA}% → ${reduceB}%`}
      stats={[
        { label: "守城減傷", value: `${reduceB}%` },
        { label: "烽火波次", value: "五波" },
        { label: "解鎖官府", value: `Lv.${facility?.unlockGov ?? "—"}` },
        { label: "等級上限", value: `Lv.${cap}` },
      ]}
      rows={[
        <>
          城牆耐久 <strong style={{ color: PARCHMENT.value }}>{wallA.toLocaleString()}</strong> →{" "}
          <strong style={{ color: PARCHMENT.value }}>{wallB.toLocaleString()}</strong>
        </>,
        <>
          守城減傷 <strong style={{ color: PARCHMENT.value }}>{reduceA}%</strong> →{" "}
          <strong style={{ color: PARCHMENT.value }}>{reduceB}%</strong>
        </>,
        <>北門駐防、城防警戒與烽火五波流程完全不變。</>,
        winter ? <>{SEASON_META.winter.title}：城牆耐久與守城減傷額外 +20%。</> : <>現時天時未觸發北門加成。</>,
      ]}
      costs={costs}
      reason={reason}
      onConfirm={onConfirm}
      onClose={onClose}
      scale={s}
      footerNote="升級只改城防數值；羊皮紙外觀可於設定或 ?dev=1 控制台切回經典原版。"
    />
  )
}
