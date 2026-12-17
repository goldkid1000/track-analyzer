/* Track Analyzer — Measure tool (v3.94.0: realtime GPS + camera + coach wickets)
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
  hundred:{ label: '100m', marks: [100] },
  realtime:{ label: 'Realtime GPS — 30 · 40 · 100 · 150 · 200m', marks: [30, 40, 100, 150, 200] }
};

/* Exact conversions shown in the table. Feet/inches and yards are
 * worked out from the metres, never typed in by hand twice. */
var TABLE_MARKS = [20, 25, 30, 40, 60, 100, 150, 200];

/* Coach wicket setup (v3.90.0) — GREEN table only, exactly as
 * the coach sheet reads. Coach text: from the start line measure
 * 6.5m to wicket 1, then set up the table; 2-point start,
 * 4-step run-up over wicket 1; rolled towels, t-shirts or disc
 * cones; 6 to 9 wickets.
 * Two different zeroes, labelled, never mixed:
 *  - tapeZero: coach sheet "Actual Distance" from tape at zero.
 *  - fromStart: coach 6.50m to wicket 1, then each later gap
 *    added. Wicket 2 = 6.50 + 1.51, and so on.
 * If the coach meant tape zero to be the start line, the two
 * columns differ — ask coach. The app shows both, plainly. */
var WICKET_START_TO_FIRST_M = 6.5;
var WICKET_SPACING_M = [1.51, 1.51, 1.51, 1.58, 1.58, 1.58, 1.65, 1.65, 1.65];
var WICKET_TAPE_ZERO_M = [1.51, 3.02, 4.53, 6.11, 7.69, 9.27, 10.92, 12.57, 14.22];
function round2(n){ return Math.round(n * 100) / 100; }
function coachWickets(count){
  var n = Math.round(Number(count));
  if(!isFinite(n)) n = 9;
  n = Math.max(6, Math.min(9, n));
  var rows = [], fromStart = WICKET_START_TO_FIRST_M;
  for(var i = 0; i < n; i++){
    if(i > 0) fromStart = round2(fromStart + WICKET_SPACING_M[i]);
    rows.push({
      wicket: i + 1,
      spacing: WICKET_SPACING_M[i],
      tapeZero: WICKET_TAPE_ZERO_M[i],
      fromStart: round2(fromStart)
    });
  }
  return rows;
}
/* Camera check of a placed wicket: nearest coach mark and how
 * far off the estimate is. Estimate only — never exact. */
function wicketCheck(estimatedM, count){
  if(!(estimatedM > 0)) return { ok: false };
  var rows = coachWickets(count), best = null;
  rows.forEach(function(r){
    var d = estimatedM - r.fromStart;
    if(!best || Math.abs(d) < Math.abs(best.diff)) best = { row: r, diff: round2(d) };
  });
  return { ok: true, wicket: best.row.wicket, expected: best.row.fromStart,
    estimated: round2(estimatedM), diff: best.diff };
}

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

function accuracyQuality(acc){
  if(acc == null || !isFinite(acc)) return { label: 'waiting', text: 'GPS accuracy: waiting for GPS…' };
  var a = Math.round(acc);
  if(acc > MAX_ACCURACY_M) return { label: 'poor', text: 'GPS accuracy: about ±' + a + ' m — poor, fix ignored. Go outside and wait.' };
  if(acc <= 10) return { label: 'good', text: 'GPS accuracy: about ±' + a + ' m — good for cone marks, still approximate. Tape is exact.' };
  if(acc <= 20) return { label: 'fair', text: 'GPS accuracy: about ±' + a + ' m — fair. Marks can be off by several metres.' };
  return { label: 'weak', text: 'GPS accuracy: about ±' + a + ' m — weak. Wait for ±10m or better if you can.' };
}
function formatSpeed(mps){
  if(mps == null || !isFinite(mps) || mps < 0) return 'Speed: waiting for GPS…';
  return 'Speed: ' + mps.toFixed(1) + ' m/s · ' + (mps * 3.6).toFixed(1) + ' km/h · ' + (mps * 2.23694).toFixed(1) + ' mph (GPS estimate)';
}

/* Calibration, like a measuring wheel: roll/walk a KNOWN distance
 * (painted 100m start-to-finish, tape line) and compare. Correction
 * = known / GPS reading. It fixes steady scale error only; it does
 * not make GPS exact and does not fix drift/jumps. */
function calibrationFactor(knownM, gpsM){
  knownM = Number(knownM); gpsM = Number(gpsM);
  if(!(knownM >= 10 && knownM <= 1000) || !(gpsM >= 5)) return null;
  var f = knownM / gpsM;
  if(f < 0.7 || f > 1.4) return null; /* too far off: re-walk it */
  return Math.round(f * 1000) / 1000;
}
function calibratedDistance(rawM, factor){
  if(!isFinite(rawM)) return 0;
  return factor && isFinite(factor) ? rawM * factor : rawM;
}
function confidenceText(accuracy, factor){
  var q = accuracyQuality(accuracy);
  if(q.label === 'waiting') return 'Confidence: waiting for GPS.';
  if(q.label === 'poor') return 'Confidence: low — GPS poor, fix ignored. Painted lines or tape win.';
  var base = q.label === 'good' ? 'Confidence: fair for cone marks' :
    q.label === 'fair' ? 'Confidence: rough' : 'Confidence: low';
  return base + (factor ? ', calibrated on a known distance. Still approximate.' :
    ', not calibrated. Walk a known painted distance to calibrate. Still approximate.');
}
/* Tape / wheel manual entry: user-measured real distance. */
function manualEntry(kind, metres){
  metres = Number(metres);
  if(!(metres > 0 && metres <= 1000)) return null;
  return { kind: kind === 'wheel' ? 'wheel' : 'tape', metres: Math.round(metres * 100) / 100,
    text: (kind === 'wheel' ? 'Measuring wheel' : 'Tape') + ': ' + metres.toFixed(2) +
      ' m — ' + (kind === 'wheel' ? 'wheel is about 1% on smooth track if calibrated; check on a known line.' : 'tape from the line edge is the real mark.') };
}

/* Walk tracker. Feed it GPS fixes; it filters jitter and reports
 * total distance, marks reached, and the next mark. */
