// Closed-loop workout simulations + Bluetooth parser checks for js/core.js.
// Run:  node test/core.test.mjs     (exit code 0 = all passed)
import {
  SimulatedHeart, SimulatedPlayer, RemoteHeartSource, ZoneController, Phase, Zone,
  evaluateDifficulty, parseHeartRateMeasurement, wallPolygon, wallHitsHead, pickWallType, planOrb, swingMatches, heatLook,
  ACTIVITY_KEYS, chooseActivity, wallTypeFor, ChallengeBoost, boostDifficulty, HeartRateAttribution, musicTempo, mulberry32,
  wallDepth, tracePath, traceSeconds, tracePoints, heartTrend, streakMilestone, summarizeWorkout, updateBests, fistSlams, slamTogether, SLAM_GAP, SHIFT, shiftWanted, shiftOffsetAt, availableCombos, comboGap, comboPad, punchY, punchCentre, HARD, punchStats, heavyChain, HEAVY_CHAIN, paceLookAt, PACE_SKY_LEAD, coreTwist, twistBeat, TWIST, STATIONS as ST65, paceMusic, lowPunchY, LOW_PUNCH, bodyScale, varietyFactor, MOVE_FAMILY, FAMILY_HOLD, chooseActivity as choose69, ACTIVITIES as ACTS69, comboChance, comboPlan, COMBOS, profileOffset, songTone, breathAt, spotlightDue, pickSpotlight, sensorLooksFlat, breakdownDue, barrageShape, barragePlan, bombHits, heavyPoints, sledTucked, sweepPath, sweepSeconds, SWEEP_HALF_GAP, onRope, TRACE_RADIUS, LOW_WALLS, wallTypeFor as wallFor, minPunchTravel, powerPunchSpeed, punchPower, bagPoints, lanePlan, laneFree,
  GUARD_ZONES, GUARD_SEQ_GAP, guardZonesFor, guardCovers, kcalPerMinute,
  ropeTier, ROPE_TIER_MULT, ROPE_PUMP_SPEED, ROPE_HARD, ROPE_MAX,
  STATIONS, STATION_STOP, chopSwing, TREE_CHOP, SLALOM, slalomCount, barrageVolleys, BOMB_VOLLEY, kneeGrab, kneePulled, pressLoaded, pressDone, chopGrab, chopDone, tiptoeReached, tiptoeHeight,
  stationHold, wallBallBeat, wallBallGoal, WALLBALL, ACTS, actPlan, actAt, actWeights, weekStart, weekSummary, weekDots, CHARGE, chargeWanted, predictPeak, coastOver, landingVerdict,
} from '../js/core.js';
import { readFileSync } from 'node:fs';
import { chargeStep, simulateChargeCoast } from './hr-sim.mjs';

