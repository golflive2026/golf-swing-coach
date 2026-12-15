// Putting faults + plain-language coaching (ASD-STE100 style), English and Bulgarian.
// Pure module (no DOM). Uses metrics from putt-engine.js (face-on) and topdown.js (overhead).
import { PUTT_METRICS, puttStatus } from './putt-engine.js';

const ramp = (v, start, full) => { if (!Number.isFinite(v)) return 0; const s = (v - start) / (full - start); return s <= 0 ? 0 : Math.min(1, s); };

// priority: lower = fix first. Face and speed control matter most (start line ~80% face).
export const PUTT_FAULTS = [
  { id: 'decel', priority: 1, severity: m => ramp(-(m.accel ?? NaN), -0.88, -0.6) },
  { id: 'face_open', priority: 1, severity: m => ramp(m.faceAngle, 1.2, 3) },
  { id: 'face_closed', priority: 1, severity: m => ramp(-(m.faceAngle ?? NaN), 1.2, 3) },
  { id: 'start_right', priority: 1.5, severity: m => ramp(m.startVsTarget ?? m.startDir, 1.5, 3.5) },
  { id: 'start_left', priority: 1.5, severity: m => ramp(-(m.startVsTarget ?? m.startDir ?? NaN), 1.5, 3.5) },
  { id: 'aim_right', priority: 2, severity: m => ramp(m.aimVsTarget, 2, 5) },
  { id: 'aim_left', priority: 2, severity: m => ramp(-(m.aimVsTarget ?? NaN), 2, 5) },
  { id: 'head_move', priority: 2, severity: m => Math.max(ramp(m.headMove, 0.08, 0.18), ramp(m.headLift, 0.06, 0.14)) },
  { id: 'hands_stroke', priority: 2, severity: m => ramp(-(m.shoulderShare ?? NaN), -0.5, -0.2) },
  { id: 'quick_back', priority: 2.5, severity: m => ramp(-(m.rhythm ?? NaN), -1.5, -1.0) },
  { id: 'slow_back', priority: 3, severity: m => ramp(m.rhythm, 2.9, 4) },
  { id: 'rushed', priority: 3, severity: m => ramp(-(m.totalTime ?? NaN), -0.68, -0.5) },
  { id: 'too_slow', priority: 4, severity: m => ramp(m.totalTime, 1.3, 1.8) },
  { id: 'short_through', priority: 2.5, severity: m => ramp(-(m.lenRatio ?? NaN), -0.6, -0.35) },
  { id: 'body_sway', priority: 3, severity: m => ramp(m.hipSway, 0.08, 0.18) },
  { id: 'path_out_in', priority: 3, severity: m => ramp(-(m.pathAngle ?? NaN), 2.5, 5) },
  { id: 'path_in_out', priority: 3, severity: m => ramp(m.pathAngle, 2.5, 5) },
  { id: 'off_center', priority: 2.5, severity: m => ramp(Math.abs(m.impactPoint ?? NaN), 8, 18) },
];
export const PUTT_FAULT_BY_ID = Object.fromEntries(PUTT_FAULTS.map(f => [f.id, f]));
export function detectPuttFaults(m) {
  const out = [];
  for (const f of PUTT_FAULTS) { const s = f.severity(m); if (s > 0.05) out.push({ id: f.id, severity: +s.toFixed(2) }); }
  return out.sort((a, b) => (PUTT_FAULT_BY_ID[a.id].priority - a.severity * 1.5) - (PUTT_FAULT_BY_ID[b.id].priority - b.severity * 1.5));
}
export const puttScore = faults => Math.max(0, Math.round(100 - faults.reduce((s, f) => s + f.severity * (PUTT_FAULT_BY_ID[f.id].priority <= 1.5 ? 18 : 10), 0)));

