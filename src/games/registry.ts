/** Server-safe registry of game logic (no React). */
import type { AnyGameLogic, GameId } from "./types";
import { GAME_IDS } from "./types";
import { colorLogic } from "./color/logic";
import { soundLogic } from "./sound/logic";
import { timeLogic } from "./time/logic";
import { shapeLogic } from "./shape/logic";
import { splitLogic } from "./split/logic";
import { traceLogic } from "./trace/logic";
import { flightLogic } from "./flight/logic";
import { dotsLogic } from "./dots/logic";
import { rodLogic } from "./rod/logic";
import { angleLogic } from "./angle/logic";
import { spotLogic } from "./spot/logic";
import { sizeLogic } from "./size/logic";
import { tempoLogic } from "./tempo/logic";

export const GAME_LOGIC: Record<GameId, AnyGameLogic> = {
  color: colorLogic,
  sound: soundLogic,
  time: timeLogic,
  shape: shapeLogic,
  split: splitLogic,
  trace: traceLogic,
  flight: flightLogic,
  dots: dotsLogic,
  rod: rodLogic,
  angle: angleLogic,
  spot: spotLogic,
  size: sizeLogic,
  tempo: tempoLogic,
};

/** Display order on the home page. */
export const GAME_ORDER: readonly GameId[] = GAME_IDS;

export function getLogic(id: GameId): AnyGameLogic {
  return GAME_LOGIC[id];
}
