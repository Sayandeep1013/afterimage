import type { Metadata } from "next";
import { GAME_LOGIC } from "@/games/registry";
import type { GameId } from "@/games/types";

export const metadata: Metadata = {
  title: "how scoring works",
  description: "how afterimage turns 'close' into a number out of ten.",
};

const SECTIONS: { game: GameId; body: string[]; formula: string }[] = [
  {
    game: "color",
    body: [
      "your pick and the original are converted from hue / saturation / brightness into CIELAB, a colour space built to match how eyes perceive difference.",
      "the gap between them is measured with CIEDE2000 (ΔE). around 1 is invisible, 5 is noticeable, 25 is a different colour.",
      "that distance runs through an S-curve so small misses stay generous and big ones fall off fast. landing in the right hue family claws back a little; the wrong family costs a little. both adjustments fade out for greys, where hue barely exists.",
    ],
    formula: "base = 10 / (1 + (ΔE / 25.25)^1.55)\n+ hue-family recovery − wrong-family penalty",
  },
  {
    game: "sound",
    body: [
      "pitch distance is measured on the ERB-rate scale, which spaces frequencies the way the inner ear does: equal steps sound like equal steps, from bass to treble.",
      "a sharp peak rewards near-perfect matches; a wide, low shoulder gives partial credit for being in the right register. a semitone costs the same in every mode: harder modes just play shorter tones over a wider range.",
    ],
    formula:
      "d = |ERB(target) − ERB(yours)| / 12.7\nscore = max(10·e^(−650·d²), 4·e^(−60·d²))\n≈ 8.8 a quarter tone off · 6.0 a semitone · 3.3 a whole tone",
  },
  {
    game: "time",
    body: [
      "durations are compared as a ratio, so being 0.2 s off a 1 s interval hurts more than 0.2 s off a 5 s one. too long and too short are treated the same.",
    ],
    formula: "error = |ln(yours / target)|\nscore = 10·e^(−k·error²)   k = 12 · 16 · 20",
  },
  {
    game: "shape",
    body: [
      "both shapes are rasterised onto the same grid and compared by overlap (intersection over union), which captures position and size at once.",
      "rotation is checked separately, modulo the shape's symmetry: a square turned 90° is a perfect square, and a circle can't be wrong.",
    ],
    formula: "score = 10 · IoU^0.38 · (1 − ½ · rotation error)",
  },
  {
    game: "split",
    body: [
      "the game measures the gap between the two fills in percentage points. the same miss costs the same in either direction. a miss of 5 points scores 8.41.",
    ],
    formula: "gap = |original fill % − your fill %|\nscore = 10 · e^(−(gap / 12)²)",
  },
  {
    game: "trace",
    body: [
      "a step earns credit when you tap the right cell at that point in the sequence. skipped steps earn zero. getting 4 of 5 steps in the right place scores 8.",
    ],
    formula: "score = 10 · correct steps / total steps",
  },
  {
    game: "flight",
    body: [
      "the gap between the predicted landing and the real one is measured in percentage points of runway width. a 10-point miss scores 3.68 in every mode. harder modes hide more of the flight, not the scoring.",
    ],
    formula: "score = 10 · e^(−(runway gap / 10)²)",
  },
  {
    game: "dots",
    body: [
      "the dot-count error is relative to the number you saw. missing by 4 dots out of 20 costs the same as missing by 8 out of 40.",
    ],
    formula: "score = 10 · e^(−((guess − count) / (0.35 · count))²)",
  },
  {
    game: "rod",
    body: [
      "your cut is measured from the left end as a percentage of the whole rod. the score depends on the difference in percentage points, regardless of how long the rod looks.",
    ],
    formula: "score = 10 · e^(−(percentage-point gap / 9)²)",
  },
  {
    game: "angle",
    body: [
      "the game compares the full anticlockwise sweeps. a 270° target and a 90° pick are 180° apart in sweep size. a 25° miss scores 3.68.",
    ],
    formula: "score = 10 · e^(−(difference in degrees / 25)²)",
  },
];

export default function ScoringPage() {
  return (
    <main className="mx-auto w-full max-w-[760px] px-6 pb-24 md:px-8">
      <h1 className="anim-rise display pt-10 text-[clamp(52px,9vw,88px)]">how scoring works</h1>
      <p className="anim-rise mt-5 text-[17px] leading-[1.45] ink-56" style={{ animationDelay: "60ms" }}>
        every round is scored 0–10 to two decimals, five rounds to a run. the server re-scores every submitted pick
        with the same code your browser used, so the board can&apos;t be fudged.
      </p>
      <div className="mt-14 flex flex-col gap-14">
        {SECTIONS.map((s, i) => (
          <section key={s.game} className="anim-rise" style={{ animationDelay: `${120 + i * 60}ms` }}>
            <h2 className="flex items-center gap-3 text-[28px] tracking-[-0.045em]">
              <span className="h-3 w-3 rounded-full" style={{ background: GAME_LOGIC[s.game].accent }} />
              {s.game}
            </h2>
            <div className="mt-4 flex flex-col gap-3">
              {s.body.map((p) => (
                <p key={p} className="text-[16px] leading-[1.5] ink-72">
                  {p}
                </p>
              ))}
            </div>
            <pre className="num mt-5 overflow-x-auto rounded-[16px] bg-panel p-5 text-[13px] leading-[1.7] ink-90 whitespace-pre-wrap">
              {s.formula}
            </pre>
          </section>
        ))}
      </div>
    </main>
  );
}