const T = {
  decel: {
    en: { title: 'You slow down into the ball', cue: 'Shorter back, firmer through.',
      why: 'Your putter slows down before it hits the ball. When you slow down, the face can twist and the speed changes from putt to putt. This is the most common reason for short putts.',
      steps: ['Make the backstroke a little shorter.', 'Let the putter swing through to the same length or longer than the backstroke.', 'Keep the same rhythm: about two counts back, one count through.', 'Feel the putter gain speed through the ball, not before it.'],
      drill: 'Second-tee drill. Put one tee a short distance behind the ball and one further in front. Stroke back to the first tee and through to the second. The through-stroke must be the longer one. Do twenty putts.' },
    bg: { title: 'Забавяте преди топката', cue: 'По-къс замах назад, по-уверено напред.',
      why: 'Стикът ви забавя, преди да удари топката. Когато забавяте, лицето може да се завърти и скоростта се променя от път на път. Това е най-честата причина за къси патове.',
      steps: ['Направете замаха назад малко по-къс.', 'Оставете стика да мине напред на същата дължина или по-далече от замаха назад.', 'Запазете ритъма: около две назад, едно напред.', 'Усетете как стикът ускорява през топката, а не преди нея.'],
      drill: 'Упражнение с второ тийче. Сложете едно тийче малко зад топката и друго по-далече пред нея. Замахнете назад до първото и напред до второто. Замахът напред трябва да е по-дългият. Двадесет пата.' },
  },
  face_open: {
    en: { title: 'Your putter face is open at impact', cue: 'Face looks at the target through the ball.',
      why: 'The face points right of your line at impact (for a right-hander). The face decides about four fifths of where the ball starts. So the ball starts right.',
      steps: ['At address, check that the face is square to your start line.', 'Keep your forearms and the putter moving as one piece.', 'Feel the toe of the putter keep up with the heel through impact.'],
      drill: 'Gate drill. Put two tees just wider than the putter head, at the ball. Roll putts through the gate without touching the tees. Then add a gate for the ball one putter-length in front.' },
    bg: { title: 'Лицето на патера е отворено при удара', cue: 'Лицето гледа целта през топката.',
      why: 'При удара лицето сочи надясно от линията (при десняк). Лицето решава около четири пети от това къде тръгва топката. Затова топката тръгва надясно.',
      steps: ['При стойката проверете, че лицето е перпендикулярно на линията.', 'Предмишниците и патерът се движат като едно цяло.', 'Усетете как върхът на патера не изостава от петата през удара.'],
      drill: 'Упражнение „врата“. Сложете две тийчета малко по-широко от главата на патера, до топката. Търкаляйте топки през вратата, без да докосвате тийчетата. После добавете врата за топката една дължина на стик напред.' },
  },
  face_closed: {
    en: { title: 'Your putter face is closed at impact', cue: 'Quiet hands. Face stays square.',
      why: 'The face points left of your line at impact (for a right-hander). So the ball starts left. Often the hands turn the face over.',
      steps: ['Hold the putter lightly, about four out of ten.', 'Rock your shoulders. Keep your wrists quiet.', 'Feel the face look at the target a little longer after impact.'],
      drill: 'Gate drill. Put two tees just wider than the putter head, at the ball. Roll putts through the gate. Then add a gate for the ball one putter-length in front.' },
    bg: { title: 'Лицето на патера е затворено при удара', cue: 'Спокойни ръце. Лицето остава право.',
      why: 'При удара лицето сочи наляво от линията (при десняк). Затова топката тръгва наляво. Често ръцете завъртат лицето.',
      steps: ['Дръжте патера леко, около четири от десет.', 'Люлейте раменете. Китките са спокойни.', 'Усетете как лицето гледа целта малко по-дълго след удара.'],
      drill: 'Упражнение „врата“. Сложете две тийчета малко по-широко от главата на патера, до топката. Търкаляйте топки през вратата. После добавете врата за топката една дължина на стик напред.' },
  },
  aim_right: {
    en: { title: 'Your stroke is aimed right of the target', cue: 'Square the putter to the target line first.',
      why: 'Your putter swings on a line that points right of the target. The ball can only go in if you twist the face at impact.',
      steps: ['Put the ball on the target line. Aim the putter face at the target first, then set your feet.', 'Lay a club or an alignment stick on the target line and swing parallel to it.', 'Check that your eyes are over the ball, not outside it.'],
      drill: 'Gate drill. Put two tees just wider than the putter head, on the target line. Putt 20 times through the gate.' },
    bg: { title: 'Замахът ви е насочен вдясно от целта', cue: 'Първо насочете патера към линията на целта.',
      why: 'Патерът се движи по линия, която сочи вдясно от целта. Топката влиза само ако завъртите лицето в удара.',
      steps: ['Сложете топката на линията на целта. Първо насочете лицето на патера към целта, после поставете краката.', 'Сложете стик или пръчка за подравняване по линията на целта и замахвайте успоредно на нея.', 'Проверете, че очите ви са над топката, а не извън нея.'],
      drill: 'Врата. Забийте два тийа малко по-широко от главата на патера, на линията на целта. Патнете 20 пъти през вратата.' },
  },
  aim_left: {
    en: { title: 'Your stroke is aimed left of the target', cue: 'Square the putter to the target line first.',
      why: 'Your putter swings on a line that points left of the target. The ball can only go in if you twist the face at impact.',
      steps: ['Aim the putter face at the target first, then set your feet and shoulders parallel to the line.', 'Lay a club or an alignment stick on the target line and swing parallel to it.', 'Check that your shoulders are not open to the target.'],
      drill: 'Gate drill. Put two tees just wider than the putter head, on the target line. Putt 20 times through the gate.' },
    bg: { title: 'Замахът ви е насочен вляво от целта', cue: 'Първо насочете патера към линията на целта.',
      why: 'Патерът се движи по линия, която сочи вляво от целта. Топката влиза само ако завъртите лицето в удара.',
      steps: ['Първо насочете лицето на патера към целта, после поставете краката и раменете успоредно на линията.', 'Сложете стик или пръчка за подравняване по линията на целта и замахвайте успоредно на нея.', 'Проверете, че раменете ви не са отворени към целта.'],
      drill: 'Врата. Забийте два тийа малко по-широко от главата на патера, на линията на целта. Патнете 20 пъти през вратата.' },
  },
  start_right: {
    en: { title: 'The ball starts right of your stroke line', cue: 'Square face at impact.',
      why: 'The ball starts to the right of the line your putter swings on. That comes mostly from the face being open at impact.',
      steps: ['Check that the face is square at address.', 'Keep the face square through the ball. Do not hold it open.'],
      drill: 'Gate drill. Two tees just wider than the ball, one putter-length in front. Roll ten balls through the gate.' },
    bg: { title: 'Топката тръгва вдясно от линията на замаха', cue: 'Право лице при удара.',
      why: 'Топката тръгва вдясно от линията, по която се движи патерът. Това идва главно от отворено лице при удара.',
      steps: ['Проверете, че лицето е право при стойката.', 'Задръжте лицето право през топката. Не го задържайте отворено.'],
      drill: 'Упражнение „врата“. Две тийчета малко по-широко от топката, една дължина на стик напред. Търкаляйте десет топки през вратата.' },
  },
  start_left: {
    en: { title: 'The ball starts left of your stroke line', cue: 'Quiet hands through impact.',
      why: 'The ball starts to the left of the line your putter swings on. That comes mostly from the face closing at impact.',
      steps: ['Hold the putter lightly.', 'Rock your shoulders. Do not let your hands turn the face.'],
      drill: 'Gate drill. Two tees just wider than the ball, one putter-length in front. Roll ten balls through the gate.' },
    bg: { title: 'Топката тръгва вляво от линията на замаха', cue: 'Спокойни ръце през удара.',
      why: 'Топката тръгва вляво от линията, по която се движи патерът. Това идва главно от затваряне на лицето при удара.',
      steps: ['Дръжте патера леко.', 'Люлейте раменете. Не позволявайте на ръцете да завъртят лицето.'],
      drill: 'Упражнение „врата“. Две тийчета малко по-широко от топката, една дължина на стик напред. Търкаляйте десет топки през вратата.' },
  },
  head_move: {
    en: { title: 'Your head moves during the stroke', cue: 'Head still until you hear the ball.',
      why: 'Your head moves or lifts before the ball is gone. When the head moves, the shoulders move, and the face and the strike change.',
      steps: ['Keep your eyes on the back of the ball.', 'After impact, keep looking at the spot where the ball was.', 'Only look up when you hear the ball stop, or count "one, two".'],
      drill: 'Listen drill. On short putts, do not look at all. Keep your eyes on the spot and listen for the ball to drop. Do ten in a row.' },
    bg: { title: 'Главата ви се движи по време на удара', cue: 'Главата е неподвижна, докато чуете топката.',
      why: 'Главата ви се движи или се вдига, преди топката да е тръгнала. Когато главата се движи, раменете се движат и лицето и ударът се променят.',
      steps: ['Гледайте задната част на топката.', 'След удара продължете да гледате мястото, където беше топката.', 'Вдигнете поглед чак когато чуете топката или пребройте „едно, две“.'],
      drill: 'Упражнение „слушай“. На къси патове изобщо не поглеждайте. Гледайте мястото и слушайте как топката пада. Десет поред.' },
  },
  hands_stroke: {
    en: { title: 'Your hands and wrists make the stroke', cue: 'Rock the shoulders. Quiet wrists.',
      why: 'Your shoulders hardly move. Your hands and arms do the work. Small hand muscles are hard to control, so the face and speed change.',
      steps: ['Make a triangle with your arms and shoulders.', 'Move the triangle as one piece by rocking your shoulders up and down.', 'Keep your wrists the same from address to finish.'],
      drill: 'Club-across-the-chest drill. Hold a club across your chest. Rock your shoulders so the club tilts like a seesaw. Then putt with the same feeling.' },
    bg: { title: 'Ръцете и китките правят удара', cue: 'Люлейте раменете. Спокойни китки.',
      why: 'Раменете ви почти не се движат. Ръцете вършат работата. Малките мускули на ръцете са трудни за контрол, затова лицето и скоростта се променят.',
      steps: ['Направете триъгълник с ръцете и раменете.', 'Движете триъгълника като едно цяло, като люлеете раменете нагоре и надолу.', 'Китките остават същите от стойката до финала.'],
      drill: 'Стик на гърдите. Задръжте стик напречно на гърдите. Люлейте раменете, така че стикът да се накланя като люлка. После патвайте със същото усещане.' },
  },
  quick_back: {
    en: { title: 'Your backstroke is too quick', cue: 'Two counts back, one count through.',
      why: 'Your backstroke takes about the same time as the forward stroke. Good putters take about twice as long going back. A quick backstroke makes the stroke jerky and the speed hard to control.',
      steps: ['Count "one, two" going back and "three" at the ball.', 'Use the same rhythm for every length of putt. Change only the length.'],
      drill: 'Metronome drill. Turn on the 🎵 metronome in the Putting tab (0.9 s). Start back on the first beep, reach the top on the second beep, hit the ball on the third beep. Ten putts.' },
    bg: { title: 'Замахът назад е твърде бърз', cue: 'Две назад, едно напред.',
      why: 'Замахът ви назад отнема почти толкова време, колкото напред. Добрите играчи отделят около два пъти повече време назад. Бързият замах назад прави удара рязък и скоростта трудна за контрол.',
      steps: ['Бройте „едно, две“ назад и „три“ при топката.', 'Използвайте същия ритъм за всяка дължина. Променяйте само дължината.'],
      drill: 'Упражнение с метроном. Пуснете 🎵 метронома в раздел Пат (0,9 с). Тръгнете назад на първия сигнал, стигнете горе на втория и ударете топката на третия. Десет пата.' },
  },
  slow_back: {
    en: { title: 'Slow backstroke, then a quick hit', cue: 'Even rhythm: back and through.',
      why: 'Your backstroke is very slow and then you hit the ball quickly. This changes the speed from putt to putt.',
      steps: ['Let the backstroke flow at a steady speed.', 'Keep the same rhythm for every putt: about two counts back, one through.'],
      drill: 'Metronome drill (0.9 s): back on the first beep, top on the second, ball on the third.' },
    bg: { title: 'Бавен замах назад, после бърз удар', cue: 'Равен ритъм назад и напред.',
      why: 'Замахът ви назад е много бавен, после удряте бързо. Това променя скоростта от пат на пат.',
      steps: ['Оставете замаха назад да тече с равна скорост.', 'Запазете ритъма за всеки пат: около две назад, едно напред.'],
      drill: 'Метроном (0,9 с): назад на първия сигнал, горе на втория, топката на третия.' },
  },
  rushed: {
    en: { title: 'Your stroke is rushed', cue: 'Slow down the whole stroke.',
      why: 'Your whole stroke is very fast. Good putters take about one second from the start to impact, on every putt.',
      steps: ['Take a breath before you start.', 'Make the stroke smooth, like a pendulum.'],
      drill: 'Metronome drill at 1.0 s: make every stroke fit the three beeps.' },
    bg: { title: 'Ударът ви е прибързан', cue: 'Забавете целия удар.',
      why: 'Целият ви удар е много бърз. Добрите играчи отделят около една секунда от началото до удара, при всеки пат.',
      steps: ['Поемете въздух преди да започнете.', 'Направете удара плавен, като махало.'],
      drill: 'Метроном на 1,0 с: всеки удар се събира в трите сигнала.' },
  },
  too_slow: {
    en: { title: 'Your stroke is very slow', cue: 'Let the putter swing.',
      why: 'Your stroke is very slow. A very slow stroke often slows down into the ball.',
      steps: ['Let the putter swing freely, like a pendulum.', 'Use the same rhythm for every putt.'],
      drill: 'Metronome drill at 0.9 s: back on beep one, top on beep two, ball on beep three.' },
    bg: { title: 'Ударът ви е много бавен', cue: 'Оставете патера да се люлее.',
      why: 'Ударът ви е много бавен. Много бавният удар често забавя преди топката.',
      steps: ['Оставете патера да се люлее свободно, като махало.', 'Един и същ ритъм за всеки пат.'],
      drill: 'Метроном на 0,9 с: назад на първия сигнал, горе на втория, топката на третия.' },
  },
  short_through: {
    en: { title: 'You stop the putter at the ball (jab)', cue: 'Swing through to a finish.',
      why: 'Your through-stroke is much shorter than your backstroke. You hit at the ball instead of swinging through it. This makes the speed hard to control.',
      steps: ['Make a shorter backstroke.', 'Let the putter swing through and hold the finish.', 'The putter finishes pointing at the target.'],
      drill: 'Hold-the-finish drill. After every putt, hold the finish until the ball stops.' },
    bg: { title: 'Спирате патера в топката', cue: 'Довършете до финал.',
      why: 'Замахът напред е много по-къс от замаха назад. Удряте в топката, вместо да минете през нея. Така скоростта е трудна за контрол.',
      steps: ['Направете по-къс замах назад.', 'Оставете патера да мине напред и задръжте финала.', 'Патерът завършва, сочейки целта.'],
      drill: 'Задръжте финала. След всеки пат задръжте финала, докато топката спре.' },
  },
  body_sway: {
    en: { title: 'Your lower body moves', cue: 'Quiet legs. Only the shoulders rock.',
      why: 'Your hips move sideways during the stroke. This moves the low point and the strike.',
      steps: ['Put a little more weight on your front foot.', 'Keep your knees still. Only your shoulders and arms move.'],
      drill: 'Putt with your back against a wall-like reference (a chair or bag at your hip). Do not touch it.' },
    bg: { title: 'Долната част на тялото се движи', cue: 'Спокойни крака. Люлеят се само раменете.',
      why: 'Тазът ви се мести встрани по време на удара. Това мести най-ниската точка и удара.',
      steps: ['Сложете малко повече тежест на предния крак.', 'Коленете са неподвижни. Движат се само раменете и ръцете.'],
      drill: 'Патвайте със стол или чанта до бедрото. Не го докосвайте.' },
  },
  path_out_in: {
    en: { title: 'Your putter path goes out to in', cue: 'Swing along the line.',
      why: 'Your putter moves across the line from outside to inside. The ball can start left and roll with side spin.',
      steps: ['Check that your shoulders are parallel to the start line.', 'Swing the putter back and through along the line.'],
      drill: 'Rail drill. Lay two clubs on the ground just wider than the putter head. Putt between them.' },
    bg: { title: 'Пътят на патера е отвън навътре', cue: 'Замахнете по линията.',
      why: 'Патерът ви пресича линията отвън навътре. Топката може да тръгне наляво и да се върти встрани.',
      steps: ['Проверете, че раменете са успоредни на линията.', 'Замахнете назад и напред по линията.'],
      drill: 'Релси. Сложете два стика на земята малко по-широко от главата на патера. Патвайте между тях.' },
  },
  path_in_out: {
    en: { title: 'Your putter path goes in to out', cue: 'Swing along the line.',
      why: 'Your putter moves across the line from inside to outside. The ball can start right.',
      steps: ['Check that your shoulders are parallel to the start line.', 'Let the putter swing along the line, with only a gentle arc.'],
      drill: 'Rail drill. Lay two clubs on the ground just wider than the putter head. Putt between them.' },
    bg: { title: 'Пътят на патера е отвътре навън', cue: 'Замахнете по линията.',
      why: 'Патерът ви пресича линията отвътре навън. Топката може да тръгне надясно.',
      steps: ['Проверете, че раменете са успоредни на линията.', 'Оставете патера да мине по линията, с лека дъга.'],
      drill: 'Релси. Сложете два стика на земята малко по-широко от главата на патера. Патвайте между тях.' },
  },
  off_center: {
    en: { title: 'You hit the ball off the centre of the face', cue: 'Strike the sweet spot.',
      why: 'You hit the ball toward the toe or the heel. Off-centre hits lose speed and twist the face.',
      steps: ['Set up with the ball at the centre line of the putter.', 'Keep your head still, so the putter returns to the same place.'],
      drill: 'Tee-gate on the face. Put two tees just outside the toe and the heel. Hit putts without touching them.' },
    bg: { title: 'Удряте топката извън центъра на лицето', cue: 'Ударете в сладката точка.',
      why: 'Удряте топката към върха или към петата. Ударите извън центъра губят скорост и завъртат лицето.',
      steps: ['При стойката топката е срещу централната линия на патера.', 'Главата е неподвижна, за да се върне патерът на същото място.'],
      drill: 'Врата на лицето. Сложете две тийчета точно до върха и петата. Удряйте, без да ги докосвате.' },
  },
};
export const puttFaultText = (id, lang = 'en') => ({ ...(T[id] ? T[id].en : {}), ...(T[id] ? T[id][lang] : {}) });

