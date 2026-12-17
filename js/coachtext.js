// Plain-language coaching layer: languages, voice prompts, metric explanations in real
// units (cm from the golfer's height), per-position voice walkthrough and summary.
// Pure module (no DOM) so it can be tested in Node.
import { FAULT_TEXT } from './coachtext-faults.js';
import { METRICS, metricStatus } from './engine.js';

export const LANGS = { en: 'English', bg: 'Български' };
export const VOICE_LANG = { en: 'en', bg: 'bg' };

export function faultText(id, lang = 'en') {
  const t = FAULT_TEXT[id] || {};
  return { ...(t.en || {}), ...(t[lang] || {}) };
}

export const POS_NAMES = {
  en: { address: 'Address', takeaway: 'Takeaway', halfBack: 'Halfway back', armParallel: 'Arm parallel', top: 'Top', halfDown: 'Delivery', impact: 'Impact', followThrough: 'Follow-through', finish: 'Finish', rhythm: 'Rhythm' },
  bg: { address: 'Стойка', takeaway: 'Начало', halfBack: 'Половин назад', armParallel: 'Ръка хоризонтално', top: 'Горе', halfDown: 'Спускане', impact: 'Удар', followThrough: 'Изпращане', finish: 'Финал', rhythm: 'Ритъм' },
};

// ---- voice prompts ----
export const S = {
  en: {
    cameraReady: 'Camera ready. Make sure I can see your whole body. Then hit balls. I will catch every swing.',
    practice: c => `Practice time. Think only about this. ${c} Take your address when you are ready.`,
    swingN: n => `Swing ${n}.`,
    score: s => `Score ${s}.`,
    partial: 'Part of the swing was not filmed.',
    rhythm: v => `Rhythm ${v} to 1.`,
    good: 'Good swing.',
    noFaults: 'No big faults. Nice one.',
    gotIt: 'Yes! That is it. Do the same again.',
    summary: (k, n, title, cue) => `In ${k} of your last ${n} swings: ${title}. ${cue}`,
    summaryEnd: 'Open the Coach tab. I will take you through the fix.',
    noPattern: n => `${n} swings. No repeating faults. Great session.`,
    quickCheck: 'Quick check.',
    sessionSummary: 'Session summary.',
    feet: 'Step back. I need to see your feet.',
    head: 'Move back a little. I cannot see your head.',
    nobody: 'I cannot see you. Step into the picture.',
    lessonIntro: t => `Let us fix this. ${t}.`,
    hitFive: c => `Hit five balls. Think only this. ${c}`,
    voiceTest: 'This is how I sound.',
    walkIntro: 'Let us look at this swing together.',
    walkFix: (t, c) => `Your number one fix: ${t}. Swing thought: ${c}`,
    walkGood: 'This swing has no big faults. Keep this feeling.',
    walkPartial: 'Part of this swing was not filmed. I can only talk about what I can see.',
    stepLabel: (i, n) => `Step ${i} of ${n}`,
    whatHappens: 'What is happening',
    drill: 'Drill',
    thought: 'Your one swing thought',
    noVoice: 'No Bulgarian voice on this phone. Install it: Settings, Accessibility, Spoken Content, Voices, Bulgarian.',
  },
  bg: {
    cameraReady: 'Камерата е готова. Уверете се, че виждам цялото ви тяло. После удряйте топки. Ще хвана всеки замах.',
    practice: c => `Време за тренировка. Мислете само за това. ${c} Заемете стойка, когато сте готов.`,
    swingN: n => `Замах ${n}.`,
    score: s => `Оценка ${s}.`,
    partial: 'Част от замаха не е заснета.',
    rhythm: v => `Ритъм ${v} към 1.`,
    good: 'Добър замах.',
    noFaults: 'Няма големи грешки. Браво.',
    gotIt: 'Да! Точно така. Направете го пак.',
    summary: (k, n, title, cue) => `В ${k} от последните ${n} замаха: ${title}. ${cue}`,
    summaryEnd: 'Отворете раздела Треньор. Ще ви преведа през поправката.',
    noPattern: n => `${n} замаха. Няма повтарящи се грешки. Отлична тренировка.`,
    quickCheck: 'Бърза проверка.',
    sessionSummary: 'Обобщение на тренировката.',
    feet: 'Отстъпете назад. Трябва да виждам краката ви.',
    head: 'Отстъпете малко назад. Не виждам главата ви.',
    nobody: 'Не ви виждам. Влезте в кадъра.',
    lessonIntro: t => `Да поправим това. ${t}.`,
    hitFive: c => `Ударете пет топки. Мислете само за това. ${c}`,
    voiceTest: 'Ето как звуча.',
    walkIntro: 'Нека разгледаме този замах заедно.',
    walkFix: (t, c) => `Поправка номер едно: ${t}. Мисъл за замаха: ${c}`,
    walkGood: 'Този замах няма големи грешки. Запазете това усещане.',
    walkPartial: 'Част от замаха не е заснета. Говоря само за това, което виждам.',
    stepLabel: (i, n) => `Стъпка ${i} от ${n}`,
    whatHappens: 'Какво се случва',
    drill: 'Упражнение',
    thought: 'Вашата една мисъл за замаха',
    noVoice: 'Няма български глас на телефона. Инсталирайте го: Настройки, Достъпност, Изговорено съдържание, Гласове, Български.',
  },
};
export const say = (lang, key, ...a) => { const v = (S[lang] || S.en)[key] ?? S.en[key]; return typeof v === 'function' ? v(...a) : v; };