const DT = 0.05;
let failures = 0;
const check = (ok, what) => {
  console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${what}`);
  if (!ok) failures++;
};
const pct = (x) => `${Math.round(x * 100)}%`;
const seedOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 17);

function run(name, target, compliance, { ceiling = 165, complianceAt, forcedAt, lostAt } = {}) {
  const heart = new SimulatedHeart({ seed: seedOf(name) });
  const player = new SimulatedPlayer();
  player.compliance = compliance;
  const ctrl = new ZoneController({ targetBpm: target, safetyCeilingBpm: ceiling });
  const r = { maxBpm: 0, maxJump: 0, brakeSeconds: 0, minWhileBraking: 1, noSignalSeconds: 0 };
  let settled = 0, inZone = 0, iSum = 0, iN = 0, prev = ctrl.intensity, t = 0;

  console.log(`\n== ${name}`);
  while (ctrl.phase !== Phase.Finished && t < 3600) {
    if (complianceAt) player.compliance = complianceAt(t);
    const w = player.tick(ctrl.intensity, DT);
    const forced = forcedAt ? forcedAt(t) : null;
    heart.workload = forced ?? w;
    heart.signalLost = lostAt ? lostAt(t) : false;
    heart.tick(DT);
    ctrl.tick(heart, DT);
    t += DT;

    if (heart.hasReading) r.maxBpm = Math.max(r.maxBpm, heart.currentBpm);
    if (ctrl.phase !== Phase.Finished) r.maxJump = Math.max(r.maxJump, Math.abs(ctrl.intensity - prev) / DT);
    prev = ctrl.intensity;
    if (ctrl.status === Zone.SafetyBrake) {
      r.brakeSeconds += DT;
      if (r.brakeSeconds > 20) r.minWhileBraking = Math.min(r.minWhileBraking, ctrl.intensity);
    }
    if (ctrl.status === Zone.NoSignal && t > 5) r.noSignalSeconds += DT;
    if (ctrl.phase === Phase.Training) {
      iSum += ctrl.intensity; iN++;
      const excluded = forced != null || heart.signalLost || ctrl.status === Zone.NoSignal;
      if (ctrl.phaseElapsedSeconds > 180 && !excluded) {
        settled += DT;
        if (ctrl.status === Zone.InZone) inZone += DT;
      }
    }
  }
  r.inZone = settled > 0 ? inZone / settled : 0;
  r.meanIntensity = iN ? iSum / iN : 0;
  r.finalIntensity = ctrl.intensity;
  r.endPhase = ctrl.phase;
  console.log(`  in-zone ${pct(r.inZone)} | max bpm ${r.maxBpm} | mean training intensity ${r.meanIntensity.toFixed(2)}`);
  return r;
}

const normal = run('Keeps up with the game, target 120', 120, 1.0);
check(normal.inZone >= 0.8, `in zone >= 80% (got ${pct(normal.inZone)})`);
check(normal.maxBpm < 135, `no big overshoot (max ${normal.maxBpm})`);
check(normal.maxJump <= 0.0201, `intensity never lurches (max ${normal.maxJump.toFixed(3)}/s)`);
check(normal.endPhase === Phase.Finished, 'session reaches Finished');
check(normal.finalIntensity < 0.1, 'cool-down ends easy');

const lazy = run('Lazy player (70% effort), target 120', 120, 0.7);
check(lazy.inZone >= 0.75, `lazy player reaches zone (got ${pct(lazy.inZone)})`);
check(lazy.meanIntensity > normal.meanIntensity, 'game pushes a lazy player harder');

const eager = run('Overdoes it (130% effort), target 120', 120, 1.3);
check(eager.inZone >= 0.75, `eager player held in zone (got ${pct(eager.inZone)})`);
check(eager.meanIntensity < normal.meanIntensity, 'game eases off for an eager player');

const hard = run('Keeps up, target 150', 150, 1.0);
check(hard.inZone >= 0.75, `high target reachable (got ${pct(hard.inZone)})`);

const tires = run('Player tires halfway', 125, 1.0, { complianceAt: (t) => (t < 600 ? 1 : 0.75) });
check(tires.inZone >= 0.7, `adapts when player tires (got ${pct(tires.inZone)})`);

const brake = run('Safety brake, ceiling 140', 120, 1.0, { ceiling: 140, forcedAt: (t) => (t > 300 && t < 420 ? 1 : null) });
check(brake.brakeSeconds > 0, `safety brake engaged (${brake.brakeSeconds.toFixed(0)}s)`);
check(brake.minWhileBraking <= 0.06, `brake drops game to minimum (${brake.minWhileBraking.toFixed(2)})`);

const drop = run('Signal lost for 45 s', 120, 1.0, { lostAt: (t) => t > 500 && t < 545 });
check(drop.noSignalSeconds > 30, `no-signal detected (${drop.noSignalSeconds.toFixed(0)}s)`);
check(drop.inZone >= 0.7, `recovers after dropout (got ${pct(drop.inZone)})`);

console.log('\n== Bluetooth packets (0x2A37) and phone bridge source');
let m = parseHeartRateMeasurement([0x00, 72]);
check(m && m.bpm === 72 && m.hasSkinContact, 'uint8 BPM');
m = parseHeartRateMeasurement([0x01, 0x2c, 0x01]);
check(m && m.bpm === 300, 'uint16 BPM little-endian');
check(!parseHeartRateMeasurement([0x04, 80]).hasSkinContact, 'contact supported, not detected');
check(parseHeartRateMeasurement([0x06, 80]).hasSkinContact, 'contact detected');
m = parseHeartRateMeasurement([0x18, 120, 0x10, 0x00, 0x00, 0x04, 0x00, 0x02]);
check(m && m.energyKj === 16 && m.rrIntervalsSeconds.length === 2 && Math.abs(m.rrIntervalsSeconds[1] - 0.5) < 1e-6, 'energy + RR intervals');
check(parseHeartRateMeasurement(new DataView(new Uint8Array([0x00, 99]).buffer)).bpm === 99, 'DataView input (as Web Bluetooth delivers)');
check(parseHeartRateMeasurement([0x01, 0x50]) === null, 'truncated uint16 rejected');
check(parseHeartRateMeasurement([0x00]) === null, 'too short rejected');

const remote = new RemoteHeartSource();
check(!remote.hasReading, 'no reading before first message');
remote.push(101); remote.tick(0.5);
check(remote.hasReading && remote.currentBpm === 101 && Math.abs(remote.secondsSinceLastReading - 0.5) < 1e-9, 'remote source reports BPM and age');
check(!remote.push(12) && !remote.push(250) && !remote.push(NaN) && remote.currentBpm === 101, 'implausible values rejected');
const ctrl = new ZoneController({ warmUpSeconds: 1, targetBpm: 120 });
for (let i = 0; i < 200; i++) { if (i % 20 === 0) remote.push(120); remote.tick(DT); ctrl.tick(remote, DT); }
check(ctrl.status === Zone.InZone, `controller accepts bridged readings (${ctrl.status})`);
for (let i = 0; i < 400; i++) { remote.tick(DT); ctrl.tick(remote, DT); }
check(ctrl.status === Zone.NoSignal, 'controller notices when the bridge goes quiet');

const { codeFromInput } = await import('../js/link.js?v4');
check(codeFromInput('fkgs5g') === 'FKGS5G', 'bare code, lowercase');
check(codeFromInput(' FK GS-5G ') === 'FKGS5G', 'code with spaces/dashes');
check(codeFromInput('https://cremdelacrimi.github.io/pulsezone/bridge.html?code=FKGS5G') === 'FKGS5G', 'whole bridge link pasted');
check(codeFromInput('https://cremdelacrimi.github.io/pulsezone/') === '', 'link without a code -> empty');

const easy = evaluateDifficulty(0), max = evaluateDifficulty(1);
check(easy.spawnInterval > max.spawnInterval && easy.orbSpeed < max.orbSpeed, 'difficulty monotonic at the ends');
check(evaluateDifficulty(0.2).obstacleChance === 0, 'no walls at low intensity');

console.log('\n== Walls, hands and swing directions');
const standing = 1.7;
const inWall = (type, x, y) => wallHitsHead(wallPolygon(type, standing), x, y);
check(inWall('duck', 0, standing) && !inWall('duck', 0, standing - 0.35), 'duck: standing hits, ducking 35 cm clears');
check(inWall('pillar', 0, standing) && !inWall('pillar', -0.35, standing) && !inWall('pillar', 0.35, standing), 'pillar: centre hits, either side clears');
check(inWall('dodgeLeft', 0, standing) && !inWall('dodgeLeft', -0.3, standing) && inWall('dodgeLeft', 0.3, standing), 'dodge left: only left is open');
check(inWall('dodgeRight', 0, standing) && !inWall('dodgeRight', 0.3, standing), 'dodge right: only right is open');
check(inWall('squatLeft', -0.3, standing) && inWall('squatLeft', 0.3, standing - 0.5) && !inWall('squatLeft', -0.3, standing - 0.5),
  'squat left: must be low AND left');
check(!inWall('squatRight', 0.3, standing - 0.5) && inWall('squatRight', -0.3, standing - 0.5), 'squat right: low and right');
check(pickWallType(0.2) === null && pickWallType(0.31, () => 0.99) === 'duck', 'only ducking unlocked at first');
const seen = new Set();
for (let i = 0; i < 200; i++) seen.add(pickWallType(0.9));
check(seen.size === 6, `all six wall types appear at high intensity (${[...seen].join(', ')})`);
const dLow = evaluateDifficulty(0.2), dHigh = evaluateDifficulty(1);
check(planOrb(-0.3, dLow).hand === 'left' && planOrb(0.3, dLow).hand === 'right' && planOrb(0.3, dLow).swing === null,
  'low intensity: side decides the hand, no swing arrows');
let cross = 0, arrows = 0;
for (let i = 0; i < 1000; i++) { const o = planOrb(0.4, dHigh); if (o.hand === 'left') cross++; if (o.swing) arrows++; }
check(cross > 150 && cross < 350 && arrows > 300 && arrows < 500, `high intensity: some cross-body (${cross}/1000) and arrow orbs (${arrows}/1000)`);
check(swingMatches('up', [0.1, 2, -0.5]) && !swingMatches('up', [0, -1, 0]), 'uppercut must move up');
check(swingMatches('left', [-2, 0.2, -1]) && !swingMatches('left', [0, 0, -3]), 'hook must move sideways; a straight jab fails');
check(swingMatches(null, [0, 0, -1]), 'plain orbs take any punch');
const hz = heatLook('InZone', 120, 120), hc = heatLook('Below', 95, 120), hh = heatLook('Above', 140, 120);
check(hz.flame === 1 && hc.cold === 1 && hh.hyper === 1 && heatLook('Below', 112, 120).cold < 1, 'thermometer looks: frost / flame / hyper');



console.log('\n== Adaptive challenge: activity mix, stuck boost, learning, music tempo');
{
  const count = (opts, n = 4000) => {
    const c = {}; const rng = mulberry32(11); for (let i = 0; i < n; i++) { const k = chooseActivity({ rng, ...opts }); c[k] = (c[k] || 0) + 1; } return c;
  };
  const easy = count({ intensity: 0.05, status: 'Below' });
  check(Object.keys(easy).length === 1 && easy.jab, 'very low intensity: only plain punches');
  const mid = count({ intensity: 0.5, status: 'InZone' });
  check(ACTIVITY_KEYS.every((k) => mid[k] > 0), `mid intensity: every activity appears (${JSON.stringify(mid)})`);
  const gains = { jab: 0.05, low: 0.3, swing: 0.1, duck: 0.3, lateral: 0.2, squatSide: 0.9, trace: 0.15, sweep: 0.3, power: 0.2, pair: 0.35, guard: 0.15, barrage: 0.3, kettle: 0.3 };
  const noBursts = { bag: false, ropes: false, heavy: false, sled: false };
  const stuck = count({ intensity: 0.9, status: 'Below', boost: 1, gains, enabled: noBursts });
  const normal = count({ intensity: 0.9, status: 'InZone', gains, enabled: noBursts });
  check(stuck.squatSide > normal.squatSide * 1.6 && stuck.jab < normal.jab * 0.6,
    `stuck below zone: far more of what works (side squats ${normal.squatSide}->${stuck.squatSide}, punches ${normal.jab}->${stuck.jab})`);
  const bursts = (c) => (c.bag || 0) + (c.ropes || 0);
  const stuckAll = count({ intensity: 0.9, status: 'Below', boost: 1 }), zoneAll = count({ intensity: 0.9, status: 'InZone' });
  check(bursts(stuckAll) > bursts(zoneAll) * 4, `stuck: speed bag / battle ropes become the main tool (${bursts(zoneAll)}->${bursts(stuckAll)})`);
  const stuckEarly = count({ intensity: 0.2, status: 'Below', boost: 0.6 });
  check(bursts(stuckEarly) > 0 && !bursts(count({ intensity: 0.2, status: 'Below', boost: 0 })), 'bursts open up early only when you are stuck');
  check(!bursts(count({ intensity: 0.9, status: 'Above' })) || bursts(count({ intensity: 0.9, status: 'Above' })) < bursts(zoneAll) * 0.4, 'above the zone: hardly any bursts');
  const above = count({ intensity: 0.9, status: 'Above', gains });
  check(above.jab > normal.jab * 1.3, `above zone: mostly easy punches (${normal.jab}->${above.jab})`);
  check(wallTypeFor('duck') === 'duck' && ['squatLeft', 'squatRight'].includes(wallTypeFor('squatSide')) && wallTypeFor('jab') === null, 'activities map to wall shapes');

  const b = new ChallengeBoost();
  for (let i = 0; i < 20 * 10; i++) b.update(0.1, { status: 'Below', intensity: 0.5, bpmTrend: 0.5 });
  check(b.value === 0, 'boost stays off while heart rate is climbing');
  for (let i = 0; i < 70 * 10; i++) b.update(0.1, { status: 'Below', intensity: 0.95, bpmTrend: 0.0 });
  check(b.value > 0.9, `boost builds when stuck below with game maxed (${b.value.toFixed(2)})`);
  for (let i = 0; i < 20 * 10; i++) b.update(0.1, { status: 'Above', intensity: 0.5, bpmTrend: 0 });
  check(b.value < 0.1, 'boost drops quickly once you are above the zone');
  const bd = boostDifficulty(evaluateDifficulty(1), 1);
  check(bd.spawnInterval < evaluateDifficulty(1).spawnInterval * 0.7, 'boost makes spawns faster');

  // Learning: a synthetic player whose heart responds strongly to side squats and barely to punches.
  // Generated with a slightly different lag than the learner assumes, plus noise.
  const truth = { jab: 0.2, low: 1.0, swing: 0.5, duck: 1.1, lateral: 0.8, squatSide: 2.0, trace: 0.6, sweep: 1.0, power: 0.7, pair: 1.3, bag: 0.3, ropes: 1.5, guard: 0.9, heavy: 0.8, sled: 1.6, barrage: 1.2, hammer: 0.9, knee: 1.4, press: 1.5, chop: 1.1, tiptoe: 0.5, pose: 1.1, kettle: 1.4, twist: 1.0 };
  const att = new HeartRateAttribution({ weights: Object.fromEntries(ACTIVITY_KEYS.map((k) => [k, 1.0])) });
  const rng = mulberry32(7);
  const tr = Object.fromEntries(ACTIVITY_KEYS.map((k) => [k, 0]));
  let hr = 75, t = 0;
  for (let i = 0; i < 30 * 60 * 10; i++) { // 30 minutes at 10 Hz
    t += 0.1;
    for (const k of ACTIVITY_KEYS) tr[k] *= Math.exp(-0.1 / 45);
    if (rng() < 0.05) { // ~30 reps/min, mix changes every minute
      const m = Math.floor(t / 60) % 4;
      const pool = m === 0 ? ['jab', 'jab', 'jab', 'swing'] : m === 1 ? ['squatSide', 'duck', 'jab'] : m === 2 ? ['lateral', 'low', 'swing'] : ['jab', 'low', 'squatSide', 'lateral'];
      const k = pool[Math.floor(rng() * pool.length)];
      att.record(k, t);
      tr[k] += 60 / 45;
    }
    const goal = 72 + ACTIVITY_KEYS.reduce((s, k) => s + truth[k] * tr[k], 0);
    hr += (goal - hr) * (1 - Math.exp(-0.1 / 15));
    att.update(t, Math.round(hr + (rng() - 0.5) * 4));
  }
  const ranked = att.ranking();
  const rank = ranked.map((r) => r.key);
  check(rank[0] === 'squatSide' && rank.indexOf('jab') >= 4,
    `learns that side squats drive heart rate most and punches least (${ranked.map((r) => `${r.key} ${r.bpmPer10.toFixed(0)}`).join(', ')})`);

  // Flat heart rate despite lots of activity (e.g. a stale reading): estimates must not collapse to zero.
  const flat = new HeartRateAttribution();
  const r2 = mulberry32(3);
  for (let i = 0; i < 10 * 60 * 10; i++) {
    const tt = i / 10;
    if (r2() < 0.1) flat.record(ACTIVITY_KEYS[Math.floor(r2() * 6)], tt);
    flat.update(tt, 100);
  }
  check(flat.ranking().every((r) => r.bpmPer10 > 0.5), `flat heart rate: no activity collapses to zero (${flat.ranking().map((r) => `${r.key} ${r.bpmPer10.toFixed(1)}`).join(', ')})`);

  // Options: switching activities and wall shapes off.
  const onlySome = count({ intensity: 0.9, status: 'Below', enabled: { duck: false, squatSide: false, swing: false } });
  check(!onlySome.duck && !onlySome.squatSide && !onlySome.swing && onlySome.jab && onlySome.lateral && onlySome.trace,
    `disabled activities never appear (${JSON.stringify(onlySome)})`);
  const onlyDucks = count({ intensity: 0.05, status: 'Below', enabled: Object.fromEntries(ACTIVITY_KEYS.map((k) => [k, k === 'duck'])) });
  check(Object.keys(onlyDucks).length === 1 && onlyDucks.duck, `only ducks chosen -> ducks even before they'd normally unlock (${JSON.stringify(onlyDucks)})`);
  check(chooseActivity({ intensity: 0.5, status: 'Below', enabled: Object.fromEntries(ACTIVITY_KEYS.map((k) => [k, false])) }) === 'jab', 'everything off -> falls back to punches');
  const shapes = new Set(); for (let i = 0; i < 300; i++) shapes.add(wallTypeFor('lateral', Math.random, { lean: false, pillar: true }));
  check(shapes.size === 1 && shapes.has('pillar'), 'side steps can be limited to the centre pillar');
  check(wallTypeFor('lateral', Math.random, { lean: false, pillar: false }) === null, 'no side-step shapes allowed -> no wall');
  check(Math.abs(wallDepth('duck', 2) - 2.4) < 1e-9 && wallDepth('pillar', 0.5) === 0.4, 'duck box length = 1.2 s of travel (with a minimum)');
  const tp = tracePath(1.7, mulberry32(4));
  const k17 = 1.7 / 1.6;
  check(tp.length === 5 && tp.every(([x, y]) => Math.abs(x) <= 0.5 * k17 + 1e-9 && y >= 1.7 - 0.95 * k17 - 1e-9 && y <= 1.7 - 0.05 * k17 + 1e-9) && Math.min(...tp.map((p) => p[1])) < 1.45,
    'trace path stays within reach and dips low');
  check(traceSeconds(0) > traceSeconds(1) && tracePoints(1) === 50 && tracePoints(0.5) < 25, 'traces get quicker when hard; accuracy drives points');

  // Looser rope catch: within 20 cm sideways, anywhere within 35 cm in front of/behind the ring, and a wobble doesn't drop you.
  check(onRope(false, 0.18, 0.3) && !onRope(false, 0.22, 0) && onRope(true, 0.24, 0) && !onRope(true, 0.3, 0) && !onRope(false, 0.1, 0.5),
    'rope catch: 20 cm to get on, 27 cm before you drop off, 35 cm of depth either side');
  const sw = sweepPath(1.7, mulberry32(5));
  check(sw.length === 6 && sw.slice(1).every(([x], i) => Math.abs(x) >= 0.35 && Math.sign(x) !== Math.sign(sw[i][0]))
    && Math.min(...sw.map((p) => p[1])) <= 1.1 && sw.every(([x]) => Math.abs(x) + SWEEP_HALF_GAP <= 0.85),
    'two-hand rope sweeps side to side, dips into a squat and stays within reach');
  check(sweepSeconds(0.5) > traceSeconds(0.5), 'two-hand rope lasts a little longer');
  // Stand-up boxes: after a duck or squat box you have to stand tall.
  const rise = wallPolygon('rise', 1.7);
  check(wallFor('stand') === 'rise' && LOW_WALLS.includes('duck') && LOW_WALLS.includes('squatLeft') && !LOW_WALLS.includes('pillar'),
    'squat boxes are followed by a stand-up box');
  check(!wallHitsHead(rise, 0, 1.68) && wallHitsHead(rise, 0, 1.5) && wallHitsHead(rise, 0.4, 1.2), 'stand-up box: hits you if you stay low, clear when standing tall');
  check(!wallHitsHead(wallPolygon('duck', 1.7), 0, 1.35) && !wallHitsHead(rise, 0, 1.6), 'duck then stand: both passable from a normal duck and a normal stance');
  { const seen = new Set(); for (let i = 0; i < 300; i++) seen.add(pickWallType(1)); check(!seen.has('rise'), 'stand-up boxes only come after a squat, never at random'); }

  // Heart-lag bridge: the HUD says "climbing" when you're working hard enough before BPM catches up.
  {
    const m = new HeartRateAttribution();
    for (let t = 0; t < 60; t += 1) m.update(t, 95, 1);              // resting ~95 for a minute
    const restProj = m.projected();
    for (let t = 60; t < 75; t += 0.5) { m.record('squatSide', t); m.update(t, 97, 1); } // 15 s of hard squats, heart barely moved yet
    const slow = m.base + Object.keys(m.rate).reduce((s2, k) => s2 + m.w[k] * m.rate[k], 0);
    check(m.projected() > restProj + 20 && m.projected() > slow + 5,
      `projected heart rate jumps with effort before the slow average does (${restProj.toFixed(0)} -> ${m.projected().toFixed(0)}, slow ${slow.toFixed(0)})`);
    check(heartTrend({ status: 'Below', bpm: 105, projected: 118, target: 120 }) === 'climbing'
      && heartTrend({ status: 'Below', bpm: 105, projected: 108, target: 120 }) === null
      && heartTrend({ status: 'Above', bpm: 134, projected: 122, target: 120 }) === 'easing'
      && heartTrend({ status: 'InZone', bpm: 120, projected: 140, target: 120 }) === null
      && heartTrend({ status: 'Below', bpm: 105, projected: null, target: 120 }) === null,
      'climbing / easing only when effort already points into the zone');
    // Bias-free version: steady effort predicts no further rise, a fresh burst predicts one, whatever the baseline.
    const st = new HeartRateAttribution();
    for (let t = 0; t < 120; t += 0.5) { if (Math.round(t * 2) % 4 === 0) st.record('jab', t); st.update(t, 110, 1); }
    const steadyRise = st.projectedRise();
    for (let t = 120; t < 132; t += 0.5) { st.record('squatSide', t); st.update(t, 111, 1); }
    check(Math.abs(steadyRise) < 3 && st.projectedRise() > 10, `projected rise: ~0 when effort is steady (${steadyRise.toFixed(1)}), up after a burst (${st.projectedRise().toFixed(1)})`);
    check(streakMilestone(14.9, 15.1) === 1 && streakMilestone(29, 31) === 2 && streakMilestone(15.2, 16) === 0 && streakMilestone(0, 0.5) === 0,
      'zone streak milestones every 15 s');
  }

  // End-of-workout summary and personal bests.
  {
    const rows = [];
    for (let t = 0; t < 30; t++) rows.push({ t, phase: 'WarmUp', bpm: 90 + t, status: 'Below', target: 120 });
    for (let t = 30; t < 230; t++) rows.push({ t, phase: 'Training', bpm: t < 80 ? 110 : 121, status: t < 80 ? 'Below' : 'InZone', target: 120 });
    rows.push({ t: 230, phase: 'CoolDown', bpm: '', status: 'NoSignal', target: 120 });
    const sum = summarizeWorkout(rows);
    check(sum.trainingSeconds === 200 && sum.inZoneSeconds === 150 && sum.pct === 75 && sum.peakBpm === 121 && sum.avgBpm > 100,
      `workout summary: time in zone counts training only (${JSON.stringify(sum)})`);
    const first = updateBests(null, { ...sum, score: 900, streak: 150, reactor: 2 });
    const second = updateBests(first.bests, { ...sum, pct: 80, score: 800, streak: 60, reactor: 2 });
    const tooShort = updateBests(second.bests, { trainingSeconds: 60, inZoneSeconds: 60, pct: 100, score: 5000, streak: 60, reactor: 1 });
    check(first.records.length === 0 && first.bests.pct === 75 && second.records.join() === 'pct' && second.bests.score === 900
      && tooShort.records.length === 0 && tooShort.bests.pct === 80 && tooShort.bests.workouts === 3 && tooShort.bests.totalZoneSeconds === 360,
      'personal bests: first workout sets the bar, only real improvements count, short workouts set no records');
    const noPpm = updateBests(second.bests, { ...sum, pct: 10, bestPpm: 60 }), morePpm = updateBests(noPpm.bests, { ...sum, pct: 10, bestPpm: 72 });
    check([1.45, 1.6, 1.8].every((st) => { const k = bodyScale(st), lo = lowPunchY(st, 0), hi = lowPunchY(st, 1), c = punchCentre(st); return lo >= 0.72 * k - 1e-9 && hi < c - 0.2 * k && lo > st - 0.8 * k; }),
      'v66: squat punches at waist height - at least 72 cm up (scaled to you), still well under the punch line');
    {
      const short = tracePath(1.4, mulberry32(9)), tall = tracePath(1.8, mulberry32(9));
      check(bodyScale(1.6) === 1 && Math.abs(bodyScale(1.44) - 0.9) < 1e-9 && bodyScale(1.0) === 0.8 && bodyScale(2.2) === 1.15 && bodyScale(NaN) === 1
        && Math.abs(lowPunchY(1.6) - (1.6 - 0.7)) < 1e-9 && Math.abs((1.44 - lowPunchY(1.44)) - 0.9 * (1.6 - lowPunchY(1.6))) < 1e-9
        && short.every(([x, y], i) => Math.abs(1.4 - y) < Math.abs(1.8 - tall[i][1]) + 1e-9 && Math.abs(x) <= Math.abs(tall[i][0]) + 1e-9),
        'v69: gaps scale with body size - 1.6 m unchanged, a 1.44 m eye height gets 0.9x drops and reach');
    }
    {
      check(varietyFactor('jab', { recent: ['jab'], counts: { jab: 9 } }) === 1 && varietyFactor('chop', {}) === 1.6
        && varietyFactor('chop', { recent: ['chop'], counts: { chop: 1 } }) < 0.03 && varietyFactor('pair', { recent: ['pair'], counts: { pair: 1 } }) > 0.08,
        'v69 variety: punches exempt, an unseen move is favoured, a big move right after itself almost never repeats');
      const bw = Object.fromEntries(ACTS69.map((x) => [x.key, x.base])); bw.chop *= 4; // tree day + tree spotlight
      let worst = 0, total = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const rng = mulberry32(seed), recent = [], counts = {};
        for (let i = 0; i < 45; i++) { const k = choose69({ intensity: 0.7, status: 'InZone', baseWeights: bw, rng, variety: { recent, counts } }); recent.unshift(k); recent.length = Math.min(3, recent.length); counts[k] = (counts[k] || 0) + 1; }
        worst = Math.max(worst, counts.chop || 0); total += counts.chop || 0;
      }
      check(worst <= 6 && total / 60 < 3.5, `v69 variety: even on a tree day with a tree spotlight, trees average ${(total / 60).toFixed(1)} (worst ${worst}) in 45 picks - was 5.7 (worst 12)`);
    }
    check(noPpm.records.length === 0 && noPpm.bests.bestPpm === 60 && morePpm.records.join() === 'bestPpm' && morePpm.bests.bestPpm === 72,
      'v66: best punch minute is a personal best; the first workout that has one only sets the bar');
  }

  // Finishing slam: both fists smashing down through the bar, together.
  {
    const bar = { x: 0, y: 1.68, z: -0.5 };
    check(fistSlams({ x: -0.3, y: 1.6, z: -0.45, vy: -2 }, bar) && !fistSlams({ x: -0.3, y: 1.6, z: -0.45, vy: -0.3 }, bar)
      && !fistSlams({ x: -0.3, y: 1.6, z: -0.45, vy: 2 }, bar) && !fistSlams({ x: -0.8, y: 1.6, z: -0.45, vy: -2 }, bar)
      && fistSlams({ x: 0.2, y: 1.7, z: -0.5, vy: 0 }, bar, true),
      'slam: a fist must come DOWN through the bar fast (touch mode: just reach it)');
    check(slamTogether(10.0, 10.25) && !slamTogether(10.0, 10.5) && !slamTogether(10.0, null), 'slam: both fists within 0.3 s');
    const sw = lanePlan('sweep', { now: 0, speed: 3, intensity: 0.5 }), tr = lanePlan('trace', { now: 0, speed: 3, intensity: 0.5 });
    const slam = lanePlan('slam', { now: 0, speed: 3, dist: 7 });
    check(sw.end - sw.start > tr.end - tr.start + SLAM_GAP && slam.kind === 'solo' && slam.start > 1 && slam.start < 2.5,
      'two-hand rope books room for its slam; a slam after battle ropes comes in ~2 s');
  }

  // Side shifts: below the zone only; plain orbs share the window, everything solo waits.
  {
    const base = { status: 'Below', phase: 'Training', intensity: 0.5, now: 100, readyAt: 90 };
    check(shiftWanted(base) && !shiftWanted({ ...base, status: 'InZone' }) && !shiftWanted({ ...base, phase: 'WarmUp' })
      && !shiftWanted({ ...base, readyAt: 120 }) && !shiftWanted({ ...base, intensity: 0.2 }) && shiftWanted({ ...base, intensity: 0.2, boost: 0.3 }),
      'side shifts only when below the zone in training, with a cooldown');
    const plan = { start: 10, end: 18, offset: 0.35 };
    check(shiftOffsetAt(plan, 12) === 0.35 && shiftOffsetAt(plan, 9.5) === 0 && shiftOffsetAt(plan, 18.5) === 0 && shiftOffsetAt(null, 12) === 0,
      'orbs arriving inside the shift window come from the side');
    const lane = [{ kind: 'orb', start: 9.4, end: 18.6, shift: true }];
    check(laneFree(lane, lanePlan('jab', { now: 8, speed: 3 })) && !laneFree(lane, lanePlan('duck', { now: 8, speed: 3, depth: 2 }))
      && !laneFree(lane, lanePlan('trace', { now: 6, speed: 3 })),
      'during a shift plain orbs still come, walls and ropes wait');
  }

  // Challenge boost doesn't push while your effort already points into the zone (avoids overshoot).
  {
    const b = new ChallengeBoost();
    for (let i = 0; i < 70 * 10; i++) b.update(0.1, { status: 'Below', intensity: 0.95, bpmTrend: 0 });
    const built = b.value;
    for (let i = 0; i < 20 * 10; i++) b.update(0.1, { status: 'Below', intensity: 0.95, bpmTrend: 0, climbing: true });
    const c = new ChallengeBoost();
    for (let i = 0; i < 70 * 10; i++) c.update(0.1, { status: 'Below', intensity: 0.95, bpmTrend: 0, climbing: true });
    check(built > 0.9 && b.value < built - 0.3 && c.value === 0, `boost drains while climbing and never builds (${built.toFixed(2)} -> ${b.value.toFixed(2)}, climbing only: ${c.value})`);
  }

  // Boxing combos on the beat.
  {
    check(availableCombos({ swing: false, low: false }).every((c) => c.steps.every(([, k]) => k === 'jab')) && availableCombos().length === COMBOS.length,
      'combos only use moves you have (no hooks without swings, no squats without squat punches)');
    check(Math.abs(comboGap(120) - 0.5) < 1e-9 && Math.abs(comboGap(160) - 0.75) < 1e-9 && comboGap(90) > 0.6, 'easy: combo punches one beat apart (two when the music is fast)');
    check(Math.abs(comboGap(140, 1) - 60 / 140) < 1e-9 && Math.abs(comboGap(160, 1) - 0.375) < 1e-9 && comboGap(200, 1) >= 0.34 && Math.abs(comboGap(100, 1) - 0.36) < 1e-9,
      'v64: hard + fast music keeps one punch a beat (it used to double the gap); never under 0.34 s, even when the music lags behind');
    const ppmAt = (i) => { const t = 96 + 44 * i; return 60 / comboGap(t, i); };
    check(ppmAt(1) > ppmAt(0.5) && ppmAt(0.5) > ppmAt(0), 'v64: punches come faster as intensity rises, all the way up');
    check(comboPad(1) < comboPad(0) && comboPlan(10, 2, 0.5, comboPad(1)).start === 10 - comboPad(1), 'v64: less dead time between combos when it is hard');
    for (const h of [1.45, 1.65, 1.85]) {
      const ys = [0, 1, 2, 3].map((i) => punchY(h, 'jab', { i })).concat([punchY(h, 'hook'), punchY(h, 'upper'), punchY(h, 'plain', { spread: HARD.verticalSpread, u: 0 }), punchY(h, 'plain', { spread: HARD.verticalSpread, u: 1 })]);
      const c = punchCentre(h);
      check(Math.max(...ys) - Math.min(...ys) <= 0.2 + 1e-9 && ys.every((y) => Math.abs(y - c) <= 0.08 + 1e-9) && Math.abs(c - h * 0.785) < 1e-9,
        `v64: punches sit on one upper-chest line for eye height ${h} m (${ys.map((y) => (h - y).toFixed(2)).join('/')} m below the eyes)`);
    }
    check(comboChance(0.1) === 0 && comboChance(0.9) > comboChance(0.4), 'no combos when easy; more as intensity rises');
    const cp = comboPlan(10, 4, 0.5);
    check(cp.kind === 'solo' && cp.start === 9.5 && cp.end === 12, 'a combo gets the lane to itself');
  }

  // v65: punch rate on the end board.
  {
    const ts = Array.from({ length: 180 }, (_, i) => i * (600 / 180)); // 180 punches over 10 minutes, even
    const burst = ts.concat(Array.from({ length: 60 }, (_, i) => 300 + i * 0.5)); // +60 in one 30 s burst
    check(punchStats(ts, 600).perMin === 18 && punchStats(ts, 600).n === 180, 'v65: punches a minute = landed punches / training minutes');
    check(punchStats(burst, 600).bestMin >= 78 && punchStats(burst, 600).bestMin <= 80, `v65: best rolling minute catches a burst (${punchStats(burst, 600).bestMin})`);
    check(punchStats([], 600).n === 0 && punchStats([1, 2], 20).perMin === 0 && punchStats([1, NaN], 120).n === 1, 'v65: empty, too short, bad values');
  }

  // v65: heavy chain + pace skies.
  {
    let n = 0, lit = 0;
    for (let i = 0; i < 5; i++) { const r = heavyChain(n, 'heavy'); n = r.n; if (r.lights) lit++; }
    const keep = heavyChain(n, 'heavy'), brk = heavyChain(keep.n, 'solid'), quiet = heavyChain(3, 'tap');
    check(lit === 1 && n === HEAVY_CHAIN.start && keep.lit && !keep.lights, 'v65: 5 heavy punches in a row light the chain once; it stays lit');
    check(brk.n === 0 && brk.broke && !quiet.broke && heavyChain(6, 'miss').broke, 'v65: a solid hit, a tap or a miss breaks it (only announced if it was lit)');
    const plan = [{ start: 0, end: 100, pace: 'base' }, { start: 100, end: 200, pace: 'push' }];
    check(paceMusic('push', 'harbour') === 'furnace' && paceMusic('allout') === 'storm' && paceMusic('recover') === 'harbour' && paceMusic('base', 'harbour') === 'night' && paceMusic('base', 'night') === 'night' && paceMusic(null, 'storm') === 'storm',
      'v65: music follows the pace in By-workout style; Base keeps the day set unless a pace already uses it');
    check(paceLookAt(plan, 50) === 'base' && paceLookAt(plan, 100 - PACE_SKY_LEAD + 1) === 'push' && paceLookAt(null, 5) === null, 'v65: the sky turns to the next pace halfway through the heads-up');
  }

  // v65: core twist.
  {
    const base = 1.6, st = {}, f = (x, y, sep = 0.1) => ({ L: { x: x - sep / 2, y }, R: { x: x + sep / 2, y } });
    const go = (x, y, side, headY = base, sep) => coreTwist(st, { ...f(x, y, sep), headY, base, side });
    check(go(0, base - 0.55, 1) === null && st.held, 'v65 twist: hands together on the core at belly height = holding, not yet a rep');
    check(go(TWIST.gateX + 0.02, base - 0.55, 1) === 'twist', 'v65 twist: carry it to the lit gate = a twist');
    check(go(TWIST.gateX + 0.02, base - 0.55, -1) === null && go(-TWIST.gateX - 0.02, base - 0.55, -1, base - 0.1) === 'tucked', 'v65 twist: only the lit gate counts; half squat = LOW TWIST');
    check(go(TWIST.gateX + 0.02, base - 0.55, 1, base, 0.5) === 'loose' && go(TWIST.gateX + 0.02, base - 0.55, 1, base, 0.5) === null, 'v65 twist: hands apart = loose once, no rep');
    check(go(TWIST.gateX + 0.02, base + 0.1, 1) === null, 'v65 twist: up at head height does not count (keep it low)');
    check(twistBeat(0) > twistBeat(1) && ST65.twist.reps === 8 && TWIST.gateX <= 0.35, 'v65 twist: 8 per station, beat quickens with intensity, gates within a trunk turn');
  }

  // Workout shapes.
  {
    const w = [0, 45, 90, 135, 180, 225, 270, 315].map((t) => profileOffset('waves', t));
    check(w[0] === 0 && w[2] === 5 && w[6] === -5 && Math.max(...w) <= 5 && Math.min(...w) >= -5, `waves roll between +5 and -5 BPM over 6 minutes (${w.map((v) => v.toFixed(1)).join(', ')})`);
    check(profileOffset('build', 0, 900) === -6 && profileOffset('build', 720, 900) === 6 && profileOffset('build', 900, 900) === 6 && profileOffset('steady', 300) === 0,
      'build & peak: start 6 easier, reach +6 by 80% of training');
    const zc = new ZoneController({ targetBpm: 150, safetyCeilingBpm: 160, profile: 'build', warmUpSeconds: 1 });
    check(zc.trainingTarget(720) === 152 && zc.trainingTarget(0) === 144, 'shaped targets stay 8 BPM under the safety ceiling');
    // Warm-up ends exactly where training starts (Build & peak starts 6 below the target).
    const wz = new ZoneController({ targetBpm: 120, profile: 'build', warmUpSeconds: 30, trainingSeconds: 600 });
    const src = { hasReading: true, currentBpm: 90, secondsSinceLastReading: 0 };
    for (let i = 0; i < 29 * 10; i++) wz.tick(src, 0.1);
    const endWarm = wz.currentSetpoint;
    for (let i = 0; i < 3 * 10; i++) wz.tick(src, 0.1);
    check(wz.phase === 'Training' && Math.abs(endWarm - 114) < 1 && Math.abs(wz.currentSetpoint - 114) < 0.5,
      `build: warm-up ramps to the training start, no jump (${endWarm.toFixed(1)} -> ${wz.currentSetpoint.toFixed(1)})`);
  }

  // Music colour by zone, and paced breathing above the zone.
  {
    const far = songTone({ status: 'Below', bpm: 90, target: 120 }), near = songTone({ status: 'Below', bpm: 117, target: 120 });
    check(far.cutoff === 2500 && near.cutoff > 10000 && songTone({ status: 'InZone' }).bassDb === 4 && songTone({ status: 'Above' }).cutoff < 18000,
      `song opens up as you climb, punchier in the zone (${far.cutoff} -> ${near.cutoff} Hz)`);
    const b = [0, 2, 4, 7, 10].map((t) => breathAt(t));
    check(b[0].phase === 'in' && b[0].fill < 0.01 && Math.abs(b[1].fill - 0.5) < 1e-9 && b[2].phase === 'out' && b[2].fill > 0.99 && b[3].phase === 'out' && b[4].phase === 'in',
      'paced breathing: 4 s in, 6 s out');
  }

  // New players' heart-rate learning moves faster, then settles.
  {
    const run = (experience) => {
      const m = new HeartRateAttribution({ experience });
      for (let t = 0; t < 40; t += 1) m.update(t, 95, 1);
      for (let t = 40; t < 160; t += 0.5) { if (Math.round(t * 2) % 4 === 0) m.record('squatSide', t); m.update(t, 95 + Math.min(30, (t - 40) * 0.6), 2); }
      return m.w.squatSide;
    };
    const fresh = run(0), veteran = run(100000);
    const m = new HeartRateAttribution();
    check(Math.abs(m.learningRateNow() - 0.24) < 1e-9 && new HeartRateAttribution({ experience: 3000 }).learningRateNow() < 0.081 && Math.abs(fresh - 1.6) > Math.abs(veteran - 1.6),
      `new players learn ~3x faster at first (squat gain moved ${(fresh - 1.6).toFixed(2)} vs ${(veteran - 1.6).toFixed(2)})`);
  }

  // Spotlight rounds.
  {
    check(!spotlightDue(170, null) && spotlightDue(180, null) && !spotlightDue(400, 180) && spotlightDue(420, 180), 'spotlight at 3:00, then every 4 minutes');
    const en = { power: true, guard: true, low: true, swing: false, pair: true, sweep: true, trace: true, duck: true, squatSide: true, lateral: true };
    const gains = { power: 0.5, guard: 0.4, low: 1.3, pair: 1.5, sweep: 1.1, trace: 0.6, duck: 1.2, squatSide: 1.8, lateral: 0.9 };
    const picks = new Set(); const rng = mulberry32(9);
    for (let i = 0; i < 200; i++) picks.add(pickSpotlight({ enabled: en, gains, below: true, rng }));
    check([...picks].sort().join() === 'low,pair,squatSide' && pickSpotlight({ enabled: { swing: true } }) === 'swing' && pickSpotlight({ enabled: {} }) === null,
      `below the zone the spotlight is one of YOUR top 3 moves (${[...picks].join(', ')})`);
  }

  // Stuck wrist sensor: don't learn from it or push harder because of it.
  {
    check(sensorLooksFlat({ flatSeconds: 26, status: 'Below', effortRpm: 20 }) && !sensorLooksFlat({ flatSeconds: 10, status: 'Below', effortRpm: 20 })
      && !sensorLooksFlat({ flatSeconds: 40, status: 'InZone', effortRpm: 20 }) && !sensorLooksFlat({ flatSeconds: 40, status: 'Below', effortRpm: 5 }),
      'stuck sensor = same BPM > 25 s while below the zone and clearly working');
    const b = new ChallengeBoost();
    for (let i = 0; i < 70 * 10; i++) b.update(0.1, { status: 'Below', intensity: 0.95, bpmTrend: 0, hold: true });
    const built = new ChallengeBoost(); for (let i = 0; i < 40 * 10; i++) built.update(0.1, { status: 'Below', intensity: 0.95, bpmTrend: 0 });
    const v = built.value; for (let i = 0; i < 30 * 10; i++) built.update(0.1, { status: 'Below', intensity: 0.95, bpmTrend: 0, hold: true });
    check(b.value === 0 && built.value === v && v > 0, 'challenge boost holds still while the sensor looks stuck');
    for (let i = 0; i < 20 * 10; i++) built.update(0.1, { status: 'Above', intensity: 0.5, bpmTrend: 0, hold: true });
    check(built.value < v - 0.5, 'while held it still winds down if the reading says you are above the zone');
  }

  // Song breakdowns: every 24 bars, never above the zone, once per bar boundary.
  check(breakdownDue(24, -1, 'InZone') && breakdownDue(26, 0, 'InZone') && breakdownDue(48, 1, 'InZone') && !breakdownDue(48, 2, 'InZone')
    && !breakdownDue(29, -1, 'InZone') && !breakdownDue(24, -1, 'Below') && !breakdownDue(24, -1, 'Above') && !breakdownDue(3, -1, 'InZone'),
    'song breakdowns: any of the first 4 bars of each 24-bar stretch, once per stretch, only in the zone');

  // New moves: dodge barrage, heavy bag, sled run.
  {
    const easyB = barrageShape(0), hardB = barrageShape(1);
    check(easyB.n === 4 && hardB.n === 6 && hardB.gap < easyB.gap && bombHits(0.1, 0.1) && !bombHits(0.25, 0) && barragePlan(10, 5, 0.8).kind === 'solo',
      'dodge barrage: 4-6 bombs, quicker when hard; dodge by moving your head 20 cm; gets the lane to itself');
    check(heavyPoints(1, true) === 24 && heavyPoints(0, false) === 4 && heavyPoints(0.5, true) > heavyPoints(0.5, false), 'heavy bag: harder punches score more, the lit target doubles it');
    check(sledTucked(1.5, 1.7) && !sledTucked(1.6, 1.7), 'sled run: tucked when your head is 15+ cm below standing');
  }

  // Lane timeline: nothing crowds a rope, wall box, pair or guard shot.
  {
    const sp = 3;
    const rope = lanePlan('trace', { now: 0, speed: sp, intensity: 0.5 });
    const lane = [rope];
    check(!laneFree(lane, lanePlan('jab', { now: 0.5, speed: sp })), 'an orb that would arrive during a rope has to wait');
    check(!laneFree(lane, lanePlan('duck', { now: 1, speed: sp, depth: wallDepth('duck', sp * 0.8) })), 'a wall that would arrive during a rope has to wait');
    let t = 0; while (!laneFree(lane, lanePlan('jab', { now: t, speed: sp }))) t += 0.1;
    const orb = lanePlan('jab', { now: t, speed: sp });
    check(orb.start >= rope.end && orb.start - rope.end < 0.2, `the next orb arrives just after the rope (${(orb.start + 0.3 - (rope.end - 0.7)).toFixed(1)} s after its tail)`);
    const orbs = [lanePlan('jab', { now: 0, speed: sp })];
    check(laneFree(orbs, lanePlan('jab', { now: 0.4, speed: sp })) && !laneFree(orbs, lanePlan('low', { now: 0.4, speed: sp })), 'plain orbs can share the lane; squat + hook (v56) gets it to itself');
    check(!laneFree(orbs, lanePlan('power', { now: 0.4, speed: sp })) && !laneFree(orbs, lanePlan('guard', { now: 0.2, speed: sp })),
      'power orbs and guard shots get the lane to themselves');
    const wall = lanePlan('duck', { now: 0, speed: sp, depth: wallDepth('duck', sp * 0.8) });
    check(!laneFree([wall], lanePlan('jab', { now: 0.5, speed: sp })), 'a faster orb sent just after a wall would fly through it, so it waits');
  }

  // Punch quality: wrist flicks don't count, power orbs need a full punch, strength scales feedback.
  check(minPunchTravel(0) < minPunchTravel(1) && minPunchTravel(1) <= 0.25 && minPunchTravel(0.5, true) >= 0.3,
    'a hit needs real fist travel (more when hard, a full punch for power orbs)');
  check(powerPunchSpeed(1.6) > 1.6 && powerPunchSpeed(0.6) >= 2.2, 'power orbs need a faster punch than normal orbs');
  check(punchPower(1, 0.05) < 0.1 && punchPower(5, 0.5) > 0.95 && punchPower(3, 0.3) > punchPower(2, 0.2), 'punch strength grows with speed and travel');
  check(bagPoints(10) === 50 && bagPoints(25) > 25 * 5, 'speed bag: 5 points a hit, bonus for a big flurry');

  check(musicTempo({ intensity: 0.5, status: 'Below', bpm: 100, target: 120 }) > musicTempo({ intensity: 0.5, status: 'InZone', bpm: 120, target: 120 }),
    'music speeds up when you need to pick it up');
  check(musicTempo({ intensity: 0.5, status: 'Above', bpm: 135, target: 120 }) < musicTempo({ intensity: 0.5, status: 'InZone', bpm: 120, target: 120 }) - 15,
    'music slows down when you need to ease off');
}

