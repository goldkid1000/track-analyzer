/* Track Analyzer — Two-camera + one-time photo access (v2.2.0)
 *
 * Two features in one file, kept separate from app.js so the existing
 * analyzer keeps working untouched:
 *
 * 1. PHOTO ACCESS — ASK ONCE. The file picker is only ever opened by the
 *    user's own tap on a photo slot. This module never calls .click() on a
 *    photo input and never auto-opens the picker on view load, render, or
 *    revisit. The grant/denial + Camera/Library preference persist in
 *    localStorage.
 *
 *    HONEST NOTE: iOS Safari has no JavaScript API for photo-library
 *    permission — the system sheet you see is Apple's, shown once per site,
 *    and no web page can suppress it. What this app CAN do (and does): never
 *    trigger the picker except on your explicit tap, remember whether you
 *    want Camera or Photo Library, and never loop-re-prompt after a cancel.
 *
 * 2. TWO CAMERAS (two cameras, one rep). One camera hosts (Camera 1), the
 *    other joins with a 6-letter code (Camera 2). Signaling via the free
 *    PeerJS cloud (0.peerjs.com, no API key). If PeerJS is unreachable,
 *    manual copy-paste WebRTC signaling (offer/answer codes) is offered —
 *    never a dead end. Both cameras record in sync, then a synced
 *    two-camera replay + a two-camera result. The two live views are
 *    plainly labeled Camera 1 and Camera 2.
 *    Labelled "two camera views, not 3D" everywhere: two uncalibrated
 *    cameras cannot measure depth, and this app never fakes 3D numbers.
 *
 *    v2.2.0 (from Giel's Oct 17 video — joiner kept rolling, 0% verdict,
 *    nothing in AI Photo, no stop control):
 *    - NO clip-length cap, NO auto-stop when the pose leaves the frame.
 *      Recording runs until the host taps Stop video, holds 2 fingers,
 *      turns a camera off, or disconnects. (Superseded Dec 31, 2026:
 *      user asked for auto-stop — now armed-after-seen + 2s gone from
 *      BOTH feeds + inference alive, then stop + analyze. See
 *      autoStopTick. Still no clip-length cap.)
 *    - Stop-sync: host Stop sends 'stop' + retries until the joiner
 *      answers 'stopped'; the host sends a heartbeat while recording
 *      and the joiner stops itself if it goes quiet; a closing
 *      connection stops a running recording on either side.
 *    - Honest verdicts: a clip with no clear full-body shape scores
 *      null ("Couldn't score") instead of 0%; arm swings are detected
 *      and scored (elbow / crossing / hand height) instead of reading
 *      as "no reps".
 *    - Replay: 0.25× / 0.5× / 1× speed + AI moments (worst/best frame)
 *      that seek both clips + "Send best frame to AI Photo".
 *      The best frame also auto-sends to AI Photo when both cameras
 *      have reported. Scan-done voice + device notification on verdict.
 *
 *    v2.1.6 — the skeleton rig runs on BOTH feeds (Camera 1 AND Camera 2)
 *    through the shared smooth rig engine (js/rig.js): full pose + both
 *    hands with every finger joint, drawn ON the person in each video.
 *    Hand signs are read from BOTH feeds too — whichever camera sees the
 *    hand drives start/stop. Why v2.1.5's rig never showed: it only ever
 *    ran on the Camera 2 feed, started only when the remote stream
 *    arrived, and failed SILENTLY (pose model still downloading from
 *    the CDN, or a slow connection) with no status line at all — and on
 *    a cached v2.1.4 build there was no dual rig in the code at all.
 *    v2.1.6 fixes all of that: rigs on both feeds, status lines that say
 *    what is actually happening, and no silent failure.
 *    v2.1.7 — the rig only draws joints the camera actually sees (no head
 *    blob on the back, no spiderweb hands); status lines are per-feed
 *    and truthful; hand signs really read from BOTH feeds with hold
 *    grace; hands run on a bigger frame so they are seen at arm's length.
 *    Each camera can switch (front / back / any webcam) and can be
 *    turned off and back on.
 */
(function(){
'use strict';
function $(id){ return document.getElementById(id); }
/* v4.9.2 perf: skip identical text writes (gesture/fps ticks rewrite
 * the same status lines many times a second). */
function setText(id, t){ var el = $(id); if(el && el.textContent !== t) el.textContent = t; }
function showEl(el, on){ if(el) el.hidden = !on; }
function clamp(v, min, max){ return Math.max(min, Math.min(max, v)); }

/* ================= 1. PHOTO ACCESS — ASK ONCE ================= */
var PHOTO_KEY = 'trackAnalyzer.photoAccess.v1';
function loadPhotoState(){
  try{
    var raw = localStorage.getItem(PHOTO_KEY);
    if(raw){ var p = JSON.parse(raw); if(p && (p.state === 'granted' || p.state === 'denied' || p.state === 'unset') && (p.source === 'camera' || p.source === 'library')) return p; }
  }catch(e){ /* storage unavailable (private mode) — behave as unset */ }
  return { state: 'unset', source: 'camera' };
}
function savePhotoState(s){
  try{ localStorage.setItem(PHOTO_KEY, JSON.stringify(s)); }catch(e){ /* ignore */ }
}
var photoState = loadPhotoState();
function applyPhotoSource(){
  // Camera => capture="environment" (straight to camera).
  // Library => no capture attribute (iOS shows its Take Photo / Library / Browse sheet).
  document.querySelectorAll('.photo-input').forEach(function(input){
    if(photoState.source === 'library') input.removeAttribute('capture');
    else input.setAttribute('capture', 'environment');
  });
  document.querySelectorAll('#photoSourceToggle button').forEach(function(btn){
    btn.setAttribute('aria-pressed', btn.dataset.source === photoState.source ? 'true' : 'false');
  });
  var stateEl = $('photoAccessState');
  if(stateEl){
    stateEl.textContent = photoState.state === 'granted' ? 'Photo access: on — tap a photo slot to pick.'
      : photoState.state === 'denied' ? 'Photo access: off (last pick was cancelled).'
      : 'Photo access: not set yet — tap a photo slot when ready.';
  }
  showEl($('photoRetryAccess'), photoState.state === 'denied');
}
function initPhotoAccess(){
  applyPhotoSource();
  // A successful pick = granted. The picker only ever opens from the user's
  // own tap on the <label> wrapping the input (native behavior).
  document.querySelectorAll('.photo-input').forEach(function(input){
    input.addEventListener('change', function(){
      if(input.files && input.files.length){
        photoState.state = 'granted'; savePhotoState(photoState); applyPhotoSource();
      }
    });
    // 'cancel' fires when the picker is dismissed without a file (modern Safari/Chrome).
    // We record the denial and show the one-line retry affordance — we do NOT re-open.
    input.addEventListener('cancel', function(){
      if(photoState.state !== 'granted'){
        photoState.state = 'denied'; savePhotoState(photoState); applyPhotoSource();
      }
    });
  });
  document.querySelectorAll('#photoSourceToggle button').forEach(function(btn){
    btn.addEventListener('click', function(){
      photoState.source = btn.dataset.source; savePhotoState(photoState); applyPhotoSource();
    });
  });
  var changeBtn = $('photoChangeAccess');
  if(changeBtn) changeBtn.addEventListener('click', function(){
    // Explicit user tap: reset to unset so the next pick starts fresh.
    // This never opens the picker itself — the user taps a photo slot next.
    photoState.state = 'unset'; savePhotoState(photoState); applyPhotoSource();
    var stateEl = $('photoAccessState');
    if(stateEl) stateEl.textContent = 'Photo access reset — pick Camera or Photo Library above, then tap a photo slot.';
  });
  var retryBtn = $('photoRetryAccess');
  if(retryBtn) retryBtn.addEventListener('click', function(){
    // Retry = user explicitly re-enables: reset to unset; they tap a slot next.
    photoState.state = 'unset'; savePhotoState(photoState); applyPhotoSource();
  });
}

/* ================= 2. DUAL-ANGLE CAMERA ================= */
var DUAL_FIX = {
  projection: { fix: 'You are coming up before you finish pushing back.', cue: 'Push the track away and keep the line moving forward.', drill: '3 × 10 m falling starts' },
  armSplit: { fix: 'The hands are not separating enough at clearance.', cue: 'Rip the hands apart.', drill: '2 × 10 seated arm punches, then 3 block exits' },
  rearPush: { fix: 'The rear leg is leaving the block before it finishes the push.', cue: 'Finish long through the back block.', drill: '3 × 2 paused block clearances' },
  thighSeparation: { fix: 'The thighs are not separating enough through the stride.', cue: 'Punch one knee forward while the other leg pushes back.', drill: '2 × 20 m switch runs' },
  underHip: { fix: 'The foot is landing ahead of the hip and creating a brake.', cue: 'Quick feet under the hips.', drill: '3 × 20 m A-runs' },
  sprintPosture: { fix: 'The hips are dropping out of the tall sprint line.', cue: 'Run tall through the hips; keep the head quiet.', drill: '3 × 20 m wicket runs' },
  kneeForward: { fix: 'The knee action is lifting instead of traveling forward.', cue: 'Punch the knee forward with the toe up.', drill: '2 × 20 m A-skips' },
  tallPosture: { fix: 'The torso is losing its stack over the hips.', cue: 'Stay tall through the hips and let the shoulders relax.', drill: '2 × 20 m wall-posture marches' },
  footRecovery: { fix: 'The swing leg is staying long behind the body.', cue: 'Zip the heel tight under the hamstring.', drill: '2 × 20 m dribble runs' },
  elbowShape: { fix: 'The arm is holding one rigid elbow angle.', cue: 'Swing from a loose shoulder — open back, close forward.', drill: '2 × 15 seconds seated arm action' },
  backDrive: { fix: 'The hands are cutting the stroke short.', cue: 'Drive the arms backward, hip to lip.', drill: '2 × 15 seconds seated arm punches' },
  straightTrack: { fix: 'The hands are crossing the midline.', cue: 'Run the hands on two straight rails.', drill: '2 × 20 m arm-action marches' },
  frontSide: { fix: 'The foot is reaching ahead of the hips.', cue: 'Quick feet under the hips.', drill: '3 × 20 m wickets at relaxed speed' },
  armRhythm: { fix: 'The arms are not giving the legs enough rhythm.', cue: 'Drive arms backward with loose hands.', drill: '2 × 20 m fast-arm buildups' },
  earlyRise: { fix: 'The body is standing upright too early.', cue: 'Gradual raise — earn your height.', drill: '3 × 10 m falling starts' },
  /* v2.2.0: honest non-scores — these are NOT 0%. */
  noShape: { fix: 'The camera couldn’t see your full body through most of this clip.', cue: 'Step back so head, hips, and feet all fit in frame.', drill: 'Retake with the full body in view' },
  unavailable: { fix: 'The analyzer couldn’t run on this clip.', cue: 'Try again — keep the full body in frame.', drill: 'Retake with the full body in view' }
};
var D = {
  role: null, code: '', mode: 'peerjs',
  peer: null, conn: null, call: null, pendingCall: null,
  pc: null, dc: null,
  localStream: null, remoteStream: null,
  localLabel: 'Camera 1', remoteLabel: 'Camera 2',
  camOff: false, camDeviceId: null, remoteCamOff: false,
  rigStarted: false,
  /* v2.1.7: per-feed rig status, so the line can say which camera the
   * rig is actually on. A feed only counts as "on" when its own rig
   * reports ok/smooth — never from a stale global flag. */
  rigStatusByKey: {},
  gestureTimer: null, gestureHoldKind: '', gestureHoldCount: 0,
  /* v2.1.7: hold grace — one missed tick (dropped frame) does not reset
   * the ~1s hold timer; it takes 4 missed ticks in a row to give up. */
  gestureMissCount: 0,
  gestureHoldCam: '',
  recorder: null, chunks: [], localBlob: null, remoteBlob: null,
  recording: false, recordPending: false, recStartedAt: 0,
  watchPose: null, watchTimer: null, poseSeen: false, poseMissingSince: 0,
  /* Auto-stop (user Dec 31): once the athlete has been clearly seen
   * during a two-camera recording and then is gone from BOTH feeds
   * for a full 2s, the host stops both cameras and analysis runs.
   * seenPolls/armed stop an empty start auto-stopping; missingSince
   * is the continuous both-feeds-empty clock. */
  autoStop: { seenPolls: 0, armed: false, missingSince: 0, counting: false },
  calib: null, calibPending: false,
  localAnalysis: null, remoteAnalysis: null,
  /* v3.11.0: two-camera facing memory — the last nose-confirmed
   * direction (0 = none yet) plus the shoulder track used for the
   * travelled-direction fallback. Reset per clip. */
  faceMem: 0, faceFirstX: null, faceLastX: null,
  clipExpected: 0, clipGot: 0, clipParts: {},
  cameraReady: null,
  /* v2.2.0 stop-sync: host Stop must reach the joiner even if the first
   * 'stop' is lost (retry), and the joiner must stop on its own if the
   * host goes quiet (heartbeat + watchdog) or the connection closes. */
  stopRetry: null, stopTries: 0, stopAcked: false,
  aliveTimer: null, aliveWatchTimer: null, lastAlive: 0,
  photoSent: false, notified: false,
  /* v4.11.0 QR + measured clock sync + scheduled start */
  syncOffsetMs: null, syncRttMs: null, syncSamples: [], syncTimer: null, recOffsetMs: null, startTimer: null,
  fpsTimer: null,
  mediaTries: 0, mediaWatch: null, remotePlaying: false
};
function dualStatus(msg){ setText('dualStatus', msg); setText('dualJoinStatus', msg); }
/* Start/stop announcements in two-camera mode: the same exact words as
 * the single camera — "Recording has started." / "Recording has ended."
 * — spoken once per transition on EACH device, even with voice coaching
 * off, via the AI Analyzer's announce path (bypasses the voice toggle). */
function announceDual(text){
  try{ if(window.TrackAIAnnounce) window.TrackAIAnnounce.announce(text); }catch(e){}
}
function sendMsg(obj){
  try{
    if(D.conn && D.conn.open) D.conn.send(obj);
    else if(D.dc && D.dc.readyState === 'open') D.dc.send(JSON.stringify(obj));
  }catch(e){ /* peer gone — ignore */ }
}
function makeCode(){
  var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', out = '';
  for(var i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}
/* v4.11.0: QR join link + clock-sync math (pure, tested).
 * offset = joiner clock minus host clock (ms). */
function joinUrl(code, href){
  var base = String(href || '').split('#')[0].split('?')[0];
  return base + '?join=' + encodeURIComponent(String(code || '').toUpperCase());
}
function parseJoinCode(search){
  var m = /[?&]join=([A-Za-z0-9]{4,8})/.exec(String(search || ''));
  return m ? m[1].toUpperCase() : null;
}
function syncSample(t0, t1, t2, t3){
  var rtt = (t3 - t0) - (t2 - t1);
  var offset = ((t1 - t0) + (t2 - t3)) / 2;
  return { rtt: rtt, offset: offset };
}
function medianOf(vals){
  if(!vals.length) return null;
  var a = vals.slice().sort(function(x, y){ return x - y; });
  var mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}
function syncEstimate(samples){
  var good = (samples || []).filter(function(s){ return s && isFinite(s.rtt) && isFinite(s.offset) && s.rtt >= 0; });
  if(!good.length) return null;
  return { offsetMs: medianOf(good.map(function(s){ return s.offset; })),
           rttMs: medianOf(good.map(function(s){ return s.rtt; })), n: good.length };
}
function syncStatusText(est){
  if(!est) return 'Sync: not measured yet — recording starts on message, replay may be off a little.';
  return 'Sync measured: clocks lined up, about \u00b1' + Math.max(1, Math.round(est.rttMs / 2)) +
    'ms (round trip ' + Math.round(est.rttMs) + 'ms, ' + est.n + ' checks). Both cameras start on the same scheduled moment.';
}
function setSyncStatus(){
  var est = (D.syncOffsetMs === null) ? null : { offsetMs: D.syncOffsetMs, rttMs: D.syncRttMs || 0, n: D.syncSamples.length };
  setText('dualSyncStatus', syncStatusText(est));
  setText('dualJoinSyncStatus', syncStatusText(est));
}
/* Host measures the clock gap: 10 ping/pong over the data channel. */
function startClockSync(){
  if(D.role !== 'host') return;
  D.syncSamples = []; D.syncOffsetMs = null; D.syncRttMs = null;
  var sent = 0;
  clearInterval(D.syncTimer);
  D.syncTimer = setInterval(function(){
    if(sent >= 10){ clearInterval(D.syncTimer); D.syncTimer = null; return; }
    sent++;
    sendMsg({ type: 'sync-ping', id: sent, t0: Date.now() });
  }, 100);
}
function onSyncPong(msg){
  var s = syncSample(msg.t0, msg.t1, msg.t2, Date.now());
  D.syncSamples.push(s);
  var est = syncEstimate(D.syncSamples);
  if(est){ D.syncOffsetMs = est.offsetMs; D.syncRttMs = est.rttMs; }
  setSyncStatus();
  if(D.syncSamples.length >= 10 && est) sendMsg({ type: 'sync-result', offsetMs: est.offsetMs, rttMs: est.rttMs, n: est.n });
}
/* QR of the join link (lazy CDN like PeerJS; link text fallback). */
function renderJoinQr(code){
  var box = $('dualQr'); if(!box) return;
  var url = joinUrl(code, (typeof location !== 'undefined' && location.href) || 'https://goldkid1000.github.io/track-analyzer/');
  box.innerHTML = '';
  function fallback(){ box.innerHTML = '<p class="dual-note">Join link: ' + url + '</p>'; }
  function draw(){
    try{
      if(window.QRCode){ new window.QRCode(box, { text: url, width: 180, height: 180 }); }
      else fallback();
    }catch(e){ fallback(); }
  }
  if(window.QRCode){ draw(); return; }
  var urls = ['https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
              'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js'];
  var tried = 0;
  (function next(){
    if(tried >= urls.length){ fallback(); return; }
    var sc = document.createElement('script');
    sc.src = urls[tried++]; sc.async = true;
    sc.onload = draw; sc.onerror = next;
    document.head.appendChild(sc);
  })();
}
function currentMode(){
  // Follows the single Block Starts toggle (via TrackClassic). Off =
  // auto-detect, scored with the generic sprint branch.
  try{
    if(window.TrackClassic && window.TrackClassic.getBlockStarts && window.TrackClassic.getBlockStarts()) return 'block';
  }catch(e){}
  return 'sprint';
}
function attachStream(video, stream){
  if(!video) return;
  /* Muted/playsinline BEFORE srcObject: iOS refuses WebRTC autoplay
   * (black box + play button) when they are set after the stream. */
  try{
    video.muted = true; video.defaultMuted = true; video.volume = 0;
    video.playsInline = true; video.autoplay = true;
    video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', ''); video.setAttribute('autoplay', '');
  }catch(e){}
  video.srcObject = stream;
  /* Robust play (same fix as the single camera): retries on
   * loadedmetadata/canplay, so a stream attached while its panel is
   * hidden still becomes visible. */
  if(window.TrackCam && window.TrackCam.playVideo) window.TrackCam.playVideo(video);
  else { var p = video.play(); if(p && p.catch) p.catch(function(){}); }
}
function dualCamErrorText(err){
  if(window.TrackCam) return window.TrackCam.cameraErrorText(err);
  return 'Camera didn’t start — tap to try again.';
}
/* Open this device's own camera via the camera kit (chosen device /
 * facing first, then ANY available camera — this is what makes a PC
 * webcam work). The promise is cached so a second caller reuses it. */
function openLocalCamera(){
  return new Promise(function(resolve, reject){
    if(D.camOff){ var off = new Error('Camera is off.'); off.kind = 'off'; reject(off); return; }
    if(window.TrackCam){
      var pref = {};
      if(D.camDeviceId) pref.deviceId = D.camDeviceId;
      else pref.facing = 'environment';
      window.TrackCam.openCamera(pref).then(function(stream){
        D.localStream = stream;
        var d = window.TrackCam.currentDeviceId(stream);
        if(d) D.camDeviceId = d;
        attachStream($('dualLocalVideo'), stream);
        attachStream($('dualJoinLocalVideo'), stream);
        if(D.pendingCall){ D.pendingCall.answer(stream); D.pendingCall.on('stream', onRemoteStream); D.pendingCall = null; }
        resolve(stream);
      }).catch(function(err){ D.cameraReady = null; reject(err); });
      return;
    }
    if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ reject(new Error('Camera not supported here.')); return; }
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60, max: 60 } } })
      .then(function(stream){
        D.localStream = stream;
        attachStream($('dualLocalVideo'), stream);
        attachStream($('dualJoinLocalVideo'), stream);
        if(D.pendingCall){ D.pendingCall.answer(stream); D.pendingCall.on('stream', onRemoteStream); D.pendingCall = null; }
        resolve(stream);
      }).catch(function(err){ D.cameraReady = null; reject(err); });
  });
}
function startLocalCamera(){
  if(D.camOff) return Promise.reject(Object.assign(new Error('Camera is off.'), { kind: 'off' }));
  if(D.cameraReady) return D.cameraReady;
  D.cameraReady = openLocalCamera();
  return D.cameraReady;
}
function stopLocalCamera(){
  if(D.localStream){ D.localStream.getTracks().forEach(function(t){ t.stop(); }); D.localStream = null; }
  D.cameraReady = null;
  var a = $('dualLocalVideo'); if(a) a.srcObject = null;
  var b = $('dualJoinLocalVideo'); if(b) b.srcObject = null;
}
/* Ask the WebRTC sender to keep up to 60 fps (the camera request is
 * only half of it — the encoder can cap lower). Best-effort: browsers
 * that reject setParameters keep their default, and the fps line
 * shows what actually arrived, never this requested number. */