// ---- real units ----
// Average body proportions: shoulder-joint width ~0.21 x height, shoulder-to-hip ~0.29 x height.
const KIND = {
  sw: ['headSwayTop', 'hipSwayTop', 'hipShiftImpact', 'headImpact', 'finishBalance'],
  torso: ['backswingLength', 'headHeightImpact', 'handsReach', 'hipsTowardBall', 'handsOutImpact', 'headTowardBall', 'headHeightTop', 'handPathGap', 'hipMidTowardBall', 'buttVsBallP3'],
  pct: ['handsBodyDelivery', 'transitionShare'],
  deg: ['shaftPlaneAddress', 'shaftTop', 'shaftP6vsPlane', 'armShaft_armParallel', 'armShaft_top', 'armShaft_halfDown', 'shaftLeanAddress', 'shaftLeanImpact', 'shoulderTurn', 'hipTurn', 'xFactor', 'spineAddress', 'spineImpact', 'postureLoss', 'kneeFlex', 'trailKneeTop'],
  s: ['backswingTime', 'downswingTime', 'pauseTop'],
  ratio: ['tempo'],
  x: ['stanceWidth'],
};
const kindOf = k => Object.keys(KIND).find(c => KIND[c].includes(k)) || 'x';
export function toUnits(key, v, heightCm = 178) {
  const kind = kindOf(key);
  if (kind === 'sw') return { v: v * 0.21 * heightCm, unit: 'cm' };
  if (kind === 'torso') return { v: v * 0.29 * heightCm, unit: 'cm' };
  if (kind === 'deg') return { v, unit: '°' };
  if (kind === 's') return { v, unit: 's' };
  if (kind === 'ratio') return { v, unit: ':1' };
  if (kind === 'pct') return { v: v * 100, unit: '%' };
  return { v, unit: '×' };
}
const UNIT_WORDS = {
  en: { cm: 'centimetres', '°': 'degrees', s: 'seconds', ':1': 'to 1', '×': 'times your shoulder width', '%': 'percent' },
  bg: { cm: 'сантиметра', '°': 'градуса', s: 'секунди', ':1': 'към 1', '×': 'пъти ширината на раменете', '%': 'процента' },
};
// display: "9 cm", speech: "9 centimetres"; abs = drop sign (direction is said in words)
export function fmtMetric(key, v, { heightCm = 178, lang = 'en', speech = false, abs = false } = {}) {
  const u = toUnits(key, v, heightCm);
  let x = abs ? Math.abs(u.v) : u.v;
  const dp = u.unit === 'cm' || u.unit === '°' || u.unit === '%' ? 0 : u.unit === 's' ? (Math.abs(x) < 1 ? 2 : 1) : 1;
  let txt = x.toFixed(dp);
  if (lang === 'bg') txt = txt.replace('.', ',');
  if (speech) return `${txt} ${(UNIT_WORDS[lang] || UNIT_WORDS.en)[u.unit]}`;
  const unit = lang === 'bg' ? ({ cm: 'см', s: 'с' }[u.unit] || u.unit) : u.unit;
  return u.unit === ':1' ? `${txt}:1` : u.unit === '×' ? `${txt}×` : u.unit === '%' ? `${txt}%` : `${txt}${u.unit === '°' ? '°' : ' ' + unit}`;
}
export function fmtIdeal(key, { heightCm = 178, lang = 'en' } = {}) {
  const m = METRICS[key]; if (!m) return '';
  const [a, b] = m.ideal.map(v => fmtMetric(key, v, { heightCm, lang }));
  return `${a} … ${b}`;
}

