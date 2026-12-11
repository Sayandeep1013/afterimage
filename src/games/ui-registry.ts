"use client";
/** Client-side registry of game UIs. */
import type { AnyGameUI, GameId } from "./types";
import { colorUI } from "./color/ui";
import { soundUI } from "./sound/ui";
import { timeUI } from "./time/ui";
import { shapeUI } from "./shape/ui";
import { splitUI } from "./split/ui";
import { traceUI } from "./trace/ui";
import { flightUI } from "./flight/ui";
import { dotsUI } from "./dots/ui";
import { rodUI } from "./rod/ui";
import { angleUI } from "./angle/ui";
import { spotUI } from "./spot/ui";
import { sizeUI } from "./size/ui";
import { tempoUI } from "./tempo/ui";

export const GAME_UI: Record<GameId, AnyGameUI> = {
  color: colorUI,
  sound: soundUI,
  time: timeUI,
  shape: shapeUI,
  split: splitUI,
  trace: traceUI,
  flight: flightUI,
  dots: dotsUI,
  rod: rodUI,
  angle: angleUI,
  spot: spotUI,
  size: sizeUI,
  tempo: tempoUI,
};