function createTracker(marks, factor){
  var state = {
    marks: cleanMarks(marks),
    total: 0,
    anchor: null,      /* last point distance was counted from */
    lastFix: null,     /* last accepted fix, for jump checks */
    accuracy: null,
    reached: [],       /* marks already buzzed */
    started: false,
    smooth: null,      /* smoothed position (accuracy-weighted) */
    startPoint: null,  /* where the walk began, for straight guidance */
    dirPoint: null,    /* a point ~10m in, sets the walk direction */
    speedMps: null,    /* phone GPS speed, or derived from counted steps */
    manualMarks: [],   /* Mark-this-spot taps */
    factor: factor && isFinite(factor) ? factor : null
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
      total: calibratedDistance(state.total, state.factor),
      rawTotal: state.total,
      factor: state.factor,
      accuracy: state.accuracy,
      reached: state.reached.slice(),
      newlyReached: newlyReached || [],
      next: next,
      left: next == null ? 0 : Math.max(0, next - calibratedDistance(state.total, state.factor)),
      done: next == null && state.marks.length > 0,
      speedMps: state.speedMps,
      manualMarks: state.manualMarks.slice(),
      guidance: straightGuidance(state)
    };
  }
  function addFix(fix){
    if(!fix || !isFinite(fix.lat) || !isFinite(fix.lon))
      return snapshot(false, 'bad-fix');
    var acc = isFinite(fix.accuracy) && fix.accuracy > 0 ? fix.accuracy : null;
    if(acc != null) state.accuracy = acc;
    if(isFinite(fix.speed) && fix.speed >= 0 && fix.speed <= MAX_SPEED_MPS) state.speedMps = fix.speed;
    if(acc != null && acc > MAX_ACCURACY_M)
      return snapshot(false, 'poor-accuracy');
    var point = { lat: fix.lat, lon: fix.lon };
    var when = isFinite(fix.timestamp) ? fix.timestamp : null;
    if(!state.anchor){
      state.anchor = point;
      state.anchorWhen = when;
      state.smooth = point;
      state.startPoint = point;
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
    /* Smoothing: blend each fix toward the last smoothed point,
     * trusting accurate fixes more. Standing wobble shrinks. */
    if(state.smooth){
      var w = acc == null ? 0.8 : Math.max(0.65, Math.min(0.95, 6 / acc));
      point = { lat: state.smooth.lat + (point.lat - state.smooth.lat) * w,
                lon: state.smooth.lon + (point.lon - state.smooth.lon) * w };
    }
    state.smooth = point;
    if(!state.dirPoint && state.startPoint &&
       haversineM(state.startPoint, point) >= 6) state.dirPoint = point;
    var step = haversineM(state.anchor, point);
    var threshold = MIN_STEP_M;
    if(acc != null) threshold = Math.max(MIN_STEP_M, Math.min(MAX_STEP_M, acc * 0.4));
    /* Near the next mark, count in finer steps so the buzz is not
     * a whole threshold (up to 8m at poor accuracy) late. */
    var upcoming = nextMark();
    var calTotal = calibratedDistance(state.total, state.factor);
    if(upcoming != null && upcoming - calTotal < threshold)
      threshold = Math.max(0.8, upcoming - calTotal);
    if(step < threshold){
      if(!(isFinite(fix.speed) && fix.speed >= 0)) state.speedMps = 0;
      return snapshot(true, 'still');
    }
    if(!(isFinite(fix.speed) && fix.speed >= 0 && fix.speed <= MAX_SPEED_MPS)){
      var anchorDt = state.anchorWhen != null && when != null ? (when - state.anchorWhen) / 1000 : null;
      if(anchorDt > 0) state.speedMps = Math.min(MAX_SPEED_MPS, step / anchorDt);
    }
    state.total += step;
    state.anchor = point;
    state.anchorWhen = when;
    var newly = [];
    state.marks.forEach(function(mark){
      if(calibratedDistance(state.total, state.factor) >= mark && state.reached.indexOf(mark) === -1){
        state.reached.push(mark);
        newly.push(mark);
      }
    });
    return snapshot(true, newly.length ? 'mark' : 'moved', newly);
  }
  return {
    addFix: addFix,
    snapshot: function(){ return snapshot(true, ''); },
    getMarks: function(){ return state.marks.slice(); },
    markNow: function(){
      var entry = { total: Math.round(calibratedDistance(state.total, state.factor) * 10) / 10,
        accuracy: state.accuracy, speedMps: state.speedMps };
      state.manualMarks.push(entry);
      return entry;
    }
  };
}

/* Walk-straight guidance: how far sideways from the line you
 * started on. Plain words, only once you are ~10m in. */
function straightGuidance(state){
  if(!state.startPoint || !state.dirPoint || !state.smooth) return '';
  var a = state.startPoint, b = state.dirPoint, p = state.smooth;
  var kx = 111320 * Math.cos(a.lat * Math.PI / 180), ky = 110540;
  var bx = (b.lon - a.lon) * kx, by = (b.lat - a.lat) * ky;
  var px = (p.lon - a.lon) * kx, py = (p.lat - a.lat) * ky;
  var len = Math.sqrt(bx * bx + by * by);
  if(len < 5) return '';
  var side = (bx * py - by * px) / len; /* + = left of direction */
  if(Math.abs(side) < 1.0) return 'Walking straight. Keep going.';
  return 'You drifted about ' + Math.abs(side).toFixed(0) + 'm to the ' +
    (side > 0 ? 'left' : 'right') + '. Angle back ' +
    (side > 0 ? 'right' : 'left') + ' a little.';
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
  if(els.accuracy) els.accuracy.textContent = accuracyQuality(snap.accuracy).text;
  if(els.speed) els.speed.textContent = formatSpeed(snap.speedMps);
  if(els.confidence) els.confidence.textContent = confidenceText(snap.accuracy, snap.factor) +
    (snap.factor ? ' Correction x' + snap.factor.toFixed(3) + ' (raw GPS ' + snap.rawTotal.toFixed(1) + ' m).' : '');
  if(els.manualList){
    els.manualList.innerHTML = (snap.manualMarks || []).map(function(mm, i){
      return '<li class="measure-mark is-done"><span class="measure-mark-box" aria-hidden="true">✓</span><span>Marked spot ' +
        (i + 1) + ': ' + mm.total.toFixed(1) + ' m' +
        (mm.accuracy != null ? ' · GPS ±' + Math.round(mm.accuracy) + ' m' : '') +
        ' — approximate</span></li>';
    }).join('');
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
      navigator.vibrate([300, 100, 300, 100, 500]);
  }catch(e){}
}
var voiceOn = true;
var calibFactor = null;
try{ var _cf = typeof localStorage !== 'undefined' && localStorage.getItem('trackMeasureCalibV1'); if(_cf){ var _n = Number(_cf); calibFactor = (_n >= 0.7 && _n <= 1.4) ? _n : null; } }catch(e){}
function speakMark(mark){
  if(!voiceOn) return;
  try{
    if(typeof window !== 'undefined' && window.speechSynthesis &&
       typeof SpeechSynthesisUtterance !== 'undefined'){
      var u = new SpeechSynthesisUtterance(mark + ' metres. Drop a cone.');
      u.rate = 1.05;
      window.speechSynthesis.speak(u);
    }
  }catch(e){}
}
function celebrate(mark){
  buzz();
  beep();
  speakMark(mark);
  flash();
  setStatus(mark + 'm reached — drop a cone here. GPS is approximate, so check the mark if it has to be exact.');
}

