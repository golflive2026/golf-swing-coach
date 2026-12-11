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
  torso: ['backswingLength', 'headHeightImpact', 'handsReach', 'hipsTowardBall', 'handsOutImpact', 'headTowardBall', 'headHeightTop'],
  deg: ['shoulderTurn', 'hipTurn', 'xFactor', 'spineAddress', 'spineImpact', 'postureLoss', 'kneeFlex', 'trailKneeTop'],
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
  return { v, unit: '×' };
}
const UNIT_WORDS = {
  en: { cm: 'centimetres', '°': 'degrees', s: 'seconds', ':1': 'to 1', '×': 'times your shoulder width' },
  bg: { cm: 'сантиметра', '°': 'градуса', s: 'секунди', ':1': 'към 1', '×': 'пъти ширината на раменете' },
};
// display: "9 cm", speech: "9 centimetres"; abs = drop sign (direction is said in words)
export function fmtMetric(key, v, { heightCm = 178, lang = 'en', speech = false, abs = false } = {}) {
  const u = toUnits(key, v, heightCm);
  let x = abs ? Math.abs(u.v) : u.v;
  const dp = u.unit === 'cm' || u.unit === '°' ? 0 : u.unit === 's' ? (Math.abs(x) < 1 ? 2 : 1) : 1;
  let txt = x.toFixed(dp);
  if (lang === 'bg') txt = txt.replace('.', ',');
  if (speech) return `${txt} ${(UNIT_WORDS[lang] || UNIT_WORDS.en)[u.unit]}`;
  return u.unit === ':1' ? `${txt}:1` : u.unit === '×' ? `${txt}×` : `${txt}${u.unit === '°' ? '°' : ' ' + u.unit}`;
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
    hipsTowardBall: { pos: 'impact', good: 'Your hips stay back at impact. Good, no early extension.', lo: 'Your hips stay back at impact. Good.', hi: 'Your hips move {v} toward the ball by impact. This is the main cause of shanks.' },
    postureLoss: { pos: 'impact', good: 'You keep your posture through impact.', lo: 'You keep your posture through impact.', hi: 'You stand up {v} between address and impact.' },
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
    hipsTowardBall: { pos: 'impact', good: 'Тазът остава назад при удара. Добре, няма ранно изправяне.', lo: 'Тазът остава назад при удара. Добре.', hi: 'Тазът тръгва {v} към топката до удара. Това е основната причина за шанк.' },
    postureLoss: { pos: 'impact', good: 'Запазвате наклона си през удара.', lo: 'Запазвате наклона си през удара.', hi: 'Изправяте се с {v} от стойката до удара.' },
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
  const pref = ['hipsTowardBall', 'handsOutImpact', 'postureLoss', 'tempo', 'headSwayTop', 'hipSwayTop', 'spineAddress', 'backswingLength', 'finishBalance', 'kneeFlex', 'handsReach', 'stanceWidth', 'hipShiftImpact', 'pauseTop', 'shoulderTurn'];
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