{
  console.log('Directional guard');
  const chin = { x: -0.08, y: -0.15, z: -0.2 }, chinR = { x: 0.08, y: -0.15, z: -0.2 };
  const temple = { x: -0.14, y: 0.0, z: -0.08 }, templeR = { x: 0.14, y: 0.0, z: -0.08 };
  const rib = { x: -0.15, y: -0.5, z: -0.12 }, ribR = { x: 0.15, y: -0.5, z: -0.12 };
  const down = { x: -0.3, y: -0.9, z: 0.05 }, downR = { x: 0.3, y: -0.9, z: 0.05 };
  check(guardCovers('high', chin, chinR) && !guardCovers('high', chin, downR), 'face guard needs both fists by the chin');
  check(guardCovers('left', temple, downR) && !guardCovers('left', chin, templeR), 'left guard: left fist by the left temple (other hand free)');
  check(guardCovers('right', down, templeR) && !guardCovers('right', templeR, chin), 'right guard: right fist by the right temple');
  check(guardCovers('body', rib, ribR) && !guardCovers('body', chin, chinR) && !guardCovers('body', down, downR), 'body guard: both fists down by the ribs, not at the chin or hanging');
  check(guardZonesFor(0.1).join() === 'high' && guardZonesFor(0.5).length === 4, 'side and body shots unlock with intensity');
  const one = lanePlan('guard', { now: 0, speed: 4 }), two = lanePlan('guard', { now: 0, speed: 4, shots: 2 });
  check(Math.abs((two.end - one.end) - GUARD_SEQ_GAP) < 1e-9 && two.start === one.start, 'a 1-2 guard books one extra gap in the lane');
  const sw = lanePlan('swing', { now: 0, speed: 4 });
  check(sw.kind === 'solo' && sw.end - sw.start >= 1.0, 'hooks and uppercuts get the lane to themselves (~1 s)');
}