// metric names + explanations
const MT = {
  en: {
    rhythm: ['Rhythm (back : through)', 'Backstroke time compared with forward-stroke time. Good putters: about 2 to 1.'],
    totalTime: ['Time to impact', 'From the start of the stroke to impact. Good putters: about 0.9 s, the same for every length.'],
    backTime: ['Backstroke time', 'Good putters: about 0.6 s.'], fwdTime: ['Forward-stroke time', 'Good putters: about 0.3 s.'],
    backLen: ['Backstroke length (hands)', 'How far your hands move back.'], throughLen: ['Through length (hands)', 'How far your hands move through.'],
    lenRatio: ['Through : back length', 'Through-stroke compared with backstroke. Under 0.6 = you stop at the ball.'],
    accel: ['Speed at impact', 'Putter speed at impact compared with the fastest point before it. Under 90% = you slow down into the ball.'],
    headMove: ['Head movement', 'How much your head moves until just after impact. Good: almost nothing.'],
    headLift: ['Head lift (peeking)', 'How much your head lifts right after impact.'],
    hipSway: ['Lower body sway', 'Sideways hip move during the stroke.'],
    shoulderRock: ['Shoulder rock', 'How much the shoulders tilt in the backstroke.'],
    shoulderShare: ['Shoulders vs hands', 'About 1 = the shoulders make the stroke. Under 0.5 = the hands and wrists do it.'],
    faceAngle: ['Face at impact', 'Plus = open (right for a right-hander). Good: within 1 degree.'],
    pathAngle: ['Path at impact', 'Plus = in to out. Good: within 2 degrees.'],
    startDir: ['Start direction', 'Where the ball starts, compared with your stroke line. Plus = right.'],
    startVsTarget: ['Start line vs target', 'Where the ball starts, compared with the target line you set. Plus = right. Good: within 1°.'], aimVsTarget: ['Stroke aim vs target', 'Where your putter swings, compared with the target line. Plus = right.'], pathVsTarget: ['Path vs target', 'Putter direction at impact, compared with the target line. Plus = right.'],
    ballSpeed: ['Ball speed', 'Ball speed just after impact.'], estDistance: ['Estimated roll', 'How far the ball would roll on your green speed.'],
    impactPoint: ['Strike on the face', 'Plus = toward the toe. Good: within 5 mm.'], strokeLen: ['Putter backstroke', 'Putter-head backstroke length.'], throughCm: ['Putter follow-through', 'Putter-head length through the ball, after impact.'],
  },
  bg: {
    rhythm: ['Ритъм (назад : напред)', 'Времето назад спрямо времето напред. Добрите играчи: около 2 към 1.'],
    totalTime: ['Време до удара', 'От началото на удара до удара. Добрите играчи: около 0,9 с, еднакво за всяка дължина.'],
    backTime: ['Време назад', 'Добрите играчи: около 0,6 с.'], fwdTime: ['Време напред', 'Добрите играчи: около 0,3 с.'],
    backLen: ['Дължина назад (ръце)', 'Колко назад се движат ръцете.'], throughLen: ['Дължина напред (ръце)', 'Колко напред се движат ръцете.'],
    lenRatio: ['Напред : назад', 'Замахът напред спрямо замаха назад. Под 0,6 = спирате в топката.'],
    accel: ['Скорост при удара', 'Скоростта при удара спрямо най-бързата точка преди него. Под 90% = забавяте преди топката.'],
    headMove: ['Движение на главата', 'Колко се движи главата до малко след удара. Добре: почти нищо.'],
    headLift: ['Вдигане на главата', 'Колко се вдига главата веднага след удара.'],
    hipSway: ['Движение на таза', 'Странично движение на таза по време на удара.'],
    shoulderRock: ['Люлеене на раменете', 'Колко се накланят раменете при замаха назад.'],
    shoulderShare: ['Рамене спрямо ръце', 'Около 1 = раменете правят удара. Под 0,5 = ръцете и китките.'],
    faceAngle: ['Лице при удара', 'Плюс = отворено (надясно при десняк). Добре: до 1 градус.'],
    pathAngle: ['Път при удара', 'Плюс = отвътре навън. Добре: до 2 градуса.'],
    startDir: ['Посока на тръгване', 'Къде тръгва топката спрямо линията на замаха. Плюс = надясно.'],
    startVsTarget: ['Тръгване спрямо целта', 'Къде тръгва топката спрямо линията към целта, която задахте. Плюс = надясно. Добре: до 1°.'], aimVsTarget: ['Насочване на замаха', 'Накъде се движи патерът спрямо линията към целта. Плюс = надясно.'], pathVsTarget: ['Път спрямо целта', 'Посока на патера в удара спрямо линията към целта. Плюс = надясно.'],
    ballSpeed: ['Скорост на топката', 'Скоростта на топката веднага след удара.'], estDistance: ['Очаквано търкаляне', 'Колко далече би се търкаляла топката при скоростта на вашия грийн.'],
    impactPoint: ['Удар по лицето', 'Плюс = към върха. Добре: до 5 мм.'], strokeLen: ['Замах на патера назад', 'Дължина на замаха назад на главата на патера.'], throughCm: ['Патерът след удара', 'Колко напред продължава главата на патера след удара.'],
  },
};
export const puttMetricName = (k, lang) => ((MT[lang] || MT.en)[k] || MT.en[k] || [k])[0];
export const puttMetricWhat = (k, lang) => ((MT[lang] || MT.en)[k] || MT.en[k] || ['', ''])[1];

