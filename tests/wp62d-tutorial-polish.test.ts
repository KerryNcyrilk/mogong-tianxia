// WP-62D：女俠引導收尾——對白書面語、立繪手機不溢出、墨門卷宗延後至引導結束。
import { describe, expect, test } from "vitest"
import { TUTORIAL_STEPS } from "../src/config/tutorial.ts"
import { TUTORIAL_CARDS } from "../src/config/tutorialGuides.ts"

/** 粵語口語字（單字只取不會誤中書面語的）。 */
const CANTONESE = ["唔", "嘅", "啲", "咗", "睇", "撳", "冇", "佢", "呢度", "喇", "係青禾", "拉返"]

describe("WP-62D 引導對白為純繁體書面語", () => {
  test("十段對白齊備且有實際內容", () => {
    expect(TUTORIAL_STEPS).toHaveLength(10)
    for (const def of TUTORIAL_STEPS) {
      expect(def.dialogue.length).toBeGreaterThan(40)
      expect(def.dialogue).toContain("「")
    }
  })

  test("對白不再出現粵語口語字", () => {
    for (const def of TUTORIAL_STEPS) {
      for (const word of CANTONESE) {
        expect(def.dialogue, `第 ${def.step} 步仍含「${word}」`).not.toContain(word)
      }
    }
  })
})

describe("WP-62D 墨門卷宗解說卡呼應新時序", () => {
  const dossier = TUTORIAL_CARDS.find((card) => card.id === "dossier")

  test("卡片存在且指向左上、說明引導完成後才展開", () => {
    expect(dossier).toBeTruthy()
    expect(dossier?.title).toBe("墨門卷宗")
    const body = dossier?.lines.join("") ?? ""
    expect(body).toContain("引導完成後")
    expect(body).toContain("左上")
    expect(body).toContain("自動展開")
  })

  test("卡片不再誤指「右上」，亦未承諾引導期即顯示", () => {
    const body = dossier?.lines.join("") ?? ""
    expect(body).not.toContain("右上")
    expect(body).not.toContain("引導期間先由青禾逐步帶路，卷宗暫不佔版面")
  })
})
