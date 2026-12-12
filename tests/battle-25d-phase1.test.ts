import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import {
  FORMATION_SLOT,
  allySprites,
  commandPodium,
  commandPodium1x,
  fieldSprites,
  foeSprites,
  terrainSprites,
  unitArt,
} from "../src/art/manifest.ts"
import { STAGE_MODIFIERS } from "../src/config/stageModifiers.ts"
import type { UnitType } from "../src/combat/types.ts"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const UNITS: UnitType[] = ["blade", "halberd", "bow", "shield", "cavalry", "scholar", "beast"]
const CELL = 64

function sha256(rel: string): string {
  return createHash("sha256").update(readFileSync(join(ROOT, rel))).digest("hex")
}

/** 入庫 PNG 必須與寫入包 MANIFEST.tsv 逐字節一致。 */
const ART_SHA256: Record<string, string> = {
  "public/art/fields/sand_field_1536x1024.png": "1eebbe7f515aca698f5962a30d37cf04ecf0c6c6a7f1a8a2adc06c45247aecc1",
  "public/art/chrome/command-podium-1x-labeled.png": "56fcae13a5cef9021d77482786dc0fb8590cce35dece70dba6ed04c6d1b4c9b8",
  "public/art/chrome/command-podium-1x.png": "2da05b5a709b50cd61570b50abb1d46f27d9714fe7792d4b5a1dccca8b76da07",
  "public/art/chrome/command-podium-2x-labeled.png": "def64d9b1bf895038330f79ce3222e731335b50db492c4a8f91bc3ef666417bc",
  "public/art/chrome/command-podium-2x.png": "fd88dc7561ecf0ae242bbeb83519d349f9625841142b6f7831c55dc4791705d9",
  "public/art/terrain/terrain_barricade_2x.png": "1aad5dbe14c239428e67217d028f4bc0c20542047d5f030f1c02528e063f5fb6",
  "public/art/terrain/terrain_forest_2x.png": "bab1131a2a22d7be5a2dd7199189ddc2fb12dfb5b6f394c561233376b5206092",
  "public/art/terrain/terrain_highground_2x.png": "df7344fb1978f97d122a2f0a7721df713eca8664c281d32e7a91b7fe7a009d4a",
  "public/art/terrain/terrain_oil_2x.png": "f651c702487b07859d27518fa751a98af864be4dc5d9fcf08fe1839beddabf22",
  "public/art/terrain/terrain_river_2x.png": "2e4c096b48ba614c344496861be74474196cd0cbd25fe088efaa46f3d9d5e4c8",
  "public/art/terrain/terrain_tower_2x.png": "b305f4c47ca49cecf286de8004e9b69579292fac483daa2a7fe936820fa0f2d3",
  "public/art/sprites/ally_beast_attack.png": "4fc2cfcd3052a48fe3cc029e6ffd8b292b986316a08d97f70f28bdd74ed9296d",
  "public/art/sprites/ally_beast_idle.png": "e8650fb5492b5c89c1796d6540962ea0cb7e1ebf565010aa79ecd93ddc97e801",
  "public/art/sprites/ally_blade_attack.png": "798c365b6b08f71d0d2aadf6fbbfd1658596e0f6a6cb04a7d691539f6e193c59",
  "public/art/sprites/ally_blade_idle.png": "e328c5f1517f192cfa33c834437fc3710e874532ca70687795155f6be5b2328f",
  "public/art/sprites/ally_bow_attack.png": "6c53d2e40d8c5da7d03e5747e12372f09959cf299d09a65af9a9f1b6c483827d",
  "public/art/sprites/ally_bow_idle.png": "8ac2abc6bcc9536bcc9df0cf472014186850a100aa1d0511f3046d0be543fafc",
  "public/art/sprites/ally_cavalry_attack.png": "637c43904f038e8d56b0e9e81062d453cb1b40f55c80911fbd4732171bf516fa",
  "public/art/sprites/ally_cavalry_idle.png": "896d2194591a3a526dc085274382a189ad6892b9b67312042589bfa9089b03e7",
  "public/art/sprites/ally_halberd_attack.png": "f0207398026179111a326187d956ed4855f4c150153b72eaf3b8c5d3e4fb78c4",
  "public/art/sprites/ally_halberd_idle.png": "235abf93bde9d6b090a1407bb89028f7a894ee9e0f9253034607ce43030ae764",
  "public/art/sprites/ally_scholar_attack.png": "52b78b229281875e154185ce08ed14b9c7f95d0aceba2a55c6c586b0ad3be9cf",
  "public/art/sprites/ally_scholar_idle.png": "eb7c8d52412f3ec8851524ea886c855dc073ac1bc270ab7e46e21139fe555ad2",
  "public/art/sprites/ally_shield_attack.png": "42cbe1276951b11c9fc5c7fbfc85aa48da2f6617f8d675c84c6ac7b21c29b344",
  "public/art/sprites/ally_shield_idle.png": "9f610869781a7b3390b3f10290c1366bfa9d818770f92f02d8dbfc3d8ae6f6a5",
  "public/art/sprites/foe_beast.png": "7f95cf333a3a8994909431f9ab28d3f78626fbaa263710c83fb7ad3d8c843a6c",
  "public/art/sprites/foe_blade.png": "b7d3bbcec6d784a38d86791191b0ed480479c1ed1a6d1410134ec309eececc76",
  "public/art/sprites/foe_bow.png": "2476dbc660680f4bd3b7db92a5784bdb698573462f0e8b2543071db6b682ec83",
  "public/art/sprites/foe_cavalry.png": "5c93fa91ffdc8972f0f8edc49293f44b490ad0498e8a328d4f99754384fa4118",
  "public/art/sprites/foe_halberd.png": "11f523fd35feee46cb268d4e8a3adee0887bca9bae7e457f680ab2126acfc340",
  "public/art/sprites/foe_scholar.png": "7ca36a5d08fb4bce0855ea4a30f92458394549e98dfc4d9d52a44a88a4b339b9",
  "public/art/sprites/foe_shield.png": "108d8eaed7dac4cdab5a8b7034e3b0b5fcd5923468be7c7a712acd305c6cfb62",
}

