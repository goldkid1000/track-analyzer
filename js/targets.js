/* Track Analyzer — Target times on workout cards (v3.55.0)
 *
 * Every timed workout card gets a "Target" line under its sets line.
 * A timed card is one whose sets line names a distance and an effort,
 * for example "3 x 200m at 90% effort". The target is simple:
 *   target = your best time for that distance / effort
 * So a 200 m best of 22.00 s at 90% effort gives a 24.44 s target.
 * "Effort" is how hard to run, as a percent of your best. A lower
 * percent means an easier, slower rep, so the target time is slower.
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
 * The user has their own stopwatch. This file builds no timer and
 * no input or button — it only shows the target time to aim for.
 * Everything stays on this device, in localStorage.
 */
(function(){
'use strict';
var LS = 'trackAnalyzer.times.v1';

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
/* A timed set looks like "6 x 150m at 90–95% effort", "3 x 200m at
 * 90% effort" or "4–6 x 100m strides at about 80% speed". The
 * rules, in order:
 *  - a distance in metres (a number right before "m"), then the
 *    word "at", then a percent, then the word "effort" or "speed".
 *  - an effort range ("90–95%") counts as its middle (92.5%).
 *    A distance range ("60–80m") counts as its first number.
 *  - only the FIRST such pair in the line counts, so "3 x 200m at
 *    90% effort, then 2 x 100m at 95% effort" targets the 200s.
 *  - anything else is not a timed set and the card is skipped:
 *    distance with no effort ("3 x 300m, then 2 x 150m"), pace
 *    words with no percent ("6 x 400m at 5K race pace",
 *    "6 x 1000m at threshold pace"), minutes ("30–45 minutes"),
 *    and percents that are not running effort — lift percents
 *    ("80–85% of the most you can lift once"), sled weight
 *    ("10–20% of your body weight") and jump percents
 *    ("85–95% of your personal best"). Those all fail because the
 *    percent is not followed by "effort" or "speed". */
var SET_RE = /(\d+)\s*(?:[–\-]\s*(\d+)\s*)?m\b[^,;]{0,40}?\bat\s+(?:about\s+)?(\d+)\s*(?:[–\-]\s*(\d+)\s*)?%\s*(effort|speed)/i;
function parseSet(text){
  if(!text) return null;
  var m = SET_RE.exec(String(text));
  if(!m) return null;
  var dist = parseInt(m[1], 10);
  var low = parseInt(m[3], 10), high = m[4] ? parseInt(m[4], 10) : low;
  if(!(dist >= 10 && dist <= 5000)) return null;
  if(!(low >= 5 && low <= 100 && high >= 5 && high <= 100) || high < low) return null;
  var effort = (low + high) / 2;
  return { distance: dist, effort: effort, effortLow: low, effortHigh: high,
    effortLabel: (low === high ? String(low) : low + '–' + high) + '%' };
}

/* ---------- bests ---------- */
/* The Times event id for a distance, or null when Times has no
 * such event (for example 150 m). Only timed events count. */
function eventIdFor(dist){
  if(!window.TrackTimes || !window.TrackTimes.events) return null;
  var id = String(dist);
  for(var i=0;i<window.TrackTimes.events.length;i++){
    var e = window.TrackTimes.events[i];
    if(e.id === id && e.kind === 'time') return id;
  }
  return null;
}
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
/* targetFor(200, 90) or targetFor(parseSet(setsText)). Returns an
 * object with the target time and the full card line, or null for
 * bad input. When there is no best, hasBest is false and the line
 * says to log one in Times. */
function targetFor(input, effortArg){
  if(!window.TrackTimes) return null;
  var parsed;
  if(input && typeof input === 'object'){
    parsed = { distance: input.distance, effort: input.effort,
      effortLabel: input.effortLabel || (fmtEffort(input.effort) + '%') };
  } else {
    parsed = { distance: input, effort: effortArg, effortLabel: fmtEffort(effortArg) + '%' };
  }
  var dist = parsed.distance, effort = parsed.effort;
  if(!isFinite(dist) || !isFinite(effort) || effort <= 0 || effort > 100 || dist <= 0) return null;
  var eventId = eventIdFor(dist);
  var out = { distance: dist, effort: effort, effortLabel: parsed.effortLabel,
    eventId: eventId, hasBest: false, bestSeconds: null, bestText: null,
    targetSeconds: null, targetText: null, line: '' };
  var pr = eventId ? prFor(eventId) : null;
  if(!pr){
    out.line = 'Log a ' + dist + 'm best in Times to see your target here.';
    return out;
  }
  var best = window.TrackTimes.fatOf(pr);
  if(!isFinite(best) || best <= 0){
    out.line = 'Log a ' + dist + 'm best in Times to see your target here.';
    return out;
  }
  var target = best / (effort/100);
  out.hasBest = true; out.bestSeconds = best; out.bestText = fmtTime(best);
  out.targetSeconds = target; out.targetText = fmtTime(target);
  /* Seeded bests say where they came from, so a seeded time is
   * never mistaken for a race the athlete logged in Times. */
  var origin = (pr.seeded && pr.origin) ? ' (' + pr.origin + ')' : '';
  out.line = 'Target: ' + out.targetText + ' s at ' + parsed.effortLabel + ' effort — from your ' +
    dist + 'm best, ' + out.bestText + ' s' + origin + '.';
  return out;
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
    var parsed = parseSet(setsEl.textContent || '');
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
    prFor:prFor, storedEntries:storedEntries, eventIdFor:eventIdFor, SEEDS:SEEDS } };
})();
