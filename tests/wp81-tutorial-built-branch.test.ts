import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tutorialStepDef } from "../src/config/tutorial.ts";

// WP-81：徵兵營／點兵校場已 Lv.1 時，引導不能再叫玩家「營建空地」，
// 否則玩家照字面開卷宗只會見到 Lv.2 價，付不起就卡死；同時引導期間不准取消徵兵。
const CITY = readFileSync("src/ui/city/CityScreen.tsx", "utf8");
const RECRUIT = readFileSync("src/ui/expedition/RecruitPanel.tsx", "utf8");

describe("WP-81 引導已建分流與取消硬禁", () => {
  it("第 7／8 步有「已落成」旗標", () => {
    expect(CITY).toContain('const barrackBuilt = facilityLevel(internal.levels, "barrack") >= 1');
    expect(CITY).toContain('const drillBuilt = facilityLevel(internal.levels, "drill") >= 1');
  });

  it("熱區聚光燈提示依已建／未建分流", () => {
    expect(CITY).toContain('tutorialStep === 8 && barrackBuilt');
    expect(CITY).toContain('tutorialStep === 10 && drillBuilt');
    expect(CITY).toContain('"點此開徵兵介面"');
    expect(CITY).toContain('"點此開點兵介面"');
    expect(CITY).toContain('"點此營建"');
  });

  it("WP-85 拆步後，第 8／10 步對話直接走定稿進徵兵營／校場（營造已在 7／9 步教完）", () => {
    expect(CITY).toContain('tutorialDef?.dialogue ?? ""');
    expect(CITY).not.toContain("不用再營建");
    expect(tutorialStepDef(8)?.dialogue).toContain("請入徵兵營");
    expect(tutorialStepDef(10)?.dialogue).toContain("請入點兵校場");
  });

  it("引導徵兵期間取消鍵直接禁用", () => {
    expect(RECRUIT).toContain("disabled={!onCancelJob || dimCancel}");
    expect(RECRUIT).toContain('title={dimCancel ? "引導期間不可取消徵兵" : undefined}');
    expect(RECRUIT).toContain('cursor: onCancelJob && !dimCancel ? "pointer" : "not-allowed"');
  });
});