{
  console.log('Heart-rate delay in the learner');
  const att = new HeartRateAttribution();
  for (let i = 0; i < 10; i++) att.record('squatSide', i * 0.5); // 10 reps in 5 s, then stop
  const at = (t) => { att.decayTo(t); return att.rate.squatSide; };
  const r5 = at(5), r20 = at(20), r60 = at(60), r120 = at(120);
  check(r20 > 2 * r5, `credit builds after the move instead of at once (5 s: ${r5.toFixed(2)}, 20 s: ${r20.toFixed(2)})`);
  check(r60 < r20 && r120 < r60 * 0.5, 'and fades over the next minute or two');
  const steady = new HeartRateAttribution();
  for (let t = 0; t < 400; t += 2) steady.record('jab', t); // 30 reps/min for ~7 minutes
  steady.decayTo(400);
  check(Math.abs(steady.rate.jab - 30) < 3, `a steady pace still reads as its reps/min (${steady.rate.jab.toFixed(1)} vs 30)`);
}

{
  console.log('Calories');
  const m = kcalPerMinute(140, { age: 30, weightKg: 80, sex: 'male' });
  const f = kcalPerMinute(140, { age: 30, weightKg: 65, sex: 'female' });
  check(m > 11 && m < 15, `male 80 kg at 140 BPM burns ~13 kcal/min (got ${m.toFixed(1)})`);
  check(f > 7 && f < 11, `female 65 kg at 140 BPM burns ~9 kcal/min (got ${f.toFixed(1)})`);
  check(kcalPerMinute(150, {}) > kcalPerMinute(110, {}), 'higher heart rate, more calories');
  check(kcalPerMinute(50, { weightKg: 75 }) >= 75 / 60 - 1e-9 && kcalPerMinute(0, {}) === 0, 'never below resting; zero without a reading');
}

