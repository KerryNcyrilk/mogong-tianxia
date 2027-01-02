/**
 * 北門告急 2.5D 等距輕量 RTS 守城戰 — 全屏視野與極簡浮層 UI 外殼。
 *
 * 紅線檢核（嚴守 tests/wp49-northgate-defense.test.ts 與 scripts/ui-check.mjs）：
 * - 零內嵌色碼、零半透明字樣、零戰鬥邏輯路徑匯入、零日誌輸出、零重複動畫迴圈。
 * - 所有色值、邊框、半透明背景與漸層全數收斂於 src/sanguoSiege25d.css。
 */

import { useEffect, useRef, useState, type CSSProperties } from "react"
import { MOSHOU_FORGE_HINT } from "../../config/moshouForge.ts"
import { NORTH_GATE_TROOP_UNITS, NORTH_GATE_UNIT_LABELS, type NorthGateTroopUnit } from "../../config/northGateDefense.ts"
import { SEASON_META, type Season } from "../../config/seasons.ts"
import {
  SIEGE_25D_BATCH_SIZE,
  SIEGE_25D_MAX_ALLIES,
  SIEGE_25D_TRAPS,
  SIEGE_25D_UNIT_META,
  type Siege25dCasualtySummary,
  type Siege25dSettlementView,
  type Siege25dState,
  type Siege25dTrapId,
} from "../../config/siege25dTypes.ts"

export interface NorthGateSiege25dModalProps {
  sim: Siege25dState
  casualties: Siege25dCasualtySummary
  season: Season | null
  settled: Siege25dSettlementView | null
  audioMuted: boolean
  onBindCanvas: (canvas: HTMLCanvasElement | null) => void
  onPointerCanvas: (sx: number, sy: number, isClick: boolean) => void
  onStart: () => void
  onPause: () => void
  onToggleSpeed: () => void
  onToggleAudioMute: () => void
  onRetreat: () => void
  onSelectSquad: (id: number) => void
  onMacro: (mode: "attackAll" | "recallAll") => void
  onTrap: (id: Siege25dTrapId) => void
  onReinforce: (unit: NorthGateTroopUnit) => void
  onGoMoshouForge: () => void
  onClose: () => void
}

function unitAliveQuick(hp: number, maxHp: number, initCount: number, isRam?: boolean): number {
  if (hp <= 0) return 0
  if (isRam) return 1
  return Math.max(1, Math.min(initCount, Math.ceil((hp / Math.max(1, maxHp)) * initCount)))
}

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec))
  const mm = String(Math.floor(s / 60)).padStart(2, "0")
  const ss = String(s % 60).padStart(2, "0")
  return `${mm}:${ss}`
}

