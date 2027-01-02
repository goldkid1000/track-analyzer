/* Track Analyzer — Block-start videos (v3.50.0)
 *
 * Record a block start in the AI Analyzer, save the video here, and
 * compare any two later — before vs after. Honest for a static PWA:
 *  - Videos are recorded on the device and stay on the device. Nothing
 *    uploads, there is no server, and nothing leaves the phone unless
 *    the athlete taps Download.
 *  - Storage is IndexedDB (the browser's on-device store), with a
 *    date + label on every video. If IndexedDB is missing, videos
 *    live in memory for this visit only and the UI says so.
 *  - The phone's storage is finite and the browser may evict saved
 *    videos when space runs low — the panel says this plainly and
 *    every video has a Download button (share to camera roll from the
 *    download), plus "Add a saved video" to bring a downloaded video
 *    back into the list.
 *  - A saved video carries the session's top fix + best-frame score
 *    from the deep report, so the before/after comparison shows what
 *    changed, not just two clips.
 *  - v3.68.0: a saved video also carries the per-frame data captured
 *    at record time (score, lean, knee per frame), so the saved clip
 *    can be stepped through frame by frame with the measured numbers
 *    under each frame. Clips saved before this update — and clips
 *    added from the camera roll — have no frame data, and the viewer
 *    says so plainly instead of inventing it. Pose is never re-run
 *    on a stored clip: the app runs pose live, not on stored video.
 * Quota errors surface as a plain message, never a silent failure.
 */
(function(){
'use strict';
var DB_NAME = 'track-analyzer';
var STORE = 'blockstarts';
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function todayStr(d){
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function fmtSize(bytes){
  if(typeof bytes !== 'number' || !isFinite(bytes)) return 'size unknown';
  if(bytes < 1024) return bytes + ' B';
  if(bytes < 1048576) return Math.round(bytes / 1024) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}
function shortDate(iso){
  if(!iso) return '';
  var p = String(iso).split('-');
  if(p.length !== 3) return String(iso);
  var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return months[parseInt(p[1], 10) - 1] + ' ' + parseInt(p[2], 10) + ', ' + p[0];
}

/* ---------- storage: IndexedDB first, in-memory Map fallback ---------- */
var mem = new Map(); /* id -> record; used when IndexedDB is missing */
var idbChecked = false, idbAvailable = false;
function idbOpen(){
  return new Promise(function(resolve){
    if(typeof indexedDB === 'undefined'){ resolve(null); return; }
    var req;
    try{ req = indexedDB.open(DB_NAME, 1); }catch(e){ resolve(null); return; }
    req.onupgradeneeded = function(){ try{ req.result.createObjectStore(STORE, { keyPath: 'id' }); }catch(e){} };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ resolve(null); };
  });
}
function idbTx(db, mode, fn){
  return new Promise(function(resolve, reject){
    var tx, store, req;
    try{
      tx = db.transaction(STORE, mode);
      store = tx.objectStore(STORE);
      req = fn(store);
    }catch(e){ reject(e); return; }
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error || new Error('IndexedDB error')); };
  });
}
function memSave(rec){ mem.set(rec.id, rec); return rec; }
function memList(){
  var arr = [];
  mem.forEach(function(r){ arr.push(r); });
  arr.sort(function(a, b){ return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1); });
  return arr;
}
function memRemove(id){ return mem.delete(id); }
function memGet(id){ return mem.get(id) || null; }

function saveRec(rec){
  return idbOpen().then(function(db){
    if(!db) return memSave(rec);
    return idbTx(db, 'readwrite', function(store){ return store.put(rec); }).then(function(){ return rec; });
  });
}
function listRecs(){
  return idbOpen().then(function(db){
    if(!db) return memList();
    return idbTx(db, 'readonly', function(store){ return store.getAll(); }).then(function(rows){
      rows = rows || [];
      rows.sort(function(a, b){ return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.id < b.id ? 1 : -1); });
      return rows;
    });
  });
}
function removeRec(id){
  return idbOpen().then(function(db){
    if(!db){ memRemove(id); return true; }
    return idbTx(db, 'readwrite', function(store){ return store.delete(id); }).then(function(){ return true; });
  });
}
/* v3.68.0: delete EVERYTHING — the one-tap analyzer-data delete in
 * the Analyzer tab. IndexedDB clear, or the in-memory Map when
 * IndexedDB is missing. */
function clearRecs(){
  return idbOpen().then(function(db){
    if(!db){ mem.clear(); return true; }
    return idbTx(db, 'readwrite', function(store){ return store.clear(); }).then(function(){ return true; });
  });
}
function clearAll(){
  return clearRecs().then(function(){
    compareIds = [];
    frameStep = { rec: null, idx: 0 };
    var viewer = $('bsFrameStep');
    if(viewer) viewer.hidden = true;
    return refresh();
  });
}
function getRec(id){
  return idbOpen().then(function(db){
    if(!db) return memGet(id);
    return idbTx(db, 'readonly', function(store){ return store.get(id); }).then(function(r){ return r || null; });
  });
}
function storageInfo(){
  /* Returns { used, quota, supported } — used/quota in bytes or null
   * when the browser cannot estimate. The UI says plainly when it
   * cannot tell. */
  if(typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function'){
    return navigator.storage.estimate().then(function(es){
      return { used: (es && typeof es.usage === 'number') ? es.usage : null,
        quota: (es && typeof es.quota === 'number') ? es.quota : null, supported: true };
    }).catch(function(){ return { used: null, quota: null, supported: false }; });
  }
  return Promise.resolve({ used: null, quota: null, supported: false });
}

/* ---------- frame stepping (v3.68.0) ---------- */
/* Step through a saved clip frame by frame, with the numbers that
 * were measured when the clip was recorded (score, lean, knee per
 * frame). Seek is relative to the clip's first stored frame, so it
 * works for live recordings (wall-clock frame times) and uploaded
 * clips (clip-relative times) alike. Nothing is re-measured: pose
 * runs live, not on stored video. */
