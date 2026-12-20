/**
 * 《墨城初立》主公立繪：直接沿用開局選角畫面（GAME_START_ART）三位君主全身立繪去背，
 * 透過 Vite 靜態 import 載入（不觸碰 public/art/**），確保過場主公外觀與開局選角一致。
 *
 * 對應關係與 GameStartPanel STAGE_LORDS 一致：
 * - g75_01 墨翟：中金甲紅纓君主
 * - g75_02 禽滑釐：右黑甲披風猛將
 * - g75_03 公輸般：左藍衣羽扇謀士
 */
import modiCutout from "./prologue-lords/g75_01.webp"
import qinhualiCutout from "./prologue-lords/g75_02.webp"
import gongshubanCutout from "./prologue-lords/g75_03.webp"

export const PROLOGUE_LORD_ART: Readonly<Record<string, string>> = {
  g75_01: modiCutout,
  g75_02: qinhualiCutout,
  g75_03: gongshubanCutout,
}

/** 依玩家開局所選主公回傳對應立繪；非三巨頭舊存檔依門派回退，與 lordLineFor 一致。 */
export function prologueLordArtFor(avatarId: string, system: string): string {
  const direct = PROLOGUE_LORD_ART[avatarId]
  if (direct) return direct
  return system === "strategist" ? PROLOGUE_LORD_ART.g75_03 : PROLOGUE_LORD_ART.g75_01
}
