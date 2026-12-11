/* Track Analyzer — Indoor and at-home alternatives on every card (v3.58.0)
 *
 * Every workout card gets a "Can't get outside?" section under its
 * Target line (or Shoes line, or sets line), with three options in
 * plain words:
 *
 *  - Treadmill: the same run on a treadmill, at a 1% incline, when
 *    the run can honestly be done on one — easy runs, tempo runs,
 *    intervals, fartlek and hill repeats. When the card has a
 *    Target line, the treadmill line points at the pace on that
 *    line, so the athlete runs the same pace they would outside.
 *    Fast work cannot be done on a treadmill, and the line says so
 *    plainly: block starts, flying sprints, wicket runs, sprinting
 *    at 90% effort or more, hurdle reps at speed, jump approaches,
 *    throws, javelin and drills have no treadmill version. One
 *    card is half and half: the sled-or-hill card has no treadmill
 *    version of a sled pull, but its hill half can be run on a
 *    treadmill with the incline raised.
 *  - Bike: a bike version for fitness only. Cycling never trains
 *    the running, jumping, throwing or lifting itself, and every
 *    bike line says so.
 *  - At home: a bodyweight version with no equipment, or the drill
 *    done in place where that is honest. Lifts get a bodyweight
 *    substitute for the same sets and reps — jump squats and broad
 *    jumps for the Olympic lifts, bodyweight squats for squats,
 *    single-leg Romanian deadlifts for the hinge lifts, push-ups
 *    for the presses — and a lift that is already bodyweight is
 *    simply done as written.
 *
 * Lift cards show only the home line, under the heading "No weights
 * at home?", because a lift has no treadmill or bike version. The
 * four strength sessions on the Throws tab are workout cards, not
 * lift cards, but they are lifting sessions (kind flat or lift),
 * so they are treated the same way: home line only, worked out
 * from the lifts named in the title.
 *
 * v3.61.0: a lift card also shows the substitute on video, under
 * the At home line — one 16:9 YouTube embed and a "Watch on
 * YouTube" link in the same shape as the main card video, so it
 * is clear the video shows the substitute, not the lift. A
 * substitute in two halves shows one embed and cross-references
 * the second half in the link line, the Box Step-Up precedent.
 * Where no verified video was found, the section says "No video
 * for this move yet." with no link, never an invented one.
 *
 * The lines are worked out at run time from the card itself — the
 * card id (which tab it is on), whether it is a lift card, the
 * title and the sets line, and whether a Target line is on the
 * card (targets.js runs first, so the Target line is there when
 * this file runs). Nothing is hand-edited per card, and the same
 * kind of work always gets the identical line. Every one of the
 * 537 cards (97 workouts, 440 lifts) classifies.
 *
 * This file only adds the alternatives section. It changes no
 * numbers, times, sets, reps, rest or video content. It builds no
 * timer and no input or button. Everything stays on this device.
 */
