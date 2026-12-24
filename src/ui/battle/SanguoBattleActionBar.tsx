import type { BoardLog, BoardState, BoardUnit } from "../../combat/board.ts"
import { aliveTroops, chargeVerb, needsCharge, RAGE_MAX } from "../../combat/board.ts"
import { UNIT_LABEL } from "../../combat/initiative.ts"
import { ultimateSkill } from "../../combat/rage.ts"
import type { SkillRef } from "../../combat/types.ts"
import { portraitOf } from "../../art/portraits.ts"
import { getSkillUnlockLevel, isUnitSkillUnlocked, sortSkillsByUnlockLevel } from "../../config/skillUnlock.ts"
import { formatDamage } from "../../sandbox/format.ts"
import { HUD } from "../city/hudAssets.ts"
import { SANGUO_HUD_ASSETS } from "../city/skins/hud/hudSkinAssets.ts"
import bronzeCornerBlUrl from "../city/skins/parchment/assets/bronze-corner-bl-v2.webp"
import bronzeCornerBrUrl from "../city/skins/parchment/assets/bronze-corner-br-v2.webp"
import bronzeCornerTlUrl from "../city/skins/parchment/assets/bronze-corner-tl-v2.webp"
import bronzeCornerTrUrl from "../city/skins/parchment/assets/bronze-corner-tr-v2.webp"
import {
  AttackBladeIcon,
  BattleSkillIcon,
  RageFlameIcon,
  TroopFallbackEmblem,
  WaitShieldIcon,
} from "./battleSkillIcons.tsx"

/** 將單條戰報轉為顯示文字（三國水墨角卡與經典版共源）。 */
export function formatBattleLogLine(entry: BoardLog): string {
  const struck =
    typeof entry.loss === "number"
      ? entry.loss > 0
        ? `-${formatDamage(entry.loss)} 兵`
        : `-${formatDamage(entry.damage ?? 0)} 血`
      : `-${formatDamage(entry.damage ?? 0)}`
  if (entry.kind === "skill" && entry.skillId === "箭塔齊射") {
    return `${entry.turn}回 城牆箭塔 齊射 ${entry.targetId}（${struck}）`
  }
  if (entry.kind === "skill" && entry.skillId === "城門受創") {
    return `${entry.turn}回 敵軍攻城 北門城防受創（-${formatDamage(entry.damage ?? 0)}）`
  }
  const action =
    entry.kind === "skill"
      ? ` 施 ${entry.skillId ?? "技"} 於 ${entry.targetId}（${struck}）`
      : entry.kind === "attack"
        ? ` 攻 ${entry.targetId}（${struck}${entry.crit ? " · 暴擊" : ""}）`
        : entry.kind === "charge"
          ? entry.chargeType === "bow" ? " 拉弓" : " 詠唱"
        : entry.kind === "move"
          ? ` 移至 ${entry.to ? `${entry.to.x},${entry.to.y}` : "?"}`
          : entry.kind === "wait"
            ? " 待機"
            : entry.kind === "retreat"
              ? " 撤退"
              : " 切換託管"
  return `${entry.turn}回 ${entry.unitId}${action}`
}

export interface SanguoBattleActionBarProps {
  board: BoardState
  shown: BoardUnit | null
  mine: BoardUnit | null
  spirit: number
  spiritMax: number
  spiritPct: number
  pendingOwn: { unitId: string } | null
  pendingStayed: boolean
  skillMode: string | null
  ultimateMode: boolean
  attackHint: boolean
  notice: string
  onUndoMove: () => void
  onUltimateClick: (skill: SkillRef) => void
  onSkillClick: (skill: SkillRef, locked: boolean, selfCast: boolean) => void
  onAttackClick: () => void
  onWaitClick: () => void
}

/**
 * 方案 A「玄檀雕銅戰鼓臺」戰鬥底部技能欄。
 * 完整保留全部既有 `data-ui-id`、鎖定屬性與操作契約，不觸碰任何戰鬥規則。
 */
