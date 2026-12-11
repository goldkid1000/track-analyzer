/* Track Analyzer — Day line and warmup section on every card (v3.59.0)
 *
 * Two additions, both worked out at run time from data already in
 * the app — nothing is hand-edited per card:
 *
 *  - Day line: every card gets one short line straight under its
 *    sets line, saying which day of the Weekly Plan the card is
 *    on: "Do this on Mondays." A card that is in no week of the
 *    plan gets "Not in the weekly plan — pick a day that fits."
 *    instead — a day is never invented. Lifts get the same line:
 *    they are plan days too (Tuesdays and Fridays). The days are
 *    read from window.TrackPlan.PLANS at run time, so the line
 *    always matches the Plan tab. A card that is also in the
 *    4-week break block (v3.62.0) lists its break week and day
 *    after the weekly line: "Break Week 2 — Wednesday." If the
 *    plan data is not there (for example in a test that loads
 *    this file on its own), the module does not crash — it simply
 *    writes no day line, and still writes the warmup section.
 *  - Warmup section: every card gets a "Warm up first:" section
 *    at the end, with 4–6 short steps matched to the kind of work
 *    on the card — sprint, lifting, easy run, hard run, throws,
 *    javelin, jumps, hurdles or drills. The kind comes from the
 *    same classifier alternatives.js uses (reused when it is
 *    loaded, with the same rules ported here as a fallback), so
 *    the same kind of work always gets the same warmup. Lift
 *    cards get the lifting warmup, and so do the four strength
 *    sessions on the Throws tab, because those are lifting
 *    sessions by kind. Every routine uses 30 seconds of high
 *    knees in place, 3 times, in the spot where a warm-up drill
 *    the user cannot do would normally go.
 *
 * This file only adds the day line and the warmup section. It
 * changes no numbers, times, sets, reps, rest, titles or video
 * content. It builds no timer and no input or button. Everything
 * stays on this device.
 */