// formatting in real units (sw = shoulder widths ~ 0.21 x height)
export const PUTT_EXTRA = {
  faceAngle: { ideal: [-1, 1], unit: '°' }, pathAngle: { ideal: [-2, 2], unit: '°' }, startDir: { ideal: [-1, 1], unit: '°' },
  startVsTarget: { ideal: [-1, 1], unit: '°' }, aimVsTarget: { ideal: [-2, 2], unit: '°' }, pathVsTarget: { ideal: [-2, 2], unit: '°' },
  ballSpeed: { ideal: [0, 99], unit: 'm/s' }, estDistance: { ideal: [0, 99], unit: 'm' }, impactPoint: { ideal: [-5, 5], unit: 'mm' }, strokeLen: { ideal: [0, 999], unit: 'cm' }, throughCm: { ideal: [0, 999], unit: 'cm' },
};
export function puttMeta(k) { return PUTT_METRICS[k] || PUTT_EXTRA[k]; }
export function fmtPutt(k, v, { heightCm = 178, lang = 'en', speech = false } = {}) {
  const M = puttMeta(k); if (!M || !Number.isFinite(v)) return '–';
  let val = v, unit = M.unit;
  if (unit === 'sw') { val = v * 0.21 * heightCm; unit = 'cm'; }
  if (unit === '%') val = v * 100;
  const dp = unit === 's' ? 2 : unit === ':1' || unit === '×' || unit === 'm/s' || unit === 'm' ? 1 : 0;
  const dpx = unit === '°' && PUTT_EXTRA[k] ? 1 : dp;
  if (Math.abs(val) < 0.5 * 10 ** -dpx) val = 0;
  let txt = val.toFixed(dpx); if (lang === 'bg') txt = txt.replace('.', ',');
  if (speech) {
    const W = { en: { cm: 'centimetres', '°': 'degrees', s: 'seconds', ':1': 'to 1', '%': 'percent', mm: 'millimetres', 'm/s': 'metres per second', m: 'metres', '×': '' }, bg: { cm: 'сантиметра', '°': 'градуса', s: 'секунди', ':1': 'към 1', '%': 'процента', mm: 'милиметра', 'm/s': 'метра в секунда', m: 'метра', '×': '' } };
    return `${txt} ${(W[lang] || W.en)[unit]}`.trim();
  }
  const u = lang === 'bg' ? ({ cm: 'см', s: 'с', mm: 'мм', 'm/s': 'м/с', m: 'м' }[unit] || unit) : unit;
  return unit === ':1' ? `${txt}:1` : unit === '×' ? `${txt}×` : unit === '%' ? `${txt}%` : unit === '°' ? `${txt}°` : `${txt} ${u}`;
}
export function puttIdeal(k, o) { const M = puttMeta(k); if (!M) return ''; if (M.unit === 'sw' || M.ideal[1] >= 99) return ''; return `${fmtPutt(k, M.ideal[0], o)} … ${fmtPutt(k, M.ideal[1], o)}`; }

