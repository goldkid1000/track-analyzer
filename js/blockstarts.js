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
 * = speechSynthesis on this device; gun = synthesized WebAudio
 * crack + thump (no audio file, nothing downloads). This does not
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
function starterSpeak(text, runId, done){
  var finished = false;
  function finish(){
    if(finished) return;
    finished = true;
    if(runId === starterRunId && starterRunning && done) done();
  }
  try{
    if(typeof window !== 'undefined' && window.speechSynthesis &&
       typeof SpeechSynthesisUtterance !== 'undefined'){
      var u = new SpeechSynthesisUtterance(text);
      u.rate = 0.92; u.volume = 1;
      u.onend = finish;
      u.onerror = finish;
      window.speechSynthesis.speak(u);
      /* Some browsers never fire onend. The fallback is deliberately
       * longer than these short commands, so the settle/hold clock
       * does not start while the command is still being spoken. */
      starterLater(text === 'Set' ? 900 : 1700, finish, runId);
      return true;
    }
  }catch(e){}
  starterLater(text === 'Set' ? 450 : 900, finish, runId);
  return false;
}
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
    var dur = 0.28, buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    var data = buf.getChannelData(0);
    for(var i = 0; i < data.length; i++){
      var decay = Math.exp(-i / (ctx.sampleRate * 0.035));
      data[i] = (Math.random() * 2 - 1) * decay;
    }
    var src = ctx.createBufferSource(); src.buffer = buf;
    var g = ctx.createGain(); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(g); g.connect(ctx.destination); src.start(t);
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
  var voice = $('starterVoiceBtn'); if(voice) voice.disabled = false;
  var stop = $('starterStopBtn'); if(stop) stop.hidden = !starterListening;
  if(text) starterStatus(text);
  /* Voice activation is a toggle: if it is still ON, listening
   * comes back for the next rep. It was paused during the starter
   * so it never hears its own commands. */
  if(starterVoiceOn && !starterListening){
    if(armStarterVoiceListening(true)){
      if(text) starterStatus(text + ' Voice activation ON — listening for “start”.');
    }
  }
  starterVoiceBtnState();
}
/* ---------- Voice activator: say "start" ----------
 * Uses the browser's speech recognition on the system default mic —
 * with AirPods connected that is normally the AirPods mic, but the
 * web API cannot pick a mic itself. Some browsers (notably iPhone
 * Safari) offer no speech recognition at all, and some send the
 * audio to their own service to transcribe it; both are said plainly
 * in the UI. The tap Starter button always stays as the fallback. */
