/**
 * 1280×720 baseline. 1920×1080 is scale(UI_1280, 1.5), never a second hand-written set.
 * Zoom steps stay outside this tree so they are not multiplied.
 */

export interface UiNode {
  id: string
  label: string
  x: number
  y: number
  w: number
  h: number
  group: string
  fontRole?: "body" | "value"
  fontSize?: number
  hit?: "control" | "ring"
}

export interface UiProfile {
  screenW: number
  screenH: number
  safe: { x: number; y: number; w: number; h: number }
  camera: { offsetX: number; offsetY: number }
  borderOuter: number
  borderInner: number
  nodes: UiNode[]
}

export const STYLE = {
  alpha: 1,
  panel: "#2B1F17",
  panelRaise: "#3A2A1C",
  border: "#1A120C",
  gold: "#C8A96B",
  text: "#E8DCC0",
  textMuted: "#9C8F78",
  building: "#6E8B4F",
  queued: "#6B625A",
  complete: "#C9A227",
  cinnabar: "#A5342A",
  grass: "#55603F",
  fontTitle: '"Noto Serif SC", "Source Han Serif", SimSun, serif',
  fontValue: '"Noto Sans SC", "Microsoft YaHei", sans-serif',
} as const

/**
 * WP-60A：皮膚／卡片色票集中表。
 * 羊皮紙卷宗、徵兵取消確認、神壇熱區名牌此前的裸 hex 全數收斂至此；
 * `scripts/ui-check.mjs` 的允許色清單改由 `tokenColors()` 生成，確保「只准用 token」。
 */
