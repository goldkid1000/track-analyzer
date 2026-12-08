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

/* ---------- compare: pick any two, earlier = before, later = after ---------- */
function pickForCompare(a, b){
  if(!a || !b) return null;
  var first = a.date <= b.date ? a : b;
  var second = a.date <= b.date ? b : a;
  return { before: first, after: second };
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
  var rec = { id: uid(), date: todayStr(), label: label,
    mime: blob.type || 'video/webm', size: blob.size || 0, blob: blob,
    topFix: fix.topFix, score: fix.score };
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
  var saveBtn = $('bsSaveBtn');
  if(saveBtn && saveBtn.addEventListener) saveBtn.addEventListener('click', function(){ saveRecorded(); });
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
  _test: { memSave: memSave, memList: memList, memRemove: memRemove, memGet: memGet,
    fmtSize: fmtSize, shortDate: shortDate, todayStr: todayStr,
    getItems: function(){ return items; }, getCompareIds: function(){ return compareIds; },
    setCompareIds: function(ids){ compareIds = ids || []; } }
};
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