function onFix(pos){
  var c = (pos && pos.coords) || {};
  var snap = tracker.addFix({
    lat: c.latitude, lon: c.longitude,
    accuracy: c.accuracy, speed: c.speed, timestamp: pos && pos.timestamp
  });
  render(snap);
  if(snap.reason === 'start')
    setStatus('GPS locked. Walk in a straight line. Keep the app open — a locked screen can pause GPS.');
  else if(snap.reason === 'poor-accuracy')
    setStatus('GPS is weak here (about ±' + Math.round(snap.accuracy || 0) +
      ' m), so that fix was ignored. Keep walking outside and it should sharpen up.');
  else if(snap.reason === 'jump')
    setStatus('GPS jumped, so that fix was ignored. Keep walking — the distance did not change.');
  else if(snap.reason === 'moved' && snap.guidance)
    setStatus(snap.guidance + ' Next mark ' + (snap.next == null ? 'done' : snap.next + 'm') + '.');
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
  if(els.markNow) els.markNow.disabled = !running;
}
function markThisSpot(){
  var entry = tracker.markNow();
  render(tracker.snapshot());
  buzz(); beep(); flash();
  setStatus('Marked this spot at ' + entry.total.toFixed(1) + ' m. GPS approximate' +
    (entry.accuracy != null ? ' (±' + Math.round(entry.accuracy) + ' m)' : '') +
    '. Drop a cone here. Painted lines or tape are exact.');
}
function applyCalibration(){
  var knownEl = $('measureCalibKnown'), gpsEl = $('measureCalibGps');
  var known = knownEl ? Number(knownEl.value) : NaN;
  var gps = gpsEl && gpsEl.value ? Number(gpsEl.value) : tracker.snapshot().rawTotal;
  var f = calibrationFactor(known, gps);
  var out = $('measureCalibStatus');
  if(f == null){
    if(out) out.textContent = 'Calibration not saved. Walk a known painted distance first (10m or more, like the painted 100m), keep GPS running, then tap Calibrate at the far line. If GPS was way off, walk it again.';
    return;
  }
  calibFactor = f;
  try{ localStorage.setItem('trackMeasureCalibV1', String(f)); }catch(e){}
  tracker = createTracker(tracker.getMarks(), calibFactor);
  render(tracker.snapshot());
  if(out) out.textContent = 'Calibrated: known ' + known.toFixed(1) + ' m, GPS read ' + gps.toFixed(1) +
    ' m, correction x' + f.toFixed(3) + '. Live distance now uses it. Still approximate — drift can still move marks. Painted lines or tape win.';
}
function clearCalibration(){
  calibFactor = null;
  try{ localStorage.removeItem('trackMeasureCalibV1'); }catch(e){}
  tracker = createTracker(tracker.getMarks(), null);
  render(tracker.snapshot());
  var out = $('measureCalibStatus');
  if(out) out.textContent = 'Calibration cleared. Live distance is raw GPS again, approximate.';
}
function showManualEntry(){
  var kindEl = $('measureManualKind'), mEl = $('measureManualMetres'), out = $('measureManualStatus');
  var e = manualEntry(kindEl ? kindEl.value : 'tape', mEl ? mEl.value : NaN);
  if(out) out.textContent = e ? e.text + ' Mark from the start-line edge nearest you: race distance is from the far edge of the start line to the near edge of the finish line.' :
    'Type the tape or wheel distance in metres first.';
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
  tracker = createTracker(tracker.getMarks(), calibFactor);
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
  tracker = createTracker(tracker.getMarks(), calibFactor);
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
  tracker = createTracker(clean, calibFactor);
  setButtons(false);
  render(tracker.snapshot());
  setStatus('Marks set: ' + clean.join('m, ') + 'm' +
    (label ? ' (' + label + ')' : '') +
    '. Stand at your start line, then tap Start measuring.');
}


/* ---------------- Camera measure (v3.88.0) ----------------
 * Tap points on a live camera view or a frozen photo. First tap
 * two points whose real distance you know (one lane width is
 * 1.22m, football yard lines are 5 yd = 4.57m apart, or type a
 * cone distance you measured), then tap the two points you want
 * to measure. The estimate corrects a little for perspective:
 * points higher in the picture are farther away, so the same
 * real distance looks smaller there.
 *
 * Honest accuracy: this is an estimate, not AR and not exact.
 * It depends on your calibration taps and the camera angle.
 * A tape measure or painted track marks are exact. WebXR is
 * only mentioned when the phone really supports it; the tap
 * photo way always works as the fallback. */
var CAM_REFS = {
  lane:  { label: 'One lane width — 1.22m', metres: 1.22 },
  yard5: { label: 'Football lines, 5 yd apart — 4.57m', metres: 4.572 },
  yard10:{ label: 'Football lines, 10 yd apart — 9.14m', metres: 9.144 }
};
function pxDist(a, b, aspect){
  /* Picture fractions: x spans the width, y the height, so a
   * fraction of width is not the same pixels as a fraction of
   * height. Scale dx by the stage aspect (width/height) or
   * horizontal vs vertical distances are compared wrongly. */
  var asp = aspect > 0 ? aspect : 1;
  var dx = (b.x - a.x) * asp, dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}
function segAngleDeg(a, b, aspect){
  var asp = aspect > 0 ? aspect : 1;
  return Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x) * asp) * 180 / Math.PI;
}
/* Ground-plane model (v3.88.0 correctness audit). With a horizon
 * tap (where the lane lines meet far away), each picture point
 * maps to ground coordinates: depth from how far below the
 * horizon it sits, sideways from how far off centre it sits.
 * A typical phone focal length is assumed, the known distance
 * sets the scale, and the confidence range is widened by
 * re-running the maths with the horizon tap and focal length
 * nudged — so the range shows how sensitive the answer is.
 * Without a horizon tap this falls back to the old picture-size
 * ratio, which is only fair when the known distance points the
 * same way as the measured one at about the same distance. */
