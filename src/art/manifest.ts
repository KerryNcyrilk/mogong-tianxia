import { asset } from "../lib/asset.ts"
import type { UnitType } from "../combat/types.ts"
import type { TerrainKind } from "../config/stageModifiers.ts"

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
 * WP-22A／B1：2.5D 戰棋精靈（我方 7 兵種 ×2 姿態、敵方 7、地貌、Boss）。
 * Phase 1 軍陣改 1024×768 PNG，地貌改共用無格線沙場；Boss 仍是 WebP。
 * 與上面的 `unitArt` 等佔位 slot 並存：舊 slot 保持 placeholder 狀態與 key 不變
 * （anchors.test 的斷言完全不動），棋盤優先讀這裡的精靈，讀不到才退回舊 SVG。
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

/**
 * Phase 1 軍陣槽：1024×768 RGBA，腳底貼 y=767。
 * 棋盤顯示高仍是 CELL×1.62；顯示寬 = 高 × 1024/768 ≈ 138.24px ≈ 2.16 格。
 * 相鄰列透明區重疊是已接受殘留，不要改鎖定 JSON 去收窄。
 * 舊 512×768 WebP 留在 `public/art/sprites/`，執行路徑改讀這批 PNG。
 */
export const FORMATION_SLOT = { width: 1024, height: 768 } as const

/** 我方軍陣：待機／攻擊前衝。槽 1024×768（腳底貼畫布底邊）。 */
export const allySprites = Object.fromEntries(
  UNIT_KEYS.map((type) => [
    type,
    {
      idle: sprite(`sprite.ally.${type}.idle`, `/art/sprites/ally_${type}_idle_2x.webp`, FORMATION_SLOT.width, FORMATION_SLOT.height, "webp", `${type}·待機`),
      attack: sprite(`sprite.ally.${type}.attack`, `/art/sprites/ally_${type}_attack_2x.webp`, FORMATION_SLOT.width, FORMATION_SLOT.height, "webp", `${type}·攻擊`),
    },
  ]),
) as Record<UnitType, Record<Pose, ArtSprite>>

/** 敵方（秦軍）軍陣：原圖朝右，繪製時水平翻轉為朝左。槽與我方相同。 */
export const foeSprites = Object.fromEntries(
  UNIT_KEYS.map((type) => [
    type,
    sprite(`sprite.foe.${type}`, `/art/sprites/foe_${type}_2x.webp`, FORMATION_SLOT.width, FORMATION_SLOT.height, "webp", `${type}·敵`),
  ]),
) as Record<UnitType, ArtSprite>

/** 十關（S1–S10）：野村、山口、秦營、函谷關、咸陽宮、臨淄、垂沙、閼與、巨鹿、咸陽城下。 */
export type FieldId = "yecun" | "shankou" | "qinying" | "hangu" | "xianyang" | "linzi" | "chuishui" | "queu" | "julu" | "moshou"

/**
 * Phase 1 戰場底圖：無格線黃土沙場（1536×1024）。
 * 十關共用這一張；格線由程式疊（`grid_tile.png` ＋ 12×8 Graphics）。
 * 不要改用含格線母圖，否則格線會疊兩次。舊十張 `*_bg.jpg` 留在庫內，不作為現場底圖。
 */
const SAND_FIELD_SRC = "/art/fields/sand_field_1536x1024.webp"

export const fieldSprites: Record<FieldId, ArtSprite> = {
  yecun: sprite("field.yecun", SAND_FIELD_SRC, 1536, 1024, "webp", "野村"),
  shankou: sprite("field.shankou", SAND_FIELD_SRC, 1536, 1024, "webp", "山口"),
  qinying: sprite("field.qinying", SAND_FIELD_SRC, 1536, 1024, "webp", "秦營"),
  hangu: sprite("field.hangu", SAND_FIELD_SRC, 1536, 1024, "webp", "函谷關隘"),
  xianyang: sprite("field.xianyang", SAND_FIELD_SRC, 1536, 1024, "webp", "咸陽宮庭"),
  linzi: sprite("field.linzi", SAND_FIELD_SRC, 1536, 1024, "webp", "臨淄書院"),
  chuishui: sprite("field.chuishui", SAND_FIELD_SRC, 1536, 1024, "webp", "垂沙水寨"),
  queu: sprite("field.queu", SAND_FIELD_SRC, 1536, 1024, "webp", "閼與奇襲"),
  julu: sprite("field.julu", SAND_FIELD_SRC, 1536, 1024, "webp", "巨鹿堅城"),
  moshou: sprite("field.moshou", SAND_FIELD_SRC, 1536, 1024, "webp", "墨守咸陽"),
}

/**
 * 六種地形 2× RGBA。畫布以原生像素／2 落到 CELL=64 的 1× 格上，錨點 (0.5, 1)，腳底再 +4px。
 * 沒有按 devicePixelRatio 換 4× 主檔的路徑，故不載入 4×。
 */