(function(){
'use strict';

/* ---------- fixed lines ---------- */
/* Treadmill lines for work with no treadmill version. Each says
 * plainly there is none, and what to do instead. */
var TM_NO = {
  blocks:   'Treadmill: There is no treadmill version of block starts. A treadmill cannot do real starts, so do bike intervals for fitness instead.',
  accel:    'Treadmill: There is no treadmill version of falling starts. A treadmill cannot do real starts, so do bike intervals for fitness instead.',
  flying:   'Treadmill: There is no treadmill version of flying sprints. A treadmill cannot do real max-velocity sprinting, so do bike intervals for fitness instead.',
  wickets:  'Treadmill: There is no treadmill version of wicket runs. A treadmill cannot do real max-velocity sprinting, so do bike intervals for fitness instead.',
  speed:    'Treadmill: There is no treadmill version of this workout. A treadmill cannot do real sprinting at this effort, so do bike intervals for fitness instead.',
  drills:   'Treadmill: There is no treadmill version of drills. Drills on a moving belt are unsafe, so do them in place indoors instead.',
  complex:  'Treadmill: There is no treadmill version of this session. A treadmill cannot do a real sprint after a lift, so do bike intervals for fitness instead.',
  hurdles:  'Treadmill: There is no treadmill version of hurdle reps at speed. A treadmill cannot do real hurdling, so do bike intervals for fitness instead.',
  float:    'Treadmill: There is no treadmill version of ins-and-outs over hurdles. A treadmill cannot do real hurdling, so do bike intervals for fitness instead.',
  jumps:    'Treadmill: There is no treadmill version of jump approaches and full jumps. A treadmill cannot do real jumping, so practise standing jumps and bounds indoors instead.',
  javelin:  'Treadmill: There is no treadmill version of javelin throws. A treadmill cannot do a real javelin approach, so practise the crossover steps in place indoors instead.',
  throws:   'Treadmill: There is no treadmill version of throwing. A treadmill cannot do real throws, so practise the positions without throwing indoors instead.'
};
/* The sled half of the sled-or-hill card has no treadmill version;
 * the hill half does, with the incline raised. */
var TM_SLED_HILL = 'Treadmill: There is no treadmill version of a sled pull. Do the hill sprints on the treadmill with the incline raised instead, at the same effort.';
var TM_SLED = 'Treadmill: There is no treadmill version of sled pulls. A treadmill cannot do real resisted sprinting, so do bike intervals for fitness instead.';

/* Bike lines, by kind. Every one ends by saying cycling does not
 * train the work itself. */
var BIKE = {
  blocks:   'Bike: Ride hard, short intervals with full rest, for fitness. This is for fitness only — cycling doesn\'t train starts.',
  accel:    'Bike: Ride hard, short intervals with full rest, for fitness. This is for fitness only — cycling doesn\'t train starts.',
  flying:   'Bike: Ride hard, short intervals with full rest, for fitness. This is for fitness only — cycling doesn\'t train top-speed running.',
  wickets:  'Bike: Ride hard, short intervals with full rest, for fitness. This is for fitness only — cycling doesn\'t train top-speed running.',
  speed:    'Bike: Ride the same number of hard intervals with the same rest as the card, at the same effort. This is for fitness only — cycling doesn\'t train sprinting.',
  resisted: 'Bike: Ride hard, short efforts with full rest, for fitness. This is for fitness only — cycling doesn\'t train acceleration.',
  complex:  'Bike: Ride hard, short efforts with full rest, for fitness. This is for fitness only — cycling doesn\'t train the lift or the sprint.',
  drills:   'Bike: Ride for fitness at an easy effort. This is for fitness only — cycling doesn\'t train drill form.',
  throws:   'Bike: Ride for fitness at an easy effort. This is for fitness only — cycling doesn\'t train throwing.',
  javelin:  'Bike: Ride for fitness at an easy effort. This is for fitness only — cycling doesn\'t train throwing.',
  jumps:    'Bike: Ride for fitness at an easy effort. This is for fitness only — cycling doesn\'t train jumping.',
  hurdles:  'Bike: Ride hard intervals with the same rest as the card, for fitness. This is for fitness only — cycling doesn\'t train hurdling.',
  float:    'Bike: Ride hard intervals with the same rest as the card, for fitness. This is for fitness only — cycling doesn\'t train hurdling.',
  intervals:'Bike: Ride hard and easy in the same pattern as the reps, for the same total time. This is for fitness only — cycling doesn\'t train running form.',
  fartlek:  'Bike: Ride the same minutes and switch between hard and easy by time just like the card. This is for fitness only — cycling doesn\'t train running form.',
  hills:    'Bike: Ride hard uphill efforts with the resistance raised, for the same total time. This is for fitness only — cycling doesn\'t train running form.'
};
var BIKE_EASY = 'Bike: Ride for the same time at the same easy effort. This is for fitness only — cycling doesn\'t train running form.';
var BIKE_EASY_CORE = 'Bike: Ride easy for the same total time, then do the core circuit as written. This is for fitness only — cycling doesn\'t train running form.';
var BIKE_TEMPO = 'Bike: Ride for the same time at the same comfortably hard effort. This is for fitness only — cycling doesn\'t train running form.';
var BIKE_TEMPO_PROG = 'Bike: Ride for the same time and speed up for the last part just like the card. This is for fitness only — cycling doesn\'t train running form.';

/* At-home lines for the running kinds. */
var HOME_EASY = 'At home: Do a bodyweight circuit at an easy effort for about the same time — high knees, jumping jacks and mountain climbers, moving slowly. This is conditioning, not the run itself.';
var HOME_EASY_CORE = 'At home: Do the core circuit as written, and do fast high knees in place for the 100m reps. This is conditioning, not the run itself.';
var HOME_EASY_STRIDES = 'At home: Do a bodyweight circuit at an easy effort for about the same time, moving slowly, then fast high knees in place for the strides. This is conditioning, not the run itself.';
var HOME_TEMPO = 'At home: Do a bodyweight circuit at a comfortably hard effort for about the same time — high knees, burpees and mountain climbers, with short rests. This is conditioning, not the run itself.';
var HOME_TEMPO_PROG = 'At home: Do a bodyweight circuit at an easy effort, then a harder effort for the last part, for about the same time. This is conditioning, not the run itself.';
var HOME_INTERVALS = 'At home: Do a bodyweight circuit at a hard effort for about the same time — burpees, high knees and mountain climbers, with short rests between rounds. This is conditioning, not the run itself.';
var HOME_SPEED = 'At home: Do a bodyweight circuit at a hard effort for about the same time — burpees, high knees and mountain climbers. This is conditioning, not the sprint workout itself.';
var HOME_FARTLEK = 'At home: Do a bodyweight circuit for the same minutes — burpees and high knees for the hard parts, slow marching for the easy parts. This is conditioning, not the run itself.';
var HOME_HILLS = 'At home: Do jump squats, split lunges and high knees at a hard effort, for about the same total time. This is conditioning, not the hill run itself.';
var HOME_BLOCKS = 'At home: Practise the start shape in place — wall drives and explosive squat jumps. This is preparation, not the block start itself.';
var HOME_BLOCKS_HURDLES = 'At home: Practise the start shape in place — wall drives and explosive squat jumps — and walk through the lead-leg and trail-leg drills. This is preparation, not the block start itself.';
var HOME_FLYING = 'At home: Do tall, fast high knees in place and bounds, for the same number of reps as the card. This is preparation, not top-speed sprinting.';
var HOME_WICKETS = 'At home: Do the same number of reps as high knees and A-skips in place, in a clear room. This is preparation, not the wicket run itself.';
var HOME_HURDLES = 'At home: Do the lead-leg and trail-leg drills in place, for the same number of reps as the card. This is preparation, not hurdling at speed.';
var HOME_HURDLES_RACE = 'At home: Do the lead-leg and trail-leg drills in place, and walk through the hurdle positions without hurdles. This is preparation, not the hurdle workout itself.';
var HOME_HURDLES_STRIDE = 'At home: Walk through your stride pattern in place, counting the steps, for the same number of reps as the card. This is preparation, not hurdling.';
var HOME_FLOAT = 'At home: Do the lead-leg and trail-leg drills in place, and practise sprinting then floating in place with fast high knees. This is preparation, not hurdling at speed.';
/* v3.77.0: ins-and-outs on the flat (Sprints tab, no hurdles), falling
 * starts and dribbles get their own honest lines. */
var TM_FLOAT_FLAT = 'Treadmill: There is no treadmill version of ins-and-outs. A treadmill cannot do real top-speed sprinting, so do bike intervals for fitness instead.';
var BIKE_FLOAT_FLAT = 'Bike: Ride hard intervals with the same rest as the card, for fitness. This is for fitness only — cycling doesn\'t train top-speed running.';
var HOME_FLOAT_FLAT = 'At home: Practise sprinting then floating in place with fast high knees, then easy high knees, for the same number of reps as the card. This is preparation, not top-speed sprinting.';
var HOME_ACCEL = 'At home: Practise the start shape in place — wall drives and explosive squat jumps. This is preparation, not the sprint start itself.';
var HOME_DRILLS_DRIBBLE = 'At home: Do the dribble steps in place — small, quick steps, each foot stepping up over the other ankle — for the same number of reps as the card. This is preparation, not the sprint itself.';
var HOME_JAVELIN = 'At home: Do the crossover steps in place, and throw a soft ball against a wall if you have one. This practises the steps, not the full throw.';
var HOME_COMPLEX_CLEAN = 'At home: Do jump squats, then tuck jumps, for the same number of sets as the card. This is a power substitute, not the same lift and jumps.';
var HOME_COMPLEX_TRAP = 'At home: Do bodyweight squats, then jump squats, for the same number of sets as the card. This is a substitute, not the same lift and sprint.';
var HOME_COMPLEX_SQUAT = 'At home: Do bodyweight squats, then squat jumps, for the same number of sets as the card. This is a substitute, not the same lift and jumps.';
var HOME_RESISTED_HILL = 'At home: Do explosive squat jumps and split lunges, for the same number of reps as the card. This is preparation, not the sled or hill sprint itself.';
var HOME_RESISTED_SLED = 'At home: Do explosive squat jumps and bounds, for the same number of reps as the card. This is preparation, not the sled sprint itself.';
var HOME_SOFTBALL = 'At home: Throw a soft ball against a wall, for the same number of throws as the card. This is the same drill, with a lighter ball.';

/* At-home lines for the jumps kinds. */
var HOME_JUMPS_TAKEOFF = 'At home: Practise the take-off and the landing shape in place, without a pit. This is preparation, not the jump itself.';
var HOME_JUMPS_TRIPLE = 'At home: Do standing triple jumps in place, for the same number of jumps as the card. This is preparation, not the full jump itself.';
var HOME_JUMPS_CURVE = 'At home: Walk the curve and practise the take-off steps in place, without a bar. This is preparation, not the jump itself.';
var HOME_JUMPS_FULL = 'At home: Do standing jumps and bounds in place, for the same number of jumps as the card. This is preparation, not the full jump itself.';
var HOME_JUMPS_HITCH = 'At home: Practise the hitch-kick leg action in place, without a pit. This is preparation, not the jump itself.';
var HOME_JUMPS_PLANT = 'At home: Practise the plant and the knee drive in place, without a bar. This is preparation, not the jump itself.';

/* At-home lines for drills. */
var HOME_DRILLS_ASKIP = 'At home: Do the A-skips and B-skips in place, for the same number of reps as the card. Drills can be done in place.';
var HOME_DRILLS_LEAD = 'At home: Do the lead-leg drills in place, for the same number of reps as the card. Drills can be done in place.';
var HOME_DRILLS_TRAIL = 'At home: Do the trail-leg drills in place, for the same number of reps as the card. Drills can be done in place.';
var HOME_DRILLS_LEADTRAIL = 'At home: Do the lead-leg and trail-leg drills in place, for the same number of reps as the card. Drills can be done in place.';
var HOME_DRILLS_MOBILITY = 'At home: Do the mobility drill on the floor, as written. This needs no equipment.';
var HOME_DRILLS_STRENGTH = 'At home: Do the split squats and the walkovers at home, as written. This needs no equipment.';
var HOME_DRILLS_WALL = 'At home: Do the wall drills without a band, for the same number of reps as the card. Drills can be done in place.';
/* v3.70.0: wall drives are a drill, not a band-resisted wall drill —
 * the "without a band" line does not fit them. */
var HOME_DRILLS_WALLDRIVE = 'At home: Do the wall drives in place, for the same number of reps as the card. Drills can be done in place.';
/* v3.70.0: the scissor kick is a jump action, not a hurdle-leg drill —
 * the lead/trail fallback would be wrong for it. */
var HOME_DRILLS_SCISSOR = 'At home: Do the scissor-kick action in place, without a bar, for the same number of jumps as the card. This is preparation, not the jump itself.';
var HOME_DRILLS_WALKOVER = 'At home: Do the walkovers over a low, sturdy object, for the same number of reps as the card. This is the same drill, at a lower height.';
var HOME_DRILLS_BOX = 'At home: Do squat jumps and tuck jumps in place, for the same number of jumps as the card. This is the same kind of jumping, without a box.';
var HOME_DRILLS_PENULT = 'At home: Practise the penultimate step and the take-off swing in place, without a pit. This is preparation, not the jump itself.';
var HOME_DRILLS_PLANT = 'At home: Do the wall plants against a wall, as written. This needs no equipment.';
var HOME_DRILLS_BOUNDS = 'At home: Do small bounds in place, landing soft, for the same number of reps as the card. This is preparation, not the full bounding run.';
var HOME_DRILLS_DEPTH = 'At home: Do tuck jumps and small hops in place, for the same number of jumps as the card. This is the same kind of jumping, without a box or hurdles.';
var HOME_DRILLS_HOPS = 'At home: Do single-leg hops and bounds in place, landing soft, for the same number of reps as the card. This is preparation, not the full run of hops.';
var HOME_DRILLS_SWING = 'At home: Do the swings on a sturdy bar if you have one, or hollow-body holds on the floor. This is preparation, not the full drill.';
var HOME_DRILLS_MULTI = 'At home: Do standing long jumps, standing triple jumps and vertical jumps in place, for the same number of jumps as the card. This is the same jumping, without a runway.';
var HOME_DRILLS_LATERAL = 'At home: Do small hops and side-to-side bounds in place, for the same number of reps as the card. This is the same kind of jumping, without hurdles.';
var HOME_DRILLS_LADDER = 'At home: Do single-leg hops and bounds in place, for the same number of reps as the card. This is preparation, not the full ladder.';
var HOME_DRILLS_CARRY = 'At home: Walk through the carry and plant against a wall, and do the swings on a sturdy bar if you have one. This is preparation, not the full drill.';

/* At-home lines for throws. */
var HOME_THROWS_POWER = 'At home: Practise the power position without a shot, for the same number of throws as the card. This is preparation, not the throw itself.';
var HOME_THROWS_SPIN = 'At home: Walk through the spin slowly without a shot, for the same number of throws as the card. This is preparation, not the throw itself.';
var HOME_THROWS_STANDING = 'At home: Practise the standing throw without a discus, for the same number of throws as the card. This is preparation, not the throw itself.';
var HOME_THROWS_FIVE = 'At home: Do the five positions slowly without a discus, for the same number of reps as the card. This is preparation, not the throw itself.';
var HOME_THROWS_HAMMER_REPS = 'At home: Practise the winds and turns slowly without a hammer, for the same number of reps as the card. This is preparation, not the throw itself.';
var HOME_THROWS_HAMMER_THROWS = 'At home: Practise the winds and turns slowly without a hammer, for the same number of throws as the card. This is preparation, not the throw itself.';
var HOME_THROWS_OVERWEIGHT = 'At home: Practise the standing and full-throw positions without a shot, for the same number of throws as the card. This is preparation, not the throw itself.';
var HOME_THROWS_GLIDE = 'At home: Walk through the glide slowly without a shot, for the same number of throws as the card. This is preparation, not the throw itself.';
var HOME_THROWS_TURNS = 'At home: Walk through the turns slowly without a discus, for the same number of throws as the card. This is preparation, not the throw itself.';
var HOME_THROWS_BOWLING = 'At home: Roll a soft ball along the floor toward a target, for the same number of rolls as the card. This is the same drill, with a lighter ball.';
var HOME_THROWS_BACK = 'At home: Throw a soft ball backwards over your head in a clear space, for the same number of throws as the card. This is the same drill, with a lighter ball.';
var HOME_THROWS_SA = 'At home: Walk through the South African steps slowly without a discus, for the same number of reps as the card. This is preparation, not the throw itself.';
var HOME_THROWS_CIRCUIT = 'At home: Practise the standing positions for shot and discus without an implement, and throw a soft ball against a wall for the medicine-ball part. This is preparation, not the throws themselves.';

/* At-home lines for lifts. */
var HOME_LIFT_POWER = 'At home: Do jump squats and broad jumps for the same sets and reps as the card. This is a power substitute, not the same lift.';
var HOME_LIFT_SQUAT = 'At home: Do bodyweight squats for the same sets and reps as the card, and fill a backpack with books and hold it at your chest if you want extra weight. This is a substitute, not the same lift.';
var HOME_LIFT_RDL = 'At home: Do single-leg Romanian deadlifts with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
var HOME_LIFT_PIKE = 'At home: Do pike push-ups for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
var HOME_LIFT_PUSHUP = 'At home: Do push-ups for the same sets and reps as the card. This is a substitute, not the same lift.';
var HOME_LIFT_PUSHUP_PACK = 'At home: Do push-ups for the same sets and reps as the card, and fill a backpack with books and wear it on your back if you want extra weight. This is a substitute, not the same lift.';
var HOME_LIFT_DEADBUG = 'At home: Lie on your back and do dead bugs — one arm and the opposite leg out slowly — for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
var HOME_LIFT_TWIST = 'At home: Hold a backpack filled with books and twist slowly from side to side, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
var HOME_LIFT_GLUTE = 'At home: Do glute bridges for the same sets and reps as the card. This is the bodyweight version of the same move.';
var HOME_LIFT_LUNGE = 'At home: Do side lunges with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
var HOME_LIFT_KNEE = 'At home: Stand and lift one knee up slowly, for the same sets and reps as the card. This is the same move, with no weight.';
var HOME_LIFT_ASWRITTEN = 'At home: Do it as written — this lift is already bodyweight, so you need no equipment.';
var HOME_LIFT_ASWRITTEN_NORDIC = 'At home: Do it as written — this lift is already bodyweight, so you need no equipment. Anchor your feet under a heavy piece of furniture.';
var HOME_LIFT_NOWEIGHT_PACK = 'At home: Do it as written with no weight, or fill a backpack with books and hold it at your chest for extra weight. This is a substitute, not the same lift.';
var HOME_LIFT_SOFTBALL = 'At home: Throw a soft ball against a wall, for the same sets and reps as the card. This is the same drill, with a lighter ball.';
/* v3.60.0 coach lifts: rows are pulled to a sturdy table; side bends
 * and twists use a backpack for weight; a hang needs a bar; the
 * suspension-trainer squat holds something steady instead. */
var HOME_LIFT_TABLE_ROW = 'At home: Do rows by pulling your chest up to a sturdy table, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
/* v3.70.0: a farmers carry is not bodyweight — at home, carry two heavy
 * objects, one in each hand. The "as written" line would be wrong here. */
var HOME_LIFT_CARRY = 'At home: Carry two heavy objects, one in each hand — full water jugs or loaded bags work — for the same distance. This is the same carry, not the same weights.';
var HOME_LIFT_SIDEBEND = 'At home: Hold a backpack filled with books overhead and bend side to side, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
var HOME_LIFT_SIDEBEND_CIRCUIT = 'At home: Hold a backpack filled with books and bend side to side, and do the rest of the circuit as written. This is a substitute, not the same lift.';
var HOME_LIFT_TWIST_SQUAT = 'At home: Hold a backpack filled with books and twist side to side, then do lateral squats with no weight. This is a substitute, not the same lift.';
var HOME_LIFT_HANG = 'At home: Do it as written — hang from a sturdy bar and hold. You need a bar to hang from; a pull-up bar or a strong tree branch works.';
var HOME_LIFT_TRX_SQUAT = 'At home: Hold a sturdy table or door frame and squat on one leg, for the same sets and reps as the card. This is the same move, holding something steady instead of the straps.';
var HOME_LIFT_OH_SQUAT = 'At home: Do bodyweight squats with your arms stretched overhead, for the same sets and reps as the card. This is the same move, with a stick or a broom handle if you have one.';
var HOME_LIFT_CALF_STEP = 'At home: Do calf raises with no weight, and step up and down on a low sturdy step, for the same sets and reps as the card. This is the same move, with no weight.';
var HOME_LIFT_LUNGE_CHOP = 'At home: Hold the lunge as written, and chop a backpack filled with books across your body. This trains the same muscles, but it is a substitute, not the same lift.';
var HOME_LIFT_STEP_JUMP = 'At home: Step up and down on a low sturdy step, then do countermovement jumps in place, for the same sets and reps as the card. This is the same move, with no dumbbells.';

/* The heavy barbell lifts: a title starting with one of these
 * names is a flat-shoes lift in footwear.js, and a power lift
 * here. Anchored at the start of the title so "Dumbbell Romanian
 * Deadlift", "Single-Leg Romanian Deadlift", "Barbell Bench
 * Press" and "Pallof Press" do not match. v3.60.0 adds the coach's
 * heavy barbell lifts: the plain Romanian deadlift and the Romanian
 * deadlift to high pull, the kickstand Romanian deadlift, the hang high
 * pull, the landmine squat and landmine push jerk, and the standing press.
 * v3.70.0 adds the plain deadlift: a heavy barbell lift, flat shoes. */
var FLAT_LIFT_RE = /^(power clean|hang clean|hang snatch|hang high pull|back squat|front squat|deadlift|trap-bar deadlift|barbell romanian deadlift|romanian deadlift|kickstand romanian deadlift|landmine squat|landmine push jerk|standing press|push press)/;
/* A running effort percent: "90% effort", "90–95% effort". Only
 * the first pair counts. Lift percents ("80–85% of the most you
 * can lift once") and jump percents ("85–95% of your personal
 * best") never say "effort", so they never match. */
var EFFORT_RE = /(\d+)\s*(?:[–\-]\s*(\d+)\s*)?%\s*effort/i;
/* A run that speeds up for the last part: "last 20–30 minutes at
 * tempo pace", "first 60 minutes easy, last 15–20 minutes at
 * tempo pace". */
var LAST_PART_RE = /last \d/i;

function lower(s){ return String(s == null ? '' : s).toLowerCase(); }
function isLiftCard(card){
  if(card.classList && card.classList.contains) return card.classList.contains('lift-card');
  return lower(card.className || '').indexOf('lift-card') !== -1;
}
function viewOf(card){
  if(card.id){
    var vm = /^card-([a-z]+)-/.exec(card.id);
    if(vm) return vm[1];
  }
  return '';
}

/* ---------- the kind ---------- */
/* classifyKind: the same rules footwear.js uses, in the same
 * order. The first rule that matches wins:
 *  1. lifts: a lift card whose title names a heavy barbell lift
 *     is flat; every other lift card is lift.
 *  1b. home workouts (v3.67.0): a title naming "home" is done at
 *     home, on the floor — its "outside" alternative is the
 *     track version. Before the complex rule, so a home plyo
 *     circuit is not answered as a strength session or a drill.
 *     v3.70.0 adds foam rolling here too: a foam-rolling session
 *     is done on the floor, like a home workout — never a
 *     treadmill run.
 *  2. strength complexes: a workout card that pairs a lift with
 *     a sprint or jumps in the same session ("Contrast",
 *     "Complex") is complex — unless it is a sled-pull contrast,
 *     which is resisted work.
 *  3. pure lifting sessions on the Throws tab: a workout card
 *     that is a barbell session, not a throwing session (its
 *     title and sets never say "throw"), is judged by the same
 *     lift rules.
 *  4. spikes, most specific first: blocks, flying sprints,
 *     sprint-float (ins-and-outs), hurdle reps at speed, wickets,
 *     javelin, speed-endurance on the Sprints tab, jump
 *     approaches.
 *  4b. bounds and plyo work (v3.62.0): a bounds or plyo title or
 *     sets line is drills — the break bounds and plyo cards live
 *     on the Break tab, where there is no tab fallthrough to
 *     catch them. v3.70.0 adds wall drives here too: a wall drive
 *     has no "skip" and no effort percent, so the Sprints
 *     fallthrough would call it an easy run.
 *  5. trainers, by tab: throws, then Distance (hills, fartlek,
 *     tempo, race-pace and threshold intervals, easy and long
 *     runs), then Sprints (sled pulls and hill sprints, drills,
 *     easy tempo runs), then Hurdles and Jumps (drills, bounding
 *     or plyo work). The Break tab classifies like Sprints here.
 *  6. any other workout: general. No real card lands here. */
function classifyKind(title, sets, text, view, liftCard){
  /* 1. lift cards. */
  if(liftCard){
    return FLAT_LIFT_RE.test(title) ? 'flat' : 'lift';
  }

  /* 1b. home workouts (v3.67.0): a title naming "home" is done
   * at home, on the floor. No existing card title or sets line
   * says "home", so this catches only the home cards. */
  if(/\bhome\b/i.test(title)) return 'home';

  /* v3.70.0: a foam-rolling session is done on the floor, like a
   * home workout. Without this the Distance fallthrough would
   * call it an easy run with a treadmill version. */
  if(/foam roll/i.test(text)) return 'home';

  /* v3.71.0 Coach Willy break sessions live on the Break tab, so
   * their kind is read from the session itself: runway work is
   * jumps, EFE/FEF is sprint-float, hurdle reps are hurdles, and
   * A MARCH/general-strength recovery without tempo is drills. */
  if(view === 'break' && /runway development/i.test(text)) return 'jumps';
  if(view === 'break' && /\befe\b|\bfef\b/i.test(text)) return 'float';
  if(view === 'break' && /hurdle drills|reps over 3 hurdles/i.test(text)) return 'hurdles';
  if(view === 'break' && /a march mobility|mobility\/general strength|mobility[\s\S]{0,80}general strength/i.test(text) && !/tempo/i.test(text)) return 'drills';
  if(view === 'break' && /short speed reps|long to short/i.test(text)) return 'speed';
  /* 2. strength complexes. */
  if(/contrast|complex/i.test(title) && !/sled|hill/i.test(text)) return 'complex';

  /* 3. pure lifting sessions on the Throws tab. */
  if(view === 'throws' && !/\bthrows?\b/i.test(text)){
    return FLAT_LIFT_RE.test(title) ? 'flat' : 'lift';
  }

  /* 4. spikes. */
  if(/falling start/i.test(text)) return 'accel';
  if(/\bblocks?\b/i.test(text)) return 'blocks';
  if(/flying/i.test(text)) return 'flying';
  if(/ins-and-outs|\bfloat\b/i.test(text)) return 'float';
  /* 4a. tempo runs on the Hurdles tab (v3.69.0): a tempo run is
   * a tempo run even for hurdlers — run at 70% effort in trainers,
   * not hurdle reps at speed in spikes. Before the hurdle-reps
   * rule, so "Tempo Runs for Hurdlers" is tempo. */
  if(view === 'hurdles' && /tempo/i.test(text)) return 'tempo';
  if(view === 'hurdles' && /hurdle/i.test(text) &&
     !/drill|walkover|mobility/i.test(text)) return 'hurdles';
  if(/wicket/i.test(text)) return 'wickets';
  if(/javelin/i.test(text)) return 'javelin';
  if(view === 'sprints' || view === 'break'){
    var em = EFFORT_RE.exec(sets);
    var effort = 0;
    if(em){
      effort = parseInt(em[1], 10);
      if(em[2]) effort = Math.max(effort, parseInt(em[2], 10));
    }
    if(effort >= 90 || /endurance|as fast as possible/i.test(text)) return 'speed';
  }
  if(view === 'jumps' && !/pole vault/i.test(title) && /approach/i.test(text)) return 'jumps';

  /* 4b. bounds and plyo work (v3.62.0). After the complex rule and
   * the spikes rules, before the tab fallthrough — so the Hang
   * Clean + Depth Jump Complex stays complex and the Jumps-tab
   * bounds cards keep the drills kind they already had. */
  if(/bound|broad jump|pogo|depth jump|plyo/i.test(text)) return 'drills';

  /* v3.70.0: wall drives are a drill, not an easy run. Before the
   * tab fallthrough, so the Sprints tab does not answer them as
   * easy tempo running. */
  if(/wall drive/i.test(text)) return 'drills';

  /* 5. trainers, by tab. */
  if(view === 'throws') return 'throws';
  if(view === 'distance'){
    if(/hill/i.test(text)) return 'hills';
    if(/fartlek/i.test(text)) return 'fartlek';
    if(/tempo/i.test(text)) return 'tempo';
    if(/race pace|threshold/i.test(text)) return 'intervals';
    return 'easy';
  }
  if(view === 'sprints' || view === 'break'){
    if(/sled|hill/i.test(text)) return 'resisted';
    if(/skip|dribble/i.test(text)) return 'drills';
    return 'easy';
  }
  if(view === 'hurdles' || view === 'jumps') return 'drills';

  /* 6. any other workout. */
  return 'general';
}

/* ---------- the outside line: home workouts ---------- */
/* outsideFor(kind, title, sets) -> { available, line } for a home
 * card. A home workout's first alternative is the track version,
 * not a treadmill version — there is nothing to run on a
 * treadmill in a core circuit or a mobility session. The line
 * starts with "Outside: ", matching the label refresh() writes.
 * Hurdle is tested before mobility, so the hurdle-mobility card
 * gets the hurdle line, and plyo before ankle, so the plyo
 * circuit gets the jumps line. No speeds are invented: every
 * line says "as written" or "with the same sets and rest". */
function outsideFor(kind, title, sets){
  if(kind !== 'home') return { available:false, line:'' };
  if(/plyo/i.test(title)) return { available:true, line:'Outside: Do the jumps on the track or on grass, with the same sets and rest.' };
  if(/jump rope/i.test(title)) return { available:true, line:'Outside: Do the rope work on the track or on a flat path, with the same rounds and rest.' };
  if(/core circuit/i.test(title)) return { available:true, line:'Outside: Do the core circuit on the track infield or on grass, as written.' };
  if(/medicine ball/i.test(title)) return { available:true, line:'Outside: Do the throws at the track, against a solid wall, with the same rounds.' };
  if(/ankle|foot/i.test(title)) return { available:true, line:'Outside: Do the calf raises on a step and the hops on the track or on grass, as written.' };
  if(/hurdle/i.test(title)) return { available:true, line:'Outside: Do the drills on the track, as written.' };
  if(/bodyweight strength/i.test(title)) return { available:true, line:'Outside: Do the circuit on the track infield or on grass, as written.' };
  /* v3.70.0: foam rolling is done on the track infield or on grass
   * after a run. Before the mobility rule — the foam card's title
   * also says mobility, and "do the stretches" would be wrong. */
  if(/foam roll/i.test(title)) return { available:true, line:'Outside: Do the rolling on the track infield or on grass after a run, as written.' };
  if(/mobility/i.test(title)) return { available:true, line:'Outside: Do the stretches on the track after a run, as written.' };
  return { available:true, line:'Outside: Do it on the track or on grass, as written.' };
}

/* ---------- the treadmill line ---------- */
/* treadmillFor(kind, title, sets, hasTarget) ->
 * { available, line }. hasTarget is whether the card has a
 * .workout-target element: targets.js runs first, so a timed
 * card has one even before any best is logged. The pace sentence
 * is only added when that line is really there, so the treadmill
 * line never points at a Target line that is not on the card. */
function treadmillFor(kind, title, sets, hasTarget){
  if(kind === 'resisted'){
    if(/hill/i.test(title + ' ' + sets)) return { available:false, line:TM_SLED_HILL };
    return { available:false, line:TM_SLED };
  }
  if(kind === 'float' && !/hurdle/i.test(title + ' ' + sets)) return { available:false, line:TM_FLOAT_FLAT };
  if(TM_NO[kind]) return { available:false, line:TM_NO[kind] };
  if(kind === 'easy'){
    if(/core circuit/i.test(sets)){
      return { available:true, line:'Treadmill: Run the same 100m reps at the same effort on the treadmill, at a 1% incline, and do the core circuit as written.' +
        (hasTarget ? ' Run at the pace on your Target line.' : '') };
    }
    if(/strides/i.test(sets)){
      return { available:true, line:'Treadmill: Run the same minutes at the same easy effort on the treadmill, at a 1% incline.' +
        (hasTarget ? ' Run the strides at the pace on your Target line.' : ' You should still be able to talk in full sentences.') };
    }
    if(hasTarget){
      /* Reps at an effort percent are easy effort; reps at a race
       * pace name no effort, so the line says just "effort". */
      if(/effort/i.test(sets)){
        return { available:true, line:'Treadmill: Run the same reps at the same easy effort on the treadmill, at a 1% incline. Run at the pace on your Target line.' };
      }
      return { available:true, line:'Treadmill: Run the same reps at the same effort on the treadmill, at a 1% incline. Run at the pace on your Target line.' };
    }
    if(/morning/i.test(sets) && /evening/i.test(sets)){
      return { available:true, line:'Treadmill: Run both runs at the same easy effort on the treadmill, at a 1% incline, with the same break between them. You should still be able to talk in full sentences.' };
    }
    return { available:true, line:'Treadmill: Run the same minutes at the same easy effort on the treadmill, at a 1% incline. You should still be able to talk in full sentences.' };
  }
  if(kind === 'tempo'){
    if(LAST_PART_RE.test(sets)){
      return { available:true, line:'Treadmill: Run the same minutes on the treadmill, at a 1% incline, and speed up for the last part just like the card. Hold the same comfortably hard effort you would outside.' };
    }
    if(hasTarget){
      return { available:true, line:'Treadmill: Run the same time at the same tempo effort on the treadmill, at a 1% incline. Run at the pace on your Target line.' };
    }
    return { available:true, line:'Treadmill: Run the same minutes at the same tempo effort on the treadmill, at a 1% incline. Hold the same comfortably hard effort you would outside.' };
  }
  if(kind === 'intervals'){
    return { available:true, line:'Treadmill: Run the same reps at the same effort on the treadmill, at a 1% incline.' +
      (hasTarget ? ' Run at the pace on your Target line.' : '') };
  }
  if(kind === 'fartlek'){
    return { available:true, line:'Treadmill: Run the same minutes on the treadmill, at a 1% incline, and switch between hard and easy by time just like the card.' };
  }
  if(kind === 'hills'){
    return { available:true, line:'Treadmill: Run the same hard uphill efforts on the treadmill with the incline raised, at the same effort, and take the same rest as the card.' };
  }
  /* 'general' and anything unknown: no honest treadmill version. */
  return { available:false, line:'Treadmill: There is no treadmill version of this workout. A treadmill cannot do real sprinting at this effort, so do bike intervals for fitness instead.' };
}

/* ---------- the bike line ---------- */
/* bikeFor(kind, title, sets) -> { available, line }. Always
 * available on a workout card: a bike is only ever for fitness,
 * and the line always says cycling does not train the work. */
function bikeFor(kind, title, sets){
  /* A home workout has no bike version of its own moves — a bike
   * is fitness only, and the line says so plainly. */
  if(kind === 'home') return { available:true, line:'Bike: Ride for fitness at an easy effort. This is for fitness only — cycling doesn\'t train this work.' };
  if(kind === 'easy'){
    if(/core circuit/i.test(sets)) return { available:true, line:BIKE_EASY_CORE };
    return { available:true, line:BIKE_EASY };
  }
  if(kind === 'tempo'){
    if(LAST_PART_RE.test(sets)) return { available:true, line:BIKE_TEMPO_PROG };
    return { available:true, line:BIKE_TEMPO };
  }
  if(kind === 'float' && !/hurdle/i.test(title + ' ' + sets)) return { available:true, line:BIKE_FLOAT_FLAT };
  if(BIKE[kind]) return { available:true, line:BIKE[kind] };
  return { available:true, line:BIKE_EASY };
}

/* ---------- the at-home line: lifts ---------- */
/* The home move for one lift named in a title part, for the
 * multi-lift Throws-tab sessions: "Hang Snatch" and "Pulls" both
 * mean jump squats and broad jumps, "Back Squat" means bodyweight
 * squats, "Push Press" means pike push-ups, "Bench Press" and
 * "Incline" mean push-ups, "Rows" means pulling your chest to a
 * sturdy table. */
function liftMove(part){
  var p = lower(part);
  if(/snatch|clean|pulls/i.test(p)) return 'jump squats and broad jumps';
  if(/push press/i.test(p)) return 'pike push-ups';
  if(/squat/i.test(p)) return 'bodyweight squats';
  if(/bench|incline/i.test(p)) return 'push-ups';
  if(/row/i.test(p)) return 'pull your chest to a sturdy table';
  return '';
}
/* homeForThrowsStrength(title): the four strength sessions on the
 * Throws tab are workout cards, not lift cards, and each names
 * one or more lifts in its title ("Power Clean", "Hang Snatch +
 * Pulls", "Back Squat 5x5 + Push Press", "Bench Press + Incline
 * + Rows"). The home line does each named lift's bodyweight move
 * in turn, with a comma before "for the same sets and reps" and
 * "lifts" in the plural when the title names more than one lift. */
function homeForThrowsStrength(title){
  var head = title.split('—')[0];
  var parts = head.split('+');
  var moves = [];
  for(var i=0;i<parts.length;i++){
    var mv = liftMove(parts[i]);
    if(mv && moves.indexOf(mv) === -1) moves.push(mv);
  }
  var joined = moves.join(', then ');
  var power = (moves.length === 1 && moves[0] === 'jump squats and broad jumps');
  var plural = parts.length > 1;
  return 'At home: Do ' + joined + ', for the same sets and reps as the card. This is a ' +
    (power ? 'power substitute' : 'substitute') + ', not the same lift' + (plural ? 's' : '') + '.';
}
/* homeForLift(title, sets) -> line. The rules, in order — the
 * lift name in the title decides, and a lift that is already
 * bodyweight is done as written:
 *  nordic curl (anchor your feet); hip thrust (glute bridges);
 *  lateral lunge (side lunges); standing hip flexion (knee
 *  lift); cable woodchop (backpack twist); Pallof press (dead
 *  bugs); push press, standing press, single-arm dumbbell press
 *  and push jerk (pike push-ups); power and hang cleans, hang
 *  snatch and hang high pull (jump squats and broad jumps);
 *  barbell bench press (push-ups with a backpack on your back);
 *  dumbbell bench press and top/down bench (push-ups); weighted
 *  push-up (push-ups with a backpack on your back); side-bend
 *  and twist lifts (backpack side bends and twists — these run
 *  BEFORE the medicine-ball rule, so a twist or a side bend is
 *  never answered with a throw); lunge hold and chop (lunge as
 *  written, backpack chop); calf raise and box step (calf raises
 *  with no weight, step on a low step); medicine ball throw and
 *  chest pass (soft ball against a wall); rows, including
 *  inverted rows and the suspension-trainer row (pull your chest
 *  to a sturdy table); pull-up holds and hangs (hang from a
 *  sturdy bar); suspension-trainer single-leg squat (hold a
 *  table or door frame); overhead squat with a stick (bodyweight
 *  squats, arms overhead); box step-up and countermovement jump
 *  (step on a low step, then jump in place); loaded Bulgarian
 *  split squat (as written with no weight, or a backpack at your
 *  chest); split squat and front-foot-elevated split squat (the
 *  same); single-leg Romanian deadlift done bodyweight-first (as
 *  written, like the other bodyweight lifts); back, front,
 *  goblet and landmine squats (bodyweight squats with a backpack
 *  at your chest); trap-bar, barbell, dumbbell, plain and
 *  kickstand Romanian deadlifts and the Romanian deadlift to
 *  high pull (single-leg Romanian deadlifts with no weight);
 *  the plain deadlift (v3.70.0 — single-leg Romanian deadlifts
 *  with no weight); the pull-up (v3.70.0 — rows to a sturdy
 *  table); the kettlebell swing (v3.70.0 — jump squats and broad
 *  jumps); the farmers carry (v3.70.0 — carry two heavy objects,
 *  one in each hand);
 *  anything whose sets say bodyweight (as written). */
function homeForLift(title, sets){
  var t = lower(title), s = lower(sets);
  if(/nordic/i.test(t)) return HOME_LIFT_ASWRITTEN_NORDIC;
  if(/hip thrust|glute bridge/i.test(t)) return HOME_LIFT_GLUTE;
  if(/lateral lunge/i.test(t)) return HOME_LIFT_LUNGE;
  if(/standing hip flexion/i.test(t)) return HOME_LIFT_KNEE;
  if(/woodchop/i.test(t)) return HOME_LIFT_TWIST;
  if(/pallof press/i.test(t)) return HOME_LIFT_DEADBUG;
  if(/push press|standing press|single-arm dumbbell press|push jerk/i.test(t)) return HOME_LIFT_PIKE;
  if(/^(power clean|hang clean|hang snatch|hang high pull)/i.test(t)) return HOME_LIFT_POWER;
  if(/kettlebell swing/i.test(t)) return HOME_LIFT_POWER;
  if(/barbell bench press/i.test(t)) return HOME_LIFT_PUSHUP_PACK;
  if(/bench press/i.test(t)) return HOME_LIFT_PUSHUP;
  if(/bench/i.test(t)) return HOME_LIFT_PUSHUP;
  if(/weighted push-up/i.test(t)) return HOME_LIFT_PUSHUP_PACK;
  if(/kneeling overhead side bend|kneeling side bend/i.test(t)) return HOME_LIFT_SIDEBEND_CIRCUIT;
  if(/medicine ball overhead side bend/i.test(t)) return HOME_LIFT_SIDEBEND;
  if(/medicine ball upper twist/i.test(t)) return HOME_LIFT_TWIST_SQUAT;
  if(/twist/i.test(t)) return HOME_LIFT_TWIST;
  if(/lunge hold/i.test(t)) return HOME_LIFT_LUNGE_CHOP;
  if(/calf raise and box step/i.test(t)) return HOME_LIFT_CALF_STEP;
  if(/medicine ball/i.test(t)) return HOME_LIFT_SOFTBALL;
  if(/\brow\b/i.test(t)) return HOME_LIFT_TABLE_ROW;
  if(/pull-up hold|\bhang$/i.test(t)) return HOME_LIFT_HANG;
  /* v3.70.0: a plain pull-up is rows to a sturdy table. After the
   * pull-up-hold rule, so "Two-Hand Pull-up Hold" still gets the
   * hang line. */
  if(/pull-up/i.test(t)) return HOME_LIFT_TABLE_ROW;
  if(/trx single-leg squat/i.test(t)) return HOME_LIFT_TRX_SQUAT;
  if(/overhead squat/i.test(t)) return HOME_LIFT_OH_SQUAT;
  if(/box step-up/i.test(t)) return HOME_LIFT_STEP_JUMP;
  if(/bulgarian split squat/i.test(t) && /dumbbells/i.test(s)) return HOME_LIFT_NOWEIGHT_PACK;
  if(/^(split squat|front-foot-elevated dumbbell split squat)/i.test(t)) return HOME_LIFT_NOWEIGHT_PACK;
  if(/single-leg romanian deadlift/i.test(t) && /bodyweight first/i.test(s)) return HOME_LIFT_ASWRITTEN;
  if(/single-leg romanian deadlift/i.test(t)) return HOME_LIFT_RDL;
  if(/back squat|front squat|goblet squat|landmine squat/i.test(t)) return HOME_LIFT_SQUAT;
  if(/trap-bar deadlift|barbell romanian deadlift|dumbbell romanian deadlift/i.test(t)) return HOME_LIFT_RDL;
  if(/^(romanian deadlift|kickstand romanian deadlift)/i.test(t)) return HOME_LIFT_RDL;
  if(/^deadlift/i.test(t)) return HOME_LIFT_RDL;
  if(/farmers carry/i.test(t)) return HOME_LIFT_CARRY;
  if(/bodyweight/i.test(s)) return HOME_LIFT_ASWRITTEN;
  return HOME_LIFT_ASWRITTEN;
}

/* ---------- substitute videos for "No weights at home?" (v3.61.0) ---------- */
/* One entry per deduped substitute movement (41 — 40 from the v3.61.0
 * research files, plus farmersCarry in v3.70.0). name is the plain name of the movement, used
 * when the substitute is two movements at once. videos are the
 * verified YouTube videos for the movement, in show order: the
 * first is the embed, a second is cross-referenced in the
 * watch-link line, the Box Step-Up precedent — one embed at most,
 * both parts shown. part is the plain name of the half a video
 * shows, used in that line. partial names the half no video
 * covers, in plain words. An empty videos list means no verified
 * video was found for the movement — the section says so plainly,
 * with no link, never an invented one. */
var HOME_SUB_VIDEOS = {
  squats: { name:'bodyweight squat', videos:[
    { id:'k3joOwL4cvg', title:'Bodyweight Squat - How To Do A Proper Squat', channel:'Girls Gone Strong' } ] },
  pushupPack: { name:'push-up with a backpack', videos:[
    { id:'Q_FnrwhkdpU', title:'How To Do Plate Weighted Push Ups | Exercise Demonstration Video and Guide', channel:'Live Lean TV' } ] },
  singleLegRdl: { name:'single-leg Romanian deadlift', videos:[
    { id:'JQZqPsmeesc', title:'Movement Demo | Body Weight Single Leg Romanian Deadlift', channel:'CVF' } ] },
  stepJump: { name:'step up and countermovement jump', videos:[
    { id:'wfhXnLILqdk', title:'Step Up Exercise | Osteoarthritis Physiotherapy', channel:'Cornerstone Physiotherapy', part:'step-up' },
    { id:'mNTyphy6M6s', title:'Bodyweight Vertical Jump - THIRSTgym.com', channel:'Brandon Smitley (THIRSTgym.com)', part:'countermovement jump' } ] },
  bulgarian: { name:'Bulgarian split squat', videos:[
    { id:'yewlXtRs3K4', title:'HOW TO do a BULGARIAN SPLIT SQUAT | proper form + common mistakes', channel:'Vicky Justiz' } ] },
  cardinalHop: { name:'Cardinal hop', videos:[] },
  copenhagen: { name:'Copenhagen plank', videos:[
    { id:'fJFJuq9umuk', title:'The Adductor (Copenhagen) Side Plank | Advanced Side Plank Variation', channel:'Solving Pain With Strength' } ] },
  crabRkc: { name:'crab hip and RKC plank circuit', videos:[
    { id:'64SmhiH0Xxg', title:'RKC Plank', channel:null, part:'RKC plank' } ],
    partial:'no video was found for the crab hip half' },
  crabPikePlank: { name:'crab, pike and plank circuit', videos:[] },
  doubleLegEagles: { name:'double-leg eagles', videos:[] },
  doubleLegEaglesPike: { name:'double-leg eagles and prone pike circuit', videos:[] },
  eagles: { name:'eagles', videos:[] },
  centerfolds: { name:'push-up centerfolds', videos:[] },
  pushupRetraction: { name:'push-up retraction', videos:[
    { id:'NKekqeudgWs', title:'Scap Push ups', channel:'Active Life Professionals' } ] },
  hipFlexorRaise: { name:'seated hip flexor raise', videos:[
    { id:'G9YM_ndFOEY', title:'Seated Hip Flexor Raise', channel:'Elite Performance Institute' } ] },
  sidePlankTable: { name:'side plank and table lift circuit', videos:[] },
  sidePlankAbduction: { name:'side plank with hip abduction', videos:[
    { id:'KayMvYmAyic', title:'Side Plank with Hip Abduction | Oblique & Glute Med Strength', channel:'Life in Motion Chiropractic' } ] },
  calfRaise: { name:'single-leg calf raise', videos:[
    { id:'u1Yc75YdiJA', title:'Single-Leg Calf Raise', channel:'Elite Performance Institute' } ] },
  squatJump: { name:'squat jump', videos:[
    { id:'U4s4mEQ5VqU', title:'How to Do a Squat Jump | Boot Camp Workout', channel:'Howcast' } ] },
  verticalJump: { name:'vertical jump', videos:[
    { id:'mNTyphy6M6s', title:'Bodyweight Vertical Jump - THIRSTgym.com', channel:'Brandon Smitley (THIRSTgym.com)' } ] },
  splitSquat: { name:'split squat', videos:[
    { id:'la0pLPq-3A8', title:'How to do the perfect SPLIT SQUAT: technique and common mistakes', channel:null } ] },
  backpackTwist: { name:'backpack twist', videos:[
    { id:'9Lls1N0m8mU', title:'Standing Weighted Twist', channel:null } ] },
  calfStep: { name:'calf raises and step up', videos:[
    { id:'rRbXxYuyVpo', title:'How To Do The Perfect Single Leg Calf Raise', channel:'Beachbody', part:'calf-raise' },
    { id:'kkg0acmHXDI', title:'Step-Up - How to Do a Proper Step-Up', channel:'Girls Gone Strong', part:'step-up' } ] },
  hang: { name:'hang from a bar', videos:[
    { id:'UejNxYlNkqo', title:'Easy Bodyweight Grip Progression', channel:'Legendary Strength' } ] },
  pushups: { name:'push-up', videos:[
    { id:'8V-ZUMvQKr0', title:'Do a Proper Push Up (mistakes to avoid!) | Nerd Fitness', channel:'Nerd Fitness' } ] },
  tableRow: { name:'table row', videos:[
    { id:'CEes6CJXCPU', title:'Inverted Row How To Do An Inverted Row', channel:'Girls Gone Strong' } ] },
  gluteBridge: { name:'glute bridge', videos:[
    { id:'J1MfTMH_Vm4', title:'How To Do a Bodyweight Glute Bridge + Variations', channel:'Girls Gone Strong' } ] },
  powerJumps: { name:'jump squats and broad jumps', videos:[
    { id:'U4s4mEQ5VqU', title:'How to Do a Squat Jump | Boot Camp Workout', channel:'Howcast', part:'jump-squat' },
    { id:'uhz-ia-2UcM', title:'How To Do Broad Jumps', channel:'PureGym', part:'broad-jump' } ] },
  sideBendCircuit: { name:'backpack side bend and the rest of the circuit', videos:[
    { id:'dL9ZzqtQI5c', title:'How to Do a Dumbbell Side Bend | Ab Workout', channel:'Howcast', part:'side-bend' } ],
    partial:'the rest of the circuit is not named on the card, so no video covers it' },
  pikePushups: { name:'pike push-up', videos:[
    { id:'9NLyrC2joJs', title:'How To Do A Pike Push up', channel:'PureGym' } ] },
  sideLunges: { name:'side lunge', videos:[
    { id:'rvqLVxYqEvo', title:'How to Do Side Lunges for Lean Legs | Health', channel:'Health' } ] },
  lungeChop: { name:'lunge hold and backpack chop', videos:[
    { id:'G5fqHk7zF3M', title:'Static Lunge Hold', channel:null, part:'lunge-hold' },
    { id:'bxSY805t8CQ', title:'Dumbbell Woodchop', channel:'FITBENCH WORKOUTS', part:'chop' } ] },
  softBall: { name:'soft ball against a wall', videos:[
    { id:'U1uXbG-j1NI', title:'Medicine Ball: Chest Pass', channel:null, part:'chest-pass' },
    { id:'o9BC7lgN1bo', title:'How To Do A STANDING MEDICINE BALL ROTATIONAL THROW AGAINST A WALL | Exercise Demonstration Video', channel:'Live Lean TV', part:'rotational-throw' } ] },
  overheadSideBend: { name:'backpack overhead side bend', videos:[
    { id:'6CATjOmBjow', title:'How To: Standing Overhead Dumbbell Side Bend', channel:'LiveLeanTV' } ] },
  twistSquat: { name:'backpack twist and lateral squats', videos:[
    { id:'9Lls1N0m8mU', title:'Standing Weighted Twist', channel:null, part:'twist' },
    { id:'rvqLVxYqEvo', title:'How to Do Side Lunges for Lean Legs | Health', channel:'Health', part:'lateral-squat' } ] },
  nordic: { name:'Nordic hamstring curl', videos:[
    { id:'F-AaE8mw_pY', title:'Master The Nordic Hamstring Curl to Improve Your Hamstring Strength', channel:'The Prehab Guys' } ] },
  deadBugs: { name:'dead bug', videos:[
    { id:'klQ2RSalzRU', title:'Dead Bug — How To Do This Challenging Core Exercise', channel:'Girls Gone Strong' } ] },
  overheadSquat: { name:'overhead squat', videos:[
    { id:'NnUTe5NSr-A', title:'Wall Facing Overhead Squat | Mobility Drill Challenge', channel:null } ] },
  kneeLift: { name:'standing knee lift', videos:[
    { id:'Rpp24lPfECA', title:'Standing Knee Raise', channel:null } ] },
  trxSquat: { name:'single-leg squat holding steady', videos:[
    { id:'_wTnziOp_7g', title:'How To Do A TRX Squat— Single Leg [TRX LEG WORKOUT]', channel:'Fit Father Project' } ] },
  /* v3.70.0: the farmers carry substitute IS the same move with
   * dumbbells, so the video is the card's own video. */
  farmersCarry: { name:'farmer\'s carry', videos:[
    { id:'Kh0871u60z0', title:'Farmer Carry: Gym Shorts (How To)', channel:'Barbell Logic' } ] }
};
/* homeVideosForLift(title, homeLine) -> [movement, ...] (usually
 * one). The home line already names the substitute, so it picks
 * the movement — except the as-written line, which covers many
 * different moves, so the title decides there. A lift with no
 * mapping gets an empty list: the section says so plainly, never
 * an invented video. */
function homeVideosForLift(title, homeLine){
  if(homeLine === HOME_LIFT_ASWRITTEN){
    var t = lower(title);
    if(/copenhagen/i.test(t)) return [HOME_SUB_VIDEOS.copenhagen];
    if(/crab hip/i.test(t)) return [HOME_SUB_VIDEOS.crabRkc];
    if(/crab, pike/i.test(t)) return [];
    if(/double-leg eagles and prone/i.test(t)) return [];
    if(/double-leg eagles/i.test(t)) return [];
    if(/eagles/i.test(t)) return [];
    if(/centerfold/i.test(t)) return [];
    if(/push-up retraction/i.test(t)) return [HOME_SUB_VIDEOS.pushupRetraction];
    if(/seated hip flexor/i.test(t)) return [HOME_SUB_VIDEOS.hipFlexorRaise];
    if(/side plank and table/i.test(t)) return [];
    if(/side plank with hip/i.test(t)) return [HOME_SUB_VIDEOS.sidePlankAbduction];
    if(/single-leg calf raise/i.test(t)) return [HOME_SUB_VIDEOS.calfRaise];
    if(/squat jump/i.test(t)) return [HOME_SUB_VIDEOS.squatJump];
    if(/vertical jump/i.test(t)) return [HOME_SUB_VIDEOS.verticalJump];
    if(/bulgarian/i.test(t)) return [HOME_SUB_VIDEOS.bulgarian];
    if(/single-leg romanian/i.test(t)) return [HOME_SUB_VIDEOS.singleLegRdl];
    return [];
  }
  if(homeLine === HOME_LIFT_SQUAT) return [HOME_SUB_VIDEOS.squats];
  if(homeLine === HOME_LIFT_PUSHUP_PACK) return [HOME_SUB_VIDEOS.pushupPack];
  if(homeLine === HOME_LIFT_RDL) return [HOME_SUB_VIDEOS.singleLegRdl];
  if(homeLine === HOME_LIFT_STEP_JUMP) return [HOME_SUB_VIDEOS.stepJump];
  if(homeLine === HOME_LIFT_NOWEIGHT_PACK) return [HOME_SUB_VIDEOS.splitSquat];
  if(homeLine === HOME_LIFT_TWIST) return [HOME_SUB_VIDEOS.backpackTwist];
  if(homeLine === HOME_LIFT_CALF_STEP) return [HOME_SUB_VIDEOS.calfStep];
  if(homeLine === HOME_LIFT_HANG) return [HOME_SUB_VIDEOS.hang];
  if(homeLine === HOME_LIFT_PUSHUP) return [HOME_SUB_VIDEOS.pushups];
  if(homeLine === HOME_LIFT_TABLE_ROW) return [HOME_SUB_VIDEOS.tableRow];
  if(homeLine === HOME_LIFT_GLUTE) return [HOME_SUB_VIDEOS.gluteBridge];
  if(homeLine === HOME_LIFT_POWER) return [HOME_SUB_VIDEOS.powerJumps];
  if(homeLine === HOME_LIFT_SIDEBEND_CIRCUIT) return [HOME_SUB_VIDEOS.sideBendCircuit];
  if(homeLine === HOME_LIFT_PIKE) return [HOME_SUB_VIDEOS.pikePushups];
  if(homeLine === HOME_LIFT_LUNGE) return [HOME_SUB_VIDEOS.sideLunges];
  if(homeLine === HOME_LIFT_LUNGE_CHOP) return [HOME_SUB_VIDEOS.lungeChop];
  if(homeLine === HOME_LIFT_SOFTBALL) return [HOME_SUB_VIDEOS.softBall];
  if(homeLine === HOME_LIFT_SIDEBEND) return [HOME_SUB_VIDEOS.overheadSideBend];
  if(homeLine === HOME_LIFT_TWIST_SQUAT) return [HOME_SUB_VIDEOS.twistSquat];
  if(homeLine === HOME_LIFT_ASWRITTEN_NORDIC) return [HOME_SUB_VIDEOS.nordic];
  if(homeLine === HOME_LIFT_DEADBUG) return [HOME_SUB_VIDEOS.deadBugs];
  if(homeLine === HOME_LIFT_OH_SQUAT) return [HOME_SUB_VIDEOS.overheadSquat];
  if(homeLine === HOME_LIFT_KNEE) return [HOME_SUB_VIDEOS.kneeLift];
  if(homeLine === HOME_LIFT_TRX_SQUAT) return [HOME_SUB_VIDEOS.trxSquat];
  if(homeLine === HOME_LIFT_CARRY) return [HOME_SUB_VIDEOS.farmersCarry];
  return [];
}
/* homeVideosForThrowsStrength(title) -> [movement, ...]. The four
 * Throws-tab strength sessions name their lifts in the title, so
 * the title decides: the Olympic lifts mean jump squats and broad
 * jumps, the lower-body day means bodyweight squats then pike
 * push-ups, the upper-body day means push-ups then table rows. */
function homeVideosForThrowsStrength(title){
  var t = lower(title);
  if(/power clean/i.test(t)) return [HOME_SUB_VIDEOS.powerJumps];
  if(/hang snatch/i.test(t)) return [HOME_SUB_VIDEOS.powerJumps];
  if(/back squat 5x5/i.test(t)) return [HOME_SUB_VIDEOS.squats, HOME_SUB_VIDEOS.pikePushups];
  if(/bench press \+ incline/i.test(t)) return [HOME_SUB_VIDEOS.pushups, HOME_SUB_VIDEOS.tableRow];
  return [];
}
/* homeVideoParts(movements) -> { videos, partial }. Flattens the
 * movement entries for one substitute into the videos to show, in
 * order. Each video carries the plain name of the half it shows,
 * for the watch-link line: its own part when the movement has two
 * videos, the movement name when two movements share one
 * substitute. A partial note names the half no video covers. */
function homeVideoParts(movements){
  var videos = [], partial = '';
  for(var i=0;i<(movements || []).length;i++){
    var mv = movements[i];
    if(!mv) continue;
    if(mv.partial) partial = mv.partial;
    for(var j=0;j<mv.videos.length;j++){
      var v = mv.videos[j];
      videos.push({ id:v.id, title:v.title, channel:v.channel, part:(v.part || mv.name) });
    }
  }
  return { videos:videos, partial:partial };
}
/* homeVideoLinkText(parts) -> the watch-link line for the first
 * video: "Watch on YouTube: <title> — <channel>", then, when
 * there is a second half, which half this video shows and where
 * to watch the other half; when only half the substitute is
 * covered, which half is missing. A channel the research could
 * not name is left out rather than guessed. */
function homeVideoLinkText(parts){
  var v = parts.videos[0];
  var text = 'Watch on YouTube: ' + v.title;
  if(v.channel) text += ' — ' + v.channel;
  if(parts.videos.length > 1){
    var v2 = parts.videos[1];
    text += ' — this video shows the ' + v.part + ' half of the substitute; watch the ' +
      v2.part + ' half here: https://www.youtube.com/watch?v=' + v2.id;
  } else if(parts.partial){
    text += ' — this video shows the ' + v.part + ' half of the substitute; ' + parts.partial;
  }
  return text;
}

/* ---------- the at-home line: workouts ---------- */
/* homeForWorkout(kind, title, sets, text) -> line. The rules, by
 * kind, most specific first:
 *  blocks: over hurdles, walk through the lead- and trail-leg
 *    drills too; otherwise the start shape in place.
 *  complex: hang clean means jump squats then tuck jumps; trap
 *    bar means bodyweight squats then jump squats, and the sprint
 *    is named; back squat means bodyweight squats then squat
 *    jumps.
 *  resisted: a hill in the session means split lunges and the
 *    sled-or-hill sprint is named; a sled pull alone means
 *    bounds and the sled sprint is named.
 *  easy: a core circuit is done as written with high knees for
 *    the reps; strides are fast high knees in place; anything
 *    else is an easy bodyweight circuit.
 *  tempo: a run that speeds up for the last part goes easy, then
 *    harder; anything else is a comfortably hard circuit.
 *  hurdles: a stride-pattern card is walked through counting
 *    steps; a race-modelling card adds walking through the
 *    hurdle positions; anything else is the lead- and trail-leg
 *    drills in place.
 *  jumps: hitch-kick, the four phases, take-off drills, high
 *    jump, full approaches and triple jump each name their own
 *    in-place work.
 *  drills: A-skips, wall drives (v3.70.0 — in place, not the
 *    band-resisted wall drills), wall drills, lead and trail
 *    legs, pole vault (carry, swing, or wall plants), multi-jump,
 *    lateral bounds, bounding ladder, single-leg hops, bounding,
 *    hurdle hops, box and depth jumps, penultimate step,
 *    walkovers, the hurdle-strength circuit, mobility, and triple
 *    jump (v3.70.0 — standing triple jumps in place), and the
 *    scissor kick (v3.70.0 — the scissor-kick action in place,
 *    without a bar), each in turn.
 *  throws: the circuit, South African, medicine ball (backwards
 *    over your head, or against a wall), overweight and
 *    underweight, glide, 5-point, spin, discus turns (v3.70.0 —
 *    before the power-position rule, whose line says "without a
 *    shot"), power position, standing throw, hammer winds and
 *    turns, each in turn. */
function homeForWorkout(kind, title, sets, text){
  /* A home workout is already at home — the line says so, and
   * the outside version lives in the first slot instead. */
  if(kind === 'home') return 'At home: Do it as written — this workout is already at home.';
  if(kind === 'blocks'){
    return /hurdle/i.test(text) ? HOME_BLOCKS_HURDLES : HOME_BLOCKS;
  }
  if(kind === 'flying') return HOME_FLYING;
  if(kind === 'wickets') return HOME_WICKETS;
  if(kind === 'speed') return HOME_SPEED;
  if(kind === 'complex'){
    if(/hang clean/i.test(title)) return HOME_COMPLEX_CLEAN;
    if(/trap bar/i.test(title)) return HOME_COMPLEX_TRAP;
    return HOME_COMPLEX_SQUAT;
  }
  if(kind === 'resisted'){
    return /hill/i.test(text) ? HOME_RESISTED_HILL : HOME_RESISTED_SLED;
  }
  if(kind === 'easy'){
    if(/core circuit/i.test(sets)) return HOME_EASY_CORE;
    if(/strides/i.test(sets)) return HOME_EASY_STRIDES;
    return HOME_EASY;
  }
  if(kind === 'tempo'){
    return LAST_PART_RE.test(sets) ? HOME_TEMPO_PROG : HOME_TEMPO;
  }
  if(kind === 'intervals') return HOME_INTERVALS;
  if(kind === 'fartlek') return HOME_FARTLEK;
  if(kind === 'hills') return HOME_HILLS;
  if(kind === 'hurdles'){
    if(/stride pattern/i.test(title)) return HOME_HURDLES_STRIDE;
    if(/race modelling|rehearse/i.test(title)) return HOME_HURDLES_RACE;
    return HOME_HURDLES;
  }
  if(kind === 'accel') return HOME_ACCEL;
  if(kind === 'float') return /hurdle/i.test(text) ? HOME_FLOAT : HOME_FLOAT_FLAT;
  if(kind === 'javelin') return HOME_JAVELIN;
  if(kind === 'jumps'){
    if(/hitch-kick/i.test(title)) return HOME_JUMPS_HITCH;
    if(/four phases/i.test(title)) return HOME_JUMPS_TAKEOFF;
    if(/takeoff drills/i.test(title)) return HOME_JUMPS_PLANT;
    if(/high jump/i.test(title)) return HOME_JUMPS_CURVE;
    if(/full-approach/i.test(title)) return HOME_JUMPS_FULL;
    if(/triple jump/i.test(title)) return HOME_JUMPS_TRIPLE;
    return HOME_JUMPS_FULL;
  }
  if(kind === 'drills'){
    if(/dribble/i.test(title)) return HOME_DRILLS_DRIBBLE;
    if(/a-skip/i.test(title)) return HOME_DRILLS_ASKIP;
    /* v3.70.0: wall drives are a drill done in place. Before the
     * wall-drill rule — its "without a band" line does not fit
     * wall drives. */
    if(/wall drive/i.test(title)) return HOME_DRILLS_WALLDRIVE;
    if(/wall-drill|wall drill/i.test(title)) return HOME_DRILLS_WALL;
    /* v3.70.0: standing triple jumps in place. Before the
     * bounding rule — the title names no bound. */
    if(/triple jump/i.test(title)) return HOME_JUMPS_TRIPLE;
    /* v3.70.0: the scissor kick is a jump action, not a hurdle-leg
     * drill. Before the lead/trail rules — the fallback would say
     * "lead-leg and trail-leg drills", which is wrong here. */
    if(/scissor/i.test(title)) return HOME_DRILLS_SCISSOR;
    /* "Lead and Trail Leg Together" names both legs without the
     * words "lead leg" next to each other, so test for both words. */
    if(/lead/i.test(title) && /trail/i.test(title)) return HOME_DRILLS_LEADTRAIL;
    if(/lead[- ]leg/i.test(title)) return HOME_DRILLS_LEAD;
    if(/trail[- ]leg/i.test(title)) return HOME_DRILLS_TRAIL;
    if(/pole vault/i.test(title)){
      if(/carry/i.test(title)) return HOME_DRILLS_CARRY;
      if(/swing/i.test(title)) return HOME_DRILLS_SWING;
      return HOME_DRILLS_PLANT;
    }
    if(/multi-jump/i.test(title)) return HOME_DRILLS_MULTI;
    if(/lateral bounds/i.test(title)) return HOME_DRILLS_LATERAL;
    if(/ladder/i.test(title)) return HOME_DRILLS_LADDER;
    if(/single-leg hops/i.test(title)) return HOME_DRILLS_HOPS;
    if(/bounding|bound/i.test(title)) return HOME_DRILLS_BOUNDS;
    if(/hurdle hops/i.test(title)) return HOME_DRILLS_DEPTH;
    if(/box jump|depth jump/i.test(title)) return HOME_DRILLS_BOX;
    if(/penultimate/i.test(title)) return HOME_DRILLS_PENULT;
    if(/walkover/i.test(title)) return HOME_DRILLS_WALKOVER;
    if(/strength/i.test(title)) return HOME_DRILLS_STRENGTH;
    if(/mobility/i.test(title)) return HOME_DRILLS_MOBILITY;
    return HOME_DRILLS_LEADTRAIL;
  }
  if(kind === 'throws'){
    if(/circuit/i.test(title)) return HOME_THROWS_CIRCUIT;
    if(/south african/i.test(title)) return HOME_THROWS_SA;
    if(/medicine ball/i.test(title)){
      if(/overhead back|back throw/i.test(title)) return HOME_THROWS_BACK;
      return HOME_SOFTBALL;
    }
    if(/overweight|underweight/i.test(title)) return HOME_THROWS_OVERWEIGHT;
    if(/glide/i.test(title)) return HOME_THROWS_GLIDE;
    if(/5-point/i.test(title)) return HOME_THROWS_FIVE;
    if(/spin/i.test(title)) return HOME_THROWS_SPIN;
    /* v3.69.0: the bowling drill has no turns — rolling a soft
     * ball on the floor is the honest at-home version. Before
     * the discus rule, so it is not answered with turns. */
    if(/bowling/i.test(title)) return HOME_THROWS_BOWLING;
    /* v3.70.0: discus before the power-position rule — the
     * half-turn card names the power position, and that line says
     * "without a shot", which is wrong for a discus. */
    if(/discus/i.test(title)) return HOME_THROWS_TURNS;
    if(/power position/i.test(title)) return HOME_THROWS_POWER;
    if(/standing throw/i.test(title)) return HOME_THROWS_STANDING;
    if(/hammer/i.test(title)){
      return /full throw/i.test(title) ? HOME_THROWS_HAMMER_THROWS : HOME_THROWS_HAMMER_REPS;
    }
    return HOME_THROWS_POWER;
  }
  /* 'general' and anything unknown: an easy bodyweight circuit. */
  return HOME_EASY;
}

/* ---------- the classifier ---------- */
/* classifyAlternatives(cardEl) ->
 * { kind, isLift, firstLabel,
 *   treadmill:{available,line}, bike:{available,line},
 *   home:{available,line} }
 * or null for a card that cannot be read at all (no card, no
 * sets line) — never for a real card. firstLabel is the label of
 * the first option line: 'Outside: ' for a home card (its first
 * alternative is the track version), 'Treadmill: ' for every
 * other workout. A lift is a card whose
 * kind is flat or lift: a lift card, or one of the four strength
 * sessions on the Throws tab. Lift cards get only a home line;
 * the treadmill and bike options are empty for them. */
function classifyAlternatives(cardEl){
  if(!cardEl || !cardEl.querySelector) return null;
  var setsEl = cardEl.querySelector('.workout-sets');
  if(!setsEl) return null;
  var titleEl = cardEl.querySelector('h3');
  var title = titleEl ? (titleEl.textContent || '') : '';
  var sets = setsEl.textContent || '';
  var text = lower(title + ' ' + sets);
  var titleL = lower(title);
  var view = viewOf(cardEl);
  var liftCard = isLiftCard(cardEl);
  var kind = classifyKind(titleL, lower(sets), text, view, liftCard);
  var isLift = (kind === 'flat' || kind === 'lift');
  var hasTarget = !!cardEl.querySelector('.workout-target');

  var homeLine, homeVideos;
  if(isLift){
    /* The four Throws-tab strength sessions name their lifts in
     * the title; every other lift is judged by its own name. The
     * videos show the substitute move, not the lift. */
    if(view === 'throws' && !liftCard){ homeLine = homeForThrowsStrength(title); homeVideos = homeVideosForThrowsStrength(title); }
    else { homeLine = homeForLift(title, sets); homeVideos = homeVideosForLift(title, homeLine); }
    return { kind:kind, isLift:true,
      treadmill:{ available:false, line:'' },
      bike:{ available:false, line:'' },
      home:{ available:true, line:homeLine, videos:homeVideos } };
  }
  return { kind:kind, isLift:false, firstLabel:(kind === 'home' ? 'Outside: ' : 'Treadmill: '),
    treadmill:(kind === 'home' ? outsideFor(kind, titleL, lower(sets)) : treadmillFor(kind, titleL, lower(sets), hasTarget)),
    bike:bikeFor(kind, titleL, lower(sets)),
    home:{ available:true, line:homeForWorkout(kind, titleL, lower(sets), text) } };
}

/* ---------- writing the sections onto the cards ---------- */
/* One option line: <p class="workout-alt"><strong>Treadmill: </strong>...
 * The label goes in the <strong>; the rest of the line follows
 * as plain text, so the rendered line reads exactly as written. */
function optionLine(doc, label, line){
  var p = doc.createElement('p');
  p.className = 'workout-alt';
  var b = doc.createElement('strong');
  b.textContent = label;
  p.appendChild(b);
  var rest = line.slice(label.length);
  if(doc.createTextNode) p.appendChild(doc.createTextNode(rest));
  else p.textContent = line;
  return p;
}

/* appendHomeVideos(doc, section, movements): the substitute
 * video (or the honest empty line) under the At home line, in the
 * same shape as the main card video — a 16:9 .workout-video embed
 * and a .workout-video-link line in volt — so it is clear the
 * video shows the substitute, not the lift. One embed at most: a
 * second video is cross-referenced in the link line, the Box
 * Step-Up precedent. No video at all means a plain honest line
 * and no link. */
function appendHomeVideos(doc, section, movements){
  var parts = homeVideoParts(movements || []);
  if(parts.videos.length === 0){
    var p = doc.createElement('p');
    p.className = 'workout-alt';
    p.textContent = 'No video for this move yet.';
    section.appendChild(p);
    return;
  }
  var v = parts.videos[0];
  var wrap = doc.createElement('div');
  wrap.className = 'workout-video';
  var frame = doc.createElement('iframe');
  frame.src = 'https://www.youtube.com/embed/' + v.id;
  frame.title = v.title;
  frame.loading = 'lazy';
  frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allowFullscreen = true;
  wrap.appendChild(frame);
  section.appendChild(wrap);
  var link = doc.createElement('p');
  link.className = 'workout-video-link';
  var a = doc.createElement('a');
  a.href = 'https://www.youtube.com/watch?v=' + v.id;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = homeVideoLinkText(parts);
  link.appendChild(a);
  section.appendChild(link);
}

function refresh(){
  if(typeof document === 'undefined' || !document.querySelectorAll) return;
  var cards = document.querySelectorAll('.workout-card');
  for(var i=0;i<cards.length;i++){
    var card = cards[i];
    /* Take any old alternatives section off first, so a refresh
     * never stacks a second section under the first. */
    var old = card.querySelector ? card.querySelector('.workout-alts') : null;
    if(old){
      if(old.remove) old.remove();
      else if(old.parentNode && old.parentNode.removeChild) old.parentNode.removeChild(old);
    }
    var setsEl = card.querySelector ? card.querySelector('.workout-sets') : null;
    if(!setsEl) continue;
    var res = classifyAlternatives(card);
    if(!res) continue;
    var section = document.createElement('div');
    section.className = 'workout-alts';
    var head = document.createElement('p');
    head.className = 'workout-alts-head';
    var headStrong = document.createElement('strong');
    /* A home card's alternatives point the other way: the first
     * line is the outside version, so the head asks about that. */
    headStrong.textContent = res.isLift ? 'No weights at home?' : (res.kind === 'home' ? 'Want to take it outside?' : 'Can\'t get outside?');
    head.appendChild(headStrong);
    section.appendChild(head);
    if(!res.isLift){
      section.appendChild(optionLine(document, res.firstLabel || 'Treadmill: ', res.treadmill.line));
      section.appendChild(optionLine(document, 'Bike: ', res.bike.line));
    }
    section.appendChild(optionLine(document, 'At home: ', res.home.line));
    /* A lift card also shows the substitute on video, under the
     * At home line — or says plainly that no video was found. */
    if(res.isLift) appendHomeVideos(document, section, res.home.videos);
    /* After the Target line if there is one, else after the
     * Shoes line, else after the sets line — so the order on a
     * card is sets, shoes, target, alternatives. This file loads
     * after targets.js and footwear.js, so both lines are there
     * when this runs. */
    var anchor = card.querySelector('.workout-target') ||
      card.querySelector('.workout-shoes') || setsEl;
    if(anchor.insertAdjacentElement) anchor.insertAdjacentElement('afterend', section);
    else if(anchor.parentNode && anchor.parentNode.insertBefore)
      anchor.parentNode.insertBefore(section, anchor.nextSibling || null);
    else if(card.appendChild) card.appendChild(section);
  }
}

function init(){
  refresh();
  /* The alternatives never change on their own, but re-run
   * whenever the active view changes, so a card added late
   * still gets its section — the same wiring targets.js and
   * footwear.js use. */
  if(typeof MutationObserver !== 'undefined' && document.body){
    var ob = new MutationObserver(function(muts){
      for(var i=0;i<muts.length;i++){
        if(muts[i].attributeName === 'data-active-view'){ refresh(); return; }
      }
    });
    ob.observe(document.body, { attributes:true, attributeFilter:['data-active-view'] });
  }
}
if(typeof document !== 'undefined'){
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
window.TrackAlternatives = { refresh:refresh, classifyAlternatives:classifyAlternatives,
  classifyKind:classifyKind, treadmillFor:treadmillFor, bikeFor:bikeFor,
  outsideFor:outsideFor,
  homeFor:homeForWorkout, homeForLift:homeForLift,
  homeVideosForLift:homeVideosForLift, homeVideosForThrowsStrength:homeVideosForThrowsStrength,
  _test:{ classifyAlternatives:classifyAlternatives, classifyKind:classifyKind,
    treadmillFor:treadmillFor, bikeFor:bikeFor, outsideFor:outsideFor, homeFor:homeForWorkout,
    homeForLift:homeForLift, homeForThrowsStrength:homeForThrowsStrength,
    homeVideosForLift:homeVideosForLift, homeVideosForThrowsStrength:homeVideosForThrowsStrength,
    homeVideoParts:homeVideoParts, homeVideoLinkText:homeVideoLinkText,
    HOME_SUB_VIDEOS:HOME_SUB_VIDEOS,
    FLAT_LIFT_RE:FLAT_LIFT_RE, EFFORT_RE:EFFORT_RE } };
})();