var frameStep = { rec: null, idx: 0 };
function frameSeekSecs(frames, idx){
  if(!frames || !frames.length || idx < 0 || idx >= frames.length) return 0;
  var t0 = frames[0].t, t = frames[idx].t;
  if(typeof t !== 'number' || typeof t0 !== 'number') return 0;
  return Math.max(0, (t - t0) / 1000);
}
function frameReadout(frames, idx){
  if(!frames || !frames.length) return 'No frame data saved for this clip';
  if(idx < 0 || idx >= frames.length) return 'No frame data saved for this clip';
  var fr = frames[idx];
  var line = 'Frame ' + (idx + 1) + ' of ' + frames.length + ' · ' +
    frameSeekSecs(frames, idx).toFixed(2) + 's into the clip';
  if(typeof fr.score === 'number') line += ' · Score ' + fr.score;
  if(typeof fr.lean === 'number') line += ' · Lean ' + fr.lean + '°';
  if(typeof fr.knee === 'number') line += ' · Knee ' + fr.knee + '°';
  if(fr.act) line += ' · ' + fr.act;
  if(fr.trip) line += ' · ' + fr.trip;
  return line;
}
function renderFrameStep(){
  var viewer = $('bsFrameStep');
  if(!viewer) return;
  var rec = frameStep.rec;
  if(!rec){ viewer.hidden = true; return; }
  viewer.hidden = false;
  var frames = rec.frames || [];
  var readout = $('bsFrameReadout');
  var video = $('bsFrameVideo');
  if(!frames.length){
    if(readout) readout.textContent = 'No frame data saved for this clip — clips saved before this update, and clips added from your camera roll, have no frame data.';
    if(video) video.removeAttribute('src');
    return;
  }
  if(video){
    if(!objUrls[rec.id]){
      try{ objUrls[rec.id] = URL.createObjectURL(rec.blob); }catch(e){ objUrls[rec.id] = ''; }
    }
    if(video.getAttribute('data-bs-rec') !== rec.id){
      video.src = objUrls[rec.id] || '';
      video.setAttribute('data-bs-rec', rec.id);
    }
    try{ video.currentTime = frameSeekSecs(frames, frameStep.idx); video.pause(); }catch(e){}
  }
  if(readout) readout.textContent = frameReadout(frames, frameStep.idx);
}
function showFrameStep(rec){
  frameStep = { rec: rec || null, idx: 0 };
  renderFrameStep();
  var viewer = $('bsFrameStep');
  if(viewer && viewer.scrollIntoView){
    try{ viewer.scrollIntoView({ behavior: 'auto', block: 'nearest' }); }catch(e){}
  }
}
function stepFrame(dir){
  var rec = frameStep.rec;
  if(!rec || !(rec.frames || []).length) return;
  var n = rec.frames.length;
  frameStep.idx = Math.max(0, Math.min(n - 1, frameStep.idx + dir));
  renderFrameStep();
}

/* ---------- compare: pick any two, earlier = before, later = after ---------- */
function pickForCompare(a, b){
  if(!a || !b) return null;
  var first = a.date <= b.date ? a : b;
  var second = a.date <= b.date ? b : a;
  return { before: first, after: second };
}

/* ---------- Starter commands (v4.11.0) ----------
 * Practice starter timing: 5s to get in the blocks -> "On your
 * marks" -> 1-2s settle AFTER that command ends -> "Set" -> random
 * 1.5-2.5s hold AFTER that command ends -> gun. The status reports
 * the measured Set hold, not just the planned random number. Voice
 * = embedded recorded clips via WebAudio (speechSynthesis only
 * as fallback — iOS swallows delayed synthesis); gun = embedded starter-pistol
 * blank clip (crack + thump + outdoor echo, nothing downloads). This does not
 * measure reaction time. Sample = voice + gun only, labelled so. */
function starterPlan(r1, r2){
  var a = (typeof r1 === 'number' && isFinite(r1)) ? Math.min(1, Math.max(0, r1)) : Math.random();
  var b = (typeof r2 === 'number' && isFinite(r2)) ? Math.min(1, Math.max(0, r2)) : Math.random();
  return { readyMs: 5000, settleMs: Math.round(1000 + a * 1000), holdMs: Math.round(1500 + b * 1000) };
}
var starterTimers = [], starterCtx = null, starterRunning = false, starterRunId = 0;
function starterStatus(t){ var el = $('starterStatus'); if(el) el.textContent = t; }
function starterNow(){
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}
function starterLater(ms, fn, runId){
  var id = setTimeout(function(){
    starterTimers = starterTimers.filter(function(x){ return x !== id; });
    if(runId === starterRunId && starterRunning) fn();
  }, ms);
  starterTimers.push(id);
  return id;
}
/* Starter voice clips (v4.11.4 voice fix): the commands are short
 * recorded clips embedded in the app, played through WebAudio at
 * full gain — NOT speechSynthesis. On iPhone, speechSynthesis
 * started seconds after the tap (or from voice recognition, which
 * is not a tap at all) can be silently swallowed, and a cancel()
 * right before speak() can eat the next command; the user heard
 * no voice at all. WebAudio unlocked inside the tap (Starter /
 * Sample / voice-toggle) keeps playing later, routes to the
 * speaker or AirPods like the gun, and is loudness-normalized.
 * speechSynthesis remains only as a fallback if WebAudio or clip
 * decoding is unavailable. Clips: Piper en_US-joe-medium (CC0
 * dataset voice), loudnorm -14 LUFS, ~16KB total. */
var STARTER_VOICE_CLIPS = {
  'Get ready': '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qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxFoDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq',
  'On your marks': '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qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq',
  'Set': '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EBSdiW0djukcx1feM3v6xYwle/W802txIMhkQCgQBRhg//tUxCqACXiXNbTGACorl+ZzMYAAAACCF4AmIYIwMNSZWvRH04nAfRJrwpyghwOghCl83ZwBwRECLIYK2sEpi76YqHkYi6ZdJEYuiIpqi2i0X8UYtRerL3/MwgQYG1QeQOaaj0g+WvL80E5FLtvMKCSVRRdxhkoS/jYs9I5kjb/+f9/6SUPdE6a1g1ysxCM533dKXUgQwnJC5JGUkkAAmZIQAAABHgjZfAWY34pwJcTFXJxtMs6hxFuJqNMbkcUq//tUxBSADqzBS7j2AAFIlylXGJACwfPkrJmfrzZkS2ER2P4/LS4sUvlscC7UIYzozKbz5YZFAXHQMiobKDwRyEeuikUE8cYwf5ksno0oal6pIEokHh8xwrQFqksqYnnO7QH4AAAA6Fb7csqHCdiI5ZmA7dOQAhMHsWtohNIhGxAQkqbAWTEBBnIcJASCY8wJRWKnmYwWo0cFZgoqKkQ3TT0ScvL9d9ZHxYuLp1JOQK0drtqqAQAALdVV4woozHqA//tUxAYDx9RbHNwxgAAAADSAAAAEgLaqpMBASxmPVVb1UoGAjoiBp8GjxUFSoKqDsseKgqVBX/1P4Kzsse5LqfyX+CvLHuCtTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tUxDwDwAABpAAAACAAADSAAAAEVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tUxJGDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tUxKoDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
  'Recording': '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',
  'Analyzing': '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',
  'Done': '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'
};
/* Starter gun (v4.11.7): embedded starter-pistol blank — sharp
 * crack, body thump, decaying outdoor echo (1.6s, peak -3dBFS,
 * loudness-normalized), played through WebAudio like the voice
 * clips so it is loud on phone speaker or AirPods. Decoded on
 * tap-unlock; synth crack+echo below is only the fallback. */
