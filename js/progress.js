/* Track Analyzer — Progress tab (v3.55.0, progress bar v3.64.0)
 *
 * Plate calculator, lift log, and your best lifts. Plain language
 * throughout, and everything stays on this device.
 *
 * Progress bar (v3.64.0): one bar per lift, in "How this lift is
 * going" and in "All your bests". The bar fills to the latest logged
 * weight against the lift's best — best is the heaviest weight ever
 * logged for that lift (statsFor already defines it that way, so no
 * new definition and no invented number). Latest == best is a full
 * bar. A lift with nothing logged shows an empty bar that says so.
 * The bar is re-rendered by render(), which already runs after every
 * log, so it fills in as soon as a set is saved — no reload needed.
 * The fill slides with a short transition, except for users with
 * reduced motion turned on, where it fills instantly (see css).
 * Sets and reps calculator (v3.67.0): pick a lift, type the
 * weight on the bar, and the calculator works out the weight as
 * a percent of that lift's best and the sets and reps to do,
 * from Prilepin's chart (see PRILEPIN below). The best is the
 * heaviest weight logged for that lift, or a best typed in by
 * hand. A lift with no best anywhere says so honestly and
 * prescribes nothing. It updates when a set is logged — render()
 * already runs after every log, so no reload is needed.
 *
 *
 * Plate maths: the bar is 45 lb. Plates per side are picked
 * largest-first from 45 / 35 / 25 / 20 / 10 / 5 / 2.5 lb. The 20 lb
 * plate is in the set because that is what the user's gym has — the
 * user only ever puts 10s or 20s on the bar (65 lb = bar + 10s each
 * side, 85 lb = bar + 20s each side). A total you can load exactly
 * is one the bar plus two equal sides can make; with 2.5 lb as the
 * smallest plate, loadable totals are 45 lb, then every 5 lb above
 * that (50, 55, 60 ...). A total in between is rounded to the
 * nearest loadable total and the result says so plainly.
 *
 * Lift log: localStorage key trackAnalyzer.lifts.v1, nothing uploads.
 * Stored shape: { version: 1, entries: [ { lift, weight, sets, reps,
 * date } ] } — date is YYYY-MM-DD, sets/reps are null when not given.
 * Lift names are the real card titles from index.html: 440 lift-card
 * instances share 69 distinct titles (27 from v3.50.0 plus 42 coach
 * lifts added in v3.60.0; titles repeat across events and levels,
 * so the picker lists the 69 real names).
 */
