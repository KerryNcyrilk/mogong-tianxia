import { asset } from "../lib/asset.ts"
import type { UnitType } from "../combat/types.ts"

/**
 * Art slots for 行術 · Iris.
 * Combat and layout read this map only. Replace `src` or the file it points at.
 * Do not rename `key`. Placeholder files are stamped 佔位 and are not final art.
 */
export type ArtFormat = "svg" | "png" | "webp" | "jpg"

export interface ArtSlot {
  key: string
  src: string
  width: number
  height: number
  format: ArtFormat
  status: "placeholder"
  label: string
}

function slot(
  key: string,
  src: string,
  width: number,
  height: number,
  format: ArtFormat,
  label: string,
): ArtSlot {
  return { key, src: asset(src), width, height, format, status: "placeholder", label }
}

export const unitArt: Record<UnitType, ArtSlot> = {
  cavalry: slot("unit.cavalry", "/art/units/cavalry.svg", 256, 256, "svg", "騎"),
  blade: slot("unit.blade", "/art/units/blade.svg", 256, 256, "svg", "刀"),
  halberd: slot("unit.halberd", "/art/units/halberd.svg", 256, 256, "svg", "戟"),
  bow: slot("unit.bow", "/art/units/bow.svg", 256, 256, "svg", "弓"),
  shield: slot("unit.shield", "/art/units/shield.svg", 256, 256, "svg", "盾"),
  scholar: slot("unit.scholar", "/art/units/scholar.svg", 256, 256, "svg", "學者"),
  beast: slot("unit.beast", "/art/units/beast.svg", 256, 256, "svg", "神獸"),
}

export const markerArt = {
  generalAura: slot("marker.general-aura", "/art/markers/general-aura.svg", 256, 256, "svg", "武將光環"),
}

export const boardArt = {
  ground: slot("board.ground", "/art/board/ground.svg", 1536, 1024, "svg", "十二乘八地面"),
}

export const chromeArt = {
  initiative: slot("chrome.initiative", "/art/chrome/initiative.svg", 480, 96, "svg", "先攻條"),
  hp: slot("chrome.hp", "/art/chrome/hp.svg", 256, 32, "svg", "兵力條"),
  buttons: slot("chrome.buttons", "/art/chrome/buttons.svg", 480, 96, "svg", "操作按鈕"),
  log: slot("chrome.log", "/art/chrome/log.svg", 640, 800, "svg", "戰報面板"),
}

export const artManifest = {
  units: unitArt,
  markers: markerArt,
  board: boardArt,
  chrome: chromeArt,
}

/** Stand-in colors. Iris can retint here; layout code should not invent a second palette. */
export const artTheme = {
  paper: "#e7dcc6",
  ink: "#1b1712",
  attacker: "#243e66",
  defender: "#7c312c",
  aura: "#8a6a32",
  hpAttacker: "#8ea4c8",
  hpDefender: "#c48a84",
  muted: "#5c5348",
}

export function allArtSlots(): ArtSlot[] {
  return [
    ...Object.values(unitArt),
    markerArt.generalAura,
    boardArt.ground,
    ...Object.values(chromeArt),
  ]
}

/* ---------------------------------------------------------------------
 * WP-22A／B1：2.5D 戰棋精靈（我方 7 兵種 ×2 姿態、敵方 7、三關地貌、Boss 3）。
 * 與上面的 `unitArt` 等佔位 slot 並存：舊 slot 保持 placeholder 狀態與 key 不變
 * （anchors.test 的斷言完全不動），棋盤優先讀這裡的精靈，讀不到才退回舊 SVG。
 * 檔案為 WebP（alpha 保留，體積較 PNG 少約 83%），地貌為 JPEG。
 * ------------------------------------------------------------------- */

export interface ArtSprite {
  key: string
  src: string
  width: number
  height: number
  format: ArtFormat
  label: string
}

function sprite(key: string, src: string, width: number, height: number, format: ArtFormat, label: string): ArtSprite {
  return { key, src: asset(src), width, height, format, label }
}

