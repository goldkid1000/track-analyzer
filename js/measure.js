/* Track Analyzer — Measure tool (v3.85.0)
 *
 * Walk and mark workout distances (20/40/60m for FEF/EFE, fast-start
 * marks, 60m, 100m, or your own marks) with the phone's GPS. The
 * phone buzzes and flashes when you reach each mark so you can drop
 * a cone there.
 *
 * Honest accuracy: GPS is approximate and can be off by several
 * metres, especially over a short 20m mark. The tool always shows
 * the GPS accuracy the phone reports. A tape measure, football
 * field yard lines, or painted track marks are exact — use those
 * when the mark has to be right.
 *
 * Jitter filtering, in plain words: the tool keeps an anchor point
 * and only adds distance once you have really moved away from it
 * (at least 3m, more when GPS accuracy is poor), so standing still
 * does not rack up fake metres. Fixes with very poor accuracy and
 * impossible jumps are ignored and the status line says so.
 *
 * Distance only — no stopwatch is added. Keep the app open while
 * measuring; a locked screen can pause GPS updates.
 */
(function(){
'use strict';

var EARTH_R = 6371000;
var MAX_ACCURACY_M = 35;   /* fixes worse than this are ignored */
var MIN_STEP_M = 3;        /* smallest real move that adds distance */
var MAX_STEP_M = 8;        /* anchor threshold cap when accuracy is poor */
var MAX_SPEED_MPS = 12;    /* faster than this between fixes = GPS jump */

var PRESETS = {
  fef:    { label: 'FEF / EFE — 20 · 40 · 60m', marks: [20, 40, 60] },
  starts: { label: 'Fast starts — 20 · 25 · 30 · 40m', marks: [20, 25, 30, 40] },
  sixty:  { label: '60m', marks: [60] },
  hundred:{ label: '100m', marks: [100] }
};

/* Exact conversions shown in the table. Feet/inches and yards are
 * worked out from the metres, never typed in by hand twice. */
var TABLE_MARKS = [20, 25, 30, 40, 60, 100];

function haversineM(a, b){
  var dLat = (b.lat - a.lat) * Math.PI / 180;
  var dLon = (b.lon - a.lon) * Math.PI / 180;
  var la1 = a.lat * Math.PI / 180;
  var la2 = b.lat * Math.PI / 180;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(la1) * Math.cos(la2) *
          Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * EARTH_R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function feetInches(m){
  var totalIn = m * 39.3700787;
  var ft = Math.floor(totalIn / 12);
  var inch = Math.round(totalIn - ft * 12);
  if(inch === 12){ ft += 1; inch = 0; }
  return { ft: ft, inch: inch };
}
function yards(m){ return m * 1.0936133; }

/* "20.0 m · 65 ft 7 in · 21.9 yd" */
function formatDistance(m){
  if(!isFinite(m) || m < 0) m = 0;
  var fi = feetInches(m);
  return m.toFixed(1) + ' m · ' + fi.ft + ' ft ' + fi.inch + ' in · ' +
         yards(m).toFixed(1) + ' yd';
}
/* Table line: "20m = 65 ft 7 in, about 22 yd" */
function tableLine(m){
  var fi = feetInches(m);
  return m + 'm = ' + fi.ft + ' ft ' + fi.inch + ' in, about ' +
         Math.round(yards(m)) + ' yd';
}

/* Custom marks typed by the user: "20, 40, 60" or "20 40 60".
 * Keeps whole/decimal metres from 1 to 1000, sorted, no repeats. */
function parseMarks(text){
  var out = [];
  String(text == null ? '' : text).split(/[\s,;]+/).forEach(function(part){
    if(!part) return;
    var n = Number(part);
    if(isFinite(n) && n >= 1 && n <= 1000 && out.indexOf(n) === -1) out.push(n);
  });
  return out.sort(function(a, b){ return a - b; });
}

function cleanMarks(marks){
  var out = [];
  (marks || []).forEach(function(n){
    n = Number(n);
    if(isFinite(n) && n >= 1 && n <= 1000 && out.indexOf(n) === -1) out.push(n);
  });
  return out.sort(function(a, b){ return a - b; });
}

/* Walk tracker. Feed it GPS fixes; it filters jitter and reports
 * total distance, marks reached, and the next mark. */
function createTracker(marks){
  var state = {
    marks: cleanMarks(marks),
    total: 0,
    anchor: null,      /* last point distance was counted from */
    lastFix: null,     /* last accepted fix, for jump checks */
    accuracy: null,
    reached: [],       /* marks already buzzed */
    started: false
  };
  function nextMark(){
    for(var i = 0; i < state.marks.length; i++){
      if(state.reached.indexOf(state.marks[i]) === -1) return state.marks[i];
    }
    return null;
  }
  function snapshot(accepted, reason, newlyReached){
    var next = nextMark();
    return {
      accepted: accepted,
      reason: reason || '',
      total: state.total,
      accuracy: state.accuracy,
      reached: state.reached.slice(),
      newlyReached: newlyReached || [],
      next: next,
      left: next == null ? 0 : Math.max(0, next - state.total),
      done: next == null && state.marks.length > 0
    };
  }
  function addFix(fix){
    if(!fix || !isFinite(fix.lat) || !isFinite(fix.lon))
      return snapshot(false, 'bad-fix');
    var acc = isFinite(fix.accuracy) && fix.accuracy > 0 ? fix.accuracy : null;
    if(acc != null) state.accuracy = acc;
    if(acc != null && acc > MAX_ACCURACY_M)
      return snapshot(false, 'poor-accuracy');
    var point = { lat: fix.lat, lon: fix.lon };
    var when = isFinite(fix.timestamp) ? fix.timestamp : null;
    if(!state.anchor){
      state.anchor = point;
      state.lastFix = { point: point, when: when };
      state.started = true;
      return snapshot(true, 'start');
    }
    /* Impossible jump: far away, too fast. Ignore it and keep the
     * anchor, so one bad fix cannot add fake distance. */
    if(state.lastFix && when != null && state.lastFix.when != null){
      var dt = (when - state.lastFix.when) / 1000;
      var jump = haversineM(state.lastFix.point, point);
      if(dt > 0 && jump / dt > MAX_SPEED_MPS && jump > MAX_STEP_M)
        return snapshot(false, 'jump');
      if(dt <= 0 && jump > MAX_STEP_M)
        return snapshot(false, 'jump');
    }
    state.lastFix = { point: point, when: when };
    var step = haversineM(state.anchor, point);
    var threshold = MIN_STEP_M;
    if(acc != null) threshold = Math.max(MIN_STEP_M, Math.min(MAX_STEP_M, acc * 0.4));
    if(step < threshold) return snapshot(true, 'still');
    state.total += step;
    state.anchor = point;
    var newly = [];
    state.marks.forEach(function(mark){
      if(state.total >= mark && state.reached.indexOf(mark) === -1){
        state.reached.push(mark);
        newly.push(mark);
      }
    });
    return snapshot(true, newly.length ? 'mark' : 'moved', newly);
  }
  return {
    addFix: addFix,
    snapshot: function(){ return snapshot(true, ''); },
    getMarks: function(){ return state.marks.slice(); }
  };
}

function errorText(err){
  var code = err && err.code;
  if(code === 1) return 'Location is off for this app. Allow location in your phone settings, then tap Start measuring again. Nothing is measured without it.';
  if(code === 2) return 'GPS cannot find you right now. Go outside, away from buildings, wait a few seconds, then tap Start measuring again.';
  if(code === 3) return 'GPS took too long to answer. Wait a few seconds outside, then tap Start measuring again.';
  if(err && err.kind === 'unsupported') return 'This browser cannot use GPS. Open Track Analyzer in Safari or Chrome on your phone, or measure with field yard lines or a tape measure.';
  if(err && err.kind === 'insecure') return 'GPS only works on the secure https link. Open Track Analyzer from its https address, then tap Start measuring.';
  return 'GPS stopped. Tap Start measuring to try again, or measure with field yard lines or a tape measure.';
}

/* ---------------- Page wiring ---------------- */
var els = {};
var tracker = createTracker(PRESETS.fef.marks);
var watchId = null;
var soundOn = true;
var audioCtx = null;
var flashTimer = null;

function $(id){ return typeof document !== 'undefined' ? document.getElementById(id) : null; }
function reducedMotion(){
  try{
    return typeof window !== 'undefined' && window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }catch(e){ return false; }
}
function setStatus(text){ if(els.status) els.status.textContent = text; }

function renderMarks(snap){
  if(!els.markList) return;
  var marks = tracker.getMarks();
  els.markList.innerHTML = marks.map(function(mark){
    var done = snap.reached.indexOf(mark) !== -1;
    var isNext = snap.next === mark;
    return '<li class="measure-mark' + (done ? ' is-done' : '') +
      (isNext ? ' is-next' : '') + '">' +
      '<span class="measure-mark-box" aria-hidden="true">' + (done ? '✓' : '') + '</span>' +
      '<span>' + mark + 'm' + (done ? ' — mark reached, drop a cone' :
        isNext ? ' — next mark' : '') + '</span></li>';
  }).join('');
}
function render(snap){
  if(els.readout) els.readout.textContent = snap.total.toFixed(1) + ' m';
  if(els.readoutSub) els.readoutSub.textContent = formatDistance(snap.total);
  if(els.next){
    els.next.textContent = snap.done
      ? 'All marks reached. Tap Stop, or Reset to measure again.'
      : snap.next == null
        ? 'Pick marks above, then tap Start measuring.'
        : 'Next mark: ' + snap.next + 'm — ' + snap.left.toFixed(1) + ' m to go';
  }
  if(els.accuracy){
    els.accuracy.textContent = snap.accuracy == null
      ? 'GPS accuracy: waiting for GPS…'
      : 'GPS accuracy: about ±' + Math.round(snap.accuracy) +
        ' m — approximate, not exact';
  }
  renderMarks(snap);
}
function flash(){
  if(!els.panel) return;
  var cls = reducedMotion() ? 'measure-hit-static' : 'measure-flash';
  els.panel.classList.add(cls);
  if(flashTimer) clearTimeout(flashTimer);
  flashTimer = setTimeout(function(){
    els.panel.classList.remove('measure-flash');
    els.panel.classList.remove('measure-hit-static');
  }, reducedMotion() ? 2500 : 900);
}
function beep(){
  if(!soundOn) return;
  try{
    var AC = typeof window !== 'undefined' &&
      (window.AudioContext || window.webkitAudioContext);
    if(!AC) return;
    if(!audioCtx) audioCtx = new AC();
    if(audioCtx.state === 'suspended' && audioCtx.resume) audioCtx.resume();
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.25);
  }catch(e){ /* sound is a bonus; buzz and flash still fire */ }
}
function buzz(){
  try{
    if(typeof navigator !== 'undefined' && navigator.vibrate)
      navigator.vibrate([200, 80, 200]);
  }catch(e){}
}
function celebrate(mark){
  buzz();
  beep();
  flash();
  setStatus(mark + 'm reached — drop a cone here. GPS is approximate, so check the mark if it has to be exact.');
}

function onFix(pos){
  var c = (pos && pos.coords) || {};
  var snap = tracker.addFix({
    lat: c.latitude, lon: c.longitude,
    accuracy: c.accuracy, timestamp: pos && pos.timestamp
  });
  render(snap);
  if(snap.reason === 'start')
    setStatus('GPS locked. Walk in a straight line. Keep the app open — a locked screen can pause GPS.');
  else if(snap.reason === 'poor-accuracy')
    setStatus('GPS is weak here (about ±' + Math.round(snap.accuracy || 0) +
      ' m), so that fix was ignored. Keep walking outside and it should sharpen up.');
  else if(snap.reason === 'jump')
    setStatus('GPS jumped, so that fix was ignored. Keep walking — the distance did not change.');
  if(snap.newlyReached.length) celebrate(snap.newlyReached[snap.newlyReached.length - 1]);
  if(snap.done) stopMeasuring('All marks reached. Tap Reset to measure again.');
}
function onError(err){
  stopWatch();
  setButtons(false);
  setStatus(errorText(err));
}
function stopWatch(){
  if(watchId != null && typeof navigator !== 'undefined' &&
     navigator.geolocation && navigator.geolocation.clearWatch){
    try{ navigator.geolocation.clearWatch(watchId); }catch(e){}
  }
  watchId = null;
}
function setButtons(running){
  if(els.start) els.start.disabled = !!running;
  if(els.stop) els.stop.disabled = !running;
}
function startMeasuring(){
  if(typeof navigator === 'undefined' || !navigator.geolocation ||
     !navigator.geolocation.watchPosition){
    setStatus(errorText({ kind: 'unsupported' }));
    return;
  }
  if(typeof location !== 'undefined' && location.protocol === 'http:' &&
     location.hostname !== 'localhost' && location.hostname !== '127.0.0.1'){
    setStatus(errorText({ kind: 'insecure' }));
    return;
  }
  stopWatch();
  tracker = createTracker(tracker.getMarks());
  render(tracker.snapshot());
  setButtons(true);
  setStatus('Finding GPS… stand at your start line. Allow location if your phone asks.');
  try{
    watchId = navigator.geolocation.watchPosition(onFix, onError, {
      enableHighAccuracy: true, maximumAge: 1000, timeout: 15000
    });
  }catch(e){
    setButtons(false);
    setStatus(errorText(e));
  }
}
function stopMeasuring(message){
  stopWatch();
  setButtons(false);
  if(message) setStatus(message);
}
function resetMeasuring(){
  stopWatch();
  tracker = createTracker(tracker.getMarks());
  setButtons(false);
  render(tracker.snapshot());
  setStatus('Reset. Stand at your start line, then tap Start measuring.');
}
function setMarks(marks, label){
  var clean = cleanMarks(marks);
  if(!clean.length){
    setStatus('Type marks in metres first — for example 20, 40, 60 — then tap Use my marks.');
    return;
  }
  stopWatch();
  tracker = createTracker(clean);
  setButtons(false);
  render(tracker.snapshot());
  setStatus('Marks set: ' + clean.join('m, ') + 'm' +
    (label ? ' (' + label + ')' : '') +
    '. Stand at your start line, then tap Start measuring.');
}

function init(){
  els = {
    panel: $('measureTool'), status: $('measureStatus'),
    readout: $('measureReadout'), readoutSub: $('measureReadoutSub'),
    next: $('measureNext'), accuracy: $('measureAccuracy'),
    markList: $('measureMarkList'), start: $('measureStart'),
    stop: $('measureStop'), reset: $('measureReset'),
    custom: $('measureCustom'), customBtn: $('measureCustomBtn'),
    sound: $('measureSound')
  };
  if(!els.panel) return;
  render(tracker.snapshot());
  setButtons(false);
  if(els.start) els.start.addEventListener('click', startMeasuring);
  if(els.stop) els.stop.addEventListener('click', function(){
    stopMeasuring('Stopped. Your marks stay checked above. Tap Reset to measure again.');
  });
  if(els.reset) els.reset.addEventListener('click', resetMeasuring);
  if(els.customBtn) els.customBtn.addEventListener('click', function(){
    setMarks(parseMarks(els.custom ? els.custom.value : ''), 'your marks');
  });
  if(els.sound) els.sound.addEventListener('click', function(){
    soundOn = !soundOn;
    els.sound.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    els.sound.textContent = 'Sound: ' + (soundOn ? 'on' : 'off');
  });
  var presetBtns = document.querySelectorAll ?
    document.querySelectorAll('[data-measure-preset]') : [];
  Array.prototype.forEach.call(presetBtns, function(btn){
    btn.addEventListener('click', function(){
      var key = btn.getAttribute('data-measure-preset');
      var preset = PRESETS[key];
      if(!preset) return;
      Array.prototype.forEach.call(presetBtns, function(b){
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      setMarks(preset.marks, preset.label);
    });
  });
}
if(typeof document !== 'undefined'){
  if(document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init);
  else init();
}

window.TrackMeasure = {
  PRESETS: PRESETS,
  TABLE_MARKS: TABLE_MARKS,
  haversineM: haversineM,
  formatDistance: formatDistance,
  tableLine: tableLine,
  parseMarks: parseMarks,
  createTracker: createTracker,
  errorText: errorText,
  startMeasuring: startMeasuring,
  stopMeasuring: stopMeasuring,
  resetMeasuring: resetMeasuring,
  setMarks: setMarks,
  _test: { MAX_ACCURACY_M: MAX_ACCURACY_M, MIN_STEP_M: MIN_STEP_M }
};
})();