export function SanguoBattleActionBar({
  board,
  shown,
  mine,
  spirit,
  spiritMax,
  spiritPct,
  pendingOwn,
  pendingStayed,
  skillMode,
  ultimateMode,
  attackHint,
  notice,
  onUndoMove,
  onUltimateClick,
  onSkillClick,
  onAttackClick,
  onWaitClick,
}: SanguoBattleActionBarProps) {
  const general = shown?.general ?? null
  const portraitSrc = general ? portraitOf(general.id, general.sys ?? "brawler", true) : null
  const troopIcon = shown ? HUD.unit[shown.type] ?? null : null
  const ultSkill = shown ? ultimateSkill(shown) : null
  const rage = Math.max(0, Math.min(RAGE_MAX, shown?.rage ?? 0))
  const rageDeg = Math.round((rage / Math.max(1, RAGE_MAX)) * 360)
  const unitActed = shown ? board.acted.includes(shown.id) : true
  const rageFull = rage >= RAGE_MAX
  const rageReady = rageFull && !unitActed
  const rageRingBg = rageFull
    ? "conic-gradient(#f5c75c 0deg, #d8432b 160deg, #ff9940 280deg, #f5c75c 360deg)"
    : `conic-gradient(#d8a64e 0deg ${rageDeg}deg, rgba(66, 50, 34, 0.72) ${rageDeg}deg 360deg)`
  const sortedActive = sortSkillsByUnlockLevel(
    (shown?.general?.skills ?? []).filter((skill) => (skill.kind ?? "active") === "active"),
  )
  const activeSkills = [
    ...sortedActive.filter((skill) => isUnitSkillUnlocked(shown?.general?.level, skill.id)),
    ...sortedActive.filter((skill) => !isUnitSkillUnlocked(shown?.general?.level, skill.id)),
  ]

  return (
    <div className="sg-battle-bar-shell">
      {/* 懸浮提示細幅：置中懸浮於技能欄正上方，不截字；無提示時維持 DOM 節點並隱藏 */}
      <span
        data-ui-id="battle_notice"
        className={`sg-battle-notice-banner${notice ? "" : " is-empty"}`}
        role={notice ? "status" : undefined}
        aria-live="polite"
      >
        {notice}
      </span>

      <div data-ui-id="battle_action_bar" data-skin="sanguo-battle-a" className="sg-battle-bar">
        <img className="sg-battle-corner sg-battle-corner-tl" src={bronzeCornerTlUrl} alt="" aria-hidden="true" />
        <img className="sg-battle-corner sg-battle-corner-tr" src={bronzeCornerTrUrl} alt="" aria-hidden="true" />
        <img className="sg-battle-corner sg-battle-corner-bl" src={bronzeCornerBlUrl} alt="" aria-hidden="true" />
        <img className="sg-battle-corner sg-battle-corner-br" src={bronzeCornerBrUrl} alt="" aria-hidden="true" />

        {/* 左翼 · 主將軍印區 */}
        <div className="sg-battle-unit-wing">
          <div className="sg-battle-avatar-box">
            {portraitSrc ? (
              <img className="sg-battle-avatar-img" src={portraitSrc} alt={general?.name ?? shown?.id ?? ""} />
            ) : troopIcon ? (
              <img className="sg-battle-avatar-troop" src={troopIcon} alt={shown ? UNIT_LABEL[shown.type] : ""} />
            ) : shown ? (
              <TroopFallbackEmblem type={shown.type} />
            ) : null}
            <img className="sg-battle-avatar-frame" src={SANGUO_HUD_ASSETS.avatarFrameA} alt="" aria-hidden="true" />
            {general ? (
              <span className="sg-battle-lv-badge">Lv.{general.level ?? 1}</span>
            ) : shown ? (
              <span className="sg-battle-lv-badge">{UNIT_LABEL[shown.type]}</span>
            ) : null}
          </div>

          <div className="sg-battle-unit-meta">
            {shown ? (
              <div data-ui-id="battle_action_owner" className="sg-battle-owner-row">
                <span className="sg-battle-unit-name" title={general ? `${general.name}（${shown.id}）` : shown.id}>
                  {general?.name ?? shown.id}
                </span>
                <span className="sg-battle-troop-pill">
                  {troopIcon ? <img src={troopIcon} alt="" aria-hidden="true" /> : null}
                  <span>
                    {UNIT_LABEL[shown.type]} {formatDamage(aliveTroops(shown))}/{formatDamage(shown.count)}
                  </span>
                </span>
              </div>
            ) : null}

            <div className="sg-battle-spirit-row" title={`精神 ${spirit}／${spiritMax}`}>
              <span data-ui-id="battle_spirit_label">精神</span>
              <span className="sg-battle-spirit-track" aria-hidden="true">
                <span className="sg-battle-spirit-fill" style={{ width: `${spiritPct}%` }} />
              </span>
              <span data-ui-id="battle_spirit_value">
                {spirit}／{spiritMax}
              </span>
            </div>

            <div className="sg-battle-phase-row">
              {pendingOwn ? (
                <>
                  <span
                    data-ui-id="battle_phase_chip"
                    className="sg-battle-phase-tag is-act"
                    title="本回合已移動，仍可攻擊／施技／待機"
                  >
                    {pendingStayed ? "原地 · 請出手" : "已移動 · 請出手"}
                  </span>
                  <button
                    type="button"
                    data-ui-id="battle_undo_move"
                    className="sg-battle-undo-btn"
                    onClick={onUndoMove}
                    title="退回移動前的位置，重新選格"
                  >
                    ↶ 復原移動
                  </button>
                </>
              ) : (
                <span
                  data-ui-id="battle_phase_chip"
                  className="sg-battle-phase-tag is-move"
                  title="兩步制：先移動，再攻擊／施技／待機"
                >
                  可移動
                </span>
              )}
              {!pendingOwn && board.pendingMove ? (
                <span
                  data-ui-id="battle_pending_hint"
                  className="sg-battle-pending-hint"
                  title="上一支部隊已移動，仍等出手：點它出手，或按「待機」讓出"
                >
                  上一支待出手
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* 中樞 · 怒氣絕技大印 ＋ 四態雕銅技能符牌 */}
        <div className="sg-battle-skills-core">
          {shown && ultSkill ? (
            <button
              type="button"
              data-ui-id="battle_rage_ultimate"
              data-rage-ready={rageReady ? "true" : "false"}
              className={`sg-battle-rage-orb ${ultimateMode ? "is-aiming" : rageReady ? "is-ready" : "is-charging"}`}
              style={{ background: rageRingBg }}
              disabled={!rageReady}
              title={!rageFull ? `怒氣未滿（${rage}/${RAGE_MAX}）` : `${ultSkill.name}：使用既有技能的傷害與範圍`}
              onClick={() => onUltimateClick(ultSkill)}
            >
              {rageFull ? <span className="sg-battle-rage-pill">{ultimateMode ? "瞄準中" : "滿怒"}</span> : null}
              <span className="sg-battle-rage-inner">
                <RageFlameIcon ready={rageReady} />
                <span className="sg-battle-rage-title">{ultSkill.name}</span>
                <span className="sg-battle-rage-sub">
                  {ultimateMode ? "點選目標" : rageFull ? "怒氣絕技" : `怒氣 ${rage}/${RAGE_MAX}`}
                </span>
              </span>
            </button>
          ) : null}

          <div className="sg-battle-skills-list">
            {activeSkills.map((skill) => {
              const unlockLv = skill.unlockLevel ?? getSkillUnlockLevel(skill.id)
              const locked = !isUnitSkillUnlocked(shown?.general?.level, skill.id)
              const cdLeft = (shown?.cd ?? {})[skill.id] ?? 0
              const cooling = !locked && cdLeft > 0
              const noMp = !locked && !cooling && (skill.mp ?? 0) > (shown?.general?.spirit ?? 0)
              const aiming = !locked && !cooling && !noMp && skillMode === skill.id
              const selfCast = skill.effect === "tiebi" || skill.effect === "jianai"
              const isDarkGold = skill.id.startsWith("dg_")
              const stateClass = locked
                ? "is-locked"
                : aiming
                  ? "is-aiming"
                  : cooling
                    ? "is-cooling"
                    : noMp
                      ? "is-nomp"
                      : "is-ready"
              const tooltip = locked
                ? `${skill.name}（Lv.${unlockLv} 解鎖）｜需主將 Lv.${unlockLv}（當前 Lv.${shown?.general?.level ?? 1}）｜${skill.desc ?? skill.name}`
                : `Lv.${unlockLv}｜${skill.desc ?? skill.name}`

              if (locked) {
                return (
                  <span
                    key={skill.id}
                    className="sg-battle-sk-wrap is-locked-clickable"
                    title={tooltip}
                    onClick={() => onSkillClick(skill, true, selfCast)}
                  >
                    <button
                      type="button"
                      data-ui-id={`skill_${skill.id}`}
                      data-skill-locked="true"
                      data-unlock-level={unlockLv}
                      data-skill-state="locked"
                      aria-label={tooltip}
                      className={`sg-battle-sk is-locked is-mini-lock${isDarkGold ? " is-darkgold" : ""}`}
                      disabled
                      title={tooltip}
                      onClick={() => onSkillClick(skill, true, selfCast)}
                    >
                      <span className="sg-battle-sk-icon">
                        <BattleSkillIcon skill={skill} locked />
                      </span>
                      <span className={`sg-battle-sk-lv is-locked${isDarkGold ? " is-darkgold" : ""}`}>
                        Lv.{unlockLv}
                      </span>
                    </button>
                  </span>
                )
              }

              const footLeft = aiming
                ? "瞄準中"
                : cooling
                  ? "冷卻中"
                  : noMp
                    ? "精神不足"
                    : selfCast
                      ? "自身"
                      : skill.range > 0
                        ? `射${skill.range}`
                        : "就緒"
              const footRight = cooling ? `餘 ${cdLeft} 回` : `${skill.mp ?? 0} 精`

              return (
                <span
                  key={skill.id}
                  className={`sg-battle-sk-wrap is-unlocked${cooling || noMp ? " is-disabled-wrap" : ""}`}
                  title={tooltip}
                >
                  <button
                    type="button"
                    data-ui-id={`skill_${skill.id}`}
                    data-skill-locked="false"
                    data-unlock-level={unlockLv}
                    data-skill-state={aiming ? "aiming" : cooling ? "cooling" : noMp ? "nomp" : "ready"}
                    className={`sg-battle-sk ${stateClass}${isDarkGold ? " is-darkgold" : ""}`}
                    disabled={cooling || noMp}
                    title={tooltip}
                    onClick={() => onSkillClick(skill, false, selfCast)}
                  >
                    <span className="sg-battle-sk-top">
                      <span className="sg-battle-sk-icon">
                        <BattleSkillIcon skill={skill} locked={false} aiming={aiming} muted={cooling || noMp} />
                      </span>
                      {cooling ? (
                        <span className="sg-battle-sk-top-right">
                          <span className={`sg-battle-sk-lv is-inline-muted${isDarkGold ? " is-darkgold" : ""}`}>Lv.{unlockLv}</span>
                          <span className="sg-battle-cd-badge">{cdLeft}回</span>
                        </span>
                      ) : (
                        <span className={`sg-battle-sk-lv${isDarkGold ? " is-darkgold" : ""}`}>
                          Lv.{unlockLv}
                        </span>
                      )}
                    </span>
                    <span className="sg-battle-sk-name">{skill.name}</span>
                    <span className="sg-battle-sk-foot">
                      <span>{footLeft}</span>
                      <span>{footRight}</span>
                    </span>
                  </button>
                </span>
              )
            })}
          </div>
        </div>

        {/* 右翼 · 戰令雙印（攻擊／待機） */}
        <div className="sg-battle-cmd-wing">
          <button
            type="button"
            data-ui-id="battle_btn_attack"
            className={`sg-battle-cmd-btn sg-battle-cmd-atk${attackHint ? " is-active" : ""}`}
            onClick={onAttackClick}
            disabled={!mine || Boolean(board.over)}
            title={
              mine && needsCharge(mine.type) && !mine.charged
                ? `${chargeVerb(mine.type)}：先完成準備，下一回合才可攻擊`
                : "開攻擊模式：射程內敵格閃紅框，點敵軍即攻"
            }
          >
            <AttackBladeIcon />
            <span>
              {mine && needsCharge(mine.type) && !mine.charged
                ? chargeVerb(mine.type) ?? "攻擊"
                : mine && needsCharge(mine.type) && mine.charged
                  ? mine.type === "bow" ? "射擊" : "施法"
                  : "攻擊"}
            </span>
          </button>
          <button
            type="button"
            data-ui-id="battle_wait"
            className="sg-battle-cmd-btn sg-battle-cmd-wait"
            onClick={onWaitClick}
            disabled={!mine}
            title="該部隊本回合不動"
          >
            <WaitShieldIcon />
            <span>待機</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export interface SanguoBattleInfoCardProps {
  board: BoardState
  aliveAlly: number
  aliveFoe: number
  pendingAlly: number
  logOpen: boolean
  onToggleLog: () => void
}

/** 右下角 · 回合與戰報玄檀雕銅角卡（與方案 A 技能欄視覺一體）。 */
export function SanguoBattleInfoCard({
  board,
  aliveAlly,
  aliveFoe,
  pendingAlly,
  logOpen,
  onToggleLog,
}: SanguoBattleInfoCardProps) {
  const turnLabel = board.over
    ? "戰畢"
    : board.side === "defender" && !board.auto
      ? "秦軍"
      : board.auto
        ? "託管"
        : "墨方"

  return (
    <div data-ui-id="battle_info_card" data-skin="sanguo-battle-a" className="sg-battle-info-card">
      <div className="sg-battle-info-top">
        <p data-ui-id="battle_info_turn" className="sg-battle-info-turn">
          第 {board.turn} 回合 · {turnLabel}
        </p>
        <button type="button" data-ui-id="battle_log_toggle" className="sg-battle-log-btn" onClick={onToggleLog}>
          戰報 {logOpen ? "▾" : "▸"}
        </button>
      </div>
      <p data-ui-id="battle_info_counts" className="sg-battle-info-counts">
        墨 <b>{aliveAlly}</b> · 秦 <b>{aliveFoe}</b> · 待動 <b>{pendingAlly}</b>
      </p>
      {logOpen ? (
        <ol data-ui-id="battle_log" className="sg-battle-log-drawer">
          {board.log.length === 0 ? (
            <li className="sg-battle-log-empty">尚未交手。</li>
          ) : (
            board.log.slice(-14).map((entry, index) => (
              <li key={`${entry.kind}-${entry.turn}-${index}`}>{formatBattleLogLine(entry)}</li>
            ))
          )}
        </ol>
      ) : null}
    </div>
  )
}

export interface SanguoBattleBottomHudProps extends SanguoBattleActionBarProps, SanguoBattleInfoCardProps {
  barOpen: boolean
}

/**
 * 底部統一停靠容器：技能欄與右下角回合卡並排停靠，保證任何視口零重疊、零橫向溢出。
 */
export function SanguoBattleBottomHud({
  barOpen,
  board,
  shown,
  mine,
  spirit,
  spiritMax,
  spiritPct,
  pendingOwn,
  pendingStayed,
  skillMode,
  ultimateMode,
  attackHint,
  notice,
  onUndoMove,
  onUltimateClick,
  onSkillClick,
  onAttackClick,
  onWaitClick,
  aliveAlly,
  aliveFoe,
  pendingAlly,
  logOpen,
  onToggleLog,
}: SanguoBattleBottomHudProps) {
  return (
    <div data-ui-id="battle_bottom_dock" data-skin="sanguo-battle-a" className="sg-battle-hud-dock">
      {barOpen ? (
        <SanguoBattleActionBar
          board={board}
          shown={shown}
          mine={mine}
          spirit={spirit}
          spiritMax={spiritMax}
          spiritPct={spiritPct}
          pendingOwn={pendingOwn}
          pendingStayed={pendingStayed}
          skillMode={skillMode}
          ultimateMode={ultimateMode}
          attackHint={attackHint}
          notice={notice}
          onUndoMove={onUndoMove}
          onUltimateClick={onUltimateClick}
          onSkillClick={onSkillClick}
          onAttackClick={onAttackClick}
          onWaitClick={onWaitClick}
        />
      ) : null}
      <SanguoBattleInfoCard
        board={board}
        aliveAlly={aliveAlly}
        aliveFoe={aliveFoe}
        pendingAlly={pendingAlly}
        logOpen={logOpen}
        onToggleLog={onToggleLog}
      />
    </div>
  )
}