// ---- metric names + one-line explanations ----
export const METRIC_TEXT = {
  en: {
    tempo: ['Rhythm (back : down)', 'Backswing time compared with downswing time. Good players: about 3 to 1.'],
    backswingTime: ['Backswing time', 'From the start of the swing to the top. Good players: about 0.8 seconds.'],
    downswingTime: ['Downswing time', 'From the top to the ball. Good players: about 0.3 seconds.'],
    backswingLength: ['Backswing length', 'How high your hands are above your shoulders at the top.'],
    pauseTop: ['Stop at the top', 'How long your hands stop at the top. A very short pause is fine.'],
    stanceWidth: ['Stance width', 'Distance between your feet, compared with your shoulders. Good: about shoulder width.'],
    headSwayTop: ['Head move (backswing)', 'Sideways head move from address to the top. Minus = away from the target.'],
    hipSwayTop: ['Hip slide (backswing)', 'Sideways hip move from address to the top. Your hips must turn, not slide.'],
    shoulderTurn: ['Shoulder turn (estimate)', 'How far your shoulders turn by the top. One camera can only estimate this.'],
    hipTurn: ['Hip turn (estimate)', 'How far your hips turn by the top. One camera can only estimate this.'],
    xFactor: ['Coil (estimate)', 'Shoulder turn minus hip turn. More coil = more stored power.'],
    hipShiftImpact: ['Weight shift at impact', 'How far your hips move toward the target by impact. Good: a few cm forward.'],
    headImpact: ['Head at impact', 'Sideways head move from address to impact. Plus = toward the target.'],
    headHeightImpact: ['Head drop at impact', 'How much your head goes down from address to impact. Plus = down.'],
    finishBalance: ['Finish balance', 'Hips over the front foot at the finish. 0 = right over it.'],
    spineAddress: ['Forward bend at address', 'How far you bend forward from the hips. Good: 30 to 45 degrees.'],
    spineImpact: ['Forward bend at impact', 'Your forward bend at impact. It should stay close to address.'],
    postureLoss: ['Standing up (impact)', 'How many degrees you stand up between address and impact. Good: less than 6.'],
    handsReach: ['Hand position at address', 'Hands in front of your shoulders. Too far = reaching. Too close = crowded.'],
    kneeFlex: ['Knee bend at address', '180 degrees = straight legs. Good: about 145 to 165.'],
    trailKneeTop: ['Back knee at the top', 'Keep some bend in your back knee. Straight = posture lost.'],
    hipsTowardBall: ['Hips toward ball (impact)', 'How far your hips move toward the ball by impact. The main shank check.'],
    handsOutImpact: ['Hands out at impact', 'How much further from your body your hands are at impact than at address. Shank check.'],
    handsBodyDelivery: ['Hands close to the body on the way down', 'How far your hands are from your body halfway down, compared with address. 100% = as far as at address. Good: well under 100%: the hands come in and pass the right front pocket.'],
    hipMidTowardBall: ['Hip middle toward the ball', 'The middle of your hips, from address to impact. It moves a little toward the ball when your hips turn, even with good posture. The seat check (the line above) is the real test.'],
    shaftPlaneAddress: ['Shaft angle at address', 'The angle of the club shaft to the ground, as the camera sees it. The dashed shaft line is drawn from it.'],
    buttVsBallP3: ['Grip end halfway back', 'When your lead arm is level, the grip end of the club should point at the ball line. Plus = it points beyond the ball (flat). Minus = toward your toes (steep).'],
    shaftTop: ['Shaft at the top', 'Angle of the shaft to the ground at the top. 0 = level (a full swing). A shorter swing has a bigger number.'],
    shaftP6vsPlane: ['Shaft halfway down', 'The shaft halfway down, compared with the shaft line at address. Plus = steeper (over the top). Minus = flatter (from inside). Good: on the line or a little flatter.'],
    armShaft_armParallel: ['Wrist hinge halfway back', 'Angle between your lead arm and the shaft when the arm is level. Coaches want about 90 degrees (an L shape).'],
    armShaft_top: ['Wrist hinge at the top', 'Angle between your lead arm and the shaft at the top.'],
    armShaft_halfDown: ['Lag halfway down', 'Angle between your lead arm and the shaft halfway down. A small angle = the wrists keep their hinge. A big angle = you throw the club early (cast).'],
    shaftLeanAddress: ['Shaft lean at address', 'From the front: is the grip ahead of the club head? Plus = hands ahead.'],
    shaftLeanImpact: ['Shaft lean at impact', 'From the front, at impact: plus = hands ahead of the club head (good with irons). Minus = the club head passes the hands (flip).'],
    handPathGap: ['Downswing path vs backswing path', 'Where your hands come down, compared with where they went up. Plus = further out (over the top). Good: the same line or a little inside.'],
    transitionShare: ['Start of the downswing', 'How much of the downswing time you use from the top to halfway down. Little = you throw the club from the top. Good: most of the time, a smooth start.'],
    headTowardBall: ['Head toward ball (impact)', 'Head move toward the ball. It shows weight going onto your toes.'],
    headHeightTop: ['Head drop at the top', 'How much your head goes down in the backswing. Plus = down.'],
  },
  bg: {
    tempo: ['Ритъм (назад : надолу)', 'Времето на замаха назад спрямо замаха надолу. Добрите играчи: около 3 към 1.'],
    backswingTime: ['Време назад', 'От началото на замаха до горе. Добрите играчи: около 0,8 секунди.'],
    downswingTime: ['Време надолу', 'От горе до топката. Добрите играчи: около 0,3 секунди.'],
    backswingLength: ['Дължина на замаха назад', 'Колко високо над раменете са ръцете горе.'],
    pauseTop: ['Спиране горе', 'Колко дълго ръцете спират горе. Съвсем кратка пауза е нормална.'],
    stanceWidth: ['Ширина на стойката', 'Разстоянието между стъпалата спрямо раменете. Добре: около ширината на раменете.'],
    headSwayTop: ['Движение на главата (назад)', 'Странично движение на главата от стойката до горе. Минус = от целта.'],
    hipSwayTop: ['Плъзгане на таза (назад)', 'Странично движение на таза от стойката до горе. Тазът трябва да се върти, не да се плъзга.'],
    shoulderTurn: ['Завъртане на раменете (оценка)', 'Колко се завъртат раменете до горе. С една камера това е само оценка.'],
    hipTurn: ['Завъртане на таза (оценка)', 'Колко се завърта тазът до горе. С една камера това е само оценка.'],
    xFactor: ['Навиване (оценка)', 'Завъртане на раменете минус таза. Повече навиване = повече сила.'],
    hipShiftImpact: ['Прехвърляне на тежестта', 'Колко тазът се мести към целта до удара. Добре: няколко см напред.'],
    headImpact: ['Глава при удара', 'Странично движение на главата от стойката до удара. Плюс = към целта.'],
    headHeightImpact: ['Спадане на главата при удара', 'Колко главата слиза от стойката до удара. Плюс = надолу.'],
    finishBalance: ['Равновесие на финала', 'Тазът над предния крак на финала. 0 = точно над него.'],
    spineAddress: ['Наклон напред при стойката', 'Колко се навеждате напред от таза. Добре: 30 до 45 градуса.'],
    spineImpact: ['Наклон напред при удара', 'Наклонът ви при удара. Трябва да остане близо до стойката.'],
    postureLoss: ['Изправяне (удар)', 'С колко градуса се изправяте от стойката до удара. Добре: под 6.'],
    handsReach: ['Позиция на ръцете при стойката', 'Ръцете пред раменете. Твърде далече = посягане. Твърде близо = притискане.'],
    kneeFlex: ['Свиване на коленете', '180 градуса = прави крака. Добре: около 145 до 165.'],
    trailKneeTop: ['Задно коляно горе', 'Задното коляно остава леко свито. Право = загуба на стойката.'],
    hipsTowardBall: ['Таз към топката (удар)', 'Колко тазът тръгва към топката до удара. Основната проверка за шанк.'],
    handsOutImpact: ['Ръце навън при удара', 'Колко по-далече от тялото са ръцете при удара спрямо стойката. Проверка за шанк.'],
    handsBodyDelivery: ['Ръцете близо до тялото надолу', 'Колко далече от тялото са ръцете по средата на замаха надолу, спрямо стойката. 100% = колкото при стойката. Добре: много под 100%: ръцете влизат навътре и минават покрай десния преден джоб.'],
    hipMidTowardBall: ['Средата на таза към топката', 'Средата на таза от стойката до удара. Тя се движи малко към топката, когато тазът се завърта, дори при добра стойка. Истинската проверка е линията зад седалището.'],
    shaftPlaneAddress: ['Ъгъл на стика в стойката', 'Ъгълът на стика спрямо земята, както го вижда камерата. От него се чертае пунктираната линия на стика.'],
    buttVsBallP3: ['Краят на дръжката по средата назад', 'Когато водещата ръка е хоризонтална, краят на дръжката трябва да сочи линията на топката. Плюс = сочи отвъд топката (плоско). Минус = към пръстите на краката (стръмно).'],
    shaftTop: ['Стикът горе', 'Ъгълът на стика спрямо земята горе. 0 = хоризонтален (пълен замах). При по-къс замах числото е по-голямо.'],
    shaftP6vsPlane: ['Стикът по средата надолу', 'Стикът по средата надолу спрямо линията на стика в стойката. Плюс = по-стръмно (отгоре-навън). Минус = по-плоско (отвътре). Добре: на линията или малко по-плоско.'],
    armShaft_armParallel: ['Сгъване на китките по средата назад', 'Ъгълът между водещата ръка и стика, когато ръката е хоризонтална. Треньорите искат около 90 градуса (буква L).'],
    armShaft_top: ['Сгъване на китките горе', 'Ъгълът между водещата ръка и стика горе.'],
    armShaft_halfDown: ['Задържане на ъгъла надолу', 'Ъгълът между водещата ръка и стика по средата надолу. Малък ъгъл = китките пазят сгъването. Голям ъгъл = хвърляте стика рано.'],
    shaftLeanAddress: ['Наклон на стика в стойката', 'Отпред: дръжката пред главата на стика ли е? Плюс = ръцете са напред.'],
    shaftLeanImpact: ['Наклон на стика в удара', 'Отпред, в удара: плюс = ръцете са пред главата на стика (добре при айръните). Минус = главата задминава ръцете (флип).'],
    handPathGap: ['Път на ръцете надолу спрямо нагоре', 'Къде слизат ръцете спрямо там, където са се качили. Плюс = по-навън (отгоре-навън). Добре: по същата линия или малко навътре.'],
    transitionShare: ['Началото на замаха надолу', 'Колко от времето надолу отива от горе до средата. Малко = хвърляте стика отгоре. Добре: повечето време, плавно начало.'],
    headTowardBall: ['Глава към топката (удар)', 'Движение на главата към топката. Показва тежест на пръстите.'],
    headHeightTop: ['Спадане на главата горе', 'Колко главата слиза при замаха назад. Плюс = надолу.'],
  },
};
export const metricName = (k, lang) => ((METRIC_TEXT[lang] || METRIC_TEXT.en)[k] || METRIC_TEXT.en[k] || [k])[0];
export const metricWhat = (k, lang) => ((METRIC_TEXT[lang] || METRIC_TEXT.en)[k] || METRIC_TEXT.en[k] || ['', ''])[1];