(function(){
'use strict';

/* ---------- day names ---------- */
/* Plan days run Monday (index 0) to Sunday (index 6), the same
 * order plan.js uses. */
var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
var UNPLANNED_LINE = 'Not in the weekly plan — pick a day that fits.';

/* ---------- warmup routines ---------- */
/* Eleven routines, one per kind of work. Step text is plain and
 * short, one short sentence per step. The same kind always gets
 * the same routine. */
var ROUTINES = {
  home: [
    'Move easily for 5 minutes — walk around the room or march in place — to get warm.',
    'Swing each leg forward and back 10 times, then side to side 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Do the first move of the workout at half effort, 2 times.'
  ],
  sprint: [
    'Jog easily for 5 minutes to get warm.',
    'Swing each leg forward and back 10 times, then side to side 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Take 10 walking lunge steps on each leg.',
    'Run 3 x 60m build-ups: start slow and finish fast, with a walk back between each.',
    'Finish with 2 short runs at about half the speed of the session, with full rest between them.'
  ],
  power: [
    'Jog easily for 5 minutes to get warm.',
    'Swing each leg forward and back 10 times, then side to side 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Do 2 light sets of the first lift with an empty bar or a very light weight, 5 easy reps each.',
    'Add weight in small steps until you reach the weight on the card.',
    'Run 2 x 60m build-ups: start slow and finish fast, with a walk back between each.'
  ],
  lifting: [
    'Move easily for 5 minutes — a slow jog or an easy bike — to get warm.',
    'Swing each leg forward and back 10 times, then circle your arms 10 times each way.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Do 2 light sets of the first lift with an empty bar or a very light weight, 5 easy reps each.',
    'If the lift uses no weight, do 2 easy sets of the easiest version of the move instead.',
    'Add weight in small steps until you reach the weight on the card.'
  ],
  lightRun: [
    'Jog easily for 5 minutes to get warm.',
    'Swing each leg forward and back 10 times, then side to side 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Run 2 x 100m easy strides — build up speed smoothly, hold it for a few seconds, then slow down gently.'
  ],
  hardRun: [
    'Jog easily for 10 minutes to get warm.',
    'Swing each leg forward and back 10 times, then side to side 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Take 10 walking lunge steps on each leg.',
    'Run 4 x 100m strides, building up to the pace of the session, with a walk back between each.'
  ],
  throws: [
    'Jog easily for 5 minutes to get warm.',
    'Circle your arms 10 times each way, then swing each leg forward and back 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Take 6 easy throws at half effort.',
    'Take 4 more throws, building up to full effort.'
  ],
  javelin: [
    'Jog easily for 5 minutes to get warm.',
    'Circle your arms 10 times each way, then swing each leg forward and back 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Take 6 easy throws at half effort with a light ball.',
    'Take 4 throws from a short approach, building up to full speed.'
  ],
  jumps: [
    'Jog easily for 5 minutes to get warm.',
    'Swing each leg forward and back 10 times, then side to side 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Do 3 x 20m easy bounds — long, springy steps — at half effort.',
    'Take 3 jumps from a short approach, building up to full speed.'
  ],
  hurdles: [
    'Jog easily for 5 minutes to get warm.',
    'Swing each leg forward and back 10 times, then side to side 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Walk over 4 hurdles set low, one leg at a time, slow and tall.',
    'Run over 4 low hurdles 3 times, a little faster each time.'
  ],
  drills: [
    'Jog easily for 5 minutes to get warm.',
    'Swing each leg forward and back 10 times, then side to side 10 times.',
    'Do 30 seconds of high knees in place, 3 times.',
    'Do the first drill on the card at half effort, 2 times.'
  ]
};
/* Kind (from the classifier) -> routine. Eleven routines cover
 * the twenty kinds; no real card lands on 'general', but if one
 * ever did it gets the light-run warmup rather than nothing. */
var KIND_TO_ROUTINE = {
  home: 'home',
  blocks: 'sprint', accel: 'sprint', flying: 'sprint', speed: 'sprint', wickets: 'sprint',
  float: 'sprint', resisted: 'sprint',
  complex: 'power',
  flat: 'lifting', lift: 'lifting',
  easy: 'lightRun',
  tempo: 'hardRun', intervals: 'hardRun', fartlek: 'hardRun', hills: 'hardRun',
  throws: 'throws', javelin: 'javelin', jumps: 'jumps', hurdles: 'hurdles',
  drills: 'drills', general: 'lightRun'
};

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

/* ---------- the kind classifier ---------- */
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
/* classifyKindFallback: the same rules alternatives.js uses, in
 * the same order, used only when TrackAlternatives is not
 * loaded. The first rule that matches wins:
 *  1. lifts: a lift card whose title names a heavy barbell lift
 *     is flat; every other lift card is lift.
 *  1b. home workouts (v3.67.0): a title naming "home" is done at
 *     home, on the floor — it gets the home warmup. Before the
 *     complex rule, so a home plyo circuit is not answered as a
 *     strength session or a drill.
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
function classifyKindFallback(title, sets, text, view, liftCard){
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
/* classifyKind: reuse the alternatives classifier when it is
 * loaded (this file loads after alternatives.js), so the warmup
 * kind and the alternatives kind can never drift apart; fall
 * back to the same rules ported above when it is not. */
function classifyKind(title, sets, text, view, liftCard){
  var alt = (typeof window !== 'undefined' && window.TrackAlternatives) ? window.TrackAlternatives : null;
  if(alt && typeof alt.classifyKind === 'function') return alt.classifyKind(title, sets, text, view, liftCard);
  return classifyKindFallback(title, sets, text, view, liftCard);
}

/* ---------- the warmup for a kind ---------- */
/* warmupFor(kind) -> the step list for that kind (a copy, so a
 * caller cannot change the shared list). */
function warmupFor(kind){
  var name = KIND_TO_ROUTINE[kind] || 'lightRun';
  return ROUTINES[name].slice();
}

/* ---------- the classifier ---------- */
/* classifyWarmup(cardEl) -> { kind, routine, steps } or null for
 * a card that cannot be read at all (no card, no sets line) —
 * never for a real card. The kind is worked out from the title
 * and sets only (lowercased), the same text alternatives.js
 * classifies on. */
function classifyWarmup(cardEl){
  if(!cardEl || !cardEl.querySelector) return null;
  var setsEl = cardEl.querySelector('.workout-sets');
  if(!setsEl) return null;
  var titleEl = cardEl.querySelector('h3');
  var title = titleEl ? (titleEl.textContent || '') : '';
  var sets = setsEl.textContent || '';
  var titleL = lower(title), setsL = lower(sets);
  var text = titleL + ' ' + setsL;
  var view = viewOf(cardEl);
  var liftCard = isLiftCard(cardEl);
  var kind = classifyKind(titleL, setsL, text, view, liftCard);
  var routine = KIND_TO_ROUTINE[kind] || 'lightRun';
  return { kind:kind, routine:routine, steps:ROUTINES[routine].slice() };
}

/* ---------- the day line ---------- */
/* plans(): the Weekly Plan data, or null when it is not there.
 * The day line is the only part that needs it, and a missing
 * plan must never crash the module — see dayLineFor. */
function plans(){
  if(typeof window === 'undefined' || !window.TrackPlan) return null;
  return window.TrackPlan.PLANS || null;
}
/* daysForCard(cardId) -> the plan-day indexes (0 = Monday) the
 * card is on, in week order, or null when the plan data is not
 * there at all. A card id is unique per event and level, so it
 * appears at most once per week; the scan still checks every
 * week, so the lookup never depends on parsing the id. */
function daysForCard(cardId){
  var p = plans();
  if(!p) return null;
  var found = [];
  for(var e in p){
    if(!p.hasOwnProperty(e)) continue;
    var levels = p[e];
    if(!levels) continue;
    for(var l in levels){
      if(!levels.hasOwnProperty(l)) continue;
      var week = levels[l];
      if(!week) continue;
      for(var d=0; d<week.length && d<DAYS.length; d++){
        var day = week[d];
        if(!day || !day.refs) continue;
        for(var r=0; r<day.refs.length; r++){
          if(day.refs[r] && day.refs[r].cardId === cardId){ found.push(d); break; }
        }
      }
    }
  }
  found.sort(function(a, b){ return a - b; });
  var out = [];
  for(var i=0; i<found.length; i++){
    if(out.indexOf(found[i]) === -1) out.push(found[i]);
  }
  return out;
}
/* dayLineFor(cardId) -> the day line for a card, or null when
 * neither plan is there (render nothing for the day line in
 * that case — the warmup still renders). One day: "Do this on
 * Mondays." Two days: "Do this on Mondays and Fridays." Three
 * or more: "Do this on Mondays, Wednesdays and Fridays." — no
 * Oxford comma. Break days are listed after the weekly line,
 * one sentence each: "Break Week 2 — Wednesday." A card in
 * neither plan gets the unplanned line, never an invented day. */
function coachLineFor(cardId){
  if(typeof window === 'undefined' || !window.TrackPlan) return null;
  var c = window.TrackPlan.COACH_BREAK || null;
  return c && c[cardId] ? c[cardId] : null;
}
function dayLineFor(cardId){
  var coach = coachLineFor(cardId);
  if(coach) return coach;
  var days = daysForCard(cardId);
  var bdays = breakDaysForCard(cardId);
  if(days === null && bdays === null) return null;
  var parts = [];
  if(days && days.length){
    var names = [];
    for(var i=0; i<days.length; i++) names.push(DAYS[days[i]] + 's');
    if(names.length === 1) parts.push('Do this on ' + names[0] + '.');
    else if(names.length === 2) parts.push('Do this on ' + names[0] + ' and ' + names[1] + '.');
    else parts.push('Do this on ' + names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] + '.');
  }
  if(bdays){
    for(var j=0; j<bdays.length; j++){
      parts.push('Break Week ' + bdays[j].week + ' — ' + DAYS[bdays[j].day] + '.');
    }
  }
  if(parts.length === 0) return UNPLANNED_LINE;
  return parts.join(' ');
}
/* breakPlans() -> the break plan data, or null when it is not
 * there (for example in a test that loads this file on its own,
 * or in a build before the break block). */
/* breakDaysForCard(cardId) -> the [{week, day}] the card is on
 * in the break block, in week order, or null when the break
 * data is not there at all. A card appears at most once per
 * break week; a card that repeats across weeks (Goblet Squat)
 * lists every week it appears in. */
function breakPlans(){
  if(typeof window === 'undefined' || !window.TrackPlan) return null;
  return window.TrackPlan.BREAK_PLANS || null;
}
function breakDaysForCard(cardId){
  var b = breakPlans();
  if(!b) return null;
  var weeks = b.weeks || null;
  if(!weeks) return null;
  var found = [];
  for(var w in weeks){
    if(!weeks.hasOwnProperty(w)) continue;
    var week = weeks[w];
    if(!week) continue;
    var n = parseInt(w.replace(/[^0-9]/g, ''), 10);
    for(var d=0; d<week.length && d<DAYS.length; d++){
      var day = week[d];
      if(!day || !day.refs) continue;
      for(var r=0; r<day.refs.length; r++){
        if(day.refs[r] && day.refs[r].cardId === cardId){ found.push({week: n, day: d}); break; }
      }
    }
  }
  found.sort(function(a, b){ return (a.week - b.week) || (a.day - b.day); });
  return found;
}

/* ---------- writing the lines onto the cards ---------- */
function refresh(){
  if(typeof document === 'undefined' || !document.querySelectorAll) return;
  var cards = document.querySelectorAll('.workout-card');
  for(var i=0;i<cards.length;i++){
    var card = cards[i];
    /* Take any old day line and warmup section off first, so a
     * refresh never stacks a second one under the first. */
    var oldDay = card.querySelector ? card.querySelector('.workout-day') : null;
    if(oldDay){
      if(oldDay.remove) oldDay.remove();
      else if(oldDay.parentNode && oldDay.parentNode.removeChild) oldDay.parentNode.removeChild(oldDay);
    }
    var oldWarm = card.querySelector ? card.querySelector('.workout-warmup') : null;
    if(oldWarm){
      if(oldWarm.remove) oldWarm.remove();
      else if(oldWarm.parentNode && oldWarm.parentNode.removeChild) oldWarm.parentNode.removeChild(oldWarm);
    }
    var setsEl = card.querySelector ? card.querySelector('.workout-sets') : null;
    if(!setsEl) continue;
    /* The day line goes straight after the sets line, before
     * Shoes, Target and alternatives — the first thing to know
     * about a card is which day it is on. When the plan data is
     * not there, dayLineFor returns null and no line is written. */
    var line = dayLineFor(card.id || '');
    if(line){
      var dayEl = document.createElement('p');
      dayEl.className = 'workout-day';
      dayEl.textContent = line;
      if(setsEl.insertAdjacentElement) setsEl.insertAdjacentElement('afterend', dayEl);
      else if(setsEl.parentNode && setsEl.parentNode.insertBefore)
        setsEl.parentNode.insertBefore(dayEl, setsEl.nextSibling || null);
      else if(card.appendChild) card.appendChild(dayEl);
    }
    /* The warmup section goes last on the card: after the
     * alternatives section if there is one, else after the
     * Target line, else after the Shoes line, else after the
     * day line, else after the sets line — so the order on a
     * card is sets, day, shoes, target, alternatives, warmup.
     * The day line is in the chain because it is written just
     * above: anchoring on the sets line alone would put the
     * warmup between the sets and the day line. This file loads
     * after targets.js, footwear.js and alternatives.js, so
     * those lines are there when this runs. */
    var res = classifyWarmup(card);
    if(!res) continue;
    var section = document.createElement('div');
    section.className = 'workout-warmup';
    var head = document.createElement('p');
    head.className = 'workout-warmup-head';
    var headStrong = document.createElement('strong');
    headStrong.textContent = 'Warm up first:';
    head.appendChild(headStrong);
    section.appendChild(head);
    var ol = document.createElement('ol');
    ol.className = 'workout-warmup-steps';
    for(var s=0; s<res.steps.length; s++){
      var li = document.createElement('li');
      li.textContent = res.steps[s];
      ol.appendChild(li);
    }
    section.appendChild(ol);
    var anchor = card.querySelector('.workout-alts') ||
      card.querySelector('.workout-target') ||
      card.querySelector('.workout-shoes') ||
      card.querySelector('.workout-day') || setsEl;
    if(anchor.insertAdjacentElement) anchor.insertAdjacentElement('afterend', section);
    else if(anchor.parentNode && anchor.parentNode.insertBefore)
      anchor.parentNode.insertBefore(section, anchor.nextSibling || null);
    else if(card.appendChild) card.appendChild(section);
  }
}

function init(){
  refresh();
  /* The day line and warmup never change on their own, but
   * re-run whenever the active view changes, so a card added
   * late still gets its lines — the same wiring targets.js,
   * footwear.js and alternatives.js use. */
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
window.TrackWarmup = { refresh:refresh, classifyWarmup:classifyWarmup,
  dayLineFor:dayLineFor, daysForCard:daysForCard, breakDaysForCard:breakDaysForCard, coachLineFor:coachLineFor, warmupFor:warmupFor,
  _test:{ classifyWarmup:classifyWarmup, dayLineFor:dayLineFor,
    daysForCard:daysForCard, breakDaysForCard:breakDaysForCard, coachLineFor:coachLineFor, warmupFor:warmupFor, classifyKind:classifyKind,
    classifyKindFallback:classifyKindFallback, ROUTINES:ROUTINES,
    KIND_TO_ROUTINE:KIND_TO_ROUTINE, UNPLANNED_LINE:UNPLANNED_LINE, DAYS:DAYS } };
})();