function tuneSender60(pc){
  try{
    if(!pc || !pc.getSenders) return;
    pc.getSenders().forEach(function(sender){
      try{
        if(!sender.track || sender.track.kind !== 'video' || !sender.getParameters || !sender.setParameters) return;
        var params = sender.getParameters();
        if(!params.encodings || !params.encodings.length) params.encodings = [{}];
        params.encodings.forEach(function(enc){ enc.maxFramerate = 60; });
        try{ params.degradationPreference = 'maintain-framerate'; }catch(e){}
        var r = sender.setParameters(params);
        if(r && r.catch) r.catch(function(){});
      }catch(e){}
    });
  }catch(e){}
}
function tuneAllSenders60(){
  try{ if(D.call && D.call.peerConnection) tuneSender60(D.call.peerConnection); }catch(e){}
  try{ if(D.pc) tuneSender60(D.pc); }catch(e){}
}
/* Push this device's new camera track into the live connection, so a
 * switch or a turn-back-on reaches the other side without reconnecting. */
function replaceLocalTracks(){
  var stream = D.localStream;
  if(!stream) return;
  var track = stream.getVideoTracks()[0];
  if(!track) return;
  var pcs = [];
  try{ if(D.call && D.call.peerConnection) pcs.push(D.call.peerConnection); }catch(e){}
  try{ if(D.pc) pcs.push(D.pc); }catch(e){}
  pcs.forEach(function(pc){
    tuneSender60(pc);
    try{ pc.getSenders().forEach(function(s){ if(s.track && s.track.kind === 'video') s.replaceTrack(track); }); }catch(e){}
  });
  if(!pcs.length && D.peer && D.mode === 'peerjs'){
    try{
      var target = D.role === 'host' ? 'track-' + D.code + '-2' : 'track-' + D.code;
      var call = D.peer.call(target, stream);
      if(call){ D.call = call; call.on('stream', onRemoteStream); setTimeout(tuneAllSenders60, 500); }
    }catch(e){}
  }
}
/* Switch camera (this device only): cycle this device's REAL cameras —
 * front / back on phones, every webcam on a PC. One camera only? Stays
 * on it, no error. Takes effect without restarting the session. */
function switchDualCamera(){
  if(D.camOff){ dualStatus('Camera is off — turn it on first, then switch.'); return; }
  if(!D.localStream || !window.TrackCam){ dualStatus('Camera is not on yet.'); return; }
  window.TrackCam.nextCamera(D.localStream).then(function(n){
    if(n.onlyOne){ dualStatus('Only one camera on this device — staying on it.'); return; }
    var old = D.localStream;
    D.camDeviceId = n.deviceId;
    D.cameraReady = null;
    D.cameraReady = openLocalCamera();
    D.cameraReady.then(function(){
      replaceLocalTracks();
      if(old && old !== D.localStream) old.getTracks().forEach(function(t){ t.stop(); });
      dualStatus('Switched camera.');
    }).catch(function(err){
      D.camDeviceId = null;
      dualStatus(dualCamErrorText(err));
    });
  });
}
/* Camera on/off (this device's own feed). OFF stops and releases the
 * stream, shows a “Camera off” placeholder here, and tells the other side
 * to show a placeholder too. ON restarts it and pushes the new track to
 * the other side. If a recording is running, it stops — the app never
 * silently records a black feed. */
function setDualCamera(on){
  D.camOff = !on;
  var btnIds = ['dualCamToggleBtn', 'dualJoinCamToggleBtn'];
  btnIds.forEach(function(id){
    var btn = $(id);
    if(btn){
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = on ? 'Camera: on' : 'Camera: off';
    }
  });
  var localOff = D.role === 'join' ? $('dualJoinLocalCamOff') : $('dualLocalCamOff');
  showEl(localOff, !on);
  var lv = D.role === 'join' ? $('dualJoinLocalVideo') : $('dualLocalVideo');
  if(lv) lv.style.visibility = on ? '' : 'hidden';
  if(!on){
    if(D.recording) stopRecording('a camera was turned off');
    // Turning this device's own camera off stops only ITS rig feed —
    // the other camera's rig keeps drawing.
    unregisterDualFeed(dualOwnKey());
    stopLocalCamera();
    sendMsg({ type: 'cam-off', role: D.role });
  } else {
    startLocalCamera().then(function(){
      replaceLocalTracks();
      registerDualFeed(dualOwnKey());
      sendMsg({ type: 'cam-on', role: D.role });
    }).catch(function(err){ dualStatus(dualCamErrorText(err)); });
  }
}
function showRemoteCamOff(on){
  var el = D.role === 'join' ? $('dualJoinRemoteCamOff') : $('dualRemoteCamOff');
  showEl(el, on);
  var rv = D.role === 'join' ? $('dualJoinRemoteVideo') : $('dualRemoteVideo');
  if(rv) rv.style.visibility = on ? 'hidden' : '';
}
/* Truthful waiting status: data-channel hello / sync measured does NOT
 * mean video arrived. The wait line only clears when the remote video
 * is really playing frames; until then it says what is happening. */
function setWaitLine(text, show){
  var el = $('dualWaitLine'); if(!el) return;
  if(text) el.textContent = text;
  showEl(el, show !== false);
}
function remoteVideoPlaying(){
  var v = D.role === 'join' ? $('dualJoinRemoteVideo') : $('dualRemoteVideo');
  return !!(v && v.srcObject && !v.paused && v.readyState >= 2 && v.videoWidth > 0);
}
function watchRemotePlaying(){
  clearInterval(D.mediaWatch);
  var ticks = 0;
  D.mediaWatch = setInterval(function(){
    ticks++;
    var v = D.role === 'join' ? $('dualJoinRemoteVideo') : $('dualRemoteVideo');
    if(v && v.srcObject && v.paused && window.TrackCam) window.TrackCam.playVideo(v);
    if(remoteVideoPlaying()){
      clearInterval(D.mediaWatch); D.mediaWatch = null; D.remotePlaying = true;
      dualStatus('Camera 2 connected ✓ — both cameras are live.');
      setWaitLine('', false);
      return;
    }
    if(ticks === 16){
      setWaitLine('Camera 2 is connected but its video has not started — tap the black Camera 2 box. If it stays black, keep Camera 2 awake with the app open, then Disconnect and connect again.');
      dualStatus('Camera 2 connected — video not playing yet. Tap the black Camera 2 box.');
    }
    if(ticks > 120){ clearInterval(D.mediaWatch); D.mediaWatch = null; }
  }, 500);
}
/* Data connected but no media stream: re-place the media call (the
 * joiner's first call can be lost while cameras start). Max 2 retries. */
function watchMediaArrival(){
  setTimeout(function(){
    if(D.remoteStream || !D.peer || !D.localStream || D.mediaTries >= 2) return;
    D.mediaTries++;
    try{
      var target = D.role === 'host' ? 'track-' + D.code + '-2' : 'track-' + D.code;
      var call = D.peer.call(target, D.localStream);
      if(call){ D.call = call; call.on('stream', onRemoteStream); call.on('error', function(){}); setTimeout(tuneAllSenders60, 500); }
    }catch(e){}
    watchMediaArrival();
  }, 6000);
}
function onRemoteStream(stream){
  D.remoteStream = stream;
  D.remoteCamOff = false; D.remotePlaying = false; D.mediaTries = 0;
  showRemoteCamOff(false);
  /* Attach ONLY to this role's visible element: the same stream in two
   * video elements (one hidden) can leave the visible one paused with
   * a play button on iOS. */
  var mine = D.role === 'join' ? $('dualJoinRemoteVideo') : $('dualRemoteVideo');
  var other = D.role === 'join' ? $('dualRemoteVideo') : $('dualJoinRemoteVideo');
  if(other && other.srcObject === stream) other.srcObject = null;
  attachStream(mine, stream);
  dualStatus('Camera 2 connected — starting its video…');
  setWaitLine('Camera 2 connected — starting its video…');
  showEl($('dualRecordRow'), true);
  showEl($('dualJoinRecordNote'), true);
  tuneAllSenders60();
  startDualRig(); startDualGestures();
  watchRemotePlaying();
}
function loadPeerJS(){
  return new Promise(function(resolve, reject){
    if(window.Peer){ resolve(); return; }
    var tried = 0;
    var urls = [
      'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
      'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'
    ];
    (function next(){
      if(tried >= urls.length){ reject(new Error('PeerJS CDN unreachable')); return; }
      var s = document.createElement('script');
      s.src = urls[tried++]; s.async = true;
      s.onload = function(){ resolve(); };
      s.onerror = function(){ next(); };
      document.head.appendChild(s);
    })();
  });
}
function setupPeerConn(conn){
  D.conn = conn;
  conn.on('open', function(){
    sendMsg({ type: 'hello', role: D.role, label: D.role === 'host' ? D.localLabel : D.localLabel });
    if(D.role === 'join' && D.localStream && D.peer){
      // Joiner calls the host with its camera stream.
      try{ D.call = D.peer.call('track-' + D.code, D.localStream); D.call.on('stream', onRemoteStream); setTimeout(tuneAllSenders60, 500); }catch(e){}
    }
  });
  conn.on('data', onMessage);
  /* v2.2.0: a closing connection stops a running recording — before
   * this, the joiner kept recording forever when the host's tab
   * closed, because the close handler only set a status line. */
  conn.on('close', function(){ if(D.recording) stopRecording('connection ended'); dualStatus('Camera 2 disconnected.'); showEl($('dualWaitLine'), true); });
}
function setupManualDC(dc){
  D.dc = dc;
  dc.onopen = function(){ sendMsg({ type: 'hello', role: D.role, label: D.localLabel }); };
  dc.onmessage = function(e){ try{ onMessage(JSON.parse(e.data)); }catch(err){} };
  dc.onclose = function(){ if(D.recording) stopRecording('connection ended'); dualStatus('Camera 2 disconnected.'); showEl($('dualWaitLine'), true); };
}
function onMessage(msg){
  if(!msg || !msg.type) return;
  if(msg.type === 'hello'){
    if(D.role === 'host') startClockSync();
    if(!D.remoteStream){
      setWaitLine('Camera 2 connected — waiting for its video…');
      dualStatus('Camera 2 connected — waiting for its video…');
      watchMediaArrival();
    }
  }
  else if(msg.type === 'label'){ /* Side/Front labels are gone — ignored */ }
  else if(msg.type === 'cam-off'){
    D.remoteCamOff = true;
    showRemoteCamOff(true);
    // The other camera's feed is gone — stop only ITS rig feed.
    unregisterDualFeed(dualRemoteKey());
    if(D.recording && D.role === 'host') stopRecording('Camera 2 was turned off');
    dualStatus('Camera 2 is off — recording waits until it is back on.');
  }
  else if(msg.type === 'cam-on'){
    D.remoteCamOff = false;
    showRemoteCamOff(false);
    registerDualFeed(dualRemoteKey());
    dualStatus('Camera 2 is back on.');
  }
  /* v2.1.9: ONLY the host (Camera 1) starts/stops recording. Start/stop
   * messages are the host's fan-out to the joiner — the host never
   * obeys one from the other side, and the joiner never sends one.
   * (Old hand-sign requests from the other device are ignored.)
   * v2.2.0: the joiner answers every 'stop' with 'stopped' (even when
   * it was already stopped), so the host knows the stop landed and
   * stops retrying. 'rec-alive' is the host's recording heartbeat —
   * the joiner's watchdog stops its own recorder if it goes quiet. */
  else if(msg.type === 'sync-ping'){ sendMsg({ type: 'sync-pong', id: msg.id, t0: msg.t0, t1: Date.now(), t2: Date.now() }); }
  else if(msg.type === 'sync-pong'){ if(D.role === 'host') onSyncPong(msg); }
  else if(msg.type === 'sync-result'){ D.syncOffsetMs = msg.offsetMs; D.syncRttMs = msg.rttMs; D.syncSamples = new Array(msg.n || 10); setSyncStatus(); }
  else if(msg.type === 'rec-started'){
    if(D.role === 'host' && D.syncOffsetMs !== null && D.recStartedAt){
      D.recOffsetMs = (msg.at - D.syncOffsetMs) - D.recStartedAt;
      setText('dualRecState', 'Recording both — Camera 2 started ' + Math.abs(Math.round(D.recOffsetMs)) + 'ms ' + (D.recOffsetMs >= 0 ? 'after' : 'before') + ' Camera 1. Stops by itself when you leave both cameras, then analyzes.');
    }
    /* Remote feed's REC badge: elapsed from the other recorder's real
     * start, converted into this device's clock when sync is measured;
     * unsynced, both started on the same message, so local start is the
     * honest approximation. */
    if(D.recording && window.TrackCam){
      var remoteStart = D.recStartedAt;
      if(typeof msg.at === 'number' && D.syncOffsetMs !== null)
        remoteStart = (D.role === 'host') ? (msg.at - D.syncOffsetMs) : (msg.at + D.syncOffsetMs);
      window.TrackCam.recBadgeStart('dual-remote',
        [D.role === 'join' ? 'dualJoinRemoteRecTimer' : 'dualRemoteRecTimer'], remoteStart);
    }
  }
  else if(msg.type === 'start'){
    if(D.role === 'join'){
      if(typeof msg.startAtHost === 'number' && typeof msg.offsetMs === 'number'){
        D.syncOffsetMs = msg.offsetMs;
        var delay = Math.max(0, (msg.startAtHost + msg.offsetMs) - Date.now());
        setText('dualJoinSyncStatus', 'Starting both cameras together in ' + (delay / 1000).toFixed(1) + 's\u2026');
        clearTimeout(D.startTimer); D.recordPending = true;
        D.startTimer = setTimeout(function(){ D.recordPending = false; startRecording(); }, delay);
      } else startRecording();
    }
  }
  else if(msg.type === 'stop'){ if(D.role === 'join'){ stopRecording('the other camera stopped'); sendMsg({ type: 'stopped' }); } }
  else if(msg.type === 'stopped'){ if(D.role === 'host'){ D.stopAcked = true; clearTimeout(D.stopRetry); D.stopRetry = null; } }
  else if(msg.type === 'rec-alive'){ if(D.role === 'join') D.lastAlive = Date.now(); }
  else if(msg.type === 'analysis'){ D.remoteAnalysis = msg.summary; maybeRenderVerdict(); }
  else if(msg.type === 'clip-meta'){ D.clipMime = msg.mime || 'video/mp4'; D.clipExpected = msg.chunks || 0; D.clipGot = 0; D.clipParts = {}; setText('dualTransfer', 'Receiving Camera 2 clip\u2026 0%'); }
  else if(msg.type === 'clip-chunk'){ D.clipParts[msg.index] = msg.data; D.clipGot++; if(D.clipExpected) setText('dualTransfer', 'Receiving Camera 2 clip\u2026 ' + Math.round(D.clipGot / D.clipExpected * 100) + '%'); }
  else if(msg.type === 'clip-done'){ assembleRemoteClip(); }
  else if(msg.type === 'bye'){ dualStatus('Camera 2 left.'); }
}

