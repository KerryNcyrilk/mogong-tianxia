/**
 * 全 21 招武將技能視覺特效（7 大戰國水墨系別 + 13 招暗金專屬大招，含 6 大頂級代表大招）。
 * 純資料＋純函式，無 React/Pixi/DOM 依賴，便於 node 單元測試與 Canvas 渲染共用。
 */

import type { BoardLog } from "../combat/board.ts"
import { GRID_COLS, GRID_ROWS } from "../combat/grid.ts"

export type SkillVfxArchetype = "flame" | "thunder" | "quake" | "blade" | "bulwark" | "mist" | "mohist"

export interface SkillVfxArchetypeMeta {
  id: SkillVfxArchetype
  name: string
  desc: string
  color: string
}

export const SKILL_VFX_ARCHETYPES: readonly SkillVfxArchetypeMeta[] = [
  { id: "flame", name: "烈焰焚天", desc: "流星火矢・焚營焦土・火牛衝陣", color: "#e8612c" },
  { id: "thunder", name: "奔雷連環", desc: "雷鏈串敵・諸國印陣・破甲崩雷", color: "#6ec3e8" },
  { id: "quake", name: "裂地衝陣", desc: "重甲衝鋒・裂地石碎・鐵騎擊退", color: "#d99d4a" },
  { id: "blade", name: "劍氣斬魄", desc: "血月雙鐮・竹葉劍氣・銅鉞橫掃", color: "#e04637" },
  { id: "bulwark", name: "鐵壁堅城", desc: "青銅盾穹・飛沙禦矢・荊棘反擊", color: "#d4b25a" },
  { id: "mist", name: "疑陣幻霧", desc: "水墨幻影・分身圍魏・混亂符陣", color: "#8f7ee0" },
  { id: "mohist", name: "墨家鼓舞", desc: "矩規光柱・戰魂鼓圈・兼愛回生", color: "#76bd6d" },
]

export interface SkillVfxSpec {
  id: string
  name: string
  archetype: SkillVfxArchetype
  system: "brawler" | "strategist"
  kind: "active" | "passive"
  isUltimate: boolean
  top6: boolean
  generalId: string | null
  generalName: string
  stateLabel: string
  titleLabel: string
  line: string
  palette: readonly [string, string, string]
  style:
    | "slash_wave"
    | "shield_wall"
    | "charge_ram"
    | "spirit_aura"
    | "fire_rain"
    | "phantom_fog"
    | "chain_bolt"
    | "mohist_rings"
    | "ult_baiqi"
    | "ult_limu"
    | "ult_wuqi"
    | "ult_aqing"
    | "ult_fuhao"
    | "ult_zhongli"
    | "ult_modi"
    | "ult_wangjian"
    | "ult_lianpo"
    | "ult_sunbin"
    | "ult_yueyi"
    | "ult_pangjuan"
    | "ult_tiandan"
  /** 戰場本體 VFX 持續毫秒數（不含 Cut-in）。 */
  effectMs: number
}