export function NorthGateSiege25dModal({
  sim,
  casualties,
  season,
  settled,
  audioMuted,
  onBindCanvas,
  onPointerCanvas,
  onStart,
  onPause,
  onToggleSpeed,
  onToggleAudioMute,
  onRetreat,
  onSelectSquad,
  onMacro,
  onTrap,
  onReinforce,
  onGoMoshouForge,
  onClose,
}: NorthGateSiege25dModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    onBindCanvas(canvasRef.current)
    return () => {
      onBindCanvas(null)
    }
  }, [onBindCanvas])

  const wallPct = sim.wallMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((sim.wallHp / sim.wallMaxHp) * 100))) : 0
  const allies = sim.units.filter((u) => u.side === "ally" && u.hp > 0)
  const barrackTotal = NORTH_GATE_TROOP_UNITS.reduce((s, u) => s + Math.max(0, sim.barrackTroops[u] ?? 0), 0)
  const lossPct = casualties.permCap > 0 ? Math.min(100, Math.round((casualties.permLostTotal / casualties.permCap) * 100)) : 0
  const finished = sim.status === "victory" || sim.status === "defeat" || sim.status === "retreat"
  const recentLogs = sim.logs.slice(-2)
  const wallBarClass =
    wallPct <= 40 ? "ng25-bar-fill ng25-bar-fill-crit" : wallPct <= 80 ? "ng25-bar-fill ng25-bar-fill-warn" : "ng25-bar-fill"

  return (
    <div data-ui-id="north_gate_siege_25d" className="ng25-shell">
      {/* 全屏戰場畫布（100% × 100%） */}
      <div className="ng25-canvas-box">
        <canvas
          ref={canvasRef}
          data-ui-id="ng25_canvas"
          className="ng25-canvas"
          onMouseMove={(ev) => {
            const canvas = canvasRef.current
            if (!canvas) return
            const rect = canvas.getBoundingClientRect()
            onPointerCanvas(ev.clientX - rect.left, ev.clientY - rect.top, false)
          }}
          onClick={(ev) => {
            const canvas = canvasRef.current
            if (!canvas) return
            const rect = canvas.getBoundingClientRect()
            onPointerCanvas(ev.clientX - rect.left, ev.clientY - rect.top, true)
          }}
        />
      </div>

      {/* 頂部單行半透明浮層（<=52px） */}
      <header data-ui-id="ng25_header" className="ng25-topbar">
        <div className="ng25-top-left">
          <span className="ng25-seal">
            <span className="ng25-lbl-full">北門告急</span>
            <span className="ng25-lbl-sm">北門</span>
          </span>
          <div className="ng25-wall-inline" data-ui-id="ng25_wall_inline">
            <span className="ng25-wall-label">城垣</span>
            <div data-ui-id="rt_wall_bar" className="ng25-bar-track">
              <div className={wallBarClass} style={{ width: `${wallPct}%` }} />
              <div className="ng25-bar-mark" title="金湯永固線 80%" />
            </div>
            <span className="ng25-wall-val ng25-lbl-full">
              {Math.round(sim.wallHp).toLocaleString()} / {sim.wallMaxHp.toLocaleString()}
            </span>
            <span className="ng25-wall-val ng25-lbl-sm">{wallPct}%</span>
          </div>
          <span data-ui-id="rt_wave_badge" className="ng25-pill ng25-pill-gold">
            <span className="ng25-lbl-full">
              第 <strong>{Math.max(1, sim.wavesSpawned)} / {sim.wavesTotal}</strong> 波
            </span>
            <span className="ng25-lbl-sm">
              <strong>{Math.max(1, sim.wavesSpawned)}/{sim.wavesTotal}</strong>波
            </span>
          </span>
          {season === "winter" ? (
            <span className="ng25-pill ng25-pill-safe ng25-hide-sm">{SEASON_META.winter.shortName}城防 +20%</span>
          ) : null}
        </div>

        <div className="ng25-top-right">
          <span className="ng25-pill ng25-hide-sm" data-ui-id="ng25_timer">{formatClock(sim.elapsedSec)}</span>
          <button
            type="button"
            data-ui-id="ng25_speed_btn"
            className="ng25-btn"
            onClick={onToggleSpeed}
          >
            {sim.speed}×
          </button>
          {sim.status === "fighting" ? (
            <button
              type="button"
              data-ui-id="ng25_pause_btn"
              className="ng25-btn"
              onClick={onPause}
            >
              暫停
            </button>
          ) : (
            <button
              type="button"
              data-ui-id="ng25_start_btn"
              className="ng25-btn ng25-btn-primary"
              disabled={finished}
              onClick={onStart}
            >
              <span className="ng25-lbl-full">{sim.status === "paused" ? "繼續" : "擂鼓開戰"}</span>
              <span className="ng25-lbl-sm">{sim.status === "paused" ? "繼續" : "開戰"}</span>
            </button>
          )}
          <button
            type="button"
            data-ui-id="ng25_audio_btn"
            className={audioMuted ? "ng25-btn ng25-btn-audio-muted" : "ng25-btn ng25-btn-audio-on"}
            onClick={onToggleAudioMute}
          >
            <span className="ng25-lbl-full">{audioMuted ? "靜音" : "音效開"}</span>
            <span className="ng25-lbl-sm">{audioMuted ? "靜" : "音"}</span>
          </button>
          <button
            type="button"
            data-ui-id="rt_retreat"
            className="ng25-btn ng25-btn-danger"
            disabled={finished}
            onClick={onRetreat}
          >
            撤退
          </button>
          <button type="button" data-ui-id="ng25_close_btn" className="ng25-btn" onClick={onClose}>
            關閉
          </button>
        </div>
      </header>

      {/* 全軍鼓舞狀態徽章 */}
      {sim.rallySec > 0 ? (
        <div data-ui-id="rt_rally_banner" className="ng25-rally-chip">
          全軍鼓舞生效中（剩餘 {Math.ceil(sim.rallySec)}s）
        </div>
      ) : null}

      {/* 右上精簡 2 行自動淡出快訊（不阻擋點選） */}
      <div className="ng25-toast" data-ui-id="ng25_log">
        {recentLogs.map((entry, idx) => (
          <div
            key={`${sim.logs.length - recentLogs.length + idx}-${entry}`}
            className={idx === 0 && recentLogs.length > 1 ? "ng25-toast-line ng25-toast-line-prev" : "ng25-toast-line"}
          >
            {entry}
          </div>
        ))}
      </div>

      {/* 可收合「開閘援軍」彈出抽屜（收起時零佔位、不擠壓畫布） */}
      {drawerOpen ? (
        <aside data-ui-id="ng25_reinforce_drawer" className="ng25-drawer">
          <div className="ng25-drawer-hd">
            <span>開閘急調援軍（實扣徵兵營）</span>
            <span className="ng25-drawer-stock">徵兵營庫存：{barrackTotal.toLocaleString()} 人</span>
          </div>
          <div className="ng25-reinforce">
            {NORTH_GATE_TROOP_UNITS.map((unit) => {
              const stock = sim.barrackTroops[unit] ?? 0
              const batch = Math.min(stock, SIEGE_25D_BATCH_SIZE[unit])
              const disabled = stock <= 0 || finished
              return (
                <button
                  key={unit}
                  type="button"
                  data-ui-id={`rt_dispatch_${unit}`}
                  className="ng25-re-btn"
                  disabled={disabled}
                  onClick={() => onReinforce(unit)}
                >
                  {NORTH_GATE_UNIT_LABELS[unit]}{batch > 0 ? ` +${batch}` : ""}
                  <small>營 {stock.toLocaleString()}</small>
                </button>
              )
            })}
            <div className="ng25-drawer-slot">
              <span>在陣 {allies.length}/{SIEGE_25D_MAX_ALLIES} 隊</span>
              <small>{allies.length >= SIEGE_25D_MAX_ALLIES ? "滿編自動補編" : "開閘即入列"}</small>
            </div>
          </div>
          <div className="ng25-loss-box" data-ui-id="ng25_loss_cap_box">
            <div className="ng25-loss-row">
              <span>30% 永久真損保護上限</span>
              <span>真損 {casualties.permLostTotal}/{casualties.permCap} · 傷兵轉營 {casualties.woundedSavedTotal}</span>
            </div>
            <div className="ng25-loss-track">
              <div className="ng25-loss-fill" style={{ width: `${lossPct}%` }} />
            </div>
            <div className="ng25-drawer-note">
              單場最高 30% 永久真損保護上限，超出部分自動轉為傷兵退回徵兵營（兵力嚴格守恆）。收起抽屜時零佔位、不遮擋戰場。
            </div>
          </div>
        </aside>
      ) : null}

      {/* 底部單行半透明浮層指令列（<=52px） */}
      <footer data-ui-id="rt_siege_controls" className="ng25-botbar">
        <div className="ng25-bot-group ng25-bot-squads">
          {allies.slice(0, SIEGE_25D_MAX_ALLIES).map((u, idx) => {
            const meta = SIEGE_25D_UNIT_META[u.kind]
            const hpPct = Math.max(0, Math.min(100, Math.round((u.hp / Math.max(1, u.maxHp)) * 100)))
            const alive = unitAliveQuick(u.hp, u.maxHp, u.initCount, meta.isRam)
            const cls = u.id === sim.selectedId ? "ng25-sq-btn ng25-sq-btn-sel" : "ng25-sq-btn"
            return (
              <button
                key={u.id}
                type="button"
                data-ui-id={`ng25_squad_${u.id}`}
                className={cls}
                onClick={() => onSelectSquad(u.id)}
              >
                <span className="ng25-sq-top">
                  <span>{idx + 1} {meta.short}</span>
                  <span className="ng25-sq-cnt">{alive}</span>
                </span>
                <span className="ng25-sq-hp"><i style={{ width: `${hpPct}%` }} /></span>
              </button>
            )
          })}
        </div>

        <div className="ng25-bot-group ng25-bot-traps">
          {SIEGE_25D_TRAPS.map((trap) => {
            const cd = sim.cooldowns[trap.id] ?? 0
            const ready = cd <= 0.05 && !finished
            const ratio = ready ? 1 : Math.max(0, Math.min(1, 1 - cd / trap.cooldownSec))
            const deg = `${Math.round(ratio * 360)}deg`
            const extra = trap.id === "oil" ? " ng25-trap-oil" : trap.id === "rally" ? " ng25-trap-rally" : ""
            const cls = `ng25-trap-btn${extra}${ready ? " ng25-trap-ready" : ""}`
            return (
              <button
                key={trap.id}
                type="button"
                data-ui-id={`rt_skill_${trap.id}`}
                className={cls}
                disabled={!ready}
                title={trap.desc}
                onClick={() => onTrap(trap.id)}
              >
                <span className="ng25-trap-ring" style={{ "--cd-deg": deg } as CSSProperties}>
                  <span className="ng25-trap-ring-inner">{trap.hotkey}</span>
                </span>
                <span className="ng25-trap-text">
                  <span className="ng25-lbl-full">{trap.name}</span>
                  <span className="ng25-lbl-sm">{trap.id === "oil" ? "火油" : trap.id === "log" ? "滾木" : "鼓舞"}</span>
                  <span className="ng25-trap-meta">{ready ? "就緒" : `${Math.ceil(cd)}s`}</span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="ng25-bot-group ng25-bot-cmds">
          <button
            type="button"
            data-ui-id="ng25_attack_all"
            className="ng25-btn ng25-btn-danger"
            disabled={finished}
            onClick={() => onMacro("attackAll")}
          >
            <span className="ng25-lbl-full">全軍出擊</span>
            <span className="ng25-lbl-sm">出擊</span>
          </button>
          <button
            type="button"
            data-ui-id="ng25_recall_all"
            className="ng25-btn"
            disabled={finished}
            onClick={() => onMacro("recallAll")}
          >
            <span className="ng25-lbl-full">全軍回城</span>
            <span className="ng25-lbl-sm">回城</span>
          </button>
          <button
            type="button"
            data-ui-id="ng25_reinforce_toggle"
            className={drawerOpen ? "ng25-btn ng25-btn-drawer-open" : "ng25-btn"}
            onClick={() => setDrawerOpen((prev) => !prev)}
          >
            <span className="ng25-lbl-full">開閘援軍 {drawerOpen ? "▼" : "▲"}</span>
            <span className="ng25-lbl-sm">援軍{drawerOpen ? "▼" : "▲"}</span>
          </button>
        </div>
      </footer>

      {/* 戰果結算彈窗 */}
      {settled ? (
        <div data-ui-id="rt_siege_settle" className="ng25-settle-mask">
          <div className="ng25-settle-card">
            <div className="ng25-settle-hd">
              <h2 className={settled.victory ? "" : "ng25-settle-lose"}>
                {settled.victory ? "北門守城大捷" : sim.status === "retreat" ? "鳴金退入北門" : "北門城防告破"}
              </h2>
              {settled.bastionBonus ? (
                <span data-ui-id="rt_bastion_badge" className="ng25-bastion-badge">
                  金湯永固 · 加碼賞賜
                </span>
              ) : null}
            </div>
            <div className="ng25-settle-grid">
              <div className="ng25-settle-item">
                <span>城牆剩餘耐久</span>
                <strong>{settled.wallHp.toLocaleString()} ({settled.wallPct}%)</strong>
              </div>
              <div className="ng25-settle-item">
                <span>總投入兵力（駐軍＋援軍）</span>
                <strong>{settled.deployedTotal.toLocaleString()} 人</strong>
              </div>
              <div className="ng25-settle-item">
                <span>永久真損（≤30% 上限 {settled.permCap}）</span>
                <strong>{settled.permLostTotal.toLocaleString()} 人</strong>
              </div>
              <div className="ng25-settle-item">
                <span>傷兵保護轉回徵兵營</span>
                <strong>{settled.woundedSavedTotal.toLocaleString()} 人</strong>
              </div>
              <div className="ng25-settle-item">
                <span>殘存援軍退返徵兵營</span>
                <strong>{settled.returnedTotal.toLocaleString()} 人</strong>
              </div>
              <div className="ng25-settle-item">
                <span>北門駐軍留存</span>
                <strong>{settled.garrisonTotal.toLocaleString()} 人</strong>
              </div>
            </div>
            <div data-ui-id="rt_moshou_hint" className="ng25-settle-hint">{MOSHOU_FORGE_HINT}</div>
            <div className="ng25-settle-actions">
              <button
                type="button"
                data-ui-id="rt_goto_moshou_forge"
                className="ng25-btn ng25-btn-primary ng25-settle-action-btn"
                onClick={onGoMoshouForge}
              >
                前往工坊 · 墨守鍛造
              </button>
              <button
                type="button"
                data-ui-id="rt_settle_back"
                className="ng25-btn ng25-settle-action-btn"
                onClick={onClose}
              >
                返回主城
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
