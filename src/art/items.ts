import { asset } from "../lib/asset.ts"
import type { ArtFormat } from "./manifest.ts"

/**
 * WP-24／B2：裝備與道具圖標（52 檔）。
 * 對齊 WP-21B 的 30 件五階裝備掉落行囊，另含品質框、五階角標、資源箱、
 * 經驗書、虎符、加速符、招募令、玉石、聲望徽母圖、掉落光柱、圖鑑底紋。
 *
 * 規範：正俯視微 3/4、單件居中約佔畫面 82%、透明底、無文字、左上打光。
 * 圖標本身不含稀有度色；稀有度由 `itemFrames` 疊框表達，換框即可。
 */
export interface ItemSprite {
  key: string
  src: string
  width: number
  height: number
  format: ArtFormat
  label: string
}

function item(key: string, file: string, width: number, height: number, label: string): ItemSprite {
  return { key, src: asset(`/art/items/${file}`), width, height, format: "png", label }
}

/** D-01～D-05 品質框（128×128，疊在圖標上表達稀有度）。 */
export const itemFrames = {
  white: item("item.frame.white", "frame_white.png", 128, 128, "品質框·白"),
  green: item("item.frame.green", "frame_green.png", 128, 128, "品質框·綠"),
  red: item("item.frame.red", "frame_red.png", 128, 128, "品質框·紅"),
  gold: item("item.frame.gold", "frame_gold.png", 128, 128, "品質框·金"),
  darkgold: item("item.frame.darkgold", "frame_darkgold.png", 128, 128, "品質框·暗金"),
} as const

/** D-31～D-35 五階角標（64×64，獨立出圖備用）。 */
export const gradeMarks = {
  white: item("item.grade.1", "grade_mark_1.png", 64, 64, "階標·白"),
  green: item("item.grade.2", "grade_mark_2.png", 64, 64, "階標·綠"),
  red: item("item.grade.3", "grade_mark_3.png", 64, 64, "階標·紅"),
  gold: item("item.grade.4", "grade_mark_4.png", 64, 64, "階標·金"),
  darkgold: item("item.grade.5", "grade_mark_5.png", 64, 64, "階標·暗金"),
} as const

/** D-06～D-13 武器 8 件（256×256）。 */
export const weaponSprites = {
  bronzeSword: item("item.weapon.bronze-sword", "weapon_bronze_sword.png", 256, 256, "青銅劍"),
  ringBlade: item("item.weapon.ring-blade", "weapon_ring_blade.png", 256, 256, "環首刀"),
  halberd: item("item.weapon.halberd", "weapon_halberd.png", 256, 256, "戟"),
  spear: item("item.weapon.spear", "weapon_spear.png", 256, 256, "長矛"),
  bow: item("item.weapon.bow", "weapon_bow.png", 256, 256, "弓"),
  crossbow: item("item.weapon.crossbow", "weapon_crossbow.png", 256, 256, "弩"),
  ge: item("item.weapon.ge", "weapon_ge.png", 256, 256, "戈"),
  wuhook: item("item.weapon.wuhook", "weapon_wuhook.png", 256, 256, "吳鉤"),
} as const

/** D-14～D-19 護甲 6 件（256×256，只出甲身、無頭盔）。 */
export const armorSprites = {
  leather: item("item.armor.leather", "armor_leather.png", 256, 256, "皮甲"),
  lamellar: item("item.armor.lamellar", "armor_lamellar.png", 256, 256, "札甲"),
  fishscale: item("item.armor.fishscale", "armor_fishscale.png", 256, 256, "魚鱗甲"),
  black: item("item.armor.black", "armor_black.png", 256, 256, "玄甲"),
  rhino: item("item.armor.rhino", "armor_rhino.png", 256, 256, "犀甲"),
  mojia: item("item.armor.mojia", "armor_mojia.png", 256, 256, "墨門機關甲"),
} as const

/** D-20～D-25 兵書 6 件（256×256）。 */
export const bookSprites = {
  sunzi: item("item.book.sunzi", "book_sunzi.png", 256, 256, "孫子"),
  wuzi: item("item.book.wuzi", "book_wuzi.png", 256, 256, "吳子"),
  weiliaozi: item("item.book.weiliaozi", "book_weiliaozi.png", 256, 256, "尉繚子"),
  simafa: item("item.book.simafa", "book_simafa.png", 256, 256, "司馬法"),
  liutao: item("item.book.liutao", "book_liutao.png", 256, 256, "六韜"),
  moshou: item("item.book.moshou", "book_moshou.png", 256, 256, "墨守"),
} as const

