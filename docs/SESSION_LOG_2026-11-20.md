# Session log 2026-11-20

## Workout 2026-11-20 19:58 (v61, TCX)

12.5 min, average 118, peak 139, 97 kcal. Minute by minute: 88, 106, 111, 118, 125, 122, 127, 123, 120, 128, 126, 119, 116.
Time in bands: under 100 = 60 s, 100-109 = 66 s, 110-114 = 79 s, 115-125 = 366 s (49%), over 125 = 177 s (24%).
The climb from 73 to 118 took about 3 minutes, then the rate stayed between 116 and 133 with one push to 139 at minute 9.

Gio's feedback after it:
- The new moves he designed (the kettlebell "hammer upwards" and the others) weren't in the game. Right: they were
  only proposals. v62 builds the hammer swing; the one-sided tree chop and arm jacks x5 are still to do.
- The move picker was "very blurry and goes left and right".
- Punches: "let's not make the balls random. Let's give it actual 1, 2, 3, 4, 5, 6 ... and some foot shifting ...
  so your jab is left hand or right hand depending on it, and go straight for the ones that need to be straight".

## v62

### Boxing numbers (js/core.js NUMBER_COMBOS, numberSteps, pickNumberCombo, STANCE; game.js spawnCombo / updateStance)
- Every punch the game picks (a jab or a hook/uppercut pick) is now a called combination, never a random orb:
  1 jab, 2 cross, 3 lead hook, 4 rear hook, 5 lead uppercut, 6 rear uppercut. Odd = lead hand, even = rear hand.
- Each orb wears its number (a sprite above it, tinted by hand). The call-out shows the combo, e.g. "1 - 2 - 3".
- 14 combos from 1-2 / 1-1-2 (warm-up) up to 1-2-3-4-5-6 (75%+ intensity). Picks lean toward the combos that just
  unlocked and never repeat the last one. Hooks/uppercuts switched off (or Touch mode) = straights only.
- Straights come down the middle: the jab 10 cm to the lead side, the cross 5 cm to the rear side. Hooks stay wide
  (28 cm), uppercuts low and 12 cm out.
- Stance: orthodox (left foot forward, left hand leads) to start. 90 s into training, then every 75 s, the coach
  calls "SWITCH STANCE! RIGHT foot forward - your 1 is now the RIGHT hand" and the numbers flip hands. It waits
  for bursts, stations and combos to finish, and the next combo waits 2.5 s so you can settle.
  Safety: a stance switch is swapping your feet front-to-back where you stand. No sideways step, so it keeps the
  stay-centred rule. Footprints on the floor at your feet show the stance (the lead foot is lit and pulses on a switch).
- Board: Diag -> Test 4 -> Stance switches stance now; Test -> Combo sends a numbered combo.
- Logged events: `numbers` (combo, stance) and `stance`.

### Hammer swing (Gio's kettlebell idea; station 'kettle')
- A sledgehammer stands low in front of you (about knee height, never under 42 cm off the floor) and a heavy bag
  hangs out front with its top lit at chest height.
- Rep (core.js kettleSwing): hinge (head 10 cm+ down) with both hands together low (92 cm+ below eye height) grabs
  it, then within 1.4 s hands up to chest height, 22 cm+ out in front, standing tall again = a swing. If the hands
  rose at 1.1 m/s or faster at some point it's a SMASH; slower still counts, with "Snap your hips - swing it faster!".
- 5 reps in 10 s. The hammer rides in your hands and tips forward as it rises; a smash jolts the bag; after the
  last one the bag drops away. The ghost coach shows the hinge -> snap.
- In the mix from 30% intensity (heaviest in THE BURN act), a spotlight candidate, a picker card with a preview,
  a board toggle (Body -> Swing) and a test button (Diag -> Test 4 -> Hammer swing). Logged `kettle` events carry
  fast and peakVy, so the speed threshold can be tuned from a real run.

### Move picker fixes
- It no longer follows your head: it's anchored where it opened, 1.3 m in front, and moves again only if you
  recentre or your standing height changes by 15 cm+. Before, it was re-placed from your head every frame (it swam
  as you moved) and could jump sideways when recentring landed just after it opened.
- Sharper: the grid canvas is drawn at 2x (2680x1920) and the preview at 1.5x, with the maximum anisotropic
  filtering, and it sits closer (1.3 m instead of 1.5 m).
- 7 columns now, for 19 cards (the new Hammer swing card). The punching card is now "Boxing numbers".

### Checks
- All 9 suites pass (core has 19 new v62 checks; movepicker expects 19 cards). The old "stuck below zone" check's
  learned-gains table needed a value for the new move.
