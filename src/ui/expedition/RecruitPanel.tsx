import { useMemo, useState } from "react"
import { STYLE } from "../city/tokens.ts"
import { PanelHeader, panelBtn } from "../city/PanelHeader.tsx"
import { HUD } from "../city/hudAssets.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { applyOrderedPick, heldBeforeOrder, recruitLimits, recruitPreview, RECRUIT_BATCH } from "../../demo/recruit.ts"
import { popCapBonus, popSpeedReduction } from "../../config/troopCaps.ts"
import { recruitJobSeconds } from "../../config/recruitQueue.ts"
import { loadMonarch, loadMonarchBonus } from "../../config/monarch.ts"
import type { Season } from "../../config/seasons.ts"
import { orderedTroops } from "../../config/troopOrder.ts"
import { troopCapsOf } from "../../config/troopCaps.ts"
import { nextUnitUnlockHint, unitUnlockState } from "../../config/unitUnlock.ts"
import { currentStageLabel, currentStageOf, isTestUnlockAll, type ProgressionInput } from "../../config/progression.ts"
import type { RosterState } from "../../general/types.ts"
import type { InternalState } from "../../internal/types.ts"

export interface RecruitJobView {
  id: string
  unit: string
  label: string
  men: number
  seconds: number
  total: number
  fraction: number
}

/**
 * WP-32C 徵兵營：
 * ① 步長 1（按「兵種獨立上限 ∩ 預付後資源 ∩ 預付後人口」即時算最大可徵數）
 * ② 多兵種即時預扣：拉 A 兵種，其餘兵種可徵上限同步收窄
 * ③ 確認後該兵種該行滑桿整列轉倒數條（WP-36B 單行倒數，其餘兵種可續落單）
 * ④ 頂欄「升級徵兵營」＋「關閉」
 * ⑤ 七兵種各自獨立上限（見 src/config/troopCaps.ts）
 */