{
  console.log('Battle-rope intensity');
  check(ropeTier(0.3) === 0 && ropeTier(ROPE_PUMP_SPEED) === 1 && ropeTier(ROPE_HARD) === 2 && ropeTier(ROPE_MAX + 0.5) === 3, 'tiers: none / on / hard / max');
  check(ROPE_PUMP_SPEED < ROPE_HARD && ROPE_HARD < ROPE_MAX, 'thresholds rise');
  check(ROPE_TIER_MULT[0] === 0 && ROPE_TIER_MULT[2] === 1.5 && ROPE_TIER_MULT[3] === 2, 'harder pumping is worth more points');
}

{
  console.log('Whole-body stations');
  const v = (x, y, z) => ({ x, y, z });
  const p = lanePlan('knee', { now: 0, speed: 4 });
  check(p.kind === 'solo' && Math.abs(p.end - ((14 - STATION_STOP) / 4 + STATIONS.knee.hold + 0.5)) < 1e-9, 'a station books the lane while it waits in front of you');
  check(['press', 'chop', 'tiptoe'].every((k) => lanePlan(k, { now: 0, speed: 4 })?.kind === 'solo'), 'every station gets the lane to itself');
  const bar = v(0, 1.75, 0);
  check(kneeGrab(v(-0.25, 1.75, 0.05), v(0.25, 1.7, 0), bar) && !kneeGrab(v(-0.25, 1.75, 0), v(0.25, 1.2, 0), bar), 'knee drive: both hands must be on the bar');
  check(kneePulled(v(-0.2, 1.2, 0), v(0.2, 1.2, 0), 1.56, 1.6) && !kneePulled(v(-0.2, 1.2, 0), v(0.2, 1.2, 0), 1.6, 1.6)
    && kneePulled(v(-0.2, 1.0, 0), v(0.2, 1.0, 0), 1.6, 1.6) && !kneePulled(v(-0.2, 1.0, 0), v(0.2, 1.4, 0), 1.5, 1.6),
  'knee drive: hands to chest with a small crunch, or all the way down without one');
  check(kneeGrab(v(-0.05, 1.8, 0.1), v(0.4, 1.65, 0), bar) && !kneeGrab(v(-0.6, 1.75, 0), v(0.25, 1.75, 0), bar), 'knee drive: grab anywhere along the bar');
  check(pressLoaded(1.3, 1.6) && !pressLoaded(1.45, 1.6), 'ceiling press loads in a squat (25 cm+)');
  check(pressDone(v(0, 1.8, 0), v(0, 1.8, 0), 1.58, 1.6) && !pressDone(v(0, 1.8, 0), v(0, 1.5, 0), 1.58, 1.6) && !pressDone(v(0, 1.6, 0), v(0, 1.6, 0), 1.35, 1.6), 'ceiling press: stand tall with both fists overhead');
  const orb = v(0.35, 1.7, 0), hip = v(-0.25, 0.75, 0.12);
  check(chopGrab(v(0.3, 1.7, 0), v(0.4, 1.65, 0), orb) && chopDone(v(-0.2, 0.8, 0.1), v(-0.3, 0.75, 0.1), hip) && !chopDone(v(0.2, 0.8, 0.1), v(-0.3, 0.75, 0.1), hip), 'woodchopper: grab high, both hands to the opposite hip');
  check(tiptoeReached(v(0.1, 2.15, 0), v(0.14, 2.15, 0), 1.64, 1.6) && !tiptoeReached(v(0.1, 2.15, 0), v(0.14, 2.15, 0), 1.61, 1.6), 'tiptoe: the star only counts with your heels up');
  check(tiptoeHeight(0.2) === 0.4 && tiptoeHeight(1) === 0.65 && Math.abs(tiptoeHeight(0.5) - 0.55) < 1e-9, 'tiptoe stars sit just above your reach');
  const picks = new Set();
  for (let i = 0; i < 400; i++) picks.add(chooseActivity({ intensity: 0.8, status: 'InZone' }));
  check(['knee', 'press', 'chop', 'tiptoe'].every((k) => picks.has(k)), 'the game sends the new moves');
}

{
  console.log('\n== v54: wall-ball rounds, charge & coast, star reach');
  check(stationHold('press', 0) === WALLBALL.minSeconds && stationHold('press', 1) === WALLBALL.maxSeconds && stationHold('knee', 1) === STATIONS.knee.hold, 'a wall-ball round lasts 10 s easy, 15 s at full intensity (v60); other stations unchanged');
  check(wallBallBeat(0) === 2.8 && Math.abs(wallBallBeat(1) - 2.2) < 1e-9 && wallBallBeat(0.5) < wallBallBeat(0.2), 'the beat ladders from 2.8 s to 2.2 s per rep');
  const g10 = wallBallGoal(10), g15 = wallBallGoal(15);
  check(g10 >= 3 && g10 <= 4 && g15 >= 5 && g15 <= 6, `a short round asks for ~3 (10 s) to ~5 (15 s) reps: ${g10}, ${g15}`);
  const lp = lanePlan('press', { now: 0, speed: 4, intensity: 1 });
  check(Math.abs(lp.end - ((14 - STATION_STOP) / 4 + 15 + 0.5)) < 1e-9, 'the lane is booked for the whole round');
  const base = { phase: 'Training', status: 'Below', bpm: 100, target: 120, trainingT: 120, now: 200, readyAt: 0 };
  check(chargeWanted(base), 'charge: well below the zone in training starts one');
  check(!chargeWanted({ ...base, bpm: 112 }) && !chargeWanted({ ...base, climbing: true }) && !chargeWanted({ ...base, trainingT: 30 })
    && !chargeWanted({ ...base, phase: 'WarmUp' }) && !chargeWanted({ ...base, readyAt: 300 }), 'no charge when close, already climbing, too early, in warm-up or on cooldown');
  check(predictPeak(110, 8, 0.1) === 118 && predictPeak(110, 0, 1) === 125 && predictPeak(110, 80, 0) === 145 && predictPeak(110, -5, -1) === 110, 'peak prediction: projection or trend, capped at +35, never below now');
  check(!coastOver({ secs: 10, trend: 0, status: 'Below' }) && coastOver({ secs: 16, trend: 0, status: 'Below' }) && !coastOver({ secs: 16, trend: 0.3, status: 'Below' })
    && coastOver({ secs: 5, trend: 1, status: 'Above' }) && coastOver({ secs: 45, trend: 1, status: 'Below' }), 'coast ends when heart rate levels off, goes over, or after 45 s');
  check(landingVerdict(122, 120).verdict === 'perfect' && landingVerdict(127, 120).verdict === 'nearly' && landingVerdict(130, 120).verdict === 'over' && landingVerdict(108, 120).verdict === 'short', 'landing verdicts');
  const v = (x, y, z) => ({ x, y, z });
  check(tiptoeReached(v(0.1, 2.15, 0), v(0.1, 2.35, 0), 1.64, 1.6) && !tiptoeReached(v(0.1, 2.1, 0), v(0.1, 2.35, 0), 1.64, 1.6), 'star reach: 22 cm catch radius');
}