export const SKIN = {
  paper: "#DDCEBA",
  paperShade: "#D2C1A9",
  wood: "#3E2A20",
  woodHighlight: "#6B4A35",
  bronze: "#3F3B2E",
  bronzeEdge: "#8A7F5C",
  plaque: "#505142",
  skinGold: "#D8C27A",
  ink: "#4A3B2C",
  valueInk: "#3E5641",
  statCell: "#C9B8A1",
  buttonOff: "#4A3226",
  buttonOn: "#80623A",
  timer: "#75634F",
  insetDark: "#2A1C14",
  insetLight: "#F0E4D0",
  // 羊皮紙卷宗的警示朱紅（與 STYLE.cinnabar 的 #A5342A 不同，保留原卷宗色值）。
  warn: "#A63A2E",
  card: "#2A1B12",
  cardEdge: "#8B6A38",
  cardRing: "#5A4025",
  deepShadow: "#050403",
  cardText: "#E8D9B5",
  cardMuted: "#B9A985",
  cardBtn: "#3A2718",
  cardBtnEdge: "#6B4A2A",
  cardBtnText: "#F6E3A6",
  badgeOn: "#F2D98A",
  badgeOff: "#D9C9A6",
  badgeBg: "#241A12",
  // 北門出征頂部導航欄（方案 B：單層三段連體分頁＋青銅方印關閉掣）色票。
  gateBannerBg: "#231912",
  gateBannerEdge: "#5D4424",
  gateSealTop: "#A93024",
  gateSealBottom: "#811F16",
  gateSealEdge: "#DF8B7C",
  gateSealText: "#FDF4E3",
  gateTitleText: "#F6EAD0",
  gateTitleShadow: "#0A0603",
  gateTitleGlow: "#100A05",
  gateRailBg: "#1A120B",
  gateRailBorder: "#7E6238",
  gateRailInset: "#0E0905",
  gateRailDivider: "#5B4424",
  gateRailCap: "#B38E4C",
  gateTabText: "#CBB994",
  gateTabHoverBg: "#312317",
  gateTabHoverEdge: "#C9A55E",
  gateTabHoverText: "#F7ECD4",
  gateTabActiveTop: "#962B20",
  gateTabActiveBottom: "#6B1B13",
  gateTabActiveLine: "#E6C173",
  gateTabActiveGlow: "#F5D993",
  gateTabActiveText: "#FBF1DC",
  gateTabLockedBg: "#140E09",
  gateTabLockedText: "#7B6D56",
  gateCloseBgTop: "#332316",
  gateCloseBgBottom: "#1E140C",
  gateCloseEdge: "#C6A15B",
  gateCloseInnerEdge: "#6E532B",
  gateCloseText: "#F3E3BE",
  gateCloseHoverTop: "#7B241B",
  gateCloseHoverBottom: "#53150F",
  gateCloseHoverEdge: "#F0CF86",
  gateCloseHoverText: "#FFF7E5",
  gateDotBg: "#D63B2F",
  gateDotRing: "#231912",
  // 北門「城防駐守」雙欄滑桿排版（深木外框＋溫潤宣紙內卡＋古風青銅滑桿）色票。
  garOuterBg: "#251A12",
  garOuterBorder: "#6C522E",
  garStatusBg: "#1F160F",
  garStatusBorder: "#7B5E36",
  garStatusText: "#EFE2C6",
  garStatusGold: "#E9C573",
  garSealEmptyBg: "#9C2920",
  garSealEmptyEdge: "#E58B7B",
  garSealSteadyBg: "#8B5E1A",
  garSealSteadyEdge: "#DFBA69",
  garSealFortBg: "#23573D",
  garSealFortEdge: "#77B390",
  garSealText: "#FDF5E4",
  garCardHeaderBg: "#2E2016",
  garCardHeaderEdge: "#7F6239",
  garCardHeaderText: "#F3E4C4",
  garCardHeaderSub: "#C7B28B",
  garPaperBg: "#EFE4CC",
  garPaperAlt: "#F7F0DF",
  garPaperBorder: "#B69D73",
  garPaperRule: "#D0BC98",
  garInkMain: "#261D14",
  garInkSub: "#574837",
  garInkMuted: "#7A6A54",
  garBadgeGarBg: "#25573E",
  garBadgeGarText: "#F4EBD7",
  garBadgeExpBg: "#8F2D23",
  garBadgeExpText: "#FBF1DD",
  garBadgeIdleBg: "#5B4A35",
  garBadgeIdleText: "#F4E9D2",
  garBadgeBusyBg: "#6E655A",
  garBadgeBusyText: "#EAE2D3",
  garBtnDarkBg: "#39281A",
  garBtnDarkHover: "#4D3623",
  garBtnDarkEdge: "#B59050",
  garBtnDarkText: "#F5E7C9",
  garBtnLightBg: "#E6D5B4",
  garBtnLightHover: "#F1E3C5",
  garBtnLightEdge: "#8C6C3C",
  garBtnLightText: "#362615",
  garBtnDangerBg: "#8B271E",
  garBtnDangerHover: "#A63126",
  garBtnDangerEdge: "#DF9C8D",
  garBtnDangerText: "#FDF4E3",
  garBtnDisabledBg: "#D7CCB6",
  garBtnDisabledEdge: "#B2A48B",
  garBtnDisabledText: "#8A7E6A",
  garTrackBg: "#2A1E15",
  garTrackEdge: "#7A5F39",
  garFillStart: "#D9AC54",
  garFillEnd: "#A93024",
  garThumbBg: "#D7B46A",
  garThumbInner: "#563D1F",
  garThumbEdge: "#F8E7BD",
  garMedalBg: "#261B12",
  garMedalEdge: "#8A6A3A",
  garCtaTop: "#E8C87A",
  garCtaBottom: "#C3953E",
  garCtaEdge: "#F7E5B4",
  garCtaText: "#23170C",
} as const

/** 全部已登記色票（大寫），供 ui-check 判「是否只用 token」。 */
export function tokenColors(): string[] {
  const collect = (bag: Record<string, unknown>) =>
    Object.values(bag).filter((value): value is string => typeof value === "string" && value.startsWith("#"))
  return [...collect(STYLE), ...collect(SKIN)].map((value) => value.toUpperCase())
}

export const CAMERA_ZOOMS = [0.4, 0.5, 1.0, 1.2] as const
export const CAMERA_DEFAULT_ZOOM = 0.5
export const ARTBOARD = { w: 2496, h: 1440 } as const
export const ART_ORIGIN = { x: 1056, y: 192 } as const

const RESOURCE_ROWS = [
  ["res_pop", "人口"],
  ["res_jade", "玉石"],
  ["res_coin", "刀幣"],
  ["res_food", "糧食"],
  ["res_wood", "木材"],
  ["res_iron", "生鐵"],
  ["res_stone", "石頭"],
] as const

const TROOP_ROWS = ["刀兵", "弓兵", "盾兵", "戟兵", "騎兵", "學者", "神獸"] as const

const CHAT_TABS = [
  ["chat_all", "綜合"],
  ["chat_world", "世界"],
  ["chat_party", "組隊"],
  ["chat_alliance", "聯盟"],
  ["chat_dm", "私聊"],
] as const