// ---- per-position walkthrough sentences ----
// {v} = value in spoken units. lo/hi = below/above the good range.
const NARR = {
  en: {
    spineAddress: { pos: 'address', good: 'Good posture. You bend forward about {v}.', lo: 'You stand quite upright. You bend forward only {v}. Bend a little more from your hips.', hi: 'You bend over a lot, {v}. Stand a little taller.' },
    kneeFlex: { pos: 'address', good: 'Your knees have a good, soft bend.', lo: 'Your knees bend a lot. Stand a little taller.', hi: 'Your legs are almost straight. Soften your knees a little.' },
    handsReach: { pos: 'address', good: 'Your hands hang in a good place, under your chin.', lo: 'Your hands are close to your body. Your arms can get crowded. That can cause a shank.', hi: 'Your hands are far in front of you. You reach for the ball.' },
    stanceWidth: { pos: 'address', good: 'Your feet are about shoulder width. Good.', lo: 'Your feet are close together. Make the stance a little wider.', hi: 'Your feet are wide apart. Bring them in a little.' },
    backswingLength: { pos: 'top', good: 'At the top your hands are well above your shoulders. Good length.', lo: 'At the top your hands are only {v} above your shoulders. The backswing is short.', hi: 'Your backswing is very long.' },
    headSwayTop: { pos: 'top', good: 'Your head stays steady in the backswing.', lo: 'Your head moves {v} away from the target. Try to keep it within 4 centimetres.', hi: 'Your head moves {v} toward the target at the top.' },
    hipSwayTop: { pos: 'top', good: 'Your hips turn without sliding.', lo: 'Your hips slide {v} away from the target. They must turn, not slide.', hi: 'Your hips move {v} toward the target at the top. Load into your back leg.' },
    shoulderTurn: { pos: 'top', good: 'Your shoulder turn looks full.', lo: 'Your shoulders turn only about {v}. Turn your back to the target.' },
    pauseTop: { pos: 'top', good: 'Smooth change of direction at the top.', hi: 'Your hands stop at the top for {v}. Keep the motion flowing.' },
    hipsTowardBall: { pos: 'impact', good: 'Your hips stay back at impact. Good, no early extension.', lo: 'Your hips stay back at impact. Good.', hi: 'Your seat moves {v} toward the ball by impact. You stand up out of your posture. That can cause shanks.' },
    postureLoss: { pos: 'impact', good: 'You keep your posture through impact.', lo: 'You keep your posture through impact.', hi: 'You stand up {v} between address and impact.' },
    handsBodyDelivery: { pos: 'halfDown', good: 'On the way down your hands come in close to your body. Good.', hi: 'On the way down your hands stay far from your body ({v} of the address gap). They do not pass your right front pocket.' },
    handPathGap: { pos: 'halfDown', good: 'Your hands come down on or inside the way they went up. Good.', hi: 'Your hands come down {v} further out than they went up. That is over the top.' },
    handsOutImpact: { pos: 'impact', good: 'Your hands come back close to your body.', lo: 'Your hands come back close to your body.', hi: 'Your hands are {v} further out at impact than at address. That is shank risk.' },
    headTowardBall: { pos: 'impact', hi: 'Your head moves {v} toward the ball. Your weight goes onto your toes.' },
    hipShiftImpact: { pos: 'impact', good: 'Your weight moves onto your front side. Good.', lo: 'Your weight stays back at impact.', hi: 'Your hips slide {v} toward the target. That is too much slide.' },
    headHeightImpact: { pos: 'impact', lo: 'Your head lifts {v} at impact.', hi: 'Your head drops {v} at impact.' },
    finishBalance: { pos: 'finish', good: 'Good, balanced finish over your front foot.', lo: 'At the finish your weight is still back. Finish on your front foot.' },
    tempo: { pos: 'rhythm', good: 'Your rhythm is {v}. Good.', lo: 'Your rhythm is {v}. You rush the start of the downswing.', hi: 'Your rhythm is {v}. The backswing is slow and the downswing is very quick.' },
  },
  bg: {
    spineAddress: { pos: 'address', good: 'Добра стойка. Навеждате се напред около {v}.', lo: 'Стоите доста изправен. Навеждате се само {v}. Наведете се малко повече от таза.', hi: 'Навеждате се много, {v}. Изправете се малко.' },
    kneeFlex: { pos: 'address', good: 'Коленете са добре, меко свити.', lo: 'Коленете са много свити. Изправете се малко.', hi: 'Краката са почти прави. Свийте леко коленете.' },
    handsReach: { pos: 'address', good: 'Ръцете висят на добро място, под брадичката.', lo: 'Ръцете са близо до тялото. Може да нямат място. Това води до шанк.', hi: 'Ръцете са далече пред вас. Посягате към топката.' },
    stanceWidth: { pos: 'address', good: 'Стъпалата са на ширината на раменете. Добре.', lo: 'Стъпалата са близо едно до друго. Разширете леко стойката.', hi: 'Краката са много раздалечени. Приберете ги малко.' },
    backswingLength: { pos: 'top', good: 'Горе ръцете са високо над раменете. Добра дължина.', lo: 'Горе ръцете са само {v} над раменете. Замахът назад е къс.', hi: 'Замахът назад е много дълъг.' },
    headSwayTop: { pos: 'top', good: 'Главата остава стабилна при замаха назад.', lo: 'Главата се мести {v} встрани от целта. Опитайте да е под 4 сантиметра.', hi: 'Главата се мести {v} към целта горе.' },
    hipSwayTop: { pos: 'top', good: 'Тазът се върти, без да се плъзга.', lo: 'Тазът се плъзга {v} встрани от целта. Той трябва да се върти, не да се плъзга.', hi: 'Тазът се мести {v} към целта горе. Натоварете задния крак.' },
    shoulderTurn: { pos: 'top', good: 'Завъртането на раменете изглежда пълно.', lo: 'Раменете се завъртат само около {v}. Обърнете гръб към целта.' },
    pauseTop: { pos: 'top', good: 'Плавна смяна на посоката горе.', hi: 'Ръцете спират горе за {v}. Движението трябва да тече.' },
    hipsTowardBall: { pos: 'impact', good: 'Тазът остава назад при удара. Добре, няма ранно изправяне.', lo: 'Тазът остава назад при удара. Добре.', hi: 'Седалището тръгва {v} към топката до удара. Излизате от стойката. Това може да даде шанк.' },
    postureLoss: { pos: 'impact', good: 'Запазвате наклона си през удара.', lo: 'Запазвате наклона си през удара.', hi: 'Изправяте се с {v} от стойката до удара.' },
    handsBodyDelivery: { pos: 'halfDown', good: 'По пътя надолу ръцете влизат близо до тялото. Добре.', hi: 'По пътя надолу ръцете остават далече от тялото ({v} от разстоянието при стойката). Не минават покрай десния преден джоб.' },
    handPathGap: { pos: 'halfDown', good: 'Ръцете слизат по пътя, по който са се качили, или навътре. Добре.', hi: 'Ръцете слизат {v} по-навън, отколкото са се качили. Това е отгоре-навън.' },
    handsOutImpact: { pos: 'impact', good: 'Ръцете се връщат близо до тялото.', lo: 'Ръцете се връщат близо до тялото.', hi: 'При удара ръцете са {v} по-навън, отколкото при стойката. Това е риск от шанк.' },
    headTowardBall: { pos: 'impact', hi: 'Главата се мести {v} към топката. Тежестта отива на пръстите.' },
    hipShiftImpact: { pos: 'impact', good: 'Тежестта отива на предната страна. Добре.', lo: 'Тежестта остава назад при удара.', hi: 'Тазът се плъзга {v} към целта. Това е твърде много плъзгане.' },
    headHeightImpact: { pos: 'impact', lo: 'Главата се вдига {v} при удара.', hi: 'Главата пада {v} при удара.' },
    finishBalance: { pos: 'finish', good: 'Добър, стабилен финал над предния крак.', lo: 'На финала тежестта е още назад. Завършете на предния крак.' },
    tempo: { pos: 'rhythm', good: 'Ритъмът ви е {v}. Добре.', lo: 'Ритъмът ви е {v}. Бързате в началото на замаха надолу.', hi: 'Ритъмът ви е {v}. Замахът назад е бавен, а надолу е много бърз.' },
  },
};