export const SKILL_VFX_SPECS: readonly SkillVfxSpec[] = [
  // 猛將系 4 招（普通技能：無切屏、無遮擋）
  { id: "sk_fenxun", name: "奮迅強擊", archetype: "blade", system: "brawler", kind: "active", isUltimate: false, top6: false, generalId: null, generalName: "猛將系", stateLabel: "全軍", titleLabel: "猛將進階", line: "奮迅破陣，銳不可當", palette: ["#f5cf72", "#d95b2b", "#fff3d0"], style: "slash_wave", effectMs: 920 },
  { id: "sk_tiebi", name: "鐵壁固守", archetype: "bulwark", system: "brawler", kind: "active", isUltimate: false, top6: false, generalId: null, generalName: "猛將系", stateLabel: "全軍", titleLabel: "猛將進階", line: "盾立如山，不動如岳", palette: ["#d8b55c", "#7f6331", "#fff0be"], style: "shield_wall", effectMs: 1050 },
  { id: "sk_xianzhen", name: "陷陣衝鋒", archetype: "quake", system: "brawler", kind: "active", isUltimate: false, top6: false, generalId: null, generalName: "猛將系", stateLabel: "全軍", titleLabel: "猛將進階", line: "有進無退，直搗中堅", palette: ["#e89e45", "#a83c24", "#ffdfb0"], style: "charge_ram", effectMs: 1000 },
  { id: "sk_zhanhun", name: "戰魂光環", archetype: "mohist", system: "brawler", kind: "passive", isUltimate: false, top6: false, generalId: null, generalName: "猛將系", stateLabel: "全軍", titleLabel: "猛將被動", line: "鼓角爭鳴，戰魂長燃", palette: ["#e8613a", "#f0c967", "#fff1cf"], style: "spirit_aura", effectMs: 1100 },

  // 智將系 4 招（普通技能：無切屏、無遮擋）
  { id: "sk_huogong", name: "火攻焚營", archetype: "flame", system: "strategist", kind: "active", isUltimate: false, top6: false, generalId: null, generalName: "智將系", stateLabel: "全軍", titleLabel: "智將進階", line: "火矢齊發，焚其糧營", palette: ["#f26d29", "#ffc659", "#9e2118"], style: "fire_rain", effectMs: 1200 },
  { id: "sk_yibing", name: "疑兵惑敵", archetype: "mist", system: "strategist", kind: "active", isUltimate: false, top6: false, generalId: null, generalName: "智將系", stateLabel: "全軍", titleLabel: "智將進階", line: "虛虛實實，惑敵失措", palette: ["#8d79e0", "#4bb8c4", "#dcd6ff"], style: "phantom_fog", effectMs: 1150 },
  { id: "sk_lianhuan", name: "連環妙計", archetype: "thunder", system: "strategist", kind: "active", isUltimate: false, top6: false, generalId: null, generalName: "智將系", stateLabel: "全軍", titleLabel: "智將進階", line: "一計連環，鎖敵破甲", palette: ["#67cef0", "#f5d77d", "#d9f6ff"], style: "chain_bolt", effectMs: 1050 },
  { id: "sk_mouyi", name: "墨家謀略", archetype: "mohist", system: "strategist", kind: "passive", isUltimate: false, top6: false, generalId: null, generalName: "智將系", stateLabel: "全軍", titleLabel: "智將被動", line: "矩規運籌，決勝千里", palette: ["#66c4c2", "#d8be6c", "#d8fffb"], style: "mohist_rings", effectMs: 1100 },

  // 暗金專屬 13 招（前 6 為頂級代表大招，全 13 招均觸發半暗真實立繪 Cut-in）
  { id: "dg_shashen", name: "殺神降臨", archetype: "blade", system: "brawler", kind: "active", isUltimate: true, top6: true, generalId: "g75_02", generalName: "白起", stateLabel: "秦", titleLabel: "人屠", line: "長平一坑，天下震恐", palette: ["#e02c22", "#1c0909", "#ffbe6b"], style: "ult_baiqi", effectMs: 1350 },
  { id: "dg_jianbi", name: "堅壁清野", archetype: "bulwark", system: "brawler", kind: "active", isUltimate: true, top6: true, generalId: "g75_03", generalName: "李牧", stateLabel: "趙", titleLabel: "北疆柱石", line: "壁堅野清，敵無所掠", palette: ["#e0be62", "#8e6c30", "#fff4c9"], style: "ult_limu", effectMs: 1300 },
  { id: "dg_weiwuzu", name: "魏武卒陣", archetype: "quake", system: "strategist", kind: "active", isUltimate: true, top6: true, generalId: "g75_07", generalName: "吳起", stateLabel: "魏", titleLabel: "吮疽之仁", line: "衣三屬之甲，操十二石之弩", palette: ["#d9a145", "#2d353e", "#ffe7ad"], style: "ult_wuqi", effectMs: 1300 },
  { id: "dg_yuenujian", name: "越女劍訣", archetype: "blade", system: "brawler", kind: "active", isUltimate: true, top6: true, generalId: "g75_76", generalName: "越女·阿青", stateLabel: "越", titleLabel: "竹林劍姬", line: "一竹入越，劍氣橫秋", palette: ["#6fe0c3", "#d8fff3", "#2b8a77"], style: "ult_aqing", effectMs: 1300 },
  { id: "dg_xuantong", name: "玄銅破陣", archetype: "blade", system: "brawler", kind: "active", isUltimate: true, top6: true, generalId: "g75_77", generalName: "婦好", stateLabel: "商", titleLabel: "青銅重甲女帥", line: "玄鳥振翼，銅鉞開疆", palette: ["#e5ae49", "#9e3b20", "#fff0be"], style: "ult_fuhao", effectMs: 1300 },
  { id: "dg_wuyan", name: "無鹽鐵壁", archetype: "quake", system: "brawler", kind: "active", isUltimate: true, top6: true, generalId: "g75_78", generalName: "鍾離春", stateLabel: "齊", titleLabel: "無鹽女帥", line: "身披玄鐵，直諫破陣", palette: ["#c9963e", "#5b6d6e", "#ffebba"], style: "ult_zhongli", effectMs: 1300 },
  { id: "dg_jianai", name: "兼愛非攻", archetype: "mohist", system: "strategist", kind: "active", isUltimate: true, top6: false, generalId: "g75_01", generalName: "墨翟", stateLabel: "墨", titleLabel: "墨家钜子", line: "兼相愛，交相利", palette: ["#7ee080", "#f2d67c", "#e4ffdf"], style: "ult_modi", effectMs: 1350 },
  { id: "dg_qingguo", name: "傾國重壓", archetype: "blade", system: "brawler", kind: "active", isUltimate: true, top6: false, generalId: "g75_04", generalName: "王翦", stateLabel: "秦", titleLabel: "翦滅六國", line: "傾秦國之兵，鎮楚境千里", palette: ["#d9a44a", "#5c251d", "#ffe7ad"], style: "ult_wangjian", effectMs: 1300 },
  { id: "dg_fujing", name: "負荊鐵壁", archetype: "bulwark", system: "brawler", kind: "active", isUltimate: true, top6: false, generalId: "g75_05", generalName: "廉頗", stateLabel: "趙", titleLabel: "負荊上將", line: "負荊請罪，以身為壁", palette: ["#d8a556", "#a63829", "#ffdfb0"], style: "ult_lianpo", effectMs: 1250 },
  { id: "dg_weiwu", name: "圍魏救趙", archetype: "mist", system: "strategist", kind: "active", isUltimate: true, top6: false, generalId: "g75_06", generalName: "孫臏", stateLabel: "齊", titleLabel: "圍魏救趙", line: "批亢搗虛，形格勢禁", palette: ["#9b82f2", "#52d1cc", "#e8e0ff"], style: "ult_sunbin", effectMs: 1300 },
  { id: "dg_wuguolianheng", name: "五國連橫", archetype: "thunder", system: "strategist", kind: "active", isUltimate: true, top6: false, generalId: "g75_08", generalName: "樂毅", stateLabel: "燕", titleLabel: "下齊七十城", line: "合五國之眾，以擯強秦", palette: ["#75d8ff", "#f7ce68", "#e8f8ff"], style: "ult_yueyi", effectMs: 1350 },
  { id: "dg_guzhu", name: "孤注突襲", archetype: "quake", system: "brawler", kind: "active", isUltimate: true, top6: false, generalId: "g75_09", generalName: "龐涓", stateLabel: "魏", titleLabel: "馬陵之敗", line: "孤注一擲，直取中軍", palette: ["#ef5e2c", "#ffd06b", "#ffdfd4"], style: "ult_pangjuan", effectMs: 1250 },
  { id: "dg_huoniu", name: "火牛破陣", archetype: "flame", system: "strategist", kind: "active", isUltimate: true, top6: false, generalId: "g75_10", generalName: "田單", stateLabel: "齊", titleLabel: "火牛破燕", line: "束兵刃於牛角，燔油鼓尾", palette: ["#ff6524", "#ffd559", "#a31810"], style: "ult_tiandan", effectMs: 1450 },
]

