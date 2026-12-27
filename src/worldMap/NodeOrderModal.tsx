/**
 * WP-38C 據點「軍令卡」彈窗：
 * - 指派閒置武將與 7 兵種撥兵（嚴格按 刀→弓→盾→戟→騎→學→獸 序）
 * - 顯示推薦戰力紅綠燈、首通獎勵、每時進貢、突發軍情
 * - 拔營出征（蓋印動畫＋震動回饋）與鳴金召回（全額退兵退將）
 */

import { useMemo, useState } from "react"
import type { GeneralConfig, RosterState } from "../general/types.ts"
import { formationEffectsOf } from "../general/formationPref.ts"
import { isGeneralInExpeditionSlots } from "../config/northGateDefense.ts"
import type { ProgressionInput } from "../config/progression.ts"
import {
  WORLD_RESOURCE_LABELS,
  WORLD_TROOP_ORDER,
  WORLD_UNIT_LABELS,
  type WorldFaction,
  type WorldNodeDef,
} from "../config/worldMapNodes.ts"
import {
  battleForecast,
  busyWorldGeneralIds,
  calcArmyPower,
  effectiveWorldMarchFactor,
  formatCountdownMMSS,
  isSoleGeneralExempt,
  totalTroopsCount,
  type WorldEmergencyEvent,
  type WorldMapState,
  type WorldMarchOrder,
} from "./engine.ts"
import { DISPATCH_SEAL_MS, canPlayWorldMapVfx, playWorldMapSound } from "../vfx/worldMapVfx.ts"

export interface NodeOrderModalProps {
  node: WorldNodeDef
  worldState: WorldMapState
  roster: RosterState
  config: GeneralConfig
  marchFactor: number
  prestige?: number
  progression?: ProgressionInput
  now: number
  emergency: WorldEmergencyEvent | null
  focusOrderId?: string | null
  onDispatch: (payload: { nodeId: string; generalId: string; troops: Record<string, number> }) => boolean
  onRecall: (orderId: string) => void
  onClose: () => void
}

const FACTION_LABEL: Readonly<Record<WorldFaction, string>> = {
  ally: "我方",
  enemy: "列國",
  neutral: "中立",
}

function formatResourceList(map: Readonly<Record<string, number>>): string[] {
  const rows: string[] = []
  for (const [k, v] of Object.entries(map)) {
    if (typeof v === "number" && v > 0) rows.push(`${WORLD_RESOURCE_LABELS[k] ?? k} +${v}`)
  }
  return rows
}