/** D-26～D-30 坐騎 5 件（256×256）。 */
export const mountSprites = {
  hexi: item("item.mount.hexi", "mount_hexi.png", 256, 256, "河西駿馬"),
  mongol: item("item.mount.mongol", "mount_mongol.png", 256, 256, "蒙古馬"),
  chariot: item("item.mount.chariot", "mount_chariot.png", 256, 256, "戰車"),
  elephant: item("item.mount.elephant", "mount_elephant.png", 256, 256, "白象"),
  woodOx: item("item.mount.wood-ox", "mount_wood_ox.png", 256, 256, "墨家木牛"),
} as const

/** D-36～D-40 資源箱 5 件（256×256）。 */
export const boxSprites = {
  food: item("item.box.food", "box_food.png", 256, 256, "糧箱"),
  wood: item("item.box.wood", "box_wood.png", 256, 256, "木箱"),
  iron: item("item.box.iron", "box_iron.png", 256, 256, "鐵箱"),
  stone: item("item.box.stone", "box_stone.png", 256, 256, "石箱"),
  coin: item("item.box.coin", "box_coin.png", 256, 256, "錢箱"),
} as const

/** D-41～D-43 經驗書 3 件（256×256）。 */
export const expBookSprites = {
  s: item("item.exp.s", "exp_book_s.png", 256, 256, "經驗書·小"),
  m: item("item.exp.m", "exp_book_m.png", 256, 256, "經驗書·中"),
  l: item("item.exp.l", "exp_book_l.png", 256, 256, "經驗書·大"),
} as const

/** D-44～D-50 系統道具／特效（尺寸各異）。 */
export const systemItemSprites = {
  tigerToken: item("item.sys.tiger-token", "tiger_token.png", 256, 256, "虎符·徵兵令"),
  speedup5: item("item.sys.speedup-5", "speedup_5.png", 256, 256, "加速符·5分"),
  speedup30: item("item.sys.speedup-30", "speedup_30.png", 256, 256, "加速符·30分"),
  recruitTicket: item("item.sys.recruit-ticket", "recruit_ticket.png", 256, 256, "招募令·酒館刷新券"),
  jadeBig: item("item.sys.jade-big", "jade_big.png", 256, 256, "玉石·大圖標"),
  peerageSheet: item("item.sys.peerage-sheet", "peerage_sheet.png", 2048, 256, "聲望徽母圖·九階"),
  dropGlowGold: item("item.sys.drop-glow-gold", "drop_glow_gold.png", 256, 512, "掉落光柱·金"),
  dropGlowDarkgold: item("item.sys.drop-glow-darkgold", "drop_glow_darkgold.png", 256, 512, "掉落光柱·暗金"),
  codexTile: item("item.sys.codex-tile", "codex_tile.png", 256, 256, "圖鑑格底紋（可平鋪）"),
} as const

/** 全量 52 檔（測試與工具列用；不要在首屏一次預載，按需取用該組）。 */
export function allItemSlots(): ItemSprite[] {
  return [
    ...Object.values(itemFrames),
    ...Object.values(gradeMarks),
    ...Object.values(weaponSprites),
    ...Object.values(armorSprites),
    ...Object.values(bookSprites),
    ...Object.values(mountSprites),
    ...Object.values(boxSprites),
    ...Object.values(expBookSprites),
    ...Object.values(systemItemSprites),
  ]
}

/** 稀有度 → 品質框，UI 只需傳字串即得對應框。 */
export function frameOf(tier: "white" | "green" | "red" | "gold" | "darkgold"): ItemSprite {
  return itemFrames[tier]
}

/** 30 件五階裝備（WP-21B 掉落行囊）：武器 8＋護甲 6＋兵書 6＋坐騎 5＋階標 5。 */
export function equipmentSlots(): ItemSprite[] {
  return [
    ...Object.values(weaponSprites),
    ...Object.values(armorSprites),
    ...Object.values(bookSprites),
    ...Object.values(mountSprites),
    ...Object.values(gradeMarks),
  ]
}
