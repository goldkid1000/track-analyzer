/* Track Analyzer — AI Analyzer (v2.2.0)
 *
 * On-device coaching: the camera watches the athlete, names what it sees,
 * and gives one fix at a time from the embedded knowledge base
 * (js/ai-knowledge.js). No cloud model, no API key, no network calls.
 *
 * v2.2.0 (from Giel's Oct 17 video — arm swings scored 0% / no reps):
 * - Arm swings are now a real activity: hips near-still + big wrist
 *   excursion over the 2s window = 'arm-swing', scored on elbow angle,
 *   hands-on-own-side, and hand height. Arm practice no longer reads
 *   as "rest" and no longer produces "No full reps in this clip".
 * - Scan-done notifications: "Analysis complete" speaks out loud, and
 *   an opt-in "Notify me when scans finish" button sends a device
 *   notification (tap to grant permission) so a scan finishing while
 *   the tab is in the background still reaches him.
 * - Best frame auto-sends to AI Photo after every analysis, and the
 *   two-camera replay has a manual "Send best frame to AI Photo".
 * - Slow review now cycles 1× → 0.5× → 0.25× → 1×, and an uploaded
 *   clip keeps playing after analysis with AI moments that seek.
 *
 * v2.1.6: the live rig is drawn by the shared smooth rig engine
 * (js/rig.js) — full pose (all 33 landmarks) PLUS both hands with every
 * finger joint, interpolated on requestAnimationFrame so it glides
 * instead of jumping. Gesture counting uses finger JOINTS (tip vs middle
 * joint), and the gesture status line says what the camera actually
 * sees (no hand / face not visible / I see your hand).
 *
 * On-device coaching: the camera watches the athlete, names what it sees,
 * and gives one fix at a time from the embedded knowledge base
 * (js/ai-knowledge.js). No cloud model, no API key, no network calls.
 *
 * v2.1.5: camera works on PC too (camera kit falls back to any available
 * camera, with a specific error when it cannot start). Every camera can
 * switch (front / back / any webcam) and can be turned off and back on.
 * In two-camera mode the skeleton rig is drawn ON the person in the
 * Camera 2 video. Your form vs Pro form is a 3D-style side-by-side
 * comparison (cartoon runners from measured angles, never real video,
 * never motion capture) with a view toggle: AI picks / You vs Pro /
 * Just me. The AI auto-detects the movement — no activity picker. One
 * Block Starts toggle drives both this coaching and the rep check
 * (js/app.js, TrackClassic): off = auto-detect everything, on = block
 * starts. Gestures mean record: 1 finger = start recording + analyzing,
 * 2 fingers = stop + deep check. The voice always says "Recording has
 * started." / "Recording has ended." on those transitions, even when
 * voice coaching is off.
 *
 * Honest limits: it only coaches what the camera can see. If joints are out
 * of frame it says what it can't see instead of guessing. Activity labels
 * are pattern matches ("looks like a squat"), not certainties.
 *
 * Works with the single camera, or with the two-camera setup when connected
 * (borrows the live two-camera streams via window.TrackDual — it never stops
 * the two-camera setup). Voice coaching uses the device's built-in speech
 * (speechSynthesis), off by default. The start/stop announcements are
 * separate from voice coaching and always speak.
 */
(function(){
'use strict';
function $(id){ return document.getElementById(id); }
/* v4.9.2 perf: identical text writes still invalidate style/layout.
 * Pose/gesture ticks rewrite the same status lines many times a
 * second; only a real change touches the DOM now. */
function setText(id, t){ var el = $(id); if(el && el.textContent !== t) el.textContent = t; }
function showEl(el, on){ if(el) el.hidden = !on; }
function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
/* v3.2.0: every displayed percent/angle passes through these — a
 * score or angle outside its physical range is a bug, never a
 * reading (the owner's recording showed ~-50% and -174°). */
function pct(v){ v = Math.round(Number(v)); return isFinite(v) ? clamp(v, 0, 100) : 0; }
function deg(v){ v = Math.round(Number(v)); return isFinite(v) ? clamp(v, 0, 180) : 0; }
/* v3.2.0: frame timestamps are CLIP-relative in clip mode (frameNowMs
 * returns video.currentTime ms) and wall-clock in live mode. Anything
 * that turns a frame time into a seek position must subtract the
 * right base: 0 for clips, the session start for live. Subtracting
 * the wall-clock start from clip-relative times made every uploaded
 * clip's AI moments read 0:00. */
function sessionBaseMs(){
  if(AI.clipMode) return 0;
  return (AI.lastSession && AI.lastSession.startedAt) || (AI.session && AI.session.startedAt) || 0;
}
function median(vals){ var a = vals.slice().sort(function(x, y){ return x - y; }); return a[Math.floor(a.length / 2)]; }
/* v3.19.0: a SUSTAINED range — the second-largest minus the
 * second-smallest reading, i.e. a range confirmed by at least two
 * frames on each side. Same rule as the classic engine's
 * sustainedRange: arm excursion is a wrist-travel range, so one
 * glitched frame reading a wrist far from the body used to inflate
 * it past the 0.3 arm check and classify a still clip as an arm
 * swing. A real arm swing repeats, so the second extremes are the
 * swing. With fewer than three readings the plain range stands;
 * with none, 0. (Same name/body as app.js's helper, like median.) */
function sustainedRange(vals){ var a = vals.slice().sort(function(x, y){ return x - y; }); if(a.length < 3) return a.length ? a[a.length - 1] - a[0] : 0; return a[a.length - 2] - a[1]; }
/* v3.27.0: 3-point running median. A lone glitched sample is replaced
 * by the middle of its neighbours; a real move spans several samples
 * (or alternates every sample at live rate) and survives. Endpoints
 * stay raw — one frame cannot be despiked until its neighbour arrives. */
function despike3(vals){
  if(!vals || vals.length < 3) return vals ? vals.slice() : [];
  var out = [vals[0]];
  for(var i = 1; i < vals.length - 1; i++) out.push(median([vals[i - 1], vals[i], vals[i + 1]]));
  out.push(vals[vals.length - 1]);
  return out;
}
function band(v, min, max, fall){ if(typeof v !== 'number' || !isFinite(v)) return NaN; if(v >= min && v <= max) return 100; return clamp(100 - (v < min ? min - v : v - max) / fall * 100, 0, 100); }
function floorS(v, min, fall){ if(typeof v !== 'number' || !isFinite(v)) return NaN; return v >= min ? 100 : clamp(100 - (min - v) / fall * 100, 0, 100); }
function ceilS(v, max, fall){ if(typeof v !== 'number' || !isFinite(v)) return NaN; return v <= max ? 100 : clamp(100 - (v - max) / fall * 100, 0, 100); }
/* v2.9.0: CSS animations already honor prefers-reduced-motion (blanket
 * rule in app.css), but JS-driven motion did not — the runway loop and
 * the smooth scroll-into-view ran at full motion regardless. */
function prefersReducedMotion(){
  try{ return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch(e){ return false; }
}
function ang(a, b, c){
  var ab = { x: a.x - b.x, y: a.y - b.y }, cb = { x: c.x - b.x, y: c.y - b.y };
  var dot = ab.x * cb.x + ab.y * cb.y, den = Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y);
  if(!den) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot / den))) * 180 / Math.PI;
}

var AI = {
  running: false, voice: false, blockStarts: false,
  ownStream: null, usingDual: false,
  poseA: null, poseB: null, timer: null,
  hist: [], // per-angle feature history (angle 1 drives state)
  state: 'none', stateSince: 0, lastCallout: 0,
  session: null, // {startedAt, reps:{}, faultCounts:{}, fixes:[], bestFrames:[]}
  lastFixKey: '', lastSpeak: 0, cueIdx: 0,
  squat: { phase: 'up', dip: 0, base: null, samples: [] }, // v3.25.0: held standing baseline (was a sliding 2s-window base)
  bench: { phase: 'up', dip: 0, base: null, samples: [] }, // v3.34.0: held lockout baseline, same pattern, on bar height
  situp: { phase: 'flat', curl: 0, base: null, samples: [] }, // v3.36.0: held lying-flat baseline, same pattern, on trunk angle
  movingSince: 0, setSince: 0,
  mode: 'idle', // idle | watching | coaching
  lastFrontal: false, lastLandmarks1: null, lastRawLm: null,
  facing: 'environment', camOff: true, camDeviceId: null,
  clipMode: false, clipUrl: null,
  /* v3.31.0: solo-camera recording + replay. The solo camera never
   * recorded a clip (only the two-camera flow had a MediaRecorder),
   * so after Stop a block start simply vanished — nothing to watch
   * back. The live stream is now recorded while it is analyzed;
   * replayClip means the preview currently holds that recorded clip
   * for replay (clipMode stays false: frame times are wall-clock,
   * and sessionBaseMs must keep returning the session start). */
  recorder: null, recChunks: [], recSession: null,
  recordedUrl: null, recordedAttached: false, replayClip: false,
  replayRigTimer: null, replayRigBound: false,
  lastClassic: null, lastTripped: null, lastGuideIssue: '',
  announcingUntil: 0,
  deep: { frames1: [], frames2: [], worst: null, worstStreak: 0, worstStreakAct: null, bestStreak: 0, bestStreakAct: null,
    /* v3.33.0: set-position capture for block starts — setCandidate is
     * the latest still set frame (its canvas holds the pixels),
     * setFrames the frozen ones, one per block start. */ setCandidate: null, setFrames: [], setCanvas: null },
  /* v3.1.0: subject lock + analysis quality (real-video fix pass). */
  subject: null, subjectGoneAt: null, startDir: 0, lastSetT: -1e9, lastSitupT: -1e9, // v3.38.0: last time the sit-up sweep gate fired — the held-curl bout memory (see classify)
  lastFlatT: -1e9, lastUprightT: -1e9, // v3.42.0: last time the trunk was flat (lean > 70) / upright (lean < 25) — the hold branch reads where the trunk came from
  /* v3.12.0: per-clip facing memory (mirrors the two-camera fix). */
  faceMem: 0, faceFirstX: null, faceLastX: null,
  quality: null,
  /* v4.0.2 truthful scan state: hysteresis lock, EMA landmarks,
   * last gate result (confidence truth), small-athlete crop ROI and
   * the FIFO of crop transforms for in-flight pose sends. */
  trackState: { locked:false, misses:0, lastOkT:0 },
  emaLm: null, gateInfo: null, roi: null, roiCanvas: null, poseTransforms: [],
  deepReport: null, lastSession: null,
  frameAnnotations: {}, frameMarksHidden: {},
  gesture: { hands: null, handsFailed: false, lastCount: -1, holdKind: '', holdCount: 0, timer: null,
    lastHands: null, handSeen: false, faceSeen: false },
  /* v3.50.0: drill mode (wickets / A-skip). Inputs persist across
   * sessions like the Block Starts toggle — startAI must NOT reset
   * them; only `clips` (counted after each run) resets per session.
   * "Trained" here means rule-based feedback against published
   * coaching bands (see the wickets / askip KB entries) — there is
   * no learning model in the app, and nothing here implies one. */
  drill: { mode: null, spacingM: null, count: 9, heightCm: 15, athleteHeightCm: null, side: 'L', effort: 85, clips: null }
};
var ACTIVITY_LABEL = {
  none: 'No athlete in frame', rest: 'Resting', set: 'Set position',
  'block-start': 'Block start', sprint: 'Sprint rep', drill: 'Drill (A-skip pattern)',
  'wicket-run': 'Wicket run', 'askip': 'A-skip',
  squat: 'Squat', hinge: 'Hip hinge (clean / deadlift pattern)',
  bench: 'Bench-press pattern', moving: 'Moving',
  'arm-swing': 'Arm swings', 'sit-up': 'Sit-up'
};
// Which knowledge-base entry to coach from for each detected activity.
var ACTIVITY_KB = {
  'block-start': 'block-starts', sprint: 'sprint-100', drill: 'sprint-100',
  squat: 'squat', hinge: 'clean', bench: 'bench', set: 'block-starts', rest: 'warmup', moving: 'sprint-100',
  'arm-swing': 'sprint-100', 'sit-up': 'core',
  'wicket-run': 'wickets', 'askip': 'askip'
};
function getDual(){
  try{ return window.TrackDual ? window.TrackDual.getState() : null; }catch(e){ return null; }
}
function kbFor(activity){
  if(activity === 'wicket-run') return (window.TrackKB && window.TrackKB.byId('wickets')) || null;
  if(activity === 'askip') return (window.TrackKB && window.TrackKB.byId('askip')) || null;
  if(AI.blockStarts) return (window.TrackKB && window.TrackKB.byId('block-starts')) || null;
  var id = ACTIVITY_KB[activity] || 'sprint-100';
  return (window.TrackKB && window.TrackKB.byId(id)) || null;
}
/* One Block Starts toggle drives both engines: this coaching (via the
 * knowledge-base entry above) and the rep check (via TrackClassic).
 * Flipping it takes effect for the next rep — no restart needed. */
function setBlockStarts(on){
  AI.blockStarts = !!on;
  var btn = $('blockStartsToggle');
  if(btn){
    btn.setAttribute('aria-pressed', AI.blockStarts ? 'true' : 'false');
    btn.textContent = AI.blockStarts ? 'Block starts: on' : 'Block starts: off';
  }
  var state = $('blockStartsState');
  if(state) state.textContent = AI.blockStarts
    ? 'Block starts: on — watching for set position.'
    : 'Block starts: off — auto-detecting.';
  if(window.TrackClassic) window.TrackClassic.setBlockStarts(AI.blockStarts);
}
/* v3.50.0: drill mode. One mode at a time; 'wickets' and 'askip' are
 * the two drills the framework ships with. Adding a drill means: one
 * activity label (ACTIVITY_LABEL), one KB id (ACTIVITY_KB), one
 * scoreFrame branch, and one drillActivity() mapping line — the
 * extract / classify / score / report pipeline is shared, so a new
 * drill reuses all of it. */
var DRILL_MODES = { wickets: 'wicket-run', askip: 'askip' };
function setDrillMode(mode){
  AI.drill.mode = (mode === 'wickets' || mode === 'askip') ? mode : null;
  if(AI.drill.mode === null) AI.drill.clips = null;
  var btns = document.querySelectorAll('[data-drill-mode]');
  btns.forEach(function(b){ b.setAttribute('aria-pressed', b.dataset.drillMode === (AI.drill.mode || 'off') ? 'true' : 'false'); });
  var panel = $('drillWicketInputs'); if(panel) panel.hidden = AI.drill.mode !== 'wickets';
  var note = $('drillModeNote');
  if(note) note.textContent = AI.drill.mode === 'wickets'
    ? 'Wicket runs: on — run the wickets in front of the camera. The app measures your form; it cannot see the wickets.'
    : AI.drill.mode === 'askip'
    ? 'A-skips: on — slow, in place or moving forward. The app measures knee lift, foot strike, posture and arms.'
    : 'Drills: off — the analyzer auto-detects as before.';
}
function getDrillMode(){ return AI.drill.mode; }
function setDrillInputs(inp){
  inp = inp || {};
  if(typeof inp.spacingM === 'number' && isFinite(inp.spacingM) && inp.spacingM > 0) AI.drill.spacingM = inp.spacingM;
  if(typeof inp.count === 'number' && isFinite(inp.count)) AI.drill.count = Math.max(6, Math.min(21, Math.round(inp.count)));
  if(typeof inp.heightCm === 'number' && isFinite(inp.heightCm) && inp.heightCm > 0) AI.drill.heightCm = inp.heightCm;
  if(typeof inp.athleteHeightCm === 'number' && isFinite(inp.athleteHeightCm) && inp.athleteHeightCm > 0) AI.drill.athleteHeightCm = inp.athleteHeightCm;
  if(inp.side === 'L' || inp.side === 'R') AI.drill.side = inp.side;
  if(typeof inp.effort === 'number' && isFinite(inp.effort)) AI.drill.effort = Math.max(50, Math.min(100, Math.round(inp.effort)));
  if(typeof inp.clips === 'number' && isFinite(inp.clips)) AI.drill.clips = Math.max(0, Math.round(inp.clips));
}
function getDrill(){ return { mode: AI.drill.mode, spacingM: AI.drill.spacingM, count: AI.drill.count, heightCm: AI.drill.heightCm, athleteHeightCm: AI.drill.athleteHeightCm, side: AI.drill.side, effort: AI.drill.effort, clips: AI.drill.clips }; }
/* iOS Safari silences speechSynthesis when cancel() is followed at once
 * by speak() — and the first speak() after page load needs a real user
 * gesture to unlock audio at all. speakNow() resumes, and when
 * something is already speaking it cancels and re-speaks after a short
 * delay, so the new utterance survives instead of being swallowed. */
function speakNow(text, rate){
  if(!window.speechSynthesis) return;
  try{
    var synth = window.speechSynthesis;
    try{ synth.resume(); }catch(e){}
    var u = new SpeechSynthesisUtterance(text);
    u.rate = rate || 1.0;
    if(synth.speaking || synth.pending){
      try{ synth.cancel(); }catch(e){}
      setTimeout(function(){ try{ synth.resume(); synth.speak(u); }catch(e2){} }, 120);
    } else {
      synth.speak(u);
    }
  }catch(e){}
}
function speak(text){
  if(!AI.voice || !window.speechSynthesis) return;
  var now = Date.now();
  if(now < AI.announcingUntil) return; // never talk over a start/stop announcement
  if(now - AI.lastSpeak < 6000) return; // throttle: never nag
  AI.lastSpeak = now;
  speakNow(text, 1.05);
}
/* Start/stop announcements: separate from voice coaching. They ALWAYS
 * speak — even when the voice-coaching toggle is off — bypass the 6s
 * coaching throttle, cancel any in-flight utterance so they speak at once,
 * and are called exactly once per transition (from startAI's begin() and
 * from stopAndAnalyze()), never once per frame. */
function announce(text){
  if(!window.speechSynthesis) return;
  var now = Date.now();
  AI.lastSpeak = now;
  AI.announcingUntil = now + 2500;
  speakNow(text, 1.0);
}

/* ================= Notifications: AI Photo + Guide badges =================
 * When an analysis finishes, AI Photo and Guide each get a "New" badge
 * (sidebar + bottom tab bar) and AI Analyzer shows a short toast. Opening
 * the tab clears its badge; badges stay cleared until the next analysis.
 * State lives in localStorage so it survives tab switches + reloads. */
var notifyToastTimer = null;
function badgeEls(which){
  return which === 'photo'
    ? [$('badgeAiPhotoSide'), $('badgeAiPhotoTab')]
    : [$('badgeGuideSide'), $('badgeGuideTab')];
}
function setBadge(which, on){
  badgeEls(which).forEach(function(el){ if(el) el.hidden = !on; });
  try{
    if(on) localStorage.setItem('trackAnalyzer.notify.' + which, '1');
    else localStorage.removeItem('trackAnalyzer.notify.' + which);
  }catch(e){}
}
function restoreBadges(){
  ['photo', 'guide'].forEach(function(which){
    var on = false;
    try{ on = localStorage.getItem('trackAnalyzer.notify.' + which) === '1'; }catch(e){}
    badgeEls(which).forEach(function(el){ if(el) el.hidden = !on; });
  });
}
function renderLatestFix(){
  var box = $('latestFixBox'), text = $('latestFixText');
  if(!box || !text) return;
  var rep = AI.deepReport, top = rep && rep.faultList && rep.faultList[0];
  if(top){
    /* v3.68.0: "Work on this first" deep-links the drill to the
     * exact card when it resolves honestly; no match -> plain text. */
    var link = drillCardLinkHtml(top.drill, 'Open drill');
    if(link) text.innerHTML = escHtml(top.fault) + ' — Cue: “' + escHtml(top.cue) + '” Drill: ' + escHtml(top.drill) + '.' + link;
    else text.textContent = top.fault + ' — Cue: “' + top.cue + '” Drill: ' + top.drill + '.';
  }
  else if(AI.lastSession && AI.lastSession.fixes.length) text.textContent = 'Top fix this run: ' + AI.lastSession.fixes[0] + '.';
  else text.textContent = 'No repeated fault stood out in this run — nice work.';
  box.hidden = false;
}
/* On-picture annotations for the grabbed frames in the "Latest AI Analyzer
 * results" card. Circles + leader lines + short labels drawn ON the photo
 * itself: green = looks good, yellow = needs work, red = fix. Tapping a
 * circle/label shows that fault's full cue + drill below the photo.
 * Honesty rule: a joint is only marked when it is clearly visible in that
 * frame (visibility > 0.58 — v3.47.0: the same bar the photo path's
 * "can't see" check uses. The old 0.5 bar let a joint at 0.55 get a
 * marker while the missing-joint note called it unseen). If a fault's
 * joints can't be seen, NO marker is drawn — the text below says
 * "Can't see [joint]" instead. */
var FRAME_MARK_VIS_MIN = 0.58;
var FRAME_JOINT_NAMES = { 0: 'nose', 2: 'left eye', 5: 'right eye', 7: 'left ear', 8: 'right ear',
  11: 'left shoulder', 12: 'right shoulder', 13: 'left elbow', 14: 'right elbow',
  15: 'left wrist', 16: 'right wrist', 23: 'left hip', 24: 'right hip',
  25: 'left knee', 26: 'right knee', 27: 'left ankle', 28: 'right ankle' };
function frameJointVisible(lm, idx){
  var p = lm && lm[idx];
  return !!(p && (p.v === undefined || p.v > FRAME_MARK_VIS_MIN));
}
function buildFrameMarks(fr, report, isBest){
  // Returns { marks, unmarked }. At most 5 marks per photo (phone-readable):
  // red top fix first, then up to 2 yellow minor faults, then green
  // strengths on the best frames only. Each fault marks ONE joint — its
  // first clearly visible joint — so the photo stays readable.
  var out = { marks: [], unmarked: [] };
  var lm = fr && fr.lm;
  if(!lm || !report) return out;
  var faults = report.faultList || [];
  var used = {};
  function addMark(idx, color, label, detail){
    if(!frameJointVisible(lm, idx) || used[idx]) return false;
    used[idx] = true;
    out.marks.push({ idx: idx, x: lm[idx].x, y: lm[idx].y, color: color, label: label, detail: detail });
    return true;
  }
  function markFault(f, color, labelPrefix){
    var joints = skelFaultJoints(f.check);
    for(var i = 0; i < joints.length; i++){
      if(addMark(joints[i], color, labelPrefix + f.fault,
        'Cue: “' + f.cue + '” Drill: ' + f.drill + '.')) return;
    }
    if(joints.length) out.unmarked.push({ fault: f.fault, joint: FRAME_JOINT_NAMES[joints[0]] || 'joint' });
  }
  if(faults[0]) markFault(faults[0], 'red', 'Fix: ');
  faults.slice(1, 3).forEach(function(f){ if(out.marks.length < 4) markFault(f, 'yellow', 'Needs work: '); });
  if(isBest){
    // Green = posture anchors that were NOT flagged, on a frame that
    // scored well. The label describes the frame, not a perfect joint.
    [23, 24, 11, 12].forEach(function(j){
      if(out.marks.length < 5) addMark(j, 'green', 'Looks good',
        'This frame scored ~' + pct(fr.score) + '% — ' + (FRAME_JOINT_NAMES[j] || 'joint') + ' held its shape.');
    });
  }
  return out;
}
function frameMarkColor(color){
  return color === 'red' ? '#ff5c5c' : color === 'yellow' ? '#ffd23d' : '#3ddc97';
}
function drawFrameMarks(canvas, marks){
  if(!canvas || !marks) return;
  var ctx = canvas.getContext('2d');
  if(!ctx) return;
  var w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  var fs = Math.max(11, Math.round(w * 0.04));
  ctx.font = '700 ' + fs + 'px Barlow, system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  /* v3.2.0 label layout (the owner's headline complaint: "the
   * descriptions are way too close"): labels used to sit beside their
   * marker with only frame-edge clamping, so on a worst frame — where
   * the flagged joints cluster — they piled onto the same spot and
   * truncated. Now every label lives in ONE column at the frame edge
   * opposite the athlete's centre, stacked in marker order with a
   * minimum gap, fully inside the frame, with a leader line to its
   * marker. Labels are shortened to fit the column instead of
   * running off the edge. */
  var pad = fs * 0.55, ph = fs * 1.9, gap = Math.max(4, fs * 0.35);
  var maxPw = Math.floor(w * 0.52);
  function fitLabel(text){
    var t = String(text || '');
    if(ctx.measureText(t).width + pad * 2 <= maxPw) return t;
    while(t.length > 4 && ctx.measureText(t + '…').width + pad * 2 > maxPw) t = t.slice(0, -1);
    return t + '…';
  }
  var centroidX = marks.length ? marks.reduce(function(s, m){ return s + m.x; }, 0) / marks.length : 0.5;
  var onRight = centroidX < 0.5;
  var laid = marks.map(function(m){
    var label = fitLabel(m.label);
    var pw = Math.min(maxPw, ctx.measureText(label).width + pad * 2);
    return { m: m, label: label, pw: pw, cx: m.x * w, cy: m.y * h };
  });
  laid.sort(function(a, b){ return a.cy - b.cy; });
  var colX = onRight ? (w - 2 - Math.max.apply(null, laid.map(function(l){ return l.pw; }))) : 2;
  var totalH = laid.length * ph + Math.max(0, laid.length - 1) * gap;
  var top = laid.length ? laid[0].cy - ph / 2 : 2;
  top = Math.max(2, Math.min(Math.max(2, h - 2 - totalH), top));
  laid.forEach(function(l, i){
    l.lx = onRight ? (w - 2 - l.pw) : colX;
    l.ly = top + i * (ph + gap);
    l.m._lab = { x: l.lx / w, y: l.ly / h, w: l.pw / w, h: ph / h };
  });
  laid.forEach(function(l){
    var m = l.m, color = frameMarkColor(m.color);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, w * 0.006);
    ctx.beginPath();
    ctx.moveTo(l.cx, l.cy);
    ctx.lineTo(onRight ? l.lx : l.lx + l.pw, l.ly + ph / 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.78)';
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(l.lx, l.ly, l.pw, ph, ph / 2);
    else ctx.rect(l.lx, l.ly, l.pw, ph);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(l.label, l.lx + pad, l.ly + ph / 2 + 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(l.cx, l.cy, Math.max(6, w * 0.02), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}
function frameMarkAt(marks, nx, ny, w, h){
  // Nearest mark to a normalized (0..1) point, or null. Tolerance is
  // generous so a finger tap on a phone can hit a small circle.
  if(!marks || !marks.length) return null;
  var tol = Math.max(0.12, (30 / Math.max(1, w)));
  var best = null, bestD = Infinity;
  marks.forEach(function(m){
    /* v3.2.0: a tap on the label counts too — labels now live in an
     * edge column, away from their markers. */
    if(m._lab && nx >= m._lab.x && nx <= m._lab.x + m._lab.w && ny >= m._lab.y && ny <= m._lab.y + m._lab.h){ best = m; bestD = 0; return; }
    var d = Math.sqrt(Math.pow(m.x - nx, 2) + Math.pow(m.y - ny, 2));
    if(d < bestD){ bestD = d; best = m; }
  });
  return bestD <= tol ? best : null;
}
function frameMarksFigureHtml(key, fr, caption, report, isBest){
  var built = buildFrameMarks(fr, report, isBest);
  AI.frameAnnotations[key] = built;
  var marks = built.marks;
  var html = '<figure class="ai-frame-annot" data-frame="' + key + '"><div class="ai-frame-stage">' +
    '<img src="' + fr.url + '" alt="' + caption + '">' +
    '<canvas class="ai-frame-marks" data-frame="' + key + '"></canvas></div>' +
    '<figcaption>' + caption + '</figcaption>';
  if(marks.length){
    html += '<p class="ai-frame-legend">Green = looks good · Yellow = needs work · Red = fix</p>' +
      '<button class="ghost-control small" type="button" data-marks-toggle="' + key + '">Hide markings</button>' +
      '<p class="ai-frame-detail" data-frame-detail="' + key + '">Tap a circle or label to see its fix.</p>';
  }
  // Below-photo detail text: quick read on the picture, full detail here.
  var good = marks.filter(function(m){ return m.color === 'green'; });
  if(good.length){
    var parts = [];
    if(good.some(function(m){ return m.idx === 23 || m.idx === 24; })) parts.push('hips');
    if(good.some(function(m){ return m.idx === 11 || m.idx === 12; })) parts.push('shoulders');
    html += '<p class="ai-frame-below"><strong>What looks good:</strong> ' +
      (parts.length ? parts.join(' and ') + ' held their shape.' : 'This frame held its shape.') + '</p>';
  }
  marks.filter(function(m){ return m.color !== 'green'; }).forEach(function(m){
    html += '<p class="ai-frame-below"><strong>' + (m.color === 'red' ? 'Work on: ' : 'Work on: ') + '</strong>' +
      m.label + ' — ' + m.detail + '</p>';
  });
  built.unmarked.forEach(function(u){
    html += '<p class="ai-frame-below ai-frame-cantsee">Can’t see ' + u.joint +
      ' in this frame — no marker drawn for ' + u.fault + '. The fix still counts; check the full video.</p>';
  });
  return html + '</figure>';
}
function sizeAndDrawFrameMarks(fig){
  if(!fig) return;
  var key = fig.getAttribute('data-frame');
  var built = AI.frameAnnotations[key];
  if(!built) return;
  var img = fig.querySelector('img');
  var canvas = fig.querySelector('canvas.ai-frame-marks');
  if(!img || !canvas) return;
  function draw(){
    if(img.naturalWidth > 0){ canvas.width = img.naturalWidth; canvas.height = img.naturalHeight; }
    else { canvas.width = 320; canvas.height = 240; }
    if(AI.frameMarksHidden[key]){ canvas.hidden = true; return; }
    canvas.hidden = false;
    drawFrameMarks(canvas, built.marks);
  }
  if(img.complete && img.naturalWidth > 0) draw();
  else img.onload = draw;
  if(!canvas._marksWired){
    canvas._marksWired = true;
    canvas.addEventListener('click', function(ev){
      var rect = canvas.getBoundingClientRect();
      var nx = (ev.clientX - rect.left) / Math.max(1, rect.width);
      var ny = (ev.clientY - rect.top) / Math.max(1, rect.height);
      var hit = frameMarkAt(built.marks, nx, ny, canvas.width, canvas.height);
      var detail = fig.querySelector('[data-frame-detail]');
      if(hit && detail) detail.textContent = hit.label + ' — ' + hit.detail;
      else if(detail) detail.textContent = 'Tap a circle or label to see its fix.';
    });
  }
  var toggle = fig.querySelector('[data-marks-toggle]');
  if(toggle && !toggle._marksWired){
    toggle._marksWired = true;
    toggle.addEventListener('click', function(){
      AI.frameMarksHidden[key] = !AI.frameMarksHidden[key];
      toggle.textContent = AI.frameMarksHidden[key] ? 'Show markings' : 'Hide markings';
      var legend = fig.querySelector('.ai-frame-legend');
      if(legend) legend.hidden = !!AI.frameMarksHidden[key];
      draw();
    });
  }
}
function drawAllFrameMarks(){
  var body = $('latestAiResultsBody');
  if(!body) return;
  body.querySelectorAll('figure.ai-frame-annot').forEach(function(fig){ sizeAndDrawFrameMarks(fig); });
}
function renderLatestAiPhoto(){
  var card = $('latestAiResults'), body = $('latestAiResultsBody');
  if(!card || !body) return;
  var s = AI.lastSession, rep = AI.deepReport;
  if(!s){ card.hidden = true; return; }
  AI.frameAnnotations = {};
  var repsHtml = '<p>Total reps: ' + totalReps(s) + '</p>';
  var faultsHtml;
  if(rep && rep.faultList.length){
    faultsHtml = '<h4>Top fixes</h4><ul>' + rep.faultList.map(function(f){
      return '<li><strong>' + f.fault + '</strong> — Cue: “' + f.cue + '” Drill: ' + f.drill + '.</li>';
    }).join('') + '</ul>';
  } else {
    faultsHtml = '<h4>Top fixes</h4><p>No repeated faults — nice.</p>';
  }
  var framesHtml = '';
  if(s.bestFrames.length){
    framesHtml = '<h4>Best frames</h4><div class="ai-best-frames">' + s.bestFrames.map(function(fr, i){
      return frameMarksFigureHtml('best' + i, fr,
        (ACTIVITY_LABEL[fr.activity] || fr.activity) + ' · ' + pct(fr.score) + '%', rep, true);
    }).join('') + '</div>';
  }
  if(AI.deep.worst){
    var wf = AI.deep.worst;
    framesHtml += '<h4>Worst frame</h4>' + frameMarksFigureHtml('worst', wf,
      worstCaption(wf), rep, false);
  }
  if(!framesHtml) framesHtml = '<p class="ai-note">No AI Photo kept from this one. A picture needs two frames in a row scoring 70% or more (looks good) or 55% or less (needs work).</p>';
  body.innerHTML = repsHtml + faultsHtml + framesHtml;
  card.hidden = false;
  drawAllFrameMarks();
  if(window.TrackLibrary) window.TrackLibrary.photosSoon();
}
/* v2.2.0 scan-done notifications: voice + optional device notification.
 * The toggle (aiNotifyToggle) asks for permission on tap — the browser
 * only grants Notification permission from a real tap. The preference
 * is a plain localStorage flag, never a server subscription. */
function scanNotifyWanted(){
  try{ return localStorage.getItem('trackAnalyzer.notify.device') === '1'; }catch(e){ return false; }
}
function setScanNotifyWanted(on){
  try{ localStorage.setItem('trackAnalyzer.notify.device', on ? '1' : '0'); }catch(e){}
}
function notifyScanDone(){
  /* Voice: same rule as "Recording has started/ended" — it speaks even
   * with Voice coaching off, because a finished scan is a system event. */
  if(window.TrackVoiceCue) window.TrackVoiceCue('Done'); else announce('Analysis complete.');
  if(scanNotifyWanted() && typeof Notification !== 'undefined' && Notification.permission === 'granted'){
    try{
      new Notification('Track Analyzer', { body: 'Analysis complete — see your AI Photo report and your new fix in Guide.' });
    }catch(e){}
  }
}
function paintNotifyToggle(){
  var btn = $('aiNotifyToggle');
  if(!btn) return;
  var granted = typeof Notification !== 'undefined' && Notification.permission === 'granted';
  var on = scanNotifyWanted() && granted;
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.textContent = on ? 'Scan notifications: on' : 'Notify me when scans finish';
}
function notifyAnalysisDone(){
  setTimeout(makeScanPhotos, 600);
  renderLatestFix();
  renderLatestAiPhoto();
  renderRunway();
  setBadge('photo', true);
  setBadge('guide', true);
  /* v2.2.0: the recording's best frame goes to AI Photo with its
   * annotations + You vs Pro — before this, nothing ever landed in
   * AI Photo from a recording (arm practice produced no best frames
   * at all, and nothing bridged the gap). Once per session. */
  if(AI.lastSession && AI.photoSentFor !== AI.lastSession && AI.lastSession.bestFrames && AI.lastSession.bestFrames.length){
    AI.photoSentFor = AI.lastSession;
    if(window.TrackPhoto && window.TrackPhoto.receiveFrame){
      window.TrackPhoto.receiveFrame({ url: AI.lastSession.bestFrames[0].url,
        label: 'Best frame from your ' + (ACTIVITY_LABEL[AI.lastSession.bestFrames[0].activity] || 'recording') });
    }
  }
  notifyScanDone();
  var toast = $('aiNotifyToast');
  if(toast){
    toast.hidden = false;
    clearTimeout(notifyToastTimer);
    notifyToastTimer = setTimeout(function(){ toast.hidden = true; }, 8000);
  }
}
function addBubble(html){
  var box = $('aiCallouts');
  if(!box) return;
  var b = document.createElement('div');
  b.className = 'ai-bubble';
  b.innerHTML = html;
  box.appendChild(b);
  while(box.children.length > 4) box.removeChild(box.firstChild);
}
function attachStream(video, stream){
  if(!video) return;
  video.srcObject = stream;
  video.muted = true;
  video.setAttribute('playsinline', '');
  /* Robust play: the kit retries on loadedmetadata/canplay, so a
   * stream attached while the panel is still hidden still becomes
   * visible once the panel shows (plain play() here used to fail
   * silently and leave a black preview). */
  if(window.TrackCam && window.TrackCam.playVideo) window.TrackCam.playVideo(video);
  else { var p = video.play(); if(p && p.catch) p.catch(function(){}); }
}
/* Single camera: open via the camera kit (chosen device / facing first,
 * then ANY available camera — this is what makes a PC webcam work).
 * Falls back to a direct request if the kit ever fails to load. */
function openSingleCamera(){
  if(window.TrackCam){
    var pref = {};
    if(AI.camDeviceId) pref.deviceId = AI.camDeviceId;
    else if(AI.facing) pref.facing = AI.facing;
    return window.TrackCam.openCamera(pref).then(function(stream){
      AI.ownStream = stream;
      var d = window.TrackCam.currentDeviceId(stream);
      if(d) AI.camDeviceId = d;
      return stream;
    });
  }
  return new Promise(function(resolve, reject){
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ reject(new Error('Camera not supported on this device.')); return; }
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: AI.facing, width: { ideal: 1280 }, height: { ideal: 720 } } })
      .then(function(stream){ AI.ownStream = stream; resolve(stream); }).catch(reject);
  });
}
function camErrorText(err){
  if(window.TrackCam) return window.TrackCam.cameraErrorText(err);
  return 'Camera didn’t start — tap to try again.';
}
/* Camera on/off (single camera). OFF ends a running recording first (same
 * as Stop — announces “Recording has ended.” and runs the deep check), so
 * the app never silently records a black feed. ON starts watching again. */
function setSingleCamera(on){
  AI.camOff = !on;
  var btn = $('aiCamToggleBtn');
  if(btn){
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = on ? 'Camera: on' : 'Camera: off';
  }
  showEl($('aiCamOff'), !on);
  var v = $('aiVideo');
  if(v) v.style.visibility = on ? '' : 'hidden';
  if(!on){
    if(AI.running) stopAndAnalyze();
    else if(AI.mode === 'watching') stopAI();
    else if(AI.ownStream){ AI.ownStream.getTracks().forEach(function(t){ t.stop(); }); AI.ownStream = null; if(v) v.srcObject = null; }
    setGestureStatus('off');
    setText('aiSeeing', 'Camera off.');
    setText('aiCantSee', '—');
    clearLiveScore(); clearLiveSkeleton();
  } else if(AI.mode === 'idle'){
    /* v4.0.2: camera start = new scan — old score/results clear first. */
    clearAnalyzerResults('Scanning — looking for the athlete…');
    startWatching();
  }
}
/* Switch camera (single camera): cycle this device's REAL cameras —
 * front / back on phones, every webcam on a PC. Swaps the live stream
 * without stopping the session. One camera only? Stays on it, no error. */
function switchSingleCamera(){
  if(AI.camOff){ setText('aiSeeing', 'Camera is off — turn it on first, then switch.'); return; }
  if(AI.usingDual){ setText('aiSeeing', 'Two cameras are connected — switch each camera in Two cameras below.'); return; }
  if(AI.ownStream && window.TrackCam){
    window.TrackCam.nextCamera(AI.ownStream).then(function(n){
      if(n.onlyOne){ setText('aiSeeing', 'Only one camera on this device — staying on it.'); return; }
      var oldStream = AI.ownStream;
      AI.camDeviceId = n.deviceId;
      openSingleCamera().then(function(stream){
        attachStream($('aiVideo'), stream);
        if(oldStream && oldStream !== stream) oldStream.getTracks().forEach(function(t){ t.stop(); });
        resetScanTracking(); clearLiveScore(); clearLiveSkeleton();
        setText('aiSeeing', 'Switched camera — scanning…');
      }).catch(function(err){
        AI.camDeviceId = null;
        setText('aiSeeing', camErrorText(err));
      });
    });
    return;
  }
  // No live stream yet: flip the preferred facing for the next start.
  AI.facing = AI.facing === 'environment' ? 'user' : 'environment';
  AI.camDeviceId = null;
  if(AI.mode === 'idle') startWatching();
}
function makePose(onResult){
  var pose = new Pose({ locateFile: function(f){ return 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/' + f; } });
  pose.setOptions({ modelComplexity: 1, smoothLandmarks: true, enableSegmentation: true, smoothSegmentation: true, minDetectionConfidence: 0.6, minTrackingConfidence: 0.6 });
  pose.onResults(onResult);
  return pose;
}
/* ================= v3.1.0 subject lock + quality =================
 * BlazePose returns ONE pose per frame with no identity. On real
 * clips it happily switches to a background passerby — and after the
 * athlete leaves the frame it "finds" people in background clutter
 * (the owner's test clip: 6 straight frames of a pose with a 0.04
 * torso where the athlete's was 0.11-0.14). gatePose() is the lock:
 * the first athlete-sized pose acquires the subject; later poses
 * must be continuous with the subject's predicted position AND a
 * similar size, or they are set aside as someone/something else.
 * A pose whose torso is under 5% of frame height is never acquired:
 * at start-analysis distances that is clutter or a distant passerby. */
function visOf(p){ return !p ? 0 : (p.visibility === undefined ? 1 : p.visibility); }
function poseHipTorso(lm){
  if(!lm || !lm[11] || !lm[23]) return null;
  function midVis(a, b){
    var pa = lm[a], pb = lm[b];
    if(!pa || !pb) return null;
    var va = visOf(pa), vb = visOf(pb);
    if(va > 0.4 && vb > 0.4) return { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
    return va >= vb ? { x: pa.x, y: pa.y } : { x: pb.x, y: pb.y };
  }
  var sh = midVis(11, 12), hip = midVis(23, 24);
  if(!sh || !hip) return null;
  return { hip: hip, sh: sh, torso: Math.hypot(sh.x - hip.x, sh.y - hip.y) };
}
function isAthleteSized(lm){
  var pt = poseHipTorso(lm);
  return !!pt && pt.torso >= 0.05;
}
function frameNowMs(){
  if(AI.clipMode){
    var v = $('aiVideo');
    if(v && isFinite(v.currentTime)) return Math.round(v.currentTime * 1000);
  }
  return Date.now();
}
function noteSubjectMiss(){
  var subj = AI.subject;
  if(!subj) return;
  subj.misses++;
  var now = frameNowMs();
  if(AI.subjectGoneAt == null && now - subj.t > 750) AI.subjectGoneAt = subj.t;
  /* Live only: after 2.5s unseen, release the lock so a new athlete
   * can step in. Clips keep the lock: the subject is the subject. */
  if(!AI.clipMode && now - subj.t > 2500) AI.subject = null;
}

/* ================= v4.0.2 truthful scan =================
 * Old results never ride into a new scan: a new clip or camera start
 * clears the score (shows —), the skeleton, the classic rep window,
 * the summary/report and the last-session card, and says Scanning.
 * No humanPoseGate pass = no score and no skeleton that frame; the
 * confidence line states measured frames % and joints seen, and low
 * confidence shows no score instead of an invented one. */
function resetScanTracking(){
  AI.trackState = { locked:false, misses:0, lastOkT:0 };
  AI.emaLm = null; AI.displayLm = null; AI.gateInfo = null; AI.roi = null; AI.poseTransforms = [];
  AI.subject = null; AI.subjectGoneAt = null;
  AI.lastRawLm = null; AI.lastLandmarks1 = null;
  AI.lastClassic = null; AI.lastTripped = null;
  if(window.TrackClassic && window.TrackClassic.resetClassic) window.TrackClassic.resetClassic();
}

/* ================= v4.2.0 frame-by-frame clip scan + joint labels ====
 * Uploaded clips no longer play in real time while pose samples a few
 * frames: the clip pauses and seeks frame by frame (max 240 frames),
 * pose runs on EVERY scanned frame, a miss retries the SAME frame as
 * a crop-zoom (small athlete), and progress shows frame/time/found.
 * Joint chips point at the measured good / needs-work joints. The
 * score is the median of measured frames only — no athlete, no score. */
var JOINT_FOR_LABEL = { 'Trunk angle':[23,24], 'Foot strike':[27,28], 'Thigh separation':[25,26],
  'Projection':[23,24], 'Hand separation':[15,16], 'Rear-leg extension':[25,26],
  'Hips above shoulders':[23,24], 'Torso angle in set':[11,12], 'Front knee bend':[25,26],
  'Depth':[25,26], 'Back angle':[23,24], 'Knee tracking':[25,26], 'Hinge angle':[23,24],
  'Bar path (shin)':[27,28], 'Knee angle':[25,26], 'Elbow angle':[13,14],
  'Bar control':[15,16], 'Elbow symmetry':[13,14] };
function pickJoint(lm, idxs){
  var best=null;
  (idxs||[]).forEach(function(i){ var p=lm&&lm[i];
    if(p && (p.visibility===undefined||p.visibility>0.35) && (!best||(p.visibility||0)>(best.p.visibility||0))) best={i:i,p:p}; });
  return best;
}
function jointLabelsFor(scored, lm){
  if(!scored || !lm || !scored.metrics) return [];
  var out=[], bi=-1, wi=-1;
  /* v4.5.0: a not-measured metric is NaN (band/ceilS of a hidden
   * joint), and typeof NaN is 'number' — so a NaN first metric used
   * to claim best AND worst, and both labels vanished even when
   * other checks were really measured. Skip non-finite metrics,
   * the same rule the deep report already uses. */
  scored.metrics.forEach(function(m,j){ if(typeof m!=='number' || !isFinite(m)) return;
    if(bi<0||m>scored.metrics[bi]) bi=j; if(wi<0||m<scored.metrics[wi]) wi=j; });
  if(bi>=0 && scored.metrics[bi]>=70){
    var g=pickJoint(lm, JOINT_FOR_LABEL[scored.labels[bi]]||[23,24]);
    if(g) out.push({kind:'good', x:g.p.x, y:g.p.y, text:'✓ Looks good: '+scored.labels[bi]});
  }
  if(wi>=0 && wi!==bi && scored.metrics[wi]<70){
    var w=pickJoint(lm, (scored.tripped&&skelFaultJoints(scored.tripped).length)?skelFaultJoints(scored.tripped):(JOINT_FOR_LABEL[scored.labels[wi]]||[25,26]));
    if(w) out.push({kind:'needs', x:w.p.x, y:w.p.y, text:'⚠ Needs work: '+scored.labels[wi]});
  }
  return out;
}
var _jointLabelCache={at:0,vw:0,vh:0,ox:0,oy:0,sx:1,sy:1,html:null};
function renderJointLabels(labels){
  var box=$('aiJointLabels'); if(!box) return;
  /* Map through the letterboxed video rect, same as the rig —
   * raw % put chips off the athlete on 16:9-in-4/3.
   * v4.9.2 perf: clientWidth/Height reads forced layout on every
   * call (right after DOM writes elsewhere). The fractions only
   * change on resize/clip change, so cache them for 250ms and
   * skip the innerHTML rebuild when the chips are identical. */
  var v=$('aiVideo'), c=_jointLabelCache, now=Date.now();
  if(v&&v.videoWidth>0&&(now-c.at>250||c.vw!==v.videoWidth||c.vh!==v.videoHeight)){
    c.at=now; c.vw=v.videoWidth; c.vh=v.videoHeight;
    c.ox=0; c.oy=0; c.sx=1; c.sy=1;
    if(v.clientWidth>0){
      var sc=Math.min(v.clientWidth/v.videoWidth, v.clientHeight/v.videoHeight);
      c.sx=(v.videoWidth*sc)/v.clientWidth; c.sy=(v.videoHeight*sc)/v.clientHeight;
      c.ox=(1-c.sx)/2; c.oy=(1-c.sy)/2;
    }
  }
  var html=(labels||[]).map(function(l){
    var x=Math.max(14,Math.min(86,(c.ox+l.x*c.sx)*100)), y=Math.max(10,Math.min(96,(c.oy+l.y*c.sy)*100));
    return '<span class="ai-joint-chip'+(l.kind==='needs'?' needs':'')+'" style="left:'+x.toFixed(1)+'%;top:'+y.toFixed(1)+'%">'+escHtml(l.text)+'</span>';
  }).join('');
  if(html!==c.html){ c.html=html; box.innerHTML=html; }
}
function measuredMedianScore(){
  /* v4.5.0: a measured 0% frame is a real measurement and counts.
   * Dropping zeros lifted the clip percent by hiding the worst
   * measured frames. Only finite scores count; the under-5-frames
   * and under-30%-coverage gates below are unchanged. */
  var a=(AI.measuredScores||[]).filter(function(x){return typeof x==='number' && isFinite(x) && x>=0;});
  if(a.length<5) return null;
  /* v4.3.0 coverage gate (from Claude rep-check audit): a score from
   * a clip where the athlete was found in under 30% of scanned
   * frames is not a truthful clip score — show — instead. */
  if(AI.scanTotal>0 && (AI.scanFound||0)/AI.scanTotal<0.3) return null;
  return Math.round(median(a));
}
/* v4.7.0 measured breakdown: every number below is computed only
 * from frames/checks really measured in THIS clip. A check that was
 * hidden (NaN/null) adds no value and lowers that check's own count;
 * it is never filled in. Fault frequency is tripped frames divided
 * by measured frames. Consistency is the middle-half spread (IQR)
 * of measured frame scores — descriptive, not a second score. */
function quartileOf(sorted,q){
  if(!sorted.length) return null;
  var pos=(sorted.length-1)*q, lo=Math.floor(pos), hi=Math.ceil(pos);
  return sorted[lo]+(sorted[hi]-sorted[lo])*(pos-lo);
}
function recordMeasuredFrame(scored,t,activity){
  if(!scored || !(scored.metricsMeasured>0)) return;
  var rec={t:(typeof t==='number'&&isFinite(t)?t:null),activity:activity||'',score:scored.score,
    tripped:scored.tripped||null,
    joints:(AI.gateInfo&&typeof AI.gateInfo.jointsSeen==='number')?AI.gateInfo.jointsSeen:null,
    athleteH:(AI.gateInfo&&AI.gateInfo.bbox&&typeof AI.gateInfo.bbox.h==='number')?AI.gateInfo.bbox.h:null};
  (AI.measuredFrames=AI.measuredFrames||[]).push(rec);
  AI.measuredChecks=AI.measuredChecks||{};
  (scored.labels||[]).forEach(function(label,j){
    var v=scored.metrics&&scored.metrics[j];
    if(typeof v!=='number'||!isFinite(v)) return;
    (AI.measuredChecks[label]=AI.measuredChecks[label]||[]).push(v);
  });
  if(scored.tripped){ AI.measuredFaults=AI.measuredFaults||{};
    AI.measuredFaults[scored.tripped]=(AI.measuredFaults[scored.tripped]||0)+1; }
  AI.lastFrameScore={t:rec.t,score:rec.score,activity:rec.activity};
}
function measuredBreakdown(){
  var frames=(AI.measuredFrames||[]).filter(function(f){return f&&typeof f.score==='number'&&isFinite(f.score);});
  if(!frames.length) return null;
  var scores=frames.map(function(f){return f.score;}).slice().sort(function(a,b){return a-b;});
  var checks=Object.keys(AI.measuredChecks||{}).map(function(label){
    var vals=AI.measuredChecks[label].filter(function(v){return typeof v==='number'&&isFinite(v);});
    return {label:label,median:vals.length?Math.round(median(vals)):null,measured:vals.length,
      ofFrames:frames.length,pctFrames:frames.length?Math.round(100*vals.length/frames.length):0};
  }).filter(function(c){return c.measured>0;}).sort(function(a,b){return a.median-b.median;});
  var faults=Object.keys(AI.measuredFaults||{}).map(function(k){
    return {fault:k,count:AI.measuredFaults[k],pct:Math.round(100*AI.measuredFaults[k]/frames.length)};
  }).sort(function(a,b){return b.count-a.count;});
  var best=frames[0],worst=frames[0];
  frames.forEach(function(f){ if(f.score>best.score)best=f; if(f.score<worst.score)worst=f; });
  var joints=frames.map(function(f){return f.joints;}).filter(function(v){return typeof v==='number';});
  var heights=frames.map(function(f){return f.athleteH;}).filter(function(v){return typeof v==='number'&&v>0;});
  var q1=quartileOf(scores,0.25),q3=quartileOf(scores,0.75);
  return {frames:frames.length,score:measuredMedianScore(),checks:checks,faults:faults,
    best:best,worst:worst,spread:(q1===null||q3===null)?null:Math.round(q3-q1),
    low:scores[0],high:scores[scores.length-1],
    jointsMedian:joints.length?Math.round(median(joints)):null,
    athletePct:heights.length?Math.round(100*median(heights)):null,
    coverage:(AI.scanTotal>0)?Math.round(100*(AI.scanFound||0)/AI.scanTotal):null,
    scanFound:AI.scanFound||0,scanTotal:AI.scanTotal||0};
}
function measuredReportText(){
  var b=measuredBreakdown(); if(!b) return 'Track Analyzer: no clear athlete measured — no score.';
  /* v4.23.0: when coverage is too low for a truthful clip score, hide
   * every score percentage here too (checks, frame range, best/worst,
   * fault share) — counts and times still show. The on-screen checks
   * already hid theirs; the copied report had been missed. */
  var low=b.score===null;
  var lines=['Track Analyzer measured report (this clip only, rule-based — not a learned model)',
    'Score: '+(low?'— (not enough measured coverage)':b.score+'% (middle of '+b.frames+' measured frames)'),
    'Athlete found: '+b.scanFound+' of '+b.scanTotal+' scanned frames'+(b.coverage===null?'':' ('+b.coverage+'%)')];
  if(low) lines.push('Percentages hidden: coverage was too low for a truthful score. Film again with your whole body in frame.');
  else lines.push('Frame scores: low '+b.low+'% · high '+b.high+'% · middle-half spread '+b.spread+' points');
  if(b.jointsMedian!==null) lines.push('Joints seen (middle frame): '+b.jointsMedian+'/33');
  if(b.athletePct!==null) lines.push('Athlete height in frame (middle): about '+b.athletePct+'% of frame height');
  lines.push('Checks (weakest first, middle value · frames measured):');
  b.checks.forEach(function(c){lines.push('- '+c.label+': '+(low?'—':c.median+'%')+' · '+c.measured+'/'+c.ofFrames+' frames');});
  if(b.faults.length){ lines.push('Faults seen:');
    b.faults.forEach(function(f){lines.push('- '+f.fault+': '+f.count+'/'+b.frames+' measured frames'+(low?'':' ('+f.pct+'%)'));}); }
  else lines.push('Faults seen: none tripped in measured frames.');
  if(b.best.t!==null) lines.push('Best measured frame: '+b.best.t.toFixed(1)+'s'+(low?'':' · '+b.best.score+'%'));
  if(b.worst.t!==null) lines.push('Worst measured frame: '+b.worst.t.toFixed(1)+'s'+(low?'':' · '+b.worst.score+'%'));
  return lines.join('\n');
}
function jumpToMeasuredFrame(which){
  var b=measuredBreakdown(); if(!b) return;
  var target=which==='worst'?b.worst:b.best, cv=$('aiVideo');
  if(!cv||target.t===null) return;
  var frames=AI.detectedFrames||[], bestI=-1,bestD=1e9;
  frames.forEach(function(f,i){var d=Math.abs(f.t-target.t); if(d<bestD){bestD=d;bestI=i;}});
  cv.pause();
  seekClip(cv,target.t).then(function(ok){
    if(!ok) return;
    if(bestI>=0&&bestD<0.25&&frames[bestI].lm){ drawLiveSkeleton(frames[bestI].lm);
      renderJointLabels(frames[bestI].labels||[]);
      var s=$('aiDetectedSlider'); if(s&&!s.hidden)s.value=bestI; }
    setText('aiSeeing',(which==='worst'?'Worst':'Best')+' measured frame · '+target.t.toFixed(1)+'s'+(b.score===null?'':' · '+target.score+'%'));
  });
}
function renderMeasuredBreakdown(){
  var box=$('aiMeasuredBreakdown'); if(!box) return;
  var b=measuredBreakdown();
  if(!b){ box.hidden=true; box.innerHTML=''; return; }
  var film=[];
  if(b.coverage!==null&&b.coverage<60) film.push('athlete was lost in many frames — keep whole body in frame');
  if(b.athletePct!==null&&b.athletePct<35) film.push('athlete is small in frame — move camera closer');
  if(b.jointsMedian!==null&&b.jointsMedian<16) film.push('many joints hidden — film side-on, brighter light');
  var h='<h4>Measured breakdown — this clip only</h4>';
  h+='<p class="ai-note">Score '+(b.score===null?'— (coverage too low for a truthful score)':'<strong>'+b.score+'%</strong>')+
    ' · '+b.frames+' measured frames · athlete found '+b.scanFound+'/'+b.scanTotal+' scanned'+
    (b.coverage===null?'':' ('+b.coverage+'%)')+(b.score===null?'. Percentages hidden: coverage was too low for a truthful score.':' · frame scores '+b.low+'–'+b.high+'%, middle-half spread '+b.spread+' points.')+'</p>';
  if(b.jointsMedian!==null||b.athletePct!==null)
    h+='<p class="ai-note">Camera check: '+(b.jointsMedian!==null?'joints seen '+b.jointsMedian+'/33':'')+
      (b.jointsMedian!==null&&b.athletePct!==null?' · ':'')+
      (b.athletePct!==null?'athlete about '+b.athletePct+'% of frame height':'')+'.</p>';
  if(film.length) h+='<p class="ai-note"><strong>Film better next time:</strong> '+escHtml(film.join('; '))+'.</p>';
  if(b.checks.length){ h+='<ul class="ai-measured-checks">';
    b.checks.forEach(function(c){ h+='<li><span>'+escHtml(c.label)+'</span><strong>'+(b.score===null?'—':c.median+'%')+'</strong><small>'+c.measured+'/'+c.ofFrames+' frames</small></li>'; });
    h+='</ul>'; }
  h+=b.faults.length?'<p class="ai-note">Faults: '+b.faults.map(function(f){return escHtml(f.fault)+' '+f.count+'/'+b.frames+(b.score===null?'':' ('+f.pct+'%)');}).join(' · ')+'</p>'
    :'<p class="ai-note">Faults: none tripped in measured frames.</p>';
  h+='<div class="ai-measured-actions"><button type="button" class="ghost-control" id="aiJumpBest">Best frame'+(b.best.t===null?'':' '+b.best.t.toFixed(1)+'s'+(b.score===null?'':' · '+b.best.score+'%'))+'</button>'+
     '<button type="button" class="ghost-control" id="aiJumpWorst">Worst frame'+(b.worst.t===null?'':' '+b.worst.t.toFixed(1)+'s'+(b.score===null?'':' · '+b.worst.score+'%'))+'</button>'+
     '<button type="button" class="ghost-control" id="aiCopyReport">Copy measured report</button></div>'+
     '<p class="ai-note" id="aiCopyReportStatus" aria-live="polite"></p>';
  box.innerHTML=h; box.hidden=false;
  var jb=$('aiJumpBest'),jw=$('aiJumpWorst'),cp=$('aiCopyReport');
  if(jb)jb.addEventListener('click',function(){jumpToMeasuredFrame('best');});
  if(jw)jw.addEventListener('click',function(){jumpToMeasuredFrame('worst');});
  if(cp)cp.addEventListener('click',function(){
    var txt=measuredReportText();
    function done(ok){setText('aiCopyReportStatus',ok?'Copied. Paste it anywhere.':'Copy blocked by browser — report stays on screen above.');}
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(function(){done(true);},function(){done(false);});
    else done(false);
  });
}
/* v4.3.0 tile search (Claude rep-check idea, our gate): when the
 * full frame finds nobody and no crop ROI exists yet, search six
 * overlapping 60% tiles so a small/distant athlete gets measured on
 * more pixels. Every tile result still passes humanPoseGate +
 * segmentation mask — a tile never lowers the human bar. */
function tileRois(){
  var out=[];
  [0,0.2,0.4].forEach(function(fx){ [0,0.4].forEach(function(fy){
    out.push({x:fx,y:fy,w:0.6,h:0.6}); }); });
  /* Closer tiles across the middle band, for a small or crouched athlete. */
  [0,0.3,0.6].forEach(function(fx){ out.push({x:fx,y:0.3,w:0.4,h:0.4}); });
  return out;
}
function tapRoi(){
  if(!AI.tapPoint) return null;
  var w=0.45,h=0.6;
  return {x:Math.max(0,Math.min(1-w,AI.tapPoint.x-w/2)),
          y:Math.max(0,Math.min(1-h,AI.tapPoint.y-h/2)),w:w,h:h};
}
/* Zoom the view onto the athlete while scanning. Video, lines and labels move
 * together; only the display changes, never the measured frames. */
function zoomFor(lm){
  var x0 = 1, y0 = 1, x1 = 0, y1 = 0, n = 0;
  (lm || []).forEach(function(p){
    if(!p || p.visibility < 0.5 || p.v < 0.5) return;
    n++; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  });
  if(n < 8) return null;
  if(y1 - y0 >= 0.3 || x1 - x0 >= 0.4) return null; /* big enough to see: no zoom */
  var s = Math.max(1, Math.min(2, 0.6 / (y1 - y0), 0.75 / (x1 - x0))), max = (s - 1) / 2;
  function shift(c){ return Math.max(-max, Math.min(max, s * (0.5 - c))) * 100; }
  return { s: s, x: shift((x0 + x1) / 2), y: shift((y0 + y1) / 2) };
}
function scanZoom(z){
  var v = $('aiVideo'); if(!v || !v.style) return;
  var card = v.parentNode;
  if(card && card.getAttribute && +card.getAttribute('data-rot')) z = null; /* rotation owns the transform */
  /* Only the picture is scaled; lines and labels hide while zoomed so they can never sit off the body. */
  v.style.transform = z ? 'translate(' + z.x + '%,' + z.y + '%) scale(' + z.s + ')' : '';
  ['aiSkelOverlay','aiJointLabels'].forEach(function(id){ var el = $(id); if(el && el.style) el.style.visibility = z ? 'hidden' : ''; });
  if(card && card.style) card.style.overflow = z ? 'hidden' : '';
  if(z && !AI.zoomTimer) AI.zoomTimer = setInterval(function(){
    if(!AI.frameScan){ clearInterval(AI.zoomTimer); AI.zoomTimer = null; scanZoom(null); }
  }, 300);
}
function scanProgress(done,total,t,dur,found){
  var last = (AI.detectedFrames || [])[(AI.detectedFrames || []).length - 1];
  var z = done < total && last && zoomFor(last.lm);
  scanZoom(z || null);
  var wrap=$('aiScanProgress'); if(wrap) showEl(wrap,true);
  var bar=$('aiScanBar'); if(bar) bar.style.width=(total?Math.round(100*done/total):0)+'%';
  var lockNote = AI.subject ? (AI.roi ? ' · locked on athlete, zoomed in and following' : ' · locked on athlete') : ' · searching for athlete';
  setText('aiScanLabel','Scanning frame '+done+' of '+total+' · '+t.toFixed(1)+'s / '+dur.toFixed(1)+'s · athlete found in '+found+' frames'+lockNote);
  setText('aiSeeing','Scanning clip frame by frame — '+done+'/'+total);
}
function seekClip(cv,t){
  /* v4.9.0 frame-exact: resolve true only when the seek LANDED on t
   * (seeked event + currentTime check, one retry). Timeout resolves
   * false so pose never runs on the previous frame labelled as t.
   * A newer seek supersedes older ones. */
  var token=(AI.seekToken=(AI.seekToken||0)+1);
  return new Promise(function(res){
    var done=false,timer=null,retried=false;
    function fin(ok){ if(done)return; done=true; cv.removeEventListener('seeked',onSeeked);
      if(timer)clearTimeout(timer); res(!!ok && token===AI.seekToken); }
    function landed(){ return Math.abs((cv.currentTime||0)-t)<0.04 && !cv.seeking; }
    function onSeeked(){ if(landed()) fin(true); }
    cv.addEventListener('seeked',onSeeked);
    try{ cv.currentTime=t; }catch(e){ fin(false); return; }
    if(landed()){ fin(true); return; }
    timer=setTimeout(function(){
      if(landed()){ fin(true); return; }
      if(!retried){ retried=true; try{ cv.currentTime=t; }catch(e){}
        timer=setTimeout(function(){ fin(landed()); },1200); return; }
      fin(false);
    },1200);
  });
}
function showDetectedSlider(cv){
  var s=$('aiDetectedSlider'), frames=AI.detectedFrames||[];
  if(!s) return;
  if(frames.length<2){ s.hidden=true; return; }
  s.max=frames.length-1; s.value=0; s.hidden=false;
  s.oninput=function(){
    var f=frames[Number(s.value)]; if(!f) return;
    cv.pause();
    seekClip(cv,f.t).then(function(ok){
      if(!ok) return;
      drawLiveSkeleton(f.lm); renderJointLabels(f.labels||[]);
      setText('aiSeeing','Detected frame '+(Number(s.value)+1)+' of '+frames.length+' · '+f.t.toFixed(1)+'s'+
        (typeof f.score==='number'?' · measured '+f.score+'%':''));
    });
  };
}
function runFrameScan(cv){
  if(AI.frameScan) return;
  var dur=AI.clipSecs||cv.duration;
  if(!isFinite(dur)||dur<=0){
    /* v4.11.9: a recorded clip that will not read must not throw the
     * rep away — fall back to the live measurements from recording. */
    if(restoreLiveFallback()){ AI.frameScan=false; setText('aiSeeing','Recorded clip could not be re-read — showing the live analysis instead.'); stopAndAnalyze(); return; }
    setText('aiSeeing','Could not read this clip on this device — try MP4 (H.264). No score was made.'); AI.frameScan=false; stopAI(); return; }
  AI.frameScan=true; AI.scanFound=0; AI.lostStreak=0; AI.detectedFrames=[]; AI.detectedClip=cv.src;
  var runId=(AI.scanRunId=(AI.scanRunId||0)+1); /* v4.7.0 stale-scan guard */
  var total=Math.max(1,Math.min(240,Math.round(dur*30)));
  AI.scanTotal=total;
  var step=dur/total, i=0;
  cv.pause();
  function next(){
    if(runId!==AI.scanRunId) return; /* a newer clip owns the scan now */
    if(!AI.running||!AI.clipMode){ AI.frameScan=false; return; }
    if(i>=total){
      AI.frameScan=false; AI.scanFinishing=true; /* timer must not rescore */
      scanProgress(total,total,dur,dur,AI.scanFound);
      showDetectedSlider(cv);
      renderMeasuredBreakdown();
      var finish=function(){ if(runId!==AI.scanRunId) return;
        /* v4.11.9: scan found nobody but the live recording measured
         * real frames — use those instead of a dead no-score. */
        if(AI.scanFound===0 && restoreLiveFallback())
          setText('aiSeeing','Frame scan found no clear athlete — showing the live analysis instead.');
        else AI.liveFallback=null;
        stopAndAnalyze(); };
      if(AI.labelBest && AI.labelBest.lm){
        seekClip(cv,AI.labelBest.t).then(function(ok){
          if(runId!==AI.scanRunId) return;
          if(ok){ drawLiveSkeleton(AI.labelBest.lm); renderJointLabels(AI.labelBest.labels); }
          finish();
        });
      } else finish();
      return;
    }
    var t=Math.min(dur-0.01,i*step); i++;
    seekClip(cv,t).then(function(ok){
      if(runId!==AI.scanRunId) return;
      if(!ok){ AI.scanSeekFails=(AI.scanSeekFails||0)+1; return null; }
      if(!AI.running||!AI.clipMode){ AI.frameScan=false; return; }
      scanProgress(i,total,t,dur,AI.scanFound);
      var foundHere=false;
      function noteFound(g){ if(g && !foundHere){ foundHere=true; AI.scanFound++;
        var lf=AI.lastFrameScore;
        (AI.detectedFrames=AI.detectedFrames||[]).push({t:t,lm:AI.lastRawLm||g,
          score:(lf&&Math.abs(lf.t-t)<0.05)?lf.score:null,
          labels:(AI.lastFrameScore&&Math.abs(AI.lastFrameScore.t-t)<0.02)?(AI.lastJointLabels||[]):[]}); } }
      return sendAnalyzerPose(cv).then(function(gated){
        noteFound(gated); if(foundHere) return null;
        /* Small athlete: same frame again as crop-zoom (the crop
         * follows the athlete's predicted place). */
        if(AI.roi) return sendAnalyzerPose(cv).then(function(g2){ noteFound(g2); });
        return null;
      }).then(function(){
        if(foundHere) return null;
        /* v4.4.0 reacquire: still lost — zoom out around the last
         * locked place and look again on this same frame. */
        if(AI.roi && window.TrackRig && window.TrackRig.expandRoi)
          return sendAnalyzerPose(cv, window.TrackRig.expandRoi(AI.roi, 1.6)).then(noteFound);
        return null;
      }).then(function(){
        if(foundHere) return null;
        /* Tile search when nobody has been found yet, or the lock
         * has been lost for several frames (v4.4.0: a found-then-
         * lost athlete gets searched for again, not abandoned). */
        if(AI.scanFound>0 && (AI.lostStreak||0) < 4) return null;
        var tiles=tileRois(), tr=tapRoi(); if(tr) tiles.unshift(tr);
        var chain=Promise.resolve();
        tiles.forEach(function(tile){
          chain=chain.then(function(){
            if(foundHere) return null;
            return sendAnalyzerPose(cv,tile).then(noteFound);
          });
        });
        return chain;
      }).then(function(){
        AI.lostStreak = foundHere ? 0 : (AI.lostStreak||0) + 1;
      });
    }).then(next).catch(next);
  }
  next();
}

function confidenceLine(){
  var q = AI.quality, g = AI.gateInfo;
  var sampled = q ? q.sampled : 0;
  /* Watching measures presence (accepted), coaching/clip measures
   * scored frames — either way the % is frames really measured. */
  var measured = q ? (AI.mode === 'watching' ? q.accepted : q.scored) : 0;
  var joints = g && typeof g.jointsSeen === 'number' ? g.jointsSeen
    : (q && typeof q.jointsSeen === 'number' ? q.jointsSeen : 0);
  if(!sampled) return 'Confidence: scanning — no athlete measured yet. Score stays — until a real athlete is seen.';
  var pctMeas = Math.round(100 * measured / Math.max(1, sampled));
  var base = 'Confidence: measured ' + measured + ' of ' + sampled + ' frames (' + pctMeas + '%) · joints seen ' + joints + '/33';
  if(!g || !g.ok) return base + ' — low confidence: no clear athlete right now, so no score and no skeleton.';
  if(pctMeas < 40 || joints < 12) return base + ' — low confidence: film closer, side-on, whole body in frame.';
  return base + (AI.clipMode ? ' · score is the middle of measured frames only.' : '.');
}
function updateConfidence(){
  /* Replay after a finished scan must not rewrite its confidence. */
  if(!AI.running && AI.mode !== 'watching') return;
  setText('aiConfidence', confidenceLine());
}
/* Clear ONLY the live score surface (athlete lost / camera switch):
 * the previous score must not stay on screen with nobody there. */
function clearLiveScore(){
  /* v4.9.0: labels die with the athlete — no chips floating on an
   * empty track. In a clip the measured median stands (it is from
   * frames really measured); only live score clears. */
  renderJointLabels([]); AI.lastJointLabels=[];
  if(AI.clipMode){ var med=measuredMedianScore(); setText('aiScore', med!==null?med+'%':'—'); }
  else setText('aiScore', '—');
  setText('aiGood', '—'); setText('aiFix', '—');
  AI.lastClassic = null; AI.lastTripped = null;
  AI.lastRawLm = null; AI.lastLandmarks1 = null;
  renderClassicMetrics(null);
  if(window.TrackClassic && window.TrackClassic.resetClassic) window.TrackClassic.resetClassic();
  updateConfidence();
}
/* Full clear for a NEW clip or camera start. */
function clearAnalyzerResults(label){
  resetScanTracking();
  AI.quality = { sampled:0, detected:0, accepted:0, rejected:0, scored:0, jointsSeen:0 };
  AI.deepReport = null; AI.lastSession = null;
  AI.sessionId=(AI.sessionId||0)+1; AI.poseQueue=[]; AI.poseWaiters=[]; AI.poseTransforms=[]; AI.scanFinishing=false; AI.measuredScores=[]; AI.measuredFrames=[]; AI.measuredChecks={}; AI.measuredFaults={}; AI.lastFrameScore=null; AI.lastJointLabels=[]; AI.scanRunId=(AI.scanRunId||0)+1; renderMeasuredBreakdown(); AI.labelBest=null; AI.frameScan=false; AI.scanFound=0; AI.scanTotal=0; AI.lostStreak=0; AI.roiSendCount=0; AI.detectedFrames=[]; AI.tapPoint=null;
  var ds=$('aiDetectedSlider'); if(ds){ ds.hidden=true; ds.oninput=null; ds.value=0; }
  showEl($('aiScanProgress'),false); renderJointLabels([]);
  clearLiveScore();
  setText('aiRepCount', '0'); setText('aiCantSee', '—');
  setText('aiSeeing', label || 'Scanning — looking for the athlete…');
  var box = $('aiCallouts'); if(box) box.innerHTML = '';
  showEl($('aiSummary'), false);
  var sb = $('aiSummaryBody'); if(sb) sb.innerHTML = '';
  var dr = $('aiDeepReport'); if(dr) dr.innerHTML = '';
  showEl($('aiLastSession'), false);
  var lb = $('aiLastSessionBody'); if(lb) lb.innerHTML = '';
  var markers = $('aiClipMarkers'); if(markers){ markers.innerHTML = ''; showEl(markers, false); }
  showEl($('aiAutoSlowNote'), false);
  showEl($('aiAnalyzing'), false);
  showEl($('aiSoloDoubleCheck'), false);
  setText('aiSoloCheckResult', '');
  showEl($('aiNotifyToast'), false);
  setGuideVideoState('loading');
  clearLiveSkeleton();
  setText('aiConfidence', confidenceLine());
}
function gatePose(lm, mask, maskSampleOverride){
  /* v4.0.1 HUMAN-ONLY + v4.0.2 hysteresis/EMA/ROI: strict enter
   * (core >0.65), looser stay (>0.50), segmentation mask checked,
   * accepted landmarks EMA-smoothed (alpha 0.5). Background objects
   * never acquire; a miss returns null so no skeleton/score draws. */
  var q = AI.quality;
  if(!AI.trackState) AI.trackState = { locked:false, misses:0, lastOkT:0 };
  var gate = null;
  if(lm && window.TrackRig && window.TrackRig.humanPoseGate){
    var sampler = maskSampleOverride ||
      (window.TrackRig.maskSampler ? window.TrackRig.maskSampler(mask) : null);
    gate = window.TrackRig.humanPoseGate(lm, sampler, { stay: !!AI.trackState.locked });
  } else if(lm){
    gate = { ok:true, reason:'human', jointsSeen:33, coreVis:1, bbox:null };
  }
  AI.gateInfo = gate;
  if(q){
    q.sampled++;
    if(gate && typeof gate.jointsSeen === 'number')
      q.jointsSeen = Math.max(q.jointsSeen || 0, gate.jointsSeen);
  }
  function reject(counted){
    if(q && counted) q.rejected++;
    if(window.TrackRig && window.TrackRig.trackingStep)
      window.TrackRig.trackingStep(AI.trackState, null, frameNowMs()); /* any reject is a miss */
    else if(!gate || !gate.ok) AI.trackState.locked = false;
    if(!AI.trackState.locked) AI.emaLm = null;
    /* Small-athlete rescue: remember where the possible athlete is
     * so the NEXT frame is a crop ROI pass — this frame still gets
     * no skeleton and no score. Only when nobody is locked, so the
     * crop never jumps to a background person mid-rep. */
    if(lm && !AI.subject && window.TrackRig && window.TrackRig.poseRoi){
      var roi = window.TrackRig.poseRoi(lm);
      if(roi) AI.roi = roi;
    }
    /* v4.4.0: locked athlete missed — zoom OUT a step around where
     * they were (follow-shifted in sendAnalyzerPose) so the next
     * send re-finds them instead of staring at an empty crop. */
    if(AI.subject && AI.roi && window.TrackRig && window.TrackRig.expandRoi &&
       AI.trackState.misses >= 1 && AI.trackState.misses <= 3){
      AI.roi = window.TrackRig.expandRoi(AI.roi, 1.35);
    }
    noteSubjectMiss();
    updateConfidence();
    return null;
  }
  if(!lm) return reject(false);
  if(gate && !gate.ok) return reject(true);
  if(q) q.detected++;
  var pt = poseHipTorso(lm);
  if(!pt || pt.torso < 0.05) return reject(true);
  var now = frameNowMs();
  var subj = AI.subject;
  if(subj){
    var dt = Math.max(0.05, (now - subj.t) / 1000);
    var px = subj.hip.x + subj.vel.x * dt, py = subj.hip.y + subj.vel.y * dt;
    var jump = Math.hypot(pt.hip.x - px, pt.hip.y - py);
    var ratio = pt.torso / subj.torso;
    /* v4.4.0 follow-lock: the continuity allowance grows with the
     * time gap, so a fast athlete between scanned frames is still
     * the same athlete — a fixed 0.30 cut dropped sprinters whose
     * hip travelled further between seeks. A teleport at a short
     * gap (background person) is still rejected. */
    var maxJump = Math.max(0.30, Math.min(0.50, 0.26 + dt * 0.45));
    if(jump > maxJump || ratio < 0.45 || ratio > 2.2) return reject(true);
    var vx = (pt.hip.x - subj.hip.x) / dt, vy = (pt.hip.y - subj.hip.y) / dt;
    var sp = Math.hypot(vx, vy);
    if(sp > 1.5){ vx *= 1.5 / sp; vy *= 1.5 / sp; }
    /* Smoothed velocity: prediction follows the run, not one noisy
     * frame, so the follow crop tracks instead of jittering. */
    subj.vel = { x: subj.vel.x * 0.55 + vx * 0.45, y: subj.vel.y * 0.55 + vy * 0.45 };
    subj.hip = pt.hip; subj.torso = pt.torso; subj.t = now; subj.misses = 0;
  } else {
    AI.subject = { hip: pt.hip, torso: pt.torso, t: now, vel: { x: 0, y: 0 }, misses: 0, firstT: now };
  }
  if(q) q.accepted++;
  if(window.TrackRig && window.TrackRig.trackingStep)
    window.TrackRig.trackingStep(AI.trackState, gate, now);
  else AI.trackState.locked = true;
  /* Crop ROI bookkeeping: small athlete -> next frames crop around
   * them; athlete fills the frame -> back to full-frame sends. */
  if(gate && gate.bbox && window.TrackRig && window.TrackRig.poseRoi){
    if(gate.bbox.h < 0.50){ var r2 = window.TrackRig.poseRoi(lm); if(r2) AI.roi = r2; }
    else if(gate.bbox.h >= 0.55) AI.roi = null;
  }
  /* EMA smooths the DRAWN skeleton only. Measurement (extract /
   * classify / classic / deep report) uses the raw gated landmarks:
   * at ~7fps clip sampling, alpha-0.5 lag halved hip velocity and a
   * real block start stopped segmenting as a rep. */
  var alpha = (window.TrackRig && window.TrackRig.adaptiveAlpha)
    ? window.TrackRig.adaptiveAlpha(AI.emaLm, lm) : 0.5;
  AI.displayLm = (window.TrackRig && window.TrackRig.emaSmoothLandmarks)
    ? window.TrackRig.emaSmoothLandmarks(AI.emaLm, lm, alpha) : lm;
  AI.emaLm = AI.displayLm;
  updateConfidence();
  return lm;
}
function resetAIFacing(){ AI.faceMem = 0; AI.faceFirstX = null; AI.faceLastX = null; }
function extractAI(lm){
  /* v3.1.0: side-aware, like the photo path. The old gate demanded
   * BOTH knees and BOTH ankles above 0.58 visibility. On a side-view
   * start (the clip sprinters actually upload) the far leg sits at
   * 0.39-0.60 while the near leg reads 0.91-0.97 — so v3.0.0 rejected
   * EVERY frame of the owner's real block-start clip (0 of 32 usable)
   * and reported "no full reps". Now the visible side's leg chain
   * carries the measurement; the far leg is used only when it is
   * genuinely visible too. */
  function chainVis(hipI, kneeI, ankI){ return Math.min(visOf(lm[hipI]), visOf(lm[kneeI]), visOf(lm[ankI])); }
  var legVisL = chainVis(23, 25, 27), legVisR = chainVis(24, 26, 28);
  var side = legVisL >= legVisR ? 'L' : 'R';
  var legVis = Math.max(legVisL, legVisR), farLegVis = Math.min(legVisL, legVisR);
  var shVis = Math.max(visOf(lm[11]), visOf(lm[12]));
  var hipVis = Math.max(visOf(lm[23]), visOf(lm[24]));
  var missing = [];
  if(shVis <= 0.58 || hipVis <= 0.58) missing.push('upper body');
  if(legVis <= 0.58) missing.push('legs');
  if(missing.length) return { missing: missing };
  function midVis(a, b){
    var pa = lm[a], pb = lm[b], va = visOf(pa), vb = visOf(pb);
    if(va > 0.58 && vb > 0.58) return { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
    return va >= vb ? { x: pa.x, y: pa.y } : { x: pb.x, y: pb.y };
  }
  var sh = midVis(11, 12), hip = midVis(23, 24);
  var torso = Math.hypot(sh.x - hip.x, sh.y - hip.y);
  if(torso < 0.04) return { missing: ['full body'] };
  /* v3.12.0: facing is REMEMBERED across the clip, mirroring the
   * two-camera fix (v3.11.0). The old code re-decided facing every
   * frame from the nose with NO visibility gate — MediaPipe returns
   * all 33 landmarks even for joints it cannot see, so a lost nose's
   * guessed x set the facing — and fell back to absolute frame
   * position (hips left of centre -> +1), which is wrong for a
   * leftward athlete standing on the left half of the frame. A
   * flipped facing flips shinReach's sign and fwdThigh, so a real
   * overstride could read as clean (or vice versa). Now: a visible
   * nose sets the facing and it holds while the nose is lost; with
   * no nose seen yet, the direction the hips have actually travelled
   * (>= 0.03, same threshold as v3.11.0) is the facing; +1 remains
   * only as the last resort for a still clip whose nose never
   * appeared. Memory resets in startAI, so one clip never leaks
   * into the next. */
  if(AI.faceFirstX === null || AI.faceFirstX === undefined) AI.faceFirstX = hip.x;
  AI.faceLastX = hip.x;
  var noseSign = (lm[0] && visOf(lm[0]) > 0.45) ? Math.sign(lm[0].x - sh.x) : 0;
  var facing;
  if(noseSign !== 0){ facing = noseSign; AI.faceMem = noseSign; }
  else if(AI.faceMem) facing = AI.faceMem;
  else if(Math.abs(AI.faceLastX - AI.faceFirstX) >= 0.03) facing = Math.sign(AI.faceLastX - AI.faceFirstX);
  else facing = 1;
  var hipI = side === 'L' ? 23 : 24, kneeI = side === 'L' ? 25 : 26, ankI = side === 'L' ? 27 : 28;
  var oHipI = side === 'L' ? 24 : 23, oKneeI = side === 'L' ? 26 : 25, oAnkI = side === 'L' ? 28 : 27;
  var kneeNear = ang(lm[hipI], lm[kneeI], lm[ankI]);
  var kneeFar = farLegVis > 0.58 ? ang(lm[oHipI], lm[oKneeI], lm[oAnkI]) : null;
  var kneeFront = kneeFar === null ? kneeNear : Math.min(kneeNear, kneeFar);
  var kneeRear = kneeFar === null ? kneeNear : Math.max(kneeNear, kneeFar);
  function armChainVis(s2, e2, w2){ return Math.min(visOf(lm[s2]), visOf(lm[e2]), visOf(lm[w2])); }
  /* v3.28.0: per-side elbow angles. scoreFrame's bench branch has
   * read f.elbowL / f.elbowR since v2.9.0, but extractAI only ever
   * returned the AVERAGED elbow — so 'Elbow symmetry' was always
   * null in the video/live path and bench scores averaged 2 metrics
   * instead of 3 (the photo path sets elbowL/elbowR; the video path
   * did not). Each side is a number only when that arm chain is
   * genuinely visible, else null — never guessed. The averaged elbow
   * is unchanged: the mean of the visible sides. */
  var elbowL = armChainVis(11, 13, 15) > 0.58 ? ang(lm[11], lm[13], lm[15]) : null;
  var elbowR = armChainVis(12, 14, 16) > 0.58 ? ang(lm[12], lm[14], lm[16]) : null;
  var elbows = [];
  if(elbowL !== null) elbows.push(elbowL);
  if(elbowR !== null) elbows.push(elbowR);
  var elbow = elbows.length ? elbows.reduce(function(a, b){ return a + b; }, 0) / elbows.length : NaN;
  var bothWrists = visOf(lm[15]) > 0.58 && visOf(lm[16]) > 0.58;
  /* v3.34.0: bar height for the bench-press rep counter — the mean
   * height of the VISIBLE wrists, in torso units (distance-invariant:
   * a far camera shrinks wrist travel and torso together, so the dip
   * stays ~1 torso unit for a real press). One wrist hidden: the
   * visible one carries it. Both hidden: null — never guessed from
   * a pose the engine cannot see. */
  var barY = null;
  var barWs = [];
  if(visOf(lm[15]) > 0.58) barWs.push(lm[15].y);
  if(visOf(lm[16]) > 0.58) barWs.push(lm[16].y);
  if(barWs.length) barY = (barWs.reduce(function(a, b){ return a + b; }, 0) / barWs.length) / torso;
  /* v3.75.0: measured fields for block-start checks, from the Dec 11
   * block-start videos + Coach Willmott's cues (back leg leaves a
   * snap too soon, rocking while loading, torso rising too fast).
   * Rule-based measurement only — no trained model. Every field is
   * visibility-gated: a joint the model cannot genuinely see
   * (visibility <= 0.58, the same bar as the rest of extractAI)
   * reads null, never a guessed position. kneeAngleL/R are the
   * TRUE per-side knee angles (left leg, right leg); the older
   * kneeL/kneeR near/far fields below are kept unchanged for the
   * consumers that already read them. hipAboveShoulder is in torso
   * units, positive when the hips sit higher than the shoulders
   * (the set position). torsoRiseAngle is the hip-to-shoulder line
   * against horizontal, forward positive: negative in a good set
   * (shoulders low and forward), near 0 early in the drive, toward
   * 90 standing tall — so a fast rise is a fast climb in this one
   * number. */
  var kneeAngleL = chainVis(23, 25, 27) > 0.58 ? ang(lm[23], lm[25], lm[27]) : null;
  var kneeAngleR = chainVis(24, 26, 28) > 0.58 ? ang(lm[24], lm[26], lm[28]) : null;
  function ankleField(i){
    var v = visOf(lm[i]);
    return v > 0.58 ? { x: lm[i].x, y: lm[i].y, v: v } : { x: null, y: null, v: v };
  }
  var ankL = ankleField(27), ankR = ankleField(28);
  var thighSep = kneeFar === null ? NaN
    : Math.acos(clamp(((lm[25].x - hip.x) * (lm[26].x - hip.x) + (lm[25].y - hip.y) * (lm[26].y - hip.y)) /
      (Math.hypot(lm[25].x - hip.x, lm[25].y - hip.y) * Math.hypot(lm[26].x - hip.x, lm[26].y - hip.y) || 1), -1, 1)) * 180 / Math.PI;
  return {
    missing: [],
    side: side, legVis: legVis,
    lean: Math.atan2(Math.abs(sh.x - hip.x), Math.max(0.02, hip.y - sh.y)) * 180 / Math.PI,
    kneeNear: kneeNear, kneeFront: kneeFront, kneeRear: kneeRear,
    kneeL: kneeNear, kneeR: kneeFar === null ? kneeNear : kneeFar,
    elbow: elbow,
    elbowL: elbowL, elbowR: elbowR,
    hipX: hip.x, hipY: hip.y,
    torso: torso,
    hipLift: (1 - hip.y),
    thighSep: thighSep,
    /* v3.50.0: near-thigh angle from vertical, in degrees — about
     * 90° when the knee is up and the thigh is level with the ground,
     * about 0° standing. The deep report reads the PEAK per step
     * (wicketSteps), never a single frame: a thigh angle is cyclical,
     * so scoring one frame would trip constantly. */
    thighAngle: Math.atan2(Math.abs(lm[kneeI].x - hip.x), Math.max(0.02, lm[kneeI].y - hip.y)) * 180 / Math.PI,
    fwdThigh: ((lm[kneeI].x - hip.x) * facing) / torso,
    shinReach: ((lm[ankI].x - lm[kneeI].x) * facing) / torso,
    armSplit: bothWrists ? Math.abs(lm[15].y - lm[16].y) / torso : NaN,
    armHeight: bothWrists ? Math.abs(((lm[15].y + lm[16].y) / 2) - sh.y) / torso : null, /* v3.89.0: gated like wristLY/RY */
    crossing: (bothWrists && visOf(lm[11]) > 0.58 && visOf(lm[12]) > 0.58)
      ? ((lm[15].x - lm[11].x) + (lm[12].x - lm[16].x)) / torso : NaN,
    /* v3.89.0: wrist heights are visibility-gated like elbow/barY.
     * MediaPipe returns a guessed position for a hidden wrist; the
     * ungated heights let that guess drive the arm-swing Hand
     * height score, the 'hands staying low' fault and the arm-
     * excursion classifier. A wrist the camera cannot genuinely
     * see (visibility <= 0.58, the same bar as the rest of
     * extractAI) now reads null — never guessed. classify already
     * skips non-numbers; scoreFrame excludes the metric. */
    wristLY: visOf(lm[15]) > 0.58 ? lm[15].y : null,
    wristRY: visOf(lm[16]) > 0.58 ? lm[16].y : null,
    barY: barY,
    kneeX: lm[kneeI].x, ankleX: lm[ankI].x,
    /* v3.44.0: the near ankle's height — the hold branch reads hip
     * height above the ankle to tell a straight-leg sit-up hold
     * (hip on the floor) from a hinge hold (hip a leg-length up).
     * The near ankle is genuinely visible on every frame that
     * reaches classify: a frame whose leg chain is unseen is
     * rejected as missing above, so this is never a guessed joint. */
    ankleY: lm[ankI].y,
    sideRatio: (visOf(lm[11]) > 0.58 && visOf(lm[12]) > 0.58) ? Math.abs(lm[11].x - lm[12].x) / (Math.abs(lm[11].y - lm[12].y) + 0.03) : null, /* v3.91 hidden shoulder = not measured */
    /* v3.75.0 block-start fields (see above). */
    facing: facing,
    shoulderX: sh.x, shoulderY: sh.y,
    hipAboveShoulder: (sh.y - hip.y) / torso,
    torsoRiseAngle: Math.atan2(hip.y - sh.y, (sh.x - hip.x) * facing) * 180 / Math.PI,
    kneeAngleL: kneeAngleL, kneeAngleR: kneeAngleR,
    ankleLX: ankL.x, ankleLY: ankL.y, ankleLVis: ankL.v,
    ankleRX: ankR.x, ankleRY: ankR.y, ankleRVis: ankR.v,
    wristLVis: visOf(lm[15]), wristRVis: visOf(lm[16])
  };
}
/* v3.50.0: the drill mapping — one place where a drill mode renames
 * what the classifier saw. Wicket runs are sprints over wickets;
 * A-skips are the 'drill' shape the classifier already finds. Every
 * other branch is untouched: a squat in wicket mode is still a squat. */
function drillActivity(base){
  if(AI.drill.mode === 'wickets' && base === 'sprint') return 'wicket-run';
  if(AI.drill.mode === 'askip' && base === 'drill') return 'askip';
  return base;
}
function classify(f, hist, nowMs){
  if(!f || (f.missing && f.missing.length)) return 'none';
  var now = (typeof nowMs === 'number' && isFinite(nowMs)) ? nowMs : Date.now();
  hist.push({ t: now, f: f });
  while(hist.length && now - hist[0].t > 2000) hist.shift();
  if(hist.length < 3) return 'rest';
  var first = hist[0].f, last = f;
  /* v3.42.0: trunk-posture memory for the sit-up hold — when the trunk
   * was last flat (lean > 70) and when it was last upright (lean < 25).
   * A hold at lean 45-65 with straight knees is either a mid-curl
   * pause (arrived from flat, never through upright since) or a hinge
   * hold after a set (stood up first, so upright is fresher than flat)
   * — the angle is the same, only the history differs. NaN-safe: a
   * missing/NaN lean updates neither stamp. */
  if(typeof last.lean === 'number' && isFinite(last.lean)){
    if(last.lean > 70) AI.lastFlatT = now;
    if(last.lean < 25) AI.lastUprightT = now;
  }
  var hipYs = hist.map(function(h){ return h.f.hipY; });
  var hipXs = hist.map(function(h){ return h.f.hipX; });
  var hipRangeX = sustainedRange(hipXs);
  /* v3.21.0: hip range is a SUSTAINED range, not a whole-window
   * min/max — one glitched hipY frame used to inflate it past the
   * 0.10 squat/drill check and classify a still clip as a squat.
   * A real squat/drill dips the hips on every rep, so the second
   * extremes stay wide and it still reads as one. */
  var hipRangeY = sustainedRange(hipYs);
  /* v3.1.0: velocity over the most recent ~0.5s, not the whole 2s
   * history. Averaged over 2s, a block start's exit speed read ~0.1/s
   * and could never clear the 0.3 block-start threshold — the start
   * was unclassifiable even with clean frames. Arm excursion below
   * still uses the full window (it is a range, not a velocity). */
  var velFirst = first, velFirstT = hist[0].t;
  for(var vi = hist.length - 1; vi >= 0; vi--){ if(now - hist[vi].t <= 500){ velFirst = hist[vi].f; velFirstT = hist[vi].t; } else break; }
  var vdt = Math.max(0.1, (now - velFirstT) / 1000);
  var velX = (last.hipX - velFirst.hipX) / vdt;
  var velY = (last.hipY - velFirst.hipY) / vdt;
  var motion = Math.abs(velX) + Math.abs(velY);
  /* v3.27.0: direction changes are counted on a DESPIKED hip-height
   * series (3-point running median), not the raw samples. The old loop
   * read the raw steps, so one glitched hipY frame invented TWO turns
   * — one into the glitch, one back out of it — and a squat whose
   * window already held two real turns (down-up-down) crossed the
   * >= 4 line and read as a drill, so the squat counter never ran and
   * the rep was lost (and the deep report split the rep in two). A
   * real bounce spans several samples, or alternates every sample at
   * live rate, so the median leaves it alone; a lone spike is replaced
   * by the middle of its neighbours. */
  var turns = 0;
  var hipYd = despike3(hipYs);
  for(var i = 2; i < hipYd.length; i++){
    var d1 = hipYd[i - 1] - hipYd[i - 2];
    var d2 = hipYd[i] - hipYd[i - 1];
    if((d1 > 0.004 && d2 < -0.004) || (d1 < -0.004 && d2 > 0.004)) turns++;
  }
  /* v3.1.0: 'set' must not depend on absolute hip height — a
   * ground-level camera puts set hips at ~0.41 of frame height, so
   * hipY > 0.55 never fired and no start was ever recognised. Deep
   * knee bend + forward lean is the set shape at any framing. */
  var crouched = Math.min(last.kneeL, last.kneeR) < 140 && last.lean > 35 &&
    (last.hipY > 0.55 || Math.min(last.kneeL, last.kneeR) < 120);
  /* v2.2.0: arm swings — hips near-still but the wrists travel a big
   * range over the 2s window. Without this, arm practice read as
   * "rest" (motion < 0.05) and produced "No full reps in this clip".
   * Sprinting also swings the arms, but its hip motion is far above
   * the 0.05 line, so the arm check only fires on the still-hip paths
   * below — it can never steal a sprint. */
  /* v3.19.0: arm excursion is a SUSTAINED range, not a whole-window
   * min/max — one glitched wrist frame used to inflate it past the
   * 0.3 arm check and classify a still clip as an arm swing. */
  var armExc = 0;
  if(last.torso){
    var wL = [], wR = [];
    hist.forEach(function(h){
      if(!h.f) return;
      if(typeof h.f.wristLY === 'number') wL.push(h.f.wristLY);
      if(typeof h.f.wristRY === 'number') wR.push(h.f.wristRY);
    });
    armExc = Math.max(sustainedRange(wL), sustainedRange(wR)) / last.torso;
  }
  /* v3.36.0: a SIT-UP is lying down with the TRUNK sweeping — the
   * trunk angle runs from flat (~85) to upright (~35) and back on
   * every rep, while a bench press keeps the trunk flat the whole
   * time. The old code had no core-work activity, so a sit-up (lying
   * down, hands travelling with the torso) read as a bench press and
   * got bench scores and bench reps. The evidence for a sit-up is
   * window-level, not the last frame: the trunk was flat at some
   * point in the window (max lean > 60) AND swept a lot (sustained
   * lean range > 25) while the wrists travelled (armExc) and the
   * hips stayed planted (hipRangeY < 0.10, the same line the squat
   * check uses — a hinge or squat drops the hips far more than
   * that, so neither can be stolen). Checked here, before the
   * still-hip branch, because at the top of a curl the last frame's
   * lean is ~35 and neither bench gate (lean > 60) would fire —
   * without this the top of every sit-up read as an arm swing and
   * the bout split in two. Limits, stated not hidden: lying down
   * onto the bench (lean sweeping 10 -> 85 with moving hands) reads
   * as one brief sit-up until the trunk settles flat. A curl HELD
   * upright used to lose the flat frames from the window after ~2s
   * and stop reading as a sit-up until the athlete lay back down —
   * v3.38.0 remembers the bout for 5s after the last trunk sweep
   * (see the hold check below), and v3.43.0 extends that to 12s for
   * a bent-knee hold at the top, so a hold of up to ~13s still reads
   * as a sit-up; a longer hold still loses the label until the
   * athlete lies back down. v3.40.0: the gate also needs
   * the CURRENT frame to still look like a sit-up — bent knees
   * (min knee < 150) or a still-reclined trunk (lean > 40). The
   * window evidence alone used to fire for ~1.5s after a set, when
   * the athlete had stood up (lean ~10, knees straight) and started
   * swinging the arms: flat frames still in the window + wrist
   * travel + planted hips. A real sit-up keeps bent knees through
   * the whole bout, so deep curls and held tops are unaffected; a
   * straight-leg sit-up fires on the lean disjunct while curling
   * and the bout memory covers its top. NaN-safe: missing knees
   * fail the knee disjunct and the lean disjunct still applies.
   * v3.41.0: the lean disjunct also needs the trunk to still be
   * SWEEPING (lean moved > 3 deg over the last ~0.33s) — a lean of
   * 50 cannot tell a reclined mid-curl from a bent-forward hinge
   * hold, the angle is the same and only the motion differs, so a
   * still hinge hold at lean ~50 with straight knees no longer
   * trips the gate on leftover window evidence. A real curl moves
   * far faster than 3 deg per 0.33s (even a slow 2s curl moves ~8),
   * so curls are unaffected. (v3.42.0: a mid-curl pause with straight
   * legs at lean 45-65 no longer drops the label either — the hold
   * branch below now covers it via the arrived-from-flat check, so
   * the pause keeps the label and the rep; only a pause at lean
   * 65-70 still drops it until the trunk moves again — v3.45.0
   * covers that slice too, in the hold check below, when the trunk
   * arrived from flat and the hip is on the floor.)
   * NaN-safe: a missing lean 10 frames back, or a NaN lean now,
   * makes the difference NaN and the comparison false. The third
   * disjunct — still LYING FLAT (lean > 70) — is what keeps the
   * flat tail of a set reading as sit-up: between reps, and after
   * the last return, the athlete lies still and flat, the trunk
   * has stopped sweeping, and without it the tail would flip to
   * bench on leftover wrist travel. No hinge can be at lean > 70
   * (a hinge is a forward bend, 45-65); lean > 70 is reclined,
   * the other way. Edge, stated: a straight-leg pause mid-return
   * at lean 65-70 used to drop the label until the trunk moved
   * again — v3.45.0 covers it in the hold check below, when the
   * trunk arrived from flat and the hip is on the floor. */
  var leanBack = hist.length > 10 ? hist[hist.length - 11].f.lean : null;
  var leanMoving = typeof leanBack === 'number' && Math.abs(last.lean - leanBack) > 3;
  var leanVals = hist.map(function(h){ return h.f.lean; });
  var leanRange = sustainedRange(leanVals);
  var maxLean = leanVals.length ? Math.max.apply(null, leanVals) : 0;
  if(maxLean > 60 && leanRange > 25 && armExc > 0.3 && hipRangeY < 0.10 &&
     Math.abs(velX) < 0.15 && motion < 0.25 &&
     (Math.min(last.kneeL, last.kneeR) < 150 || (last.lean > 40 && leanMoving) || last.lean > 70)){ AI.lastSitupT = now; return 'sit-up'; }
  /* v3.38.0: a curl HELD upright keeps the sit-up label. The gate above
   * is window-level, so a hold at the top ages the flat frames out of
   * the 2s window after ~1.3s and the label used to flip to 'rest'
   * mid-hold — onFrame's abandoned-curl reset then wiped the tick and
   * the rep was lost (live 0, deep split in two). Once the sweep gate
   * has fired, the bout is remembered after the last trunk sweep while
   * the athlete is still curled up (lean 25-65), hips planted,
   * near-still — no wrist travel is required here: the hands stop
   * moving at the top, so armExc has decayed to ~0 by the time the
   * sweep gate drops, and requiring it would leave a gap where neither
   * gate fires. The cap is hard (no refresh). v3.43.0: the cap SPLITS
   * by shape — a hold with bent knees (the unambiguous curled shape
   * at any lean in the band; a hinge has straight knees) is
   * remembered for 12s after the last sweep, so a programmed 10s
   * isometric hold at the top still reads as sit-up and the rep still
   * counts, live and deep, including the slow return that follows
   * it. Straight-leg shapes keep the 5s cap UNLESS the hip is on
   * the floor (v3.44.0: ankleY - hipY < 0.45 torso) — that band is
   * hinge-ambiguous on trunk angle alone, and the arrived-from-flat
   * disjunct is the only thing separating a mid-curl pause from a
   * hinge hold, so a longer window there would stretch the hinge
   * over-read. v3.41.0: the hold
   * also needs the CURRENT frame to still look like a sit-up — bent
   * still bent-over hold (hinge) within 5s of a sit-up set used to
   * read as a sit-up hold — the lean band and the planted-hip
   * checks were the only guards; a hinge ENTERED within 5s of a
   * set is safe (its hips travel back, so hipRangeX breaks the
   * stillness), but a hinge already held still for 2s+ was not.
   * A hinge is bent FORWARD (lean 45-65) with straight knees and
   * fails both disjuncts; a held curl passes on one of them (bent
   * knees, or lean < 45 at the top — straight-leg included). The
   * classifier needs ~0.33s of stillness to see a hold as still,
   * so a fresh hinge hold can read as sit-up for ~10 frames after
   * it settles. v3.42.0: a third disjunct covers a straight-leg curl
   * held MID-WAY (lean 45-65) — the trunk was flat more recently
   * than it was upright (AI.lastFlatT > AI.lastUprightT), i.e. it
   * arrived at the hold from flat and never passed through upright
   * since. A mid-curl or mid-return pause qualifies; a hinge hold
   * after a set does not, because the athlete stood up first (upright
   * is fresher than flat). Below lean 45 the lean disjunct already
   * fires, so the new one only adds 45-65 in practice — v3.46.0
   * guards that disjunct the same way (arrived-from-flat OR the hip
   * on the floor), so a shallow hinge hold after a set now drops
   * too; see the hold branch below. Remaining
   * edges, stated not hidden: a straight-leg
   * pause mid-return at lean 65-70 used to drop the label (the band
   * caps at 65 — extending it would steal an incline bench at the
   * same lean) until v3.45.0 covered that slice with its own narrow
   * check below (arrived-from-flat plus hip on the floor). A seated
   * forward fold straight from lying flat also
   * reads as a sit-up hold — but its motion already trips the sweep
   * gate above, so that is the gate's pre-existing limit, not a new
   * one from this disjunct. Standing arm swings are outside the lean
   * band (lean ~10-25), so the memory cannot steal them. */
  /* v3.43.0: the hold cap splits by shape. A hold with BENT KNEES is
   * the unambiguous curled shape at any lean in the band (a hinge
   * holds straight knees), so it gets 12s after the last sweep — a
   * programmed 10s isometric hold at the top keeps the label and the
   * rep, and so does the slow return that follows it (the return
   * passes through lean 45-65 after the 5s cap is already dead, and
   * the sweep gate has not re-engaged yet — that gap is where the
   * rep was lost). Straight-leg shapes keep the 5s cap: the hinge
   * ambiguity is real there, so a straight-leg top hold over ~6s
   * still loses the rep — stated edge, not hidden. NaN-safe: a
   * missing knee fails the bent-knee check and the lean disjunct
   * still applies at the 5s cap. v3.44.0: the cap splits a second
   * time, on HIP HEIGHT above the ankle. The trunk angle cannot
   * tell a straight-leg sit-up hold from a hinge hold, but the hip
   * can: in a sit-up the hip is on the floor next to the ankle
   * (ankleY - hipY ~ 0, in torso units), while in a hinge hold the
   * hip stands a leg-length above the ankle (~1.2-1.8 torso). A
   * hold whose hip is on the floor (drop < 0.45 torso) gets the 12s
   * cap whether the knees are bent or straight, so a straight-leg
   * 10s hold at the top now counts too, live and deep. A hold with
   * the hip high keeps the 5s cap, and a frame with no ankle at all
   * falls back to the 5s cap — unknown is conservative, never
   * generous. The 0.45 line sits far from both clusters (grounded
   * holds read ~0-0.25, hinge holds ~1.2+), so floor slope and
   * camera tilt cannot flip it. Trade, stated not hidden: a seated
   * forward fold straight from lying flat also has its hip on the
   * floor, so it now reads as a sit-up hold for up to ~13s instead
   * of ~6s — label-only, no rep can come from it. Single-frame
   * exposure, shared with the bent-knee check above: one glitched
   * ankle frame inside the 5-12s window drops the label for that
   * frame and the abandoned-curl reset wipes the tick — the same
   * exposure the knee-angle check already carries. */
  var curledHold = Math.min(last.kneeL, last.kneeR) < 150;
  var ankleDrop = (typeof last.ankleY === 'number' && typeof last.hipY === 'number' &&
    typeof last.torso === 'number' && last.torso > 0)
    ? (last.ankleY - last.hipY) / last.torso : NaN;
  var groundedHold = typeof ankleDrop === 'number' && isFinite(ankleDrop) && ankleDrop < 0.45;
  var holdMs = (curledHold || groundedHold) ? 12000 : 5000;
  /* v3.46.0: the lean < 45 disjunct is no longer bare. A shallow
   * hinge (lean 25-45, straight knees) held within 12s of a sit-up
   * set used to pass on the angle alone — the trunk is bent forward
   * the same 35 degrees as the top of a sit-up, only the history
   * differs. The disjunct now needs arrived-from-flat (it curled
   * from lying down, never stood up since) OR the hip on the floor
   * (groundedHold — a hinge hold stands the hip a leg-length above
   * the ankle). A hinge hold after a set fails both legs, so the
   * label leaves sit-up and the deep check no longer turns the hold
   * into a convention rep. A normal top hold passes on
   * arrived-from-flat; a deep straight-leg curl (top lean < 25,
   * which stamps upright fresher than flat) still passes on the
   * grounded hip; a bent-knee hold still passes on knees. The one
   * narrow double-failure left: a deep straight-leg top hold with
   * the ankle out of frame drops — the same stamp limit v3.42.0 /
   * v3.45.0 already carry, stated not hidden. */
  if(now - AI.lastSitupT < holdMs && last.lean > 25 && last.lean < 65 &&
     hipRangeY < 0.10 && hipRangeX < 0.10 && Math.abs(velX) < 0.15 && motion < 0.25 &&
     (Math.min(last.kneeL, last.kneeR) < 150 ||
      (last.lean < 45 && (AI.lastFlatT > AI.lastUprightT || groundedHold)) ||
      (last.lean >= 45 && AI.lastFlatT > AI.lastUprightT))) return 'sit-up';
  /* v3.45.0: a straight-leg pause mid-RETURN at lean 65-70 — nearly
   * flat again, but not flat enough for the sweep gate's lean > 70
   * disjunct, and past the hold branch's 65 cap above. The label
   * dropped mid-pause and onFrame's abandoned-curl reset wiped the
   * rep (live 0; deep counted a convention rep with no measured
   * curl). The band is NOT widened to 70: the bent-knees disjunct
   * would then pass at 65-70, and an incline bench presser has bent
   * knees. This narrow check covers the 65-70 slice only when the
   * trunk arrived from flat (lastFlatT > lastUprightT — it curled
   * from lying down and never stood up since; a hinge or bench hold
   * after a set has upright fresher than flat) AND the hip is on
   * the floor (groundedHold — the v3.44.0 ankle-drop check; an
   * incline bench at the same lean holds the hip up on the bench,
   * ~1.2 torso above the ankle, so it cannot pass). Same stillness
   * + recent-sweep conditions and the same 12s/5s cap as the hold
   * branch; a frame with no ankle falls back (unknown is
   * conservative, never generous). The rep still only counts when
   * the trunk returns to flat, so no rep is invented. The check
   * also covers the short recline back to flat that follows the
   * pause (lean 70-85 while the trunk is actively reclining — the
   * return only sweeps 18 degrees, under the sweep gate's 25-degree
   * line, so without this the label dropped at lean 70 on the way
   * down and the rep was still lost). A still hold at lean 70+
   * is NOT covered — a floor-press lockout at lean ~85 is still,
   * so reclining is what keeps the bench out. Known limit,
   * stated: a straight-leg curl so deep the trunk passes lean 25 at
   * the top stamps upright fresher than flat, so its mid-return
   * pause at 65-70 still drops — the same stamp limit v3.42.0's
   * 45-65 disjunct already carries; and a second pause mid-return
   * at lean 70+, trunk still, still drops the label. */
  if(now - AI.lastSitupT < holdMs && last.lean >= 65 && last.lean < 85 &&
     hipRangeY < 0.10 && hipRangeX < 0.10 && Math.abs(velX) < 0.15 && motion < 0.25 &&
     AI.lastFlatT > AI.lastUprightT && groundedHold &&
     (last.lean < 70 || (typeof leanBack === 'number' && last.lean - leanBack > 3))) return 'sit-up';
  /* v3.34.0: a bench press has still hips and travelling wrists, so
   * it used to fall into the arm-swing escape below — a barbell bench
   * read as 'arm-swing' and bench reps never counted. Lying down
   * (lean > 60) with the wrists travelling the bar path is a bench,
   * not arm practice: arm swings are upright (lean ~10-25). Lying
   * still (wrists not travelling) is still rest/set, so a pause
   * between sets never counts as a press. (v3.36.0: a sit-up used to
   * read as bench here too — the trunk-sweep check above now takes
   * it first, so this branch only fires when the trunk stays flat.) */
  if(motion < 0.05){
    if(last.lean > 60 && armExc > 0.3) return 'bench';
    if(armExc > 0.3) return 'arm-swing';
    return crouched ? 'set' : 'rest';
  }
  /* v3.1.0: starts go BOTH ways — the owner's clip drives LEFT
   * (velX negative), which the old velX > 0.3 check could never see.
   * Also reachable briefly after 'set': block extension can pass
   * through squat/hinge shapes on the way out of the blocks. */
  if((AI.state === 'set' || now - AI.lastSetT < 2500) && Math.abs(velX) > 0.25){
    AI.startDir = velX > 0 ? 1 : -1;
    return 'block-start';
  }
  /* v3.1.0: block extension is part of the start. On the owner's
   * clip the push out of the blocks (hips rising, still ~no forward
   * travel) read as separate "hip hinge" and "squat" reps, splitting
   * one start into junk segments. Within 3s of a set, slow shapes
   * stay 'set' until the drive actually starts. */
  if(now - AI.lastSetT < 3000 && motion < 0.3) return 'set';
  if(hipRangeY > 0.10 && Math.abs(velX) < 0.15) return turns >= 4 ? drillActivity('drill') : 'squat';
  /* v3.34.0: the old guard needed the wrists at DIFFERENT heights,
   * but both hands ride the same bar at the same height — a real
   * bench with any hip motion (leg drive) fell through to 'hinge'.
   * The evidence for a bench is the wrists TRAVELLING the bar path
   * (armExc), the same evidence the still-hip branch uses above. */
  if(last.lean > 60 && Math.abs(velX) < 0.15 && armExc > 0.3) return 'bench';
  if(last.lean > 45 && motion < 0.25) return 'hinge';
  if(Math.abs(velX) > 0.25) return drillActivity('sprint');
  if(armExc > 0.3) return 'arm-swing';
  return 'moving';
}
/* v3.100.0: the smaller of the two knee angles, only when BOTH
 * knees were really measured. extractAI copies the seen near knee
 * into kneeR when the far leg is hidden (kneeL/kneeR are the
 * near/far pair), so Math.min(kneeL, kneeR) on a side view is just
 * the seen leg counted twice. The foot-recovery fault below reads
 * that minimum as "neither leg folded" — but on a side view the
 * hidden leg may be folded up exactly right while the seen leg
 * pushes straight, so a clean stride could fail on a guessed leg.
 * kneeAngleL/R are the true per-side angles (null when that leg
 * chain was not seen, v3.75.0; stored on samples since v3.91.0),
 * so when either field is present both must be numbers. Samples
 * built before those fields existed keep the old kneeL/kneeR
 * reading — there is no way to tell a copied knee from a seen one
 * in them, and their scores stay as they were. */
function bothKneeMin(f){
  if(!f) return null;
  if(f.kneeAngleL !== undefined || f.kneeAngleR !== undefined){
    return (typeof f.kneeAngleL === 'number' && isFinite(f.kneeAngleL) &&
      typeof f.kneeAngleR === 'number' && isFinite(f.kneeAngleR))
      ? Math.min(f.kneeAngleL, f.kneeAngleR) : null;
  }
  return (typeof f.kneeL === 'number' && isFinite(f.kneeL) &&
    typeof f.kneeR === 'number' && isFinite(f.kneeR))
    ? Math.min(f.kneeL, f.kneeR) : null;
}
/* v3.101.0: the two knee angles, only when BOTH knees were really
 * measured — same rule as bothKneeMin above. The set branch read
 * the front knee as the smaller of whichever knees were seen and
 * the drive branch read rear-leg extension as the larger, so on a
 * normal side view with the far leg hidden, the one seen knee
 * stood in for both: a seen rear knee could fail the front-knee
 * bend, and a seen front knee, still bent, could fail rear-leg
 * extension the camera never saw. Now both metrics count only
 * when both knees are seen; with one hidden they read not
 * measured and are left out of the score. Samples built before
 * the per-side fields existed keep the old kneeL/kneeR reading. */
function bothKneePair(f){
  if(!f) return null;
  if(f.kneeAngleL !== undefined || f.kneeAngleR !== undefined){
    return (typeof f.kneeAngleL === 'number' && isFinite(f.kneeAngleL) &&
      typeof f.kneeAngleR === 'number' && isFinite(f.kneeAngleR))
      ? [f.kneeAngleL, f.kneeAngleR] : null;
  }
  return (typeof f.kneeL === 'number' && isFinite(f.kneeL) &&
    typeof f.kneeR === 'number' && isFinite(f.kneeR))
    ? [f.kneeL, f.kneeR] : null;
}
function scoreFrame(activity, f){
  var metrics, labels;
  if(activity === 'sprint' || activity === 'drill' || activity === 'moving'){
    metrics = [band(f.lean, 8, 25, 15), ceilS(f.shinReach, 0.12, 0.35), band(f.thighSep, 70, 125, 60)];
    labels = ['Trunk angle', 'Foot strike', 'Thigh separation'];
  } else if(activity === 'set'){
    /* v3.75.0: the set is scored as a set, not as a drive. The old
     * shared branch scored set frames on drive shape (lean 28-55,
     * hands apart, rear leg extended) — a good still set failed all
     * three. Set shape: hips above shoulders, torso low and forward
     * (torsoRiseAngle at or below horizontal), front knee bent.
     * Metrics the frame cannot measure are null and excluded. */
    /* Legacy set samples stored kneeL/kneeR but no kneeFront and
     * read not measured here before; keep that exact reading —
     * only a stored kneeFront counts on the legacy path. */
    var setPair = (f.kneeAngleL !== undefined || f.kneeAngleR !== undefined)
      ? bothKneePair(f) : null;
    var frontKneeSet = setPair ? Math.min(setPair[0], setPair[1])
      : (f.kneeAngleL === undefined && f.kneeAngleR === undefined &&
         typeof f.kneeFront === 'number' && isFinite(f.kneeFront) ? f.kneeFront : null);
    metrics = [typeof f.hipAboveShoulder === 'number' ? floorS(f.hipAboveShoulder, 0.15, 0.35) : null,
      typeof f.torsoRiseAngle === 'number' ? band(f.torsoRiseAngle, -35, 5, 25) : null,
      frontKneeSet !== null ? band(frontKneeSet, 75, 125, 40) : null];
    labels = ['Hips above shoulders', 'Torso angle in set', 'Front knee bend'];
  } else if(activity === 'block-start'){
    /* v3.75.0: drive scoring unchanged in shape; rear extension now
     * reads the true per-side knee angles when they were measured,
     * falling back to the older near/far fields on old samples. */
    var drivePair = bothKneePair(f);
    var rearExt = drivePair ? Math.max(drivePair[0], drivePair[1]) : null;
    metrics = [band(f.lean, 28, 55, 25), floorS(f.armSplit, 0.65, 0.5),
      rearExt !== null ? floorS(rearExt, 150, 35) : null];
    labels = ['Projection', 'Hand separation', 'Rear-leg extension'];
  } else if(activity === 'squat'){
    /* v2.9.0 HONESTY FIX: the third metric used to be a placeholder 100
     * (a fake perfect "Knee tracking" averaged into the score). Knee
     * tracking is now MEASURED — knees vs ankles — but only from a
     * front-ish view; from the side it is null and excluded from the
     * score, exactly like the photo analyzer's "Side view needed". */
    metrics = [floorS(AI.squat.dip, 0.08, 0.08), ceilS(f.lean, 30, 25),
      f.sideRatio > 0.58 ? ceilS(Math.abs(f.kneeX - f.ankleX) / (f.torso || 1), 0.08, 0.30) : null];
    labels = ['Depth', 'Back angle', 'Knee tracking'];
  } else if(activity === 'hinge'){
    /* v2.9.0 HONESTY FIX: third metric was a placeholder 100 ("Back
     * angle", a duplicate of metric 1). It is now the MEASURED knee
     * angle — a hinge keeps soft, fairly straight knees. */
    /* v3.102.0: hinge knee angle needs both knees seen (bothKneeMin).
     * extractAI copies the seen near knee into kneeR when the far leg
     * is hidden, so Math.min(kneeL, kneeR) was the seen leg counted
     * twice: a straight seen knee passed the hinge even if the
     * hidden knee was bent. One hidden knee now reads not measured
     * and is left out of the score; both seen scores as before, and
     * legacy samples keep the old kneeL/kneeR reading. */
    var hingeKneeMin = bothKneeMin(f);
    metrics = [band(f.lean, 30, 55, 20), ceilS(f.shinReach, 0.2, 0.3),
      hingeKneeMin !== null ? floorS(hingeKneeMin, 150, 40) : null];
    labels = ['Hinge angle', 'Bar path (shin)', 'Knee angle'];
  } else if(activity === 'bench'){
    /* v2.9.0 HONESTY FIX: third metric was a placeholder 100
     * ("Shoulder position", never measured). It is now MEASURED elbow
     * symmetry — both elbows should open together on the way down. */
    metrics = [band(f.elbow, 70, 110, 40), ceilS(f.crossing, 0.2, 0.4),
      (typeof f.elbowL === 'number' && typeof f.elbowR === 'number') ? ceilS(Math.abs(f.elbowL - f.elbowR), 12, 40) : null];
    labels = ['Elbow angle', 'Bar control', 'Elbow symmetry'];
  } else if(activity === 'sit-up'){
    /* v3.36.0: sit-ups finally score as sit-ups. Trunk curl is the
     * rep's deepest curl so far (AI.situp.curl, the same held-state
     * pattern as squat Depth — a frame at the bottom of the rep
     * scores on how far the rep curls, not on the flat trunk at that
     * instant). Elbow angle is the hands-behind-head shape; knee
     * bend is the setup — bent knees (feet flat) is the standard
     * sit-up, straight legs score lower. No invented metric.
     * v3.39.0: a crossed-arms sit-up (the standard fitness-test
     * form, hands on opposite shoulders) is a deliberate hold, not
     * a fault: crossed wrists (crossing > 0.3) AND folded elbows
     * (elbow < 70) mean the hands-behind-head shape cannot be
     * judged, so the elbow metric is null (averaged out, per the
     * v2.9.0 rule) and neither the armCross nor the elbowShape
     * trip fires for it below. Either signal alone is not the hold
     * — crossed wrists with open elbows still trip armCross, and
     * folded elbows on their own sides still trip elbowShape. */
    var crossedArms = f.crossing > 0.3 && f.elbow < 70;
    /* v3.102.0: sit-up knee bend needs both knees seen, same rule
     * as the hinge above — a bent seen knee no longer passes the
     * setup for a hidden straight leg. */
    var situpKneeMin = bothKneeMin(f);
    metrics = [floorS(AI.situp.curl, 40, 30), crossedArms ? null : band(f.elbow, 60, 120, 40),
      situpKneeMin !== null ? ceilS(situpKneeMin, 120, 40) : null];
    labels = ['Trunk curl', 'Elbow angle', 'Knee bend'];
  } else if(activity === 'wicket-run'){
    /* v3.50.0: wicket runs use the tighter top-speed bands (Frontiers
     * 2019 study via SprintVision: trunk lean 0–5° senior / 5–10°
     * sub-elite; elbows about 90°) — NOT the loose sprint bands
     * (8–25°) above. Per-frame: lean, foot strike, elbows. Knee lift
     * and step frequency are per-step aggregates in the deep report
     * (wicketSteps) — a single frame cannot show a peak. */
    metrics = [band(f.lean, 0, 10, 5), ceilS(f.shinReach, 0.12, 0.35), band(f.elbow, 75, 115, 40)];
    labels = ['Trunk lean', 'Foot strike', 'Elbow angle'];
  } else if(activity === 'askip'){
    /* v3.50.0: A-skips — same three per-frame metrics, a slightly
     * wider posture band (0–15°) because the drill is done slow and
     * in place; knee lift is a per-step aggregate (wicketSteps). */
    metrics = [band(f.lean, 0, 15, 5), ceilS(f.shinReach, 0.12, 0.35), band(f.elbow, 75, 115, 40)];
    labels = ['Posture', 'Foot strike', 'Elbow angle'];
  } else if(activity === 'arm-swing'){
    /* v2.2.0: arm practice. maxHand = how high the higher hand is,
     * in torso units above the shoulder (chin ≈ +0.25, hip ≈ −1).
     * At every point of a good arm action one hand is up — a frame
     * where BOTH hands are low is a real fault, not a mid-swing pass. */
    var handYs = [f.wristLY, f.wristRY].filter(function(v){ return typeof v === 'number' && isFinite(v); });
    var maxHand = handYs.length ? f.hipLift + Math.max.apply(null, handYs.map(function(y){ return f.hipY - y; })) / f.torso : null;
    /* v3.89.0: one visible LOW hand with the other hidden proves
     * nothing — the hidden hand may be up. The metric counts only
     * when both wrists are seen, or the one seen hand is up. */
    if(handYs.length === 1 && maxHand < 0.15) maxHand = null;
    metrics = [band(f.elbow, 60, 110, 40), ceilS(f.crossing, 0.2, 0.4),
      maxHand === null ? null : floorS(maxHand, 0.15, 0.6)];
    labels = ['Elbow angle', 'Hands on own side', 'Hand height'];
  } else {
    /* v4.10.0: an activity with no checks has no score — null, not 0.
     * 0% says terrible form; nothing was measured at all. */
    return { score: null, metrics: [], labels: [], tripped: null, metricsMeasured: 0, metricsTotal: 0 };
  }
  var tripped = null;
  /* v2.2.0: arm-swing trips take priority — the generic chain below
   * would mislabel arm practice (e.g. a low shinReach is meaningless
   * when the feet are planted). */
  /* v3.30.0: overstride / foot-recovery / thigh-separation are
   * RUNNING faults — they only mean something while the legs cycle
   * through a stride. The chain below used to trip them on any
   * activity, so a bench press with feet planted ahead of the knees
   * read as 'Overstriding', and the top of a squat or hinge (knees
   * straight, thighs parallel — the correct shape) read as 'Foot
   * recovery' or 'Thigh separation', sending sprint drills for a
   * lift that was fine. The three trips now fire only for the
   * running family (sprint / drill / moving / block-start); squat,
   * hinge, bench and set frames fall through to their own faults
   * (squat depth, hinge back, knee tracking) or to no fault at all.
   * Arm-swing already had its own priority branch above (v2.2.0). */
  var running = activity === 'sprint' || activity === 'drill' || activity === 'moving' || activity === 'block-start' || activity === 'wicket-run' || activity === 'askip';
  if(activity === 'arm-swing'){
    var tripYs = [f.wristLY, f.wristRY].filter(function(v){ return typeof v === 'number' && isFinite(v); });
    var maxHandTrip = tripYs.length ? f.hipLift + Math.max.apply(null, tripYs.map(function(y){ return f.hipY - y; })) / f.torso : null;
    if(tripYs.length === 2 && maxHandTrip < -0.35) tripped = 'armHeight'; /* v3.89.0: both hands seen low */
    else if(f.elbow < 50 || f.elbow > 130) tripped = 'elbowShape';
    else if(f.crossing > 0.3) tripped = 'armCross';
  }
  /* v3.75.0: on a block start, popping up beats the generic
   * overstride label — the first steps reach by nature, and Coach
   * Willmott's Dec 11 cue was torso rise, not foot strike. A set
   * frame with clearly low hips trips its own set fault. */
  else if(activity === 'block-start' && (f.lean < 20 ||
    (typeof f.torsoRiseAngle === 'number' && f.torsoRiseAngle > 60))) tripped = 'earlyRise';
  else if(activity === 'set' && typeof f.hipAboveShoulder === 'number' && f.hipAboveShoulder < -0.05) tripped = 'hipsLowSet';
  else if(running && f.shinReach > 0.12) tripped = 'overstride';
  /* v3.39.0: a crossed-arms sit-up is a deliberate hold, not a
   * fault — crossedArms is set in the sit-up metric branch above
   * (var hoists, so it is undefined — falsy — for every other
   * activity) and suppresses both the armCross and the elbowShape
   * trips here. */
  else if(f.crossing > 0.3 && !crossedArms) tripped = 'armCross';
  else if((f.elbow < 70 || f.elbow > 130) && !crossedArms) tripped = 'elbowShape';
  /* v3.50.0: wicket / A-skip posture trips use the same tight bands
   * as the metrics above (lean over 15° on wickets, over 20° on
   * A-skips). Leaning BACK is not measured from this camera angle —
   * the trunk angle is a size, not a direction — so it is not
   * tripped here; the KB entry says so plainly. */
  else if(activity === 'wicket-run' && f.lean > 15) tripped = 'tallPosture';
  else if(activity === 'askip' && f.lean > 20) tripped = 'tallPosture';
  else if(activity === 'sprint' && f.lean > 30) tripped = 'tallPosture';
  /* v3.100.0: foot recovery needs both knees seen (bothKneeMin).
   * One seen straight leg proves nothing about the hidden leg. */
  else if(running && bothKneeMin(f) !== null && bothKneeMin(f) > 105) tripped = 'footRecovery';
  else if(running && f.thighSep < 60) tripped = 'thighSep';
  else if(activity === 'squat' && AI.squat.dip < 0.08) tripped = 'squatDepth';
  else if(activity === 'hinge' && f.lean > 55) tripped = 'hingeBack';
  /* v3.32.0: knee tracking is a SQUAT fault — the trip above used to
   * fire on every activity, so a clean front-view sprint frame (100
   * on every measured metric) read as 'Knee tracking' whenever the
   * knee sat a normal foot-plant offset lateral from the ankle, and
   * the deep report sent a squat drill for a sprinter. Gated to
   * squat, like squatDepth and hingeBack already are; the squat
   * metric itself is unchanged and still measures the offset. */
  else if(activity === 'squat' && f.sideRatio > 0.58 && Math.abs(f.kneeX - f.ankleX) > 0.08 * f.torso) tripped = 'squatKnee';
  /* v2.9.0: average only the metrics that were actually measured — a
   * null metric (can't be judged from this angle) never counts. */
  var avail = metrics.filter(function(v){ return typeof v === 'number' && isFinite(v); });
  /* v4.10.0: no check measured = no score (null), never 0. A bench
   * frame with both wrists and elbows hidden measured nothing, yet
   * its default 0 could crown it the Worst frame and count as a
   * measured frame. A real measured 0 (checks seen, all scoring
   * zero) is still 0 — avail.length is what tells them apart. */
  var score = avail.length ? Math.round(avail.reduce(function(s, v){ return s + v; }, 0) / avail.length) : null;
  return { score: score, metrics: metrics, labels: labels, tripped: tripped, metricsMeasured: avail.length, metricsTotal: metrics.length }; /* v3.91 confidence */
}
/* v3.2.0: label stabilization. The raw classifier re-decides every
 * frame, so on the owner's block-start clip the "Seeing:" line flipped
 * Moving / Arm swings / Hip hinge / Squat / Set position second by
 * second, and coaching praised a "strong hinge angle" mid-start.
 * Two guards now sit between classify() and everything downstream:
 *  1. Persistence — a new label must hold ~450ms before it can replace
 *     the current one (transitions inside the start family are exempt:
 *     set -> drive -> sprint is fast and must not lag).
 *  2. Start lock — once a clip shows a block start / sprint (or Block
 *     Starts mode is on), the vocabulary locks to the start family:
 *     squat / hinge / bench / arm-swing labels can no longer appear
 *     inside a sprint clip at all. */
var START_FAMILY = { 'block-start': 1, 'sprint': 1, 'set': 1, 'moving': 1, 'wicket-run': 1, 'askip': 1 };
var LABEL_HOLD_MS = 450;
function stabilizeLabel(raw, now){
  if(raw === 'block-start' || raw === 'sprint' || raw === 'wicket-run' || raw === 'askip' || AI.blockMode) AI.startLocked = true;
  if(AI.startLocked && raw !== 'none' && raw !== 'rest' && !START_FAMILY[raw]){
    raw = START_FAMILY[AI.state] ? AI.state : 'moving';
  }
  /* Rest is the absence of an activity, not a label worth defending:
   * a real label replaces it at once (otherwise a set position that
   * follows rest would need 450ms just to register, and a quick
   * set -> drive sequence would lose the start entirely). */
  if(!AI.state || AI.state === 'none' || AI.state === 'rest' || raw === 'none' || raw === 'rest'){ AI.labelCand = null; return raw; }
  if(raw === AI.state){ AI.labelCand = null; return raw; }
  if(AI.startLocked && START_FAMILY[raw] && START_FAMILY[AI.state]){ AI.labelCand = null; return raw; }
  if(AI.labelCand !== raw){ AI.labelCand = raw; AI.labelCandSince = now; return AI.state; }
  if(now - AI.labelCandSince >= LABEL_HOLD_MS){ AI.labelCand = null; return raw; }
  return AI.state;
}
function countRep(activity){
  if(!AI.session)AI.session={startedAt:Date.now(),reps:{},faultCounts:{},fixes:[],bestFrames:[]}; AI.session.reps[activity] = (AI.session.reps[activity] || 0) + 1;
  setText('aiRepCount', String(totalReps()));
}
function totalReps(sess){
  sess = sess || AI.session;
  if(!sess) return 0;
  var n = 0;
  Object.keys(sess.reps).forEach(function(k){ n += sess.reps[k]; });
  return n;
}
/* Rep-check issue -> skeleton check key (for the red joint on the live skeleton). */
var CLASSIC_ISSUE_CHECK = {
  projection: 'earlyRise', earlyRise: 'earlyRise', foldedHips: 'earlyRise',
  armSplit: 'armSplit', rearPush: 'earlyRise', kneeForward: 'footRecovery',
  tallPosture: 'tallPosture', footRecovery: 'footRecovery', elbowShape: 'elbowShape',
  backDrive: 'armCross', straightTrack: 'armCross', sprintPosture: 'tallPosture',
  frontSide: 'overstride', armRhythm: 'armCross', shinAngle: 'overstride',
  underHip: 'overstride', frontKnee: 'squatDepth', rearKnee: 'squatDepth',
  hipHeight: 'earlyRise', headLift: 'earlyRise', thighSeparation: 'thighSep'
};
function renderClassicMetrics(cr){
  var box = $('aiClassicMetrics');
  if(!box) return;
  if(!cr){ box.innerHTML = ''; return; }
  var html = cr.metrics.map(function(v, i){
    var name = cr.metricNames[i] || '';
    var pct = v === null ? 0 : Math.round(v);
    var label = v === null ? 'Side view needed' : pct + '%';
    var color = v === null ? 'var(--line)' : (v >= 75 ? 'var(--good)' : v >= 50 ? 'var(--accent)' : 'var(--warn)');
    return '<div class="ai-metric"><div class="ai-metric-row"><span>' + name + '</span><span>' + label + '</span></div>' +
      '<div class="ai-metric-bar"><i style="width:' + pct + '%;background:' + color + '"></i></div></div>';
  }).join('');
  /* v3.3.0: block starts also show the measured set angles — the numbers
   * that actually tune a setup — under the scores, never instead of them. */
  if(cr.setAngles){
    html += '<div class="ai-metric"><div class="ai-metric-row"><span>Set position (measured)</span><span>front ' + cr.setAngles.frontKnee + '° · rear ' + cr.setAngles.rearKnee + '° · extension ' + cr.setAngles.rearExtension + '°</span></div></div>';
  }
  box.innerHTML = html;
}
/* Keep the Guide tab's fix video in step with the live rep check. */
/* v3.50.0 — Guide "Video for this fix" panel states. Before this,
 * the panel never reset between sessions: a video from the last run
 * stayed on screen through a new run until a different fault
 * arrived, and the loading shimmer was never shown at all (nothing
 * ever un-hid it). Now a new session shows the loading state while
 * the analyzer works, a clear rep shows its video, and a session
 * with no clear rep goes back to the idle prompt. */
function setGuideVideoState(state){
  var idle = $('videoIdle'), loading = $('videoLoading'), list = $('videoList');
  if(!idle || !loading || !list) return;
  idle.hidden = state !== 'idle';
  loading.hidden = state !== 'loading';
  list.hidden = state !== 'video';
  if(state !== 'video') list.innerHTML = '';
}
function updateGuideVideo(cr){
  if(!cr || cr.issue === AI.lastGuideIssue) return;
  AI.lastGuideIssue = cr.issue;
  var v = window.TrackClassic && window.TrackClassic.fixVideos && window.TrackClassic.fixVideos[cr.issue];
  var list = $('videoList');
  if(!v || !list) return;
  list.innerHTML = '<a class="video" href="' + v[2] + '" target="_blank" rel="noopener"><div class="thumb"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></div><div><strong>Watch: how to fix this</strong><span>' + v[0] + ' · ' + v[1] + '</span></div></a>';
  setGuideVideoState('video');
}
/* v3.37.0: a rep-cycle phase change only commits when its
 * condition holds on TWO frames in a row. One glitched frame can
 * neither start a rep (a lone deep/curled frame) nor finish one
 * (a lone flat/top frame in the middle of a real rep). st.confirm
 * holds the pending change {dir, n}; any frame that breaks the
 * condition clears it, so a glitch followed by real frames never
 * banks a phantom rep and never steals a real one. Returns true
 * only on the second consecutive confirming frame. */
function confirmTwo(st, dir, cond){
  if(!cond){
    if(st.confirm && st.confirm.dir === dir) st.confirm = null;
    return false;
  }
  if(!st.confirm || st.confirm.dir !== dir) st.confirm = { dir: dir, n: 1 };
  else st.confirm.n++;
  if(st.confirm.n >= 2){ st.confirm = null; return true; }
  return false;
}
/* v3.25.0: the squat rep counter measures the dip against a HELD
 * standing baseline, not the oldest frame in the 2s history window.
 * The old code used AI.hist[0].f.hipY as the standing height, so the
 * baseline slid down with the athlete: a slow (3–4s) descent never
 * showed a 0.08 dip inside any 2s window and the rep was never
 * counted at all, and a long hold at the bottom slid the baseline to
 * the bottom, counting the rep mid-hold and zeroing the Depth metric
 * while the athlete was still deep. Now the baseline is the standing
 * hip height, re-based ONLY while the hips are demonstrably still —
 * the recent samples' sustained range under 0.015, so even a slow
 * descent (which moves the hips more than that over the window)
 * cannot drag it, and the second-lowest sample sets it, so one
 * glitched hip frame can't drag it either. Once a descent starts
 * the baseline freezes for the whole rep, and a rep counts only when
 * the hips come back to within 0.02 of that held standing height.
 * The stillness check also re-adapts the baseline if the athlete
 * steps to a new standing height between reps. Returns true when a
 * rep completes; st.dip is the deepest dip of the current rep (what
 * the Depth metric reads). Limit, stated not hidden: a descent
 * slower than ~0.007 hipY/s (over ~15s down) still reads as
 * standing, so it never starts a rep — no real squat descends that
 * slowly. */
function squatRepTick(st, hipY){
  if(typeof hipY !== 'number' || !isFinite(hipY)) return false;
  if(st.phase !== 'down'){
    st.samples.push(hipY);
    if(st.samples.length > 20) st.samples.shift();
    /* Standing still: the recent hip heights barely move. A descent —
     * even a slow one — moves them more than this over the window,
     * so the baseline stays frozen mid-rep. */
    if(st.samples.length >= 5 && sustainedRange(st.samples) < 0.015){
      var s = st.samples.slice().sort(function(a, b){ return a - b; });
      st.base = s.length >= 3 ? s[1] : s[0];
    }
  }
  var base = (st.base == null) ? hipY : st.base;
  var dip = hipY - base;
  if(dip > st.dip) st.dip = dip;
  /* v3.37.0: both ends of the rep need two frames in a row (see
   * confirmTwo) — a lone glitched frame can neither start the dip
   * nor finish it on the way back up. */
  if(st.phase === 'up'){
    if(confirmTwo(st, 'down', dip > 0.08)) st.phase = 'down';
  } else if(st.phase === 'down'){
    if(confirmTwo(st, 'up', dip < 0.02)){
      st.phase = 'up'; st.lastDip = st.dip; st.dip = 0; st.samples = [];
      return true;
    }
  }
  return false;
}
/* v3.34.0: the bench-press rep counter — the squatRepTick pattern,
 * on BAR height instead of hip height. A press is one cycle: the bar
 * dips from a HELD top (lockout) by >= 0.15 torso units and returns
 * to within 0.05 of that top. The top baseline is re-based ONLY
 * while the bar is demonstrably still (recent samples' sustained
 * range under 0.01 torso units), so a slow descent cannot drag it
 * down with the bar, and the second-lowest sample sets it, so one
 * glitched wrist frame can't drag it either. Once a descent starts
 * the baseline freezes for the whole press, and a rep counts only
 * when the bar comes back to the top — a long hold at the chest
 * counts nothing, and a shallow wobble (< 0.15) never starts a rep.
 * barY is in torso units (see extractAI), so the thresholds hold at
 * any camera distance. Returns true when a press completes; st.dip
 * is the deepest dip of the current press. Limit, stated not hidden:
 * a descent slower than ~0.015 torso units/s (a press taking over
 * ~50s to lower the bar) still reads as still, so it never starts a
 * rep — no real press descends that slowly. */
function benchRepTick(st, barY){
  if(typeof barY !== 'number' || !isFinite(barY)) return false;
  if(st.phase !== 'down'){
    st.samples.push(barY);
    if(st.samples.length > 20) st.samples.shift();
    /* Still at the top: the recent bar heights barely move. A
     * descent — even a slow one — moves them more than this over the
     * window, so the baseline stays frozen mid-press. */
    if(st.samples.length >= 5 && sustainedRange(st.samples) < 0.01){
      var s = st.samples.slice().sort(function(a, b){ return a - b; });
      st.base = s.length >= 3 ? s[1] : s[0];
    }
  }
  var base = (st.base == null) ? barY : st.base;
  var dip = barY - base;
  if(dip > st.dip) st.dip = dip;
  /* v3.37.0: both ends of the press need two frames in a row (see
   * confirmTwo) — a lone glitched frame can neither start the dip
   * nor finish it on the way back to lockout. */
  if(st.phase === 'up'){
    if(confirmTwo(st, 'down', dip > 0.15)) st.phase = 'down';
  } else if(st.phase === 'down'){
    if(confirmTwo(st, 'up', dip < 0.05)){
      st.phase = 'up'; st.lastDip = st.dip; st.dip = 0; st.samples = [];
      return true;
    }
  }
  return false;
}
/* v3.36.0: the sit-up rep counter — the squatRepTick pattern, on
 * TRUNK ANGLE instead of hip height. A sit-up is one cycle: the
 * trunk curls up from a HELD flat (lying down, lean ~85) by >= 20
 * degrees and returns to within 5 degrees of that flat. The flat
 * baseline is re-based ONLY while the trunk is demonstrably still
 * (recent leans' sustained range under 6 degrees), so a slow curl
 * cannot drag it up with the trunk, and the second-highest sample
 * sets it, so one glitched lean frame can't drag it either. Once a
 * curl starts the baseline freezes for the whole rep, and a rep
 * counts only when the trunk comes back down to flat — a long hold
 * at the top counts nothing, and a head-lift wobble (< 20 degrees)
 * never starts a rep. st.curl is the deepest curl of the current
 * rep (what the Trunk curl metric reads). Limit, stated not hidden:
 * a curl slower than ~6 degrees over the stillness window still
 * reads as lying flat, so it never starts a rep — no real sit-up
 * curls that slowly; and a sit-up done entirely from a half-curled
 * position (never lying flat) has no flat baseline to measure
 * against, so it counts nothing. v3.37.0: a lone glitched lean
 * frame can no longer start or finish a rep — both the curl start
 * and the flat return need two frames in a row (see confirmTwo),
 * the same guard the squat and bench ticks carry. */
function situpRepTick(st, lean){
  if(typeof lean !== 'number' || !isFinite(lean)) return false;
  if(st.phase !== 'curled'){
    st.samples.push(lean);
    if(st.samples.length > 20) st.samples.shift();
    /* Lying flat: the recent trunk angles barely move. A curl —
     * even a slow one — moves them more than this over the window,
     * so the baseline stays frozen mid-rep. */
    if(st.samples.length >= 5 && sustainedRange(st.samples) < 6){
      var s = st.samples.slice().sort(function(a, b){ return a - b; });
      st.base = s.length >= 3 ? s[s.length - 2] : s[s.length - 1];
    }
  }
  var base = (st.base == null) ? lean : st.base;
  var curl = base - lean;
  if(curl > st.curl) st.curl = curl;
  /* v3.37.0: both ends of the curl need two frames in a row (see
   * confirmTwo) — a lone glitched frame can neither start the curl
   * nor finish it on the way back down to flat. */
  if(st.phase === 'flat'){
    if(confirmTwo(st, 'curled', curl > 20)) st.phase = 'curled';
  } else if(st.phase === 'curled'){
    if(confirmTwo(st, 'flat', curl < 5)){
      st.phase = 'flat'; st.lastCurl = st.curl; st.curl = 0; st.samples = [];
      return true;
    }
  }
  return false;
}

/* v3.91 lift rig: explicit lift mode from a lift card. Wide bands only;
   hidden joint = not measured; wrist is a bar proxy, never bar/load. */
var LIFT_CUES={
 squat:{cam:'Side or diagonal, 6-7 ft back, whole body in frame',check:function(f){return f.hipY==null?null:'Depth: hips to about knee height. Chest and hips rise together. Knees track over toes.';}},
 deadlift:{cam:'Side-on, hip height, whole body + bar in frame',check:function(f){return 'Bar close to legs, flat back, hips and shoulders rise together. Finish tall, do not lean back.';}},
 rdl:{cam:'Side-on, hip height, whole body in frame',check:function(f){return 'Soft knees stay fixed, hips push back, bar brushes legs. Stop when hips stop going back.';}},
 bench:{cam:'Side-on, whole bench in frame. Spotter or safeties for heavy sets',check:function(f){return 'Same touch point on lower chest every rep. Press up and slightly back. Elbows about 45-75 degrees from body.';}},
 press:{cam:'Side-on, whole body in frame',check:function(f){return 'Bar straight up over mid-foot, glutes tight, no big lean-back. Finish bar over ears, elbows straight.';}},
 row:{cam:'Side-on, whole body in frame',check:function(f){return 'Torso about 45 degrees, flat back, pull to lower ribs. No hip heave; torso angle stays put.';}},
 lunge:{cam:'Diagonal, 6-7 ft back, whole body in frame',check:function(f){return 'Both knees bend to about 90 degrees, front knee over ankle, torso tall, push through front foot.';}}
};
function liftRepTick(st,signal,downAt,upAt){
 if(typeof signal!=='number'||!isFinite(signal))return false;
 if(st.phase==='up'&&confirmTwo(st,'down',signal>=downAt)){st.phase='down';return false;}
 if(st.phase==='down'&&confirmTwo(st,'up2',signal<=upAt)){st.phase='up';st.reps++;return true;}
 return false;
}
function liftSignal(mode,f){
 if(!f||f.missing&&f.missing.length)return null;
 if(mode==='squat'||mode==='lunge')return typeof f.hipY==='number'?f.hipY:null;
 if(mode==='deadlift'||mode==='rdl'||mode==='row')return typeof f.lean==='number'?f.lean:null;
 if(mode==='bench'||mode==='press')return typeof f.elbow==='number'&&isFinite(f.elbow)?180-f.elbow:null;
 return null;
}
var LIFT_THRESH={squat:[0.62,0.52],lunge:[0.62,0.52],deadlift:[45,20],rdl:[40,15],row:[35,35],bench:[70,25],press:[70,25]};
/* row counts on elbow bend while torso held: signal override */
function liftTick(mode,f){
 var st=AI.lift; if(!st||st.mode!==mode)return false;
 var sig=mode==='row'?(typeof f.elbow==='number'&&isFinite(f.elbow)?180-f.elbow:null):liftSignal(mode,f);
 var th=mode==='row'?[70,25]:LIFT_THRESH[mode]; if(!th)return false;
 var counted=liftRepTick(st,sig,th[0],th[1]);
 if(counted)countRep(mode);
 return counted;
}
function setLiftMode(mode){
 if(!LIFT_CUES[mode])return false;
 AI.lift={mode:mode,phase:'up',reps:0,confirm:{}};
 setText('aiSeeing','Lift rig: '+mode);
 setText('aiCantSee',LIFT_CUES[mode].cam+'. Stop if anything hurts.');
 setText('aiFix',LIFT_CUES[mode].check({}));
 return true;
}
function onFrame(f, angle, nowMs){
  if(angle !== 1) return; // state machine + reps run off angle 1 only
  /* v3.0.0 auto slow-mo: how far the fastest joint jumped since the
   * previous pose (torso units). Stored on every frame so the review
   * can find the segments that moved too fast to track. */
  var disp = null;
  if(AI.lastRawLm){
    if(AI.prevDispLm) disp = maxJointDisp(AI.prevDispLm, AI.lastRawLm);
    AI.prevDispLm = AI.lastRawLm;
  }
  if(typeof disp === 'number') AI.lastDisp = disp;
  var prev = AI.state;
  var activity = stabilizeLabel(classify(f, AI.hist, nowMs),
    (typeof nowMs === 'number' && isFinite(nowMs)) ? nowMs : Date.now());
  var now = (typeof nowMs === 'number' && isFinite(nowMs)) ? nowMs : Date.now();
  // Squat cycle tracking (hip dips then returns) — v3.25.0: the dip
  // is measured against a held standing baseline, not the 2s window.
  if(!AI.lift && activity === 'squat' && f && !(f.missing&&f.missing.length)){
    if(squatRepTick(AI.squat, f.hipY)) countRep('squat');
  }
  /* v3.34.0: bench presses count live, one per press — the same held
   * baseline pattern as squats, on bar height (see benchRepTick). */
  if(!AI.lift && activity === 'bench' && f && !(f.missing&&f.missing.length)){
    if(benchRepTick(AI.bench, f.barY)) countRep('bench');
  }
  /* v3.36.0: sit-ups count live, one per curl — the same held
   * baseline pattern as squats, on trunk angle (see situpRepTick). */
  if(!AI.lift && activity === 'sit-up' && f && !(f.missing&&f.missing.length)){
    if(situpRepTick(AI.situp, f.lean)) countRep('sit-up');
  }
  /* v3.38.0: the tick's flat baseline must settle BEFORE the label
   * flips to sit-up. The label only becomes 'sit-up' once the trunk
   * has swept 25 degrees, so on a fast curl the tick's first fed
   * frame is already mid-curl — the baseline seeds there, the
   * measured curl never reaches the 20-degree line, and the rep is
   * lost even though the label is right. Feed the tick on flat
   * frames (lean > 60) under any label, so the baseline is the lying
   * flat the athlete starts from; the return value is ignored here —
   * a rep only counts when the label is sit-up (above). */
  else if(f && !(f.missing&&f.missing.length) && typeof f.lean === 'number' && f.lean > 60){
    situpRepTick(AI.situp, f.lean);
  }
  if(AI.lift&&f&&!(f.missing&&f.missing.length))liftTick(AI.lift.mode,f); /* v3.91 explicit lift mode */
  if(activity === 'set') AI.lastSetT = now;
  if(activity !== prev){
    AI.state = activity; AI.stateSince = now;
    if(activity === 'sprint' || activity === 'block-start' || activity === 'wicket-run' || activity === 'askip') AI.movingSince = now;
    if(activity === 'set') AI.setSince = now;
    /* v3.34.0: an abandoned press (bar racked mid-descent, spotter
     * rescue) must not complete itself on the next set's first
     * top-hold frame — the bench tick resets when bench ends, so the
     * next set starts from a fresh held top. */
    if(prev === 'bench' && activity !== 'bench') AI.bench = { phase: 'up', dip: 0, base: null, samples: [] };
    /* v3.36.0: the same reset for the sit-up tick — an abandoned
     * curl (sat up and stayed up, or rolled off the mat mid-curl)
     * must not complete itself on the next set's first flat frame. */
    if(prev === 'sit-up' && activity !== 'sit-up') AI.situp = { phase: 'flat', curl: 0, base: null, samples: [] };
    /* v3.1.0: a start that ends with the athlete leaving the frame
     * still counts — there is no 'rest' after an exit. The rep is
     * banked once the subject lock confirms the athlete is gone
     * (checked below, since the exit confirms ~0.75s later). */
    if((prev === 'sprint' || prev === 'block-start' || prev === 'wicket-run' || prev === 'askip') && activity === 'none') AI.pendingExitRep = prev;
    // Rep completed: sprint/block-start ends back at rest.
    if(prev === 'sprint' && activity === 'rest' && now - AI.movingSince > 800) countRep('sprint');
    if(prev === 'block-start' && activity === 'rest') countRep('block-start');
    if(prev === 'wicket-run' && activity === 'rest' && now - AI.movingSince > 800) countRep('wicket-run');
    if(prev === 'askip' && activity === 'rest' && now - AI.movingSince > 800) countRep('askip');
    setText('aiSeeing', ACTIVITY_LABEL[activity] || activity);
    if(activity !== 'none' && activity !== 'rest') addBubble('<strong>Seeing:</strong> ' + (ACTIVITY_LABEL[activity] || activity));
  }
  if(AI.pendingExitRep && AI.subjectGoneAt != null && now - AI.movingSince > 800){
    countRep(AI.pendingExitRep);
    AI.pendingExitRep = null;
  }
  if(f && f.missing && f.missing.length){
    /* v4.0.2: no clear athlete this frame = score shows —, never
     * the last rep's % with nobody in frame. */
    clearLiveScore();
    setText('aiSeeing', 'Scanning — no clear athlete measured');
    setText('aiCantSee', f.missing.join(', ') + ' — step back so your full body fits.');
    AI.prevDispLm = null; // gap in tracking — the next displacement would span it
    AI.deep.frames1.push({ t: now, activity: 'none', score: 0, tripped: null, f: null, disp: disp });
    if(AI.deep.frames1.length > 900) AI.deep.frames1.shift();
    AI.deep.worstStreak = 0; AI.deep.bestStreak = 0; // v3.14.0/v3.15.0: a tracking gap breaks a held run
    return;
  }
  if(!f){ AI.deep.worstStreak = 0; AI.deep.bestStreak = 0; return; }
  setText('aiCantSee', AI.lift ? (LIFT_CUES[AI.lift.mode].cam+'. Stop if anything hurts.'+(AI.lift.mode==='bench'?' Spotter or safeties for heavy sets.':'')) : 'All key joints visible ✓');
  var scored = scoreFrame(activity, f);
  /* v4.5.0: record every frame with at least one measured metric,
   * including a measured 0. A frame with nothing measured records
   * nothing, so no-athlete frames never enter the clip score.
   * v4.10.0: the quality counter moves inside the same gate — it
   * used to count every frame with a body shape as "measured" in
   * the analysis-quality line, even when no check was measured. */
  if(scored.metricsMeasured>0){ if(AI.quality) AI.quality.scored++;
    (AI.measuredScores=AI.measuredScores||[]).push(scored.score);
    if(AI.clipMode) recordMeasuredFrame(scored, $('aiVideo')?$('aiVideo').currentTime:null, activity); }
  var medScore = AI.clipMode ? measuredMedianScore() : null;
  setText('aiScore', AI.clipMode ? (medScore!==null ? medScore + '%' : '—') : (scored.metricsMeasured>0 ? scored.score + '%' : '—')); /* v4.5.0: measured 0% shows 0%, not — */
  var jlabels = jointLabelsFor(scored, AI.lastRawLm);
  AI.lastJointLabels=jlabels;
  renderJointLabels(jlabels);
  /* v4.7.0: measured 0% can be the best measured frame in a bad clip;
   * score>0 used to throw its labels away. */
  if(AI.clipMode && scored.metricsMeasured>0 && jlabels.length && (!AI.labelBest || scored.score>AI.labelBest.score))
    AI.labelBest={score:scored.score, t:($('aiVideo')?$('aiVideo').currentTime:0), labels:jlabels, lm:AI.lastRawLm};
  updateConfidence();
  if(scored.tripped) AI.lastTripped = scored.tripped;
  /* Merged rep check: same landmarks, one extra pass. When it has a full
   * rep window it feeds this live panel (score + one fix + metrics) and
   * the Guide tab's fix video. Until then the panel keeps its own score. */
  if(window.TrackClassic && AI.lastRawLm && AI.gateInfo && AI.gateInfo.ok){
    try{
      var cr = window.TrackClassic.analyzeClassic(AI.lastRawLm, true);
      if(cr){
        AI.lastClassic = cr;
        AI.lastTripped = CLASSIC_ISSUE_CHECK[cr.issue] || AI.lastTripped;
        if(!AI.clipMode) setText('aiScore', cr.score + '%');
        setText('aiGood', cr.goodText);
        setText('aiFix', cr.fix.cue + ' — ' + cr.fix.drill);
        renderClassicMetrics(cr);
        updateGuideVideo(cr);
      }
    }catch(e){}
  }
  AI.deep.frames1.push({ t: now, activity: activity, score: scored.score, tripped: scored.tripped || null, disp: disp,
    /* v3.29.0: kneeNear rides along too — the stride-rate fallback
     * counts stride cycles from ONE leg, and kneeL (the front knee =
     * min of both) peaks once per step, not once per cycle, so it
     * doubled the rate. kneeL stays as stored (the deep report's
     * 'front knee' median reads it); kneeNear is the single-leg
     * signal the fallback needs. */
    f: { lean: f.lean, kneeL: f.kneeFront, kneeNear: f.kneeNear, kneeR: f.kneeRear, elbow: f.elbow, thighSep: f.thighSep, shinReach: f.shinReach, thighAngle: f.thighAngle,
    /* v3.34.0: bar height rides along so the deep segmenter can split
     * a bench set into presses with the same bar-cycle rule the live
     * counter uses (see absorbFrame). */
    /* v3.35.0: hip height rides along too, so the deep segmenter can
     * split a squat set into squats with the same hip-cycle rule the
     * live counter uses (squatRepTick, see absorbFrame). */
    barY: f.barY, hipY: f.hipY,
    /* v3.91: block-check fields ride along (were dropped, checks always not-measured) */
    hipX: f.hipX, shoulderX: f.shoulderX, torso: f.torso, hipAboveShoulder: f.hipAboveShoulder,
    torsoRiseAngle: f.torsoRiseAngle, facing: f.facing, kneeAngleL: f.kneeAngleL, kneeAngleR: f.kneeAngleR,
    ankleLX: f.ankleLX, ankleLY: f.ankleLY, ankleLVis: f.ankleLVis, ankleRX: f.ankleRX, ankleRY: f.ankleRY, ankleRVis: f.ankleRVis } });
  if(AI.deep.frames1.length > 900) AI.deep.frames1.shift();
  // Live callout every ~5s while moving: praise + one fix.
  if((activity === 'sprint' || activity === 'block-start' || activity === 'squat' || activity === 'hinge' || activity === 'drill' || activity === 'bench' || activity === 'arm-swing' || activity === 'sit-up' || activity === 'wicket-run' || activity === 'askip') && now - AI.lastCallout > 5000){
    AI.lastCallout = now;
    /* v3.50.0: one shared feedback builder (see feedbackFor) — the
     * live panel, the deep report and the photo path all resolve a
     * tripped check the same way: this activity's KB entry, then any
     * KB entry, then the local fault index, then the classic coach's
     * table. The general-cue fallback below still runs when there is
     * no trip at all. */
    var fix = scored.tripped ? feedbackFor(scored.tripped, activity) : null;
    var kb = kbFor(activity);
    if(!fix && kb){
      var generals = kb.faults.filter(function(x){ return x.check === 'general'; });
      if(generals.length){ fix = generals[AI.cueIdx % generals.length]; AI.cueIdx++; }
    }
    var bestIdx = -1;
    for(var j = 0; j < scored.metrics.length; j++){
      if(typeof scored.metrics[j] !== 'number' || !isFinite(scored.metrics[j])) continue; // null/NaN = not measured from this angle (v4.5.0)
      if(bestIdx < 0 || scored.metrics[j] > scored.metrics[bestIdx]) bestIdx = j;
    }
    var praise = bestIdx >= 0 && scored.labels[bestIdx] ? scored.labels[bestIdx] + ' is looking strong' : 'Good shape';
    setText('aiGood', praise);
    if(fix){
      setText('aiFix', fix.cue + ' — ' + fix.drill);
      AI.session.faultCounts[fix.check || fix.fault] = (AI.session.faultCounts[fix.check || fix.fault] || 0) + 1;
      if(AI.session.fixes.indexOf(fix.cue) === -1) AI.session.fixes.push(fix.cue);
      if(AI.lastFixKey !== fix.cue){
        AI.lastFixKey = fix.cue;
        addBubble('<strong>One fix:</strong> ' + fix.cue + ' — ' + fix.drill);
        speak(fix.cue);
      }
    } else {
      setText('aiFix', 'Hold this shape — no clear fault from this angle.');
    }
  }
  // Best frames: top-3 snapshots by score during reps.
  // v2.2.0: arm swings capture too — before this, arm practice never
  // produced a best frame, so nothing ever reached AI Photo.
  // v3.34.0: bench captures too — before this, a good press never
  // produced a Best frame either (the onFrame gate is the only place
  // that filters; maybeCaptureBest itself takes any activity).
  // v3.36.0: sit-ups capture too — a good curl can be a Best frame.
  if(scored.metricsMeasured>0 && scored.score >= 70 && (activity === 'sprint' || activity === 'block-start' || activity === 'squat' || activity === 'arm-swing' || activity === 'bench' || activity === 'sit-up' || activity === 'wicket-run' || activity === 'askip')){
    maybeCaptureBest(scored.score, activity, AI.lastLandmarks1);
  }
  /* v4.10.0: a nothing-measured frame can never be the Worst frame.
   * Its old default 0 beat every real score after two such frames.
   * A measured 0 still can — that fault was really seen. */
  if(scored.metricsMeasured>0 && (activity === 'sprint' || activity === 'block-start' || activity === 'squat' || activity === 'drill' || activity === 'hinge' || activity === 'bench' || activity === 'arm-swing' || activity === 'sit-up' || activity === 'wicket-run' || activity === 'askip')){
    maybeCaptureWorst(scored.score, activity, AI.lastLandmarks1, scored.tripped);
  }
  /* v3.33.0: set-position capture — every still set frame refreshes
   * the candidate; entering the drive freezes it as this start's
   * set photo (see maybeCaptureSet / freezeSetFrame). */
  if(activity === 'set') maybeCaptureSet(now, AI.lastLandmarks1);
  if(activity === 'block-start' && prev !== 'block-start') freezeSetFrame();
}
function snapshotVideo(){
  var v = $('aiVideo');
  if(!v || v.readyState < 2) return null;
  try{
    var c = document.createElement('canvas');
    /* v3.33.0: capture at the video's own resolution, not the old
     * 320px-wide downscale — every Best/Worst photo was a blurry
     * quarter-size re-capture of a frame the camera had already
     * delivered sharp. The width is capped at 1920 (a 4K upload
     * trims to 1080p, still full HD); the aspect is the clip's own,
     * so there are no black bars. JPEG 0.85 instead of 0.7. The
     * photos live in memory only — the saved session record never
     * stores their data URLs — so the bigger captures cannot blow
     * the localStorage quota. */
    var nw = v.videoWidth || 0, nh = v.videoHeight || 0;
    var w, h;
    if(nw > 0 && nh > 0){
      w = Math.min(nw, 1920);
      h = Math.round(w * nh / nw);
    } else {
      w = 320; h = Math.round(320 * v.videoHeight / Math.max(1, v.videoWidth));
    }
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(v, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.85);
  }catch(e){ return null; }
}
/* v3.15.0: the Best frame must be HELD, not a one-frame glitch — the
 * mirror of v3.14.0's worst-frame fix, and the flaw that session left
 * open. The old code crowned the single highest-scoring frame, so one
 * pose misread scoring ~98% between ~75% frames became the report's
 * top Best frame and the frame auto-sent to AI Photo — Giel was shown
 * a "perfect" rep he never actually held. Now a high frame only
 * counts once the NEXT scored frame is high too (streak >= 2, same
 * activity, no tracking gap in between): the captured frame is then a
 * real held shape, and a lone spike is discarded when the next frame
 * falls back. Later frames of an already-held run can still join the
 * top 3, since each is itself confirmed by its predecessor. */
function maybeCaptureBest(score, activity, lm){
  if(!AI.session || !AI.deep) return;
  if(activity !== AI.deep.bestStreakAct){ AI.deep.bestStreak = 0; AI.deep.bestStreakAct = activity; }
  if(score < 70){ AI.deep.bestStreak = 0; return; }
  AI.deep.bestStreak++;
  if(AI.deep.bestStreak < 2) return; // first high frame: unconfirmed, capture nothing
  var frames = AI.session.bestFrames;
  if(frames.length >= 3 && score <= frames[frames.length - 1].score) return;
  var url = snapshotVideo();
  if(!url) return;
  frames.push({ score: score, activity: activity, url: url, lm: lm || null });
  frames.sort(function(a, b){ return b.score - a.score; });
  AI.session.bestFrames = frames.slice(0, 3);
}
/* v3.14.0: the Worst frame must be HELD, not a one-frame glitch — the
 * same one-frame-max disease v3.8.0–v3.10.0 cured for block-start and
 * asymmetry peaks. A single pose misread can score ~20% while the
 * frames around it score ~75%, and the old code crowned that frame
 * the report's Worst frame and the deep-dive skeleton, sending Giel
 * to fix a fault that never happened. Now a low frame only counts
 * once the NEXT scored frame is low too (streak >= 2, same activity,
 * no tracking gap in between): the captured frame is then a real
 * held fault, and a lone dip is discarded when the next frame
 * recovers. Later frames of an already-held run can still beat the
 * stored worst, since each is itself confirmed by its predecessor. */
function maybeCaptureWorst(score, activity, lm, tripped){
  if(!AI.deep) return;
  if(activity !== AI.deep.worstStreakAct){ AI.deep.worstStreak = 0; AI.deep.worstStreakAct = activity; }
  if(score > 55){ AI.deep.worstStreak = 0; return; }
  AI.deep.worstStreak++;
  if(AI.deep.worstStreak < 2) return; // first low frame: unconfirmed, capture nothing
  if(AI.deep.worst && score >= AI.deep.worst.score) return;
  var url = snapshotVideo();
  if(!url) return;
  /* v3.24.0: keep the fault that tripped on this frame — the caption
   * names it, so the worst frame says what was wrong in it. */
  AI.deep.worst = { score: score, activity: activity, url: url, lm: lm || null, tripped: tripped || null };
}
/* v3.33.0: the SET position as its own photo. When a block start is
 * analysed, the deep report shows the frame at the set position —
 * the last still "set" frame before the drive, the same frame
 * firstMovementMs uses as its baseline, so the photo and the
 * first-movement number agree on the moment.
 *
 * Why a canvas, not a snapshot per set frame: the last set frame is
 * only identifiable in retrospect (it is the last 'set' frame before
 * the drive), and by the time the drive starts the video has moved
 * on. So every still 'set' frame is painted into one reusable
 * offscreen canvas at the video's own resolution (one cheap GPU
 * blit per frame — no JPEG encode, no jank), and the candidate
 * records that frame's time + landmarks. When the drive starts the
 * candidate freezes: the canvas is encoded ONCE into the photo. The
 * canvas always holds the latest set frame, so the frozen photo is
 * that exact frame, not a neighbour — and because the athlete is
 * holding still in set, the frame the pose analysed and the frame
 * the canvas holds are the same position.
 *
 * One entry per block start: freezeSetFrame runs on ENTERING
 * block-start (any previous activity), then clears the candidate so
 * the next start gets its own set frames. Entries are matched to
 * reps in runDeepAnalysis by attachSetFrames. */
function maybeCaptureSet(t, lm){
  if(!AI.deep) return;
  var v = $('aiVideo');
  if(!v || v.readyState < 2) return;
  try{
    var c = AI.deep.setCanvas;
    if(!c){ c = document.createElement('canvas'); AI.deep.setCanvas = c; }
    var w = v.videoWidth || 0, h = v.videoHeight || 0;
    if(w <= 0 || h <= 0){ w = 320; h = Math.round(320 * v.videoHeight / Math.max(1, v.videoWidth)); }
    if(c.width !== w) c.width = w;
    if(c.height !== h) c.height = h;
    c.getContext('2d').drawImage(v, 0, 0, w, h);
    AI.deep.setCandidate = { t: t, lm: lm || null };
  }catch(e){ /* no set photo this frame — the report simply shows none */ }
}
function freezeSetFrame(){
  if(!AI.deep || !AI.deep.setCandidate) return;
  var url = null;
  if(AI.deep.setCanvas){
    try{ url = AI.deep.setCanvas.toDataURL('image/jpeg', 0.85); }catch(e){ url = null; }
  }
  /* A photo without a frame is not a photo — drop the candidate
   * rather than attaching a blank entry to a rep. */
  var cand = AI.deep.setCandidate;
  AI.deep.setCandidate = null;
  if(!url) return;
  AI.deep.setFrames.push({ t: cand.t, url: url, lm: cand.lm });
}
/* v3.33.0: match each frozen set photo to the block-start rep it
 * belongs to. The rule mirrors firstMovementMs: a rep's set frame
 * is the latest set entry at or before the rep's start — and an
 * entry belongs to the FIRST rep that starts after it, so a photo
 * from one start can never leak onto a later start. An entry left
 * over from an earlier rep (a classifier flicker, or a start too
 * short to validate) is skipped by the guard: it must come after
 * the previous rep ended. Entries with no rep after them are simply
 * never shown. Pure function over plain data — no DOM, no video. */
function attachSetFrames(reps, setFrames){
  if(!reps || !setFrames || !setFrames.length) return;
  var pool = setFrames.slice().sort(function(a, b){ return a.t - b.t; });
  var prevEnd = null;
  reps.forEach(function(rep){
    if(!rep) return;
    if(rep.activity === 'block-start' && typeof rep.startT === 'number'){
      var best = null, bestIdx = -1;
      for(var i = 0; i < pool.length; i++){
        var e = pool[i];
        if(!e || typeof e.t !== 'number') continue;
        if(e.t > rep.startT) continue;
        if(prevEnd !== null && e.t <= prevEnd) continue;
        if(best === null || e.t > best.t){ best = e; bestIdx = i; }
      }
      if(best){ rep.setFrame = best; pool[bestIdx] = null; }
    }
    if(typeof rep.endT === 'number') prevEnd = rep.endT;
  });
}
/* v3.24.0: the Worst frame names its fault. The frame already knew
 * which check tripped on it (scoreFrame returns it, and the clip
 * markers already show it) — but the deep report and AI Photo
 * captions only said the activity and score, so Giel saw a bad frame
 * without knowing what was wrong in it. The label resolves the same
 * way the fault list does; when no fault tripped on that frame there
 * is no label — a low score with no named fault is never dressed up
 * as one. */
function worstFaultLabel(worst){
  var check = worst && worst.tripped;
  if(!check) return null;
  var kb = findFault(check) || LOCAL_FAULT[check] || null;
  if(kb) return kb.fault;
  return CHECK_LABEL[check] || check;
}
function worstCaption(worst){
  if(!worst) return '';
  var cap = (ACTIVITY_LABEL[worst.activity] || worst.activity) + ' · ~' + pct(worst.score) + '%';
  var fault = worstFaultLabel(worst);
  if(fault) cap += ' · ' + fault;
  return cap;
}
/* v3.14.0: held-worst pick for the clip markers (same rule, applied
 * after the fact to stored frames). A frame only counts if a
 * neighbouring usable frame of the same activity scored within 15
 * points of it either way — a real held fault keeps its neighbours
 * nearly as low, while a lone dip sits ~50 points from both of its
 * neighbours and a good frame next to a dip is not a dip itself.
 * Returns null when no frame is held. The caller only shows a
 * 'Needs work' marker when this worst is actually worse than the
 * best frame; otherwise there is no demonstrated fault to fix. */
function heldWorstFrame(frames){
  var usable = [];
  (frames || []).forEach(function(fr){
    if(fr && fr.f && fr.score > 0) usable.push(fr);
  });
  var worst = null;
  for(var i = 0; i < usable.length; i++){
    var fr = usable[i], held = false;
    if(i > 0 && usable[i - 1].activity === fr.activity && Math.abs(usable[i - 1].score - fr.score) <= 15) held = true;
    if(i + 1 < usable.length && usable[i + 1].activity === fr.activity && Math.abs(usable[i + 1].score - fr.score) <= 15) held = true;
    if(held && (!worst || fr.score < worst.score)) worst = fr;
  }
  return worst;
}
/* v3.15.0: held-best pick for the clip markers — the same neighbour
 * rule as heldWorstFrame, mirrored. A frame only counts if a
 * neighbouring usable frame of the same activity scored within 15
 * points of it either way — a real held shape keeps its neighbours
 * nearly as high, while a lone spike sits ~25 points from both of its
 * neighbours and a mediocre frame next to a spike is not a spike
 * itself. Returns null when no frame is held; the caller falls back
 * to the plain maximum so the 'Looks good here' marker still exists
 * on clips with no held run at all. */
function heldBestFrame(frames){
  var usable = [];
  (frames || []).forEach(function(fr){
    if(fr && fr.f && fr.score > 0) usable.push(fr);
  });
  var best = null;
  for(var i = 0; i < usable.length; i++){
    var fr = usable[i], held = false;
    if(i > 0 && usable[i - 1].activity === fr.activity && Math.abs(usable[i - 1].score - fr.score) <= 15) held = true;
    if(i + 1 < usable.length && usable[i + 1].activity === fr.activity && Math.abs(usable[i + 1].score - fr.score) <= 15) held = true;
    if(held && (!best || fr.score > best.score)) best = fr;
  }
  return best;
}
/* v3.26.0: the replay auto-slow's worst moment — the same held worst
 * the clip markers flag, not the raw minimum score. The old code took
 * the single lowest-scoring frame, so one pose misread (a lone ~20%
 * frame between ~75% frames) became "the moment that scored lowest"
 * and the clip slowed to 0.25x there — while the report and the
 * markers, both held-guarded since v3.14.0, showed no fault at all.
 * Now the moment comes from heldWorstFrame, and only when it is
 * actually worse than the held best (the markers' rule): a clip whose
 * lowest held frame ties its best has no demonstrated worst moment,
 * so replay doesn't slow at an ordinary frame and claim it is one.
 * Returns { sec, score } in clip seconds, or null. */
function worstReplayMoment(frames, startT){
  var worst = heldWorstFrame(frames);
  if(!worst) return null;
  var best = heldBestFrame(frames);
  if(!best){
    var usable = (frames || []).filter(function(fr){ return fr && fr.f && fr.score > 0; });
    usable.forEach(function(fr){ if(!best || fr.score > best.score) best = fr; });
  }
  if(best && worst.score >= best.score) return null;
  return { sec: Math.max(0, (worst.t - startT) / 1000), score: worst.score };
}

/* Full pose dict: all 33 landmarks the camera can see (not just the
 * 17 the coaching math uses) — the live rig draws every body part. */
function fullPoseDict(lm){
  var out = {};
  if(!lm) return out;
  for(var i = 0; i < 33; i++){
    var pt = lm[i];
    if(pt) out[i] = { x: pt.x, y: pt.y, v: pt.visibility === undefined ? 1 : pt.visibility };
  }
  return out;
}

/* Live skeleton rig: the smooth rig engine (js/rig.js) interpolates and
 * draws on requestAnimationFrame — this function only hands it the
 * latest landmarks, so drawing never waits on inference. Drawn on top
 * of the camera preview. Problem joint red/yellow, good joints green,
 * hands in cyan/amber with every finger joint. */
function drawLiveSkeleton(rawLm){
  var canvas = $('aiSkelOverlay');
  if(!canvas) return;
  /* Scanned clip playing, by any path: use the pose stored for this video time, never a late one. */
  var pv = $('aiVideo');
  if(pv && AI.detectedClip && AI.detectedClip === pv.src && !pv.paused && !AI.frameScan && (AI.detectedFrames || []).length){
    rawLm = poseAt(AI.detectedFrames, pv.currentTime);
    if(!rawLm){ clearLiveSkeleton(); renderJointLabels([]); }
  }
  var tag = $('aiSkelTag');
  if(tag) tag.hidden = !rawLm; /* claim lines only when a pose is drawn */
  if(window.TrackRig){
    window.TrackRig.setTarget(canvas, rawLm ? fullPoseDict(rawLm) : null,
      AI.gesture.lastHands || null, skelFaultJoints(AI.lastTripped || ''));
    /* v3.68.0: every fresh pose result refreshes the lock line, so
     * the HUD says plainly whether the skeleton is on the athlete. */
    updateLockState();
    return;
  }
  // Fallback (rig engine missing): direct draw as before.
  var v = $('aiVideo');
  if(!v) return;
  var w = v.clientWidth || 320, h = v.clientHeight || 240;
  if(canvas.width !== w) canvas.width = w;
  if(canvas.height !== h) canvas.height = h;
  var ctx = canvas.getContext('2d');
  if(!ctx) return;
  if(!rawLm){ ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
  /* v3.33.0: the fallback used to draw only the bones on a
   * transparent canvas, trusting the <video> behind it to show the
   * person — the same trust that left Giel's live view black. Pass
   * the video as the background so the frame is painted under the
   * rig here too; not ready yet means bones only, as before. */
  drawSkeleton(canvas, simplifyLm(rawLm), skelFaultJoints(AI.lastTripped || ''), v.readyState >= 2 ? v : null);
}
/* Same rig on the Camera 2 preview (two-camera mode): the skeleton is
 * drawn ON the person in the Camera 2 video. */
function drawLiveSkeleton2(rawLm){
  var canvas = $('aiSkelOverlay2');
  if(!canvas) return;
  if(window.TrackRig){
    window.TrackRig.setTarget(canvas, rawLm ? fullPoseDict(rawLm) : null,
      null, skelFaultJoints(AI.lastTripped || ''));
    return;
  }
  var v = $('aiVideo2');
  if(!v) return;
  var w = v.clientWidth || 320, h = v.clientHeight || 240;
  if(canvas.width !== w) canvas.width = w;
  if(canvas.height !== h) canvas.height = h;
  var ctx = canvas.getContext('2d');
  if(!ctx) return;
  if(!rawLm){ ctx.clearRect(0, 0, canvas.width, canvas.height); return; }
  /* v3.33.0: same as drawLiveSkeleton's fallback — the video frame
   * goes under the rig, never just the bones on a transparent
   * canvas. */
  drawSkeleton(canvas, simplifyLm(rawLm), skelFaultJoints(AI.lastTripped || ''), v.readyState >= 2 ? v : null);
}
function clearLiveSkeleton(){
  if(window.TrackRig){
    window.TrackRig.clearTarget($('aiSkelOverlay'));
    window.TrackRig.clearTarget($('aiSkelOverlay2'));
    updateLockState(); /* v3.68.0: the lock line follows the camera */
    return;
  }
  ['aiSkelOverlay', 'aiSkelOverlay2'].forEach(function(id){
    var canvas = $(id);
    if(!canvas) return;
    var ctx = canvas.getContext('2d');
    if(ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  });
}

/* ================= Runway: Your form vs Pro form =================
 * 3D-style side-by-side comparison (like the 3D speed-comparison videos,
 * but comparing FORM, not speed). Two cartoon runners on the same track:
 * LEFT = YOU, joint angles / posture from the AI's measured angles in the
 * just-finished run; RIGHT = PRO, ideal angles from the knowledge base.
 * The fix shown is the analysis's actual top fix. Cartoon runners built
 * from measured angles — never real video, never motion capture, never
 * a 3D scan. If Three.js fails to load, the 2D canvas version below
 * draws instead, so the feature never breaks.
 *
 * View toggle: "AI picks" (default) / "You vs Pro" / "Just me". AI picks
 * is a plain rule on the detected top fix, stated in the UI — no fake
 * intelligence: posture/angle fixes show side-by-side (the difference is
 * the lesson); foot-recovery (and a clean run) shows Just me, bigger. */
var RUNWAY_IDEAL = {
  overstride: 'foot lands under the hips', earlyRise: 'stays low, rises bit by bit',
  armCross: 'hands on two straight lines, one on each side', elbowShape: 'elbows near 90°, hands from hip to chin, shoulders loose',
  tallPosture: 'tall through the hips, head still', footRecovery: 'heel pulled up tight under the back of the leg',
  thighSep: 'thighs open wide — one knee forward, one leg pushing back',
  squatDepth: 'deep, tall squat', hingeBack: 'flat back, hips back', squatKnee: 'knees stay over the toes',
  armSplit: 'hands pull apart fast at clearance'
};
/* v3.50.0: the pro side is now sourced, not guessed. Lean 3° is the
 * middle of the senior top-speed band (0–5°, Frontiers 2019 study
 * via SprintVision, sprinters at 9.9 m/s); thigh 100 is the middle
 * of the sprint good band (70–125°) and reads as a typical pro
 * shape, not a measured pro; shin 0.05 sits inside the good band
 * (0.12 or less), near the elite shin angle (about 5° past
 * vertical). The callout shows the measured number against the pro
 * range, and a metric the run could not measure is left out instead
 * of guessed. */
var PRO_BANDS = { lean: { min: 0, max: 5, label: '0–5°' }, thigh: { min: 70, max: 125, label: '70–125°' }, shin: { max: 0.12, label: 'under 0.12' } };
var runway = { playing: false, phase: 0, raf: 0, lastT: 0, view: 'auto', hasRun: false,
  your: { lean: 14, thigh: 80, shin: 0.18 }, pro: { lean: 3, thigh: 100, shin: 0.05 }, fix: null,
  measured: { lean: null, thigh: null, shin: null }, photoSet: false };
/* Top fixes where watching YOUR OWN leg cycle alone reads clearest. Every
 * other top fix is a shape/angle comparison — side-by-side wins. */
var RUNWAY_SOLO_CHECKS = ['footRecovery'];
function runwayPickedView(){
  if(runway.view === 'side') return 'side';
  if(runway.view === 'solo') return 'solo';
  // AI picks: plain rule on the detected top fix. No fix (clean run) or a
  // foot-recovery fix -> your form alone, bigger. Everything else -> side.
  if(!runway.fix) return 'solo';
  if(RUNWAY_SOLO_CHECKS.indexOf(runway.fix.check) !== -1) return 'solo';
  return 'side';
}
function runwayPickReason(){
  if(!runway.hasRun || runway.view !== 'auto') return '';
  if(runway.fix){
    if(RUNWAY_SOLO_CHECKS.indexOf(runway.fix.check) !== -1)
      return 'AI picked Just me by a plain rule: your top fix was \u201c' + runway.fix.fault + '\u201d — watching your own leg cycle alone, bigger, shows that one clearest.';
    return 'AI picked You vs Pro by a plain rule: your top fix was \u201c' + runway.fix.fault + '\u201d — seeing your form next to the pro makes the difference clearest.';
  }
  return 'AI picked Just me by a plain rule: no top fix stood out, so your form shows alone, bigger.';
}
function applyRunwayView(){
  document.querySelectorAll('[data-runway-view]').forEach(function(btn){
    btn.setAttribute('aria-pressed', btn.dataset.runwayView === runway.view ? 'true' : 'false');
  });
  var reason = $('runwayPickReason');
  if(reason) reason.textContent = runwayPickReason();
  var fixEl = $('runway3dFix');
  var picked = runwayPickedView();
  if(fixEl){
    if(runway.fix){
      fixEl.hidden = false;
      fixEl.textContent = 'Fix this: ' + runway.fix.fault;
      fixEl.style.left = picked === 'solo' ? '50%' : '25%';
    } else fixEl.hidden = true;
  }
  var youLabel = $('runway3dLabelYou'), proLabel = $('runway3dLabelPro');
  if(youLabel) youLabel.style.left = picked === 'solo' ? '50%' : '25%';
  if(proLabel) proLabel.style.display = picked === 'solo' ? 'none' : '';
  if(runway3d.active){ try{ runway3dDraw(); }catch(e){ runway3dFailover(); } }
  else{ try{ runwayDraw(); }catch(e){} }
}
function runwayMedians(){
  var frames = AI.deep.frames1 || [];
  function med(key){
    var vals = frames.map(function(fr){ return fr.f && typeof fr.f[key] === 'number' ? fr.f[key] : null; })
      .filter(function(v){ return v !== null; });
    return vals.length ? median(vals) : null;
  }
  return { lean: med('lean'), thigh: med('thighSep'), shin: med('shinReach') };
}
/* v3.50.0: measured-vs-band line for the runway callout. Only
 * metrics actually measured (non-null in runway.measured) are shown;
 * a metric the run or photo could not measure is left out, never
 * guessed. The foot-strike number is in torso units, so it is shown
 * as a plain under/ahead call, not a decimal. */
function runwayBandText(){
  var m = runway.measured || {};
  var parts = [];
  if(typeof m.lean === 'number') parts.push('Your trunk lean: ' + Math.round(m.lean) + '°. Pro range: ' + PRO_BANDS.lean.label + '.');
  if(typeof m.thigh === 'number') parts.push('Your thigh split: ' + Math.round(m.thigh) + '°. Pro range: ' + PRO_BANDS.thigh.label + '.');
  if(typeof m.shin === 'number') parts.push(m.shin > PRO_BANDS.shin.max
    ? 'Your foot lands ahead of your hips. Pros land under the hips.'
    : 'Your foot lands under your hips, like the pros.');
  return parts.join(' ');
}
/* v3.50.0: the runway's "your" side from an actual photo, through
 * the same extractAI features the analyzer scores — only measured
 * values land. A photo sets photoSet, so the next renderRunway does
 * not overwrite it with stale live-session medians; startAI clears
 * the flag when a new live session begins. */
function setRunwayFromPhoto(f){
  if(!f || (f.missing && f.missing.length)) return false;
  runway.measured = { lean: null, thigh: null, shin: null };
  if(typeof f.lean === 'number' && isFinite(f.lean)){
    runway.your.lean = Math.max(0, Math.min(60, f.lean)); runway.measured.lean = f.lean;
  }
  if(typeof f.thighSep === 'number' && isFinite(f.thighSep)){
    runway.your.thigh = Math.max(20, Math.min(140, f.thighSep)); runway.measured.thigh = f.thighSep;
  }
  if(typeof f.shinReach === 'number' && isFinite(f.shinReach)){
    runway.your.shin = Math.max(0, Math.min(0.5, f.shinReach)); runway.measured.shin = f.shinReach;
  }
  runway.photoSet = true;
  return true;
}
/* v3.50.0: "Watch the run" — the pro side is a real, verified video
 * of a real pro in the matching event, checked by opening the watch
 * page on Dec 7, 2026 (never an invented ID or URL). Sprint: Jordan
 * Anthony, two-time NCAA champion, 100m best 9.75 — "Jordan Anthony
 * Sprint Workout | Future U.S. Champ!?" Hurdles: Grant Holloway,
 * Olympic champion, 12.81 in the 110m hurdles semi-final at the 2021
 * US Olympic Trials — "12.81! Grant Holloway nearly breaks 100m
 * hurdles world record in trials semi | NBC Sports". The picker
 * defaults to Sprint; the athlete picks Hurdles when the photo is a
 * hurdle photo. */
var PRO_VIDEOS = {
  sprint: { id: 'iP4d4coKffs', title: 'Jordan Anthony Sprint Workout | Future U.S. Champ!?',
    note: 'Two-time NCAA champion Jordan Anthony (100m best 9.75) — sprint endurance workout. Watch how tall and relaxed he stays at top speed.' },
  hurdles: { id: 'RMldLl1bWGA', title: '12.81! Grant Holloway nearly breaks the 110m hurdles world record | NBC Sports',
    note: 'Olympic champion Grant Holloway, 12.81 in the 110m hurdles semi-final at the 2021 US Olympic Trials. Watch the lead leg snap down fast and the hips stay level.' }
};
var runwayProEvent = 'sprint';
function renderRunwayPro(){
  var v = PRO_VIDEOS[runwayProEvent] || PRO_VIDEOS.sprint;
  var box = $('runwayProVideo'); if(!box) return;
  box.innerHTML = '<div class="workout-video"><iframe src="https://www.youtube.com/embed/' + v.id + '" title="' + escHtml(v.title) + '" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>' +
    '<p class="ai-note">' + escHtml(v.note) + '</p>' +
    '<p class="workout-video-link"><a href="https://www.youtube.com/watch?v=' + v.id + '" target="_blank" rel="noopener">Watch on YouTube: ' + escHtml(v.title) + '</a></p>';
  document.querySelectorAll('[data-pro-event]').forEach(function(b){ b.setAttribute('aria-pressed', b.dataset.proEvent === runwayProEvent ? 'true' : 'false'); });
}
function setRunwayProEvent(ev){ runwayProEvent = ev === 'hurdles' ? 'hurdles' : 'sprint'; renderRunwayPro(); }
/* v3.50.0: drill panel wiring — mode buttons, spacing presets and
 * inputs, camera side, effort. The panel lives in the AI intro; the
 * mode buttons also exist as [data-drill-mode] for the harness. */
function paintDrillInputs(){
  document.querySelectorAll('[data-drill-side]').forEach(function(b){ b.setAttribute('aria-pressed', b.dataset.drillSide === AI.drill.side ? 'true' : 'false'); });
  document.querySelectorAll('[data-drill-effort]').forEach(function(b){ b.setAttribute('aria-pressed', String(AI.drill.effort) === b.dataset.drillEffort ? 'true' : 'false'); });
}
function bindDrillPanel(){
  document.querySelectorAll('[data-drill-mode]').forEach(function(btn){
    btn.addEventListener('click', function(){ setDrillMode(btn.dataset.drillMode === 'off' ? null : btn.dataset.drillMode); paintDrillInputs(); });
  });
  document.querySelectorAll('[data-drill-spacing]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var v = parseFloat(btn.dataset.drillSpacing);
      if(isFinite(v)){ setDrillInputs({ spacingM: v }); var inp = $('drillSpacing'); if(inp) inp.value = v; }
    });
  });
  var sp = $('drillSpacing'); if(sp) sp.addEventListener('change', function(){ var v = parseFloat(sp.value); if(isFinite(v) && v > 0) setDrillInputs({ spacingM: v }); });
  var ct = $('drillCount'); if(ct) ct.addEventListener('change', function(){ var v = parseInt(ct.value, 10); if(isFinite(v)) setDrillInputs({ count: v }); });
  var ht = $('drillHeight'); if(ht) ht.addEventListener('change', function(){
    var v = parseFloat(ht.value);
    if(isFinite(v) && v > 0){ setDrillInputs({ heightCm: v }); var w = $('drillHeightWarn'); if(w) w.hidden = v <= 20; }
  });
  var ah = $('drillAthleteHeight'); if(ah) ah.addEventListener('change', function(){ var v = parseFloat(ah.value); if(isFinite(v) && v > 0) setDrillInputs({ athleteHeightCm: v }); });
  document.querySelectorAll('[data-drill-side]').forEach(function(btn){
    btn.addEventListener('click', function(){ setDrillInputs({ side: btn.dataset.drillSide }); paintDrillInputs(); });
  });
  document.querySelectorAll('[data-drill-effort]').forEach(function(btn){
    btn.addEventListener('click', function(){ var v = parseInt(btn.dataset.drillEffort, 10); if(isFinite(v)) setDrillInputs({ effort: v }); paintDrillInputs(); });
  });
  setDrillMode(null);
  paintDrillInputs();
}
function renderRunway(){
  var canvas = $('runwayCanvas'), ph = $('runwayPlaceholder'), call = $('runwayCallout');
  /* v3.50.0: a photo sets runway.your directly (setRunwayFromPhoto)
   * — the live medians must not overwrite it with a stale earlier
   * session. */
  if(!runway.photoSet){
    var m = runwayMedians();
    runway.measured = { lean: m.lean, thigh: m.thigh, shin: m.shin };
    if(m.lean !== null) runway.your.lean = Math.max(0, Math.min(60, m.lean));
    if(m.thigh !== null) runway.your.thigh = Math.max(20, Math.min(140, m.thigh));
    if(m.shin !== null) runway.your.shin = Math.max(0, Math.min(0.5, m.shin));
  }
  var rep = AI.deepReport;
  if(!runway.photoSet) runway.fix = rep && rep.faultList && rep.faultList[0] ? rep.faultList[0] : null;
  runway.hasRun = true;
  if(ph) ph.hidden = true;
  if(call){
    if(runway.fix){
      var ideal = RUNWAY_IDEAL[runway.fix.check] || 'clean, tall, relaxed shape';
      call.textContent = 'Your form: ' + runway.fix.fault + ' — ' + runway.fix.cue + '. Pro form: ' + ideal + '.';
    } else {
      call.textContent = 'Your form looked clean this run — the pro shows the same tall, relaxed shape.';
    }
    var bands = runwayBandText();
    if(bands) call.textContent += ' ' + bands;
  }
  applyRunwayView();
  // 2D canvas shows right away (fallback); if Three.js loads, the 3D
  // version takes over. Either way the box never sits blank.
  if(!runway3d.active && canvas) canvas.hidden = false;
  ensureRunway3D();
  runwayStart();
}
function drawRunner(ctx, cx, groundY, p, phase, color, scale){
  scale = scale || 1;
  var leanRad = p.lean * Math.PI / 180;
  var hipX = cx, hipY = groundY - 78 * scale;
  var shX = hipX + Math.sin(leanRad) * 52 * scale, shY = hipY - 52 * Math.cos(leanRad) * scale;
  var headX = shX + Math.sin(leanRad) * 18 * scale, headY = shY - 18 * Math.cos(leanRad) * scale - 8 * scale;
  ctx.strokeStyle = color; ctx.lineWidth = 6 * scale; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(shX, shY); ctx.stroke();
  ctx.beginPath(); ctx.arc(headX, headY, 13 * scale, 0, Math.PI * 2); ctx.stroke();
  var swing = (p.thigh / 100) * 0.9;
  for(var s = 0; s < 2; s++){
    var ph = phase + s * Math.PI;
    var thighAng = Math.sin(ph) * swing;
    var kx = hipX + Math.sin(thighAng) * 42 * scale, ky = hipY + Math.cos(thighAng) * 42 * scale;
    var footSwing = Math.sin(ph - 0.6) * swing;
    var fx = kx + Math.sin(footSwing) * 40 * scale + p.shin * 120 * scale, fy = groundY - Math.max(0, Math.cos(ph) * 10 * scale);
    ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    var armPh = ph + Math.PI;
    var ex = shX + Math.sin(Math.sin(armPh) * 0.7) * 30 * scale, ey = shY + 30 * scale;
    var hx = ex + Math.sin(Math.sin(armPh - 0.6) * 0.7) * 26 * scale, hy = ey + 26 * scale;
    ctx.beginPath(); ctx.moveTo(shX, shY); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
  }
}
/* 2D fallback: same comparison as the 3D version, drawn on the canvas.
 * Used only when Three.js fails to load — the honesty label says so. */
function runwayDraw2D(){
  var canvas = $('runwayCanvas');
  if(!canvas) return;
  var ctx = canvas.getContext('2d');
  if(!ctx) return;
  var W = canvas.width || 640, H = canvas.height || 280;
  var solo = runwayPickedView() === 'solo';
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0e2a1a'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#b3552f'; ctx.fillRect(0, H - 52, W, 52);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
  var dashOff = (runway.phase * 60) % 48;
  ctx.beginPath();
  for(var x = -48 + dashOff; x < W; x += 48){ ctx.moveTo(x, H - 26); ctx.lineTo(x + 24, H - 26); }
  ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px Barlow, sans-serif'; ctx.textAlign = 'center';
  if(solo){
    ctx.fillText('Your form', W / 2, 24);
    ctx.fillStyle = '#ffd23d'; ctx.font = '12px Barlow, sans-serif';
    ctx.fillText('from your measured angles', W / 2, 42);
    drawRunner(ctx, W / 2, H - 52, runway.your, runway.phase, '#ffd23d', 1.5);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(W / 2, 8); ctx.lineTo(W / 2, H - 56); ctx.stroke();
    ctx.fillText('Your form', W / 4, 24);
    ctx.fillText('Pro form', (3 * W) / 4, 24);
    ctx.fillStyle = '#ffd23d'; ctx.font = '12px Barlow, sans-serif';
    ctx.fillText('from your measured angles', W / 4, 42);
    ctx.fillText('ideal angles', (3 * W) / 4, 42);
    drawRunner(ctx, W / 4, H - 52, runway.your, runway.phase, '#ffd23d');
    drawRunner(ctx, (3 * W) / 4, H - 52, runway.pro, runway.phase, '#3ddc97');
  }
  if(runway.fix){
    ctx.fillStyle = '#ff5c5c'; ctx.font = 'bold 13px Barlow, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Fix this: ' + runway.fix.fault, solo ? W / 2 : W / 4, H - 210);
  }
}
function runwayDraw(){
  if(runway3d.active) runway3dDraw();
  else runwayDraw2D();
}
function runwayTick(ts){
  if(!runway.playing) return;
  /* v2.8.1: schedule the next frame FIRST and guard the draw — one bad
   * frame (WebGL context loss on iOS, a partial 3D object) used to throw
   * before the next raf was queued, freezing the runway forever. */
  if(typeof requestAnimationFrame === 'function') runway.raf = requestAnimationFrame(runwayTick);
  var now = ts || 0;
  var dt = runway.lastT ? Math.min(50, now - runway.lastT) : 16;
  runway.lastT = now;
  runway.phase += dt * 0.006;
  /* v4.9.2 perf: no canvas work for a hidden tab / offscreen demo. */
  if(typeof document !== 'undefined' && document.hidden) return;
  var rc = $('runwayCanvas');
  if(rc && typeof rc.offsetParent !== 'undefined' && rc.offsetParent === null) return;
  try{ runwayDraw(); }catch(e){ /* a bad frame never kills the run */ }
}
function runwayStart(){
  /* v2.9.0: reduced-motion — hold one still frame instead of looping
   * the demo. Play/Replay still draw the current phase, they just
   * don't animate. */
  if(prefersReducedMotion()){
    runway.playing = false;
    if(runway.raf && typeof cancelAnimationFrame === 'function'){ try{ cancelAnimationFrame(runway.raf); }catch(e){} runway.raf = 0; }
    try{ runwayDraw(); }catch(e){}
    return;
  }
  /* v2.8.1: idempotent + self-healing — tapping Play always revives the
   * loop, even if a previous raf chain died while playing stayed true. */
  runway.playing = true; runway.lastT = 0;
  if(runway.raf && typeof cancelAnimationFrame === 'function'){ try{ cancelAnimationFrame(runway.raf); }catch(e){} }
  runway.raf = 0;
  if(typeof requestAnimationFrame === 'function') runway.raf = requestAnimationFrame(runwayTick);
  else{ try{ runwayDraw(); }catch(e){} }
}
function runwayPause(){
  runway.playing = false;
  if(typeof cancelAnimationFrame === 'function' && runway.raf) cancelAnimationFrame(runway.raf);
}
function runwayReplay(){
  runway.phase = 0;
  try{ runwayDraw(); }catch(e){}
  runwayStart();
}

/* ================= Runway 3D: cartoon runners (Three.js via CDN) =================
 * Simple articulated low-poly figures — capsules/boxes for torso and
 * limbs, animated run cycle. YOU leans/swings/lands by the measured
 * angles; PRO uses ideal angles. Same track, same pace. If Three.js
 * fails to load, the 2D canvas version above keeps working. */
var runway3d = { loading: false, failed: false, active: false,
  renderer: null, scene: null, camera: null, you: null, pro: null,
  dashes: [], divider: null, wrap: null, lastW: 0, lastH: 0 };
function setRunwayHonesty(){
  var el = $('runwayHonesty');
  if(!el) return;
  el.textContent = runway3d.active
    ? '3D animated demo — cartoon runners built from your measured angles, not your real video, not motion capture.'
    : 'Animated demo from your measured angles — 2D drawing, not your real video, not motion capture.';
}
function loadThree(){
  return new Promise(function(resolve, reject){
    if(window.THREE){ resolve(); return; }
    var urls = [
      'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js',
      'https://unpkg.com/three@0.160.0/build/three.min.js'
    ];
    (function next(i){
      if(i >= urls.length){ reject(new Error('Three.js CDN unreachable')); return; }
      var sc = document.createElement('script');
      sc.src = urls[i]; sc.async = true;
      sc.onload = function(){ resolve(); };
      sc.onerror = function(){ next(i + 1); };
      document.head.appendChild(sc);
    })(0);
  });
}
function runway3dLimb(radius, len, color){
  var g = new THREE.Group();
  var mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.85, radius, len, 10),
    new THREE.MeshLambertMaterial({ color: color })
  );
  mesh.position.y = -len / 2;
  g.add(mesh);
  return g;
}
function buildRunner(color){
  var mat = new THREE.MeshLambertMaterial({ color: color });
  var dark = new THREE.MeshLambertMaterial({ color: 0x1c1c1c });
  var root = new THREE.Group();
  var hip = new THREE.Group();
  hip.position.y = 1.12;
  root.add(hip);
  var pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), mat);
  hip.add(pelvis);
  // Torso leans with the measured trunk angle; legs do not lean with it.
  var torso = new THREE.Group();
  hip.add(torso);
  var chest = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.7, 12), mat);
  chest.position.y = 0.38;
  torso.add(chest);
  var head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), mat);
  head.position.y = 0.9;
  torso.add(head);
  function arm(side){
    var shoulder = new THREE.Group();
    shoulder.position.set(0, 0.62, 0.22 * side);
    torso.add(shoulder);
    var upper = runway3dLimb(0.055, 0.4, color);
    shoulder.add(upper);
    var elbow = new THREE.Group();
    elbow.position.y = -0.4;
    shoulder.add(elbow);
    var fore = runway3dLimb(0.05, 0.38, color);
    elbow.add(fore);
    var hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), dark);
    hand.position.y = -0.4;
    elbow.add(hand);
    return { shoulder: shoulder, elbow: elbow };
  }
  function leg(side){
    var thigh = new THREE.Group();
    thigh.position.set(0, 0, 0.12 * side);
    hip.add(thigh);
    var upper = runway3dLimb(0.075, 0.55, color);
    thigh.add(upper);
    var knee = new THREE.Group();
    knee.position.y = -0.55;
    thigh.add(knee);
    var shin = runway3dLimb(0.06, 0.55, color);
    knee.add(shin);
    var foot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.1), dark);
    foot.position.set(0.06, -0.56, 0);
    knee.add(foot);
    return { thigh: thigh, knee: knee, foot: foot };
  }
  var armL = arm(1), armR = arm(-1);
  var legL = leg(1), legR = leg(-1);
  return { root: root, torso: torso,
    armL: armL.shoulder, foreL: armL.elbow, armR: armR.shoulder, foreR: armR.elbow,
    thighL: legL.thigh, shinL: legL.knee, footL: legL.foot,
    thighR: legR.thigh, shinR: legR.knee, footR: legR.foot };
}
function poseRunner(r, p, phase){
  if(!r) return;
  r.torso.rotation.z = -(p.lean * Math.PI / 180); // lean forward, toward +X
  var swing = (p.thigh / 100) * 0.9; // thigh separation -> leg swing size
  r.thighL.rotation.z = Math.sin(phase) * swing;
  r.thighR.rotation.z = Math.sin(phase + Math.PI) * swing;
  r.shinL.rotation.z = -Math.max(0, Math.sin(phase - 0.6)) * 1.7; // heel recovery
  r.shinR.rotation.z = -Math.max(0, Math.sin(phase + Math.PI - 0.6)) * 1.7;
  r.armL.rotation.z = Math.sin(phase + Math.PI) * 0.65; // arms oppose the legs
  r.armR.rotation.z = Math.sin(phase) * 0.65;
  r.foreL.rotation.z = -0.9 - Math.max(0, Math.sin(phase + Math.PI)) * 0.3;
  r.foreR.rotation.z = -0.9 - Math.max(0, Math.sin(phase)) * 0.3;
  // Foot-strike reach: a bigger measured shin reach lands the foot farther ahead.
  r.footL.position.x = 0.06 + p.shin * 0.9;
  r.footR.position.x = 0.06 + p.shin * 0.9;
  r.root.position.y = Math.abs(Math.sin(phase)) * 0.06; // run-cycle bob
}
function initRunway3D(){
  if(runway3d.renderer || !window.THREE) return false;
  var wrap = $('runway3dWrap');
  if(!wrap) return false;
  try{
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0e2a1a);
    var camera = new THREE.PerspectiveCamera(45, 16 / 7, 0.1, 100);
    camera.position.set(0, 1.6, 7.2);
    camera.lookAt(0, 1.0, 0);
    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    var sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(2, 6, 4);
    scene.add(sun);
    var ground = new THREE.Mesh(new THREE.BoxGeometry(34, 0.2, 6),
      new THREE.MeshLambertMaterial({ color: 0xb3552f }));
    ground.position.y = -0.1;
    scene.add(ground);
    var dashMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    for(var i = 0; i < 14; i++){
      var dash = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.02, 0.08), dashMat);
      dash.position.set(-9 + i * 1.4, 0.01, 0);
      scene.add(dash);
      runway3d.dashes.push(dash);
    }
    var divider = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.6, 0.03), dashMat);
    divider.position.set(0, 1.3, 0);
    scene.add(divider);
    runway3d.divider = divider;
    var you = buildRunner(0xffd23d);
    var pro = buildRunner(0x3ddc97);
    /* v2.8.1: validate the runners before going live — a partial build
     * used to pass init and then throw every frame. */
    if(!you || !pro || !you.root || !pro.root) return false;
    scene.add(you.root);
    scene.add(pro.root);
    runway3d.you = you;
    runway3d.pro = pro;
    var renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    /* v2.8.1: iOS loves to kill WebGL contexts (tab switch, memory
     * pressure). Fail over to 2D instead of freezing on a dead canvas. */
    renderer.domElement.addEventListener('webglcontextlost', function(e){
      try{ e.preventDefault(); }catch(e2){}
      runway3dFailover();
    }, false);
    wrap.appendChild(renderer.domElement);
    runway3d.renderer = renderer;
    runway3d.scene = scene;
    runway3d.camera = camera;
    runway3d.wrap = wrap;
    return true;
  }catch(e){
    return false;
  }
}
function runway3dDraw(){
  if(!runway3d.renderer || !runway3d.scene) return;
  /* v2.8.1: validate the runner objects — a partial init used to throw
   * here every frame, which (before the tick guard) froze the runway. */
  var you0 = runway3d.you, pro0 = runway3d.pro;
  if(!you0 || !pro0 || !you0.root || !pro0.root){ runway3dFailover(); return; }
  var wrap = runway3d.wrap;
  var w = (wrap && wrap.clientWidth) || 640, h = (wrap && wrap.clientHeight) || 280;
  if(w !== runway3d.lastW || h !== runway3d.lastH){
    runway3d.lastW = w; runway3d.lastH = h;
    runway3d.renderer.setSize(w, h, false);
    runway3d.camera.aspect = w / Math.max(1, h);
    runway3d.camera.updateProjectionMatrix();
  }
  var solo = runwayPickedView() === 'solo';
  var you = runway3d.you, pro = runway3d.pro;
  you.root.position.x = solo ? 0 : -1.7;
  you.root.scale.setScalar(solo ? 1.25 : 1);
  pro.root.visible = !solo;
  pro.root.position.x = 1.7;
  if(runway3d.divider) runway3d.divider.visible = !solo;
  runway3d.camera.position.set(0, 1.6, solo ? 6.0 : 7.2);
  runway3d.camera.lookAt(0, 1.0, 0);
  poseRunner(you, runway.your, runway.phase);
  poseRunner(pro, runway.pro, runway.phase);
  for(var i = 0; i < runway3d.dashes.length; i++){
    var d = runway3d.dashes[i];
    d.position.x -= 0.055;
    if(d.position.x < -9.5) d.position.x += 14 * 1.4;
  }
  runway3d.renderer.render(runway3d.scene, runway3d.camera);
}
/* v2.8.1: clean 2D failover — when 3D breaks mid-run (WebGL context loss
 * on iOS is the classic), drop back to the 2D canvas instead of freezing. */
function runway3dFailover(){
  runway3d.active = false; runway3d.failed = true;
  try{
    var canvas = $('runwayCanvas'); if(canvas) canvas.hidden = false;
    var wrap = $('runway3dWrap'); if(wrap) wrap.hidden = true;
  }catch(e){}
  setRunwayHonesty();
}
function ensureRunway3D(){
  if(runway3d.active || runway3d.failed) return;
  if(window.THREE){
    if(initRunway3D()){
      runway3d.active = true;
      var canvas = $('runwayCanvas'); if(canvas) canvas.hidden = true;
      var wrap = $('runway3dWrap'); if(wrap) wrap.hidden = false;
      setRunwayHonesty();
      applyRunwayView();
    } else {
      runway3d.failed = true;
      setRunwayHonesty();
    }
    return;
  }
  if(runway3d.loading) return;
  runway3d.loading = true;
  loadThree().then(function(){
    runway3d.loading = false;
    if(initRunway3D()){
      runway3d.active = true;
      var canvas2 = $('runwayCanvas'); if(canvas2) canvas2.hidden = true;
      var wrap2 = $('runway3dWrap'); if(wrap2) wrap2.hidden = false;
      setRunwayHonesty();
      applyRunwayView();
    } else {
      runway3d.failed = true;
      setRunwayHonesty();
    }
  }).catch(function(){
    runway3d.loading = false;
    runway3d.failed = true;
    setRunwayHonesty(); // 2D fallback stays on screen; label says 2D.
  });
}

/* ================= Gesture control (1 finger = start, 2 = stop) ================= */
function escHtml(t){
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function simplifyLm(lm){
  var out = {}, keep = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  keep.forEach(function(i){
    var pt = lm[i];
    if(pt) out[i] = { x: pt.x, y: pt.y, v: pt.visibility === undefined ? 1 : pt.visibility };
  });
  return out;
}
function isFrontal(lm){
  // Face visible + roughly facing the camera: nose + both eyes visible,
  // nose near the midpoint between the eyes (not profile, not looking away).
  var nose = lm[0], le = lm[2], re = lm[5];
  function vis(pt){ return !!pt && (pt.visibility === undefined || pt.visibility > 0.5); }
  if(!vis(nose) || !vis(le) || !vis(re)) return false;
  var eyeDist = Math.abs(le.x - re.x);
  if(eyeDist < 0.02) return false;
  var mid = (le.x + re.x) / 2;
  return Math.abs(nose.x - mid) < 0.35 * eyeDist;
}
function countFingers(lm){
  // One rule everywhere: finger joints (tip vs middle joint), via the
  // shared rig engine when it is loaded.
  if(window.TrackRig && window.TrackRig.countFingers) return window.TrackRig.countFingers(lm);
  // Fallback (rig engine missing): same joint rule, counted here.
  if(!lm || lm.length < 21 || !lm[0]) return -1;
  function d(a, b){ return Math.hypot(a.x - b.x, a.y - b.y); }
  var wrist = lm[0], count = 0;
  var fingers = [[4, 3], [8, 6], [12, 10], [16, 14], [20, 18]]; // [tip, pip]
  fingers.forEach(function(pair){
    if(lm[pair[0]] && lm[pair[1]] && d(wrist, lm[pair[0]]) > d(wrist, lm[pair[1]]) * 1.12) count++;
  });
  return count;
}
/* Best hand for a gesture: prefer a hand showing 1 or 2 fingers (the
 * two hand signs); otherwise the first hand's count; none => -1. */
function bestHandCount(hands){
  if(window.TrackRig && window.TrackRig.bestHandCount) return window.TrackRig.bestHandCount(hands);
  if(!hands || !hands.length) return -1;
  var counts = hands.map(function(h){ return countFingers(h); });
  for(var i = 0; i < counts.length; i++) if(counts[i] === 1 || counts[i] === 2) return counts[i];
  return counts[0];
}
function setGestureStatus(kind){
  var el = $('gestureStatus');
  if(!el) return;
  var msgs = {
    watching: '👁 Watching… look at the camera + hold up 1 finger to start recording',
    coaching: '● Recording… hold up 2 fingers to stop, or tap Stop recording.',
    /* v3.2.0: uploaded clips are not recordings — no recording
     * language, no finger gestures, just analysis state + progress. */
    clip: '🔍 Analyzing clip… the AI is watching your video.',
    clipDone: '✓ Clip analyzed — your results are below.',
    clipStopped: 'Clip analysis stopped.',
    holdStart: '✋ 1 finger — starting recording… (keep holding)',
    holdStop: '✌️ 2 fingers — stopping recording… (keep holding)',
    unavailable: 'Gesture control unavailable — use the Start recording / Stop recording buttons.',
    noperm: 'Camera didn’t start — check the message below.',
    camerr: 'Camera didn’t start — check the message below.',
    unsupported: 'Camera not supported on this device.',
    off: 'Camera off — tap “Camera: on” to turn it back on.',
    noHand: 'No hand seen — hold up a hand where the camera can see it.',
    noFace: 'Face not visible — look at the camera.',
    handSeen: 'I see your hand — hold 1 finger to start recording.',
    handSeenStop: 'I see your hand — hold 2 fingers to stop recording.'
  };
  var msg = msgs[kind] || msgs.off;
  if(el.textContent !== msg) el.textContent = msg;
}
function setHoldBar(frac){
  var bar = $('gestureHoldBar');
  if(!bar) return;
  var w = Math.round(clamp(frac, 0, 1) * 100) + '%';
  if(bar.style.width !== w) bar.style.width = w;
}
function loadHands(){
  var g = AI.gesture;
  if(g.hands || g.handsFailed) return;
  function fail(){
    g.handsFailed = true;
    if(AI.mode === 'watching') setGestureStatus('unavailable');
  }
  function boot(){
    try{
      if(!window.Hands){ fail(); return; }
      var h = new Hands({ locateFile: function(f){ return 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/' + f; } });
      // Both hands: the rig draws every finger joint on both hands, and
      // gesture counting picks the hand showing 1 or 2 fingers.
      h.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.6, minTrackingConfidence: 0.6 });
      h.onResults(function(res){
        g.handsBusyAt = 0;
        var hands = (res && res.multiHandLandmarks) || [];
        g.lastHands = hands;
        g.handSeen = hands.length > 0;
        g.lastCount = bestHandCount(hands);
        // Feed the live rig so the hands draw with the pose, same frame.
        if(window.TrackRig) window.TrackRig.setHands($('aiSkelOverlay'), hands);
      });
      g.hands = h; g.handsBusyAt = 0;
    }catch(e){ fail(); }
  }
  if(window.Hands){ boot(); return; }
  var urls = ['https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js', 'https://unpkg.com/@mediapipe/hands/hands.js'];
  (function next(i){
    if(i >= urls.length){ fail(); return; }
    var sc = document.createElement('script');
    sc.src = urls[i]; sc.async = true;
    sc.onload = boot;
    sc.onerror = function(){ next(i + 1); };
    document.head.appendChild(sc);
  })(0);
}

/* v4.0.2: one pose-result path for watching + coaching/clip.
 * Crop transforms are FIFO-matched to sends; a gated-out frame
 * clears the live score/skeleton inputs immediately (no stale %). */
function handlePoseAResult(res, coaching){
  /* v4.9.0 frame-exact queue: every send carries session + capture
   * time. A late/stale/other-clip result is consumed and DISCARDED —
   * never drawn, never scored, never resolves the next frame. */
  var entry=(AI.poseQueue&&AI.poseQueue.length)?AI.poseQueue.shift():null;
  if(entry) entry.settled = true;
  if(!entry || entry.timedOut || entry.session!==(AI.sessionId||0)){
    if(entry && entry.resolve) entry.resolve(null);
    return null;
  }
  var v=$('aiVideo');
  if(AI.clipMode && entry.t!==null && v && !v.paused && Math.abs((v.currentTime||0)-entry.t)>0.12){
    entry.resolve(null); return null; /* stale vs playing frame */
  }
  var transform=entry.transform;
  var lm = res && res.poseLandmarks;
  var sampler = null;
  if(transform && lm && window.TrackRig && window.TrackRig.remapCropLandmarks){
    lm = window.TrackRig.remapCropLandmarks(lm, transform);
    if(window.TrackRig.cropMaskSampler)
      sampler = window.TrackRig.cropMaskSampler(res && res.segmentationMask, transform);
  }
  AI.gesture.faceSeen = !!(lm && lm[0] && (lm[0].visibility === undefined || lm[0].visibility > 0.5));
  var gated = gatePose(lm, res && res.segmentationMask, sampler);
  if(gated){
    AI.lastLandmarks1 = simplifyLm(gated); AI.lastFrontal = isFrontal(gated); AI.lastRawLm = gated;
  } else {
    AI.lastRawLm = null; AI.lastLandmarks1 = null;
    renderJointLabels([]); AI.lastJointLabels=[];
    if(coaching && AI.running) clearLiveScore();
  }
  /* Clip/paused: draw the RAW measured landmarks of THIS frame.
   * EMA display landmarks lag a paused frame (skeleton behind). */
  drawLiveSkeleton(gated ? ((AI.clipMode||(v&&v.paused)) ? gated : (AI.displayLm || gated)) : null);
  if(coaching && AI.running && !AI.scanFinishing)
    onFrame(gated ? extractAI(gated) : { missing: ['full body'] }, 1, frameNowMs());
  /* v4.11.6 solo starter auto-stop: every completed pose check counts,
   * empty frames too — that is how leaving the camera is seen. */
  if(coaching && AI.running && !AI.clipMode && AI.soloAutoStopEnabled)
    soloAutoStopTick(!!gated);
  if(!AI.clipMode) AI.liveMisses = gated ? 0 : (AI.liveMisses || 0) + 1;
  entry.resolve(gated);
  return gated;
}
function sendAnalyzerPose(v, forceRoi){
  if(!AI.poseA || !v || v.readyState < 2) return Promise.resolve(null);
  /* Live, nobody locked: every other check looks in a closer tile. */
  if(!forceRoi && !AI.clipMode && !v.paused && !AI.roi && v.id === 'aiVideo' && AI.liveMisses >= 6 && AI.liveMisses % 2)
    forceRoi = tileRois()[((AI.liveMisses - 7) / 2) % tileRois().length];
  /* v4.9.2 perf: cap in-flight pose sends at 2 (one running, one
   * queued). The 120-150ms timers kept sending while inference ran
   * slower than that on a phone, so MediaPipe's internal queue —
   * and the skeleton's lag behind the athlete — grew without bound.
   * Frame scan awaits each send, so it never sees the cap; timed-out
   * entries stay queued only to consume their late result (v4.9.0
   * frame-exact rule) and do not count against the cap. */
  var live = 0, q = AI.poseQueue || [];
  for(var qi = 0; qi < q.length; qi++) if(!q[qi].timedOut && !q[qi].settled) live++;
  if(live >= 2) return Promise.resolve(null);
  var entry={session:AI.sessionId||0, transform:null, timedOut:false,
    t:(typeof v.currentTime==='number'?v.currentTime:null), resolve:null};
  var waiter=new Promise(function(res){ entry.resolve=res; });
  (AI.poseQueue=AI.poseQueue||[]).push(entry);
  setTimeout(function(){ if(!entry.settled){ entry.timedOut=true; entry.resolve(null); } },1800);
  var roi = forceRoi || AI.roi;
  AI.roiSendCount = (AI.roiSendCount || 0) + 1;
  if(!forceRoi && roi && !AI.subject && AI.roiSendCount % 5 === 0) roi = null;
  if(!forceRoi && roi && AI.subject && window.TrackRig && window.TrackRig.followRoi){
    var fdt = (frameNowMs() - AI.subject.t) / 1000;
    roi = window.TrackRig.followRoi(roi, AI.subject.vel, fdt);
  }
  function queue(tr, image){
    entry.transform=tr;
    function fail(){ var i=(AI.poseQueue||[]).indexOf(entry);
      if(i>=0) AI.poseQueue.splice(i,1); entry.settled=true; entry.resolve(null); }
    try{
      var pr = AI.poseA.send({ image: image });
      if(pr && pr.catch) pr.catch(fail);
    }catch(e){ fail(); }
  }
  if(roi && v.videoWidth > 0 && v.videoHeight > 0 && typeof document !== 'undefined'){
    try{
      if(!AI.roiCanvas) AI.roiCanvas = document.createElement('canvas');
      var cw = (roi.athleteH && roi.athleteH < 0.35) ? 960 : 640;
      var ch = Math.max(160, Math.min(960,
        Math.round(cw * (roi.h * v.videoHeight) / Math.max(1, roi.w * v.videoWidth))));
      if(AI.roiCanvas.width !== cw) AI.roiCanvas.width = cw;
      if(AI.roiCanvas.height !== ch) AI.roiCanvas.height = ch;
      var ctx = AI.roiCanvas.getContext('2d');
      if(ctx){
        ctx.drawImage(v, roi.x * v.videoWidth, roi.y * v.videoHeight,
          roi.w * v.videoWidth, roi.h * v.videoHeight, 0, 0, cw, ch);
        queue(roi, AI.roiCanvas);
        return waiter;
      }
    }catch(e){ }
  }
  queue(null, v);
  return waiter;
}
function gestureTick(){
  var v = $('aiVideo');
  var g = AI.gesture;
  if(AI.mode === 'watching' && AI.poseA && v && v.readyState >= 2 &&
     !(typeof document !== 'undefined' && document.hidden)){
    sendAnalyzerPose(v);
  }
  /* v4.9.2 perf: never queue a second hands inference behind one
   * still running — MediaPipe queues sends, so a slow phone built
   * an ever-growing backlog and the rig lagged further every second.
   * A result that never lands frees the slot after 700ms. */
  if(g.hands && v && v.readyState >= 2 && !(typeof document !== 'undefined' && document.hidden) &&
     (!g.handsBusyAt || Date.now() - g.handsBusyAt > 700)){
    g.handsBusyAt = Date.now();
    try{ g.hands.send({ image: v }).catch(function(){ g.handsBusyAt = 0; }); }
    catch(e){ g.handsBusyAt = 0; }
  }
  var want = '';
  /* v2.1.8: the finger sign IS the trigger — any extended finger
   * counts (same rule for start and stop), and the face is NOT
   * required. The old code also required a frontal face, so a hand
   * held up while the face was turned, far away, or out of frame
   * never fired. A confidently-seen hand showing 1 or 2 fingers
   * is enough. */
  if(g.lastCount === 1 && AI.mode === 'watching') want = 'start';
  else if(g.lastCount === 2 && AI.mode === 'coaching') want = 'stop';
  if(want && want === g.holdKind) g.holdCount++;
  else { g.holdKind = want; g.holdCount = want ? 1 : 0; }
  setHoldBar(g.holdCount / 10);
  if(want === 'start'){
    setGestureStatus('holdStart');
    if(g.holdCount >= 10){ g.holdKind = ''; g.holdCount = 0; setHoldBar(0); startCoachingFromWatch(); }
  } else if(want === 'stop'){
    setGestureStatus('holdStop');
    if(g.holdCount >= 10){ g.holdKind = ''; g.holdCount = 0; setHoldBar(0); stopAndAnalyze(); }
  } else if(AI.mode === 'watching'){
    // No silent failure: the status line says what the camera sees.
    // Face not required — a hand sign alone starts recording.
    if(g.handSeen) setGestureStatus('handSeen');
    else setGestureStatus('noHand');
  } else if(AI.mode === 'coaching'){
    if(g.handSeen) setGestureStatus('handSeenStop');
    else setGestureStatus('coaching');
  }
}
function startGestureLoop(){
  clearInterval(AI.gesture.timer);
  loadHands();
  AI.gesture.timer = setInterval(gestureTick, 120);
}
function startWatching(){
  if(AI.mode !== 'idle') return;
  if(AI.camOff){
    showEl($('aiLivePanel'), true);
    showEl($('aiSummary'), false);
    setGestureStatus('off');
    setText('aiSeeing', 'Camera off.');
    return;
  }
  AI.mode = 'watching';
  clearAnalyzerResults('Scanning — looking for the athlete…');
  AI.lastFrontal = false; AI.gesture.lastCount = -1;
  showEl($('aiLivePanel'), true);
  showEl($('aiSummary'), false);
  var startBtn = $('aiStartBtn');
  if(startBtn){ startBtn.textContent = 'Start recording'; showEl(startBtn, true); }
  showEl($('aiStopBtn'), false);
  showEl($('aiEndSessionBtn'), false);
  setGestureStatus('watching');
  setText('aiSeeing', 'Scanning — starting camera…');
  var dual = getDual();
  var useDual = !!(dual && dual.connected && dual.localStream);
  AI.usingDual = useDual;
  function beginWatch(){
    try{
      AI.poseA = makePose(function(res){ handlePoseAResult(res, false); });
    }catch(e){
      setText('aiSeeing', 'Analyzer didn\u2019t start \u2014 reload and try again.');
      AI.mode = 'idle';
      return;
    }
    if(useDual){
      attachStream($('aiVideo'), dual.localStream);
      if(dual.remoteStream){ attachStream($('aiVideo2'), dual.remoteStream); showEl($('aiPreview2Wrap'), true); }
      setText('aiAngleTag', dual.localLabel + ' view');
      setText('aiAngle2Tag', dual.remoteLabel + ' view');
    } else {
      showEl($('aiPreview2Wrap'), false);
      setText('aiAngleTag', 'Camera');
    }
    startGestureLoop();
    setText('aiSeeing', useDual ? 'Scanning both cameras — looking for the athlete…' : 'Scanning — move into frame.');
    /* v2.1.8: the panel is visible NOW — play again. A play() issued
     * while the panel was still hidden can fail silently and leave a
     * black preview under a "Watching" line. If the video is still
     * paused with a live stream 2s later, say so instead of leaving
     * a black preview with no explanation. */
    if(window.TrackCam && window.TrackCam.playVideo){
      window.TrackCam.playVideo($('aiVideo'));
      if(useDual && dual.remoteStream) window.TrackCam.playVideo($('aiVideo2'));
    }
    setTimeout(function(){
      if(AI.mode !== 'watching' || AI.camOff) return;
      var vv = $('aiVideo');
      if(vv && vv.srcObject && vv.paused){
        setText('aiSeeing', 'Camera is on but the preview looks black — tap “Camera: off”, then “Camera: on”.');
      }
    }, 2000);
  }
  if(useDual){ beginWatch(); return; }
  openSingleCamera().then(function(stream){
    attachStream($('aiVideo'), stream);
    beginWatch();
  }).catch(function(err){
    setGestureStatus('camerr');
    AI.mode = 'idle';
    setText('aiSeeing', camErrorText(err));
  });
}
function startCoachingFromWatch(){
  if(AI.mode !== 'watching') return;
  startAI(true, { announce: true });
}

/* ================= Deep analysis (full-clip review after Stop) ================= */
/* v3.2.0: 'moving' is locomotion, not a rep — it used to segment
 * into "Rep 1 (Moving)" junk in the deep check while the summary
 * counted 0, the self-contradiction in the owner's recording. */
var REP_ACTIVITIES = ['block-start', 'sprint', 'drill', 'squat', 'hinge', 'bench', 'arm-swing', 'sit-up', 'wicket-run', 'askip'];
function absorbFrame(state, fr){
  /* v3.34.0: the bench tick resets when the bench bout ends (see the
   * onFrame reset above) — an abandoned press never completes itself
   * on the next set. Covers every non-bench frame, including tracking
   * gaps ('none') and other rep activities. */
  if(fr.activity !== 'bench' && state.bench) state.bench = null;
  /* v3.35.0: the same reset for the squat tick — an abandoned squat
   * (bailed mid-descent) must not complete itself on the next set's
   * first return to the top. Covers every non-squat frame, including
   * tracking gaps ('none') and other rep activities. */
  if(fr.activity !== 'squat' && state.squat) state.squat = null;
  /* v3.36.0: the same reset for the sit-up tick — an abandoned curl
   * must not complete itself on the next set's first flat frame.
   * v3.38.0: the reset only wipes a curl in progress — a flat-phase
   * state is just a settled lying-flat baseline (see the feed below),
   * and wiping it on every 'set' frame would un-settle the baseline
   * the next curl measures from. */
  if(fr.activity !== 'sit-up' && state.situp && state.situp.phase === 'curled') state.situp = null;
  /* v3.38.0: settle the sit-up tick's flat baseline on lying-flat
   * frames under any label — the stored frames before a curl are
   * labelled 'set', so without this the deep tick's first fed frame
   * is mid-curl and the rep never reaches the 20-degree line (the
   * same late-label seeding the live feed in onFrame fixes). Fed once
   * per frame, never twice: sit-up frames are fed by the split below,
   * never here. */
  if(fr.f && typeof fr.f.lean === 'number' && fr.f.lean > 60 && fr.activity !== 'sit-up'){
    if(!state.situp) state.situp = { phase: 'flat', curl: 0, base: null, samples: [] };
    situpRepTick(state.situp, fr.f.lean);
  }
  if(REP_ACTIVITIES.indexOf(fr.activity) === -1){ state.cur = null; return; }
  var cur = state.cur;
  if(!cur || cur.activity !== fr.activity){
    cur = { activity: fr.activity, startT: fr.t, endT: fr.t, frames: 0, best: -1, worst: 101, tripCounts: {}, samples: [] };
    state.cur = cur; state.reps.push(cur);
  }
  cur.endT = fr.t; cur.frames++;
  /* v4.10.0: only a real measured score moves best/worst. A
   * nothing-measured frame carries score null; null < 101 used to
   * set worst to the old default 0 for the whole rep. */
  if(typeof fr.score === 'number' && isFinite(fr.score)){
    if(fr.score > cur.best) cur.best = fr.score;
    if(fr.score < cur.worst) cur.worst = fr.score;
  }
  if(fr.tripped) cur.tripCounts[fr.tripped] = (cur.tripCounts[fr.tripped] || 0) + 1;
  /* v3.23.0: samples carry their own time (fr.t is clip time for
   * uploads, wall time live) so the deep report can count stride
   * rate from them. A copy, not the frame's own f — segmenting must
   * never mutate the stored frames. Samples without a time (older
   * hand-built reps) simply yield no rate, never a crash. */
  if(fr.f){ var s = {}; for(var k in fr.f){ if(Object.prototype.hasOwnProperty.call(fr.f, k)) s[k] = fr.f[k]; } s.t = fr.t; cur.samples.push(s); }
  /* v3.34.0: a bench segment is one continuous bench bout, but a
   * bench rep is one press — split the bout at each completed press
   * with the SAME bar-cycle rule the live counter uses (benchRepTick
   * on the stored bar heights), so the deep report counts presses,
   * not sets, and agrees with the live counter. A segment closed by
   * a press carries presses = 1; the tail after the last press (the
   * hold at lockout before the bar is racked) carries none, and
   * validateSegments drops that tail. A bout with no completed press
   * (shallow presses, or frames stored before barY existed) never
   * splits and still counts as one bench rep, the old convention. */
  if(fr.activity === 'bench' && fr.f && typeof fr.f.barY === 'number'){
    if(!state.bench) state.bench = { phase: 'up', dip: 0, base: null, samples: [] };
    if(benchRepTick(state.bench, fr.f.barY)){
      cur.presses = (cur.presses || 0) + 1;
      cur.depth = state.bench.lastDip; // v3.37.0: how far THAT press travelled
      state.cur = null;
    }
  }
  /* v3.35.0: a squat segment is one continuous squat bout, but a
   * squat rep is one dip — split the bout at each completed dip with
   * the SAME hip-cycle rule the live counter uses (squatRepTick on
   * the stored hip heights), so the deep report counts squats, not
   * sets, and agrees with the live counter. A segment closed by a dip
   * carries dips = 1; the tail after the last dip (standing at the
   * top before the set ends) carries none, and validateSegments drops
   * that tail. A bout with no completed dip (shallow squats, or
   * frames stored before hipY rode along) never splits and still
   * counts as one squat rep, the old convention. */
  if(fr.activity === 'squat' && fr.f && typeof fr.f.hipY === 'number'){
    if(!state.squat) state.squat = { phase: 'up', dip: 0, base: null, samples: [] };
    if(squatRepTick(state.squat, fr.f.hipY)){
      cur.dips = (cur.dips || 0) + 1;
      cur.depth = state.squat.lastDip; // v3.37.0: how deep THAT squat went
      state.cur = null;
    }
  }
  /* v3.36.0: a sit-up segment is one continuous sit-up bout, but a
   * sit-up rep is one curl — split the bout at each completed curl
   * with the SAME trunk-cycle rule the live counter uses
   * (situpRepTick on the stored trunk angles), so the deep report
   * counts curls, not sets, and agrees with the live counter. A
   * segment closed by a curl carries curls = 1; the tail after the
   * last curl (lying flat before the set ends) carries none, and
   * validateSegments drops that tail. A bout with no completed curl
   * (shallow curls, or frames stored before lean rode along) never
   * splits and still counts as one sit-up rep, the old convention. */
  if(fr.activity === 'sit-up' && fr.f && typeof fr.f.lean === 'number'){
    if(!state.situp) state.situp = { phase: 'flat', curl: 0, base: null, samples: [] };
    if(situpRepTick(state.situp, fr.f.lean)){
      cur.curls = (cur.curls || 0) + 1;
      cur.depth = state.situp.lastCurl; // v3.37.0: how far THAT curl went
      state.cur = null;
    }
  }
}
function segmentReps(frames){
  var state = { reps: [], cur: null, bench: { phase: 'up', dip: 0, base: null, samples: [] },
    squat: { phase: 'up', dip: 0, base: null, samples: [] },
    situp: { phase: 'flat', curl: 0, base: null, samples: [] } };
  frames.forEach(function(fr){ absorbFrame(state, fr); });
  return state.reps;
}
/* v3.2.0: ONE source of truth for rep counting. A raw segment only
 * becomes a rep when it is long enough to be a real movement
 * (>= 3 measured frames spanning >= 300ms); shorter blips are
 * classifier noise and are dropped everywhere at once. The deep
 * report counts these validated segments, and the session summary's
 * rep map is rebuilt from the same list (syncSessionReps), so the
 * summary, deep check, Last session card and AI Photo can never
 * disagree again. Scores are clamped into range here too. */
function validateSegments(reps){
  return (reps || []).filter(function(r, idx, arr){
    if(!r || REP_ACTIVITIES.indexOf(r.activity) === -1) return false;
    if(r.frames < 3) return false;
    if(r.endT - r.startT < 300) return false;
    /* v3.34.0: a bench segment that ends without a completed press is
     * the hold at lockout after the last press of a set, not another
     * press — drop it when it directly follows a bench segment that
     * DID complete a press (the set's tail). A lone bench segment
     * with no completed press is kept: one rep, the old convention
     * for a sustained bench bout (shallow presses, or frames stored
     * before barY existed). */
    if(r.activity === 'bench' && !r.presses && idx > 0){
      var prev = arr[idx - 1];
      if(prev && prev.activity === 'bench' && prev.presses) return false;
    }
    /* v3.35.0: a squat segment that ends without a completed dip is
     * the stand at the top after the last squat of a set, not another
     * squat — drop it when it directly follows a squat segment that
     * DID complete a dip (the set's tail). A lone squat segment with
     * no completed dip is kept: one rep, the old convention for a
     * sustained squat bout (shallow squats, or frames stored before
     * hipY rode along). */
    if(r.activity === 'squat' && !r.dips && idx > 0){
      var prevSq = arr[idx - 1];
      if(prevSq && prevSq.activity === 'squat' && prevSq.dips) return false;
    }
    /* v3.36.0: a sit-up segment that ends without a completed curl is
     * the lie-flat after the last curl of a set, not another sit-up
     * — drop it when it directly follows a sit-up segment that DID
     * complete a curl (the set's tail). A lone sit-up segment with
     * no completed curl is kept: one rep, the old convention for a
     * sustained sit-up bout (shallow curls, or frames stored before
     * lean rode along). */
    if(r.activity === 'sit-up' && !r.curls && idx > 0){
      var prevSu = arr[idx - 1];
      if(prevSu && prevSu.activity === 'sit-up' && prevSu.curls) return false;
    }
    return true;
  }).map(function(r){
    r.best = r.best < 0 ? -1 : pct(r.best);
    r.worst = r.worst > 100 ? 101 : pct(r.worst);
    return r;
  });
}
function syncSessionReps(validated){
  if(!AI.lastSession) return;
  var map = {};
  (validated || []).forEach(function(r){ map[r.activity] = (map[r.activity] || 0) + 1; });
  AI.lastSession.reps = map;
}
var CHECK_LABEL = {
  overstride: 'Overstriding', earlyRise: 'Popping up too early', armCross: 'Arms crossing',
  elbowShape: 'Elbow shape', tallPosture: 'Posture', footRecovery: 'Foot recovery',
  thighSep: 'Thigh separation', squatDepth: 'Squat depth', hingeBack: 'Hinge back',
  squatKnee: 'Knee tracking', armSplit: 'Hand separation',
  armHeight: 'Hands staying low',
  /* v3.75.0 block-start checks */
  setRocking: 'Rocking in set', hipsLowSet: 'Hips low in set',
  backLegEarly: 'Back leg leaving early', torsoRiseFast: 'Torso rising too fast'
};
/* Faults with no knowledge-base entry: plain cue + drill here so the
 * deep report never falls back to "Work on this one rep at a time." */
var LOCAL_FAULT = {
  armHeight: { fault: 'Hands staying low', cue: 'Drive the hands up to your chin, then back to your hip.', drill: '2 × 15 seconds seated arm action' },
  /* v3.75.0: block-start faults from Coach Willmott's Dec 11 cues,
   * in plain words. Drills name work already in the app; the deep
   * report only links one when the drill resolver finds a real card. */
  setRocking: { fault: 'Rocking in set', cue: 'Get set and stay still — no rocking while you load.', drill: '3 × 5-second set-position holds' },
  hipsLowSet: { fault: 'Hips low in set', cue: 'Lift your hips above your shoulders without drifting your shoulders past your hands.', drill: '3 × 5-second set-position holds' },
  backLegEarly: { fault: 'Back leg leaving early', cue: 'Wait a touch longer — your back leg left early. Push with both feet and finish long through the back block.', drill: 'Block starts — 10m to 30m' },
  torsoRiseFast: { fault: 'Torso rising too fast', cue: 'Push with both feet and give your torso time to come up.', drill: 'Wall drive drill — 3 x 6 switches' }
};
function findFault(check){
  if(window.TrackKB){
    for(var i = 0; i < window.TrackKB.all.length; i++){
      var e = window.TrackKB.all[i];
      for(var j = 0; j < e.faults.length; j++){
        if(e.faults[j].check === check) return e.faults[j];
      }
    }
  }
  return null;
}
function feedbackFor(check, activity){
  /* v3.50.0: ONE shared feedback builder for every path that shows
   * coaching — live panel, deep report, photo path, wicket mode.
   * Resolution order (first hit wins): this activity's KB entry, any
   * KB entry with this check, the local fault index, the classic
   * engine's coach table (shared with the classic path), and null —
   * callers fall back to their own general cue. Plain language
   * throughout; check keys and drills unchanged. */
  var kb = activity ? kbFor(activity) : null;
  if(kb){
    for(var i = 0; i < kb.faults.length; i++)
      if(kb.faults[i].check === check) return { check: check, fault: kb.faults[i].fault, cue: kb.faults[i].cue, drill: kb.faults[i].drill, video: kb.faults[i].video || '' };
  }
  var any = findFault(check);
  if(any) return { check: check, fault: any.fault, cue: any.cue, drill: any.drill, video: any.video || '' };
  var local = LOCAL_FAULT[check];
  if(local) return { check: check, fault: local.fault, cue: local.cue, drill: local.drill, video: '' };
  if(window.TrackClassic && window.TrackClassic.coachFix && window.TrackClassic.coachFix[check]){
    var cf = window.TrackClassic.coachFix[check];
    var fv = (window.TrackClassic.fixVideos && window.TrackClassic.fixVideos[check]) || null;
    return { check: check, fault: cf.fix || (CHECK_LABEL[check] || check), cue: cf.cue || '', drill: cf.drill || '', video: fv ? fv[2] : '' };
  }
  return null;
}
/* v3.50.0: the photo path, through the same analyzer the live camera
 * uses — one working path, not a parallel engine. A photo's landmarks
 * go through extractAI (the same 0.58 visibility gate: a half-hidden
 * joint is excluded and named missing, never measured) and scoreFrame
 * (phase 'set' scores as a set, anything else as a sprint). The
 * feedback comes from feedbackFor, so a photo and a live frame with
 * the same fault get the same words. Facing memory is reset first: a
 * photo is a fresh view, and a stale facing from an earlier session
 * would flip the foot-strike sign. Returns measured:false with the
 * missing joints when the landmarks cannot be measured at all — the
 * caller keeps the photo path's own assessment for that case. */
var PHOTO_ISSUE_CHECK = { underHip: 'overstride', sprintPosture: 'tallPosture' };
function analyzePhoto(lm, phase){
  resetAIFacing();
  var f = extractAI(lm);
  if(!f || (f.missing && f.missing.length)) return { measured: false, missing: (f && f.missing) ? f.missing : ['landmarks'], features: null, activity: null, score: null, metrics: [], labels: [], tripped: null, feedback: null };
  /* v3.99.0: one photo has no facing memory (just reset above) and
   * no travel, so extractAI's last-resort +1 would be a guessed
   * direction driving foot-strike / torso-angle scoring — a
   * leftward photo with a hidden nose could score a real overstride
   * as clean. Unknown facing reads not measured instead: the
   * facing-dependent readings go null and scoreFrame averages the
   * metrics really measured. Video clips keep the v3.12.0 memory /
   * travel / last-resort rule untouched. A seen nose is unchanged. */
  var noseKnown = !!(lm && lm[0] && lm[0].visibility > 0.45 &&
    Math.sign(lm[0].x - f.shoulderX) !== 0);
  if(!noseKnown){ f.facing = 0; f.shinReach = null; f.fwdThigh = null; f.torsoRiseAngle = null; }
  var activity = phase === 'set' ? 'set' : 'sprint';
  var scored = scoreFrame(activity, f);
  return { measured: true, missing: [], features: f, activity: activity,
    score: scored.score, metrics: scored.metrics, labels: scored.labels,
    tripped: scored.tripped, feedback: scored.tripped ? feedbackFor(scored.tripped, activity) : null };
}
function pickVideos(input){
  // ONLY videos the app already ships in the knowledge base — never invented.
  var out = [], seen = {};
  function push(video, title, reason, cue, drill){
    if(!video || seen[video] || out.length >= 2) return;
    seen[video] = true;
    out.push({ video: video, title: title, reason: reason, cue: cue || '', drill: drill || '' });
  }
  (input.faults || []).forEach(function(fl){
    if(out.length >= 2) return;
    var kb = findFault(fl.check);
    if(kb && kb.video) push(kb.video, kb.fault + ' — ' + kb.drill, 'Because your top fix was “' + kb.cue + '”', kb.cue, kb.drill);
  });
  if(out.length < 2){
    var acts = input.activities && input.activities.length ? input.activities : ['sprint'];
    for(var a = 0; a < acts.length && out.length < 2; a++){
      var kbEntry = kbFor(acts[a]);
      if(!kbEntry) continue;
      var general = null;
      for(var i = 0; i < kbEntry.faults.length; i++) if(kbEntry.faults[i].check === 'general'){ general = kbEntry.faults[i]; break; }
      var f0 = general || kbEntry.faults[0];
      if(f0 && f0.video) push(f0.video, f0.fault + ' — ' + f0.drill, 'A solid next watch for ' + (ACTIVITY_LABEL[acts[a]] || acts[a]) + '.', f0.cue, f0.drill);
    }
  }
  return out;
}
/* v3.0.0 fix prioritization: faults used to rank by raw trip count
 * alone, so a mild fault seen often outranked a severe fault seen a
 * few times. Each fault now also carries a measured deviation — how far
 * its key angle sat outside the good band in the reps where it tripped
 * (medians of the stored per-frame measurements, never invented) — and
 * ranks by count × (1 + deviation). Faults whose deviation can't be
 * measured from the stored features keep deviation 0: count decides,
 * exactly as before. */
var FAULT_DEVIATION = {
  overstride: { key: 'shinReach', edge: 0.12, scale: 0.12 },
  earlyRise: { key: 'lean', edge: 20, scale: 20, below: true },
  tallPosture: { key: 'lean', edge: 30, scale: 30 },
  hingeBack: { key: 'lean', edge: 55, scale: 25 },
  elbowShape: { key: 'elbow', band: [70, 130], scale: 40 },
  thighSep: { key: 'thighSep', edge: 60, scale: 60, below: true },
  footRecovery: { key: 'kneeMin', edge: 105, scale: 45 }
};
function metricOf(f, key){
  if(!f) return null;
  if(key === 'kneeMin'){
    /* v3.100.0: same both-knees rule as the trip — a copied near
     * knee must not inflate the fault's measured deviation. */
    return bothKneeMin(f);
  }
  return typeof f[key] === 'number' ? f[key] : null;
}
function medianOfSamples(samples, key){
  var vals = (samples || []).map(function(s){ return metricOf(s, key); }).filter(function(v){ return v !== null; });
  return vals.length ? median(vals) : null;
}
function faultDeviation(check, reps){
  var spec = FAULT_DEVIATION[check];
  if(!spec) return 0;
  var samples = [];
  (reps || []).forEach(function(r){ if(r.tripCounts && r.tripCounts[check]) samples = samples.concat(r.samples || []); });
  var med = medianOfSamples(samples, spec.key);
  if(med === null) return 0;
  var dev;
  if(spec.band) dev = med < spec.band[0] ? spec.band[0] - med : (med > spec.band[1] ? med - spec.band[1] : 0);
  else dev = spec.below ? Math.max(0, spec.edge - med) : Math.max(0, med - spec.edge);
  return Math.min(2, dev / spec.scale);
}
/* v3.23.0: stride rate — steps per second, COUNTED from the sprint's
 * own samples over their own times, never estimated from a model.
 * Two signals, in order:
 *   1. Thigh separation: one peak per foot strike (the thighs open
 *      widest at each strike and pass each other between strikes).
 *   2. Near-knee angle: one peak per stride cycle (the near leg
 *      extends once per cycle = two steps), used when the far leg
 *      is hidden on a side view and thigh separation is mostly NaN
 *      — the near leg is visible on nearly every frame. It reads the
 *      stored kneeNear (one leg's own angle, written by onFrame);
 *      kneeL is only a legacy fallback for samples built before
 *      kneeNear was stored — kneeL is the FRONT knee (min of both
 *      legs), which peaks once per STEP, so counting cycles from it
 *      doubles the rate (v3.29.0: a 4 steps/s front-view sprint read
 *      ~7.9, a 4.5 steps/s one read nothing at all).
 * A peak counts only when it rises 10° above the rep's median, sits
 * at least 120ms (steps) / 200ms (cycles) after the previous peak,
 * and is HELD — a usable neighbour within 150ms is also elevated —
 * so one glitched frame can never invent a step. And the samples
 * must be dense enough to count honestly: median interval ≤ 100ms
 * (≥ 10 samples/s, so a 5 steps/s cadence still has 2 samples per
 * step). Live camera runs at ~6.7 poses/s, so live sessions simply
 * get no rate; uploaded clips slowed to 0.25x for pose give ~27
 * samples per clip-second and do. Too short, too flat, too sparse,
 * or too few peaks → null, and no rate is ever claimed. */
function strideRate(samples){
  function series(key){
    var pts = [];
    (samples || []).forEach(function(s){
      if(s && typeof s[key] === 'number' && isFinite(s[key]) && typeof s.t === 'number' && isFinite(s.t)) pts.push({ t: s.t, v: s[key] });
    });
    pts.sort(function(a, b){ return a.t - b.t; });
    return pts;
  }
  function medianInterval(pts){
    if(pts.length < 2) return Infinity;
    var gaps = [];
    for(var i = 1; i < pts.length; i++) gaps.push(pts[i].t - pts[i - 1].t);
    return median(gaps);
  }
  function countPeaks(pts, minGapMs, thresh, holdAbove){
    var peaks = [];
    for(var i = 1; i < pts.length - 1; i++){
      var p = pts[i];
      if(p.v < thresh) continue;
      if(!(p.v > pts[i - 1].v && p.v >= pts[i + 1].v)) continue;
      var held = false;
      if(p.t - pts[i - 1].t <= 150 && pts[i - 1].v >= holdAbove) held = true;
      if(pts[i + 1].t - p.t <= 150 && pts[i + 1].v >= holdAbove) held = true;
      if(!held) continue;
      var last = peaks[peaks.length - 1];
      if(last && p.t - last.t < minGapMs){ if(p.v > last.v) peaks[peaks.length - 1] = p; continue; }
      peaks.push(p);
    }
    return peaks;
  }
  function rateFrom(pts, minGapMs, perPeak){
    if(pts.length < 3) return null;
    if(medianInterval(pts) > 100) return null; // too sparse to count steps honestly
    var med = median(pts.map(function(p){ return p.v; }));
    var peaks = countPeaks(pts, minGapMs, med + 10, med + 5);
    if(peaks.length < 3) return null;
    if(peaks[peaks.length - 1].t - peaks[0].t < 1000) return null; // peaks must span a full second
    var secs = (peaks[peaks.length - 1].t - peaks[0].t) / 1000;
    var rate = (peaks.length - 1) / secs * perPeak;
    if(!isFinite(rate) || rate < 2 || rate > 8) return null;
    return Math.round(rate * 10) / 10;
  }
  var byThigh = rateFrom(series('thighSep'), 120, 1);
  if(byThigh !== null) return byThigh;
  var byNearKnee = rateFrom(series('kneeNear'), 200, 2);
  if(byNearKnee !== null) return byNearKnee;
  return rateFrom(series('kneeL'), 200, 2); // legacy samples only (kneeL was the near knee there)
}
/* v3.31.0: first movement for a block start — time from the last
 * still set frame to the first sustained movement. Measured from the
 * stored frame times and per-frame displacements (disp), never
 * guessed: the set baseline must be in the clip (frames classified
 * 'set' before the start), and the movement must clear MOVE_DISP on
 * TWO consecutive frames, so one pose glitch can never invent a
 * start. Returns seconds, or null when it cannot be measured. This
 * is movement onset — NOT a gun reaction: there is no starting gun
 * in the video, and the report says so. */
var MOVE_DISP = 0.10; // torso units per sample — above pose jitter, below a real exit
function firstMovementMs(frames, rep){
  if(!frames || !rep || typeof rep.startT !== 'number') return null;
  var setT = null;
  for(var i = 0; i < frames.length; i++){
    var fr = frames[i];
    if(!fr) continue;
    if(fr.t > rep.startT) break;
    if(fr.activity === 'set') setT = fr.t;
  }
  if(setT === null) return null;
  var above = 0, firstT = null;
  for(var j = 0; j < frames.length; j++){
    var f2 = frames[j];
    if(!f2 || f2.t <= setT) continue;
    if(typeof rep.endT === 'number' && f2.t > rep.endT) break;
    if(typeof f2.disp === 'number' && f2.disp > MOVE_DISP){
      if(above === 0) firstT = f2.t;
      above++;
      if(above >= 2) return Math.round((firstT - setT) / 10) / 100;
    } else {
      above = 0; firstT = null;
    }
  }
  return null;
}
/* v3.75.0: block-start checks, tuned from the athlete's Dec 11
 * block-start videos and Coach Willmott's ground truth on them:
 * back leg comes off the block a snap too soon (wait a touch longer
 * for torso projection), rocking a tad while loading (make sure
 * set), arm action good, push with both feet and allow the torso
 * time to come up slightly more. Pure and rule-based over the
 * stored frames — no trained model, nothing learned from the
 * videos. Every check says measured or not measured, with the
 * reason; a check that cannot be seen is never guessed.
 * Thresholds (all in torso units or degrees, so camera distance
 * cancels out):
 * - Set stillness: final set samples (last 1.5s of set, >= 4
 *   samples spanning >= 300ms); sustained fore-aft range of hips or
 *   shoulders over 0.10 torso lengths = rocking. Sustained range
 *   drops the single extremes, so one glitched frame cannot trip it.
 * - Hips vs shoulders: median hipAboveShoulder in set; above 0.15
 *   hips clearly above shoulders, -0.05..0.15 about level, below
 *   -0.05 hips low.
 * - Torso rise: median set torsoRiseAngle vs the early drive (first
 *   600ms, sustained max); flagged only on a clear fast rise —
 *   climb over 40 degrees AND already past 30 degrees from
 *   horizontal. A normal gradual rise is reported, not faulted.
 * - Back-leg timing: only when BOTH ankles were genuinely visible
 *   in set (>= 3 samples each) and sampling is dense (median
 *   interval <= 100ms — a slowed clip; the live camera is too sparse
 *   and gets "not measured", never an inferred gap). Front/back
 *   ankle comes from the set position and facing; a foot "leaves"
 *   when it has moved over 0.35 torso lengths from its set spot and
 *   stays moved on the next sample. Rear foot leaving over 180ms
 *   before the front foot is the early back leg the coach named;
 *   the rear foot normally leaves first, so a small gap is fine. */
var BLOCK_FILM_GUIDE = 'Film block starts square side-on, phone at waist height, about 12–15 ft back. Put the blocks toward the side you run from, so the first 10m stays in frame. Keep your whole body and both feet in view. Use slow-motion (60 or 120 fps) if your phone offers it — that is what makes back-leg timing measurable.';
function blockStartChecks(frames, rep){
  function feat(fr){ return fr ? (fr.f || fr) : null; }
  function num(v){ return typeof v === 'number' && isFinite(v); }
  var startT = rep && num(rep.startT) ? rep.startT : null;
  var endT = rep && num(rep.endT) ? rep.endT : null;
  var all = (frames || []).filter(function(fr){ return fr && num(fr.t) && feat(fr); })
    .slice().sort(function(a, b){ return a.t - b.t; });
  var setFrames = all.filter(function(fr){
    return fr.activity === 'set' && (startT === null || fr.t <= startT);
  });
  var driveFrames = all.filter(function(fr){
    if(fr.activity === 'block-start') return startT === null || (fr.t >= startT - 1 && (endT === null || fr.t <= endT));
    return startT !== null && fr.t >= startT && (endT === null || fr.t <= endT) && fr.activity !== 'set';
  });
  var setEnd = setFrames.length ? setFrames[setFrames.length - 1].t : null;
  var finalSet = setEnd === null ? [] : setFrames.filter(function(fr){ return fr.t >= setEnd - 1500; }).slice(-16);
  var driveStart = startT !== null ? startT : (driveFrames.length ? driveFrames[0].t : null);
  function vals(list, key){
    return list.map(function(fr){ return feat(fr)[key]; }).filter(num);
  }
  function med(list, key){ var v = vals(list, key); return v.length ? median(v) : null; }
  var torsoMed = med(finalSet.concat(driveFrames.slice(0, 8)), 'torso');
  function check(key, label, measured, status, line, cue, drill){
    return { key: key, label: label, measured: measured, status: status,
      line: line, cue: cue || '', drill: drill || '' };
  }
  var out = [];
  /* 1. Set stillness / rocking */
  (function(){
    var hipXs = vals(finalSet, 'hipX'), shXs = vals(finalSet, 'shoulderX');
    var span = finalSet.length >= 2 ? finalSet[finalSet.length - 1].t - finalSet[0].t : 0;
    if(finalSet.length < 4 || span < 300 || !torsoMed || hipXs.length < 4){
      out.push(check('setRocking', 'Set stillness', false, 'not-measured',
        'Set stillness: not measured — need a few clear set frames before the start.'));
      return;
    }
    var rock = Math.max(sustainedRange(hipXs), shXs.length >= 4 ? sustainedRange(shXs) : 0) / torsoMed;
    if(rock > 0.10){
      out.push(check('setRocking', 'Set stillness', true, 'warn',
        'Set stillness: measured — hips/shoulders drifted fore and aft about ' + rock.toFixed(2) + ' torso lengths while set (rocking).',
        LOCAL_FAULT.setRocking.cue, LOCAL_FAULT.setRocking.drill));
    } else {
      out.push(check('setRocking', 'Set stillness', true, 'good',
        'Set stillness: measured — steady in set (drift about ' + rock.toFixed(2) + ' torso lengths).'));
    }
  })();
  /* 2. Hips vs shoulders in set */
  (function(){
    var v = vals(finalSet, 'hipAboveShoulder');
    if(v.length < 3){
      out.push(check('hipsLowSet', 'Hips in set', false, 'not-measured',
        'Hips in set: not measured — no clear set frames.'));
      return;
    }
    var m = median(v);
    if(m < -0.05){
      out.push(check('hipsLowSet', 'Hips in set', true, 'warn',
        'Hips in set: measured — hips sat below your shoulders in set.',
        LOCAL_FAULT.hipsLowSet.cue, LOCAL_FAULT.hipsLowSet.drill));
    } else if(m <= 0.15){
      out.push(check('hipsLowSet', 'Hips in set', true, 'warn',
        'Hips in set: measured — hips were about level with your shoulders, not clearly above.',
        LOCAL_FAULT.hipsLowSet.cue, LOCAL_FAULT.hipsLowSet.drill));
    } else {
      out.push(check('hipsLowSet', 'Hips in set', true, 'good',
        'Hips in set: measured — hips above your shoulders in set.'));
    }
  })();
  /* 3. Torso rise, set vs early drive */
  (function(){
    var setV = vals(finalSet, 'torsoRiseAngle');
    var early = driveStart === null ? [] : driveFrames.filter(function(fr){ return fr.t <= driveStart + 600; });
    var earlyV = vals(early, 'torsoRiseAngle');
    if(setV.length < 3 || earlyV.length < 2){
      out.push(check('torsoRiseFast', 'Torso rise', false, 'not-measured',
        'Torso rise: not measured — need clear set and first-drive frames.'));
      return;
    }
    var setA = median(setV);
    var sorted = earlyV.slice().sort(function(a, b){ return a - b; });
    var earlyA = sorted.length >= 3 ? sorted[sorted.length - 2] : sorted[sorted.length - 1];
    var climb = earlyA - setA;
    if(climb > 40 && earlyA > 30){
      out.push(check('torsoRiseFast', 'Torso rise', true, 'warn',
        'Torso rise: measured — torso climbed about ' + Math.round(climb) + '° in the first part of the drive (fast rise).',
        LOCAL_FAULT.torsoRiseFast.cue, LOCAL_FAULT.torsoRiseFast.drill));
    } else {
      out.push(check('torsoRiseFast', 'Torso rise', true, 'good',
        'Torso rise: measured — torso came up gradually (about ' + Math.round(climb) + '° in the first part of the drive).'));
    }
  })();
  /* 4. Back-leg timing */
  (function(){
    function notMeasured(reason){
      out.push(check('backLegEarly', 'Back-leg timing', false, 'not-measured',
        'Back-leg timing: not measured — ' + reason));
    }
    var windowFrames = finalSet.concat(driveStart === null ? driveFrames
      : driveFrames.filter(function(fr){ return fr.t <= driveStart + 1200; }));
    var times = windowFrames.map(function(fr){ return fr.t; }).sort(function(a, b){ return a - b; });
    var gaps = [];
    for(var i = 1; i < times.length; i++) if(times[i] > times[i - 1]) gaps.push(times[i] - times[i - 1]);
    if(!gaps.length || median(gaps) > 100){
      notMeasured('frames are too far apart to time the feet. Film in slow-motion (60 or 120 fps) and upload the clip.');
      return;
    }
    function ankleSet(side){
      var pts = finalSet.map(function(fr){ var f = feat(fr);
        return { x: f['ankle' + side + 'X'], y: f['ankle' + side + 'Y'], v: f['ankle' + side + 'Vis'] }; })
        .filter(function(p){ return num(p.x) && num(p.y) && num(p.v) && p.v > 0.58; });
      if(pts.length < 3) return null;
      return { x: median(pts.map(function(p){ return p.x; })),
        y: median(pts.map(function(p){ return p.y; })) };
    }
    var baseL = ankleSet('L'), baseR = ankleSet('R');
    if(!baseL || !baseR || !torsoMed){
      notMeasured('both feet were not clearly visible in set. Film square side-on with both feet in frame.');
      return;
    }
    var facingVals = vals(finalSet, 'facing');
    var facing = facingVals.length ? Math.sign(median(facingVals)) : 0;
    if(!facing){
      notMeasured('the running direction could not be read from the set frames.');
      return;
    }
    if(Math.abs(baseL.x - baseR.x) < 0.20 * torsoMed){
      notMeasured('the two feet sat too close together in this view to tell front from back.');
      return;
    }
    var frontSide = (baseL.x * facing) > (baseR.x * facing) ? 'L' : 'R';
    var rearSide = frontSide === 'L' ? 'R' : 'L';
    function leaveTime(side, base){
      var seq = driveFrames.filter(function(fr){ return driveStart === null || fr.t <= driveStart + 1200; });
      for(var j = 0; j < seq.length; j++){
        var f = feat(seq[j]);
        var x = f['ankle' + side + 'X'], y = f['ankle' + side + 'Y'], v = f['ankle' + side + 'Vis'];
        if(!num(x) || !num(y) || !num(v) || v <= 0.58) continue;
        var disp = Math.hypot(x - base.x, y - base.y);
        if(disp <= 0.35 * torsoMed) continue;
        var next = seq[j + 1] ? feat(seq[j + 1]) : null;
        if(!next) return null; /* one last frame cannot confirm a leave */
        var nx = next['ankle' + side + 'X'], ny = next['ankle' + side + 'Y'], nv = next['ankle' + side + 'Vis'];
        if(num(nx) && num(ny) && num(nv) && nv > 0.58 &&
           Math.hypot(nx - base.x, ny - base.y) > 0.30 * torsoMed) return seq[j].t;
      }
      return null;
    }
    var rearLeave = leaveTime(rearSide, rearSide === 'L' ? baseL : baseR);
    var frontLeave = leaveTime(frontSide, frontSide === 'L' ? baseL : baseR);
    if(rearLeave === null || frontLeave === null){
      notMeasured('both feet leaving the blocks was not seen clearly in the first part of the drive.');
      return;
    }
    var gapMs = frontLeave - rearLeave;
    if(gapMs > 180){
      out.push(check('backLegEarly', 'Back-leg timing', true, 'warn',
        'Back-leg timing: measured — back foot left about ' + Math.round(gapMs) + ' ms before the front foot.',
        LOCAL_FAULT.backLegEarly.cue, LOCAL_FAULT.backLegEarly.drill));
    } else {
      out.push(check('backLegEarly', 'Back-leg timing', true, 'good',
        'Back-leg timing: measured — back foot left about ' + Math.round(gapMs) + ' ms before the front foot, inside the range to aim for.'));
    }
  })();
  return out;
}
/* v3.50.0: per-step breakdown for wicket runs and A-skips, from the
 * rep's own stored frames — never from the wicket count (the app
 * cannot see the wickets). Steps are split on thighSep peaks (one
 * peak per foot strike; the same peak logic strideRate uses: 10°
 * above the rep median, at least 120ms apart, held by an elevated
 * neighbour within 150ms) and only when the samples are dense enough
 * (median interval 100ms or less — a slowed clip; live camera at
 * ~6.7 poses/s is too sparse and gets no breakdown, stated plainly
 * in the render). Each step reports peak thigh angle (good 60–85°),
 * tightest swing knee (good 40° or less), median lean and foot
 * strike, and step time; step frequency and rhythm spread come from
 * the step times. Fallback when the far leg is hidden (thighSep
 * NaN): split on the near thigh's own peak — one per stride cycle,
 * so knee lift is still measured per cycle and step frequency is
 * cycles × 2 (labelled estimated), but rhythm steadiness cannot be
 * measured from cycles and is left out. Too sparse or too few
 * peaks → null, and no step is ever claimed. */
function stepPeaks(samples, key, minGapMs){
  var pts = (samples || []).filter(function(s){ return s && typeof s[key] === 'number' && isFinite(s[key]) && typeof s.t === 'number' && isFinite(s.t); })
    .sort(function(a, b){ return a.t - b.t; });
  if(pts.length < 4) return null;
  var gaps = [];
  for(var i = 1; i < pts.length; i++) gaps.push(pts[i].t - pts[i - 1].t);
  if(median(gaps) > 100) return null;
  var med = median(pts.map(function(p){ return p[key]; }));
  var thresh = med + 10;
  var peaks = [];
  for(var i = 1; i < pts.length - 1; i++){
    var p = pts[i];
    if(p[key] < thresh) continue;
    if(!(p[key] > pts[i - 1][key] && p[key] >= pts[i + 1][key])) continue;
    var held = (p.t - pts[i - 1].t <= 150 && pts[i - 1][key] >= med + 5) ||
      (pts[i + 1].t - p.t <= 150 && pts[i + 1][key] >= med + 5);
    if(!held) continue;
    if(peaks.length && p.t - peaks[peaks.length - 1].t < minGapMs) continue;
    peaks.push(p);
  }
  return peaks.length >= 2 ? peaks : null;
}
function wicketSteps(samples){
  function medOf(arr, key){
    var vals = arr.map(function(s){ return s[key]; }).filter(function(v){ return typeof v === 'number' && isFinite(v); });
    return vals.length ? median(vals) : null;
  }
  function maxOf(arr, key){
    var vals = arr.map(function(s){ return s[key]; }).filter(function(v){ return typeof v === 'number' && isFinite(v); });
    return vals.length ? Math.max.apply(null, vals) : null;
  }
  function minOf(arr, key){
    var vals = arr.map(function(s){ return s[key]; }).filter(function(v){ return typeof v === 'number' && isFinite(v); });
    return vals.length ? Math.min.apply(null, vals) : null;
  }
  function win(samples2, t0, t1){
    return (samples2 || []).filter(function(s){ return s && typeof s.t === 'number' && s.t >= t0 && s.t <= t1; });
  }
  var peaks = stepPeaks(samples, 'thighSep', 120);
  if(peaks && peaks.length >= 3){
    var steps = [];
    for(var i = 0; i < peaks.length - 1; i++){
      var w = win(samples, peaks[i].t, peaks[i + 1].t);
      steps.push({ n: i + 1, peakThigh: maxOf(w, 'thighAngle'), tightKnee: minOf(w, 'kneeNear'),
        lean: medOf(w, 'lean'), shin: medOf(w, 'shinReach'),
        secs: Math.round((peaks[i + 1].t - peaks[i].t) / 10) / 100 });
    }
    var times = steps.map(function(st){ return st.secs; }).filter(function(v){ return v > 0; });
    var mean = times.length ? times.reduce(function(a, b){ return a + b; }, 0) / times.length : null;
    var spread = (mean && times.length > 1) ? Math.round((Math.max.apply(null, times) - Math.min.apply(null, times)) / mean * 100) : null;
    return { source: 'steps', steps: steps, cycles: null,
      stepFreq: mean ? Math.round(10 / mean) / 10 : null, rhythmSpreadPct: spread };
  }
  var cyc = stepPeaks(samples, 'thighAngle', 200);
  if(cyc && cyc.length >= 3){
    var cycles = [];
    for(var j = 0; j < cyc.length - 1; j++){
      var cw = win(samples, cyc[j].t, cyc[j + 1].t);
      cycles.push({ n: j + 1, peakThigh: maxOf(cw, 'thighAngle'), tightKnee: minOf(cw, 'kneeNear'),
        secs: Math.round((cyc[j + 1].t - cyc[j].t) / 10) / 100 });
    }
    var ctimes = cycles.map(function(c){ return c.secs; }).filter(function(v){ return v > 0; });
    var cmean = ctimes.length ? ctimes.reduce(function(a, b){ return a + b; }, 0) / ctimes.length : null;
    return { source: 'cycles', steps: null, cycles: cycles,
      stepFreq: cmean ? Math.round(20 / cmean) / 10 : null, rhythmSpreadPct: null };
  }
  return null;
}
function buildDeepReport(reps, frames2count, opts){
  opts = opts || {};
  var faultCounts = {}, activities = [];
  reps.forEach(function(r){
    if(activities.indexOf(r.activity) === -1) activities.push(r.activity);
    Object.keys(r.tripCounts).forEach(function(k){ faultCounts[k] = (faultCounts[k] || 0) + r.tripCounts[k]; });
  });
  var faultList = Object.keys(faultCounts).map(function(check){
    /* v3.50.0: the shared feedback builder (see feedbackFor) — the
     * deep report resolves a fault the same way the live panel and
     * the photo path do. */
    var kb = feedbackFor(check) || null;
    var sev = faultCounts[check] * (1 + faultDeviation(check, reps));
    return { check: check, count: faultCounts[check], severity: Math.round(sev * 100) / 100,
      fault: kb ? kb.fault : (CHECK_LABEL[check] || check),
      cue: kb ? kb.cue : 'Work on this one rep at a time.',
      drill: kb ? kb.drill : 'See the Coaching guide for drills.',
      video: kb ? (kb.video || '') : '' };
  }).sort(function(a, b){ return (b.severity - a.severity) || (b.count - a.count); });
  var strengths = reps.filter(function(r){ return r.best >= 80; }).map(function(r, i){
    return 'Rep ' + (i + 1) + ' (' + (ACTIVITY_LABEL[r.activity] || r.activity) + '): held strong shape — best frame ~' + pct(r.best) + '%.';
  });
  if(!strengths.length) strengths = ['No rep scored 80% or higher — the fixes below are where the gains are.'];
  function medOf(samples, key){
    var vals = samples.map(function(f){ return f[key]; }).filter(function(v){ return typeof v === 'number'; });
    return vals.length ? Math.round(median(vals)) : null;
  }
  var measurements = reps.map(function(r, i){
    var lean = medOf(r.samples, 'lean'), knee = medOf(r.samples, 'kneeL');
    var line = 'Rep ' + (i + 1) + ' (' + (ACTIVITY_LABEL[r.activity] || r.activity) + '): ~' +
      Math.max(0, Math.round((r.endT - r.startT) / 1000)) + 's · best ~' + (r.best < 0 ? '—' : pct(r.best) + '%') +
      ' · worst ~' + (r.worst > 100 ? '—' : pct(r.worst) + '%');
    if(lean !== null) line += ' · trunk lean ~' + deg(lean) + '° (estimated)';
    if(knee !== null) line += ' · front knee ~' + deg(knee) + '° (estimated)';
    /* v3.23.0: stride rate, counted from this rep's own samples —
     * shown only when the samples were dense enough to count
     * honestly (uploads slowed for pose); live sessions and short
     * or flat reps simply show no rate rather than a guessed one. */
    if(r.activity === 'sprint' || r.activity === 'wicket-run' || r.activity === 'askip'){
      var rate = strideRate(r.samples);
      if(rate !== null) line += ' · stride rate ~' + rate.toFixed(1) + ' steps/s (measured)';
    }
    /* v3.31.0: first movement for a block start — measured from the
     * stored frames (see firstMovementMs); shown only when it could
     * actually be measured. Movement onset, never a gun reaction. */
    if(r.activity === 'block-start' && typeof r.firstMoveSecs === 'number')
      line += ' · first movement ~' + r.firstMoveSecs.toFixed(2) + 's after set (measured — movement onset, not a gun reaction)';
    /* v3.37.0: how deep THAT rep went, from the rep tick's own
     * deepest dip (recorded when the rep completed, never guessed
     * afterwards). A squat dip is shown as a share of full depth
     * (the 0.08 the Depth score uses); bench bar travel as a share
     * of a full press (the 0.15 the counter uses); a sit-up curl
     * in degrees, which is already a plain number. */
    if(typeof r.depth === 'number'){
      if(r.activity === 'squat') line += ' · deepest dip ~' + Math.round(floorS(r.depth, 0.08, 0.08)) + '% of full depth';
      else if(r.activity === 'bench') line += ' · bar travel ~' + Math.min(100, Math.round(r.depth / 0.15 * 100)) + '% of a full press';
      else if(r.activity === 'sit-up') line += ' · deepest curl ~' + Math.round(r.depth) + '°';
    }
    return line;
  });
  /* v3.50.0: per-step wicket breakdown — only for wicket-run /
   * A-skip reps, and only when the samples are dense enough to count
   * steps honestly (see wicketSteps). Never from the wicket count:
   * the app cannot see the wickets. */
  var wicketReps = reps.filter(function(r){ return r.activity === 'wicket-run' || r.activity === 'askip'; });
  var wicket = null;
  if(wicketReps.length){
    var allSamples = [];
    wicketReps.forEach(function(r){ allSamples = allSamples.concat(r.samples || []); });
    wicket = { steps: wicketSteps(allSamples),
      clips: (typeof AI.drill.clips === 'number') ? AI.drill.clips : null,
      spacingM: AI.drill.spacingM, count: AI.drill.count, heightCm: AI.drill.heightCm };
  }
  var span = reps.length ? Math.max(0, Math.round((reps[reps.length - 1].endT - reps[0].startT) / 1000)) : 0;
  /* v3.1.0: honest per-analysis quality summary. Says how much of
   * the clip was actually measurable, whether another person/object
   * was set aside by the subject lock, and — for clips — when the
   * athlete left the frame, so an empty tail is never silently
   * analysed as if the athlete were still there. */
  var qualityNote = '';
  var qual = opts.quality || null;
  if(qual && qual.sampled > 0){
    var pctMeas = Math.round(100 * qual.scored / Math.max(1, qual.sampled));
    qualityNote = 'Analysis quality: measured ' + qual.scored + ' of ' + qual.sampled +
      ' frames (' + pctMeas + '%). Pose was found in ' + qual.detected + ' frames.' +
      (typeof qual.jointsSeen === 'number' ? ' Joints seen: up to ' + qual.jointsSeen + '/33.' : '');
    if(qual.rejected > 0) qualityNote += ' ' + qual.rejected + ' frame' + (qual.rejected === 1 ? '' : 's') +
      ' showed someone/something else and ' + (qual.rejected === 1 ? 'was' : 'were') + ' set aside — the analysis stayed on your athlete.';
    if(qual.goneAt != null && qual.clipMode){
      var goneS = Math.round(qual.goneAt / 100) / 10;
      qualityNote += ' Your athlete left the frame at ~' + goneS + 's' +
        (qual.clipSecs ? ' of the ' + (Math.round(qual.clipSecs * 10) / 10) + 's clip' : '') +
        ' — only the part with the athlete in frame was measured.';
    }
    if(pctMeas < 40) qualityNote += ' That is a low yield — a higher, steadier camera a little further back usually measures far more of the start.';
  }
  /* v3.75.0: block-start checks per block-start rep, from the
   * stored frames (opts.frames, passed by runDeepAnalysis). Without
   * frames there is no set to measure, so the section stays empty
   * rather than guessing from drive samples alone. */
  var blockStarts = [];
  if(opts.frames && opts.frames.length){
    reps.forEach(function(r, i){
      if(r.activity === 'block-start')
        blockStarts.push({ rep: i + 1, checks: blockStartChecks(opts.frames, r) });
    });
  }
  return {
    reps: reps, faultList: faultList, strengths: strengths, measurements: measurements,
    blockStarts: blockStarts, blockFilmGuide: blockStarts.length ? BLOCK_FILM_GUIDE : '',
    wicket: wicket,
    qualityNote: qualityNote,
    totalReps: reps.length, spanSecs: span, ref: opts.ref || '',
    frames2count: frames2count || 0,
    best: opts.best || [], worst: opts.worst || null,
    videos: pickVideos({ faults: faultList, activities: activities }),
    /* v3.68.0: Form Score + phase cards, computed from the same
     * stored samples — no new measurement, no new data. */
    /* v4.0.2: low confidence = no score. Under 25% of sampled
     * frames measured (with a real sample), the Form Score is
     * withheld instead of dressing up a thin read as a number. */
    formScore: (function(){
      var fs = formScoreForReport({ reps: reps });
      if(qual && qual.sampled >= 20 && qual.scored / Math.max(1, qual.sampled) < 0.25)
        return { score: null, n: qual.scored, activity: fs.activity, metrics: [], reason: 'low-confidence' };
      return fs;
    })(),
    phaseCards: reps.map(function(r, i){
      return { rep: i + 1, activity: r.activity, cards: phaseCardsForRep(r) };
    }).filter(function(p){ return p.cards.length; }),
    refNote: opts.ref
      ? 'You gave this reference: "' + opts.ref + '" — times use it as context. Speeds are still approximate.'
      : 'No distance/time reference given — so no speed is reported. Add one above next time for calibrated measurements.',
    dualNote: (frames2count || 0) > 0
      ? 'Camera 2: ' + frames2count + ' frames reviewed. Its replay lives in Two cameras.'
      : 'One camera only — add Camera 2 for the other side.'
  };
}

/* ================= v3.68.0 — Form Score, phase cards, drill links,
 * form history, focus card, Q&A, delete =================
 * Design: ta-drivephase-research.md sections 3.1–3.10. Honesty rules
 * from that doc's section 4 apply to every function here:
 *  - The analyzer is RULE-BASED against published coaching bands —
 *    never a trained model, never claimed as one, anywhere.
 *  - Form Score is OUR transparent formula: the median of the rep's
 *    per-frame scoreFrame scores (never DrivePhase's formula, which
 *    is not public and not copied). The formula is shown on screen.
 *  - Phase cards are thirds of the rep BY TIME — never race
 *    distances; the screen says the camera can't see the 30 m mark.
 *  - Never invent stride length, speed, or ground-contact time.
 *  - No A-skips/B-skips, no in-app stopwatch, no subscriptions,
 *    no paywall, no cloud. On-device only.
 *  - A metric that cannot be measured shows as missing, never as
 *    a number. */
var FORM_SCORE_MIN_FRAMES = 10;
/* Activities whose scoreFrame is pure over the frame's own features.
 * Squat and sit-up score their depth/curl from live rep state
 * (AI.squat.dip / AI.situp.curl), so a stored sample cannot be
 * re-scored honestly after the fact — those reps never contribute
 * to a Form Score or a phase card. */
var PURE_SCORE_ACTIVITIES = { sprint: 1, drill: 1, moving: 1, 'block-start': 1, set: 1,
  hinge: 1, bench: 1, 'wicket-run': 1, askip: 1, 'arm-swing': 1 };
/* scoredFrames(rep): the rep's per-frame scores + per-metric values,
 * recomputed from the stored samples with the same scoreFrame the
 * live camera used. Frames that measured nothing score 0 and are
 * left out — a score only counts measured frames (the same bar the
 * clip markers already use: fr.score > 0). Null for activities
 * whose score cannot be recomputed from stored samples. */
function scoredFrames(rep){
  if(!rep || !PURE_SCORE_ACTIVITIES[rep.activity]) return null;
  var out = { scores: [], metrics: [[], [], []], labels: null };
  var samples = rep.samples || [];
  for(var i = 0; i < samples.length; i++){
    var s = samples[i];
    if(!s) continue;
    var sc = scoreFrame(rep.activity, s);
    if(typeof sc.score === 'number' && isFinite(sc.score) && sc.score > 0) out.scores.push(sc.score);
    if(sc.labels) out.labels = sc.labels;
    if(sc.metrics) for(var m = 0; m < 3; m++){
      if(typeof sc.metrics[m] === 'number' && isFinite(sc.metrics[m])) out.metrics[m].push(sc.metrics[m]);
    }
  }
  return out;
}
function metricMedians(sf){
  var out = [];
  for(var j = 0; j < 3; j++){
    if(sf.metrics[j].length) out.push({ label: (sf.labels && sf.labels[j]) || ('Metric ' + (j + 1)),
      score: Math.round(median(sf.metrics[j])) });
  }
  return out;
}
/* formScoreForRep(rep): one rep's Form Score — the MEDIAN of its
 * per-frame scores (the middle of the run, not the best frame).
 * Fewer than 10 scored frames -> no score, reason 'few-frames'.
 * A lift rep -> no score, reason 'lift'. */
function formScoreForRep(rep){
  var sf = scoredFrames(rep);
  if(!sf) return { score: null, n: 0, activity: rep ? rep.activity : null, metrics: [], reason: 'lift' };
  if(sf.scores.length < FORM_SCORE_MIN_FRAMES)
    return { score: null, n: sf.scores.length, activity: rep.activity, metrics: [], reason: 'few-frames' };
  return { score: Math.round(median(sf.scores)), n: sf.scores.length, activity: rep.activity,
    metrics: metricMedians(sf), reason: null };
}
/* formScoreForReport(report): one score per analysis — the median of
 * every scored frame across the analysis's runs. The three metric
 * scores come from the activity with the most scored frames, so the
 * labels always match one real activity. */
function formScoreForReport(report){
  var reps = (report && report.reps) || [];
  var allScores = [], domAct = null, domSf = null, domN = 0, total = 0;
  for(var i = 0; i < reps.length; i++){
    var sf = scoredFrames(reps[i]);
    if(!sf) continue;
    total += sf.scores.length;
    allScores = allScores.concat(sf.scores);
    if(sf.scores.length > domN){ domN = sf.scores.length; domAct = reps[i].activity; domSf = sf; }
  }
  if(total < FORM_SCORE_MIN_FRAMES)
    return { score: null, n: total, activity: domAct, metrics: [],
      reason: total === 0 ? 'no-runs' : 'few-frames' };
  return { score: Math.round(median(allScores)), n: total, activity: domAct,
    metrics: domSf ? metricMedians(domSf) : [], reason: null };
}
/* phaseCardsForRep(rep): Early / Middle / Late thirds BY TIME, plus a
 * Start card for a block-start rep. Each card: median metric scores
 * for that part, the worst trip in it, and its cue + drill. A part
 * with fewer than 3 scored frames is marked tooFew — shown as
 * "not enough clear frames", never as a number. Lifts get no phase
 * cards: they are not runs, and a fake phase would be invented. */
function phaseCard(name, label, samples, activity){
  var scores = [], metrics = [[], [], []], labels = null, trips = {};
  (samples || []).forEach(function(s){
    if(!s) return;
    var sc = scoreFrame(activity, s);
    if(typeof sc.score === 'number' && isFinite(sc.score) && sc.score > 0) scores.push(sc.score);
    if(sc.labels) labels = sc.labels;
    if(sc.metrics) for(var m = 0; m < 3; m++){
      if(typeof sc.metrics[m] === 'number' && isFinite(sc.metrics[m])) metrics[m].push(sc.metrics[m]);
    }
    if(sc.tripped) trips[sc.tripped] = (trips[sc.tripped] || 0) + 1;
  });
  var worst = null, worstCount = 0;
  Object.keys(trips).forEach(function(k){ if(trips[k] > worstCount){ worstCount = trips[k]; worst = k; } });
  var fb = worst ? feedbackFor(worst, activity) : null;
  var med = [];
  for(var j = 0; j < 3; j++){
    if(metrics[j].length) med.push({ label: (labels && labels[j]) || ('Metric ' + (j + 1)),
      score: Math.round(median(metrics[j])) });
  }
  return { name: name, label: label, n: scores.length,
    score: scores.length >= 3 ? Math.round(median(scores)) : null,
    metrics: med, worstTrip: worst,
    worstFault: fb ? fb.fault : null, cue: fb ? fb.cue : null, drill: fb ? fb.drill : null,
    tooFew: scores.length < 3 };
}
function phaseCardsForRep(rep){
  if(!rep || !rep.samples || !rep.samples.length) return [];
  var act = rep.activity;
  if(act === 'block-start' || act === 'set')
    return [phaseCard('Start', 'Start — out of the blocks', rep.samples, act)];
  if(act !== 'sprint' && act !== 'drill' && act !== 'moving' &&
     act !== 'wicket-run' && act !== 'askip') return [];
  var startT = rep.startT, endT = rep.endT;
  if(typeof startT !== 'number' || typeof endT !== 'number' || endT <= startT) return [];
  var span = endT - startT, b1 = startT + span / 3, b2 = startT + 2 * span / 3;
  var thirds = [[], [], []];
  rep.samples.forEach(function(s){
    if(!s || typeof s.t !== 'number') return;
    if(s.t < b1) thirds[0].push(s);
    else if(s.t < b2) thirds[1].push(s);
    else thirds[2].push(s);
  });
  return [
    phaseCard('Early', 'Early in the rep', thirds[0], act),
    phaseCard('Middle', 'Middle of the rep', thirds[1], act),
    phaseCard('Late', 'Late in the rep', thirds[2], act)
  ];
}
/* phaseCardHtml(c): one phase card as HTML. The honest label line
 * (thirds by time, not race distances) is rendered once per rep by
 * the caller, not here. */
function phaseCardHtml(c){
  var h = '<div class="phase-card"><strong>' + escHtml(c.label) + '</strong>';
  if(c.tooFew){
    h += '<p>Not enough clear frames in this part to score it.</p>';
  } else {
    if(c.score !== null) h += '<p>Score ' + c.score + ' — from ' + c.n + ' frames.</p>';
    if(c.metrics.length) h += '<p>' + c.metrics.map(function(m){ return escHtml(m.label) + ' ' + m.score; }).join(' · ') + '</p>';
    if(c.worstFault) h += '<p>Work on: ' + escHtml(c.worstFault) + ' — ' + escHtml(c.cue) + ' Drill: ' + escHtml(c.drill) + '.' + drillCardLinkHtml(c.drill, 'Open drill') + '</p>';
  }
  return h + '</div>';
}
/* formScoreHtml(fs): the Form Score block for the deep report and
 * the results card. The formula is written out in plain words, and
 * the too-few-frames case shows the honest line, never a number. */
function formScoreHtml(fs){
  if(!fs) return '';
  var h = '<h5>Form Score</h5>';
  if(fs.score !== null){
    h += '<p>Form Score (from your frames): <strong>' + fs.score + '</strong> — from ' + fs.n + ' measured frames.</p>';
    if(fs.metrics.length){
      var labels = fs.metrics.map(function(m){ return m.label; });
      var joined = labels.length > 1
        ? labels.slice(0, -1).join(', ') + ' and ' + labels[labels.length - 1]
        : labels[0];
      h += '<p>Your Form Score is the middle score of your measured frames. ' + escHtml(joined) + ' each count the same.</p>';
      h += '<p>' + fs.metrics.map(function(m){ return escHtml(m.label) + ' ' + m.score; }).join(' · ') + '</p>';
    } else {
      h += '<p>Your Form Score is the middle score of your measured frames. Each measured part counts the same.</p>';
    }
  } else if(fs.reason === 'low-confidence'){
    h += '<p>Low confidence — too few frames were measured clearly, so no Form Score this time. Film closer, side-on, whole body in frame, then scan again.</p>';
  } else if(fs.reason === 'lift'){
    h += '<p>No Form Score for lifts — the score comes from running frames, and this was a lift.</p>';
  } else {
    h += '<p>Not enough clear frames for a score — film side-on, steady, with the whole body in frame.</p>';
  }
  return h;
}

/* ---------- drill links: KB drill text -> exact workout card ---------- */
/* The KB drill is a prescription ("3 × 20 m wicket runs at relaxed
 * speed"), not a card title. Resolve it the same way search jumps
 * resolve cards: token-match the drill's own words against card
 * titles. A link only appears when at least 2 of the drill's words
 * match a card title AND at least half of the drill's words are
 * covered — "Wicket Runs — Max-Velocity Technique" matches "wicket
 * runs", but "Seated Hip Flexor Raise" does not match "seated arm
 * action" (one shared word). Words are counted once each, even when
 * a title repeats one: "Double-Arm or Single-Arm Hang" says "arm"
 * twice but that is still one shared word, so it never matches a
 * seated-arm drill. No match -> plain drill text, never a
 * guessed card. */
var DRILL_STOP = { x: 1, m: 1, cm: 1, s: 1, sec: 1, seconds: 1, second: 1, min: 1, minutes: 1,
  reps: 1, rep: 1, each: 1, side: 1, sides: 1, then: 1, and: 1, at: 1, the: 1, a: 1, an: 1,
  of: 1, to: 1, for: 1, with: 1, in: 1, on: 1, per: 1, up: 1, down: 1, fast: 1, slow: 1,
  relaxed: 1, speed: 1, full: 1, recovery: 1 };
function drillTokens(text){
  return String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter(function(tok){
    if(!tok || tok.length < 2) return false;
    if(/^[0-9]+$/.test(tok)) return false;
    if(DRILL_STOP[tok]) return false;
    return true;
  });
}
function resolveDrillCard(drill, cards){
  var dt = drillTokens(drill);
  if(!dt.length || !cards || !cards.length) return null;
  var best = null, bestScore = 0, bestTitleLen = 1e9;
  for(var i = 0; i < cards.length; i++){
    var c = cards[i];
    if(!c || !c.title) continue;
    var tt = drillTokens(c.title);
    if(!tt.length) continue;
    var shared = 0, seen = {};
    tt.forEach(function(tok){ if(!seen[tok] && dt.indexOf(tok) !== -1){ seen[tok] = 1; shared++; } });
    if(shared < 2) continue;
    if(shared / dt.length < 0.5) continue;
    if(shared > bestScore || (shared === bestScore && tt.length < bestTitleLen)){
      best = c; bestScore = shared; bestTitleLen = tt.length;
    }
  }
  return best;
}
var drillCardsOverride = null; /* tests only — a fixture card list */
function collectDrillCards(){
  if(drillCardsOverride) return drillCardsOverride;
  var out = [];
  try{
    var cards = document.querySelectorAll('article.workout-card');
    for(var i = 0; i < cards.length; i++){
      var card = cards[i];
      var h = card.querySelector ? card.querySelector('h3') : null;
      if(!h) continue;
      var view = '', level = '';
      var sec = card.closest ? card.closest('.view-section') : null;
      if(sec){ var m = /view-(\w+)/.exec(sec.className || ''); if(m) view = m[1]; }
      var panel = card.closest ? card.closest('.ev-level') : null;
      if(panel) level = panel.getAttribute('data-level-panel') || '';
      out.push({ id: card.id || '', title: h.textContent.trim(), view: view, level: level });
    }
  }catch(e){}
  return out;
}
/* drillCardLinkHtml(drill, label, extra): the "Open drill" button for
 * a drill string — or '' when no card matches honestly. extra is an
 * optional attribute string (the Focus card marks its link so the
 * tap counts as an open). */
function drillCardLinkHtml(drill, label, extra){
  var hit = resolveDrillCard(drill, collectDrillCards());
  if(!hit || !hit.id) return '';
  return ' <button type="button" class="ghost-control small ai-drill-link" data-drill-card="' +
    escHtml(hit.id) + '" data-drill-view="' + escHtml(hit.view) + '" data-drill-level="' + escHtml(hit.level) + '"' +
    (extra ? ' ' + extra : '') + '>' + escHtml(label || 'Open drill') + '</button>';
}

/* ---------- form history (Progress) + retest line ---------- */
var LS_FORM_HISTORY = 'trackAnalyzer.formHistory.v1';
function loadFormHistory(){
  try{
    var raw = localStorage.getItem(LS_FORM_HISTORY);
    var arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  }catch(e){ return []; }
}
function storeFormHistory(arr){
  try{ localStorage.setItem(LS_FORM_HISTORY, JSON.stringify(arr || [])); }catch(e){}
}
function buildFormHistoryEntry(report){
  var fs = formScoreForReport(report);
  if(!fs || fs.score === null) return null;
  var leanVals = [], kneeVals = [], rateSamples = [];
  (report.reps || []).forEach(function(r){
    (r.samples || []).forEach(function(s){
      if(!s) return;
      if(typeof s.lean === 'number' && isFinite(s.lean)) leanVals.push(s.lean);
      if(typeof s.kneeL === 'number' && isFinite(s.kneeL)) kneeVals.push(s.kneeL);
      if(r.activity === 'sprint' || r.activity === 'wicket-run' || r.activity === 'askip') rateSamples.push(s);
    });
  });
  return { t: Date.now(), activity: fs.activity, score: fs.score,
    lean: leanVals.length ? Math.round(median(leanVals)) : null,
    knee: kneeVals.length ? Math.round(median(kneeVals)) : null,
    rate: strideRate(rateSamples) };
}
function recordFormHistory(entry){
  if(!entry || typeof entry.score !== 'number') return null;
  var arr = loadFormHistory();
  var prev = arr[0] || null;
  arr.unshift(entry);
  arr = arr.slice(0, 20);
  storeFormHistory(arr);
  return { entry: entry, prev: prev };
}
function shortDayStr(t){
  try{ return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' }); }catch(e){ return ''; }
}
function formRetestLine(entry, prev){
  if(!entry || typeof entry.score !== 'number') return '';
  var act = ACTIVITY_LABEL[entry.activity] || entry.activity || 'run';
  if(!prev || typeof prev.score !== 'number')
    return 'First score — film again after your next session to see the change.';
  var d = entry.score - prev.score;
  var base = 'Form Score ' + entry.score + ' — ';
  if(d > 0) return base + 'up ' + d + ' since your last ' + act + ' on ' + shortDayStr(prev.t) + '.';
  if(d < 0) return base + 'down ' + Math.abs(d) + ' since your last ' + act + ' on ' + shortDayStr(prev.t) + '.';
  return base + 'same as your last ' + act + ' on ' + shortDayStr(prev.t) + '.';
}

/* ---------- focus card ---------- */
var LS_FOCUS = 'trackAnalyzer.focus.v1';
var FOCUS_RETEST_MS = 14 * 24 * 60 * 60 * 1000;
function loadFocus(){
  try{
    var raw = localStorage.getItem(LS_FOCUS);
    var o = raw ? JSON.parse(raw) : null;
    return o && o.check ? o : null;
  }catch(e){ return null; }
}
function saveFocus(o){ try{ localStorage.setItem(LS_FOCUS, JSON.stringify(o)); }catch(e){} }
function setFocusFromReport(report){
  var top = report && report.faultList && report.faultList[0];
  if(!top) return loadFocus();
  var cur = loadFocus();
  if(cur && cur.check === top.check){ saveFocus(cur); return cur; }
  var f = { check: top.check, fault: top.fault, cue: top.cue, drill: top.drill, since: Date.now(), opened: 0 };
  saveFocus(f);
  return f;
}
function bumpFocusOpened(){
  var f = loadFocus();
  if(!f) return 0;
  f.opened = (f.opened || 0) + 1;
  saveFocus(f);
  return f.opened;
}
function focusRetestDue(f, nowMs){
  if(!f || typeof f.since !== 'number') return false;
  return (nowMs === undefined ? Date.now() : nowMs) - f.since >= FOCUS_RETEST_MS;
}
function renderFocusCard(){
  var box = $('aiFocusCard'), body = $('aiFocusBody');
  if(!box || !body) return;
  var f = loadFocus();
  if(!f){
    body.innerHTML = '<p>No focus yet — finish a run and your top fix will show up here as the one thing to work on.</p>';
    box.hidden = false;
    return;
  }
  var html = '<p><strong>' + escHtml(f.fault) + '</strong> — ' + escHtml(f.cue) + '</p>' +
    '<p>Drill: ' + escHtml(f.drill) + '.' + drillCardLinkHtml(f.drill, 'Open drill', 'data-focus-open="1"') + '</p>' +
    '<p>Opened ' + (f.opened || 0) + ' time' + ((f.opened || 0) === 1 ? '' : 's') + ' from this card.</p>';
  if(focusRetestDue(f)) html += '<p><strong>Time to retest</strong> — film the same sprint from the same spot and see if the score moved.</p>';
  body.innerHTML = html;
  box.hidden = false;
}

/* ---------- rule-based Q&A ---------- */
/* Answers ONLY from the athlete's own on-device data (form history,
 * last session, deep report, Times bests) plus the coaching guide
 * (feedbackFor). No web search, no training-week writer, no medical
 * advice, no freeform memory. Anything it cannot answer from data
 * gets the honest refusal, never an invented answer. */
var QA_LIMITS = 'I can only answer from your own logs and the coaching guide in the app. I can\'t see the internet, I can\'t diagnose pain or injury, and I\'m not a coach.';
function answerQuestion(q, ctx){
  ctx = ctx || {};
  var s = String(q || '').toLowerCase().trim();
  if(!s) return 'Ask something about your own training — your last Form Score, your worst fault, a drill, or a best time.';
  if(/pain|hurt|injur|ache|sore|doctor|physio|clinic/.test(s))
    return 'I can\'t help with pain or injury — talk to your coach or a clinician. I only answer from your logs and the coaching guide.';
  if(/train\w* week|weekly plan|plan my|plan a week|schedule my|write.*week/.test(s))
    return 'I can\'t write a training week — your Weekly Plan tab already has your week. Ask me about a score, a fault, a drill or a best time instead.';
  if(/form score/.test(s)){
    var h = ctx.history || [];
    if(!h.length || typeof h[0].score !== 'number') return 'No Form Score yet — film a rep first and I\'ll have one to read back.';
    var line = 'Your last Form Score was ' + h[0].score + ' on ' + shortDayStr(h[0].t) + '.';
    if(h[1] && typeof h[1].score === 'number'){
      var d = h[0].score - h[1].score;
      line += d > 0 ? ' That is up ' + d + ' from the time before.'
        : d < 0 ? ' That is down ' + Math.abs(d) + ' from the time before.'
        : ' Same as the time before.';
    }
    return line;
  }
  if(/worst fault|top fix|work on|biggest|what.*fix|what.*wrong/.test(s)){
    var rep = ctx.deepReport;
    var top = rep && rep.faultList && rep.faultList[0];
    if(top) return 'Your top fix right now is ' + top.fault + ' — ' + top.cue + ' Drill: ' + top.drill + '.';
    var ls = ctx.lastSession;
    if(ls && ls.topFix) return 'Your last session\'s top fix was ' + ls.topFix + '.';
    return 'I don\'t have a fault on record yet — film a rep first.';
  }
  if(/best/.test(s)){
    var m = /(\d+)\s*m\b/.exec(s);
    if(m && ctx.bestTime){
      var best = ctx.bestTime(m[1]);
      if(best) return 'Your ' + m[1] + ' m best is ' + best + '.';
      return 'No ' + m[1] + ' m best logged in Times yet.';
    }
    return 'Tell me which distance — for example, "What is my 60 m best?"';
  }
  if(/drill/.test(s)){
    var map = { overstrid: 'overstride', early: 'earlyRise', arm: 'armCross', elbow: 'elbowShape',
      posture: 'tallPosture', tall: 'tallPosture', foot: 'footRecovery', heel: 'footRecovery',
      thigh: 'thighSep', knee: 'squatKnee', squat: 'squatDepth', hinge: 'hingeBack', hand: 'armSplit' };
    var found = null;
    Object.keys(map).forEach(function(w){ if(s.indexOf(w) !== -1 && !found) found = map[w]; });
    if(found){
      var fb = feedbackFor(found);
      if(fb) return 'For ' + fb.fault + ': ' + fb.cue + ' Drill: ' + fb.drill + '.';
    }
    return 'Tell me which fault — for example, "Which drill fixes overstriding?"';
  }
  if(/film|how to|set up|camera/.test(s))
    return BLOCK_FILM_GUIDE + ' One athlete, steady phone, one rep of 5–10 seconds.';
  if(/focus/.test(s)){
    var f = ctx.focus || null;
    if(f) return 'Your focus right now is ' + f.fault + ' — ' + f.cue + ' Drill: ' + f.drill + '.';
    return 'No focus set yet — film a rep first and your top fix becomes your focus.';
  }
  return 'I don\'t have that in your logs — I can only answer from your own logs and the coaching guide in the app.';
}
function qaContext(){
  var ctx = { history: loadFormHistory(), deepReport: AI.deepReport, focus: loadFocus() };
  try{
    var arr = loadLastSessions();
    ctx.lastSession = arr && arr[0] ? arr[0] : null;
  }catch(e){ ctx.lastSession = null; }
  ctx.bestTime = function(evId){
    try{
      if(!window.TrackTimes || !window.TrackTimes.bests) return null;
      var b = window.TrackTimes.bests(evId);
      if(!b || !b.pr) return null;
      var v = window.TrackTimes.fatOf ? window.TrackTimes.fatOf(b.pr) : b.pr.mark;
      if(typeof v === 'number') return v.toFixed(2) + 's';
      return String(v);
    }catch(e){ return null; }
  };
  return ctx;
}

/* ---------- one-tap delete of analyzer data ---------- */
function deleteAnalyzerData(){
  try{ localStorage.removeItem(LS_FORM_HISTORY); }catch(e){}
  try{ localStorage.removeItem(LS_LAST_SESSIONS); }catch(e){}
  try{ localStorage.removeItem(LS_FOCUS); }catch(e){}
  AI.deepReport = null; AI.lastSession = null;
  renderFocusCard(); renderLastSession(); renderLatestFix();
  if(window.TrackBlockStarts && window.TrackBlockStarts.clearAll){
    return window.TrackBlockStarts.clearAll().then(function(){ return true; });
  }
  return Promise.resolve(true);
}

/* ---------- frame data captured at record time (block-start clips) ---------- */
var FRAME_DATA_MAX = 600;
function getFrameData(){
  var frames = AI.deep.frames1 || [];
  if(!frames.length) return null;
  var step = frames.length > FRAME_DATA_MAX ? Math.ceil(frames.length / FRAME_DATA_MAX) : 1;
  var out = [];
  for(var i = 0; i < frames.length; i += step){
    var fr = frames[i];
    if(!fr || !fr.f) continue;
    out.push({ t: fr.t, score: typeof fr.score === 'number' ? Math.round(fr.score) : null,
      lean: typeof fr.f.lean === 'number' ? Math.round(fr.f.lean) : null,
      knee: typeof fr.f.kneeL === 'number' ? Math.round(fr.f.kneeL) : null,
      act: fr.activity || null, trip: fr.tripped || null });
  }
  return out.length ? out : null;
}

/* ---------- skeleton lock state for the HUD ---------- */
var LOCK_TEXT = {
  locked: 'Skeleton locked on you and following — green joints look good, red joints need work.',
  lost: 'Skeleton lost — step back into frame, full body in view.',
  searching: 'Looking for you — step into frame so the skeleton can lock on.',
  off: 'Skeleton: off — camera is off.' };
var lastLockText = '';
function updateLockState(){
  var el = $('aiLockState');
  if(!el) return;
  var text;
  if(AI.camOff) text = LOCK_TEXT.off;
  else if(!window.TrackRig) text = 'Skeleton: on — drawn straight from the camera.';
  else {
    var state = 'off';
    try{ state = window.TrackRig.getLockStateByCanvas($('aiSkelOverlay')) || 'off'; }catch(e){ state = 'off'; }
    text = LOCK_TEXT[state] || LOCK_TEXT.off;
  }
  if(text !== lastLockText){ lastLockText = text; el.textContent = text; }
}

function skelFaultJoints(check){
  var map = {
    overstride: [27, 28], earlyRise: [23, 24], armCross: [15, 16], elbowShape: [13, 14],
    tallPosture: [23, 24], footRecovery: [25, 26], thighSep: [25, 26], squatDepth: [25, 26],
    hingeBack: [23, 24], squatKnee: [25, 26], armSplit: [15, 16], armHeight: [15, 16]
  };
  return map[check] || [];
}
var SKEL_BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [0, 11], [0, 12]];
var SKEL_BONE_W = { '11,12': 5, '23,24': 5, '11,23': 5, '12,24': 5, '23,25': 5, '24,26': 5,
  '25,27': 4, '26,28': 4, '11,13': 4, '12,14': 4, '13,15': 3, '14,16': 3, '0,11': 3, '0,12': 3 };
function drawSkeleton(canvas, lm, faultJoints, bgImg){
  // Skeleton lines drawn ON the video/photo of the person — never a
  // separate stick-figure drawing, never 3D.
  // v3.31.0: the frame image finally goes UNDER the bones. Before
  // this the function cleared the canvas and drew only the skeleton,
  // so every deep-report skeleton canvas was a black box with a rig
  // floating in it — the owner's headline complaint ("black video
  // with the skeleton rig"). Callers that have a frame pass it as
  // bgImg; callers without one (live fallback) pass nothing and the
  // drawing is exactly as before.
  if(!canvas || !lm) return [];
  var ctx = canvas.getContext('2d');
  if(!ctx) return [];
  var w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  /* v3.33.0: bgImg can be an Image (deep-report photos) or a live
   * <video> (the live fallback in drawLiveSkeleton, when the rig
   * engine is missing) — a video reports videoWidth/videoHeight,
   * not naturalWidth/naturalHeight. Either way the frame goes under
   * the bones at the canvas's own size. */
  if(bgImg){
    var bw = bgImg.naturalWidth || bgImg.videoWidth || 0;
    var bh = bgImg.naturalHeight || bgImg.videoHeight || 0;
    if(bw > 0 && bh > 0){
      try{ ctx.drawImage(bgImg, 0, 0, w, h); }catch(e){}
    }
  }
  var sf = Math.max(0.75, Math.min(2, Math.min(w, h) / 320));
  var pts = {};
  Object.keys(lm).forEach(function(k){
    var pt = lm[k];
    if(!pt) return;
    var v = pt.v === undefined ? 1 : pt.v;
    if(v <= 0.35) return;
    pts[k] = { x: pt.x * w, y: pt.y * h, a: 0.35 + 0.65 * Math.min(1, (v - 0.35) / 0.5) };
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineCap = 'round';
  SKEL_BONES.forEach(function(b){
    if(pts[b[0]] && pts[b[1]]){
      ctx.globalAlpha = Math.min(pts[b[0]].a, pts[b[1]].a);
      ctx.lineWidth = (SKEL_BONE_W[b[0] + ',' + b[1]] || 3) * sf;
      ctx.beginPath(); ctx.moveTo(pts[b[0]].x, pts[b[0]].y); ctx.lineTo(pts[b[1]].x, pts[b[1]].y); ctx.stroke();
    }
  });
  var joints = [];
  Object.keys(pts).forEach(function(k){
    var idx = parseInt(k, 10);
    var isFault = (faultJoints || []).indexOf(idx) !== -1;
    ctx.globalAlpha = pts[k].a;
    ctx.beginPath();
    ctx.arc(pts[k].x, pts[k].y, (isFault ? 9 : ((idx === 27 || idx === 28 || idx === 15 || idx === 16) ? 4 : 5)) * sf, 0, Math.PI * 2);
    ctx.fillStyle = isFault ? '#ff5c5c' : '#3ddc97';
    ctx.fill();
    if(isFault){ ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 2 * sf; ctx.stroke(); }
    joints.push({ idx: idx, x: pts[k].x, y: pts[k].y, fault: isFault });
  });
  ctx.globalAlpha = 1;
  canvas._skelJoints = joints;
  return joints;
}
function bindSkelClick(canvas, faultInfo){
  if(!canvas) return;
  canvas.addEventListener('click', function(e){
    var rect = canvas.getBoundingClientRect();
    var cx = (e.clientX - rect.left) * canvas.width / Math.max(1, rect.width);
    var cy = (e.clientY - rect.top) * canvas.height / Math.max(1, rect.height);
    var joints = canvas._skelJoints || [], best = null, bestD = 1e9;
    joints.forEach(function(j){
      var d = Math.hypot(j.x - cx, j.y - cy);
      if(d < bestD){ bestD = d; best = j; }
    });
    var detail = $('aiSkelDetail');
    if(!detail) return;
    if(best && bestD < 30 && best.fault && faultInfo){
      detail.textContent = 'That joint: ' + faultInfo.fault + ' — Cue: ' + faultInfo.cue + ' Drill: ' + faultInfo.drill + '.';
    } else if(best && bestD < 30){
      detail.textContent = 'That joint looked good in this frame.';
    } else {
      detail.textContent = 'Tap a red joint to see its fix.';
    }
  });
}
/* v3.0.0: the skeleton canvases used to be a fixed 320x240 whatever
 * the frame's real shape — a 16:9 or portrait frame got a vertically
 * stretched skeleton whose joints sat in the wrong places next to
 * the photo. Each canvas now takes its frame's own aspect (capped
 * at 1280px wide, v3.33.0 — was 640) before the skeleton is drawn.
 * v3.31.0: module-level (was a closure inside renderDeepReport) so
 * the composite path is testable. */
function drawSkelOnFrame(canvas, url, lm, joints, faultInfo){
  if(!canvas) return;
  bindSkelClick(canvas, faultInfo);
  if(!lm) return;
  if(!url || typeof Image === 'undefined'){ drawSkeleton(canvas, lm, joints); return; }
  try{
    var im = new Image();
    im.onload = function(){
      if(im.naturalWidth > 0){
        /* v3.33.0: the rig canvas caps at 1280px wide, not 640 — the
         * captured photos are full-resolution now, and a 640px rig
         * drawn over a 1280px photo would upscale soft. 1280 stays
         * sharp at any phone display size while bounding canvas
         * memory. */
        var s = Math.min(1, 1280 / im.naturalWidth);
        canvas.width = Math.max(1, Math.round(im.naturalWidth * s));
        canvas.height = Math.max(1, Math.round(im.naturalHeight * s));
      }
      /* v3.31.0: the frame goes UNDER the skeleton. This function
       * is named drawSkelOnFrame and it sized the canvas from the
       * image — then never drew the image, so the canvas showed
       * only the rig on black. The image is the person; the bones
       * ride on top of it. */
      drawSkeleton(canvas, lm, joints, im);
    };
    im.onerror = function(){ drawSkeleton(canvas, lm, joints); };
    im.src = url;
  }catch(e){ drawSkeleton(canvas, lm, joints); }
}
function renderDeepReport(report){
  var box = $('aiDeepReport');
  if(!box) return;
  var html = '<h4>Your results — full clip</h4>';
  if(!report.reps.length){
    html += '<p>No full reps in this clip — the camera still watched. Do a full rep (move, then rest) and it will show up here.</p>';
  } else {
    html += '<p>' + report.totalReps + ' rep' + (report.totalReps === 1 ? '' : 's') + ' reviewed · ~' + report.spanSecs + 's of rep time.</p>';
    /* v3.68.0: Form Score at the top of the deep report — median of
     * the measured frames, formula in plain words, three metric
     * scores underneath; no score when too few frames were measured. */
    html += formScoreHtml(report.formScore);
    html += '<details><summary>More detail</summary><h5>Per-rep breakdown</h5><ul>' + report.measurements.map(function(m){ return '<li>' + escHtml(m) + '</li>'; }).join('') + '</ul>';
    /* v3.75.0: block-start checks — measured vs not measured, plain
     * cue on a warning, drill linked only when a real card matches. */
    if(report.blockStarts && report.blockStarts.length){
      html += '<h5>Block-start checks</h5>';
      report.blockStarts.forEach(function(bs){
        html += '<p>Rep ' + bs.rep + ' (block start)</p><ul>' + bs.checks.map(function(c){
          var line = '<li>' + escHtml(c.line);
          if(c.status === 'warn' && c.cue) line += ' Cue: “' + escHtml(c.cue) + '”';
          if(c.status === 'warn' && c.drill) line += ' Drill: ' + escHtml(c.drill) + '.' + drillCardLinkHtml(c.drill, 'Open drill');
          return line + '</li>';
        }).join('') + '</ul>';
      });
      if(report.blockFilmGuide) html += '<p class="ai-note">' + escHtml(report.blockFilmGuide) + '</p>';
    }
    /* v3.68.0: phase cards — Early / Middle / Late thirds BY TIME
     * (plus a Start card for block starts). The honest label line
     * sits right above them: these are not race distances. */
    if(report.phaseCards && report.phaseCards.length){
      html += '<h5>Parts of the rep</h5>';
      html += '<p>These are thirds of your rep by time, not race distances — the camera can\'t see where the 30 m mark is.</p>';
      report.phaseCards.forEach(function(pc){
        html += '<p>Rep ' + pc.rep + ' (' + escHtml(ACTIVITY_LABEL[pc.activity] || pc.activity) + ')</p>';
        html += '<div class="phase-cards">' + pc.cards.map(function(c){ return phaseCardHtml(c); }).join('') + '</div>';
      });
    }
  }
  /* v3.50.0: wicket / A-skip step breakdown. Steps are measured from
   * the clip's own frames — never from the wicket count, because the
   * app cannot see the wickets. */
  if(report.wicket){
    var w = report.wicket;
    html += '<h5>Wicket steps</h5>';
    if(w.spacingM) html += '<p>Wickets: ' + w.count + ' at ' + w.spacingM + ' m apart, ' + w.heightCm + ' cm high (your settings).</p>';
    else html += '<p>Wickets: spacing not entered — add it in the drill panel so the setup is on the record.</p>';
    var ws = w.steps;
    if(ws && ws.source === 'steps' && ws.steps && ws.steps.length){
      html += '<p>' + ws.steps.length + ' steps counted (measured from the clip).</p><ul>' + ws.steps.map(function(st){
        var line = 'Step ' + st.n + ': ' + st.secs.toFixed(2) + 's';
        if(st.peakThigh !== null) line += ' · knee lift ' + Math.round(st.peakThigh) + '° (good 60–85°)';
        if(st.tightKnee !== null) line += ' · tightest knee ' + Math.round(st.tightKnee) + '° (good 40° or less)';
        if(st.lean !== null) line += ' · lean ' + Math.round(st.lean) + '°';
        return '<li>' + escHtml(line) + '</li>';
      }).join('') + '</ul>';
      if(ws.stepFreq !== null) html += '<p>Step frequency: ~' + ws.stepFreq.toFixed(1) + ' steps a second (measured).</p>';
      if(ws.rhythmSpreadPct !== null) html += '<p>Rhythm: steps varied by ' + ws.rhythmSpreadPct + '% — ' + (ws.rhythmSpreadPct <= 10 ? 'steady.' : 'uneven — work on even steps.') + '</p>';
      var worstSteps = ws.steps.filter(function(st){ return (st.peakThigh !== null && st.peakThigh < 60) || (st.tightKnee !== null && st.tightKnee > 40); });
      if(worstSteps.length) html += '<p>Steps to fix first: ' + worstSteps.map(function(st){ return 'step ' + st.n; }).join(', ') + ' — low knee lift or a leg that stayed long.</p>';
    } else if(ws && ws.source === 'cycles' && ws.cycles && ws.cycles.length){
      html += '<p>Far leg was hidden in this clip, so steps are counted by stride cycle (one cycle = two steps).</p><ul>' + ws.cycles.map(function(c){
        var line = 'Cycle ' + c.n + ': ' + c.secs.toFixed(2) + 's';
        if(c.peakThigh !== null) line += ' · knee lift ' + Math.round(c.peakThigh) + '° (good 60–85°)';
        if(c.tightKnee !== null) line += ' · tightest knee ' + Math.round(c.tightKnee) + '° (good 40° or less)';
        return '<li>' + escHtml(line) + '</li>';
      }).join('') + '</ul>';
      if(ws.stepFreq !== null) html += '<p>Step frequency: ~' + ws.stepFreq.toFixed(1) + ' steps a second (estimated — far leg hidden, steps assumed even).</p>';
      html += '<p>Rhythm: not measured — the far leg was hidden, so step-by-step timing is not honest from this clip.</p>';
    } else {
      html += '<p>Per-step breakdown needs a slowed clip — the live camera samples too slowly to count steps honestly. Film or upload the run as a clip and the steps will show here.</p>';
    }
    if(typeof w.clips === 'number') html += '<p>Wickets clipped: ' + w.clips + ' (you counted these — the camera cannot see the wickets).</p>';
    else html += '<p>Wickets clipped: not entered — count them after the run, in the summary below.</p>';
  }
  html += (report.reps.length ? '</details>' : '') + '<h5>What looked good</h5><ul>' + report.strengths.map(function(x){ return '<li>' + escHtml(x) + '</li>'; }).join('') + '</ul>';
  if(report.faultList.length){
    /* v3.68.0: every fault row links its drill to the exact card
     * when the drill resolves honestly; no match -> plain text. */
    html += '<h5>Fixes, with cue + drill</h5><ul>' + report.faultList.map(function(f){
      return '<li><strong>' + escHtml(f.fault) + '</strong> (×' + f.count + ') — Cue: “' + escHtml(f.cue) + '” Drill: ' + escHtml(f.drill) + '.' + drillCardLinkHtml(f.drill, 'Open drill') + '</li>';
    }).join('') + '</ul>';
  } else {
    html += '<h5>Fixes</h5><p>No repeated fault stood out in this clip.</p>';
  }
  if(report.qualityNote) html += '<p class="ai-note">' + escHtml(report.qualityNote) + '</p>';
  html += '<p class="ai-note">' + escHtml(report.refNote) + '</p>';
  html += '<p class="ai-note">' + escHtml(report.dualNote) + '</p>';
  if(report.best.length){
    var b = report.best[0];
    html += '<h5>Best frame</h5><div class="ai-frame-skel"><figure><img src="' + b.url + '" alt="Best frame"><figcaption>' +
      escHtml(ACTIVITY_LABEL[b.activity] || b.activity) + ' · ~' + pct(b.score) + '%</figcaption></figure>' +
      '<canvas id="deepSkelBest" width="320" height="240"></canvas></div>';
  }
  if(report.worst){
    html += '<h5>Worst frame</h5><div class="ai-frame-skel"><figure><img src="' + report.worst.url + '" alt="Worst frame"><figcaption>' +
      escHtml(worstCaption(report.worst)) + '</figcaption></figure>' +
      '<canvas id="deepSkelWorst" width="320" height="240"></canvas></div>';
  }
  /* v3.33.0: the set position as its own photo — the last still set
   * frame before the drive, the same frame the first-movement
   * number uses as its baseline. One photo per block start that
   * has one; a start with no set frames shows nothing, never a
   * neighbour's photo. The rig canvas rides on the frame, like the
   * Best/Worst photos above. */
  var setReps = (report.reps || []).filter(function(r){ return r && r.activity === 'block-start' && r.setFrame; });
  if(setReps.length){
    html += '<h5>Set position</h5>';
    setReps.forEach(function(r, i){
      var cap = 'Set position (rep ' + (report.reps.indexOf(r) + 1) + ') — still, before the drive';
      if(typeof r.firstMoveSecs === 'number') cap += ' · first movement ~' + r.firstMoveSecs.toFixed(2) + 's after this frame';
      html += '<div class="ai-frame-skel"><figure><img src="' + r.setFrame.url + '" alt="Set position"><figcaption>' +
        escHtml(cap) + '</figcaption></figure>' +
        '<canvas id="deepSkelSet' + i + '" width="320" height="240"></canvas></div>';
    });
  }
  if(report.faultList.length){
    var top = report.faultList.slice(0, 2);
    html += '<h5>Skeleton — where the fix is</h5>';
    top.forEach(function(f, i){
      html += '<p><strong>' + escHtml(f.fault) + '</strong> — red joint, tap it for the fix.</p>' +
        '<canvas id="deepSkelFault' + i + '" width="320" height="240"></canvas>';
    });
  }
  if(report.faultList.length){
    html += '<p class="ai-note">Skeleton lines on you. Red = joint to fix, green = joint that looked good.</p>';
    html += '<p id="aiSkelDetail" class="ai-note">Tap a red joint to see its fix.</p>';
  }
  if(report.videos.length){
    html += '<h5>Videos to watch</h5><ul>' + report.videos.map(function(v){
      return '<li><a href="' + escHtml(v.video) + '" target="_blank" rel="noopener">' + escHtml(v.title) + '</a><br>' +
        escHtml(v.reason) + '</li>';
    }).join('') + '</ul>';
  }
  box.innerHTML = html;
  var topFault = report.faultList[0] || null;
  var topJoints = topFault ? skelFaultJoints(topFault.check) : [];
  var bestLm = report.best.length ? report.best[0].lm : null;
  var worstLm = report.worst ? report.worst.lm : null;
  var bestUrl = report.best.length ? report.best[0].url : null;
  var worstUrl = report.worst ? report.worst.url : null;
  drawSkelOnFrame($('deepSkelBest'), bestUrl, bestLm, topJoints, topFault);
  drawSkelOnFrame($('deepSkelWorst'), worstUrl, worstLm, topJoints, topFault);
  /* v3.33.0: the set-position photos get their rigs too — no fault
   * joints highlighted (this is the set, not a fault frame). */
  setReps.forEach(function(r, i){
    drawSkelOnFrame($('deepSkelSet' + i), r.setFrame.url, r.setFrame.lm, [], null);
  });
  (report.faultList.slice(0, 2)).forEach(function(f, i){
    drawSkelOnFrame($('deepSkelFault' + i), worstUrl || bestUrl, worstLm || bestLm, skelFaultJoints(f.check), f);
  });
}
function runDeepAnalysis(){
  showEl($('aiAnalyzing'), true);
  var aBarReset = $('aiAnalyzeBar'); if(aBarReset) aBarReset.style.width = '0%';
  var frames1 = AI.deep.frames1.slice();
  var frames2count = AI.deep.frames2.length;
  var ref = ($('aiReference') && $('aiReference').value || '').trim();
  var state = { reps: [], cur: null };
  var idx = 0;
  return new Promise(function(resolve){
    function step(){
      var end = Math.min(frames1.length, idx + 60);
      for(; idx < end; idx++) absorbFrame(state, frames1[idx]);
      /* v2.9.0: the progress bar element existed since v2.2.0 but no
       * code ever set its width — it sat at 0% for the whole review.
       * Drive it (and the % in the status line) from real frame counts. */
      var doneCount = Math.min(idx, frames1.length);
      var pct = frames1.length ? Math.round(doneCount / frames1.length * 100) : 100;
      setText('aiAnalyzeStatus', 'Reviewing frame ' + doneCount + ' of ' + frames1.length + ' (' + pct + '%)…');
      var aBar = $('aiAnalyzeBar'); if(aBar) aBar.style.width = pct + '%';
      setText('aiAnalyzeDetail', 'Reps found so far: ' + state.reps.length + '. Camera 2 frames: ' + frames2count + '.');
      if(idx < frames1.length){ setTimeout(step, 0); return; }
      /* v3.2.0: validate once, then every surface counts from this
       * same list — summary included (via syncSessionReps). */
      state.reps = validateSegments(state.reps);
      syncSessionReps(state.reps);
      /* v3.31.0: first movement for each block start, measured from
       * the stored frames (see firstMovementMs). Silent when it
       * cannot be measured — never guessed. */
      state.reps.forEach(function(rep){
        if(rep.activity === 'block-start'){
          var fm = firstMovementMs(frames1, rep);
          if(fm !== null) rep.firstMoveSecs = fm;
        }
      });
      /* v3.33.0: set-position photo for each block start — the last
       * still set frame before the drive, the same frame the
       * first-movement number above uses as its baseline. Silent
       * when none was captured (a start with no set frames). */
      attachSetFrames(state.reps, AI.deep.setFrames);
      var vidEl = $('aiVideo');
      /* v3.2.0: for a clip, the summary's "Time" is the CLIP's length,
       * not the wall-clock time the phone spent processing it. */
      if(AI.lastSession && AI.clipMode && vidEl && isFinite(vidEl.duration) && vidEl.duration > 0)
        AI.lastSession.clipMs = Math.round(vidEl.duration * 1000);
      var report = buildDeepReport(state.reps, frames2count, {
        ref: ref, frames: frames1, /* v3.75.0 block-start checks */
        best: AI.lastSession ? AI.lastSession.bestFrames : [],
        worst: AI.deep.worst,
        quality: AI.quality ? {
          sampled: AI.quality.sampled, detected: AI.quality.detected,
          accepted: AI.quality.accepted, rejected: AI.quality.rejected,
          scored: AI.quality.scored, jointsSeen: AI.quality.jointsSeen || 0, goneAt: AI.subjectGoneAt,
          clipMode: AI.clipMode,
          clipSecs: (vidEl && isFinite(vidEl.duration)) ? vidEl.duration : null
        } : null
      });
      AI.deepReport = report;
      renderDeepReport(report);
      showEl($('aiAnalyzing'), false);
      resolve(report);
    }
    step();
  });
}
/* v4.11.9: live measurements snapshot taken before a recorded clip
 * is handed to the uploaded-clip scan (which clears them). Restored
 * only if that scan cannot read the clip or finds nobody. */
function restoreLiveFallback(){
  var fb=AI.liveFallback;
  if(!fb || !fb.deep || !fb.deep.frames1 || !fb.deep.frames1.length) return false;
  AI.liveFallback=null;
  AI.deep=fb.deep; AI.session=fb.session; AI.quality=fb.quality;
  AI.lastSession=fb.session;
  /* Live frame times are wall-clock: leave clip mode so markers and
   * moments line up from the session start, keep clip for replay. */
  AI.clipMode=false; AI.replayClip=true;
  return true;
}
function stopAndAnalyze(){
  if(!AI.running && AI.mode !== 'coaching') return;
  if(AI.clipMode) announce('Clip analysis finished.');
  AI.lastSession = AI.session;
  /* v4.11.6 solo starter recording: hand the recorded clip to the
   * uploaded-clip frame-by-frame scan instead of scoring only the
   * live 150ms samples. No recorder (unsupported browser) falls
   * through to the live analysis below, plainly. */
  /* v4.11.9: EVERY solo recording analyzes like an uploaded clip —
   * plain Record button and hand sign too, not only starter/voice.
   * Before, those scored only the live 150ms samples. */
  var soloFrame = !!(!AI.clipMode && AI.recorder);
  AI.soloFrameAnalyze = false;
  AI.soloAutoStopEnabled = false;
  if(soloFrame){
    /* Manual stop before the gun cancels the starter — no late gun
     * into a finished recording. After the gun the starter is done
     * and the voice toggle stays ON for the next rep. */
    try{ if(window.TrackBlockStarts && window.TrackBlockStarts.starterRunning &&
             window.TrackBlockStarts.starterRunning())
           window.TrackBlockStarts.stopStarter('Starter stopped — recording stopped before the gun.'); }catch(e){}
    AI.pendingSoloFrameScan = true;
    AI.keepClip = true;
    stopAI();
    if(window.TrackVoiceCue) window.TrackVoiceCue('Analyzing');
    setText('aiSeeing', 'Recording stopped — analyzing frame by frame, then double-checking…');
    return;
  }
  /* v2.2.0: keep an uploaded clip playable after analysis (replay +
   * AI moments). v3.31.0: a live recording is kept the same way —
   * the solo recorder (startSoloRecording) has a clip to keep now. */
  AI.keepClip = AI.clipMode || !!AI.recorder || !!AI.replayClip;
  var deepSession=AI.sessionId||0;
  stopAI();
  finishLiveAnalysis(deepSession);
}
function finishLiveAnalysis(deepSession){
  if(window.TrackVoiceCue) window.TrackVoiceCue('Analyzing');
  runDeepAnalysis().then(function(){
    if(deepSession!==(AI.sessionId||0)-1 && AI.running) return; /* newer clip owns screen */
    /* v3.50.0: no clear rep this session — the Guide video panel
     * goes back to its idle prompt instead of sitting on "Finding
     * the best video…" forever. */
    if(!AI.lastGuideIssue) setGuideVideoState('idle');
    /* v3.68.0: record this analysis FIRST — the results card's
     * retest line reads form history, and the Focus card reads the
     * deep report's top fault. */
    saveLastSession();
    recordFormHistory(buildFormHistoryEntry(AI.deepReport));
    setFocusFromReport(AI.deepReport);
    renderFocusCard();
    renderSessionSummary(AI.lastSession);
    showEl($('aiSummary'), true);
    showEl($('aiSoloDoubleCheck'), true);
    var scr = $('aiSoloCheckResult'); if(scr) scr.textContent = '';
    /* v3.0.0: the self-check runs on every analysis, not just on tap —
     * a stricter second pass must agree before a fix reads as settled. */
    AI.selfCheck = verifySelfCheck(AI.deep.frames1, AI.deepReport);
    renderSelfCheck(AI.selfCheck);
    /* v3.31.0: replay helpers run for a recorded clip too, not just
     * uploads — the recorded clip is replayed the same way. clipMode
     * stays false for recordings (frame times are wall-clock), so
     * these gates use the separate replayClip flag. */
    if(AI.clipMode || AI.replayClip) setupReplayAutoSlow();
    notifyAnalysisDone();
    renderLastSession(true);
    if(AI.clipMode || AI.replayClip) renderClipMarkers();
    if(AI.clipMode || AI.replayClip) setupReplayRig();
    var s = $('aiSummary');
    if(s){
      s.classList.remove('reveal-pop'); void s.offsetWidth; s.classList.add('reveal-pop');
      s.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  });
}
/* v2.2.0: AI moments for an uploaded clip — the worst frame, the best
 * frame, and the first moment of each distinct fault, as seek buttons.
 * v3.2.0: frame times are clip-relative for uploads (0-based) and
 * wall-clock for live sessions; sessionBaseMs() picks the right base.
 * The old code always subtracted the wall-clock session start, which
 * sent every uploaded clip's moments to 0:00. */
function fmtClipTime(secs){
  var s = Math.max(0, Math.round(secs));
  return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
}
function renderClipMarkers(){
  var wrap = $('aiClipMarkers');
  if(!wrap) return;
  var frames = AI.deep.frames1 || [];
  var start = sessionBaseMs();
  var usable = frames.filter(function(fr){ return fr && fr.f && fr.score > 0; });
  if(!usable.length){ wrap.innerHTML = ''; showEl(wrap, false); return; }
  var worst = heldWorstFrame(frames), best = heldBestFrame(frames);
  var faultFirst = {};
  if(!best){
    best = usable[0];
    usable.forEach(function(fr){
      if(fr.score > best.score) best = fr;
    });
  }
  usable.forEach(function(fr){
    if(fr.tripped && !faultFirst[fr.tripped]) faultFirst[fr.tripped] = fr;
  });
  var markers = [];
  if(worst && worst.score < best.score) markers.push({ fr: worst, kind: 'fix', label: 'Needs work', detail: (CHECK_LABEL[worst.tripped] || worst.tripped || 'Lowest score') + ' · ~' + pct(worst.score) + '%' });
  markers.push({ fr: best, kind: 'good', label: 'Looks good here', detail: 'Best frame · ~' + pct(best.score) + '%' });
  Object.keys(faultFirst).forEach(function(check){
    if(faultFirst[check] === worst) return;
    markers.push({ fr: faultFirst[check], kind: 'fix', label: 'First: ' + (CHECK_LABEL[check] || check), detail: 'Fault first appears · ~' + pct(faultFirst[check].score) + '%' });
  });
  /* v3.0.0: fast segments get their own moment — replay auto-slows there. */
  var fastSegs = findFastSegments(frames, start);
  if(fastSegs.length){
    markers.push({ fr: { t: start + fastSegs[0].startSec * 1000 }, kind: 'fast', label: 'Fast part',
      detail: 'Moved too fast to track at full speed — replay auto-slows here' });
  }
  markers = markers.slice(0, 5).sort(function(a, b){ return a.fr.t - b.fr.t; });
  wrap.innerHTML = '<span class="ai-markers-label">AI moments — tap to jump:</span>' +
    markers.map(function(m){
      var t = Math.max(0, (m.fr.t - start) / 1000);
      return '<button class="ghost-control small" data-clip-moment="' + t.toFixed(2) + '" type="button">' +
        (m.kind === 'fix' ? '🔴 ' : m.kind === 'fast' ? '⚡ ' : '🟢 ') + fmtClipTime(t) + ' — ' + m.label + ' (' + m.detail + ')</button>';
    }).join('');
  showEl(wrap, true);
  wrap.querySelectorAll('[data-clip-moment]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var v = $('aiVideo');
      if(!v) return;
      try{ v.currentTime = parseFloat(btn.dataset.clipMoment); }catch(e){}
      var p = v.play(); if(p && p.catch) p.catch(function(){});
    });
  });
}
/* ================= AI self-check + auto slow-mo (v3.0.0) =================
 * SELF-CHECK. The v2.7.0 double-check re-ran the SAME deterministic
 * analysis on the SAME frames — it could only ever agree with itself,
 * so its "both checks agree" proved nothing. The v3.0.0 self-check is a
 * genuinely different second measurement of the stored frames:
 *   Pass A = the report itself (every tripped frame counts).
 *   Pass B = per-rep majority: a fault only counts for a rep when it
 *            tripped in at least 40% of that rep's measured frames.
 * A fault that is really there survives both aggregations; a marginal
 * one (a few scattered frames) does not — and then the honest answer
 * is "too close to call", not a confident fix. When both passes name
 * the same top fault, the fault's key angle (median over the reps that
 * produced it) must also match within tolerance. */
var SELF_CHECK_METRIC = { overstride: 'shinReach', earlyRise: 'lean', tallPosture: 'lean',
  hingeBack: 'lean', elbowShape: 'elbow', thighSep: 'thighSep',
  footRecovery: 'kneeMin', squatDepth: 'kneeMin', squatKnee: 'kneeMin' };
var SELF_CHECK_TOL = { overstride: 0.03, earlyRise: 6, tallPosture: 6, hingeBack: 6,
  elbowShape: 8, thighSep: 8, footRecovery: 8, squatDepth: 8, squatKnee: 8 };
function selfCheckPassA(report){
  var top = report && report.faultList && report.faultList[0];
  if(!top) return { topCheck: null, angle: null };
  var key = SELF_CHECK_METRIC[top.check];
  var angle = null;
  if(key){
    var samples = [];
    (report.reps || []).forEach(function(r){ if(r.tripCounts && r.tripCounts[top.check]) samples = samples.concat(r.samples || []); });
    angle = medianOfSamples(samples, key);
  }
  return { topCheck: top.check, angle: angle };
}
function selfCheckPassB(frames){
  var reps = segmentReps(frames || []);
  var votes = {}, angleSamples = {};
  reps.forEach(function(r){
    var denom = Math.max(1, (r.samples || []).length);
    Object.keys(r.tripCounts || {}).forEach(function(check){
      if(r.tripCounts[check] / denom >= 0.4){
        votes[check] = (votes[check] || 0) + 1;
        angleSamples[check] = (angleSamples[check] || []).concat(r.samples || []);
      }
    });
  });
  var top = null, best = 0;
  Object.keys(votes).forEach(function(c){ if(votes[c] > best){ best = votes[c]; top = c; } });
  if(!top) return { topCheck: null, angle: null };
  var key = SELF_CHECK_METRIC[top];
  return { topCheck: top, angle: key ? medianOfSamples(angleSamples[top] || [], key) : null };
}
function compareSelfCheck(a, b){
  if(!a.topCheck && !b.topCheck) return 'agree';
  if(!a.topCheck || !b.topCheck) return 'disagree';
  if(a.topCheck !== b.topCheck) return 'disagree';
  var tol = SELF_CHECK_TOL[a.topCheck];
  if(tol !== undefined && typeof a.angle === 'number' && typeof b.angle === 'number' &&
     Math.abs(a.angle - b.angle) > tol) return 'disagree';
  return 'agree';
}
function verifySelfCheck(frames, report){
  var a = selfCheckPassA(report), b = selfCheckPassB(frames);
  return { status: compareSelfCheck(a, b), topCheck: a.topCheck || b.topCheck || null,
    passA: a, passB: b,
    angleDelta: (typeof a.angle === 'number' && typeof b.angle === 'number') ? Math.abs(a.angle - b.angle) : null };
}
function renderSelfCheck(sc){
  var res = $('aiSoloCheckResult');
  if(!res || !sc) return;
  var nameA = sc.passA.topCheck ? (CHECK_LABEL[sc.passA.topCheck] || sc.passA.topCheck) : 'clean';
  var nameB = sc.passB.topCheck ? (CHECK_LABEL[sc.passB.topCheck] || sc.passB.topCheck) : 'clean';
  if(sc.status === 'agree' && sc.topCheck){
    var key = SELF_CHECK_METRIC[sc.topCheck];
    var detail = (key && sc.angleDelta !== null)
      ? ' Key angle matched within ' + (key === 'shinReach' ? sc.angleDelta.toFixed(2) : Math.round(sc.angleDelta) + '°') + '.'
      : '';
    res.textContent = 'AI double-checked ✓ — a second, stricter pass over your reps agrees: ' +
      (CHECK_LABEL[sc.topCheck] || sc.topCheck) + '.' + detail;
  } else if(sc.status === 'agree'){
    res.textContent = 'AI double-checked ✓ — a second, stricter pass agrees: no repeated fault stood out. Clean run.';
  } else {
    res.textContent = 'Too close to call — the double-check didn\u2019t agree (' + nameA + ' vs ' + nameB +
      '), so don\u2019t trust a single fix from this one. Film again side-on, full body in frame.';
  }
}
function soloDoubleCheck(){
  var res = $('aiSoloCheckResult');
  if(!AI.deepReport || !AI.deep.frames1.length){ if(res) res.textContent = 'Record a rep first, then double-check it.'; return; }
  var sc = verifySelfCheck(AI.deep.frames1, AI.deepReport);
  AI.selfCheck = sc;
  renderSelfCheck(sc);
}
/* AUTO SLOW-MO. A joint that jumps more than half a torso length
 * between two pose samples has moved too fast for the sampling rate to
 * track honestly (FAST_DISP, in torso units per sample interval). At
 * capture time the clip slows to 0.25x through such a stretch, which
 * gives the pose engine ~4x more samples of the same motion before it
 * is scored; in replay, fast segments and the worst-scoring moment
 * auto-slow with the reason on screen. Nothing here invents motion
 * data — displacement is measured between consecutive pose results. */
var FAST_DISP = 0.5;
var DISP_JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
function maxJointDisp(lmA, lmB){
  if(!lmA || !lmB) return 0;
  function mid(p, q){ return (p && q) ? { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } : null; }
  var sh = mid(lmB[11], lmB[12]), hip = mid(lmB[23], lmB[24]);
  if(!sh || !hip) return 0;
  var torso = Math.hypot(sh.x - hip.x, sh.y - hip.y);
  if(torso < 0.04) return 0;
  var max = 0;
  DISP_JOINTS.forEach(function(i){
    var a = lmA[i], b = lmB[i];
    if(!a || !b) return;
    if((a.visibility !== undefined && a.visibility <= 0.5) || (b.visibility !== undefined && b.visibility <= 0.5)) return;
    var d = Math.hypot(a.x - b.x, a.y - b.y) / torso;
    if(d > max) max = d;
  });
  return max;
}
function findFastSegments(frames, startT){
  var segs = [], cur = null, gap = 0;
  (frames || []).forEach(function(fr){
    if(!fr || typeof fr.disp !== 'number') return;
    if(cur && fr.t - cur.endT > 400){ if(cur.count >= 2) segs.push(cur); cur = null; gap = 0; }
    if(fr.disp > FAST_DISP){
      if(!cur) cur = { startT: fr.t, endT: fr.t, peak: fr.disp, count: 1 };
      else { cur.endT = fr.t; if(fr.disp > cur.peak) cur.peak = fr.disp; cur.count++; }
      gap = 0;
    } else if(cur){
      gap++;
      if(gap > 1){ if(cur.count >= 2) segs.push(cur); cur = null; gap = 0; }
    }
  });
  if(cur && cur.count >= 2) segs.push(cur);
  return segs.map(function(s){
    return { startSec: Math.max(0, (s.startT - startT) / 1000), endSec: Math.max(0, (s.endT - startT) / 1000),
      peak: s.peak, startT: s.startT, endT: s.endT };
  });
}
function showAutoSlowNote(text){
  var el = $('aiAutoSlowNote');
  if(el){ el.textContent = text; el.hidden = false; }
}
function hideAutoSlowNote(){
  var el = $('aiAutoSlowNote');
  if(el) el.hidden = true;
}
/* Replay watcher: while a reviewed clip plays back at normal speed,
 * slow it to 0.25x inside fast segments and around the worst-scoring
 * moment, and say why. If the user picks a speed themselves (slow
 * review), the watcher never fights them — it only engages from 1x. */
function setupReplayAutoSlow(){
  var v = $('aiVideo');
  if(!v) return;
  var frames = AI.deep.frames1 || [];
  var start = sessionBaseMs();
  var segs = findFastSegments(frames, start);
  AI.fastSegments = segs;
  /* v3.26.0: the worst moment is the HELD worst (worstReplayMoment),
   * the same frame the clip markers flag — never the raw minimum,
   * which a one-frame pose glitch could claim. Null when no held
   * fault exists, so replay never slows at an ordinary frame. */
  var worstMoment = worstReplayMoment(frames, start);
  var worstT = worstMoment ? worstMoment.sec : null;
  v.ontimeupdate = function(){
    /* v3.31.0: recorded clips auto-slow too (replayClip, not
     * clipMode — see stopAndAnalyze). */
    if(AI.running || !(AI.clipMode || AI.replayClip)) return;
    var t = v.currentTime || 0;
    var inFast = segs.some(function(s){ return t >= s.startSec - 0.15 && t <= s.endSec + 0.35; });
    var atWorst = worstT !== null && t >= worstT - 0.4 && t <= worstT + 0.8;
    if(AI.autoSlowOn && !v.paused && v.playbackRate === 1 && (inFast || atWorst)){
      v.playbackRate = 0.25; AI.replayAutoSlowed = true;
      showAutoSlowNote(inFast
        ? 'Slowed down — this part moved too fast to track at full speed.'
        : 'Slowed down — this is the moment that scored lowest, at quarter speed so you can see it.');
    } else if(AI.replayAutoSlowed && !inFast && !atWorst){
      v.playbackRate = 1; AI.replayAutoSlowed = false;
      hideAutoSlowNote();
    }
  };
}
function renderSessionSummary(s){
  if(!s) return;
  var secs = typeof s.clipMs === 'number' ? Math.round(s.clipMs / 1000)
    : Math.round((Date.now() - s.startedAt) / 1000);
  var repsHtml = Object.keys(s.reps).length
    ? Object.keys(s.reps).map(function(k){ return '<div class="ai-sum-row"><span>' + (ACTIVITY_LABEL[k] || k) + '</span><span>' + s.reps[k] + '</span></div>'; }).join('')
    : '<p>No full reps yet — do a rep and it will show up here.</p>';
  var faults = Object.keys(s.faultCounts).sort(function(a, b){ return s.faultCounts[b] - s.faultCounts[a]; });
  /* v3.68.0: every top-fault row names its drill and links the exact
   * card when the drill resolves honestly; no match -> plain text. */
  var faultsHtml = faults.length
    ? faults.map(function(k){
        var fb = feedbackFor(k);
        var link = fb && fb.drill ? drillCardLinkHtml(fb.drill, 'Open drill') : '';
        return '<div class="ai-sum-row"><span>' + k + '</span><span>×' + s.faultCounts[k] + '</span></div>' +
          (fb && fb.drill ? '<p class="ai-note">Drill: ' + escHtml(fb.drill) + '.' + link + '</p>' : '');
      }).join('')
    : '<p>No repeated faults — nice.</p>';
  var fixesHtml = s.fixes.length ? '<ul>' + s.fixes.map(function(f){ return '<li>' + f + '</li>'; }).join('') + '</ul>' : '<p>No fixes yet.</p>';
  var framesHtml = s.bestFrames.length
    ? '<div class="ai-best-frames">' + s.bestFrames.map(function(fr){ return '<figure><img src="' + fr.url + '" alt="Best frame"><figcaption>' + (ACTIVITY_LABEL[fr.activity] || fr.activity) + ' · ' + pct(fr.score) + '%</figcaption></figure>'; }).join('') + '</div>'
    : '<p>No best frames yet — finish a rep and they will show up here.</p>';
  /* v3.50.0: wicket clips — the camera cannot see the wickets, so
   * the athlete counts clipped wickets after the run. Entering a
   * number stores it and refreshes the deep report's wicket line. */
  var clipsHtml = '';
  if(AI.drill.mode === 'wickets'){
    clipsHtml = '<h4>Wickets clipped</h4><p>The camera cannot see the wickets — count them yourself after the run.</p>' +
      '<label>How many wickets did you clip? <input id="drillClipsInput" type="number" inputmode="numeric" min="0" max="21" value="' +
      (typeof AI.drill.clips === 'number' ? AI.drill.clips : '') + '" placeholder="0"></label>';
  }
  var body = $('aiSummaryBody');
  setText('aiRepCount', String(totalReps(s))); /* same number as the summary */
  if(body) body.innerHTML =
    '<p>Time: ' + Math.floor(secs / 60) + 'm ' + (secs % 60) + 's · Total reps: ' + totalReps(s) + '</p>' +
    /* v3.68.0: Form Score + retest line at the top of the results
     * card — the same score as the deep report, compared with the
     * last analysis in form history. */
    (function(){
      if(!AI.deepReport || !AI.deepReport.formScore || AI.deepReport.formScore.score === null) return '';
      var h = '<h4>Form Score</h4><p>Form Score (from your frames): <strong>' + AI.deepReport.formScore.score + '</strong></p>';
      var hist = loadFormHistory();
      if(hist.length) h += '<p>' + escHtml(formRetestLine(hist[0], hist[1] || null)) + '</p>';
      return h;
    })() +
    '<h4>Reps</h4>' + repsHtml +
    '<h4>Top faults</h4>' + faultsHtml +
    '<h4>Fixes given</h4>' + fixesHtml + clipsHtml +
    '<h4>Best frames</h4>' + framesHtml;
  var clipsInput = $('drillClipsInput');
  if(clipsInput) clipsInput.addEventListener('change', function(){
    var n = parseInt(clipsInput.value, 10);
    if(isFinite(n)) setDrillInputs({ clips: n });
    if(AI.deepReport && AI.deepReport.wicket){ AI.deepReport.wicket.clips = AI.drill.clips; renderDeepReport(AI.deepReport); }
  });
}

/* ================= Last session (v2.9.0) =================
 * Until now every session vanished on reload — a sprinter training
 * alone had no continuity between days. The most recent sessions
 * (last 20, v3.37.0 — was 5) now persist on-device: date, counted
 * reps, the best MEASURED frame score, and the top fix — nothing
 * estimated, nothing invented. The card shows the latest plus how
 * its best score compares with the session before it, and a trend
 * strip of the last 10 sessions' best frames, so a slow climb (or
 * slide) is visible at a glance. */
var LS_LAST_SESSIONS = 'trackAnalyzer.lastSession.v1';
function loadLastSessions(){
  try{
    var raw = localStorage.getItem(LS_LAST_SESSIONS);
    var arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  }catch(e){ return []; }
}
function storeLastSessionRecord(rec){
  if(!rec) return null;
  var arr = loadLastSessions();
  arr.unshift(rec);
  arr = arr.slice(0, 20); // v3.37.0: keep 20 sessions, not 5 — enough for a real trend
  try{ localStorage.setItem(LS_LAST_SESSIONS, JSON.stringify(arr)); }catch(e){}
  return rec;
}
function buildLastSessionRecord(){
  var s = AI.lastSession, rep = AI.deepReport;
  if(!s) return null;
  var total = totalReps(s);
  if(!total) return null; // no full reps — nothing truthful to record
  var best = null;
  (s.bestFrames || []).forEach(function(fr){
    if(typeof fr.score === 'number' && (best === null || fr.score > best)) best = fr.score;
  });
  var topFix = (rep && rep.faultList && rep.faultList[0]) ? rep.faultList[0].fault
    : (s.fixes && s.fixes[0] ? s.fixes[0] : null);
  var rec = { t: Date.now(), reps: {}, total: total, best: best, topFix: topFix };
  Object.keys(s.reps || {}).forEach(function(k){ if(s.reps[k] > 0) rec.reps[k] = s.reps[k]; });
  return rec;
}
function saveLastSession(){
  var rec = buildLastSessionRecord();
  if(rec) storeLastSessionRecord(rec);
  return rec;
}
function lastSessionDelta(r, prev){
  if(!prev || typeof r.best !== 'number' || typeof prev.best !== 'number') return '';
  var d = r.best - prev.best;
  if(d > 0) return ' — up ' + d + ' from last session';
  if(d < 0) return ' — down ' + Math.abs(d) + ' from last session';
  return ' — same best as last session';
}
function renderLastSession(skipLatest){
  var card = $('aiLastSession'), body = $('aiLastSessionBody');
  if(!card || !body) return;
  var arr = loadLastSessions();
  /* v3.2.0: right after a session finishes, that session is already
   * on screen in full under "Your results" — showing the same session
   * again in this card is the stacked duplication the owner filmed.
   * In that moment this card shows the session BEFORE it (or hides);
   * on a fresh visit it shows the latest, as before. */
  var title = $('aiLastSessionTitle');
  if(title) title.textContent = skipLatest ? '🕘 Previous session' : '🕘 Last session';
  var idx = skipLatest ? 1 : 0;
  if(!arr.length || !arr[idx]){
    if(skipLatest){ showEl(card, false); return; }
    showEl(card, true);
    body.innerHTML = '<p>No sessions yet — record a rep above and your last session will be saved here, on this device only.</p>';
    return;
  }
  showEl(card, true);
  var r = arr[idx], prev = arr[idx + 1];
  var d = new Date(r.t);
  var when = d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' · ' +
    d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  var acts = Object.keys(r.reps || {}).map(function(k){ return (ACTIVITY_LABEL[k] || k) + ' ×' + r.reps[k]; }).join(' · ');
  var html = '<p><strong>' + escHtml(when) + '</strong> — ' + r.total + ' rep' + (r.total === 1 ? '' : 's') + (acts ? ' (' + escHtml(acts) + ')' : '') + '</p>';
  if(typeof r.best === 'number') html += '<p>Best frame: <strong>' + pct(r.best) + '%</strong>' + escHtml(lastSessionDelta(r, prev)) + '</p>';
  if(r.topFix) html += '<p>Top fix: ' + escHtml(r.topFix) + '</p>';
  /* v3.37.0: the last 10 sessions' best frames as a trend strip —
   * one bar per session, oldest first. A session with no best
   * frame shows a flat slot, never a guessed bar. */
  if(arr.length > 1){
    var trend = arr.slice(0, 10).reverse();
    var bars = trend.map(function(x){
      var h = (typeof x.best === 'number') ? Math.max(2, Math.round(x.best / 100 * 24)) : 2;
      var col = (typeof x.best === 'number' && x.best >= 80) ? 'var(--good)' : 'var(--accent)';
      var tip = new Date(x.t).toLocaleDateString([], { month: 'short', day: 'numeric' }) +
        (typeof x.best === 'number' ? ' · best ' + x.best + '%' : ' · no best frame');
      return '<span title="' + escHtml(tip) + '" style="display:inline-block;width:10px;height:' + h + 'px;background:' + col + ';margin-right:3px;vertical-align:bottom"></span>';
    }).join('');
    html += '<p>Best-frame trend (last ' + trend.length + ' sessions):<br>' + bars + '</p>';
  }
  html += '<p class="ai-note">Saved on this device only — beat the best frame next session.</p>';
  body.innerHTML = html;
}

/* v4.11.6: Solo starter, same as Two cameras. Saying "record"/"start"
 * (or tapping Starter) auto-records first, then the starter runs; after
 * the gun, leaving the camera for a full 2s stops the recording and the
 * recorded clip is analyzed frame by frame like an uploaded clip, with
 * the automatic double-check. Auto-stop arms only after the gun, so
 * walking to the blocks during "get ready" can never cut the rep. */
var SOLO_AUTO_STOP_ARM_POLLS = 3, SOLO_AUTO_STOP_MISSING_MS = 2000, SOLO_AUTO_STOP_MIN_REC_MS = 3000;
function soloAutoStopStep(st, seen, now, recStartedAt){
  if(seen){
    st.seenPolls++;
    if(st.seenPolls >= SOLO_AUTO_STOP_ARM_POLLS) st.armed = true;
    st.missingSince = 0; st.counting = false;
    return '';
  }
  if(!st.armed || !st.exitArmed) return '';
  if(!st.missingSince){ st.missingSince = now; st.counting = true; return 'counting'; }
  st.counting = true;
  if(now - st.missingSince >= SOLO_AUTO_STOP_MISSING_MS &&
     now - recStartedAt >= SOLO_AUTO_STOP_MIN_REC_MS) return 'stop';
  return 'counting';
}
function soloAutoStopTick(seen){
  var st = AI.soloAutoStop;
  if(!st) return;
  var wasCounting = st.counting;
  var verdict = soloAutoStopStep(st, seen, Date.now(), AI.soloRecStartedAt || 0);
  if(verdict === 'stop'){
    AI.soloAutoStopEnabled = false;
    setText('aiSeeing', 'You left the camera — stopping and analyzing frame by frame…');
    stopAndAnalyze();
  } else if(verdict === 'counting'){
    var left = Math.max(1, Math.ceil((SOLO_AUTO_STOP_MISSING_MS - (Date.now() - st.missingSince)) / 1000));
    setText('aiSeeing', 'Out of the camera — stopping in ' + left + 's and analyzing. Step back in to keep recording.');
  } else if(wasCounting && seen){
    setText('aiSeeing', 'Recording… stops by itself when you leave the camera, then analyzes frame by frame. Or tap Stop recording.');
  }
}
function soloRecordState(){
  return { running: !!AI.running, mode: AI.mode, camOff: !!AI.camOff, clipMode: !!AI.clipMode,
    recording: !!(AI.running && !AI.clipMode && AI.recorder && AI.recorder.state === 'recording') };
}
function startSoloForStarter(){
  /* Idempotent: the starter polls this while the camera opens. */
  AI.soloAutoStopEnabled = true;
  AI.soloFrameAnalyze = true;
  if(AI.running && !AI.clipMode) return true;
  if(AI.clipMode) return false;
  if(AI.camOff){
    if(!AI.soloStarterCamAsked){ AI.soloStarterCamAsked = true; setSingleCamera(true); }
    return false;
  }
  if(AI.mode === 'watching' || AI.mode === 'idle'){
    startAI(AI.mode === 'watching', { announce: false });
    return !!(AI.running && !AI.clipMode);
  }
  return false;
}
function armSoloExitAutoStop(){
  if(AI.soloAutoStop) AI.soloAutoStop.exitArmed = true;
}
function disarmSoloExitAutoStop(){
  /* Record-only armed exit; when the starter then runs, exit must wait
   * for the gun again so walking to the blocks cannot cut the rep. */
  if(AI.soloAutoStop){ AI.soloAutoStop.exitArmed = false; AI.soloAutoStop.missingSince = 0; AI.soloAutoStop.counting = false; }
}

/* v3.31.0: solo-camera recording. Only the two-camera flow had a
 * MediaRecorder, so after Stop on a solo recording there was no clip
 * to replay — the preview went to the "Camera off" overlay on a black
 * card and the block start was gone. The live stream is now recorded
 * while it is analyzed, and the clip is attached for replay when
 * Stop lands. Same mime candidates as dualcam.js pickMime. */
function pickSoloMime(){
  if(typeof MediaRecorder === 'undefined') return '';
  var cands = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  for(var i = 0; i < cands.length; i++){
    try{ if(MediaRecorder.isTypeSupported(cands[i])) return cands[i]; }catch(e){}
  }
  return '';
}
function startSoloRecording(stream){
  if(!stream || AI.recorder) return;
  if(typeof MediaRecorder === 'undefined') return;
  try{
    var mime = pickSoloMime();
    var rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {});
    rec.ondataavailable = function(e){ if(e && e.data) AI.recChunks.push(e.data); };
    rec.onstop = function(){ attachRecordedClip(rec.mimeType); };
    AI.recChunks = [];
    AI.recSession = AI.session;
    rec.start(250);
    AI.recorder = rec;
    /* REC badge counts from the moment the recorder really rolls. */
    AI.soloRecStartedAt = Date.now();
    if(window.TrackCam) window.TrackCam.recBadgeStart('solo', ['aiRecTimer'], AI.soloRecStartedAt);
    if(window.TrackVoiceCue) window.TrackVoiceCue('Recording');
  }catch(e){ AI.recorder = null; }
}
function stopSoloRecording(){
  if(window.TrackCam) window.TrackCam.recBadgeStop('solo');
  var rec = AI.recorder;
  AI.recorder = null;
  if(!rec) return;
  AI.recordedSecs = AI.soloRecStartedAt ? (Date.now() - AI.soloRecStartedAt) / 1000 : 0;
  try{ if(rec.state === 'recording' || rec.state === 'paused') rec.stop(); }catch(e){}
}
function attachRecordedClip(mime){
  if(AI.recordedAttached) return;
  if(!AI.recChunks.length){
    if(AI.pendingSoloFrameScan){ AI.pendingSoloFrameScan = false; finishLiveAnalysis(AI.sessionId || 0); }
    return;
  }
  if(AI.lastSession && AI.lastSession !== AI.recSession){
    if(AI.pendingSoloFrameScan){ AI.pendingSoloFrameScan = false; finishLiveAnalysis(AI.sessionId || 0); }
    return;
  }
  var blob = null;
  try{ blob = new Blob(AI.recChunks, { type: mime || 'video/webm' }); }catch(e){
    if(AI.pendingSoloFrameScan){ AI.pendingSoloFrameScan = false; finishLiveAnalysis(AI.sessionId || 0); }
    return;
  }
  AI.recordedMime = mime || 'video/webm'; /* v3.50.0: the block-starts save path rebuilds this blob */
  var url = null;
  try{ url = URL.createObjectURL(blob); }catch(e){
    if(AI.pendingSoloFrameScan){ AI.pendingSoloFrameScan = false; finishLiveAnalysis(AI.sessionId || 0); }
    return;
  }
  if(!url){
    if(AI.pendingSoloFrameScan){ AI.pendingSoloFrameScan = false; finishLiveAnalysis(AI.sessionId || 0); }
    return;
  }
  AI.recordedUrl = url;
  AI.recordedAttached = true;
  if(window.TrackLibrary) window.TrackLibrary.saveClip(blob, 'Solo recording');
  /* v4.11.6 solo starter: analyze the recorded clip exactly like an
   * uploaded clip — paused frame-by-frame scan, then the automatic
   * double-check in stopAndAnalyze. keepRecording preserves the chunks
   * so "Save this video" still works after the scan. */
  if(AI.pendingSoloFrameScan){
    AI.pendingSoloFrameScan = false;
    AI.clipUrl = url;
    /* Snapshot live measurements before the clip scan clears them. */
    AI.liveFallback = { deep: AI.deep, session: AI.recSession || AI.session, quality: AI.quality };
    setText('aiSeeing', 'Analyzing your recorded clip frame by frame…');
    startAI(false, { clipUrl: url, announce: false, keepRecording: true, recorded: true });
    return;
  }
  AI.lastSession = AI.recSession;
  var v = $('aiVideo');
  if(!v) return;
  v.src = url;
  v.controls = true;
  v.muted = true;
  v.setAttribute('playsinline', '');
  showEl($('aiCamOff'), false);
  setGestureStatus('clipDone');
  AI.clipUrl = url;
  AI.replayClip = true;
  AI.keepClip = true;
  v.onloadedmetadata = function(){
    /* v3.2.0 shape rule, same as an uploaded clip: the preview card
     * takes the clip's own aspect, no letterboxed black bars. */
    var card = v.closest ? v.closest('.ai-preview-card') : null;
    if(card && v.videoWidth > 0 && v.videoHeight > 0)
      card.style.aspectRatio = v.videoWidth + ' / ' + v.videoHeight;
  };
  setupReplayAutoSlow();
  renderClipMarkers();
  setupReplayRig();
}
/* v3.31.0: replay rig. A kept clip used to replay with NO rig — the
 * pose interval stopped at Stop and clearLiveSkeleton() ran, so the
 * video played bare. While a kept clip (uploaded or recorded) plays
 * back, pose runs again on the video frames and the rig is drawn on
 * the person; pausing or ending clears it, so a frozen rig never
 * sits on a still frame. Pose's own callback already draws via
 * drawLiveSkeleton and gates scoring on AI.running, so replay never
 * scores — it only shows. */
/* Stored pose at time t: blends the two scan frames around t; null across a gap. */
function poseAt(frames, t){
  var a = null, b = null;
  for(var i = 0; i < frames.length; i++){
    var f = frames[i];
    if(!f.lm) continue;
    if(f.t <= t && (!a || f.t > a.t)) a = f;
    if(f.t >= t && (!b || f.t < b.t)) b = f;
  }
  if(a && b && b.t - a.t <= 0.2){
    var k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t), out = [];
    for(var j = 0; j < 33; j++){
      var p = a.lm[j], q = b.lm[j];
      if(p && q) out[j] = { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, visibility: Math.min(p.visibility === undefined ? 1 : p.visibility, q.visibility === undefined ? 1 : q.visibility) };
    }
    return out;
  }
  var n = a && t - a.t <= 0.05 ? a : (b && b.t - t <= 0.05 ? b : null);
  return n ? n.lm : null;
}
/* AI Photo from the scan itself: highest and lowest measured frames, each with its own pose. */
function makeScanPhotos(){
  var cv = $('aiVideo'), card = $('latestAiResults'), b = measuredBreakdown();
  if(!cv || !card || !b || AI.frameScan || AI.detectedClip !== cv.src) return;
  var box = $('aiScanPhotos');
  if(!box){ box = document.createElement('div'); box.id = 'aiScanPhotos'; card.appendChild(box); }
  box.innerHTML = '';
  var picks = [['Highest', b.best]], photos = [], chain = Promise.resolve();
  if(b.worst.t !== b.best.t) picks.push(['Lowest', b.worst]);
  var bones = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[27,31],[28,32]];
  picks.forEach(function(pick){
    chain = chain.then(function(){
      var t = pick[1].t;
      if(t === null) return;
      return seekClip(cv, t).then(function(ok){
        var lm = ok && poseAt(AI.detectedFrames || [], t);
        if(!lm || !cv.videoWidth) return;
        var c = document.createElement('canvas'); c.width = cv.videoWidth; c.height = cv.videoHeight;
        var g = c.getContext('2d'); g.drawImage(cv, 0, 0, c.width, c.height);
        function seen(i){ return lm[i] && !(lm[i].visibility < 0.5); }
        g.lineWidth = Math.max(2, c.width / 250); g.strokeStyle = '#fff';
        bones.forEach(function(e){
          if(!seen(e[0]) || !seen(e[1])) return;
          g.beginPath(); g.moveTo(lm[e[0]].x * c.width, lm[e[0]].y * c.height); g.lineTo(lm[e[1]].x * c.width, lm[e[1]].y * c.height); g.stroke();
        });
        var rec = (AI.measuredFrames || []).filter(function(r){ return r.t !== null && Math.abs(r.t - t) < 0.05; })[0];
        var caption = pick[0] + ' of ' + b.frames + ' measured frames · ' + t.toFixed(1) + 's · ' + pick[1].score + '%' +
          (rec && rec.tripped ? ' · needs work: ' + [].concat(rec.tripped).join(', ') : ' · no rule tripped') +
          (b.score === null ? ' · too few frames for a clip score' : '');
        var fig = document.createElement('figure'), img = document.createElement('img'), cap = document.createElement('figcaption');
        img.src = c.toDataURL('image/jpeg', 0.85); img.alt = caption; img.style.width = '100%'; cap.textContent = caption;
        fig.appendChild(img); fig.appendChild(cap); box.appendChild(fig);
        photos.push({ url: img.src, caption: caption }); card.hidden = false;
      });
    });
  });
  return chain.then(function(){ if(photos.length && window.TrackLibrary) window.TrackLibrary.addPhotos(photos); });
}
function setupReplayRig(){
  var v = $('aiVideo');
  if(!v || AI.replayRigBound) return;
  AI.replayRigBound = true;
  v.addEventListener('play', function(){
    if(AI.running) return;
    if(!(AI.clipMode || AI.replayClip || AI.recordedClipScan)) return;
    AI.subject = null; AI.subjectGoneAt = null; AI.prevDispLm = null;
    AI.trackState = { locked:false, misses:0, lastOkT:0 }; AI.emaLm = null; AI.roi = null; AI.poseTransforms = [];
    if(AI.replayRigTimer) clearInterval(AI.replayRigTimer);
    /* Scanned clip: draw the pose stored for this video time, so it cannot trail. */
    if(AI.detectedClip === v.src && (AI.detectedFrames || []).length){
      AI.replayRigTimer = setInterval(function(){
        if(!v.paused && !v.ended) drawLiveSkeleton(poseAt(AI.detectedFrames, v.currentTime));
      }, 16);
      return;
    }
    AI.replayRigTimer = setInterval(function(){
      if(!AI.poseA || v.paused || v.ended) return;
      if(typeof document !== 'undefined' && document.hidden) return;
      try{ sendAnalyzerPose(v); }catch(e){}
    }, 150);
  });
  v.addEventListener('pause', function(){
    if(AI.replayRigTimer){ clearInterval(AI.replayRigTimer); AI.replayRigTimer = null; }
    clearLiveSkeleton(); renderJointLabels([]);
  });
  v.addEventListener('ended', function(){
    if(AI.replayRigTimer){ clearInterval(AI.replayRigTimer); AI.replayRigTimer = null; }
    clearLiveSkeleton();
  });
}
function startAI(reuseStream, opts){
  if(AI.running) return;
  opts = opts || {};
  if(AI.camOff && !opts.clipUrl){ setText('aiSeeing', 'Camera is off — turn it on to record.'); return; }
  /* v2.2.0: release a previous kept clip before replacing it. */
  if(AI.clipUrl && AI.clipUrl !== (opts && opts.clipUrl)){ try{ URL.revokeObjectURL(AI.clipUrl); }catch(e){} AI.clipUrl = null; }
  AI.keepClip = false;
  AI.clipMode = !!(opts && opts.clipUrl);
  AI.recordedClipScan = !!(opts && opts.recorded);
  if(AI.clipMode && !AI.recordedClipScan) AI.liveFallback = null; /* upload: no live fallback */
  if(!AI.clipMode){ var pc = $('aiVideo') && $('aiVideo').closest ? $('aiVideo').closest('.ai-preview-card') : null; if(pc) pc.style.aspectRatio = ''; }
  AI.clipUrl = (opts && opts.clipUrl) || null;
  /* v4.0.2: new clip/recording clears ALL old results before scan. */
  clearAnalyzerResults(AI.clipMode ? 'Scanning clip — looking for the athlete…' : 'Scanning — looking for the athlete…');
  if(!AI.clipMode) showEl($('aiClipPlay'), false);
  AI.lastClassic = null; AI.lastTripped = null; AI.lastGuideIssue = '';
  /* v3.50.0: the Guide video panel resets with the session — the
   * last run's video must not linger through a new run. */
  setGuideVideoState('loading');
  renderClassicMetrics(null);
  AI.session = { startedAt: Date.now(), reps: {}, faultCounts: {}, fixes: [], bestFrames: [] };
  /* v3.50.0: a new session starts with no clipped-wicket count —
   * the count belongs to the run just finished. The drill mode and
   * its inputs (spacing, count, height, side, effort) are NOT reset
   * here: they persist like the Block Starts toggle. */
  AI.drill.clips = null;
  runway.photoSet = false;
  AI.deep = { frames1: [], frames2: [], worst: null, worstStreak: 0, worstStreakAct: null, bestStreak: 0, bestStreakAct: null,
    /* v3.33.0: set-position capture (see the AI.deep literal above). */ setCandidate: null, setFrames: [], setCanvas: null };
  AI.deepReport = null;
  /* v3.31.0: a new session starts with no recorder and no replay.
   * The previous recorded clip's URL was released by the clipUrl
   * revoke above, so the video element cannot keep showing it. */
  AI.recorder = null;
  if(window.TrackCam) window.TrackCam.recBadgeStop('solo');
  if(!(opts && opts.keepRecording)) AI.recChunks = [];
  AI.recSession = null;
  AI.soloAutoStop = { seenPolls: 0, armed: false, exitArmed: false, missingSince: 0, counting: false };
  AI.soloRecStartedAt = Date.now();
  AI.soloStarterCamAsked = false;
  AI.recordedUrl = null; AI.recordedAttached = false; AI.replayClip = false;
  if(AI.replayRigTimer){ clearInterval(AI.replayRigTimer); AI.replayRigTimer = null; }
  AI.replayRigBound = false;
  AI.prevDispLm = null; AI.lastDisp = null; AI.autoSlowed = false; AI.replayAutoSlowed = false; AI.fastSegments = [];
  hideAutoSlowNote();
  var dr = $('aiDeepReport'); if(dr) dr.innerHTML = '';
  AI.hist = []; AI.state = 'none'; AI.lastCallout = 0; AI.lastFixKey = '';
  AI.labelCand = null; AI.labelCandSince = 0; AI.startLocked = !!AI.blockMode;
  /* v3.1.0: fresh subject lock + quality counters per session. */
  AI.subject = null; AI.subjectGoneAt = null; AI.startDir = 0; AI.lastSetT = -1e9; AI.lastSitupT = -1e9; AI.lastFlatT = -1e9; AI.lastUprightT = -1e9; AI.pendingExitRep = null; // v3.42.0: the arrived-from-flat stamps reset with the bout
  /* v3.12.0: fresh facing memory per session/clip. */
  resetAIFacing();
  AI.quality = { sampled: 0, detected: 0, accepted: 0, rejected: 0, scored: 0, jointsSeen: 0 };
  AI.squat = { phase: 'up', dip: 0, base: null, samples: [] };
  AI.bench = { phase: 'up', dip: 0, base: null, samples: [] };
  AI.situp = { phase: 'flat', curl: 0, base: null, samples: [] };
  AI.mode = 'coaching';
  setText('aiRepCount', '0');
  setText('aiGood', '—'); setText('aiFix', '—');
  setText('aiScore', '—'); setText('aiCantSee', '—');
  var box = $('aiCallouts'); if(box) box.innerHTML = '';
  showEl($('aiLivePanel'), true);
  showEl($('aiSummary'), false);
  showEl($('aiSoloDoubleCheck'), false);
  showEl($('aiStartBtn'), false);
  var stopB=$('aiStopBtn'); if(stopB) stopB.textContent=AI.clipMode?'Stop scan':'Stop recording';
  showEl($('aiStopBtn'), true);
  showEl($('aiEndSessionBtn'), true);
  showEl($('aiCamOff'), false); // recording/clip — no off overlay
  /* v3.2.0: an uploaded clip gets its own state language — it is not
   * a recording and there are no hand gestures to stop it. */
  setGestureStatus(AI.clipMode ? 'clip' : 'coaching');
  setText('aiSeeing', AI.clipMode ? 'Scanning — loading clip…' : 'Scanning — starting camera…');
  var dual = getDual();
  var useDual = !!(dual && dual.connected && dual.localStream);
  AI.usingDual = useDual;
  function begin(){
    AI.running = true;
    if(!window.Pose){ setText('aiSeeing', 'Analyzer didn’t start — reload and try again.'); return; }
    if(opts.announce && !AI.clipMode){ if(window.TrackVoiceCue) window.TrackVoiceCue('Recording'); else announce('Recording has started.'); }
    /* v2.9.0: guard the constructor like startWatching does — a
     * half-loaded pose library used to throw here and leave a dead
     * "Starting camera…" with no explanation. */
    try{
      AI.poseA = makePose(function(res){ handlePoseAResult(res, true); });
    }catch(e){ setText('aiSeeing', 'Analyzer didn’t start — reload and try again.'); return; }
    if(AI.clipMode){
      var cv = $('aiVideo');
      if(cv){
        cv.srcObject = null;
        cv.src = AI.clipUrl;
        cv.controls = false; cv.playbackRate = 1; /* no scrubbing mid-scan */
        cv.muted = true;
        cv.setAttribute('playsinline', '');
        /* v2.7.1: iOS often rejects play() after the file picker (no user
         * gesture), freezing the clip on frame 0 — pose then sees a
         * motionless person and reports "Resting" with no score. Watch for
         * a stalled clip and offer a tap-to-play button (a tap IS a
         * gesture, so it always works on iOS). */
        AI.clipPlaying = false;
        var playBtn = $('aiClipPlay');
        var hidePlayBtn = function(){ showEl(playBtn, false); };
        var showPlayBtn = function(){
          if(AI.clipPlaying || !AI.running || !AI.clipMode) return;
          showEl(playBtn, true);
          setText('aiSeeing', 'Clip loaded — tap "Play clip" to run the analysis.');
        };
        var watchStall = function(){
          setTimeout(function(){
            if(cv.paused && !AI.clipPlaying && AI.running && AI.clipMode) showPlayBtn();
          }, 2500);
        };
        cv.onplaying = function(){ AI.clipPlaying = true; hidePlayBtn(); };
        cv.onended = function(){ if(AI.running && !AI.frameScan) stopAndAnalyze(); };
        cv.onerror = function(){ if(AI.running){
          if(restoreLiveFallback()){ setText('aiSeeing','Recorded clip could not be re-read — showing the live analysis instead.'); stopAndAnalyze(); return; }
          setText('aiSeeing','Could not play this clip format here — try MP4 (H.264). No score was made.'); stopAI(); } };
        AI.clipSecs = 0;
        cv.onloadedmetadata = function(){
          /* v3.2.0: the preview card takes the CLIP's own shape. The
           * fixed 4/3 card letterboxed a 16:9 clip into a giant black
           * box with the athlete (and rig) shrunk to the middle —
           * now the video and its skeleton overlay fill the frame. */
          var card = cv.closest ? cv.closest('.ai-preview-card') : null;
          if(card && cv.videoWidth > 0 && cv.videoHeight > 0)
            card.style.aspectRatio = cv.videoWidth + ' / ' + cv.videoHeight;
          /* v4.2.0: paused frame-by-frame scan of the whole clip.
           * v4.11.6: a just-recorded WebM can report Infinity duration
           * until seeked to the end once — do that, then scan. */
          hidePlayBtn(); AI.clipPlaying = true;
          window.TrackCam.clipDuration(cv, AI.recordedClipScan ? AI.recordedSecs : 0).then(function(secs){
            if(cv.src !== srcNow || !AI.running || !AI.clipMode || AI.frameScan) return;
            AI.clipSecs = secs; runFrameScan(cv);
          });
          var srcNow = cv.src;
        };
        if(playBtn) playBtn.onclick = function(){ hidePlayBtn(); runFrameScan(cv); };
        if(!AI.recordedClipScan && cv.readyState>=1 && isFinite(cv.duration) && cv.duration>0){ hidePlayBtn(); AI.clipPlaying=true; runFrameScan(cv); }
        // Same pipeline as a live recording: pose on every frame, deep
        // check at the end.
      }
      showEl($('aiPreview2Wrap'), false);
      setText('aiAngleTag', AI.recordedClipScan ? 'Recorded clip' : 'Uploaded clip');
    } else if(useDual && dual.remoteStream){
      /* v2.9.0: same constructor guard — if Camera 2's pose fails to
       * start, Camera 1 keeps analyzing instead of dying silently. */
      try{
        AI.poseB = makePose(function(res){
          var lm = res && res.poseLandmarks;
          if(lm && window.TrackRig && window.TrackRig.isHumanPose &&
             !window.TrackRig.isHumanPose(lm, window.TrackRig.maskSampler ? window.TrackRig.maskSampler(res.segmentationMask) : null,
               { stay: !!(AI.trackState && AI.trackState.locked) })) lm = null;
          if(lm && window.TrackRig && window.TrackRig.emaSmoothLandmarks)
            lm = window.TrackRig.emaSmoothLandmarks(AI.emaLm2 || null, lm, 0.5);
          AI.emaLm2 = lm || null;
          if(lm && !isAthleteSized(lm)) lm = null;
          // Skeleton rig, driven by Camera 2, drawn ON the person in the
          // Camera 2 video — never a separate drawing.
          drawLiveSkeleton2(lm || null);
          if(lm){
            var ef = extractAI(lm);
            if(ef && (!ef.missing || !ef.missing.length)){
              AI.deep.frames2.push({ t: frameNowMs(), activity: 'camera2', score: 0, tripped: null,
                f: { lean: ef.lean, kneeL: ef.kneeFront, kneeR: ef.kneeRear, elbow: ef.elbow, thighSep: ef.thighSep, shinReach: ef.shinReach } });
              if(AI.deep.frames2.length > 900) AI.deep.frames2.shift();
            }
          }
        });
      }catch(e){ /* Camera 1 continues on its own. */ }
      attachStream($('aiVideo'), dual.localStream);
      attachStream($('aiVideo2'), dual.remoteStream);
      showEl($('aiPreview2Wrap'), true);
      setText('aiAngleTag', dual.localLabel + ' view');
      setText('aiAngle2Tag', dual.remoteLabel + ' view');
    } else {
      showEl($('aiPreview2Wrap'), false);
      setText('aiAngleTag', 'Camera');
      /* v3.31.0: record the live stream while it is analyzed, so the
       * block start can be replayed after Stop instead of vanishing. */
      startSoloRecording(AI.ownStream);
    }
    var v1 = $('aiVideo'), v2 = $('aiVideo2');
    AI.timer = setInterval(function(){
      if(!AI.running) return;
      if(typeof document !== 'undefined' && document.hidden) return;
      if(v1 && v1.readyState >= 2 && AI.poseA && !AI.frameScan && !AI.scanFinishing) sendAnalyzerPose(v1);
      if(useDual && v2 && v2.readyState >= 2 && AI.poseB) AI.poseB.send({ image: v2 }).catch(function(){});
      /* v3.0.0 auto slow-mo at capture: a stretch that moved too fast
       * to track plays at 0.25x, giving the pose engine ~4x more
       * samples of the same motion before it is scored; the speed
       * restores itself when the motion settles. */
      if(AI.clipMode && v1 && !v1.paused){
        if(AI.autoSlowOn && typeof AI.lastDisp === 'number' && AI.lastDisp > FAST_DISP && v1.playbackRate === 1){
          v1.playbackRate = 0.25; AI.autoSlowed = true;
          showAutoSlowNote('Slowed down — this part moved too fast to track at full speed, so the clip is playing at quarter speed while the AI measures it.');
        } else if(AI.autoSlowed && (typeof AI.lastDisp !== 'number' || AI.lastDisp <= FAST_DISP)){
          v1.playbackRate = 1; AI.autoSlowed = false; hideAutoSlowNote();
        }
      }
    }, 150);
    setText('aiSeeing', AI.clipMode ? 'Scanning clip — analyzing…' : (useDual ? 'Scanning both cameras…' : 'Scanning — move into frame.'));
  }
  if(AI.clipMode){ begin(); return; }
  if(useDual){ begin(); return; }
  if(reuseStream && AI.ownStream){ attachStream($('aiVideo'), AI.ownStream); begin(); return; }
  openSingleCamera().then(function(stream){
    attachStream($('aiVideo'), stream);
    begin();
  }).catch(function(err){
    // Camera failed: back to idle with the buttons restored — never stuck
    // on a “Starting camera…” state with no camera.
    AI.mode = 'idle';
    showEl($('aiStartBtn'), true);
    showEl($('aiStopBtn'), false);
    showEl($('aiEndSessionBtn'), false);
    setGestureStatus('camerr');
    setText('aiSeeing', camErrorText(err));
  });
}

function stopAI(){
  AI.scanRunId=(AI.scanRunId||0)+1; AI.frameScan=false; AI.scanFinishing=false;
  AI.sessionId=(AI.sessionId||0)+1; AI.poseQueue=[];
  renderJointLabels([]); AI.lastJointLabels=[];
  AI.running = false; AI.mode = 'idle';
  clearInterval(AI.timer); AI.timer = null;
  clearInterval(AI.gesture.timer); AI.gesture.timer = null;
  AI.gesture.holdKind = ''; AI.gesture.holdCount = 0; setHoldBar(0);
  clearLiveSkeleton();
  /* v3.31.0: stop the solo recording — its onstop attaches the
   * recorded clip for replay. Runs before the video element is
   * touched below, so the attach can set the clip up first. */
  stopSoloRecording();
  if(AI.replayRigTimer){ clearInterval(AI.replayRigTimer); AI.replayRigTimer = null; }
  if(AI.ownStream){ AI.ownStream.getTracks().forEach(function(t){ t.stop(); }); AI.ownStream = null; }
  var v1 = $('aiVideo'); if(v1){ v1.srcObject = null; v1.onended = null;
    /* v2.2.0: an uploaded clip stays playable after analysis (with
     * controls + AI moments below it) instead of vanishing. The live
     * camera path still clears. v3.31.0: a recorded clip is kept the
     * same way — the old rule only kept uploads. */
    if((AI.clipMode || AI.replayClip) && AI.keepClip){
      v1.controls = true;
    } else {
      if(AI.clipMode) v1.removeAttribute('src');
    }
  }
  var v2 = $('aiVideo2'); if(v2) v2.srcObject = null;
  /* v3.31.0: revoke the clip URL only when nothing is kept. The old
   * rule revoked whenever clipMode was false — which would have
   * killed a recorded clip the moment it was attached. */
  if(AI.clipUrl && !AI.keepClip){ try{ URL.revokeObjectURL(AI.clipUrl); }catch(e){} AI.clipUrl = null; }
  if(!(AI.clipMode && AI.keepClip)) AI.clipMode = false;
  AI.keepClip = false;
  var slowBtn = $('aiSlowReview'); if(slowBtn) slowBtn.setAttribute('aria-pressed', 'false');
  /* v2.7.1: never leave the tap-to-play button stranded. */
  showEl($('aiClipPlay'), false);
  var sb = $('aiStartBtn'); if(sb){ sb.textContent = 'Start recording'; showEl(sb, true); }
  showEl($('aiStopBtn'), false);
  showEl($('aiEndSessionBtn'), false);
  /* v3.2.0: a kept clip stays on screen for replay — no "camera off"
   * overlay or status over the video the user is about to rewatch.
   * v3.31.0: a recorded clip counts as a kept clip too. */
  var keptClip = !!((AI.clipMode || AI.replayClip) && AI.lastSession);
  setGestureStatus(keptClip ? 'clipDone' : 'off');
  /* v2.1.8: stopping ends the camera too — sync the toggle so it
   * tells the truth (one tap turns it back on). */
  if(!AI.clipMode) AI.camOff = true;
  var camBtn = $('aiCamToggleBtn');
  if(camBtn){ camBtn.setAttribute('aria-pressed', 'false'); camBtn.textContent = 'Camera: off'; }
  showEl($('aiCamOff'), !keptClip);
}

function endSession(){
  if(AI.running){ stopAndAnalyze(); return; }
  if(AI.lastSession){
    renderSessionSummary(AI.lastSession);
    if(AI.deepReport) renderDeepReport(AI.deepReport);
    showEl($('aiSummary'), true);
    var sEl = $('aiSummary');
    if(sEl) sEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderKB(){
  var filter = $('aiKbFilter');
  var list = $('aiKbList');
  if(!filter || !list || !window.TrackKB) return;
  var cats = window.TrackKB.categories();
  if(!filter.options.length){
    filter.appendChild(new Option('All topics', 'all'));
    cats.forEach(function(c){ filter.appendChild(new Option(c, c)); });
  }
  var sel = filter.value || 'all';
  var entries = window.TrackKB.all.filter(function(e){ return sel === 'all' || e.category === sel; });
  list.innerHTML = entries.map(function(e){
    var points = e.points.map(function(p){ return '<li>' + p + '</li>'; }).join('');
    var faults = e.faults.map(function(f){
      var v = f.video ? ' <a href="' + f.video + '" target="_blank" rel="noopener">Watch video</a>' : '';
      return '<li><strong>' + f.fault + '</strong><br>Cue: “' + f.cue + '” · Drill: ' + f.drill + '.' + v + '</li>';
    }).join('');
    return '<article class="ai-kb-card"><h4>' + e.name + ' <span>' + e.category + '</span></h4><ul>' + points + '</ul><h5>Common faults</h5><ul>' + faults + '</ul></article>';
  }).join('');
}
function showAI(){
  renderKB();
  /* v2.1.8: the camera starts OFF. Opening the tab never starts the
   * camera or prompts for permission — the placeholder shows until
   * the user taps "Camera: on" (or Start recording, which also
   * refuses while the camera is off). */
  if(AI.mode === 'idle'){
    setSingleCamera(false);
    showEl($('aiLivePanel'), true);
    showEl($('aiSummary'), false);
  }
}

function aiTeardown(){
  if(AI.running || AI.mode === 'watching') stopAI();
}

/* v2.3.0: rig redraw-rate pref ('120' | '60'), shared across tabs. */
function rigFpsPref(){
  try{ return localStorage.getItem('trackAnalyzer.rigFps') || '120'; }catch(e){ return '120'; }
}
function applyRigFps(mode){
  mode = String(mode) === '60' ? '60' : '120';
  try{ localStorage.setItem('trackAnalyzer.rigFps', mode); }catch(e){}
  if(window.TrackRig && window.TrackRig.setRigFpsMode) window.TrackRig.setRigFpsMode(Number(mode));
  var sels = document.querySelectorAll('.rig-fps-select');
  for(var i = 0; i < sels.length; i++) sels[i].value = mode;
}
function initAI(){
  restoreBadges();
  renderLastSession();
  // Live rigs draw through the shared smooth rig engine (interpolated
  // drawing on requestAnimationFrame). If the engine is missing, the
  // draw functions fall back to direct drawing.
  if(window.TrackRig){
    /* v3.68.0: the rig's status changes (ok / poseFail) refresh the
     * lock line too — a failed load must not leave a stale "locked". */
    var lockCb = function(){ updateLockState(); };
    window.TrackRig.registerDraw($('aiSkelOverlay'), $('aiVideo'), { onStatus: lockCb });
    window.TrackRig.registerDraw($('aiSkelOverlay2'), $('aiVideo2'), { onStatus: lockCb });
  }
  renderFocusCard(); /* v3.68.0: the Focus card reads the last top fix */
  updateLockState(); /* v3.68.0: the lock line starts at "off" */
  /* v3.68.0: one delegated listener for every "Open drill" button
   * the renderers emit (deep report, results card, Focus card,
   * latest-fix box, phase cards). A tap jumps to the exact card
   * the same way Plan/search jumps do; a Focus-card tap also
   * counts as an open (labelled "opened", never "completed"). */
  if(typeof document !== 'undefined' && document.addEventListener){
    document.addEventListener('click', function(e){
      var t = e.target || null, btn = null;
      while(t && t !== document){
        if(t.getAttribute && t.getAttribute('data-drill-card')){ btn = t; break; }
        t = t.parentNode;
      }
      if(!btn) return;
      if(btn.getAttribute('data-focus-open') === '1'){ bumpFocusOpened(); renderFocusCard(); }
      if(window.TrackPlan && window.TrackPlan.jumpToCard){
        window.TrackPlan.jumpToCard(btn.getAttribute('data-drill-card'),
          btn.getAttribute('data-drill-view') || '', btn.getAttribute('data-drill-level') || '');
      }
    });
  }
  /* v3.68.0: rule-based Q&A — answers only from the athlete's own
   * logs and the coaching guide; the limits are printed on screen. */
  var askBtn = $('aiAskBtn');
  if(askBtn) askBtn.addEventListener('click', function(){
    var inp = $('aiAskInput'), ans = $('aiAskAnswer');
    if(!inp || !ans) return;
    ans.textContent = answerQuestion(inp.value, qaContext());
  });
  /* v3.68.0: one-tap delete of analyzer data, with a confirm step
   * (first tap arms it for 5 seconds; second tap deletes). */
  var delBtn = $('aiDeleteDataBtn'), delMsg = $('aiDeleteDataMsg');
  var delArmed = false, delTimer = null;
  if(delBtn) delBtn.addEventListener('click', function(){
    if(!delArmed){
      delArmed = true;
      delBtn.textContent = 'Tap again to delete all analyzer data';
      if(delMsg) delMsg.textContent = 'This deletes your form history, past sessions and saved block-start videos. Nothing else changes.';
      delTimer = setTimeout(function(){
        delArmed = false;
        delBtn.textContent = 'Delete my analyzer data';
        if(delMsg) delMsg.textContent = '';
      }, 5000);
      return;
    }
    if(delTimer) clearTimeout(delTimer);
    delArmed = false;
    delBtn.textContent = 'Delete my analyzer data';
    deleteAnalyzerData().then(function(){
      if(delMsg) delMsg.textContent = 'Deleted — form history, past sessions and saved block-start videos are gone.';
      var q = $('aiAskAnswer'); if(q) q.textContent = '';
      if(window.TrackProgress && window.TrackProgress.render) window.TrackProgress.render();
    });
  });
  var toastClose = $('aiNotifyClose');
  if(toastClose) toastClose.addEventListener('click', function(){ var t = $('aiNotifyToast'); if(t) t.hidden = true; });
  var playBtn = $('runwayPlay');
  if(playBtn) playBtn.addEventListener('click', runwayStart);
  var pauseBtn = $('runwayPause');
  if(pauseBtn) pauseBtn.addEventListener('click', runwayPause);
  var replayBtn = $('runwayReplay');
  if(replayBtn) replayBtn.addEventListener('click', runwayReplay);
  /* v2.8.1: browsers pause rAF in background tabs; if the chain got
   * dropped, resume the runway automatically when the page is visible
   * again instead of sitting frozen with playing=true. */
  if(typeof document !== 'undefined' && document.addEventListener){
    document.addEventListener('visibilitychange', function(){
      if(!document.hidden && runway.playing && runway.hasRun){
        try{ runwayStart(); }catch(e){}
      }
    });
  }
  var startBtn = $('aiStartBtn');
  if(startBtn) startBtn.addEventListener('click', function(){
    if(AI.mode === 'watching') startCoachingFromWatch();
    else if(AI.mode === 'idle') startAI(false, { announce: true });
  });
  var stopBtn = $('aiStopBtn'); if(stopBtn) stopBtn.addEventListener('click', stopAndAnalyze);
  var dcBtn = $('aiSoloDoubleCheck'); if(dcBtn) dcBtn.addEventListener('click', soloDoubleCheck);
  var endBtn = $('aiEndSessionBtn'); if(endBtn) endBtn.addEventListener('click', endSession);
  var voiceBtn = $('aiVoiceBtn');
  if(voiceBtn) voiceBtn.addEventListener('click', function(){
    AI.voice = !AI.voice;
    voiceBtn.setAttribute('aria-pressed', AI.voice ? 'true' : 'false');
    voiceBtn.textContent = AI.voice ? 'Voice coaching: on' : 'Voice coaching: off';
    if(!AI.voice && window.speechSynthesis) try{ window.speechSynthesis.cancel(); }catch(e){}
    /* Speak the confirmation inside this tap (a real user gesture):
     * it proves voice works AND unlocks iOS speech audio, so the later
     * start/stop announcements (fired from timers, not taps) speak too. */
    if(AI.voice) announce('Voice coaching on.');
  });
  /* One Block Starts toggle: on = block starts, off = auto-detect. */
  var blockBtn = $('blockStartsToggle');
  if(blockBtn) blockBtn.addEventListener('click', function(){ setBlockStarts(!AI.blockStarts); });
  setBlockStarts(false);
  /* One "Upload a clip" option inside the AI Analyzer: the clip feeds the
   * same analysis as the live camera — no second camera card. */
  /* v4.3.0 tap-to-pick (Claude rep-check idea): tap the athlete in
   * the preview and the scan searches around that spot first. */
  var tapVideo = $('aiVideo');
  if(tapVideo) tapVideo.addEventListener('click', function(e){
    if(!AI.clipMode || AI.frameScan) return;
    var r=tapVideo.getBoundingClientRect(); if(!r.width||!r.height) return;
    AI.tapPoint={x:(e.clientX-r.left)/r.width, y:(e.clientY-r.top)/r.height};
    AI.roi=tapRoi(); AI.subject=null;
    setText('aiSeeing','Athlete picked — scan will search there first.');
  });
  var uploadBtn = $('aiUploadClip');
  var clipInput = $('aiFileInput');
  if(uploadBtn && clipInput) uploadBtn.addEventListener('click', function(){ clipInput.click(); });
  if(clipInput) clipInput.addEventListener('change', function(){
    var file = clipInput.files && clipInput.files[0];
    clipInput.value = '';
    if(!file) return;
    clearAnalyzerResults('Scanning clip — looking for the athlete…');
    if(AI.running || AI.mode === 'watching') stopAI();
    var url = URL.createObjectURL(file);
    showEl($('aiLivePanel'), true);
    startAI(false, { clipUrl: url, announce: false });
  });
  var slowBtn = $('aiSlowReview');
  if(slowBtn) slowBtn.addEventListener('click', function(){
    var v = $('aiVideo');
    /* v3.31.0: slow review works on a recorded clip too, not just
     * uploads. */
    if(!v || !(AI.clipMode || AI.replayClip || AI.recordedClipScan)){ setText('aiSeeing', 'Upload a clip or record one to use slow review.'); return; }
    /* v2.2.0: cycle 1× → 0.5× → 0.25× → 1×. The old toggle only did
     * 0.35×, which was too fast to see the exact moment a fault lands.
     * v2.9.0: 0.1× added (the two-camera replay already had it) for
     * frame-level inspection. Labels use Math.round — 0.1 * 100 is
     * 10.000000000000002 in floating point and would print garbage. */
    var rates = [1, 0.5, 0.25, 0.1];
    var idx = rates.indexOf(v.playbackRate);
    var next = rates[(idx + 1) % rates.length];
    v.playbackRate = next;
    slowBtn.setAttribute('aria-pressed', next !== 1 ? 'true' : 'false');
    slowBtn.textContent = next === 1 ? 'Slow review' : 'Slow review: ' + Math.round(next * 100) + '%';
    var speedName = next === 0.5 ? 'half' : next === 0.25 ? 'quarter' : 'one-tenth';
    setText('aiSeeing', next === 1 ? 'Recording — clip at normal speed.' :
      'Slow review — clip at ' + speedName + ' speed.');
  });
  /* v2.2.0: "Notify me when scans finish" — asks the browser for
   * notification permission on this tap (a tap is the only way the
   * browser grants it). If permission is denied, the button says so
   * and the on-screen toast still fires. */
  /* v2.3.0 rig redraw-rate selector: one shared pref, every .rig-fps-select
   * on the page stays in sync. This only changes how smoothly the rig
   * REDRAWS — pose inference stays device-limited (see rig.js). */
  var rigFpsSels = document.querySelectorAll('.rig-fps-select');
  for(var rfi = 0; rfi < rigFpsSels.length; rfi++){
    (function(sel){
      sel.value = rigFpsPref();
      sel.addEventListener('change', function(){ applyRigFps(sel.value); });
    })(rigFpsSels[rfi]);
  }
  applyRigFps(rigFpsPref());
  var notifyBtn = $('aiNotifyToggle');
  if(notifyBtn){
    paintNotifyToggle();
    notifyBtn.addEventListener('click', function(){
      if(typeof Notification === 'undefined'){
        setText('aiSeeing', 'This browser can’t send device notifications — the on-screen toast still shows when a scan finishes.');
        return;
      }
      if(Notification.permission === 'granted'){
        setScanNotifyWanted(!scanNotifyWanted());
        paintNotifyToggle();
        setText('aiSeeing', scanNotifyWanted() ? 'Scan notifications on — you’ll get a device notification when a scan finishes.' : 'Scan notifications off.');
        return;
      }
      if(Notification.permission === 'denied'){
        setText('aiSeeing', 'Notifications are blocked for this site — allow them in your browser settings, then tap again.');
        return;
      }
      Notification.requestPermission().then(function(p){
        if(p === 'granted') setScanNotifyWanted(true);
        paintNotifyToggle();
      });
    });
  }

  var rotateBtn = $('aiRotateBtn');
  if(rotateBtn && window.TrackCam){
    var soloStage = function(){ var v = $('aiVideo'); return v && v.closest ? v.closest('.ai-preview-card') : null; };
    TrackCam.restoreStageRotation(soloStage(), rotateBtn);
    rotateBtn.addEventListener('click', function(){ TrackCam.rotateStage(soloStage(), rotateBtn); });
  }
  var flipBtn = $('aiFlipBtn');
  if(flipBtn) flipBtn.addEventListener('click', switchSingleCamera);
  var camToggleBtn = $('aiCamToggleBtn');
  if(camToggleBtn) camToggleBtn.addEventListener('click', function(){ setSingleCamera(AI.camOff); });
  document.querySelectorAll('[data-runway-view]').forEach(function(btn){
    btn.addEventListener('click', function(){
      runway.view = btn.dataset.runwayView || 'auto';
      applyRunwayView();
    });
  });
  /* v3.50.0: drill panel + "Watch the run" pro picker. */
  bindDrillPanel();
  document.querySelectorAll('[data-pro-event]').forEach(function(btn){
    btn.addEventListener('click', function(){ setRunwayProEvent(btn.dataset.proEvent); });
  });
  renderRunwayPro();
  var filter = $('aiKbFilter');
  if(filter) filter.addEventListener('change', renderKB);
  document.querySelectorAll('.nav-item,.tab-item').forEach(function(item){
    item.addEventListener('click', function(){
      if(item.dataset.view === 'ai'){ showAI(); }
      else aiTeardown();
    });
  });
}

// Test hooks (smoke tests only — the app never calls these on its own).
window.TrackNotify = { notifyDone: notifyAnalysisDone, clear: function(which){ setBadge(which, false); },
  has: function(which){ var els = badgeEls(which); return els.some(function(el){ return el && !el.hidden; }); },
  scanDone: notifyScanDone, paintToggle: paintNotifyToggle };
window.TrackRunway = { render: renderRunway, draw: runwayDraw, start: runwayStart, pause: runwayPause, replay: runwayReplay,
  setFromPhoto: setRunwayFromPhoto, getMeasured: function(){ return runway.measured; }, bandText: runwayBandText,
  setProEvent: setRunwayProEvent, getProEvent: function(){ return runwayProEvent; }, proVideos: PRO_VIDEOS, renderPro: renderRunwayPro,
  getState: function(){ return { playing: runway.playing, phase: runway.phase, your: runway.your, fix: runway.fix }; },
  setView: function(v){ runway.view = v; applyRunwayView(); },
  setFix: function(f){ runway.fix = f || null; applyRunwayView(); },
  getView: function(){ return { view: runway.view, picked: runwayPickedView(), reason: runwayPickReason() }; },
  get3D: function(){ return { active: runway3d.active, failed: runway3d.failed }; } };

/* v3.91: Film/count button on lift cards -> explicit lift rig mode */
(function(){
 function modeFor(title){title=title.toLowerCase(); if(/side bend|overhead squat|squat jump|inverted row|lunge hold|high pull|circuit|jump|throw|twist|chop/.test(title))return null;
  if(/romanian|rdl/.test(title))return 'rdl';
  if(/deadlift/.test(title))return 'deadlift';
  if(/bench/.test(title))return 'bench';
  if(/overhead|military|push press|shoulder press/.test(title))return 'press';
  if(/\brow\b/.test(title))return 'row';
  if(/lunge|split squat/.test(title))return 'lunge';
  if(/squat/.test(title))return 'squat'; return null;}
 function add(){
  document.querySelectorAll('.lift-card').forEach(function(card){
   if(card.querySelector('.lift-film-btn'))return;
   var h=card.querySelector('h3'); if(!h)return; var mode=modeFor(h.textContent||''); if(!mode)return;
   var b=document.createElement('button'); b.type='button'; b.className='tm-btn lift-film-btn';
   b.textContent='🎥 Film + count this lift';
   b.addEventListener('click',function(){ setLiftMode(mode); if(window.TrackNav)window.TrackNav.activateView('ai'); });
   card.appendChild(b);
  });
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',add); else add();
 window.TrackLiftButtons={add:add,modeFor:modeFor};
})();
window.TrackAI = { setLiftMode: setLiftMode, getLift: function(){return AI.lift||null;}, liftCues: LIFT_CUES, setBlockStarts: setBlockStarts, getBlockStarts: function(){ return AI.blockStarts; },
  /* v3.50.0 */ setDrillMode: setDrillMode, getDrillMode: getDrillMode, setDrillInputs: setDrillInputs, getDrill: getDrill,
  analyzePhoto: analyzePhoto,
  getLastClassic: function(){ return AI.lastClassic; }, announce: announce,
  stopNow: function(){ if(AI.running) stopAI(); },
  /* v4.11.6 solo starter sequence (blockstarts.js) */
  soloRecordState: soloRecordState, startSoloForStarter: startSoloForStarter,
  armSoloExitAutoStop: armSoloExitAutoStop, disarmSoloExitAutoStop: disarmSoloExitAutoStop,
  setCamera: setSingleCamera, switchCamera: switchSingleCamera,
  isCamOff: function(){ return AI.camOff; },
  startClip: function(url){ startAI(false, { clipUrl: url, announce: false }); },
  endClip: function(){ if(AI.running) stopAndAnalyze(); },
  /* v3.50.0: the block-starts save path — the recorded clip as a Blob,
   * rebuilt from the recorder chunks (they persist until the next
   * session starts). Null when nothing was recorded. */
  getRecordedBlob: function(){
    if(!AI.recChunks || !AI.recChunks.length) return null;
    try{ return new Blob(AI.recChunks, { type: AI.recordedMime || 'video/webm' }); }catch(e){ return null; }
  },
  getDeepReport: function(){ return AI.deepReport; },
  /* v3.68.0: frame data captured at record time (block-start save),
   * one-tap delete, Focus card, Q&A, form history. */
  getFrameData: getFrameData,
  deleteAnalyzerData: deleteAnalyzerData,
  renderFocusCard: renderFocusCard,
  answerQuestion: answerQuestion,
  getFormHistory: loadFormHistory,
  getFocus: loadFocus,
  /* v2.2.0 test hooks (smoke tests only). */
  _test: { seedPoseEntry: function(){ (AI.poseQueue=AI.poseQueue||[]).push({session:AI.sessionId||0,transform:null,timedOut:false,t:null,resolve:function(){}}); }, tileRois: tileRois, tapRoi: tapRoi, measuredMedianScore: measuredMedianScore, jointLabelsFor: jointLabelsFor, recordMeasuredFrame: recordMeasuredFrame, measuredBreakdown: measuredBreakdown, measuredReportText: measuredReportText, renderMeasuredBreakdown: renderMeasuredBreakdown, quartileOf: quartileOf, resetMeasured: function(){AI.measuredFrames=[];AI.measuredChecks={};AI.measuredFaults={};AI.measuredScores=[];AI.scanFound=0;AI.scanTotal=0;AI.gateInfo=null;}, setMeasuredScores: function(a,total,found){ AI.measuredScores=a; AI.scanTotal=total||0; AI.scanFound=found||0; }, classify: classify, scoreFrame: scoreFrame, notifyScanDone: notifyScanDone,
    /* v3.50.0 */ setGuideVideoState: setGuideVideoState, updateGuideVideo: updateGuideVideo,
    /* v3.50.0 */ feedbackFor: feedbackFor, analyzePhoto: analyzePhoto, wicketSteps: wicketSteps, stepPeaks: stepPeaks,
    /* v2.9.0 */ storeLastSessionRecord: storeLastSessionRecord, loadLastSessions: loadLastSessions,
    renderLastSession: renderLastSession, lastSessionDelta: lastSessionDelta,
    /* v3.2.0 */ stabilizeLabel: stabilizeLabel, validateSegments: validateSegments,
    segmentReps: segmentReps, pct: pct, deg: deg, sessionBaseMs: sessionBaseMs,
    /* v3.3.0 */ renderClassicMetrics: renderClassicMetrics,
    /* v3.14.0 */ maybeCaptureWorst: maybeCaptureWorst, heldWorstFrame: heldWorstFrame,
    /* v3.24.0 */ worstFaultLabel: worstFaultLabel, worstCaption: worstCaption,
    renderDeepReport: renderDeepReport,
    /* v3.15.0 */ maybeCaptureBest: maybeCaptureBest, heldBestFrame: heldBestFrame,
    /* v3.26.0 */ worstReplayMoment: worstReplayMoment,
    /* v3.27.0 */ despike3: despike3,
    getBestFrames: function(){ return AI.session ? AI.session.bestFrames : []; },
    resetBest: function(){ AI.session = { startedAt: Date.now(), reps: {}, faultCounts: {}, fixes: [], bestFrames: [] };
      AI.deep.bestStreak = 0; AI.deep.bestStreakAct = null; },
    renderClipMarkers: renderClipMarkers, getDeep: function(){ return AI.deep; },
    soloAutoStopStep: soloAutoStopStep,
    resetDeep: function(){ AI.deep = { frames1: [], frames2: [], worst: null, worstStreak: 0, worstStreakAct: null, bestStreak: 0, bestStreakAct: null,
      /* v3.33.0: set-position capture (see the AI.deep literal above). */ setCandidate: null, setFrames: [], setCanvas: null }; },
    setStartLocked: function(v){ AI.startLocked = !!v; }, setState: function(v){ AI.state = v; },
    /* v3.25.0 */ squatRepTick: squatRepTick,
    /* v3.34.0 */ benchRepTick: benchRepTick,
    /* v3.36.0 */ situpRepTick: situpRepTick,
    /* v3.19.0 */ sustainedRange: sustainedRange,
    /* v3.31.0 */ firstMovementMs: firstMovementMs,
  /* v3.31.0 */ firstMovementMs: firstMovementMs, MOVE_DISP: MOVE_DISP, runDeepAnalysis: runDeepAnalysis,
    /* v3.91 */ liftRepTick: liftRepTick, liftSignal: liftSignal, onFrame: onFrame,
    /* v3.75.0 */ blockStartChecks: blockStartChecks, BLOCK_FILM_GUIDE: BLOCK_FILM_GUIDE,
    /* v3.33.0 */ snapshotVideo: snapshotVideo, maybeCaptureSet: maybeCaptureSet, freezeSetFrame: freezeSetFrame,
    attachSetFrames: attachSetFrames,
    /* v3.32.0 */ setSquatDip: function(v){ AI.squat.dip = v; },
    /* v3.36.0 */ setSitupCurl: function(v){ AI.situp.curl = v; },
    /* v3.38.0 */ resetSitupHold: function(){ AI.lastSitupT = -1e9; AI.lastFlatT = -1e9; AI.lastUprightT = -1e9; }, // v3.42.0: the arrived-from-flat stamps are bout memory too
    getRecorder: function(){ return AI.recorder; }, isReplayClip: function(){ return AI.replayClip; },
    getRecordedUrl: function(){ return AI.recordedUrl; }, isReplayRigBound: function(){ return AI.replayRigBound; },
    prefersReducedMotion: prefersReducedMotion,
    /* v3.68.0 */ formScoreForRep: formScoreForRep, formScoreForReport: formScoreForReport,
    phaseCardsForRep: phaseCardsForRep, resolveDrillCard: resolveDrillCard, drillTokens: drillTokens,
    collectDrillCards: collectDrillCards, drillCardLinkHtml: drillCardLinkHtml,
    setDrillCards: function(cards){ drillCardsOverride = cards || null; },
    buildFormHistoryEntry: buildFormHistoryEntry, recordFormHistory: recordFormHistory,
    loadFormHistory: loadFormHistory, formRetestLine: formRetestLine,
    setFocusFromReport: setFocusFromReport, loadFocus: loadFocus,
    bumpFocusOpened: bumpFocusOpened, focusRetestDue: focusRetestDue,
    answerQuestion: answerQuestion, qaContext: qaContext,
    updateLockState: updateLockState, getFrameData: getFrameData,
    deleteAnalyzerData: deleteAnalyzerData, renderFocusCard: renderFocusCard,
    FORM_SCORE_MIN_FRAMES: FORM_SCORE_MIN_FRAMES,
    clearAnalyzerResults: clearAnalyzerResults, clearLiveScore: clearLiveScore,
    confidenceLine: confidenceLine, handlePoseAResult: handlePoseAResult,
    getGateInfo: function(){ return AI.gateInfo; },
    getTrackState: function(){ return AI.trackState; },
    getRoi: function(){ return AI.roi; },
    setDeepReport: function(r){ AI.deepReport = r; },
    getDeepReport: function(){ return AI.deepReport; } } };
window.TrackFrameMarks = { build: buildFrameMarks, draw: drawFrameMarks, at: frameMarkAt,
  figureHtml: frameMarksFigureHtml, drawAll: drawAllFrameMarks,
  /* v3.47.0 */ jointVisible: frameJointVisible, visMin: FRAME_MARK_VIS_MIN,
  getAnnotations: function(){ return AI.frameAnnotations; } };
window.TrackAIAnnounce = { announce: announce, speakNow: announce };
/* v2.2.0: the two-camera side reuses the same scan-done signal. */
/* v2.8.2: merged into the TrackNotify above — was overwriting .clear()/.notifyDone() */
window.TrackAIGesture = { countFingers: countFingers, isFrontal: isFrontal,
  tick: gestureTick, setStatus: setGestureStatus, bestHandCount: bestHandCount };
window.TrackAIQuality = { extractAI: extractAI, gatePose: gatePose, poseHipTorso: poseHipTorso, clearAnalyzerResults: clearAnalyzerResults, confidenceLine: confidenceLine,
  resetAIFacing: resetAIFacing,
  getQuality: function(){ return AI.quality; }, getSubject: function(){ return AI.subject; },
  getGoneAt: function(){ return AI.subjectGoneAt; }, classify: classify };
window.TrackAIDeep = { segmentReps: segmentReps, buildDeepReport: buildDeepReport, pickVideos: pickVideos, absorbFrame: absorbFrame,
  /* v3.23.0 */ strideRate: strideRate,
  /* v3.31.0 */ firstMovementMs: firstMovementMs,
  /* v3.75.0 */ blockStartChecks: blockStartChecks, BLOCK_FILM_GUIDE: BLOCK_FILM_GUIDE,
  /* v3.50.0 */ wicketSteps: wicketSteps,
  /* v3.68.0 */ formScoreForReport: formScoreForReport, formScoreForRep: formScoreForRep,
  phaseCardsForRep: phaseCardsForRep, resolveDrillCard: resolveDrillCard };
window.TrackFeedback = { feedbackFor: feedbackFor,
  photoCheck: function(issue){ return PHOTO_ISSUE_CHECK[issue] || null; } };
window.TrackAISkeleton = { drawSkeleton: drawSkeleton, skelFaultJoints: skelFaultJoints, drawLiveSkeleton: drawLiveSkeleton, drawLiveSkeleton2: drawLiveSkeleton2,
  /* v3.31.0 */ drawSkelOnFrame: drawSkelOnFrame };
/* v3.0.0: self-check + auto slow-mo (test hooks + honest logic, shared). */
window.TrackAISelfCheck = { verify: verifySelfCheck, compare: compareSelfCheck,
  findFastSegments: findFastSegments, maxJointDisp: maxJointDisp, FAST_DISP: FAST_DISP };

initAI();
})();