{
  console.log('\n== Charge & coast: edge cases');
  // The charge state machine lives in game.js (updateCharge); test/hr-sim.mjs mirrors it as chargeStep().
  // First make sure the mirror still matches the game code it copies.
  const game = readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
  const copied = [
    "if (!settings.moves.charge || phoneFallback || sensorFlat || burstActive() || pendingBurst || stations.length) return;",
    'const bpm = src.hasReading && c.status !== Zone.NoSignal ? src.currentBpm : 0;',
    'const over = c.status === Zone.Above || c.status === Zone.SafetyBrake;',
    'if (over || (secs >= CHARGE.chargeSeconds && !roundOn) || secs >= CHARGE.chargeSeconds + 15) {',
    "charge = { ...charge, stage: 'coast', since: gameTime, peak: predictPeak(bpm, attribution.projectedRise(), c.bpmTrend), coastIntensity: c.intensity };",
    'if (coastOver({ secs, trend: c.bpmTrend, status: c.status })) {',
    'const { verdict, points } = landingVerdict(bpm, c.currentSetpoint, c.s.zoneHalfWidth);',
    'c.intensity = c.integral = Math.min(c.intensity, charge.coastIntensity ?? c.intensity);',
    'chargeReadyAt = gameTime + CHARGE.cooldown;',
    "if (charge) { say('Already charging or coasting', 2); return; }",
  ];
  const missing = copied.filter((line) => !game.includes(line));
  check(!missing.length, `test/hr-sim.mjs chargeStep() still mirrors updateCharge() in game.js${missing.length ? ` (changed: ${missing[0]})` : ''}`);

  const base = { phase: 'Training', status: 'Below', bpm: 110, target: 120, trainingT: 120, now: 200, readyAt: 0 };
  check(chargeWanted(base) && !chargeWanted({ ...base, bpm: 110.1 }), 'charge starts at exactly 10 BPM below the target, not at 9.9');
  check(chargeWanted({ ...base, trainingT: CHARGE.firstAfter }) && !chargeWanted({ ...base, trainingT: CHARGE.firstAfter - 0.1 }), 'first charge allowed from exactly 60 s into training');
  check(chargeWanted({ ...base, now: 300, readyAt: 300 }) && !chargeWanted({ ...base, now: 299.9, readyAt: 300 }), 'cooldown ends exactly at readyAt');
  check(!chargeWanted({ ...base, bpm: 0 }) && !chargeWanted({ ...base, status: 'NoSignal' }) && !chargeWanted({ ...base, phase: 'CoolDown' }),
    'no charge without a heart-rate reading, with no signal, or in the cool-down');

  // A charge in the middle of a session, driven through the mirror.
  const io = { phase: 'Training', status: 'Below', bpm: 100, target: 120, half: 5, trend: 0, projectedRise: 0, climbing: false, trainingT: 120, readyAt: 0, intensity: 0.5 };
  const start = chargeStep(null, { ...io, now: 100 });
  check(start.event?.type === 'charge' && start.charge.stage === 'charge' && start.charge.startBpm === 100, 'mirror: a charge starts when the core says so');
  check(chargeStep(null, { ...io, now: 100, stationsBusy: true }).charge === null && chargeStep(null, { ...io, now: 100, blocked: true }).charge === null,
    'no charge while a station is in the lane, or while the phone is asleep / the sensor is flat / a burst is on');
  const at = (secs, extra = {}) => chargeStep(start.charge, { ...io, now: 100 + secs, ...extra });
  check(at(12, { status: 'Above', bpm: 126 }).event?.type === 'coast' && at(12, { status: 'Above', bpm: 126 }).event.over,
    'charge ends early if heart rate goes over the zone mid-charge (straight to coast)');
  check(at(29.9).event === null && at(30).event?.type === 'coast', 'charge lasts 30 s when no wall-ball round is running (a wall delayed it)');
  check(at(30, { roundOn: true }).event === null && at(38, { roundOn: false }).event?.type === 'coast', 'a round still running at 30 s holds the charge open until it ends');
  check(at(44.9, { roundOn: true }).event === null && at(45, { roundOn: true }).event?.type === 'coast', 'a round still running at 45 s is cut off: the coast starts anyway');
  const coast = at(30, { bpm: 115, projectedRise: 8, trend: 0.4 });
  check(coast.charge.stage === 'coast' && coast.charge.peak === 123 && coast.charge.coastIntensity === 0.5, 'coast starts with a predicted peak and remembers the effort level');
  const c0 = coast.charge.since;
  check(chargeStep(coast.charge, { ...io, now: c0 + 5, phase: 'CoolDown' }).charge === null && chargeStep(coast.charge, { ...io, now: c0 + 5, phase: 'CoolDown' }).event === null,
    'leaving training mid-coast cancels the charge without a landing');
  // A second charge can't start while coasting, even if the core would want one.
  const again = chargeStep(coast.charge, { ...io, now: c0 + 5, bpm: 100, trend: 0.3 });
  check(again.charge?.stage === 'coast' && again.event === null, 'no second charge while still coasting');
  // Going all out during the coast: lands once as OVERSHOT, no double scoring.
  let ch = coast.charge, rdy = 0;
  const landings = [];
  for (let t = c0; t < c0 + 60; t += 0.5) {
    const r = chargeStep(ch, { ...io, now: t, readyAt: rdy, status: t - c0 >= 6 ? 'Above' : 'InZone', bpm: t - c0 >= 6 ? 130 : 123, trend: 1 });
    if (r.event?.type === 'landing') landings.push(r.event);
    ch = r.charge; rdy = r.readyAt;
  }
  check(landings.length === 1 && landings[0].verdict === 'over' && landings[0].points === 0, 'all out during the coast: one OVERSHOT landing, no points, scored once');
  check(rdy === landings[0].t + CHARGE.cooldown, 'the next charge waits the full 150 s after a landing');
  check(!chargeWanted({ ...base, bpm: 100, now: rdy - 0.1, readyAt: rdy }) && chargeWanted({ ...base, bpm: 100, now: rdy, readyAt: rdy }), 'a new charge is allowed again right at the end of the cooldown');
  check(landings[0].resumeIntensity === 0.5, 'after landing the controller resumes from the effort that got you there');

  // Landing on the zone edges (verdict uses the raw reading against the current target).
  const vd = (b, tg = 120, h = 5) => landingVerdict(b, tg, h).verdict;
  check(vd(125) === 'perfect' && vd(115) === 'perfect' && vd(125.5) === 'nearly' && vd(114.5) === 'nearly', 'exactly on the zone edge is a perfect landing');
  check(vd(128) === 'nearly' && vd(112) === 'nearly' && vd(128.5) === 'over' && vd(111.5) === 'short', 'nearly = within 3 BPM of the zone, past that over / short');
  check(vd(122.4, 117.4) === 'perfect' && vd(122.5, 117.4) === 'nearly' && vd(124, 120, 3) === 'nearly', 'shaped workouts: judged against the moving target and zone width');
  check(landingVerdict(0, 120).points === 0 && landingVerdict(130, 120).points === 0, 'no points without a reading or for an overshoot');
  // Predicted peak: overshoot / undershoot / exactly on the edge.
  check(predictPeak(115, 10, 0) === 125 && vd(predictPeak(115, 10, 0)) === 'perfect', 'a peak predicted exactly on the zone edge reads as a perfect landing');
  check(predictPeak(118, 20, 0.2) === 138 && predictPeak(100, 3, 0.1) === 103, 'overshoot and undershoot predictions');
  check(predictPeak(110, NaN, NaN) === 110 && predictPeak(110, -4, 0.6) === 119 && predictPeak(100, 35, 3) === 135, 'bad inputs fall back to now; a rising trend beats a falling projection; +35 cap is exact');
  // Coast end conditions.
  check(!coastOver({ secs: 14.99, trend: 0, status: 'InZone' }) && coastOver({ secs: 15, trend: 0.049, status: 'InZone' }) && !coastOver({ secs: 15, trend: 0.05, status: 'InZone' }),
    'coast: levelled off means trend under 0.05 BPM/s, and only from 15 s');
  check(coastOver({ secs: 15, trend: -0.5, status: 'Below' }) && !coastOver({ secs: 30, trend: 0.3, status: 'InZone' }),
    'coast: heart rate already falling at 15 s lands it; still climbing in the zone keeps waiting for the peak');
  check(coastOver({ secs: 0, trend: 0, status: 'SafetyBrake' }) && !coastOver({ secs: 44.9, trend: 0.3, status: 'NoSignal' }) && coastOver({ secs: 45, trend: 0.3, status: 'NoSignal' }),
    'coast: the safety brake ends it at once; with no signal it waits for the 45 s limit');
  // Planned recovery isn't punished: the challenge boost can't build while charging or coasting.
  const b = new ChallengeBoost();
  for (let t = 0; t < 60; t += 0.5) b.update(0.5, { status: 'Below', intensity: 0.5, bpmTrend: -0.3, hold: true });
  check(b.value === 0 && b.stuckSeconds === 0, 'a heart-rate dip during the coast does not build the challenge boost');
  for (let t = 0; t < 15; t += 0.5) b.update(0.5, { status: 'Below', intensity: 0.5, bpmTrend: -0.3 });
  check(b.value === 0, 'and after landing it still waits 15 s of being stuck before building');
}

{
  console.log('\n== Wall-ball tempo ladder: edge cases');
  // v54's ladder is time-based: it speeds up across each round from 3.2 s to 2.2 s per rep. It does
  // not read heart rate at all (so it can't ladder up on a stale reading), and it doesn't step down
  // or reset after missed reps (see docs/OVERNIGHT_REPORT_2026-11-18.md, questions for Gio).
  let mono = true, prev = Infinity;
  for (let f = 0; f <= 1.0001; f += 0.01) { const b = wallBallBeat(f); if (b > prev + 1e-12) mono = false; prev = b; }
  check(mono, 'the beat only ever gets faster through a round (never steps back down mid-round)');
  check(wallBallBeat(-0.5) === WALLBALL.slowBeat && wallBallBeat(1.5) === WALLBALL.fastBeat && wallBallBeat(9) === WALLBALL.fastBeat,
    'max tempo cap: never faster than one rep per 2.2 s, even if the round runs over; never slower than 2.8 s');
  let goalsMono = true, beatsMatch = true, fits = true;
  for (let secs = 10; secs <= 15; secs += 0.5) {
    const need = wallBallGoal(secs);
    if (need < wallBallGoal(secs - 0.5)) goalsMono = false;
    // The game's beat clock (updateStations): first beat one slow beat after arrival, then
    // nextBeatAt += wallBallBeat(held / duration) at each beat. Count the beats inside the round.
    let next = wallBallBeat(0), ticks = 0;
    while (next <= secs + 1e-9) { ticks++; next += wallBallBeat(next / secs); }
    if (ticks !== need) beatsMatch = false;
    if (need * WALLBALL.fastBeat > secs) fits = false;
  }
  check(goalsMono, 'a longer round never asks for fewer reps');
  check(beatsMatch, 'reps asked for = beats that actually tick during the round (10-15 s)');
  check(fits, 'the goal always fits even at the fastest tempo');
  check(WALLBALL.onBeat * 2 < WALLBALL.fastBeat, 'the ON THE BEAT window (0.6 s each side) never covers two beats, even at the top tempo');
  check(wallBallGoal(0) === 0 && wallBallGoal(-3) === 0 && wallBallGoal(NaN) === 0 && wallBallGoal(Infinity) === 0,
    'zero / negative / NaN / endless round asks for 0 reps (0, NaN and Infinity used to hang the page)');
  check(stationHold('press', NaN) === 12.5 && stationHold('press', undefined) === 12.5 && stationHold('press', -1) === 10 && stationHold('press', 7) === 15,
    'a bad intensity still gives a 10-15 s round (NaN used to make it endless)');
}