function starterHeardStart(transcript){
  return /\bstart\b/i.test(String(transcript || ''));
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
var starterVoiceOn = false;
function starterVoiceBtnState(){
  var btn = $('starterVoiceBtn');
  if(btn){
    btn.setAttribute('aria-checked', starterVoiceOn ? 'true' : 'false');
    if(btn.classList) btn.classList.toggle('is-on', starterVoiceOn);
    var label = $('starterVoiceLabel');
    var text = !starterVoiceOn ? '🎙 Voice activation: OFF'
      : starterListening ? '🎙 Voice activation: ON — listening, say “start”'
      : starterRunning ? '🎙 Voice activation: ON — paused while starter runs'
      : '🎙 Voice activation: ON';
    if(label) label.textContent = text; else btn.textContent = text;
  }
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
  starterVoiceOn = false;
  stopStarterVoiceListening();
}
function armStarterVoiceListening(quiet){
  if(starterRunning || starterListening) return starterListening;
  var SR = starterVoiceCtor();
  if(!SR){
    disarmStarterVoice();
    starterStatus('Voice activation turned OFF — voice start is not available in this browser. Tap Starter instead. The voice and gun still play on your phone speaker (or AirPods if connected).');
    return false;
  }
  var rec;
  try{ rec = new SR(); }catch(e){
    disarmStarterVoice();
    starterStatus('Voice activation turned OFF — voice start could not open. Tap Starter instead.');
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
        if(alts[j] && starterHeardStart(alts[j].transcript)){
          stopStarterVoiceListening(); /* toggle stays ON for next rep */
          starterStatus('Heard “start”.');
          runStarter(false);
          return;
        }
      }
    }
  };
  rec.onerror = function(ev){
    var err = ev && ev.error;
    if(err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture'){
      disarmStarterVoice();
      starterStatus('Voice activation turned OFF — mic was blocked or not found. Allow your phone mic (no AirPods needed) or tap Starter instead.');
    }
    /* no-speech / aborted: onend restarts while still ON. */
  };
  rec.onend = function(){
    if(!starterListening || starterRec !== rec) return;
    if(++starterRecRestarts > 20){
      disarmStarterVoice();
      starterStatus('Voice activation turned OFF — listening stopped. Turn it ON to listen again, or tap Starter.');
      return;
    }
    setTimeout(function(){
      if(starterListening && starterRec === rec){ try{ rec.start(); }catch(e){} }
    }, 250);
  };
  try{ rec.start(); }catch(e){
    disarmStarterVoice();
    starterStatus('Voice activation turned OFF — voice start could not open. Tap Starter instead.');
    return false;
  }
  starterVoiceBtnState();
  if(!quiet) starterStatus('Voice activation ON. Listening on your phone mic — no AirPods needed (AirPods mic works too if connected). Say “start” when you are ready — or tap Starter.');
  return true;
}
function toggleStarterVoice(){
  if(starterVoiceOn){
    disarmStarterVoice();
    starterStatus('Voice activation OFF. Tap Starter, or turn voice activation ON and say “start”.');
    return false;
  }
  starterVoiceOn = true;
  starterVoiceBtnState();
  if(starterRunning){
    starterStatus('Voice activation ON — it will listen for “start” after this starter finishes.');
    return true;
  }
  return armStarterVoiceListening(false);
}
function armStarterVoice(){ return toggleStarterVoice(); }
function stopStarter(reason){
  if(starterListening && !starterRunning){
    disarmStarterVoice();
    starterDone(reason || 'Voice activation OFF. No gun.');
    return;
  }
  if(!starterRunning) return;
  starterRunId++;
  starterTimers.forEach(function(id){ clearTimeout(id); });
  starterTimers = [];
  try{ if(window.speechSynthesis) window.speechSynthesis.cancel(); }catch(e){}
  starterDone(reason || 'Starter stopped. No gun.');
}
function runStarter(sampleOnly){
  if(starterRunning) return;
  stopStarterVoiceListening(); /* never listen to our own commands; toggle stays as set */
  starterRunning = true;
  var runId = ++starterRunId;
  var go = $('starterGoBtn'); if(go) go.disabled = true;
  var sample = $('starterSampleBtn'); if(sample) sample.disabled = true;
  var voice = $('starterVoiceBtn'); if(voice) voice.disabled = false; /* toggle can turn OFF mid-run */
  starterVoiceBtnState();
  var stop = $('starterStopBtn'); if(stop) stop.hidden = false;
  /* Unlock WebAudio inside the tap, not at gun time: iOS can leave a
   * context created later suspended, which would silence/delay it. */
  var audioReady = !!starterAudio();
  try{ if(window.speechSynthesis) window.speechSynthesis.cancel(); }catch(e){}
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
            starterDone((fired ? 'GO! ' : 'GO! Gun sound unavailable. ') +
              'Measured Set hold: ' + (measuredHold / 1000).toFixed(2) +
              's (random 1.50–2.50s). Reaction time was not measured.');
          }, runId);
        });
      }, runId);
    });
  }, runId);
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
  var starterVoice = $('starterVoiceBtn');
  if(starterVoice && starterVoice.addEventListener) starterVoice.addEventListener('click', function(){ toggleStarterVoice(); });
  starterVoiceBtnState();
  var starterStop = $('starterStopBtn');
  if(starterStop && starterStop.addEventListener) starterStop.addEventListener('click', function(){ stopStarter(); });
  if(document.addEventListener) document.addEventListener('visibilitychange', function(){
    if(document.hidden && starterRunning){
      stopStarter('Starter stopped because the app was hidden. No late gun.');
    } else if(document.hidden && starterListening){
      disarmStarterVoice();
      starterStatus('Voice activation OFF because the app was hidden.');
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
    starterPlan: starterPlan, starterHeardStart: starterHeardStart,
    starterVoiceSupported: function(){ return !!starterVoiceCtor(); },
    starterVoiceState: function(){ return { on: starterVoiceOn, listening: starterListening }; },
    getFrameStep: function(){ return frameStep; }, setFrameStep: function(s){ frameStep = s || { rec: null, idx: 0 }; } }
};
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
