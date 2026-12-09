/* Track Analyzer — Times tab (v3.13.0)
 *
 * A personal results log for meets and time trials. Everything is computed
 * from what you enter — nothing is guessed:
 *  - PRs per event, wind-legal vs wind-aided kept apart (World Athletics
 *    rule: tailwind above +2.0 m/s is not record-legal for 100 m, 200 m,
 *    100/110 m hurdles, long jump and triple jump).
 *  - Hand times converted to FAT with the standard high-school/NCAA rule:
 *    +0.24 s for races under 400 m, +0.14 s for 400 m and longer. Only FAT
 *    or converted times are compared, so a hand time can never fake a PR.
 *  - Season best (current calendar year), progression chart, drop vs PR.
 *  - Goal planner: how much faster the goal is, in seconds and percent.
 *  - 200 m / 400 m split helper from a goal time.
 * Stored only in this browser (localStorage key trackAnalyzer.times.v1).
 */
(function(){
'use strict';
var LS = 'trackAnalyzer.times.v1';
var LS_GOALS = 'trackAnalyzer.times.goals.v1';

/* kind: 'time' (lower is better) or 'dist' (higher is better).
 * wind: event is wind-measured outdoors. long: 400 m or longer (hand +0.14).
 * v3.48.0: the athlete's own sprint events are all here — 55 m / 60 m
 * are indoor (wind:false, so no wind reading is ever asked for) and
 * 300 m is short (long:false, so a hand time converts with +0.24 s,
 * not +0.14 s). The select, the log and the PR board all read this
 * one list, so a distance added here appears everywhere. */
var EVENTS = [
  { id:'55',    name:'55 m',      kind:'time', wind:false, long:false },
  { id:'60',    name:'60 m',      kind:'time', wind:false, long:false },
  { id:'100',   name:'100 m',     kind:'time', wind:true,  long:false },
  /* v3.56.0: distances that timed workout cards use but Times could
   * not log yet. 150 m is a sprint rep distance; 1000/1200/2000 m
   * are the threshold-rep distances; 5000/10000 m are the race-pace
   * references the distance cards name ("at 5K race pace",
   * "at 10K pace"); 200 m hurdles is the hurdles rep distance.
   * 1200/2000 m are rep distances, not standard races, but the
   * cards run reps at those distances, so the athlete needs a
   * place to log a best for them. 1600 m is already here and is
   * the mile the cards mean — no separate mile event. */
  { id:'150',   name:'150 m',     kind:'time', wind:true,  long:false },
  { id:'200',   name:'200 m',     kind:'time', wind:true,  long:false },
  { id:'300',   name:'300 m',     kind:'time', wind:false, long:false },
  { id:'400',   name:'400 m',     kind:'time', wind:false, long:true  },
  { id:'800',   name:'800 m',     kind:'time', wind:false, long:true  },
  { id:'1000',  name:'1000 m',    kind:'time', wind:false, long:true  },
  { id:'1200',  name:'1200 m',    kind:'time', wind:false, long:true  },
  { id:'1600',  name:'1600 m',    kind:'time', wind:false, long:true  },
  { id:'2000',  name:'2000 m',    kind:'time', wind:false, long:true  },
  { id:'5000',  name:'5000 m',    kind:'time', wind:false, long:true  },
  { id:'10000', name:'10000 m',   kind:'time', wind:false, long:true  },
  { id:'55H',   name:'55 m hurdles', kind:'time', wind:false, long:false },
  { id:'60H',   name:'60 m hurdles', kind:'time', wind:false, long:false },
  { id:'100H',  name:'100 m hurdles', kind:'time', wind:true, long:false },
  { id:'110H',  name:'110 m hurdles', kind:'time', wind:true, long:false },
  { id:'200H',  name:'200 m hurdles', kind:'time', wind:true, long:false },
  { id:'300H',  name:'300 m hurdles', kind:'time', wind:false, long:false },
  { id:'400H',  name:'400 m hurdles', kind:'time', wind:false, long:true },
  { id:'LJ',    name:'Long jump', kind:'dist', wind:true,  long:false },
  { id:'TJ',    name:'Triple jump', kind:'dist', wind:true, long:false },
  { id:'HJ',    name:'High jump', kind:'dist', wind:false, long:false }
];
/* v3.56.0: the fallback is the 200 m event by id, not by position —
 * the list grows, so an index would drift the next time an event
 * is added above it. */
function ev(id){ for(var i=0;i<EVENTS.length;i++) if(EVENTS[i].id===id) return EVENTS[i];
  for(var j=0;j<EVENTS.length;j++) if(EVENTS[j].id==='200') return EVENTS[j];
  return EVENTS[0]; }
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function load(k, d){ try{ var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }catch(e){ return d; } }
function save(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }

/* ---------- parsing + formatting ---------- */
/* Times: "22.85", "1:58.32", "4:31". Returns seconds or NaN. */
function parseTime(s){
  s = String(s||'').trim().replace(/[^\d:.]/g,'');
  if(!s) return NaN;
  var parts = s.split(':');
  if(parts.length > 3) return NaN;
  var sec = 0;
  for(var i=0;i<parts.length;i++){
    var n = parseFloat(parts[i]);
    if(isNaN(n)) return NaN;
    sec = sec*60 + n;
  }
  return sec > 0 ? sec : NaN;
}
function fmtTime(sec){
  if(!isFinite(sec)) return '—';
  if(sec < 60) return sec.toFixed(2);
  var m = Math.floor(sec/60), r = sec - m*60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2);
}
/* Distances: "6.42" (m), "6.42m", "21-04.75" / "21' 4.75\"" (ft-in). Returns metres. */
function parseDist(s){
  s = String(s||'').trim().toLowerCase();
  if(!s) return NaN;
  var ft = s.match(/^(\d+)\s*(?:'|ft|-|\s)\s*(\d+(?:\.\d+)?)?\s*(?:"|in)?$/);
  if(ft && !/m$/.test(s) && (s.indexOf('-')>0 || s.indexOf("'")>0 || s.indexOf('ft')>0 || s.indexOf(' ')>0)){
    var inches = parseInt(ft[1],10)*12 + (ft[2] ? parseFloat(ft[2]) : 0);
    return Math.round(inches*0.0254*100)/100;
  }
  var m = parseFloat(s.replace(/m$/,''));
  return m > 0 ? m : NaN;
}
function fmtDist(m){
  if(!isFinite(m)) return '—';
  var inches = m/0.0254, ft = Math.floor(inches/12), inch = inches - ft*12;
  return m.toFixed(2) + ' m <small>(' + ft + '-' + (inch<10?'0':'') + inch.toFixed(2) + ')</small>';
}
function fmtMark(e, v){ return e.kind==='time' ? fmtTime(v) : fmtDist(v); }
/* v3.47.0: the date for a new result is the phone's LOCAL calendar
 * date, not UTC. toISOString() is UTC, so a result logged at 9pm in
 * New York (02:00 UTC next day) was stamped tomorrow — the PR list
 * and the season-best year could both read a day ahead. Local
 * getters keep an evening log on the day it happened. */
function localDateStr(d){
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/* FAT-equivalent: hand times get the standard conversion, then FAT is
 * rounded UP to the hundredth (timing rule). */
function fatOf(r){
  var e = ev(r.event);
  if(e.kind!=='time') return r.mark;
  if(r.timing==='hand') return Math.ceil((r.mark + (e.long ? 0.14 : 0.24))*100 - 1e-9)/100;
  return r.mark;
}
function isWindLegal(r){
  var e = ev(r.event);
  if(!e.wind || r.indoor) return true;
  if(r.wind==null || r.wind==='' || isNaN(r.wind)) return true; /* no reading: counts, flagged NWI */
  return r.wind <= 2.0;
}
function better(e, a, b){ return e.kind==='time' ? a < b : a > b; }

/* ---------- state ---------- */
var results = load(LS, []);
var goals = load(LS_GOALS, {});
var current = load('trackAnalyzer.times.event', '200');

function byEvent(id){
  return results.filter(function(r){ return r.event===id; })
    .sort(function(a,b){ return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}
function bests(id){
  var e = ev(id), list = byEvent(id), pr=null, aided=null, sb=null, yr = String(new Date().getFullYear());
  list.forEach(function(r){
    var v = fatOf(r);
    if(isWindLegal(r)){
      if(!pr || better(e, v, fatOf(pr))) pr = r;
      if(r.date.slice(0,4)===yr && (!sb || better(e, v, fatOf(sb)))) sb = r;
    } else if(!aided || better(e, v, fatOf(aided))) aided = r;
  });
  return { pr:pr, sb:sb, aided:aided, count:list.length };
}

/* ---------- render ---------- */
function renderEventPicker(){
  var sel = $('tmEvent'), f = $('tmFormEvent');
  var opts = EVENTS.map(function(e){ return '<option value="'+e.id+'">'+esc(e.name)+'</option>'; }).join('');
  if(sel){ sel.innerHTML = opts; sel.value = current; }
  if(f && !f.dataset.ready){ f.innerHTML = opts; f.value = current; f.dataset.ready = '1'; }
}
function renderForm(){
  var e = ev($('tmFormEvent').value);
  $('tmMarkLabel').firstChild.textContent = e.kind==='time' ? 'Time ' : 'Mark ';
  $('tmMark').placeholder = e.kind==='time' ? (e.long ? 'e.g. 52.80 or 1:58.32' : 'e.g. 22.85') : 'e.g. 6.42 or 21-04.75';
  $('tmTimingWrap').hidden = e.kind!=='time';
  $('tmWindWrap').hidden = !e.wind;
}
function renderSummary(){
  var e = ev(current), b = bests(current), box = $('tmSummary');
  var goal = goals[current];
  function card(label, r, extra){
    if(!r) return '<div class="tm-kpi"><span>'+label+'</span><b>—</b></div>';
    return '<div class="tm-kpi"><span>'+label+'</span><b>'+fmtMark(e, fatOf(r))+'</b><em>'+esc(r.date)+(extra||'')+'</em></div>';
  }
  var html = card('Personal best', b.pr, b.pr && b.pr.timing==='hand' ? ' · from hand time' : '') +
    card('Season best ' + new Date().getFullYear(), b.sb, '') +
    (b.aided ? card('Wind-aided best', b.aided, ' · +' + Number(b.aided.wind).toFixed(1) + ' m/s') : '') +
    '<div class="tm-kpi"><span>Races logged</span><b>'+b.count+'</b><em>'+esc(e.name)+'</em></div>';
  box.innerHTML = html;
  /* Goal */
  var g = $('tmGoalOut');
  if(goal && b.pr){
    var cur = fatOf(b.pr), diff = e.kind==='time' ? cur - goal : goal - cur;
    var pct = Math.abs(diff)/cur*100;
    g.innerHTML = diff <= 0
      ? '🎯 Goal reached — your PR ' + fmtMark(e, cur) + ' already beats ' + fmtMark(e, goal) + '. Set a new one.'
      : '🎯 To hit ' + fmtMark(e, goal) + ' you need ' + (e.kind==='time' ? diff.toFixed(2)+' s faster' : diff.toFixed(2)+' m farther') +
        ' — a ' + pct.toFixed(1) + '% improvement on your PR.' + (pct > 3 ? ' That is a big jump for one season; set a step goal halfway there.' : pct < 1 ? ' That is within reach — good conditions and a clean race can do it.' : '');
  } else if(goal){ g.textContent = '🎯 Goal set. Log a race in this event to see how far off you are.'; }
  else { g.textContent = 'Set a goal for this event to track the gap.'; }
  $('tmGoal').value = goal ? (e.kind==='time' ? fmtTime(goal) : goal.toFixed(2)) : '';
  $('tmGoal').placeholder = e.kind==='time' ? 'Goal time, e.g. 22.50' : 'Goal mark (m), e.g. 6.80';
  renderSplits();
}
function renderList(){
  var e = ev(current), list = byEvent(current).slice().reverse(), b = bests(current);
  var ul = $('tmList');
  if(!list.length){ ul.innerHTML = '<li class="tm-empty">No '+esc(e.name)+' results yet. Add your first race above.</li>'; return; }
  ul.innerHTML = list.map(function(r){
    var tags = [];
    if(b.pr && r.id===b.pr.id) tags.push('<i class="tm-tag pr">PR</i>');
    else if(b.sb && r.id===b.sb.id) tags.push('<i class="tm-tag sb">SB</i>');
    if(r.timing==='hand') tags.push('<i class="tm-tag">hand '+fmtTime(r.mark)+' → FAT '+fmtTime(fatOf(r))+'</i>');
    if(e.wind && !r.indoor){
      if(r.wind==null || r.wind==='' || isNaN(r.wind)) tags.push('<i class="tm-tag">NWI</i>');
      else tags.push('<i class="tm-tag'+(isWindLegal(r)?'':' warn')+'">'+(r.wind>0?'+':'')+Number(r.wind).toFixed(1)+' m/s'+(isWindLegal(r)?'':' · aided')+'</i>');
    }
    if(r.indoor) tags.push('<i class="tm-tag">indoor</i>');
    return '<li><div class="tm-row"><b>'+fmtMark(e, fatOf(r))+'</b><span>'+esc(r.date)+(r.meet?' · '+esc(r.meet):'')+'</span>'+
      '<button type="button" class="tm-del" data-del="'+esc(r.id)+'" aria-label="Delete result">✕</button></div><div class="tm-tags">'+tags.join('')+'</div></li>';
  }).join('');
}
function drawChart(){
  var c = $('tmChart'); if(!c) return;
  var e = ev(current), list = byEvent(current);
  var dpr = window.devicePixelRatio||1, W = c.clientWidth||600, H = 220;
  c.width = W*dpr; c.height = H*dpr; c.style.height = H+'px';
  var ctx = c.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,W,H);
  ctx.font = '12px system-ui,-apple-system,sans-serif'; ctx.fillStyle = '#a7b1ab';
  var cs = getComputedStyle(document.body);
  var VOLT = (cs.getPropertyValue('--volt')||'').trim() || '#10b981';
  var WARN = (cs.getPropertyValue('--warn')||'').trim() || '#ffb020';
  var GOOD = (cs.getPropertyValue('--good')||'').trim() || '#3ddc97';
  if(list.length < 2){ ctx.fillText(list.length ? 'Log one more race to see your progression.' : 'Your progression chart appears here.', 12, 28); return; }
  var vals = list.map(fatOf), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  var pad = (hi-lo)*0.15 || (e.kind==='time' ? 0.2 : 0.1); lo -= pad; hi += pad;
  var L=48, R=14, T=14, B=26;
  function X(i){ return L + (W-L-R)*(i/(list.length-1)); }
  /* Faster times plot HIGHER, so "up" always means better. */
  function Y(v){ var f=(v-lo)/(hi-lo); if(e.kind==='time') f = 1-f; return T + (H-T-B)*(1-f); }
  ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.textAlign = 'right';
  for(var g=0; g<=3; g++){
    var v = lo + (hi-lo)*g/3, y = Y(v);
    ctx.beginPath(); ctx.moveTo(L,y); ctx.lineTo(W-R,y); ctx.stroke();
    ctx.fillStyle='#a7b1ab'; ctx.fillText(e.kind==='time' ? fmtTime(v) : v.toFixed(2), L-6, y+4);
  }
  /* running-best line */
  var run = null; ctx.beginPath(); ctx.setLineDash([5,4]); ctx.strokeStyle = GOOD; ctx.globalAlpha = .8; ctx.lineWidth = 1.5;
  list.forEach(function(r,i){ var v=fatOf(r); if(isWindLegal(r) && (run===null || better(e,v,run))) run=v; if(run!==null){ if(i===0) ctx.moveTo(X(i),Y(run)); else ctx.lineTo(X(i),Y(run)); } });
  ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.strokeStyle = VOLT; ctx.lineWidth = 2.5; ctx.lineJoin='round';
  list.forEach(function(r,i){ if(i) ctx.lineTo(X(i),Y(fatOf(r))); else ctx.moveTo(X(i),Y(fatOf(r))); });
  ctx.stroke();
  list.forEach(function(r,i){
    ctx.beginPath(); ctx.arc(X(i),Y(fatOf(r)),4,0,Math.PI*2);
    ctx.fillStyle = isWindLegal(r) ? VOLT : WARN; ctx.fill();
  });
  ctx.fillStyle='#a7b1ab'; ctx.textAlign='left'; ctx.fillText(list[0].date.slice(5), L, H-8);
  ctx.textAlign='right'; ctx.fillText(list[list.length-1].date.slice(5), W-R, H-8); ctx.textAlign='left';
}
/* Split helper: a sensible even-effort plan for 200/400 from the goal (or PR).
 * 200 m: first 100 ≈ 52% of the race when run off a curve start (the second
 * 100 is faster because it's a flying 100). Shown as a range, not a promise.
 * 400 m: common coaching target — second 200 about 1.0–2.0 s slower than the first. */
function renderSplits(){
  var box = $('tmSplits'); if(!box) return;
  var e = ev(current);
  if(current!=='200' && current!=='400'){ box.hidden = true; return; }
  var b = bests(current), target = goals[current] || (b.pr ? fatOf(b.pr) : null);
  box.hidden = false;
  if(!target){ box.innerHTML = '<h3>Race splits</h3><p class="ai-note">Set a goal or log a race to get split targets.</p>'; return; }
  var html = '<h3>Race splits for '+fmtTime(target)+'</h3>';
  if(current==='200'){
    var f1 = target*0.505, f2 = target*0.52;
    html += '<p class="ai-note">First 100 m (the curve, from blocks): <b>'+fmtTime(f1)+'–'+fmtTime(f2)+'</b>. Second 100 m (flying): <b>'+fmtTime(target-f2)+'–'+fmtTime(target-f1)+'</b>. '+
      'If your second 100 is slower than your first, you faded — usually from going out too hard on the curve.</p>';
  } else {
    var a = (target-1.0)/2, z = (target-2.0)/2;
    html += '<p class="ai-note">First 200 m: <b>'+fmtTime(z)+'–'+fmtTime(a)+'</b>. Second 200 m: <b>'+fmtTime(target-a)+'–'+fmtTime(target-z)+'</b> (1–2 s differential). '+
      '300 m mark: about <b>'+fmtTime(target*0.735)+'</b>.</p>';
  }
  box.innerHTML = html;
}
/* v3.50.0: improvement view — earliest vs latest vs best, from the
 * same saved results the PR board and chart read (no second log).
 * Wind-aided marks are left out of the math (the same rule as PRs)
 * and noted as skipped; a single legal result is "log another race".
 * Nothing is pre-filled and nothing is invented — only the athlete's
 * own saved times. */
function improvement(id){
  var e = ev(id);
  var all = byEvent(id);
  var legal = all.filter(isWindLegal);
  var skipped = all.length - legal.length;
  if(legal.length < 2) return { event: e, count: legal.length, skipped: skipped, ready: false };
  var first = legal[0], last = legal[legal.length - 1];
  var best = bests(id).pr;
  var fv = fatOf(first), lv = fatOf(last), bv = fatOf(best);
  var diff = e.kind === 'time' ? fv - lv : lv - fv; /* positive = improved */
  var bestDiff = e.kind === 'time' ? fv - bv : bv - fv;
  var trend = 'flat';
  if(diff > 0.005) trend = 'better';
  else if(diff < -0.005) trend = 'slower';
  return { event: e, count: legal.length, skipped: skipped, ready: true,
    first: first, last: last, best: best,
    firstVal: fv, lastVal: lv, bestVal: bv,
    diff: diff, pct: Math.abs(diff) / fv * 100, bestDiff: bestDiff, trend: trend };
}
function fmtDiff(e, v){ return e.kind === 'time' ? v.toFixed(2) + ' s' : v.toFixed(2) + ' m'; }
function renderImprove(){
  var box = $('tmImprove'); if(!box) return;
  var imp = improvement(current);
  if(!imp.ready){
    box.innerHTML = imp.count === 0
      ? '<p class="tm-improve-note">Log races in this event to see how much you have improved — your first race becomes the starting point.</p>'
      : '<p class="tm-improve-note">One legal race logged — log another race in this event to see your improvement.</p>';
    return;
  }
  var e = imp.event, verb = e.kind === 'time' ? 'faster' : 'farther';
  var dir = imp.trend === 'better' ? 'You are ' + fmtDiff(e, Math.abs(imp.diff)) + ' ' + verb + ' than your first race' :
    imp.trend === 'slower' ? 'You are ' + fmtDiff(e, Math.abs(imp.diff)) + ' ' + (e.kind === 'time' ? 'slower' : 'shorter') + ' than your first race' :
    'About the same as your first race';
  box.innerHTML = '<div class="tm-kpis">' +
    '<div class="tm-kpi"><span>First race</span><b>' + fmtMark(e, imp.firstVal) + '</b><em>' + esc(imp.first.date) + '</em></div>' +
    '<div class="tm-kpi"><span>Latest</span><b>' + fmtMark(e, imp.lastVal) + '</b><em>' + esc(imp.last.date) + '</em></div>' +
    '<div class="tm-kpi"><span>Best</span><b>' + fmtMark(e, imp.bestVal) + '</b><em>' + esc(imp.best.date) + '</em></div>' +
    '<div class="tm-kpi"><span>Improvement</span><b>' + (imp.diff >= 0 ? '+' : '-') + fmtDiff(e, Math.abs(imp.diff)) + '</b><em>' + imp.pct.toFixed(1) + '% ' + verb + '</em></div>' +
    '</div>' +
    '<p class="tm-improve-note">' + dir + ' (' + esc(imp.first.date) + ' → ' + esc(imp.last.date) + '). Best is ' + fmtDiff(e, Math.abs(imp.bestDiff)) + ' ' + verb + ' than your first race.' +
    (imp.skipped ? ' ' + imp.skipped + ' wind-aided result' + (imp.skipped === 1 ? '' : 's') + ' left out of this — they do not count for PRs.' : '') + '</p>';
}
function renderAll(){ renderEventPicker(); renderSummary(); renderList(); drawChart(); renderImprove(); }

/* ---------- actions ---------- */
function addResult(ev0){
  ev0.preventDefault();
  var id = $('tmFormEvent').value, e = ev(id), msg = $('tmMsg');
  var raw = $('tmMark').value, mark = e.kind==='time' ? parseTime(raw) : parseDist(raw);
  if(!isFinite(mark)){ msg.textContent = e.kind==='time' ? 'Type a time like 22.85 or 1:58.32.' : 'Type a mark like 6.42 (metres) or 21-04.75 (feet-inches).'; msg.className='tm-msg bad'; return; }
  var windRaw = $('tmWind').value.trim();
  var r = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2,6),
    event: id, mark: mark,
    timing: e.kind==='time' ? ($('tmHand').checked ? 'hand' : 'fat') : 'fat',
    wind: e.wind && windRaw!=='' ? parseFloat(windRaw) : null,
    indoor: $('tmIndoor').checked,
    date: $('tmDate').value || localDateStr(),
    meet: $('tmMeet').value.trim().slice(0,60)
  };
  var before = bests(id).pr;
  results.push(r); save(LS, results);
  current = id; save('trackAnalyzer.times.event', current);
  var after = bests(id).pr;
  if(after && after.id===r.id){
    msg.innerHTML = before ? '🔥 New PR! ' + fmtMark(e, fatOf(r)) + ' beats ' + fmtMark(e, fatOf(before)) + ' by ' + Math.abs(fatOf(r)-fatOf(before)).toFixed(2) + (e.kind==='time'?' s.':' m.') : '✅ First ' + esc(e.name) + ' result saved — that is your PR to beat.';
  } else if(!isWindLegal(r)){
    msg.textContent = 'Saved as wind-aided (over +2.0 m/s) — it counts in your log but not as a PR.';
  } else msg.textContent = 'Saved.';
  msg.className = 'tm-msg ok';
  $('tmMark').value=''; $('tmWind').value=''; $('tmMeet').value='';
  renderAll();
}

function init(){
  if(!$('tmForm')) return;
  $('tmDate').value = localDateStr();
  renderEventPicker(); renderForm(); renderAll();
  $('tmFormEvent').addEventListener('change', renderForm);
  $('tmEvent').addEventListener('change', function(){ current = this.value; save('trackAnalyzer.times.event', current); $('tmFormEvent').value = current; renderForm(); renderAll(); });
  $('tmForm').addEventListener('submit', addResult);
  $('tmList').addEventListener('click', function(e0){
    var b = e0.target.closest('[data-del]'); if(!b) return;
    results = results.filter(function(r){ return r.id !== b.dataset.del; }); save(LS, results); renderAll();
  });
  $('tmGoalSave').addEventListener('click', function(){
    var e = ev(current), raw = $('tmGoal').value;
    var v = raw.trim()==='' ? null : (e.kind==='time' ? parseTime(raw) : parseDist(raw));
    if(v===null){ delete goals[current]; } else if(isFinite(v)){ goals[current] = v; } else return;
    save(LS_GOALS, goals); renderSummary();
  });
  $('tmExport').addEventListener('click', function(){
    var rows = [['date','event','mark','fat_equivalent','timing','wind_mps','indoor','meet']].concat(
      results.slice().sort(function(a,b){ return a.date<b.date?-1:1; }).map(function(r){
        var e=ev(r.event); return [r.date, e.name, e.kind==='time'?fmtTime(r.mark):r.mark.toFixed(2), e.kind==='time'?fmtTime(fatOf(r)):'', r.timing, r.wind==null?'':r.wind, r.indoor?'yes':'no', r.meet||''];
      }));
    var csv = rows.map(function(row){ return row.map(function(c){ c=String(c); return /[",\n]/.test(c) ? '"'+c.replace(/"/g,'""')+'"' : c; }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download = 'track-results.csv'; a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  });
  var rz; window.addEventListener('resize', function(){ clearTimeout(rz); rz = setTimeout(drawChart, 150); });
  document.querySelectorAll('[data-view="times"]').forEach(function(b){ b.addEventListener('click', function(){ setTimeout(drawChart, 200); }); });
}
/* exposed for tests */
window.TrackTimes = { parseTime:parseTime, parseDist:parseDist, fatOf:fatOf, isWindLegal:isWindLegal, bests:bests, localDateStr:localDateStr,
  /* v3.50.0 */ improvement:improvement, renderImprove:renderImprove, byEvent:byEvent,
  /* v3.48.0: the event list, so the sprint-distance tests can check
   * the 55/60/300 flags directly instead of inferring them. */
  events: EVENTS };
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