export function RecruitPanel({
  roster,
  internal,
  barrackLevel,
  drillLevel,
  levels = {},
  progression,
  season,
  eventRecruitTimeMult = 1,
  notice,
  onRecruit,
  onClose,
  jobs = [],
  pending = 0,
  pendingReady = 0,
  onCollect,
  onUpgradeBarrack,
  onCancelJob,
  tutorialStep7 = false,
  focusLock = false,
}: {
  roster: RosterState
  internal: InternalState
  barrackLevel: number
  drillLevel: number
  /** WP-37B：內政建築等級（馬廄／書院／工坊）——七兵種解鎖鏈。 */
  levels?: Readonly<Record<string, number>>
  /** 四階段兵種解鎖；未傳時以 `levels.gov` 對照階段官府門檻（舊呼叫端相容）。 */
  progression?: ProgressionInput
  season?: Season | null
  eventRecruitTimeMult?: number
  notice: string
  onRecruit: (unit: string, amount: number) => void
  onClose: () => void
  /** 進行中與待收徵兵批次（只鎖對應兵種那一行）。 */
  jobs?: RecruitJobView[]
  pending?: number
  pendingReady?: number
  onCollect?: () => void
  onUpgradeBarrack?: () => void
  /** WP-56A：進度條右側「取消」——交回兩步確認與按時比例退款流程。 */
  onCancelJob?: (id: string) => void
  /** P0：引導第 7 步滑桿預設拉滿 100，無需新手自行拖動，按確認即可。 */
  tutorialStep7?: boolean
  /** WP-63B：引導「開營徵兵」步焦點鎖——除刀兵列外，全面板控制項一律禁用。 */
  focusLock?: boolean
}) {
  // WP-77：引導第 7 步不再替玩家預填——由玩家自己把滑桿拉到最右，才准徵兵。
  const [picks, setPicks] = useState<Record<string, number>>({} as Record<string, number>)
  const [pickOrder, setPickOrder] = useState<string[]>([])
  const monarch = loadMonarch()
  const monarchBonus = loadMonarchBonus(undefined, levels.gov ?? 1)
  const building = jobs.filter((job) => job.seconds > 0)
  // WP-36B：單行倒數——只有「正在徵兵的那個兵種」鎖行，其餘兵種照常落單。
  const runningByUnit = new Map(building.map((job) => [job.unit, job]))

  const caps = useMemo(() => troopCapsOf(GENERAL_CONFIG, barrackLevel), [barrackLevel])
  const stageLabel = progression ? currentStageLabel(progression) : isTestUnlockAll() ? "🔓 測試全開" : `階段${"一二三四"[currentStageOf({ govLevel: levels.gov ?? 1 }) - 1]}`
  const storeNote = progression && progression.testUnlockAll === false
    ? `四階段兵種解鎖 · 當前${stageLabel}`
    : isTestUnlockAll() || progression?.testUnlockAll === true
      ? "🔓 測試全開模式 · 七兵種全開"
      : `四階段兵種解鎖 · 當前${stageLabel}`
  const totals = useMemo(() => {
    const bag = { coin: 0, food: 0, iron: 0, wood: 0, stone: 0, jade: 0, pop: 0, men: 0 }
    for (const [unit, men] of Object.entries(picks)) {
      const safe = Math.max(0, Math.floor(men))
      if (safe === 0) continue
      const priced = recruitPreview(unit, safe, season)
      bag.coin += priced.cost.coin
      bag.food += priced.cost.food
      bag.iron += priced.cost.iron
      bag.wood += priced.cost.wood
      bag.stone += priced.cost.stone
      bag.jade += priced.cost.jade
      bag.pop += priced.cost.pop
      bag.men += safe
    }
    return bag
  }, [picks, season])

  return (
    <div
      data-ui-id="recruit_panel"
      style={{
        width: 720,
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
      <PanelHeader
        dataId="recruit_header"
        title="徵兵營"
        level={barrackLevel}
        note={<span data-ui-id="recruit_store">{storeNote}</span>}
        actions={
          <>
            <button
              type="button"
              data-ui-id="recruit_upgrade_barrack"
              disabled={!onUpgradeBarrack || focusLock}
              onClick={() => onUpgradeBarrack?.()}
              style={{
                ...panelBtn,
                minWidth: 88,
                background: STYLE.panelRaise,
                color: onUpgradeBarrack ? STYLE.text : STYLE.textMuted,
                cursor: onUpgradeBarrack ? "pointer" : "not-allowed",
              }}
            >
              升級徵兵營
            </button>
            <button type="button" data-ui-id="recruit_close" onClick={onClose} disabled={focusLock} style={{ ...panelBtn, minWidth: 64, cursor: focusLock ? "not-allowed" : "pointer" }}>
              關閉
            </button>
          </>
        }
      />

      <div
        data-ui-id="recruit_pending_bar"
        style={{ display: "flex", alignItems: "center", gap: 10, margin: "2px 0 6px", color: STYLE.textMuted }}
      >
        <span>待入列 {pending} 批</span>
        <span style={{ color: pendingReady > 0 ? STYLE.complete : STYLE.textMuted }}>可收 {pendingReady}</span>
        <button
          type="button"
          data-ui-id="recruit_collect"
          disabled={pendingReady <= 0 || !onCollect || focusLock}
          onClick={() => onCollect?.()}
          style={{
            marginLeft: "auto",
            minWidth: 88,
            minHeight: 32,
            background: pendingReady > 0 ? STYLE.gold : STYLE.queued,
            color: pendingReady > 0 ? STYLE.border : STYLE.textMuted,
            border: 0,
            fontFamily: STYLE.fontTitle,
            fontSize: 12,
            cursor: pendingReady > 0 ? "pointer" : "not-allowed",
          }}
        >
          一鍵收兵
        </button>
      </div>


      <p data-ui-id="recruit_limits_note" style={{ margin: "6px 0 10px", color: STYLE.textMuted, lineHeight: 1.6 }}>
        步長 1；七兵種全開（按四階段解鎖），只要資源足、未達兵種上限即可徵（各自上限：
        {caps.map((row) => `${row.name} ${row.cap.toLocaleString()}`).join("　")}）
        <br />
        存糧 {Math.floor(internal.resources.food).toLocaleString()}　刀幣{" "}
        {Math.floor(internal.resources.coin).toLocaleString()}　生鐵 {Math.floor(internal.resources.iron).toLocaleString()}
      </p>
      <p data-ui-id="recruit_pop_bonus" style={{ margin: "0 0 8px", color: STYLE.complete, fontFamily: STYLE.fontValue, fontSize: 11 }}>
        當前人口 {Math.floor(internal.resources.pop).toLocaleString()}（加成：徵兵加速 -{Math.round(popSpeedReduction(internal.resources.pop) * 100)}%・
        基礎兵上限 +{popCapBonus("blade", internal.resources.pop)}・精銳 +{popCapBonus("cavalry", internal.resources.pop)}）
      </p>
      {monarchBonus.text ? (
        <p data-ui-id="recruit_monarch_bonus" style={{ margin: "0 0 8px", color: STYLE.gold, fontFamily: STYLE.fontValue, fontSize: 11 }}>
          主公{monarch?.name ?? ""}加成：{monarchBonus.text}
          {monarch?.avatarId === "g75_01" && tutorialStep7 ? " · 首批徵兵額外 +10 刀兵（墨翟加成）" : ""}
          {monarch?.avatarId === "g75_02" ? ` · 當前攻擊倍率 ×${monarchBonus.troopAttackMul.toFixed(2)}` : ""}
        </p>
      ) : null}
      {season === "summer" || season === "winter" ? (
        <p
          data-ui-id="recruit_season_note"
          style={{
            margin: "-4px 0 8px",
            color: season === "summer" ? STYLE.complete : STYLE.cinnabar,
            fontFamily: STYLE.fontValue,
            fontSize: 11,
          }}
        >
          {season === "summer" ? "夏季天時 · 烈日行軍：徵兵耗時 -15%" : "冬季天時 · 寒冬固守：徵兵耗糧 +15%"}
        </p>
      ) : null}

      {/* WP-63B：只列已解鎖兵種，未解鎖者一律隱藏（不再擺放灰鎖清單佔用版面）。 */}
      {orderedTroops(GENERAL_CONFIG.troops)
        .filter((troupe) => unitUnlockState(troupe.id, levels, progression).unlocked)
        .map((troupe) => {
        const held = heldBeforeOrder(picks, pickOrder, troupe.id, season)
        const orderIdx = (picks[troupe.id] ?? 0) > 0 ? pickOrder.indexOf(troupe.id) : -1
        const limits = recruitLimits(roster, internal, GENERAL_CONFIG, INTERNAL_CONFIG, barrackLevel, troupe.id, held, internal.resources.pop, progression, season)
        const current = Math.floor(roster.troops[troupe.id] ?? 0)
        // 四階段：兵種未解鎖 → 整行暗化＋🔒，slider／快捷鍵／徵兵全部停用。
        const unlock = unitUnlockState(troupe.id, levels, progression)
        const raw = picks[troupe.id] ?? 0
        const picked = Math.min(raw, limits.max)
        const preview = recruitPreview(troupe.id, picked, season)
        const batchPreview = recruitPreview(troupe.id, RECRUIT_BATCH, season)
        const seconds = picked > 0 ? recruitJobSeconds(troupe.id, picked, drillLevel, barrackLevel, popSpeedReduction(internal.resources.pop), season, eventRecruitTimeMult) : 0
        const unitCap = limits.unitRoom + current
        const shortCoin = preview.cost.coin > internal.resources.coin - held.coin
        const shortFood = preview.cost.food > internal.resources.food - held.food
        const shortIron = preview.cost.iron > internal.resources.iron - held.iron
        const shortWood = preview.cost.wood > internal.resources.wood - held.wood
        const shortStone = preview.cost.stone > internal.resources.stone - held.stone
        const shortJade = preview.cost.jade > internal.resources.jade - held.jade
        // P0：人口純增量，不再有「人口不足」；只有兵種上限／資源會鎖。
        const job = runningByUnit.get(troupe.id) ?? null
        const rowLocked = Boolean(job)
        const shortAny = shortCoin || shortFood || shortIron || shortWood || shortStone || shortJade
        // WP-77：引導第 7 步的刀兵行，未拉到最右（可徵上限）一律不准徵兵——硬規定。
        // WP-80：只有「新手引導第 7 步徵刀兵」這一輪，取消鍵才收暗；
        // 平時徵兵仍為硃紅，不影響玩家自行取消。
        const dimCancel = tutorialStep7 && troupe.id === "blade"
        const mustMax = tutorialStep7 && troupe.id === "blade" && limits.max > 0
        const notMaxed = mustMax && picked < limits.max
        // WP-63B：引導「開營徵兵」步——只有刀兵列屬聚光燈 Focus 框內，其餘列一律鎖死。
        const isFocusRow = focusLock && troupe.id === "blade"
        const rowFocusLocked = focusLock && !isFocusRow
        const disabled = rowLocked || !unlock.unlocked || picked <= 0 || shortAny || limits.max <= 0 || notMaxed || rowFocusLocked
        const setPick = (value: number) => {
          if (rowLocked || !unlock.unlocked) return
          const next = applyOrderedPick(
            picks,
            pickOrder,
            troupe.id,
            value,
            (unit, unitHeld) =>
              recruitLimits(
                roster,
                internal,
                GENERAL_CONFIG,
                INTERNAL_CONFIG,
                barrackLevel,
                unit,
                unitHeld,
                internal.resources.pop,
                progression,
                season,
              ).max,
            season,
          )
          setPicks(next.picks)
          setPickOrder(next.pickOrder)
        }
        const costColor = (short: boolean) => (short ? STYLE.cinnabar : STYLE.complete)
        const dim = !unlock.unlocked
        return (
          <div
            key={troupe.id}
            data-troop-id={troupe.id}
            data-ui-id={`recruit-row-${troupe.id}`}
            data-locked={dim ? "true" : undefined}
            data-tutorial-focus={isFocusRow ? "true" : undefined}
            data-focus-locked={rowFocusLocked ? "true" : undefined}
            title={dim ? `🔒 ${unlock.text}` : undefined}
            style={{
              padding: "8px 0",
              borderBottom: `1px solid ${STYLE.border}`,
              background: dim ? STYLE.border : "transparent",
              boxShadow: isFocusRow ? `inset 0 0 0 2px ${STYLE.gold}` : undefined,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <img src={HUD.unit[troupe.id]} alt={troupe.name} style={{ width: 22, height: 22, objectFit: "contain", filter: dim ? "grayscale(1) brightness(0.6)" : undefined }} />
              <span style={{ width: 44, color: dim ? STYLE.textMuted : STYLE.text }}>{troupe.name}</span>
              {isFocusRow ? (
                <span
                  data-ui-id="recruit_focus_seal"
                  style={{
                    background: STYLE.cinnabar,
                    color: STYLE.text,
                    border: `1px solid ${STYLE.border}`,
                    fontFamily: STYLE.fontTitle,
                    fontSize: 10,
                    lineHeight: 1.2,
                    padding: "1px 5px",
                    letterSpacing: 1,
                  }}
                >
                  ★ 當前指引
                </span>
              ) : null}
              <span data-ui-id={`recruit-have-${troupe.id}`} style={{ width: 140, fontFamily: STYLE.fontValue, color: STYLE.textMuted }}>
                現有 {current.toLocaleString()}／{Number.isFinite(unitCap) ? unitCap.toLocaleString() : "∞"}
              </span>
              {orderIdx >= 0 ? (
                <span data-ui-id={`recruit-lock-order-${troupe.id}`} style={{ color: STYLE.gold, fontFamily: STYLE.fontValue, fontSize: 11 }}>
                  🔒 已鎖資材 · 序 {orderIdx + 1}
                </span>
              ) : null}
              {notMaxed ? (
                <span data-ui-id={`recruit-pull-max-${troupe.id}`} style={{ color: STYLE.gold, fontFamily: STYLE.fontValue, fontSize: 11 }}>
                  請將金鈕移至盡處（滿額徵召）
                </span>
              ) : null}
              <span
                data-ui-id={`recruit-unlock-${troupe.id}`}
                style={{ fontFamily: STYLE.fontValue, color: unlock.unlocked ? (limits.max > 0 ? STYLE.textMuted : STYLE.cinnabar) : STYLE.cinnabar, fontSize: 11 }}
              >
                {unlock.unlocked ? `可徵 ${limits.max.toLocaleString()}` : `🔒 ${unlock.text}`}
              </span>
              <span style={{ marginLeft: "auto", fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}>
                每 {RECRUIT_BATCH}：刀幣 {batchPreview.cost.coin} 糧{" "}
                {batchPreview.cost.food}
                {batchPreview.cost.iron > 0 ? ` 鐵 ${batchPreview.cost.iron}` : ""}
                {batchPreview.cost.wood > 0 ? ` 木 ${batchPreview.cost.wood}` : ""}
                {batchPreview.cost.stone > 0 ? ` 石 ${batchPreview.cost.stone}` : ""}
                {batchPreview.cost.jade > 0 ? ` 玉 ${batchPreview.cost.jade}` : ""}
              </span>
            </div>

            {job ? (
              <div
                data-ui-id={`recruit-progress-${troupe.id}`}
                style={{
                  position: "relative",
                  marginTop: 6,
                  height: 30,
                  background: STYLE.queued,
                  boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{ width: `${Math.round(job.fraction * 100)}%`, height: "100%", background: STYLE.complete }}
                />
                <span
                  data-ui-id={`recruit-timer-${troupe.id}`}
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "flex-start",
                    paddingLeft: 10,
                    fontFamily: STYLE.fontValue,
                    fontSize: 11,
                    color: STYLE.border,
                  }}
                >
                  徵兵中 {job.men.toLocaleString()} 兵　餘 {formatSeconds(job.seconds)}
                </span>
                <button
                  type="button"
                  data-ui-id={`recruit-cancel-${troupe.id}`}
                  disabled={!onCancelJob || dimCancel}
                  title={dimCancel ? "引導期間不可取消徵兵" : undefined}
                  onClick={() => onCancelJob?.(job.id)}
                  style={{
                    position: "absolute",
                    right: 6,
                    top: "50%",
                    transform: "translateY(-50%)",
                    minWidth: 56,
                    minHeight: 22,
                    // WP-80：引導徵兵期間「取消」降為次要操作——暗底灰字，
                    // 免得搶走進度條與倒數的視線；仍可點（退款流程照舊）。
                    background: dimCancel ? STYLE.queued : STYLE.cinnabar,
                    color: dimCancel ? STYLE.textMuted : STYLE.border,
                    border: `1px solid ${dimCancel ? STYLE.border : STYLE.gold}`,
                    fontFamily: STYLE.fontTitle,
                    fontSize: 11,
                    letterSpacing: 1,
                    cursor: onCancelJob && !dimCancel ? "pointer" : "not-allowed",
                  }}
                >
                  取消
                </button>
              </div>
            ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
              <input
                type="range"
                data-ui-id={`recruit-slider-${troupe.id}`}
                min={0}
                max={Math.max(1, limits.max)}
                step={1}
                value={picked}
                disabled={rowLocked || !unlock.unlocked || limits.max <= 0 || rowFocusLocked}
                onChange={(event) => setPick(Number(event.target.value))}
                style={{ flex: 1, minWidth: 120, accentColor: STYLE.gold }}
              />
              <input
                type="number"
                data-ui-id={`recruit-input-${troupe.id}`}
                min={0}
                max={limits.max}
                step={1}
                value={picked}
                disabled={rowLocked || !unlock.unlocked || rowFocusLocked}
                onChange={(event) => setPick(Number(event.target.value))}
                style={{
                  width: 72,
                  minHeight: 28,
                  background: STYLE.panelRaise,
                  color: STYLE.text,
                  border: 0,
                  boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                  fontFamily: STYLE.fontValue,
                  fontSize: 12,
                  padding: "0 6px",
                  boxSizing: "border-box",
                }}
              />
              {[
                { key: "10", label: "10%", value: Math.floor(limits.max * 0.1) },
                { key: "50", label: "50%", value: Math.floor(limits.max * 0.5) },
                { key: "max", label: "最大", value: limits.max },
              ].map((quick) => (
                <button
                  key={quick.key}
                  type="button"
                  data-ui-id={`recruit-quick-${troupe.id}-${quick.key}`}
                  disabled={rowLocked || !unlock.unlocked || limits.max <= 0 || rowFocusLocked}
                  onClick={() => setPick(quick.value)}
                  style={{
                    minWidth: 44,
                    minHeight: 30,
                    background: STYLE.panelRaise,
                    color: STYLE.text,
                    border: 0,
                    boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                    fontFamily: STYLE.fontValue,
                    fontSize: 11,
                    cursor: rowLocked ? "not-allowed" : "pointer",
                  }}
                >
                  {quick.label}
                </button>
              ))}
              <button
                type="button"
                data-ui-id={`recruit-confirm-${troupe.id}`}
                disabled={disabled}
                title={
                  notMaxed
                    ? `請先移至滿額（${limits.max.toLocaleString()} 名）`
                    : disabled
                      ? limits.max <= 0
                        ? "無可徵額度"
                        : "資源不足或兵種未解鎖"
                      : `徵兵 ${picked.toLocaleString()} 名`
                }
                onClick={
                  disabled
                    ? undefined
                    : () => {
                        onRecruit(troupe.id, picked)
                        setPicks((prev) => ({ ...prev, [troupe.id]: 0 }))
                        setPickOrder((prev) => prev.filter((id) => id !== troupe.id))
                      }
                }
                style={{
                  minWidth: 92,
                  minHeight: 40,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 1,
                  background: disabled ? STYLE.queued : STYLE.gold,
                  color: disabled ? STYLE.textMuted : STYLE.border,
                  border: 0,
                  boxShadow: disabled
                    ? `inset 0 0 0 1px ${STYLE.border}`
                    : `inset 0 0 0 1px ${STYLE.border}, inset 0 0 0 2px ${STYLE.gold}, 0 1px 0 ${STYLE.border}`,
                  fontFamily: STYLE.fontTitle,
                  fontSize: 13,
                  letterSpacing: 2,
                  cursor: disabled ? "not-allowed" : "pointer",
                }}
              >
                <span>{notMaxed ? "待移滿額" : limits.max <= 0 ? "無額度" : shortCoin || shortFood || shortIron ? "資源不足" : "徵　兵"}</span>
                <span style={{ fontFamily: STYLE.fontValue, fontSize: 10, letterSpacing: 0 }}>
                  {limits.max <= 0 ? "—" : shortAny ? "欠資源" : `×${picked.toLocaleString()}`}
                </span>
              </button>
            </div>

            )}
            <div
              data-ui-id={`recruit-preview-${troupe.id}`}
              style={{ display: "flex", gap: 12, marginTop: 4, fontFamily: STYLE.fontValue, fontSize: 11, flexWrap: "wrap" }}
            >
              <span style={{ color: STYLE.textMuted }}>本次 {picked.toLocaleString()} 兵</span>
              <span style={{ color: costColor(shortCoin) }}>刀幣 {preview.cost.coin.toLocaleString()}</span>
              <span style={{ color: costColor(shortFood) }}>糧食 {preview.cost.food.toLocaleString()}</span>
              {preview.cost.iron > 0 ? (
                <span style={{ color: costColor(shortIron) }}>生鐵 {preview.cost.iron.toLocaleString()}</span>
              ) : null}
              {preview.cost.wood > 0 ? (
                <span style={{ color: costColor(shortWood) }}>木材 {preview.cost.wood.toLocaleString()}</span>
              ) : null}
              {preview.cost.stone > 0 ? (
                <span style={{ color: costColor(shortStone) }}>石頭 {preview.cost.stone.toLocaleString()}</span>
              ) : null}
              {preview.cost.jade > 0 ? (
                <span style={{ color: costColor(shortJade) }}>玉石 {preview.cost.jade.toLocaleString()}</span>
              ) : null}
              <span style={{ color: STYLE.textMuted }}>徵兵耗時 {formatSeconds(seconds)}</span>
              {limits.max <= 0 ? (
                <span style={{ color: STYLE.cinnabar }}>
                  {limits.unitRoom <= 0
                    ? "已達兵種上限"
                    : shortCoin
                      ? "刀幣不足"
                      : shortFood
                        ? "糧食不足"
                        : shortIron
                          ? "生鐵不足"
                          : shortWood
                            ? "木材不足"
                            : shortStone
                              ? "石頭不足"
                              : shortJade
                                ? "玉石不足"
                                : "無可徵額度"}
                </span>
              ) : null}
            </div>
          </div>
        )
      })}

      {(() => {
        const hint = nextUnitUnlockHint(levels, progression, progression?.altarLevel ?? 0)
        return hint ? (
          <p
            data-ui-id="recruit_next_unlock"
            style={{ margin: "8px 0 0", fontFamily: STYLE.fontValue, color: STYLE.gold, fontSize: 11, lineHeight: 1.6 }}
          >
            {hint}
          </p>
        ) : null
      })()}

      <p
        data-ui-id="recruit_basket"
        style={{ margin: "8px 0 0", fontFamily: STYLE.fontValue, color: STYLE.textMuted, lineHeight: 1.6 }}
      >
        本次合計 {totals.men.toLocaleString()} 兵：刀幣 {totals.coin.toLocaleString()}、糧食 {totals.food.toLocaleString()}
        {totals.iron > 0 ? `、生鐵 ${totals.iron.toLocaleString()}` : ""}
        {totals.wood > 0 ? `、木材 ${totals.wood.toLocaleString()}` : ""}
        {totals.stone > 0 ? `、石頭 ${totals.stone.toLocaleString()}` : ""}
        {totals.jade > 0 ? `、玉石 ${totals.jade.toLocaleString()}` : ""}
      </p>
      <p style={{ margin: "4px 0 0", color: notice ? STYLE.cinnabar : STYLE.textMuted, lineHeight: 1.6 }}>
        {notice || `確認後即扣資源並入徵兵隊列（點兵場 Lv.${drillLevel}、徵兵營 Lv.${barrackLevel} 共同決定徵兵耗時）。`}
      </p>
    </div>
  )
}

function formatSeconds(seconds: number): string {
  if (seconds <= 0) return "—"
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (value: number) => String(value).padStart(2, "0")
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