// Which position and measurements explain each fault.
export const FAULT_LINK = {
  too_close: ['address', ['handsReach']], too_far: ['address', ['handsReach']], locked_knees: ['address', ['kneeFlex']],
  too_upright: ['address', ['spineAddress']], too_bent: ['address', ['spineAddress']],
  stance_narrow: ['address', ['stanceWidth']], stance_wide: ['address', ['stanceWidth']],
  sway: ['top', ['hipSwayTop', 'headSwayTop']], reverse_pivot: ['top', ['hipSwayTop', 'headSwayTop']],
  restricted_turn: ['top', ['shoulderTurn']], restricted_hips: ['top', ['hipTurn']], short_backswing: ['top', ['backswingLength']],
  stop_start: ['top', ['pauseTop', 'tempo']], rushed_backswing: ['rhythm', ['backswingTime']], rushed_transition: ['rhythm', ['tempo']],
  early_extension: ['impact', ['hipsTowardBall', 'postureLoss']], stand_up: ['impact', ['postureLoss']],
  hands_out: ['impact', ['handsOutImpact']], head_toward_ball: ['impact', ['headTowardBall']],
  hands_away: ['halfDown', ['handsBodyDelivery', 'handsOutImpact']], decel: ['impact', ['tempo']], short_rush: ['top', ['tempo']], over_the_top: ['halfDown', ['handPathGap']], steep_shaft: ['halfDown', ['shaftP6vsPlane']], little_hinge: ['armParallel', ['armShaft_armParallel']], cast: ['halfDown', ['armShaft_halfDown']], flip: ['impact', ['shaftLeanImpact']],
  head_dip: ['impact', ['headHeightImpact']], head_lift: ['impact', ['headHeightImpact']],
  hanging_back: ['impact', ['hipShiftImpact']], lunging: ['impact', ['headImpact']], poor_finish: ['finish', ['finishBalance']],
};

function offBy(key, v) { // how far outside the good range, in units of the range width
  const m = METRICS[key]; if (!m || !Number.isFinite(v)) return 0;
  const [lo, hi] = m.ideal, span = hi - lo || 1;
  return v < lo ? (lo - v) / span : v > hi ? (v - hi) / span : 0;
}
function sentence(key, v, lang, heightCm, dir) {
  const N = (NARR[lang] || NARR.en)[key]; if (!N || !Number.isFinite(v)) return null;
  const m = METRICS[key];
  const d = dir || (metricStatus(key, v) === 'good' ? 'good' : v < m.ideal[0] ? 'lo' : 'hi');
  const tpl = N[d]; if (!tpl) return null;
  const vtxt = fmtMetric(key, v, { heightCm, lang, speech: true, abs: key !== 'tempo' });
  return tpl.replace('{v}', vtxt);
}
// Sentence that explains a detected fault, with the measured value when we have one.
function faultLine(f, metrics, lang, heightCm) {
  const link = FAULT_LINK[f.id];
  if (link) {
    const keys = link[1].filter(k => Number.isFinite(metrics[k])).sort((a, b) => offBy(b, metrics[b]) - offBy(a, metrics[a]));
    for (const k of keys) {
      if (offBy(k, metrics[k]) <= 0) continue;
      const m = METRICS[k];
      const s = sentence(k, metrics[k], lang, heightCm, metrics[k] < m.ideal[0] ? 'lo' : 'hi');
      if (s) return s;
    }
  }
  return faultText(f.id, lang).title + '.';
}