var CAM_FOCAL = 0.9; /* focal length in picture-height units, typical phone */
function groundPoint(pt, horizonY, aspect, focal){
  var dv = pt.y - horizonY;
  if(!(dv > 0.004)) return null;
  var pitch = Math.atan((0.5 - horizonY) / focal);
  var depth = (focal / dv - Math.sin(pitch) * Math.cos(pitch)) / Math.cos(pitch);
  var side = (pt.x - 0.5) * (aspect > 0 ? aspect : 1) / dv;
  return { depth: depth, side: side };
}
function groundEstimate(refA, refB, refMetres, a, b, horizonY, aspect, focal){
  var g = function(pt){ return groundPoint(pt, horizonY, aspect, focal); };
  var rA = g(refA), rB = g(refB), gA = g(a), gB = g(b);
  if(!rA || !rB || !gA || !gB) return null;
  var dist = function(p, q){
    var dd = q.depth - p.depth, ds = q.side - p.side;
    return Math.sqrt(dd * dd + ds * ds);
  };
  var refUnit = dist(rA, rB);
  if(!(refUnit > 0)) return null;
  return dist(gA, gB) * (refMetres / refUnit);
}
function cameraEstimate(refA, refB, refMetres, a, b, opts){
  opts = opts || {};
  var aspect = opts.aspect > 0 ? opts.aspect : 1;
  var warnings = [];
  if(!refA || !refB || !a || !b) return { ok: false, metres: 0, warnings: ['Tap all the points first.'] };
  if(!(refMetres > 0) || refMetres > 1000)
    return { ok: false, metres: 0, warnings: ['Type the real distance between your first 2 taps, in metres.'] };
  var refPx = pxDist(refA, refB, aspect), px = pxDist(a, b, aspect);
  if(refPx < 0.02) return { ok: false, metres: 0, warnings: ['Your first 2 taps are too close together. Tap two points farther apart.'] };
  if(px < 0.005) return { ok: false, metres: 0, warnings: ['Your last 2 taps are too close together.'] };
  var angleGap = Math.abs(segAngleDeg(refA, refB, aspect) - segAngleDeg(a, b, aspect));
  var horizonY = isFinite(opts.horizonY) ? opts.horizonY : null;
  var minY = Math.min(refA.y, refB.y, a.y, b.y);
  if(horizonY != null && horizonY < minY - 0.004){
    var metres = groundEstimate(refA, refB, refMetres, a, b, horizonY, aspect, CAM_FOCAL);
    if(metres != null && isFinite(metres)){
      /* Sensitivity range: horizon tap nudged, focal varied. */
      var variants = [metres];
      [-0.015, 0.015].forEach(function(dy){
        [0.8, 0.9, 1.0].forEach(function(f){
          var v = groundEstimate(refA, refB, refMetres, a, b, horizonY + dy, aspect, f);
          if(v != null && isFinite(v) && v > 0) variants.push(v);
        });
      });
      var low = Math.min.apply(null, variants), high = Math.max.apply(null, variants);
      var plusMinus = Math.min(metres, Math.max(metres - low, high - metres, metres * 0.07));
      if(angleGap > 35)
        warnings.push('Your known distance points a different way from the measured one, so this estimate is rough. A known distance pointing the same way (football lines along the track) works best.');
      if(metres > 400) warnings.push('That is a very long distance for one photo. Check your calibration taps.');
      if(plusMinus > metres * 0.35)
        warnings.push('The far point is too close to the horizon in this photo, so the range is wide. Measure in shorter pieces (about 20m at a time), stand higher or farther back, and calibrate with a known distance pointing the same way.');
      return { ok: true, metres: metres, factor: 1, warnings: warnings,
        plusMinus: plusMinus, low: Math.max(0, metres - plusMinus),
        high: metres + plusMinus, pct: metres > 0 ? plusMinus / metres : 0,
        groundModel: true, angleGap: angleGap };
    }
    warnings.push('The horizon tap did not work with these points, so this is the rough picture-size estimate. Tap the horizon where the lane lines meet far away.');
  }
  var refMidY = Math.max(0.05, (refA.y + refB.y) / 2);
  var midY = Math.max(0.05, (a.y + b.y) / 2);
  var factor = refMidY / midY;
  if(factor > 2 || factor < 0.5){
    warnings.push('The points you measured are much nearer or farther than your calibration points, so this estimate is rough. Calibrate at about the same distance for a better guess.');
    factor = Math.max(0.5, Math.min(2, factor));
  }
  if(angleGap > 35)
    warnings.push('Your known distance points a different way from the measured one (for example lane width across, measuring down the track). Picture size alone cannot measure down the track — tap the horizon as the last point, or calibrate with a known distance pointing the same way. Treat this number as very rough.');
  var metres2 = px * (refMetres / refPx) * factor;
  var depthGap = Math.abs(Math.log(factor));
  var pct = 0.06 + Math.min(0.20, 0.012 / Math.max(0.02, refPx)) + depthGap * 0.18;
  if(angleGap > 35) pct += 0.35;
  pct = Math.max(0.07, Math.min(0.60, pct));
  var plusMinus2 = metres2 * pct;
  if(metres2 > 400) warnings.push('That is a very long distance for one photo. Check your calibration taps.');
  return { ok: true, metres: metres2, factor: factor, warnings: warnings,
    plusMinus: plusMinus2, low: Math.max(0, metres2 - plusMinus2),
    high: metres2 + plusMinus2, pct: pct, groundModel: false, angleGap: angleGap };
}
/* Where 20/40/60m would fall along the line from tap A to tap B.
 * With a horizon tap the dots are placed by ground distance, so
 * far dots bunch up near the horizon like real cones do in a
 * photo. Without one they are spaced evenly in the picture,
 * which is only fair side-on. */
function cameraMarkPoints(refA, refB, refMetres, a, b, marks, opts){
  opts = opts || {};
  var aspect = opts.aspect > 0 ? opts.aspect : 1;
  var est = cameraEstimate(refA, refB, refMetres, a, b, opts);
  if(!est.ok || !(est.metres > 0)) return [];
  var horizonY = isFinite(opts.horizonY) ? opts.horizonY : null;
  var gA = horizonY != null ? groundPoint(a, horizonY, aspect, CAM_FOCAL) : null;
  var gB = horizonY != null ? groundPoint(b, horizonY, aspect, CAM_FOCAL) : null;
  return cleanMarks(marks || [20, 40, 60]).map(function(mark){
    var t = mark / est.metres;
    var x, y;
    if(gA && gB && est.groundModel){
      var pitch = Math.atan((0.5 - horizonY) / CAM_FOCAL);
      var depth = gA.depth + (gB.depth - gA.depth) * t;
      var side = gA.side + (gB.side - gA.side) * t;
      var dv = CAM_FOCAL / (depth * Math.cos(pitch) + Math.sin(pitch) * Math.cos(pitch));
      y = horizonY + dv;
      x = 0.5 + side * dv / aspect;
    } else {
      x = a.x + (b.x - a.x) * t; y = a.y + (b.y - a.y) * t;
    }
    return { mark: mark, t: t, x: x, y: y, inFrame: t >= 0 && t <= 1 };
  });
}
function cameraErrorText(err){
  var name = err && err.name;
  if(name === 'NotAllowedError' || name === 'SecurityError')
    return 'Camera is off for this app. Allow camera in your phone settings, then tap Open camera again. GPS measuring above still works.';
  if(name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'No back camera was found on this phone. Use GPS measuring above, or field yard lines or a tape measure.';
  if(name === 'NotReadableError')
    return 'The camera is busy in another app. Close that app, then tap Open camera again.';
  if(err && err.kind === 'unsupported')
    return 'This browser cannot open the camera. Open Track Analyzer in Safari or Chrome on your phone, or use GPS measuring above.';
  if(err && err.kind === 'insecure')
    return 'Camera only works on the secure https link. Open Track Analyzer from its https address, then tap Open camera.';
  return 'Camera stopped. Tap Open camera to try again, or use GPS measuring above.';
}
/* GPS vs camera agreement: warn when they disagree a lot. */
function agreementCheck(gpsM, camM){
  if(!(gpsM > 0) || !(camM > 0)) return { ok: false, agree: null, text: '' };
  var diff = Math.abs(gpsM - camM);
  var pct = diff / Math.max(gpsM, camM) * 100;
  if(diff > 3 && pct > 15)
    return { ok: true, agree: false, diff: diff,
      text: 'GPS said ' + gpsM.toFixed(1) + 'm and camera said ' + camM.toFixed(1) +
        'm. They disagree by ' + diff.toFixed(1) + 'm, so one of them is off. Check the mark with a tape or a painted line before you trust it.' };
  return { ok: true, agree: true, diff: diff,
    text: 'GPS (' + gpsM.toFixed(1) + 'm) and camera (' + camM.toFixed(1) +
      'm) roughly agree. Both are still approximate.' };
}
/* Saved marks history, per track, on this phone only. */
var HISTORY_KEY = 'trackMeasureHistoryV1';
function loadHistory(){
  try{
    var raw = typeof localStorage !== 'undefined' && localStorage.getItem(HISTORY_KEY);
    var list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  }catch(e){ return []; }
}
function saveHistoryEntry(entry){
  var list = loadHistory();
  list.unshift(entry);
  list = list.slice(0, 30);
  try{ localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); }catch(e){}
  return list;
}
function clearHistory(){
  try{ localStorage.removeItem(HISTORY_KEY); }catch(e){}
  return [];
}