const UNIT_KEYS = ["blade", "halberd", "bow", "shield", "cavalry", "scholar", "beast"] as const

export type Pose = "idle" | "attack"

/** 我方企立精靈：待機／攻擊前衝。尺寸 512×768（腳底貼畫布底邊）。 */
export const allySprites = Object.fromEntries(
  UNIT_KEYS.map((type) => [
    type,
    {
      idle: sprite(`sprite.ally.${type}.idle`, `/art/sprites/ally_${type}_idle.webp`, 512, 768, "webp", `${type}·待機`),
      attack: sprite(`sprite.ally.${type}.attack`, `/art/sprites/ally_${type}_attack.webp`, 512, 768, "webp", `${type}·攻擊`),
    },
  ]),
) as Record<UnitType, Record<Pose, ArtSprite>>

/** 敵方（秦軍）企立精靈：與我方同構圖、改黑漆暗銅硃紅配色，繪製時水平翻轉為朝左。 */
export const foeSprites = Object.fromEntries(
  UNIT_KEYS.map((type) => [
    type,
    sprite(`sprite.foe.${type}`, `/art/sprites/foe_${type}.webp`, 512, 768, "webp", `${type}·敵`),
  ]),
) as Record<UnitType, ArtSprite>

/** 十關（S1–S10）：野村、山口、秦營、函谷關、咸陽宮、臨淄、垂沙、閼與、巨鹿、咸陽城下。 */
export type FieldId = "yecun" | "shankou" | "qinying" | "hangu" | "xianyang" | "linzi" | "chuishui" | "queu" | "julu" | "moshou"

/** 五關戰場地貌（1536×1024，45 度緩透視，格線由程式疊）。 */
export const fieldSprites: Record<FieldId, ArtSprite> = {
  yecun: sprite("field.yecun", "/art/fields/yecun_bg.jpg", 1536, 1024, "jpg", "野村"),
  shankou: sprite("field.shankou", "/art/fields/shankou_bg.jpg", 1536, 1024, "jpg", "山口"),
  qinying: sprite("field.qinying", "/art/fields/qinying_bg.jpg", 1536, 1024, "jpg", "秦營"),
  hangu: sprite("field.hangu", "/art/fields/hangu_bg.jpg", 1536, 1024, "jpg", "函谷關隘"),
  xianyang: sprite("field.xianyang", "/art/fields/xianyang_bg.jpg", 1536, 1024, "jpg", "咸陽宮庭"),
  // WP-27A：S6–S10 先借既有地貌（B3／27B 交付正式新圖後只改 src，不動 id）。
  linzi: sprite("field.linzi", "/art/fields/qinying_bg.jpg", 1536, 1024, "jpg", "臨淄書院（暫借秦營）"),
  chuishui: sprite("field.chuishui", "/art/fields/shankou_bg.jpg", 1536, 1024, "jpg", "垂沙水寨（暫借山口）"),
  queu: sprite("field.queu", "/art/fields/hangu_bg.jpg", 1536, 1024, "jpg", "閼與奇襲（暫借函谷）"),
  julu: sprite("field.julu", "/art/fields/yecun_bg.jpg", 1536, 1024, "jpg", "巨鹿堅城（暫借野村）"),
  moshou: sprite("field.moshou", "/art/fields/xianyang_bg.jpg", 1536, 1024, "jpg", "墨守咸陽（暫借咸陽宮）"),
}