const ACTION_CELLS = [
  ["action_quest", "任務", 671, 653],
  ["action_build", "建築", 815, 653],
  ["action_alliance", "聯盟", 959, 653],
  ["action_arena", "競技", 671, 679],
  ["action_mentor", "師徒", 815, 679],
  ["action_team", "組隊", 959, 679],
] as const

const SMALL_CELLS = [
  ["action_forum", "論壇", 671],
  ["action_help", "幫助", 775],
  ["action_recharge", "充值", 879],
  ["action_shop", "商城", 983],
] as const

function resourceNodes(): UiNode[] {
  const nodes: UiNode[] = []
  RESOURCE_ROWS.forEach(([id, label], index) => {
    const y = 156 + index * 28
    nodes.push(
      { id, label: `${label}行`, x: 0, y, w: 276, h: 28, group: "resource" },
      { id: `${id}_icon`, label: `${label}圖標`, x: 8, y: y + 1, w: 26, h: 26, group: "resource" },
      {
        id: `${id}_value`,
        label: `${label}數值`,
        x: 40,
        y: y + 2,
        w: 180,
        h: 18,
        group: "resource",
        fontRole: "value",
        fontSize: 12,
      },
      {
        id: `${id}_yield`,
        label: `${label}存量條`,
        x: 40,
        y: y + 22,
        w: 180,
        h: 4,
        group: "resource",
        fontRole: "body",
        fontSize: 10,
      },
      { id: `${id}_plus`, label: `${label}加號`, x: 232, y: y + 4, w: 24, h: 20, group: "resource" },
      { id: `${id}_plus_hit`, label: `${label}加號點擊`, x: 224, y: y - 2, w: 38, h: 32, group: "resource", hit: "control" },
    )
  })
  return nodes
}

function troopNodes(): UiNode[] {
  const nodes: UiNode[] = []
  TROOP_ROWS.forEach((label, index) => {
    const y = 510 + index * 28
    const id = `troop_${index}`
    nodes.push(
      { id, label, x: 12, y, w: 252, h: 28, group: "troops", fontRole: "body", fontSize: 12 },
      { id: `${id}_icon`, label: `${label}圖標`, x: 10, y: y + 2, w: 24, h: 24, group: "troops", fontRole: "body", fontSize: 10 },
      {
        id: `${id}_count`,
        label: `${label}數量`,
        x: 168,
        y,
        w: 84,
        h: 28,
        group: "troops",
        fontRole: "value",
        fontSize: 12,
      },
    )
  })
  return nodes
}

function chatNodes(): UiNode[] {
  const nodes: UiNode[] = []
  CHAT_TABS.forEach(([id, label], index) => {
    const x = 280 + index * 76
    nodes.push(
      { id, label, x, y: 654, w: 76, h: 22, group: "chat", fontRole: "body", fontSize: 10 },
      { id: `${id}_hit`, label: `${label}點擊`, x, y: 650, w: 76, h: 32, group: "chat", hit: "control" },
    )
  })
  nodes.push(
    { id: "chat_input", label: "輸入行", x: 280, y: 682, w: 383, h: 30, group: "chat" },
    {
      id: "chat_field",
      label: "輸入框",
      x: 280,
      y: 682,
      w: 331,
      h: 30,
      group: "chat",
      fontRole: "body",
      fontSize: 12,
    },
    { id: "chat_send", label: "發送", x: 611, y: 682, w: 52, h: 30, group: "chat", fontRole: "body", fontSize: 12 },
    { id: "chat_send_hit", label: "發送點擊", x: 611, y: 682, w: 52, h: 32, group: "chat", hit: "control" },
  )
  return nodes
}

function actionNodes(): UiNode[] {
  const nodes: UiNode[] = []
  ACTION_CELLS.forEach(([id, label, x, y]) => {
    const hitY = y === 653 ? 650 : 679
    nodes.push(
      { id, label, x, y, w: 140, h: 24, group: "actions", fontRole: "body", fontSize: 10 },
      { id: `${id}_hit`, label: `${label}點擊`, x, y: hitY, w: 140, h: 32, group: "actions", hit: "control" },
    )
  })
  SMALL_CELLS.forEach(([id, label, x]) => {
    nodes.push(
      { id, label, x, y: 703, w: 100, h: 16, group: "actions", fontRole: "body", fontSize: 10 },
      { id: `${id}_hit`, label: `${label}點擊`, x, y: 688, w: 100, h: 32, group: "actions", hit: "control" },
    )
  })
  return nodes
}