export const SKILL_VFX_BY_ID: Readonly<Record<string, SkillVfxSpec>> = Object.fromEntries(
  SKILL_VFX_SPECS.map((spec) => [spec.id, spec]),
)

export function skillVfxSpecOf(skillId: string | undefined): SkillVfxSpec | null {
  if (!skillId) return null
  return SKILL_VFX_BY_ID[skillId] ?? null
}

/** 基準棋盤像素尺寸（與 `BattleCanvas.tsx` CELL=64 / PAD=36 / 12×8 一致）。 */
export const BATTLE_BOARD_VIEWBOX = {
  cell: 64,
  pad: 36,
  width: 36 * 2 + 64 * GRID_COLS,
  height: 36 * 2 + 64 * GRID_ROWS,
} as const

export function boardCellToPx(cell: { x: number; y: number }): { x: number; y: number } {
  return {
    x: BATTLE_BOARD_VIEWBOX.pad + (cell.x + 0.5) * BATTLE_BOARD_VIEWBOX.cell,
    y: BATTLE_BOARD_VIEWBOX.pad + (cell.y + 0.5) * BATTLE_BOARD_VIEWBOX.cell,
  }
}

export const ULT_CUTIN_MS = 700
export const ULT_CUTIN_FAST_MS = 350
export const ULT_COMPACT_FLASH_MS = 480