// Ordered walkthrough: [{pos, lines:[...]}]. Problems first, then at most one or two
// pieces of good news that are not part of any detected fault.
export function narrate(rec, { lang = 'en', heightCm = 178 } = {}) {
  const order = ['address', 'top', 'impact', 'finish', 'rhythm'];
  const metrics = rec.metrics || {}, faults = (rec.faults || []).filter(f => f.severity >= 0.15);
  const linked = new Set(faults.flatMap(f => (FAULT_LINK[f.id] || [0, []])[1]));
  const out = [];
  for (const p of order) {
    const fixes = faults.filter(f => (FAULT_LINK[f.id] || [])[0] === p).slice(0, 2).map(f => faultLine(f, metrics, lang, heightCm));
    const goods = [];
    for (const [k, v] of Object.entries(metrics)) {
      const N = (NARR[lang] || NARR.en)[k];
      if (!N || N.pos !== p || linked.has(k) || metricStatus(k, v) !== 'good') continue;
      const s = sentence(k, v, lang, heightCm, 'good'); if (s) goods.push(s);
    }
    const lines = [...new Set([...fixes, ...goods.slice(0, fixes.length ? 1 : 2)])].slice(0, 3);
    if (lines.length) out.push({ pos: p, lines });
  }
  return out;
}

// Coach card: what went well, the one fix (with its measured value), the swing thought.
export function coachSummary(rec, { lang = 'en', heightCm = 178 } = {}) {
  const metrics = rec.metrics || {}, faults = rec.faults || [];
  const linked = new Set(faults.flatMap(f => (FAULT_LINK[f.id] || [0, []])[1]));
  const pref = ['hipsTowardBall', 'handsBodyDelivery', 'handsOutImpact', 'handPathGap', 'postureLoss', 'tempo', 'headSwayTop', 'hipSwayTop', 'spineAddress', 'backswingLength', 'finishBalance', 'kneeFlex', 'handsReach', 'stanceWidth', 'hipShiftImpact', 'pauseTop', 'shoulderTurn'];
  const good = pref.filter(k => Number.isFinite(metrics[k]) && !linked.has(k) && metricStatus(k, metrics[k]) === 'good')
    .map(k => sentence(k, metrics[k], lang, heightCm, 'good')).filter(Boolean).slice(0, 2);
  const top = faults[0];
  const ft = top ? faultText(top.id, lang) : null;
  return {
    good,
    fix: ft ? { id: top.id, title: ft.title, cue: ft.cue, line: faultLine(top, metrics, lang, heightCm) } : null,
    also: faults.slice(1, 3).map(f => ({ id: f.id, title: faultText(f.id, lang).title })),
  };
}

// Short spoken cue after each live swing.
export function swingCue(rec, n, { lang = 'en', level = 'short', focus = '' } = {}) {
  const tempo = rec.metrics.tempo;
  const tempoTxt = Number.isFinite(tempo) ? say(lang, 'rhythm', tempo.toFixed(1).replace('.', lang === 'bg' ? ',' : '.')) : '';
  const focused = focus && rec.faults.find(f => f.id === focus);
  const top = focused || rec.faults[0];
  if (level === 'short') {
    if (focus && !focused) return say(lang, 'gotIt');
    return top ? faultText(top.id, lang).cue : `${say(lang, 'good')} ${tempoTxt}`;
  }
  const head = `${say(lang, 'swingN', n)} ${rec.score != null ? say(lang, 'score', rec.score) : say(lang, 'partial')} ${tempoTxt}`;
  if (!top) return `${head} ${say(lang, 'noFaults')}`;
  const t = faultText(top.id, lang);
  return `${head} ${t.title}. ${t.cue}`;
}

// ---------- full coach report (per swing or per session) ----------
// Explains HOW the faults connect (the chain), names the root cause, and gives a 3-week plan
// with drills and measurable targets. Same language level as the rest of the coach.
const R = {
  en: {
    titleSwing: 'Full coach report: this swing', titleSession: n => `Full coach report: your last ${n} swings`,
    chainH: 'What happens in your swing', rootH: 'The root cause', planH: 'Your plan', targetsH: 'Targets to watch in the app',
    noFaults: 'No big faults. Keep this swing. Record more swings from both camera angles, so I can check everything.',
    backswingPosture: (k, h) => `You start to stand up already in the backswing.${k ? ` Your back leg is almost straight (${k}).` : ''}${h ? ` Your head rises ${h}.` : ''}`,
    topToArms: 'After the stop at the top, your arms and shoulders start the downswing. Your body has no time to turn. So it stands up and moves toward the ball.',
    slideLock: 'You slide instead of turning. So your shoulders can not turn fully. This is the locked feeling.',
    result: 'Result: your arms have no room. The club moves out, and the neck of the club reaches the ball first. That is the shank.',
    seen: (k, n) => `(seen in ${k} of ${n} swings)`,
    rootPosture: 'You do not keep your posture. You let it go in the backswing and lose the rest in the downswing. Fix this first. When your hips stay back, the shanks stop.',
    rootRhythm: 'Your rhythm has a long stop at the top. Then you hit from the top with your arms. Fix the rhythm first. A smooth change of direction lets your body lead.',
    rootSway: 'You slide away from the ball instead of turning. Fix this first. A turn in one place gives you a free, full backswing and a steady contact.',
    rootGeneric: t => `Fix this first: ${t}. Many of the other faults get better when this one is fixed.`,
    week: n => `Week ${n}`,
    w1: t => `Fix: ${t}`, w2: t => `Then: ${t}`, w3: 'Put it together',
    w3a: 'Hit full shots. Hit 5 balls with the week 1 drill, then 5 balls without it.',
    w3b: f => `In the app, open the lesson and tap "Practice now". I tell you after every swing if you did it right.`,
    w3c: 'Finish every swing in balance. Hold the finish for 3 seconds.',
    thought: c => `Swing thought: ${c}`,
    under: v => `under ${v}`, over: v => `over ${v}`,
    readIntro: 'Here is your full coach report.',
  },
  bg: {
    titleSwing: 'Пълен доклад от треньора: този замах', titleSession: n => `Пълен доклад от треньора: последните ${n} замаха`,
    chainH: 'Какво се случва в замаха ви', rootH: 'Основната причина', planH: 'Вашият план', targetsH: 'Цели, които да следите в приложението',
    noFaults: 'Няма големи грешки. Запазете този замах. Запишете още замахи от двата ъгъла, за да проверя всичко.',
    backswingPosture: (k, h) => `Започвате да се изправяте още при замаха назад.${k ? ` Задният крак е почти прав (${k}).` : ''}${h ? ` Главата се вдига с ${h}.` : ''}`,
    topToArms: 'След спирането горе ръцете и раменете започват замаха надолу. Тялото няма време да се завърти. Затова се изправя и тръгва към топката.',
    slideLock: 'Плъзгате се, вместо да се въртите. Затова раменете не могат да се завъртят докрай. Оттук идва чувството за заключване.',
    result: 'Резултатът: ръцете нямат място. Стикът излиза навън и шийката на стика стига първа до топката. Това е шанкът.',
    seen: (k, n) => `(видяно в ${k} от ${n} замаха)`,
    rootPosture: 'Не запазвате наклона на тялото. Губите го при замаха назад и губите останалото при замаха надолу. Поправете това първо. Когато тазът остава назад, шанковете спират.',
    rootRhythm: 'Ритъмът ви има дълго спиране горе. После удряте отгоре с ръцете. Поправете първо ритъма. Плавната смяна на посоката позволява на тялото да води.',
    rootSway: 'Плъзгате се встрани от топката, вместо да се въртите. Поправете това първо. Завъртане на едно място дава свободен, пълен замах назад и стабилен удар.',
    rootGeneric: t => `Поправете първо това: ${t}. Много от другите грешки се подобряват, когато поправите тази.`,
    week: n => `Седмица ${n}`,
    w1: t => `Поправка: ${t}`, w2: t => `После: ${t}`, w3: 'Съберете всичко',
    w3a: 'Удряйте пълни замахи. Ударете 5 топки с упражнението от седмица 1, после 5 топки без него.',
    w3b: f => 'В приложението отворете урока и натиснете „Тренирай сега“. След всеки замах ще ви казвам дали сте го направили правилно.',
    w3c: 'Завършвайте всеки замах в равновесие. Задръжте финала 3 секунди.',
    thought: c => `Мисъл за замаха: ${c}`,
    under: v => `под ${v}`, over: v => `над ${v}`,
    readIntro: 'Ето пълния ви доклад от треньора.',
  },
};
const SHANK_CHAIN = ['heel_strike', 'early_extension', 'hands_away', 'steep_shaft', 'stand_up', 'hands_out', 'over_the_top', 'head_toward_ball', 'too_close', 'too_far'];
const PHASE_ORDER = ['address', 'top', 'rhythm', 'impact', 'finish'];

