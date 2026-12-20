import type { Skill2009 } from "./generals2009.ts"

/**
 * WP-34 ＋ Item 34：十三名頂尖暗金（`g75_01`–`g75_10` 及 `g75_76`–`g75_78`）專屬主動技。
 *
 * 效果走棋盤既有結算器（`src/combat/board.ts`）：`jianai`（全軍回血減傷）與
 * `shashen`（單體重擊必暴）為本批新增，其餘沿用 8 種既有 effect，
 * 靠 `power`／`mp`／`cooldown`／`range` 做差異化。其餘武將仍用系別通用技。
 */
export interface DarkGoldSkill {
  generalId: string
  generalName: string
  skill: Skill2009
}

export const DARKGOLD_SKILLS: readonly DarkGoldSkill[] = [
  {
    generalId: "g75_01",
    generalName: "墨翟",
    skill: {
      id: "dg_jianai",
      name: "兼愛非攻",
      kind: "active",
      mp: 60,
      effect: "jianai",
      cooldown: 4,
      range: 0,
      desc: "全軍回復 25% 兵力並減傷 1 回合（防禦 ×1.5），戰場飄綠字治癒",
    },
  },
  {
    generalId: "g75_02",
    generalName: "白起",
    skill: {
      id: "dg_shashen",
      name: "殺神降臨",
      kind: "active",
      mp: 55,
      effect: "shashen",
      power: 2.8,
      cooldown: 3,
      range: 1,
      desc: "單體 2.8 倍重擊且必定暴擊，專斬殘兵",
    },
  },
  {
    generalId: "g75_03",
    generalName: "李牧",
    skill: {
      id: "dg_jianbi",
      name: "堅壁清野",
      kind: "active",
      mp: 35,
      effect: "tiebi",
      cooldown: 2,
      range: 0,
      desc: "本回合防禦 ×1.5、反擊傷害 +30%，以守待攻",
    },
  },
  {
    generalId: "g75_04",
    generalName: "王翦",
    skill: {
      id: "dg_qingguo",
      name: "傾國重壓",
      kind: "active",
      mp: 50,
      effect: "fenxun",
      power: 2.1,
      cooldown: 3,
      range: 2,
      desc: "對前方二格造成 2.1 倍全軍重壓傷害",
    },
  },
  {
    generalId: "g75_05",
    generalName: "廉頗",
    skill: {
      id: "dg_fujing",
      name: "負荊鐵壁",
      kind: "active",
      mp: 30,
      effect: "tiebi",
      cooldown: 2,
      range: 0,
      desc: "負荊死守：防禦 ×1.5，反擊傷害 +30%，士氣不墜",
    },
  },
  {
    generalId: "g75_06",
    generalName: "孫臏",
    skill: {
      id: "dg_weiwu",
      name: "圍魏救趙",
      kind: "active",
      mp: 40,
      effect: "yibing",
      cooldown: 3,
      range: 3,
      desc: "誘敵回師：目標混亂 2 回合，無法行動",
    },
  },
  {
    generalId: "g75_07",
    generalName: "吳起",
    skill: {
      id: "dg_weiwuzu",
      name: "魏武卒陣",
      kind: "active",
      mp: 45,
      effect: "xianzhen",
      cooldown: 3,
      range: 3,
      desc: "重甲衝鋒 2 格，撞擊 1.3 倍傷害並擊退 1 格",
    },
  },
  {
    generalId: "g75_08",
    generalName: "樂毅",
    skill: {
      id: "dg_wuguolianheng",
      name: "五國連橫",
      kind: "active",
      mp: 45,
      effect: "lianhuan",
      cooldown: 3,
      range: 3,
      desc: "五國合縱：最多 3 個目標各受智力傷害並降防 20%",
    },
  },
  {
    generalId: "g75_09",
    generalName: "龐涓",
    skill: {
      id: "dg_guzhu",
      name: "孤注突襲",
      kind: "active",
      mp: 40,
      effect: "fenxun",
      power: 2.4,
      cooldown: 3,
      range: 1,
      desc: "孤注一擊：貼身 2.4 倍傷害，成敗在此一舉",
    },
  },
  {
    generalId: "g75_10",
    generalName: "田單",
    skill: {
      id: "dg_huoniu",
      name: "火牛破陣",
      kind: "active",
      mp: 45,
      effect: "huogong",
      cooldown: 3,
      range: 3,
      desc: "火牛衝陣：3×3 範圍火傷，智力 ×1.4",
    },
  },
  {
    generalId: "g75_76",
    generalName: "越女·阿青",
    skill: {
      id: "dg_yuenujian",
      name: "越女劍訣",
      kind: "active",
      mp: 50,
      effect: "shashen",
      power: 2.6,
      cooldown: 3,
      range: 1,
      desc: "單體 2.6 倍劍氣必暴斬擊，破甲凌厲",
    },
  },
  {
    generalId: "g75_77",
    generalName: "婦好",
    skill: {
      id: "dg_xuantong",
      name: "玄銅破陣",
      kind: "active",
      mp: 50,
      effect: "fenxun",
      power: 2.2,
      cooldown: 3,
      range: 2,
      desc: "殷商重甲橫掃前方二格，造成 2.2 倍重創",
    },
  },
  {
    generalId: "g75_78",
    generalName: "鍾離春",
    skill: {
      id: "dg_wuyan",
      name: "無鹽鐵壁",
      kind: "active",
      mp: 45,
      effect: "xianzhen",
      power: 1.6,
      cooldown: 3,
      range: 3,
      desc: "齊國無鹽重鎧衝鋒 2 格，撞擊破敵並擊退 1 格",
    },
  },
]

const BY_ID: Readonly<Record<string, DarkGoldSkill>> = Object.fromEntries(
  DARKGOLD_SKILLS.map((entry) => [entry.generalId, entry]),
)

const BY_NAME: Readonly<Record<string, DarkGoldSkill>> = Object.fromEntries(
  DARKGOLD_SKILLS.map((entry) => [entry.generalName, entry]),
)

/** 按武將 id 或姓名取專屬技（招募來源不同 id 口徑亦命中）。 */
export function darkGoldSkillOf(record: { id?: string; name?: string }): Skill2009 | null {
  const hit = (record.id ? BY_ID[record.id] : undefined) ?? (record.name ? BY_NAME[record.name] : undefined)
  return hit ? hit.skill : null
}