function queueNodes(): UiNode[] {
  const slots = [
    ["queue_farm", "農田隊列", 652],
    ["queue_storage", "倉庫隊列", 675],
    ["queue_wait", "排隊隊列", 698],
  ] as const
  const nodes: UiNode[] = []
  slots.forEach(([id, label, y], index) => {
    nodes.push(
      { id, label, x: 1122, y, w: 158, h: 22, group: "queue" },
      { id: `${id}_bar`, label: `${label}色條`, x: 1122, y, w: 4, h: 22, group: "queue" },
      {
        id: `${id}_name`,
        label: `${label}名稱`,
        x: 1128,
        y,
        w: 146,
        h: 10,
        group: "queue",
        fontRole: "body",
        fontSize: 10,
      },
      {
        id: `${id}_time`,
        label: `${label}倒數`,
        x: 1128,
        y: y + 10,
        w: 146,
        h: 12,
        group: "queue",
        fontRole: "value",
        fontSize: 12,
      },
    )
    if (index < slots.length - 1) {
      nodes.push({ id: `queue_sep_${index}`, label: "隊列分隔", x: 1122, y: y + 22, w: 158, h: 1, group: "queue" })
    }
  })
  return nodes
}

function baselineNodes(): UiNode[] {
  return [
    { id: "area_left", label: "左直欄", x: 0, y: 0, w: 276, h: 720, group: "area" },
    { id: "area_chat", label: "聊天列", x: 276, y: 560, w: 391, h: 160, group: "area" },
    { id: "area_actions", label: "功能格", x: 667, y: 560, w: 455, h: 160, group: "area" },
    { id: "area_queue", label: "建造隊列", x: 1122, y: 560, w: 158, h: 160, group: "area" },
    { id: "corner_cluster", label: "右上圓鈕區", x: 1206, y: 8, w: 44, h: 152, group: "corner" },
    { id: "ring_exit", label: "出城回城", x: 1208, y: 8, w: 40, h: 40, group: "corner", fontRole: "body", fontSize: 12 },
    { id: "ring_exit_hit", label: "出城回城點擊", x: 1206, y: 6, w: 44, h: 44, group: "corner", hit: "ring" },
    { id: "ring_explore", label: "探險", x: 1208, y: 52, w: 40, h: 40, group: "corner", fontRole: "body", fontSize: 12 },
    { id: "ring_explore_hit", label: "探險點擊", x: 1206, y: 50, w: 44, h: 44, group: "corner", hit: "ring" },
    { id: "ring_intel", label: "情報", x: 1208, y: 96, w: 40, h: 40, group: "corner", fontRole: "body", fontSize: 12 },
    { id: "ring_intel_hit", label: "情報點擊", x: 1206, y: 94, w: 44, h: 44, group: "corner", hit: "ring" },
    { id: "combat_drill", label: "點兵校場", x: 288, y: 16, w: 168, h: 36, group: "combat", fontRole: "body", fontSize: 12, hit: "control" },
    { id: "combat_muster", label: "點兵場", x: 464, y: 16, w: 184, h: 36, group: "combat", fontRole: "body", fontSize: 12, hit: "control" },
    { id: "monarch_card", label: "君主卡", x: 0, y: 0, w: 276, h: 112, group: "left" },
    { id: "avatar", label: "頭像框", x: 12, y: 10, w: 82, h: 82, group: "left" },
    { id: "monarch_name", label: "君主名", x: 108, y: 14, w: 152, h: 26, group: "left", fontRole: "body", fontSize: 22 },
    { id: "prestige", label: "聲望", x: 108, y: 44, w: 152, h: 16, group: "left", fontRole: "value", fontSize: 12 },
    { id: "peerage", label: "爵位", x: 108, y: 64, w: 152, h: 16, group: "left", fontRole: "body", fontSize: 12 },
    { id: "alliance", label: "聯盟", x: 108, y: 84, w: 152, h: 16, group: "left", fontRole: "body", fontSize: 10 },
    { id: "salary", label: "領俸祿", x: 12, y: 114, w: 60, h: 30, group: "left", fontRole: "body", fontSize: 11 },
    { id: "salary_hit", label: "領俸祿點擊", x: 10, y: 113, w: 64, h: 32, group: "left", hit: "control" },
    { id: "ranking", label: "排行", x: 76, y: 114, w: 60, h: 30, group: "left", fontRole: "body", fontSize: 11 },
    { id: "ranking_hit", label: "排行點擊", x: 74, y: 113, w: 64, h: 32, group: "left", hit: "control" },
    { id: "treasury", label: "寶庫", x: 140, y: 114, w: 60, h: 30, group: "left", fontRole: "body", fontSize: 11 },
    { id: "treasury_hit", label: "寶庫點擊", x: 138, y: 113, w: 64, h: 32, group: "left", hit: "control" },
    { id: "mail", label: "信件", x: 204, y: 114, w: 60, h: 30, group: "left", fontRole: "body", fontSize: 11 },
    { id: "mail_hit", label: "信件點擊", x: 202, y: 113, w: 64, h: 32, group: "left", hit: "control" },
    { id: "city_name", label: "城池名列", x: 0, y: 148, w: 276, h: 30, group: "left", fontRole: "body", fontSize: 16 },
    { id: "city_name_arrow", label: "城池名下拉箭頭", x: 250, y: 153, w: 12, h: 20, group: "left" },
    ...resourceNodes(),
    { id: "general_panel", label: "武將面板", x: 0, y: 352, w: 276, h: 208, group: "left" },
    // WP-09 第 4 項：刪掉「武將」「兵力」兩粒切換鈕，武將卡上移 34px、兵種列攤開到 720 底邊。
    { id: "general_card", label: "武將卡", x: 12, y: 396, w: 252, h: 120, group: "left" },
    { id: "general_name", label: "武將名", x: 24, y: 406, w: 220, h: 22, group: "left", fontRole: "body", fontSize: 16 },
    { id: "general_level", label: "武將等級", x: 24, y: 430, w: 56, h: 16, group: "left", fontRole: "body", fontSize: 10 },
    { id: "general_stat", label: "武將數值", x: 88, y: 428, w: 156, h: 18, group: "left", fontRole: "value", fontSize: 12 },
    { id: "general_exp", label: "經驗條", x: 24, y: 452, w: 204, h: 8, group: "left" },
    { id: "general_status", label: "武將狀態", x: 24, y: 464, w: 204, h: 16, group: "left", fontRole: "body", fontSize: 10 },
    { id: "general_skill", label: "技能鈕", x: 24, y: 486, w: 40, h: 18, group: "left", fontRole: "body", fontSize: 10 },
    { id: "general_skill_hit", label: "技能點擊", x: 24, y: 480, w: 40, h: 32, group: "left", hit: "control" },
    { id: "general_equip", label: "裝備鈕", x: 72, y: 486, w: 40, h: 18, group: "left", fontRole: "body", fontSize: 10 },
    { id: "general_equip_hit", label: "裝備點擊", x: 72, y: 480, w: 40, h: 32, group: "left", hit: "control" },
    ...troopNodes(),
    ...chatNodes(),
    ...actionNodes(),
    ...queueNodes(),
  ]
}

