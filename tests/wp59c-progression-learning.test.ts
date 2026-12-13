import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  FACILITY_GOV,
  facilityGovLevel,
  facilityUnlockInfo,
  generalSlotGovLevel,
  generalSlotUnlockInfo,
  unlockedGeneralSlots,
  type ProgressionInput,
} from "../src/config/progression.ts";
import { FACILITIES } from "../src/config/facilities.ts";
import { canTriggerNorthGateAlert, NORTHGATE_ALERT_GATE_LEVEL } from "../src/config/northGateDefense.ts";
import { fillUnitForGeneral } from "../src/general/camp.ts";
import { createRoster } from "../src/general/engine.ts";
import { GENERAL_CONFIG } from "../src/general/config.ts";
import type { ProgressionInput as PI } from "../src/config/progression.ts";

const T0 = 1_700_000_000_000;
const TUTORIAL_BASE: PI = { govLevel: 1, clearedStages: [], claimedQuests: [], siegeClearedWaves: 0, prestige: 0, tutorialStep: 5 };

const src = (path: string) => readFileSync(path, "utf8");

const DONE = (govLevel: number): ProgressionInput => ({ ...TUTORIAL_BASE, govLevel, tutorialCompleted: true, tutorialStep: 5 });

describe("WP-59C ① 解鎖節奏重排（官府單一門檻）", () => {
  it("17 棟設施官府門檻：Lv1 六棟、Lv2 三棟、Lv3 三棟、Lv4 兩棟、Lv5 三棟", () => {
    expect(Object.keys(FACILITY_GOV).sort()).toEqual(FACILITIES.map((item) => item.id).sort());
    const byLevel: Record<number, string[]> = {};
    for (const item of FACILITIES) {
      const lv = facilityGovLevel(item.id);
      (byLevel[lv] ??= []).push(item.id);
    }
    expect(byLevel[1]?.sort()).toEqual(["barrack", "drill", "farm", "forest", "gov", "house"].sort());
    expect(byLevel[2]?.sort()).toEqual(["market", "mine", "quarry"].sort());
    expect(byLevel[3]?.sort()).toEqual(["gate_n", "tavern", "workshop"].sort());
    expect(byLevel[4]?.sort()).toEqual(["pavilion", "stable"].sort());
    expect(byLevel[5]?.sort()).toEqual(["academy", "pond", "shrine"].sort());
  });

  it("解鎖理由為繁體書面語「官府升至 Lv.X 後開放」，未完成引導另有前綴", () => {
    const locked = facilityUnlockInfo("academy", DONE(3));
    expect(locked.unlocked).toBe(false);
    expect(locked.reason).toContain("官府升至 Lv.5 後開放");
    expect(locked.reason).toContain("墨家書院");
    const tutorial = facilityUnlockInfo("market", { ...TUTORIAL_BASE, govLevel: 9, tutorialStep: 2, tutorialCompleted: false });
    expect(tutorial.reason).toContain("先完成新手引導");
    expect(facilityUnlockInfo("market", DONE(2)).unlocked).toBe(true);
  });

  it("武將位官府門檻 1／3／4／5，第 2 位要官府 Lv.3 建成酒館", () => {
    expect([1, 2, 3, 4].map((slot) => generalSlotGovLevel(slot))).toEqual([1, 3, 4, 5]);
    const withTavern = (govLevel: number) => ({ ...DONE(govLevel), levels: { tavern: 1 } });
    expect(generalSlotUnlockInfo(2, DONE(2)).unlocked).toBe(false);
    expect(facilityUnlockInfo("tavern", DONE(2)).unlocked).toBe(false);
    expect(facilityUnlockInfo("tavern", DONE(3)).unlocked).toBe(true);
    expect(generalSlotUnlockInfo(2, DONE(3)).unlocked).toBe(false);
    expect(generalSlotUnlockInfo(2, DONE(3)).reason).toContain("建成酒館");
    expect(generalSlotUnlockInfo(2, withTavern(3)).unlocked).toBe(true);
    expect(generalSlotUnlockInfo(3, withTavern(3)).unlocked).toBe(false);
    expect(generalSlotUnlockInfo(3, withTavern(3)).reason).toContain("官府升至 Lv.4");
    expect(unlockedGeneralSlots(withTavern(5))).toBe(4);
  });

  it("民居升級減刀幣、增糧木石", () => {
    const house = FACILITIES.find((item) => item.id === "house")!;
    expect(house.cost).toEqual({ coin: 600, food: 320, wood: 380, stone: 200 });
    expect(house.seconds).toBe(120);
  });
});

