/* Track Analyzer — Target times and paces on workout cards (v3.56.0)
 *
 * Every timed workout card gets a "Target" line under its sets line.
 * A timed card is one whose sets line names a distance and a pace
 * to run it at. Four kinds, all worked out at run time from the
 * sets text — no card is hand-edited:
 *
 *  - effort: "3 x 200m at 90% effort". Target = your best for that
 *    distance / effort. "Effort" is how hard to run, as a percent
 *    of your best. A lower percent means an easier, slower rep.
 *  - race pace: "6 x 400m at 5K race pace", "2 x 300m over hurdles
 *    at race pace", "600m at 800m pace". Target = the pace of the
 *    race named, times the rep distance. So a 5K best of 20:00
 *    gives a 400 m rep target of 1:36.00 (24.00 s per 100 m).
 *  - tempo: "20 minutes at tempo pace (about 20 seconds per mile
 *    slower than your 5K race pace)". The pace comes from the
 *    card's own words: 5K pace plus 20 seconds per mile.
 *  - race-pace reference: a distance rep with no pace named, for
 *    example "3 x 300m, then 2 x 150m" or "6 x 1000m at threshold
 *    pace". Threshold pace cannot be worked out from a race best
 *    without guessing a number, so the card shows your race pace
 *    for that distance instead, plainly labelled, with the note
 *    that reps run slower than race pace. It is a pace to check
 *    against, not the rep target.
 *
 * Every line also shows a pace in seconds per 100 m, worked out
 * from the target time, so the athlete can check it on their own
 * stopwatch. For example: "Target: 24.44 s per rep at 90% effort
 * · Pace: 12.22 s per 100m".
 *
 * Bests come from the Times tab — the same log, key
 * trackAnalyzer.times.v1, no second log. Wind-aided marks never
 * count as a best, and hand times are converted to FAT first: the
 * same rules the Times tab uses. If you have no best for that
 * distance, the card says so plainly and tells you to log one in
 * Times. Nothing is guessed and no time is ever made up.
 *
 * Two real bests are filled in the first time the app runs, but
 * only if your Times log is empty for that distance: 60 m, 7.60 s
 * (Dec 6 meet) and 300 m, 37.47 s (your PR). No other distance is
 * filled in. There is no 100 m or 200 m best on record, and the
 * Dec 8 estimates (about 24.5 s for 200 m, about 11.6 s for 100 m)
 * were worked out from the 300 m PR and a goal, so they are never
 * used as bests here.
 *
 * Cards with no timed running get no line: drills (A-skips,
 * wickets, hurdle drills), jumps, throws and lifts. A distance
 * that is not a race distance (20 m block starts, 30 m flys,
 * 110 m, 450 m) has no Times event, so there is no best to work
 * from — those cards stay plain too. An effort % on such a
 * distance (v3.62.0: the break 30 m reps) parses to no target
 * at all, rather than a prompt for a best that cannot be
 * logged. The Break tab (v3.62.0) is treated like the Sprints
 * tab for the bare-distance rule, so the break test card shows
 * its 60 m race pace.
 *
 * The user has their own stopwatch. This file builds no timer and
 * no input or button — it only shows the target time and the pace
 * to aim for. Everything stays on this device, in localStorage.
 */