- Emulator: combos come out right for both stances (orthodox 1-6-3-2 = left jab, right uppercut, left hook, right
  cross; southpaw 1-2-3-4 = right jab, left cross, right hook, left hook), every punch orb is numbered and none is
  random. The stance switched at 90 s and back 75 s later. The hammer swing station arrives and times out cleanly
  (the emulator can't swing). The picker anchors, the Hammer swing preview draws, no new console errors.
- Not checked: anything in the headset. The swing thresholds (hand height, hinge, speed) are first guesses.

## Still open
- Gio's one-sided tree chop with tilted cuts, and arm jacks x5 replacing the tiptoe reach.
- Three-pace blocks (Base / Push / All out / Recover) and beat sync: waiting on a go-ahead.
- Knee lab file from the headset.

## v63 (2026-11-22, built on Gio's "keep moving with your recommendations")

v62 was pushed and live on Nov 20. v63 builds the two remaining moves from Gio's designs and the pace blocks.
It is committed locally only, not pushed yet.

### Pace blocks (core.js PACES / PACE_LAYOUTS / paceBlocks / paceOffset / paceStatus; game.js updatePace)
- Training runs in timed blocks instead of one zone. With a target of 120: BASE 115-125, PUSH 125-135 (+10),
  ALL OUT 133 and up (+18; the safety brake still applies), RECOVER under 113 (-12).
- Each workout shape is a block layout (15 min; other lengths scale; under 8 min it's one Base block):
  - Steady: Base 3:00, Push 1:30, Base 3:00, Push 1:30, Base 2:30, Push 1:00, Base 2:30.
  - Waves: Base and Push in turns, with one Recover.
  - Build: the layout from the proposal, climbing to two 45 s All outs:
    Base 3:00, Push 2:00, Base 2:00, Push 1:30, ALL OUT 0:45, Recover 1:15, Base 2:00, Push 1:00, ALL OUT 0:45, Base 0:45.
- 30 s before a block: a call-out ("PUSH IN 30 s - pick it up now"). The target and the move mix change then, eased over
  20 s, because heart rate lags effort. At the start: a voice line ("PUSH for 2 minutes - heart rate 125-135").
- Moves follow the pace: Base uses the Groove mix, Push the Burn mix (big moves), All out the Fight mix. Each All out
  starts with the wall-ball round, then the ropes circuit.
- On pace: All out counts anything above its band, Recover anything below. From 30 s before a change to 30 s after it,
  anywhere between the old band and the new one counts.
- The scoreboard reads e.g. "PUSH: ON PACE". The end board adds "On pace: base 6:10 · push 2:40 · all out 1:05 · recover 0:50".
- While blocks are on, automatic charges are off (the blocks plan the all-outs), and the old wave/build call-outs are off.
- On by default. Turn it off with the Blocks button (board: Workout shape row) or the page checkbox (Workout plan).

### One-sided tree chop (station 'chop'; core.js treeCut / pickTilt / TREE_TILTS / TREE_SIDE)
- The tree stands 30 cm out on one side. You wind up on the other side at the lit spot and chop into the tilted cut
  mark on the trunk. 5 cuts, then the tree slides over and you do 5 from the other side (10 per station, 16 s).
- Every cut has a tilt: HIGH TO LOW (over the shoulder down to the hip), STRAIGHT ACROSS (chest height), or
  LOW TO HIGH (from 40% intensity). The same tilt never comes three times running.
- A swing at the cut's angle is a CLEAN CUT (+10). The wrong angle still counts, with "Follow the cut - high to low!".
- Logged `cut` events carry tilt, clean and slope, for tuning.
- I first put the tree on the wind-up side, 16 cm out. In the emulator it hid the scoreboard, so it moved to the side you chop toward.

### Arm jacks (replace the tiptoe reach; the station keeps the key 'tiptoe' so saved settings carry over)
- Two stars up and out (34 cm to each side), set from how high you've been seen to reach, so they're reachable
  without going up on your toes.
- Both fists down by your sides, then both up to the stars = a jack. 5 on a beat that quickens with intensity
  (1.6 s to 1.15 s). ON THE BEAT pays 1.5x; up on your toes at the top earns +5 bonus points.
- New ghost-coach pose, preview figure and picker card ("Arm jacks"). The board buttons now say Jacks.

### Checks
- All 9 suites pass; core has 36 new v63 checks (block layouts, offsets, statuses and grace; the controller visiting all four
  paces and counting on-pace time per pace; clean, rough and late cuts for each tilt, mirrored; jacks: down, up, toes, one arm).
- Emulator: blocks change on schedule with the 30 s heads-up. The chop and jack stations spawn at the right spots; the cut mark
  tilts with the arrow. An 8-minute workout ran to the end board with the On-pace line. No errors apart from PeerJS.
- Not checked: anything in the headset. The emulator can't move hands, so cuts and jacks are tested only in Node. The pace
  offsets (+10 / +18 / -12) are the proposal's numbers, untried on a real heart.

## v64 (2026-12-10): punches centred and quicker

Gio: "make the standard punches closer to the center of the person rather than too high or low" and
"the base of these hits might be too slow".

- **One punch line.** `punchCentre(standing)` = 21.5% of standing eye height below the eyes (about
  35 cm at 1.65 m), scaled to the player. Jabs/crosses sit 2 cm either side of it, hooks on it,
  uppercuts 5 cm under. Plain orbs use a vertical spread of 0.06-0.08 m (was 0.1-0.42, skewed low:
  face to belly). Emulator: jabs 32/36 cm, hooks 34 cm, uppercuts 39 cm below the eyes.
- **Pace.** UNM lab study (trained boxers, straight punches at 60-120 a minute): heart rate and
  oxygen use climb with punch rate. Before v64 fast music doubled the combo gap, so the hardest
  minutes threw the fewest punches (model: 68/min easy, 92 mid, 62 at full intensity). Now
  `comboGap(tempo, intensity)` aims for 0.6 s easy -> 0.36 s hard, snapped to the beat / half beat /
  two beats when within 30%, never under 0.34 s; `comboPad` trims dead time between combos
  0.5 -> 0.3 s; EASY spawnInterval 2.2 -> 1.9 s. Model: 69 / 77 / 91 / 102 / 110 punches a minute
  from easy to full (punch-only; other moves dilute it).
- Cache tags `?v64`.

## v65 (2026-12-10): idea round with Gemini + Morty, first builds

Asked Gemini (chat "VR Fitness Mechanics for Heart Rate") for 6 ideas ranked by (fun + HR) per build
hour, and Morty (Muse) for a v64 smoke run + his top 3 gaps. Built:
- **Punch rate on the end board** (`punchStats`): score cell shows punches a minute; the bottom line
  shows total punches and the best rolling minute (and the heavy chain, if one lit).
- **Pace skies** (Gemini #2): each pace has a sky + glow colour (`PACES[k].sky/glow`); the world fades
  to the next block's look `PACE_SKY_LEAD` = 15 s before it starts (halfway through the heads-up);
  the lane rails glow the pace colour.
- **Heavy chain** (Gemini #1, our power tiers already existed): 5 heavy punches in a row light both
  fists gold, x1.25 per punch until a solid/tap hit or a miss (`heavyChain`).
- **Core twist** station (Gemini #4, key `twist`): hold the core in both hands at belly height, carry
  it to the lit gate 30 cm out, the other gate lights; half squat = LOW TWIST (+5). 8 per station on
  a beat (1.25 -> 0.85 s). Feet planted. Board button Body > Twist, Test 4 > Twist, picker card.
- **Morty fixes**: number tags show the punch name under the digit (JAB / CROSS / HOOK / UPPER) and
  the call-out lists them; hammer-swing station label is named; a new score pop hurries older ones
  out (they stacked 2-3 deep over the BPM).
Skipped: Gemini's zone ghost (exists since v58), bob-and-weave bar (side-to-side head travel),
pose gates (pose walls exist). Morty's coach voice and boss already exist.
- **Pace music** (`paceMusic`): in the "By workout" music style the synth set follows the pace look
  (Push = furnace, All out = storm, Recover = harbour, Base = the day's set, or night if that set
  is already a pace's). Changes land on the next bar, 15 s ahead of the block, with the sky.
- **Spoken pace heads-up**: the coach voice says "push in thirty seconds. Pick it up now." etc.
- **Recover breathing**: the first 40 s of a Recover block run the reactor's 4-in / 6-out breathing
  with slow arm sweeps ("BREATHE IN - sweep both arms up slowly").
- **Test 5 > Next pace block** (and `pz.test('pace')`): jumps to 32 s before the next pace change,
  so blocks can be checked without a 15-minute run (Morty's v64 note). Board grew to 2250 px.
Checks: 9 suites pass; emulator jump to Push turned the rails orange; 8.5 min smoke run finished
with no console errors and summary punches 130 / 19 a minute / best minute 39 (auto-player).

## v66 (2026-12-10)

- **Low orbs raised** (Gio: "some balls still low to the ground"): squat punches, squat-then-punch
  and low hammer pads all used standing - 0.85..0.95 (0.65-0.8 m for 1.6 m eyes, about knee
  height). New `lowPunchY`: standing - 0.75 + up to 0.1, never under 0.72 m (emulator: 0.89 m).
  Still a clear half squat. The hammer-swing grab stays low on purpose (hip hinge; the swing
  detector needs it).
- **Power orbs explained** (Gio: "make the hard hit balls easier to understand"): a big
  "PUNCH HARD!" tag floats over every spiky orb (readable from ~5 m), and the first one of a
  workout is called out on the board and by the coach voice ("Spiky orb. Punch it hard, all the
  way through."). The weak-hit message was already "Power orb - full punch from the shoulder!".
- **Best punch minute is a personal best** (`updateBests` key `bestPpm`); end board shows
  "(NEW BEST!)" or your best. Saved bests from before v65 just set the bar on the next workout.
- **Arm-jack arrows hide after 2 reps** (Morty: they covered the scoreboard on desktop).
Checks: 9 suites pass, emulator shows the tag and low orbs at 0.89 m, no console errors.

## v67 (2026-12-10)

- **First-time lessons for special orbs** (follow-up to Gio's "easier to understand what to do"):
  hammer pads, squat-then-punch pairs, hooks and uppercuts now get a board line + coach voice the
  first 2 times ever (same `teach()` memory as guard / rope / slam, keys `lesson.<kind>`), at most
  one lesson per 6 s; combo orbs skipped (their tags name the punch). Lone squat orbs already
  arrive as pairs (v56), so they are taught through the pair lesson.
Checks: 9 suites pass; emulator with a cleared memory taught hammer, hook and pair; no errors.

## v68 (2026-12-10): a livelier background

Gio: "do you want to make the background more fun?" New `js/ambience.js`, same rules as worlds.js
(dim + additive so orbs stay brightest, one draw call, nothing within 12 degrees of dead ahead):
- **World particles**: drifting blue motes (Grid), blinking fireflies (Harbour), rising embers
  (Reactor Yard), snowfall (Snowfield), floating sky lanterns (Dojo). They pulse on the music's beat
  and glow 50% brighter in your zone. Switch with the day's world.
- **Fireworks**: bursts 36-44 m out, 20-48 degrees off to the sides, about 11-17 m up. On zone-streak
  milestones (more for longer streaks), each new pace block (in the pace's colour, 3 for All out),
  the Guardian down (6) and the finish (5).
- Test hooks: `pz.world('snow')`, `pz.cheer(4)`.
Checks: 9 suites pass, emulator shows snow / lanterns / fireflies / fireworks, no console errors.
Headset frame rate not measured yet (the particle update is ~480 points of CPU work a frame).

## v69 (2026-12-11): fits shorter players, more variety

From Gio's wife's first session: "a little unoptimized for shorter people" and "more randomness -
skiing and squats-to-punch-ups weren't coming often; the tree came up like 6 times".
- **Body scale** (`bodyScale` = eye height / 1.6 m, clamped 0.8-1.15): every fixed height gap
  and side reach (ropes, two-hand rope, low orbs, hammer pads, walls, stations' targets and their
  detection, orb side spread) is multiplied by it, in core.js and game.js. 1.6 m is unchanged;
  1.45 m eyes get 0.9x (emulator `?eye=1.45`: twist gates 33.5 cm out not 37, jack stars 31 not 34,
  squat orb 0.85 m). Chop and hammer-swing detection get body-normalised hand positions.
- **Height from the first reading**: standing height used to start at 1.6 m and sink 1 cm/s, so a
  shorter player's first ~15 s of targets were placed for someone taller. Now it starts from the
  first real head reading (and re-measures when the headset session starts).
- **Variety** (`varietyFactor`): the last move is cut to 10% (big moves 5%), the two before to
  35% / 65%; big moves fade 0.55x per repeat in a workout, small 0.9x; moves not yet seen get
  1.6x. Plain punches exempt. Simulated 45-pick workouts on a tree day with a tree spotlight:
  trees 5.7 avg (worst 12) -> 2.9 (worst 5); distinct moves 17 -> 21; no same-move runs over 2.
  Also more squat-then-punch (base 0.45 -> 0.7) and skiing (0.1 -> 0.26, from intensity 0.4).
Checks: 9 suites pass (old height tests updated to the scaled rule), emulator at 1.45 m clean.

## v70 (2026-12-11) - more music
- Gio: "we need more music options". Four new synth styles in js/audio.js, built to the same rules as the first four (in-key, no clashes, energy no higher than Night): Neon (F minor synthwave), Sunrise (G major bright house), Jungle (C minor broken beats), Lagoon (A major, calm and airy).
- Options board: new "Synth style" row - tap to step Night > Harbour > Furnace > Storm > Neon > Sunrise > Jungle > Lagoon > Shuffle. Tapping it switches Music style to Synth and plays the style at the next bar. Shuffle picks a new style each workout. Saved in settings.synthSet.
- pz.option(id) test hook presses a board button. Checked: all 9 choices play, no console errors; all 9 test suites pass (audio test now covers 8 sets).

## v71 (2026-12-11) - easier heart-rate connection
- Research (3 subagents): Quest Browser has no working Web Bluetooth, a packaged PWA inherits that, and Quest Settings pairing exposes nothing to apps (Move is gone). So a web game needs a phone bridge or a cloud relay; only a native Quest app can read a strap directly. Most watches/straps broadcast standard BLE heart rate (Charge 6 only during an exercise); Apple Watch and Galaxy Watch need an extra app.
- Pulsoid input (js/pulsoid.js): sign in once on the game's 2D panel (OAuth implicit grant) or paste a personal token; the headset then reads Pulsoid's real-time WebSocket directly, reconnects with backoff, and asks to sign in again after repeated refusals. Pulsoid readings win over the phone bridge while live. Pulsoid's device-code login sends no CORS headers, so a static page can't use it.
  - Needs a Pulsoid API client (pulsoid.net/ui/api-clients) with redirect URI https://cremdelacrimi.github.io/pulsezone/ ; its client id goes in PULSOID_CLIENT_ID (or ?pulsoid_client=ID once). Until then "Sign in" is disabled and the paste-token path works.
- Bridge page: works for any watch or strap (not just Charge 6), shows how to turn on sharing per brand (Charge 6: start an exercise first), Android Chrome noted, Apple Watch tip, add-to-home-screen manifest. Pairing code, monitor, wake lock and auto-reconnect were already remembered.
- test/pulsoid.test.mjs (16 checks). All 10 suites pass.

## v72 (2026-12-11)
- Pulsoid API client "PulseZone VR" registered on the user's Pulsoid account (redirect URIs /pulsezone/ and /pulsezone/index.html); its public client id is built in, so "Sign in with Pulsoid" works.

## v73 (2026-12-11)
- Found on the live sign-in: Pulsoid requires the player to have a BRO plan to authorize any third-party app (consent page: "BRO plan is required for this action"). The Pulsoid card now says so. Sign-in redirect and client id verified working up to that screen.

## v74 (2026-12-11): Morty's top 3 from the v69/v70 playtest
- Scoreboard on top: the HUD ignores depth and draws last (renderOrder 1000), so no trunk, bag, bar, shard or popup can cover the heart rate or score. Coach captions moved to the coach's feet.
- Coach figures act out the moves: captions start when their motion starts (no more "ARMS DOWN" over raised arms); hinge and knee moves are shown side-on; the core twist turns the shoulders and sits deeper; the sled coach tucks deep; the coach's hands are in your hand colours; a little bigger and nearer. The lit core-twist gate is now gold and bigger.
- Pace blocks have a look and a sound: the block's sky wins over the world's; particles tint to the block colour and speed up (All out 2.8x) or slow down (Recover 0.45x); Recover drops kick, clap and hats (pad, bass, heartbeat only), Push and All out run the busy hats.
- Variety: move families (walls, ropes, stations, bursts, squats, hammer) - 2 of the last 5 picks from one family holds the rest of it back (x0.15). Coach phrases: 8 new lines (Zira clips), and none of the last two variants repeats.

## v75 (2026-12-11): Morty's v74 re-check top 3
- All four pace blocks in every shape: Steady and Waves now include one All out and a Recover, so an 8-minute workout reaches them. Diag Test 5 gets "All out" and "Recover" buttons (pz.test('pace-allout' | 'pace-recover')).
- Pace skies readable: Base is the world's own sky; Push amber, All out deep red, Recover violet, about twice as bright as before; the in-zone warm tint no longer washes a pace sky out.
- Coach legs: the wall-ball coach is side-on with a deep squat held longer; the knee-drive coach holds the knee-up pose for 40% of each rep; the tree-chop coach stands beside the trunk, not behind it.
- Every station box starts with its name (KNEE DRIVE / WALL BALL / TREE CHOP / ARM JACKS / CORE TWIST / HAMMER SWING); arm jacks says "FROM YOUR SIDES UP TO THE STARS" instead of "ARMS DOWN". Test button renamed "Arm jacks".