// short spoken cue after each putt
export function puttCue(rec, { lang = 'en', level = 'short' } = {}) {
  const m = rec.metrics || {};
  const bits = [];
  if (Number.isFinite(m.rhythm)) bits.push(lang === 'bg' ? `Ритъм ${m.rhythm.toFixed(1).replace('.', ',')}.` : `Rhythm ${m.rhythm.toFixed(1)}.`);
  if (Number.isFinite(m.faceAngle)) bits.push(lang === 'bg' ? `Лице ${Math.abs(m.faceAngle).toFixed(1).replace('.', ',')} градуса ${m.faceAngle > 0 ? 'отворено' : 'затворено'}.` : `Face ${Math.abs(m.faceAngle).toFixed(1)} degrees ${m.faceAngle > 0 ? 'open' : 'closed'}.`);
  const top = rec.faults && rec.faults[0];
  if (!top) return `${lang === 'bg' ? 'Добър пат.' : 'Good putt.'} ${bits.join(' ')}`;
  const t = puttFaultText(top.id, lang);
  return level === 'short' ? `${bits.join(' ')} ${t.cue}` : `${bits.join(' ')} ${t.title}. ${t.cue}`;
}

// coach card + walkthrough + session report for putts
export function puttSummary(rec, { lang = 'en', heightCm = 178 } = {}) {
  const m = rec.metrics || {}, o = { lang, heightCm };
  const linked = new Set((rec.faults || []).flatMap(f => FAULT_METRIC[f.id] || []));
  const GOOD = {
    en: { rhythm: v => `Good rhythm: ${v}.`, accel: () => 'The putter accelerates through the ball. Good.', headMove: () => 'Your head stays still. Good.', shoulderShare: () => 'Your shoulders make the stroke. Good.', faceAngle: v => `The face is square at impact (${v}).`, totalTime: v => `Good stroke time: ${v}.` },
    bg: { rhythm: v => `Добър ритъм: ${v}.`, accel: () => 'Патерът ускорява през топката. Добре.', headMove: () => 'Главата остава неподвижна. Добре.', shoulderShare: () => 'Раменете правят удара. Добре.', faceAngle: v => `Лицето е право при удара (${v}).`, totalTime: v => `Добро време на удара: ${v}.` },
  }[lang] || {};
  const good = Object.keys(GOOD).filter(k => Number.isFinite(m[k]) && !linked.has(k) && (puttMeta(k).ideal[0] <= m[k] && m[k] <= puttMeta(k).ideal[1])).map(k => GOOD[k](fmtPutt(k, m[k], o))).slice(0, 2);
  const top = rec.faults && rec.faults[0];
  const ft = top ? puttFaultText(top.id, lang) : null;
  let line = '';
  if (top) { const k = (FAULT_METRIC[top.id] || []).find(x => Number.isFinite(m[x])); if (k) line = `${puttMetricName(k, lang)}: ${fmtPutt(k, m[k], o)}${puttIdeal(k, o) ? ` (${lang === 'bg' ? 'добре' : 'good'}: ${puttIdeal(k, o)})` : ''}.`; }
  return { good, fix: ft ? { id: top.id, title: ft.title, cue: ft.cue, line } : null };
}
export const FAULT_METRIC = {
  decel: ['accel', 'lenRatio'], face_open: ['faceAngle'], face_closed: ['faceAngle'], start_right: ['startVsTarget', 'startDir'], start_left: ['startVsTarget', 'startDir'], aim_right: ['aimVsTarget'], aim_left: ['aimVsTarget'],
  head_move: ['headMove', 'headLift'], hands_stroke: ['shoulderShare'], quick_back: ['rhythm'], slow_back: ['rhythm'], rushed: ['totalTime'], too_slow: ['totalTime'],
  short_through: ['lenRatio'], body_sway: ['hipSway'], path_out_in: ['pathAngle'], path_in_out: ['pathAngle'], off_center: ['impactPoint'],
};