export interface CutinDurationInput {
  speed: 1 | 2
  auto: boolean
  compactUlt: boolean
  reducedMotion: boolean
  vfxEnabled: boolean
}

/** 計算暗金大招切屏時長：普通技／全關／精簡／減動回傳 0；2× 或託管自動縮短至 350ms。 */
export function skillCutinDurationMs(spec: SkillVfxSpec, opts: CutinDurationInput): number {
  if (!opts.vfxEnabled || !spec.isUltimate) return 0
  if (opts.compactUlt || opts.reducedMotion) return 0
  if (opts.speed >= 2 || opts.auto) return ULT_CUTIN_FAST_MS
  return ULT_CUTIN_MS
}

export interface ActiveSkillVfx {
  key: number
  spec: SkillVfxSpec
  caster: { x: number; y: number }
  targets: readonly { x: number; y: number }[]
  cutinMs: number
  compactFlashMs: number
  effectMs: number
  totalMs: number
  speed: 1 | 2
}

interface UnitCoord {
  id: string
  x: number
  y: number
}

/**
 * 從增量 `board.log` 提取一次技能演出觸發（補齊必暴 `dg_shashen`／`dg_yuenujian` 與零傷 `tiebi`／`yibing`）。
 * 同一批次多目標（如 `sk_huogong`、`dg_huoniu`、`sk_lianhuan`）會合併成單一演出並帶齊全部目標座標。
 */
export function resolveSkillVfxTrigger(
  newLogs: readonly BoardLog[],
  units: readonly UnitCoord[],
): { spec: SkillVfxSpec; caster: { x: number; y: number }; targets: { x: number; y: number }[] } | null {
  let matched: SkillVfxSpec | null = null
  let casterId = ""
  const targetIds: string[] = []
  for (const entry of newLogs) {
    if (entry.kind !== "skill" || !entry.skillId) continue
    const spec = skillVfxSpecOf(entry.skillId)
    if (!spec) continue
    if (!matched) {
      matched = spec
      casterId = entry.unitId
    } else if (entry.skillId !== matched.id || entry.unitId !== casterId) {
      continue
    }
    const tid = entry.targetId ?? entry.unitId
    if (tid && !targetIds.includes(tid)) targetIds.push(tid)
  }
  if (!matched) return null
  const byId = new Map(units.map((u) => [u.id, u]))
  const casterUnit = byId.get(casterId)
  const caster = casterUnit ? { x: casterUnit.x, y: casterUnit.y } : { x: 4, y: 3 }
  const targets = targetIds
    .map((id) => byId.get(id))
    .filter((u): u is UnitCoord => u != null)
    .map((u) => ({ x: u.x, y: u.y }))
  return {
    spec: matched,
    caster,
    targets: targets.length > 0 ? targets : [caster],
  }
}

export function buildActiveSkillVfx(
  key: number,
  trigger: { spec: SkillVfxSpec; caster: { x: number; y: number }; targets: readonly { x: number; y: number }[] },
  opts: CutinDurationInput,
): ActiveSkillVfx {
  const cutinMs = skillCutinDurationMs(trigger.spec, opts)
  const compactFlashMs =
    opts.vfxEnabled && trigger.spec.isUltimate && cutinMs === 0 ? ULT_COMPACT_FLASH_MS : 0
  const speedScale = opts.speed >= 2 ? 0.72 : 1
  const effectMs = opts.reducedMotion ? 260 : Math.round(trigger.spec.effectMs * speedScale)
  return {
    key,
    spec: trigger.spec,
    caster: trigger.caster,
    targets: trigger.targets,
    cutinMs,
    compactFlashMs,
    effectMs,
    totalMs: cutinMs + effectMs,
    speed: opts.speed,
  }
}