var STARTER_GUN_CLIP = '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U4dY2uEcgpqFjlEFMy0qTRUNAepyrkqUnq8OMKBOcSUthZa9Lzd55VVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVAAFjKrOQV4pUhks5rMZXLF3Jh0UsBYNTQohUXJYoTgqa6wqeqyq4iduETVxVZtDkUkV4Faqqxm8MOpKTMuza1YVWMeqmpUmP2PqrG7G+rGUtm9V6pMx6tlVjbRj6pMdJj9V9VjHKArRUQ1MdiDZIjvN81/ivmts35v4AsznYDBpuLHZoGQeiMSS8kVutSNZDWUmWQymTKGBOTLKTMsqGRgzEtSPsayoZfq1Qya1DVrP/9Ws/VljpnUNWszsMmChg//u0RGAP89FVuRMpGvJiqscjYYMWAAABpAAAACAAADSAAAAETkyykf9/VgTkaw1aVDJqRsscjUMFBhkFhbwELmVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
var starterGunBuffer = null, starterGunDecoding = false;
var starterVoiceBuffers = {}, starterVoiceDecoding = {}, starterVoiceSrc = null, starterAudioPrimed = false;
function starterClipBytes(b64){
  var bin = atob(b64), bytes = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function starterDecodeClips(ctx){
  if(!ctx || !ctx.decodeAudioData) return;
  if(!starterGunBuffer && !starterGunDecoding){
    starterGunDecoding = true;
    try{
      var gdone = function(buf){ starterGunBuffer = buf; starterGunDecoding = false; };
      var gfail = function(){ starterGunDecoding = false; };
      var gr = ctx.decodeAudioData(starterClipBytes(STARTER_GUN_CLIP), gdone, gfail);
      if(gr && gr.then) gr.then(gdone, gfail);
    }catch(e){ starterGunDecoding = false; }
  }
  Object.keys(STARTER_VOICE_CLIPS).forEach(function(text){
    if(starterVoiceBuffers[text] || starterVoiceDecoding[text]) return;
    starterVoiceDecoding[text] = true;
    try{
      var done = function(buf){ starterVoiceBuffers[text] = buf; starterVoiceDecoding[text] = false; };
      var fail = function(){ starterVoiceDecoding[text] = false; };
      var r = ctx.decodeAudioData(starterClipBytes(STARTER_VOICE_CLIPS[text]), done, fail);
      if(r && r.then) r.then(done, fail);
    }catch(e){ starterVoiceDecoding[text] = false; }
  });
}
/* Call synchronously inside every starter tap (Starter, Sample,
 * voice toggle ON): iOS only unlocks audio in a user gesture, and
 * the commands themselves fire seconds later / from recognition. */
function starterUnlockAudio(){
  var ctx = starterAudio();
  if(!ctx) return false;
  try{
    if(ctx.state === 'suspended' && ctx.resume) ctx.resume();
    if(!starterAudioPrimed){
      var b = ctx.createBuffer(1, 1, ctx.sampleRate);
      var src = ctx.createBufferSource(); src.buffer = b;
      src.connect(ctx.destination); src.start(0);
      starterAudioPrimed = true;
    }
  }catch(e){}
  starterDecodeClips(ctx);
  return ctx.state !== 'suspended';
}
function starterStopVoiceClip(){
  if(starterVoiceSrc){ try{ starterVoiceSrc.onended = null; starterVoiceSrc.stop(); }catch(e){} starterVoiceSrc = null; }
}
function starterSpeakFallback(text, runId, finish){
  try{
    if(typeof window !== 'undefined' && window.speechSynthesis &&
       typeof SpeechSynthesisUtterance !== 'undefined'){
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = 0.92; u.volume = 1; u.pitch = 1;
      try{
        var voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        for(var i = 0; i < voices.length; i++){
          if(/^en[-_]US/i.test(voices[i].lang || '')){ u.voice = voices[i]; break; }
        }
      }catch(e){}
      u.onend = finish;
      u.onerror = finish;
      /* iOS can leave synthesis paused; resume, and never cancel()
       * right before speak() — that can swallow the command. */
      try{ if(window.speechSynthesis.resume) window.speechSynthesis.resume(); }catch(e){}
      window.speechSynthesis.speak(u);
      starterLater(text === 'Set' ? 1200 : 2000, finish, runId);
      return true;
    }
  }catch(e){}
  starterLater(text === 'Set' ? 450 : 900, finish, runId);
  return false;
}
function starterSpeak(text, runId, done){
  var finished = false;
  function finish(){
    if(finished) return;
    finished = true;
    if(runId === starterRunId && starterRunning && done) done();
  }
  var ctx = starterAudio();
  if(ctx && STARTER_VOICE_CLIPS[text]){
    try{ if(ctx.state === 'suspended' && ctx.resume) ctx.resume(); }catch(e){}
    var play = function(buf){
      if(finished || runId !== starterRunId || !starterRunning) return;
      try{
        starterStopVoiceClip();
        var src = ctx.createBufferSource(); src.buffer = buf;
        var g = ctx.createGain(); g.gain.value = 1;
        src.connect(g); g.connect(ctx.destination);
        starterVoiceSrc = src;
        src.onended = function(){ if(starterVoiceSrc === src) starterVoiceSrc = null; finish(); };
        src.start(0);
        starterLater(Math.round(buf.duration * 1000) + 600, finish, runId);
        return;
      }catch(e){}
      starterSpeakFallback(text, runId, finish);
    };
    if(starterVoiceBuffers[text]){ play(starterVoiceBuffers[text]); return true; }
    if(ctx.decodeAudioData){
      try{
        var r = ctx.decodeAudioData(starterClipBytes(STARTER_VOICE_CLIPS[text]),
          function(buf){ starterVoiceBuffers[text] = buf; play(buf); },
          function(){ starterSpeakFallback(text, runId, finish); });
        if(r && r.then) r.then(function(buf){ starterVoiceBuffers[text] = buf; play(buf); },
          function(){ starterSpeakFallback(text, runId, finish); });
        return true;
      }catch(e){}
    }
  }
  return starterSpeakFallback(text, runId, finish);
}
/* Voice cues (v4.11.9): "Recording" when recording really starts,
 * "Analyzing" when the frame-by-frame scan begins, "Done" when
 * results/verdict show. Same embedded recorded clips + WebAudio
 * route as the starter commands (iOS text-to-speech can be
 * silently swallowed). Same cue deduped for 2.5s so Solo + starter
 * paths, or verdict + scan-done, never say it twice. */
var voiceCueLast = {};
function voiceCue(text){
  if(!STARTER_VOICE_CLIPS[text]) return false;
  var now = Date.now();
  if(voiceCueLast[text] && now - voiceCueLast[text] < 2500) return false;
  voiceCueLast[text] = now;
  starterUnlockAudio();
  var ctx = starterAudio();
  var fallback = function(){
    try{
      if(typeof window !== 'undefined' && window.speechSynthesis &&
         typeof SpeechSynthesisUtterance !== 'undefined'){
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US'; u.rate = 0.92; u.volume = 1;
        if(window.speechSynthesis.resume) window.speechSynthesis.resume();
        window.speechSynthesis.speak(u);
      }
    }catch(e){}
  };
  if(!ctx){ fallback(); return true; }
  var play = function(buf){
    try{
      var src = ctx.createBufferSource(); src.buffer = buf;
      var g = ctx.createGain(); g.gain.value = 1;
      src.connect(g); g.connect(ctx.destination);
      src.start(0);
    }catch(e){ fallback(); }
  };
  if(starterVoiceBuffers[text]){ play(starterVoiceBuffers[text]); return true; }
  if(ctx.decodeAudioData){
    try{
      var r = ctx.decodeAudioData(starterClipBytes(STARTER_VOICE_CLIPS[text]),
        function(buf){ starterVoiceBuffers[text] = buf; play(buf); }, fallback);
      if(r && r.then) r.then(function(buf){ starterVoiceBuffers[text] = buf; play(buf); }, fallback);
      return true;
    }catch(e){}
  }
  fallback(); return true;
}
if(typeof window !== 'undefined') window.TrackVoiceCue = voiceCue;
function starterAudio(){
  try{
    var AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if(!AC) return null;
    if(!starterCtx) starterCtx = new AC();
    if(starterCtx.resume) starterCtx.resume();
    return starterCtx;
  }catch(e){ return null; }
}
function starterGun(){
  try{
    var ctx = starterAudio();
    if(!ctx) return false;
    var t = ctx.currentTime;
    if(starterGunBuffer){
      var gsrc = ctx.createBufferSource(); gsrc.buffer = starterGunBuffer;
      var gg = ctx.createGain(); gg.gain.setValueAtTime(1, t);
      gsrc.connect(gg); gg.connect(ctx.destination); gsrc.start(t);
      return true;
    }
    starterDecodeClips(ctx); /* decode for next rep; synth echo below this time */
    var dur = 1.4, buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    var data = buf.getChannelData(0);
    for(var i = 0; i < data.length; i++){
      var decay = Math.exp(-i / (ctx.sampleRate * 0.035)) + 0.35 * Math.exp(-i / (ctx.sampleRate * 0.14));
      data[i] = (Math.random() * 2 - 1) * decay;
    }
    var src = ctx.createBufferSource(); src.buffer = buf;
    var g = ctx.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(g); g.connect(ctx.destination);
    try{ /* outdoor echo reflections, darker + quieter each bounce */
      var echoIn = ctx.createGain(); g.connect(echoIn);
      [[0.085,0.20,4200],[0.17,0.15,3000],[0.29,0.11,2200],[0.46,0.075,1600],[0.70,0.045,1100]].forEach(function(e){
        var d = ctx.createDelay(1); d.delayTime.value = e[0];
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = e[2];
        var eg = ctx.createGain(); eg.gain.value = e[1];
        echoIn.connect(d); d.connect(f); f.connect(eg); eg.connect(ctx.destination);
      });
    }catch(e2){}
    src.start(t);
    var osc = ctx.createOscillator(), og = ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    og.gain.setValueAtTime(0.7, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(og); og.connect(ctx.destination); osc.start(t); osc.stop(t + 0.22);
    return true;
  }catch(e){ return false; }
}
function starterDone(text){
  starterRunning = false;
  var go = $('starterGoBtn'); if(go) go.disabled = false;
  var sample = $('starterSampleBtn'); if(sample) sample.disabled = false;
  ['starterRecordVoiceBtn','starterStartVoiceBtn'].forEach(function(id){ var v = $(id); if(v) v.disabled = false; });
  var stop = $('starterStopBtn'); if(stop) stop.hidden = !starterListening;
  if(text) starterStatus(text);
  /* The toggles stay as set: listening comes back for the next rep.
   * It was paused during the starter so it never hears its own commands. */
  if(starterAnyVoiceOn() && !starterListening){
    if(armStarterVoiceListening(true)){
      if(text) starterStatus(text + ' Listening — ' + starterEnabledWordsText() + '.');
    }
  }
  starterVoiceBtnState();
}
/* ---------- Voice commands: "record" and "start", separate ----------
 * Two independent toggles (v4.11.6): Record command ON = saying
 * "record" starts recording ONLY (solo camera, or both cameras).
 * Start command ON = saying "start" runs the starter commands
 * (recording first if needed, then marks/set/gun). A word whose
 * toggle is OFF is ignored. One recognizer listens for both.
 * Uses the browser's speech recognition on the system default mic —
 * with AirPods connected that is normally the AirPods mic, but the
 * web API cannot pick a mic itself. Some browsers (notably iPhone
 * Safari) offer no speech recognition at all, and some send the
 * audio to their own service to transcribe it; both are said plainly
 * in the UI. The tap Starter button always stays as the fallback. */
function starterHeardCommand(transcript, recordOn, startOn){
  /* First enabled command word in the transcript wins; a word whose
   * toggle is OFF never triggers. "recording"/"started" do not count. */
  if(recordOn === undefined) recordOn = starterRecordVoiceOn;
  if(startOn === undefined) startOn = starterStartVoiceOn;
  var words = String(transcript || '').toLowerCase().match(/\b(record|start)\b/g) || [];
  for(var i = 0; i < words.length; i++){
    if(words[i] === 'record' && recordOn) return 'record';
    if(words[i] === 'start' && startOn) return 'start';
  }
  return null;
}
function starterVoiceCtor(){
  if(typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}
var starterRec = null, starterListening = false, starterRecRestarts = 0;
/* Toggle intent, separate from whether the recognizer is live right
 * now: ON stays ON across reps (listening pauses while the starter
 * runs, then re-arms in starterDone) until the user turns it OFF,
 * the mic is blocked, or the browser cannot do voice recognition —
 * then it flips back OFF plainly instead of pretending to listen. */
var starterRecordVoiceOn = false, starterStartVoiceOn = false;
function starterAnyVoiceOn(){ return starterRecordVoiceOn || starterStartVoiceOn; }
function starterEnabledWordsText(){
  var parts = [];
  if(starterRecordVoiceOn) parts.push('say “record” to film only');
  if(starterStartVoiceOn) parts.push('say “start” for starter commands');
  return parts.join(' · ') || 'no voice command is ON';
}
function starterVoiceBtnState(){
  [['starterRecordVoiceBtn','starterRecordVoiceLabel',starterRecordVoiceOn,'Record command','record'],
   ['starterStartVoiceBtn','starterStartVoiceLabel',starterStartVoiceOn,'Start command','start']].forEach(function(row){
    var btn = $(row[0]); if(!btn) return;
    btn.setAttribute('aria-checked', row[2] ? 'true' : 'false');
    if(btn.classList) btn.classList.toggle('is-on', row[2]);
    var text = !row[2] ? '🎙 ' + row[3] + ': OFF'
      : starterListening ? '🎙 ' + row[3] + ': ON — listening, say “' + row[4] + '”'
      : starterRunning ? '🎙 ' + row[3] + ': ON — paused while starter runs'
      : '🎙 ' + row[3] + ': ON';
    var label = $(row[1]);
    if(label) label.textContent = text; else btn.textContent = text;
  });
  var stop = $('starterStopBtn');
  if(stop && starterListening) stop.hidden = false;
}
function stopStarterVoiceListening(){
  starterListening = false;
  if(starterRec){
    var rec = starterRec; starterRec = null;
    try{ rec.onresult = rec.onerror = rec.onend = null; rec.stop(); }catch(e){}
  }
  starterVoiceBtnState();
}
function disarmStarterVoice(){
  starterRecordVoiceOn = false;
  starterStartVoiceOn = false;
  stopStarterVoiceListening();
}
function armStarterVoiceListening(quiet){
  if(starterRunning || starterListening) return starterListening;
  var SR = starterVoiceCtor();
  if(!SR){
    disarmStarterVoice();
    starterStatus('Voice commands turned OFF — voice recognition is not available in this browser. Tap Starter instead. The voice and gun still play on your phone speaker (or AirPods if connected).');
    return false;
  }
  var rec;
  try{ rec = new SR(); }catch(e){
    disarmStarterVoice();
    starterStatus('Voice commands turned OFF — voice recognition could not open. Tap Starter instead.');
    return false;
  }
  rec.lang = 'en-US';
  rec.interimResults = true;
  rec.continuous = true;
  try{ rec.maxAlternatives = 3; }catch(e){}
  starterRec = rec;
  starterListening = true;
  starterRecRestarts = 0;
  rec.onresult = function(ev){
    if(!starterListening || starterRec !== rec) return;
    var results = (ev && ev.results) || [];
    for(var i = (ev && ev.resultIndex) || 0; i < results.length; i++){
      var alts = results[i] || [];
      for(var j = 0; j < alts.length; j++){
        var cmd = alts[j] && starterHeardCommand(alts[j].transcript);
        if(cmd){
          stopStarterVoiceListening(); /* toggles stay ON for next rep */
          if(cmd === 'record'){
            starterStatus('Heard “record” — recording only, no starter commands.');
            runRecordOnly();
          } else {
            starterStatus('Heard “start” — starter commands.');
            runStarter(false);
          }
          return;
        }
      }
    }
  };
  rec.onerror = function(ev){
    var err = ev && ev.error;
    if(err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture'){
      disarmStarterVoice();
      starterStatus('Voice commands turned OFF — mic was blocked or not found. Allow your phone mic (no AirPods needed) or tap Starter instead.');
    }
    /* no-speech / aborted: onend restarts while still ON. */
  };
  rec.onend = function(){
    if(!starterListening || starterRec !== rec) return;
    if(++starterRecRestarts > 20){
      disarmStarterVoice();
      starterStatus('Voice commands turned OFF — listening stopped. Turn a toggle ON to listen again, or tap Starter.');
      return;
    }
    setTimeout(function(){
      if(starterListening && starterRec === rec){ try{ rec.start(); }catch(e){} }
    }, 250);
  };
  try{ rec.start(); }catch(e){
    disarmStarterVoice();
    starterStatus('Voice commands turned OFF — voice recognition could not open. Tap Starter instead.');
    return false;
  }
  starterVoiceBtnState();
  if(!quiet) starterStatus('Listening on your phone mic — no AirPods needed (AirPods mic works too if connected). ' + starterEnabledWordsText() + '.');
  return true;
}
function toggleStarterVoice(which){
  var isRecord = which !== 'start';
  var name = isRecord ? 'Record command' : 'Start command';
  if(isRecord ? starterRecordVoiceOn : starterStartVoiceOn){
    if(isRecord) starterRecordVoiceOn = false; else starterStartVoiceOn = false;
    if(!starterAnyVoiceOn()) stopStarterVoiceListening(); else starterVoiceBtnState();
    starterStatus(name + ' OFF.' + (starterAnyVoiceOn() ? ' Listening — ' + starterEnabledWordsText() + '.' : ''));
    return false;
  }
  if(isRecord) starterRecordVoiceOn = true; else starterStartVoiceOn = true;
  starterUnlockAudio(); /* tap unlocks voice+gun for later commands */
  starterVoiceBtnState();
  if(starterRunning){
    starterStatus(name + ' ON — it will listen after this starter finishes.');
    return true;
  }
  if(starterListening){
    starterStatus(name + ' ON. Listening — ' + starterEnabledWordsText() + '.');
    return true;
  }
  return armStarterVoiceListening(false);
}
var starterDualWaitTimer = null;
function stopStarter(reason){
  if(starterDualWaitTimer){ clearInterval(starterDualWaitTimer); starterDualWaitTimer = null; }
  if(starterListening && !starterRunning){
    disarmStarterVoice();
    starterDone(reason || 'Voice commands OFF. No gun.');
    return;
  }
  if(!starterRunning) return;
  starterRunId++;
  starterTimers.forEach(function(id){ clearTimeout(id); });
  starterTimers = [];
  starterStopVoiceClip();
  try{ if(window.speechSynthesis) window.speechSynthesis.cancel(); }catch(e){}
  starterDone(reason || 'Starter stopped. No gun.');
}
function starterSequenceNow(sampleOnly, dualRolling){
  stopStarterVoiceListening(); /* never listen to our own commands; toggle stays as set */
  starterRunning = true;
  var runId = ++starterRunId;
  var go = $('starterGoBtn'); if(go) go.disabled = true;
  var sample = $('starterSampleBtn'); if(sample) sample.disabled = true;
  ['starterRecordVoiceBtn','starterStartVoiceBtn'].forEach(function(id){ var v = $(id); if(v) v.disabled = false; }); /* toggles can turn OFF mid-run */
  starterVoiceBtnState();
  var stop = $('starterStopBtn'); if(stop) stop.hidden = false;
  /* Unlock WebAudio inside the tap, not at gun time: iOS can leave a
   * context created later suspended, which would silence/delay it. */
  var audioReady = starterUnlockAudio();
  /* No speechSynthesis.cancel() here: on iOS a cancel right before
   * speaking can swallow the command. Commands are clips now. */
  if(sampleOnly){
    starterStatus('Sample: voice, then gun.');
    starterSpeak('Set', runId, function(){
      starterLater(350, function(){
        var fired = starterGun();
        starterDone(fired ? 'Sample done — that is the voice and gun.'
          : 'Sample voice done — gun sound is not available in this browser.');
      }, runId);
    });
    return;
  }
  if(window.TrackAI && window.TrackAI.disarmSoloExitAutoStop) window.TrackAI.disarmSoloExitAutoStop();
  var blockBtn = $('blockStartsToggle');
  if(blockBtn && blockBtn.getAttribute('aria-pressed') !== 'true') blockBtn.click();
  var plan = starterPlan();
  starterStatus('Get in your blocks — “On your marks” in 5 seconds.' +
    (audioReady ? '' : ' Gun sound is not available in this browser.'));
  starterSpeak('Get ready', runId, function(){});
  starterLater(plan.readyMs, function(){
    starterStatus('On your marks…');
    starterSpeak('On your marks', runId, function(){
      starterStatus('Settle…');
      starterLater(plan.settleMs, function(){
        starterStatus('Set… hold still.');
        starterSpeak('Set', runId, function(){
          var setEndedAt = starterNow();
          starterLater(plan.holdMs, function(){
            var fired = starterGun();
            var measuredHold = Math.max(0, starterNow() - setEndedAt);
            if(typeof navigator !== 'undefined' && navigator.vibrate){
              try{ navigator.vibrate(120); }catch(e){}
            }
            if(dualRolling === 'solo' && window.TrackAI && window.TrackAI.armSoloExitAutoStop)
              window.TrackAI.armSoloExitAutoStop();
            starterDone((fired ? 'GO! ' : 'GO! Gun sound unavailable. ') +
              'Measured Set hold: ' + (measuredHold / 1000).toFixed(2) +
              's (random 1.50–2.50s). Reaction time was not measured.' +
              (dualRolling === 'dual' ? ' Both cameras are still recording — leave both cameras and it stops + analyzes, or tap Stop video / hold 2 fingers.'
                : dualRolling === 'solo' ? ' Still recording — leave the camera and it stops + analyzes frame by frame, or tap Stop recording.'
                : dualRolling ? ' Both cameras are still recording — leave both cameras and it stops + analyzes, or tap Stop video / hold 2 fingers.' : ''));
          }, runId);
        });
      }, runId);
    });
  }, runId);
}


/* ---------- Two cameras + starter sequence (v4.11.4) ----------
 * Same starter as solo, sequenced with Record both cameras:
 *   1. Connect Camera 2 (Camera 1 hosts).
 *   2. Turn Start command ON and say "start" — or tap Starter.
 *      "Record" is separate: recording only, no starter.
 *      (Tapping Record both cameras first also works.)
 *   3. Both cameras start recording FIRST; the starter waits until
 *      they are really rolling (scheduled sync start included).
 *   4. Then exactly like solo: 5s to get in the blocks ->
 *      "On your marks" -> settle -> "Set" -> random 1.5-2.5s -> gun.
 *   5. Recording keeps rolling after the gun for the rep; Stop
 *      video / 2 fingers ends it, same as a normal two-camera rep.
 * If the cameras cannot record, there is no starter and no gun —
 * never a gun into cameras that are not filming. */
function starterDualGate(state, mode){
  if(mode !== 'dual') return 'solo';
  if(!state || !state.connected) return 'connect-first';
  if(state.role === 'join') return 'camera1-only';
  if(state.role !== 'host') return 'connect-first';
  if(state.recording) return 'rolling';
  return 'record-first';
}
function starterDualState(){
  try{ if(window.TrackDual && window.TrackDual.getState) return window.TrackDual.getState(); }catch(e){}
  return null;
}
function starterCamMode(){
  try{ if(window.TrackCamMode && window.TrackCamMode.getMode) return window.TrackCamMode.getMode(); }catch(e){}
  return 'solo';
}
/* v4.11.6 Solo starter, same sequence as Two cameras: recording
 * starts FIRST (camera turns on if needed), the starter waits until
 * it is really rolling, then marks/set/gun. After the gun the solo
 * auto-stop arms: leave the camera 2s and it stops + analyzes the
 * recorded clip frame by frame with the double-check. If the camera
 * cannot record, there is no starter and no gun. */
function starterSoloState(){
  try{ if(window.TrackAI && window.TrackAI.soloRecordState) return window.TrackAI.soloRecordState(); }catch(e){}
  return null;
}
function runSoloStarter(){
  stopStarterVoiceListening(); /* never listen to our own commands */
  var st = starterSoloState();
  if(st && st.clipMode){
    starterDone('Still analyzing frame by frame — say “record” or “start” again when your results show.');
    return;
  }
  if(st && st.recording){
    try{ window.TrackAI.startSoloForStarter(); }catch(e){} /* arm auto-stop + frame analyze */
    starterSequenceNow(false, 'solo');
    return;
  }
  var started = false;
  try{ started = !!(window.TrackAI && window.TrackAI.startSoloForStarter && window.TrackAI.startSoloForStarter()); }catch(e){}
  starterRunning = true;
  var waitId = ++starterRunId;
  var go = $('starterGoBtn'); if(go) go.disabled = true;
  var sample = $('starterSampleBtn'); if(sample) sample.disabled = true;
  starterVoiceBtnState();
  var stop = $('starterStopBtn'); if(stop) stop.hidden = false;
  starterAudio();
  starterStatus('Starting the camera recording… then 5 seconds to get in your blocks.');
  var waitedMs = 0;
  starterDualWaitTimer = setInterval(function(){
    if(waitId !== starterRunId || !starterRunning){
      clearInterval(starterDualWaitTimer); starterDualWaitTimer = null; return;
    }
    waitedMs += 200;
    try{ window.TrackAI.startSoloForStarter(); }catch(e){}
    var s2 = starterSoloState();
    if(s2 && (s2.recording || (s2.running && !s2.clipMode && waitedMs >= 1500))){
      /* recording = clip really rolling; running without a recorder
       * (unsupported browser) still gets the starter + live analysis. */
      clearInterval(starterDualWaitTimer); starterDualWaitTimer = null;
      starterRunning = false;
      starterSequenceNow(false, 'solo');
      return;
    }
    if(waitedMs >= 10000){
      clearInterval(starterDualWaitTimer); starterDualWaitTimer = null;
      starterDone('The camera did not start recording — no starter, no gun. Check the camera is allowed, then say “record” or “start” again.');
    }
  }, 200);
}
/* "record": filming ONLY, no starter commands. Solo or both cameras.
 * Listening re-arms after, so "start" can still be said next (if its
 * toggle is ON) and the starter runs on the rolling recording. */
function runRecordOnly(){
  if(starterRunning) return;
  var gate = starterDualGate(starterDualState(), starterCamMode());
  var done = function(text){
    starterStatus(text);
    if(starterAnyVoiceOn() && !starterListening) armStarterVoiceListening(true);
    starterVoiceBtnState();
  };
  if(gate === 'solo'){
    var st = starterSoloState();
    if(st && st.clipMode){ done('Still analyzing frame by frame — say “record” again when your results show.'); return; }
    if(st && st.recording){ done('Already recording. ' + (starterStartVoiceOn ? 'Say “start” for starter commands. Auto-stop waits for the gun.' : 'Run out of the camera to stop + analyze, or tap Stop recording.')); return; }
    var started = false;
    try{ started = !!(window.TrackAI && window.TrackAI.startSoloForStarter && window.TrackAI.startSoloForStarter()); }catch(e){}
    /* Record-only: leaving the camera stops + analyzes (no gun to wait for). */
    if(!starterStartVoiceOn){ try{ if(window.TrackAI && window.TrackAI.armSoloExitAutoStop) window.TrackAI.armSoloExitAutoStop(); }catch(e){} }
    done(started ? 'Recording — filming only, no starter commands. ' + (starterStartVoiceOn ? 'Say “start” when you want the starter. Auto-stop waits for the gun.' : 'Run out of the camera to stop + analyze, or tap Stop recording.')
      : 'Camera is opening — recording starts by itself. ' + (starterStartVoiceOn ? 'Say “start” for the gun; auto-stop waits for it.' : 'Run out of the camera to stop + analyze.'));
    return;
  }
  if(gate === 'connect-first'){ done('Connect Camera 2 first — then say “record” and both cameras film together.'); return; }
  if(gate === 'camera1-only'){ done('Record runs on Camera 1 — turn the Record command ON there and say “record”, so both cameras film together.'); return; }
  if(gate === 'rolling'){ done('Both cameras already recording. ' + (starterStartVoiceOn ? 'Say “start” for starter commands, or leave both cameras to stop + analyze.' : 'Leave both cameras to stop + analyze, or tap Stop video.')); return; }
  var ok = false;
  try{ ok = !!(window.TrackDual && window.TrackDual.recordBoth && window.TrackDual.recordBoth()); }catch(e){}
  done(ok ? 'Both cameras recording — filming only, no starter commands. ' + (starterStartVoiceOn ? 'Say “start” when you want the starter, or leave both cameras to stop + analyze.' : 'Leave both cameras to stop + analyze, or tap Stop video.')
    : 'Both cameras could not start recording. Check both cameras are on, then say “record” again.');
}
function runStarter(sampleOnly){
  starterUnlockAudio(); /* synchronous in the tap / recognition handoff */
  if(starterRunning) return;
  if(sampleOnly){ starterSequenceNow(true, false); return; }
  var gate = starterDualGate(starterDualState(), starterCamMode());
  if(gate === 'solo'){ runSoloStarter(); return; }
  stopStarterVoiceListening(); /* never listen to our own commands */
  if(gate === 'connect-first'){
    starterDone('Connect Camera 2 first — the starter waits so both cameras film the rep. Then turn the Start command ON and say “start”.');
    return;
  }
  if(gate === 'camera1-only'){
    starterDone('Starter runs on Camera 1 — turn the Start command ON there and say “start”, so both cameras record together.');
    return;
  }
  if(gate === 'rolling'){ starterSequenceNow(false, 'dual'); return; }
  /* record-first: start both cameras, wait until really rolling. */
  var started = false;
  try{ started = !!(window.TrackDual && window.TrackDual.recordBoth && window.TrackDual.recordBoth()); }catch(e){}
  if(!started){
    starterDone('Both cameras could not start recording — no starter, no gun. Check both cameras are on, then say “record” or “start” again.');
    return;
  }
  starterRunning = true;
  var waitId = ++starterRunId;
  var go = $('starterGoBtn'); if(go) go.disabled = true;
  var sample = $('starterSampleBtn'); if(sample) sample.disabled = true;
  starterVoiceBtnState();
  var stop = $('starterStopBtn'); if(stop) stop.hidden = false;
  starterAudio(); /* unlock gun audio inside the tap / voice trigger */
  starterStatus('Starting both cameras together… then 5 seconds to get in your blocks.');
  var waitedMs = 0;
  starterDualWaitTimer = setInterval(function(){
    if(waitId !== starterRunId || !starterRunning){
      clearInterval(starterDualWaitTimer); starterDualWaitTimer = null; return;
    }
    waitedMs += 150;
    var st = starterDualState();
    if(st && st.recording){
      clearInterval(starterDualWaitTimer); starterDualWaitTimer = null;
      starterRunning = false; /* sequence-now takes over from here */
      starterSequenceNow(false, 'dual');
      return;
    }
    if((st && !st.recordPending && waitedMs >= 600) || waitedMs >= 6000){
      clearInterval(starterDualWaitTimer); starterDualWaitTimer = null;
      starterDone('Both cameras did not start recording — no starter, no gun. Check Camera 2, then say “record” or “start” again.');
    }
  }, 150);
}

/* ---------- UI ---------- */
var items = []; /* last rendered list, newest first */
var objUrls = {}; /* id -> blob URL, revoked on re-render */
var compareIds = []; /* up to 2 selected ids */
function msg(text){ var el = $('bsMsg'); if(el) el.textContent = text; }
function setStorageLine(){
  var el = $('bsStorageInfo'); if(!el) return;
  storageInfo().then(function(info){
    if(!info.supported || info.quota === null){
      el.textContent = 'Storage: on-device only — this browser cannot say how much room is left. Download the videos you want to keep.';
    } else {
      el.textContent = 'Storage: about ' + fmtSize(info.used || 0) + ' used of about ' + fmtSize(info.quota) + ' on this device. Videos stay on this phone only.';
    }
  });
}
function revokeUrls(){
  Object.keys(objUrls).forEach(function(id){
    try{ URL.revokeObjectURL(objUrls[id]); }catch(e){}
  });
  objUrls = {};
}
function renderList(){
  var ul = $('bsList'); if(!ul) return;
  if(!items.length){
    ul.innerHTML = '<li>No block-start videos saved yet — record a block start above, then tap “Save this video”.</li>';
    return;
  }
  ul.innerHTML = items.map(function(r){
    var meta = shortDate(r.date) + ' · ' + fmtSize(r.size) + (r.topFix ? ' · Top fix: ' + esc(r.topFix) : '') + (typeof r.score === 'number' ? ' · Best frame ' + r.score + '%' : '');
    var checked = compareIds.indexOf(r.id) !== -1 ? ' checked' : '';
    return '<li><div class="bs-item-head"><strong>' + esc(r.label || 'Block start') + '</strong>' +
      '<span><input type="checkbox" data-bs-compare="' + esc(r.id) + '"' + checked + ' aria-label="Compare ' + esc(r.label || 'Block start') + '"> Compare</span></div>' +
      '<p class="bs-item-meta">' + meta + '</p>' +
      '<div class="bs-item-btns">' +
      '<button type="button" class="ghost-control small" data-bs-act="play" data-bs-id="' + esc(r.id) + '">Play</button>' +
      '<button type="button" class="ghost-control small" data-bs-act="frames" data-bs-id="' + esc(r.id) + '">Step frames</button>' +
      '<button type="button" class="ghost-control small" data-bs-act="download" data-bs-id="' + esc(r.id) + '">Download</button>' +
      '<button type="button" class="ghost-control small" data-bs-act="delete" data-bs-id="' + esc(r.id) + '">Delete</button>' +
      '</div></li>';
  }).join('');
}
function renderCompare(){
  var box = $('bsCompare'); if(!box) return;
  if(compareIds.length !== 2){ box.hidden = true; return; }
  var a = items.filter(function(r){ return r.id === compareIds[0]; })[0];
  var b = items.filter(function(r){ return r.id === compareIds[1]; })[0];
  var pair = pickForCompare(a, b);
  if(!pair){ box.hidden = true; return; }
  function setVideo(vid, capId, rec){
    var v = $(vid), cap = $(capId);
    if(!v) return;
    if(!objUrls[rec.id]){
      try{ objUrls[rec.id] = URL.createObjectURL(rec.blob); }catch(e){ objUrls[rec.id] = ''; }
    }
    v.src = objUrls[rec.id] || '';
    if(cap) cap.textContent = (rec.label || 'Block start') + ' — ' + shortDate(rec.date) + (rec.topFix ? ' · Top fix: ' + rec.topFix : '') + (typeof rec.score === 'number' ? ' · Best frame ' + rec.score + '%' : '');
  }
  setVideo('bsBefore', 'bsBeforeCap', pair.before);
  setVideo('bsAfter', 'bsAfterCap', pair.after);
  var note = $('bsCompareNote');
  if(note) note.textContent = 'Before: ' + (pair.before.label || 'Block start') + ' (' + shortDate(pair.before.date) + '). After: ' + (pair.after.label || 'Block start') + ' (' + shortDate(pair.after.date) + '). Watch the set position and the first steps — that is where the improvement shows.';
  box.hidden = false;
}
function refresh(){
  return listRecs().then(function(rows){
    items = rows || [];
    compareIds = compareIds.filter(function(id){ return items.some(function(r){ return r.id === id; }); });
    revokeUrls();
    renderList();
    renderCompare();
    setStorageLine();
  });
}
function currentTopFix(){
  /* The deep report's top fix + best-frame score ride along on the
   * saved video, so before/after shows what changed. */
  try{
    var rep = window.TrackAI && window.TrackAI.getDeepReport ? window.TrackAI.getDeepReport() : null;
    var topFix = (rep && rep.faultList && rep.faultList[0]) ? rep.faultList[0].fault : null;
    var best = null;
    if(rep && rep.best && rep.best.length && typeof rep.best[0].score === 'number') best = rep.best[0].score;
    return { topFix: topFix, score: best };
  }catch(e){ return { topFix: null, score: null }; }
}
function saveRecorded(){
  var blob = null;
  try{ blob = (window.TrackAI && window.TrackAI.getRecordedBlob) ? window.TrackAI.getRecordedBlob() : null; }catch(e){ blob = null; }
  if(!blob){ msg('No recorded video to save — record a block start first, then tap “Save this video”.'); return Promise.resolve(null); }
  var labelEl = $('bsLabel');
  var label = labelEl && labelEl.value ? labelEl.value.trim() : '';
  if(!label) label = 'Block start — ' + shortDate(todayStr());
  var fix = currentTopFix();
  /* v3.68.0: the per-frame data captured at record time rides along
   * on the saved clip, so it can be stepped through later. Clips
   * with nothing recorded carry no frames — never invented. */
  var frames = null;
  try{ frames = (window.TrackAI && window.TrackAI.getFrameData) ? window.TrackAI.getFrameData() : null; }catch(e){ frames = null; }
  var rec = { id: uid(), date: todayStr(), label: label,
    mime: blob.type || 'video/webm', size: blob.size || 0, blob: blob,
    topFix: fix.topFix, score: fix.score };
  if(frames) rec.frames = frames;
  return saveRec(rec).then(function(){
    msg('Saved “' + label + '” on this phone only.');
    if(labelEl) labelEl.value = '';
    return refresh().then(function(){ return rec; });
  }).catch(function(e){
    var name = e && e.name;
    msg(name === 'QuotaExceededError'
      ? 'Could not save — the phone’s storage is full. Download a video to keep it, then delete an old one and try again.'
      : 'Could not save this video (' + (name || 'storage error') + '). Download it instead, from the replay above.');
    return null;
  });
}
function saveFile(file){
  if(!file) return Promise.resolve(null);
  var labelEl = $('bsLabel');
  var label = labelEl && labelEl.value ? labelEl.value.trim() : '';
  if(!label) label = 'Block start — ' + shortDate(todayStr()) + ' (from camera roll)';
  var rec = { id: uid(), date: todayStr(), label: label,
    mime: file.type || 'video/mp4', size: file.size || 0, blob: file,
    topFix: null, score: null };
  return saveRec(rec).then(function(){
    msg('Added “' + label + '” on this phone only.');
    if(labelEl) labelEl.value = '';
    return refresh().then(function(){ return rec; });
  }).catch(function(e){
    msg('Could not add this video (' + ((e && e.name) || 'storage error') + ').');
    return null;
  });
}
function downloadRec(rec){
  var url;
  try{ url = URL.createObjectURL(rec.blob); }catch(e){ return; }
  var a = document.createElement('a');
  a.href = url;
  a.download = (rec.label || 'block-start').replace(/[^a-z0-9-_]+/gi, '-') + '-' + rec.date + '.mp4';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function(){ try{ URL.revokeObjectURL(url); }catch(e){} }, 1000);
  msg('Downloading — from the download, share it to your camera roll to keep it.');
}
function init(){
  var starterGo = $('starterGoBtn');
  if(starterGo && starterGo.addEventListener) starterGo.addEventListener('click', function(){ runStarter(false); });
  var starterSample = $('starterSampleBtn');
  if(starterSample && starterSample.addEventListener) starterSample.addEventListener('click', function(){ runStarter(true); });
  var recVoice = $('starterRecordVoiceBtn');
  if(recVoice && recVoice.addEventListener) recVoice.addEventListener('click', function(){ toggleStarterVoice('record'); });
  var startVoice = $('starterStartVoiceBtn');
  if(startVoice && startVoice.addEventListener) startVoice.addEventListener('click', function(){ toggleStarterVoice('start'); });
  starterVoiceBtnState();
  var starterStop = $('starterStopBtn');
  if(starterStop && starterStop.addEventListener) starterStop.addEventListener('click', function(){ stopStarter(); });
  if(document.addEventListener) document.addEventListener('visibilitychange', function(){
    if(document.hidden && starterRunning){
      stopStarter('Starter stopped because the app was hidden. No late gun.');
    } else if(document.hidden && starterListening){
      disarmStarterVoice();
      starterStatus('Voice commands OFF because the app was hidden.');
    }
  });
  var saveBtn = $('bsSaveBtn');
  if(saveBtn && saveBtn.addEventListener) saveBtn.addEventListener('click', function(){ saveRecorded(); });
  /* v3.68.0: frame-stepping buttons — step the saved clip one
   * stored frame at a time. */
  var prevBtn = $('bsFramePrev');
  if(prevBtn && prevBtn.addEventListener) prevBtn.addEventListener('click', function(){ stepFrame(-1); });
  var nextBtn = $('bsFrameNext');
  if(nextBtn && nextBtn.addEventListener) nextBtn.addEventListener('click', function(){ stepFrame(1); });
  var addFile = $('bsAddFile');
  if(addFile && addFile.addEventListener) addFile.addEventListener('change', function(){
    var f = addFile.files && addFile.files[0];
    addFile.value = '';
    if(f) saveFile(f);
  });
  var ul = $('bsList');
  if(ul && ul.addEventListener) ul.addEventListener('click', function(e0){
    var t = e0.target || {};
    /* Compare checkboxes are handled by the change listener below —
     * a click on one must not toggle twice. */
    if(t.dataset && t.dataset.bsCompare !== undefined) return;
    var btn = t.closest ? t.closest('[data-bs-act]') : null;
    if(!btn) return;
    var act = btn.dataset.bsAct, rid = btn.dataset.bsId;
    var rec = items.filter(function(r){ return r.id === rid; })[0];
    if(!rec) return;
    if(act === 'download'){ downloadRec(rec); return; }
    if(act === 'frames'){ showFrameStep(rec); return; }
    if(act === 'delete'){
      removeRec(rid).then(function(){ compareIds = compareIds.filter(function(x){ return x !== rid; }); msg('Deleted “' + (rec.label || 'Block start') + '”.'); refresh(); });
      return;
    }
    if(act === 'play'){
      /* Play in the compare area's before slot, alone. */
      compareIds = [rid];
      renderCompare();
      var box = $('bsCompare');
      if(box){ box.hidden = false; }
      var v = $('bsBefore');
      if(v){ try{ v.play(); }catch(e){} }
    }
  });
  var ulChange = $('bsList');
  if(ulChange && ulChange.addEventListener) ulChange.addEventListener('change', function(e0){
    var t = e0.target || {};
    if(t.dataset && t.dataset.bsCompare !== undefined){
      var id = t.dataset.bsCompare;
      var at = compareIds.indexOf(id);
      if(t.checked && at === -1){ compareIds.push(id); if(compareIds.length > 2) compareIds.shift(); }
      if(!t.checked && at !== -1) compareIds.splice(at, 1);
      renderList();
      renderCompare();
    }
  });
  refresh();
}

window.TrackBlockStarts = {
  stopStarter: stopStarter, starterRunning: function(){ return starterRunning; },
  save: saveRec, list: listRecs, remove: removeRec, get: getRec,
  pickForCompare: pickForCompare, storageInfo: storageInfo,
  saveRecorded: saveRecorded, saveFile: saveFile, refresh: refresh,
  clearAll: clearAll, /* v3.68.0: one-tap analyzer-data delete */
  showFrameStep: showFrameStep, stepFrame: stepFrame, /* v3.68.0: frame stepping */
  _test: { memSave: memSave, memList: memList, memRemove: memRemove, memGet: memGet,
    fmtSize: fmtSize, shortDate: shortDate, todayStr: todayStr,
    getItems: function(){ return items; }, getCompareIds: function(){ return compareIds; },
    setCompareIds: function(ids){ compareIds = ids || []; },
    /* v3.68.0 */ frameSeekSecs: frameSeekSecs, frameReadout: frameReadout,
    starterPlan: starterPlan, starterDualGate: starterDualGate,
    starterVoiceClips: STARTER_VOICE_CLIPS, starterUnlockAudio: starterUnlockAudio, voiceCue: voiceCue,
    starterVoiceSupported: function(){ return !!starterVoiceCtor(); },
    starterVoiceState: function(){ return { recordOn: starterRecordVoiceOn, startOn: starterStartVoiceOn, listening: starterListening }; },
    starterHeardCommand: starterHeardCommand, toggleStarterVoice: toggleStarterVoice, runRecordOnly: runRecordOnly,
    getFrameStep: function(){ return frameStep; }, setFrameStep: function(s){ frameStep = s || { rec: null, idx: 0 }; } }
};
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