(function(){
'use strict';
var LS = 'trackAnalyzer.lifts.v1';
var BAR_LBS = 45;
var PLATES = [45, 35, 25, 20, 10, 5, 2.5];
/* The 74 distinct lift-card titles in index.html, alphabetical.
 * Copied exactly from the cards — never invented. */
var LIFTS = [
  'Back Squat',
  'Barbell Bench Press',
  'Barbell Bent-Over Row',
  'Barbell Romanian Deadlift (RDL)',
  'Box Step-Up and Countermovement Jump',
  'Bulgarian Split Squat — bodyweight',
  'Bulgarian Split Squat — loaded',
  'Cable Woodchop',
  'Calf Raise and Box Step Circuit',
  'Cardinal Hop',
  'Copenhagen Plank',
  'Crab Hip and RKC Plank Circuit',
  'Crab, Pike and Plank Circuit',
  'Deadlift',
  'Double-Arm or Single-Arm Hang',
  'Double-Leg Eagles',
  'Double-Leg Eagles and Prone Pike Circuit',
  'Dumbbell Bench Press',
  'Dumbbell Romanian Deadlift (RDL)',
  'Dumbbell Row',
  'Dumbbell Single-Leg Glute Bridge',
  'Eagles',
  'Farmers Carry',
  'Front Squat',
  'Front-Foot-Elevated Dumbbell Split Squat',
  'Goblet Squat',
  'Hang Clean',
  'Hang Clean — learn the move first',
  'Hang High Pull or Hang Clean',
  'Hip Thrust — glute bridge first, then barbell',
  'Inverted Row',
  'Kettlebell Swing',
  'Kickstand Romanian Deadlift',
  'Kneeling Medicine Ball Twist',
  'Kneeling Overhead Side Bend Circuit',
  'Kneeling Side Bend Circuit',
  'Landmine Push Jerk',
  'Landmine Squat',
  'Lateral Lunge — loaded',
  'Lunge Hold and Medicine Ball Chop Circuit',
  'Medicine Ball Chest Pass',
  'Medicine Ball Overhead Side Bend',
  'Medicine Ball Rotational Throw (against a wall)',
  'Medicine Ball Upper Twist and Lateral Squat Circuit',
  'Nordic Hamstring Curl — assisted',
  'Pallof Press',
  'Power Clean',
  'Power Clean Pull',
  'Pull-Up',
  'Push Press',
  'Push-up Centerfolds',
  'Push-up Retraction',
  'Romanian Deadlift',
  'Romanian Deadlift to High Pull',
  'Seated Hip Flexor Raise — bodyweight, band to progress',
  'Side Plank and Table Lift Circuit',
  'Side Plank with Hip Abduction',
  'Single-Arm Dumbbell Press',
  'Single-Leg Calf Raise',
  'Single-Leg Neutral Row (TRX)',
  'Single-Leg Romanian Deadlift',
  'Single-Leg Romanian Deadlift (RDL) — bodyweight first',
  'Single-Leg Romanian Deadlift (RDL) — loaded',
  'Snatch Stick Overhead Squat',
  'Split Squat',
  'Squat Jump',
  'Standing Hip Flexion',
  'Standing Press',
  'TRX Single-Leg Squat',
  'Top/Down Dumbbell Bench',
  'Trap-Bar Deadlift',
  'Two-Hand Pull-up Hold',
  'Vertical Jump',
  'Weighted Push-up'
];

function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function localDateStr(d){
  d = d || new Date();
  var m = d.getMonth() + 1, day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

/* ---------- plate calculator (pure — no DOM needed) ---------- */
function greedyPlates(perSide){
  var rem = Math.round(perSide * 2) / 2, out = [], i, p;
  for(i = 0; i < PLATES.length; i++){
    p = PLATES[i];
    while(rem >= p - 1e-9){ out.push(p); rem = Math.round((rem - p) * 2) / 2; }
  }
  return out;
}
/* platesFor(totalLbs): plates to load on EACH side for that total.
 * Returns { requested, plates, total, exact, note }. When the total
 * cannot be loaded exactly, total is the nearest loadable total
 * (ties round up to the heavier loadable total) and note says so. */
function platesFor(totalLbs){
  var req = parseFloat(totalLbs);
  if(!isFinite(req) || req <= 0) return null;
  var rounded = Math.round(req * 100) / 100;
  var k = Math.round((rounded - BAR_LBS) / 5);
  if(k < 0) k = 0;
  var achievable = BAR_LBS + 5 * k;
  var exact = Math.abs(achievable - rounded) < 1e-9;
  return {
    requested: rounded,
    plates: greedyPlates((achievable - BAR_LBS) / 2),
    total: achievable,
    exact: exact,
    note: exact ? '' : rounded + ' lb cannot be loaded exactly with these plates. The closest weight you can load is ' + achievable + ' lb.'
  };
}
/* totalFor(platesPerSide): the reverse — total bar weight for the
 * plates on one side. The same plates go on the other side too. */
function totalFor(platesPerSide){
  if(!platesPerSide || !platesPerSide.length) return BAR_LBS;
  var sum = 0, i, p;
  for(i = 0; i < platesPerSide.length; i++){
    p = parseFloat(platesPerSide[i]);
    if(isFinite(p) && p > 0) sum += p;
  }
  return BAR_LBS + 2 * sum;
}
/* formatPlates([45, 10]) -> "1 × 45 lb + 1 × 10 lb per side". */
function formatPlates(plates){
  if(!plates || !plates.length) return 'No plates — just the 45 lb bar.';
  var counts = {}, i, p, parts = [];
  for(i = 0; i < plates.length; i++){ p = plates[i]; counts[p] = (counts[p] || 0) + 1; }
  for(i = 0; i < PLATES.length; i++){
    p = PLATES[i];
    if(counts[p]) parts.push(counts[p] + ' × ' + p + ' lb');
  }
  return parts.join(' + ') + ' per side';
}
function plateInputId(p){ return 'prgPlate' + String(p).replace('.', 'p'); }

/* ---------- lift log (localStorage only) ---------- */
function loadLog(){
  try{
    var v = localStorage.getItem(LS);
    if(!v) return { version: 1, entries: [] };
    var d = JSON.parse(v);
    if(!d || !d.entries || Object.prototype.toString.call(d.entries) !== '[object Array]') return { version: 1, entries: [] };
    return d;
  }catch(e){ return { version: 1, entries: [] }; }
}
function saveLog(log){
  try{ localStorage.setItem(LS, JSON.stringify(log)); }catch(e){}
}
function isKnownLift(name){ return LIFTS.indexOf(name) !== -1; }
function parseSetsReps(v){
  if(v === null || v === undefined || String(v).trim() === '') return null;
  var n = parseInt(v, 10);
  return (isFinite(n) && n > 0) ? n : null;
}
/* logLift(liftName, weightLbs, sets, reps, date): one date-stamped
 * entry. Weight is required; sets/reps optional; date defaults to
 * today. Returns the entry, or null when the lift or weight is bad. */
function logLift(liftName, weightLbs, sets, reps, date){
  if(!isKnownLift(liftName)) return null;
  var w = parseFloat(weightLbs);
  if(!isFinite(w) || w <= 0) return null;
  var d = (date && /^\d{4}-\d{2}-\d{2}/.test(String(date))) ? String(date).slice(0, 10) : localDateStr();
  var entry = { lift: liftName, weight: Math.round(w * 100) / 100,
    sets: parseSetsReps(sets), reps: parseSetsReps(reps), date: d };
  var log = loadLog();
  log.entries.push(entry);
  saveLog(log);
  return entry;
}
/* entriesFor(lift): that lift's sessions, newest first. */
function entriesFor(lift){
  var list = loadLog().entries.filter(function(e){ return e.lift === lift; });
  list.sort(function(a, b){
    if(a.date !== b.date) return a.date < b.date ? 1 : -1;
    return 0;
  });
  return list;
}
/* statsFor(lift): first vs latest vs best (heaviest) and the change
 * since the first session. Returns null when the lift has no entries. */
function statsFor(lift){
  var list = entriesFor(lift).slice().reverse(); /* oldest first */
  if(!list.length) return null;
  var first = list[0], latest = list[list.length - 1], best = list[0], i;
  for(i = 1; i < list.length; i++) if(list[i].weight > best.weight) best = list[i];
  return { lift: lift, count: list.length,
    first: first.weight, firstDate: first.date,
    latest: latest.weight, latestDate: latest.date,
    best: best.weight, bestDate: best.date,
    change: Math.round((latest.weight - first.weight) * 100) / 100 };
}
/* allBests(): every logged lift with its best, by lift name. */
function allBests(){
  var out = [], i;
  for(i = 0; i < LIFTS.length; i++){
    var s = statsFor(LIFTS[i]);
    if(s) out.push(s);
  }
  return out;
}

/* ---------- progress bar: latest vs best (pure — no DOM needed) ---------- */
/* barPct(latest, best): how full the bar is, 0–100, whole number.
 * Latest == best is a full bar; anything over best caps at 100.
 * Returns null when there is no best yet (nothing logged) — the
 * caller shows the honest empty bar instead of a number. */
function barPct(latest, best){
  var l = parseFloat(latest), b = parseFloat(best);
  if(!isFinite(l) || !isFinite(b) || b <= 0 || l < 0) return null;
  var p = Math.round(l / b * 100);
  if(p > 100) p = 100;
  if(p < 0) p = 0;
  return p;
}
/* barHtml(stats): the bar for one lift's stats (a statsFor result).
 * Shows the latest and best weights in plain words next to the bar.
 * stats null — or a lift with no best — is an empty bar with the
 * honest wording, never a fake number and never a full bar. */
function barHtml(stats){
  if(!stats || !isFinite(stats.latest) || !isFinite(stats.best) || stats.best <= 0){
    return '<div class="prg-bar">' +
      '<div class="prg-bar-track"><div class="prg-bar-fill" style="width:0%"></div></div>' +
      '<p class="prg-bar-label">No lift logged yet — log one to see your bar.</p>' +
      '</div>';
  }
  var pct = barPct(stats.latest, stats.best);
  return '<div class="prg-bar" role="img" aria-label="Latest ' + stats.latest + ' lb out of a best of ' + stats.best + ' lb">' +
    '<div class="prg-bar-track"><div class="prg-bar-fill" style="width:' + pct + '%"></div></div>' +
    '<p class="prg-bar-label">Latest: ' + stats.latest + ' lb. Best: ' + stats.best + ' lb.</p>' +
    '</div>';
}

/* ---------- sets and reps calculator: Prilepin's chart (pure — no DOM needed) ---------- */
/* Prilepin's chart (v3.67.0): A. S. Prilepin, Soviet
 * weightlifting coach, built from the training logs of elite
 * Olympic lifters in the 1970s (original publication
 * Tyazhelaya Atletika 1974); reproduced by exrx.net, T-Nation
 * (Hristov 2004), LiftGauge and FitnessVolt. It gives reps per
 * set and total reps for a weight as a percent of your best
 * (your one-rep max — the most you can lift once). The chart
 * has no row for 65–70%; the Hristov / T-Nation variant covers
 * "70% and below" as one band, so the under-70% band below is
 * that variant — every percent is covered. The 90%+ optimal
 * total is 7 in most reproductions; one T-Nation table gives 4
 * — 7 is used here. The chart was built for Olympic lifts
 * (snatch, clean and jerk); coaches use it as a guide for
 * squats, bench press and deadlifts too. It is a starting
 * point, not a rule, and it counts only the heavy sets, not
 * warm-ups. The app's "best" is the heaviest weight logged for
 * that lift, used as a stand-in for a one-rep max. */
var PRILEPIN = [
  { max: 70, repsMin: 3, repsMax: 6, optimal: 24, rangeMin: 18, rangeMax: 30 },
  { max: 80, repsMin: 3, repsMax: 6, optimal: 18, rangeMin: 12, rangeMax: 24 },
  { max: 90, repsMin: 2, repsMax: 4, optimal: 15, rangeMin: 10, rangeMax: 20 },
  { max: Infinity, repsMin: 1, repsMax: 2, optimal: 7, rangeMin: 4, rangeMax: 10 }
];
/* prilepinBand(pct): the band a percent of best falls in. */
function prilepinBand(pct){
  var p = parseFloat(pct);
  if(!isFinite(p)) return null;
  var i;
  for(i = 0; i < PRILEPIN.length; i++){
    if(p < PRILEPIN[i].max) return PRILEPIN[i];
  }
  return PRILEPIN[PRILEPIN.length - 1];
}
/* prilepinSetsReps(pct): the sets and reps for a percent of
 * best. Reps per set is the middle of the band's rep range
 * (rounded down); sets is the band's optimal total divided by
 * those reps (rounded) — so the total always lands inside the
 * band's published range: under 70% 6x4=24, 70–80% 5x4=20,
 * 80–90% 5x3=15, 90%+ 7x1=7. Returns null for a bad percent. */
function prilepinSetsReps(pct){
  var b = prilepinBand(pct);
  if(!b) return null;
  var reps = Math.floor((b.repsMin + b.repsMax) / 2);
  var sets = Math.round(b.optimal / reps);
  return { band: b, reps: reps, sets: sets, total: sets * reps };
}
/* calcSetsReps(lift, weightLbs, manualBest): the calculator's
 * answer for one lift and one weight on the bar. The best is the
 * typed best when one is given (a number above 0), otherwise
 * the heaviest weight logged for that lift. Returns
 * { ok:true, lift, weight, best, bestSource:'typed'|'logged',
 *   pct, sets, reps, total, band } or
 * { ok:false, reason:'no-weight'|'no-best', lift, weight, best }.
 * A lift with no best anywhere — nothing logged, nothing typed
 * — is an honest no-best, never an invented best or
 * prescription. */
function calcSetsReps(lift, weightLbs, manualBest){
  var w = parseFloat(weightLbs);
  var out = { ok: false, lift: lift, weight: isFinite(w) ? w : null, best: null };
  if(!isFinite(w) || w <= 0){ out.reason = 'no-weight'; return out; }
  var mb = parseFloat(manualBest);
  var best = null, source = null;
  if(isFinite(mb) && mb > 0){ best = mb; source = 'typed'; }
  else {
    var s = statsFor(lift);
    if(s){ best = s.best; source = 'logged'; }
  }
  if(best === null){ out.reason = 'no-best'; return out; }
  var pct = Math.round(w / best * 100);
  var sr = prilepinSetsReps(pct);
  if(!sr){ out.reason = 'no-weight'; return out; }
  out.ok = true;
  out.best = best;
  out.bestSource = source;
  out.pct = pct;
  out.sets = sr.sets;
  out.reps = sr.reps;
  out.total = sr.total;
  out.band = sr.band;
  return out;
}
/* setsRepsText(r): the plain-words answer line for a
 * calcSetsReps result. */
function setsRepsText(r){
  if(!r) return 'Pick a lift and type a weight to see your sets and reps.';
  if(r.reason === 'no-weight') return 'Type a weight above 0 lb to see your sets and reps.';
  if(r.reason === 'no-best') return 'No best logged for this lift yet — log a best for this lift first, or type your best in the box above.';
  var over = r.pct > 100 ? ' That is heavier than your best.' : '';
  return r.weight + ' lb is ' + r.pct + '% of your best (' + r.best + ' lb, ' +
    (r.bestSource === 'typed' ? 'typed in' : 'logged') + '). Do ' + r.sets + ' sets of ' + r.reps + ' rep' +
    (r.reps === 1 ? '' : 's') + '. At this weight the chart says ' + r.band.repsMin + '–' + r.band.repsMax +
    ' reps per set and about ' + r.band.optimal + ' reps in total.' + over;
}

/* ---------- form history: Form Score over time (v3.68.0) ---------- */
/* Reads the form-history record the Analyzer writes
 * (trackAnalyzer.formHistory.v1): one entry per analysis — date,
 * activity, Form Score, median lean, median knee, stride rate.
 * On-device only; numbers only, no video. The retest-line wording
 * is the same as the Analyzer's (ai-analyzer.js formRetestLine) —
 * both wordings are pinned by tests, so drift fails loudly. */
var LS_FORM = 'trackAnalyzer.formHistory.v1';
var FORM_ACT_LABEL = { sprint: 'Sprint rep', 'block-start': 'Block start', 'wicket-run': 'Wicket run',
  askip: 'A skip', drill: 'Drill', moving: 'Moving', set: 'Set position' };
function loadFormHistory(){
  try{
    var raw = localStorage.getItem(LS_FORM);
    var arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  }catch(e){ return []; }
}
function formDateStr(t){
  try{ return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }); }catch(e){ return ''; }
}
function formRetestLine(entry, prev){
  if(!entry || typeof entry.score !== 'number') return '';
  var act = FORM_ACT_LABEL[entry.activity] || entry.activity || 'run';
  if(!prev || typeof prev.score !== 'number')
    return 'First score — film again after your next session to see the change.';
  var d = entry.score - prev.score;
  var base = 'Form Score ' + entry.score + ' — ';
  if(d > 0) return base + 'up ' + d + ' since your last ' + act + ' on ' + formDateStr(prev.t) + '.';
  if(d < 0) return base + 'down ' + Math.abs(d) + ' since your last ' + act + ' on ' + formDateStr(prev.t) + '.';
  return base + 'same as your last ' + act + ' on ' + formDateStr(prev.t) + '.';
}
function formHistoryHtml(entries){
  entries = entries || [];
  if(!entries.length)
    return '<p class="ai-note">No Form Scores yet — film a rep in the AI Analyzer and your score will show up here.</p>';
  var latest = entries[0], prev = entries[1] || null;
  var h = '<p>' + esc(formRetestLine(latest, prev)) + '</p><ul class="prg-list">';
  var i, e;
  for(i = 0; i < entries.length; i++){
    e = entries[i];
    h += '<li><b>Form Score ' + e.score + '</b> · ' + esc(formDateStr(e.t)) + ' · ' + esc(FORM_ACT_LABEL[e.activity] || e.activity || 'run');
    if(typeof e.lean === 'number') h += ' · lean ~' + e.lean + '°';
    if(typeof e.knee === 'number') h += ' · knee ~' + e.knee + '°';
    if(typeof e.rate === 'number') h += ' · stride rate ~' + e.rate.toFixed(1) + ' steps/s';
    h += '</li>';
  }
  return h + '</ul>';
}
function renderFormHistory(){
  var el = $('prgFormHistory');
  if(el) el.innerHTML = formHistoryHtml(loadFormHistory());
}

/* ---------- lift cards: "Your best" on each card ---------- */
function annotateLiftCards(){
  var cards = document.querySelectorAll ? document.querySelectorAll('article.workout-card.lift-card') : [];
  var i, card, head, name, stats, line, p;
  for(i = 0; i < cards.length; i++){
    card = cards[i];
    head = card.querySelector ? card.querySelector('h3') : null;
    if(!head) continue;
    name = (head.textContent || '').trim();
    if(!isKnownLift(name)) continue;
    stats = statsFor(name);
    if(stats){
      var calc = platesFor(stats.best);
      line = 'Your best: ' + stats.best + ' lb' + (calc ? ' (' + formatPlates(calc.plates) + ')' : '') + '.';
    } else {
      line = 'Log your first set in Progress to see your best here.';
    }
    p = card.querySelector ? card.querySelector('.prg-best') : null;
    if(!p){
      p = document.createElement('p');
      p.className = 'prg-best';
      card.appendChild(p);
    }
    p.textContent = line;
  }
}

/* ---------- Progress view UI ---------- */
function plateInputs(){
  var out = [], i;
  for(i = 0; i < PLATES.length; i++){
    var el = $(plateInputId(PLATES[i]));
    if(!el) continue;
    var n = parseInt(el.value, 10);
    var c = (isFinite(n) && n > 0) ? n : 0;
    var j;
    for(j = 0; j < c; j++) out.push(PLATES[i]);
  }
  return out;
}
function updateCalculator(){
  var totalEl = $('prgTotal'), outEl = $('prgCalcOut');
  if(totalEl && outEl){
    var r = platesFor(totalEl.value);
    if(!r){ outEl.textContent = 'Type a total weight above 0 lb to see the plates.'; }
    else if(r.exact){ outEl.textContent = r.total + ' lb: ' + formatPlates(r.plates); }
    else { outEl.textContent = r.note + ' Load ' + formatPlates(r.plates) + ' for ' + r.total + ' lb.'; }
  }
  var revEl = $('prgReverseOut');
  if(revEl){
    var plates = plateInputs();
    revEl.textContent = plates.length
      ? totalFor(plates) + ' lb in total — ' + formatPlates(plates) + '.'
      : '45 lb in total — just the bar, no plates yet.';
  }
}
/* updateSetsReps(): the sets/reps calculator output line. Reads
 * the lift picker, the weight on the bar and the typed best;
 * called from render() so it updates the moment a set is logged,
 * with no reload. */
function updateSetsReps(){
  var outEl = $('prgCalcOut');
  if(!outEl) return;
  var sel = $('prgCalcLift');
  var wEl = $('prgCalcWeight'), bEl = $('prgCalcBest');
  var lift = sel ? sel.value : LIFTS[0];
  var r = calcSetsReps(lift, wEl ? wEl.value : '', bEl ? bEl.value : '');
  outEl.textContent = setsRepsText(r);
}
function statsHtml(stats){
  if(!stats) return barHtml(null) + '<p class="ai-note">No sessions logged for this lift yet. Log your first set above.</p>';
  var sign = stats.change > 0 ? '+' : '';
  return '<div class="prg-kpis">' +
    '<div class="prg-kpi"><span>First</span><b>' + stats.first + ' lb</b><small>' + esc(stats.firstDate) + '</small></div>' +
    '<div class="prg-kpi"><span>Latest</span><b>' + stats.latest + ' lb</b><small>' + esc(stats.latestDate) + '</small></div>' +
    '<div class="prg-kpi"><span>Best</span><b>' + stats.best + ' lb</b><small>' + esc(stats.bestDate) + '</small></div>' +
    '<div class="prg-kpi"><span>Change since first</span><b>' + sign + stats.change + ' lb</b><small>' + stats.count + (stats.count === 1 ? ' session' : ' sessions') + '</small></div>' +
    '</div>' + barHtml(stats);
}
function render(){
  var sel = $('prgLift');
  if(sel){
    var opts = sel.querySelectorAll ? sel.querySelectorAll('option') : [];
    if(!opts.length){
      var i, o;
      for(i = 0; i < LIFTS.length; i++){
        o = document.createElement('option');
        o.value = LIFTS[i];
        o.textContent = LIFTS[i];
        sel.appendChild(o);
      }
    }
  }
  /* The sets/reps calculator has its own lift picker, with the
   * same 69 lifts. */
  var csel = $('prgCalcLift');
  if(csel){
    var copts = csel.querySelectorAll ? csel.querySelectorAll('option') : [];
    if(!copts.length){
      var ci, co;
      for(ci = 0; ci < LIFTS.length; ci++){
        co = document.createElement('option');
        co.value = LIFTS[ci];
        co.textContent = LIFTS[ci];
        csel.appendChild(co);
      }
    }
  }
  var dateEl = $('prgDate');
  if(dateEl && !dateEl.value) dateEl.value = localDateStr();
  updateCalculator();
  updateSetsReps();
  renderFormHistory(); /* v3.68.0: Form Score over time */
  var lift = sel ? sel.value : LIFTS[0];
  var statsEl = $('prgStats');
  if(statsEl) statsEl.innerHTML = statsHtml(statsFor(lift));
  var histEl = $('prgHistory');
  if(histEl){
    var hist = entriesFor(lift), h = '';
    if(!hist.length){ h = '<li class="ai-note">No sessions yet for this lift.</li>'; }
    else {
      var j, e;
      for(j = 0; j < hist.length; j++){
        e = hist[j];
        h += '<li><b>' + e.weight + ' lb</b> · ' + esc(e.date) +
          (e.sets ? ' · ' + e.sets + ' sets' : '') + (e.reps ? ' × ' + e.reps + ' reps' : '') + '</li>';
      }
    }
    histEl.innerHTML = h;
  }
  var allEl = $('prgAllBests');
  if(allEl){
    var bests = allBests(), b = '';
    if(!bests.length){ b = '<li class="ai-note">Nothing logged yet — your bests will show up here.</li>'; }
    else {
      var k, s, calc;
      for(k = 0; k < bests.length; k++){
        s = bests[k];
        calc = platesFor(s.best);
        b += '<li><b>' + esc(s.lift) + '</b> — best ' + s.best + ' lb' +
          (calc ? ' (' + esc(formatPlates(calc.plates)) + ')' : '') +
          ' · ' + s.count + (s.count === 1 ? ' session' : ' sessions') +
          barHtml(s) + '</li>';
      }
    }
    allEl.innerHTML = b;
  }
  annotateLiftCards();
}
function bind(){
  var totalEl = $('prgTotal');
  if(totalEl) totalEl.addEventListener('input', updateCalculator);
  var i;
  for(i = 0; i < PLATES.length; i++){
    var el = $(plateInputId(PLATES[i]));
    if(el) el.addEventListener('input', updateCalculator);
  }
  var sel = $('prgLift');
  if(sel) sel.addEventListener('change', render);
  /* The sets/reps calculator answers as you type — no button,
   * no reload — and render() re-runs it after every log. */
  var csel = $('prgCalcLift');
  if(csel) csel.addEventListener('change', updateSetsReps);
  var cw = $('prgCalcWeight');
  if(cw) cw.addEventListener('input', updateSetsReps);
  var cb = $('prgCalcBest');
  if(cb) cb.addEventListener('input', updateSetsReps);
  var form = $('prgForm');
  if(form) form.addEventListener('submit', function(ev){
    if(ev && ev.preventDefault) ev.preventDefault();
    var msg = $('prgMsg');
    var entry = logLift(sel ? sel.value : '', $('prgWeight') ? $('prgWeight').value : '',
      $('prgSets') ? $('prgSets').value : '', $('prgReps') ? $('prgReps').value : '',
      $('prgDate') ? $('prgDate').value : '');
    if(!entry){
      if(msg) msg.textContent = 'Could not save — pick a lift and type a weight above 0 lb.';
      return;
    }
    if(msg) msg.textContent = 'Saved: ' + entry.lift + ', ' + entry.weight + ' lb on ' + entry.date + '.';
    var w = $('prgWeight'); if(w) w.value = '';
    render();
  });
  render();
}

window.TrackProgress = {
  BAR_LBS: BAR_LBS, PLATES: PLATES, LIFTS: LIFTS, LS_KEY: LS,
  platesFor: platesFor, totalFor: totalFor, formatPlates: formatPlates,
  PRILEPIN: PRILEPIN, prilepinBand: prilepinBand, prilepinSetsReps: prilepinSetsReps,
  calcSetsReps: calcSetsReps, setsRepsText: setsRepsText, updateSetsReps: updateSetsReps,
  logLift: logLift, entriesFor: entriesFor, statsFor: statsFor, allBests: allBests,
  barPct: barPct, barHtml: barHtml,
  /* v3.68.0: Form Score over time */
  loadFormHistory: loadFormHistory, formHistoryHtml: formHistoryHtml,
  formRetestLine: formRetestLine, renderFormHistory: renderFormHistory,
  annotateLiftCards: annotateLiftCards, render: render,
  _test: { clear: function(){ try{ localStorage.removeItem(LS); }catch(e){} },
    prilepinBand: prilepinBand, prilepinSetsReps: prilepinSetsReps,
    calcSetsReps: calcSetsReps, setsRepsText: setsRepsText, PRILEPIN: PRILEPIN,
    /* v3.68.0 */ loadFormHistory: loadFormHistory, formHistoryHtml: formHistoryHtml,
    formRetestLine: formRetestLine, clearFormHistory: function(){ try{ localStorage.removeItem(LS_FORM); }catch(e){} } }
};
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
else bind();
})();
