/* Track Analyzer — Footwear line on every workout and lift card (v3.57.0)
 *
 * Every card gets a "Shoes" line under its sets line, saying which
 * shoes to wear for that session. Three kinds of shoes, in plain
 * words:
 *
 *  - spikes: fast work on the track. Block starts and accelerations
 *    from blocks, flying sprints and max-velocity work, wicket runs,
 *    speed-endurance reps at 90% effort or more, hurdle reps run over
 *    hurdles at speed, sprint-float reps (ins-and-outs), and jump
 *    approaches and full jumps (long jump, triple jump and high jump
 *    run-ups and take-offs), and javelin approaches and throws.
 *  - flat-soled shoes: heavy barbell lifts, where your feet drive
 *    into the floor — back squat, front squat, deadlift (trap-bar,
 *    Romanian, conventional), power clean, hang clean, snatch and
 *    hang snatch, and push press. Flat soles keep you steady under
 *    a heavy bar; soft running shoes do not.
 *  - trainers: everything else. Easy, long and tempo runs, fartlek,
 *    strides at about 80%, drills (A-skips, B-skips, high knees,
 *    hurdle walk-overs, mobility), warm-up and cool-down, circuits
 *    and core, throws (circle work is done in flat shoes, not
 *    spikes — javelin is the exception: its approach and throws
 *    are done in spikes), standing jumps, bounding and plyo drills, hill
 *    repeats, sled pulls, and strength sessions that mix a lift
 *    with a short sprint or jumps. For lifts, trainers cover every
 *    lift that is not a heavy barbell lift: dumbbell work, goblet
 *    squat, single-leg work, machines, bench press, rows, presses,
 *    curls, core and box jumps.
 *
 * The line is worked out at run time from the card itself — the
 * card id (which tab and level it is on), whether it is a lift
 * card, the title and the sets line. Nothing is hand-edited, and
 * the same kind of work always gets the identical line. A card
 * that matches no rule gets no line at all: a missing line is a
 * failure to fix, never something to paper over with a guess.
 * Every one of the 177 cards (97 workouts, 80 lifts) classifies.
 *
 * This file only adds the shoes line. It changes no numbers,
 * times, sets, reps, rest or video content. It builds no timer
 * and no input or button. Everything stays on this device.
 */
