/* Track Analyzer — camera kit (v2.1.6)
 *
 * Shared camera helpers for the single camera (js/ai-analyzer.js) and the
 * two cameras (js/dualcam.js). One set of rules everywhere:
 *
 * - openCamera(): asks for 60 fps first (exact, then ideal, on the chosen
 *   device / facing), then ANY available camera. A PC/laptop with only a
 *   front webcam, or a camera that cannot do 60, still gets a camera:
 *   the request never fails just because 60 fps is unavailable. The
 *   browser/device decides the real rate — actualFps() reports what the
 *   track says it gave, never the requested number.
 * - listCameras(): the device's real video inputs via enumerateDevices.
 * - nextCamera(): the next real camera after the current one (cycles).
 * - recBadgeStart()/recBadgeStop(): the red REC 0:00 badge counting up
 *   on a feed while its recorder is really rolling (Solo + both cameras).
 * - cameraErrorText(): a specific plain-language error for each failure —
 *   permission off, camera in use by another app, no camera found, or the
 *   page is not on the secure https link.
 */
(function(){
'use strict';
function wrapErr(err, kind){
  var e = new Error((err && err.message) || 'Camera did not start.');
  try{ e.name = (err && err.name) || 'Error'; }catch(x){}
  e.kind = kind;
  return e;
}
function classify(err){
  var n = err && err.name;
  if(n === 'NotAllowedError' || n === 'SecurityError') return 'denied';
  if(n === 'NotFoundError' || n === 'OverconstrainedError') return 'not-found';
  if(n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return 'in-use';
  return 'unknown';
}
window.TrackCam = {
  isSecurePage: function(){
    try{
      var p = window.location && window.location.protocol;
      var h = window.location && window.location.hostname;
      return p === 'https:' || h === 'localhost' || h === '127.0.0.1';
    }catch(e){ return true; }
  },
  listCameras: function(){
    if(!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return Promise.resolve([]);
    return navigator.mediaDevices.enumerateDevices().then(function(devs){
      return devs.filter(function(d){ return d.kind === 'videoinput'; });
    }).catch(function(){ return []; });
  },
  openCamera: function(pref){
    var self = this;
    return new Promise(function(resolve, reject){
      if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
        reject(wrapErr(new Error('Camera not supported in this browser.'), 'unsupported'));
        return;
      }
      if(!self.isSecurePage()){
        reject(wrapErr(new Error('Camera needs the secure https link.'), 'insecure'));
        return;
      }
      var tries = [];
      function vid(extra, fps){
        var v = { width: { ideal: 1280 }, height: { ideal: 720 } };
        for(var k in extra) v[k] = extra[k];
        if(fps) v.frameRate = fps;
        return { audio: false, video: v };
      }
      /* 60 fps for sprint filming: exact 60 on the chosen camera first,
       * then ideal 60 on that same camera (device may give 30 — honest
       * fallback, same camera), then any camera at ideal 60, then any
       * camera at all. Never fail just because 60 is unavailable. */
      var chosen = null;
      if(pref && pref.deviceId) chosen = { deviceId: { exact: pref.deviceId } };
      else if(pref && pref.facing) chosen = { facingMode: { ideal: pref.facing } };
      if(chosen){
        tries.push(vid(chosen, { exact: 60 }));
        tries.push(vid(chosen, { ideal: 60, max: 60 }));
      }
      tries.push(vid({}, { ideal: 60, max: 60 }));
      tries.push(vid({}, null));
      tries.push({ audio: false, video: true });
      (function next(i){
        if(i >= tries.length){ reject(wrapErr(new Error('No camera opened.'), 'unknown')); return; }
        navigator.mediaDevices.getUserMedia(tries[i]).then(resolve).catch(function(err){
          var kind = classify(err);
          if(kind === 'denied'){ reject(wrapErr(err, 'denied')); return; } // permission: other tries cannot help
          if(i === tries.length - 1){ reject(wrapErr(err, kind)); return; }
          next(i + 1);
        });
      })(0);
    });
  },
  cameraErrorText: function(err){
    var kind = (err && err.kind) || 'unknown';
    if(kind === 'denied') return 'Camera permission is off — allow camera for this site in your browser\u2019s site settings (or your device\u2019s camera settings), then tap Start again.';
    if(kind === 'in-use') return 'This camera is already in use by another app — close Zoom, Teams, FaceTime, or any other app using the camera, then try again.';
    if(kind === 'not-found') return 'No camera found on this device — plug in a webcam, or use a phone.';
    if(kind === 'insecure') return 'Camera needs the secure https link — open the https link for this app, not a downloaded file.';
    if(kind === 'unsupported') return 'Camera is not supported in this browser — try Safari or Chrome.';
    if(kind === 'off') return 'Camera is off — turn it on first.';
    return 'Camera didn\u2019t start — tap to try again.';
  },
  /* What frame rate the track actually reports (getSettings), rounded,
   * or 0 when the browser does not report one. This is the camera's
   * own number — the honest fallback when presented frames cannot be
   * measured. Never returns the requested 60 by assumption. */
  actualFps: function(stream){
    try{
      var t = stream && stream.getVideoTracks && stream.getVideoTracks()[0];
      var st = t && t.getSettings && t.getSettings();
      var f = st && st.frameRate;
      return (f && isFinite(f) && f > 0) ? Math.round(f) : 0;
    }catch(e){ return 0; }
  },
  currentDeviceId: function(stream){
    try{
      var t = stream && stream.getVideoTracks && stream.getVideoTracks()[0];
      var s = t && t.getSettings && t.getSettings();
      return (s && s.deviceId) || '';
    }catch(e){ return ''; }
  },
  /* Play a video element that already has a stream: the plain
   * video.play() call can fail (and stay failed, black preview) when
   * it runs while the panel is still hidden — e.g. the camera is
   * attached before the live panel is shown. That rejection used to be
   * swallowed, so the preview stayed black forever with no retry.
   * This helper plays now AND retries once the video can play, so a
   * stream that is live always becomes visible. */

  /* Rotate a preview stage 90° per tap (0→90→180→270→0). Video and
   * skeleton canvas rotate together (CSS), stage aspect swaps via
   * --ard, so the rig stays mapped on the athlete. View only — the
   * recorded clip and measurements are unchanged. */
  rotateStage: function(stage, btn){
    if(!stage) return 0;
    var rot = ((parseInt(stage.getAttribute('data-rot') || '0', 10) || 0) + 90) % 360;
    this.setStageRotation(stage, rot);
    if(btn) btn.textContent = rot ? ('⟳ Rotate 90° (' + rot + '°)') : '⟳ Rotate 90°';
    try{ if(stage.id || (btn && btn.id)) localStorage.setItem('ta-rot-' + ((btn && btn.id) || stage.id), String(rot)); }catch(e){}
    return rot;
  },
  setStageRotation: function(stage, rot){
    if(!stage) return;
    rot = ((rot % 360) + 360) % 360;
    stage.setAttribute('data-rot', String(rot));
    var ar = parseFloat(stage.style.getPropertyValue('--ar')) || 1.3333;
    stage.style.setProperty('--ard', String((rot === 90 || rot === 270) ? 1 / ar : ar));
  },
  restoreStageRotation: function(stage, btn){
    if(!stage || !btn) return;
    try{
      var rot = parseInt(localStorage.getItem('ta-rot-' + btn.id) || '0', 10) || 0;
      if(rot){ this.setStageRotation(stage, rot); btn.textContent = '⟳ Rotate 90° (' + rot + '°)'; }
    }catch(e){}
  },
  playVideo: function(video){
    if(!video) return;
    /* iOS Safari black box + play button: muted/playsinline must be set
     * as PROPERTIES (and defaultMuted) before play(), not only as HTML
     * attributes, or autoplay of a WebRTC stream is refused. */
    try{
      video.muted = true; video.defaultMuted = true; video.volume = 0;
      video.playsInline = true; video.autoplay = true;
      video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', ''); video.setAttribute('autoplay', '');
    }catch(e){}
    if(!video.srcObject && !video.src) return;
    function tryPlay(){
      if(!video.srcObject && !video.src) return;
      if(!video.paused && video.readyState >= 2) return;
      try{ video.muted = true; video.playsInline = true; }catch(e){}
      try{
        var p = video.play();
        if(p && p.catch) p.catch(function(){});
      }catch(e){}
    }
    if(!video.__taPlayBound){
      video.__taPlayBound = true;
      video.addEventListener('loadedmetadata', tryPlay);
      video.addEventListener('canplay', tryPlay);
      video.addEventListener('loadeddata', tryPlay);
      /* Tap the black box = play (user gesture always allowed). */
      video.addEventListener('click', tryPlay);
    }
    tryPlay();
    /* A stream can arrive before its first frame; keep nudging briefly. */
    [300, 1000, 2500, 5000].forEach(function(ms){ setTimeout(tryPlay, ms); });
  },
  /* REC recording timer: badge(s) showing REC 0:00 counting up while a
   * recorder is really rolling, so the athlete can see filming is live.
   * Keyed by group ('solo', 'dual-local', 'dual-remote') so each feed
   * starts/stops on its own recorder's truth. Recording length only —
   * never a race/rep time. */
  recElapsedText: function(ms){
    var total = Math.max(0, Math.floor((ms || 0) / 1000));
    var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), sec = total % 60;
    var ss = (sec < 10 ? '0' : '') + sec;
    if(h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + ss;
    return m + ':' + ss;
  },
  recBadgeStart: function(group, ids, startedAt){
    var self = this;
    this.recBadgeStop(group);
    var start = (typeof startedAt === 'number' && startedAt > 0) ? startedAt : Date.now();
    function tick(){
      var text = self.recElapsedText(Date.now() - start);
      (ids || []).forEach(function(id){
        var el = document.getElementById(id);
        if(!el) return;
        el.hidden = false;
        var t = el.querySelector ? el.querySelector('.rec-time') : null;
        if(t) t.textContent = text;
        else el.textContent = '\u25cf REC ' + text;
      });
    }
    tick();
    this._recBadges[group] = { ids: (ids || []).slice(), timer: setInterval(tick, 250) };
  },
  recBadgeStop: function(group){
    var cur = this._recBadges[group];
    if(cur){ clearInterval(cur.timer); delete this._recBadges[group]; }
    var ids = cur ? cur.ids : [];
    ids.forEach(function(id){
      var el = document.getElementById(id);
      if(!el) return;
      el.hidden = true;
      var t = el.querySelector ? el.querySelector('.rec-time') : null;
      if(t) t.textContent = '0:00';
    });
  },
  _recBadges: {},
  nextCamera: function(stream){
    var self = this;
    return self.listCameras().then(function(cams){
      if(cams.length <= 1) return { deviceId: null, onlyOne: true };
      var cur = self.currentDeviceId(stream);
      var idx = -1;
      for(var i = 0; i < cams.length; i++) if(cams[i].deviceId === cur){ idx = i; break; }
      var next = cams[(idx + 1) % cams.length];
      return { deviceId: next.deviceId, onlyOne: false };
    });
  }
};
})();

/* v4.11.10: phone recordings can report Infinity or only a first-fragment
 * length. Seek past the end to learn the real one; fall back to the seekable
 * end, then the measured recording time. Resolves 0 if nothing is known. */
window.TrackCam.clipDuration = function(v, expected){
  expected = expected > 0 ? expected : 0;
  function good(){ var d = v.duration; return isFinite(d) && d > 0 && d >= expected * 0.5; }
  return new Promise(function(res){
    if(good()){ res(v.duration); return; }
    var events = ['durationchange', 'seeked', 'timeupdate'], timer = null;
    function done(d){
      clearTimeout(timer);
      events.forEach(function(e){ v.removeEventListener(e, check); });
      try{ v.currentTime = 0; }catch(e){}
      res(d);
    }
    function check(){ if(good()) done(v.duration); }
    events.forEach(function(e){ v.addEventListener(e, check); });
    timer = setTimeout(function(){
      var end = 0;
      try{ end = v.seekable.end(v.seekable.length - 1); }catch(e){}
      var d = isFinite(v.duration) && v.duration > 0 ? v.duration : (isFinite(end) ? end : 0);
      done(Math.max(d, expected));
    }, 3000);
    try{ v.currentTime = 1e7; }catch(e){}
  });
};