var cam = { stream: null, taps: [], frozen: false, lastEstimate: null,
  mode: 'measure', wicketCount: 9, wicketTaps: [] };
function camStatus(text){
  var el = $('camMeasureStatus'); if(el) el.textContent = text;
  var wiz = $('camWizardStep');
  if(wiz){
    var step = Math.min(5, cam.taps.length + 1);
    wiz.textContent = cam.taps.length >= 5
      ? 'Wizard: done — 5 of 5 taps. Read the estimate, save it, or tap again to re-measure.'
      : 'Wizard step ' + step + ' of 5: ' + camTapLabel(cam.taps.length).replace(/^Tap \d of 5: /, '');
  }
}
function camTapLabel(i){
  return ['Tap 1 of 5: one end of your known distance (for example one lane line).',
    'Tap 2 of 5: the other end of your known distance (the next lane line). Best: a known distance pointing the same way as what you measure.',
    'Tap 3 of 5: the start of the distance you want to measure.',
    'Tap 4 of 5: the end of the distance you want to measure.',
    'Tap 5 of 5: the horizon — where the lane lines meet far away. This makes down-the-track measuring work.'][i] || '';
}
function wicketGuidePoints(){
  if(cam.wicketTaps.length < 3) return [];
  var rows = coachWickets(cam.wicketCount);
  var pts = cameraMarkPoints(cam.wicketTaps[0], cam.wicketTaps[1],
    WICKET_START_TO_FIRST_M, cam.wicketTaps[0], cam.wicketTaps[1],
    rows.map(function(r){ return r.fromStart; }),
    { aspect: camOpts().aspect, horizonY: cam.wicketTaps[2].y });
  return pts.map(function(p, i){
    return { wicket: rows[i].wicket, fromStart: rows[i].fromStart,
      x: p.x, y: p.y, inPicture: p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 };
  });
}
function drawCamTaps(){
  var layer = $('camMeasureTaps');
  if(!layer) return;
  if(cam.mode === 'wicket'){
    var namesW = ['Start', 'W1 placed', 'Horizon'];
    var htmlW = cam.wicketTaps.slice(0, 3).map(function(pt, i){
      return '<span class="cam-tap" style="left:' + (pt.x * 100) + '%;top:' + (pt.y * 100) +
        '%"><span class="cam-tap-dot"></span><span class="cam-tap-name">' + namesW[i] + '</span></span>';
    }).join('');
    wicketGuidePoints().forEach(function(p){
      if(!p.inPicture) return;
      htmlW += '<span class="cam-tap cam-tap-mark" style="left:' + (p.x * 100) + '%;top:' + (p.y * 100) +
        '%"><span class="cam-tap-dot"></span><span class="cam-tap-name">W' + p.wicket + ' ' +
        p.fromStart.toFixed(2) + 'm</span></span>';
    });
    cam.wicketTaps.slice(3).forEach(function(pt){
      htmlW += '<span class="cam-tap cam-tap-check" style="left:' + (pt.x * 100) + '%;top:' + (pt.y * 100) +
        '%"><span class="cam-tap-dot"></span><span class="cam-tap-name">Check</span></span>';
    });
    layer.innerHTML = htmlW;
    return;
  }
  var names = ['Ref A', 'Ref B', 'Start', 'End', 'Horizon'];
  var html = cam.taps.map(function(pt, i){
    return '<span class="cam-tap" style="left:' + (pt.x * 100) + '%;top:' + (pt.y * 100) +
      '%"><span class="cam-tap-dot"></span><span class="cam-tap-name">' + names[i] + '</span></span>';
  }).join('');
  if(cam.taps.length === 5 && cam.lastEstimate && cam.lastEstimate.ok){
    var refM = camRefMetres();
    cameraMarkPoints(cam.taps[0], cam.taps[1], refM, cam.taps[2], cam.taps[3], [20, 40, 60], camOpts())
      .forEach(function(mp){
        if(!mp.inFrame) return;
        html += '<span class="cam-tap cam-tap-mark" style="left:' + (mp.x * 100) + '%;top:' + (mp.y * 100) +
          '%"><span class="cam-tap-dot"></span><span class="cam-tap-name">' + mp.mark + 'm</span></span>';
      });
  }
  layer.innerHTML = html;
}
function camRefMetres(){
  var sel = $('camRefPreset');
  var typed = $('camRefTyped');
  if(sel && sel.value && CAM_REFS[sel.value]) return CAM_REFS[sel.value].metres;
  var n = typed ? Number(typed.value) : NaN;
  return isFinite(n) && n > 0 ? n : 0;
}
function camOpts(){
  var stage = $('camMeasureStage');
  var aspect = 1;
  if(stage && stage.clientWidth > 0 && stage.clientHeight > 0)
    aspect = stage.clientWidth / stage.clientHeight;
  return { aspect: aspect,
    horizonY: cam.taps.length >= 5 ? cam.taps[4].y : null };
}
function updateCamResult(){
  var out = $('camMeasureResult');
  if(cam.taps.length < 5){ cam.lastEstimate = null; drawCamTaps(); return; }
  var est = cameraEstimate(cam.taps[0], cam.taps[1], camRefMetres(), cam.taps[2], cam.taps[3], camOpts());
  cam.lastEstimate = est;
  drawCamTaps();
  if(!out) return;
  if(!est.ok){ out.textContent = est.warnings.join(' '); return; }
  var text = 'Camera estimate: about ' + est.metres.toFixed(1) + 'm ±' +
    est.plusMinus.toFixed(1) + 'm (likely ' + est.low.toFixed(1) + ' to ' +
    est.high.toFixed(1) + 'm) · ' + formatDistance(est.metres) +
    '. Approximate — it depends on your calibration taps and camera angle. Tape or painted lines are exact.';
  if(est.warnings.length) text += ' ' + est.warnings.join(' ');
  var mp = cameraMarkPoints(cam.taps[0], cam.taps[1], camRefMetres(), cam.taps[2], cam.taps[3], [20, 40, 60], camOpts());
  text += ' In this one photo: ' + mp.map(function(m){
    return m.mark + 'm ' + (m.inFrame ? 'dot shown' : 'is past the end tap');
  }).join(', ') + '.';
  if(cam.previousEstimate && cam.previousEstimate.ok){
    var d = est.metres - cam.previousEstimate.metres;
    text += ' Compared with your last camera measure (' +
      cam.previousEstimate.metres.toFixed(1) + 'm): ' +
      (Math.abs(d) < 0.05 ? 'same.' : (d > 0 ? '+' : '') + d.toFixed(1) + 'm difference.');
  }
  var agree = agreementCheck(tracker.snapshot().total, est.metres);
  if(agree.ok) text += ' ' + agree.text;
  out.textContent = text;
}
function onCamTap(ev){
  var stage = $('camMeasureStage');
  if(!stage) return;
  var rect = stage.getBoundingClientRect ? stage.getBoundingClientRect() : { left: 0, top: 0, width: 320, height: 240 };
  var cx = ev.clientX != null ? ev.clientX : (ev.touches && ev.touches[0] && ev.touches[0].clientX);
  var cy = ev.clientY != null ? ev.clientY : (ev.touches && ev.touches[0] && ev.touches[0].clientY);
  if(cx == null || cy == null || !rect.width || !rect.height) return;
  var tapPt = {
    x: Math.max(0, Math.min(1, (cx - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (cy - rect.top) / rect.height))
  };
  if(cam.mode === 'wicket'){ onWicketTap(tapPt); return; }
  if(cam.taps.length >= 5) cam.taps = [];
  cam.taps.push({
    x: Math.max(0, Math.min(1, (cx - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (cy - rect.top) / rect.height))
  });
  if(cam.taps.length < 5) camStatus(camTapLabel(cam.taps.length));
  else camStatus('Done. Tap the picture again to start new taps, or Save this measurement below.');
  updateCamResult();
}
function stopCamera(){
  if(cam.stream){
    try{ cam.stream.getTracks().forEach(function(tr){ tr.stop(); }); }catch(e){}
  }
  cam.stream = null;
  var video = $('camMeasureVideo');
  if(video) video.srcObject = null;
}
function openCamera(){
  if(typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    camStatus(cameraErrorText({ kind: 'unsupported' })); return;
  }
  if(typeof location !== 'undefined' && location.protocol === 'http:' &&
     location.hostname !== 'localhost' && location.hostname !== '127.0.0.1'){
    camStatus(cameraErrorText({ kind: 'insecure' })); return;
  }
  camStatus('Opening camera… allow camera if your phone asks.');
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    .then(function(stream){
      cam.stream = stream; cam.frozen = false;
      var video = $('camMeasureVideo');
      var photo = $('camMeasurePhoto');
      if(photo) photo.hidden = true;
      if(video){ video.hidden = false; video.srcObject = stream; if(video.play) video.play(); }
      camStatus('Point the camera at the track so your start and marks are in view. ' + camTapLabel(cam.taps.length % 5));
    })
    .catch(function(err){ camStatus(cameraErrorText(err)); });
}
function freezePhoto(){
  var video = $('camMeasureVideo'), canvas = $('camMeasurePhoto');
  if(!video || !canvas || !cam.stream){ camStatus('Open the camera first, then tap Freeze photo.'); return; }
  var w = video.videoWidth || 640, h = video.videoHeight || 480;
  canvas.width = w; canvas.height = h;
  var ctx = canvas.getContext && canvas.getContext('2d');
  if(ctx && ctx.drawImage) ctx.drawImage(video, 0, 0, w, h);
  canvas.hidden = false; video.hidden = true; cam.frozen = true;
  stopCamera();
  camStatus('Photo frozen. ' + camTapLabel(cam.taps.length % 5));
}
function savePhotoWithMarks(){
  var src = $('camMeasurePhoto'), video = $('camMeasureVideo');
  var out = document.createElement ? document.createElement('canvas') : null;
  if(!out || !out.getContext){ camStatus('Saving a photo is not supported in this browser.'); return; }
  var base = (!cam.frozen && cam.stream && video) ? video : src;
  var w = (base && (base.videoWidth || base.width)) || 640;
  var h = (base && (base.videoHeight || base.height)) || 480;
  out.width = w; out.height = h;
  var ctx = out.getContext('2d');
  if(ctx.drawImage && base) ctx.drawImage(base, 0, 0, w, h);
  var names = ['Ref A', 'Ref B', 'Start', 'End', 'Horizon'];
  cam.taps.forEach(function(pt, i){
    if(ctx.beginPath){ ctx.beginPath(); ctx.arc(pt.x * w, pt.y * h, 14, 0, 6.2832); ctx.fillStyle = '#ffb020'; ctx.fill(); }
    if(ctx.fillText){ ctx.fillStyle = '#ffffff'; ctx.font = 'bold 28px sans-serif'; ctx.fillText(names[i], pt.x * w + 18, pt.y * h); }
  });
  if(cam.taps.length === 5 && cam.lastEstimate && cam.lastEstimate.ok){
    cameraMarkPoints(cam.taps[0], cam.taps[1], camRefMetres(), cam.taps[2], cam.taps[3], [20, 40, 60], camOpts())
      .forEach(function(mp){
        if(!mp.inFrame) return;
        if(ctx.beginPath){ ctx.beginPath(); ctx.arc(mp.x * w, mp.y * h, 14, 0, 6.2832); ctx.fillStyle = '#2ee66b'; ctx.fill(); }
        if(ctx.fillText){ ctx.fillStyle = '#ffffff'; ctx.font = 'bold 28px sans-serif'; ctx.fillText(mp.mark + 'm', mp.x * w + 18, mp.y * h); }
      });
    if(ctx.fillText){
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 30px sans-serif';
      ctx.fillText('About ' + cam.lastEstimate.metres.toFixed(1) + 'm (camera estimate, approximate)', 16, h - 20);
    }
  }
  var link = $('camMeasureDownload');
  if(link && out.toDataURL){
    link.href = out.toDataURL('image/jpeg', 0.9);
    link.hidden = false;
    camStatus('Photo ready below — tap Download photo with marks to save it.');
  }
}
function renderHistory(){
  var list = $('measureHistoryList');
  if(!list) return;
  var entries = loadHistory();
  if(!entries.length){
    list.innerHTML = '<li>No saved measurements yet. Measure with GPS or camera, then tap Save this measurement.</li>';
    return;
  }
  list.innerHTML = entries.map(function(e){
    return '<li><strong>' + String(e.track || 'Track').replace(/</g, '&lt;') + '</strong> — ' +
      String(e.method || '') + ': ' + String(e.summary || '').replace(/</g, '&lt;') +
      ' <span class="measure-history-date">' + String(e.date || '') + '</span></li>';
  }).join('');
}
function saveMeasurement(){
  var trackEl = $('measureTrackName');
  var track = trackEl && trackEl.value ? trackEl.value.trim() : 'Amsterdam High School';
  var gpsTotal = tracker.snapshot().total;
  var camM = cam.lastEstimate && cam.lastEstimate.ok ? cam.lastEstimate.metres : 0;
  if(!(gpsTotal > 0) && !(camM > 0)){
    camStatus('Nothing to save yet. Walk a GPS measure or finish the 4 camera taps first.');
    return;
  }
  var method = camM > 0 && gpsTotal > 0 ? 'GPS + camera' : camM > 0 ? 'Camera' : 'GPS';
  var summary = [];
  if(gpsTotal > 0) summary.push('GPS ' + gpsTotal.toFixed(1) + 'm');
  if(camM > 0) summary.push('camera about ' + camM.toFixed(1) + 'm');
  summary.push('marks ' + tracker.getMarks().join('/') + 'm');
  saveHistoryEntry({
    track: track || 'Amsterdam High School', method: method,
    summary: summary.join(' · '),
    date: new Date().toISOString().slice(0, 10)
  });
  renderHistory();
  camStatus('Saved for ' + (track || 'Amsterdam High School') + '. It stays on this phone.');
}

/* Auto-detect lane lines on a frozen photo: scan columns for
 * bright vertical-ish lines. This is a guess to check, never
 * trusted on its own — the user still confirms the taps. */
function detectLaneColumns(data, width, height){
  if(!data || !width || !height) return [];
  /* Lane lines converge toward the horizon, so they are slanted,
   * not straight down. Score slanted lines (several slopes) and
   * report each line's x at 75% down the picture, where the
   * calibration taps are placed. Still a guess to check. */
  var y0 = Math.floor(height * 0.45), y1 = Math.floor(height * 0.95);
  var yRef = height * 0.75;
  var slopes = [-0.35, -0.25, -0.15, -0.07, 0, 0.07, 0.15, 0.25, 0.35];
  var best = new Array(width).fill(0);
  slopes.forEach(function(slope){
    for(var xb = 2; xb < width - 2; xb++){
      var sum = 0, n = 0;
      for(var y = y0; y < y1; y += 2){
        var x = Math.round(xb + slope * (y - yRef));
        if(x < 1 || x >= width - 1) continue;
        var i = (y * width + x) * 4;
        var bright = (data[i] + data[i + 1] + data[i + 2]) / 3;
        var li = (y * width + x - 1) * 4, ri = (y * width + x + 1) * 4;
        var side = ((data[li] + data[li + 1] + data[li + 2]) +
                    (data[ri] + data[ri + 1] + data[ri + 2])) / 6;
        sum += Math.max(0, bright - side); n++;
      }
      var score = n ? sum / n : 0;
      if(score > best[xb]) best[xb] = score;
    }
  });
  var peaks = [];
  for(var x2 = 2; x2 < width - 2; x2++){
    if(best[x2] > 18 && best[x2] >= best[x2 - 1] && best[x2] >= best[x2 + 1]){
      if(!peaks.length || x2 - peaks[peaks.length - 1].x > width * 0.04)
        peaks.push({ x: x2, score: best[x2] });
      else if(best[x2] > peaks[peaks.length - 1].score)
        peaks[peaks.length - 1] = { x: x2, score: best[x2] };
    }
  }
  return peaks.sort(function(a, b){ return b.score - a.score; })
    .slice(0, 4).sort(function(a, b){ return a.x - b.x; })
    .map(function(pk){ return { x: pk.x / width, score: Math.round(pk.score) }; });
}
function detectLaneLines(){
  var canvas = $('camMeasurePhoto');
  if(!canvas || canvas.hidden || !canvas.getContext){
    camStatus('Freeze a photo first, then tap Find lane lines. It guesses — you check the taps.');
    return;
  }
  try{
    var ctx = canvas.getContext('2d');
    var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    var lines = detectLaneColumns(img.data, canvas.width, canvas.height);
    if(lines.length < 2){
      camStatus('No clear lane lines found in this photo. Tap the 5 points yourself — that still works.');
      return;
    }
    cam.taps = [
      { x: lines[0].x, y: 0.75 },
      { x: lines[1].x, y: 0.75 }
    ];
    cam.lastEstimate = null;
    drawCamTaps();
    camStatus('Guessed 2 lane lines and set Ref A and Ref B on them. Check they sit on real lines — Undo or tap again if wrong. ' + camTapLabel(2));
  }catch(e){
    camStatus('Lane-line guessing failed on this photo. Tap the 5 points yourself — that still works.');
  }
}

function wicketStatus(text){
  var el = $('wicketStatus'); if(el) el.textContent = text;
  camStatus(text);
}
function onWicketTap(pt){
  cam.wicketTaps.push(pt);
  if(cam.wicketTaps.length === 1)
    wicketStatus('Wicket guide: start line tapped. Now tap wicket 1 where you placed it — coach says 6.50m from start. That known 6.50m sets the camera scale.');
  else if(cam.wicketTaps.length === 2)
    wicketStatus('Wicket guide: wicket 1 tapped. Now tap the horizon — where the lane lines meet far away.');
  else if(cam.wicketTaps.length === 3){
    var pts = wicketGuidePoints();
    var outside = pts.filter(function(p){ return !p.inPicture; })
      .map(function(p){ return 'W' + p.wicket; });
    wicketStatus('Wicket guide dots are on the picture: place a rolled towel, t-shirt or disc cone at each dot.' +
      (outside.length ? ' ' + outside.join(', ') + ' fall outside this picture — stand farther back or higher and tap again.' : '') +
      ' Camera dots are approximate, not exact. Tape is exact. Tap a placed wicket to check it.');
  } else {
    var est = cameraEstimate(cam.wicketTaps[0], cam.wicketTaps[1],
      WICKET_START_TO_FIRST_M, cam.wicketTaps[0], pt,
      { aspect: camOpts().aspect, horizonY: cam.wicketTaps[2].y });
    if(!est.ok) wicketStatus('Check tap did not work: ' + est.warnings.join(' '));
    else {
      var chk = wicketCheck(est.metres, cam.wicketCount);
      wicketStatus('Check: camera estimates about ' + est.metres.toFixed(2) + 'm from start (±' +
        est.plusMinus.toFixed(2) + 'm). Nearest coach mark is wicket ' + chk.wicket + ' at ' +
        chk.expected.toFixed(2) + 'm from start — estimate is ' +
        (Math.abs(chk.diff) < 0.005 ? 'right on it' :
          Math.abs(chk.diff).toFixed(2) + 'm ' + (chk.diff > 0 ? 'past it' : 'short of it')) +
        '. Approximate only; tape or painted lines are exact.');
    }
  }
  drawCamTaps();
}
function renderWickets(){
  var list = $('wicketList');
  if(!list) return;
  list.innerHTML = coachWickets(cam.wicketCount).map(function(r){
    return '<li><strong>Wicket ' + r.wicket + '</strong> — ' + r.fromStart.toFixed(2) +
      'm from start · ' + (r.wicket === 1
        ? 'coach spacing (tape-zero to W1) ' + r.spacing.toFixed(2) + 'm'
        : 'gap ' + r.spacing.toFixed(2) + 'm') +
      ' · coach sheet tape-zero ' + r.tapeZero.toFixed(2) + 'm</li>';
  }).join('');
  var btns = document.querySelectorAll ? document.querySelectorAll('[data-wicket-count]') : [];
  Array.prototype.forEach.call(btns, function(b){
    b.setAttribute('aria-pressed',
      Number(b.getAttribute('data-wicket-count')) === cam.wicketCount ? 'true' : 'false');
  });
}
function initWickets(){
  renderWickets();
  var btns = document.querySelectorAll ? document.querySelectorAll('[data-wicket-count]') : [];
  Array.prototype.forEach.call(btns, function(btn){
    btn.addEventListener('click', function(){
      cam.wicketCount = Math.max(6, Math.min(9,
        Math.round(Number(btn.getAttribute('data-wicket-count'))) || 9));
      renderWickets();
      if(cam.mode === 'wicket') drawCamTaps();
      wicketStatus(cam.wicketCount + ' wickets. Start line to wicket 1 is 6.50m. ' +
        'Last wicket is ' + coachWickets(cam.wicketCount)[cam.wicketCount - 1].fromStart.toFixed(2) +
        'm from start.');
    });
  });
  var guide = $('wicketCamGuide');
  if(guide) guide.addEventListener('click', function(){
    cam.mode = cam.mode === 'wicket' ? 'measure' : 'wicket';
    guide.setAttribute('aria-pressed', cam.mode === 'wicket' ? 'true' : 'false');
    guide.textContent = 'Wicket camera guide: ' + (cam.mode === 'wicket' ? 'on' : 'off');
    if(cam.mode === 'wicket'){
      cam.wicketTaps = [];
      wicketStatus('Wicket camera guide on. Open the camera above, point it down the lane, then tap the start line. ' +
        'First place wicket 1 with a tape at 6.50m from start — that known distance sets the scale. Camera dots after that are approximate, not exact.');
    } else {
      wicketStatus('Wicket camera guide off. Normal camera measure taps are back.');
    }
    drawCamTaps();
  });
}
var cameraWired = false;
function initCamera(){
  var stage = $('camMeasureStage');
  if(!stage || cameraWired) return;
  cameraWired = true;
  stage.addEventListener('click', onCamTap);
  var open = $('camMeasureOpen'), freeze = $('camMeasureFreeze'),
      save = $('camMeasureSavePhoto'), undo = $('camMeasureUndo'),
      saveMeas = $('measureSaveEntry'), clearHist = $('measureClearHistory');
  if(open) open.addEventListener('click', openCamera);
  if(freeze) freeze.addEventListener('click', freezePhoto);
  if(save) save.addEventListener('click', savePhotoWithMarks);
  var remeasure = $('camMeasureRemeasure');
  if(remeasure) remeasure.addEventListener('click', function(){
    if(cam.lastEstimate && cam.lastEstimate.ok) cam.previousEstimate = cam.lastEstimate;
    cam.taps = []; cam.lastEstimate = null;
    camStatus('Re-measure: ' + camTapLabel(0)); drawCamTaps();
    var out = $('camMeasureResult'); if(out) out.textContent = '';
  });
  var detect = $('camMeasureDetect');
  if(detect) detect.addEventListener('click', detectLaneLines);
  if(undo) undo.addEventListener('click', function(){
    if(cam.mode === 'wicket'){
      cam.wicketTaps.pop(); drawCamTaps();
      wicketStatus('Last wicket tap removed. ' + (cam.wicketTaps.length < 3
        ? ['Tap the start line.', 'Tap wicket 1 (6.50m from start).', 'Tap the horizon.'][cam.wicketTaps.length]
        : 'Tap a placed wicket to check it.'));
      return;
    }
    cam.taps.pop(); cam.lastEstimate = null;
    camStatus(camTapLabel(cam.taps.length)); updateCamResult(); drawCamTaps();
  });
  if(saveMeas) saveMeas.addEventListener('click', saveMeasurement);
  if(clearHist) clearHist.addEventListener('click', function(){ clearHistory(); renderHistory(); });
  ['camRefPreset', 'camRefTyped'].forEach(function(id){
    var el = $(id);
    if(el) el.addEventListener('change', updateCamResult);
  });
  var xr = $('camMeasureXR');
  if(xr){
    if(typeof navigator !== 'undefined' && navigator.xr && navigator.xr.isSessionSupported){
      navigator.xr.isSessionSupported('immersive-ar').then(function(ok){
        xr.textContent = ok
          ? 'This phone supports WebXR AR. The tap-photo way above still works and is the one to trust here — no fake AR precision is claimed.'
          : 'No WebXR AR on this phone, so use the tap-photo way above. It is an estimate, not exact.';
      }).catch(function(){ xr.textContent = 'Use the tap-photo way above. It is an estimate, not exact.'; });
    } else {
      xr.textContent = 'No WebXR AR in this browser, so use the tap-photo way above. It is an estimate, not exact.';
    }
  }
  renderHistory();
}

function init(){
  els = {
    panel: $('measureTool'), status: $('measureStatus'),
    readout: $('measureReadout'), readoutSub: $('measureReadoutSub'),
    next: $('measureNext'), accuracy: $('measureAccuracy'),
    speed: $('measureSpeed'), manualList: $('measureManualList'),
    confidence: $('measureConfidence'),
    markNow: $('measureMarkNow'),
    markList: $('measureMarkList'), start: $('measureStart'),
    stop: $('measureStop'), reset: $('measureReset'),
    custom: $('measureCustom'), customBtn: $('measureCustomBtn'),
    sound: $('measureSound')
  };
  if(!els.panel) return;
  initCamera();
  initWickets();
  render(tracker.snapshot());
  setButtons(false);
  if(els.start) els.start.addEventListener('click', startMeasuring);
  if(els.stop) els.stop.addEventListener('click', function(){
    stopMeasuring('Stopped. Your marks stay checked above. Tap Reset to measure again.');
  });
  if(els.reset) els.reset.addEventListener('click', resetMeasuring);
  if(els.markNow) els.markNow.addEventListener('click', markThisSpot);
  var calBtn = $('measureCalibrate'); if(calBtn) calBtn.addEventListener('click', applyCalibration);
  var calClear = $('measureCalibClear'); if(calClear) calClear.addEventListener('click', clearCalibration);
  var manBtn = $('measureManualBtn'); if(manBtn) manBtn.addEventListener('click', showManualEntry);
  if(els.custom) els.custom.addEventListener('keydown', function(ev){
    if(ev && ev.key === 'Enter' && els.customBtn) els.customBtn.click();
  });
  if(els.customBtn) els.customBtn.addEventListener('click', function(){
    setMarks(parseMarks(els.custom ? els.custom.value : ''), 'your marks');
  });
  if(els.sound) els.sound.addEventListener('click', function(){
    soundOn = !soundOn;
    els.sound.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    els.sound.textContent = 'Sound: ' + (soundOn ? 'on' : 'off');
  });
  var voiceBtn = $('measureVoice');
  if(voiceBtn) voiceBtn.addEventListener('click', function(){
    voiceOn = !voiceOn;
    voiceBtn.setAttribute('aria-pressed', voiceOn ? 'true' : 'false');
    voiceBtn.textContent = 'Voice: ' + (voiceOn ? 'on' : 'off');
  });
  var glareBtn = $('measureGlare');
  if(glareBtn) glareBtn.addEventListener('click', function(){
    var on = els.panel.classList.toggle('measure-glare');
    glareBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    glareBtn.textContent = 'Outdoor glare mode: ' + (on ? 'on' : 'off');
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
  accuracyQuality: accuracyQuality,
  formatSpeed: formatSpeed,
  markThisSpot: markThisSpot,
  calibrationFactor: calibrationFactor,
  calibratedDistance: calibratedDistance,
  confidenceText: confidenceText,
  manualEntry: manualEntry,
  applyCalibration: applyCalibration,
  CAM_REFS: CAM_REFS,
  cameraEstimate: cameraEstimate,
  cameraMarkPoints: cameraMarkPoints,
  cameraErrorText: cameraErrorText,
  agreementCheck: agreementCheck,
  loadHistory: loadHistory,
  saveHistoryEntry: saveHistoryEntry,
  clearHistory: clearHistory,
  detectLaneColumns: detectLaneColumns,
  straightGuidance: straightGuidance,
  WICKET_START_TO_FIRST_M: WICKET_START_TO_FIRST_M,
  WICKET_SPACING_M: WICKET_SPACING_M,
  WICKET_TAPE_ZERO_M: WICKET_TAPE_ZERO_M,
  coachWickets: coachWickets,
  wicketCheck: wicketCheck,
  wicketGuidePoints: wicketGuidePoints,
  openCamera: openCamera,
  freezePhoto: freezePhoto,
  _test: { MAX_ACCURACY_M: MAX_ACCURACY_M, MIN_STEP_M: MIN_STEP_M }
};
})();
