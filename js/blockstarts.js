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
 * as fallback — iOS swallows delayed synthesis); gun = WebAudio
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
  'Get ready': 'SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//tUxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAaAAAUQAASEhIcHBwcJSUlJS8vLy84ODg4QkJCQktLS1VVVVVeXl5eaGhoaHFxcXF7e3t7hISEjo6OjpeXl5ehoaGhqqqqqrS0tLS9vb29x8fH0NDQ0Nra2trj4+Pj7e3t7fb29vb///8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJARsAAAAAAAAFEA14KjIAAAAAAAAAAAAAAAAAAAA//tUxAAACYwPQbRhgClUl6XDNvAAAAAKpCLbjkBPTAQABBAAH5nn/z8PPz/oY7/0Hn/+Aj/9OH/+v/AADw8PD0gAAAAhsPH/gI/wAPDw8PDAAAABAeHh4ekAAAA8PDx/64bK/GKCZL2j/0Z8gnIlT5Q4ohJUuHw/DCxalDUPJeBni4ApG4xmdoQtqRyeVEFYnTJxspO2x9rVde+s+0BwltbeMfXzT3/YzrmW4Ef////41/5pJqRlA09AAQ7w5AAA//tUxASACpSdUzmHgAFRlq43HrACC1hIAzYWuCVgwbS4zI8xI7iSiJ93LLFwkko9mx0KQuFaaCg7oDASxzMuTLnEZD/zLN6SRs5/d+mn8V/Nu7+Fb/P3i/99+JhMWlwcYAElbQASZHbHHLAKAAAmTga1e8HrV2nC6HbYk9I8IUMnMdXOkLLTrpAnJZwdpAg6PrDpH8HaBgvowjwcYP9OfKh++KcrVNzSmuadh3de3mvz4J3/6gBQcmAAAickkpGJ//tUxAWACviPa7mGABFSme53npAHAAAGwKGNUYhLxwqa8rby+7u4i/8YiliGsLyQJMAUqmSYW6HBitjCUsONRXHNTQlqCWYnnzLCKs2xq3b/0+nd6a0PgqVlEvceeG/v1EYQnLEADEpAA2k2J6Zh8nUWOBtLL6oM5CXirVqKmbQlFYL5JqKSv263SoCKqCtjnpiSdWtNjfebFEzKObsPdTgxOMoyISxdcpGkcKjKrhfh/reNOajKgKoAAlO8CUsM//tUxASCCiytZUw9BdFVFawpl5k6Q+SmTlEwIhuVhXI58wNDQ4PlFEeLgjRYS8H4xUXkvBD2kKQc8jzw0IDUa9V1H/M2PEOWu+1d8e7LUMqEY91QggMTW1AJgKR90gAIpzgR5NEZDYUW8CSWk067HaOFJtSac2JsW3r8zCYK1Xrp45p0wVymlTLTUPV2liP5kiXsfsNXm88PahpbxRTTEWHouceb6Hj+zw05L8ufN/WZeKUAaQAEU6AM3OLWJJmL//tUxAaACvzLW0w8ydk+lOk1lg04iY7VI25EmKY4UUpWJvZFtXJ1REoMZlfqhaPZ8zoBVRdzRmKDHKyGfE8JMiEPGNL5lfyDfq9xr1RNEw1tqZVUbTO+b2+/zPNxNFSyABAQAAAS4AG6oUD8ZjLivAHaRrYq0+mDodj8xTErj0Vg1JTWGBkoFapIOvobkcF/XhKPAMghudCiVOHwEXc9SFsc2WXMzMo9pCDzAEX6wdUALAAAAsAG5CINMPgkJxgh//tUxAgAC1TNO028a4FWlme1p6D4IAqYMBbL6PK/0QQhFsadZoSfJ6Ps/i6jvNA00SjhZTFfTIln3BXajTSHqF0rtghiJqZgWfDcbpQjEqe5fqMuSqJn2Q6X+2F4LSpCABtAAAAk4AZUh8cJSECEOJNCZO6STUbQ2oc0PupZY7cO1XopUJhC0YyGilc1fyTNTFDhGMC0ILDp4MtXn7W+NELoTDSBzrSPMt3anf2oy6AaTjgi+5UAaWMAEAqcAYpb//tUxAUACZDNP6ywSckjmWkg8xY2DZ0DKGjwSRC0HlggpnEldYGgdngiFvSTVPyPw6MnKuRd7X8nY6JnAxzMncWTd0PSq5UnIQi9hAleshF9G0hGdyPdoC+QBY6QF41FxiJnZPU6PBmVHYHCOuJJl0QNKlygQH9ny0Wi6LJkdfq1kp+chlgphMx9su6v5OR7XLOLBxA+CPhFDJ9mx00evQoCVAACUoAOoMJgLkStKCF+FyQwwdx5F9KyqYik9Ek6//tUxA+ACTTNQ0wYT1kkGeeNgw4QCtFakMP0j4ydv6v5mHpeaEW2illrpoQVFOUspnGVnCqG7X/UjMWCxO4Y2AEVwBUGTJPhDSqFN1x4CaY/cCRSKRCNv8wJkUo7DJBIXaANS4UabeOFt0WYXJsT9DGlVoQUvYrXz2rf8Vf9WP/45Yuhqeh4TV0EAHABnZgQZ3QBg0wQUMGBd5MF7lZbrwNmbO7kfemJAtY8cNtwTIqFKSq1MJpJRWZ8btOcI06r//tUxBuACTxvOHWkgAIlF6SDO5AAxn0gUVKMuYIjRgQmKUdU8HsgLGGS1mGAdGcDLGvMAjNNGl6VGGINlA/mERUAQrggkgsJRMLpgMCxgWEZgUBQIAhIYSLcY8ARLJStoafCxIJiCRqmTKY80hG1kTkpyxKUs0mobjMWf+AZ1iT5xXm5DT08ZgRg1uth193CctnTHpZTxSIx6X1J3HCQUM9a+Q/B2OPPvzF/UneeuleLqiAiWzU977LbbZAAAAAG//tUxAcACzyZWbmHgBFTDaq3M4ACnpzkJRaqyWlDRy7DYWfU8PpgN4mo+kCy4i1woaK/ZPDDZwVJKhCoEWQ5126VWNvHOmYkFq2w2+90pLre5Zp6xLRswtwN4jYxiOvF2AAAImQa6N2ySBsAAAABQI5aSVAhMcJSxWRLR11gpM/aaK5m0iCfb8jKpS0uki/WuN6y6jw+y48H1JFMXK3a9DG5bB3f1Na7/y/CsRl7RK0uJm9OsCUAEAASTbSODbWi//tUxAUACrC7ZbmIABkumWsnsLAHgAAABu4AO8aqUOj02kxKewXo4LUpdLuOE/AWlRwIhto2klJGh5Y5pNk5MDiDJOVHMm/xYCu1NaSJwrLzZBFlugYEQNUUW/+X1FdSMAAB1toDJsJdpEUVqchAtCy4AgKlhT5FRLQQsCogTF5csZoVDO2N/eaGRwruGLfTP///ZUpxUTcU9Cieq6nw0+aIsv99/N174Y+k0iqgBFAuJyJwAK8lx4nsYJOCCtQ3//tUxAmACTCTa6eksrEzFK22npAH2VUqppaD9NFbRigOOQpjgiQyeqXU/mpBMkEArIPFGoCEIqo30XdnW7Oxijx4ScHjRnRISQPB1gBIkGExqQAIs6z7U6JUgPNxG4WZnq927X0SilWBSEwHV1+Ikmz7d3tNMoxl718lyVtX753/f/9bH5CXytVrISzKerrAAlV7yaUEa4lqiCSSYBujb/+223AAAAEEpgcwwh3ghfYllWYk/am7XoyoZYfZgrV0//tUxBOADiC7dbmXgBFejWx3MvABazQaELaga6ucAwFEXkPKGtxgKBPQlW6VBLFOKWdyxvBYFS4w44XRJmCeDDPGZSqllmjY9qrpKOlfIqk64K2l//Sl9/SEK9xj1BoAABOABuQjWRKVAAAABQ4YNf9PFKcvKRMTIOldUjRswh+Wvtu1pn6GlxCGGgc4sOHKAWBnT4ErLBUxf25aLwyNrHDf6jfpx3/tUwqZ5ZvD35CgmF/6w/xVwG4EKbARJQk0//tUxASACSSlaTz1gDEsmiz1hJTzP43RIgTq5JyoT2ONQF+QmMvoZSYkJ6SR0fjpJPvY9u2OW2sutZqcZMxER83TE3PYhNXTtzZiYew+sfXM9+KiJ1ABSIAAScwAWSmkx6A18tkHv3QUCoGQaDVinFiKkhCFElIuOIGsKRMhzCY92JHB85+9qu5ymtZCWEBjHV1YwmrucacHX091RnUQWdXAGQCEU6AOKQThaSOhW2GWfqApsSgyBkHRlkyhODQF//tUxA+BCWShY0wkadkoE+sph4k4CMUkc2HCoLFBQeTR7JNN5pqXkBGKH/z+6JDd825InERCw4sJFC13/XyiSgVAMAQZwBJHTF1IyDvRlc0s144JmRq02KXLxVyrokCOETTiJfoYjDFP9TMDnZhgx7K1Ts0SvYFf/aYFPfWlLK6GcUCMsHUTewMEzipAKWwgNz4EIlYzDnNx2ojRFsTh3lwMsiTGOU5kNlao4LuKvUqTxFs0pSSbEAMknIIah866//tUxBoACSShZYegUXEtlOjpliEq38KysYdkpblsw7SOMpUCz0RPzR4NAD0AASnABJQIcewgkWhq/St0uaPPh8jUnQrLg/B2VGDIqxfE6VVyEdD14aIsAomFnVbKO7/b2Zx0Sq5pF0kdlWsfF0HI4sgFQC7hWgCsAAZcAALuAzUdVaJKgaEHRZEJp45DUmjNqHo9q9DJKiawniqbd0jQH9t11vd+90+jwqZiVxXGPmD//jWMfFa2xjWvanr7brif//tUxCUACZSjO1WngAocl2QDO4AAF3IpnvWhoKFxmXmZgCcoRKJgCKYkC69DAEHxIBQghkWkbzAUOC67LA4AHPE8ukTjhaE8ea5aqNRYyGKZzwMGLvP2gwghL9M/A0VXJPoHRd+43xwB4cN3oBguHlzOW8qAR4YKhWFyAsVVnGjt+HkjGrF4GmSaGd3aX8Mf+njG5Bn8bocagSU7TMZuYFS/1klebklkuwAAAAS/blDD8Ps4qZCKTefLMDIE2QFA//tUxBCADVS9YbmHgBlYEqjDNYAArPpIZCOA21eEW+YE4ZCnISSAOuZOWL8H+N6srjFpE0mWJjT89XBxmfy2hUURgoao0+ytra/9m3XzEpne841+5NkR5E+GuseM/ICIuXuMpUPIsMrUM4jd2Wp0tNcC/V1DVXeuPS0ly9KAQrCcWIpkAsLcuCQaeMTzUEJDQGlQ06VSi1zUDybtm5Z/9a3hzuO71uxu3nNSrHKlBoKKvOvtZSBG/rJKhGrJY9WA//tUxAWACtytbbj3gBFaFuy3HsADAAAJUEbiMO6Gj6GXeN4atGICns20LtGH5RPHhg4yXkNFzYrRtx2ViQphyvPpo/vzzZ/iRT637SW1rfeQ1mPSPJG186/znX9mSNovIABJW2IgBgWSJ2QAAAAZWhFCkFmiufOONP6PxmknwwwEE+cmBbfsQQaNRw0BQ7Wj4vgaPysJS9peBI+ho0mhpz0C7ptXfivS0B93PLbMTnzJMpanTOJhKkP//4AEFOQA//tUxAQACpSpVTmHgAlNla73HrACAHIjYW8CwAlA1mX+ud/Yetfcj1nVaBDQ1CpWUfYrWAkgL8ghG0Kc4cFVLBPxM3A9yWP3On7TH+8u///bX+38fX9IMX6tXX//8OOACeFn7f/7Rtp22ybQDAAAVdGYMxjWY1BaIUSazC6Ot9HOFZaCW4eRa+kyw3D6aErbR8dhoTkiLaa/QgCqKYIB8O5b8x1fn1Lv2O2/6Q7EkAGsQtZ/lwAlaZdyAApzgCZQ//tUxAWACZSlUf2DAAEmlSi08w6IZEM1SyxzGH00MRSHWzv5AL9w5jLyaw382WNJkT+giTpApA8HIm2yFQz//7/70qJvLzN1vppNT96M6Afgg5fFANi7bemtAABBwARAQ0BoH8MM60wjDeUS4cOj364aosBk1nGNwWMfyPV4KiVSK1CkwUNpYSpA0rZ7H9UBCdAHufzbs2/HFHab+DBl5Wohu7WshJt0ANhAA6lAXRGHSwG+T1cohiOMyYkdJDMD//tUxA+ACXjNUbTzABHSFmm3MZAC5zr7yFE5zP2M0pXqIfMf37cZsY9251QzzrF3Rcrg/d1qve2vX//778vrDdo9EZjUfDYaCMViwNgAAAoEUkaS4v+R8WohJcL/BhAEQIEzP/NtEu2DRjHE/0gTF7MN9JLse//Ao5eAMLdJ9XJ//gFNFNR6aCW1aWly///2KRpaDO0vhEPl2taq1v///0Lnurbd+VVZdKqvK1Wl8YJAwgShIeeqTEFNRTMuMTAw//tUxASDwAABpBwAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxFoDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq',
  'On your marks': 'SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjYzLjE2LjEwMAAAAAAAAAAAAAAA//tUxAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAAiAAAaQAAODhUVFR0dHSQkJCsrKzMzMzo6OkFBQUlJSVBQUFdXV19fX2ZmZm1tbXV1dXx8fIODioqKkpKSmZmZoKCgqKior6+vtra2vr6+xcXFzMzM1NTU29vb4uLi6urq8fHx+Pj4//8AAAAATGF2YzYzLjI0AAAAAAAAAAAAAAAAJAXzAAAAAAAAGkBroGjlAAAAAAAAAAAAAAAAAAAA//tUxAAACJgxRFRhAAFzkyz3MPADECvO9kwGAwGF292eTBwGFkwAAAAAAAAQU5YPn6gQBABh/u4DD/4IAMHwfB8PggCDqfdlAGD4Pg+HwQBAEAQAYPg++5mkgICEZtJ2m21zbAAAACMSFsC6J51HWXo9jLy7T3hyY85+08cUK0XNiq4w1f1AY9pAnm+i4jH7vwWJ9GmrXKEO6UfjrZFc/eMTzM825b6vvqdGMzV8TvN5DAHcjBbagYAinAB11TIG//tUxASACojLVv2UgBlMmirNpg3gEJLXGloKCGMGjqbMFUyoAcmpo6LSHJCLaNRNKaIrImv488RwCkSaM0E9QQnVM1LP622cNQVRpFatrZ3GGV+u1ZJUPk/P1/Xn76DlQEFOALrWguVHCyiSXqA054s0gYUCukypUq1AabEQJtGOjoOheWpXiODAnDUa1j+iZAWDxGvsaUvlU1Yvv5dRyaOrKhg835boSkSrUK7HuUVlVQrVgACABqTgB01KwKxN//tUxAYACtChXVWGAAFXGO7rGLAC97GrGAZhYnKoc8VyPvSqjATX10lKpoPhMEgLC8DEKy+Zp1as/Pw5EkisHUSKCjl5tO0y25lKUpFSc5vX73n7W+7NYGjZ5B7l1x6QAAbGVnI5NXtgAABrNBPMHB+Az0bilnBqmF0yEGWDuNCdks2s6s4yJqRQfpTcm5Emz+jz5sejdJqx3OidZUHwTF0nnhRHBiiTiSdVcv/dPd/wdjUzhtUAGAGCAsAGlDIk//tUxAUACridUV2ngAlUlmkdtI6YHujLon0KAypmcvZJpPEofnH700ELAxNiKWH7FBOpDBXzHEurI0Dy4ki1tWDF3mHTMXPzrH+PDrH99vrx/9+vxfXhYlrUl79vxdINlCgAAHwA2UFBR+jiZ2PByiHH0de6Mtdi9e3QSWWLujkHWpfT01qQNyjrtKsb9gorlThuw2SGjjLv/8OM5dskxlIfJW0FxoZbUmHVwFQIOXYQf0how5ICSACSAaAIBBQA//tUxAUACnTRTU2YVRlaGeipxIqgcvcAwHMOB2RO0rLZhEUwlj7QNi3eIzsmlkxlfl9DE2WsQjVEEZq2jItQhMclLtn8f7hcBJIGB6KqfH8T6KVDIUD+b+ljXjuB2HgCYAAADwAvgGA019hwoaSqJR4KKRjLcqJzZmJUEBS5gkMWHMm5PKLnaONqPlwYZbYgktu1f8J3Z7PfnF2fFqOMBh9ohgku5xgzUGDrVgjMRPKJ/0RZxNUBTAACAaAHaL1m//tUxAUASpyFSU49B5k7kKnht5k7e40NAwweDyYGI5vEcxgJppJIzH0xMKOU7Iq4jGpEW5ExCoONdCLZEol8U/SDi57e8YeiyLHsQH4QnYQhj0qtQYGCf/dv/G0W0v/UgTIDImzI1SrEZISgbesXrvC186Wk01Cey4mULCxYRj5rlOM+ROQQSEKDFbx7yqdJIYhEN94tefpf5/40nNgqEqA6DIBh4iK/wH//XttPaUDHI0ACiVAAvsu+Y3S9YWZn//tUxAiACwTRZbWFgDlll2unMyAA1OX2bGz+H5E70PVrMmPLn3plZLLyWIEPyA+Fhz7Mh9ChcYpNZZs+K6USju3qwvMxFNakbW089rYPPMVFmfUcf/8VT3kth9KBr2AAB+3eAAAF/R50LTr+MJIBLuLi2k4yR/aWl3lLJEsOJL45CYIAAPAc02Dqlw+I1D1R6IEiINUYHyqRUW8nzZFOowVsSx12UXukpL1k+1SCTv9b+ifLbJUAVu2EgkVGpWKR//tUxAUACsCdbbj3gBFYkex3MPABQQAAAB+TyFKkJeQ0gKqYyxmjdnWmYliEqWpArbybIjUm1U8yld4RpIhXo+r5fQENjxo2I2N/u9f+i3jEaj+HrGL5//1aXeD6HWav6SRndMACQkrJttsAAAAAtNT4IkDTjtFDkrIuzKiVfDlRpD9Njm2YRTpM8fTWJidO8n02wou/4Li/Q9gm8yk1/4Kxr9SS/+uNZz4ETXpjcmASUd+j5/XTKgIOBYgDNmxl//tUxAQAClxtUrmsAAFcFS53HvACeO9zZFjKDQ6eEE0zBoNxnD9uI4F8YEV36NoVXgIALsX7WRIK9d5nZkNTuN9cjXHheZ0at2pTxjn+12K8/62FYZvDplgu67Boq//UAEm4gBZYnW7bZLaAAAUChO43j/PcOuO09bT6oFvTgKRXmMjIsXx/h84rO32n8NsSQ/MQb93hAmp/1xX/7x/83xq9cZ3bxcZ3j4s828m9IOQFQNvGv0clAAAABI/8j+2y//tUxASACoy3a7j1gAEuGWxnsIAH2n+AAAClCSLJXBsEJOLLy5c4KJGBg/SYE4Bo8WWE2D8sabXKtcgIx56ZyjRpWfv0Y/atXw9J9Le/v+X9qJ2xzu2e9ugsTKLfrfrDECwFiwoDPi5QQdwhQC7kI11P5KHycOSPpLljtZhAAYPhFFzR2kDhz/1VNQ5DhjDGMmv//ipLgzqXSKGlqP69aZ1rni30ifTc7GjzNgAAHIALgAlSZZiUAYEC+BYoTeTA//tUxAoCCSylU0zgZUkkmWq1lgkjSTaWuxMdHhoZzU2dy0rH8gmwJ0qoCNi4w4tbnAYLFPP///6VemazgVTybMM9Db6rQie7+HTABxNorACurIcgKABVduCUSxX8bUBwESEP0RWTkS5k2OjbtTBw0VuY0MKhTHGAgoNjX/5GAgwkKENZFVWsZ0FIU3qm/lZQELm6agAASAYygHwA7qe50kqgQat0L1tTj8ApXMri9qzAjrLLa43rTqIBK1jYh2iS//tUxBYACTyHQ64YsIknFehpx6EgKWd1VWvOcyvy+wSQUExZnDcKMeFruRA37V9//08UAAkSkAvACVRgwYnBlgWCADQk0Zeznq+VhKSLElOF4ZCkYy2siLc/7fx95Pda1tJtGP2ldV/jB7EKPGQFopIiuYSbg07epsj97XUBGQ22A6AIyOIDSeQIZVnikfbfB73WpDNeEA+jmZtlMSSy+ulAdM7sVbSqK7uRv3/4DhflKU359CDgiKii2O/3pUEJ//tUxCGASWSxS00wS9ElkKnpt4j6IvcKfVUxJ8iCjI8aAlAJAzlxoEhifLX3dgZKIQdNGG6oc1Irat7xsjQVwAcF3NFD7H++UOJj/EoJQACg5Bb+i+mgh4IEdcLVvIhdjB51nQARZQAIAaYDwAZcDJnxKQIJVZmyytwn1dkLEaiISiZCIjh3J5tgkAgAELRlH6ZIkUahUTTBtut1BPcv5mlDZQkiwiHlAbCI2wWYMlTP5cK76WkTKAIiVCByVIxL//tUxCyACWiHSUxtIMEwlmrplh06dw3XTSVvYsUx0FBbBVMHxJRrVj+6n4tEoSVwduvtxlBlc7r0MS8JTK3ZPTPKExaYNhsQQ567n5Jaq3KE/qHKgClRFAugB7EA50xwJBtbBIkaBjAIvghW0NdZUEGrxlBGqVr4YYbPODJejR8HBZhiMtb4dS+5uUe3/d7v3CQWdHhc4mIFOq6FFBoAaCEsCYATSioOaioJNAMAACMIgCDAlyEQYUCuvPWiiij3//tUxDYACTyFVU0wyxEvmWspow2r+eI+4NYhPyACEDZny2sUPiEUvfZDMGpLf7/+IrC5TimAMR/mccWiOQZyQA+khlSgD1UCYot14Vfi6h3oFSKkLvKCIT0Ac3OwJITAhE0+gKGMGjYzvqBMmfuRmDF4zfbr6ivvVcG290X/9mVEAB0B3h4Y5dJAqWyN1uQAQRGAh55zJUYiwMYdyGluMhfVaQTjCBGk+QCIFG19ZoJBiBBBEs+z5X29Y//7fn2g//tUxECACSiFX0wYb1kjke60p5g34WMSG0q0DWHz41vgWQev1cbVAQAwXAB5YEFRhadiZfwCWC1gHEM4IyiQixqNeRoBwnYtG9ASLybnsv72RYZKuSWrbI5bNOslv0nVlgIIoHT6z0g8SjB6L/vt+kuDG7wB6nSqTH33cAcsSuLsNQR2XQARQvJ4nCQ0cHB400+ZRfTvVSCpXMZIiICFGT8kYw4cHGDDoLatnxBjEIjnVWa25kIOGIAqAAAIBBOg//tUxEyCCRyJWOykTZkmGWxphhVjDRYUQeXUn+hmZyHVpmAgNVGPLXi+jlNcq8kMUdh0K9n1J604jCQIc0QQkAmb3/92ECosjhNCIVVFuZN1MzAQCYqiAACVGUi4AKpeYqiUwZQzRDEPK3VicDtxTFZJRQA6F8Rx48Tnvyr1MzyLBIHIqsjXex5if///L3d2PPH+iEPL3dnuNZueukmZ+3s+miIAACAlQqiERdrbf+AAAAAuOAEEhQQCwNuZM/VT//tUxFiACOSjV0wMUpExmOx2sIAGmehImcAaqJrn30BSpyp5RF27TN8gjARYhQou3BgSAx200IiyJ6rr00sgag09CU/uGWL5tcs/8qaXlzOq+taXTNr/5nr87b80MX7Mvr3tXXcfp/wt9dqALFuftWhIhEgESIqiFVdJJdt6AAAE0SEy2gEJlD9GsayicU6GacRLd0HRZUom4SMU8vbkH3jgfJDg8pKqMPg78tpmNjIpeCQP9PyqcpQ4YRjXseOF//tUxGQADxjBZ/mcABH1GO0/MZACDN7/lEu5/17jo4PpV3j+8P/B2H8sW2fNjnas9blGVTXaXH6+c5nUv++7iz4vniQCQA9DNAWIEOMyV0IePxHDhczJbIxunMhJoOQPKgWJSBUwVIb+6vq6i13ONH1///RT01MqqMLD0Pm4Xo9CyyB9cw6VcTTKjwadKQACAAqQAHgBdRPc9OiCybAYmVQA7UONbfBpKKpd1A91iJMYlji0gBK/8U6RyumDEgmE//tUxD6ACWDPZZz0ADEfmao1gZYZif/51cijBT0Z2kO4fcm5Fo3ch0sPIwAAAGbQAFQBmXlUMZs44sKmM1pWKnnIdla8lNkQQpaPARisksR5sUMLrR9LCx8WswWGhUUD6v///rok1kkVRbyYKisUWqfd/4CdQggOQCLAA4THYwnlFXTVomWjufOwfQvcWwXcvQCLdK64wMc7XuxT5lznlF7DEWAioFb+tqLTGV0RVieGARYbwcOGUQEGTucOKQMg//tUxEqACUSLTayxDokilGdpgwoYKiCwKzKljU7PCQtIwarD0DYq5YIWHpgh3WqPog9bIkvve4pJFnIokcdyKCVJBiJTx3/rsUvZSlR6GQ6KMCYeMuWuodPbw8hYAIHQAoEutRqkVkBwlzLPfl1ZluUiTuGUlpFAmOoLQ/Gg/PEFXJUGGfIwzHhexGJVIyp5rKWRnWq1ehSq1Bw7TfaYBJBhpUwsubqWACAEjdFsrrImE9kKInLXRdtfLqCsBGQg//tUxFaACTSnMSwYsQEtEqSlgw4AqRINAiKKz4Bi9PjUI1K6uV0KvUy0WOXgGRU7dvQYmOgKm9iRy6CSHSNmGalG1z+fguss3IzWhcQ0IsGYIiIMHiwT5oUammZZuePLYCrY/U/qhcBrStywTW0wEDWvUiHSOPSZaf0pzq0FbZbbm0YraqgxAtrVGheWkHQ685VpJGjmVLv/b7ZG4NlMXMGj4JKSppYqgJ4ci1a7xYYkZ1XLkT4u9L3aVlWKXmC6//tUxGGDS2jxGqwYcsE8HeMFgw4ZwpilS+RE2K6JsdLphPOTRdSWYlMpHlmVycWtzNJFuXVotrOGqlJVG6SalstlaLm6FHorVSqRfZI1QZCbZtmJdpGJqmHQ0pwd0gAEgAAO+GHUjhxIAUJ2zYsKySMAQw7AoPKJ0AQEYE2Y0af5wab8pvRAZDbgcuXGKAcvm5fA7lyoQgQjAhYDldPylfy0iQuQMCJfhZ7WoYnLrEVam2knkDb6qZY57t0FrPmE//tUxGGADBzxEhWIAAIvnSNXNbAA3QTVyW5Xsqv919m3lcw7p/aa/23+XdZY/jrfN02ONrH71e5isUf4Mu5iQCAAAASEAoFQjIAAAAdwDQAk8RHpCgH40CFKjMbMVg00y5ZiOAJw0Wj7vMQs00SYdKDhkWCpdob0qQ7EygqkUsZoKYL/Kcl4BYBJ3K3IIg4FCxZKhJBpylEfl0unayjkmmncXY7kOMAbyOUjoQLEJNK4EplqSyclK7Hst1M8eySQ//tUxECAEZy7N7mdAAIqm2rzn4AHzd3V7CI1b10MnP83EmmQCUp9DJcjpJshBzkIOdIOLC+cWtcVPxnf/OahEQl9JU3nJ7zh0EUh/OfwzgCSzc++kgQCF+0xASVJRkJbBhqRkOI5uCuJBPOvHDTDFmIntblyVjXGJu84LdlXUli9beAIgWnnnBSiSgtS193gWoxOi1K5+GE90U2XtwbsziKwPIWv5ZxCnH/VqrdJGiSQAE8BUJQ4A0B5AK4Spxmq//tUxAoAiejRY6Yg0REimeww8yGLJh/gkqVxdPD68VD9kWtonpccjEWGFi4DsGQblG0ZZYIhTlY3yvm5XZ7zjw1yc5NJ9vdz9kCoa3LdNvrustqKLAWc1GJiWx4tk/SD1kJolmBjKoeOyiTSjkvIh6mn7KlU2lpiQHioNpFA+FIcYkDlM6IWIp1m6qNiGe3tUfmp/LVY7klP/t+sjbIBT4FyzJgY6UONUqMsQrirc0ccqgBVDIMWdSB6OQc2GotS//tUxBOACLitbaeYbNEvEiy89hia0bWvf3JmIHDFmlhUqaXz6f+QUVyYN0PG5hIGo8srpaFVlVDMkQAVQNlCVcimJNwPkoPgTXpwkUAgEBAZIDTIlkPXPeo1F8+xrTtV+xSnJDAHMN9mEGiyWOzSsWg+KCUGwIC8+1YusXq9PsWGZlZUQzaAKfAhFsN43jiGOSk4D+eqMnKtZo6oZmIUGMSS9VvJWoDh4S1PqjX/gJmFMZAVCKOuLwsC03fvDksE//tUxCAACWjFa+eYbtErmG489g0mGMJWRJP9HH3Df+fiIeGdlVEgATAIxzCyKAgLMV8ZSiv+GIGz0SmiAcvKjBCQy0Zmo+7Kp09yBE4ob8JhqHrs4irfc+c8ySdKi2ux03UOZfxhJ6kHfoQq3111rbRBT4HrkTaUvSMRZLT/P1Oq8lJhnKuE6o1AwMudshjalofStkY/B8XQ7HCiBaCjhKXVOEqmkPdI60U7QezIv8wWNR8kCfI62SRNJEAFUBXn//tUxCoACUzDZ6eYcJEyFKt2noACOzE4JyLOmIpfjtRSkVBYWtx20BCIQVDDEDykFXIYcOeyOoYYNOj7IiHEZYFrPGuzdFD4mb1v45hrY5Zw0b1gIum70ZlzRTRCMkNCMwAAAjLQ4AGsoSl5BBKzhO81KkbZ2oZflm7CE+7FMOBuMROYsTc5S+mrYw3zEzKBFF+Qo4yM5YUNYiBocOoSduNyw3CbRYUZ8wiHjtL0ShkRwxjNVWWVRIaoc1g4kXm6//tUxDQAEVjxSfmHgAEEkyBHhmAAPN8JNCo8BzizWz/b9mSrlB/348Zli3vvvcW+LQq/u4ahIGgB6qrxmJm1UmAsokSS2SJHTSJGWOJEspKnmZn/1VV8kiASM/zPnGJJWCgFZpFEYDUjg0MBqJTvK8seT+s7/v//IkxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxCODwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxHkDwAABpAAAACAAADSAAAAEqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tUxKoDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq',
  'Set': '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EBSdiW0djukcx1feM3v6xYwle/W802txIMhkQCgQBRhg//tUxCqACXiXNbTGACorl+ZzMYAAAACCF4AmIYIwMNSZWvRH04nAfRJrwpyghwOghCl83ZwBwRECLIYK2sEpi76YqHkYi6ZdJEYuiIpqi2i0X8UYtRerL3/MwgQYG1QeQOaaj0g+WvL80E5FLtvMKCSVRRdxhkoS/jYs9I5kjb/+f9/6SUPdE6a1g1ysxCM533dKXUgQwnJC5JGUkkAAmZIQAAABHgjZfAWY34pwJcTFXJxtMs6hxFuJqNMbkcUq//tUxBSADqzBS7j2AAFIlylXGJACwfPkrJmfrzZkS2ER2P4/LS4sUvlscC7UIYzozKbz5YZFAXHQMiobKDwRyEeuikUE8cYwf5ksno0oal6pIEokHh8xwrQFqksqYnnO7QH4AAAA6Fb7csqHCdiI5ZmA7dOQAhMHsWtohNIhGxAQkqbAWTEBBnIcJASCY8wJRWKnmYwWo0cFZgoqKkQ3TT0ScvL9d9ZHxYuLp1JOQK0drtqqAQAALdVV4woozHqA//tUxAYDx9RbHNwxgAAAADSAAAAEgLaqpMBASxmPVVb1UoGAjoiBp8GjxUFSoKqDsseKgqVBX/1P4Kzsse5LqfyX+CvLHuCtTEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tUxDwDwAABpAAAACAAADSAAAAEVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tUxJGDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tUxKoDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
};
var starterVoiceBuffers = {}, starterVoiceDecoding = {}, starterVoiceSrc = null, starterAudioPrimed = false;
function starterClipBytes(b64){
  var bin = atob(b64), bytes = new Uint8Array(bin.length);
  for(var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function starterDecodeClips(ctx){
  if(!ctx || !ctx.decodeAudioData) return;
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
    if(st && st.recording){ done('Already recording. ' + (starterStartVoiceOn ? 'Say “start” for starter commands, or run out of the camera to stop + analyze.' : 'Run out of the camera to stop + analyze, or tap Stop recording.')); return; }
    var started = false;
    try{ started = !!(window.TrackAI && window.TrackAI.startSoloForStarter && window.TrackAI.startSoloForStarter()); }catch(e){}
    /* Record-only: leaving the camera stops + analyzes (no gun to wait for). */
    try{ if(window.TrackAI && window.TrackAI.armSoloExitAutoStop) window.TrackAI.armSoloExitAutoStop(); }catch(e){}
    done(started ? 'Recording — filming only, no starter commands. ' + (starterStartVoiceOn ? 'Say “start” when you want the starter, or run out of the camera to stop + analyze.' : 'Run out of the camera to stop + analyze, or tap Stop recording.')
      : 'Camera is opening — recording starts by itself. Run out of the camera to stop + analyze.');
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
    starterVoiceClips: STARTER_VOICE_CLIPS, starterUnlockAudio: starterUnlockAudio,
    starterVoiceSupported: function(){ return !!starterVoiceCtor(); },
    starterVoiceState: function(){ return { recordOn: starterRecordVoiceOn, startOn: starterStartVoiceOn, listening: starterListening }; },
    starterHeardCommand: starterHeardCommand, toggleStarterVoice: toggleStarterVoice, runRecordOnly: runRecordOnly,
    getFrameStep: function(){ return frameStep; }, setFrameStep: function(s){ frameStep = s || { rec: null, idx: 0 }; } }
};
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
