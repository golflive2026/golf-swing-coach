// Coaching texts for every fault, in plain language (ASD-STE100 style: short sentences,
// one instruction per sentence, simple words, golf words explained once).
// en = English, bg = Bulgarian. Keys: title, cue (one swing thought), why, steps[], drill.
// "Hosel" = the neck of the club, where the shaft joins the head. A shank = the ball hits the hosel.

export const FAULT_TEXT = {
  too_close: {
    en: {
      title: 'You stand too close to the ball',
      cue: 'Give your arms room. Hands hang under your chin.',
      why: 'Your hands are too close to your body at address. In the downswing your arms have no room. They push out toward the ball. Then the neck of the club hits the ball first. That is a shank.',
      steps: [
        'Take your address.',
        'Let go of the club with your back hand. Let that arm hang loose.',
        'Your hands must hang under your chin, about one fist from your legs.',
        'If the club is now on its heel, step back a little. Do not pull your hands in.',
      ],
      drill: 'Hang-the-arms drill. Before each ball, let both arms hang down. Then hold the club where your hands are. Do this ten times.',
    },
    bg: {
      title: 'Стоите твърде близо до топката',
      cue: 'Дайте място на ръцете. Ръцете висят под брадичката.',
      why: 'При стойката ръцете ви са твърде близо до тялото. При замаха надолу ръцете нямат място. Те излизат напред към топката. Тогава шийката на стика удря топката първа. Това е шанк.',
      steps: [
        'Заемете стойка.',
        'Пуснете стика със задната ръка. Оставете ръката да виси свободно.',
        'Ръцете трябва да висят под брадичката, на около един юмрук от краката.',
        'Ако стикът стои на петата си, отстъпете леко назад. Не дърпайте ръцете към себе си.',
      ],
      drill: 'Упражнение „висящи ръце“. Преди всяка топка отпуснете двете ръце надолу. После хванете стика там, където са ръцете. Направете го десет пъти.',
    },
  },
  too_far: {
    en: {
      title: 'You reach for the ball (you stand too far)',
      cue: 'Step closer. Let your arms hang straight down.',
      why: 'Your hands are far in front of your shoulders. When you reach, your weight goes onto your toes. In the downswing your body falls toward the ball. Then the neck of the club comes to the ball. This causes shanks and thin shots.',
      steps: [
        'Put your weight in the middle of your feet, not on your toes.',
        'Let your arms hang. Your hands must be under your chin.',
        'Move your feet closer until the club sits flat on the ground.',
        'Your shoulders must feel relaxed, not stretched.',
      ],
      drill: 'Toe check. At address, move your toes inside your shoes. If you cannot, you are on your toes. Step closer.',
    },
    bg: {
      title: 'Посягате към топката (стоите твърде далече)',
      cue: 'Пристъпете по-близо. Ръцете висят право надолу.',
      why: 'Ръцете ви са далече пред раменете. Когато посягате, тежестта отива на пръстите на краката. При замаха надолу тялото пада към топката. Тогава шийката на стика отива към топката. Така се получават шанк и тънки удари.',
      steps: [
        'Тежестта е в средата на стъпалата, не на пръстите.',
        'Оставете ръцете да висят. Ръцете са под брадичката.',
        'Приближете краката, докато стикът легне плоско на земята.',
        'Раменете трябва да са отпуснати, не опънати.',
      ],
      drill: 'Проверка с пръстите. При стойката мърдайте пръстите в обувките. Ако не можете, стоите на пръсти. Пристъпете по-близо.',
    },
  },
  locked_knees: {
    en: {
      title: 'Your legs are straight and locked',
      cue: 'Soft knees, like a goalkeeper.',
      why: 'Your knees are almost straight at address. Straight legs lock your hips, so your hips cannot turn. This gives the locked feeling. Then your upper body must lift or slide to make a backswing.',
      steps: [
        'Stand tall.',
        'Bend forward from your hips. Push your backside back.',
        'Bend your knees a little, until you feel ready to move.',
        'Your knees must be above the balls of your feet.',
      ],
      drill: 'Small-jump check. Make a small jump and land. Keep that knee bend for your address.',
    },
    bg: {
      title: 'Краката ви са прави и заключени',
      cue: 'Меки колене, като вратар.',
      why: 'При стойката коленете ви са почти прави. Правите крака заключват таза и той не може да се завърти. Оттук идва чувството, че сте „заключен“. Тогава горната част на тялото трябва да се изправи или да се плъзне, за да направи замах назад.',
      steps: [
        'Изправете се.',
        'Наведете се напред от таза. Избутайте седалището назад.',
        'Свийте леко коленете, докато се почувствате готов за движение.',
        'Коленете трябва да са над възглавничките на стъпалата.',
      ],
      drill: 'Проверка с подскок. Подскочете леко и се приземете. Запазете това свиване на коленете за стойката.',
    },
  },
  too_upright: {
    en: {
      title: 'You stand too upright',
      cue: 'Bend from the hips. Chest over the ball.',
      why: 'You do not bend forward enough at address. Your arms have no space to swing. Then your body moves toward the ball to find it.',
      steps: [
        'Hold a club across the front of your hips.',
        'Push the club back with your hips. Bend forward. Keep your back straight.',
        'Stop when your chest points at the ball.',
        'Let your arms hang from there.',
      ],
      drill: 'Club-on-hips bend. Do this bend ten times, slowly, before you hit.',
    },
    bg: {
      title: 'Стоите твърде изправен',
      cue: 'Наведете се от таза. Гърдите над топката.',
      why: 'При стойката не се навеждате достатъчно напред. Ръцете нямат място да замахнат. Тогава тялото тръгва към топката, за да я намери.',
      steps: [
        'Хванете стик напречно пред таза.',
        'Избутайте стика назад с таза. Наведете се напред. Гърбът е прав.',
        'Спрете, когато гърдите сочат към топката.',
        'Оттам оставете ръцете да висят.',
      ],
      drill: 'Навеждане със стик на таза. Направете го бавно десет пъти преди удара.',
    },
  },
  too_bent: {
    en: {
      title: 'You bend over too much',
      cue: 'Stand a little taller. Proud chest.',
      why: 'You bend forward too much at address. It is hard to turn from this position. In the downswing you stand up to make room. This pushes the club out.',
      steps: ['Lift your chest a little. Make your back long.', 'Keep your knees soft.', 'Keep your hands under your chin.'],
      drill: 'Mirror check. Look at yourself from the side. Your back must be a straight line.',
    },
    bg: {
      title: 'Навеждате се твърде много',
      cue: 'Изправете се малко. Гордо изпъчени гърди.',
      why: 'При стойката се навеждате твърде много напред. От тази позиция е трудно да се завъртите. При замаха надолу се изправяте, за да направите място. Това изтласква стика навън.',
      steps: ['Повдигнете леко гърдите. Удължете гърба.', 'Коленете са меки.', 'Ръцете са под брадичката.'],
      drill: 'Проверка в огледало. Погледнете се отстрани. Гърбът трябва да е права линия.',
    },
  },
  stance_narrow: {
    en: {
      title: 'Your feet are too close together',
      cue: 'Feet about shoulder width.',
      why: 'Your stance is narrow. You have a small base, so you lose balance when you turn hard.',
      steps: ['For a middle iron, put your heels about shoulder width apart.', 'For the driver, go a little wider.'],
      drill: 'Put a club on the ground across your toes. Put two tees at shoulder width. Set your feet at the tees.',
    },
    bg: {
      title: 'Стъпалата ви са твърде близо едно до друго',
      cue: 'Краката на ширината на раменете.',
      why: 'Стойката ви е тясна. Основата е малка и губите равновесие, когато се въртите силно.',
      steps: ['За средно желязо петите са на ширината на раменете.', 'За драйвер — малко по-широко.'],
      drill: 'Сложете стик на земята пред пръстите. Сложете две тийчета на ширината на раменете. Поставете краката до тях.',
    },
  },
  stance_wide: {
    en: {
      title: 'Your feet are too far apart',
      cue: 'Bring your feet in a little.',
      why: 'A very wide stance blocks your hip turn. You feel stable, but locked. It also makes you slide away from the ball.',
      steps: ['Put your feet about shoulder width apart for irons.', 'Turn your back foot out a little, about 20 degrees. This frees your turn.'],
      drill: 'Hit ten balls with your feet only shoulder width apart. Feel how easy the turn is.',
    },
    bg: {
      title: 'Краката ви са твърде раздалечени',
      cue: 'Приберете малко краката.',
      why: 'Много широката стойка блокира завъртането на таза. Чувствате се стабилен, но заключен. Освен това се плъзгате настрани от топката.',
      steps: ['За железата краката са на ширината на раменете.', 'Завъртете задното стъпало леко навън, около 20 градуса. Това освобождава завъртането.'],
      drill: 'Ударете десет топки с крака само на ширината на раменете. Усетете колко лесно е завъртането.',
    },
  },
  sway: {
    en: {
      title: 'You slide away from the ball (sway)',
      cue: 'Turn in a barrel. Do not slide.',
      why: 'In the backswing your hips and head move sideways, away from the target. They do not turn. You lose your centre. Then you must slide back to find the ball. Your contact becomes random.',
      steps: [
        'At address, put your weight on the inside of your back foot. Keep it there.',
        'Start the backswing. Turn your back pocket behind you. Do not move it sideways.',
        'Your head can move a little. Keep it inside your back foot.',
        'At the top, feel the pressure in your back heel, not on the outside of the foot.',
      ],
      drill: 'Bag drill. Put your golf bag just outside your back hip. Make slow backswings. Do not touch the bag. Do ten. Then hit five balls.',
    },
    bg: {
      title: 'Плъзгате се встрани от топката',
      cue: 'Въртете се като в бъчва. Без плъзгане.',
      why: 'При замаха назад тазът и главата се местят встрани, далече от целта. Те не се завъртат. Губите центъра си. После трябва да се плъзнете обратно, за да намерите топката. Ударът става случаен.',
      steps: [
        'При стойката сложете тежестта на вътрешната страна на задното стъпало. Задръжте я там.',
        'Започнете замаха назад. Завъртете задния си джоб назад зад вас. Не го местете встрани.',
        'Главата може да се движи малко. Дръжте я над задното стъпало.',
        'Горе усетете натиска в задната пета, а не по външния ръб на стъпалото.',
      ],
      drill: 'Упражнение с чантата. Сложете голф чантата точно до задното бедро. Правете бавни замахи назад, без да докосвате чантата. Десет пъти. После ударете пет топки.',
    },
  },
  reverse_pivot: {
    en: {
      title: 'Your weight goes the wrong way (reverse pivot)',
      cue: 'Load into your back leg going back.',
      why: 'At the top your body leans toward the target. It must turn behind the ball. Then in the downswing you fall back. This gives weak slices, tops and fat shots.',
      steps: ['In the backswing, turn your chest over your back leg.', 'At the top, feel that you sit into your back hip.', 'Your front shoulder goes down and across, not up.'],
      drill: 'Step drill. Start with your feet together. Step back with your back foot as you swing back. Step forward as you swing down.',
    },
    bg: {
      title: 'Тежестта отива в грешна посока',
      cue: 'При замаха назад натоварете задния крак.',
      why: 'Горе тялото ви се накланя към целта. То трябва да се завърти зад топката. После при замаха надолу падате назад. Така се получават слаби слайсове, топнати и дебели удари.',
      steps: ['При замаха назад завъртете гърдите над задния крак.', 'Горе усетете, че сядате в задното бедро.', 'Предното рамо отива надолу и напреки, не нагоре.'],
      drill: 'Упражнение с крачка. Започнете с краката заедно. При замаха назад пристъпете назад със задния крак. При замаха надолу пристъпете напред.',
    },
  },
  restricted_turn: {
    en: {
      title: 'Your shoulders do not turn enough (the locked feeling)',
      cue: 'Turn your back to the target.',
      why: 'Your shoulders stop turning too early. Then your arms try to finish the backswing alone. You feel locked and short. Then you rush from the top.',
      steps: [
        'Turn your back foot out about 20 degrees. This frees your hips at once.',
        'You can let your front heel lift a little. That is OK.',
        'Feel your front shoulder move under your chin.',
        'At the top, your back must point at the target.',
      ],
      drill: 'Crossed-arms turn. Cross your arms on your chest. Take your golf posture. Turn until your front shoulder points at the ball. Do ten slow turns. Then swing with the same feeling.',
    },
    bg: {
      title: 'Раменете не се завъртат достатъчно (чувството за заключване)',
      cue: 'Обърнете гръб към целта.',
      why: 'Раменете спират да се въртят твърде рано. Тогава ръцете се опитват сами да довършат замаха назад. Чувствате се заключен и къс. После бързате отгоре.',
      steps: [
        'Завъртете задното стъпало навън около 20 градуса. Това веднага освобождава таза.',
        'Можете да оставите предната пета да се повдигне малко. Това е нормално.',
        'Усетете как предното рамо минава под брадичката.',
        'Горе гърбът ви трябва да сочи към целта.',
      ],
      drill: 'Завъртане с кръстосани ръце. Кръстосайте ръцете на гърдите. Заемете голф стойка. Въртете се, докато предното рамо сочи топката. Десет бавни завъртания. После замахнете със същото усещане.',
    },
  },
  restricted_hips: {
    en: {
      title: 'Your hips do not turn',
      cue: 'Let the hips turn. Back pocket goes back.',
      why: 'Your hips stay locked. Then your shoulders cannot turn fully. This makes the swing stiff and short.',
      steps: ['Turn your back foot out a little.', 'Feel your back pocket move back and behind you.', 'At the top, let your front knee point a little behind the ball.'],
      drill: 'Belt-buckle drill. At the top, turn your belt buckle to point behind the ball. Do ten slow turns.',
    },
    bg: {
      title: 'Тазът ви не се завърта',
      cue: 'Оставете таза да се завърти. Задният джоб отива назад.',
      why: 'Тазът остава заключен. Тогава раменете не могат да се завъртят докрай. Замахът става скован и къс.',
      steps: ['Завъртете задното стъпало леко навън.', 'Усетете как задният джоб отива назад, зад вас.', 'Горе оставете предното коляно да сочи малко зад топката.'],
      drill: 'Упражнение с катарамата. Горе завъртете катарамата на колана да сочи зад топката. Десет бавни завъртания.',
    },
  },
  short_backswing: {
    en: {
      title: 'You do not finish your backswing',
      cue: 'Finish the backswing. Then start down.',
      why: 'Your hands stop low. The swing is too short. The downswing starts before you are ready. This leads to rushing.',
      steps: [
        'Swing your front arm up and across, until your hands are above your back shoulder.',
        'Let your wrists bend. Halfway back, the club points at the sky.',
        'Count "one, two" going back. Start down on "three".',
      ],
      drill: 'Stop-at-the-top drill. Swing to the top. Stop for one second. Then hit. Do five balls.',
    },
    bg: {
      title: 'Не довършвате замаха назад',
      cue: 'Довършете замаха назад. После тръгнете надолу.',
      why: 'Ръцете ви спират ниско. Замахът е твърде къс. Замахът надолу започва, преди да сте готов. Това води до бързане.',
      steps: [
        'Вдигнете предната ръка нагоре и напреки, докато ръцете са над задното рамо.',
        'Оставете китките да се сгънат. По средата на замаха назад стикът сочи небето.',
        'Бройте „едно, две“ при замаха назад. Тръгнете надолу на „три“.',
      ],
      drill: 'Спиране горе. Замахнете до горе. Спрете за една секунда. После ударете. Пет топки.',
    },
  },
  rushed_backswing: {
    en: {
      title: 'Your backswing is too fast',
      cue: 'Slow and smooth going back.',
      why: 'Your backswing is very fast. You have no time to turn. Your arms take control.',
      steps: ['Say "one and" going back, and "two" at the ball.', 'Make the first part of the backswing slow and wide.'],
      drill: 'Count out loud. Hit ten balls and say "one and two" each time.',
    },
    bg: {
      title: 'Замахът назад е твърде бърз',
      cue: 'Бавно и плавно назад.',
      why: 'Замахът ви назад е много бърз. Нямате време да се завъртите. Ръцете поемат контрола.',
      steps: ['Казвайте „едно и“ при замаха назад и „две“ при топката.', 'Направете началото на замаха назад бавно и широко.'],
      drill: 'Бройте на глас. Ударете десет топки и всеки път кажете „едно и две“.',
    },
  },
  rushed_transition: {
    en: {
      title: 'You rush from the top',
      cue: 'Finish going back. Then go.',
      why: 'Your downswing starts before your backswing ends. Good players take about three counts back and one count down. When you rush, the club goes out and over. This can also cause a shank.',
      steps: [
        'At the top, feel a very small pause. Let the club change direction by itself.',
        'Start down with your lower body. Make a small push into your front foot. Do not start with your hands.',
        'Hold the club lightly, about four out of ten.',
        'Count "one, two, three" going back and "four" going through.',
      ],
      drill: 'Pause drill. Swing to the top. Hold for one full second. Then swing through. Do ten balls. Then hit ten normal swings with the same rhythm.',
    },
    bg: {
      title: 'Бързате отгоре',
      cue: 'Довършете назад. После тръгнете.',
      why: 'Замахът надолу започва, преди замахът назад да е свършил. Добрите играчи броят около три назад и едно надолу. Когато бързате, стикът излиза навън и отгоре. Това също може да доведе до шанк.',
      steps: [
        'Горе усетете съвсем малка пауза. Оставете стика сам да смени посоката.',
        'Тръгнете надолу с долната част на тялото. Леко натиснете предния крак. Не започвайте с ръцете.',
        'Дръжте стика леко, около четири от десет.',
        'Бройте „едно, две, три“ назад и „четири“ при удара.',
      ],
      drill: 'Упражнение с пауза. Замахнете до горе. Задръжте една цяла секунда. После ударете. Десет топки. После десет нормални замаха със същия ритъм.',
    },
  },
  stop_start: {
    en: {
      title: 'Stop-start rhythm: slow back, long stop, then a hit from the top',
      cue: 'One smooth motion. No stop at the top.',
      why: 'Your backswing is slow. Then your hands stop at the top. Then you fire the downswing very fast. The change of direction becomes a jerk with your hands and arms. It feels rushed. The club goes out, and your body stays behind. Good rhythm is about three counts back and one count down, in one flowing motion.',
      steps: [
        'Swing back a little more freely. Do not draw the club back in slow motion.',
        'Let the club change direction while it is still finishing going back. Do not make a full stop at the top.',
        'Start down with a small push into your front foot. Then let your arms fall.',
        'Hold the club lightly, so it can flow.',
      ],
      drill: 'Non-stop swings. Make three swings back and through without a stop. Brush the grass each time. Then hit one ball with the same rhythm. Or hum a steady "one, two, three, four".',
    },
    bg: {
      title: 'Ритъм „спри-тръгни“: бавно назад, дълго спиране, после удар отгоре',
      cue: 'Едно плавно движение. Без спиране горе.',
      why: 'Замахът ви назад е бавен. После ръцете спират горе. После изстрелвате замаха надолу много бързо. Смяната на посоката става рязко движение с ръцете. Усеща се като бързане. Стикът излиза навън, а тялото изостава. Добрият ритъм е около три назад и едно надолу, в едно плавно движение.',
      steps: [
        'Замахнете назад малко по-свободно. Не теглете стика назад на забавен каданс.',
        'Оставете стика да смени посоката, докато още довършва замаха назад. Не спирайте напълно горе.',
        'Тръгнете надолу с лек натиск в предния крак. После оставете ръцете да паднат.',
        'Дръжте стика леко, за да може да тече.',
      ],
      drill: 'Замахи без спиране. Направете три замаха назад и напред без спиране. Всеки път докоснете тревата. После ударете една топка със същия ритъм. Или си тананикайте равномерно „едно, две, три, четири“.',
    },
  },
  early_extension: {
    en: {
      title: 'Your hips move toward the ball (early extension)',
      cue: 'Keep your backside back through impact.',
      why: 'In the downswing your hips move toward the ball and your body stands up. This moves the whole club closer to the ball. The neck of the club comes first. This is the number one cause of shanks.',
      steps: [
        'At address, imagine a wall that touches your backside.',
        'In the backswing, keep your back buttock on the wall.',
        'In the downswing, move your front buttock back to the wall while you turn. Your hips go back and around, not forward.',
        'Stay bent over until the ball is gone. Keep your chest down through impact.',
      ],
      drill: 'Chair drill. Put a chair or your golf bag so it touches your backside at address. Hit half shots. Keep touching it through impact. Do fifteen.',
    },
    bg: {
      title: 'Тазът ви тръгва към топката (ранно изправяне)',
      cue: 'Седалището остава назад през удара.',
      why: 'При замаха надолу тазът ви тръгва към топката и тялото се изправя. Така целият стик се приближава до топката. Шийката на стика стига първа. Това е причина номер едно за шанк.',
      steps: [
        'При стойката си представете стена, която докосва седалището ви.',
        'При замаха назад задната половина на седалището остава на стената.',
        'При замаха надолу върнете предната половина на седалището към стената, докато се въртите. Тазът отива назад и около, не напред.',
        'Останете наведен, докато топката излети. Гърдите остават надолу през удара.',
      ],
      drill: 'Упражнение със стол. Сложете стол или голф чантата така, че да докосва седалището при стойката. Удряйте половин замахи. Останете в допир през удара. Петнадесет пъти.',
    },
  },
  hands_away: {
    en: {
      title: 'Your hands go down far from your body (not past your right front pocket)',
      cue: 'Back elbow to your right front pocket. Hands close.',
      why: 'From the top your hands and arms start first. They go down far from your body, out toward the ball. Your hips turn a little, but the hands do not come in. Then the club comes from outside and the neck of the club can hit the ball. Good players bring the hands down close: they pass in front of the right front pocket.',
      steps: [
        'At the top, let your back elbow drop down to your side first.',
        'Feel your hands fall straight down, close to your right front pocket.',
        'Only then turn your chest to the target.',
        'Keep your grip and arms soft. Hard arms throw the club out.',
      ],
      drill: 'Pocket drill. Do slow swings without a ball. Stop halfway down: your hands must be in front of your right front pocket, a hand-width from your leg. Do 10. Then hit half shots with the same feeling. Also: put a headcover 3 cm outside the ball and do not touch it.',
    },
    bg: {
      title: 'Ръцете слизат далече от тялото (не минават покрай десния преден джоб)',
      cue: 'Задният лакът към десния джоб. Ръцете близо.',
      why: 'От горе ръцете тръгват първи. Те слизат далече от тялото, навън към топката. Тазът се завърта малко, но ръцете не влизат навътре. Тогава стикът идва отвън и шийката може да удари топката. Добрите играчи свалят ръцете близо до тялото: те минават пред десния преден джоб.',
      steps: [
        'Горе оставете първо задния лакът да падне до тялото.',
        'Усетете как ръцете падат право надолу, близо до десния преден джоб.',
        'Едва след това завъртете гърдите към целта.',
        'Хватът и ръцете са меки. Твърдите ръце хвърлят стика навън.',
      ],
      drill: 'Упражнение „джоб“. Направете бавни замахи без топка. Спрете по средата надолу: ръцете трябва да са пред десния преден джоб, на една длан от крака. Направете 10. После половин удари със същото усещане. И още: сложете калъф на 3 см отвъд топката и не го докосвайте.',
    },
  },
  over_the_top: {
    en: {
      title: 'Your hands come down outside the way they went up (over the top)',
      cue: 'Drop first, then turn.',
      why: 'From the top your shoulders and arms turn first. The hands come down further out than they went up. The club comes from outside to inside. This gives slices, pulls and, with the face open, shanks. It is the most common fault of high-handicap golfers.',
      steps: [
        'Start the downswing with the lower body. Let the arms drop.',
        'Keep your back to the target a moment longer.',
        'Feel that the hands come down under the way they went up.',
      ],
      drill: 'Stick behind the trail foot. Put a stick or club on the ground behind your back foot at 45°. On the way down, bring your hands down along it. 10 slow swings, then half shots.',
    },
    bg: {
      title: 'Ръцете слизат по-навън, отколкото са се качили (отгоре-навън)',
      cue: 'Първо падане, после завъртане.',
      why: 'От горе раменете и ръцете се завъртат първи. Ръцете слизат по-навън, отколкото са се качили. Стикът идва отвън навътре. Това дава слайс, издърпан удар и при отворено лице шанк. Това е най-честата грешка при голфърите с висок хендикап.',
      steps: [
        'Започнете замаха надолу с долната част на тялото. Оставете ръцете да паднат.',
        'Задържете гърба към целта още миг.',
        'Усетете, че ръцете слизат под пътя, по който са се качили.',
      ],
      drill: 'Пръчка зад задния крак. Сложете пръчка или стик на земята зад задния крак под 45°. Надолу свалете ръцете покрай нея. 10 бавни замаха, после половин удари.',
    },
  },
  hands_out: {
    en: {
      title: 'Your hands move out toward the ball',
      cue: 'Hands stay close. They pass your right front pocket.',
      why: 'At impact your hands are further from your body than at address. The club moves out toward the ball. Then the neck of the club hits the ball. This is exactly how a shank happens.',
      steps: [
        'Start the downswing with your back elbow. Let it drop toward your back hip.',
        'Your hands must pass close to your right front pocket on the way down.',
        'Feel that you swing out to the right, but from the inside, with your hands close.',
        'Keep your arms soft. Tense arms push out.',
      ],
      drill: 'Headcover drill. Put a headcover about 3 cm outside the ball. Hit balls. Do not touch the headcover. If you touch it, your hands went out. Do twenty.',
    },
    bg: {
      title: 'Ръцете ви излизат напред към топката',
      cue: 'Ръцете остават близо. Минават покрай десния преден джоб.',
      why: 'При удара ръцете ви са по-далече от тялото, отколкото при стойката. Стикът се движи навън към топката. Тогава шийката на стика удря топката. Точно така става шанкът.',
      steps: [
        'Започнете замаха надолу със задния лакът. Оставете го да падне към задното бедро.',
        'Ръцете трябва да минат близо до десния преден джоб по пътя надолу.',
        'Усетете, че замахвате навън надясно, но отвътре, с ръце близо до тялото.',
        'Ръцете са меки. Напрегнатите ръце излизат навън.',
      ],
      drill: 'Упражнение с калъфа. Сложете калъф за стик на около 3 см отвъд топката. Удряйте топки, без да докосвате калъфа. Ако го докоснете, ръцете са излезли навън. Двадесет пъти.',
    },
  },
  head_toward_ball: {
    en: {
      title: 'You fall toward the ball (onto your toes)',
      cue: 'Weight in your heels through impact.',
      why: 'Your head and chest move toward the ball. This means your weight goes onto your toes. The club moves out with you. This causes shanks.',
      steps: ['At address, put your weight in the middle of your feet.', 'In the downswing, feel the pressure move into your front heel.', 'Finish in balance. You must be able to lift your front toes at the finish.'],
      drill: 'Toes-up swings. Hit half shots with your toes lifted a little inside your shoes. With your weight in the heels, shanks stop.',
    },
    bg: {
      title: 'Падате към топката (на пръсти)',
      cue: 'Тежестта в петите през удара.',
      why: 'Главата и гърдите ви се движат към топката. Това значи, че тежестта отива на пръстите. Стикът тръгва навън заедно с вас. Така се получава шанк.',
      steps: ['При стойката тежестта е в средата на стъпалата.', 'При замаха надолу усетете натиска в предната пета.', 'Завършете в равновесие. На финала трябва да можете да повдигнете пръстите на предния крак.'],
      drill: 'Замахи с повдигнати пръсти. Удряйте половин замахи с леко повдигнати пръсти в обувките. С тежест в петите шанковете спират.',
    },
  },
  stand_up: {
    en: {
      title: 'You stand up before impact',
      cue: 'Stay bent over until the ball is gone.',
      why: 'Your back becomes more upright before impact. Then your arms must throw the club to reach the ball.',
      steps: ['Keep your chest pointing at the ball through impact.', 'Feel that you turn your chest over the ball, not up and away.'],
      drill: 'Freeze at impact. Hit half shots and stop at impact. Check that your back angle is the same as at address.',
    },
    bg: {
      title: 'Изправяте се преди удара',
      cue: 'Останете наведен, докато топката излети.',
      why: 'Гърбът ви се изправя преди удара. Тогава ръцете трябва да хвърлят стика, за да стигнат топката.',
      steps: ['Гърдите сочат към топката през удара.', 'Усетете, че въртите гърдите над топката, а не нагоре и встрани.'],
      drill: 'Замразяване при удара. Удряйте половин замахи и спрете при удара. Проверете дали ъгълът на гърба е същият като при стойката.',
    },
  },
  head_dip: {
    en: {
      title: 'Your head drops in the downswing',
      cue: 'Stay level. Same height through impact.',
      why: 'Your head moves down toward the ground. This changes the low point of the swing and gives fat shots.',
      steps: ['Keep a little more space under your chin.', 'Turn your chest. Do not squat down.'],
      drill: 'Shadow line. Put a club on the ground along the shadow of your head. Keep the shadow at the club through the swing.',
    },
    bg: {
      title: 'Главата ви пада при замаха надолу',
      cue: 'Останете на една височина през удара.',
      why: 'Главата ви слиза към земята. Това мести най-ниската точка на замаха и дава дебели удари.',
      steps: ['Оставете малко повече място под брадичката.', 'Въртете гърдите. Не клякайте.'],
      drill: 'Линия на сянката. Сложете стик на земята по сянката на главата. Задръжте сянката до стика по време на замаха.',
    },
  },
  head_lift: {
    en: {
      title: 'Your head lifts in the downswing',
      cue: 'Stay down through the ball.',
      why: 'Your head goes up before impact. This gives thin and topped shots.',
      steps: ['Look at the back of the ball until it is gone.', 'Feel your back shoulder go down and under through impact.'],
      drill: 'Look-at-the-tee drill. After impact, keep looking at the tee for one second.',
    },
    bg: {
      title: 'Главата ви се вдига при замаха надолу',
      cue: 'Останете долу през топката.',
      why: 'Главата ви се вдига преди удара. Така се получават тънки и топнати удари.',
      steps: ['Гледайте задната част на топката, докато тя излети.', 'Усетете как задното рамо минава надолу и отдолу през удара.'],
      drill: 'Гледайте тийчето. След удара продължете да гледате тийчето една секунда.',
    },
  },
  hanging_back: {
    en: {
      title: 'Your weight stays back at impact',
      cue: 'Shift onto your front foot, then turn.',
      why: 'At impact your weight is still on your back foot. The low point of the swing moves behind the ball. This gives fat, thin and flipped shots.',
      steps: ['Start the downswing with a push into your front foot.', 'Feel your front hip move over your front foot before you turn hard.', 'At impact, your belt buckle must be ahead of the ball.'],
      drill: 'Walk-through drill. After impact, walk your back foot through toward the target.',
    },
    bg: {
      title: 'Тежестта ви остава назад при удара',
      cue: 'Прехвърлете се на предния крак, после се завъртете.',
      why: 'При удара тежестта ви е още на задния крак. Най-ниската точка на замаха отива зад топката. Така се получават дебели, тънки и „хвърлени“ удари.',
      steps: ['Започнете замаха надолу с натиск в предния крак.', 'Усетете как предното бедро минава над предното стъпало, преди да се завъртите силно.', 'При удара катарамата на колана е пред топката.'],
      drill: 'Пристъпване. След удара пристъпете със задния крак напред към целта.',
    },
  },
  lunging: {
    en: {
      title: 'Your head moves in front of the ball',
      cue: 'Keep your head behind the ball at impact.',
      why: 'Your head moves toward the target before impact. Your body tilts the wrong way and the club comes down too steep.',
      steps: ['Let your hips move forward. Keep your head behind the ball until after impact.'],
      drill: 'Put a tee on the ground in front of the ball. Keep your head behind the ball, not over the tee, at impact.',
    },
    bg: {
      title: 'Главата ви минава пред топката',
      cue: 'Главата остава зад топката при удара.',
      why: 'Главата ви тръгва към целта преди удара. Тялото се накланя в грешна посока и стикът идва твърде стръмно.',
      steps: ['Оставете таза да тръгне напред. Главата остава зад топката до след удара.'],
      drill: 'Сложете тийче на земята пред топката. При удара главата е зад топката, а не над тийчето.',
    },
  },
  poor_finish: {
    en: {
      title: 'You do not finish in balance',
      cue: 'Finish tall on your front foot. Hold it for three seconds.',
      why: 'Your weight does not get fully onto your front foot. A full, balanced finish shows that the swing order was correct.',
      steps: ['Finish with your belt buckle pointing at the target.', 'Your back foot is up on its toe.', 'Hold the finish until the ball lands.'],
      drill: 'Hold the finish. After every ball, hold your finish and count to three.',
    },
    bg: {
      title: 'Не завършвате в равновесие',
      cue: 'Завършете изправен на предния крак. Задръжте три секунди.',
      why: 'Тежестта ви не отива изцяло на предния крак. Пълният и стабилен финал показва, че редът на движението е бил правилен.',
      steps: ['Завършете с катарамата към целта.', 'Задният крак е на пръсти.', 'Задръжте финала, докато топката падне.'],
      drill: 'Задръжте финала. След всяка топка задръжте финала и бройте до три.',
    },
  },
  grip: {
    en: {
      title: 'Grip check',
      why: 'The camera cannot see your fingers well. So we check the grip together.',
      steps: [
        'Front hand first. The grip goes across your fingers, from the base of the little finger to the middle of the index finger. Not in the palm.',
        'Close the front hand. Look down. You see two or three knuckles. The V between thumb and index finger points at your back shoulder.',
        'Back hand. The line in the middle of your back palm covers your front thumb. This V also points at your back shoulder.',
        'Hold the club lightly, about four out of ten. Tight hands lock your arms and wrists. This adds to the locked feeling.',
        'For a close check, take a photo of your grip from the front. Send it to Claude.',
      ],
      drill: 'Hold-and-float. Take your grip. Hold the club out level for five seconds. Keep your hold light.',
    },
    bg: {
      title: 'Проверка на хвата',
      why: 'Камерата не вижда добре пръстите ви. Затова ще проверим хвата заедно.',
      steps: [
        'Първо предната ръка. Дръжката минава през пръстите, от основата на малкия пръст до средата на показалеца. Не в дланта.',
        'Затворете предната ръка. Погледнете надолу. Виждате две или три кокалчета. Буквата V между палеца и показалеца сочи към задното рамо.',
        'Задната ръка. Линията в средата на задната длан покрива предния палец. Тази V също сочи към задното рамо.',
        'Дръжте стика леко, около четири от десет. Стиснатите ръце заключват ръцете и китките. Това засилва чувството за заключване.',
        'За точна проверка снимайте хвата си отпред и изпратете снимката на Claude.',
      ],
      drill: 'Задръжте и почувствайте. Хванете стика. Задръжте го хоризонтално пред себе си пет секунди. Хватът остава лек.',
    },
  },
};
