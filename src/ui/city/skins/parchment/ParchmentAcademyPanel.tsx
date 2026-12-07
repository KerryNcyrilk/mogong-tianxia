import { buildingArt } from "../../../../art/buildings.ts"
import { canPay, duration } from "../../../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../../../internal/types.ts"
import { buildCostForLevel } from "../../../../balance/wp13.ts"
import { FACILITIES, capFor, facilityLevel, upgradeBlock } from "../../../../config/facilities.ts"
import {
  TECH_GROUP_LABEL,
  TECH_MAX_LEVEL,
  techByGroup,
  techCost,
  techLevelOf,
  techProgress,
  techUnlockLevel,
  techUnlockedAt,
  type TechGroup,
} from "../../../../config/techTree.ts"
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

function fmt(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

const GROUPS: TechGroup[] = ["domestic", "military", "defence"]

/**
 * WP-54C 試點三：墨家書院羊皮紙面板。
 * 只重繪外觀：書院升級、12 項墨經研習、資源扣費全部沿用 CityScreen 原有 handler。
 */
export function ParchmentAcademyPanel({
  building,
  internal,
  scale = 1,
  progression,
  tech,
  locked = false,
  lockReason,
  onStudy,
  onUpgrade,
  onClose,
}: {
  building: BuildingDef
  internal: InternalState
  scale?: number
  progression?: ProgressionInput
  tech: Readonly<Record<string, number>>
  locked?: boolean
  lockReason?: string
  onStudy: (id: string) => void
  onUpgrade: () => void
  onClose: () => void
}) {
  const facility = FACILITIES.find((item) => item.id === "academy")
  const gov = facilityLevel(internal.levels, "gov")
  const level = Math.max(1, Math.floor(internal.levels[building.kind] ?? 1))
  const next = level + 1
  const cap = capFor("academy", gov)
  const capped = upgradeBlock("academy", internal.levels, progression)
  const tutorialInput: TutorialSnapshot | undefined = progression
    ? { step: progression.tutorialStep, completed: progression.tutorialCompleted }
    : undefined
  const tutorialSpec = tutorialBuildSpec("academy", next, tutorialInput)
  const seconds = tutorialSpec?.seconds ?? duration(building, next)
  const cost = (tutorialSpec?.cost ?? buildCostForLevel(building.cost as Record<string, number>, next)) as Partial<Record<ResourceKey, number>>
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

  const progress = techProgress(tech)
  const unlockedCount = GROUPS.flatMap((group) => techByGroup(group)).filter((def) => techUnlockedAt(def, level)).length

  const techList = (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gap: Math.round(4 * scale),
      }}
    >
      {GROUPS.flatMap((group) =>
        techByGroup(group).map((def) => {
          const techLv = techLevelOf(tech, def.id)
          const techCapped = techLv >= TECH_MAX_LEVEL
          const need = techUnlockLevel(def)
          const unlocked = techUnlockedAt(def, level)
          const price = techCost(def, techLv)
          const ok = !locked && unlocked && !techCapped && canPay(internal, price)
          const parts = [`刀 ${price.coin}`]
          if (price.wood) parts.push(`木 ${price.wood}`)
          if (price.stone) parts.push(`石 ${price.stone}`)
          if (price.iron) parts.push(`鐵 ${price.iron}`)
          return (
            <div
              key={def.id}
              data-ui-id={`parchment_tech_row_${def.id}`}
              data-state={!unlocked ? "locked" : techCapped ? "capped" : "open"}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: Math.round(1 * scale),
                minWidth: 0,
                lineHeight: 1.15,
                padding: `${Math.round(2 * scale)}px ${Math.round(6 * scale)}px`,
                background: unlocked ? PARCHMENT.statCell : PARCHMENT.paperShade,
                boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${PARCHMENT.woodHighlight}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: Math.round(5 * scale) }}>
                <span
                  style={{
                    flex: "1 1 auto",
                    minWidth: 0,
                    color: PARCHMENT.ink,
                    fontSize: Math.round(11 * scale),
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  <span style={{ color: PARCHMENT.ink }}>{TECH_GROUP_LABEL[group]} · </span>
                  {def.name}
                  <span style={{ color: PARCHMENT.value, marginLeft: Math.round(4 * scale), fontVariantNumeric: "tabular-nums" }}>
                    Lv.{techLv}／{TECH_MAX_LEVEL}
                  </span>
                </span>
                <button
                  type="button"
                  data-ui-id={`parchment_tech_study_${def.id}`}
                  data-locked={!unlocked || locked ? "1" : undefined}
                  disabled={!ok}
                  onClick={() => {
                    if (ok) onStudy(def.id)
                  }}
                  style={{
                    flex: "0 0 auto",
                    minHeight: Math.round(22 * scale),
                    border: 0,
                    padding: `0 ${Math.round(7 * scale)}px`,
                    fontFamily: '"Noto Serif TC", serif',
                    fontSize: Math.round(10 * scale),
                    cursor: ok ? "pointer" : "not-allowed",
                    color: ok ? PARCHMENT.paper : PARCHMENT.ink,
                    background: ok ? PARCHMENT.buttonOn : PARCHMENT.statCell,
                    boxShadow: `inset 0 0 0 ${Math.round(1 * scale)}px ${ok ? PARCHMENT.gold : PARCHMENT.woodHighlight}`,
                  }}
                >
                  {locked ? "封存" : !unlocked ? `需 Lv.${need}` : techCapped ? "滿級" : "研習"}
                </button>
              </div>
              <span
                title={`${def.effect} · ${unlocked ? (techCapped ? "已滿級" : parts.join(" · ")) : `需書院 Lv.${need}`}`}
                style={{
                  color: PARCHMENT.ink,
                  fontSize: Math.round(9 * scale),
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {def.effect} · {unlocked ? (techCapped ? "已滿級" : parts.join(" · ")) : `需書院 Lv.${need}`}
              </span>
            </div>
          )
        }),
      )}
    </div>
  )

  const groupsSummary = GROUPS.map((group) => {
    const defs = techByGroup(group)
    const learned = defs.filter((def) => techLevelOf(tech, def.id) > 0).length
    return (
      <span key={group} style={{ color: PARCHMENT.ink }}>
        {TECH_GROUP_LABEL[group]} <b style={{ color: PARCHMENT.value }}>{learned}／{defs.length}</b>
      </span>
    )
  })

  return (
    <ParchmentUpgradeFrame
      uiId="parchment_academy_panel"
      category={`書院 · 墨家書院${locked ? " · 未解鎖" : ""}`}
      title="墨家書院"
      level={level}
      nextLevel={next}
      artSrc={buildingArt(building.kind) ?? undefined}
      artFallback={
        <div
          data-ui-id="parchment_academy_badge"
          style={{
            width: Math.round(56 * scale),
            height: Math.round(56 * scale),
            flex: "0 0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: PARCHMENT.paperShade,
            boxShadow: `0 0 0 ${Math.round(2 * scale)}px ${PARCHMENT.wood}, 0 0 0 ${Math.round(3 * scale)}px ${PARCHMENT.bronzeEdge}`,
          }}
        >
          <svg width={Math.round(38 * scale)} height={Math.round(38 * scale)} viewBox="0 0 38 38" aria-hidden="true">
            <rect x="7" y="4" width="24" height="30" fill={PARCHMENT.paper} stroke={PARCHMENT.wood} strokeWidth="1.4" />
            <path d="M7 8 Q4 19 7 30" fill="none" stroke={PARCHMENT.bronzeEdge} strokeWidth="1.4" />
            <path d="M31 8 Q34 19 31 30" fill="none" stroke={PARCHMENT.bronzeEdge} strokeWidth="1.4" />
            <path d="M11 12 h16 M11 16 h16 M11 20 h12 M11 24 h16" stroke={PARCHMENT.ink} strokeWidth="1.1" />
            <rect x="18" y="25.5" width="7" height="5" fill={PARCHMENT.warn} />
          </svg>
        </div>
      }
      secondsText={fmt(seconds)}
      gainLabel="墨經研習"
      gainValue={`已研 ${progress.learned}／${progress.total}`}
      gainNote={`書院 Lv.${level} 決定高階墨經解鎖　·　升級後 Lv.${next}`}
      stats={[
        { label: "已研墨經", value: `${progress.learned}／${progress.total}` },
        { label: "已解鎖", value: `${unlockedCount} 項` },
        { label: "解鎖官府", value: `Lv.${facility?.unlockGov ?? "—"}` },
        { label: "等級上限", value: `Lv.${cap}` },
      ]}
      rows={[
        <>{groupsSummary}</>,
        <>每項墨經 Lv.1–5，研習即時扣刀幣、木材、石頭、生鐵，加成即時生效。</>,
        <>書院等級越高，可研墨經越多；升級沿用原有工期與資源結算。</>,
      ]}
      costs={costs}
      reason={reason}
      onConfirm={onUpgrade}
      onClose={onClose}
      scale={scale}
      aside={techList}
      footerNote="書院升級與墨經研習沿用原有結算；羊皮紙外觀可於設定或 ?dev=1 控制台切回經典原版。"
    />
  )
}