/** 五關敵將立繪（768×1024，供關卡演出／Boss 條用）。 */
export const bossSprites: Record<FieldId, ArtSprite> = {
  yecun: sprite("boss.yecun", "/art/sprites/boss_yecun.webp", 768, 1024, "webp", "野村守將"),
  shankou: sprite("boss.shankou", "/art/sprites/boss_shankou.webp", 768, 1024, "webp", "山口守將"),
  qinying: sprite("boss.qinying", "/art/sprites/boss_qinying.webp", 768, 1024, "webp", "秦營主帥"),
  hangu: sprite("boss.hangu", "/art/sprites/boss_hangu.webp", 768, 1024, "webp", "函谷關守"),
  xianyang: sprite("boss.xianyang", "/art/sprites/boss_xianyang.webp", 768, 1024, "webp", "咸陽宮衛"),
  // WP-27A：S6–S10 敵將立繪暫借既有五張，27B 交付正式立繪後換 src。
  linzi: sprite("boss.linzi", "/art/sprites/boss_qinying.webp", 768, 1024, "webp", "田單（暫借秦營主帥）"),
  chuishui: sprite("boss.chuishui", "/art/sprites/boss_shankou.webp", 768, 1024, "webp", "莊蹻（暫借山口守將）"),
  queu: sprite("boss.queu", "/art/sprites/boss_hangu.webp", 768, 1024, "webp", "趙奢（暫借函谷關守）"),
  julu: sprite("boss.julu", "/art/sprites/boss_yecun.webp", 768, 1024, "webp", "王翦（暫借野村守將）"),
  moshou: sprite("boss.moshou", "/art/sprites/boss_xianyang.webp", 768, 1024, "webp", "嬴政親衛（暫借咸陽宮衛）"),
}

/** 棋盤實際要載入的精靈（不預載 Boss，避免首屏多拉 400KB）；只按當前關卡載入該張地貌。 */
export function combatSpriteSlots(field: FieldId = "yecun"): ArtSprite[] {
  return [
    ...UNIT_KEYS.flatMap((type) => [allySprites[type].idle, allySprites[type].attack]),
    ...UNIT_KEYS.map((type) => foeSprites[type]),
    fieldSprites[field],
  ]
}

export function allSpriteSlots(): ArtSprite[] {
  return [
    ...combatSpriteSlots("yecun"),
    fieldSprites.shankou,
    fieldSprites.qinying,
    fieldSprites.hangu,
    fieldSprites.xianyang,
    fieldSprites.linzi,
    fieldSprites.chuishui,
    fieldSprites.queu,
    fieldSprites.julu,
    fieldSprites.moshou,
    ...Object.values(bossSprites),
  ]
}

/** 棋盤地面 tile：64×64（與 CELL=64 對齊，一格一 tile），半透明紙紋＋左上墨線，平鋪即成格網。 */
export const boardTile = sprite("tile.board", "/art/fields/grid_tile.png", 64, 64, "png", "棋盤地面 tile")

/** 棋盤疊圖：選中格（我方青／敵方硃紅）、可移動水紋、攻擊預覽。128×128 縮放到一格繪製。 */
export const overlaySprites = {
  selectAlly: sprite("ov.select.ally", "/art/overlays/select_ally.png", 128, 128, "png", "選中格·我方"),
  selectFoe: sprite("ov.select.foe", "/art/overlays/select_foe.png", 128, 128, "png", "選中格·敵方"),
  rangeMove: sprite("ov.range.move", "/art/overlays/range_move.png", 128, 128, "png", "可移動水紋"),
  rangeAttack: sprite("ov.range.attack", "/art/overlays/range_attack.png", 128, 128, "png", "攻擊預覽"),
} as const

/** 戰場 chrome 四件（正式版，取代 chrome/*.svg 佔位）。 */
export const chromeSprites = {
  initiative: sprite("chrome.initiative", "/art/chrome/initiative.webp", 480, 96, "webp", "先攻条"),
  hp: sprite("chrome.hp", "/art/chrome/hp.webp", 256, 32, "webp", "兵力条"),
  buttons: sprite("chrome.buttons", "/art/chrome/buttons.webp", 480, 96, "webp", "操作鈕"),
  log: sprite("chrome.log", "/art/chrome/log.webp", 640, 800, "webp", "戰報面板"),
} as const

/** 非精靈類美術（tile／overlay／chrome），與精靈分開登記，避免污染 anchors.test 的舊 slot 斷言。 */
export function uiSpriteSlots(): ArtSprite[] {
  return [boardTile, ...Object.values(overlaySprites), ...Object.values(chromeSprites)]
}
