// Fault rules + coaching lessons. Pure data/functions (testable in Node).
// severity(m) returns 0 (no fault) .. 1 (severe).

const ramp = (v, start, full) => {
  if (!Number.isFinite(v)) return 0;
  const s = (v - start) / (full - start);
  return s <= 0 ? 0 : Math.min(1, s);
};

export const FAULTS = [
  // ---------------- SETUP ----------------
  {
    id: 'too_close', title: 'Standing too close to the ball', area: 'Setup', priority: 1, view: 'down-the-line',
    severity: m => ramp(-(m.handsReach ?? NaN), 0.08, 0.25),
    shank: true,
    cue: 'Give your arms room. Hands hang just under your chin.',
    why: 'Your hands start behind your shoulder line, so there is no room for the arms to swing down. They get pushed out toward the ball and the hosel arrives first. This is a classic shank setup.',
    steps: [
      'Take your address, then let go with your trail hand and let that arm hang loose. It should hang straight down from the shoulder.',
      'Your hands should be about one fist away from your thighs, roughly under your chin.',
      'If the club now sits on its heel, take a small step back instead of pulling the hands in.',
      'Check it on camera from behind: your hands should be just in front of the shoulder line.',
    ],
    drill: 'Dead-hang drill: set up, let both arms hang, then grip the club where the hands fall. Ten reps before each bucket.',
  },
  {
    id: 'too_far', title: 'Reaching for the ball (standing too far)', area: 'Setup', priority: 1, view: 'down-the-line',
    severity: m => ramp(m.handsReach, 0.3, 0.5),
    cue: 'Step in. Let the arms hang straight down.',
    why: 'Your hands are well out in front of your shoulders. Reaching puts your weight on your toes, and in the downswing your body falls toward the ball. That moves the hosel to where the ball is: shanks and thin shots.',
    steps: [
      'Feel your weight in the middle of your feet, not on your toes.',
      'Let the arms hang so your hands are under your chin, about a fist from your thighs.',
      'Move your feet closer until the club sole sits flat. Do not reach to it.',
      'You should feel relaxed in the shoulders, not stretched.',
    ],
    drill: 'Toes-up check: at address, wiggle your toes inside your shoes. If you cannot, you are on your toes. Step closer.',
  },
  {
    id: 'locked_knees', title: 'Straight, locked legs at address', area: 'Setup', priority: 1, view: 'down-the-line',
    severity: m => ramp(m.kneeFlex, 168, 176),
    cue: 'Soft knees, like you are about to catch a ball.',
    why: 'Straight legs lock the hips, so they cannot turn. That is a big part of the locked feeling. The upper body then has to lift or sway to make a backswing.',
    steps: [
      'Stand tall, then bend forward from the hips, pushing your backside back.',
      'Now soften the knees just a little, until you feel athletic, like a goalkeeper.',
      'Your knees should sit roughly over the balls of your feet.',
    ],
    drill: 'Athletic-jump check: do a tiny jump and land. The knee flex you land with is about the flex you want at address.',
  },
  {
    id: 'too_upright', title: 'Standing too upright', area: 'Setup', priority: 2, view: 'down-the-line',
    severity: m => ramp(-(m.spineAddress ?? NaN), -20, -12),
    cue: 'Hinge from the hips. Chest over the ball.',
    why: 'Without enough forward tilt the arms have nowhere to go, so the swing gets flat and around your body. The body then lunges to find the ball.',
    steps: [
      'Hold a club across your hip creases and push it back by hinging forward.',
      'Keep your back straight. Your chest should point at the ball.',
      'Let the arms hang from there.',
    ],
    drill: 'Club-on-hips hinge: ten slow hinges before you hit.',
  },
  {
    id: 'too_bent', title: 'Bent over too much', area: 'Setup', priority: 2, view: 'down-the-line',
    severity: m => ramp(m.spineAddress, 48, 58),
    cue: 'Stand a little taller. Proud chest.',
    why: 'Too much forward bend makes it hard to turn. You will tend to stand up in the downswing to make room, which throws the club out.',
    steps: [
      'Lift your chest slightly and feel your back get longer.',
      'Keep the knees soft, and keep your hands under your chin.',
    ],
    drill: 'Mirror check from the side: your spine should be a straight line from tailbone to neck.',
  },
  {
    id: 'stance_narrow', title: 'Stance too narrow', area: 'Setup', priority: 3, view: 'face-on',
    severity: m => ramp(-(m.stanceWidth ?? NaN), -0.85, -0.6),
    cue: 'Feet about shoulder width.',
    why: 'A narrow stance gives you a small base, so balance goes as soon as you turn hard.',
    steps: ['For mid irons, put the insides of your heels about shoulder width apart. Go a touch wider for driver.'],
    drill: 'Lay an alignment stick across your toes and two short sticks marking shoulder width.',
  },
  {
    id: 'stance_wide', title: 'Stance too wide', area: 'Setup', priority: 3, view: 'face-on',
    severity: m => ramp(m.stanceWidth, 1.6, 2.0),
    cue: 'Bring your feet in a little.',
    why: 'A very wide stance blocks the hip turn. You feel stable but locked, and it pushes you into a sway.',
    steps: ['Narrow your feet to about shoulder width for irons.', 'Flare your trail foot out about 20 degrees to free the turn.'],
    drill: 'Hit ten balls with feet only shoulder width apart and notice how much easier the turn gets.',
  },

  // ---------------- BACKSWING ----------------
  {
    id: 'sway', title: 'Swaying off the ball', area: 'Backswing', priority: 2, view: 'face-on',
    severity: m => Math.max(ramp(-(m.hipSwayTop ?? NaN), 0.15, 0.4), ramp(-(m.headSwayTop ?? NaN), 0.2, 0.45)),
    cue: 'Turn in a barrel. Do not slide away.',
    why: 'Your hips and head slide away from the target instead of turning. You lose your centre, so you have to slide back to find the ball, and the low point and strike become random.',
    steps: [
      'At address, feel your weight on the inside of your trail foot, and keep it there.',
      'Start the backswing by turning your trail hip pocket behind you, not sideways.',
      'Your head can move a little, but it should stay inside your trail foot.',
      'At the top, feel pressure in your trail heel, not on the outside of the trail foot.',
    ],
    drill: 'Wall or bag drill: put a golf bag just outside your trail hip. Make backswings without bumping it. Ten slow reps, then hit five balls.',
  },
  {
    id: 'reverse_pivot', title: 'Reverse pivot (weight stays on lead side at top)', area: 'Backswing', priority: 2, view: 'face-on',
    severity: m => Math.max(ramp(m.hipSwayTop, 0.12, 0.3), ramp(m.headSwayTop, 0.15, 0.35)),
    cue: 'Load into your trail side going back.',
    why: 'At the top, your body moves toward the target instead of loading behind the ball. Then it has to fall backwards in the downswing. That gives weak slices, tops and fat shots.',
    steps: [
      'Feel your chest turn over your trail leg in the backswing.',
      'At the top, your trail hip should feel loaded, like sitting into it.',
      'Your lead shoulder should go down and across, not up.',
    ],
    drill: 'Step drill: start with feet together, step the trail foot back as you swing back, then step toward the target as you come down.',
  },
  {
    id: 'restricted_turn', title: 'Restricted shoulder turn (the locked feeling)', area: 'Backswing', priority: 3, view: 'face-on',
    severity: m => ramp(-(m.shoulderTurn ?? NaN), -55, -30),
    cue: 'Turn your back to the target.',
    why: 'Your shoulders stop turning early, so the arms try to finish the backswing alone. You feel locked and short, and you rush from the top to make up for it.',
    steps: [
      'Flare your trail foot out about twenty degrees. It frees the hips straight away.',
      'Let your lead heel come up slightly if you need it. That is fine for a twenty handicap.',
      'Feel your lead shoulder move under your chin.',
      'At the top, your back should face the target.',
    ],
    drill: 'Cross-arm turn: arms across your chest, in golf posture, turn until your lead shoulder points at the ball. Ten slow reps, then swing with the same feeling.',
  },
  {
    id: 'restricted_hips', title: 'Hips not turning', area: 'Backswing', priority: 3, view: 'face-on',
    severity: m => ramp(-(m.hipTurn ?? NaN), -20, -8),
    cue: 'Let the hips turn. Trail pocket goes back.',
    why: 'Locked hips cap how far your shoulders can turn. That causes the stiff, locked feeling and a short swing.',
    steps: [
      'Flare your trail foot out.',
      'Feel your trail hip pocket move back and behind you.',
      'Let your lead knee point slightly behind the ball at the top.',
    ],
    drill: 'Belt-buckle drill: turn your belt buckle to face behind the ball at the top. Ten slow reps.',
  },
  {
    id: 'short_backswing', title: "You don't finish your backswing", area: 'Backswing', priority: 3, view: 'any',
    severity: m => ramp(-(m.backswingLength ?? NaN), -0.2, 0.15),
    cue: 'Finish the backswing. Pause at the top.',
    why: 'Your hands stop low, so the swing is cut short. The downswing starts before the coil is complete, and that leads straight to rushing.',
    steps: [
      'Feel your lead arm go up and across until your hands are above your trail shoulder.',
      'Let the club set: your wrists hinge so the shaft points at the sky halfway back.',
      'Count one-two on the way back and only start down on three.',
    ],
    drill: 'Pump drill: swing to the top, stop and hold for one second, then hit. Five balls in a row.',
  },
  {
    id: 'rushed_backswing', title: 'Rushing the backswing', area: 'Tempo', priority: 4, view: 'any',
    severity: m => ramp(-(m.backswingTime ?? NaN), -0.62, -0.45),
    cue: 'Slow and smooth going back.',
    why: 'Your backswing is very fast. There is no time to turn and set the club, and the arms take over.',
    steps: ['Say "one-and" on the way back and "two" at impact.', 'The first two feet of the takeaway should feel slow and wide.'],
    drill: 'Tempo count: hit ten balls saying "one-and-two" out loud.',
  },
  {
    id: 'rushed_transition', title: 'Rushing from the top', area: 'Tempo', priority: 4, view: 'any',
    severity: m => ramp(-(m.tempo ?? NaN), -2.4, -1.7),
    cue: 'Let it finish going back, then go.',
    why: 'Your downswing starts before the backswing has finished, so your tempo is out of balance. Good players are about three to one: three counts back, one count down. Rushing throws the club out and over, which is another path to the shank.',
    steps: [
      'Feel a tiny pause at the top, as if the club changes direction on its own.',
      'Start down with your lower body, a small shift toward the target, not with your hands.',
      'Keep your grip pressure light, about four out of ten.',
      'Count "one, two, three" back and "four" through.',
    ],
    drill: 'Pause-at-top drill: swing to the top, hold one full second, then swing through. Do this for ten balls, then ten normal swings with the same rhythm.',
  },

  {
    id: 'stop_start', title: 'Stop-start rhythm: slow back, pause, then hit from the top', area: 'Tempo', priority: 4, view: 'any',
    severity: m => Math.max(ramp(m.tempo, 4.3, 6.5), ramp(m.pauseTop, 0.35, 0.7)),
    cue: 'One smooth motion. Back and through, no stop at the top.',
    why: 'Your backswing is slow and the hands stop at the top, then the downswing is fired very fast. That makes the change of direction a jerk with the hands and arms, which feels rushed, throws the club out, and leaves the body behind. Good rhythm is about three counts back to one count down, in one flowing motion.',
    steps: [
      'Swing back a little more freely. Do not draw it back in slow motion.',
      'Let the club change direction while it is still finishing going back. There is no full stop at the top.',
      'Start down with a small shift of pressure into your lead foot, then let the arms fall.',
      'Keep your grip pressure light so the club can flow.',
    ],
    drill: 'Continuous swings: make three swings back and through without stopping, brushing the grass, then hit a ball with the same rhythm. Or hum a steady "one, two, three ... four".',
  },
  // ---------------- DOWNSWING / IMPACT (shank chain) ----------------
  {
    id: 'early_extension', title: 'Early extension: hips move toward the ball', area: 'Downswing', priority: 1.5, view: 'down-the-line',
    severity: m => Math.max(ramp(m.hipsTowardBall, 0.07, 0.2), ramp(m.postureLoss, 7, 15)),
    shank: true,
    cue: 'Keep your backside back on the line through impact.',
    why: 'In the downswing, your hips push toward the ball and your body stands up. That moves the whole club, hosel first, closer to the ball. It is the number one cause of shanks.',
    steps: [
      'At address, imagine a wall touching your backside.',
      'In the backswing, keep your trail cheek on that wall.',
      'In the downswing, move your lead cheek back to the wall while you turn. Your hips go back and around, not forward.',
      'Stay in your posture until the ball is gone. Your chest stays down through impact.',
    ],
    drill: 'Chair or bag drill: put a chair or golf bag just touching your backside at address. Hit half shots keeping contact with it through impact. Do fifteen reps.',
  },
  {
    id: 'hands_out', title: 'Hands thrown out toward the ball', area: 'Downswing', priority: 1.5, view: 'down-the-line',
    severity: m => ramp(m.handsOutImpact, 0.2, 0.4),
    shank: true,
    cue: 'Hands stay close. Swing them past your trail pocket.',
    why: 'At impact your hands are further from your body than at address. The club moves out toward the ball, so the hosel hits it. This is the direct mechanism of a shank.',
    steps: [
      'Feel the downswing start with the trail elbow dropping toward your trail hip.',
      'Your hands should brush past your trail pocket on the way down.',
      'Feel like you swing the club out to the right, but from the inside, with your hands close to your body.',
      'Keep your arms soft. Tension pushes them out.',
    ],
    drill: 'Two-ball (or headcover) drill: put a headcover 3 centimetres outside the ball. Hit balls without touching the headcover. If you shank, you hit it. Twenty balls.',
  },
  {
    id: 'head_toward_ball', title: 'Falling toward the ball (onto your toes)', area: 'Downswing', priority: 2, view: 'down-the-line',
    severity: m => ramp(m.headTowardBall, 0.08, 0.2),
    shank: true,
    cue: 'Weight in your heels through impact.',
    why: 'Your head and chest move toward the ball, which means your weight is going onto your toes. The club moves out with you, which leads to shanks.',
    steps: [
      'At address, feel your weight in the middle of your feet.',
      'In the downswing, feel pressure move into your lead heel.',
      'Finish balanced. You should be able to lift your lead toes at the finish.',
    ],
    drill: 'Toes-up swings: hit half shots with your toes slightly lifted inside your shoes. Shanks disappear when your weight is in your heels.',
  },
  {
    id: 'stand_up', title: 'Standing up before impact', area: 'Downswing', priority: 2, view: 'down-the-line',
    severity: m => ramp(m.postureLoss, 8, 16) * (ramp(m.hipsTowardBall, 0.07, 0.2) > 0 ? 0 : 1),
    cue: 'Stay in your posture until the ball is gone.',
    why: 'Your spine angle gets more upright before impact. The arms have to throw the club to reach the ball.',
    steps: ['Keep your chest pointing at the ball through impact.', 'Feel like you turn your chest over the ball, not up and away.'],
    drill: 'Hold-your-angle drill: hit half shots and freeze at impact. Check that your back angle matches address.',
  },
  {
    id: 'head_dip', title: 'Head drops in the downswing', area: 'Downswing', priority: 4, view: 'face-on',
    severity: m => ramp(m.headHeightImpact, 0.1, 0.22),
    cue: 'Stay level. Same height through impact.',
    why: 'Your head drops toward the ground, which changes the low point and gives fat shots.',
    steps: ['Keep a little more space under your chin.', 'Feel your chest rotate rather than squat down.'],
    drill: 'Shadow line: put a club on the ground along your head shadow and keep it level through your swings.',
  },
  {
    id: 'head_lift', title: 'Head lifts in the downswing', area: 'Downswing', priority: 4, view: 'face-on',
    severity: m => ramp(-(m.headHeightImpact ?? NaN), 0.1, 0.22),
    cue: 'Stay down through the ball.',
    why: 'Your head rises before impact, which leads to thin and topped shots.',
    steps: ['Keep watching the back of the ball until after it is gone.', 'Feel your trail shoulder go down and under through impact.'],
    drill: 'Look-at-the-tee drill: after impact, keep looking at the tee for one second.',
  },
  {
    id: 'hanging_back', title: 'Hanging back at impact', area: 'Downswing', priority: 3, view: 'face-on',
    severity: m => ramp(-(m.hipShiftImpact ?? NaN), 0.0, 0.2),
    cue: 'Shift into your lead side, then turn.',
    why: 'At impact your weight is still on your trail side. The low point moves behind the ball: fat, thin and flipped shots.',
    steps: [
      'Start the downswing by pressing into your lead foot.',
      'Feel your lead hip move over your lead foot before you turn hard.',
      'At impact your belt buckle should be ahead of the ball.',
    ],
    drill: 'Step-through drill: after impact, walk your trail foot through toward the target.',
  },
  {
    id: 'lunging', title: 'Head lunges ahead of the ball', area: 'Downswing', priority: 4, view: 'face-on',
    severity: m => ramp(m.headImpact, 0.12, 0.3),
    cue: 'Head stays behind the ball at impact.',
    why: 'Your head moves toward the target before impact. Your spine tilts the wrong way and the club comes in steep.',
    steps: ['Let the hips shift, but keep your head behind the ball until after impact.'],
    drill: 'Hit with a ball or tee in front of your face as a reference, keeping your head behind it.',
  },
  {
    id: 'poor_finish', title: 'Not finishing / off balance', area: 'Finish', priority: 5, view: 'face-on',
    severity: m => ramp(-(m.finishBalance ?? NaN), 0.3, 0.6),
    cue: 'Finish tall on your lead foot. Hold it for three seconds.',
    why: 'Your weight never gets fully onto the lead foot. A full, balanced finish is a sign that the sequence was right.',
    steps: ['Finish with your belt buckle facing the target.', 'Your trail foot should be up on its toe.', 'Hold the pose until the ball lands.'],
    drill: 'Hold-the-finish: every ball, hold your finish for a count of three.',
  },
];

