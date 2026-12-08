/* Track Analyzer — Knowledge Library data (v3.50.0)
 *
 * 98 short plain-language reference entries, from the Dec 7, 2026
 * research file (ta-20261207-knowledge-library-research.md). Sources
 * are listed per section in that file (World Athletics, NFHS rules
 * guides, PMC "Sleep and the Young Athlete", AASM, and 30+ others).
 * Thin-source notes honored here: only senior (World Athletics) and
 * high-school implement/hurdle figures are given — no NCAA numbers,
 * because no citable source confirmed them; taper is a range
 * (about 40-60% less volume for 1-2 weeks), not one number; no
 * fixed wicket spacing is recommended, because it varies by athlete.
 * Nothing here is invented. Rendered by the Library view; searched
 * by js/search.js. Glossary entries carry synonyms so a search for
 * "speed play" finds "fartlek". */
(function(){
'use strict';
var GROUPS = [
  { id:'at-a-glance', name:'The sport at a glance' },
  { id:'sprints',     name:'Sprints' },
  { id:'distance',    name:'Distance' },
  { id:'hurdles',     name:'Hurdles' },
  { id:'jumps',       name:'Jumps' },
  { id:'throws',      name:'Throws' },
  { id:'combined',    name:'Combined events' },
  { id:'strength',    name:'Strength & lifts' },
  { id:'drills',      name:'Drills' },
  { id:'training',    name:'How training works' },
  { id:'glossary',    name:'Glossary' }
];
/* entry: { id, group, title, body, syn[] } — syn = other words people
 * search for (glossary aliases). Bodies are a few sentences max. */
var ENTRIES = [
/* ---- 1. The sport at a glance (3) ---- */
{ id:'glance-what-is', group:'at-a-glance', title:'What track and field is',
  body:'Track and field (also called athletics) is a sport built from running, jumping, and throwing contests. It takes place on a running track and the grass field inside it. World Athletics is the sport\u2019s worldwide governing body.',
  syn:['athletics'] },
{ id:'glance-track-vs-field', group:'at-a-glance', title:'Track events vs. field events',
  body:'Track events are races decided by time \u2014 the fastest time wins. Field events are jumps and throws decided by distance or height \u2014 the biggest mark wins. Combined events mix both and are decided by points.',
  syn:[] },
{ id:'glance-how-a-meet-works', group:'at-a-glance', title:'How a meet works',
  body:'Athletes usually get a set number of attempts in field events (often three, sometimes six), and their best legal mark counts. Running events use heats (early rounds) and finals, with the fastest times advancing.',
  syn:['meet','heats','finals'] },
/* ---- 2. Sprints (10) ---- */
{ id:'sprint-100m', group:'sprints', title:'100m',
  body:'The shortest outdoor sprint. It is run in a straight line, in lanes, from starting blocks. It is won by the fastest time and is decided by the start, acceleration, top speed, and holding form to the line.',
  syn:['100 metres','100 meter'] },
{ id:'sprint-200m', group:'sprints', title:'200m',
  body:'A half-lap sprint run around one bend, in lanes, from blocks. It needs the same speed as the 100m plus the skill of running fast around a curve.',
  syn:['200 metres','200 meter'] },
{ id:'sprint-400m', group:'sprints', title:'400m',
  body:'One full lap of the track, run in lanes, from blocks. It is the longest sprint. It demands top speed and "speed endurance" \u2014 the ability to hold near-top speed while getting tired.',
  syn:['400 metres','400 meter','one lap'] },
{ id:'sprint-four-phases', group:'sprints', title:'The four phases of a sprint',
  body:'A sprint breaks into four parts: the drive out of the blocks (about the first 10m), acceleration (about 10\u201330m), maximum velocity or top speed (about 30\u201360m), and speed maintenance to the finish. Training usually targets one phase at a time.',
  syn:['phases','drive phase','acceleration','max velocity','top speed'] },
{ id:'sprint-blocks', group:'sprints', title:'Starting blocks',
  body:'Blocks are foot pads fixed to the track that sprinters push against at the start. They are used in races up to and including 400m, and for the first leg of relays. The starter calls "on your marks" and "set" before the gun.',
  syn:['starting blocks'] },
{ id:'sprint-false-start', group:'sprints', title:'False start',
  body:'Moving before the gun is a false start. Under World Athletics rules, one false start disqualifies the athlete. Sensors in the blocks flag any reaction faster than 0.100 seconds after the gun.',
  syn:['disqualification','reaction time'] },
{ id:'sprint-lanes', group:'sprints', title:'Lanes',
  body:'Sprints up to 400m are run entirely in assigned lanes. Stepping on or over the inside line of your lane can lead to disqualification.',
  syn:[] },
{ id:'sprint-4x100', group:'sprints', title:'Relays \u2014 4x100m',
  body:'Four runners each run 100m and pass a baton (a short tube) to the next runner. The whole race is run in lanes. The baton must change hands inside a 30-metre exchange zone. A dropped baton may be picked up by the runner who dropped it, as long as no other runner is hindered.',
  syn:['4x100','relay','baton','exchange zone'] },
{ id:'sprint-4x400', group:'sprints', title:'Relays \u2014 4x400m',
  body:'Four runners each run 400m. The first lap is run in lanes, then runners break to the inside after the first bend of the second leg. The exchange zone is 20 metres for this relay.',
  syn:['4x400','relay','baton'] },
{ id:'sprint-finish', group:'sprints', title:'The finish',
  body:'A race is decided by the torso (chest) crossing the finish line, not the head or arms.',
  syn:['finish line','lean'] },
/* ---- 3. Distance (8) ---- */
{ id:'dist-800m', group:'distance', title:'800m',
  body:'Two laps of the track. It is a middle-distance race that mixes speed and endurance. Runners start in lanes for the first bend, then break to the inside.',
  syn:['800 metres','800 meter','half mile'] },
{ id:'dist-1500m', group:'distance', title:'1500m',
  body:'Three and three-quarter laps. It is often called the metric mile. Tactics and pacing matter as much as raw speed, because runners share lanes and must judge when to move.',
  syn:['1500 metres','1500 meter','metric mile'] },
{ id:'dist-3000m', group:'distance', title:'3000m',
  body:'Seven and a half laps. It is a common indoor and youth distance race, and it is also the base distance for the steeplechase.',
  syn:['3000 metres','3000 meter'] },
{ id:'dist-5000m', group:'distance', title:'5000m',
  body:'Twelve and a half laps. A long-distance race where endurance and even pacing matter most. It is run in a pack, not in lanes.',
  syn:['5000 metres','5000 meter','5k','5K'] },
{ id:'dist-10000m', group:'distance', title:'10,000m',
  body:'Twenty-five laps. The longest standard track race. It takes the best runners close to half an hour and is won by endurance, pacing, and a finishing kick.',
  syn:['10000 metres','10000 meter','10k','10K'] },
{ id:'dist-steeplechase', group:'distance', title:'3000m steeplechase',
  body:'A distance race over 28 barriers and 7 water jumps. The barriers are lower than sprint hurdles and runners may step on them. It demands endurance plus hurdle technique and the skill of landing in and out of the water pit.',
  syn:['steeplechase','water jump'] },
{ id:'dist-pacing', group:'distance', title:'Pacing',
  body:'Pacing means spreading your effort evenly across a race so you do not start too fast and fade. An even pace \u2014 steady speed from start to finish \u2014 is usually fastest for distance races. A "kick" is the fast sprint at the end of a distance race.',
  syn:['pace','kick','even pace'] },
{ id:'dist-road', group:'distance', title:'Road running',
  body:'The marathon (42.195 km) and half marathon are run on roads, not the track. They are part of the wider sport but are not track events.',
  syn:['marathon','half marathon'] }
];
ENTRIES.push(
/* ---- 4. Hurdles (4) ---- */
{ id:'hurd-100-110', group:'hurdles', title:'100m hurdles (women) / 110m hurdles (men)',
  body:'Sprint hurdle races over 10 barriers. The women\u2019s barriers are 0.838m high; the men\u2019s are 1.067m high. Athletes must clear each hurdle without breaking stride. In high school, boys\u2019 hurdles are usually 39 inches and girls\u2019 33 inches.',
  syn:['100 hurdles','110 hurdles','sprint hurdles'] },
{ id:'hurd-400', group:'hurdles', title:'400m hurdles',
  body:'One lap over 10 barriers. The men\u2019s barriers are 0.914m high and the women\u2019s 0.762m high. It demands sprint speed, endurance, and a steady rhythm between hurdles.',
  syn:['400 hurdles','long hurdles'] },
{ id:'hurd-rules', group:'hurdles', title:'Hurdle rules',
  body:'Knocking a hurdle down is allowed and is not penalized. But trailing a leg or foot around the side of a hurdle, or knocking one down on purpose, leads to disqualification.',
  syn:['knocking hurdles','disqualification'] },
{ id:'hurd-technique', group:'hurdles', title:'Hurdle technique in one line',
  body:'Hurdlers lead with one leg and trail with the other, staying low over the barrier so the sprint rhythm is barely broken. The lead leg is the one that goes over the hurdle first; the trail leg folds behind.',
  syn:['lead leg','trail leg'] },
/* ---- 5. Jumps (6) ---- */
{ id:'jump-long', group:'jumps', title:'Long jump',
  body:'The athlete sprints down a runway and jumps as far as possible into a sand pit. Distance is measured from the front edge of the takeoff board to the nearest mark the athlete leaves in the sand. Stepping past the board is a foul and the jump is not measured.',
  syn:['long jump','takeoff board','foul'] },
{ id:'jump-triple', group:'jumps', title:'Triple jump',
  body:'Three linked jumps: a hop (take off and land on the same foot), a step (land on the other foot), and a jump into the sand pit. It is sometimes called hop, step, and jump. It demands speed, strength, and balance across all three phases.',
  syn:['triple jump','hop step jump'] },
{ id:'jump-high', group:'jumps', title:'High jump',
  body:'The athlete runs a curved approach, takes off from one foot, and tries to clear a bar without knocking it off. The modern technique is the Fosbury flop \u2014 going over the bar head-first on the back. Three failed jumps at a height means elimination; the highest cleared bar wins.',
  syn:['high jump','fosbury flop'] },
{ id:'jump-pole', group:'jumps', title:'Pole vault',
  body:'The athlete sprints down the runway carrying a long pole, plants the pole in a box, and uses the pole\u2019s bend to catapult over a bar. The same three-miss rule as the high jump applies. It needs sprint speed, upper-body strength, and timing.',
  syn:['pole vault','vault'] },
{ id:'jump-approach', group:'jumps', title:'Approach and takeoff',
  body:'The approach is the run-up before a jump \u2014 a set number of strides at full speed. The takeoff is the single jump off the board or ground that starts the flight. A good approach puts the athlete at top speed and on the right mark at takeoff.',
  syn:['approach','takeoff','run-up'] },
{ id:'jump-attempts', group:'jumps', title:'Attempts and ties',
  body:'Jumpers usually get three attempts, with the best legal mark counting (six in bigger meets). In the high jump and pole vault, the winner is the athlete who clears the greatest height; a tie is broken by who had the fewest failed attempts at that height.',
  syn:['attempts','tie','countback'] },
/* ---- 6. Throws (7) ---- */
{ id:'throw-shot', group:'throws', title:'Shot put',
  body:'A heavy metal ball is "put" (pushed), not thrown, from the neck with one hand. The athlete moves across a circle by a glide or a spin, then pushes the shot out at an angle. High-school boys use a 12 lb shot and girls use 8 lb 13 oz; senior men use a heavier 7.26 kg shot.',
  syn:['shot put','glide','spin'] },
{ id:'throw-discus', group:'throws', title:'Discus',
  body:'A flat disc is thrown after spinning across a circle. The turn builds speed and the spin on release keeps the disc stable in flight. High-school boys use a 1.6 kg discus and girls use 1.0 kg.',
  syn:['discus'] },
{ id:'throw-hammer', group:'throws', title:'Hammer',
  body:'A metal ball on a wire with a handle is spun around the body inside a circle, then released through a protective cage. The cage is there because the hammer travels fast on a wide orbit. High-school boys use a 16 lb hammer and girls use 8 lb 13 oz.',
  syn:['hammer','hammer throw'] },
{ id:'throw-javelin', group:'throws', title:'Javelin',
  body:'A spear-shaped implement is thrown from a runway, not a circle. The athlete runs up, then throws over the shoulder. The javelin must land tip-first to count. High-school boys use an 800 g javelin and girls use 600 g.',
  syn:['javelin','spear'] },
{ id:'throw-sector', group:'throws', title:'The sector',
  body:'The sector is the marked wedge of ground that a throw must land inside to count. For the shot, discus, and hammer it is 34.92 degrees wide, measured from the centre of the circle. The javelin uses a narrower 28.96-degree sector from its throwing arc. A throw that lands outside the sector is a foul, no matter how far it went.',
  syn:['sector','foul'] },
{ id:'throw-fouls', group:'throws', title:'Fouls in the circle throws',
  body:'A throw is a foul if the implement lands outside the sector, the thrower touches the top of the stop board (shot put) or steps on or outside the circle, or leaves the circle from the front half before the implement lands. The thrower must exit from the back half, and only after the implement has landed.',
  syn:['foul','stop board'] },
{ id:'throw-far', group:'throws', title:'What makes a throw go far',
  body:'Distance depends mainly on release speed (how fast the implement is moving as it leaves the hand), then on release angle and release height. Force is built from the legs, through the hips and trunk, to the shoulder, arm, and hand in sequence \u2014 a chain where each part adds speed to the next.',
  syn:['release speed','release angle','kinetic chain'] },
/* ---- 7. Combined events (5) ---- */
{ id:'comb-decathlon', group:'combined', title:'Decathlon (men)',
  body:'Ten events over two days. Day 1: 100m, long jump, shot put, high jump, 400m. Day 2: 110m hurdles, discus, pole vault, javelin, 1500m. It is the standard combined event for men at senior, college, and high-school boys level.',
  syn:['decathlon','ten events'] },
{ id:'comb-heptathlon', group:'combined', title:'Heptathlon (women)',
  body:'Seven events over two days. Day 1: 100m hurdles, high jump, shot put, 200m. Day 2: long jump, javelin, 800m. It is the standard combined event for women at senior, college, and high-school girls level. The event order is fixed and cannot be rearranged.',
  syn:['heptathlon','seven events'] },
{ id:'comb-scoring', group:'combined', title:'How combined events are scored',
  body:'Each performance is turned into points using World Athletics scoring tables, and the points are added up. The athlete with the highest total wins \u2014 not the athlete who wins the most individual events. The tables are set so that a world-class mark scores about 1,000 points in any event. Elite decathletes score over 8,000 points; elite heptathletes over 6,000.',
  syn:['scoring','points','scoring tables'] },
{ id:'comb-pentathlon', group:'combined', title:'Pentathlon',
  body:'A five-event combined event. The women\u2019s indoor pentathlon is 60m hurdles, high jump, shot put, long jump, and 800m, run in one day.',
  syn:['pentathlon','five events','indoor'] },
{ id:'comb-needs', group:'combined', title:'What a combined-events athlete needs',
  body:'Combined-events athletes must be good at many things at once \u2014 speed, jumping, throwing, and endurance. Training is a balance: no single event can be ignored, because every event adds points.',
  syn:['multi-event','combined events'] }
);
ENTRIES.push(
/* ---- 8. Strength & lifts (9) ---- */
{ id:'strength-why-lift', group:'strength', title:'Why lift at all',
  body:'The point of lifting for track is not big muscles. It is to put more force into the ground, put it there faster, and make the joints and tendons tough enough to handle hundreds of hard ground contacts per session. Stronger sprinters tend to be faster, especially in the first 30m, where pushing hard matters most.',
  syn:['lifting','strength training','weights'] },
{ id:'strength-maximal', group:'strength', title:'Maximal strength',
  body:'Maximal strength is the most force you can produce. Heavy squats and deadlifts raise that ceiling. Lifting at 75\u201390% of your one-rep max (the heaviest weight you can lift once) is the usual range for building it. Sprinters typically lift 2\u20134 days per week.',
  syn:['max strength','one-rep max','1RM'] },
{ id:'strength-rfd', group:'strength', title:'Rate of force development (RFD)',
  body:'RFD is how quickly you can reach high force. Sprint ground contacts last only about 80\u2013120 milliseconds at top speed, so speed depends on how fast force arrives, not just how much you can produce slowly. Olympic lift variations and jump work train RFD.',
  syn:['RFD','rate of force development','fast force'] },
{ id:'strength-olympic', group:'strength', title:'Olympic lifts',
  body:'The clean and snatch (and simpler versions like the hang power clean) are lifts where a barbell is pulled from the floor and caught at speed. They train triple extension \u2014 ankles, knees, and hips straightening together \u2014 which is the same pattern as a sprint stride. They are done with lighter weights moved fast.',
  syn:['clean','snatch','hang clean','power clean','olympic lifts'] },
{ id:'strength-squats', group:'strength', title:'Squats',
  body:'The back squat and front squat are the base of lower-body force. They build the leg and hip strength that powers acceleration. Depth and control matter more than the number on the bar.',
  syn:['squat','back squat','front squat'] },
{ id:'strength-single-leg', group:'strength', title:'Single-leg work',
  body:'Sprinting is a one-leg-at-a-time activity: every stride lands on one leg, which must absorb and redirect forces of 3\u20135 times body weight. Split squats, step-ups, and single-leg deadlifts build that one-leg strength and fix imbalances between legs.',
  syn:['single leg','unilateral','split squat'] },
{ id:'strength-posterior', group:'strength', title:'Posterior chain',
  body:'The posterior chain is the back of the body \u2014 hamstrings, glutes, and calves. These are the main sprint engines and also the muscles most often injured in track. Romanian deadlifts, hip thrusts, and Nordic hamstring curls train them. Nordic curls have been linked to a large drop in hamstring injury risk.',
  syn:['posterior chain','hamstrings','glutes','nordic curl'] },
{ id:'strength-rotational', group:'strength', title:'Rotational power',
  body:'Rotational power is force produced by twisting the body, which matters for throws and for arm drive in running. Medicine ball throws and core work that resists twisting (like the Pallof press) train it. A stiff trunk transfers force from the ground through the body without leaking energy.',
  syn:['rotational power','twisting','medicine ball','pallof'] },
{ id:'strength-core', group:'strength', title:'Core and trunk',
  body:'A rigid torso lets force travel from the legs to the arms without wobble. Planks, dead bugs, and carries build this trunk stiffness, which helps sprinters hold posture at top speed.',
  syn:['core','trunk','plank','dead bug'] },
/* ---- 9. Drills (9) ---- */
{ id:'drill-wickets', group:'drills', title:'Wicket runs',
  body:'Wickets are small hurdles set in a line at even spacing. Running over them teaches stride length, stride frequency, posture, and rhythm. They stop athletes from overstriding (reaching too far ahead of the body) and are one of the best tools for top-speed mechanics.',
  syn:['wickets','mini hurdles','wicket runs'] },
{ id:'drill-askip', group:'drills', title:'A-skips',
  body:'A-skip is a skipping drill with high knee lift, toe up, and the foot landing under the hips. It rehearses the front-side running pattern \u2014 the knee coming up in front of the body \u2014 and builds coordination between legs and arms.',
  syn:['a-skip','a skip'] },
{ id:'drill-bskip', group:'drills', title:'B-skips',
  body:'B-skip adds a leg extension and a pawing action back under the body to the A-skip. It trains the full stride cycle: knee up, leg out, foot pulled back down.',
  syn:['b-skip','b skip'] },
{ id:'drill-high-knees', group:'drills', title:'High knees',
  body:'Running in place or forward with exaggerated knee lift. It builds knee drive, coordination, and the habit of lifting the knees instead of shuffling.',
  syn:['high knees'] },
{ id:'drill-bounding', group:'drills', title:'Bounding',
  body:'Bounding is a series of long, springy jumps from one leg to the other. It builds power, elastic strength, and the ability to apply force quickly. Straight-leg bounds use short, stiff contacts off the ball of the foot and train ankle stiffness.',
  syn:['bounding','bounds'] },
{ id:'drill-plyo', group:'drills', title:'Plyometrics',
  body:'Plyometrics are jump training \u2014 box jumps, depth jumps, hops, and hurdle hops. They train the stretch-shortening cycle: muscles stretch on landing, then snap back to push off. This is what gives the legs their spring. They improve sprint times, with the biggest effect in short sprints.',
  syn:['plyometrics','plyo','jump training'] },
{ id:'drill-fly-sprints', group:'drills', title:'Flying sprints (fly sprints)',
  body:'The athlete builds speed over 20\u201330m, then sprints 10\u201330m at full speed. This isolates true top speed, because the build-up means the timed part is run already at speed.',
  syn:['flying sprints','fly sprints','fly 10s','flying 10s'] },
{ id:'drill-wall-drives', group:'drills', title:'Wall drives',
  body:'Leaning into a wall at about 45 degrees and driving one knee at a time. They teach the forward lean and piston-like leg action of acceleration out of the blocks.',
  syn:['wall drives','wall drill'] },
{ id:'drill-sprint-float', group:'drills', title:'Sprint-float-sprint',
  body:'Alternating 20m of hard sprinting with 20m of relaxed running at near top speed. It trains the relaxation athletes need late in a race, when tension slows them down.',
  syn:['sprint float sprint','ins and outs','float'] },
/* ---- 10. How training works (12) ---- */
{ id:'train-warmup', group:'training', title:'Warm-up',
  body:'A warm-up prepares the body for hard work. A good one is about 15\u201320 minutes of easy jogging, then dynamic drills (moving stretches like high knees, leg swings, and butt kicks), then a few strides \u2014 short accelerations that get the legs firing. It raises body temperature and wakes up the muscles before the main session.',
  syn:['warm-up','warm up','dynamic drills'] },
{ id:'train-cooldown', group:'training', title:'Cool-down',
  body:'A cool-down is 10\u201315 minutes of easy jogging or walking after hard work, plus light stretching of the calves, hamstrings, quads, and glutes. It helps blood flow clear waste from the muscles and starts recovery. It is the first step of recovery, not an optional extra.',
  syn:['cool-down','cool down'] },
{ id:'train-recovery', group:'training', title:'Recovery',
  body:'Fitness is not built during a session. It is built in the hours and days after, when the body adapts to the stress of training. Recovery is part of training, not the absence of it. Too little recovery leads to built-up fatigue and, over time, overtraining \u2014 getting slower and more injury-prone from doing too much.',
  syn:['recovery','overtraining','fatigue'] },
{ id:'train-rest-days', group:'training', title:'Rest days and easy days',
  body:'Most training weeks mix hard days with easy days. Easy running is slow enough to hold a conversation. The easy days let the body absorb the hard days. A typical pattern is two hard days a week, with the rest easy.',
  syn:['rest days','easy days','easy running'] },
{ id:'train-sleep', group:'training', title:'Sleep',
  body:'Sleep is when the body recovers and new skills stick. Teens aged 13\u201318 need 8\u201310 hours a night, according to the American Academy of Sleep Medicine. Young athletes who sleep under 8 hours have been found to be about 1.7 times as likely to have had an injury. Screens at bedtime should be kept to a minimum.',
  syn:['sleep','8 hours'] },
{ id:'train-periodization', group:'training', title:'Periodization',
  body:'Periodization means organizing training into phases, each with one main job, so the athlete arrives at the big race fit and fresh instead of simply tired. The usual version has four phases: base, build, peak, and taper.',
  syn:['periodization','phases','training plan'] },
{ id:'train-base', group:'training', title:'Base phase',
  body:'The base is the longest phase, usually 8\u201312 weeks. It builds the aerobic engine (the body\u2019s ability to use oxygen over long efforts) and toughens the muscles, tendons, and bones. Most of the running is easy and conversational, with strides and light technique work.',
  syn:['base phase','base','aerobic base'] },
{ id:'train-build', group:'training', title:'Build phase',
  body:'The build phase, usually 6\u20138 weeks, adds race-specific harder work on top of the base: tempo runs, intervals, and race-pace efforts. Two hard days a week is typical, with the rest easy.',
  syn:['build phase','build'] },
{ id:'train-peak', group:'training', title:'Peak phase',
  body:'The peak is the shortest phase, usually 2\u20133 weeks. Sessions become sharp dress rehearsals at race pace \u2014 shorter and more specific, not harder for the sake of it. The goal is to practice exactly what race day demands.',
  syn:['peak phase','peak','sharpening'] },
{ id:'train-taper', group:'training', title:'Taper',
  body:'A taper is the final 1\u20132 weeks before a big race, when training volume is cut by about 40\u201360% while keeping a few short, sharp efforts. It sheds fatigue so the fitness built in earlier phases can show on race day. A taper does not create fitness; it reveals it.',
  syn:['taper','tapering'] },
{ id:'train-week', group:'training', title:'How a training week is usually put together',
  body:'A week is built around two or three key sessions \u2014 one long run, one hard quality session (intervals or tempo), and one or two strength sessions \u2014 with easy runs filling the gaps. The hard sessions go in the calendar first; easy runs are added around them. A plan that leaves 20\u201330% of free time unplanned survives bad weeks better than one that fills every hour.',
  syn:['training week','weekly plan','schedule'] },
{ id:'train-supercomp', group:'training', title:'Supercompensation',
  body:'Supercompensation is the bounce-back after training: the body does not just return to its old level, it rises slightly above it \u2014 if recovery is long enough. If recovery is too short, the athlete goes down a step instead. Timing recovery right is what makes training work.',
  syn:['supercompensation','adaptation','bounce-back'] }
);
ENTRIES.push(
/* ---- 11. Glossary (25) ---- */
{ id:'g-approach', group:'glossary', title:'Approach',
  body:'The run-up before a jump or a vault \u2014 a set number of strides at speed that ends at the takeoff.',
  syn:['run-up'] },
{ id:'g-blocks', group:'glossary', title:'Blocks',
  body:'Starting blocks. Foot pads fixed to the track that sprinters push against at the start of races up to 400m.',
  syn:['starting blocks'] },
{ id:'g-bounding', group:'glossary', title:'Bounding',
  body:'A drill of long, springy jumps from one leg to the other, used to build power and elastic leg strength.',
  syn:['bounds'] },
{ id:'g-cadence', group:'glossary', title:'Cadence',
  body:'How many steps you take per minute while running.',
  syn:['step rate','stride rate','steps per minute'] },
{ id:'g-exchange-zone', group:'glossary', title:'Exchange zone',
  body:'The marked stretch of track where a relay baton must be passed from one runner to the next \u2014 30 metres for the 4x100m, 20 metres for other relays.',
  syn:['baton zone','takeover zone'] },
{ id:'g-fartlek', group:'glossary', title:'Fartlek',
  body:'Swedish for "speed play." An unstructured workout where the runner alternates faster and slower running by feel, landmarks, or terrain, instead of following a fixed track plan.',
  syn:['speed play'] },
{ id:'g-fosbury', group:'glossary', title:'Fosbury flop',
  body:'The modern high jump technique: going over the bar head-first on the back after a curved approach.',
  syn:['flop'] },
{ id:'g-front-side', group:'glossary', title:'Front-side mechanics',
  body:'Running with the knee lifting up in front of the body, rather than the foot swinging out behind. Good sprinters keep most of the leg action in front.',
  syn:['front side','knee lift'] },
{ id:'g-heat', group:'glossary', title:'Heat',
  body:'An early round of a running event. The fastest finishers advance to the next round or the final.',
  syn:['round','prelim'] },
{ id:'g-intervals', group:'glossary', title:'Interval training',
  body:'Repeating short, hard efforts with rest in between \u2014 for example, 10 x 400m at 5K pace with jogging rest. It is the most direct way to raise VO2max.',
  syn:['intervals','reps','repeats'] },
{ id:'g-lactate', group:'glossary', title:'Lactate threshold',
  body:'The pace above which lactate (a by-product of hard effort) starts to build up in the muscles faster than the body can clear it. It is roughly the pace you could hold for about an hour, or a half-marathon race pace. Tempo runs train it.',
  syn:['threshold','lactate','LT'] },
{ id:'g-long-run', group:'glossary', title:'Long run',
  body:'The longest run of the week, usually run at an easy pace. It builds the aerobic base and the ability to keep going when tired.',
  syn:['long slow distance','LSD'] },
{ id:'g-overstride', group:'glossary', title:'Overstriding',
  body:'Reaching the foot too far ahead of the body when landing. It brakes the runner and wastes energy. Wicket drills help fix it.',
  syn:['overstride','reaching'] },
{ id:'g-plyo', group:'glossary', title:'Plyometric',
  body:'A jump-based exercise that trains the legs to stretch on landing and snap back quickly, like a spring. Box jumps, depth jumps, and bounding are plyometrics.',
  syn:['plyo','plyometrics','jump training'] },
{ id:'g-posterior', group:'glossary', title:'Posterior chain',
  body:'The muscles down the back of the body \u2014 hamstrings, glutes, and calves. The main sprint engines.',
  syn:['back of the body','hamstrings','glutes'] },
{ id:'g-rfd', group:'glossary', title:'RFD (rate of force development)',
  body:'How quickly you can produce force. Sprinting needs force in about a tenth of a second, so speed matters more than slow strength alone.',
  syn:['rate of force development'] },
{ id:'g-sector', group:'glossary', title:'Sector',
  body:'The marked wedge of ground a throw must land inside to count. About 35 degrees wide for the circle throws, narrower for the javelin.',
  syn:['throwing sector'] },
{ id:'g-speed-endurance', group:'glossary', title:'Speed endurance',
  body:'The ability to hold near-top speed while getting tired. It is what the 400m and the end of a 200m demand.',
  syn:['speed stamina','holding speed'] },
{ id:'g-steeplechase', group:'glossary', title:'Steeplechase',
  body:'A 3000m race over barriers and water jumps.',
  syn:['steeple'] },
{ id:'g-strides', group:'glossary', title:'Strides',
  body:'Very short, fast, relaxed runs \u2014 usually 80\u2013120m at mile-race pace, with full recovery between. They sharpen form and leg speed without tiring the athlete. Usually done after an easy run.',
  syn:['stride outs','pickups'] },
{ id:'g-ssc', group:'glossary', title:'Stretch-shortening cycle',
  body:'The spring action of muscles and tendons: they stretch as you land, store energy, then release it as you push off. Plyometrics train it.',
  syn:['spring action','SSC','elastic energy'] },
{ id:'g-takeoff', group:'glossary', title:'Takeoff',
  body:'The single jump off the board or ground that starts the flight in a jumping event.',
  syn:['take-off'] },
{ id:'g-tempo', group:'glossary', title:'Tempo (tempo run)',
  body:'A sustained run at lactate threshold pace \u2014 comfortably hard, about half-marathon race pace \u2014 usually 20\u201340 minutes without stopping. It is the best workout for raising lactate threshold.',
  syn:['tempo run','threshold run','comfortably hard'] },
{ id:'g-triple-ext', group:'glossary', title:'Triple extension',
  body:'Ankles, knees, and hips straightening together to push hard. It is the power pattern of sprinting, jumping, and Olympic lifts.',
  syn:['triple ext'] },
{ id:'g-vo2max', group:'glossary', title:'VO2max',
  body:'The maximum rate at which the body can use oxygen during exercise. It is a ceiling on aerobic performance: a higher VO2max means a faster sustainable pace. Interval training raises it. Elite male distance runners measure about 70\u201385 ml/kg/min; recreational runners about 35\u201355.',
  syn:['VO2 max','vo2max','oxygen use'] },
{ id:'g-water-jump', group:'glossary', title:'Water jump',
  body:'The pit of water in the steeplechase. Runners clear a barrier and land in the water, then run out of it.',
  syn:['water pit'] }
);

/* ---------- search ---------- */
/* Plain token search: every word must match somewhere (title 3, synonym
 * 3, body 1), plus a bonus when the exact phrase appears. "speed play"
 * finds fartlek, not every entry that mentions speed. Empty query
 * returns everything in group order. */
function norm(s){ return String(s||'').toLowerCase(); }
function tokens(q){ return norm(q).split(/[^a-z0-9]+/).filter(function(t){ return t.length > 1; }); }
function searchLibrary(q){
  var ts = tokens(q);
  if(!ts.length) return ENTRIES.slice();
  var phrase = norm(q).trim();
  var scored = [];
  for(var i=0;i<ENTRIES.length;i++){
    var e = ENTRIES[i], score = 0;
    var title = norm(e.title), body = norm(e.body);
    var syns = (e.syn||[]).map(norm).join(' ');
    var all = true;
    for(var j=0;j<ts.length;j++){
      var t = ts[j], hit = false;
      if(title.indexOf(t) !== -1){ score += 3; hit = true; }
      if(syns.indexOf(t) !== -1){ score += 3; hit = true; }
      if(body.indexOf(t) !== -1){ score += 1; hit = true; }
      if(!hit){ all = false; break; }
    }
    if(!all) continue;
    if(phrase.length > 2 && (title.indexOf(phrase) !== -1 || syns.indexOf(phrase) !== -1)) score += 5;
    else if(phrase.length > 2 && body.indexOf(phrase) !== -1) score += 2;
    scored.push({ entry:e, score:score });
  }
  scored.sort(function(a,b){ return b.score - a.score; });
  return scored.map(function(s){ return s.entry; });
}
function groupName(id){ for(var i=0;i<GROUPS.length;i++) if(GROUPS[i].id===id) return GROUPS[i].name; return id; }
function byId(id){ for(var i=0;i<ENTRIES.length;i++) if(ENTRIES[i].id===id) return ENTRIES[i]; return null; }
function counts(){
  var c = {};
  ENTRIES.forEach(function(e){ c[e.group] = (c[e.group]||0) + 1; });
  return c;
}
window.TrackLibrary = { groups:GROUPS, entries:ENTRIES, byId:byId, search:searchLibrary, groupName:groupName, counts:counts };
})();