describe("WP-59C ② 北門告急嚴格綁北門塔 Lv.2", () => {
  const ready = {
    lastAlertAt: 0,
    garrisonGeneralId: null,
    garrisonTroops: {},
  } as never;

  it("Lv.1 禁觸發、Lv.2 起放行；常數為 2", () => {
    expect(NORTHGATE_ALERT_GATE_LEVEL).toBe(2);
    for (const gateLevel of [1, undefined]) {
      expect(
        canTriggerNorthGateAlert({
          defense: ready,
          progression: DONE(5),
          nowMs: 10 * 60 * 60 * 1000,
          anyModalOpen: false,
          tutorialActive: false,
          inBattle: false,
          isFreshStart: false,
          gateLevel,
        }),
      ).toBe(false);
    }
    expect(
      canTriggerNorthGateAlert({
        defense: ready,
        progression: DONE(5),
        nowMs: 10 * 60 * 60 * 1000,
        anyModalOpen: false,
        tutorialActive: false,
        inBattle: false,
        isFreshStart: false,
        gateLevel: 2,
      }),
    ).toBe(true);
  });

  it("CityScreen：事件守衛、頂部入口同用常數，Lv.1 不顯示紅框", () => {
    const city = src("src/ui/city/CityScreen.tsx");
    expect(city).toContain("NORTHGATE_ALERT_GATE_LEVEL");
    expect(city).toContain('< NORTHGATE_ALERT_GATE_LEVEL');
    expect(city).toContain("北門告急未啟：北門塔需升至 Lv.");
  });
});

describe("WP-59C ③ 校場 0 兵單兵種一鍵補滿", () => {
  const makeRoster = () => {
    const roster = createRoster(GENERAL_CONFIG, T0);
    return { ...roster, troops: { ...roster.troops, blade: 5_000, bow: 0 } };
  };

  it("空槽補滿至單將上限、扣池、只補指定兵種", () => {
    const roster = makeRoster();
    const id = roster.generals[0]!.id;
    const res = fillUnitForGeneral(roster, GENERAL_CONFIG, id, "blade");
    expect(res.ok).toBe(true);
    expect(res.cap).toBeGreaterThan(0);
    expect(res.added).toBe(res.cap);
    const slot = res.state.formation.find((cell) => cell?.generalId === id && cell?.unit === "blade");
    expect(slot?.count).toBe(res.cap);
    expect(res.state.troops.blade).toBe(5_000 - (res.cap ?? 0));
    expect(res.state.troops.bow ?? 0).toBe(roster.troops.bow ?? 0);
  });

  it("已補滿再按回 full；池空回 no-troops；不識武將／駐防各有原因", () => {
    const roster = makeRoster();
    const id = roster.generals[0]!.id;
    const first = fillUnitForGeneral(roster, GENERAL_CONFIG, id, "blade");
    const again = fillUnitForGeneral(first.state, GENERAL_CONFIG, id, "blade");
    expect(again.ok).toBe(false);
    expect(again.reason).toBe("full");
    const empty = fillUnitForGeneral({ ...roster, troops: { ...roster.troops, blade: 0 } }, GENERAL_CONFIG, id, "blade");
    expect(empty.reason).toBe("no-troops");
    expect(fillUnitForGeneral(roster, GENERAL_CONFIG, "no_such_general", "blade").reason).toBe("unknown-general");
    const garrisoned = {
      ...roster,
      northGateDefense: { ...(roster.northGateDefense ?? {}), garrisonGeneralId: id, garrisonTroops: {} },
    } as typeof roster;
    expect(fillUnitForGeneral(garrisoned, GENERAL_CONFIG, id, "blade").reason).toBe("garrisoned");
  });

  it("未解鎖兵種回 locked；補兵量不足最低編制回 bad-count", () => {
    const roster = makeRoster();
    const id = roster.generals[0]!.id;
    const locked = fillUnitForGeneral(roster, GENERAL_CONFIG, id, "beast", DONE(1));
    expect(locked.reason).toBe("locked");
    const strict = { ...GENERAL_CONFIG, formation: { ...GENERAL_CONFIG.formation, minCount: 999 } } as typeof GENERAL_CONFIG;
    expect(fillUnitForGeneral(roster, strict, id, "blade").reason).toBe("bad-count");
  });

  it("DrillPanel 按鈕為「補滿」直呼 onFillUnit，CityScreen 已接線", () => {
    const drill = src("src/ui/city/DrillPanel.tsx");
    expect(drill).toContain("onFillUnit");
    expect(drill).toContain("補滿");
    expect(drill).toContain("drill_max_${row.id}");
    const city = src("src/ui/city/CityScreen.tsx");
    expect(city).toContain("fillUnitForGeneral");
    expect(city).toContain("onFillUnit=");
  });
});

describe("WP-59C ④ 新建築聚光燈＋古風解說卡", () => {
  const city = src("src/ui/city/CityScreen.tsx");

  it("引導期間不記快照（修正引導內解鎖不出卡）", () => {
    expect(city).toContain("if (tutorialActive || !progression) return\n");
    expect(city).toContain("prevUnlockedRef.current");
  });

  it("起神壇不在 FACILITIES 亦納入解鎖清單，並用聚光燈指向建築", () => {
    expect(city).toContain("altarUnlocked(progression");
    expect(city).toContain("unlocked.push(ALTAR.id)");
    expect(city).toContain('<TutorialSpotlight targetId={buildingGuide.id} hint="新解鎖建築" />');
  });

  it("引導完成後新局以全新名冊重生，解說卡以 guidedBuildings 持久化去重", () => {
    expect(city).toContain("createRoster");
    expect(city).toContain("guidedBuildings");
    expect(city).toContain("nextBuildingGuide");
  });
});