export function NodeOrderModal({
  node,
  worldState,
  roster,
  config,
  marchFactor,
  prestige = 0,
  progression,
  now,
  emergency,
  onDispatch,
  onRecall,
  onClose,
}: NodeOrderModalProps) {
  const faction = worldState.factions[node.id] ?? node.initialFaction
  const busyIds = useMemo(() => busyWorldGeneralIds(worldState), [worldState])
  const garrisonId = roster.northGateDefense?.garrisonGeneralId ?? null
  const soleExempt = isSoleGeneralExempt(roster)
  const isEmergencyHere = emergency?.nodeId === node.id
  const pausedUntil = worldState.tributePausedUntil[node.id] ?? 0
  const tributePaused = pausedUntil > now

  const activeOrders = useMemo(
    () =>
      worldState.orders.filter(
        (order) =>
          (order.status === "marching" || order.status === "returning") &&
          order.nodeId === node.id,
      ),
    [worldState.orders, node.id],
  )

  const idleGenerals = useMemo(
    () =>
      roster.generals.filter(
        (g) =>
          g.id !== garrisonId &&
          !busyIds.has(g.id) &&
          roster.busyReasons?.[g.id] !== "world_march" &&
          !roster.training?.[g.id] &&
          (soleExempt || !isGeneralInExpeditionSlots(roster, g.id, prestige, progression)),
      ),
    [roster, garrisonId, busyIds, soleExempt, prestige, progression],
  )

  const [generalId, setGeneralId] = useState<string>(() => idleGenerals[0]?.id ?? "")
  const [troops, setTroops] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {}
    for (const unit of WORLD_TROOP_ORDER) {
      const stock = Math.max(0, Math.floor(roster.troops[unit] ?? 0))
      if (unit === "blade" && stock > 0) initial[unit] = Math.min(stock, 120)
      else initial[unit] = 0
    }
    return initial
  })
  const [sealing, setSealing] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")

  const chosenGeneral = roster.generals.find((g) => g.id === generalId) ?? null
  const sentTotal = totalTroopsCount(troops)
  const playerPower = calcArmyPower(chosenGeneral, troops, config)
  const targetPower = isEmergencyHere ? emergency!.enemyPower : node.enemyPower
  const forecast = battleForecast(playerPower, targetPower)
  const formationFx = formationEffectsOf(roster.formationPref)
  const effectiveFactor = effectiveWorldMarchFactor(marchFactor, roster.formationPref)
  const travelSec = Math.max(15, Math.round(node.marchSeconds * effectiveFactor))
  const marchBonusPct = Math.round((1 - formationFx.worldMarchMul) * 100)
  const firstClearItems = formatResourceList(node.firstClearReward)
  const tributeItems = formatResourceList(node.tributePerHour as Record<string, number>)

  const applyHalfStock = () => {
    const next: Record<string, number> = {}
    for (const unit of WORLD_TROOP_ORDER) {
      const stock = Math.max(0, Math.floor(roster.troops[unit] ?? 0))
      next[unit] = stock > 0 ? Math.max(1, Math.floor(stock * 0.5)) : 0
    }
    setTroops(next)
    setErrorMsg("")
  }

  const clearTroops = () => {
    const next: Record<string, number> = {}
    for (const unit of WORLD_TROOP_ORDER) next[unit] = 0
    setTroops(next)
  }

  const handleDispatch = () => {
    setErrorMsg("")
    if (!chosenGeneral) {
      setErrorMsg("請先指派一名閒置武將")
      return
    }
    if (sentTotal <= 0) {
      setErrorMsg("請先調撥至少一名兵卒")
      return
    }
    const ok = onDispatch({ nodeId: node.id, generalId: chosenGeneral.id, troops })
    if (!ok) {
      setErrorMsg("出征失敗：請確認武將空閒且庫存兵力充足")
      return
    }
    if (canPlayWorldMapVfx()) {
      setSealing(true)
      playWorldMapSound("seal")
      window.setTimeout(() => {
        setSealing(false)
        onClose()
      }, DISPATCH_SEAL_MS + 140)
    } else {
      onClose()
    }
  }

  const isGatherMode = node.kind === "resource" && faction === "ally" && !isEmergencyHere
  const actionLabel = isEmergencyHere ? "星夜馳援" : isGatherMode ? "遣隊採集" : "拔營出征"

  return (
    <div className="wm-modal-backdrop" onClick={onClose} data-ui-id="wm_node_backdrop">
      <div
        className={sealing ? "wm-modal-card is-shaking" : "wm-modal-card"}
        role="dialog"
        aria-modal="true"
        aria-label={`${node.name}軍令卡`}
        data-ui-id="wm_node_modal"
        onClick={(event) => event.stopPropagation()}
      >
        {sealing ? (
          <div className="wm-dispatch-seal" aria-hidden="true">
            出征
          </div>
        ) : null}

        <div className="wm-modal-header">
          <h3 className="wm-modal-title">
            <span>{node.name}</span>
            <span className={`wm-faction-tag is-${faction}`}>{FACTION_LABEL[faction]}</span>
            {node.kind === "capital" ? <span className="wm-chip">王畿中樞</span> : null}
          </h3>
          <button type="button" className="wm-btn" onClick={onClose} data-ui-id="wm_node_close">
            關閉
          </button>
        </div>

        <p style={{ margin: "0 0 8px", fontSize: 12, lineHeight: 1.55, color: "#4f3720" }}>{node.lore}</p>

        {isEmergencyHere && emergency ? (
          <div className="wm-emergency-box" data-ui-id="wm_emergency_section">
            <div style={{ fontSize: 13, fontWeight: 700, color: "#a8281e", marginBottom: 4 }}>
              突發軍情：{emergency.title}（餘 {formatCountdownMMSS(emergency.expiresAt - now)}）
            </div>
            <div style={{ fontSize: 12, color: "#3b221a", marginBottom: 6 }}>{emergency.desc}</div>
            <div className="wm-chip-row">
              <span className="wm-chip">來犯兵勢 {emergency.enemyPower}</span>
              {formatResourceList(emergency.reward).map((label) => (
                <span key={label} className="wm-chip">{label}</span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="wm-section">
          <div className="wm-section-title">據點軍情與歲貢</div>
          <div className="wm-chip-row">
            <span className="wm-chip">
              單程行軍 {formatCountdownMMSS(travelSec * 1000)}
            </span>
            {marchBonusPct > 0 ? (
              <span
                className="wm-chip"
                data-ui-id="wm_formation_march_bonus"
                style={{ borderColor: "#2e4a36", color: "#2e4a36", fontWeight: 700 }}
              >
                {formationFx.name} · 行軍 -{marchBonusPct}%
              </span>
            ) : null}
            {node.kind !== "capital" ? (
              <span className="wm-chip">
                {isEmergencyHere ? "敵軍來犯" : "守軍兵勢"} {targetPower}
              </span>
            ) : null}
            {tributePaused ? (
              <span className="wm-chip" style={{ borderColor: "#a8281e", color: "#a8281e" }}>
                進貢暫停（餘 {formatCountdownMMSS(pausedUntil - now)}）
              </span>
            ) : null}
            {tributeItems.map((label) => (
              <span key={label} className="wm-chip">每時 {label}</span>
            ))}
          </div>
          {faction !== "ally" && firstClearItems.length > 0 ? (
            <div className="wm-chip-row" style={{ marginTop: 6 }}>
              <span style={{ fontSize: 11, color: "#8e241c", fontWeight: 700, alignSelf: "center" }}>首通嘉獎：</span>
              {firstClearItems.map((label) => (
                <span key={label} className="wm-chip">{label}</span>
              ))}
            </div>
          ) : null}
        </div>

        {activeOrders.length > 0 ? (
          <div className="wm-section" data-ui-id="wm_active_orders">
            <div className="wm-section-title">在途軍令</div>
            {activeOrders.map((order: WorldMarchOrder) => (
              <div key={order.id} className="wm-order-row">
                <div>
                  <strong>{order.generalName}</strong>
                  <span style={{ marginLeft: 6, color: "#5c4328" }}>
                    {order.status === "returning" ? "返程中" : "行軍中"} · 兵力 {totalTroopsCount(order.troops)}
                  </span>
                  <div style={{ fontSize: 11, color: "#735432" }}>
                    預計抵達餘 {formatCountdownMMSS(order.arriveAt - now)}
                  </div>
                </div>
                <button
                  type="button"
                  className="wm-btn"
                  data-ui-id="wm_recall_btn"
                  onClick={() => onRecall(order.id)}
                >
                  鳴金召回
                </button>
              </div>
            ))}
          </div>
        ) : null}

        {node.kind !== "capital" ? (
          <>
            <div className="wm-section">
              <div className="wm-section-title">指派閒置武將（與主城四格陣容・北門駐防互斥）</div>
              {soleExempt && roster.generals.length === 1 ? (
                <div
                  data-ui-id="wm_sole_general_notice"
                  style={{
                    fontSize: 11,
                    color: "#2e4a36",
                    background: "rgba(46, 74, 54, 0.1)",
                    border: "1px solid #2e4a36",
                    padding: "4px 7px",
                    marginBottom: 6,
                  }}
                >
                  獨將防鎖死保護：麾下僅有 1 名武將，允許兼顧遠征；出征途中可隨時鳴金召回返城出戰。
                </div>
              ) : null}
              {roster.generals.length === 0 ? (
                <div style={{ fontSize: 12, color: "#735432" }}>麾下尚無武將，請先於酒館延攬。</div>
              ) : (
                <div className="wm-general-grid">
                  {roster.generals.map((g) => {
                    const isGarrison = g.id === garrisonId
                    const isMarching = busyIds.has(g.id) || roster.busyReasons?.[g.id] === "world_march"
                    const isTraining = Boolean(roster.training?.[g.id])
                    const inLineup =
                      !soleExempt && isGeneralInExpeditionSlots(roster, g.id, prestige, progression)
                    const disabled = isGarrison || isMarching || isTraining || inLineup
                    const tag = isGarrison
                      ? "駐防北門"
                      : isMarching
                        ? "遠征途中"
                        : isTraining
                          ? "修煉中"
                          : inLineup
                            ? "在陣出征"
                            : soleExempt
                              ? "獨將免鎖"
                              : "閒置"
                    const selected = generalId === g.id && !disabled
                    return (
                      <button
                        key={g.id}
                        type="button"
                        disabled={disabled}
                        className={selected ? "wm-general-btn is-selected" : "wm-general-btn"}
                        data-ui-id={`wm_general_${g.id}`}
                        onClick={() => {
                          setGeneralId(g.id)
                          setErrorMsg("")
                        }}
                      >
                        <div>{g.name}</div>
                        <div style={{ fontSize: 10, color: disabled ? "#8e241c" : "#5c4328" }}>
                          {g.level}級 · {tag}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
              {!soleExempt && idleGenerals.length === 0 && roster.generals.length > 0 ? (
                <div style={{ fontSize: 11, color: "#8e241c", marginTop: 6 }}>
                  目前無閒置武將：請先於酒館延攬新將，或先撤下北門駐防／主城編隊後再遣遠征。
                </div>
              ) : null}
            </div>

            <div className="wm-section">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span className="wm-section-title" style={{ marginBottom: 0 }}>
                  撥兵編制（刀→弓→盾→戟→騎→學→獸）
                </span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button type="button" className="wm-btn" onClick={applyHalfStock} style={{ padding: "2px 7px", fontSize: 11 }}>
                    半倉出動
                  </button>
                  <button type="button" className="wm-btn" onClick={clearTroops} style={{ padding: "2px 7px", fontSize: 11 }}>
                    歸零
                  </button>
                </div>
              </div>
              {WORLD_TROOP_ORDER.map((unit) => {
                const stock = Math.max(0, Math.floor(roster.troops[unit] ?? 0))
                const val = Math.min(stock, Math.max(0, troops[unit] ?? 0))
                return (
                  <div key={unit} className="wm-troop-row">
                    <span>{WORLD_UNIT_LABELS[unit] ?? unit}</span>
                    <input
                      type="range"
                      min={0}
                      max={stock}
                      step={1}
                      value={val}
                      disabled={stock <= 0}
                      aria-label={`${WORLD_UNIT_LABELS[unit] ?? unit}出征數量`}
                      onChange={(event) => {
                        const qty = Number(event.target.value)
                        setTroops((prev) => ({ ...prev, [unit]: Number.isFinite(qty) ? qty : 0 }))
                        setErrorMsg("")
                      }}
                    />
                    <span style={{ textAlign: "right", fontWeight: 600 }}>{val}</span>
                    <span style={{ textAlign: "right", fontSize: 11, color: "#6b5235" }}>/{stock}</span>
                  </div>
                )
              })}
            </div>

            {errorMsg ? (
              <div style={{ color: "#a8281e", fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                {errorMsg}
              </div>
            ) : null}

            <div className="wm-modal-footer">
              <div style={{ fontSize: 12, color: "#4f3720" }}>
                出征兵力 <strong>{sentTotal}</strong> · 軍勢 <strong>{playerPower}</strong>
                {targetPower > 0 ? (
                  <span
                    style={{
                      marginLeft: 8,
                      fontWeight: 700,
                      color:
                        forecast.tier === "favored"
                          ? "#2e4a36"
                          : forecast.tier === "even"
                            ? "#8a6219"
                            : "#a8281e",
                    }}
                  >
                    （{forecast.label}）
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                className="wm-btn wm-btn-crimson"
                data-ui-id="wm_dispatch_btn"
                disabled={sealing || !chosenGeneral || sentTotal <= 0}
                onClick={handleDispatch}
              >
                {actionLabel}
              </button>
            </div>
          </>
        ) : (
          <div className="wm-modal-footer">
            <span style={{ fontSize: 12, color: "#5c4328" }}>點擊四周城池、關隘或野地，即可調遣遠征偏師。</span>
            <button type="button" className="wm-btn" onClick={onClose}>
              返回山河卷
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