describe("Phase 1 戰場 2.5D", () => {
  test("寫入的 PNG sha256 與素材包一致", () => {
    for (const [rel, hash] of Object.entries(ART_SHA256)) {
      expect(sha256(rel), rel).toBe(hash)
    }
  })

  test("軍陣槽 1024×768，顯示寬 = CELL×1.62×1024/768", () => {
    expect(FORMATION_SLOT).toEqual({ width: 1024, height: 768 })
    const figHeight = CELL * 1.62
    const figWidth = figHeight * (FORMATION_SLOT.width / FORMATION_SLOT.height)
    expect(figHeight).toBeCloseTo(103.68, 2)
    expect(figWidth).toBeCloseTo(138.24, 2)
    expect(figWidth / CELL).toBeCloseTo(2.16, 2)
    for (const type of UNITS) {
      expect(allySprites[type].idle.width).toBe(1024)
      expect(allySprites[type].idle.height).toBe(768)
      expect(foeSprites[type].width).toBe(1024)
      // WP-61B：執行路徑改讀 1024×768 的 WebP 瘦身版；舊 512×768 WebP 仍留在庫內。
      expect(existsSync(join(ROOT, "public", "art", "sprites", `ally_${type}_idle_2x.webp`))).toBe(true)
      expect(existsSync(join(ROOT, "public", "art", "sprites", `foe_${type}_2x.webp`))).toBe(true)
    }
  })

  test("舊 unitArt 佔位槽的 key 與 placeholder 狀態不變", () => {
    expect(Object.keys(unitArt)).toEqual(["cavalry", "blade", "halberd", "bow", "shield", "scholar", "beast"])
    for (const slot of Object.values(unitArt)) {
      expect(slot.status).toBe("placeholder")
      expect(slot.src).toContain(".svg")
    }
  })

  test("十關 fieldSprites 指同一張無格線沙場，舊 jpg 仍在", () => {
    const srcs = Object.values(fieldSprites).map((slot) => slot.src)
    expect(new Set(srcs).size).toBe(1)
    expect(srcs[0]).toBe("/art/fields/sand_field_1536x1024.webp")
    for (const id of ["yecun", "shankou", "qinying", "hangu", "xianyang", "linzi", "chuishui", "queu", "julu", "moshou"]) {
      expect(existsSync(join(ROOT, "public", "art", "fields", `${id}_bg.jpg`)), id).toBe(true)
    }
  })

  test("地形六種 2× 已登記，野村座標仍來自 STAGE_MODIFIERS", () => {
    expect(Object.keys(terrainSprites).sort()).toEqual(["barricade", "forest", "highground", "oil", "river", "tower"])
    for (const slot of Object.values(terrainSprites)) {
      expect(slot.src).toContain("_2x.png")
      expect(slot.src).not.toContain("_4x")
    }
    expect(STAGE_MODIFIERS.s_yecun?.terrain).toEqual([
      { x: 5, y: 2, kind: "highground" },
      { x: 4, y: 5, kind: "forest" },
      { x: 6, y: 4, kind: "oil" },
      { x: 3, y: 6, kind: "barricade" },
    ])
  })

  test("棋盤用槽寬高比畫軍陣，地形不再畫單字貼紙", () => {
    const canvas = readFileSync(join(ROOT, "src/ui/BattleCanvas.tsx"), "utf8")
    expect(canvas).toContain("const figHeight = CELL * 1.62")
    expect(canvas).toContain("const figWidth = figHeight * (FORMATION_SLOT.width / FORMATION_SLOT.height)")
    expect(canvas).toContain('fig.anchor.set(0.5, 1)')
    expect(canvas).toContain('prop.anchor.set(0.5, 1)')
    expect(canvas).toContain('if (squad.side === "defender") fig.scale.x *= -1')
    expect(canvas).toContain("const feetY = PAD + (squad.y + 1) * CELL + 4")
    expect(canvas).toContain("terrainInfo.label")
    expect(canvas).toContain("terrainInfo.note")
    expect(canvas).not.toContain("info.short")
    expect(canvas).not.toContain("info.tint")
  })

  test("指揮台用無字 2×／1×，labeled 不進執行路徑，舊 buttons.webp 仍在", () => {
    const view = readFileSync(join(ROOT, "src/ui/BattleView.tsx"), "utf8")
    expect(view).toContain("battle_command_podium")
    expect(view).toContain("commandPodium")
    expect(view).not.toContain("command-podium-2x-labeled")
    expect(view).not.toContain("command-podium-1x-labeled")
    expect(commandPodium.src).toBe("/art/chrome/command-podium-2x.png")
    expect(commandPodium.width).toBe(1520)
    expect(commandPodium.height).toBe(373)
    expect(commandPodium1x.src).toBe("/art/chrome/command-podium-1x.png")
    expect(view).toContain("chromeSprites.buttons")
    const srcTree = readFileSync(join(ROOT, "src/art/manifest.ts"), "utf8")
    expect(srcTree).toContain("/art/chrome/buttons.webp")
    expect(srcTree).not.toContain("command-podium-2x-labeled")
    expect(srcTree).not.toContain("command-podium-1x-labeled")
  })
})