export const FAULT_BY_ID = Object.fromEntries(FAULTS.map(f => [f.id, f]));

export function detectFaults(view, m) {
  const out = [];
  for (const f of FAULTS) {
    if (f.view !== 'any' && f.view !== view) continue;
    const sev = f.severity(m);
    if (sev > 0.05) out.push({ id: f.id, severity: +sev.toFixed(2) });
  }
  out.sort((a, b) => rank(a) - rank(b));
  return out;
}
// lower = more important to fix first: priority first, then severity
const rank = f => FAULT_BY_ID[f.id].priority - f.severity * 1.5;

export function swingScore(faults) {
  let s = 100;
  for (const f of faults) s -= f.severity * (FAULT_BY_ID[f.id].priority <= 2 ? 16 : 10);
  return Math.max(0, Math.round(s));
}

// Choose the single most important fix across many swings.
export function sessionPriority(swings) {
  const agg = {};
  for (const s of swings) for (const f of s.faults || []) {
    const a = agg[f.id] || (agg[f.id] = { id: f.id, count: 0, sev: 0 });
    a.count++; a.sev += f.severity;
  }
  const n = swings.length || 1;
  const list = Object.values(agg).map(a => {
    const freq = a.count / n, avg = a.sev / a.count;
    const score = freq * (0.5 + avg) / FAULT_BY_ID[a.id].priority;
    return { ...a, freq, avg, score };
  }).filter(a => a.freq >= 0.3 || a.count >= 3).sort((x, y) => y.score - x.score);
  return list;
}

export const GRIP_LESSON = {
  id: 'grip', title: 'Grip check', area: 'Setup',
  why: 'The camera cannot read your fingers reliably, so let us check the grip together.',
  steps: [
    'Lead hand first. The grip runs from the base of your little finger across the middle of your index finger, in the fingers, not the palm.',
    'Close the lead hand. Looking down, you should see two to three knuckles. The V between thumb and index finger points at your trail shoulder.',
    'Trail hand: the lifeline of your trail palm covers your lead thumb. That V also points at your trail shoulder.',
    'Grip pressure is four out of ten. Tight hands lock the arms and wrists and add to that locked feeling.',
    'For a close look, take a photo of your grip from the front and send it to Claude.',
  ],
  drill: 'Grip-and-hover: grip, hold the club out horizontally for five seconds, and check the pressure stays light.',
};
