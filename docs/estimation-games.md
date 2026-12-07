# Afterimage estimation games

Flight, Dots, Rod, and Angle extend Afterimage's five-round format to motion prediction, quantity recall, proportion placement, and angle construction. The common thread is a visual judgment with one direct response and a reveal that shows the specific miss.

## Research

- Dialed.gg's live catalogue lists Color, Color-Toon, Sound, Tempo, Time, Shape, Pattern, and Cars. Its short prompts, single-purpose controls, and immediate comparison feedback informed Afterimage's format. [Dialed.gg](https://dialed.gg/) · [PC Gamer's walkthrough](https://www.pcgamer.com/games/puzzle/humans-cant-reliably-recall-colours-dialed-gg-is-a-simple-colour-game-that-made-me-realise-i-dont-know-what-pink-looks-like/)
- Projectile occlusion experiments ask people to predict where a moving object will reappear or land. Flight simplifies the scene to a single ball, a flat floor, and a horizontal response. [Filling gaps in visual motion for target capture](https://pmc.ncbi.nlm.nih.gov/articles/PMC4337337/) · [Physical inference of falling objects](https://doi.org/10.1002/hbm.26338)
- Flash-count examples ask for a number after the dots disappear. Numerosity research shows that dot size, density, and spread influence estimates. Dots varies placement and radius and uses brief exposure to emphasize a quick estimate. [Toolipedia's estimation games](https://toolipedia.app/estimation-games) · [The Role of Visual Information in Numerosity Estimation](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0037426)
- Number-line activities map a requested fraction to a location. Rod uses a continuous line with only two endpoints and lets the player place the mark directly. [Zearn number-line lesson](https://webassets.zearn.org/resources/G06M03_Teacher_Lesson_Materials_Z1.pdf) · [Graphical Perception, Cleveland and McGill](https://faculty.washington.edu/aragon/classes/hcde411/w13/readings/cleveland84.pdf)
- Angle construction games give a degree prompt and let the player move a ray. A filled clockwise sweep lets players distinguish a 270° turn from the 90° gap between the same rays. [Examiniser's Draw the Angle](https://examiniser.com/en/games/draw-the-angle)

## Flight · predict the landing

1. **Cue.** A ball launches from either side of a flat runway. The normalized parabolic path has independently seeded launch position, range, height, and direction. It disappears while airborne. The reduced-motion view shows five positions along the visible segment.
2. **Answer.** The empty runway stays in the same place. Tap or drag along it to set the landing mark. Arrow keys adjust a focused mark. The afterimage is a runway-wide glow.
3. **Reveal.** A solid curve marks the visible flight, a dashed curve completes the hidden portion, and two markers show the landing and the player's pick. The error is measured in percentage points of runway width.
4. **Modes.** Easy shows 70% of the flight, hard 58%, brutal 48%. Brutal allows six seconds to answer. Earlier cutoffs remove more evidence about the descending arc.
5. **Scoring.** Internally, a location is an integer from 0 to 1,000. Score is `10 × exp(−(error in percentage points / 13)²)`. A 13-point miss earns 3.68. Every generated landing is on the runway, with margin at both ends.

## Dots · estimate a flashed quantity

1. **Cue.** A seeded field of dots appears all at once. Points come from shuffled cells with jitter and varied radii so all dots remain distinct at phone sizes. Overall dot size loosely compensates for the count.
2. **Answer.** The field disappears completely. The transition briefly leaves a solid glow with no individual dots. Type a whole-number estimate using the keyboard or numeric keypad.
3. **Reveal.** Bring back the same field and compare the actual count, guess, and absolute count difference.
4. **Modes.** Easy shows 8–24 dots for 1.8 seconds, hard 14–42 for 1.1 seconds, and brutal 22–64 for 0.7 seconds. Brutal allows eight seconds to answer.
5. **Scoring.** Score is `10 × exp(−((guess − count) / (count × 0.35))²)`. Relative error gives the same score to a four-dot miss out of 20 and an eight-dot miss out of 40. An empty entry is treated as zero if time runs out.

## Rod · place a requested proportion

1. **Cue.** Show a number such as 22.5% and an unmarked horizontal rod. The left cap is 0% and the right cap is 100%. The prompt stays visible while answering.
2. **Answer.** Tap or drag the mark directly on the rod. The length stays fixed for that round. No measuring ticks or live visual percentage readout appear.
3. **Reveal.** Draw the true cut and the player's mark on the same rod, and show both percentages plus the gap. Split is the complementary task on the shelf. In Split the visual proportion is the cue. In Rod the number is the cue.
4. **Modes.** Easy uses multiples of 5% from 10% to 90% on a full-length rod. Hard uses tenths from 8.0% to 92.0% and varies the rendered rod from 74% to 100% of its maximum. Brutal uses tenths from 4.0% to 96.0%, a 64% to 100% rod, and a six-second answer timer.
5. **Scoring.** Positions are stored in tenths of a percentage point from 0% through 100%. Score is `10 × exp(−(gap in percentage points / 9)²)`. The visual comparison and the score both use relative position, so screen size and rod length do not change the answer.

## Angle · build a clockwise sweep

1. **Cue.** Give a degree target and draw a fixed base ray. Easy starts from the right. Hard and brutal rotate the base to a seeded heading. The degree prompt stays visible while answering.
2. **Answer.** Drag or tap to move the second ray around the joint. A filled sector tracks the clockwise sweep. Arrow keys move the focused control by one degree, Shift plus an arrow moves by ten, and Home and End select the endpoints.
3. **Reveal.** Overlay the correct and picked rays and sectors. Show the requested size, the picked size, and their difference. The sweep compares 270° with the angle the player actually drew, even when another angle shares its ray.
4. **Modes.** Easy uses 15° steps from 30° through 330°. Hard uses whole degrees from 20° to 340°. Brutal uses whole degrees from 10° to 350° and a seven-second answer timer.
5. **Scoring.** Score is `10 × exp(−(difference in degrees / 25)²)`. A 25° miss earns 3.68. Absolute sweep difference preserves the distinction between an empty 0° sweep and a full 360° sweep.

## Integration and verification

- A shared round keeps the normal countdown, Afterimage transition, input, reveal, and result tile. Rod and Angle have short cues before the controls open. Each game has its own accent and glyph.
- Round scores are rounded to two decimal places. A non-exact answer is capped at 9.99 so 10 always means an exact match.
- Each ID joins the home shelf, navigation, scoring guide, and stats. Daily games use hard mode. Challenge links replay the creator's seed and mode. The server regenerates targets and scores validated integer picks.
- Extend both database game constraints in one migration. Existing runs and challenge links keep their IDs and data.
- Verify deterministic targets, scoring boundaries, both directions of flight, readable dots, touch and keyboard controls, a reflex angle, and the four games' solo, daily, and challenge save paths.