export const UI_1280: UiProfile = {
  screenW: 1280,
  screenH: 720,
  safe: { x: 276, y: 0, w: 1004, h: 560 },
  camera: { offsetX: 96, offsetY: 0 },
  borderOuter: 2,
  borderInner: 1,
  nodes: baselineNodes(),
}

export function scale<T>(value: T, factor: number): T {
  if (typeof value === "number") return (value * factor) as T
  if (Array.isArray(value)) return value.map((item) => scale(item, factor)) as T
  if (value !== null && typeof value === "object") {
    const output: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) output[key] = scale(item, factor)
    return output as T
  }
  return value
}

export const UI_1920: UiProfile = scale(UI_1280, 1.5)

const areaWidth = UI_1280.nodes
  .filter((item) => item.group === "area")
  .reduce((sum, item) => sum + item.w, 0)

if (areaWidth !== UI_1280.screenW) {
  throw new Error(`city ui areas must sum to ${UI_1280.screenW}, got ${areaWidth}`)
}

export function uiNode(profile: UiProfile, id: string): UiNode {
  const found = profile.nodes.find((item) => item.id === id)
  if (!found) throw new Error(`unknown ui node ${id}`)
  return found
}

export function controlNode(profile: UiProfile, id: string): UiNode {
  return profile.nodes.find((item) => item.id === `${id}_hit`) ?? uiNode(profile, id)
}
