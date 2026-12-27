import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  UNIT_BUILDING_UNLOCK,
  buildProgressionInput,
  unitUnlockInfo,
  type ProgressionInput,
} from "../src/config/progression.ts";
import { BARRACK_CAP_TABLE, BARRACK_SPEED_FLOOR, barrackSpeedMul, troopCapFor } from "../src/config/troopCaps.ts";
import { DRILL_UNIT_CAP_TABLE, commandCapByUnit } from "../src/config/generals2009.ts";
import { GENERAL_CONFIG } from "../src/general/config.ts";
import { createRoster } from "../src/general/engine.ts";
import { INTERNAL_CONFIG } from "../src/internal/config.ts";
import { createState } from "../src/internal/engine.ts";
import { createBoard } from "../src/combat/board.ts";
import { buildSquads } from "../src/demo/squads.ts";
import { STAGE_FILE } from "../src/demo/stages.ts";
import { recruitSeconds } from "../src/config/economy.ts";

const T0 = 1_700_000_000_000;
const src = (path: string) => readFileSync(path, "utf8");

function prog(levels: Record<string, number>, altarLevel = 0): ProgressionInput {
  return {
    govLevel: levels.gov ?? 1,
    clearedStages: [],
    claimedQuests: [],
    siegeClearedWaves: 0,
    prestige: 0,
    tutorialCompleted: true,
    tutorialStep: 5,
    levels,
    altarLevel,
  };
}

describe("WP-59D ① 七兵種純建築解鎖", () => {
  it("刀＝徵兵營 Lv.1、盾 Lv.2、弓 Lv.3、戟 Lv.4、騎＝馬廄 Lv.1、學者＝書院 Lv.3、神獸＝神壇 Lv.1", () => {
    expect(UNIT_BUILDING_UNLOCK.bow).toMatchObject({ building: "barrack", level: 3 });
    expect(UNIT_BUILDING_UNLOCK.shield).toMatchObject({ building: "barrack", level: 2 });
    expect(UNIT_BUILDING_UNLOCK.halberd).toMatchObject({ building: "barrack", level: 4 });
    expect(UNIT_BUILDING_UNLOCK.cavalry).toMatchObject({ building: "stable", level: 1 });
    expect(UNIT_BUILDING_UNLOCK.scholar).toMatchObject({ building: "academy", level: 3 });
    expect(UNIT_BUILDING_UNLOCK.beast).toMatchObject({ building: "altar", level: 1 });
  });

  it("只看建築等級：零烽火／聲望／通關亦可解鎖，不足時文案指明建築", () => {
    const lv1 = prog({ barrack: 1 });
    expect(unitUnlockInfo("blade", lv1).unlocked).toBe(true);
    expect(unitUnlockInfo("bow", lv1).unlocked).toBe(false);
    expect(unitUnlockInfo("bow", lv1).reason).toContain("徵兵營升至 Lv.3");
    expect(unitUnlockInfo("shield", prog({ barrack: 1 })).unlocked).toBe(false);
    expect(unitUnlockInfo("shield", prog({ barrack: 2 })).unlocked).toBe(true);
    expect(unitUnlockInfo("bow", prog({ barrack: 2 })).unlocked).toBe(false);
    expect(unitUnlockInfo("bow", prog({ barrack: 3 })).unlocked).toBe(true);
    expect(unitUnlockInfo("shield", lv1).reason).toContain("徵兵營升至 Lv.2");
    expect(unitUnlockInfo("halberd", lv1).reason).toContain("徵兵營升至 Lv.4");
    expect(unitUnlockInfo("cavalry", prog({ barrack: 10, stable: 1 })).unlocked).toBe(true);
    expect(unitUnlockInfo("scholar", prog({ academy: 2 })).unlocked).toBe(false);
    expect(unitUnlockInfo("scholar", prog({ academy: 2 })).reason).toContain("墨家書院升至 Lv.3");
    expect(unitUnlockInfo("scholar", prog({ academy: 3 })).unlocked).toBe(true);
    expect(unitUnlockInfo("beast", prog({ barrack: 10 }, 1)).unlocked).toBe(true);
    expect(unitUnlockInfo("beast", prog({ barrack: 10 }, 0)).unlocked).toBe(false);
    // 純建築：聲望／烽火不再參與
    const rich: ProgressionInput = { ...lv1, prestige: 99_999, siegeClearedWaves: 9, clearedStages: ["s1", "s2"] };
    expect(unitUnlockInfo("halberd", rich).unlocked).toBe(false);
  });

  it("buildProgressionInput 帶入實際建築等級與神壇等級", () => {
    const roster = createRoster(GENERAL_CONFIG, T0);
    const internal = { ...createState(INTERNAL_CONFIG, T0), levels: { gov: 2, barrack: 3, stable: 1 }, altarLevel: 1 };
    const input = buildProgressionInput(internal, roster, 0, false);
    expect(input.levels?.barrack).toBe(3);
    expect(input.altarLevel).toBe(1);
    expect(unitUnlockInfo("shield", input).unlocked).toBe(true);
    expect(unitUnlockInfo("cavalry", input).unlocked).toBe(true);
    expect(unitUnlockInfo("beast", input).unlocked).toBe(true);
  });
});