export function medianMetrics(swings) {
  const keys = new Set(swings.flatMap(s => Object.keys(s.metrics || {})));
  const out = {};
  for (const k of keys) {
    const v = swings.map(s => s.metrics[k]).filter(Number.isFinite).sort((a, b) => a - b);
    if (v.length) out[k] = v.length % 2 ? v[v.length >> 1] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  }
  return out;
}

// input: { metrics, faults:[{id, severity, count?}] , n? (swings in session) }
export function coachReport(input, { lang = 'en', heightCm = 178, session = false } = {}) {
  const T = R[lang] || R.en;
  const m = input.metrics || {}, n = input.n || 1;
  const faults = (input.faults || []).filter(f => f.severity >= 0.15 || f.count);
  const ids = new Set(faults.map(f => f.id));
  const rep = { title: session ? T.titleSession(n) : T.titleSwing, chain: [], root: '', plan: [], targets: [], headings: { chain: T.chainH, root: T.rootH, plan: T.planH, targets: T.targetsH } };
  if (!faults.length) { rep.root = T.noFaults; rep.speech = `${T.readIntro} ${T.noFaults}`; return rep; }
  const tag = f => (session && f.count ? ' ' + T.seen(f.count, n) : '');
  const shankChain = faults.some(f => SHANK_CHAIN.includes(f.id));
  // 1) the chain, in the order things happen in the swing
  const ordered = [...faults].sort((a, b) => PHASE_ORDER.indexOf((FAULT_LINK[a.id] || ['impact'])[0]) - PHASE_ORDER.indexOf((FAULT_LINK[b.id] || ['impact'])[0]));
  const postureEarly = (ids.has('early_extension') || ids.has('stand_up')) && ((m.trailKneeTop ?? 0) >= 165 || (m.headHeightTop ?? 0) <= -0.08);
  let addedPosture = false, addedArms = false;
  for (const f of ordered) {
    const phase = (FAULT_LINK[f.id] || ['impact'])[0];
    if (phase !== 'address' && postureEarly && !addedPosture) {
      rep.chain.push(T.backswingPosture((m.trailKneeTop ?? 0) >= 165 ? fmtMetric('trailKneeTop', m.trailKneeTop, { heightCm, lang }) : '', (m.headHeightTop ?? 0) <= -0.08 ? fmtMetric('headHeightTop', m.headHeightTop, { heightCm, lang, abs: true }) : ''));
      addedPosture = true;
    }
    if (phase === 'impact' && !addedArms && (ids.has('stop_start') || ids.has('rushed_transition')) && shankChain) { rep.chain.push(T.topToArms); addedArms = true; }
    rep.chain.push(faultLine(f, m, lang, heightCm) + tag(f));
    if ((f.id === 'restricted_turn') && (ids.has('sway') || ids.has('reverse_pivot'))) rep.chain.push(T.slideLock);
  }
  if (shankChain) rep.chain.push(T.result);
  // 2) root cause
  const first = faults[0];
  const ft = faultText(first.id, lang);
  const ins = input.insights;
  rep.insights = ins && ins.lines.length ? ins : null;
  rep.root = ins && ins.linked && (ids.has('stop_start') || ids.has('rushed_transition')) && shankChain ? ins.rootLinked
    : SHANK_CHAIN.includes(first.id) ? T.rootPosture : first.id === 'stop_start' || first.id === 'rushed_transition' ? T.rootRhythm
    : first.id === 'sway' || first.id === 'reverse_pivot' ? T.rootSway : T.rootGeneric(ft.title);
  // 3) plan: week 1 = root cause, week 2 = next fault from a different area, week 3 = together
  const combined = !!(input.insights && input.insights.linked && ids.has('stop_start') && faults.some(f => SHANK_CHAIN.includes(f.id)));
  const second = combined ? faults.find(f => !['stop_start', 'rushed_transition', ...SHANK_CHAIN].includes(f.id))
    : faults.find(f => f.id !== first.id && (FAULT_LINK[f.id] || [])[0] !== (FAULT_LINK[first.id] || [])[0]) || faults[1];
  const weekOf = (f, title) => { const t = faultText(f.id, lang); return { title, items: [t.drill, ...(t.steps || []).slice(0, 2), T.thought(t.cue)], id: f.id }; };
  if (ins && ins.linked && ids.has('stop_start') && shankChain) {
    const ee = faultText(ids.has('early_extension') ? 'early_extension' : first.id, lang), ss = faultText('stop_start', lang);
    rep.plan.push({ week: T.week(1), title: ins.w1Linked, items: [ss.drill, ee.drill, T.thought(`${ss.cue} ${ee.cue}`)], id: ids.has('early_extension') ? 'early_extension' : first.id });
  } else rep.plan.push({ week: T.week(1), ...weekOf(first, T.w1(ft.title)) });
  if (second) rep.plan.push({ week: T.week(2), ...weekOf(second, T.w2(faultText(second.id, lang).title)) });
  rep.plan.push({ week: T.week(second ? 3 : 2), title: T.w3, items: [T.w3a, T.w3b(first.id), T.w3c] });
  // 4) measurable targets for the faults we are fixing
  for (const f of [first, second].filter(Boolean)) for (const k of (FAULT_LINK[f.id] || [0, []])[1]) {
    const v = m[k]; const M = METRICS[k];
    if (!Number.isFinite(v) || !M || rep.targets.some(t => t.key === k)) continue;
    if (v >= M.ideal[0] && v <= M.ideal[1]) continue;
    rep.targets.push({ key: k, name: metricName(k, lang), now: fmtMetric(k, v, { heightCm, lang }), target: v > M.ideal[1] ? T.under(fmtMetric(k, M.ideal[1], { heightCm, lang })) : T.over(fmtMetric(k, M.ideal[0], { heightCm, lang })) });
  }
  rep.speech = [T.readIntro, ...(rep.insights ? [rep.insights.heading + '.', ...rep.insights.lines] : []), T.chainH + '.', ...rep.chain, T.rootH + '.', rep.root, T.planH + '.', ...rep.plan.map(p => `${p.week}. ${p.title}. ${p.items[0]} ${p.items[p.items.length - 1]}`)].join(' ');
  return rep;
}

