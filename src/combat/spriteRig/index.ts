/**
 * WP-61A `src/combat/spriteRig/` 對外出口。
 * 獨立目錄、獨立開關：任何時候刪掉整個目錄，只需移除 BattleCanvas 內數行接入點即可回到舊渲染。
 */
export {
  SPRITE_RIG_KEY,
  SPRITE_RIG_QUERY,
  SPRITE_RIG_DEFAULT,
  parseSpriteRigQuery,
  parseSpriteRigFlag,
  loadSpriteRigFlag,
  saveSpriteRigFlag,
  hydrateSpriteRig,
  getSpriteRigEnabled,
  setSpriteRigEnabled,
  toggleSpriteRig,
  subscribeSpriteRig,
  resetSpriteRigForTest,
} from "./spriteRigFlags.ts"

export {
  ALLY_UNIT_CODES,
  SPRITE_GRID,
  SQUAD_ANIM,
  SQUAD_ANIM_ROWS,
  UNIT_SPRITE_ROOT,
  unitCodeForType,
  unitSpritesheetPaths,
  ensureUnitSpriteSet,
  getUnitSpriteSet,
  getUnitSpriteStatus,
  resetUnitSpriteCacheForTest,
  type AllyUnitCode,
  type AnimSpec,
  type SquadAnimState,
  type UnitSpriteSet,
} from "./unitSpriteManifest.ts"

export { SquadAnimator, frameDurationMs, stateDurationMs, moveFpsFor, DEFAULT_MOVE_MS } from "./squadAnimator.ts"
export { MogongSquadSprite, applyDepthSort, type SquadSpriteOptions } from "./MogongSquadSprite.ts"
