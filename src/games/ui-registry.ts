"use client";
/** Client-side registry of game UIs. */
import type { AnyGameUI, GameId } from "./types";
import { colorUI } from "./color/ui";
import { soundUI } from "./sound/ui";
import { timeUI } from "./time/ui";
import { shapeUI } from "./shape/ui";

export const GAME_UI: Record<GameId, AnyGameUI> = {
  color: colorUI,
  sound: soundUI,
  time: timeUI,
  shape: shapeUI,
};
