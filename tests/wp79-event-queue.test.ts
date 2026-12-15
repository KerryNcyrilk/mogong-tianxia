import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// WP-79：主城彈出事件（收益隨機事件／奇遇／北門告急／戰敗整軍指引）必須排隊，
// 一次只顯示一個，前一個關掉後才自動接上，不得一次性全彈。
const SRC = readFileSync("src/ui/city/CityScreen.tsx", "utf8");

describe("WP-79 事件串行化", () => {
  it("有延後隊列與票根型別", () => {
    expect(SRC).toContain("const [heldEvents, setHeldEvents] = useState<HeldEvent[]>([])");
    expect(SRC).toContain('| { kind: "northgate" }');
    expect(SRC).toContain('| { kind: "defeatGuide" }');
    expect(SRC).toContain('{ kind: "city"; event: CityEventDef; season: Season; phase: "vfx" | "modal" }');
  });

  it("畫面被佔用時才排隊，空閒才放行一個", () => {
    expect(SRC).toContain(
      "const eventShowing = offline !== null || cityEventFlow !== null || northGateAlertOpen || defeatGuideOpen",
    );
    expect(SRC).toContain("if (eventShowing || heldEvents.length === 0) return");
    expect(SRC).toContain("const [next, ...rest] = heldEvents");
    expect(SRC).toContain("setHeldEvents(rest)");
  });

  it("四類事件的顯示都經隊列", () => {
    expect(SRC).toContain('kind: "city"');
    expect((SRC.match(/enqueueHeldEvent\(\{ kind: "northgate" \}\)/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(SRC).toContain('enqueueHeldEvent({ kind: "defeatGuide" })');
  });

  it("強制觸發不再關掉正在顯示的事件面板", () => {
    expect(SRC).toContain("if (force && !eventShowingRef.current) closeModals()");
    expect(SRC).not.toContain("if (force) closeModals()");
    expect(SRC).toContain("eventShowingRef.current = eventShowing");
  });
});