(function(){
'use strict';

/* One line per kind of work. The line always starts with
 * "Shoes: " and gives one short plain reason. */
var LINES = {
  blocks:   { shoes:'spikes',   line:'Shoes: Wear spikes — you push out of the blocks in spikes.' },
  accel:    { shoes:'spikes',   line:'Shoes: Wear spikes — acceleration sprints are run in spikes.' },
  flying:   { shoes:'spikes',   line:'Shoes: Wear spikes — flying sprints are run in spikes.' },
  wickets:  { shoes:'spikes',   line:'Shoes: Wear spikes — wicket runs are run in spikes.' },
  speed:    { shoes:'spikes',   line:'Shoes: Wear spikes — speed-endurance reps are run in spikes.' },
  hurdles:  { shoes:'spikes',   line:'Shoes: Wear spikes — hurdle reps are run in spikes.' },
  float:    { shoes:'spikes',   line:'Shoes: Wear spikes — ins-and-outs are run in spikes.' },
  jumps:    { shoes:'spikes',   line:'Shoes: Wear spikes — jump approaches are run in spikes.' },
  javelin:  { shoes:'spikes',   line:'Shoes: Wear spikes — javelin approaches and throws are done in spikes.' },
  flat:     { shoes:'flat',     line:'Shoes: Wear flat-soled shoes — they keep you steady under a heavy bar.' },
  easy:     { shoes:'trainers', line:'Shoes: Wear trainers, not spikes — this is an easy run.' },
  tempo:    { shoes:'trainers', line:'Shoes: Wear trainers, not spikes — tempo runs are run in trainers.' },
  intervals:{ shoes:'trainers', line:'Shoes: Wear trainers, not spikes — distance reps are run in trainers.' },
  fartlek:  { shoes:'trainers', line:'Shoes: Wear trainers, not spikes — fartlek is run in trainers.' },
  hills:    { shoes:'trainers', line:'Shoes: Wear trainers, not spikes — hill repeats are run in trainers.' },
  drills:   { shoes:'trainers', line:'Shoes: Wear trainers, not spikes — drills are done in trainers.' },
  throws:   { shoes:'trainers', line:'Shoes: Wear trainers — throws from the circle are done in trainers, not spikes.' },
  resisted: { shoes:'trainers', line:'Shoes: Wear trainers, not spikes — sled pulls and hill sprints are done in trainers.' },
  complex:  { shoes:'trainers', line:'Shoes: Wear trainers, not spikes — this is a strength session, not a track session.' },
  home:     { shoes:'trainers', line:'Shoes: Wear trainers — this workout is done at home, on the floor.' },
  lift:     { shoes:'trainers', line:'Shoes: Wear trainers.' },
  general:  { shoes:'trainers', line:'Shoes: Wear trainers, not spikes — this is not fast work on the track.' }
};

/* The heavy barbell lifts: a title starting with one of these
 * names is a flat-shoes lift. Anchored at the start of the title
 * so "Dumbbell Romanian Deadlift", "Single-Leg Romanian
 * Deadlift", "Barbell Bench Press" and "Pallof Press" do not
 * match — those are trainers lifts. v3.60.0 adds the coach's heavy
 * barbell lifts: the plain Romanian deadlift and the Romanian deadlift
 * to high pull, the kickstand Romanian deadlift, the hang high pull,
 * the landmine squat and landmine push jerk, and the standing press.
 * v3.70.0 adds the plain deadlift: a heavy barbell lift, flat shoes. */
var FLAT_LIFT_RE = /^(power clean|hang clean|hang snatch|hang high pull|back squat|front squat|deadlift|trap-bar deadlift|barbell romanian deadlift|romanian deadlift|kickstand romanian deadlift|landmine squat|landmine push jerk|standing press|push press)/;
/* A running effort percent: "90% effort", "90–95% effort". Only
 * the first pair counts. Lift percents ("80–85% of the most you
 * can lift once") and jump percents ("85–95% of your personal
 * best") never say "effort", so they never match. */
var EFFORT_RE = /(\d+)\s*(?:[–\-]\s*(\d+)\s*)?%\s*effort/i;

/* The line for a kind, or null for an unknown kind. */
function lineFor(kind){
  var e = LINES[kind];
  return e ? e.line : null;
}
function result(kind){
  var e = LINES[kind];
  if(!e) return null;
  return { shoes:e.shoes, kind:kind, line:e.line };
}

function lower(s){ return String(s == null ? '' : s).toLowerCase(); }
function isLiftCard(card){
  if(card.classList && card.classList.contains) return card.classList.contains('lift-card');
  return lower(card.className || '').indexOf('lift-card') !== -1;
}

/* ---------- the classifier ---------- */
/* classifyFootwear(cardEl) -> { shoes, kind, line } or null.
 * The rules, in order. The first rule that matches wins:
 *  1. lifts: a lift card whose title names a heavy barbell lift
 *     gets flat shoes; every other lift card gets trainers.
 *  1b. home workouts (v3.67.0): a title naming "home" is done at
 *     home, on the floor — trainers, with the reason said
 *     plainly. Before the complex rule, so a home plyo circuit
 *     is not answered as a strength session or a drill.
 *     v3.70.0 adds foam rolling here too: a foam-rolling session
 *     is done on the floor, like a home workout — never a
 *     treadmill run.
 *  2. strength complexes: a workout card that pairs a lift with
 *     a sprint or jumps in the same session ("Contrast", "Complex")
 *     is done in trainers — you do the whole session in one pair
 *     of shoes, and the lift is done in the gym, not on the track.
 *     A sled-pull contrast is resisted work, not a lift pairing,
 *     so it is not caught here — it falls through to the sled rule
 *     below.
 *  3. pure lifting sessions on the Throws tab: a workout card
 *     that is a barbell session, not a throwing session (its title
 *     and sets never say "throw" — "Throwers" does not count), is
 *     judged by the same lift rules: a heavy barbell lift gets
 *     flat shoes, bench press and rows get trainers.
 *  4. spikes, most specific first: blocks, flying sprints,
 *     sprint-float (ins-and-outs), hurdle reps at speed (Hurdles
 *     tab, over hurdles, and not a drill — drills say "drill",
 *     "walkover" or "mobility"), wickets, speed-endurance on the
 *     Sprints tab (90% effort or more, or an endurance title, or
 *     "as fast as possible"), and jump approaches (Jumps tab, an
 *     approach named, and not a pole-vault drills card).
 *  4b. bounds and plyo work (v3.62.0): a bounds or plyo title or
 *     sets line is drills — the break bounds and plyo cards live
 *     on the Break tab, where there is no tab fallthrough to
 *     catch them. v3.70.0 adds wall drives here too: a wall drive
 *     has no "skip" and no effort percent, so the Sprints
 *     fallthrough would call it an easy run.
 *  5. trainers, by tab: throws are thrown in trainers, except
 *     javelin, whose approach and throws are done in spikes; on the
 *     Distance tab, hills, then fartlek, then tempo, then
 *     race-pace and threshold intervals, then easy and long runs;
 *     on the Sprints tab, sled pulls and hill sprints, then
 *     drills, then easy tempo runs; on the Hurdles and Jumps tabs
 *     whatever is left is drills, bounding or plyo work. The
 *     Break tab classifies like Sprints here.
 *  6. any other workout: trainers. The rule set says trainers
 *     for all other workouts, so this is a rule, not a guess.
 * Null only for a card that cannot be read at all (no card, no
 * sets line) — never for a real card. */
function classifyFootwear(cardEl){
  if(!cardEl || !cardEl.querySelector) return null;
  var setsEl = cardEl.querySelector('.workout-sets');
  if(!setsEl) return null;
  var titleEl = cardEl.querySelector('h3');
  var title = lower(titleEl ? (titleEl.textContent || '') : '');
  var sets = lower(setsEl.textContent || '');
  var text = title + ' ' + sets;
  var view = '';
  if(cardEl.id){
    var vm = /^card-([a-z]+)-/.exec(cardEl.id);
    if(vm) view = vm[1];
  }

  /* 1. lift cards. */
  if(isLiftCard(cardEl)){
    return FLAT_LIFT_RE.test(title) ? result('flat') : result('lift');
  }

  /* 1b. home workouts (v3.67.0): a title naming "home" is done
   * at home, on the floor. No existing card title or sets line
   * says "home", so this catches only the home cards. */
  if(/\bhome\b/i.test(title)) return result('home');

  /* v3.70.0: a foam-rolling session is done on the floor, like a
   * home workout. Without this the Distance fallthrough would
   * call it an easy run. */
  if(/foam roll/i.test(text)) return result('home');

  /* v3.71.0 Coach Willy break sessions live on the Break tab, so
   * their kind is read from the session itself: runway work is
   * jumps, EFE/FEF is sprint-float, hurdle reps are hurdles, and
   * A MARCH/general-strength recovery without tempo is drills. */
  if(view === 'break' && /runway development/i.test(text)) return result('jumps');
  if(view === 'break' && /\befe\b|\bfef\b/i.test(text)) return result('float');
  if(view === 'break' && /hurdle drills|reps over 3 hurdles/i.test(text)) return result('hurdles');
  if(view === 'break' && /a march mobility|mobility\/general strength|mobility[\s\S]{0,80}general strength/i.test(text) && !/tempo/i.test(text)) return result('drills');
  if(view === 'break' && /short speed reps|long to short/i.test(text)) return result('speed');
  /* 2. strength complexes: one session, one pair of shoes.
   * A sled-pull contrast is resisted work, not a lift pairing. */
  if(/contrast|complex/i.test(title) && !/sled|hill/i.test(text)) return result('complex');

  /* 3. pure lifting sessions on the Throws tab. */
  if(view === 'throws' && !/\bthrows?\b/i.test(text)){
    return FLAT_LIFT_RE.test(title) ? result('flat') : result('lift');
  }

  /* 4. spikes. */
  if(/falling start/i.test(text)) return result('accel');
  if(/\bblocks?\b/i.test(text)) return result('blocks');
  if(/flying/i.test(text)) return result('flying');
  if(/ins-and-outs|\bfloat\b/i.test(text)) return result('float');
  /* 4a. tempo runs on the Hurdles tab (v3.69.0): a tempo run is
   * a tempo run even for hurdlers — run at 70% effort in trainers,
   * not hurdle reps at speed in spikes. Before the hurdle-reps
   * rule, so "Tempo Runs for Hurdlers" is tempo. */
  if(view === 'hurdles' && /tempo/i.test(text)) return result('tempo');
  if(view === 'hurdles' && /hurdle/i.test(text) &&
     !/drill|walkover|mobility/i.test(text)) return result('hurdles');
  if(/wicket/i.test(text)) return result('wickets');
  if(/javelin/i.test(text)) return result('javelin');
  if(view === 'sprints' || view === 'break'){
    var em = EFFORT_RE.exec(sets);
    var effort = 0;
    if(em){
      effort = parseInt(em[1], 10);
      if(em[2]) effort = Math.max(effort, parseInt(em[2], 10));
    }
    if(effort >= 90 || /endurance|as fast as possible/i.test(text)) return result('speed');
  }
  if(view === 'jumps' && !/pole vault/i.test(title) && /approach/i.test(text)) return result('jumps');

  /* 4b. bounds and plyo work (v3.62.0). After the complex rule and
   * the spikes rules, before the tab fallthrough — so the Hang
   * Clean + Depth Jump Complex stays complex and the Jumps-tab
   * bounds cards keep the drills kind they already had. */
  if(/bound|broad jump|pogo|depth jump|plyo/i.test(text)) return result('drills');

  /* v3.70.0: wall drives are a drill, not an easy run. Before the
   * tab fallthrough, so the Sprints tab does not answer them as
   * easy tempo running. */
  if(/wall drive/i.test(text)) return result('drills');

  /* 5. trainers, by tab. */
  if(view === 'throws') return result('throws');
  if(view === 'distance'){
    if(/hill/i.test(text)) return result('hills');
    if(/fartlek/i.test(text)) return result('fartlek');
    if(/tempo/i.test(text)) return result('tempo');
    if(/race pace|threshold/i.test(text)) return result('intervals');
    return result('easy');
  }
  if(view === 'sprints' || view === 'break'){
    if(/sled|hill/i.test(text)) return result('resisted');
    if(/skip|dribble/i.test(text)) return result('drills');
    return result('easy');
  }
  if(view === 'hurdles' || view === 'jumps') return result('drills');

  /* 6. any other workout: trainers. */
  return result('general');
}

/* ---------- writing the lines onto the cards ---------- */
function refresh(){
  if(typeof document === 'undefined' || !document.querySelectorAll) return;
  var cards = document.querySelectorAll('.workout-card');
  for(var i=0;i<cards.length;i++){
    var card = cards[i];
    /* Take any old Shoes line off first, so a refresh never
     * stacks a second line under the first. */
    var old = card.querySelector ? card.querySelector('.workout-shoes') : null;
    if(old){
      if(old.remove) old.remove();
      else if(old.parentNode && old.parentNode.removeChild) old.parentNode.removeChild(old);
    }
    var setsEl = card.querySelector ? card.querySelector('.workout-sets') : null;
    if(!setsEl) continue;
    var res = classifyFootwear(card);
    if(!res) continue;
    var line = document.createElement('p');
    line.className = 'workout-shoes';
    line.textContent = res.line;
    /* Straight after the sets line. This file loads after
     * targets.js, so the order on the card is sets, shoes,
     * then target. */
    if(setsEl.insertAdjacentElement) setsEl.insertAdjacentElement('afterend', line);
    else if(setsEl.parentNode && setsEl.parentNode.insertBefore)
      setsEl.parentNode.insertBefore(line, setsEl.nextSibling || null);
    else if(card.appendChild) card.appendChild(line);
  }
}

function init(){
  refresh();
  /* The shoes line never changes on its own, but re-run whenever
   * the active view changes, so a card added late still gets its
   * line — the same wiring targets.js uses. */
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
window.TrackFootwear = { refresh:refresh, classifyFootwear:classifyFootwear, lineFor:lineFor,
  _test:{ classifyFootwear:classifyFootwear, lineFor:lineFor, LINES:LINES,
    FLAT_LIFT_RE:FLAT_LIFT_RE, EFFORT_RE:EFFORT_RE } };
})();
