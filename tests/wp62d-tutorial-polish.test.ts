// WP-62D：女俠引導收尾——對白書面語、立繪手機不溢出、墨門卷宗延後至引導結束。
import { describe, expect, test } from "vitest"
import { TUTORIAL_STEPS } from "../src/config/tutorial.ts"
import { TUTORIAL_CARDS } from "../src/config/tutorialGuides.ts"

/** 粵語口語字（單字只取不會誤中書面語的）。 */
const CANTONESE = ["唔", "嘅", "啲", "咗", "睇", "撳", "冇", "佢", "呢度", "喇", "係青禾", "拉返"]

describe("WP-62D 引導對白為純繁體書面語", () => {
  test("十段對白齊備且逐字對齊青禾引導定稿", () => {
    expect(TUTORIAL_STEPS).toHaveLength(10)
    for (const def of TUTORIAL_STEPS) {
      expect(def.dialogue.length).toBeGreaterThan(20)
      expect(def.dialogue).toMatch(/[「『]/)
    }
    expect(TUTORIAL_STEPS[0]!.title).toBe("晉升官府")
    expect(TUTORIAL_STEPS[0]!.dialogue).toBe("官府為一城政令所出。請選取官府，於卷宗中按『確認升級』。官府晉至二級，礦山、石窟方得開啟營建。")
    expect(TUTORIAL_STEPS[1]!.title).toBe("開墾農田")
    expect(TUTORIAL_STEPS[1]!.dialogue).toBe("農田產糧，徵兵與養兵皆需糧食。請選取農田，按『確認升級』。農田一級，每時辰可產糧六百。")
    expect(TUTORIAL_STEPS[2]!.title).toBe("闢建林場")
    expect(TUTORIAL_STEPS[2]!.dialogue).toBe("林場產木，營建所需多出於此。請選取林場，按『確認升級』。")
    expect(TUTORIAL_STEPS[3]!.title).toBe("開鑿石窟")
    expect(TUTORIAL_STEPS[3]!.dialogue).toBe("石窟產石，為修築城垣與官署所需。請選取石窟，按『確認升級』。")
    expect(TUTORIAL_STEPS[4]!.title).toBe("開採礦山")
    expect(TUTORIAL_STEPS[4]!.dialogue).toBe("礦山產生鐵，為鑄造兵器所需。請選取礦山，按『確認升級』。")
    expect(TUTORIAL_STEPS[5]!.title).toBe("安民收稅")
    expect(TUTORIAL_STEPS[5]!.dialogue).toBe("民居定人口之上限，亦徵刀幣之稅，每四時辰一徵。人口不因徵兵而減；人口每滿一百，刀兵、戟兵、弓兵、盾兵之額各增五十。請選取民居，按『確認升級』。")
    expect(TUTORIAL_STEPS[7]!.title).toBe("開營徵兵")
    expect(TUTORIAL_STEPS[7]!.dialogue).toBe("請入徵兵營。移金鈕向右，所徵刀兵隨之而增；移至盡處，即為補滿。定數之後，按『確認徵召』。若數字轉紅，是刀幣、糧食或木材不足，請將金鈕移回，減其數目。")
    expect(TUTORIAL_STEPS[9]!.title).toBe("點兵入伍")
    expect(TUTORIAL_STEPS[9]!.dialogue).toBe("請入點兵校場，按『一鍵補滿』，所徵刀兵即編入陣中。至此，城中已有守軍。")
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