// ---------- personal insights: what the golfer's OWN swings show ----------
// Looks for links between measurements across many swings (e.g. "the longer you stop at the
// top, the more you stand up") and finds the best swings to copy.
const PI = {
  en: {
    h: 'What your own swings show',
    link: (r, n) => `In your swings, the longer you stop at the top, the more you stand up at impact (strong link, ${n} swings). So the rhythm and the shank are one problem. Fix them together.`,
    linkT: (n) => `In your swings, the slower your rhythm, the more you stand up at impact (${n} swings). A smoother rhythm helps you keep your posture.`,
    best: (list, t) => `Your best swings ${list} had a rhythm of about ${t}. Copy that rhythm.`,
    worst: (t) => `In your worst swings the rhythm was about ${t}.`,
    model: '★ Your model swing',
    rootLinked: 'You lose your posture, and the long stop at the top makes it worse. Your own swings prove it: when you stop longer, you stand up more. Fix both together: a smooth, non-stop rhythm and your backside staying back.',
    w1Linked: 'Smooth rhythm + hips back (together)',
  },
  bg: {
    h: 'Какво показват вашите замахи',
    link: (r, n) => `При вашите замахи, колкото по-дълго спирате горе, толкова повече се изправяте при удара (силна връзка, ${n} замаха). Значи ритъмът и шанкът са един проблем. Поправяйте ги заедно.`,
    linkT: (n) => `При вашите замахи, колкото по-бавен е ритъмът, толкова повече се изправяте при удара (${n} замаха). По-плавният ритъм ви помага да запазите наклона.`,
    best: (list, t) => `Най-добрите ви замахи ${list} имат ритъм около ${t}. Копирайте този ритъм.`,
    worst: (t) => `При най-слабите ви замахи ритъмът е около ${t}.`,
    model: '★ Вашият образцов замах',
    rootLinked: 'Губите наклона на тялото, а дългото спиране горе го влошава. Вашите замахи го доказват: когато спирате по-дълго, се изправяте повече. Поправете двете заедно: плавен ритъм без спиране и седалище, което остава назад.',
    w1Linked: 'Плавен ритъм + таз назад (заедно)',
  },
};
function corrOf(a, b) {
  const n = a.length; if (n < 5) return 0;
  const ma = a.reduce((x, y) => x + y) / n, mb = b.reduce((x, y) => x + y) / n;
  let s = 0, sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; }
  return sa && sb ? s / Math.sqrt(sa * sb) : 0;
}
export function personalInsights(swings, { lang = 'en' } = {}) {
  const T = PI[lang] || PI.en;
  const dtl = swings.filter(s => Number.isFinite(s.metrics?.postureLoss) && Number.isFinite(s.metrics?.tempo));
  const out = { heading: T.h, lines: [], linked: false, bestIds: [] };
  if (dtl.length < 6) return out;
  const withPause = dtl.filter(s => Number.isFinite(s.metrics.pauseTop));
  const rP = corrOf(withPause.map(s => s.metrics.pauseTop), withPause.map(s => s.metrics.postureLoss));
  const rT = corrOf(dtl.map(s => s.metrics.tempo), dtl.map(s => s.metrics.postureLoss));
  if (rP >= 0.5) { out.lines.push(T.link(rP, withPause.length)); out.linked = true; }
  else if (rT >= 0.5) { out.lines.push(T.linkT(dtl.length)); out.linked = true; }
  const byPosture = [...dtl].sort((a, b) => a.metrics.postureLoss - b.metrics.postureLoss);
  const best = byPosture.slice(0, 3), worst = byPosture.slice(-3);
  const med = arr => { const v = arr.map(s => s.metrics.tempo).sort((a, b) => a - b); return v[v.length >> 1]; };
  const fm = v => fmtMetric('tempo', v, { lang });
  if (out.linked) {
    out.lines.push(T.best(best.map(s => s.label || '').filter(Boolean).join(', '), fm(med(best))).replace('  ', ' '));
    out.lines.push(T.worst(fm(med(worst))));
  }
  out.bestIds = best.map(s => s.id).filter(Boolean);
  out.modelLabel = T.model;
  out.rootLinked = T.rootLinked; out.w1Linked = T.w1Linked;
  return out;
}