(function(){
'use strict';
var LS = 'trackAnalyzer.times.v1';
var MILE_M = 1609.34;

/* The two seeded bests. The 300 m PR date is not on record (the
 * Dec 6 meet 300 m was 38.11 s, so the 37.47 s PR came from an
 * earlier race). Times needs a date to sort and show a result, so
 * the seed uses 2026-12-06 as a placeholder — only the year
 * matters for season bests. The athlete can delete this entry in
 * Times and log the real race once the date is known. */
var SEEDS = [
  { id:'seed-60', event:'60', mark:7.60, timing:'fat', wind:null, indoor:true,
    date:'2026-12-06', meet:'Dec 6 meet', origin:'Dec 6 meet', seeded:true },
  { id:'seed-300', event:'300', mark:37.47, timing:'fat', wind:null, indoor:false,
    date:'2026-12-06', meet:'', origin:'PR', seeded:true }
];

/* Same time format as the Times tab: seconds with two decimals
 * under a minute ("24.44"), minutes:seconds above ("1:14.29"). */
function fmtTime(sec){
  if(!isFinite(sec)) return '—';
  if(sec < 60) return sec.toFixed(2);
  var m = Math.floor(sec/60), r = sec - m*60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
}
function fmtEffort(n){
  if(!isFinite(n)) return '';
  return String(Math.round(n*10)/10);
}

/* ---------- the Times store (same key, same entries) ---------- */
function loadStored(){
  try{ var v = localStorage.getItem(LS); var a = v ? JSON.parse(v) : []; return Array.isArray(a) ? a : []; }
  catch(e){ return []; }
}
function saveStored(a){ try{ localStorage.setItem(LS, JSON.stringify(a)); }catch(e){} }
function storedEntries(eventId){
  return loadStored().filter(function(r){ return r && r.event === eventId; });
}

/* Fill in the two seeded bests, only for an event with nothing
 * logged yet. Returns the event ids that were seeded. */
function seed(){
  var all = loadStored(), added = [];
  SEEDS.forEach(function(s){
    if(storedEntries(s.event).length === 0){
      var c = {}; for(var k in s) c[k] = s[k];
      all.push(c); added.push(s.event);
    }
  });
  if(added.length) saveStored(all);
  return added;
}

/* ---------- parsing a sets line ---------- */
/* The rules, in order. The first rule that matches wins:
 *  1. effort — a distance, the word "at", a percent, then the
 *     word "effort" or "speed": "6 x 150m at 90–95% effort",
 *     "3 x 200m at 90% effort", "4–6 x 100m strides at about
 *     80% speed". A range counts as its middle (92.5%); a
 *     distance range counts as its first number. Only the FIRST
 *     pair counts, so "3 x 200m at 90% effort, then 2 x 100m at
 *     95% effort" targets the 200s.
 *  2. race pace, 5K/10K — "6 x 400m at 5K race pace",
 *     "8 x 800m at 5K pace", "3–4 x 1600m (1 mile) at 10K pace".
 *  3. race pace, named distance — "600m at 800m pace": the rep
 *     is 600 m, run at the pace of an 800 m race.
 *  4. race pace, hurdles — "2 x 300m over hurdles at race pace":
 *     the rep is 300 m over hurdles, run at 300 m hurdles pace.
 *  5. tempo — "20 minutes at tempo pace (about 20 seconds per
 *     mile slower than your 5K race pace)". The pace comes from
 *     the card's own words, not from a guessed number.
 *  6. threshold — "6 x 1000m at threshold pace". Threshold pace
 *     has no honest number from a race best, so this is a
 *     race-pace reference (see 7): the card shows your race pace
 *     for the rep distance, labelled as race pace.
 *  7. bare distance — a distance rep with no pace named at all,
 *     for example "3 x 300m, then 2 x 150m". Only on the Sprints,
 *     Distance and Hurdles tabs, and only the first distance that
 *     is a timed Times event counts, so "2 x 110m, then 1 x 300m"
 *     uses the 300 m (110 m is not a race) and "2 x 450m, then
 *     4 x 200m" uses the 200 m. Sprint-float reps ("ins-and-outs")
 *     are skipped: the pace changes mid-rep, so one pace number
 *     would be wrong.
 *  8. hurdles title — a broken hurdles rep with no distance in
 *     the sets line, for example "300H Broken Intervals" with
 *     "2–3 x (5 hurdles, 30–45 seconds rest, 3 hurdles to
 *     finish)". The title names the race.
 * Anything else is not a timed set and the card is skipped:
 * minutes with no distance, percents that are not running effort
 * — lift percents ("80–85% of the most you can lift once"), sled
 * weight ("10–20% of your body weight") and jump percents
 * ("85–95% of your personal best") — and drills, jumps, throws
 * and lifts. Those all fail because the percent is not followed
 * by "effort" or "speed", or because there is no timed race
 * distance to work from. */
var SET_RE = /(\d+)\s*(?:[–\-]\s*(\d+)\s*)?m\b[^,;]{0,40}?\bat\s+(?:about\s+)?(\d+)\s*(?:[–\-]\s*(\d+)\s*)?%\s*(effort|speed)/i;
var RP5K_RE = /(\d+)\s*(?:[–\-]\s*(\d+)\s*)?m\b[^,;]{0,40}?\bat\s+(5K|10K)(?:\s+race)?\s+pace/i;
var RPNM_RE = /(\d+)\s*m\b[^,;]{0,20}?\bat\s+(\d+)\s*m\s+pace/i;
var RPH_RE = /(\d+)\s*m\b[^,;]{0,60}?\bat\s+race pace/i;
var TEMPO_RE = /(\d+)\s*minutes?\s+at\s+tempo pace/i;
var TEMPO_CONV_RE = /(\d+)\s*seconds per mile slower than your (5K|10K) race pace/i;
var THRESH_RE = /(\d+)\s*m\b[^,;]{0,40}?\bat\s+threshold pace/i;
var DIST_RE = /(\d+)\s*(?:[–\-]\s*(\d+)\s*)?m\b/g;
var TITLE_H_RE = /(\d+)H\b/;

/* The Times event id for a timed event, or null when Times has no
 * such event. Only timed events count. */
function eventExists(id){
  if(!window.TrackTimes || !window.TrackTimes.events) return false;
  for(var i=0;i<window.TrackTimes.events.length;i++){
    var e = window.TrackTimes.events[i];
    if(e.id === id && e.kind === 'time') return true;
  }
  return false;
}
function eventIdFor(dist){
  var id = String(dist);
  return eventExists(id) ? id : null;
}
/* A plain label for an event id: "300m", "300m hurdles", "5K". */
function eventLabel(id){
  if(id === '5000') return '5K';
  if(id === '10000') return '10K';
  if(/H$/.test(id)) return id.slice(0, -1) + 'm hurdles';
  return id + 'm';
}

function parseSet(text, opts){
  if(!text) return null;
  text = String(text);
  opts = opts || {};
  var view = opts.view || '';
  var m, i;
  m = SET_RE.exec(text);
  if(m){
    var dist = parseInt(m[1], 10);
    var low = parseInt(m[3], 10), high = m[4] ? parseInt(m[4], 10) : low;
    if(dist >= 10 && dist <= 5000 &&
       low >= 5 && low <= 100 && high >= 5 && high <= 100 && high >= low){
      /* v3.62.0: an effort % on a distance Times does not carry
       * (30 m, 20 m) has no best to work from, so there is no
       * honest target — the card stays plain instead of showing
       * a "log a 30 m best" prompt for a distance that cannot be
       * logged. When Times is not loaded yet, keep the old
       * behaviour (return the effort parse). */
      if(window.TrackTimes && !eventExists(String(dist))) return null;
      var effort = (low + high) / 2;
      return { kind:'effort', distance: dist, effort: effort, effortLow: low, effortHigh: high,
        effortLabel: (low === high ? String(low) : low + '–' + high) + '%' };
    }
    return null;
  }
  m = RP5K_RE.exec(text);
  if(m){
    var rep = parseInt(m[1], 10);
    if(rep >= 10 && rep <= 5000){
      var ref5 = m[3] === '5K' ? '5000' : '10000';
      return { kind:'racepace', rep: rep, refEvent: ref5, refLabel: m[3],
        refDist: ref5 === '5000' ? 5000 : 10000 };
    }
    return null;
  }
  m = RPNM_RE.exec(text);
  if(m){
    var rep2 = parseInt(m[1], 10), refD = parseInt(m[2], 10);
    if(rep2 >= 10 && rep2 <= 5000 && refD >= 10 && refD <= 5000 && eventExists(String(refD))){
      return { kind:'racepace', rep: rep2, refEvent: String(refD),
        refLabel: refD + 'm', refDist: refD };
    }
    /* A named pace with no such race (for example a rep at 110 m
     * pace) falls through to the bare-distance rule below. */
  }
  m = RPH_RE.exec(text);
  if(m){
    var span = text.slice(m.index, m.index + m[0].length);
    if(/hurdle/i.test(span)){
      var rep3 = parseInt(m[1], 10);
      var refH = String(rep3) + 'H';
      if(rep3 >= 10 && rep3 <= 5000 && eventExists(refH)){
        return { kind:'racepace', rep: rep3, refEvent: refH,
          refLabel: rep3 + 'm hurdles', refDist: rep3 };
      }
    }
    /* "At race pace" with no hurdles named, or a hurdles race
     * Times does not carry, falls through to the bare-distance
     * rule below. */
  }
  m = TEMPO_RE.exec(text);
  var c = TEMPO_CONV_RE.exec(text);
  if(m && c){
    var refT = c[2] === '5K' ? '5000' : '10000';
    return { kind:'tempo', refEvent: refT, refLabel: c[2],
      refDist: refT === '5000' ? 5000 : 10000, plusPerMile: parseInt(c[1], 10) };
  }
  m = THRESH_RE.exec(text);
  if(m){
    var td = parseInt(m[1], 10);
    if(td >= 10 && td <= 5000 && eventExists(String(td))){
      return { kind:'ref', distance: td, event: String(td),
        label: eventLabel(String(td)), raceSim: false };
    }
    return null;
  }
  /* v3.71.0: Coach Willy break cards name no effort, so a bare
   * distance must not become a race-pace target the coach never
   * gave. The card stays plain unless an effort is named above. */
  if(view === 'break' && /^(cardinal|redbird|made in coach willy)/i.test(String(opts.title || ''))) return null;
  if(view === 'sprints' || view === 'distance' || view === 'hurdles' || view === 'break'){
    if(!/ins-and-outs/i.test(text) && !/\bfloat\b/i.test(text)){
      DIST_RE.lastIndex = 0;
      var dm;
      while((dm = DIST_RE.exec(text)) !== null){
        var d = parseInt(dm[1], 10);
        /* A distance run over hurdles is not a flat race — the
         * flat best would be the wrong pace — so a match followed
         * by "hurdles" is skipped here (the hurdles rules above
         * already handled those cards). */
        var after = text.slice(DIST_RE.lastIndex, DIST_RE.lastIndex + 25);
        if(/hurdle/i.test(after)) continue;
        if(eventExists(String(d))){
          return { kind:'ref', distance: d, event: String(d),
            label: eventLabel(String(d)), raceSim: /from blocks/i.test(text) };
        }
      }
    }
  }
  if(view === 'hurdles' && opts.title){
    var tm = TITLE_H_RE.exec(String(opts.title));
    if(tm && eventExists(tm[1] + 'H')){
      var hd = parseInt(tm[1], 10);
      return { kind:'ref', distance: hd, event: tm[1] + 'H',
        label: eventLabel(tm[1] + 'H'), raceSim: false };
    }
  }
  return null;
}

/* ---------- bests ---------- */
/* The PR record for an event, wind-legal only. TrackTimes.bests is
 * the first port of call, but times.js reads the log into memory
 * once when it loads — a best saved after that load (including the
 * seeds above, written by this file) is in the store but not in
 * that memory yet, so it would be missed until the next page load.
 * The same store, read straight from localStorage with the same
 * wind and FAT rules, covers that gap. The store is the truth;
 * the in-memory copy is never ahead of it. */
function prFor(eventId){
  if(!window.TrackTimes) return null;
  var b = window.TrackTimes.bests(eventId);
  if(b && b.pr) return b.pr;
  var best = null, bestVal = null;
  storedEntries(eventId).forEach(function(r){
    if(!window.TrackTimes.isWindLegal(r)) return;
    var v = window.TrackTimes.fatOf(r);
    if(isFinite(v) && (best === null || v < bestVal)){ best = r; bestVal = v; }
  });
  return best;
}

/* ---------- the target ---------- */
/* targetFor(parseSet(setsText)) or targetFor(200, 90). Returns an
 * object with the target time, the pace per 100 m and the full card
 * line, or null for bad input. When there is no best, hasBest is
 * false and the line says to log one in Times. Pace is seconds per
 * 100 m, worked out from the target time, so the athlete can check
 * it on their stopwatch. */
function targetFor(input, effortArg){
  if(!window.TrackTimes) return null;
  var parsed;
  if(input && typeof input === 'object' && input.kind){
    parsed = input;
  } else if(input && typeof input === 'object'){
    parsed = { kind:'effort', distance: input.distance, effort: input.effort,
      effortLabel: input.effortLabel || (fmtEffort(input.effort) + '%') };
  } else {
    parsed = { kind:'effort', distance: input, effort: effortArg,
      effortLabel: fmtEffort(effortArg) + '%' };
  }
  var kind = parsed.kind;
  /* Seeded bests say where they came from, so a seeded time is
   * never mistaken for a race the athlete logged in Times. */
  function originOf(pr){ return (pr.seeded && pr.origin) ? ' (' + pr.origin + ')' : ''; }
  function noBest(eventId, label, what){
    return { kind: kind, eventId: eventId || null, hasBest: false,
      bestSeconds: null, bestText: null, targetSeconds: null, targetText: null,
      paceSeconds: null, paceText: null,
      line: 'Log a ' + label + ' best in Times to see your ' + what + ' here.' };
  }
  if(kind === 'effort'){
    var dist = parsed.distance, effort = parsed.effort;
    if(!isFinite(dist) || !isFinite(effort) || effort <= 0 || effort > 100 || dist <= 0) return null;
    var eventId = eventIdFor(dist);
    var pr = eventId ? prFor(eventId) : null;
    if(!pr) return noBest(eventId, dist + 'm', 'target');
    var best = window.TrackTimes.fatOf(pr);
    if(!isFinite(best) || best <= 0) return noBest(eventId, dist + 'm', 'target');
    var target = best / (effort/100);
    var pace = target / dist * 100;
    return { kind: kind, distance: dist, effort: effort, effortLabel: parsed.effortLabel,
      eventId: eventId, hasBest: true, bestSeconds: best, bestText: fmtTime(best),
      targetSeconds: target, targetText: fmtTime(target),
      paceSeconds: pace, paceText: fmtTime(pace),
      line: 'Target: ' + fmtTime(target) + ' s per rep at ' + parsed.effortLabel + ' effort · Pace: ' +
        fmtTime(pace) + ' s per 100m — from your ' + dist + 'm best, ' + fmtTime(best) + ' s' + originOf(pr) + '.' };
  }
  if(kind === 'racepace'){
    var rep = parsed.rep, refEvent = parsed.refEvent, refDist = parsed.refDist;
    if(!isFinite(rep) || !isFinite(refDist) || rep <= 0 || refDist <= 0) return null;
    if(!eventExists(refEvent)) return noBest(null, parsed.refLabel, 'target');
    var pr2 = prFor(refEvent);
    if(!pr2) return noBest(refEvent, parsed.refLabel, 'target');
    var best2 = window.TrackTimes.fatOf(pr2);
    if(!isFinite(best2) || best2 <= 0) return noBest(refEvent, parsed.refLabel, 'target');
    var pace2 = best2 / refDist * 100;
    var target2 = pace2 / 100 * rep;
    return { kind: kind, rep: rep, refEvent: refEvent, refLabel: parsed.refLabel,
      eventId: refEvent, hasBest: true, bestSeconds: best2, bestText: fmtTime(best2),
      targetSeconds: target2, targetText: fmtTime(target2),
      paceSeconds: pace2, paceText: fmtTime(pace2),
      line: 'Target: ' + fmtTime(target2) + ' s per ' + rep + 'm at your ' + parsed.refLabel + ' pace · Pace: ' +
        fmtTime(pace2) + ' s per 100m — from your ' + parsed.refLabel + ' best, ' + fmtTime(best2) + ' s' + originOf(pr2) + '.' };
  }
  if(kind === 'tempo'){
    var refEvent3 = parsed.refEvent, refDist3 = parsed.refDist;
    if(!isFinite(refDist3) || refDist3 <= 0) return null;
    if(!eventExists(refEvent3)) return noBest(null, parsed.refLabel, 'tempo pace');
    var pr3 = prFor(refEvent3);
    if(!pr3) return noBest(refEvent3, parsed.refLabel, 'tempo pace');
    var best3 = window.TrackTimes.fatOf(pr3);
    if(!isFinite(best3) || best3 <= 0) return noBest(refEvent3, parsed.refLabel, 'tempo pace');
    var perMile = best3 / refDist3 * MILE_M + parsed.plusPerMile;
    var pace3 = perMile / (MILE_M / 100);
    return { kind: kind, refEvent: refEvent3, refLabel: parsed.refLabel,
      eventId: refEvent3, hasBest: true, bestSeconds: best3, bestText: fmtTime(best3),
      targetSeconds: perMile, targetText: fmtTime(perMile),
      paceSeconds: pace3, paceText: fmtTime(pace3),
      line: 'Tempo pace: ' + fmtTime(perMile) + ' per mile (' + fmtTime(pace3) + ' s per 100m) — ' +
        parsed.refLabel + ' pace + ' + parsed.plusPerMile + ' s per mile, from your ' + parsed.refLabel +
        ' best, ' + fmtTime(best3) + ' s' + originOf(pr3) + '.' };
  }
  if(kind === 'ref'){
    var rdist = parsed.distance, revent = parsed.event;
    if(!isFinite(rdist) || rdist <= 0) return null;
    if(!eventExists(revent)) return noBest(null, parsed.label, 'race pace');
    var pr4 = prFor(revent);
    if(!pr4) return noBest(revent, parsed.label, 'race pace');
    var best4 = window.TrackTimes.fatOf(pr4);
    if(!isFinite(best4) || best4 <= 0) return noBest(revent, parsed.label, 'race pace');
    var pace4 = best4 / rdist * 100;
    var note = parsed.raceSim
      ? 'This is your ' + parsed.label + ' race time — training reps usually run a little slower than this.'
      : 'Run your reps slower than race pace.';
    return { kind: kind, distance: rdist, event: revent, label: parsed.label,
      eventId: revent, hasBest: true, bestSeconds: best4, bestText: fmtTime(best4),
      targetSeconds: best4, targetText: fmtTime(best4),
      paceSeconds: pace4, paceText: fmtTime(pace4),
      line: 'Race pace for ' + parsed.label + ': ' + fmtTime(best4) + ' s per rep — ' +
        fmtTime(pace4) + ' s per 100m. ' + note };
  }
  return null;
}

/* ---------- writing the lines onto the cards ---------- */
function refresh(){
  if(typeof document === 'undefined' || !document.querySelectorAll) return;
  var cards = document.querySelectorAll('.workout-card');
  for(var i=0;i<cards.length;i++){
    var card = cards[i];
    /* Take any old Target line off first, so a refresh never
     * stacks a second line under the first. */
    var old = card.querySelector ? card.querySelector('.workout-target') : null;
    if(old){
      if(old.remove) old.remove();
      else if(old.parentNode && old.parentNode.removeChild) old.parentNode.removeChild(old);
    }
    var setsEl = card.querySelector ? card.querySelector('.workout-sets') : null;
    if(!setsEl) continue;
    /* The view (sprints / distance / hurdles) and the title come
     * from the card itself, so the bare-distance rule and the
     * hurdles title rule only run where they belong. */
    var view = '';
    if(card.id){
      var vm = /^card-([a-z]+)-/.exec(card.id);
      if(vm) view = vm[1];
    }
    var titleEl = card.querySelector ? card.querySelector('h3') : null;
    var parsed = parseSet(setsEl.textContent || '', { view: view,
      title: titleEl ? (titleEl.textContent || '') : '' });
    if(!parsed) continue;
    var res = targetFor(parsed);
    if(!res) continue;
    var line = document.createElement('p');
    line.className = 'workout-target';
    line.textContent = res.line;
    if(setsEl.insertAdjacentElement) setsEl.insertAdjacentElement('afterend', line);
    else if(setsEl.parentNode && setsEl.parentNode.insertBefore)
      setsEl.parentNode.insertBefore(line, setsEl.nextSibling || null);
    else if(card.appendChild) card.appendChild(line);
  }
}

function init(){
  if(!window.TrackTimes) return;
  seed();
  refresh();
  /* A best logged in Times only shows on the cards once the app
   * comes back to a workout tab, so re-run whenever the active
   * view changes. */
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
window.TrackTargets = { refresh:refresh, targetFor:targetFor, parseSet:parseSet, seed:seed,
  fmtTime:fmtTime, prFor:prFor,
  _test:{ parseSet:parseSet, targetFor:targetFor, fmtTime:fmtTime, seed:seed,
    prFor:prFor, storedEntries:storedEntries, eventIdFor:eventIdFor,
    eventExists:eventExists, eventLabel:eventLabel, SEEDS:SEEDS } };
})();
