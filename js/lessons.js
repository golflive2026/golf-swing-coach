// Lessons from top teachers (GOLF Top 100, Golf Digest, Golf Monthly Top 50, Tour players, TPI),
// written again in plain words (one action per sentence). Each lesson names who teaches it and where,
// so the golfer can look up the original. Researched 16 Dec 2026.
// Keys are fault ids (faults.js) or "basics:<shot or club group>".

const L = (coach, src, en, bg) => ({ coach, src, en, bg });

export const LESSONS = {
  hands_away: [
    L("GOLFTEC", "GOLFTEC hand-path drill",
      { title: "Hands down by the back biceps", steps: ["Lay a stick on the ground behind your back foot, at 45°.", "Swing to the top.", "Bring your hands down along the stick, in line with your back upper arm.", "Do 10 slow swings, then half shots."] },
      { title: "Ръцете слизат покрай задния бицепс", steps: ["Сложете пръчка на земята зад задния крак, под 45°.", "Замахнете до горе.", "Свалете ръцете покрай пръчката, на линията на задната мишница.", "10 бавни замаха, после половин удари."] }),
    L("Cathy Kim (LPGA)", "GOLF.com",
      { title: "Wall of tees outside the ball", steps: ["Push 4 tees into the ground in a line, just outside the ball (the side away from you).", "Hit the ball without touching the tees.", "If you hit a tee, the heel of the club came too far out."] },
      { title: "Стена от тийове отвъд топката", steps: ["Забийте 4 тийа в редица точно отвъд топката (от далечната страна).", "Ударете топката, без да докоснете тийовете.", "Ако ударите тий, петата на стика е излязла твърде навън."] }),
    L("Trillium Rose", "GOLF.com",
      { title: "A box outside the ball", steps: ["Put an empty box (or a headcover) a little outside the ball.", "Swing and miss the box.", "Your hands must stay closer to your body to miss it."] },
      { title: "Кутия отвъд топката", steps: ["Сложете празна кутия (или калъф) малко отвъд топката.", "Замахнете, без да докоснете кутията.", "За да я пропуснете, ръцете трябва да останат по-близо до тялото."] }),
  ],
  shank: [
    L("Kellie Stenzel (GOLF Top 100)", "GOLF.com: 10 ways to stop shanking",
      { title: "After a shank: breathe and relax", steps: ["One shank causes the next one: you get tense.", "Take a deep breath.", "Make your hands and arms soft.", "Swing to a balanced finish.", "On the course, a hybrid or a wood has no hosel: use it until the shank is gone."] },
      { title: "След шанк: дишайте и се отпуснете", steps: ["Един шанк води до следващия: стягате се.", "Поемете дълбоко въздух.", "Направете ръцете меки.", "Замахнете до стабилен финал.", "На игрището хибрид или ууд няма шийка: ползвайте ги, докато шанкът мине."] }),
    L("Mike Bury (GOLF Teacher to Watch)", "GOLF.com heel drill",
      { title: "Back heel down", steps: ["Put a wedge under the outside of your back foot.", "Press the back heel down at address.", "Swing and keep the heel down until impact.", "You turn instead of moving toward the ball."] },
      { title: "Задната пета остава долу", steps: ["Сложете уедж под външната страна на задното ходило.", "В стойката натиснете задната пета надолу.", "Замахнете и пазете петата долу до удара.", "Така се въртите, а не отивате към топката."] }),
  ],
  early_extension: [
    L("Alison Curdt (PGA/LPGA Master Pro)", "GOLF.com Drill Skills",
      { title: "Chair behind you", steps: ["Put a chair just behind your backside at address.", "Swing slowly.", "Keep your backside on the chair from the backswing to the finish.", "If you lose the chair, you stood up toward the ball."] },
      { title: "Стол зад вас", steps: ["Сложете стол точно зад задника в стойката.", "Замахнете бавно.", "Задникът остава на стола от замаха назад до финала.", "Ако се отделите от стола, сте се изправили към топката."] }),
    L("Ludvig Åberg (PGA Tour) / Mark Blackburn", "Golf Digest",
      { title: "Feel the chair, then the front toes", steps: ["Do rehearsal swings with a chair against your backside.", "Feel the pressure on the chair all the time.", "As you start down, feel the pressure go into your front toes."] },
      { title: "Усетете стола, после предните пръсти", steps: ["Пробни замахи със стол до задника.", "Усещайте натиска върху стола през цялото време.", "Когато тръгнете надолу, усетете натиска в пръстите на предния крак."] }),
    L("TPI (Titleist Performance Institute)", "mytpi.com",
      { title: "Test: can you squat?", steps: ["Hold your arms straight in front of you.", "Squat as deep as you can, heels down.", "If your heels lift or you fall back, your body is stiff.", "Then stretch ankles and hips every day: the swing fault can come from the body."] },
      { title: "Тест: можете ли да клекнете?", steps: ["Протегнете ръцете напред.", "Клекнете колкото можете по-дълбоко, с пети на земята.", "Ако петите се вдигат или падате назад, тялото е сковано.", "Тогава разтягайте глезените и бедрата всеки ден: грешката може да идва от тялото."] }),
  ],
  stop_start: [
    L("Butch Harmon", "Golf Digest",
      { title: "Pump drill", steps: ["Swing to the top.", "Start down and stop halfway.", "Go back to the top.", "Now swing through and hit.", "You learn a smooth start of the downswing."] },
      { title: "Упражнение „помпа“", steps: ["Замахнете до горе.", "Тръгнете надолу и спрете по средата.", "Върнете се горе.", "Сега замахнете докрай и ударете.", "Така учите плавно начало на замаха надолу."] }),
    L("Tim Cooke (GOLF Top 100)", "GOLF.com pause drill",
      { title: "Pause, then let the arms follow", steps: ["Swing to the top and pause for a moment.", "Do not snatch with the arms.", "Let the body move toward the target first.", "The arms follow."] },
      { title: "Пауза, после ръцете следват", steps: ["Замахнете до горе и спрете за миг.", "Не дърпайте с ръцете.", "Първо тялото тръгва към целта.", "Ръцете го следват."] }),
    L("John Novosel (Tour Tempo)", "Tour Tempo research",
      { title: "3 to 1", steps: ["Most tour players swing back 3 times as long as down.", "From start to impact takes about one second.", "Use a metronome: 3 beats back, 1 beat down."] },
      { title: "3 към 1", steps: ["Повечето професионалисти замахват назад 3 пъти по-дълго, отколкото надолу.", "От началото до удара минава около секунда.", "Ползвайте метроном: 3 удара назад, 1 удар надолу."] }),
  ],
  rushed_transition: [
    L("Joe Hallett (Golf Digest Top 50)", "GolfLink",
      { title: "Drop-down drill", steps: ["Swing to the top and hold.", "Let the arms drop down a little, without turning.", "Then turn through to the finish."] },
      { title: "Упражнение „падане“", steps: ["Замахнете до горе и задръжте.", "Оставете ръцете да паднат малко, без да се завъртате.", "После се завъртете докрай до финала."] }),
    L("Tom Motley (Golf Monthly Top 50)", "Golf Monthly",
      { title: "Pump and jump", steps: ["Swing to the top.", "As you start down, push hard into your front foot.", "Feel the downswing start from the ground, not from the arms."] },
      { title: "Натиск в предния крак", steps: ["Замахнете до горе.", "Когато тръгнете надолу, натиснете силно в предния крак.", "Усетете, че замахът надолу започва от земята, не от ръцете."] }),
  ],
  too_close: [
    L("Claude coach (setup check)", "from your own shanks",
      { title: "Hands hang free", steps: ["Stand tall and let your arms hang.", "Bend from the hips until the club reaches the ground.", "Check: one hand-width between the hands and the thighs.", "Less than that: step back a little."] },
      { title: "Ръцете висят свободно", steps: ["Изправете се и пуснете ръцете да висят.", "Наведете се от бедрата, докато стикът стигне земята.", "Проверка: една длан между ръцете и бедрата.", "Ако е по-малко: отстъпете малко назад."] }),
  ],
  decel: [
    L("Butch Harmon", "Golf Digest: 3 short-game tips",
      { title: "Set up like impact, little hands", steps: ["At address put the weight and the hands a little forward, as you want them at impact.", "Use little hand action.", "Turn the body a little back and through.", "The low point moves in front of the ball."] },
      { title: "Стойка като в удара, малко ръце", steps: ["В стойката сложете тежестта и ръцете малко напред, както искате да са в удара.", "Почти без движение на китките.", "Завъртете тялото малко назад и напред.", "Най-ниската точка отива пред топката."] }),
    L("Mike Dickson (GOLF Top 100)", "GOLF.com: 3 chipping fundamentals",
      { title: "Do not lean the shaft too much", steps: ["Too much shaft lean takes away loft and bounce: fat or thin.", "Point the butt of the club at your belt buckle.", "Ball in the middle or a little forward, unless the lie is bad."] },
      { title: "Не накланяйте стика твърде напред", steps: ["Твърде наклонен стик губи ъгъл и отскок: дебел или тънък удар.", "Краят на дръжката сочи към токата на колана.", "Топката в средата или малко напред, освен при лош терен."] }),
    L("Alex Fisher (Golf Digest Best Young Teacher)", "Golf Digest",
      { title: "Keep the chip setup simple", steps: ["Stand square, ball in the middle.", "Relax and keep good posture.", "To check the weight is forward, lift your back heel."] },
      { title: "Простата стойка за чип", steps: ["Застанете право, топката в средата.", "Отпуснете се, пазете стойката.", "За проверка, че тежестта е напред, вдигнете задната пета."] }),
  ],
  "basics:chip": [],
  "basics:pitch": [],
  "basics:bunker": [
    L("David Armitage (GOLF Top 100)", "GOLF.com Top 100 Sessions",
      { title: "Open face for the bounce, not a wild stance", steps: ["Open the club face a little: the bounce slides through the sand.", "Do not open your stance a lot: the start line gets random.", "Change the distance with another wedge or face, not with the speed."] },
      { title: "Отворено лице за отскока, не крайна стойка", steps: ["Отворете малко лицето на стика: отскокът се плъзга през пясъка.", "Не отваряйте много стойката: посоката става случайна.", "Разстоянието сменяйте с друг уедж или лице, не със силата."] }),
    L("David Armitage / Ernie Els", "GOLF.com: 2 best bunker drills",
      { title: "Rake behind, two lines", steps: ["Put the rake about a foot behind the ball: if you sway back, you hit it.", "Draw two lines in the sand.", "Hit the sand between the lines 2–3 times, then hit a ball."] },
      { title: "Гребло отзад, две линии", steps: ["Сложете греблото на около 30 см зад топката: ако се плъзнете назад, го удряте.", "Начертайте две линии в пясъка.", "Ударете пясъка между линиите 2–3 пъти, после топка."] }),
    L("Andrew Rice (GOLF Top 100)", "GOLF.com Play Smart",
      { title: "Enter the sand at the line", steps: ["Draw a line across your stance.", "Hit the sand at the line, no ball.", "On the course, imagine the line a few centimetres behind the ball."] },
      { title: "Влезте в пясъка на линията", steps: ["Начертайте линия напреки на стойката.", "Удряйте пясъка на линията, без топка.", "На игрището си представете линията няколко сантиметра зад топката."] }),
  ],
  "basics:driver": [
    L("Erika Larkin (GOLF Top 100)", "GOLF.com: 5 driving keys",
      { title: "Ball forward, back shoulder lower", steps: ["Ball in line with the inside of your front heel.", "Grip with the front hand first.", "As the back hand goes on, let the back shoulder go a little lower.", "This tilt helps you hit up on the ball."] },
      { title: "Топката напред, задното рамо по-ниско", steps: ["Топката срещу вътрешната страна на предната пета.", "Хванете първо с предната ръка.", "Докато слагате задната ръка, задното рамо слиза малко по-ниско.", "Този наклон помага да ударите нагоре."] }),
    L("Joe Hallett (GOLF Top 100)", "Titleist / GOLF.com",
      { title: "Find your stance width", steps: ["Hit some drives with the feet a little inside shoulder width.", "Then at shoulder width.", "Then a little wider.", "Keep the width that gives the best contact. When you play well, the stance tends to get too wide."] },
      { title: "Намерете ширината на стойката", steps: ["Ударете няколко драйва с крака малко по-тесни от раменете.", "После колкото раменете.", "После малко по-широко.", "Пазете ширината с най-добър контакт. Когато играете добре, стойката тайно се разширява."] }),
    L("Andrew Rice (GOLF Top 100)", "GOLF.com: 2 driver setup tweaks",
      { title: "Step back and tilt", steps: ["Set the ball position first.", "Step back with the trail leg.", "Run the back hand down the back leg: the knee tilts in a little."] },
      { title: "Крачка назад и наклон", steps: ["Първо поставете топката.", "Отстъпете назад със задния крак.", "Плъзнете задната ръка надолу по задния крак: коляното се наклонява леко навътре."] }),
  ],
};
// the short game uses the same lessons
LESSONS["basics:chip"] = LESSONS.decel;
LESSONS["basics:pitch"] = LESSONS.decel;
LESSONS.over_the_top = LESSONS.hands_away.slice(0, 1).concat(LESSONS.rushed_transition);
LESSONS.stand_up = LESSONS.early_extension;
LESSONS.hands_out = LESSONS.hands_away;
LESSONS.short_rush = LESSONS.stop_start.slice(2).concat(LESSONS.decel.slice(0, 1));

// Lessons for a swing: its first two faults (and the shank lessons when it is a shank or the risk is high),
// then the basics of its shot type / club group. No more than 6.
export function lessonsFor(rec, { group = null } = {}) {
  const ids = (rec.faults || []).slice(0, 2).map(f => f.id);
  if ((rec.result || []).includes('shank') || (rec.shankRisk && rec.shankRisk.level === 'high')) ids.unshift('shank');
  if (['chip', 'pitch', 'bunker'].includes(rec.shot)) ids.push('basics:' + rec.shot);
  if (group === 'driver' || group === 'wood') ids.push('basics:driver');
  const out = [], seen = new Set();
  for (const id of ids) for (const l of LESSONS[id] || []) { const k = l.coach + l.en.title; if (!seen.has(k)) { seen.add(k); out.push({ ...l, for: id }); } }
  return out.slice(0, 6);
}