export const terrainSprites: Record<TerrainKind, ArtSprite> = {
  highground: sprite("terrain.highground", "/art/terrain/terrain_highground_2x.png", 147, 186, "png", "高地"),
  tower: sprite("terrain.tower", "/art/terrain/terrain_tower_2x.png", 160, 205, "png", "箭樓"),
  barricade: sprite("terrain.barricade", "/art/terrain/terrain_barricade_2x.png", 173, 179, "png", "拒馬"),
  river: sprite("terrain.river", "/art/terrain/terrain_river_2x.png", 198, 147, "png", "河道"),
  forest: sprite("terrain.forest", "/art/terrain/terrain_forest_2x.png", 166, 205, "png", "密林"),
  oil: sprite("terrain.oil", "/art/terrain/terrain_oil_2x.png", 154, 192, "png", "火油陣"),
}

/** 五關敵將立繪（768×1024，供關卡演出／Boss 條用）。 */
export const bossSprites: Record<FieldId, ArtSprite> = {
  yecun: sprite("boss.yecun", "/art/sprites/boss_yecun.webp", 768, 1024, "webp", "野村守將"),
  shankou: sprite("boss.shankou", "/art/sprites/boss_shankou.webp", 768, 1024, "webp", "山口守將"),
  qinying: sprite("boss.qinying", "/art/sprites/boss_qinying.webp", 768, 1024, "webp", "秦營主帥"),
  hangu: sprite("boss.hangu", "/art/sprites/boss_hangu.webp", 768, 1024, "webp", "函谷關守"),
  xianyang: sprite("boss.xianyang", "/art/sprites/boss_xianyang.webp", 768, 1024, "webp", "咸陽宮衛"),
  // WP-27B：S6–S10 敵將正式立繪（768×1024 透明 WebP，alpha bbox 貼底）。
  linzi: sprite("boss.linzi", "/art/sprites/boss_linzi.webp", 768, 1024, "webp", "田單"),
  chuishui: sprite("boss.chuishui", "/art/sprites/boss_chuishui.webp", 768, 1024, "webp", "莊蹻"),
  queu: sprite("boss.queu", "/art/sprites/boss_queu.webp", 768, 1024, "webp", "趙奢"),
  julu: sprite("boss.julu", "/art/sprites/boss_julu.webp", 768, 1024, "webp", "王翦"),
  moshou: sprite("boss.moshou", "/art/sprites/boss_moshou.webp", 768, 1024, "webp", "嬴政親衛"),
}

/** 本場出場兵種（WP-62B）：只載場上真正會畫到的精靈，未提供時退回七兵種全量。 */
export interface CombatComposition {
  /** 我方出場兵種；空陣列或未提供＝載入全部七種（向下相容）。 */
  ally?: readonly string[]
  /** 敵方出場兵種；同上。 */
  foe?: readonly string[]
}

function pickTypes(list: readonly string[] | undefined): readonly UnitType[] {
  if (!list) return UNIT_KEYS
  const set = new Set(list)
  const picked = UNIT_KEYS.filter((type) => set.has(type))
  return picked.length > 0 ? picked : UNIT_KEYS
}

/**
 * 棋盤實際要載入的精靈（不預載 Boss，避免首屏多拉 400KB）；只按當前關卡載入該張地貌。
 * 傳入 `composition` 時只載場上出場的兵種：14 張精靈可降到 2–5 張（約 3.3MB → 0.8MB 級）。
 */
export function combatSpriteSlots(field: FieldId = "yecun", composition?: CombatComposition): ArtSprite[] {
  const ally = composition ? pickTypes(composition.ally) : UNIT_KEYS
  const foe = composition ? pickTypes(composition.foe) : UNIT_KEYS
  return [
    ...ally.flatMap((type) => [allySprites[type].idle, allySprites[type].attack]),
    ...foe.map((type) => foeSprites[type]),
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

/** 戰場 chrome 四件（正式版，取代 chrome/*.svg 佔位）。演武舊版 AutoBattle 仍讀 `buttons.webp`。 */
export const chromeSprites = {
  initiative: sprite("chrome.initiative", "/art/chrome/initiative.webp", 480, 96, "webp", "先攻条"),
  hp: sprite("chrome.hp", "/art/chrome/hp.webp", 256, 32, "webp", "兵力条"),
  buttons: sprite("chrome.buttons", "/art/chrome/buttons.webp", 480, 96, "webp", "操作鈕"),
  log: sprite("chrome.log", "/art/chrome/log.webp", 640, 800, "webp", "戰報面板"),
} as const

/**
 * 底部青銅木框指揮台。現場用 2×（1520×373）；1× 給 1× 螢幕的 image-set。
 * `command-podium-*-labeled.png` 含烘焙樣板字（怒氣 62%、圓框佔位肖像），只留檔、不當正式 UI。
 * 2× 比舊約 55px 指令條更高，可能蓋住棋盤近列；不要裁薄。
 */
export const commandPodium = sprite("chrome.command-podium", "/art/chrome/command-podium-2x.png", 1520, 373, "png", "指揮台")
export const commandPodium1x = sprite("chrome.command-podium.1x", "/art/chrome/command-podium-1x.png", 760, 186, "png", "指揮台·1×")

/** 非精靈類美術（tile／overlay／chrome），與精靈分開登記，避免污染 anchors.test 的舊 slot 斷言。 */
export function uiSpriteSlots(): ArtSprite[] {
  return [boardTile, ...Object.values(overlaySprites), ...Object.values(chromeSprites)]
}
