import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "how scoring works",
  description: "how afterimage turns 'close' into a number out of ten.",
};

const SECTIONS: { game: string; accent: string; body: string[]; formula: string }[] = [
  {
    game: "color",
    accent: "#FF5A4E",
    body: [
      "your pick and the original are converted from hue / saturation / brightness into CIELAB, a colour space built to match how eyes perceive difference.",
      "the gap between them is measured with CIEDE2000 (ΔE). around 1 is invisible, 5 is noticeable, 25 is a different colour.",
      "that distance runs through an S-curve so small misses stay generous and big ones fall off fast. landing in the right hue family claws back a little; the wrong family costs a little. both adjustments fade out for greys, where hue barely exists.",
    ],
    formula: "base = 10 / (1 + (ΔE / 25.25)^1.55)\n+ hue-family recovery − wrong-family penalty",
  },
  {
    game: "sound",
    accent: "#2EE6C5",
    body: [
      "pitch distance is measured on the ERB-rate scale, which spaces frequencies the way the inner ear does: equal steps sound like equal steps, from bass to treble.",
      "a sharp peak rewards near-perfect matches; a wide, low shoulder gives partial credit for being in the right register. a semitone costs the same in every mode: harder modes just play shorter tones over a wider range.",
    ],
    formula:
      "d = |ERB(target) − ERB(yours)| / 12.7\nscore = max(10·e^(−650·d²), 4·e^(−60·d²))\n≈ 8.8 a quarter tone off · 6.0 a semitone · 3.3 a whole tone",
  },
  {
    game: "time",
    accent: "#8A7CFF",
    body: [
      "durations are compared as a ratio, so being 0.2 s off a 1 s interval hurts more than 0.2 s off a 5 s one. too long and too short are treated the same.",
    ],
    formula: "error = |ln(yours / target)|\nscore = 10·e^(−k·error²)   k = 12 · 16 · 20",
  },
  {
    game: "shape",
    accent: "#F5C431",
    body: [
      "both shapes are rasterised onto the same grid and compared by overlap (intersection over union), which captures position and size at once.",
      "rotation is checked separately, modulo the shape's symmetry: a square turned 90° is a perfect square, and a circle can't be wrong.",
    ],
    formula: "score = 10 · IoU^0.38 · (1 − ½ · rotation error)",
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
              <span className="h-3 w-3 rounded-full" style={{ background: s.accent }} />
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
