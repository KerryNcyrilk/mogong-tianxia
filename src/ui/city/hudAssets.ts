/**
 * WP-16 HUD 素材登記：一律經 `asset()` 加 BASE_URL 前綴，
 * GitHub Pages 子路徑 `/mogong-tianxia/` 先唔會 404。
 * 檔名／尺寸見 `spec/HUD_ART_ASSETS.md`，實體檔在 `public/art/ui/`。
 */
import { asset } from "../../lib/asset.ts"

const ui = (name: string) => asset(`/art/ui/${name}`)

export const HUD = {
  avatarFrame: ui("hud_avatar_frame.png"),
  leftPanelBg: ui("hud_left_panel_bg.png"),
  bottomBarBg: ui("hud_bottom_bar_bg.png"),
  modalFrame: ui("hud_modal_frame.png"),
  modalHeader: ui("hud_modal_header.png"),
  topRing: ui("hud_top_btn_ring.png"),
  btnPrimary: ui("hud_btn_primary.png"),
  btnDisabled: ui("hud_btn_disabled.png"),
  buildingBadge: ui("hud_building_badge.png"),
  stageBanner: ui("hud_stage_banner.png"),
  status: {
    hammer: ui("status_hammer.webp"),
    lock: ui("status_lock.webp"),
  },
  res: {
    res_pop: ui("hud_res_population.png"),
    res_jade: ui("hud_res_jade.png"),
    res_coin: ui("hud_res_coin.png"),
    res_food: ui("hud_res_food.png"),
    res_wood: ui("hud_res_wood.png"),
    res_iron: ui("hud_res_iron.png"),
    res_stone: ui("hud_res_stone.png"),
  } as Readonly<Record<string, string>>,
  unit: {
    blade: ui("hud_unit_blade.png"),
    halberd: ui("hud_unit_halberd.png"),
    bow: ui("hud_unit_bow.png"),
    shield: ui("hud_unit_shield.png"),
    cavalry: ui("hud_unit_cavalry.png"),
    scholar: ui("hud_unit_scholar.png"),
    beast: ui("hud_unit_beast.png"),
  } as Readonly<Record<string, string>>,
  top: {
    exit: ui("hud_top_exit.png"),
    explore: ui("hud_top_explore.png"),
    intel: ui("hud_top_intel.png"),
    sound: ui("hud_top_sound.png"),
  } as Readonly<Record<string, string>>,
} as const

/** 官府升級木框與金鈕。只服務官府面板，不改其他建築的共用卷宗。 */
export const PANEL = {
  woodFrame: ui("panel_wood_frame_nineslice_512.png"),
  btnWood: ui("panel_btn_wood_small.png"),
  btnGoldChip: ui("panel_btn_gold_chip.png"),
  btnGoldPlaque: ui("panel_btn_gold_plaque.png"),
} as const