{
  console.log('\n== v55: acts and the weekly plan');
  check(actPlan(300).length === 0, 'no acts under 6 minutes');
  const p15 = actPlan(900);
  check(p15.length === 4 && p15.map((a) => a.key).join() === 'groove,burn,fight,finale' && p15[3].end === 900, `15 min = 4 acts: ${p15.map((a) => a.key).join(' > ')}`);
  check(actPlan(480).map((a) => a.key).join() === 'groove,finale' && actPlan(600).map((a) => a.key).join() === 'groove,burn,finale', '8 min = 2 acts, 10 min = 3; the last is always the finale');
  check(actPlan(3600).length === 4, 'never more than 4 acts');
  check(actAt(p15, 0) === 0 && actAt(p15, 220) === 0 && actAt(p15, 230) === 1 && actAt(p15, 899) === 3 && actAt(p15, 2000) === 3 && actAt([], 10) === -1, 'which act is on');
  const wb = actWeights('burn'), wg = actWeights('groove');
  check(wb.press > wg.press && wg.press === 0 && wb.squatSide > wg.squatSide && wg.trace > wb.trace, 'the burn leans on squats and wall balls; the groove on punches and ropes (no wall balls)');
  const gains = Object.fromEntries(ACTIVITY_KEYS.map((k) => [k, k === 'squatSide' ? 5 : 1]));
  const wf = actWeights('finale', gains);
  const wf0 = actWeights('finale');
  check(wf.squatSide > wf0.squatSide && wf.jab < wf0.jab, 'the finale sends more of what raises YOUR heart rate');
  check(!ACTS.groove.charge && ACTS.burn.charge && ACTS.finale.charge, 'no charges in the opening act');
  // Weekly plan. Wed 19 Nov 2025, local time.
  const D = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
  const now = D(2025, 11, 19);
  check(new Date(weekStart(now)).getDay() === 1 && weekStart(D(2025, 11, 23, 23)) === weekStart(now) && weekStart(D(2025, 11, 24, 1)) !== weekStart(now), 'weeks run Monday to Sunday');
  const w = (d, pct = 60, profile = 'steady', trainingSec = 600) => ({ date: new Date(d).toISOString(), pct, profile, trainingSec });
  let ws = weekSummary([], now);
  check(ws.done === 0 && ws.nextShape === 'steady' && ws.streak === 0 && ws.toBeat === null, 'empty week: today is Steady, nothing to beat yet');
  ws = weekSummary([w(D(2025, 11, 17), 70, 'steady')], now);
  check(ws.done === 1 && ws.nextShape === 'waves' && ws.toBeat.pct === 70, 'after one workout: Waves next, beat the last one');
  ws = weekSummary([w(D(2025, 11, 10), 50, 'waves'), w(D(2025, 11, 17), 70, 'steady')], now);
  check(ws.toBeat.pct === 50 && ws.toBeat.profile === 'waves', 'the one to beat is the last workout of the same shape');
  ws = weekSummary([w(D(2025, 11, 17), 70), w(D(2025, 11, 18), 70, 'steady', 100)], now);
  check(ws.done === 1, 'workouts under 3 min of training do not count');
  const full = (mon) => [w(mon), w(mon + 86400000), w(mon + 2 * 86400000)];
  ws = weekSummary([...full(D(2025, 11, 3)), ...full(D(2025, 11, 10)), w(D(2025, 11, 17))], now);
  check(ws.streak === 2, `two full weeks in a row before this one = streak 2 (${ws.streak})`);
  ws = weekSummary([...full(D(2025, 10, 27)), ...full(D(2025, 11, 10)), ...full(D(2025, 11, 17))], now);
  check(ws.streak === 2 && ws.done === 3 && ws.nextShape === 'steady', 'a missed week breaks the streak; this week counts once it is full; a 4th workout starts the cycle again');
  check(weekDots(1) === '●○○' && weekDots(4) === '●●●●', 'week dots');
}

console.log('\n== v56: tree chop, slalom, duck-and-weave missiles');
{
  const st = { armedAt: null };
  const step = (midX, midY, gap, t) => chopSwing(st, { midX, midY, gap, side: 1, t });
  check(step(0.4, -0.3, 0.1, 0) === 'armed' && step(0.1, -0.3, 0.5, 0.3) === null && step(-0.2, -0.35, 0.5, 0.6) === 'chop', 'tree chop: hands together by the right shoulder, swing across = a chop (hands can spread mid-swing)');
  const st2 = { armedAt: null };
  check(chopSwing(st2, { midX: -0.3, midY: -0.3, gap: 0.1, side: 1, t: 0 }) === null, 'tree chop: a swing that never started at the lit side does not count');
  chopSwing(st2, { midX: 0.4, midY: -0.3, gap: 0.1, side: 1, t: 0 });
  check(chopSwing(st2, { midX: 0.05, midY: -0.3, gap: 0.3, side: 1, t: TREE_CHOP.window + 0.1 }) === 'late', 'tree chop: wound up, left the start spot but never swung across = late');
  const st3 = { armedAt: null };
  chopSwing(st3, { midX: -0.4, midY: 0, gap: 0.1, side: -1, t: 0 });
  check(chopSwing(st3, { midX: 0.2, midY: -0.6, gap: 0.6, side: -1, t: 0.5 }) === 'chop', 'tree chop: mirrored for the left side; a low swing still counts');
  check(slalomCount(SLALOM.from) === SLALOM.minN && slalomCount(1) === SLALOM.maxN, `slalom: ${SLALOM.minN} boxes at the start, ${SLALOM.maxN} at full intensity`);
  let weaves = 0, odd = '';
  for (let k = 0; k < 300; k++) {
    const v = barrageVolleys(5).join('');
    if (/[LR]/.test(v)) { weaves++; if (v !== 'LDRDL' && v !== 'RDLDR') odd = v; } else if (v !== 'SSDSS') odd = v;
  }
  check(!odd, `missile volleys follow the patterns${odd ? ` (got ${odd})` : ''}: weave L-D-R-D-L, or singles with one row`);
  check(weaves > 150 && weaves < 240, `missiles: about 2 in 3 barrages are duck-and-weave (${weaves}/300)`);
  check(BOMB_VOLLEY.D.some((dx) => bombHits(0.3 - dx, 0)) && BOMB_VOLLEY.D.every((dx) => !bombHits(-dx, -0.22)), "a row can't be leaned past (a 30 cm lean is hit) but a 22 cm duck clears it");
  check(BOMB_VOLLEY.L.every((dx) => !bombHits(-0.22 - dx, 0)) && BOMB_VOLLEY.L.some((dx) => bombHits(0.22 - dx, 0)), "an L volley: leaning left clears it, leaning right doesn't");
}


// ---- v57: power-graded hits, pose walls, heart-rate recovery
{
  const { hitTier, HIT_TIERS, posePoints, poseHeld, pickPose, POSE_TYPES, recoveryDrop, summarizeWorkout: sw, wallTypeFor: wf, LOW_WALLS: low } = await import('../js/core.js');
  console.log('\n== v57: hit tiers, pose walls, recovery');
  check(hitTier(0.1) === 'tap' && hitTier(HIT_TIERS.solid) === 'solid' && hitTier(0.9) === 'heavy', 'hit tiers: tap / solid / heavy by punch power');
  const standing = 1.6, pts = posePoints('poseY', standing);
  check(pts && pts.rings.length === 2 && pts.rings[0][1] > standing, 'Y pose: two rings above head height');
  check(poseHeld(pts, [0, standing], pts.rings.map(([x, y]) => [x + 0.05, y - 0.05])), 'Y pose held with both fists near the rings');
  check(poseHeld(pts, [0, standing], [pts.rings[1], pts.rings[0]]), 'either fist may take either ring');
  check(!poseHeld(pts, [0, standing], [pts.rings[0], [0, standing - 0.4]]), 'one fist down: not held');
  check(!poseHeld(pts, [0.4, standing], pts.rings), 'head out of the hole: not held');
  const lowPts = posePoints('poseLow', standing);
  check(!poseHeld(lowPts, [0, standing], lowPts.rings) && poseHeld(lowPts, [0, standing - 0.32], lowPts.rings), 'squat pose needs the head down');
  check(pickPose(0.3, () => 0.99) !== 'poseLow' && pickPose(0.6, () => 0.99) === 'poseLow', 'the squat pose unlocks later');
  check(POSE_TYPES.every((t) => t === 'poseLow' ? low.includes(t) : !low.includes(t)), 'only the squat pose is followed by a stand-tall box');
  check(POSE_TYPES.includes(wf('pose', () => 0.1, { intensity: 0.5 })), "wallTypeFor('pose') gives a pose wall");
  { const seen = new Set(); for (let i = 0; i < 300; i++) seen.add(pickWallType(1)); check(!POSE_TYPES.some((t) => seen.has(t)), 'pose walls never come from the random wall picker'); }
  const rows = [];
  for (let t = 0; t < 300; t++) rows.push({ t, phase: 'Training', bpm: 140, status: 'InZone', target: 140 });
  for (let t = 300; t < 420; t++) rows.push({ t, phase: 'CoolDown', bpm: Math.round(140 - 30 * Math.min(1, (t - 300) / 60)), status: 'Above', target: 140 });
  check(recoveryDrop(rows) === 29 || recoveryDrop(rows) === 30, `one-minute recovery from the log (${recoveryDrop(rows)})`);
  check(recoveryDrop(rows.slice(0, 330)) === null, 'no recovery number for a cool-down under a minute');
  check(sw(rows).recovery === recoveryDrop(rows), 'summary carries the recovery');
}