describe("WP-59D ② 徵兵營容量曲線與建造工時", () => {
  it("Lv.1–10 刀弓 100→5,500；盾85%、戟80%、騎55%、學者45%、神獸20", () => {
    expect(BARRACK_CAP_TABLE).toEqual([100, 160, 260, 420, 700, 1100, 1700, 2600, 3800, 5500]);
    for (let lv = 1; lv <= 10; lv += 1) {
      const blade = troopCapFor(GENERAL_CONFIG, "blade", lv, 0);
      expect(blade).toBe(BARRACK_CAP_TABLE[lv - 1]);
      expect(troopCapFor(GENERAL_CONFIG, "bow", lv, 0)).toBe(blade);
      expect(troopCapFor(GENERAL_CONFIG, "shield", lv, 0)).toBe(Math.round(blade * 0.85));
      expect(troopCapFor(GENERAL_CONFIG, "halberd", lv, 0)).toBe(Math.round(blade * 0.8));
      expect(troopCapFor(GENERAL_CONFIG, "cavalry", lv, 0)).toBe(Math.round(blade * 0.55));
      expect(troopCapFor(GENERAL_CONFIG, "scholar", lv, 0)).toBe(Math.round(blade * 0.45));
      expect(troopCapFor(GENERAL_CONFIG, "beast", lv, 0)).toBe(20);
    }
  });

  it("Lv.2 不再暴漲（160 vs 舊 320），單調遞增且 Lv.11 後續延", () => {
    expect(troopCapFor(GENERAL_CONFIG, "blade", 2, 0)).toBe(160);
    expect(troopCapFor(GENERAL_CONFIG, "blade", 11, 0)).toBeGreaterThan(troopCapFor(GENERAL_CONFIG, "blade", 10, 0));
  });

  it("徵兵營每級縮 5%、封頂 65%，單批 20 分鐘封頂", () => {
    expect(barrackSpeedMul(1)).toBe(1);
    expect(barrackSpeedMul(10)).toBeCloseTo(0.55, 5);
    expect(barrackSpeedMul(30)).toBe(BARRACK_SPEED_FLOOR);
    const slow = recruitSeconds("blade", 10_000, 1, 1);
    const fast = recruitSeconds("blade", 10_000, 1, 10);
    expect(slow).toBe(1200);
    expect(fast).toBe(1200);
    expect(recruitSeconds("blade", 100, 1, 1)).toBeLessThan(1200);
  });
});

describe("WP-59D ③ 校場單將帶兵曲線", () => {
  it("Lv.1–10 統 8 基準 120→6,500；騎／學 1/3、神獸 1/6", () => {
    expect(DRILL_UNIT_CAP_TABLE).toEqual([120, 200, 340, 550, 900, 1450, 2200, 3200, 4500, 6500]);
    for (let lv = 1; lv <= 10; lv += 1) {
      const caps = commandCapByUnit(8, 1, lv);
      expect(caps.blade).toBe(DRILL_UNIT_CAP_TABLE[lv - 1]);
      expect(caps.cavalry).toBe(Math.floor(DRILL_UNIT_CAP_TABLE[lv - 1] / 3));
      expect(caps.beast).toBe(Math.floor(DRILL_UNIT_CAP_TABLE[lv - 1] / 6));
    }
    // 統率減半 → 上限減半；未傳等級維持舊制（向下相容）
    expect(commandCapByUnit(4, 1, 1).blade).toBe(60);
    expect(commandCapByUnit(8).blade).toBe(480);
  });
});

describe("WP-59D ④ S1–S10 敵軍節奏", () => {
  const totals: Record<string, number> = {};
  for (const stage of STAGE_FILE.stages) totals[stage.id] = stage.enemy.reduce((sum, draft) => sum + draft.count, 0);
  const types = (id: string) => new Set(STAGE_FILE.stages.find((stage) => stage.id === id)!.enemy.map((draft) => draft.type));

  it("總兵力 80→28,000 逐關遞增（首兩關 P0 平衡下調）", () => {
    expect(totals).toMatchObject({
      s_yecun: 80,
      s_shankou: 170,
      s_qinying: 520,
      s_hangu: 1100,
      s_xianyang: 2200,
      s_linzi: 4000,
      s_chuishui: 7000,
      s_queu: 12000,
      s_julu: 18000,
      s_moshou: 28000,
    });
  });

  it("S1–S6 不出學者神獸；S3 起見戟／騎；S7 起見學者神獸", () => {
    for (const id of ["s_yecun", "s_shankou", "s_qinying", "s_hangu", "s_xianyang", "s_linzi"]) {
      expect(types(id).has("scholar"), id).toBe(false);
      expect(types(id).has("beast"), id).toBe(false);
    }
    for (const id of ["s_yecun", "s_shankou", "s_qinying"]) {
      expect(types(id).size, id).toBeGreaterThan(0);
    }
    expect(types("s_hangu").has("halberd")).toBe(true);
    expect(types("s_hangu").has("cavalry")).toBe(true);
    expect(types("s_chuishui").has("scholar")).toBe(true);
    expect(types("s_chuishui").has("beast")).toBe(true);
  });

  it("敵軍全部座標仍在 12×8 棋盤內", () => {
    for (const stage of STAGE_FILE.stages) {
      void createBoard;
      void buildSquads;
      for (const draft of stage.enemy) {
        expect(draft.x).toBeGreaterThanOrEqual(0);
        expect(draft.x).toBeLessThan(12);
        expect(draft.y).toBeGreaterThanOrEqual(0);
        expect(draft.y).toBeLessThan(8);
      }
    }
  });
});

describe("WP-59D ⑤ 兵種解說與去重", () => {
  it("解鎖當下出古風解說卡，unlockedUnits 持久化去重", () => {
    const city = src("src/ui/city/CityScreen.tsx");
    expect(city).toContain("nextUnitGuide");
    expect(city).toContain("unlockedUnits");
    expect(city).toContain("setUnitGuide(next)");
    const guides = src("src/config/tutorialGuides.ts");
    for (const unit of ["刀兵", "弓兵", "盾兵", "戟兵", "騎兵", "學者", "神獸"]) expect(guides).toContain(unit);
  });
});
