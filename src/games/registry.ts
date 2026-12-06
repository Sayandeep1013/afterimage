/** Server-safe registry of game logic (no React). */
import type { AnyGameLogic, GameId } from "./types";
import { colorLogic } from "./color/logic";
import { soundLogic } from "./sound/logic";
import { timeLogic } from "./time/logic";
import { shapeLogic } from "./shape/logic";

export const GAME_LOGIC: Record<GameId, AnyGameLogic> = {
  color: colorLogic,
  sound: soundLogic,
  time: timeLogic,
  shape: shapeLogic,
};

/** Display order on the home page. */
export const GAME_ORDER: readonly GameId[] = ["color", "sound", "time", "shape"];

export function getLogic(id: GameId): AnyGameLogic {
  return GAME_LOGIC[id];
}