// ---- v62: boxing numbers, stance, hammer swing
{
  const { NUMBER_COMBOS, numberSteps, pickNumberCombo, STANCE, kettleSwing, KETTLE, STATIONS: ST, lanePlan: lp, ACTIVITIES, SPOTLIGHT_MOVES } = await import('../js/core.js');
  console.log('\n== v62: boxing numbers, stance, hammer swing');
  const o = numberSteps([1, 2, 3, 4, 5, 6], 'orthodox'), sp = numberSteps([1, 2, 3, 4, 5, 6], 'southpaw');
  check(o.map((x) => x.join(':')).join(' ') === 'left:jab right:jab left:hook right:hook left:upper right:upper', 'orthodox: 1 = left jab, 2 = right cross, 3-4 hooks, 5-6 uppercuts');
  check(sp.every(([h], i) => h !== o[i][0]) && sp.every(([, k], i) => k === o[i][1]), 'southpaw flips every hand, same punches');
  const easy = new Set(); for (let i = 0; i < 200; i++) easy.add(pickNumberCombo({ intensity: 0 }).nums.join('-'));
  check([...easy].every((n) => n === '1-2' || n === '1-1-2'), `warm-up: only 1-2 and 1-1-2 (${[...easy].join(', ')})`);
  const noSwing = new Set(); for (let i = 0; i < 300; i++) noSwing.add(pickNumberCombo({ intensity: 1, swing: false }).nums.join('-'));
  check([...noSwing].every((n) => /^[12-]+$/.test(n)), 'hooks/uppercuts off: straights only');
  let again = false; for (let i = 0; i < 300; i++) { if (pickNumberCombo({ intensity: 0.8, last: '1-2' }).nums.join('-') === '1-2') again = true; }
  check(!again, 'never the same combo twice running');
  const hard = new Set(); for (let i = 0; i < 600; i++) hard.add(pickNumberCombo({ intensity: 1 }).nums.join('-'));
  check(hard.has('1-2-3-4-5-6') && hard.size >= 10, `full intensity reaches the 1-6 and most combos (${hard.size})`);
  check(NUMBER_COMBOS.every((c) => c.nums.every((n) => n >= 1 && n <= 6)), 'every combo uses numbers 1-6');
  check(STANCE.first > 30 && STANCE.every >= 45 && STANCE.settle > 1, 'stance switches are spaced out, with time to settle');
  // Hammer swing: hinge + hands together low arms it; up to chest height, out front, standing = a swing.
  const st = {};
  check(kettleSwing(st, { midY: -1.0, fwd: 0.1, gap: 0.1, drop: 0.2, vy: 0, t: 0 }) === 'armed', 'hinged with both hands low: armed');
  check(kettleSwing(st, { midY: -1.0, fwd: 0.1, gap: 0.1, drop: 0.2, vy: 0, t: 0.05 }) === null, 'staying down does not re-arm every frame');
  kettleSwing(st, { midY: -0.6, fwd: 0.2, gap: 0.1, drop: 0.12, vy: 2.0, t: 0.3 });
  check(kettleSwing(st, { midY: -0.3, fwd: 0.4, gap: 0.1, drop: 0.03, vy: 1.2, t: 0.5 }) === 'smash', 'a fast swing up to chest height out front: SMASH');
  const s2 = {};
  kettleSwing(s2, { midY: -1.0, fwd: 0.1, gap: 0.1, drop: 0.2, vy: 0, t: 0 });
  kettleSwing(s2, { midY: -0.6, fwd: 0.2, gap: 0.1, drop: 0.1, vy: 0.6, t: 0.6 });
  check(kettleSwing(s2, { midY: -0.3, fwd: 0.4, gap: 0.1, drop: 0.03, vy: 0.5, t: 1.0 }) === 'swing', 'a slow lift still counts, as a plain swing');
  const s3 = {};
  check(kettleSwing(s3, { midY: -1.0, fwd: 0.1, gap: 0.1, drop: 0.02, vy: 0, t: 0 }) === null, 'hands low but no hip hinge (head up): not armed');
  check(kettleSwing(s3, { midY: -1.0, fwd: 0.1, gap: 0.5, drop: 0.2, vy: 0, t: 0 }) === null, 'hands apart: not armed');
  check(kettleSwing(s3, { midY: -0.3, fwd: 0.4, gap: 0.1, drop: 0.02, vy: 2, t: 0.2 }) === null, 'not armed: a swing does nothing');
  kettleSwing(s3, { midY: -1.0, fwd: 0.1, gap: 0.1, drop: 0.2, vy: 0, t: 1 });
  check(kettleSwing(s3, { midY: -0.9, fwd: 0.1, gap: 0.3, drop: 0.2, vy: 0, t: 1 + KETTLE.window + 0.1 }) === 'late', 'no swing within the window: late');
  const s4 = {};
  kettleSwing(s4, { midY: -1.0, fwd: 0.1, gap: 0.1, drop: 0.2, vy: 0, t: 0 });
  check(kettleSwing(s4, { midY: -0.3, fwd: 0.4, gap: 0.1, drop: 0.2, vy: 2, t: 0.4 }) === null, 'still bent over at the top: not a swing yet (stand tall)');
  check(ST.kettle && lp('kettle', { now: 0, speed: 3, intensity: 0.5 })?.kind === 'solo', 'hammer swing is a station with a lane slot');
  check(ACTIVITIES.some((a) => a.key === 'kettle' && a.kind === 'station') && SPOTLIGHT_MOVES.includes('kettle'), 'hammer swing is in the mix and can be a spotlight');
}
// ---- v63: pace blocks, one-sided tree chop, arm jacks
{
  const { PACES, PACE_LEAD, PACE_GRACE, PACE_LAYOUTS, paceBlocks, paceAt, paceOffset, paceStatus, treeCut, pickTilt, tiltMatches, TREE_TILTS, TREE_SIDE, TREE_CHOP: TC,
    armJack, jackHeight, jackBeat, JACKS, STATIONS: ST, ZoneController: ZC, Phase: PH, Zone: Z } = await import('../js/core.js');
  console.log('\n== v63: pace blocks, one-sided tree chop, arm jacks');
  for (const shape of ['steady', 'waves', 'build']) {
    const p = paceBlocks(shape, 900);
    const ok = p[0].start === 0 && Math.abs(p[p.length - 1].end - 900) < 1e-6 && p.every((b, i) => !i || Math.abs(b.start - p[i - 1].end) < 1e-9);
    const base = p.filter((b) => b.pace === 'base').reduce((a, b) => a + b.end - b.start, 0);
    check(ok && base >= 0.4 * 900, `${shape}: blocks tile the 15 minutes with no gaps, at least 40% at Base (${Math.round(base)} s)`);
  }
  check(PACE_LAYOUTS.build.filter(([k]) => k === 'allout').length === 2 && PACE_LAYOUTS.steady.filter(([k]) => k === 'allout').length === 1,
    'Build climbs to two All outs; Steady has one short All out');
  for (const shape of ['steady', 'waves', 'build']) // v75 (Morty): every shape reaches all four blocks, even at 8 minutes
    check(['base', 'push', 'allout', 'recover'].every((k) => paceBlocks(shape, 480).some((b) => b.pace === k)), `${shape}: all four blocks in 8 minutes`);
  const p20 = paceBlocks('build', 1200);
  check(Math.abs(p20[p20.length - 1].end - 1200) < 1e-6 && Math.abs((p20[4].end - p20[4].start) - 60) < 1e-6, 'longer workouts scale every block (20 min: the All out is 60 s)');
  check(paceBlocks('waves', 420).length === 1 && paceBlocks('waves', 420)[0].pace === 'base' && paceBlocks('waves', 480).length > 1, 'under 8 minutes: one Base block');
  check(paceBlocks('steady', NaN).length === 0 && paceAt([], 10) === -1 && paceOffset([], 10) === 0, 'no plan: no blocks, no offset');
  const b = paceBlocks('build', 900); // base 0-180, push 180-300 ...
  check(paceOffset(b, 100) === 0 && paceOffset(b, 180 - PACE_LEAD) === 0 && paceOffset(b, 180 - PACE_LEAD + 10) === 5 && paceOffset(b, 180) === 10,
    'the target moves 30 s before a block and eases in over 20 s');
  check(paceOffset(b, 520) === 18, 'ALL OUT is +18');
  // Status: open bands and the grace around a change.
  const half = 5;
  check(paceStatus(b, 530, { bpm: 160, target: 138, half, status: Z.Above }) === Z.InZone, 'ALL OUT: above the band is on pace');
  const rec = b.findIndex((x) => x.pace === 'recover');
  check(paceStatus(b, b[rec].start + 40, { bpm: 95, target: 108, half, status: Z.Below }) === Z.InZone, 'RECOVER: below the band is on pace');
  check(paceStatus(b, 100, { bpm: 108, target: 120, half, status: Z.Below }) === Z.Below, 'BASE: below the band is not on pace');
  check(paceStatus(b, 185, { bpm: 124, target: 130, half, status: Z.Below }) === Z.InZone, 'just into PUSH: still climbing from Base counts (grace)');
  check(paceStatus(b, 180 + PACE_GRACE + 5, { bpm: 124, target: 130, half, status: Z.Below }) === Z.Below, 'after the grace: Base pace in a Push block is below');
  check(paceStatus(b, 170, { bpm: 132, target: 130, half, status: Z.InZone }) === Z.InZone && paceStatus(b, 170, { bpm: 122, target: 127, half, status: Z.Below }) === Z.InZone,
    'in the 30 s lead: anywhere between the old band and the new counts');
  // The controller: off by default; on, the target follows the blocks and on-pace time is kept per pace.
  const run = (blocks) => {
    const c = new ZC({ targetBpm: 120, profile: 'build', blocks, warmUpSeconds: 0, trainingSeconds: 900, safetyCeilingBpm: 170 });
    const src = { hasReading: true, currentBpm: 120, secondsSinceLastReading: 0 };
    const seen = {};
    for (let t = 0; t < 900; t += 1) {
      const plan = c.pacePlan, i = plan ? paceAt(plan, c.phaseElapsedSeconds) : -1;
      src.currentBpm = c.phase === PH.Training ? 120 + (plan ? PACES[plan[i].pace].off : 0) : 120;
      c.tick(src, 1);
      if (c.phase === PH.Training) seen[Math.round(c.currentSetpoint)] = 1;
    }
    return { c, seen };
  };
  const off = run(false), on = run(true);
  check(off.c.pacePlan === null && Object.keys(off.seen).length > 3 && on.c.pacePlan.length === 10, 'blocks off by default in the controller; on, the build plan has 10 blocks');
  check(on.seen[138] && on.seen[130] && on.seen[108], 'with blocks the training target visits Base, Push, All out and Recover (120/130/138/108)');
  check(on.c.paceSeconds.base > 200 && on.c.paceSeconds.push > 100 && on.c.paceSeconds.allout > 30 && on.c.paceSeconds.recover > 30, `holding each pace counts on-pace time per pace (${Object.entries(on.c.paceSeconds).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ')})`);
  // One-sided tree chop.
  const cut = (tilt, from, to) => { const st = {}; const a = treeCut(st, { midX: from[0], midY: from[1], gap: 0.1, side: 1, tilt, t: 0 }); const r = treeCut(st, { midX: to[0], midY: to[1], gap: 0.3, side: 1, tilt, t: 0.5 }); return [a, r]; };
  check(cut('down', [0.4, -0.15], [-0.1, -0.5]).join() === 'armed,clean', 'down cut: from over the shoulder down across = CLEAN CUT');
  check(cut('down', [0.4, -0.15], [-0.1, -0.15])[1] === 'rough', 'down cut swung flat: still a chop, not clean');
  check(cut('flat', [0.4, -0.38], [-0.1, -0.4]).join() === 'armed,clean', 'flat cut: straight across at chest height = CLEAN CUT');
  check(cut('up', [0.4, -0.72], [-0.1, -0.35]).join() === 'armed,clean', 'up cut: from the hip up across = CLEAN CUT');
  check(cut('up', [0.4, -0.15], [-0.1, -0.5])[0] === null, 'up cut: hands up high at the start spot does not arm it (start low)');
  const st2 = {}; treeCut(st2, { midX: 0.4, midY: -0.15, gap: 0.1, side: 1, tilt: 'down', t: 0 });
  check(treeCut(st2, { midX: 0.1, midY: -0.3, gap: 0.3, side: 1, tilt: 'down', t: TC.window + 0.1 }) === 'late', 'no swing through in time: late');
  const st3 = {}; treeCut(st3, { midX: -0.4, midY: -0.15, gap: 0.1, side: -1, tilt: 'down', t: 0 });
  check(treeCut(st3, { midX: 0.1, midY: -0.5, gap: 0.3, side: -1, tilt: 'down', t: 0.4 }) === 'clean', 'mirrored for a tree on the left');
  let lowTilts = new Set(), threeRun = false;
  for (let i = 0; i < 300; i++) lowTilts.add(pickTilt({ intensity: 0.2 }));
  for (let i = 0; i < 300; i++) if (pickTilt({ intensity: 1, last: ['up', 'up'] }) === 'up') threeRun = true;
  check(!lowTilts.has('up') && lowTilts.has('down') && lowTilts.has('flat') && !threeRun, 'low intensity: down and flat cuts only; never the same tilt three times running');
  check(tiltMatches('flat', 0.1) && !tiltMatches('flat', 0.6) && tiltMatches('down', 0.7) && tiltMatches('up', -0.7), 'cut angles: flat, down and up');
  check(ST.chop.reps === 2 * TREE_SIDE.cuts && ST.chop.hold >= 14, 'a tree-chop station is 5 cuts each side');
  // Arm jacks.
  const base = 1.6, sL = { x: -JACKS.x, y: base + 0.35, z: 0 }, sR = { x: JACKS.x, y: base + 0.35, z: 0 };
  const jst = {}, at = (lx, ly, rx, ry, headY = base) => armJack(jst, { L: { x: lx, y: ly, z: 0 }, R: { x: rx, y: ry, z: 0 }, starL: sL, starR: sR, headY, base });
  check(at(-0.34, base + 0.35, 0.34, base + 0.35) === null, 'arms already up when it arrives: no jack until they come down');
  check(at(-0.3, base - 0.7, 0.3, base - 0.7) === 'down' && at(-0.3, base - 0.7, 0.3, base - 0.7) === null, 'arms down by your sides: ready (once)');
  check(at(-0.3, base + 0.3, 0.3, base + 0.3) === 'jack', 'both fists up to the stars: a jack');
  check(at(-0.34, base + 0.35, 0.34, base + 0.35) === null, 'holding them up does not count again');
  at(-0.3, base - 0.7, 0.3, base - 0.7);
  check(at(-0.3, base + 0.3, 0.3, base - 0.6) === null, 'one arm up only: not a jack');
  check(at(-0.33, base + 0.34, 0.33, base + 0.34, base + 0.04) === 'toes', 'up on your toes at the top: a toes jack');
  check(jackHeight(0.45) < 0.45 && jackHeight(2) === 0.5 && jackHeight(0) === 0.22 && jackBeat(0) > jackBeat(1), 'jack stars sit within a flat-footed reach; the beat quickens with intensity');
  check(ST.tiptoe.reps === 5, 'arm jacks: 5 per station');
}

{ // v74 move families: 2 of the last 5 from one family holds the rest of it back
  const fresh = varietyFactor('kettle', {});
  check(MOVE_FAMILY.kettle === 'station' && MOVE_FAMILY.ropes === 'rope', 'families: stations and ropes');
  check(Math.abs(varietyFactor('kettle', { recent: ['jab', 'knee', 'low', 'chop', 'jab'] }) - fresh * FAMILY_HOLD) < 1e-9, 'two stations in the last 5: a third is held back');
  check(varietyFactor('kettle', { recent: ['jab', 'knee', 'low', 'jab', 'jab', 'chop'] }) === fresh, 'only the last 5 count');
  check(varietyFactor('jab', { recent: ['jab', 'jab', 'jab'] }) === 1, 'jabs are never held back');
}

console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
process.exit(failures ? 1 : 0);