// session summary (consistency is the key amateur number)
export function puttSessionText(c, { lang = 'en' } = {}) {
  const bg = lang === 'bg', f = v => (bg ? v.toFixed(2).replace('.', ',') : v.toFixed(2));
  const lines = [];
  if (Number.isFinite(c.totalTimeSd)) {
    const pct = c.totalTimeSd / c.totalTimeMean * 100;
    lines.push(bg ? `Време до удара: ${f(c.totalTimeMean)} с, разлика между патовете ±${f(c.totalTimeSd)} с (${pct.toFixed(0)}%). ${pct <= 5 ? 'Много постоянно.' : pct <= 10 ? 'Добре. Целта е под 5%.' : 'Непостоянно. Ползвайте метронома.'}`
      : `Time to impact: ${f(c.totalTimeMean)} s, spread between putts ±${f(c.totalTimeSd)} s (${pct.toFixed(0)}%). ${pct <= 5 ? 'Very consistent.' : pct <= 10 ? 'Good. The goal is under 5%.' : 'Not consistent. Use the metronome.'}`);
  }
  if (Number.isFinite(c.rhythmMean)) lines.push(bg ? `Среден ритъм ${f(c.rhythmMean)}:1 (добре: около 2:1).` : `Average rhythm ${f(c.rhythmMean)}:1 (good: about 2:1).`);
  if (Number.isFinite(c.faceSd)) lines.push(bg ? `Разлика в лицето при удара ±${f(c.faceSd)}°.` : `Face at impact varies ±${f(c.faceSd)}°.`);
  if (Number.isFinite(c.startDirSd)) lines.push(bg ? `Разлика в посоката на тръгване ±${f(c.startDirSd)}°.` : `Start direction varies ±${f(c.startDirSd)}°.`);
  return lines;
}