/* ---------- Host / Join flows ---------- */
function hostStart(){
  D.role = 'host'; D.mode = 'peerjs'; D.localLabel = 'Camera 1';
  showEl($('dualHostPanel'), true); showEl($('dualJoinPanel'), false);
  D.code = makeCode();
  setText('dualCode', D.code); renderJoinQr(D.code);
  dualStatus('Starting your camera…');
  startLocalCamera().then(function(){
    // Own Camera 1 rig starts now (while waiting for Camera 2); the
    // Camera 2 feed registers too and the engine picks it up the
    // moment its stream arrives.
    startDualRig(); startDualGestures();
    dualStatus('Share code ' + D.code + ' with Camera 2, then wait…');
    return loadPeerJS();
  }).then(function(){
    D.peer = new Peer('track-' + D.code);
    D.peer.on('open', function(){ dualStatus('Waiting for Camera 2… code ' + D.code); });
    D.peer.on('connection', function(conn){ setupPeerConn(conn); });
    D.peer.on('call', function(call){
      // Camera 2 is calling with its camera. Answer with our camera.
      D.call = call;
      if(D.localStream){ call.answer(D.localStream); call.on('stream', onRemoteStream); }
      else D.pendingCall = call;
    });
    D.peer.on('error', function(err){
      if(err && err.type === 'unavailable-id'){ D.code = makeCode(); setText('dualCode', D.code); renderJoinQr(D.code); dualStatus('That code was taken — new code ' + D.code + '. Share it instead.'); }
      else dualStatus('Couldn\u2019t reach the connection helper \u2014 use Connect by hand below.');
    });
  }).catch(function(err){
    dualStatus('Could not start camera or connection helper: ' + dualCamErrorText(err) + ' \u2014 use Connect by hand below, or one camera.');
    showEl($('dualManualHost'), true);
  });
}
function joinStart(){
  var input = $('dualJoinCode');
  var code = (input && input.value ? input.value : '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if(code.length < 4){ dualStatus('Type the 6-letter code shown on Camera 1.'); return; }
  D.role = 'join'; D.mode = 'peerjs'; D.code = code; D.localLabel = 'Camera 2';
  showEl($('dualJoinPanel'), true);
  dualStatus('Starting your camera…');
  startLocalCamera().then(function(){
    startDualRig(); startDualGestures(); // this device IS Camera 2 — its rig runs on its own feed
    dualStatus('Connecting to Camera 1…');
    return loadPeerJS();
  }).then(function(){
    D.peer = new Peer('track-' + code + '-2');
    D.peer.on('open', function(){
      var conn = D.peer.connect('track-' + code, { reliable: true });
      setupPeerConn(conn);
    });
    D.peer.on('call', function(call){
      D.call = call;
      if(D.localStream){ call.answer(D.localStream); call.on('stream', onRemoteStream); }
      else D.pendingCall = call;
    });
    D.peer.on('error', function(){
      dualStatus('Couldn\u2019t reach Camera 1 \u2014 check the code, or use Connect by hand below.');
      showEl($('dualManualJoin'), true);
    });
  }).catch(function(err){
    dualStatus('Could not start camera or connection helper: ' + dualCamErrorText(err) + ' \u2014 use Connect by hand below.');
    showEl($('dualManualJoin'), true);
  });
}

/* ---------- Manual signaling fallback (copy-paste offer/answer) ---------- */
function waitIce(pc){
  return new Promise(function(resolve){
    if(pc.iceGatheringState === 'complete'){ resolve(); return; }
    var done = false;
    function finish(){ if(!done){ done = true; resolve(); } }
    pc.addEventListener('icegatheringstatechange', function(){ if(pc.iceGatheringState === 'complete') finish(); });
    setTimeout(finish, 4000); // show the code with whatever candidates we have
  });
}
function makePC(){
  /* Offline/manual pairing: NO iceServers at all — host candidates only,
   * so no STUN/internet is touched. The two devices still need a radio
   * link (iPhone Personal Hotspot with no internet, or same Wi-Fi);
   * WebRTC in a web app cannot use Bluetooth on iPhone/iPad. */
  var pc = new RTCPeerConnection({ iceServers: [] });
  pc.ontrack = function(e){ if(e.streams && e.streams[0]) onRemoteStream(e.streams[0]); };
  return pc;
}

/* Offline codes: TA1. = gzip+base64url (fits a QR), TA0. = plain base64
 * (older codes / no CompressionStream). Legacy bare base64 still parses. */
function b64urlFromBytes(bytes){
  var bin = ''; for(var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function bytesFromB64url(t){
  var b = t.replace(/-/g, '+').replace(/_/g, '/'); while(b.length % 4) b += '=';
  var bin = atob(b), out = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function packDesc(desc){
  var json = JSON.stringify(desc);
  if(typeof CompressionStream !== 'undefined'){
    var cs = new CompressionStream('gzip');
    var stream = new Blob([json]).stream().pipeThrough(cs);
    return new Response(stream).arrayBuffer().then(function(buf){
      return 'TA1.' + b64urlFromBytes(new Uint8Array(buf));
    }).catch(function(){ return 'TA0.' + btoa(json); });
  }
  return Promise.resolve('TA0.' + btoa(json));
}
function unpackDesc(text){
  var t = (text || '').trim();
  if(t.indexOf('TA1.') === 0){
    if(typeof DecompressionStream === 'undefined') return Promise.reject(new Error('gzip unsupported'));
    var ds = new DecompressionStream('gzip');
    var stream = new Blob([bytesFromB64url(t.slice(4))]).stream().pipeThrough(ds);
    return new Response(stream).text().then(function(json){ return JSON.parse(json); });
  }
  if(t.indexOf('TA0.') === 0) t = t.slice(4);
  return Promise.resolve(JSON.parse(atob(t)));
}
/* Draw a code as a QR (level L = most capacity). If the QR library has
 * not loaded (offline first visit) or the code is too long, say so
 * plainly — the paste code below always works. */
function renderCodeQr(boxId, code, who){
  var box = $(boxId); if(!box) return;
  box.innerHTML = '';
  function fallback(msg){ box.innerHTML = '<p class="dual-note">' + msg + '</p>'; }
  function draw(){
    try{
      var level = (window.QRCode && window.QRCode.CorrectLevel) ? window.QRCode.CorrectLevel.L : undefined;
      new window.QRCode(box, { text: code, width: 260, height: 260, correctLevel: level });
    }catch(e){ fallback('QR too dense for this code — copy/paste the code below to ' + who + ' instead.'); }
  }
  if(window.QRCode){ draw(); return; }
  var urls = ['https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
              'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js'];
  var tried = 0;
  (function next(){
    if(tried >= urls.length){ fallback('QR maker not loaded yet (needs one online visit) — copy/paste the code below to ' + who + '.'); return; }
    var sc = document.createElement('script');
    sc.src = urls[tried++]; sc.async = true;
    sc.onload = draw; sc.onerror = next;
    document.head.appendChild(sc);
  })();
}
/* Scan a QR with this device's camera where the browser supports it
 * (BarcodeDetector). iPhone/iPad Safari may not — then paste the code. */
function scanCodeQr(textareaId, videoId){
  var ta = $(textareaId);
  if(typeof window === 'undefined' || !('BarcodeDetector' in window)){
    dualStatus('This browser cannot scan QR codes in the app — paste the code instead (or open the app once online so everything is cached).');
    return;
  }
  var detector;
  try{ detector = new window.BarcodeDetector({ formats: ['qr_code'] }); }
  catch(e){ dualStatus('QR scanning is not available here — paste the code instead.'); return; }
  var video = $(videoId);
  var tempStream = null;
  function cleanup(){ if(tempStream){ tempStream.getTracks().forEach(function(t){ t.stop(); }); tempStream = null; if(video) video.srcObject = D.localStream || null; } }
  function loop(deadline){
    if(Date.now() > deadline){ cleanup(); dualStatus('No QR seen — point the camera at the other screen, or paste the code.'); return; }
    detector.detect(video).then(function(codes){
      if(codes && codes.length && codes[0].rawValue){
        if(ta) ta.value = codes[0].rawValue.trim();
        cleanup();
        dualStatus('QR scanned — code filled in. Tap the connect/create button.');
        return;
      }
      setTimeout(function(){ loop(deadline); }, 250);
    }).catch(function(){ setTimeout(function(){ loop(deadline); }, 250); });
  }
  dualStatus('Scanning… point this camera at the QR on the other screen.');
  if(video && video.srcObject){ loop(Date.now() + 20000); return; }
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ dualStatus('No camera access for scanning — paste the code instead.'); return; }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }).then(function(stream){
    tempStream = stream;
    if(video){ attachStream(video, stream); }
    loop(Date.now() + 20000);
  }).catch(function(){ dualStatus('Camera blocked for scanning — paste the code instead.'); });
}
function manualHostStart(){
  D.role = 'host'; D.mode = 'manual'; D.localLabel = 'Camera 1';
  dualStatus('Offline connect: starting camera\u2026');
  startLocalCamera().then(function(){
    startDualRig(); startDualGestures(); // own Camera 1 rig starts now
    D.pc = makePC();
    D.localStream.getTracks().forEach(function(t){ D.pc.addTrack(t, D.localStream); }); tuneSender60(D.pc);
    var dc = D.pc.createDataChannel('control');
    setupManualDC(dc);
    return D.pc.createOffer().then(function(o){ return D.pc.setLocalDescription(o); }).then(function(){ return waitIce(D.pc); }).then(function(){
      return packDesc(D.pc.localDescription);
    }).then(function(code){
      var ta = $('dualOfferOut'); if(ta) ta.value = code;
      renderCodeQr('dualOfferQr', code, 'Camera 2');
      dualStatus('Offline offer ready: Camera 2 scans this QR (or paste the code there), then bring its answer back here.');
    });
  }).catch(function(err){ dualStatus('Offline connect failed: ' + dualCamErrorText(err)); });
}
function manualHostAccept(){
  var ta = $('dualAnswerIn');
  unpackDesc(ta && ta.value).then(function(ans){
    return D.pc.setRemoteDescription(ans);
  }).then(function(){ dualStatus('Offline connect accepted \u2014 waiting for Camera 2\u2019s video\u2026'); })
  .catch(function(){ dualStatus('That answer code did not parse — scan or copy it exactly.'); });
}
function manualJoinAccept(){
  D.role = 'join'; D.mode = 'manual'; D.localLabel = 'Camera 2';
  var ta = $('dualJoinOfferIn');
  dualStatus('Offline connect: reading offer, starting camera\u2026');
  unpackDesc(ta && ta.value).then(function(offer){
  return startLocalCamera().then(function(){
    startDualRig(); startDualGestures(); // this device IS Camera 2 — its rig runs on its own feed
    D.pc = makePC();
    D.localStream.getTracks().forEach(function(t){ D.pc.addTrack(t, D.localStream); }); tuneSender60(D.pc);
    D.pc.ondatachannel = function(e){ setupManualDC(e.channel); };
    return D.pc.setRemoteDescription(offer).then(function(){ return D.pc.createAnswer(); })
      .then(function(a){ return D.pc.setLocalDescription(a); })
      .then(function(){ return waitIce(D.pc); })
      .then(function(){ return packDesc(D.pc.localDescription); })
      .then(function(code){
        var out = $('dualJoinAnswerOut'); if(out) out.value = code;
        renderCodeQr('dualAnswerQr', code, 'Camera 1');
        dualStatus('Offline answer ready: Camera 1 scans this QR (or paste the code there) and taps Connect.');
      });
  });
  }).catch(function(err){ dualStatus('Offline connect failed: ' + dualCamErrorText(err) + ' — check the offer code was scanned/copied exactly.'); });
}

/* ---------- Recording: synced start, auto-stop, transfer ---------- */
function pickMime(){
  var cands = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
  for(var i = 0; i < cands.length; i++){
    try{ if(window.MediaRecorder && MediaRecorder.isTypeSupported(cands[i])) return cands[i]; }catch(e){}
  }
  return '';
}
function hostRecord(){
  if(D.recording || D.recordPending) return true; /* already rolling / scheduled */
  // Recording waits for any camera that is off — never a black feed.
  if(D.camOff || !D.localStream){ dualStatus('Turn Camera 1 on first — recording waits until it is back on.'); return false; }
  if(D.remoteCamOff){ dualStatus('Camera 2 is off — recording waits until it is back on.'); return false; }
  /* No clip-length cap. Recording runs until the athlete leaves
   * both cameras (auto-stop, armed after being seen), the host taps
   * Stop video, holds 2 fingers, turns a camera off, or disconnects. */
  D.recOffsetMs = null;
  if(D.syncOffsetMs !== null){
    var startAtHost = Date.now() + 2000;
    sendMsg({ type: 'start', startAtHost: startAtHost, offsetMs: D.syncOffsetMs });
    setText('dualRecState', 'Starting both cameras together in 2.0s\u2026');
    var rb0 = $('dualRecordBtn'); if(rb0) rb0.disabled = true;
    clearTimeout(D.startTimer); D.recordPending = true;
    D.startTimer = setTimeout(function(){ D.recordPending = false; startRecording(); }, 2000);
  } else {
    sendMsg({ type: 'start' });
    startRecording();
  }
  return D.recording || D.recordPending;
}
function startRecording(){
  D.recordPending = false;
  if(D.recording || !D.localStream) return;
  var mime = pickMime();
  D.chunks = []; D.localBlob = null; D.localAnalysis = null; D.remoteAnalysis = null; D.frameShotsByLabel = {}; D.lastVerdictList = []; var bd = $('dualBreakdown'); if(bd) bd.innerHTML = '';
  /* v4.0.2: new recording clears the old verdict — no stale % on
   * screen while the new clip scans. */
  setText('dualVerdict', 'Scanning — recording, no score yet.');
  var vc = $('dualVerdictCards'); if(vc) vc.innerHTML = '';
  var vcb = $('dualVerdictCombined'); if(vcb) vcb.innerHTML = '';
  showEl($('dualVerdictBox'), true);
  try{ D.recorder = new MediaRecorder(D.localStream, mime ? { mimeType: mime } : undefined); }
  catch(e){ dualStatus('This browser cannot record video — try Safari or Chrome.'); return; }
  D.recorder.ondataavailable = function(e){ if(e.data && e.data.size) D.chunks.push(e.data); };
  D.recorder.onstop = onLocalStopped;
  D.recorder.start(250);
  D.recording = true; D.recStartedAt = Date.now();
  /* REC badge on this device's own feed, from the real recorder start.
   * Both sides announce rec-started so the other device can show the
   * remote feed's badge only once that recorder is really rolling. */
  if(window.TrackCam) window.TrackCam.recBadgeStart('dual-local',
    [D.role === 'join' ? 'dualJoinLocalRecTimer' : 'dualLocalRecTimer'], D.recStartedAt);
  sendMsg({ type: 'rec-started', at: D.recStartedAt });
  /* v2.2.0 stop-sync: fresh state for this recording. The host sends a
   * heartbeat while recording; the joiner stops itself if the heartbeat
   * goes quiet (host tab frozen/crashed) or the connection closes. */
  D.stopAcked = false; D.stopTries = 0;
  clearTimeout(D.stopRetry); D.stopRetry = null;
  clearInterval(D.aliveTimer); D.aliveTimer = null;
  clearInterval(D.aliveWatchTimer); D.aliveWatchTimer = null;
  D.photoSent = false; D.notified = false;
  if(D.role === 'host'){
    D.aliveTimer = setInterval(function(){
      if(D.recording) sendMsg({ type: 'rec-alive' });
    }, 2000);
  } else {
    D.lastAlive = Date.now();
    D.aliveWatchTimer = setInterval(function(){
      if(D.recording && Date.now() - D.lastAlive > 6000) stopRecording('lost contact with Camera 1');
    }, 2000);
  }
  D.autoStop = { seenPolls: 0, armed: false, missingSince: 0, counting: false };
  startPoseWatch();
  if(window.TrackVoiceCue) window.TrackVoiceCue('Recording'); else announceDual('Recording has started.');
  setText('dualRecState', D.role === 'host'
    ? 'Recording… stops by itself when you leave both cameras, then analyzes. Or tap Stop video / hold 2 fingers.'
    : 'Recording… Camera 1 stops both when you leave both cameras, then it analyzes.');
  showEl($('dualStopBtn'), true);
  var rb = $('dualRecordBtn'); if(rb) rb.disabled = true;
}
function stopRecording(reason, silent){
  if(!D.recording) return;
  D.recording = false;
  if(window.TrackCam){ window.TrackCam.recBadgeStop('dual-local'); window.TrackCam.recBadgeStop('dual-remote'); }
  /* 'Analyzing' cue fires in onLocalStopped when the scan begins. */
  clearTimeout(D.stopRetry); D.stopRetry = null;
  clearInterval(D.aliveTimer); D.aliveTimer = null;
  clearInterval(D.aliveWatchTimer); D.aliveWatchTimer = null;
  stopPoseWatch();
  try{ if(D.recorder && D.recorder.state !== 'inactive') D.recorder.stop(); }catch(e){}
  setText('dualRecState', 'Stopped (' + (reason || 'done') + ') — processing clip…');
  showEl($('dualStopBtn'), false);
  var rb = $('dualRecordBtn'); if(rb) rb.disabled = false;
  // Tell the other side to stop too (idempotent — a second stop is a no-op).
  sendMsg({ type: 'stop' });
  /* v2.2.0: the joiner answers 'stopped'. If no answer lands in 1.5s,
   * the 'stop' was probably lost — send it again, up to 2 retries. */
  if(D.role === 'host'){
    D.stopTries = 0;
    (function scheduleRetry(){
      D.stopRetry = setTimeout(function(){
        if(D.stopAcked) return;
        if(D.stopTries >= 2) return;
        D.stopTries++;
        sendMsg({ type: 'stop' });
        scheduleRetry();
      }, 1500);
    })();
  }
}
function onLocalStopped(){
  if(window.TrackVoiceCue) window.TrackVoiceCue('Analyzing');
  D.localBlob = new Blob(D.chunks, { type: (D.recorder && D.recorder.mimeType) || 'video/mp4' });
  setText('dualRecState', 'Clip saved \u2014 checking this camera\u2026');
  runLocalAnalysis();
  if(D.role === 'join'){
    sendClip(D.localBlob);
    showOwnReplay();
  } else {
    maybeShowReplay();
  }
}
function startPoseWatch(){
  // Calibration watch + (host only) auto-stop watch. The rig's own
  // inference feeds both, so this runs even before window.Pose loads.
  D.poseSeen = false; D.poseMissingSince = 0;
  if(window.Pose){
    try{
      if(!D.watchPose){
        D.watchPose = new Pose({ locateFile: function(f){ return 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/' + f; } });
        D.watchPose.setOptions({ modelComplexity: 1, smoothLandmarks: true, enableSegmentation: true, smoothSegmentation: true, minDetectionConfidence: 0.6, minTrackingConfidence: 0.6 });
        D.watchPose.onResults(function(res){
          handlePresencePose(res && res.poseLandmarks, res && res.segmentationMask);
        });
      }
    }catch(e){ /* rig feed below still drives presence + auto-stop */ }
  }
  clearInterval(D.watchTimer);
  D.watchTimer = setInterval(function(){
    if(!D.recording && !D.calibPending) return;
    if(D.recording) autoStopTick();
    // Prefer the rig's already-running pose — one inference feeds the
    // rig, the gestures, AND the presence watch (no second pipeline).
    var rigLm = window.TrackRig ? window.TrackRig.getPoseLandmarks(dualOwnKey()) : null;
    if(rigLm){ handlePresencePose(rigLm); return; }
    var v = D.role === 'host' ? $('dualLocalVideo') : $('dualJoinLocalVideo');
    if(v && v.readyState >= 2 && D.watchPose){ D.watchPose.send({ image: v }).catch(function(){}); }
  }, 150);
}
/* ---------- Auto-stop: athlete leaves BOTH cameras -> stop + analyze ----------
 * User Dec 31: "once the athlete is no longer visible on the camera
 * it can stop recording and analyze." Host decides (it sees both
 * rigs); the existing stop-sync stops Camera 2 and each side's
 * onLocalStopped runs its analysis, then the combined verdict.
 * Guards so a dropped frame can never end a rep (the old v2.2.0
 * complaint): the athlete must be clearly seen on 3 polls first
 * (armed), then gone from BOTH feeds continuously for 2s, the clip
 * must be at least 3s long, and pose inference must actually be
 * running — a stalled model reads as "unknown", never as "gone".
 * Reappearing on either camera cancels the countdown. */
var AUTO_STOP_ARM_POLLS = 3, AUTO_STOP_MISSING_MS = 2000, AUTO_STOP_MIN_REC_MS = 3000;
function athleteSeenIn(lm){
  if(!lm) return false;
  function vis(i){ var pt = lm[i]; if(!pt) return 0; return pt.visibility === undefined ? 1 : pt.visibility; }
  return vis(0) > 0.5 || vis(11) > 0.5 || vis(12) > 0.5 || vis(23) > 0.5 || vis(24) > 0.5;
}
/* Pure step over the auto-stop state — smoke test drives it with a
 * fake clock. Returns 'stop' exactly once when every guard passes. */
function autoStopStep(st, seenEither, inferAlive, now, recStartedAt){
  if(seenEither){
    st.seenPolls++;
    if(st.seenPolls >= AUTO_STOP_ARM_POLLS) st.armed = true;
    st.missingSince = 0; st.counting = false;
    return '';
  }
  if(!st.armed) return '';
  /* v4.11.5: a stalled model must never freeze the countdown. Before,
   * inferAlive went false the moment the athlete left (empty frames
   * were not counted as inferences), missingSince reset every tick,
   * and recording never stopped. Now: keep counting; if inference
   * stays dead 4s into the countdown, stop + analyze anyway — the
   * clip is saved either way, a stuck recording helps nobody. */
  if(!inferAlive && st.missingSince && now - st.missingSince >= 4000 &&
     now - recStartedAt >= AUTO_STOP_MIN_REC_MS) return 'stop';
  if(!inferAlive && !st.missingSince){ st.missingSince = now; st.counting = true; return 'counting'; }
  if(!st.missingSince){ st.missingSince = now; st.counting = true; return 'counting'; }
  st.counting = true;
  if(now - st.missingSince >= AUTO_STOP_MISSING_MS && now - recStartedAt >= AUTO_STOP_MIN_REC_MS) return 'stop';
  return 'counting';
}
function autoStopTick(){
  if(D.role !== 'host' || !D.recording || !window.TrackRig) return;
  var seen = athleteSeenIn(window.TrackRig.getPoseLandmarks('dual-cam1')) ||
             athleteSeenIn(window.TrackRig.getPoseLandmarks('dual-cam2'));
  var inferAlive = false;
  try{
    var fps = window.TrackRig.getFps();
    var lastInfer = window.TrackRig.getLastInferAt ? window.TrackRig.getLastInferAt() : 0;
    inferAlive = !!((fps && fps.infer > 0) || (lastInfer && Date.now() - lastInfer < 3000));
  }catch(e){}
  var wasCounting = D.autoStop.counting;
  var verdict = autoStopStep(D.autoStop, seen, inferAlive, Date.now(), D.recStartedAt);
  if(verdict === 'stop'){
    setText('dualRecState', 'You left both cameras — stopping and analyzing…');
    stopRecording('athlete left both cameras');
  } else if(verdict === 'counting'){
    var left = Math.max(1, Math.ceil((AUTO_STOP_MISSING_MS - (Date.now() - D.autoStop.missingSince)) / 1000));
    setText('dualRecState', 'Out of both cameras — stopping in ' + left + 's and analyzing. Step back in to keep recording.');
  } else if(wasCounting && seen){
    setText('dualRecState', 'Recording… stops by itself when you leave both cameras, then analyzes. Or tap Stop video / hold 2 fingers.');
  }
}
/* Presence handler shared by the pose watch and the rig feed: a person
 * counts as seen when a visible landmark is present (rig landmarks
 * carry visibility; raw MediaPipe landmarks always count). */
function handlePresencePose(lm, mask){
  /* v4.0.1: presence means a HUMAN — background objects don't count. */
  if(lm && window.TrackRig && window.TrackRig.isHumanPose &&
     !window.TrackRig.isHumanPose(lm, window.TrackRig.maskSampler ? window.TrackRig.maskSampler(mask) : null)) lm = null;
  var now = Date.now();
  function vis(i){ var pt = lm && lm[i]; if(!pt) return 0; return pt.visibility === undefined ? 1 : pt.visibility; }
  var seen = !!(lm && (vis(0) > 0.5 || vis(11) > 0.5 || vis(12) > 0.5));
  if(D.calibPending && seen){
    var sh = { x: (lm[11].x + lm[12].x) / 2, y: (lm[11].y + lm[12].y) / 2 };
    var hip = { x: (lm[23].x + lm[24].x) / 2, y: (lm[23].y + lm[24].y) / 2 };
    D.calib = { torso: Math.hypot(sh.x - hip.x, sh.y - hip.y), at: now };
    D.calibPending = false;
    setText('dualCalibState', 'Lined up ✓ — frame locked.');
  }
  if(seen){ D.poseSeen = true; D.poseMissingSince = 0; }
  else if(D.poseSeen && !D.poseMissingSince){ D.poseMissingSince = now; }
  /* Presence here feeds calibration only. Auto-stop is the separate
   * both-feeds watch above (autoStopTick): armed only after the
   * athlete is clearly seen, 2s gone from BOTH cameras, inference
   * alive — never one dropped frame on one feed. */
}
function stopPoseWatch(){ clearInterval(D.watchTimer); D.watchTimer = null; }

/* ---------- Skeleton rig on BOTH camera videos + hand signs ----------
 * Why v2.1.5's rig never showed on Giel's real devices (diagnosed from
 * the v2.1.5 code, not guessed): the old startDualSkeleton() only ever
 * ran on the Camera 2 feed, only started when the remote stream
 * arrived, and — worst — failed SILENTLY: if the pose model was still
 * downloading from the CDN, `if(!window.Pose || !window.TrackAISkeleton)
 * return;` just bailed with no message and nothing on screen. On top of
 * that, a cached v2.1.4 build had no dual rig code at all. v2.1.6 fixes
 * all three: rigs on BOTH feeds, started as soon as each feed is live,
 * and status lines that say what is actually happening.
 *
 * Both rigs run through the shared rig engine (js/rig.js): full pose
 * (all 33 landmarks) PLUS both hands with every finger joint, drawn ON
 * the person in each video, snapped to the latest inference every
 * frame — no interpolation glide. The engine runs ONE pose+hands
 * pipeline at a capped rate, alternating between the two feeds —
 * never two full-rate pipelines that lag the preview.
 * Hand signs are read from the HOST's Camera 1 feed ONLY (v2.1.9):
 * 1 finger held ~1s = start, 2 fingers held ~1s = stop + deep check,
 * same exact announcements as the single camera. Camera 2 never
 * starts/stops — its signs used to cancel Camera 1's hold (the other
 * hand hanging at your side reads as a different sign), so the hold
 * never fired. */
/* v4.11.3: preview stage follows the stream's real aspect (portrait
 * phone = portrait stage, no black sides / squeeze). Canvas sits in
 * the same stage, so rig mapping stays exact. */
function syncDualAspect(video){
  if(!video || !video.videoWidth || !video.videoHeight) return;
  var ar = video.videoWidth / video.videoHeight;
  if(video._dualAr === ar) return;
  video._dualAr = ar;
  var stage = video.parentElement;
  if(stage){ stage.style.setProperty('--ar', String(ar));
    if(window.TrackCam) TrackCam.setStageRotation(stage, parseInt(stage.getAttribute('data-rot') || '0', 10) || 0); }
  video.style.setProperty('--ar', String(ar));
}
/* v4.11.4 fit backstop: loadedmetadata can fire before the rig
 * registers (stream attached while the panel was hidden), leaving
 * the stage at the default 4:3 — portrait Camera 2 with black
 * sides, landscape Camera 1 with black bars. Poll every preview
 * video on the existing 500ms fps tick; sync is a no-op once the
 * shape matches. */
function syncAllDualAspects(){
  ['dualLocalVideo','dualRemoteVideo','dualJoinLocalVideo','dualJoinRemoteVideo',
   'dualReplayA','dualReplayB'].forEach(function(id){
    var v = $(id); if(v) syncDualAspect(v);
  });
}
function watchDualAspect(video){
  if(!video || video._dualAspectWatched) return;
  video._dualAspectWatched = true;
  ['loadedmetadata','resize','playing','canplay','timeupdate'].forEach(function(ev){
    video.addEventListener(ev, function(){ syncDualAspect(video); });
  });
  syncDualAspect(video);
}
function dualOwnVideo(){
  return D.role === 'join' ? $('dualJoinLocalVideo') : $('dualLocalVideo');
}
function dualRemoteVideoEl(){
  return D.role === 'join' ? $('dualJoinRemoteVideo') : $('dualRemoteVideo');
}
function dualOwnCanvas(){
  return D.role === 'join' ? $('dualJoinLocalSkel') : $('dualLocalSkel');
}
function dualRemoteCanvas(){
  return D.role === 'join' ? $('dualJoinRemoteSkel') : $('dualRemoteSkel');
}
function dualOwnKey(){ return D.role === 'join' ? 'dual-cam2' : 'dual-cam1'; }
function dualRemoteKey(){ return D.role === 'join' ? 'dual-cam1' : 'dual-cam2'; }
/* v2.1.7: per-feed rig status. kind is that feed's own latest report
 * (its rig calls back with its key). The line is computed from what the
 * feeds actually report: "Skeleton on" appears only when at least one
 * feed's rig is drawing, and names which camera(s). "Couldn't load"
 * appears only when NO feed is on and one has genuinely failed. A call
 * with no key (legacy / global) applies to both feeds. */
function setDualRigStatus(kind, key){
  if(key) D.rigStatusByKey[key] = kind;
  else { D.rigStatusByKey['dual-cam1'] = kind; D.rigStatusByKey['dual-cam2'] = kind; }
  var okFeeds = [], anyPoseFail = false, anyHandsFail = false, anyStarting = false;
  ['dual-cam1', 'dual-cam2'].forEach(function(k){
    var s = D.rigStatusByKey[k] || '';
    /* v2.1.9: 'smooth' counts as on — the engine no longer steps down,
     * so a 'smooth' report (old build or stale state) just means drawing. */
    if(s === 'ok' || s === 'smooth') okFeeds.push(k);
    else if(s === 'poseFail') anyPoseFail = true;
    else if(s === 'handsFail') anyHandsFail = true;
    else if(s === 'starting') anyStarting = true;
  });
  function camLabel(k){ return k === 'dual-cam1' ? 'Camera 1' : 'Camera 2'; }
  var msg = '';
  if(okFeeds.length === 2) msg = 'Skeleton on — rig follows you on both cameras.';
  else if(okFeeds.length === 1) msg = 'Skeleton on — rig follows you on ' + camLabel(okFeeds[0]) + '.';
  else if(okFeeds.length === 0 && (D.rigStatusByKey['dual-cam1'] === 'lost' || D.rigStatusByKey['dual-cam2'] === 'lost' ||
      D.rigStatusByKey['dual-cam1'] === 'searching' || D.rigStatusByKey['dual-cam2'] === 'searching'))
    msg = 'Skeleton searching — step back so your whole body is in frame on both cameras.';
  else if(anyPoseFail) msg = "Skeleton couldn't load yet — retrying automatically. Check your connection if it stays.";
  else if(anyHandsFail) msg = "Hand tracking didn't load — hand signs won't work. Check your connection and reload.";
  else if(anyStarting) msg = 'Starting skeleton…';
  setText('dualRigStatus', msg);
  setText('dualJoinRigStatus', msg);
}
function setDualGestureStatus(kind, camLabel){
  var prefix = camLabel ? camLabel + ': ' : '';
  var msgs = {
    holdStart: prefix + '✋ 1 finger — starting recording… (keep holding)',
    holdStop: prefix + '✌️ 2 fingers — stopping recording… (keep holding)',
    joinerIdle: 'Main camera controls recording — hold this camera steady on your side.',
    noFace: 'Face not visible — look at a camera.',
    noHand: 'No hand seen — hold up a hand where a camera can see it.',
    handSeen: prefix + 'I see your hand — hold 1 finger to start recording.',
    recording: '● Recording… hold up 2 fingers to stop.'
  };
  var msg = msgs[kind] || '';
  setText('dualGestureStatus', msg);
  setText('dualJoinGestureStatus', msg);
}
function dualRigStatusCb(kind, key){ setDualRigStatus(kind, key); }
function registerDualFeed(key){
  if(!window.TrackRig) return;
  var isOwn = key === dualOwnKey();
  var video = isOwn ? dualOwnVideo() : dualRemoteVideoEl();
  var canvas = isOwn ? dualOwnCanvas() : dualRemoteCanvas();
  if(!video || !canvas) return;
  watchDualAspect(video);
  /* v4.11.4: hand signs are read on the host's Camera 1 only, so
   * Hands runs there only — both feeds pose at full rate instead
   * of starving behind two pose+hands pipelines. The stale window
   * covers the two-feed inference cycle so the rig holds between
   * fresh poses instead of vanishing. */
  window.TrackRig.registerFeed(key, video, canvas, {
    onStatus: dualRigStatusCb,
    wantsHands: D.role === 'host' && key === 'dual-cam1',
    staleMs: 1400
  });
}
function unregisterDualFeed(key){
  if(window.TrackRig) window.TrackRig.unregisterFeed(key);
}
function startDualRig(){
  if(D.rigStarted) return;
  D.rigStarted = true;
  // Own feed first (it is live), remote feed too (engine skips it
  // until the remote stream arrives — no error, no stuck state).
  registerDualFeed(dualOwnKey());
  registerDualFeed(dualRemoteKey());
  /* v2.2.0: live fps readout under the rig status line. */
  clearInterval(D.fpsTimer);
  D.fpsTimer = setInterval(updateDualFps, 500);
}
function stopDualRig(){
  D.rigStarted = false;
  clearInterval(D.fpsTimer); D.fpsTimer = null;
  unregisterDualFeed('dual-cam1');
  unregisterDualFeed('dual-cam2');
  setDualRigStatus('');
}
function dualGestureStart(){
  /* v2.1.9: ONLY the host's own Camera 1 signs start/stop. The joiner
   * never gets here (its gesture tick returns early), and this guard is
   * the backstop. The host's start fans out to the joiner. */
  if(D.role !== 'host') return;
  hostRecord();
}
function dualGestureStop(){
  if(D.role !== 'host') return;
  stopRecording('hand sign');
}
function dualGestureTick(){
  if(!D.role || !window.TrackRig) return;
  /* v2.1.9: ONLY the main camera (Camera 1, on the host device) starts
   * and stops recording. The joiner (Camera 2) never processes signs —
   * its tick just shows the idle line and returns, so it can never send
   * a start/stop request.
   *
   * Why host-only: with both feeds sampled, the OTHER feed kept
   * cancelling the hold — e.g. Camera 1 sees 1 finger, but Camera 2
   * sees the other hand hanging at your side (0 or 5 fingers), and the
   * old "different sign cancels the hold" rule reset the ~1s hold
   * before it could fire. One feed, one verdict, no cross-feed fight. */
  if(D.role !== 'host'){
    setDualGestureStatus('joinerIdle');
    return;
  }
  var key = dualOwnKey(); // on the host this is always 'dual-cam1'
  var g = window.TrackRig.getGesture(key);
  var handSeen = !!(g && g.fresh && g.handSeen);
  var seenCount = (g && g.fresh) ? g.count : -1;
  var want = '';
  if(g && g.fresh && g.count === 1 && !D.recording) want = 'start';
  else if(g && g.fresh && g.count === 2 && D.recording) want = 'stop';
  if(want){
    D.gestureMissCount = 0;
    D.gestureHoldCam = 'Camera 1';
    if(want === D.gestureHoldKind) D.gestureHoldCount++;
    else { D.gestureHoldKind = want; D.gestureHoldCount = 1; }
  } else if(D.gestureHoldKind){
    /* A hand seen on Camera 1 showing a DIFFERENT sign cancels the hold
     * at once (the user changed their hand — not a dropped frame).
     * Only a hand seen with NO readable count, or no hand at all,
     * gets grace. */
    var need = D.gestureHoldKind === 'start' ? 1 : 2;
    var contradicted = handSeen && seenCount >= 0 && seenCount !== need;
    if(contradicted){ D.gestureHoldKind = ''; D.gestureHoldCount = 0; D.gestureMissCount = 0; }
    else {
      /* v2.1.7 hold grace: one dropped frame does not reset the hold.
       * Keep counting after up to 3 missed ticks; only then give up. */
      D.gestureMissCount++;
      if(D.gestureMissCount > 3){ D.gestureHoldKind = ''; D.gestureHoldCount = 0; D.gestureMissCount = 0; }
    }
  }
  /* A hold in progress (or inside its grace gap) keeps showing the hold
   * line — the status must not flicker away on one dropped frame. */
  if(D.gestureHoldKind === 'start'){
    setDualGestureStatus('holdStart', D.gestureHoldCam || '');
    if(D.gestureHoldCount >= 10){ D.gestureHoldKind = ''; D.gestureHoldCount = 0; D.gestureMissCount = 0; dualGestureStart(); }
  } else if(D.gestureHoldKind === 'stop'){
    setDualGestureStatus('holdStop', D.gestureHoldCam || '');
    if(D.gestureHoldCount >= 10){ D.gestureHoldKind = ''; D.gestureHoldCount = 0; D.gestureMissCount = 0; dualGestureStop(); }
  } else if(D.recording){
    setDualGestureStatus('recording');
  } else if(handSeen){
    // Face not required — a hand sign alone starts/stops recording.
    setDualGestureStatus('handSeen', 'Camera 1');
  } else {
    setDualGestureStatus('noHand');
  }
}
function startDualGestures(){
  if(D.gestureTimer) return;
  D.gestureHoldKind = ''; D.gestureHoldCount = 0; D.gestureMissCount = 0; D.gestureHoldCam = '';
  D.gestureTimer = setInterval(dualGestureTick, 120);
}
function stopDualGestures(){
  clearInterval(D.gestureTimer); D.gestureTimer = null;
  D.gestureHoldKind = ''; D.gestureHoldCount = 0; D.gestureMissCount = 0; D.gestureHoldCam = '';
  setDualGestureStatus('');
}

/* ---------- Clip transfer (base64 chunks, same path on both transports) ---------- */
function arrayBufferToBase64(buf){
  var bytes = new Uint8Array(buf), out = '', CH = 0x8000;
  for(var i = 0; i < bytes.length; i += CH) out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(out);
}
function base64ToBlob(b64, type){
  var s = atob(b64), buf = new ArrayBuffer(s.length), v = new Uint8Array(buf);
  for(var i = 0; i < s.length; i++) v[i] = s.charCodeAt(i);
  return new Blob([buf], { type: type || 'video/mp4' });
}
function sendClip(blob){
  var reader = new FileReader();
  reader.onload = function(){
    var b64 = arrayBufferToBase64(reader.result), CH = 30000;
    var total = Math.ceil(b64.length / CH);
    sendMsg({ type: 'clip-meta', size: reader.result.byteLength, chunks: total, mime: blob.type });
    for(var i = 0; i < total; i++) sendMsg({ type: 'clip-chunk', index: i, data: b64.slice(i * CH, (i + 1) * CH) });
    sendMsg({ type: 'clip-done' });
    setText('dualTransfer', 'Camera 2 clip sent to Camera 1 ✓');
  };
  reader.readAsArrayBuffer(blob);
}
function assembleRemoteClip(){
  var b64 = '';
  for(var i = 0; i < D.clipExpected; i++){ if(D.clipParts[i] === undefined){ setText('dualTransfer', 'Camera 2 clip transfer didn\u2019t finish \u2014 replaying this camera only.'); maybeShowReplay(); return; } b64 += D.clipParts[i]; }
  D.remoteBlob = base64ToBlob(b64, D.clipMime || 'video/mp4');
  setText('dualTransfer', 'Camera 2 clip received ✓');
  maybeShowReplay();
}

/* ---------- Per-angle analysis (compact port of the app.js math) ---------- */
function dAngle(a, b, c){
  var ab = { x: a.x - b.x, y: a.y - b.y }, cb = { x: c.x - b.x, y: c.y - b.y };
  var dot = ab.x * cb.x + ab.y * cb.y, den = Math.hypot(ab.x, ab.y) * Math.hypot(cb.x, cb.y);
  if(!den) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot / den))) * 180 / Math.PI;
}
function dAvg(a, b){ return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
function dClamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function dBand(v, min, max, fall){ if(v >= min && v <= max) return 100; return dClamp(100 - (v < min ? min - v : v - max) / fall * 100, 0, 100); }
function dFloor(v, min, fall){ return v >= min ? 100 : dClamp(100 - (min - v) / fall * 100, 0, 100); }
function dCeil(v, max, fall){ return v <= max ? 100 : dClamp(100 - (v - max) / fall * 100, 0, 100); }
function dMedian(vals){ var a = vals.slice().sort(function(x, y){ return x - y; }); return a[Math.floor(a.length / 2)]; }
function dRange(vals){ return Math.max.apply(null, vals) - Math.min.apply(null, vals); }
/* v3.10.0: SUSTAINED peak — the second-highest reading, mirroring the
 * classic engine's sustainedPeak (v3.8.0/v3.9.0). A peak confirmed by at
 * least two frames; a single reading stands, empty reads 0. */
function dSustainedPeak(vals){ var a = vals.filter(function(v){ return typeof v === 'number' && isFinite(v); }).sort(function(x, y){ return y - x; }); return a.length > 1 ? a[1] : (a.length ? a[0] : 0); }
/* v3.17.0: a SUSTAINED minimum — the second-lowest reading, mirroring
 * dSustainedPeak and the classic engine's sustainedMin. The sprint
 * thigh metric takes the smallest thigh angle in the clip, so one
 * glitched frame reading a knee too far forward used to score 100 on
 * thigh position and hide a real fault. With only one reading the
 * single value stands; empty reads 0. */
function dSustainedMin(vals){ var a = vals.filter(function(v){ return typeof v === 'number' && isFinite(v); }).sort(function(x, y){ return x - y; }); return a.length > 1 ? a[1] : (a.length ? a[0] : 0); }
/* v3.19.0: a SUSTAINED range — the second-largest minus the
 * second-smallest reading, mirroring dSustainedPeak/dSustainedMin
 * and the classic engine's sustainedRange. Arm excursion is a
 * wrist-travel range, so one glitched frame reading a wrist far
 * from the body used to inflate it past the arm-travel floor and
 * score 100 on arm rhythm in sprint mode — and past the 0.3 arm
 * check, misreading a still clip as an arm swing. A real arm swing
 * repeats every stride, so the second extremes are the swing. With
 * fewer than three readings the plain range stands; with none, 0. */
function dSustainedRange(vals){ var a = vals.filter(function(v){ return typeof v === 'number' && isFinite(v); }).sort(function(x, y){ return x - y; }); if(a.length < 3) return a.length ? a[a.length - 1] - a[0] : 0; return a[a.length - 2] - a[1]; }
/* v3.11.0: per-clip facing memory — reset by runLocalAnalysis before
 * each clip, so one clip's direction never leaks into the next. */
function resetDualFacing(){ D.faceMem = 0; D.faceFirstX = null; D.faceLastX = null; }
function extractDualFeatures(lm){
  /* v3.92.0: wrists (15,16) not required; visibility-gated below at
   * >0.58 like ai-analyzer.js v3.89.0. Hidden wrist = null, never
   * MediaPipe's guessed position driving arm metrics.
   * v3.93.0: elbows (13,14) same — a hidden elbow used to reject
   * the whole frame; now that side's elbow angle reads null and
   * the frame scores on the joints really seen, like ai-analyzer. */
  /* v3.97.0: shoulders/hips not both required, like app.js and
   * ai-analyzer.js midVis. At least one shoulder and one hip really
   * seen; the seen side carries the midpoint. Named-side checks
   * (elbow, crossing, leg chain) read null for a hidden side. */
  function jointSeen0(i0){ var pt0 = lm[i0]; return !!pt0 && (pt0.visibility === undefined || pt0.visibility > 0.58); }
  var shLSeen = jointSeen0(11), shRSeen = jointSeen0(12), hipLSeen = jointSeen0(23), hipRSeen = jointSeen0(24);
  if((!shLSeen && !shRSeen) || (!hipLSeen && !hipRSeen)) return null;
  /* v3.96.0: knees/ankles (25-28) not required, like app.js and
   * ai-analyzer.js side-aware legs. The leg really seen carries
   * thigh/knee/shin; a hidden leg reads null. Neither leg: no frame. */
  function jointSeen(i2){ var pt = lm[i2]; return !!pt && (pt.visibility === undefined || pt.visibility > 0.58); }
  var kneeLSeen = jointSeen(25), kneeRSeen = jointSeen(26);
  var legLSeen = hipLSeen && kneeLSeen && jointSeen(27), legRSeen = hipRSeen && kneeRSeen && jointSeen(28);
  if(!legLSeen && !legRSeen) return null;
  function midSeen(a, b, aSeen, bSeen){ return (aSeen && bSeen) ? dAvg(lm[a], lm[b]) : (aSeen ? lm[a] : lm[b]); }
  var shoulder = midSeen(11, 12, shLSeen, shRSeen), hip = midSeen(23, 24, hipLSeen, hipRSeen);
  var torso = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
  if(torso < 0.04) return null;
  if(D.calib && D.calib.torso) torso = (torso + D.calib.torso) / 2; // lined-up scale reference (smoothing only)
  /* v3.11.0: facing is REMEMBERED across the clip, not re-decided per
   * frame. The old line defaulted to +1 whenever MediaPipe lost the
   * nose — and a head-down block start loses the nose a lot, so a
   * whole leftward clip could read with flipped shin reach and 90°
   * fallback thighs. Now: a visible nose sets the facing and it is
   * kept while the nose is lost; with no nose seen yet, the direction
   * the shoulders have actually travelled is the facing (the athlete
   * runs the way they face, mirroring the single-camera set vote in
   * v3.7.0); +1 remains only as the last resort for a still clip
   * whose nose never appeared. */
  if(D.faceFirstX === null) D.faceFirstX = shoulder.x;
  D.faceLastX = shoulder.x;
  var noseSign = (lm[0] && lm[0].visibility > 0.45) ? Math.sign(lm[0].x - shoulder.x) : 0;
  var facing;
  if(noseSign !== 0){ facing = noseSign; D.faceMem = noseSign; }
  else if(D.faceMem) facing = D.faceMem;
  else if(Math.abs(D.faceLastX - D.faceFirstX) >= 0.03) facing = Math.sign(D.faceLastX - D.faceFirstX);
  else facing = 1;
  function fwdThigh(hipP, kneeP){
    if((kneeP.x - hipP.x) * facing <= 0) return 90;
    var a = Math.abs(Math.atan2(kneeP.y - hipP.y, kneeP.x - hipP.x) * 180 / Math.PI);
    return Math.min(a, 180 - a);
  }
  var wristLVis = lm[15] ? (lm[15].visibility === undefined ? 1 : lm[15].visibility) : 0;
  var wristRVis = lm[16] ? (lm[16].visibility === undefined ? 1 : lm[16].visibility) : 0;
  var wristLSeen = wristLVis > 0.58, wristRSeen = wristRVis > 0.58;
  var elbowLSeen = !!lm[13] && (lm[13].visibility === undefined || lm[13].visibility > 0.58);
  var elbowRSeen = !!lm[14] && (lm[14].visibility === undefined || lm[14].visibility > 0.58);
  var elbowL = (shLSeen && wristLSeen && elbowLSeen) ? dAngle(lm[11], lm[13], lm[15]) : null;
  var elbowR = (shRSeen && wristRSeen && elbowRSeen) ? dAngle(lm[12], lm[14], lm[16]) : null;
  var elbowVals = [elbowL, elbowR].filter(function(v){ return v !== null; });
  /* v3.95.0: crossing counts only hands really seen, like app.js.
   * A hidden wrist used to count as not crossing (crossed / 2), so
   * hidden hands inflated the straight-track score. Now crossed /
   * seen, or null if neither hand was seen. */
  var mid = shoulder.x, cross = 0, crossSeen = 0;
  if(wristLSeen && shLSeen && shRSeen){ crossSeen++; if((lm[15].x - mid) * (lm[11].x - mid) < 0) cross++; }
  if(wristRSeen && shLSeen && shRSeen){ crossSeen++; if((lm[16].x - mid) * (lm[12].x - mid) < 0) cross++; }
  return {
    torso: torso,
    lean: Math.atan2(Math.abs(shoulder.x - hip.x), Math.abs(shoulder.y - hip.y)) * 180 / Math.PI,
    elbow: elbowVals.length ? elbowVals.reduce(function(a, b){ return a + b; }, 0) / elbowVals.length : null,
    kneeL: legLSeen ? dAngle(lm[23], lm[25], lm[27]) : null, kneeR: legRSeen ? dAngle(lm[24], lm[26], lm[28]) : null,
    thigh: Math.min.apply(null, [legLSeen ? fwdThigh(lm[23], lm[25]) : null, legRSeen ? fwdThigh(lm[24], lm[26]) : null].filter(function(v){ return v !== null; })),
    thighSep: (kneeLSeen && kneeRSeen) ? dAngle(lm[25], hip, lm[26]) : null,
    shinReach: Math.max.apply(null, [legLSeen ? (lm[27].x - lm[25].x) * facing : null, legRSeen ? (lm[28].x - lm[26].x) * facing : null].filter(function(v){ return v !== null; })) / torso,
    armSplit: (wristLSeen && wristRSeen) ? Math.abs(lm[15].y - lm[16].y) / torso : null,
    crossing: crossSeen ? cross / crossSeen : null,
    hipLift: (shoulder.y - hip.y) / torso,
    shoulderY: shoulder.y,
    wristLY: wristLSeen ? lm[15].y : null, wristRY: wristRSeen ? lm[16].y : null
  };
}
function summarizeDual(mode, feats){
  /* v2.2.0: a clip with no clear full-body shape is NOT 0% — 0% says
   * "terrible form". score: null renders as "Couldn't score" with
   * the no-shape fix (step back, full body in frame). */
  if(!feats.length) return { label: D.localLabel, score: null, metrics: [null, null, null], metricNames: dualMetricNames(mode, false), issue: 'noShape', headline: 'No clear full-body shape in this clip', fix: DUAL_FIX.noShape, frames: 0, activity: 'none' };
  var lean = dMedian(feats.map(function(f){ return f.lean; }));
  var elbowVals = feats.map(function(f){ return f.elbow; }).filter(function(v){ return v !== null && v !== undefined; });
  var elbow = elbowVals.length ? dMedian(elbowVals) : null;
  /* v3.17.0: thigh is a SUSTAINED minimum, not a one-frame min — the
   * same fix as the classic engine this version. One glitched frame
   * reading a knee too far forward used to score 100 on thigh
   * position and hide a real fault. */
  var thigh = dSustainedMin(feats.map(function(f){ return f.thigh; }));
  var shin = dMedian(feats.map(function(f){ return f.shinReach; }));
  /* v3.18.0: hand separation is a SUSTAINED peak, not a one-frame max —
   * the classic engine fixed this in v3.16.0 but this two-camera port
   * still took Math.max, so one glitched frame misreading a wrist
   * reported full hand separation and hid a real fault. */
  var armSplitVals = feats.map(function(f){ return f.armSplit; }).filter(function(v){ return v !== null && v !== undefined; });
  var armSplit = armSplitVals.length ? dSustainedPeak(armSplitVals) : null;
  /* v3.10.0: rear extension is a SUSTAINED peak, not a one-frame max —
   * the classic engine fixed this in v3.8.0 but this two-camera port
   * still took Math.max, so one glitched straight-leg frame inflated
   * the reported extension (and could flip the headline fix). */
  var rearExt = dSustainedPeak(feats.map(function(f){ var ks = [f.kneeL, f.kneeR].filter(function(v){ return typeof v === 'number' && isFinite(v); }); return ks.length ? Math.max.apply(null, ks) : null; }));
  /* v3.19.0: arm excursion is a SUSTAINED range, not a whole-clip
   * range — one glitched wrist frame used to inflate it past the
   * arm-travel floor (sprint arm rhythm 100, hiding a real fault)
   * and past the 0.3 arm check (a still clip read as an arm swing). */
  var wristSeen = feats.some(function(f){ return f.wristLY !== null && f.wristLY !== undefined || f.wristRY !== null && f.wristRY !== undefined; });
  var armExc = wristSeen ? Math.max(dSustainedRange(feats.map(function(f){ return f.wristLY; })), dSustainedRange(feats.map(function(f){ return f.wristRY; }))) / dMedian(feats.map(function(f){ return f.torso; })) : null;
  var crossVals = feats.map(function(f){ return f.crossing; }).filter(function(v){ return v !== null && v !== undefined; });
  var cross = crossVals.length ? crossVals.reduce(function(s, v){ return s + v; }, 0) / crossVals.length : null;
  var hipLift = dMedian(feats.map(function(f){ return f.hipLift; }));
  /* v3.20.0: the leg test is a SUSTAINED range, not a whole-clip
   * range — one glitched frame misreading a knee wide used to
   * inflate thigh separation past 30°, so a real arm-swing drill
   * (legs still, arms swinging) failed the leg test and was
   * reported as a sprint with a 100 arm-travel score. A real
   * sprint swings the thighs wide on every stride, so the second
   * extremes stay wide and it still reads as a sprint. */
  var thighSepVals = feats.map(function(f){ return f.thighSep; }).filter(function(v){ return typeof v === 'number' && isFinite(v); });
  var thighRange = thighSepVals.length ? dSustainedRange(thighSepVals) : null;
  var isArmSwing = armExc !== null && armExc > 0.3 && thighRange !== null && thighRange < 30;
  var metrics, issues;
  if(isArmSwing){
    /* v3.18.0: maxHand = how high the higher hand gets, in torso units
     * above the shoulder (chin ≈ +0.25, hip ≈ −1). A SUSTAINED peak,
     * not a one-frame max — one glitched wrist frame used to report a
     * full back drive and hide hands cutting the stroke short. */
    var handVals = feats.map(function(f){
      var hs = [];
      if(f.wristLY !== null && f.wristLY !== undefined) hs.push((f.shoulderY - f.wristLY) / f.torso);
      if(f.wristRY !== null && f.wristRY !== undefined) hs.push((f.shoulderY - f.wristRY) / f.torso);
      return hs.length ? Math.max.apply(null, hs) : null;
    }).filter(function(v){ return v !== null; });
    var maxHand = handVals.length ? dSustainedPeak(handVals) : null;
    metrics = [elbow === null ? null : dBand(elbow, 60, 110, 40), cross === null ? null : dCeil(cross, 0.2, 0.4), maxHand === null ? null : dFloor(maxHand, 0.15, 0.6)];
    issues = ['elbowShape', 'straightTrack', 'backDrive'];
  } else if(mode === 'block'){
    /* v3.10.0: peak lean is a SUSTAINED peak too — one wobbly frame
     * reading 70° used to tank the projection metric (100 -> 40) and
     * crown projection the headline fix on an otherwise clean start. */
    metrics = [dBand(dSustainedPeak(feats.map(function(f){ return f.lean; })), 28, 55, 25), armSplit === null ? null : dFloor(armSplit, 0.65, 0.5), dFloor(rearExt, 150, 35)];
    issues = ['projection', 'armSplit', 'rearPush'];
  } else {
    metrics = [dCeil(lean, 16, 22), dCeil(thigh, 26, 34), armExc === null ? null : dFloor(armExc, 0.5, 0.55)];
    issues = ['sprintPosture', 'frontSide', 'armRhythm'];
  }
  var worst = -1;
  for(var i = 0; i < 3; i++){ if(metrics[i] === null || metrics[i] === undefined) continue; if(worst === -1 || metrics[i] < metrics[worst]) worst = i; }
  if(worst === -1) worst = 0;
  var issue = issues[worst];
  var scoredMetrics = metrics.filter(function(v){ return v !== null && v !== undefined; });
  var score = scoredMetrics.length ? Math.round(scoredMetrics.reduce(function(s, v){ return s + v; }, 0) / scoredMetrics.length) : null;
  return { label: D.localLabel, score: score, metrics: metrics, metricNames: dualMetricNames(mode, isArmSwing), issue: issue, headline: DUAL_FIX[issue].fix, fix: DUAL_FIX[issue], frames: feats.length, activity: isArmSwing ? 'arm-swing' : mode };
}
/* v2.2.0: per-sample score for replay markers (worst/best moments).
 * Only per-sample fields are used — the window metrics (armExc, peak
 * hand height) belong to the verdict, not to one frame. */
function dualSampleScore(mode, f){
  if(!f) return -1;
  if(mode === 'block') return (dBand(f.lean, 28, 55, 25) + dCeil(f.thigh, 26, 34)) / 2;
  if(mode === 'arm-swing') return (dBand(f.elbow, 60, 110, 40) + dCeil(f.lean, 25, 25)) / 2;
  return (dCeil(f.lean, 16, 22) + dCeil(f.thigh, 26, 34)) / 2;
}
/* v3.14.0: the 'Needs work' moment must be HELD, not a one-frame
 * glitch — mirrors the main engine's heldWorstFrame rule (dualcam
 * loads before ai-analyzer.js, so it carries its own copy). A sample
 * only counts if a neighbouring sample scored within 15 points of it
 * either way; a lone dip (neighbours ~50 points away) is a pose
 * misread, not a fault. The fix moment is only shown when that held
 * worst is actually worse than the best sample — a uniform clip has
 * no demonstrated fault to fix.
 * v3.15.0: the 'Looks good here' moment gets the same treatment —
 * a lone high spike (one perfect-looking sample between mediocre
 * ones) is a misread, not a rep to copy, so the best moment is the
 * highest HELD sample; the plain maximum is only the fallback when
 * no sample is held, so the good marker still exists on short clips. */
function dualMoments(mode, samples, analysis){
  var scored = [];
  samples.forEach(function(s){
    if(s && s.f){ var sc = dualSampleScore(mode, s.f); if(sc >= 0) scored.push({ t: s.t, score: sc, f: s.f }); }
  });
  if(scored.length < 2) return [];
  var worst = null, bestMax = scored[0], heldBest = null;
  scored.forEach(function(s, i){
    var held = false;
    if(i > 0 && Math.abs(scored[i - 1].score - s.score) <= 15) held = true;
    if(i + 1 < scored.length && Math.abs(scored[i + 1].score - s.score) <= 15) held = true;
    if(held && (!worst || s.score < worst.score)) worst = s;
    if(held && (!heldBest || s.score > heldBest.score)) heldBest = s;
    if(s.score > bestMax.score) bestMax = s;
  });
  var best = heldBest || bestMax;
  var out = [];
  var fixText = analysis && analysis.fix ? analysis.fix.cue : '';
  if(worst && worst.score < best.score) out.push({ t: worst.t, kind: 'fix', label: 'Needs work', score: Math.round(worst.score),
    detail: (typeof worst.f.elbow === 'number' ? 'Elbow ~' + Math.round(worst.f.elbow) + '° · ' : '') + 'lean ~' + Math.round(worst.f.lean) + '°' + (fixText ? ' — ' + fixText : '') });
  out.push({ t: best.t, kind: 'good', label: 'Looks good here', score: Math.round(best.score),
    detail: (typeof best.f.elbow === 'number' ? 'Elbow ~' + Math.round(best.f.elbow) + '° · ' : '') + 'lean ~' + Math.round(best.f.lean) + '°' });
  out.sort(function(a, b){ return a.t - b.t; });
  return out;
}

/* v4.11.9 visible scan, like the uploaded-clip example the user
 * sent: after recording stops you WATCH the clip scan frame by
 * frame — skeleton + labels on the athlete and a progress bar —
 * instead of a near-invisible video and one text line. Then the
 * verdict carries the measured breakdown, moments, and best/worst
 * frame pictures, with the split replay below. */
function dualMetricNames(mode, isArmSwing){
  if(isArmSwing) return ['Elbow shape', 'Hands straight', 'Back drive'];
  if(mode === 'block') return ['Projection', 'Arm split', 'Rear-leg push'];
  return ['Sprint posture', 'Front side', 'Arm rhythm'];
}
function escDual(t){
  return String(t === null || t === undefined ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function dualScanProgress(pass, i, total, t, dur, found){
  var stage = $('dualScanStage'); if(stage) showEl(stage, true);
  setText('dualScanTag', D.localLabel);
  setText('dualScanTitle', 'Analyzing ' + D.localLabel + ' — frame by frame');
  var bar = $('dualScanBar');
  if(bar) bar.style.width = Math.round(100 * (((pass - 1) * total + i) / Math.max(1, total * 2))) + '%';
  setText('dualScanLabel', 'Scanning frame ' + i + ' of ' + total + ' · pass ' + pass +
    ' of 2' + (pass === 2 ? ' (double-check, stricter)' : '') + ' · ' +
    t.toFixed(1) + 's / ' + dur.toFixed(1) + 's · athlete found in ' + found + ' frames');
}
function dualPill(ctx, x, y, text, bg){
  ctx.font = '800 26px system-ui, sans-serif';
  var w = ctx.measureText(text).width + 28, h = 40;
  x = Math.max(8, Math.min(ctx.canvas.width - w - 8, x - w / 2));
  y = Math.max(8, Math.min(ctx.canvas.height - h - 8, y - h));
  ctx.fillStyle = bg;
  if(ctx.roundRect){ ctx.beginPath(); ctx.roundRect(x, y, w, h, 20); ctx.fill(); }
  else ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
}
function drawDualScanFrame(v, lm, f){
  var cv = $('dualScanCanvas'); if(!cv || !v || !v.videoWidth) return;
  var ctx = cv.getContext('2d'); if(!ctx) return;
  var W = cv.width, H = cv.height;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  var r = splitContainRect(v.videoWidth, v.videoHeight, 0, 0, W, H);
  try{ ctx.drawImage(v, r.x, r.y, r.w, r.h); }catch(e){ return; }
  if(!lm || !f){
    dualPill(ctx, W / 2, 64, 'Searching for athlete…', 'rgba(20,24,32,.85)');
    return;
  }
  function px(i){ var pt = lm[i]; return pt ? { x: r.x + pt.x * r.w, y: r.y + pt.y * r.h,
    seen: pt.visibility === undefined || pt.visibility > 0.35 } : null; }
  var bones = (window.TrackRig && window.TrackRig.POSE_BONES) || [];
  ctx.lineCap = 'round';
  bones.forEach(function(b){
    var a = px(b[0]), c = px(b[1]);
    if(!a || !c || !a.seen || !c.seen) return;
    ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
  });
  for(var i = 0; i < 33; i++){
    var pt = px(i); if(!pt || !pt.seen) continue;
    ctx.fillStyle = '#22c55e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  var sh = px(11), hip = px(23);
  var sc = Math.round(dualSampleScore(currentMode(), f));
  if(sh) dualPill(ctx, sh.x, sh.y - 26,
    (sc >= 70 ? 'Looks good · ' : 'Needs work · ') + sc + '%',
    sc >= 70 ? 'rgba(22,163,74,.92)' : 'rgba(220,38,38,.92)');
  if(hip) dualPill(ctx, hip.x, hip.y + 58, 'Lean ' + Math.round(f.lean) + '°', 'rgba(20,24,32,.85)');
  if(typeof f.elbow === 'number'){
    var el = px(13) && px(13).seen ? px(13) : px(14);
    if(el) dualPill(ctx, el.x, el.y - 18, 'Elbow ' + Math.round(f.elbow) + '°', 'rgba(20,24,32,.85)');
  }
}
/* Best/worst frame pictures from a recorded clip at the measured
 * moment times — same idea as the uploaded clip's Best frames /
 * Worst frame. Kept on this device only (never sent over the data
 * channel); the other camera's pictures are captured here once its
 * clip has transferred. */
function captureDualFrameShots(blob, analysis, label){
  if(!blob || !analysis || !analysis.moments || !analysis.moments.length) return;
  D.frameShotsByLabel = D.frameShotsByLabel || {};
  if(D.frameShotsByLabel[label] && D.frameShotsByLabel[label].blob === blob) return;
  var shots = { blob: blob };
  D.frameShotsByLabel[label] = shots;
  var url = URL.createObjectURL(blob);
  var v = document.createElement('video');
  v.src = url; v.muted = true; v.setAttribute('playsinline', '');
  v.style.cssText = 'position:fixed;left:0;bottom:0;width:320px;height:180px;opacity:0.01;pointer-events:none;';
  try{ document.body.appendChild(v); }catch(e){}
  var queue = analysis.moments.slice();
  function cleanup(){ try{ v.pause(); }catch(e){} if(v.parentNode) v.parentNode.removeChild(v); URL.revokeObjectURL(url); }
  function nextShot(){
    var m = queue.shift();
    if(!m){ cleanup(); renderDualBreakdown(D.lastVerdictList || []); return; }
    dualSeek(v, Math.max(0, m.t)).then(function(ok){
      if(ok && v.videoWidth){
        try{
          var c = document.createElement('canvas');
          var cw = Math.min(640, v.videoWidth);
          c.width = cw; c.height = Math.max(1, Math.round(cw * v.videoHeight / v.videoWidth));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          shots[m.kind === 'fix' ? 'worst' : 'best'] =
            { url: c.toDataURL('image/jpeg', 0.82), t: m.t, score: m.score, detail: m.detail };
        }catch(e){}
      }
      nextShot();
    });
  }
  var begun = false;
  function begin(){ if(begun) return; begun = true; v.pause(); nextShot(); }
  v.addEventListener('loadedmetadata', function(){
    if(isFinite(v.duration) && v.duration > 0){ begin(); return; }
    v.addEventListener('durationchange', function(){ try{ v.currentTime = 0; }catch(e){} begin(); });
    try{ v.currentTime = 1e7; }catch(e){ begin(); }
    setTimeout(begin, 3000);
  });
  v.addEventListener('error', cleanup);
}
function renderDualBreakdown(list){
  var wrap = $('dualBreakdown'); if(!wrap) return;
  if(!list || !list.length){ wrap.innerHTML = ''; return; }
  wrap.innerHTML = list.map(function(s){
    var names = s.metricNames || dualMetricNames(s.activity === 'block' ? 'block' : 'sprint', s.activity === 'arm-swing');
    var rows = (s.metrics || []).map(function(m, i){
      if(m === null || m === undefined)
        return '<div class="dual-metric-row"><span>' + escDual(names[i] || 'Check') +
          '</span><span>not measured — joints not seen clearly</span><span>—</span></div>';
      var v = Math.max(0, Math.min(100, Math.round(m)));
      return '<div class="dual-metric-row"><span>' + escDual(names[i] || 'Check') +
        '</span><span class="dual-metric-track"><i class="' + (v >= 70 ? '' : 'needs') +
        '" style="width:' + v + '%"></i></span><strong>' + v + '%</strong></div>';
    }).join('');
    var moments = (s.moments || []).map(function(m){
      return '<button class="ghost-control small" data-dual-jump="' + m.t.toFixed(2) +
        '" type="button">' + (m.kind === 'fix' ? '🔴 Worst' : '🟢 Best') + ' · ' +
        fmtDualTime(m.t) + (typeof m.score === 'number' ? ' · ' + m.score + '%' : '') +
        ' — jump split replay</button>';
    }).join('');
    var shots = (D.frameShotsByLabel || {})[s.label] || {};
    var figs = '';
    if(shots.best || shots.worst){
      figs = '<div class="dual-frame-figs">' +
        (shots.best ? '<figure><img src="' + shots.best.url + '" alt="Best frame, ' + escDual(s.label) +
          '"><figcaption>🟢 Best frame · ' + fmtDualTime(shots.best.t) +
          (typeof shots.best.score === 'number' ? ' · ' + shots.best.score + '%' : '') +
          (shots.best.detail ? ' · ' + escDual(shots.best.detail) : '') + '</figcaption></figure>' : '') +
        (shots.worst ? '<figure><img src="' + shots.worst.url + '" alt="Worst frame, ' + escDual(s.label) +
          '"><figcaption>🔴 Worst frame · ' + fmtDualTime(shots.worst.t) +
          (typeof shots.worst.score === 'number' ? ' · ' + shots.worst.score + '%' : '') +
          (shots.worst.detail ? ' · ' + escDual(shots.worst.detail) : '') + '</figcaption></figure>' : '') +
        '</div>';
    }
    return '<div class="dual-breakdown"><h4>' + escDual(s.label) + ' breakdown — measured this clip only</h4>' +
      rows +
      (moments ? '<div class="dual-moment-row">' + moments + '</div>' : '') + figs + '</div>';
  }).join('');
  wrap.querySelectorAll('[data-dual-jump]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var sec = $('dualReplay'); if(sec) sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
      seekBoth(parseFloat(btn.dataset.dualJump));
    });
  });
}
/* v4.11.5 deep two-camera analysis, same quality path as an uploaded
 * clip: paused frame-by-frame seek scan (30fps, cap 240 frames, seek
 * must land) instead of playing at speed and sampling every 150ms,
 * then an automatic second pass offset half a step with stricter
 * pose confidence. Both cameras run this on their own clip; the
 * verdict carries the double-check result. Disagreement is said
 * plainly — never averaged away. */
function dualScanPlan(dur){
  if(!isFinite(dur) || dur <= 0) return null;
  var total = Math.max(1, Math.min(240, Math.round(dur * 30)));
  return { total: total, step: dur / total };
}
function dualCheckVerdict(a, b){
  var as = (a && a.score !== null && a.score !== undefined) ? a.score : null;
  var bs = (b && b.score !== null && b.score !== undefined) ? b.score : null;
  if(as === null && bs === null) return { status:'agree-none', text:'Double-checked frame by frame — both passes couldn\u2019t score this angle. Retake with full body in frame.' };
  if(as === null || bs === null) return { status:'disagree', text:'Double-check disagrees — one pass couldn\u2019t score this angle, so don\u2019t trust a single fix from it. Retake side-on, full body in frame.' };
  if(Math.abs(as - bs) <= 5 && a.issue === b.issue)
    return { status:'agree', text:'Double-checked frame by frame \u2713 — second stricter pass agrees: ' + as + '% vs ' + bs + '%, same clearest fix.' };
  if(Math.abs(as - bs) <= 5)
    return { status:'close', text:'Double-checked frame by frame — scores agree (' + as + '% vs ' + bs + '%), clearest fix differs between passes, so treat the fix as a maybe.' };
  return { status:'disagree', text:'Double-check disagrees (' + as + '% vs ' + bs + '%) — too close to call from this angle. Retake side-on, full body in frame.' };
}
function dualSeek(v, t){
  /* v4.11.9: same landed-check + one retry as the uploaded-clip
   * seekClip. Before, the first seeked event resolved false even
   * when the seek was still landing, skipping real frames. */
  return new Promise(function(res){
    var done = false, timer = null, retried = false;
    function fin(ok){ if(done) return; done = true; v.removeEventListener('seeked', on); if(timer) clearTimeout(timer); res(!!ok); }
    function landed(){ return Math.abs((v.currentTime || 0) - t) < 0.04 && !v.seeking; }
    function on(){ if(landed()) fin(true); }
    v.addEventListener('seeked', on);
    try{ v.currentTime = t; }catch(e){ fin(false); return; }
    if(landed()){ fin(true); return; }
    timer = setTimeout(function(){
      if(landed()){ fin(true); return; }
      if(!retried){ retried = true; try{ v.currentTime = t; }catch(e){}
        timer = setTimeout(function(){ fin(landed()); }, 1200); return; }
      fin(false);
    }, 1200);
  });
}
function dualTileRois(){
  /* Same six overlapping 60% tiles the uploaded-clip scan searches
   * when nobody is found full-frame (small/distant athlete). */
  var out = [];
  [0, 0.2, 0.4].forEach(function(fx){ [0, 0.4].forEach(function(fy){
    out.push({ x:fx, y:fy, w:0.6, h:0.6 }); }); });
  return out;
}
function dualScanPass(v, dur, pass){
  return new Promise(function(resolve){
    var plan = dualScanPlan(dur);
    var feats = [], samples = [], conf = { sampled:0, measured:0, jointsSeen:0, seekFails:0 };
    resetDualFacing(); /* each pass decides facing from its own frames */
    var pose, queue = [];
    try{
      pose = new Pose({ locateFile: function(f){ return 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/' + f; } });
      pose.setOptions({ modelComplexity: 1, smoothLandmarks: true, enableSegmentation: true, smoothSegmentation: true,
        minDetectionConfidence: pass === 2 ? 0.7 : 0.6, minTrackingConfidence: pass === 2 ? 0.7 : 0.6 });
    }catch(e){ resolve({ feats:feats, samples:samples, conf:conf }); return; }
    var track = { locked:false, misses:0, lastOkT:0 };
    var found = 0, lostStreak = 0;
    pose.onResults(function(res){
      var entry = queue.shift();
      if(!entry) return; /* late result for a timed-out send: consume, never mislabel */
      var lm = res && res.poseLandmarks, mask = res && res.segmentationMask;
      if(entry.roi && lm && window.TrackRig && window.TrackRig.remapCropLandmarks){
        lm = window.TrackRig.remapCropLandmarks(lm, entry.roi);
        mask = null;
      }
      var sampler = null;
      if(window.TrackRig && window.TrackRig.maskSampler)
        sampler = entry.roi && window.TrackRig.cropMaskSampler
          ? window.TrackRig.cropMaskSampler(res && res.segmentationMask, entry.roi)
          : window.TrackRig.maskSampler(mask);
      var gate = (lm && window.TrackRig && window.TrackRig.humanPoseGate)
        ? window.TrackRig.humanPoseGate(lm, sampler, { stay: track.locked })
        : (lm ? { ok:true, jointsSeen:33 } : null);
      if(gate && typeof gate.jointsSeen === 'number') conf.jointsSeen = Math.max(conf.jointsSeen, gate.jointsSeen);
      if(window.TrackRig && window.TrackRig.trackingStep)
        window.TrackRig.trackingStep(track, gate && gate.ok ? gate : null);
      var f = (gate && gate.ok) ? extractDualFeatures(lm) : null;
      entry.resolve(f ? { f:f, lm:lm } : null);
    });
    function sendPose(image, roi){
      return new Promise(function(r){
        var entry = { roi: roi || null, resolve: r, settled: false };
        queue.push(entry);
        setTimeout(function(){
          if(entry.settled) return; entry.settled = true;
          /* Keep the entry queued so its late result is consumed by
           * the FIFO above instead of answering the next frame. */
          r(null);
        }, 3000);
        var orig = entry.resolve;
        entry.resolve = function(val){ if(entry.settled) return; entry.settled = true; orig(val); };
        try{
          var pr = pose.send({ image: image });
          if(pr && pr.catch) pr.catch(function(){ entry.resolve(null); });
        }catch(e){ entry.resolve(null); }
      });
    }
    var tileCanvas = null;
    function sendTile(roi){
      if(!v.videoWidth || !v.videoHeight || typeof document === 'undefined') return Promise.resolve(null);
      try{
        if(!tileCanvas) tileCanvas = document.createElement('canvas');
        var cw = 640;
        var ch = Math.max(160, Math.min(960, Math.round(cw * (roi.h * v.videoHeight) / Math.max(1, roi.w * v.videoWidth))));
        if(tileCanvas.width !== cw) tileCanvas.width = cw;
        if(tileCanvas.height !== ch) tileCanvas.height = ch;
        var ctx = tileCanvas.getContext('2d');
        if(!ctx) return Promise.resolve(null);
        ctx.drawImage(v, roi.x * v.videoWidth, roi.y * v.videoHeight,
          roi.w * v.videoWidth, roi.h * v.videoHeight, 0, 0, cw, ch);
        return sendPose(tileCanvas, roi);
      }catch(e){ return Promise.resolve(null); }
    }
    var i = 0, offset = pass === 2 ? plan.step / 2 : 0;
    function next(){
      if(i >= plan.total){ resolve({ feats:feats, samples:samples, conf:conf }); return; }
      var t = Math.min(dur - 0.01, offset + i * plan.step); i++;
      conf.sampled++;
      setText('dualRecState', 'Analyzing ' + D.localLabel + ' frame by frame — pass ' + pass + ' of 2, frame ' + i + ' of ' + plan.total + '\u2026');
      dualScanProgress(pass, i, plan.total, t, dur, found);
      dualSeek(v, t).then(function(ok){
        if(!ok){ conf.seekFails++; lostStreak++; next(); return; }
        drawDualScanFrame(v, null, null);
        sendPose(v, null).then(function(hit){
          if(hit) return hit;
          /* v4.11.9 tile search, same rule as uploaded clips: search
           * when nobody found yet, or lock lost for several frames. */
          if(found > 0 && lostStreak < 4) return null;
          var tiles = dualTileRois(), chain = Promise.resolve(null);
          tiles.forEach(function(tile){
            chain = chain.then(function(prev){ return prev || sendTile(tile); });
          });
          return chain;
        }).then(function(hit){
          if(hit){
            found++; lostStreak = 0;
            drawDualScanFrame(v, hit.lm, hit.f);
            dualScanProgress(pass, i, plan.total, t, dur, found);
            feats.push(hit.f); conf.measured++;
            samples.push({ t: t, f: hit.f });
          } else lostStreak++;
          next();
        });
      });
    }
    next();
  });
}
function summarizeScan(scan){
  var a = summarizeDual(currentMode(), scan.feats);
  var c = scan.conf, pct = c.sampled ? Math.round(100 * c.measured / c.sampled) : 0;
  a.confidence = 'Confidence: measured ' + c.measured + ' of ' + c.sampled + ' frames (' + pct + '%) \u00b7 joints seen up to ' + c.jointsSeen + '/33.';
  if(c.sampled >= 20 && c.measured / c.sampled < 0.25 && a.score !== null){
    a.score = null;
    a.headline = 'Low confidence — too few frames measured clearly to score this clip';
  }
  a.moments = dualMoments(a.activity || currentMode(), scan.samples, a);
  return a;
}
function runLocalAnalysis(){
  resetDualFacing();
  if(!D.localBlob || !window.Pose){ D.localAnalysis = { label: D.localLabel, score: null, metrics: [0, 0, 0], issue: 'unavailable', headline: 'Check unavailable on this clip', fix: DUAL_FIX.unavailable, frames: 0, activity: 'none', moments: [] }; finishLocalAnalysis(); return; }
  var url = URL.createObjectURL(D.localBlob);
  var v = document.createElement('video');
  v.src = url; v.muted = true; v.setAttribute('playsinline', '');
  v.style.cssText = 'position:fixed;left:0;bottom:0;width:320px;height:180px;opacity:0.01;pointer-events:none;'; /* v4.11.9: real size in viewport — a 1px hidden video may not decode frames on iOS */
  v.setAttribute('aria-hidden', 'true');
  try{ document.body.appendChild(v); }catch(e){}
  var done = false;
  function cleanup(){ try{ v.pause(); }catch(e){} try{ if(v.parentNode) v.parentNode.removeChild(v); }catch(e){} URL.revokeObjectURL(url); }
  function finish(a){
    if(done) return; done = true; cleanup();
    D.localAnalysis = a;
    captureDualFrameShots(D.localBlob, a, a.label);
    if(D.doubleChecking){ D.doubleChecking = false; renderDoubleCheck(D.checkA, D.localAnalysis); }
    finishLocalAnalysis();
  }
  function unavailable(){ finish({ label: D.localLabel, score: null, metrics: [0, 0, 0], issue: 'unavailable', headline: 'Analyzer didn\u2019t start for this clip', fix: DUAL_FIX.unavailable, frames: 0, activity: 'none', moments: [] }); }
  var begun = false;
  function begin(){
    if(begun || done) return; begun = true; /* metadata+timeout must not double-scan */
    var stage = $('dualScanStage');
    if(stage){ showEl(stage, true); try{ stage.scrollIntoView({ behavior: 'smooth', block: 'center' }); }catch(e){} }
    var dur = v.duration;
    if(!isFinite(dur) || dur <= 0){ unavailable(); return; }
    v.pause();
    dualScanPass(v, dur, 1).then(function(scan1){
      var a = summarizeScan(scan1);
      return dualScanPass(v, dur, 2).then(function(scan2){
        var b = summarizeScan(scan2);
        var check = dualCheckVerdict(a, b);
        a.check = check.text; a.checkStatus = check.status;
        if(check.status === 'disagree' && a.score !== null)
          a.headline = 'Too close to call — ' + a.headline;
        finish(a);
      });
    }).catch(unavailable);
  }
  /* MediaRecorder WebM often reports Infinity duration until seeked
   * to the end once; do that, then scan for real. */
  v.addEventListener('loadedmetadata', function(){
    if(isFinite(v.duration) && v.duration > 0){ begin(); return; }
    var onDur = function(){ v.removeEventListener('durationchange', onDur); try{ v.currentTime = 0; }catch(e){} begin(); };
    v.addEventListener('durationchange', onDur);
    try{ v.currentTime = 1e7; }catch(e){ begin(); }
    setTimeout(function(){ if(!done && isFinite(v.duration)) begin(); }, 3000);
  });
  v.addEventListener('error', unavailable);
  setTimeout(function(){ if(!done) unavailable(); }, 180000);
}
function finishLocalAnalysis(){
  if(D.role === 'join'){
    sendMsg({ type: 'analysis', summary: D.localAnalysis });
    renderVerdict([D.localAnalysis], 'Camera 2 only \u2014 Camera 1 combines both cameras.');
    /* v2.2.0: the joiner's own scan-done signal + its own best frame
     * to its own AI Photo tab. */
    if(!D.notified){ D.notified = true; if(window.TrackNotify) window.TrackNotify.scanDone(); }
    renderDualMarkers();
    maybeAutoSendPhoto();
  } else {
    maybeRenderVerdict();
  }
}
function dualScoreText(s){ return s.score === null || s.score === undefined ? 'Couldn\u2019t score' : s.score + '%'; }
/* v2.6.0: Double-check — re-runs the analysis on the saved clip and compares
 * the second score with the first, so Giel can see whether the AI agrees
 * with itself before trusting a number. */
function doubleCheckLocal(){
  if(D.role === 'join'){ setText('dualRecState', 'Double-check runs on the host\u2019s camera.'); return; }
  if(!D.localBlob || !D.localAnalysis){ setText('dualRecState', 'Record and analyze a clip first, then double-check it.'); return; }
  if(D.doubleChecking) return;
  D.checkA = D.localAnalysis;
  D.doubleChecking = true;
  setText('dualCheckResult', '');
  setText('dualRecState', 'Double-checking your clip\u2026 running the analysis a second time.');
  runLocalAnalysis();
}
function renderDoubleCheck(a, b){
  var el = $('dualCheckResult');
  if(!el) return;
  var as = (a && a.score !== null && a.score !== undefined) ? a.score : null;
  var bs = (b && b.score !== null && b.score !== undefined) ? b.score : null;
  var msg;
  if(as === null && bs === null){
    msg = 'Both checks couldn\u2019t score this clip \u2014 consider a retake with better light and your full body in frame.';
  } else if(as === null || bs === null){
    msg = 'Checks disagree (one couldn\u2019t score) \u2014 consider a retake.';
  } else if(Math.abs(as - bs) <= 5){
    var avg = Math.round((as + bs) / 2);
    msg = 'Both checks agree \u2014 ' + avg + '% (' + as + '% vs ' + bs + '%).';
  } else {
    msg = 'Checks disagree (' + as + '% vs ' + bs + '%) \u2014 consider a retake.';
  }
  el.textContent = msg;
  showEl(el, true);
}
function maybeRenderVerdict(){
  if(D.localAnalysis && D.remoteAnalysis){ clearTimeout(D.verdictWaitTimer); renderVerdict([D.localAnalysis, D.remoteAnalysis], null); }
  else if(D.localAnalysis && !D.remoteAnalysis){
    setText('dualVerdict', 'This camera scored ' + dualScoreText(D.localAnalysis) + '. Waiting on Camera 2\u2026');
    /* v4.11.9: never sit on Waiting forever — show this camera's
     * full verdict after 20s; Camera 2 upgrades it when it lands. */
    clearTimeout(D.verdictWaitTimer);
    D.verdictWaitTimer = setTimeout(function(){
      if(D.localAnalysis && !D.remoteAnalysis)
        renderVerdict([D.localAnalysis], 'Camera 1 only so far — Camera 2 has not reported yet. Its result will replace this when it arrives.');
    }, 20000);
  }
}
function renderVerdict(list, note){
  D.lastVerdictList = list;
  var stage = $('dualScanStage'); if(stage) showEl(stage, false);
  if(D.remoteBlob && D.remoteAnalysis)
    captureDualFrameShots(D.remoteBlob, D.remoteAnalysis, D.remoteAnalysis.label);
  var wrap = $('dualVerdictCards');
  if(wrap){
    wrap.innerHTML = list.map(function(s){
      return '<div class="dual-card"><h4>' + s.label + ' camera \u00b7 ' + dualScoreText(s) + '</h4>' +
        '<p>' + s.headline + '</p>' +
        (s.confidence ? '<p>' + s.confidence + '</p>' : '') +
        (s.check ? '<p>' + s.check + '</p>' : '') +
        '<p class="dual-card-fix"><strong>One fix:</strong> ' + s.fix.cue + ' — ' + s.fix.drill + '</p></div>';
    }).join('');
  }
  var combined = $('dualVerdictCombined');
  if(combined){
    if(list.length >= 2){
      var a = list[0], b = list[1];
      /* v2.2.0: a camera that couldn't score doesn't drag the other
       * camera's number down — "Camera 2: 0%" was the lie that made
       * a good arm-swing clip read as a failure. */
      if(a.score === null && b.score === null){
        combined.innerHTML = '<strong>Two-camera result — neither camera could score this clip.</strong> ' +
          a.fix.cue + ' ' + a.fix.drill + '.' +
          '<span class="dual-disclaimer">Two camera views, not 3D \u2014 two cameras can\u2019t measure depth.</span>';
      } else if(a.score === null || b.score === null){
        var scored = a.score === null ? b : a;
        combined.innerHTML = '<strong>Two-camera result \u2014 ' + a.label + ' ' + dualScoreText(a) + ' \u00b7 ' + b.label + ' ' + dualScoreText(b) + '.</strong> ' +
          'The scored camera says: ' + scored.fix.cue + ' Drill: ' + scored.fix.drill + '.' +
          '<span class="dual-disclaimer">Two camera views, not 3D \u2014 two cameras can\u2019t measure depth.</span>';
      } else {
        var weak = a.score <= b.score ? a : b;
        combined.innerHTML = '<strong>Two-camera result \u2014 ' + a.label + ' ' + a.score + '% \u00b7 ' + b.label + ' ' + b.score + '%.</strong> ' +
          'Both cameras agree the clearest fix is: ' + weak.fix.cue + ' Drill: ' + weak.fix.drill + '.' +
          '<span class="dual-disclaimer">Two camera views, not 3D \u2014 two cameras can\u2019t measure depth.</span>';
      }
      /* v2.2.0: the host's scan-done signal (voice + optional device
       * notification) fires once, when BOTH cameras have reported. */
      if(!D.notified){ D.notified = true; if(window.TrackNotify) window.TrackNotify.scanDone(); }
      renderDualMarkers();
      maybeAutoSendPhoto();
    } else if(note){
      combined.innerHTML = note + '<span class="dual-disclaimer">Two camera views, not 3D.</span>';
    }
  }
  renderDualBreakdown(list);
  if(window.TrackVoiceCue) window.TrackVoiceCue('Done');
  var dc = $('dualDoubleCheckBtn');
  if(dc) showEl(dc, D.role !== 'join' && !!(D.localAnalysis && D.localBlob));
  showEl($('dualVerdictBox'), true);
}

/* ---------- Synced replay (recorded blobs, one scrub bar) ---------- */
function maybeShowReplay(){
  if(D.role === 'join') return; // joiner replays its own clip (see showOwnReplay)
  if(!D.localBlob) return;
  if(D.remoteBlob){ showReplay(D.localBlob, D.remoteBlob); }
  else setText('dualRecState', 'Your clip is ready. Waiting for the Camera 2 clip\u2026 (or tap Replay my camera only)');
}
function showOwnReplay(){
  if(!D.localBlob) return;
  showReplay(D.localBlob, null);
}
function revokeBlobSrc(v){
  try{ if(v && v.src && v.src.indexOf('blob:') === 0) URL.revokeObjectURL(v.src); }catch(e){}
}
/* Combined split-screen replay: both angles drawn into ONE canvas
 * frame (Camera 1 left, Camera 2 right), driven by the same synced
 * play/scrub/step/speed controls. The two <video> elements are hidden
 * sources only — the athlete sees one frame, not two separate cards. */
function splitContainRect(vw, vh, x, y, w, h){
  if(!vw || !vh || !w || !h) return {x:x, y:y, w:w, h:h};
  var s = Math.min(w / vw, h / vh), dw = vw * s, dh = vh * s;
  return {x:x + (w - dw) / 2, y:y + (h - dh) / 2, w:dw, h:dh};
}
function drawSplitFrame(){
  var cv = $('dualSplitCanvas'); if(!cv) return;
  var ctx = cv.getContext('2d'); if(!ctx) return;
  var W = cv.width, H = cv.height, hasB = !!D.splitHasB;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  var halves = hasB ? [[$('dualReplayA'), 0, 'Camera 1'], [$('dualReplayB'), W / 2, 'Camera 2']]
                    : [[$('dualReplayA'), 0, 'Camera 1']];
  halves.forEach(function(part){
    var v = part[0], x = part[1], w = hasB ? W / 2 : W;
    if(v && v.readyState >= 2 && v.videoWidth){
      var r = splitContainRect(v.videoWidth, v.videoHeight, x, 0, w, H);
      try{ ctx.drawImage(v, r.x, r.y, r.w, r.h); }catch(e){}
    } else {
      ctx.fillStyle = '#9aa4b2'; ctx.font = '700 34px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText(part[2] + ' loading\u2026', x + w / 2, H / 2);
    }
  });
  if(hasB){ ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(W / 2 - 1, 0, 2, H); }
}
function startSplitLoop(){
  stopSplitLoop();
  var tick = function(){
    var sec = $('dualReplay');
    if(!sec || sec.hidden){ D.splitRaf = null; return; }
    drawSplitFrame();
    D.splitRaf = requestAnimationFrame(tick);
  };
  D.splitRaf = requestAnimationFrame(tick);
}
function stopSplitLoop(){
  if(D.splitRaf){ cancelAnimationFrame(D.splitRaf); D.splitRaf = null; }
}
function showReplay(blobA, blobB){
  var sec = $('dualReplay'); showEl(sec, true);
  var va = $('dualReplayA'), vb = $('dualReplayB');
  watchDualAspect(va); watchDualAspect(vb);
  revokeBlobSrc(va); revokeBlobSrc(vb);
  if(va){ va.src = URL.createObjectURL(blobA); va.muted = true; va.setAttribute('playsinline', ''); }
  D.splitHasB = !!blobB;
  showEl($('dualSplitTagB'), !!blobB);
  if(vb && blobB){ vb.src = URL.createObjectURL(blobB); vb.muted = true; vb.setAttribute('playsinline', ''); }
  else if(vb){ vb.src = ''; }
  [va, vb].forEach(function(v){ if(v){ v.onloadeddata = drawSplitFrame; v.onseeked = drawSplitFrame; } });
  startSplitLoop(); drawSplitFrame();
  var splitFrame = $('dualSplitFrame');
  if(splitFrame) splitFrame.onclick = function(e){
    if(e.target && e.target.id === 'dualSplitFsBtn') return;
    var pb = $('dualPlayBtn'); if(pb) pb.click();
  };
  var fsBtn = $('dualSplitFsBtn');
  if(fsBtn) fsBtn.onclick = function(){
    try{ if(splitFrame && splitFrame.requestFullscreen) splitFrame.requestFullscreen(); }catch(e){}
  };
  var scrub = $('dualScrub');
  /* v4.11.0: measured start offset lines the same moment up.
   * B started recOffsetMs after A => same moment is earlier in B. */
  var offSec = (typeof D.recOffsetMs === 'number' && isFinite(D.recOffsetMs)) ? D.recOffsetMs / 1000 : 0;
  function syncFrom(a, b){
    if(!a.duration || !b.duration) return;
    var target = (a === va) ? clamp(a.currentTime - offSec, 0, b.duration)
                            : clamp(a.currentTime + offSec, 0, b.duration);
    if(Math.abs(b.currentTime - target) > 0.12) b.currentTime = target;
  }
  /* v3.0.0: replay auto-slow at the worst-scoring moment (from the
   * analysis moments), restoring full speed after it. It only ever
   * engages from 1x — a speed the user picked is never fought. */
  var worstMomentT = null;
  ((D.localAnalysis && D.localAnalysis.moments) || []).forEach(function(m){
    if(m.kind === 'fix' && worstMomentT === null) worstMomentT = m.t;
  });
  var dualAutoSlowed = false;
  function autoSlowTick(){
    if(!va || va.paused || worstMomentT === null) return;
    var t = va.currentTime || 0;
    var atWorst = t >= worstMomentT - 0.4 && t <= worstMomentT + 0.8;
    if(atWorst && va.playbackRate === 1){
      va.playbackRate = 0.25; if(vb && blobB) vb.playbackRate = 0.25;
      dualAutoSlowed = true;
      setText('dualRecState', 'Slowed down — this is the moment that needs work, at quarter speed so you can see it.');
    } else if(dualAutoSlowed && !atWorst){
      va.playbackRate = 1; if(vb && blobB) vb.playbackRate = 1;
      dualAutoSlowed = false;
      setText('dualRecState', 'Replay ready — one slider moves both clips.');
    }
  }
  /* v2.6.0: on* property (not addEventListener) so re-recordings can't
   * stack duplicate timeupdate handlers on the same elements. */
  if(va) va.ontimeupdate = function(){
    if(vb && blobB) syncFrom(va, vb);
    autoSlowTick();
    if(scrub && va.duration && document.activeElement !== scrub)
      scrub.value = Math.round(1000 * clamp(va.currentTime / va.duration, 0, 1));
  };
  if(vb) vb.ontimeupdate = (blobB) ? function(){ syncFrom(vb, va); } : null;
  if(scrub){
    scrub.value = 0;
    scrub.oninput = function(){
      var frac = parseInt(scrub.value, 10) / 1000;
      if(va && va.duration) va.currentTime = frac * va.duration;
      if(vb && vb.duration && blobB) vb.currentTime = clamp(frac * (va ? va.duration : vb.duration) - offSec, 0, vb.duration);
    };
  }
  var playBtn = $('dualPlayBtn');
  if(playBtn) playBtn.onclick = function(){
    if(va.paused){ va.play(); if(blobB && vb) vb.play(); playBtn.textContent = '⏸ Pause both'; }
    else { va.pause(); if(vb) vb.pause(); playBtn.textContent = '▶ Play both'; }
  };
  var back = $('dualStepBack'), fwd = $('dualStepFwd');
  if(back) back.onclick = function(){ stepBoth(-1 / 30); };
  if(fwd) fwd.onclick = function(){ stepBoth(1 / 30); };
  /* v2.2.0: replay speed (both clips), AI moments, AI Photo send. */
  var speedBtns = document.querySelectorAll('[data-dual-speed]');
  speedBtns.forEach(function(b){ b.onclick = function(){
    var r = parseFloat(b.dataset.dualSpeed) || 1;
    dualAutoSlowed = false; // the user's speed wins — auto-slow stands down
    if(va) va.playbackRate = r;
    if(vb) vb.playbackRate = r;
    speedBtns.forEach(function(x){ x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
  }; });
  var sendBtn = $('dualSendPhotoBtn');
  if(sendBtn) sendBtn.onclick = function(){ sendBestFrameToPhoto(); };
  renderDualMarkers();
  maybeAutoSendPhoto();
  function stepBoth(dt){
    if(va){ va.pause(); va.currentTime = clamp(va.currentTime + dt, 0, va.duration || 0); }
    if(vb && blobB){ vb.pause(); vb.currentTime = clamp((va ? va.currentTime : vb.currentTime) - offSec, 0, vb.duration || 0); }
    var pb = $('dualPlayBtn'); if(pb) pb.textContent = '▶ Play both';
  }
  setText('dualRecState', 'Replay ready \u2014 both angles in one split frame, one slider moves both clips.');
}
/* v2.2.0 replay helpers: slow-mo, AI moments, AI Photo send, fps. */
function fmtDualTime(secs){
  var s = Math.max(0, Math.round(secs));
  return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
}
function seekBoth(t){
  var va = $('dualReplayA'), vb = $('dualReplayB');
  if(va){ va.pause(); try{ va.currentTime = t; }catch(e){} }
  if(vb && vb.src){ vb.pause(); try{ vb.currentTime = clamp(t - ((typeof D.recOffsetMs === 'number') ? D.recOffsetMs / 1000 : 0), 0, vb.duration || t); }catch(e){} }
  var pb = $('dualPlayBtn'); if(pb) pb.textContent = '▶ Play both';
}
function renderDualMarkers(){
  var wrap = $('dualMarkers');
  if(!wrap) return;
  var moments = (D.localAnalysis && D.localAnalysis.moments) || [];
  if(!moments.length){ wrap.innerHTML = ''; showEl(wrap, false); return; }
  wrap.innerHTML = '<span class="dual-markers-label">AI moments — tap to jump:</span>' +
    moments.map(function(m){
      return '<button class="ghost-control small" data-dual-moment="' + m.t.toFixed(2) + '" type="button">' +
        (m.kind === 'fix' ? '🔴 ' : '🟢 ') + fmtDualTime(m.t) + ' — ' + m.label + ' (' + m.detail + ')</button>';
    }).join('');
  showEl(wrap, true);
  wrap.querySelectorAll('[data-dual-moment]').forEach(function(btn){
    btn.addEventListener('click', function(){ seekBoth(parseFloat(btn.dataset.dualMoment)); });
  });
  var sendBtn = $('dualSendPhotoBtn');
  if(sendBtn) showEl(sendBtn, true);
}
/* Seek a video to t seconds, snapshot the frame, then put the video
 * back where it was (same time + play state) before calling back. */
function snapshotVideoAt(video, t, cb){
  if(!video || !video.src){ cb(null); return; }
  var wasTime = video.currentTime || 0, wasPaused = video.paused;
  function restore(){
    try{ video.currentTime = wasTime; }catch(e){}
    if(!wasPaused){ var p = video.play(); if(p && p.catch) p.catch(function(){}); }
  }
  function done(){
    var url = null;
    try{
      var c = document.createElement('canvas');
      c.width = video.videoWidth || 320; c.height = video.videoHeight || 240;
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      url = c.toDataURL('image/jpeg', 0.8);
    }catch(e){ url = null; }
    restore();
    cb(url);
  }
  if(video.readyState >= 2 && Math.abs(video.currentTime - t) < 0.05){ done(); return; }
  var settled = false;
  var onSeek = function(){ if(settled) return; settled = true; video.removeEventListener('seeked', onSeek); done(); };
  video.addEventListener('seeked', onSeek);
  try{ video.currentTime = t; }catch(e){ if(!settled){ settled = true; video.removeEventListener('seeked', onSeek); restore(); cb(null); } }
  setTimeout(function(){ if(!settled){ settled = true; video.removeEventListener('seeked', onSeek); restore(); cb(null); } }, 1500);
}
function sendBestFrameToPhoto(){
  var moments = (D.localAnalysis && D.localAnalysis.moments) || [];
  var best = null;
  moments.forEach(function(m){ if(m.kind === 'good') best = m; });
  if(!best && moments.length) best = moments[0];
  if(!best){ setText('dualRecState', 'No AI moments yet — the analysis is still running.'); return; }
  var va = $('dualReplayA');
  snapshotVideoAt(va, best.t, function(url){
    if(!url){ setText('dualRecState', 'Couldn’t grab that frame — try again.'); return; }
    if(window.TrackPhoto && window.TrackPhoto.receiveFrame){
      window.TrackPhoto.receiveFrame({ url: url, label: 'Best frame from your two-camera recording' });
      /* v2.3.0: mark sent HERE (not in the caller) so a manual tap and the
       * auto-send can never deliver the same frame twice, while a failed
       * snapshot leaves photoSent false so the next analysis retries. */
      D.photoSent = true;
      setText('dualRecState', 'Sent to AI Photo ✓ — open the AI Photo tab.');
    }
  });
}
function maybeAutoSendPhoto(){
  if(D.photoSent) return;
  var moments = (D.localAnalysis && D.localAnalysis.moments) || [];
  if(!moments.length) return;
  var va = $('dualReplayA');
  if(!va || !va.src) return;
  if(!window.TrackPhoto || !window.TrackPhoto.receiveFrame) return;
  sendBestFrameToPhoto(); /* sets D.photoSent on success */
}
/* Actual camera fps, measured from presented frames
 * (requestVideoFrameCallback) on each feed — the number the device
 * and browser really gave, not the 60 we asked for. Falls back to
 * the track's own reported rate, then says so plainly. */
function watchVideoFps(video){
  if(!video || video._fpsWatching) return;
  if(!video.requestVideoFrameCallback) return;
  video._fpsWatching = true;
  video._fpsTimes = [];
  var streamId = video.srcObject && video.srcObject.id;
  function tick(now){
    if(video.srcObject && video.srcObject.id !== streamId){ streamId = video.srcObject.id; video._fpsTimes = []; }
    var times = video._fpsTimes;
    times.push(now);
    while(times.length && now - times[0] > 2000) times.shift();
    try{ video.requestVideoFrameCallback(tick); }catch(e){ video._fpsWatching = false; }
  }
  try{ video.requestVideoFrameCallback(tick); }catch(e){ video._fpsWatching = false; }
}
function measuredVideoFps(video){
  if(!video || !video._fpsTimes || video._fpsTimes.length < 10) return 0;
  var times = video._fpsTimes;
  var span = (times[times.length - 1] - times[0]) / 1000;
  if(!(span > 0.25)) return 0;
  return Math.round((times.length - 1) / span);
}
function camFpsText(label, video, stream){
  watchVideoFps(video);
  var measured = measuredVideoFps(video);
  if(measured) return label + ' ~' + measured + ' fps';
  var reported = (window.TrackCam && window.TrackCam.actualFps) ? window.TrackCam.actualFps(stream) : 0;
  if(reported) return label + ' ~' + reported + ' fps (camera reports)';
  if(stream) return label + ' fps measuring\u2026';
  return label + ' fps \u2014';
}
function dualCamFpsLine(){
  var ownLabel = D.role === 'join' ? 'Camera 2' : 'Camera 1';
  var remoteLabel = D.role === 'join' ? 'Camera 1' : 'Camera 2';
  var own = camFpsText(ownLabel, dualOwnVideo(), D.localStream);
  var remote = camFpsText(remoteLabel, dualRemoteVideoEl(), D.remoteStream);
  var first = D.role === 'join' ? remote : own;
  var second = D.role === 'join' ? own : remote;
  return first + ' \u00b7 ' + second + ' (asked for 60 \u2014 device/browser decides)';
}
function updateDualFps(){
  syncAllDualAspects();
  var text = dualCamFpsLine();
  if(window.TrackRig && window.TrackRig.getFps){
    var fps = window.TrackRig.getFps();
    if(fps && fps.draw) text += ' \u00b7 Rig drawing ~' + fps.draw + ' fps \u00b7 pose ~' + fps.infer + '/sec';
  }
  setText('dualRigFps', text);
  setText('dualJoinRigFps', text);
}

/* ---------- View switching / teardown ---------- */
function showDual(){
  // Two cameras live INSIDE the AI Analyzer now — no separate tab.
  // Switch the top Camera mode picker to Two cameras first (the QR
  // join lands here while Solo may still be selected), then bring
  // the section into view. Panels are only forced once a role is
  // known, so the QR join panel is never hidden again by this call.
  try{ if(window.TrackCamMode && window.TrackCamMode.setMode) window.TrackCamMode.setMode('dual'); }catch(e){}
  var sec = $('dualSection');
  if(sec){ sec.hidden = false; sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  if(D.role){
    showEl($('dualHostPanel'), D.role === 'host');
    showEl($('dualJoinPanel'), D.role === 'join');
  }
}
function dualTeardown(){
  if(D.recording) stopRecording('left the AI Analyzer', true);
  try{ if(D.conn) D.conn.close(); }catch(e){}
  try{ if(D.peer) D.peer.destroy(); }catch(e){}
  try{ if(D.dc) D.dc.close(); }catch(e){}
  try{ if(D.pc) D.pc.close(); }catch(e){}
  try{ if(D.pendingCall) D.pendingCall.close(); }catch(e){}
  D.peer = null; D.conn = null; D.call = null; D.pendingCall = null; D.pc = null; D.dc = null;
  D.remoteStream = null; D.remoteBlob = null; D.remoteAnalysis = null;
  D.localBlob = null; D.localAnalysis = null;
  stopSplitLoop(); D.splitHasB = false;
  /* v2.6.0: release replay resources on disconnect. */
  var _ra = $('dualReplayA'), _rb = $('dualReplayB');
  revokeBlobSrc(_ra); revokeBlobSrc(_rb);
  if(_ra){ _ra.ontimeupdate = null; _ra.removeAttribute('src'); }
  if(_rb){ _rb.ontimeupdate = null; _rb.removeAttribute('src'); }
  stopLocalCamera();
  stopPoseWatch();
  stopDualRig();
  stopDualGestures();
  // Fresh state for the next session: cameras back on, placeholders away.
  D.role = null; D.syncOffsetMs = null; D.syncRttMs = null; D.syncSamples = []; D.recOffsetMs = null;
  clearInterval(D.syncTimer); D.syncTimer = null; clearTimeout(D.startTimer); D.startTimer = null; D.recordPending = false;
  clearInterval(D.mediaWatch); D.mediaWatch = null; D.mediaTries = 0; D.remotePlaying = false;
  setWaitLine('Waiting for Camera 2…', true); // next session waits for Camera 2 again
  D.camOff = false; D.remoteCamOff = false;
  ['dualCamToggleBtn', 'dualJoinCamToggleBtn'].forEach(function(id){
    var btn = $(id);
    if(btn){ btn.setAttribute('aria-pressed', 'true'); btn.textContent = 'Camera: on'; }
  });
  ['dualLocalCamOff', 'dualJoinLocalCamOff', 'dualRemoteCamOff', 'dualJoinRemoteCamOff'].forEach(function(id){ showEl($(id), false); });
  ['dualLocalVideo', 'dualJoinLocalVideo', 'dualRemoteVideo', 'dualJoinRemoteVideo'].forEach(function(id){
    var v = $(id); if(v) v.style.visibility = '';
  });
}
function initDual(){
  var hostBtn = $('dualHostBtn'); if(hostBtn) hostBtn.addEventListener('click', function(){ showDual(); hostStart(); });
  var joinBtn = $('dualJoinBtn'); if(joinBtn) joinBtn.addEventListener('click', function(){
    showDual(); showEl($('dualHostPanel'), false); showEl($('dualJoinPanel'), true);
    // Straight flow: the code box is right here — focus it so the second
    // device can type the code and tap Join, nothing else to find.
    var codeInput = $('dualJoinCode'); if(codeInput) codeInput.focus();
  });
  document.querySelectorAll('.nav-item,.tab-item').forEach(function(item){
    item.addEventListener('click', function(){
      // Two cameras live inside the AI Analyzer — leaving it frees the cameras.
      if(item.dataset.view !== 'ai'){ dualTeardown(); }
    });
  });
  var joinGo = $('dualJoinGo'); if(joinGo) joinGo.addEventListener('click', joinStart);
  var joinCode = $('dualJoinCode');
  if(joinCode) joinCode.addEventListener('keydown', function(e){ if(e.key === 'Enter'){ e.preventDefault(); joinStart(); } });
  var recBtn = $('dualRecordBtn'); if(recBtn) recBtn.addEventListener('click', hostRecord);
  var stopBtn = $('dualStopBtn'); if(stopBtn) stopBtn.addEventListener('click', function(){ stopRecording('Stop button'); });
  var replayOwn = $('dualReplayOwnBtn'); if(replayOwn) replayOwn.addEventListener('click', showOwnReplay);
  var dcBtn = $('dualDoubleCheckBtn'); if(dcBtn) dcBtn.addEventListener('click', doubleCheckLocal);
  var disc = $('dualDisconnect'); if(disc) disc.addEventListener('click', function(){ dualTeardown(); dualStatus('Disconnected.'); showEl($('dualHostPanel'), false); showEl($('dualJoinPanel'), false); });
  var discJ = $('dualJoinDisconnect'); if(discJ) discJ.addEventListener('click', function(){ dualTeardown(); dualStatus('Disconnected.'); showEl($('dualHostPanel'), false); showEl($('dualJoinPanel'), false); });
  var calib = $('dualCalibrate'); if(calib) calib.addEventListener('click', function(){ D.calibPending = true; setText('dualCalibState', 'Stand in frame \u2014 lining up\u2026'); startPoseWatchOnce(); });
  var calibJ = $('dualJoinCalibrate'); if(calibJ) calibJ.addEventListener('click', function(){ D.calibPending = true; setText('dualJoinCalibState', 'Stand in frame \u2014 lining up\u2026'); startPoseWatchOnce(); });

  [['dualRotateBtn','dualLocalVideo'],['dualRemoteRotateBtn','dualRemoteVideo'],
   ['dualJoinRotateBtn','dualJoinLocalVideo'],['dualJoinRemoteRotateBtn','dualJoinRemoteVideo']].forEach(function(pair){
    var b = $(pair[0]); if(!b || !window.TrackCam) return;
    var stage = $(pair[1]) && $(pair[1]).parentElement;
    TrackCam.restoreStageRotation(stage, b);
    b.addEventListener('click', function(){ TrackCam.rotateStage($(pair[1]) && $(pair[1]).parentElement, b); });
  });
  var switchBtn = $('dualSwitchBtn'); if(switchBtn) switchBtn.addEventListener('click', switchDualCamera);
  var switchBtnJ = $('dualJoinSwitchBtn'); if(switchBtnJ) switchBtnJ.addEventListener('click', switchDualCamera);
  var camBtn = $('dualCamToggleBtn'); if(camBtn) camBtn.addEventListener('click', function(){ setDualCamera(D.camOff); });
  var camBtnJ = $('dualJoinCamToggleBtn'); if(camBtnJ) camBtnJ.addEventListener('click', function(){ setDualCamera(D.camOff); });
  var manualHost = $('dualManualHostBtn'); if(manualHost) manualHost.addEventListener('click', function(){ showEl($('dualManualHost'), true); manualHostStart(); });
  var manualHostGo = $('dualManualHostGo'); if(manualHostGo) manualHostGo.addEventListener('click', manualHostAccept);
  var manualJoinBtn = $('dualManualJoinBtn'); if(manualJoinBtn) manualJoinBtn.addEventListener('click', function(){ showEl($('dualManualJoin'), true); });
  var manualJoinGo = $('dualManualJoinGo'); if(manualJoinGo) manualJoinGo.addEventListener('click', manualJoinAccept);
  var scanAns = $('dualScanAnswerBtn'); if(scanAns) scanAns.addEventListener('click', function(){ scanCodeQr('dualAnswerIn', 'dualLocalVideo'); });
  var scanOff = $('dualScanOfferBtn'); if(scanOff) scanOff.addEventListener('click', function(){ scanCodeQr('dualJoinOfferIn', 'dualJoinLocalVideo'); });
  var copyOffer = $('dualCopyOffer'); if(copyOffer) copyOffer.addEventListener('click', function(){ var ta = $('dualOfferOut'); if(ta){ ta.select(); document.execCommand('copy'); } });
  var copyAns = $('dualJoinCopyAnswer'); if(copyAns) copyAns.addEventListener('click', function(){ var ta = $('dualJoinAnswerOut'); if(ta){ ta.select(); document.execCommand('copy'); } });
  /* v4.11.0 QR deep link: ?join=CODE opens Two cameras prefilled. */
  try{
    var joinCodeParam = parseJoinCode(typeof location !== 'undefined' ? location.search : '');
    if(joinCodeParam){
      var nav = document.querySelector('.tab-item[data-view="ai"], .nav-item[data-view="ai"]');
      if(nav && nav.click) nav.click();
      showDual();
      showEl($('dualHostPanel'), false); showEl($('dualJoinPanel'), true);
      var inp = $('dualJoinCode'); if(inp) inp.value = joinCodeParam;
      dualStatus('Code ' + joinCodeParam + ' filled in from the QR — tap Join to connect as Camera 2.');
    }
  }catch(e){}
}
function startPoseWatchOnce(){
  // One-shot calibration watch without recording.
  if(!window.Pose) return;
  startPoseWatch();
  setTimeout(function(){ if(!D.recording) stopPoseWatch(); }, 3000);
}

initPhotoAccess();
initDual();

// Read-only bridge for the AI Analyzer: it can borrow the live dual-camera
// streams (if connected) instead of opening a third camera.
window.TrackDual = {
  teardown: dualTeardown,
  stopNow: function(){ if(D.recording) stopRecording('mode switch', true); },
  getState: function(){
    var connected = !!((D.conn && D.conn.open) || (D.dc && D.dc.readyState === 'open'));
    return { connected: connected, role: D.role, localStream: D.localStream, remoteStream: D.remoteStream, localLabel: D.localLabel, remoteLabel: D.remoteLabel, camOff: D.camOff, remoteCamOff: D.remoteCamOff, recording: D.recording, recordPending: D.recordPending };
  },
  /* Starter sequence (v4.11.4): Camera 1 starts BOTH recordings, the
   * starter waits until they are really rolling, then marks/set/gun
   * runs exactly like solo. Joiner never starts recording itself. */
  recordBoth: function(){ if(D.role !== 'host') return false; return hostRecord(); },
  setCamera: setDualCamera, switchCamera: switchDualCamera,
  startSkeleton: startDualRig, stopSkeleton: stopDualRig,
  _test: { gestureTick: dualGestureTick, setRigStatus: setDualRigStatus, setGestureStatus: setDualGestureStatus, setRole: function(r){ D.role = r; },
    summarizeDual: summarizeDual, extractDualFeatures: extractDualFeatures, resetDualFacing: resetDualFacing, dualSampleScore: dualSampleScore, dualMoments: dualMoments, dualScoreText: dualScoreText, joinUrl: joinUrl, parseJoinCode: parseJoinCode, syncSample: syncSample, syncEstimate: syncEstimate, syncStatusText: syncStatusText, dSustainedPeak: dSustainedPeak, dSustainedMin: dSustainedMin, dSustainedRange: dSustainedRange, autoStopStep: autoStopStep, athleteSeenIn: athleteSeenIn, dualScanPlan: dualScanPlan, dualCheckVerdict: dualCheckVerdict, measuredVideoFps: measuredVideoFps, camFpsText: camFpsText, tuneSender60: tuneSender60 },
  isCamOff: function(){ return D.camOff; }
};
})();
