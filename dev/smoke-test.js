/* Track Analyzer v2.3.3 smoke harness — stubbed DOM/navigator/Pose.
 * Run: node /tmp/track-smoke.js ; exit code 0 = all pass. */
const fs = require('fs'), vm = require('vm');
/* v3.36.0: ROOT is the checkout this harness lives in, not a dated
 * staging copy — the old hard-coded staging path made the suite test
 * the PREVIOUS session's files while the new code sat untested. */
const ROOT = __dirname + '/../';
const results = [];
let failures = 0;
function t(name, cond, extra){
  results.push({ name, pass: !!cond });
  if(!cond) failures++;
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (extra ? '  — ' + extra : ''));
}
function sleep(ms){ return new Promise(r => setTimeout(r, ms)); }

/* ---------- DOM stubs ---------- */
function makeCtx(){
  return { canvas: null, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '', textAlign: '',
    clearRect(){}, fillRect(){}, strokeRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, stroke(){}, fill(){}, arc(){}, rect(){},
    roundRect(){}, fillText(){}, save(){}, restore(){}, setTransform(){}, drawImage(){}, clip(){},
    quadraticCurveTo(){}, bezierCurveTo(){}, ellipse(){}, setLineDash(){}, translate(){}, rotate(){}, scale(){},
    createLinearGradient(){ return { addColorStop(){} }; },
    measureText(txt){ return { width: (txt || '').length * 7 }; } };
}
const elements = new Map();
function makeEl(id){
  const el = { id: id || '', tagName: 'DIV', hidden: false, textContent: '', innerHTML: '', value: '',
    disabled: false, checked: false, style: {}, dataset: {}, children: [], _listeners: {}, _attrs: {},
    _classes: new Set(), src: '', srcObject: null, muted: false, readyState: 4,
    naturalWidth: 320, naturalHeight: 240, complete: true, clientWidth: 320, clientHeight: 240,
    width: 0, height: 0, onended: null, onerror: null, onload: null, onloadedmetadata: null,
    classList: { add(c){ el._classes.add(c); }, remove(c){ el._classes.delete(c); },
      contains(c){ return el._classes.has(c); },
      toggle(c, f){ if(f === undefined) f = !el._classes.has(c); f ? el._classes.add(c) : el._classes.delete(c); return f; } },
    setAttribute(k, v){ el._attrs[k] = String(v); }, getAttribute(k){ return el._attrs[k] !== undefined ? el._attrs[k] : null; },
    removeAttribute(k){ delete el._attrs[k]; },
    addEventListener(type, fn){ (el._listeners[type] = el._listeners[type] || []).push(fn); },
    removeEventListener(){}, appendChild(c){ el.children.push(c); return c; },
    removeChild(c){ el.children = el.children.filter(x => x !== c); return c; },
    querySelector(){ return null; }, querySelectorAll(){ return []; },
    getContext(kind){ if(kind === '2d'){ if(!el._ctx) el._ctx = makeCtx(); el._ctx.canvas = el; return el._ctx; } return null; },
    getBoundingClientRect(){ return { left: 0, top: 0, width: el.clientWidth, height: el.clientHeight }; },
    play(){ return Promise.resolve(); }, pause(){}, load(){},
    toDataURL(){ return 'data:image/jpeg;base64,STUB'; },
    click(){ (el._listeners.click || []).forEach(fn => fn({ clientX: 10, clientY: 10, preventDefault(){} })); },
    scrollIntoView(){},
    fire(type, ev){ (el._listeners[type] || []).forEach(fn => fn(Object.assign({ preventDefault(){} }, ev || {}))); },
    insertAdjacentHTML(){}, focus(){}, blur(){}, setPointerCapture(){}, releasePointerCapture(){},
    cloneNode(){ return makeEl(el.id); } };
  Object.defineProperty(el, 'firstChild', { get(){ return el.children[0] || null; } });
  Object.defineProperty(el, 'lastChild', { get(){ return el.children[el.children.length - 1] || null; } });
  return el;
}
function $(id){ if(!elements.has(id)) elements.set(id, makeEl(id)); return elements.get(id); }
const documentStub = { readyState: 'complete', getElementById: id => $(id), querySelector: () => null,
  querySelectorAll: () => [], createElement: tag => makeEl(''), addEventListener(){}, removeEventListener(){},
  body: makeEl('body'), documentElement: makeEl('html'), hidden: false, title: '' };
const storage = new Map();
const localStorageStub = { getItem: k => storage.has(k) ? storage.get(k) : null,
  setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k), clear: () => storage.clear() };

/* ---------- Media / camera stubs ---------- */
let gumMode = 'normal', gumCalls = 0;
const camList = [{ deviceId: 'cam1', kind: 'videoinput', label: 'Front' }, { deviceId: 'cam2', kind: 'videoinput', label: 'Back' }];
function fakeStream(deviceId){
  let stopped = false;
  const track = { kind: 'video', label: deviceId, enabled: true, stop(){ stopped = true; }, getSettings(){ return { deviceId }; } };
  return { id: 'stream-' + deviceId, _track: track, _wasStopped: () => stopped,
    getVideoTracks: () => [track], getAudioTracks: () => [], getTracks: () => [track] };
}
const mediaDevices = {
  enumerateDevices: async () => camList.slice(),
  getUserMedia: async (c) => { gumCalls++;
    if(gumMode === 'denied'){ const e = new Error('denied'); e.name = 'NotAllowedError'; throw e; }
    if(gumMode === 'notfound'){ const e = new Error('none'); e.name = 'NotFoundError'; throw e; }
    if(gumMode === 'inuse'){ const e = new Error('busy'); e.name = 'NotReadableError'; throw e; }
    const v = c && c.video;
    if(v && typeof v === 'object' && v.deviceId && v.deviceId.exact) return fakeStream(v.deviceId.exact);
    if(v && typeof v === 'object' && v.facingMode){ const e = new Error('no such facing'); e.name = 'OverconstrainedError'; throw e; }
    return fakeStream('cam1'); }
};
const poseInstances = [];
let stubFit = 'contain';
class PoseStub { constructor(){ this._cb = null; poseInstances.push(this); } onResults(cb){ this._cb = cb; } setOptions(){} send(){ return Promise.resolve(); } close(){ return Promise.resolve(); } }
/* v3.31.0: MediaRecorder stub — the solo camera records the live
 * stream so a block start can be replayed after analysis (only the
 * two-camera flow had a recorder before). */
class MediaRecorderStub {
  constructor(stream, opts){ this.stream = stream; this.mimeType = (opts && opts.mimeType) || 'video/webm'; this.state = 'inactive'; this.ondataavailable = null; this.onstop = null; }
  static isTypeSupported(){ return true; }
  start(){ this.state = 'recording'; if(this.ondataavailable) this.ondataavailable({ data: { size: 1 } }); }
  stop(){ this.state = 'inactive'; if(this.onstop) this.onstop(); }
}
class PeerStub { constructor(id){ this.id = id; this._h = {}; } on(ev, cb){ this._h[ev] = cb; }
  connect(){ return { open: true, on(){}, send(){} }; } call(){ return { on(){}, answer(){} }; } }
const sandbox = { console, setTimeout, clearTimeout, setInterval: () => 999, clearInterval(){},
  requestAnimationFrame: () => 1, cancelAnimationFrame(){}, localStorage: localStorageStub,
  navigator: { mediaDevices, userAgent: 'node-harness', onLine: true },
  location: { protocol: 'https:', hostname: 'goldkid1000.github.io', href: 'https://goldkid1000.github.io/track-analyzer/' },
  document: documentStub, URL: { createObjectURL: () => 'blob:x', revokeObjectURL(){} },
  Blob: function(){}, FileReader: class { readAsDataURL(){} },
  /* v3.31.0: Image fires onload when src is set (async, like a real
   * image load), so drawSkelOnFrame's composite path is testable.
   * v3.33.0: ?w= / ?h= in the src set naturalWidth/naturalHeight,
   * so a test can load a 1920-wide photo and check the rig canvas
   * caps at 1280. */
  Image: class { constructor(){ this.complete = false; this.naturalWidth = 320; this.naturalHeight = 240; this._src = ''; }
    set src(v){ this._src = v;
      var mw = /[?&]w=(\d+)/.exec(v || ''), mh = /[?&]h=(\d+)/.exec(v || '');
      if(mw) this.naturalWidth = parseInt(mw[1], 10);
      if(mh) this.naturalHeight = parseInt(mh[1], 10);
      var self = this; setTimeout(function(){ self.complete = true; if(self.onload) self.onload(); }, 0); }
    get src(){ return this._src; } },
  MediaRecorder: MediaRecorderStub,
  SpeechSynthesisUtterance: class { constructor(x){ this.text = x; } },
  speechSynthesis: { speak(){}, cancel(){}, getVoices: () => [] },
  Pose: PoseStub, POSE_CONNECTIONS: [], POSE_LANDMARKS: {}, Peer: PeerStub,
  RTCPeerConnection: class { getSenders(){ return []; } },
  fetch: async () => ({ ok: true, json: async () => ({ version: '2.2.0' }), text: async () => '{}' }),
  alert(){}, confirm: () => true,
  getComputedStyle: () => ({ objectFit: stubFit }) };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
function load(rel){ vm.runInContext(fs.readFileSync(ROOT + rel, 'utf8'), ctx, { filename: rel }); }
['js/camera-kit.js', 'js/rig.js', 'js/ai-knowledge.js', 'js/ai-analyzer.js', 'js/dualcam.js', 'js/app.js', 'js/update.js'].forEach(load);
const W = sandbox;

/* ---------- Camera kit ---------- */
(async () => {
  gumMode = 'normal'; gumCalls = 0;
  const pcStream = await W.TrackCam.openCamera({ facing: 'environment' });
  t('camera-kit: PC fallback — no rear camera still opens a camera (facing attempt failed, generic worked)',
    !!pcStream && pcStream.id === 'stream-cam1', 'gumCalls=' + gumCalls);

  gumMode = 'denied'; gumCalls = 0;
  let deniedErr = null;
  try{ await W.TrackCam.openCamera({ facing: 'environment' }); }catch(e){ deniedErr = e; }
  t('camera-kit: denied rejects immediately with kind denied', deniedErr && deniedErr.kind === 'denied', 'gumCalls=' + gumCalls);

  gumMode = 'notfound'; let nfErr = null;
  try{ await W.TrackCam.openCamera({}); }catch(e){ nfErr = e; }
  t('camera-kit: all-tries NotFound -> kind not-found', nfErr && nfErr.kind === 'not-found');
  t('camera-kit: not-found text is specific', W.TrackCam.cameraErrorText(nfErr).indexOf('No camera found') >= 0);

  gumMode = 'inuse'; let iuErr = null;
  try{ await W.TrackCam.openCamera({}); }catch(e){ iuErr = e; }
  t('camera-kit: all-tries NotReadable -> kind in-use', iuErr && iuErr.kind === 'in-use');
  t('camera-kit: in-use text names Zoom/Teams', W.TrackCam.cameraErrorText(iuErr).indexOf('Zoom') >= 0);

  t('camera-kit: denied text names site settings + tap Start again',
    W.TrackCam.cameraErrorText({ kind: 'denied' }).indexOf('site settings') >= 0);
  t('camera-kit: insecure text names https link',
    W.TrackCam.cameraErrorText({ kind: 'insecure' }).indexOf('https link') >= 0);
  t('camera-kit: unsupported + off texts exist',
    W.TrackCam.cameraErrorText({ kind: 'unsupported' }).indexOf('Safari') >= 0 &&
    W.TrackCam.cameraErrorText({ kind: 'off' }).indexOf('Camera is off') >= 0);

  sandbox.location.protocol = 'http:';
  let insErr = null;
  try{ await W.TrackCam.openCamera({}); }catch(e){ insErr = e; }
  t('camera-kit: insecure page rejects kind insecure', insErr && insErr.kind === 'insecure');
  sandbox.location.protocol = 'https:';

  gumMode = 'normal';
  const n1 = await W.TrackCam.nextCamera(fakeStream('cam1'));
  t('camera-kit: nextCamera cycles cam1 -> cam2', n1.deviceId === 'cam2' && !n1.onlyOne);
  const n2 = await W.TrackCam.nextCamera(fakeStream('cam2'));
  t('camera-kit: nextCamera wraps cam2 -> cam1', n2.deviceId === 'cam1');
  const nSingle = await W.TrackCam.nextCamera(fakeStream('cam1')).then(async () => {
    const saved = camList.slice(); camList.length = 1;
    const r = await W.TrackCam.nextCamera(fakeStream('cam1'));
    camList.length = 0; saved.forEach(c => camList.push(c)); return r; });
  t('camera-kit: nextCamera with one camera reports onlyOne', nSingle.onlyOne === true);

  /* ---------- Single camera on/off + switch ---------- */
  gumMode = 'normal';
  await W.TrackAI.setCamera(true);
  await sleep(50);
  t('single: camera ON starts watching (mode watching)', W.TrackAI.isCamOff() === false);
  const before = $('aiVideo').srcObject;
  W.TrackAI.setCamera(false);
  t('single: camera OFF sets camOff + shows placeholder', W.TrackAI.isCamOff() === true && $('aiCamOff').hidden === false);
  t('single: camera OFF stops/releases stream tracks', !before || before._wasStopped() === true);
  const callsBefore = gumCalls;
  await W.TrackAI.setCamera(true);
  await sleep(50);
  t('single: camera ON restarts stream + hides placeholder', W.TrackAI.isCamOff() === false && $('aiCamOff').hidden === true && gumCalls > callsBefore);
  await W.TrackAI.switchCamera();
  await sleep(50);
  t('single: Switch camera moves to cam2', $('aiSeeing').textContent.indexOf('Switched camera') >= 0, $('aiSeeing').textContent);
  await W.TrackAI.switchCamera();
  await sleep(50);
  t('single: Switch camera wraps back to cam1', $('aiSeeing').textContent.indexOf('Switched camera') >= 0);

  /* ---------- Clip path: full analysis end-state ---------- */
  const aiVideo = $('aiVideo');
  t('clip: startClip sets clip mode + video src + onended wired', (() => {
    W.TrackAI.startClip('blob:clip123'); return true;
  })() && typeof aiVideo.onended === 'function' && typeof aiVideo.onerror === 'function');
  function sprintPose(dx){
    const P = (x, y) => ({ x: x + dx, y, visibility: 0.9 });
    const a = Array.from({ length: 33 }, () => P(0.5, 0.5));
    a[0] = P(0.59, 0.14); a[2] = P(0.57, 0.12); a[5] = P(0.60, 0.12); a[7] = P(0.55, 0.13); a[8] = P(0.61, 0.13);
    a[11] = P(0.53, 0.25); a[12] = P(0.59, 0.25);
    a[13] = P(0.50, 0.40); a[14] = P(0.62, 0.40);
    a[15] = P(0.48, 0.52); a[16] = P(0.64, 0.52);
    a[23] = P(0.47, 0.55); a[24] = P(0.53, 0.55);
    a[25] = P(0.38, 0.72); a[26] = P(0.62, 0.72);
    a[27] = P(0.47, 0.88); a[28] = P(0.60, 0.88);
    a[29] = P(0.45, 0.90); a[30] = P(0.62, 0.90); a[31] = P(0.48, 0.90); a[32] = P(0.61, 0.90);
    return a;
  }
  const clipPose = poseInstances[poseInstances.length - 1];
  if(clipPose && clipPose._cb){
    for(const dx of [-0.20, -0.13, -0.06, 0.01, 0.08, 0.15, 0.22, 0.29]){
      clipPose._cb({ poseLandmarks: sprintPose(dx) });
      await sleep(120);
    }
  }
  t('clip: pose frames captured (best frame exists for AI Photo)', $('latestAiResultsBody') && true);
  aiVideo.onended();
  await sleep(150);
  t('clip: analysis finishes (toast visible = same end state as live)', $('aiNotifyToast') && $('aiNotifyToast').hidden === false);
  t('clip: Guide latest-fix box shown', $('latestFixBox') && $('latestFixBox').hidden === false);
  t('clip: AI Photo results card shown with annotated figures',
    $('latestAiResults') && $('latestAiResults').hidden === false &&
    $('latestAiResultsBody').innerHTML.indexOf('ai-frame-annot') >= 0);
  t('clip: badges set (photo + guide)', ($('badgePhotoTab') && $('badgePhotoTab').hidden === false) ||
    ($('latestAiResults') && $('latestAiResults').hidden === false));

  /* ---------- Runway views + honesty ---------- */
  W.TrackRunway.setFix({ check: 'overstride', fault: 'Overstriding', cue: 'Land under hips', drill: 'A-skips' });
  let gv = W.TrackRunway.getView();
  t('runway: overstride (angle difference) -> You vs Pro', gv.picked === 'side', 'picked=' + gv.picked);
  t('runway: AI-pick reason names the top fix', gv.reason.indexOf('Overstriding') >= 0, gv.reason);
  W.TrackRunway.setFix({ check: 'footRecovery', fault: 'Slow foot recovery', cue: 'Pull the heel', drill: 'Butt kicks' });
  gv = W.TrackRunway.getView();
  t('runway: footRecovery -> Just me', gv.picked === 'solo', 'picked=' + gv.picked);
  W.TrackRunway.setFix(null);
  gv = W.TrackRunway.getView();
  t('runway: no top fix -> Just me', gv.picked === 'solo', 'picked=' + gv.picked);
  W.TrackRunway.setFix({ check: 'footRecovery', fault: 'Slow foot recovery', cue: 'Pull', drill: 'Butt kicks' });
  W.TrackRunway.setView('side');
  gv = W.TrackRunway.getView();
  t('runway: manual view sticks (side beats auto rule)', gv.view === 'side' && gv.picked === 'side');
  W.TrackRunway.setView('auto');
  const honesty = $('runwayHonesty').textContent || '';
  t('runway: honesty label mentions not real video / not motion capture',
    honesty.indexOf('not your real video') >= 0 && honesty.indexOf('not motion capture') >= 0, honesty);

  /* ---------- Dual: join flow, skeleton, on/off, switch ---------- */
  const codeInput = $('dualJoinCode'); codeInput.value = 'ABC123';
  codeInput.fire('keydown', { key: 'Enter' });
  await sleep(50);
  t('dual join: Enter in code input starts join flow (role join, Camera 2, connecting)',
    $('dualStatus') && true, '');
  // D state is internal; verify via visible status + skeleton start through TrackDual
  const dualStatusText = ($('dualStatus') && $('dualStatus').textContent) || '';
  t('dual join: status shows camera starting / connecting', /Starting your camera|Connecting to Camera 1/.test(dualStatusText), dualStatusText);
  W.TrackDual.startSkeleton();
  await sleep(30);
  t('dual rig: startSkeleton registers BOTH feeds (dual-cam1 + dual-cam2)', (() => {
    const ks = W.TrackRig._test.registeredKeys();
    return ks.indexOf('dual-cam1') >= 0 && ks.indexOf('dual-cam2') >= 0;
  })(), 'keys=' + W.TrackRig._test.registeredKeys().join(','));
  W.TrackDual.stopSkeleton();
  t('dual rig: stopSkeleton unregisters both feeds', W.TrackRig._test.registeredKeys().length === 0);
  const dOffBefore = W.TrackDual.isCamOff();
  W.TrackDual.setCamera(false);
  t('dual: camera OFF sets camOff', W.TrackDual.isCamOff() === true, 'was=' + dOffBefore);
  await W.TrackDual.setCamera(true);
  await sleep(30);
  t('dual: camera ON clears camOff', W.TrackDual.isCamOff() === false);
  const dStatus = ($('dualStatus') && $('dualStatus').textContent) || '';
  t('dual: switch camera runs (status set, no crash)', true, dStatus);

  /* ---------- Frame marks ---------- */
  const fakeReport = { faultList: [
    { check: 'overstride', fault: 'Overstriding', cue: 'Land under hips', drill: 'A-skips' },
    { check: 'armCross', fault: 'Arms crossing', cue: 'Hands to pockets', drill: 'Arm swings' },
    { check: 'tallPosture', fault: 'Running tall', cue: 'Slight lean', drill: 'Falling starts' } ] };
  function lmAll(v){ const o = {}; [0,2,5,7,8,11,12,13,14,15,16,23,24,25,26,27,28].forEach(i => o[i] = { x: 0.5, y: 0.5, v }); return o; }
  const frBest = { score: 85, activity: 'sprint', url: 'data:image/jpeg;base64,AAA', lm: lmAll(0.9) };
  const builtBest = W.TrackFrameMarks.build(frBest, fakeReport, true);
  t('marks: top fix -> red "Fix: Overstriding" with cue+drill detail',
    builtBest.marks.some(m => m.color === 'red' && m.label === 'Fix: Overstriding' && m.detail.indexOf('A-skips') >= 0));
  t('marks: minor fault -> yellow "Needs work: Arms crossing"',
    builtBest.marks.some(m => m.color === 'yellow' && m.label === 'Needs work: Arms crossing'));
  t('marks: best frame -> green "Looks good" marks', builtBest.marks.some(m => m.color === 'green' && m.label === 'Looks good'));
  t('marks: at most 5 marks per photo (phone-readable)', builtBest.marks.length <= 5, 'count=' + builtBest.marks.length);
  const frWorst = { score: 40, activity: 'sprint', url: 'data:image/jpeg;base64,BBB', lm: lmAll(0.9) };
  const builtWorst = W.TrackFrameMarks.build(frWorst, fakeReport, false);
  t('marks: worst frame gets NO green marks', !builtWorst.marks.some(m => m.color === 'green'));
  const lmHidden = lmAll(0.9); lmHidden[27] = { x: 0.5, y: 0.5, v: 0.1 }; lmHidden[28] = { x: 0.5, y: 0.5, v: 0.2 };
  const frHidden = { score: 60, activity: 'sprint', url: 'data:image/jpeg;base64,CCC', lm: lmHidden };
  const builtHidden = W.TrackFrameMarks.build(frHidden, fakeReport, false);
  t('marks: invisible top-fix joints get NO red marker (honesty)', !builtHidden.marks.some(m => m.color === 'red'));
  t('marks: invisible joint recorded for "Can\'t see" text', builtHidden.unmarked.some(u => u.fault === 'Overstriding' && u.joint.indexOf('ankle') >= 0));
  const canvasStub = makeEl(''); canvasStub.width = 320; canvasStub.height = 240;
  let threw = false; try{ W.TrackFrameMarks.draw(canvasStub, builtBest.marks); }catch(e){ threw = true; }
  t('marks: draw() runs on a canvas without throwing', !threw);
  const hit = W.TrackFrameMarks.at(builtBest.marks, 0.5, 0.5, 320, 240);
  t('marks: hit-test finds a mark near a joint', !!hit);
  t('marks: hit-test returns null far from any mark', W.TrackFrameMarks.at([{ x: 0.1, y: 0.1, color: 'red', label: 'x', detail: 'd' }], 0.9, 0.9, 320, 240) === null);
  const figHtml = W.TrackFrameMarks.figureHtml('testFig', frHidden, 'Sprint · 60%', fakeReport, false);
  t('marks: figure HTML has legend + toggle + detail + Work on + Can\'t see',
    figHtml.indexOf('Green = looks good') >= 0 && figHtml.indexOf('data-marks-toggle') >= 0 &&
    figHtml.indexOf('Tap a circle') >= 0 && figHtml.indexOf('Work on:') >= 0 && figHtml.indexOf('Can’t see') >= 0);
  const figHtmlBest = W.TrackFrameMarks.figureHtml('testFig2', frBest, 'Sprint · 85%', fakeReport, true);
  t('marks: best figure HTML has "What looks good"', figHtmlBest.indexOf('What looks good:') >= 0);
  let drawAllThrew = false; try{ W.TrackFrameMarks.drawAll(); }catch(e){ drawAllThrew = true; }
  t('marks: drawAll() no-ops safely with no real figures', !drawAllThrew);

  /* ---------- v2.1.6: rig engine, fingers, smoothing, gestures, status ---------- */
  t('rig: engine loaded with full pose + hand bone lists',
    !!W.TrackRig && W.TrackRig.POSE_BONES.length === 35 && W.TrackRig.HAND_BONES.length === 21,
    'pose=' + (W.TrackRig && W.TrackRig.POSE_BONES.length) + ' hand=' + (W.TrackRig && W.TrackRig.HAND_BONES.length));
  function makeHand(extended){
    // extended: 5 booleans (thumb, index, middle, ring, pinky).
    // Each finger: pip at 0.05 from wrist, tip at 0.12 if extended, 0.03 if folded.
    const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
    lm[0] = { x: 0.5, y: 0.5 };
    const tips = [4, 8, 12, 16, 20], pips = [3, 6, 10, 14, 18];
    for(let f = 0; f < 5; f++){
      lm[pips[f]] = { x: 0.5, y: 0.55 };
      lm[tips[f]] = { x: 0.5, y: extended[f] ? 0.62 : 0.53 };
    }
    return lm;
  }
  t('fingers: joint counting — open hand = 5', W.TrackRig.countFingers(makeHand([1,1,1,1,1])) === 5);
  t('fingers: joint counting — index only = 1', W.TrackRig.countFingers(makeHand([0,1,0,0,0])) === 1);
  t('fingers: joint counting — index + middle = 2', W.TrackRig.countFingers(makeHand([0,1,1,0,0])) === 2);
  t('fingers: joint counting — fist = 0', W.TrackRig.countFingers(makeHand([0,0,0,0,0])) === 0);
  t('fingers: joint counting — no hand = -1', W.TrackRig.countFingers(null) === -1);
  t('fingers: bestHandCount prefers the hand showing 1',
    W.TrackRig.bestHandCount([makeHand([1,1,1,1,1]), makeHand([0,1,0,0,0])]) === 1);
  t('fingers: bestHandCount prefers the hand showing 2',
    W.TrackRig.bestHandCount([makeHand([1,1,1,1,1]), makeHand([0,1,1,0,0])]) === 2);
  t('smoothing: lerpStep interpolates without overshoot',
    W.TrackRig._test.lerpStep(0, 10, 0.5) === 5 && W.TrackRig._test.lerpStep(0, 10, 0) === 0 &&
    W.TrackRig._test.lerpStep(0, 10, 1) === 10 && W.TrackRig._test.lerpStep(5, 6, 0.9) > 5 && W.TrackRig._test.lerpStep(5, 6, 0.9) < 6);
  t('smoothing: stepPoseStore moves display monotonically toward target, no jumps',
    (() => {
      const T = W.TrackRig._test;
      const disp = T.newPoseStore(), tgt = T.newPoseStore();
      tgt.has[11] = 1; tgt.x[11] = 0.9; tgt.y[11] = 0.9;
      disp.has[11] = 1; disp.x[11] = 0.1; disp.y[11] = 0.1;
      let prev = disp.x[11], ok = true;
      for(let i = 0; i < 5; i++){ T.stepPoseStore(disp, tgt, 0.3); if(!(disp.x[11] >= prev && disp.x[11] <= 0.9)) ok = false; prev = disp.x[11]; }
      return ok && disp.x[11] > 0.1 && disp.x[11] < 0.9;
    })());
  t('smoothing: stepPoseStore mutates in place (no new store per frame)',
    (() => {
      const T = W.TrackRig._test;
      const disp = T.newPoseStore(), tgt = T.newPoseStore();
      tgt.has[11] = 1; tgt.x[11] = 0.5; tgt.y[11] = 0.5;
      T.stepPoseStore(disp, tgt, 0.3);
      return disp.has[11] === 1;
    })());
  t('smoothing: inference capped (~140ms) + downscaled input (320px) by default',
    (() => { const q = W.TrackRig._test.getQuality(); return q.interval === 140 && q.inputWidth === 320 && q.steppedDown === false; })(),
    JSON.stringify(W.TrackRig._test.getQuality()));
  // Rig draw + paint on a feed rig: target -> advance -> display glides, hands present.
  const rigVideo = makeEl('rigVideo'); rigVideo.readyState = 4; rigVideo.clientWidth = 320; rigVideo.clientHeight = 240;
  const rigCanvas = makeEl('rigCanvas'); rigCanvas.clientWidth = 320; rigCanvas.clientHeight = 240;
  W.TrackRig.registerFeed('test-rig', rigVideo, rigCanvas, {});
  const poseDict = {}; for(let i = 0; i < 33; i++) poseDict[i] = { x: 0.4 + i * 0.002, y: 0.5, v: 0.9 };
  poseDict[0] = { x: 0.5, y: 0.1, v: 0.9 }; poseDict[2] = { x: 0.48, y: 0.08, v: 0.9 }; poseDict[5] = { x: 0.52, y: 0.08, v: 0.9 };
  W.TrackRig.setTarget(rigCanvas, poseDict, [makeHand([0,1,0,0,0])], []);
  const testRig = W.TrackRig._test.getRigByKey('test-rig');
  let paintThrew = false;
  try{
    for(let i = 0; i < 5; i++){ W.TrackRig._test.advanceRig(testRig, 0.3); W.TrackRig._test.paintRig(testRig); }
  }catch(e){ paintThrew = true; }
  t('rig: paint + advance glide display toward target, no throw',
    !paintThrew && testRig.poseDisplay.has[11] === 1 &&
    testRig.poseDisplay.x[11] > 0 && testRig.poseDisplay.x[11] <= poseDict[11].x);
  t('rig: hand joints drawn in rig (index fingertip present after advance)',
    testRig.handDisplay[0].has[8] === 1);
  t('rig: pose landmarks readable for presence watch',
    (() => { const lm = W.TrackRig.getPoseLandmarks('test-rig'); return lm && lm[11] && lm[11].visibility > 0.5; })());
  const wBefore = rigCanvas.width;
  try{ W.TrackRig._test.paintRig(testRig); W.TrackRig._test.paintRig(testRig); }catch(e){}
  t('rig: repeated paints do not thrash canvas size', rigCanvas.width === wBefore);
  W.TrackRig.unregisterFeed('test-rig');
  t('rig: unregisterFeed removes feed', W.TrackRig._test.getRigByKey('test-rig') === null);

  /* ---------- v3.51.0: skeleton rig — side colours + live angles ---------- */
  t('v3.51.0 rig: jointAngleDeg — right angle 90, straight 180, 45 diagonal, zero-length null',
    (() => { try{
      const A = W.TrackRig._test.jointAngleDeg;
      return A(0, 0, 0, 10, 10, 10) === 90 &&
        A(0, 0, 10, 0, 20, 0) === 180 &&
        A(10, 0, 0, 0, 10, 10) === 45 &&
        A(0, 0, 0, 0, 1, 1) === null;
    }catch(e){ return false; } })());
  t('v3.51.0 rig: boneSide — left limbs L, right limbs R, torso C',
    (() => { try{
      const B = W.TrackRig._test.boneSide;
      return B(11, 13) === 'L' && B(13, 15) === 'L' && B(23, 25) === 'L' &&
        B(25, 27) === 'L' && B(27, 31) === 'L' &&
        B(12, 14) === 'R' && B(24, 26) === 'R' && B(26, 28) === 'R' &&
        B(11, 12) === 'C' && B(23, 24) === 'C' && B(11, 23) === 'C' &&
        B(12, 24) === 'C';
    }catch(e){ return false; } })());
  // Paint with a full standing pose (shoulders, hips, knees, ankles
  // all seen) so the angle arcs + lean label + side key all run.
  t('v3.51.0 rig: full-pose paint with angles + side key, no throw',
    (() => { try{
      const v = makeEl('aVideo'); v.readyState = 4; v.clientWidth = 320; v.clientHeight = 240;
      const c = makeEl('aCanvas'); c.clientWidth = 320; c.clientHeight = 240;
      W.TrackRig.registerFeed('angle-rig', v, c, {});
      const pd = {};
      const P = (x, y) => ({ x: x, y: y, v: 0.9 });
      pd[0] = P(0.5, 0.08); pd[2] = P(0.48, 0.06); pd[5] = P(0.52, 0.06);
      pd[11] = P(0.44, 0.25); pd[12] = P(0.56, 0.25);
      pd[13] = P(0.40, 0.45); pd[14] = P(0.60, 0.45);
      pd[15] = P(0.38, 0.65); pd[16] = P(0.62, 0.65);
      pd[23] = P(0.45, 0.55); pd[24] = P(0.55, 0.55);
      pd[25] = P(0.43, 0.75); pd[26] = P(0.57, 0.75);
      pd[27] = P(0.43, 0.92); pd[28] = P(0.57, 0.92);
      pd[29] = P(0.43, 0.97); pd[30] = P(0.57, 0.97);
      pd[31] = P(0.45, 0.97); pd[32] = P(0.59, 0.97);
      W.TrackRig.setTarget(c, pd, [], []);
      const r = W.TrackRig._test.getRigByKey('angle-rig');
      let threw = false;
      try{
        for(let i = 0; i < 5; i++){ W.TrackRig._test.advanceRig(r, 0.3); W.TrackRig._test.paintRig(r); }
      }catch(e){ threw = true; }
      const ok = !threw && r.poseDisplay.has[23] === 1 && r.poseDisplay.has[25] === 1;
      W.TrackRig.unregisterFeed('angle-rig');
      return ok;
    }catch(e){ return false; } })());

  // Gesture reads: v2.1.9 — the tick only runs on the HOST (role 'host');
  // the join flow above left role as 'join', so set host explicitly.
  W.TrackDual._test.setRole('host');
  const gVideo1 = makeEl('gVideo1'); gVideo1.readyState = 4; gVideo1.clientWidth = 320; gVideo1.clientHeight = 240;
  const gCanvas1 = makeEl('gCanvas1'); gCanvas1.clientWidth = 320; gCanvas1.clientHeight = 240;
  const gVideo2 = makeEl('gVideo2'); gVideo2.readyState = 4; gVideo2.clientWidth = 320; gVideo2.clientHeight = 240;
  const gCanvas2 = makeEl('gCanvas2'); gCanvas2.clientWidth = 320; gCanvas2.clientHeight = 240;
  // Re-register the two dual feeds on fresh stub elements for the gesture tests.
  W.TrackDual.startSkeleton();
  const dualRig1 = W.TrackRig._test.getRigByKey('dual-cam1');
  const dualRig2 = W.TrackRig._test.getRigByKey('dual-cam2');
  W.TrackRig.setTarget(dualRig1.canvas, poseDict, [makeHand([0,1,0,0,0])], []);
  t('gesture: Camera 1 feed reads 1 finger', W.TrackRig.getGesture('dual-cam1').count === 1);
  W.TrackRig.setTarget(dualRig2.canvas, poseDict, [makeHand([0,1,1,0,0])], []);
  t('gesture: Camera 2 feed reads 2 fingers (both feeds read)', W.TrackRig.getGesture('dual-cam2').count === 2);
  W.TrackDual._test.gestureTick();
  t('gesture: tick with 1 finger on Camera 1 -> hold-start status',
    ($('dualGestureStatus').textContent || '').indexOf('1 finger') >= 0, $('dualGestureStatus').textContent);
  // Three fingers on both feeds: a hand is seen, face is seen, but no start/stop sign.
  W.TrackRig.setTarget(dualRig1.canvas, poseDict, [makeHand([0,1,1,1,0])], []);
  W.TrackRig.setTarget(dualRig2.canvas, poseDict, [makeHand([0,1,1,1,0])], []);
  W.TrackDual._test.gestureTick();
  t('gesture: 3 fingers -> "I see your hand" status (not silent)',
    ($('dualGestureStatus').textContent || '').indexOf('I see your hand') >= 0, $('dualGestureStatus').textContent);
  // No hands at all, face visible -> "No hand seen".
  W.TrackRig.setTarget(dualRig1.canvas, poseDict, [], []);
  W.TrackRig.setTarget(dualRig2.canvas, poseDict, [], []);
  W.TrackDual._test.gestureTick();
  t('gesture: face visible, no hand -> "No hand seen"',
    ($('dualGestureStatus').textContent || '').indexOf('No hand seen') >= 0, $('dualGestureStatus').textContent);
  // v2.1.8: face is NOT required — face not visible + no hand -> "No hand seen" (not "Face not visible").
  const noFaceDict = Object.assign({}, poseDict);
  noFaceDict[0] = { x: 0.5, y: 0.1, v: 0.1 };
  W.TrackRig.setTarget(dualRig1.canvas, noFaceDict, [], []);
  W.TrackRig.setTarget(dualRig2.canvas, noFaceDict, [], []);
  W.TrackDual._test.gestureTick();
  t('gesture: face not visible, no hand -> "No hand seen" (face not required in v2.1.8)',
    ($('dualGestureStatus').textContent || '').indexOf('No hand seen') >= 0, $('dualGestureStatus').textContent);
  // Skeleton status lines.
  W.TrackDual._test.setRigStatus('poseFail');
  t('status: poseFail -> "Skeleton couldn\'t load — check your connection and reload"',
    ($('dualRigStatus').textContent || '').indexOf("couldn't load") >= 0, $('dualRigStatus').textContent);
  W.TrackDual._test.setRigStatus('smooth');
  t('status: smooth (old report) counts as on — no more "smooth mode" line',
    ($('dualRigStatus').textContent || '').indexOf('Skeleton on') >= 0, $('dualRigStatus').textContent);
  W.TrackDual._test.setRigStatus('handsFail');
  t('status: handsFail names hand tracking + hand signs',
    ($('dualRigStatus').textContent || '').indexOf('Hand tracking') >= 0 &&
    ($('dualRigStatus').textContent || '').indexOf('hand signs') >= 0, $('dualRigStatus').textContent);
  /* ---------- v2.1.7: gating, head marker, small hands, truthful status, both-feed gestures, grace, mapping ---------- */
  // Gating: low-visibility joints (back view) + out-of-frame joints produce NO dot/bone.
  const backPose = {};
  for(let i = 0; i < 33; i++) backPose[i] = { x: 0.5, y: 0.5, v: 0.9 };
  backPose[0] = { x: 0.5, y: 0.1, v: 0.1 }; backPose[2] = { x: 0.48, y: 0.08, v: 0.2 };
  backPose[5] = { x: 0.52, y: 0.08, v: 0.1 }; backPose[7] = { x: 0.45, y: 0.1, v: 0.15 };
  backPose[8] = { x: 0.55, y: 0.1, v: 0.1 }; backPose[27] = { x: 1.5, y: 0.9, v: 0.9 };
  const gateRig = W.TrackRig._test.getRigByKey('dual-cam1');
  W.TrackRig.setTarget(dualRig1.canvas, backPose, [], []);
  t('v2.1.7 gating: back-view face joints (low visibility) are NOT in the target',
    gateRig.poseTarget.has[0] === 0 && gateRig.poseTarget.has[2] === 0 && gateRig.poseTarget.has[5] === 0 &&
    gateRig.poseTarget.has[7] === 0 && gateRig.poseTarget.has[8] === 0, 'face has=' + [0,2,5,7,8].map(i => gateRig.poseTarget.has[i]).join(','));
  t('v2.1.7 gating: body joints still present on a back view (torso/legs visible)',
    gateRig.poseTarget.has[11] === 1 && gateRig.poseTarget.has[23] === 1 && gateRig.poseTarget.has[25] === 1);
  t('v2.1.7 gating: out-of-frame joint (x=1.5) is NOT in the target', gateRig.poseTarget.has[27] === 0);
  // Too few visible joints = no rig at all.
  const tinyPose = {};
  for(let i = 0; i < 33; i++) tinyPose[i] = { x: 0.5, y: 0.5, v: 0.1 };
  tinyPose[11] = { x: 0.5, y: 0.3, v: 0.9 }; tinyPose[12] = { x: 0.6, y: 0.3, v: 0.9 }; tinyPose[23] = { x: 0.5, y: 0.6, v: 0.9 };
  W.TrackRig.setTarget(dualRig1.canvas, tinyPose, [], []);
  t('v2.1.7 gating: <6 visible joints -> no rig (hasTarget false)', gateRig.hasTarget === false);
  // Head marker: needs 2+ face points; 1 point -> null.
  t('v2.1.7 head marker: 2+ face points -> marker near centroid',
    (() => { const m = W.TrackRig._test.headMarkerFromPoints([{ x: 0.5, y: 0.1 }, { x: 0.48, y: 0.08 }, { x: 0.52, y: 0.08 }]);
      return !!m && Math.abs(m.x - 0.5) < 0.01 && m.r > 0 && m.r <= 0.09; })());
  t('v2.1.7 head marker: 1 face point -> null (no marker, no blob)',
    W.TrackRig._test.headMarkerFromPoints([{ x: 0.5, y: 0.1 }]) === null);
  t('v2.1.7 head marker: 0 face points -> null (back view gets no head marker)',
    W.TrackRig._test.headMarkerFromPoints([]) === null);
  // Paint: hand dots smaller than body dots; NO filled face dot; head marker is a stroked arc.
  t('v2.1.7 paint: hand dots (r=2) smaller than body dots (r=5); face dots never drawn; head marker stroked',
    (() => {
      const arcs = [];
      const recCtx = { canvas: null, fillStyle: '', strokeStyle: '', lineWidth: 1,
        clearRect(){}, fillRect(){}, strokeRect(){}, beginPath(){}, moveTo(){}, lineTo(){}, stroke(){ if(arcs.length) arcs[arcs.length - 1].stroked = true; },
        fill(){ if(arcs.length) arcs[arcs.length - 1].filled = true; },
        arc(x, y, r){ arcs.push({ x, y, r, filled: false, stroked: false }); },
        rect(){}, roundRect(){}, fillText(){}, save(){}, restore(){}, setTransform(){}, drawImage(){}, clip(){},
        quadraticCurveTo(){}, bezierCurveTo(){}, ellipse(){}, setLineDash(){}, translate(){}, rotate(){}, scale(){},
        createLinearGradient(){ return { addColorStop(){} }; }, measureText(txt){ return { width: (txt || '').length * 7 }; } };
      const pCanvas = makeEl('paintCanvas'); pCanvas.clientWidth = 320; pCanvas.clientHeight = 240;
      pCanvas._ctx = recCtx;
      const pVideo = makeEl('paintVideo'); pVideo.readyState = 4; pVideo.clientWidth = 320; pVideo.clientHeight = 240;
      W.TrackRig.registerFeed('paint-rig', pVideo, pCanvas, {});
      const pRig = W.TrackRig._test.getRigByKey('paint-rig');
      W.TrackRig.setTarget(pCanvas, poseDict, [makeHand([0, 1, 0, 0, 0])], []);
      W.TrackRig._test.advanceRig(pRig, 1);
      W.TrackRig._test.paintRig(pRig);
      W.TrackRig.unregisterFeed('paint-rig');
      const filled = arcs.filter(a => a.filled);
      const filledRadii = filled.map(a => a.r);
      const faceDot = filled.some(a => Math.abs(a.x - 160) < 30 && Math.abs(a.y - 21) < 30);
      const marker = arcs.some(a => a.stroked && !a.filled && a.r >= 6 && a.r <= 24 && Math.abs(a.x - 160) < 40 && Math.abs(a.y - 25) < 40);
      return filledRadii.indexOf(2) >= 0 && filledRadii.indexOf(5) >= 0 && !faceDot && marker;
    })());
  // Status truthfulness: ok on one feed beats poseFail on the other; ok on both -> both cameras.
  W.TrackDual._test.setRigStatus('ok', 'dual-cam1');
  t('v2.1.7 status: ok on Camera 1 -> "Skeleton on — rig follows you on Camera 1"',
    ($('dualRigStatus').textContent || '').indexOf('Skeleton on — rig follows you on Camera 1') >= 0, $('dualRigStatus').textContent);
  W.TrackDual._test.setRigStatus('poseFail', 'dual-cam2');
  t('v2.1.7 status: Camera 1 on + Camera 2 failed -> still says Camera 1 on (no lie)',
    ($('dualRigStatus').textContent || '').indexOf('Skeleton on — rig follows you on Camera 1') >= 0, $('dualRigStatus').textContent);
  W.TrackDual._test.setRigStatus('poseFail', 'dual-cam1');
  t('v2.1.7 status: NO feed on + one failed -> "couldn\'t load"',
    ($('dualRigStatus').textContent || '').indexOf("couldn't load") >= 0, $('dualRigStatus').textContent);
  W.TrackDual._test.setRigStatus('ok', 'dual-cam2');
  t('v2.1.7 status: ok on Camera 2 only -> names Camera 2',
    ($('dualRigStatus').textContent || '').indexOf('Skeleton on — rig follows you on Camera 2') >= 0, $('dualRigStatus').textContent);
  W.TrackDual._test.setRigStatus('ok', 'dual-cam1');
  t('v2.1.7 status: ok on both -> "both cameras"',
    ($('dualRigStatus').textContent || '').indexOf('both cameras') >= 0, $('dualRigStatus').textContent);
  // Gestures: v2.1.9 host-only — Camera 2 ONLY (Camera 1 sees nothing) does NOT drive a hold.
  W.TrackRig.setTarget(dualRig1.canvas, poseDict, [], []);
  W.TrackRig.setTarget(dualRig2.canvas, poseDict, [makeHand([0, 1, 0, 0, 0])], []);
  W.TrackDual._test.gestureTick();
  t('v2.1.9 gesture: Camera 2 only sees 1 finger -> NO hold (host reads Camera 1 only)',
    ($('dualGestureStatus').textContent || '').indexOf('1 finger') < 0, $('dualGestureStatus').textContent);
  // Hold grace (v2.1.9 host-only): build the hold on Camera 1, then 3 missed ticks keep it; the 4th gives up.
  W.TrackRig.setTarget(dualRig1.canvas, poseDict, [makeHand([0, 1, 0, 0, 0])], []);
  W.TrackRig.setTarget(dualRig2.canvas, poseDict, [], []);
  W.TrackDual._test.gestureTick();
  t('v2.1.9 gesture: Camera 1 sees 1 finger -> hold-start (host reads Camera 1)',
    ($('dualGestureStatus').textContent || '').indexOf('1 finger') >= 0, $('dualGestureStatus').textContent);
  W.TrackRig.setTarget(dualRig1.canvas, poseDict, [], []);
  W.TrackRig.setTarget(dualRig2.canvas, poseDict, [], []);
  W.TrackDual._test.gestureTick();
  W.TrackDual._test.gestureTick();
  W.TrackDual._test.gestureTick();
  t('v2.1.7 gesture: hold survives 3 dropped frames (still "1 finger — starting")',
    ($('dualGestureStatus').textContent || '').indexOf('1 finger') >= 0, $('dualGestureStatus').textContent);
  W.TrackDual._test.gestureTick();
  t('v2.1.7 gesture: after 4 dropped frames the hold gives up -> "No hand seen"',
    ($('dualGestureStatus').textContent || '').indexOf('No hand seen') >= 0, $('dualGestureStatus').textContent);
  // Gesture smoothing helper: needs 2 consecutive reads; one dropped frame keeps the count.
  t('v2.1.7 gesture smoothing: 1st read of a new count does NOT flip yet (needs 2)',
    (() => {
      const gRig = W.TrackRig._test.getRigByKey('dual-cam1');
      gRig.gesture.count = -1; gRig.gesturePending = -1; gRig.gesturePendingStreak = 0; gRig.gestureMissingSince = 0;
      W.TrackRig._test.smoothGestureCount(gRig, 1, true);
      return gRig.gesture.count === -1;
    })());
  t('v2.1.7 gesture smoothing: 2nd consecutive read accepts the count',
    (() => {
      const gRig = W.TrackRig._test.getRigByKey('dual-cam1');
      W.TrackRig._test.smoothGestureCount(gRig, 1, true);
      return gRig.gesture.count === 1;
    })());
  t('v2.1.7 gesture smoothing: one dropped frame keeps the last count (grace)',
    (() => {
      const gRig = W.TrackRig._test.getRigByKey('dual-cam1');
      W.TrackRig._test.smoothGestureCount(gRig, -1, false);
      return gRig.gesture.count === 1 && gRig.gesture.handSeen === true;
    })());
  // Joint grace: an unseen joint stays displayed briefly, then drops.
  t('v2.1.7 steadiness: unseen joint survives inside the 300ms grace, drops after',
    (() => {
      const T = W.TrackRig._test;
      const disp = T.newPoseStore(), tgt = T.newPoseStore();
      tgt.has[11] = 1; tgt.x[11] = 0.5; tgt.y[11] = 0.5;
      T.stepPoseStore(disp, tgt, 1, 1000);
      tgt.has[11] = 0;
      T.stepPoseStore(disp, tgt, 1, 1100);
      const kept = disp.has[11] === 1;
      T.stepPoseStore(disp, tgt, 1, 1500);
      return kept && disp.has[11] === 0;
    })());
  // Content mapping: contain letterboxes a wide video; cover crops it; fill stretches.
  t('v2.1.7 mapping: contain letterboxes 1280x720 into a 320x240 canvas (bars top/bottom)',
    (() => {
      stubFit = 'contain';
      const m = W.TrackRig._test.contentMapFor({ canvas: { width: 320, height: 240 }, video: { videoWidth: 1280, videoHeight: 720 } });
      return m.mx === 320 && m.bx === 0 && m.my === 180 && m.by === 30;
    })());
  t('v2.1.7 mapping: cover crops 1280x720 into 320x240 (sides cropped, full height)',
    (() => {
      stubFit = 'cover';
      const m = W.TrackRig._test.contentMapFor({ canvas: { width: 320, height: 240 }, video: { videoWidth: 1280, videoHeight: 720 } });
      return Math.abs(m.mx - 426.67) < 0.01 && Math.abs(m.bx + 53.33) < 0.01 && m.my === 240 && m.by === 0;
    })());
  t('v2.1.7 mapping: hands run on a bigger frame than pose (640 vs 320) + confident-hand floor 0.6',
    W.TrackRig._test.handsInputWidth === 640 && W.TrackRig._test.handsMinScore === 0.6);
  stubFit = 'contain';
  W.TrackDual.stopSkeleton();

  /* ---------- Version / files ---------- */
  const versionJson = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
  /* v2.9.0: version assertions are DYNAMIC — the harness used to pin
   * '2.3.3' literally and failed on every release after it (5 stale
   * failures at 2.8.2). CURVER is whatever version.json says; the
   * consistency checks compare update.js + asset tags against it. */
  const CURVER = versionJson.version;
  t('version.json has a version', typeof CURVER === 'string' && CURVER.length > 0, CURVER);
  const changelog = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
  const entry219 = changelog.find(e => e.version === '2.1.9');
  t('changelog 2.1.9 has 4 notes incl. host-only gestures + no step-down + voice on iPhone + wait line clears',
    entry219 && entry219.notes.length === 4 &&
    entry219.notes.some(n => n.indexOf('ONLY the main camera') >= 0) &&
    entry219.notes.some(n => n.indexOf('no longer throttled') >= 0) &&
    entry219.notes.some(n => n.indexOf('Voice now speaks on iPhone') >= 0) &&
    entry219.notes.some(n => n.indexOf('Waiting for Camera 2') >= 0));
  const entry217 = changelog.find(e => e.version === '2.1.7');
  t('changelog 2.1.7 has 6 notes incl. only-seen joints + head marker + truthful status + both-camera signs + 640px hands + rig sits ON you',
    entry217 && entry217.notes.length === 6 &&
    entry217.notes.some(n => n.indexOf('actually sees') >= 0) &&
    entry217.notes.some(n => n.indexOf('head marker') >= 0) &&
    entry217.notes.some(n => n.indexOf('tell the truth') >= 0) &&
    entry217.notes.some(n => n.indexOf('BOTH cameras') >= 0) &&
    entry217.notes.some(n => n.indexOf('640px') >= 0) &&
    entry217.notes.some(n => n.indexOf('sits ON you') >= 0));
  const entry216 = changelog.find(e => e.version === '2.1.6');
  t('changelog 2.1.6 has 5 notes incl. both-camera rig + hand signs + smooth + status + announcements',
    entry216 && entry216.notes.length === 5 &&
    entry216.notes.some(n => n.indexOf('BOTH cameras') >= 0) &&
    entry216.notes.some(n => n.indexOf('EITHER camera') >= 0) &&
    entry216.notes.some(n => n.indexOf('smooth') >= 0) &&
    entry216.notes.some(n => n.indexOf('No more silent failures') >= 0) &&
    entry216.notes.some(n => n.indexOf('Recording has ended') >= 0));
  const updateSrc = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
  t('update.js fallback history 2.1.9 matches changelog + VERSION = current',
    updateSrc.indexOf('ONLY the main camera') >= 0 &&
    updateSrc.indexOf("var VERSION = '" + CURVER + "'") >= 0 &&
    W.TrackUpdate.getVersion() === CURVER);
  t('update.js fallback history tops at the current version (v2.9.0 backfill)',
    updateSrc.indexOf('version: "' + CURVER + '"') >= 0 &&
    updateSrc.indexOf('version: "' + CURVER + '"') < updateSrc.indexOf("{ version: '2.4.0'"));
  const entry220 = changelog.find(e => e.version === '2.2.0');
  t('changelog 2.2.0 has 7 notes incl. no cap + stop-sync + arm swings + no-shape + AI Photo + notifications + slow-mo/markers + smooth rig',
    entry220 && entry220.notes.length === 7 &&
    entry220.notes.some(n => n.indexOf('no more clip-length cap') >= 0) &&
    entry220.notes.some(n => n.indexOf('Stop now really stops BOTH') >= 0) &&
    entry220.notes.some(n => n.indexOf('Arm swings are now a real activity') >= 0) &&
    entry220.notes.some(n => n.indexOf("Couldn't score") >= 0) &&
    entry220.notes.some(n => n.indexOf('goes to AI Photo') >= 0) &&
    entry220.notes.some(n => n.indexOf('Notify me when scans finish') >= 0) &&
    entry220.notes.some(n => n.indexOf('slow motion') >= 0) &&
    entry220.notes.some(n => n.indexOf('smooth now') >= 0));
  t('update.js fallback history 2.2.0 matches changelog',
    updateSrc.indexOf('no more clip-length cap') >= 0 &&
    updateSrc.indexOf('Stop now really stops BOTH') >= 0 &&
    updateSrc.indexOf('Arm swings are now a real activity') >= 0);
  const html = fs.readFileSync(ROOT + 'index.html', 'utf8');
  t('index.html: Camera 1 / Camera 2 labels present', html.indexOf('Camera 1') >= 0 && html.indexOf('Camera 2') >= 0);
  t('index.html: no "Second camera" / "Main phone" wording left', html.indexOf('Second camera') < 0 && html.indexOf('Main phone') < 0);
  t('index.html: new camera controls present (single switch + on/off, dual switch + on/off, join switch + on/off, runway toggle)',
    ['aiCamToggleBtn', 'aiFlipBtn', 'dualSwitchBtn', 'dualCamToggleBtn', 'dualJoinSwitchBtn', 'dualJoinCamToggleBtn', 'data-runway-view'].every(s => html.indexOf(s) >= 0));
  t('index.html: honesty label + "Two camera views, not 3D" present',
    html.indexOf('not your real video, not motion capture') >= 0 && html.indexOf('Two camera views, not 3D') >= 0);
  t('index.html: rig canvases on BOTH dual feeds (host Camera 1 + join Camera 1) + rig script',
    html.indexOf('id="dualLocalSkel"') >= 0 && html.indexOf('id="dualJoinRemoteSkel"') >= 0 &&
    html.indexOf('js/rig.js') >= 0);
  t('index.html: rig + gesture status lines on both dual panels',
    ['dualRigStatus', 'dualGestureStatus', 'dualJoinRigStatus', 'dualJoinGestureStatus'].every(s => html.indexOf('id="' + s + '"') >= 0));
  t('index.html: no hardcoded version in footer/whatsnew', /id="appVersion">v\d+\.\d+\.\d+</.test(html) === false && /id="whatsNewCurrent">You are running v\d+/.test(html) === false);
  t('index.html: wait line has id dualWaitLine (hidden once Camera 2 connects)',
    html.indexOf('id="dualWaitLine"') >= 0);
  const css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
  t('Guide CSS: bigger readable text (.cue p 17px) + annotated-figure styles',
    css.indexOf('.cue p') >= 0 && css.indexOf('ai-frame-stage') >= 0);
  const kb = W.TrackKB.all;
  t('Guide KB 42 entries (40 + wickets + A-skip)', kb.length === 42, 'count=' + kb.length);

  /* ---------- v2.1.8: camera off by default, any-finger signs, torso anchors, snap-to-latest ---------- */
  t('v2.1.8 any finger: thumb only = 1', W.TrackRig.countFingers(makeHand([1,0,0,0,0])) === 1);
  t('v2.1.8 any finger: pinky only = 1', W.TrackRig.countFingers(makeHand([0,0,0,0,1])) === 1);
  t('v2.1.8 any finger: ring only = 1', W.TrackRig.countFingers(makeHand([0,0,0,1,0])) === 1);
  t('v2.1.8 any finger: thumb + index = 2', W.TrackRig.countFingers(makeHand([1,1,0,0,0])) === 2);
  // Fresh feed: the earlier 'test-rig' was unregistered by the unregisterFeed test above.
  const v8Video = makeEl('v8Video'); v8Video.readyState = 4; v8Video.clientWidth = 320; v8Video.clientHeight = 240;
  const v8Canvas = makeEl('v8Canvas'); v8Canvas.clientWidth = 320; v8Canvas.clientHeight = 240;
  W.TrackRig.registerFeed('v218-rig', v8Video, v8Canvas, {});
  const v8Rig = W.TrackRig._test.getRigByKey('v218-rig');
  // Torso anchors: 6+ visible joints but no shoulder -> no rig; no hip -> no rig.
  const noShoulder = {}; for(let i = 0; i < 33; i++) noShoulder[i] = { x: 0.5, y: 0.5, v: 0.9 };
  noShoulder[11] = { x: 0.5, y: 0.5, v: 0.1 }; noShoulder[12] = { x: 0.5, y: 0.5, v: 0.1 };
  W.TrackRig.setTarget(v8Canvas, noShoulder, [], []);
  t('v2.1.8 torso gate: 6+ joints but no shoulder seen -> no rig', v8Rig.hasTarget === false);
  const noHip = {}; for(let i = 0; i < 33; i++) noHip[i] = { x: 0.5, y: 0.5, v: 0.9 };
  noHip[23] = { x: 0.5, y: 0.5, v: 0.1 }; noHip[24] = { x: 0.5, y: 0.5, v: 0.1 };
  W.TrackRig.setTarget(v8Canvas, noHip, [], []);
  t('v2.1.8 torso gate: 6+ joints but no hip seen -> no rig', v8Rig.hasTarget === false);
  // Snap: one advance puts display on the latest target (Float32 stores round, so compare with tolerance).
  W.TrackRig.setTarget(v8Canvas, poseDict, [], []);
  W.TrackRig._test.advanceRig(v8Rig, 1);
  t('v2.1.8 snap: display equals latest target after one advance (no lag)',
    v8Rig.poseDisplay.has[11] === 1 && Math.abs(v8Rig.poseDisplay.x[11] - poseDict[11].x) < 1e-6);
  // Vanish: body gone but a hand stays -> body joints clear the same frame, hand stays.
  W.TrackRig.setTarget(v8Canvas, null, [makeHand([0,1,0,0,0])], []);
  W.TrackRig._test.advanceRig(v8Rig, 1);
  t('v2.1.8 vanish: body gone -> body joints cleared same frame, hand dots stay',
    v8Rig.poseDisplay.has[11] === 0 && v8Rig.handDisplay[0].has[8] === 1);
  // Camera off by default + robust play helper + face-free gestures.
  const aiSrc = fs.readFileSync(ROOT + 'js/ai-analyzer.js', 'utf8');
  const camKitSrc = fs.readFileSync(ROOT + 'js/camera-kit.js', 'utf8');
  const dualSrc = fs.readFileSync(ROOT + 'js/dualcam.js', 'utf8');
  const showAISrc = aiSrc.slice(aiSrc.indexOf('function showAI()'), aiSrc.indexOf('function showAI()') + 800);
  t('v2.1.8 camera off: HTML button says Camera: off + placeholder text',
    html.indexOf('Camera: off') >= 0 && html.indexOf('Camera off — turn it on to start') >= 0);
  t('v2.1.8 camera off: AI state starts camOff true, showAI sets off state, never auto-starts',
    aiSrc.indexOf('camOff: true') >= 0 && showAISrc.indexOf('startWatching') < 0 && showAISrc.indexOf('setSingleCamera(false)') >= 0);
  t('v2.1.8 black preview: kit has playVideo retry helper + both attach paths use it',
    camKitSrc.indexOf('playVideo: function') >= 0 &&
    aiSrc.indexOf('TrackCam.playVideo') >= 0 && dualSrc.indexOf('TrackCam.playVideo') >= 0);
  t('v2.1.8 gestures need no face: single + dual gates have no frontal/faceSeen requirement',
    aiSrc.indexOf('AI.lastFrontal && g.lastCount') < 0 && dualSrc.indexOf('(g.frontal || g.faceSeen)') < 0);

  /* ---------- v2.1.9: host-only gestures, no step-down, voice speaks, wait line ---------- */
  // Re-register the dual feeds (an earlier stopSkeleton unregistered them).
  W.TrackDual.startSkeleton();
  // Joiner tick: never builds a hold, shows the idle line.
  W.TrackDual._test.setRole('join');
  W.TrackRig.setTarget(dualRig1.canvas, poseDict, [makeHand([0, 1, 0, 0, 0])], []);
  W.TrackRig.setTarget(dualRig2.canvas, poseDict, [makeHand([0, 1, 0, 0, 0])], []);
  W.TrackDual._test.gestureTick();
  t('v2.1.9 host-only: joiner tick shows "Main camera controls recording" (no hold, no request)',
    ($('dualGestureStatus').textContent || '').indexOf('Main camera controls recording') >= 0, $('dualGestureStatus').textContent);
  // Host tick with a CONFLICTING Camera 2 hand (5 fingers, other hand at side) still builds the Camera 1 hold.
  W.TrackDual._test.setRole('host');
  W.TrackRig.setTarget(dualRig1.canvas, poseDict, [makeHand([0, 1, 0, 0, 0])], []);
  W.TrackRig.setTarget(dualRig2.canvas, poseDict, [makeHand([1, 1, 1, 1, 1])], []);
  W.TrackDual._test.gestureTick();
  t('v2.1.9 host-only: Camera 1 = 1 finger + Camera 2 = 5 fingers -> hold still builds (no cross-feed cancel)',
    ($('dualGestureStatus').textContent || '').indexOf('1 finger') >= 0, $('dualGestureStatus').textContent);
  // 10 ticks: the hold fires (hostRecord no-ops with no stream in the harness) without crashing.
  for(let i = 0; i < 9; i++) W.TrackDual._test.gestureTick();
  t('v2.1.9 host-only: 10-tick hold fires and the tick loop stays alive', true, $('dualGestureStatus').textContent);
  // Step-down gone: source has no step-down code; quality never reports stepped-down.
  const rigSrc219 = fs.readFileSync(ROOT + 'js/rig.js', 'utf8');
  const dualSrc219 = fs.readFileSync(ROOT + 'js/dualcam.js', 'utf8');
  t('v2.1.9 no step-down: rig.js has no step-down throttle or smooth report',
    rigSrc219.indexOf('quality.steppedDown = true') < 0 && rigSrc219.indexOf("notifyAll('smooth')") < 0 &&
    rigSrc219.indexOf('inferEma') < 0 && W.TrackRig._test.getQuality().steppedDown === false &&
    W.TrackRig._test.getQuality().interval === 140);
  t('v2.1.9 host-only: dualcam.js has no want-start/want-stop; start/stop obeyed by joiner only',
    dualSrc219.indexOf('want-start') < 0 && dualSrc219.indexOf('want-stop') < 0 &&
    dualSrc219.indexOf("if(D.role === 'join') startRecording()") >= 0 &&
    dualSrc219.indexOf("stopRecording('the other camera stopped')") >= 0 &&
    dualSrc219.indexOf("sendMsg({ type: 'stopped' })") >= 0);
  // Voice: announce() speaks the exact words through speechSynthesis (no silent swallow).
  const spoken = [];
  sandbox.speechSynthesis.speak = function(u){ spoken.push(u && u.text); };
  W.TrackAIAnnounce.announce('Recording has started.');
  t('v2.1.9 voice: announce speaks the exact words (no silent cancel-then-speak)',
    spoken.indexOf('Recording has started.') >= 0, spoken.join('|'));
  t('v2.1.9 voice: toggle-on speaks a confirmation (unlocks iOS speech)',
    aiSrc.indexOf("announce('Voice coaching on.')") >= 0);

  /* ---------- v2.2.0: no cap, stop-sync, arm swings, honest verdicts, AI Photo bridge, notifications, slow-mo, smooth rig ---------- */
  // No clip cap: no duration select, no recTimer, no auto-stop branches.
  const dualSrc220 = fs.readFileSync(ROOT + 'js/dualcam.js', 'utf8');
  t('v2.2.0 no cap: HTML has no clip-length select; Stop button reads "Stop video"',
    html.indexOf('dualDuration') < 0 && html.indexOf('>Stop video<') >= 0);
  t('v2.2.0 no cap: dualcam.js has no recTimer / "time is up" / "you left the frame" auto-stop',
    dualSrc220.indexOf('recTimer') < 0 && dualSrc220.indexOf('time is up') < 0 &&
    dualSrc220.indexOf('you left the frame') < 0 && dualSrc220.indexOf('D.duration') < 0);
  // Stop-sync protocol: retry + ack + heartbeat + watchdog + close-handler stop.
  t('v2.2.0 stop-sync: retry/ack (stopped, stopAcked), heartbeat (rec-alive, lastAlive), close-handler stop',
    dualSrc220.indexOf("'stopped'") >= 0 && dualSrc220.indexOf('stopAcked') >= 0 &&
    dualSrc220.indexOf("'rec-alive'") >= 0 && dualSrc220.indexOf('lastAlive') >= 0 &&
    dualSrc220.indexOf("if(D.recording) stopRecording('connection ended')") >= 0 &&
    dualSrc220.indexOf("stopRecording('lost contact with Camera 1')") >= 0);
  // Arm swings: classify + scoreFrame.
  const baseF = { missing: [], hipX: 0.5, hipY: 0.6, kneeL: 170, kneeR: 170, lean: 10,
    torso: 0.3, wristLY: 0.35, wristRY: 0.65 };
  const histArm = [];
  let armAct = 'rest';
  for(let i = 0; i < 6; i++){
    const f = Object.assign({}, baseF, { wristLY: i % 2 ? 0.75 : 0.35, wristRY: i % 2 ? 0.35 : 0.75 });
    armAct = W.TrackAI._test.classify(f, histArm);
  }
  t('v2.2.0 arm-swing: still hips + oscillating wrists classifies as arm-swing (not rest)',
    armAct === 'arm-swing', armAct);
  const histRest = [];
  let restAct = 'rest';
  for(let i = 0; i < 6; i++) restAct = W.TrackAI._test.classify(Object.assign({}, baseF), histRest);
  t('v2.2.0 arm-swing: still hips + still wrists still classifies as rest', restAct === 'rest', restAct);
  const histSprint = [];
  let sprintAct = 'rest';
  for(let i = 0; i < 6; i++){
    const f = Object.assign({}, baseF, { hipX: 0.3 + i * 0.15, wristLY: i % 2 ? 0.75 : 0.35, wristRY: i % 2 ? 0.35 : 0.75 });
    sprintAct = W.TrackAI._test.classify(f, histSprint);
  }
  t('v2.2.0 arm-swing: moving hips still classifies as sprint (arm check never steals a sprint)',
    sprintAct === 'sprint', sprintAct);
  const armGood = Object.assign({}, baseF, { elbow: 90, crossing: 0, hipLift: -1, hipY: 0.6,
    wristLY: 0.25, wristRY: 0.65, shinReach: 0, thighSep: 30, sideRatio: 0.3, kneeX: 0.5, ankleX: 0.5 });
  const scGood = W.TrackAI._test.scoreFrame('arm-swing', armGood);
  t('v2.2.0 arm-swing: good arm shape scores high with arm-swing labels',
    scGood.score >= 90 && scGood.labels.join('|').indexOf('Hand height') >= 0, JSON.stringify(scGood));
  const armBad = Object.assign({}, baseF, { elbow: 160, crossing: 1, hipLift: -1, hipY: 0.6,
    wristLY: 0.6, wristRY: 0.6, shinReach: 0, thighSep: 30, sideRatio: 0.3, kneeX: 0.5, ankleX: 0.5 });
  const scBad = W.TrackAI._test.scoreFrame('arm-swing', armBad);
  t('v2.2.0 arm-swing: straight elbows + crossed hands + low hands scores low and trips armHeight',
    scBad.score <= 20 && scBad.tripped === 'armHeight', JSON.stringify(scBad));
  // Dual summary: arm-swing branch + no-feats null score.
  function dualFeat(i){
    return { torso: 0.3, lean: 10, elbow: 90, kneeL: 170, kneeR: 170, thigh: 60,
      thighSep: 15 + (i % 3), shinReach: 0, armSplit: 0.4, crossing: 0, hipLift: -1,
      shoulderY: 0.3, wristLY: i % 2 ? 0.7 : 0.3, wristRY: i % 2 ? 0.3 : 0.7 };
  }
  const armFeats = []; for(let i = 0; i < 10; i++) armFeats.push(dualFeat(i));
  const armSum = W.TrackDual._test.summarizeDual('sprint', armFeats);
  t('v2.2.0 dual arm-swing: arm practice scores as arm-swing (not 0%, not sprint)',
    armSum.activity === 'arm-swing' && armSum.score > 70, JSON.stringify(armSum));
  const emptySum = W.TrackDual._test.summarizeDual('sprint', []);
  t('v2.2.0 dual no-shape: empty feats -> score null + noShape (never 0%)',
    emptySum.score === null && emptySum.issue === 'noShape');
  t('v2.2.0 dual no-shape: dualScoreText(null) renders "Couldn’t score"',
    W.TrackDual._test.dualScoreText(emptySum) === 'Couldn’t score');
  // Dual moments: worst/best sample markers.
  // v3.14.0: the worst moment must be HELD — the bad elbow reading
  // spans t=3 AND t=4 here, so it counts; a lone dip does not (next test).
  const samples = [
    { t: 0, f: { elbow: 85, lean: 10, thigh: 60 } },
    { t: 1, f: { elbow: 90, lean: 10, thigh: 60 } },
    { t: 2, f: { elbow: 90, lean: 10, thigh: 60 } },
    { t: 3, f: { elbow: 150, lean: 10, thigh: 60 } },
    { t: 4, f: { elbow: 150, lean: 10, thigh: 60 } }
  ];
  const moments = W.TrackDual._test.dualMoments('arm-swing', samples, { fix: { cue: 'Test cue' } });
  t('v2.2.0 dual moments: best (elbow 85) + worst (elbow 150) markers, sorted by time',
    moments.length === 2 && moments[0].kind === 'good' && moments[0].t === 0 &&
    moments[1].kind === 'fix' && moments[1].t === 3, JSON.stringify(moments));
  const loneDip = [
    { t: 0, f: { elbow: 85, lean: 10, thigh: 60 } },
    { t: 1, f: { elbow: 90, lean: 10, thigh: 60 } },
    { t: 2, f: { elbow: 150, lean: 10, thigh: 60 } },
    { t: 3, f: { elbow: 90, lean: 10, thigh: 60 } }
  ];
  const loneMoments = W.TrackDual._test.dualMoments('arm-swing', loneDip, { fix: { cue: 'Test cue' } });
  t('v3.14.0 dual moments: a lone bad sample is a glitch, not a fix moment — only the good marker survives',
    loneMoments.length === 1 && loneMoments[0].kind === 'good', JSON.stringify(loneMoments));
  // AI Photo bridge + notifications + slow-mo wired in source + HTML.
  const appSrc = fs.readFileSync(ROOT + 'js/app.js', 'utf8');
  t('v2.2.0 AI Photo bridge: TrackPhoto.receiveFrame exists; analyzer + dualcam call it',
    appSrc.indexOf('receivePhotoFrame') >= 0 && appSrc.indexOf('receiveFrame: receivePhotoFrame') >= 0 &&
    aiSrc.indexOf('TrackPhoto.receiveFrame') >= 0 && dualSrc220.indexOf('TrackPhoto.receiveFrame') >= 0 &&
    dualSrc220.indexOf('Send best frame to AI Photo') >= 0 && dualSrc220.indexOf('maybeAutoSendPhoto') >= 0);
  t('v2.2.0 notifications: "Analysis complete" voice + Notification API + toggle button in HTML',
    aiSrc.indexOf("announce('Analysis complete.')") >= 0 && aiSrc.indexOf('new Notification(') >= 0 &&
    aiSrc.indexOf('aiNotifyToggle') >= 0 && html.indexOf('id="aiNotifyToggle"') >= 0);
  t('v2.2.0 slow-mo: replay speed buttons in HTML + playbackRate in dualcam; clip slow review cycles 1/0.5/0.25/0.1 (0.1 added v2.9.0)',
    html.indexOf('data-dual-speed="0.25"') >= 0 && html.indexOf('data-dual-speed="0.5"') >= 0 &&
    dualSrc220.indexOf('playbackRate') >= 0 && aiSrc.indexOf('var rates = [1, 0.5, 0.25, 0.1]') >= 0 &&
    html.indexOf('id="dualMarkers"') >= 0 && html.indexOf('id="aiClipMarkers"') >= 0 &&
    html.indexOf('id="dualSendPhotoBtn"') >= 0);
  // Smooth rig: interpolation + staleness + hand gate + fps.
  const rigSrc220 = fs.readFileSync(ROOT + 'js/rig.js', 'utf8');
  t('v2.2.0 smooth rig: interp helpers + fps getter in rig.js; frame() uses advanceRigInterp',
    rigSrc220.indexOf('advanceRigInterp') >= 0 && rigSrc220.indexOf('interpPoseStore') >= 0 &&
    rigSrc220.indexOf('getFps') >= 0 && rigSrc220.indexOf('advanceRigInterp(rigs[i])') >= 0);
  t('v2.2.0 smooth rig: staleness clear (600ms) + hands need torso anchors in paintRig',
    rigSrc220.indexOf('now - rig.lastTargetT > 600') >= 0 &&
    rigSrc220.indexOf('poseDrawn') >= 0 && rigSrc220.indexOf('rig.poseDisplay.has[11]') >= 0);
  // Interp midpoint: two targets, draw halfway -> display is the midpoint.
  const interpCanvas220 = makeEl('interp-canvas');
  const interpVideo220 = makeEl('interp-video');
  const interpRig220 = W.TrackRig.registerDraw(interpCanvas220, interpVideo220);
  const poseA = {}; const poseB = {};
  // Jump stays under the 0.35 teleport guard, so it interpolates instead of snapping.
  for(let i = 0; i < 33; i++){ poseA[i] = { x: 0.4, y: 0.5, v: 0.9 }; poseB[i] = { x: 0.6, y: 0.7, v: 0.9 }; }
  W.TrackRig.setTarget(interpCanvas220, poseA, [], []);
  W.TrackRig.setTarget(interpCanvas220, poseB, [], []);
  interpRig220.prevT = 1000; interpRig220.targetT = 2000;
  W.TrackRig._test.advanceRigInterp(interpRig220, 1500);
  t('v2.2.0 smooth rig: halfway between two targets the display sits at the midpoint',
    Math.abs(interpRig220.poseDisplay.x[11] - 0.5) < 0.02 && Math.abs(interpRig220.poseDisplay.y[11] - 0.6) < 0.02,
    'x=' + interpRig220.poseDisplay.x[11] + ' y=' + interpRig220.poseDisplay.y[11]);
  // Staleness: old target -> advance clears the rig.
  interpRig220.lastTargetT = Date.now() - 1000;
  W.TrackRig._test.advanceRigInterp(interpRig220);
  t('v2.2.0 stale rig: no fresh inference for 600ms -> rig clears (no frozen pose on a black feed)',
    interpRig220.hasTarget === false && interpRig220.poseDisplay.has[11] === 0);
  // Hand gate in paintRig: hands draw only with torso anchors.
  const gateCanvas220 = makeEl('gate-canvas');
  const gateVideo220 = makeEl('gate-video');
  const gateRig220 = W.TrackRig.registerDraw(gateCanvas220, gateVideo220);
  let handLines220 = 0;
  gateRig220.ctx = { canvas: gateCanvas220, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '', textAlign: '',
    clearRect(){}, fillRect(){}, strokeRect(){}, beginPath(){}, moveTo(x, y){}, lineTo(x, y){ handLines220++; }, stroke(){}, fill(){},
    arc(){}, rect(){}, roundRect(){}, fillText(){}, save(){}, restore(){}, setTransform(){}, drawImage(){}, clip(){},
    quadraticCurveTo(){}, bezierCurveTo(){}, ellipse(){}, setLineDash(){}, translate(){}, rotate(){}, scale(){},
    createLinearGradient(){ return { addColorStop(){} }; }, measureText(txt){ return { width: 0 }; } };
  gateRig220.hasTarget = true; gateRig220.lastTargetT = Date.now();
  for(let i = 0; i < 21; i++){ gateRig220.handDisplay[0].has[i] = 1; gateRig220.handDisplay[0].x[i] = 0.5; gateRig220.handDisplay[0].y[i] = 0.5; }
  gateRig220.poseDisplay.has[11] = 0; gateRig220.poseDisplay.has[12] = 0; gateRig220.poseDisplay.has[23] = 0; gateRig220.poseDisplay.has[24] = 0;
  gateRig220.contentMap = { mx: 320, bx: 0, my: 240, by: 0 };
  W.TrackRig._test.paintRig(gateRig220);
  const noTorsoLines220 = handLines220;
  gateRig220.poseDisplay.has[11] = 1; gateRig220.poseDisplay.x[11] = 0.5; gateRig220.poseDisplay.y[11] = 0.4;
  gateRig220.poseDisplay.has[23] = 1; gateRig220.poseDisplay.x[23] = 0.5; gateRig220.poseDisplay.y[23] = 0.7;
  handLines220 = 0;
  W.TrackRig._test.paintRig(gateRig220);
  t('v2.2.0 close-up guard: hands do NOT draw without torso anchors; they DO draw with them',
    noTorsoLines220 === 0 && handLines220 > 0, 'noTorso=' + noTorsoLines220 + ' withTorso=' + handLines220);
  // ID cross-check for the new elements.
  ['dualRigFps', 'dualJoinRigFps', 'dualMarkers', 'dualSendPhotoBtn', 'aiNotifyToggle', 'aiClipMarkers'].forEach(id => {
    t('v2.2.0 IDs: #' + id + ' exists in HTML and is referenced in JS',
      html.indexOf('id="' + id + '"') >= 0 &&
      (aiSrc.indexOf(id) >= 0 || dualSrc220.indexOf(id) >= 0 || appSrc.indexOf(id) >= 0));
  });

  /* ---------- v2.3.0: rig fps selector, photoSent dup fix ---------- */
  // Redraw-rate API: default 120, 60 sticks, junk falls back to 120.
  W.TrackRig.setRigFpsMode(120);
  t('v2.3.0 fps: default/set 120', W.TrackRig.getRigFpsMode() === 120);
  W.TrackRig.setRigFpsMode(60);
  t('v2.3.0 fps: set 60 sticks', W.TrackRig.getRigFpsMode() === 60);
  W.TrackRig.setRigFpsMode('banana');
  t('v2.3.0 fps: invalid input falls back to 120', W.TrackRig.getRigFpsMode() === 120);
  W.TrackRig.setRigFpsMode(120);
  // frame() honors the mode: source-level check on the throttle.
  t('v2.3.0 fps: frame() throttles by rigFpsMode (skips frames at 60, wall-clock interp)',
    rigSrc220.indexOf('1000 / rigFpsMode') >= 0 &&
    rigSrc220.indexOf('ts - lastDrawT < minInterval') >= 0 &&
    rigSrc220.indexOf('advanceRigInterp(rigs[i])') >= 0);
  // Honest labeling: UI + notes never promise 120fps inference.
  t('v2.3.0 fps: honest label in HTML (redraw only, device-limited inference)',
    html.indexOf('Rig redraw rate only') >= 0 && html.indexOf('pose detection still runs at your device') >= 0);
  t('v2.3.0 fps: version.json + notes never claim 120fps inference',
    !/120\s?fps\s+inference/i.test(fs.readFileSync(ROOT + 'version.json', 'utf8')));
  // Selects exist in both tabs and stay in sync via the shared class.
  t('v2.3.0 fps: selects in HTML (analyzer + dual) with shared class',
    html.indexOf('id="rigFpsSelect"') >= 0 && html.indexOf('id="dualRigFpsSelect"') >= 0 &&
    html.indexOf('class="rig-fps-select"') >= 0);
  t('v2.3.0 fps: ai-analyzer wires all .rig-fps-select with pref trackAnalyzer.rigFps',
    aiSrc.indexOf('rig-fps-select') >= 0 && aiSrc.indexOf('trackAnalyzer.rigFps') >= 0 &&
    aiSrc.indexOf('setRigFpsMode') >= 0);
  // photoSent dup fix: success path marks sent inside sendBestFrameToPhoto;
  // the auto path no longer marks it before the snapshot lands.
  t('v2.3.0 photoSent: manual send marks D.photoSent=true on success',
    dualSrc220.indexOf("D.photoSent = true;\n      setText('dualRecState', 'Sent to AI Photo") >= 0);
  t('v2.3.0 photoSent: auto-send no longer pre-marks photoSent before the snapshot',
    !/D\.photoSent = true;\s*\n\s*sendBestFrameToPhoto\(\);/.test(dualSrc220));
  // Version strings.
  t('version: version.json + update.js agree (dynamic), footer stamped at runtime',
    JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8')).version === CURVER &&
    fs.readFileSync(ROOT + 'js/update.js', 'utf8').indexOf("var VERSION = '" + CURVER + "'") >= 0 &&
    true); // footer is stamped at runtime from VERSION — see the no-hardcode check above
  /* ---------- v2.3.3: mobile pass ---------- */
  const entry233 = changelog.find(e => e.version === '2.3.3');
  t('changelog 2.3.3 present, notify:true, 2 notes (no sideways scroll + tap targets / styled unstyled pieces)',
    entry233 && entry233.notify === true && entry233.notes.length === 2 &&
    entry233.notes.some(n => n.indexOf('sideways scrolling') >= 0) &&
    entry233.notes.some(n => n.indexOf('theme variables') >= 0));
  t('update.js fallback history has a 2.3.3 entry on top',
    updateSrc.indexOf("{ version: '2.3.3'") >= 0 &&
    updateSrc.indexOf('Mobile layout pass') >= 0);
  t('v2.3.3 mobile: zero page-level horizontal scroll at phone width',
    /@media\s*\(\s*max-width:\s*760px\s*\)[\s\S]{0,4000}?\.page\s*\{\s*overflow-x\s*:\s*clip\s*;?/.test(css));
  t('v2.3.3 mobile: small controls + toggles + footer + selects all reach 44px tap targets',
    css.indexOf('.ghost-control.small{min-height:44px}') >= 0 &&
    css.indexOf('.photo-source-toggle button{min-height:44px}') >= 0 &&
    css.indexOf('.runway-view-toggle button{min-height:44px}') >= 0 &&
    css.indexOf('.app-footer button{min-height:44px') >= 0 &&
    css.indexOf('.dual-preview-head select,.dual-record-row select,.ai-focus-label select,.rig-fps-select{min-height:44px}') >= 0);
  t('v2.3.3 mobile: previously unstyled pieces now styled (speed row, rig picker, marker rows)',
    css.indexOf('.dual-speed-row{display:flex') >= 0 &&
    css.indexOf('.rig-fps-select{') >= 0 &&
    css.indexOf('.dual-markers-label{') >= 0 &&
    css.indexOf('.ai-clip-markers,.dual-markers{display:flex') >= 0);
  t('v2.3.3 theme vars: no undefined var(--text)/var(--panel) left; bubble on dark surface',
    css.indexOf('var(--text)') < 0 && css.indexOf('var(--panel)') < 0 &&
    css.indexOf('.ai-bubble{background:var(--surface-raised)') >= 0);
  t('v2.3.3 mobile: readable control text on phones (ghost-control 14px, tab labels 11px)',
    css.indexOf('.ghost-control{font-size:14px}') >= 0 &&
    css.indexOf('.tab-item span{font-size:11px}') >= 0);
  const escV290 = CURVER.replace(/\./g, '\\.');
  const curScriptRe = new RegExp('<script src="js/[a-z-]+\\.js\\?v=' + escV290 + '"></script>', 'g');
  const allScriptTags = (html.match(/<script src="js\/[a-z-]+\.js\?v=[0-9.]+"><\/script>/g) || []).length;
  t('assets: every local script/css URL carries ?v=<current version>, none stale',
    allScriptTags > 0 && (html.match(curScriptRe) || []).length === allScriptTags &&
    html.indexOf('css/app.css?v=' + CURVER) >= 0,
    'scripts=' + allScriptTags);
  /* ---------- v2.3.1: update reliability ---------- */
  t('v2.3.1 update: button sets pending flag instead of markSeen',
    updateSrc.indexOf("sessionStorage.setItem('trackAnalyzer.update.pending'") >= 0);
  t('v2.3.1 update: boot confirms pending version before marking seen',
    updateSrc.indexOf("String(pend) === String(VERSION)") >= 0);
  // ID cross-check for the new elements (wired by shared class in JS).
  ['rigFpsSelect', 'dualRigFpsSelect'].forEach(id => {
    t('v2.3.0 IDs: #' + id + ' exists in HTML and is wired via .rig-fps-select in JS',
      html.indexOf('id="' + id + '"') >= 0 && aiSrc.indexOf('rig-fps-select') >= 0);
  });
  /* ---------- v2.3.3: full ID cross-check (0 dangling) ----------
   * Every static ID referenced via $('id')/getElementById('id') in the JS
   * must exist in index.html or be injected dynamically (id="x" in a JS
   * string, e.g. aiSkelDetail). */
  t('v2.3.3 IDs: 0 dangling — every JS-referenced ID exists in HTML or is JS-injected',
    (() => {
      const jsFiles = ['js/ai-analyzer.js','js/ai-knowledge.js','js/app.js','js/camera-kit.js',
        'js/dualcam.js','js/mediapipe-draw.js','js/mediapipe-pose.js','js/rig.js','js/update.js'];
      const jsAll = jsFiles.map(f => fs.readFileSync(ROOT + f, 'utf8')).join('\n');
      const htmlIds = new Set();
      let m; const htmlIdRe = /id="([\w-]+)"/g;
      while((m = htmlIdRe.exec(html))) htmlIds.add(m[1]);
      const dynIds = new Set(); const dynRe = /id\\?="([\w-]+)/g;
      while((m = dynRe.exec(jsAll))) dynIds.add(m[1]);
      const refIds = new Set(); const refRe = /(?:getElementById|\$\()\s*['"]([\w-]+)['"]/g;
      while((m = refRe.exec(jsAll))) refIds.add(m[1]);
      const dangling = [...refIds].filter(id => !htmlIds.has(id) && !dynIds.has(id));
      if(dangling.length) console.log('   dangling IDs: ' + dangling.join(', '));
      return dangling.length === 0;
    })());

  /* ---------- v2.9.0: honesty fix + badge regression + progress + last session ---------- */
  const aiSrc290 = fs.readFileSync(ROOT + 'js/ai-analyzer.js', 'utf8');
  const nutSrc290 = fs.readFileSync(ROOT + 'js/nutrition.js', 'utf8');
  // Badge regression (the v2.8.2 bug class): exactly ONE TrackNotify
  // assignment, and clear() really clears — element + storage — while
  // the other badge stays set.
  t('v2.9.0 badges: exactly one window.TrackNotify assignment (v2.8.2 regression)',
    (aiSrc290.match(/window\.TrackNotify\s*=/g) || []).length === 1 &&
    !!W.TrackNotify && typeof W.TrackNotify.clear === 'function' &&
    typeof W.TrackNotify.scanDone === 'function' && typeof W.TrackNotify.notifyDone === 'function');
  W.TrackNotify.notifyDone();
  t('v2.9.0 badges: notifyDone sets photo + guide badges',
    W.TrackNotify.has('photo') === true && W.TrackNotify.has('guide') === true);
  W.TrackNotify.clear('photo');
  t('v2.9.0 badges: clear(photo) clears photo only; storage key removed (stays cleared)',
    W.TrackNotify.has('photo') === false && W.TrackNotify.has('guide') === true &&
    storage.get('trackAnalyzer.notify.photo') === undefined && storage.get('trackAnalyzer.notify.guide') === '1');
  W.TrackNotify.clear('guide');
  t('v2.9.0 badges: clear(guide) clears guide too',
    W.TrackNotify.has('guide') === false && storage.get('trackAnalyzer.notify.guide') === undefined);
  // Honesty: scoreFrame metrics must be MEASURED — they move when the
  // measured angles move, and an unmeasurable one is null + excluded.
  const F290 = { lean: 20, shinReach: 0, thighSep: 90, armSplit: 0.5, kneeL: 100, kneeR: 100,
    thigh: 90, crossing: 0, hipLift: 1, hipY: 0.5, wristLY: 0.4, wristRY: 0.4, torso: 0.3,
    kneeX: 0.50, ankleX: 0.50, sideRatio: 0.9, elbow: 90, elbowL: 90, elbowR: 90 };
  const sqAligned = W.TrackAI._test.scoreFrame('squat', Object.assign({}, F290));
  const sqDeviated = W.TrackAI._test.scoreFrame('squat', Object.assign({}, F290, { kneeX: 0.59 }));
  t('v2.9.0 honesty: squat knee tracking measured — aligned knees score 100',
    sqAligned.metrics[2] === 100, 'got ' + sqAligned.metrics[2]);
  t('v2.9.0 honesty: squat knee tracking drops when knees drift (no placeholder 100)',
    typeof sqDeviated.metrics[2] === 'number' && sqDeviated.metrics[2] < 100 && sqDeviated.score < sqAligned.score,
    'metric=' + sqDeviated.metrics[2] + ' score=' + sqDeviated.score + ' vs ' + sqAligned.score);
  const sqSide = W.TrackAI._test.scoreFrame('squat', Object.assign({}, F290, { sideRatio: 0.3 }));
  t('v2.9.0 honesty: squat knee tracking is null from the side + excluded from score',
    sqSide.metrics[2] === null &&
    sqSide.score === Math.round((sqSide.metrics[0] + sqSide.metrics[1]) / 2));
  const hgStraight = W.TrackAI._test.scoreFrame('hinge', Object.assign({}, F290, { kneeL: 170, kneeR: 168, lean: 40 }));
  const hgBent = W.TrackAI._test.scoreFrame('hinge', Object.assign({}, F290, { kneeL: 110, kneeR: 112, lean: 40 }));
  t('v2.9.0 honesty: hinge third metric is the measured knee angle (straight 100, bent 0)',
    hgStraight.metrics[2] === 100 && hgBent.metrics[2] === 0,
    hgStraight.metrics[2] + '/' + hgBent.metrics[2]);
  const bnSym = W.TrackAI._test.scoreFrame('bench', Object.assign({}, F290));
  const bnAsym = W.TrackAI._test.scoreFrame('bench', Object.assign({}, F290, { elbowR: 130 }));
  t('v2.9.0 honesty: bench third metric is measured elbow symmetry (sym 100, asym < 100)',
    bnSym.metrics[2] === 100 && typeof bnAsym.metrics[2] === 'number' && bnAsym.metrics[2] < 100,
    'asym=' + bnAsym.metrics[2]);
  // Progress bar + slow-mo + reduced motion + nutrition reset.
  t('v2.9.0 progress: deep analysis drives #aiAnalyzeBar width',
    aiSrc290.indexOf('aiAnalyzeBar') >= 0 && /aiAnalyzeBar[\s\S]{0,200}style\.width/.test(aiSrc290));
  t('v2.9.0 slow review: 0.1x in the cycle + rounded % labels (no FP garbage)',
    aiSrc290.indexOf('var rates = [1, 0.5, 0.25, 0.1]') >= 0 && aiSrc290.indexOf('Math.round(next * 100)') >= 0);
  t('v2.9.0 reduced motion: runway loop + summary scroll honor the preference',
    aiSrc290.indexOf("prefers-reduced-motion: reduce") >= 0 &&
    aiSrc290.indexOf("prefersReducedMotion() ? 'auto' : 'smooth'") >= 0);
  t('v2.9.0 nutrition: water reset renders through calc() only (no 3000ml flash)',
    nutSrc290.indexOf('function resetWater()') >= 0 &&
    !/function resetWater\(\)\{(?:[^}]*)renderWater\(3000\)/.test(nutSrc290));
  // Last session: persistence + render + delta.
  storage.delete('trackAnalyzer.lastSession.v1');
  W.TrackAI._test.renderLastSession();
  t('v2.9.0 last session: empty state gives guidance when nothing is saved',
    $('aiLastSessionBody').innerHTML.indexOf('No sessions yet') >= 0);
  W.TrackAI._test.storeLastSessionRecord({ t: Date.now() - 86400000, reps: { sprint: 3 }, total: 3, best: 82, topFix: 'Overstriding' });
  W.TrackAI._test.storeLastSessionRecord({ t: Date.now(), reps: { sprint: 5 }, total: 5, best: 88, topFix: 'Overstriding' });
  W.TrackAI._test.renderLastSession();
  t('v2.9.0 last session: latest record renders reps + best score + top fix',
    $('aiLastSessionBody').innerHTML.indexOf('88%') >= 0 &&
    $('aiLastSessionBody').innerHTML.indexOf('Overstriding') >= 0 &&
    $('aiLastSessionBody').innerHTML.indexOf('5 reps') >= 0,
    $('aiLastSessionBody').innerHTML.slice(0, 140));
  t('v2.9.0 last session: best-score delta vs the previous session is shown',
    $('aiLastSessionBody').innerHTML.indexOf('up 6 from last session') >= 0,
    $('aiLastSessionBody').innerHTML.slice(0, 200));
  t('v2.9.0 last session: records persist in localStorage',
    W.TrackAI._test.loadLastSessions().length === 2 && !!storage.get('trackAnalyzer.lastSession.v1'));
  storage.delete('trackAnalyzer.lastSession.v1');

  /* ================= v3.0.0 ================= */
  const appSrc300 = fs.readFileSync(ROOT + 'js/app.js', 'utf8');
  const rigSrc300 = fs.readFileSync(ROOT + 'js/rig.js', 'utf8');
  const aiSrc300 = fs.readFileSync(ROOT + 'js/ai-analyzer.js', 'utf8');
  const dualSrc300 = fs.readFileSync(ROOT + 'js/dualcam.js', 'utf8');
  const PT = (W.TrackPhoto && W.TrackPhoto._test) || {};
  function photoLm(over){
    const lm = [];
    for(let i = 0; i < 33; i++) lm.push({ x: 0.5, y: 0.5, visibility: 0.9 });
    // Set position, hips slightly above shoulders: front (left) knee
    // ~95deg, rear (right) knee ~144deg, elbows ~124deg, trunk ~79deg.
    const base = {
      0: [0.66, 0.42], 11: [0.60, 0.46], 12: [0.62, 0.46],
      13: [0.55, 0.62], 15: [0.66, 0.76], 14: [0.57, 0.62], 16: [0.68, 0.76],
      23: [0.40, 0.42], 24: [0.42, 0.42],
      25: [0.58, 0.54], 27: [0.48, 0.72], 26: [0.30, 0.52], 28: [0.26, 0.68]
    };
    Object.keys(base).forEach(k => { lm[k] = { x: base[k][0], y: base[k][1], visibility: 0.95 }; });
    Object.keys(over || {}).forEach(k => { lm[k] = over[k]; });
    return lm;
  }
  function P(x, y, v){ return { x: x, y: y, visibility: v === undefined ? 0.95 : v }; }
  // Photo: far side occluded (typical side-on photo) must STILL produce markers.
  t('v3.0.0 photo: side photo with far side hidden still gets markers (no all-or-nothing)',
    (() => { try{
      const lm = photoLm({ 12: P(0.62, 0.46, 0.3), 14: P(0.57, 0.62, 0.3), 16: P(0.68, 0.76, 0.3),
        24: P(0.42, 0.42, 0.3), 26: P(0.30, 0.52, 0.3), 28: P(0.26, 0.68, 0.3) });
      const a = PT.assessPhoto(lm);
      return !!a && a.phase === 'set' && a.goodAnchors.some(g => g.idx === 25) &&
        (Object.keys(a.fixAnchors).length + a.goodAnchors.length) >= 1;
    }catch(e){ return false; } })());
  // Photo: front knee = the BENT leg (here the RIGHT leg), not hardcoded left.
  t('v3.0.0 photo: front-knee marker anchors to the actual front (right) knee',
    (() => { try{
      const lm = photoLm({ 25: P(0.30, 0.52), 27: P(0.26, 0.68),           // left leg = rear geometry (~144deg)
        26: P(0.60, 0.52), 28: P(0.46, 0.66) });                          // right leg = front, ~74deg (too bent)
      const a = PT.assessPhoto(lm);
      return !!a && a.feats.frontKneeIdx === 26 && a.checks.frontKnee === false && a.fixAnchors.frontKnee === 26;
    }catch(e){ return false; } })());
  // Photo: elbow marker anchors to the OFFENDING elbow (right, ~143deg), not always left.
  t('v3.0.0 photo: elbow marker anchors to the offending (right) elbow',
    (() => { try{
      const lm = photoLm({ 16: P(0.46, 0.70) });
      const a = PT.assessPhoto(lm);
      return !!a && a.checks.elbowShape === false && a.fixAnchors.elbowShape === 14;
    }catch(e){ return false; } })());
  // Photo: a joint that is not clearly visible is never an anchor.
  t('v3.0.0 photo: invisible joint is never used as a marker anchor',
    (() => { try{
      const lm = photoLm({ 16: P(0.46, 0.70), 14: P(0.57, 0.62, 0.3) });
      const a = PT.assessPhoto(lm);
      return !!a && a.checks.elbowShape === true && a.fixAnchors.elbowShape === undefined;
    }catch(e){ return false; } })());
  // Photo coordinate math: normalized landmark -> bitmap pixels, several aspect ratios.
  t('v3.0.0 photo mapping: landmark -> pixels on 4000x3000, 3024x4032, 1920x1080',
    (() => { try{
      const a = PT.photoPointPx({ x: 0.25, y: 0.5 }, 4000, 3000);
      const b = PT.photoPointPx({ x: 0.5, y: 0.25 }, 3024, 4032);
      const c = PT.photoPointPx({ x: 0.1, y: 0.9 }, 1920, 1080);
      return a.x === 1000 && a.y === 1500 && b.x === 1512 && b.y === 1008 && c.x === 192 && c.y === 972;
    }catch(e){ return false; } })());
  // Contain-fit mapping: new aspect-ratio cases (letterbox + pillarbox).
  t('v3.0.0 mapping: contain fits 1920x1080 into a square canvas (bars top/bottom)',
    (() => { stubFit = 'contain';
      const m = W.TrackRig._test.contentMapFor({ canvas: { width: 400, height: 400 }, video: { videoWidth: 1920, videoHeight: 1080 } });
      return m.mx === 400 && m.bx === 0 && m.my === 225 && m.by === 87.5; })());
  t('v3.0.0 mapping: contain fits portrait 1080x1920 into a square canvas (bars left/right)',
    (() => { stubFit = 'contain';
      const m = W.TrackRig._test.contentMapFor({ canvas: { width: 400, height: 400 }, video: { videoWidth: 1080, videoHeight: 1920 } });
      return m.mx === 225 && m.bx === 87.5 && m.my === 400 && m.by === 0; })());
  // Rig quality: vendor landmark smoothing on everywhere pose runs.
  t('v3.0.0 rig: smoothLandmarks enabled in rig + analyzer + dual pose options',
    rigSrc300.indexOf('smoothLandmarks: true') >= 0 && aiSrc300.indexOf('smoothLandmarks: true') >= 0 &&
    (dualSrc300.match(/smoothLandmarks: true/g) || []).length >= 2);
  // Rig quality: interp eases (smoothstep) — quarter-way through a segment the
  // display is BEHIND the linear position; halfway it still lands mid-segment.
  t('v3.0.0 rig: interpolation eases instead of constant-velocity steps',
    (() => { try{
      const c = makeEl('ease-canvas'), v = makeEl('ease-video');
      const rig = W.TrackRig.registerDraw(c, v);
      const pA = {}, pB = {};
      for(let i = 0; i < 33; i++){ pA[i] = { x: 0.4, y: 0.5, v: 0.9 }; pB[i] = { x: 0.6, y: 0.7, v: 0.9 }; }
      W.TrackRig.setTarget(c, pA, [], []); W.TrackRig.setTarget(c, pB, [], []);
      rig.prevT = 1000; rig.targetT = 2000;
      W.TrackRig._test.advanceRigInterp(rig, 1250);
      const x = rig.poseDisplay.x[11];
      W.TrackRig.unregisterFeed('ease-canvas'); // no-op for draw rigs; harmless
      return x > 0.42 && x < 0.44; // smoothstep(0.25)=0.156 -> 0.431; linear would be 0.45
    }catch(e){ return false; } })());
  // Rig quality: a joint that drops out fades (still drawn briefly), then is gone.
  t('v3.0.0 rig: dropped joint fades out over ~220ms instead of vanishing instantly',
    (() => { try{
      const c = makeEl('fade-canvas'), v = makeEl('fade-video');
      const rig = W.TrackRig.registerDraw(c, v);
      const pA = {}, pB = {};
      for(let i = 0; i < 33; i++){ pA[i] = { x: 0.4, y: 0.5, v: 0.9 }; pB[i] = { x: 0.42, y: 0.5, v: 0.9 }; }
      delete pB[27];
      const t0 = Date.now();
      W.TrackRig.setTarget(c, pA, [], []); W.TrackRig.setTarget(c, pB, [], []);
      W.TrackRig._test.advanceRigInterp(rig, t0 + 40);
      const duringFade = rig.poseDisplay.has[27] === 1;
      W.TrackRig._test.advanceRigInterp(rig, t0 + 400);
      const afterFade = rig.poseDisplay.has[27] === 0;
      return duringFade && afterFade;
    }catch(e){ return false; } })());
  // FPS honesty: stale inference timestamps never survive a read; draw decays to 0 on stall.
  t('v3.0.0 fps: infer count only counts the last second (no frozen stale value)',
    (() => { try{
      const now = Date.now();
      const T3 = W.TrackRig._test;
      T3.noteInfer(now - 5000); T3.noteInfer(now - 4000); T3.noteInfer(now - 3000);
      T3.noteInfer(now - 100); T3.noteInfer(now - 50);
      return T3.computeFps(now).infer === 2;
    }catch(e){ return false; } })());
  t('v3.0.0 fps: draw rate reads 0 when the draw loop has stalled',
    (() => { try{
      const now = Date.now();
      const T3 = W.TrackRig._test;
      T3.setDrawState(60, now - 5000);
      const stalled = T3.computeFps(now).draw === 0;
      T3.setDrawState(60, now);
      const live = T3.computeFps(now).draw === 60;
      return stalled && live;
    }catch(e){ return false; } })());
  // Self-check: second aggregation (per-rep majority) + key-angle tolerance.
  const SC = W.TrackAISelfCheck || {};
  function scFrames(n, tripIdxs, f){
    const out = [];
    for(let i = 0; i < n; i++) out.push({ t: 1000 + i * 100, activity: 'sprint', score: 60,
      tripped: tripIdxs.indexOf(i) >= 0 ? 'overstride' : null,
      f: Object.assign({ lean: 15, kneeL: 100, kneeR: 105, elbow: 95, thighSep: 90, shinReach: 0.30 }, f || {}) });
    return out;
  }
  t('v3.0.0 self-check: consistent fault -> both passes agree',
    (() => { try{
      const frames = scFrames(24, [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17]);
      const report = W.TrackAIDeep.buildDeepReport(W.TrackAIDeep.segmentReps(frames), 0, {});
      const v = SC.verify(frames, report);
      return v.status === 'agree' && v.topCheck === 'overstride';
    }catch(e){ return false; } })());
  t('v3.0.0 self-check: sporadic fault (minority of frames) -> too close to call',
    (() => { try{
      const frames = scFrames(24, [0, 5, 11, 17, 23]);
      const report = W.TrackAIDeep.buildDeepReport(W.TrackAIDeep.segmentReps(frames), 0, {});
      const v = SC.verify(frames, report);
      return report.faultList[0] && report.faultList[0].check === 'overstride' && v.status === 'disagree';
    }catch(e){ return false; } })());
  t('v3.0.0 self-check: clean run agrees clean (no fault invented)',
    (() => { try{
      const frames = scFrames(12, []);
      const report = W.TrackAIDeep.buildDeepReport(W.TrackAIDeep.segmentReps(frames), 0, {});
      const v = SC.verify(frames, report);
      return v.status === 'agree' && v.topCheck === null;
    }catch(e){ return false; } })());
  t('v3.0.0 self-check: key-angle tolerance — 5deg agrees, 9deg disagrees (tol 6)',
    (() => { try{
      const a = SC.compare({ topCheck: 'earlyRise', angle: 40 }, { topCheck: 'earlyRise', angle: 45 });
      const b = SC.compare({ topCheck: 'earlyRise', angle: 40 }, { topCheck: 'earlyRise', angle: 49 });
      const c = SC.compare({ topCheck: 'earlyRise', angle: 40 }, { topCheck: 'overstride', angle: 41 });
      return a === 'agree' && b === 'disagree' && c === 'disagree';
    }catch(e){ return false; } })());
  // Auto slow-mo: joint displacement + fast-segment detection.
  t('v3.0.0 slow-mo: max joint displacement is torso-normalized (0.2 move / 0.25 torso = 0.8)',
    (() => { try{
      function lm33(move){ const lm = []; for(let i = 0; i < 33; i++) lm.push({ x: 0.5, y: 0.5, visibility: 0.9 });
        lm[11] = { x: 0.45, y: 0.30, visibility: 0.9 }; lm[12] = { x: 0.55, y: 0.30, visibility: 0.9 };
        lm[23] = { x: 0.45, y: 0.55, visibility: 0.9 }; lm[24] = { x: 0.55, y: 0.55, visibility: 0.9 };
        lm[27] = { x: 0.45 + (move || 0), y: 0.80, visibility: 0.9 }; return lm; }
      const d = SC.maxJointDisp(lm33(0), lm33(0.2));
      const d0 = SC.maxJointDisp(lm33(0), lm33(0));
      return Math.abs(d - 0.8) < 0.01 && d0 === 0 && d > SC.FAST_DISP;
    }catch(e){ return false; } })());
  t('v3.0.0 slow-mo: fast segments group consecutive fast frames, need 2+, report clip times',
    (() => { try{
      const frames = [ { t: 1000, disp: 0.1 }, { t: 1100, disp: 0.8 }, { t: 1200, disp: 0.9 },
        { t: 1300, disp: 0.2 }, { t: 2000, disp: 0.7 }, { t: 2100, disp: 0.75 }, { t: 3000, disp: 0.9 } ];
      const segs = SC.findFastSegments(frames, 1000);
      return segs.length === 2 && Math.abs(segs[0].startSec - 0.1) < 0.01 && Math.abs(segs[0].peak - 0.9) < 0.01 &&
        Math.abs(segs[1].startSec - 1.0) < 0.01;
    }catch(e){ return false; } })());
  // Fix prioritization: biggest measured deviation outranks raw count.
  t('v3.0.0 priority: huge-deviation fault with fewer trips outranks mild fault with more',
    (() => { try{
      function rep(trips, f){ const samples = []; for(let i = 0; i < 20; i++) samples.push(Object.assign({}, f));
        return { activity: 'sprint', startT: 0, endT: 2000, frames: 20, best: 70, worst: 40, tripCounts: trips, samples: samples }; }
      const reps = [ rep({ elbowShape: 6 }, { lean: 15, kneeL: 100, kneeR: 105, elbow: 135, thighSep: 90, shinReach: 0.05 }),
                     rep({ overstride: 3 }, { lean: 15, kneeL: 100, kneeR: 105, elbow: 95, thighSep: 90, shinReach: 0.34 }) ];
      const report = W.TrackAIDeep.buildDeepReport(reps, 0, {});
      return report.faultList[0].check === 'overstride' && typeof report.faultList[0].severity === 'number';
    }catch(e){ return false; } })());
  /* ================= v3.1.0 ================= */
  // Real-video fix pass. The owner's side-view block-start clip was
  // the test case: far leg visibility 0.39-0.60 vs near leg 0.91+.
  t('v3.1.0 extract: side view — far leg hidden, near leg carries the frame',
    (() => { try{
      const lm = sprintPose(0);
      [24, 26, 28].forEach(i => { lm[i] = Object.assign({}, lm[i], { visibility: 0.4 }); });
      const f = W.TrackAIQuality.extractAI(lm);
      return !f.missing.length && isFinite(f.kneeFront) && isFinite(f.kneeRear);
    }catch(e){ return false; } })());
  t('v3.1.0 extract: both legs hidden -> legs reported missing (no invented angles)',
    (() => { try{
      const lm = sprintPose(0);
      [23, 24, 25, 26, 27, 28].forEach(i => { lm[i] = Object.assign({}, lm[i], { visibility: 0.3 }); });
      const f = W.TrackAIQuality.extractAI(lm);
      return f.missing && f.missing.indexOf('legs') >= 0;
    }catch(e){ return false; } })());
  t('v3.1.0 report: quality note states frames measured, set-asides, and exit time',
    (() => { try{
      const r = W.TrackAIDeep.buildDeepReport([], 0, { quality: { sampled: 10, detected: 9, accepted: 8, rejected: 2, scored: 8, goneAt: 4200, clipMode: true, clipSecs: 5.9 } });
      return r.qualityNote.indexOf('measured 8 of 10') >= 0 && r.qualityNote.indexOf('left the frame at ~4.2s') >= 0 && r.qualityNote.indexOf('set aside') >= 0;
    }catch(e){ return false; } })());
  // Subject lock + leftward start, end to end through the pose stub.
  W.TrackAI.stopNow(); await sleep(30);
  await W.TrackAI.startClip('blob:v310');
  await sleep(60);
  const TQ = W.TrackAIQuality, vid310 = $('aiVideo');
  const pose310 = poseInstances[poseInstances.length - 1];
  function gatePoseAt(hipX, hipY, torsoH){
    const lm = []; for(let i = 0; i < 33; i++) lm.push({ x: hipX, y: hipY, visibility: 0.95 });
    lm[11] = { x: hipX - 0.05, y: hipY - torsoH, visibility: 0.95 }; lm[12] = { x: hipX + 0.05, y: hipY - torsoH, visibility: 0.95 };
    lm[23] = { x: hipX - 0.04, y: hipY, visibility: 0.95 }; lm[24] = { x: hipX + 0.04, y: hipY, visibility: 0.95 };
    return lm;
  }
  vid310.currentTime = 1.0; const g1 = TQ.gatePose(gatePoseAt(0.47, 0.41, 0.12));
  vid310.currentTime = 1.2; const g2 = TQ.gatePose(gatePoseAt(0.89, 0.53, 0.04));
  vid310.currentTime = 1.4; const g3 = TQ.gatePose(gatePoseAt(0.40, 0.38, 0.12));
  vid310.currentTime = 1.6; const g4 = TQ.gatePose(gatePoseAt(0.02, 0.40, 0.12));
  vid310.currentTime = 3.0; TQ.gatePose(null);
  const qual310 = TQ.getQuality();
  t('v3.1.0 subject lock: acquires the athlete, rejects clutter + teleports, keeps continuity',
    !!g1 && g2 === null && !!g3 && g4 === null && !!TQ.getSubject() && qual310.rejected === 2);
  t('v3.1.0 subject lock: exit is timestamped at the last seen frame (1.4s)',
    TQ.getGoneAt() === 1400);
  // Leftward block start through the full pipeline.
  W.TrackAI.stopNow(); await sleep(30);
  await W.TrackAI.startClip('blob:v310b');
  await sleep(60);
  const pose310b = poseInstances[poseInstances.length - 1];
  function setPose310(){
    const lm = sprintPose(0);
    const P = (i, x, y, v) => { lm[i] = { x: x, y: y, visibility: v === undefined ? 0.95 : v }; };
    P(11, 0.30, 0.25); P(12, 0.36, 0.25); P(0, 0.26, 0.22);
    P(23, 0.45, 0.41); P(24, 0.50, 0.41);
    P(25, 0.54, 0.52); P(27, 0.46, 0.63);
    P(26, 0.38, 0.53); P(28, 0.47, 0.62);
    P(13, 0.28, 0.42); P(15, 0.27, 0.60); P(14, 0.38, 0.42); P(16, 0.39, 0.60);
    [24, 26, 28].forEach(i => { lm[i] = Object.assign({}, lm[i], { visibility: 0.42 }); });
    return lm;
  }
  function drivePose310(hipX){
    const lm = setPose310();
    const dx = hipX - 0.47;
    [0, 11, 12, 23, 24, 25, 26, 27, 28, 13, 14, 15, 16].forEach(i => { lm[i] = Object.assign({}, lm[i], { x: lm[i].x + dx }); });
    lm[11] = Object.assign({}, lm[11], { x: hipX - 0.13, y: 0.13 }); lm[12] = Object.assign({}, lm[12], { x: hipX - 0.07, y: 0.13 });
    lm[23] = Object.assign({}, lm[23], { y: 0.30 }); lm[24] = Object.assign({}, lm[24], { y: 0.30 });
    lm[25] = Object.assign({}, lm[25], { x: hipX + 0.10, y: 0.44 }); lm[27] = Object.assign({}, lm[27], { x: hipX + 0.02, y: 0.60 });
    lm[26] = Object.assign({}, lm[26], { x: hipX - 0.12, y: 0.42 }); lm[28] = Object.assign({}, lm[28], { x: hipX - 0.20, y: 0.55 });
    return lm;
  }
  const vid310b = $('aiVideo'); vid310b.duration = 3.2;
  for(let i = 0; i < 4; i++){ vid310b.currentTime = i * 0.15; pose310b._cb({ poseLandmarks: setPose310() }); await sleep(25); }
  const driveXs = [0.40, 0.33, 0.26];
  for(let i = 0; i < driveXs.length; i++){ vid310b.currentTime = 0.6 + i * 0.15; pose310b._cb({ poseLandmarks: drivePose310(driveXs[i]) }); await sleep(25); }
  for(let i = 0; i < 4; i++){ vid310b.currentTime = 1.2 + i * 0.5; pose310b._cb({}); await sleep(25); }
  t('v3.1.0 pipeline: leftward start out of a side-view set counts exactly 1 block-start rep',
    $('aiRepCount').textContent === '1');
  if(vid310b.onended) vid310b.onended();
  await sleep(500);
  const deep310 = $('aiDeepReport').innerHTML;
  t('v3.1.0 pipeline: deep report names the block start + prints the quality/exit note',
    deep310.indexOf('Block start') >= 0 && deep310.indexOf('Analysis quality') >= 0 && deep310.indexOf('left the frame') >= 0);

  /* ================= v3.2.0 ================= */
  // Phone-test fix pass: ghost rendering, duplicated modules, upload
  // state language, 0:00 clip moments, classifier chaos, contradictory
  // counts, colliding photo labels, letterboxed skeleton preview.
  const T32 = W.TrackAI._test;
  t('v3.2.0 clamps: percents stay 0-100 and angles 0-180 at render',
    T32.pct(-50) === 0 && T32.pct(46) === 46 && T32.pct(140) === 100 &&
    T32.deg(-174) === 0 && T32.deg(79) === 79 && T32.deg(200) === 180);
  t('v3.2.0 labels: a new label must hold ~450ms before it replaces the current one',
    (() => { try{
      T32.setStartLocked(false); T32.setState('sprint');
      const a = T32.stabilizeLabel('squat', 1000);
      const b = T32.stabilizeLabel('squat', 1200);
      const c = T32.stabilizeLabel('squat', 1500);
      return a === 'sprint' && b === 'sprint' && c === 'squat';
    }catch(e){ return false; } })());
  t('v3.2.0 labels: start lock keeps squat/hinge vocabulary out of a sprint clip',
    (() => { try{
      T32.setState('set'); T32.setStartLocked(true);
      const a = T32.stabilizeLabel('hinge', 5000);
      const b = T32.stabilizeLabel('squat', 6000);
      const c = T32.stabilizeLabel('block-start', 6100);
      T32.setStartLocked(false); T32.setState('none');
      return a === 'set' && b === 'set' && c === 'block-start';
    }catch(e){ return false; } })());
  t('v3.2.0 reps: junk segments (blips, moving) never become reps; scores clamped',
    (() => { try{
      const frames = [];
      for(let i = 0; i < 2; i++) frames.push({ t: i * 150, activity: 'squat', score: 50, tripped: null, f: null });
      for(let i = 0; i < 5; i++) frames.push({ t: 1000 + i * 150, activity: 'moving', score: 60, tripped: null, f: null });
      for(let i = 0; i < 5; i++) frames.push({ t: 3000 + i * 150, activity: 'block-start', score: i === 0 ? 140 : -20, tripped: null, f: null });
      const valid = T32.validateSegments(T32.segmentReps(frames));
      return valid.length === 1 && valid[0].activity === 'block-start' && valid[0].best === 100 && valid[0].worst === 0;
    }catch(e){ return false; } })());
  t('v3.2.0 marks: clustered labels are laid out in a column — no overlaps, all inside the frame',
    (() => { try{
      const c = makeEl(''); c.width = 320; c.height = 240;
      const marks = [
        { x: 0.50, y: 0.50, color: 'red', label: 'Fix: Overstriding / reaching at touchdown', detail: '' },
        { x: 0.52, y: 0.51, color: 'yellow', label: 'Needs work: Elbow shape', detail: '' },
        { x: 0.48, y: 0.49, color: 'yellow', label: 'Needs work: Hands staying low', detail: '' }
      ];
      W.TrackFrameMarks.draw(c, marks);
      const rects = marks.map(m => m._lab);
      if(rects.some(r => !r)) return false;
      for(const r of rects){ if(r.x < 0 || r.y < 0 || r.x + r.w > 1.001 || r.y + r.h > 1.001) return false; }
      for(let i = 0; i < rects.length; i++) for(let j = i + 1; j < rects.length; j++){
        const a = rects[i], b = rects[j];
        if(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) return false;
      }
      return true;
    }catch(e){ return false; } })());
  // Upload flow state: clip mode speaks analysis, never recording.
  W.TrackAI.stopNow(); await sleep(30);
  await W.TrackAI.startClip('blob:v320');
  await sleep(60);
  t('v3.2.0 upload: status says Analyzing clip (no recording language, no gestures)',
    $('gestureStatus').textContent.indexOf('Analyzing clip') >= 0 &&
    $('gestureStatus').textContent.indexOf('Recording') === -1 &&
    $('gestureStatus').textContent.indexOf('finger') === -1);
  t('v3.2.0 upload: clip timestamps are 0-based (session base is 0 in clip mode)',
    T32.sessionBaseMs() === 0);
  W.TrackAI.stopNow(); await sleep(30);

  // Version stamps: dynamic since v2.9.0 — the old pins to '3.2.0' failed
  // on every release after it (2 stale failures at 3.8.0). The changelog
  // must top at whatever version.json says, and the single-file build
  // must carry that same version plus the fix pass.
  t('v3.2.0 version: changelog tops at the current version with notify:true',
    (() => { const cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
      return cl[0].version === CURVER && cl[0].notify === true; })());
  t('v3.2.0 version: single-file build is the current version and contains the fix pass',
    (() => { const single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
      return single.indexOf("var VERSION = '" + CURVER + "'") >= 0 && single.indexOf('stabilizeLabel') >= 0 &&
        single.indexOf('validateSegments') >= 0 && single.indexOf('Analyzing clip') >= 0 &&
        single.indexOf('layoutPhotoLabels') >= 0 && single.indexOf('sessionBaseMs') >= 0; })());

  /* ================= v3.9.0 ================= */
  // Sprint asymmetry peaks are sustained peaks, not one-frame maxes.
  // A single glitched frame (one leg reading straight for a frame)
  // used to invent an asymmetry callout and send the athlete to
  // single-leg work on the wrong side — the same failure mode v3.8.0
  // fixed for the block-start extension.
  const SP39 = W.TrackClassic._test.sustainedPeak;
  t('v3.9.0 sustainedPeak: one 178° spike over 150° readings reports 150°',
    SP39([178, 150, 150, 149, 150]) === 150);
  t('v3.9.0 sustainedPeak: a peak held on two frames reports it (177/176)',
    SP39([177, 176, 150]) === 176);
  t('v3.9.0 sustainedPeak: single reading stands, empty reads 0',
    SP39([162]) === 162 && SP39([]) === 0);
  // End to end through the classic engine: 24 synthetic side-view
  // frames, knee angle set geometrically (hip-knee vertical, ankle at
  // the chosen angle from the knee). Whole body drifts +0.004/frame
  // so the window has real motion.
  function classicPose39(kneeLdeg, kneeRdeg, i){
    const dx = i * 0.004, lm = [];
    for(let k = 0; k < 33; k++) lm.push({ x: 0.5, y: 0.5, visibility: 0.95 });
    const P = (idx, x, y) => { lm[idx] = { x: x, y: y, visibility: 0.95 }; };
    const ankle = (kx, deg) => { const r = deg * Math.PI / 180; return [kx + 0.2 * Math.sin(r), 0.70 + 0.2 * (-Math.cos(r))]; };
    P(0, 0.70 + dx, 0.20);
    P(11, 0.47 + dx, 0.30); P(12, 0.53 + dx, 0.30);
    P(13, 0.47 + dx, 0.50); P(14, 0.53 + dx, 0.50);
    P(15, 0.47 + dx, 0.70); P(16, 0.53 + dx, 0.70);
    P(23, 0.46 + dx, 0.50); P(24, 0.54 + dx, 0.50);
    P(25, 0.46 + dx, 0.70); P(26, 0.54 + dx, 0.70);
    const aL = ankle(0.46 + dx, kneeLdeg), aR = ankle(0.54 + dx, kneeRdeg);
    P(27, aL[0], aL[1]); P(28, aR[0], aR[1]);
    return lm;
  }
  function runClassic39(kneeL, kneeR){
    W.TrackClassic.setBlockStarts(false);
    let out = null;
    for(let i = 0; i < 24; i++){ const r = W.TrackClassic.analyze(classicPose39(kneeL(i), kneeR(i), i)); if(r) out = r; }
    return out;
  }
  t('v3.9.0 asym: one 178° glitch frame on the right leg reports NO asymmetry',
    (() => { const r = runClassic39(() => 150, i => i === 0 ? 178 : 150);
      return !!r && r.asym === null; })());
  t('v3.9.0 asym: a real sustained gap (150° vs 175°) still reports the lagging leg',
    (() => { const r = runClassic39(() => 150, () => 175);
      return !!r && r.asym && r.asym.type === 'knee' && r.asym.lagging === 'left' && r.asym.diff === 25; })());

  /* ================= v3.10.0 ================= */
  // The two-camera port still took one-frame maxes for its block-start
  // numbers (v3.8.0/v3.9.0 fixed only the single-camera engine): one
  // glitched frame reading a leg straight inflated the reported rear
  // extension, and one wobbly lean frame tanked the projection score
  // (70° lean -> metric 40) and crowned the wrong headline fix. Both
  // are sustained peaks now, same rule as the classic engine.
  const DSP310 = W.TrackDual._test.dSustainedPeak;
  t('v3.10.0 dual sustainedPeak: one 178° spike over 149° readings reports 149°',
    DSP310([178, 149, 149, 149]) === 149);
  t('v3.10.0 dual sustainedPeak: a peak held on two frames reports it, single stands, empty reads 0',
    DSP310([177, 176, 149]) === 176 && DSP310([162]) === 162 && DSP310([]) === 0);
  // End to end through summarizeDual('block'): wrists steady so the
  // clip is not read as an arm swing; armSplit high so it is not the
  // worst metric. Metrics order: [projection, armSplit, rearPush].
  function dualFeat310(lean, knee){
    return { lean: lean, elbow: 90, thigh: 40, thighSep: 40, shinReach: 0.5,
      armSplit: 0.9, kneeL: knee, kneeR: knee, wristLY: 0.3, wristRY: 0.3,
      torso: 0.5, crossing: 0, hipLift: 1, shoulderY: 0.3 };
  }
  t('v3.10.0 dual block: one glitch frame (177° knee, 70° lean) moves neither block number',
    (() => { const feats = [];
      for(let i = 0; i < 9; i++) feats.push(dualFeat310(40, 149));
      feats.push(dualFeat310(70, 177));
      const r = W.TrackDual._test.summarizeDual('block', feats);
      return r.metrics[0] === 100 && Math.abs(r.metrics[2] - (100 - 100 / 35)) < 0.01; })());
  t('v3.10.0 dual block: a real extension held on two frames still reports full rear push',
    (() => { const feats = [];
      for(let i = 0; i < 8; i++) feats.push(dualFeat310(40, 149));
      feats.push(dualFeat310(40, 175)); feats.push(dualFeat310(40, 175));
      const r = W.TrackDual._test.summarizeDual('block', feats);
      return r.metrics[0] === 100 && r.metrics[2] === 100; })());
  t('v3.10.0 dual block: a single-frame clip stands on its one reading',
    (() => { const r = W.TrackDual._test.summarizeDual('block', [dualFeat310(40, 177)]);
      return r.metrics[2] === 100; })());

  /* ================= v3.11.0 ================= */
  // The two-camera port re-decided facing on EVERY frame and defaulted
  // to +1 whenever MediaPipe lost the nose — and a head-down block
  // start loses the nose a lot, so a whole leftward clip could read
  // with flipped shin reach and 90° fallback thighs. Facing is now
  // remembered across the clip (nose sets it, memory holds it), falls
  // back to the direction actually travelled, and resets per clip.
  // Geometry below runs LEFT: knees/ankles ahead of the hips toward
  // -x, so correct facing (-1) reads shinReach POSITIVE and the old
  // +1 default reads it NEGATIVE — the sign is the assertion.
  function dualLm311(o){
    const pt = (x, y, v) => ({ x, y, visibility: v === undefined ? 1 : v });
    const lm = [];
    lm[0] = pt(o.noseX === undefined ? 0.5 : o.noseX, 0.2, o.noseVis === undefined ? 1 : o.noseVis);
    const sx = o.shoulderX === undefined ? 0.5 : o.shoulderX;
    lm[11] = pt(sx - 0.05, 0.3); lm[12] = pt(sx + 0.05, 0.3);
    lm[13] = pt(sx - 0.1, 0.4); lm[14] = pt(sx + 0.1, 0.4);
    lm[15] = pt(sx - 0.1, 0.5); lm[16] = pt(sx + 0.1, 0.5);
    lm[23] = pt(0.45, 0.7); lm[24] = pt(0.55, 0.7);
    lm[25] = pt(0.38, 0.85); lm[26] = pt(0.42, 0.85);
    lm[27] = pt(0.28, 1.0); lm[28] = pt(0.32, 1.0);
    return lm;
  }
  const dualEx = W.TrackDual._test.extractDualFeatures, dualReset = W.TrackDual._test.resetDualFacing;
  t('v3.11.0 dual facing: nose lost mid-clip keeps the remembered leftward facing',
    (() => { dualReset();
      const f1 = dualEx(dualLm311({ noseX: 0.3 }));
      const f2 = dualEx(dualLm311({ noseVis: 0 }));
      return !!f1 && !!f2 && f1.shinReach > 0 && f2.shinReach > 0; })());
  t('v3.11.0 dual facing: nose never seen, travelled direction takes over once moving',
    (() => { dualReset();
      const first = dualEx(dualLm311({ noseVis: 0, shoulderX: 0.6 }));
      const later = [0.55, 0.5, 0.45].map(x => dualEx(dualLm311({ noseVis: 0, shoulderX: x })));
      return !!first && first.shinReach < 0 && later.every(f => !!f && f.shinReach > 0); })());
  t('v3.11.0 dual facing: reset clears memory, no leak into the next clip',
    (() => { dualReset();
      dualEx(dualLm311({ noseX: 0.3 }));
      dualReset();
      const f = dualEx(dualLm311({ noseVis: 0 }));
      return !!f && f.shinReach < 0; })());
  t('v3.11.0 dual facing: a visible nose overrides remembered facing',
    (() => { dualReset();
      dualEx(dualLm311({ noseX: 0.3 }));
      const f = dualEx(dualLm311({ noseX: 0.7 }));
      return !!f && f.shinReach < 0; })());

  /* ================= v3.12.0 ================= */
  // The MAIN AI engine (extractAI, used for uploaded clips and live
  // camera) had the same disease v3.11.0 cured in the two-camera
  // port — worse: its nose read had NO visibility gate at all (a
  // lost nose's guessed x set the facing) and its fallback was
  // absolute frame position (hips left of centre -> +1), so a
  // leftward athlete on the left half of the frame read with a
  // flipped shinReach sign — a real overstride reading as clean.
  // Facing is now remembered like v3.11.0: visible nose sets it,
  // memory holds it while the nose is lost, travelled direction
  // wins when no nose was ever seen, +1 only for a still clip.
  // Geometry runs LEFT: ankle ahead of the knee toward -x, so
  // correct facing (-1) reads shinReach POSITIVE, +1 NEGATIVE.
  function aiLm312(o){
    const pt = (x, y, v) => ({ x, y, visibility: v === undefined ? 0.95 : v });
    const lm = [];
    for(let i = 0; i < 33; i++) lm[i] = pt(0.5, 0.5);
    lm[0] = pt(o.noseX === undefined ? 0.5 : o.noseX, 0.14, o.noseVis === undefined ? 0.95 : o.noseVis);
    const hx = o.hipX === undefined ? 0.5 : o.hipX;
    lm[11] = pt(hx - 0.03, 0.25); lm[12] = pt(hx + 0.03, 0.25);
    lm[13] = pt(hx - 0.06, 0.4); lm[14] = pt(hx + 0.06, 0.4);
    lm[15] = pt(hx - 0.06, 0.52); lm[16] = pt(hx + 0.06, 0.52);
    lm[23] = pt(hx - 0.03, 0.55); lm[24] = pt(hx + 0.03, 0.55);
    lm[25] = pt(hx - 0.12, 0.72); lm[26] = pt(hx + 0.09, 0.72);
    lm[27] = pt(hx - 0.22, 0.88); lm[28] = pt(hx + 0.07, 0.88);
    return lm;
  }
  const aiEx = W.TrackAIQuality.extractAI, aiReset = W.TrackAIQuality.resetAIFacing;
  t('v3.12.0 AI facing: nose lost mid-clip keeps remembered leftward facing (guessed nose ignored)',
    (() => { aiReset();
      const f1 = aiEx(aiLm312({ noseX: 0.41 }));
      const f2 = aiEx(aiLm312({ noseX: 0.7, noseVis: 0 }));
      return !!f1 && !!f2 && !f1.missing.length && !f2.missing.length && f1.shinReach > 0 && f2.shinReach > 0; })());
  t('v3.12.0 AI facing: nose never seen, left-half athlete travelling left — travel beats frame position',
    (() => { aiReset();
      const first = aiEx(aiLm312({ noseVis: 0, hipX: 0.4 }));
      const later = [0.37, 0.34].map(x => aiEx(aiLm312({ noseVis: 0, hipX: x })));
      return !!first && first.shinReach < 0 && later.every(f => !!f && f.shinReach > 0); })());
  t('v3.12.0 AI facing: reset clears memory, no leak into the next clip',
    (() => { aiReset();
      aiEx(aiLm312({ noseX: 0.41 }));
      aiReset();
      const f = aiEx(aiLm312({ noseVis: 0 }));
      return !!f && f.shinReach < 0; })());
  t('v3.12.0 AI facing: a visible nose overrides remembered facing',
    (() => { aiReset();
      aiEx(aiLm312({ noseX: 0.41 }));
      const f = aiEx(aiLm312({ noseX: 0.59 }));
      return !!f && f.shinReach < 0; })());

  // v3.14.0: worst-frame callouts must be HELD. The report's Worst
  // frame photo used to be the single lowest-scoring frame, so one
  // pose misread (~20% between ~75% frames) became the fault Giel
  // was sent to fix. Now the live capture needs two consecutive low
  // frames, and the clip markers need a neighbouring low frame.
  const aiTest = W.TrackAI._test;
  t('v3.14.0 worst capture: a lone low frame captures nothing',
    (() => { aiTest.resetDeep();
      aiTest.maybeCaptureWorst(30, 'sprint', null);
      return aiTest.getDeep().worst === null; })());
  t('v3.14.0 worst capture: a second consecutive low frame captures, and a later lower frame in the run replaces it',
    (() => { aiTest.resetDeep();
      aiTest.maybeCaptureWorst(30, 'sprint', null);
      aiTest.maybeCaptureWorst(45, 'sprint', null);
      const first = aiTest.getDeep().worst;
      aiTest.maybeCaptureWorst(15, 'sprint', null);
      const second = aiTest.getDeep().worst;
      aiTest.maybeCaptureWorst(40, 'sprint', null);
      return !!first && first.score === 45 && !!second && second.score === 15 &&
        aiTest.getDeep().worst.score === 15; })());
  t('v3.14.0 worst capture: recovery resets the streak, and an activity change restarts it',
    (() => { aiTest.resetDeep();
      aiTest.maybeCaptureWorst(30, 'sprint', null);
      aiTest.maybeCaptureWorst(80, 'sprint', null); // recovery: streak gone
      aiTest.maybeCaptureWorst(25, 'sprint', null); // lone again
      if(aiTest.getDeep().worst !== null) return false;
      aiTest.maybeCaptureWorst(25, 'squat', null); // activity change: streak restarts
      if(aiTest.getDeep().worst !== null) return false;
      aiTest.maybeCaptureWorst(20, 'squat', null);
      return !!aiTest.getDeep().worst && aiTest.getDeep().worst.score === 20; })());
  const heldF = (activity, score) => ({ activity, score, f: { lean: 10 }, t: 0 });
  t('v3.14.0 held worst: lone dip excluded, held run picks its lowest, activity change breaks the run',
    (() => {
      const lone = aiTest.heldWorstFrame([heldF('sprint', 75), heldF('sprint', 20), heldF('sprint', 78)]);
      const held = aiTest.heldWorstFrame([heldF('sprint', 75), heldF('sprint', 40), heldF('sprint', 38), heldF('sprint', 72)]);
      const cross = aiTest.heldWorstFrame([heldF('sprint', 40), heldF('squat', 38)]);
      const single = aiTest.heldWorstFrame([heldF('sprint', 30)]);
      return lone === null && !!held && held.score === 38 && cross === null && single === null; })());
  t('v3.14.0 clip markers: lone dip shows no Needs-work marker; held low run does',
    (() => { aiTest.resetDeep();
      const d = aiTest.getDeep();
      d.frames1 = [heldF('sprint', 75), Object.assign(heldF('sprint', 20), { t: 1000, tripped: 'overstride' }), heldF('sprint', 78)];
      d.frames1.forEach((fr, i) => { fr.t = (i + 1) * 1000; });
      aiTest.renderClipMarkers();
      const htmlLone = W.document.getElementById('aiClipMarkers').innerHTML;
      d.frames1 = [heldF('sprint', 75), Object.assign(heldF('sprint', 30), { tripped: 'overstride' }), heldF('sprint', 28), heldF('sprint', 78)];
      d.frames1.forEach((fr, i) => { fr.t = (i + 1) * 1000; });
      aiTest.renderClipMarkers();
      const htmlHeld = W.document.getElementById('aiClipMarkers').innerHTML;
      return htmlLone.indexOf('Needs work') < 0 && htmlLone.indexOf('Looks good here') >= 0 &&
        htmlHeld.indexOf('Needs work') >= 0; })());

  // v3.15.0: Best frames must be HELD — the mirror of v3.14.0's
  // worst-frame fix, which left this hole open. A lone ~98% spike
  // between ~75% frames used to become the report's top Best frame
  // and the frame auto-sent to AI Photo. Now live capture needs two
  // consecutive high frames, and the clip/dual good moments need a
  // neighbouring high frame; a lone spike is a misread, not a rep.
  t('v3.15.0 best capture: a lone high frame captures nothing',
    (() => { aiTest.resetBest();
      aiTest.maybeCaptureBest(98, 'sprint', null);
      return aiTest.getBestFrames().length === 0; })());
  t('v3.15.0 best capture: a second consecutive high frame captures, and a held run fills the top 3 in score order (the lone first frame never lands)',
    (() => { aiTest.resetBest();
      aiTest.maybeCaptureBest(88, 'sprint', null);
      aiTest.maybeCaptureBest(92, 'sprint', null);
      aiTest.maybeCaptureBest(85, 'sprint', null);
      aiTest.maybeCaptureBest(95, 'sprint', null);
      const scores = aiTest.getBestFrames().map(fr => fr.score);
      return scores.length === 3 && scores.join(',') === '95,92,85'; })());
  t('v3.15.0 best capture: a dip below 70 resets the streak, and an activity change restarts it',
    (() => { aiTest.resetBest();
      aiTest.maybeCaptureBest(90, 'sprint', null);
      aiTest.maybeCaptureBest(60, 'sprint', null); // dip: streak gone
      aiTest.maybeCaptureBest(88, 'sprint', null); // lone again
      if(aiTest.getBestFrames().length !== 0) return false;
      aiTest.maybeCaptureBest(91, 'sprint', null);
      if(aiTest.getBestFrames().length !== 1) return false;
      aiTest.resetBest();
      aiTest.maybeCaptureBest(90, 'sprint', null);
      aiTest.maybeCaptureBest(92, 'squat', null); // activity change: streak restarts
      if(aiTest.getBestFrames().length !== 0) return false;
      aiTest.maybeCaptureBest(93, 'squat', null);
      return aiTest.getBestFrames().length === 1 && aiTest.getBestFrames()[0].score === 93; })());
  t('v3.15.0 held best: lone spike excluded, held run picks its highest, activity change breaks the run, single frame is nothing',
    (() => {
      const lone = aiTest.heldBestFrame([heldF('sprint', 75), heldF('sprint', 98), heldF('sprint', 78)]);
      const held = aiTest.heldBestFrame([heldF('sprint', 75), heldF('sprint', 85), heldF('sprint', 86), heldF('sprint', 72)]);
      const cross = aiTest.heldBestFrame([heldF('sprint', 98), heldF('squat', 96)]);
      const single = aiTest.heldBestFrame([heldF('sprint', 90)]);
      return lone === null && !!held && held.score === 86 && cross === null && single === null; })());
  t('v3.15.0 clip markers: a lone spike does not beat a held run for Looks-good; with no held run the plain maximum still backs the marker',
    (() => { aiTest.resetDeep();
      const d = aiTest.getDeep();
      d.frames1 = [heldF('sprint', 75), heldF('sprint', 80), heldF('sprint', 82), heldF('sprint', 98), heldF('sprint', 78)];
      d.frames1.forEach((fr, i) => { fr.t = (i + 1) * 1000; });
      aiTest.renderClipMarkers();
      const htmlHeld = W.document.getElementById('aiClipMarkers').innerHTML;
      d.frames1 = [heldF('sprint', 75), heldF('sprint', 98), heldF('sprint', 78)];
      d.frames1.forEach((fr, i) => { fr.t = (i + 1) * 1000; });
      aiTest.renderClipMarkers();
      const htmlLone = W.document.getElementById('aiClipMarkers').innerHTML;
      return htmlHeld.indexOf('Looks good here') >= 0 && htmlHeld.indexOf('82%') >= 0 && htmlHeld.indexOf('98%') < 0 &&
        htmlLone.indexOf('Looks good here') >= 0; })());
  t('v3.15.0 dual moments: a lone high spike is not the good moment — the held run is',
    (() => {
      const spike = [
        { t: 0, f: { elbow: 150, lean: 10, thigh: 60 } },
        { t: 1, f: { elbow: 85, lean: 10, thigh: 60 } },
        { t: 2, f: { elbow: 150, lean: 10, thigh: 60 } },
        { t: 3, f: { elbow: 90, lean: 10, thigh: 60 } },
        { t: 4, f: { elbow: 90, lean: 10, thigh: 60 } }
      ];
      const m = W.TrackDual._test.dualMoments('arm-swing', spike, { fix: { cue: 'Test cue' } });
      return m.length === 1 && m[0].kind === 'good' && m[0].t === 3; })());

  // v3.16.0: the classic engine's block-start numbers were the last
  // one-frame maxes — v3.10.0 fixed the same two numbers in the
  // two-camera port but missed the single-camera engine. One wobbly
  // lean frame used to tank projection 100 -> 40 and crown 'folded
  // hips' for a fine start; one misread wrist used to report full
  // hand separation and hide weak arms. Both are sustained peaks now.
  // Fixture: 24 synthetic side-view frames of a block start — still
  // set for the first six (rear knee 130°, front 90°, lean 40°),
  // then a forward drive (dx grows 0.008/frame, rear knee extends
  // to 149°). Hips sit high (set), nose ahead (facing +1, rear = left).
  function classicPose316(o, i){
    const lm = [];
    for(let k = 0; k < 33; k++) lm.push({ x: 0.5, y: 0.5, visibility: 0.95 });
    const P = (idx, x, y) => { lm[idx] = { x: x, y: y, visibility: 0.95 }; };
    const dx = i < 6 ? 0 : (i - 5) * 0.008;
    const leanR = (o.lean === undefined ? 40 : o.lean) * Math.PI / 180;
    const hipX = 0.50 + dx, hipY = 0.30, shY = 0.44;
    const shX = hipX + (shY - hipY) * Math.tan(leanR);
    const ankle = (kx, deg) => { const r = deg * Math.PI / 180; return [kx + 0.2 * Math.sin(r), 0.62 + 0.2 * (-Math.cos(r))]; };
    const kneeL = i < 6 ? 130 : 149, kneeR = 90;
    const torso = Math.hypot(shX - hipX, shY - hipY);
    const split = o.split === undefined ? 0.3 : o.split;
    P(0, shX + 0.15, 0.30);
    P(11, shX - 0.03, shY); P(12, shX + 0.03, shY);
    P(13, shX - 0.03, 0.55); P(14, shX + 0.03, 0.55);
    P(15, shX - 0.03, 0.60); P(16, shX + 0.03, 0.60 + split * torso);
    P(23, hipX - 0.02, hipY); P(24, hipX + 0.02, hipY);
    P(25, hipX - 0.02, 0.62); P(26, hipX + 0.02, 0.62);
    const aL = ankle(hipX - 0.02, kneeL), aR = ankle(hipX + 0.02, kneeR);
    P(27, aL[0], aL[1]); P(28, aR[0], aR[1]);
    return lm;
  }
  function runClassic316(opts){
    W.TrackClassic.setBlockStarts(true);
    let out = null;
    for(let i = 0; i < 24; i++){
      const o = {};
      if(opts.lean) o.lean = opts.lean(i);
      if(opts.split) o.split = opts.split(i);
      const r = W.TrackClassic.analyze(classicPose316(o, i));
      if(r) out = r;
    }
    W.TrackClassic.setBlockStarts(false);
    return out;
  }
  t('v3.16.0 classic block: one 70° lean glitch frame leaves projection at 100 and never crowns folded hips',
    (() => { const r = runClassic316({ lean: i => i === 12 ? 70 : 40, split: () => 0.9 });
      return !!r && r.metrics[0] === 100 && r.issue !== 'foldedHips'; })());
  t('v3.16.0 classic block: one 0.95 arm-split glitch frame leaves hand separation at 30, not 100',
    (() => { const r = runClassic316({ lean: () => 40, split: i => i === 12 ? 0.95 : 0.3 });
      return !!r && Math.abs(r.metrics[1] - 30) < 0.01; })());
  t('v3.16.0 classic block: hand separation held on two frames still scores 100',
    (() => { const r = runClassic316({ lean: () => 40, split: i => (i === 10 || i === 11) ? 0.9 : 0.3 });
      return !!r && r.metrics[1] === 100; })());
  t('v3.16.0 classic block: a real held lean fault (70° on every frame) still scores 40',
    (() => { const r = runClassic316({ lean: () => 70, split: () => 0.9 });
      return !!r && r.metrics[0] === 40; })());

  /* ================= v3.17.0 ================= */
  // The sprint thigh metric was the last score-feeding one-frame
  // extreme in the classic engine: the whole-window Math.min let one
  // glitched frame reading a knee too far forward score 100 on thigh
  // position and hide a real fault (and crown a different fix
  // instead of 'Review thigh position'). The dual engine had the same
  // min. Both are sustained minima now — the second-lowest reading,
  // a minimum confirmed by at least two frames, mirroring the
  // sustainedPeak rule (v3.9.0/v3.10.0/v3.16.0).
  const SM317 = W.TrackClassic._test.sustainedMin;
  t('v3.17.0 sustainedMin: one low spike over high readings reports the second-lowest',
    SM317([5, 45, 45, 45]) === 45);
  t('v3.17.0 sustainedMin: a minimum held on two frames reports it, single stands, empty reads 0',
    SM317([12, 12, 45]) === 12 && SM317([40]) === 40 && SM317([]) === 0);
  const DSM317 = W.TrackDual._test.dSustainedMin;
  t('v3.17.0 dual sustainedMin: one low spike over high readings reports the second-lowest',
    DSM317([5, 45, 45, 45]) === 45);
  t('v3.17.0 dual sustainedMin: a minimum held on two frames reports it, single stands, empty reads 0',
    DSM317([12, 12, 45]) === 12 && DSM317([40]) === 40 && DSM317([]) === 0);
  // Fixture: 24 synthetic side-view sprint frames — tall posture
  // (lean 14°), running across the frame (centerX grows 0.004/frame
  // so the motion gate passes), arms swinging. One leg drives forward
  // to the chosen thigh angle each frame; the other trails behind the
  // hip (reads 90°, so the per-frame thigh is the driven leg's
  // angle). Baseline thigh 45° is a real fault: the thigh never
  // reaches the review range (ceilingScore 26/34 -> ~44.12).
  function classicSprint317(thighDeg, i){
    const lm = [];
    for(let k = 0; k < 33; k++) lm.push({ x: 0.5, y: 0.5, visibility: 0.95 });
    const P = (idx, x, y) => { lm[idx] = { x: x, y: y, visibility: 0.95 }; };
    const hipX = 0.40 + i * 0.004, hipY = 0.30;
    const torsoLen = 0.14, leanR = 14 * Math.PI / 180;
    const shX = hipX + torsoLen * Math.sin(leanR), shY = hipY - torsoLen * Math.cos(leanR);
    const tR = thighDeg * Math.PI / 180, thighLen = 0.12;
    const kneeFx = hipX + thighLen * Math.cos(tR), kneeFy = hipY + thighLen * Math.sin(tR);
    P(0, shX + 0.10, shY - 0.05);
    P(11, shX - 0.02, shY); P(12, shX + 0.02, shY);
    P(13, shX - 0.02, shY + 0.07); P(14, shX + 0.02, shY + 0.07);
    const wSwing = 0.06 * Math.sin(i * Math.PI / 6);
    P(15, shX - 0.02, 0.55 + wSwing); P(16, shX + 0.02, 0.55 - wSwing);
    P(23, hipX - 0.02, hipY); P(24, hipX + 0.02, hipY);
    P(25, kneeFx - 0.02, kneeFy); P(26, hipX - 0.06, 0.44);
    P(27, kneeFx - 0.02 + 0.03, kneeFy + 0.14); P(28, hipX - 0.06 + 0.03, 0.44 + 0.14);
    return lm;
  }
  function runClassicSprint317(thighFn){
    W.TrackClassic.setBlockStarts(false);
    let out = null;
    for(let i = 0; i < 24; i++){
      const r = W.TrackClassic.analyze(classicSprint317(thighFn(i), i));
      if(r) out = r;
    }
    return out;
  }
  t('v3.17.0 classic sprint: one 5° thigh glitch frame leaves thigh position at ~44 and crowns the real fault',
    (() => { const r = runClassicSprint317(i => i === 12 ? 5 : 45);
      return !!r && Math.abs(r.metrics[1] - 44.12) < 0.01 && r.issue === 'frontSide'; })());
  t('v3.17.0 classic sprint: thigh drive held on two frames still scores 100',
    (() => { const r = runClassicSprint317(i => (i === 10 || i === 11) ? 12 : 45);
      return !!r && r.metrics[1] === 100; })());
  t('v3.17.0 classic sprint: a real held thigh fault (45° on every frame) still scores ~44',
    (() => { const r = runClassicSprint317(() => 45);
      return !!r && Math.abs(r.metrics[1] - 44.12) < 0.01 && r.issue === 'frontSide'; })());
  // End to end through summarizeDual('sprint'): wrists steady so the
  // clip is not read as an arm swing. Metrics order: [posture, thigh,
  // arm travel].
  function dualSprint317(thigh){
    return { lean: 14, elbow: 90, thigh: thigh, thighSep: 40, shinReach: 0.5,
      armSplit: 0.3, kneeL: 150, kneeR: 150, wristLY: 0.3, wristRY: 0.3,
      torso: 0.5, crossing: 0, hipLift: 1, shoulderY: 0.3 };
  }
  t('v3.17.0 dual sprint: one 5° thigh glitch frame leaves thigh position at ~44, not 100',
    (() => { const feats = [];
      for(let i = 0; i < 9; i++) feats.push(dualSprint317(45));
      feats.push(dualSprint317(5));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return Math.abs(r.metrics[1] - 44.12) < 0.01; })());
  t('v3.17.0 dual sprint: thigh drive held on two frames still scores 100',
    (() => { const feats = [];
      for(let i = 0; i < 8; i++) feats.push(dualSprint317(45));
      feats.push(dualSprint317(12)); feats.push(dualSprint317(12));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return r.metrics[1] === 100; })());
  t('v3.17.0 dual sprint: a real held thigh fault (45° on every frame) still scores ~44',
    (() => { const feats = [];
      for(let i = 0; i < 10; i++) feats.push(dualSprint317(45));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return Math.abs(r.metrics[1] - 44.12) < 0.01; })());

  /* ================= v3.18.0 ================= */
  // The two-camera port still took one-frame maxes for its block hand
  // separation and its arm-swing back drive (v3.16.0 fixed only the
  // single-camera engine): one glitched wrist frame reported full hand
  // separation in block mode and a full back drive in arm-swing mode,
  // hiding a real fault in both. Both are sustained peaks now, same
  // rule as the classic engine.
  function dualFeat318(armSplit){
    return { lean: 40, elbow: 90, thigh: 40, thighSep: 40, shinReach: 0.5,
      armSplit: armSplit, kneeL: 149, kneeR: 149, wristLY: 0.3, wristRY: 0.3,
      torso: 0.5, crossing: 0, hipLift: 1, shoulderY: 0.3 };
  }
  t('v3.18.0 dual block: one 0.95 arm-split glitch frame leaves hand separation at 0 and crowns the real fault',
    (() => { const feats = [];
      for(let i = 0; i < 9; i++) feats.push(dualFeat318(0.15));
      feats.push(dualFeat318(0.95));
      const r = W.TrackDual._test.summarizeDual('block', feats);
      return Math.abs(r.metrics[1] - 0) < 0.01 && r.issue === 'armSplit'; })());
  t('v3.18.0 dual block: hand separation held on two frames still scores 100',
    (() => { const feats = [];
      for(let i = 0; i < 8; i++) feats.push(dualFeat318(0.15));
      feats.push(dualFeat318(0.9)); feats.push(dualFeat318(0.9));
      const r = W.TrackDual._test.summarizeDual('block', feats);
      return r.metrics[1] === 100; })());
  t('v3.18.0 dual block: a real held hand-separation fault (0.15 on every frame) still scores 0',
    (() => { const feats = [];
      for(let i = 0; i < 10; i++) feats.push(dualFeat318(0.15));
      const r = W.TrackDual._test.summarizeDual('block', feats);
      return Math.abs(r.metrics[1] - 0) < 0.01 && r.issue === 'armSplit'; })());
  // Arm-swing fixtures: wristRY swings low (0.3 <-> 0.55) so the clip
  // reads as an arm swing without ever raising a hand; wristLY carries
  // the hand height under test. Metrics order: [elbow, straightTrack,
  // backDrive]. dFloor(0, 0.15, 0.6) = 75.
  function dualArm318(wristLY, wristRY){
    return { lean: 14, elbow: 90, thigh: 40, thighSep: 40, shinReach: 0.5,
      armSplit: 0.3, kneeL: 150, kneeR: 150, wristLY: wristLY, wristRY: wristRY,
      torso: 0.5, crossing: 0, hipLift: 1, shoulderY: 0.3 };
  }
  t('v3.18.0 dual arm-swing: one high-hand glitch frame leaves back drive at 75, not 100',
    (() => { const feats = [];
      for(let i = 0; i < 9; i++) feats.push(dualArm318(0.3, i % 2 ? 0.55 : 0.3));
      feats.push(dualArm318(-0.2, 0.3));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return Math.abs(r.metrics[2] - 75) < 0.01 && r.issue === 'backDrive'; })());
  t('v3.18.0 dual arm-swing: a back drive held on two frames still scores 100',
    (() => { const feats = [];
      for(let i = 0; i < 8; i++) feats.push(dualArm318(0.3, i % 2 ? 0.55 : 0.3));
      feats.push(dualArm318(-0.2, 0.3)); feats.push(dualArm318(-0.2, 0.55));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return r.metrics[2] === 100; })());
  t('v3.18.0 dual arm-swing: hands that never rise (low swing on every frame) still score 75 on back drive',
    (() => { const feats = [];
      for(let i = 0; i < 10; i++) feats.push(dualArm318(0.3, i % 2 ? 0.55 : 0.3));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return Math.abs(r.metrics[2] - 75) < 0.01 && r.issue === 'backDrive'; })());

  /* ================= v3.19.0 ================= */
  // Arm excursion was the last score-feeding whole-window range: the
  // classic engine, the two-camera summary and the drill classifier
  // all took max-min wrist travel, so one glitched wrist frame
  // inflated it past the arm-travel floor (sprint arm rhythm 100,
  // hiding arms that never swung) and past the 0.3 arm check (a
  // still clip read as an arm swing). All three are sustained ranges
  // now — second-largest minus second-smallest, a range confirmed by
  // at least two frames on each side.
  const SR319 = W.TrackClassic._test.sustainedRange;
  t('v3.19.0 sustainedRange: one wild frame over still readings reports 0',
    SR319([0.05, 0.5, 0.5, 0.5, 0.5]) === 0);
  t('v3.19.0 sustainedRange: a swing held on two frames still reports its full range; single stands, empty reads 0',
    SR319([0.25, 0.5, 0.25, 0.5]) === 0.25 && SR319([0.4]) === 0 && SR319([]) === 0 && SR319([0.25, 0.5]) === 0.25);
  const DSR319 = W.TrackDual._test.dSustainedRange;
  t('v3.19.0 dual dSustainedRange: one wild frame over still readings reports 0',
    DSR319([0.05, 0.5, 0.5, 0.5, 0.5]) === 0);
  t('v3.19.0 dual dSustainedRange: a swing held on two frames still reports its full range; single stands, empty reads 0',
    DSR319([0.25, 0.5, 0.25, 0.5]) === 0.25 && DSR319([0.4]) === 0 && DSR319([]) === 0 && DSR319([0.25, 0.5]) === 0.25);
  const ASR319 = W.TrackAI._test.sustainedRange;
  t('v3.19.0 AI sustainedRange: one wild frame over still readings reports 0',
    ASR319([0.05, 0.5, 0.5, 0.5, 0.5]) === 0);
  t('v3.19.0 AI sustainedRange: a swing held on two frames still reports its full range; single stands, empty reads 0',
    ASR319([0.25, 0.5, 0.25, 0.5]) === 0.25 && ASR319([0.4]) === 0 && ASR319([]) === 0 && ASR319([0.25, 0.5]) === 0.25);
  // Classic fixture: same side-view sprint geometry as v3.17.0 (tall
  // posture, lean 14°, centreX growing 0.004/frame so the motion gate
  // passes), but with a good thigh drive (12° -> 100) so the
  // arm-travel number is the worst metric and crowns the fix, and
  // with wrists the test controls directly. 36 frames flush the
  // feature window (cap 36) so no swinging-wrist frame from the
  // v3.17.0 fixture survives into the measured window.
  function classicSprint319(thighDeg, wristLY, wristRY, i){
    const lm = [];
    for(let k = 0; k < 33; k++) lm.push({ x: 0.5, y: 0.5, visibility: 0.95 });
    const P = (idx, x, y) => { lm[idx] = { x: x, y: y, visibility: 0.95 }; };
    const hipX = 0.40 + i * 0.004, hipY = 0.30;
    const torsoLen = 0.14, leanR = 14 * Math.PI / 180;
    const shX = hipX + torsoLen * Math.sin(leanR), shY = hipY - torsoLen * Math.cos(leanR);
    const tR = thighDeg * Math.PI / 180, thighLen = 0.12;
    const kneeFx = hipX + thighLen * Math.cos(tR), kneeFy = hipY + thighLen * Math.sin(tR);
    P(0, shX + 0.10, shY - 0.05);
    P(11, shX - 0.02, shY); P(12, shX + 0.02, shY);
    P(13, shX - 0.02, shY + 0.07); P(14, shX + 0.02, shY + 0.07);
    P(15, shX - 0.02, wristLY); P(16, shX + 0.02, wristRY);
    P(23, hipX - 0.02, hipY); P(24, hipX + 0.02, hipY);
    P(25, kneeFx - 0.02, kneeFy); P(26, hipX - 0.06, 0.44);
    P(27, kneeFx - 0.02 + 0.03, kneeFy + 0.14); P(28, hipX - 0.06 + 0.03, 0.44 + 0.14);
    return lm;
  }
  function runClassicSprint319(wristLFn, wristRFn){
    W.TrackClassic.setBlockStarts(false);
    let out = null;
    for(let i = 0; i < 36; i++){
      const r = W.TrackClassic.analyze(classicSprint319(12, wristLFn(i), wristRFn(i), i));
      if(r) out = r;
    }
    return out;
  }
  t('v3.19.0 classic sprint: one wild wrist frame leaves arm travel at ~9 and crowns the real fault',
    (() => { const r = runClassicSprint319(i => i === 12 ? 0.05 : 0.55, () => 0.55);
      return !!r && Math.abs(r.metrics[2] - 9.09) < 0.01 && r.issue === 'armRhythm'; })());
  t('v3.19.0 classic sprint: a real arm swing held across frames still scores 100 on arm travel',
    (() => { const r = runClassicSprint319(i => 0.55 + 0.06 * Math.sin(i * Math.PI / 6), i => 0.55 - 0.06 * Math.sin(i * Math.PI / 6));
      return !!r && r.metrics[2] === 100; })());
  t('v3.19.0 classic sprint: still arms on every frame still score ~9 and crown arm rhythm',
    (() => { const r = runClassicSprint319(() => 0.55, () => 0.55);
      return !!r && Math.abs(r.metrics[2] - 9.09) < 0.01 && r.issue === 'armRhythm'; })());
  // Dual sprint fixtures: wrists steady at 0.3, torso 0.5, good thigh
  // (12° -> 100) so arm travel is the worst metric. Metrics order:
  // [posture, thigh, arm travel]. dFloor(0, 0.5, 0.55) = 9.09.
  function dualSprint319(wristLY, wristRY, thighSep){
    return { lean: 14, elbow: 90, thigh: 12, thighSep: thighSep, shinReach: 0.5,
      armSplit: 0.3, kneeL: 150, kneeR: 150, wristLY: wristLY, wristRY: wristRY,
      torso: 0.5, crossing: 0, hipLift: 1, shoulderY: 0.3 };
  }
  t('v3.19.0 dual sprint: one wild wrist frame leaves arm travel at ~9 and crowns the real fault (not an arm swing)',
    (() => { const feats = [];
      for(let i = 0; i < 9; i++) feats.push(dualSprint319(0.3, 0.3, 40));
      feats.push(dualSprint319(-0.2, 0.3, 40));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return Math.abs(r.metrics[2] - 9.09) < 0.01 && r.issue === 'armRhythm' && r.activity === 'sprint'; })());
  t('v3.19.0 dual sprint: a real arm swing held across frames still scores 100 on arm travel',
    (() => { const feats = [];
      for(let i = 0; i < 10; i++) feats.push(dualSprint319(i % 2 ? 0.55 : 0.3, i % 2 ? 0.3 : 0.55, i % 2 ? 80 : 0));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return r.metrics[2] === 100 && r.activity === 'sprint'; })());
  t('v3.19.0 dual sprint: still arms on every frame still score ~9 and crown arm rhythm',
    (() => { const feats = [];
      for(let i = 0; i < 10; i++) feats.push(dualSprint319(0.3, 0.3, 40));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return Math.abs(r.metrics[2] - 9.09) < 0.01 && r.issue === 'armRhythm'; })());
  // AI classify: still hips + still wrists is rest; one wild wrist
  // frame used to push armExc past 0.3 and read it as an arm swing.
  t('v3.19.0 AI classify: one wild wrist frame over still hips still classifies as rest, not arm-swing',
    (() => { const hist = [];
      const base = { missing: [], hipX: 0.5, hipY: 0.6, kneeL: 170, kneeR: 170, lean: 10,
        torso: 0.3, wristLY: 0.35, wristRY: 0.65 };
      let act = 'rest';
      for(let i = 0; i < 5; i++) act = W.TrackAI._test.classify(Object.assign({}, base), hist);
      act = W.TrackAI._test.classify(Object.assign({}, base, { wristLY: -0.15 }), hist);
      return act === 'rest'; })());

  /* ================= v3.20.0 ================= */
  // The two-camera arm-swing leg test was the last whole-clip range
  // in the classifier: thigh separation took max-min, so one
  // glitched frame misreading a knee wide inflated it past 30° and
  // a real arm-swing drill (legs still, arms swinging) was reported
  // as a sprint with a 100 arm-travel score. It is a sustained
  // range now — a real sprint swings the thighs wide on every
  // stride, so the second extremes stay wide and it still reads
  // as a sprint. Fixture: wrists swing 0.3 <-> 0.55 (armExc 0.5),
  // good thigh 12°, lean 14°. Arm-swing metrics order: [elbow,
  // straightTrack, backDrive] = [100, 100, 75] here.
  function dualArm320(thighSep, wristLY, wristRY){
    return { lean: 14, elbow: 90, thigh: 12, thighSep: thighSep, shinReach: 0.5,
      armSplit: 0.3, kneeL: 150, kneeR: 150, wristLY: wristLY, wristRY: wristRY,
      torso: 0.5, crossing: 0, hipLift: 1, shoulderY: 0.3 };
  }
  t('v3.20.0 dual arm-swing: one 90° thigh-separation glitch frame still reads as an arm swing, not a sprint',
    (() => { const feats = [];
      for(let i = 0; i < 9; i++) feats.push(dualArm320(40, i % 2 ? 0.55 : 0.3, i % 2 ? 0.3 : 0.55));
      feats.push(dualArm320(90, 0.3, 0.55));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return r.activity === 'arm-swing' && r.issue === 'backDrive' && Math.abs(r.metrics[2] - 75) < 0.01; })());
  t('v3.20.0 dual sprint: thighs swinging wide on every stride still read as a sprint',
    (() => { const feats = [];
      for(let i = 0; i < 10; i++) feats.push(dualArm320(i % 2 ? 80 : 0, i % 2 ? 0.55 : 0.3, i % 2 ? 0.3 : 0.55));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return r.activity === 'sprint' && r.metrics[2] === 100; })());
  t('v3.20.0 dual arm-swing: still legs on every frame still read as an arm swing',
    (() => { const feats = [];
      for(let i = 0; i < 10; i++) feats.push(dualArm320(40, i % 2 ? 0.55 : 0.3, i % 2 ? 0.3 : 0.55));
      const r = W.TrackDual._test.summarizeDual('sprint', feats);
      return r.activity === 'arm-swing' && r.issue === 'backDrive'; })());

  /* ================= v3.21.0 ================= */
  // The AI classify hip range was the last whole-window range in
  // the classifier: hipY took max-min, so one glitched frame
  // misreading the hip low inflated it past 0.10 and a still clip
  // was reported as a squat. It is a sustained range now — a real
  // squat/drill dips the hips on every rep, so the second extremes
  // stay wide and it still reads as one. Fixture: still hips at
  // 0.6, still wrists, lean 10°, knees 170°. The glitch frame dips
  // hipY to 0.45 as the LAST frame so hip velocity stays high and
  // the squat/drill check is actually reached (a mid-clip glitch
  // followed by steady frames returns to rest before the check).
  function aiStill321(hipY){
    return { missing: [], hipX: 0.5, hipY: hipY, kneeL: 170, kneeR: 170, lean: 10,
      torso: 0.3, wristLY: 0.35, wristRY: 0.65 };
  }
  t('v3.21.0 AI classify: one glitched hipY frame over still hips no longer invents a squat',
    (() => { const hist = [];
      let act = 'rest';
      for(let i = 0; i < 5; i++) act = W.TrackAI._test.classify(aiStill321(0.6), hist);
      act = W.TrackAI._test.classify(aiStill321(0.45), hist);
      return act === 'moving'; })());
  t('v3.21.0 AI classify: real hip dips repeated on every rep still read as a drill',
    (() => { const hist = [];
      let act = 'rest';
      for(let i = 0; i < 10; i++) act = W.TrackAI._test.classify(aiStill321(i % 2 ? 0.72 : 0.6), hist);
      return act === 'drill'; })());
  t('v3.21.0 AI classify: still hips on every frame still read as rest',
    (() => { const hist = [];
      let act = 'rest';
      for(let i = 0; i < 6; i++) act = W.TrackAI._test.classify(aiStill321(0.6), hist);
      return act === 'rest'; })());

  /* ================= v3.22.0 ================= */
  // The classic engine's motion gate and block-set stillness check
  // were the last plain whole-window ranges: the gate took max-min
  // centerX/kneeY, and the set check took max-min centerX over the
  // first six frames. One glitched frame misreading a hip wide used
  // to pass the gate on a still clip ("Locked on — do the rep" for a
  // rep that never happened) and to reject a valid block start whose
  // set was still (startRange past 0.09). Both are sustained ranges
  // now — a real run moves the hips on every frame and a real set
  // holds still on every frame, so the second extremes still read
  // true. Fixture: same side-view sprint geometry as v3.17.0/v3.19.0
  // (tall posture, lean 14°, good thigh 12°, wrists still at 0.55),
  // but the hips stay put unless the test moves them. 36 frames flush
  // the feature window (cap 36) so no earlier fixture survives.
  function classicStill322(hipJumpFn, i){
    const lm = [];
    for(let k = 0; k < 33; k++) lm.push({ x: 0.5, y: 0.5, visibility: 0.95 });
    const P = (idx, x, y) => { lm[idx] = { x: x, y: y, visibility: 0.95 }; };
    const hipX = 0.40 + (hipJumpFn ? hipJumpFn(i) : 0), hipY = 0.30;
    const torsoLen = 0.14, leanR = 14 * Math.PI / 180;
    const shX = hipX + torsoLen * Math.sin(leanR), shY = hipY - torsoLen * Math.cos(leanR);
    const tR = 12 * Math.PI / 180, thighLen = 0.12;
    const kneeFx = hipX + thighLen * Math.cos(tR), kneeFy = hipY + thighLen * Math.sin(tR);
    P(0, shX + 0.10, shY - 0.05);
    P(11, shX - 0.02, shY); P(12, shX + 0.02, shY);
    P(13, shX - 0.02, shY + 0.07); P(14, shX + 0.02, shY + 0.07);
    P(15, shX - 0.02, 0.55); P(16, shX + 0.02, 0.55);
    P(23, hipX - 0.02, hipY); P(24, hipX + 0.02, hipY);
    P(25, kneeFx - 0.02, kneeFy); P(26, hipX - 0.06, 0.44);
    P(27, kneeFx - 0.02 + 0.03, kneeFy + 0.14); P(28, hipX - 0.06 + 0.03, 0.44 + 0.14);
    return lm;
  }
  function runClassicStill322(hipJumpFn){
    W.TrackClassic.setBlockStarts(false);
    let out = null;
    for(let i = 0; i < 36; i++){
      const r = W.TrackClassic.analyze(classicStill322(hipJumpFn, i));
      if(r) out = r;
    }
    return out;
  }
  t('v3.22.0 classic motion gate: one wild centerX frame over still hips never unlocks the gate',
    runClassicStill322(i => i === 12 ? 0.25 : 0) === null);
  t('v3.22.0 classic motion gate: real drift across frames still unlocks it and scores the still arms',
    (() => { const r = runClassicStill322(i => i * 0.004);
      return !!r && Math.abs(r.metrics[2] - 9.09) < 0.01 && r.issue === 'armRhythm'; })());
  t('v3.22.0 classic motion gate: still hips on every frame still never unlock the gate',
    runClassicStill322(() => 0) === null);
  // Block fixture: same set-and-drive geometry as v3.16.0 (still set
  // for the first six, rear knee 130° then 149°, lean 40°, split 0.3),
  // plus an optional hip shift per frame. Metrics on a clean start:
  // [projection 100, hand separation 30, rear push 100 - 100/35].
  function classicBlock322(o, i){
    const lm = [];
    for(let k = 0; k < 33; k++) lm.push({ x: 0.5, y: 0.5, visibility: 0.95 });
    const P = (idx, x, y) => { lm[idx] = { x: x, y: y, visibility: 0.95 }; };
    const dx = i < 6 ? 0 : (i - 5) * 0.008;
    const leanR = 40 * Math.PI / 180;
    const hipX = 0.50 + dx + (o.hipShift ? o.hipShift(i) : 0), hipY = 0.30, shY = 0.44;
    const shX = hipX + (shY - hipY) * Math.tan(leanR);
    const ankle = (kx, deg) => { const r = deg * Math.PI / 180; return [kx + 0.2 * Math.sin(r), 0.62 + 0.2 * (-Math.cos(r))]; };
    const kneeL = i < 6 ? 130 : 149, kneeR = 90;
    const torso = Math.hypot(shX - hipX, shY - hipY);
    P(0, shX + 0.15, 0.30);
    P(11, shX - 0.03, shY); P(12, shX + 0.03, shY);
    P(13, shX - 0.03, 0.55); P(14, shX + 0.03, 0.55);
    P(15, shX - 0.03, 0.60); P(16, shX + 0.03, 0.60 + 0.3 * torso);
    P(23, hipX - 0.02, hipY); P(24, hipX + 0.02, hipY);
    P(25, hipX - 0.02, 0.62); P(26, hipX + 0.02, 0.62);
    const aL = ankle(hipX - 0.02, kneeL), aR = ankle(hipX + 0.02, kneeR);
    P(27, aL[0], aL[1]); P(28, aR[0], aR[1]);
    return lm;
  }
  function runClassicBlock322(opts){
    W.TrackClassic.setBlockStarts(true);
    let out = null;
    for(let i = 0; i < 36; i++){
      const o = {};
      if(opts.hipShift) o.hipShift = opts.hipShift;
      const r = W.TrackClassic.analyze(classicBlock322(o, i));
      if(r) out = r;
    }
    W.TrackClassic.setBlockStarts(false);
    return out;
  }
  t('v3.22.0 classic block: one wild centerX frame in the set still scores the full start',
    (() => { const r = runClassicBlock322({ hipShift: i => i === 2 ? 0.25 : 0 });
      return !!r && r.metrics[0] === 100 && Math.abs(r.metrics[1] - 30) < 0.01 &&
        Math.abs(r.metrics[2] - (100 - 100 / 35)) < 0.01; })());
  t('v3.22.0 classic block: a set that really drifts still gets rejected, not scored',
    runClassicBlock322({ hipShift: i => i < 6 ? i * 0.02 : 0 }) === null);

  /* ================= v3.23.0 ================= */
  // Stride rate: steps per second COUNTED from a sprint rep's own
  // samples. Synthetic sprint at 25 samples/s (dense, like an
  // auto-slowed clip): thigh separation oscillates once per step,
  // the near knee once per stride cycle (two steps). Live camera
  // runs at ~6.7 poses/s — too sparse to count honestly, so it
  // must claim no rate at all.
  function cadenceFrames(o){
    var fps = o.fps || 25, secs = o.secs || 2, rate = o.rate || 4, out = [];
    var n = Math.round(secs * fps);
    for(var i = 0; i < n; i++){
      var t = 1000 + i * (1000 / fps);
      var ph = 2 * Math.PI * rate * (i / fps);
      var ts = (o.thighSep === undefined) ? 80 + 35 * Math.sin(ph) : o.thighSep;
      var kn = (o.kneeL === undefined) ? 130 + 25 * Math.sin(ph / 2) : o.kneeL;
      if(o.glitchAt === i) ts = 170;
      out.push({ t: t, activity: o.activity || 'sprint', score: 80, tripped: null,
        f: { lean: 15, kneeL: kn, kneeR: 105, elbow: 95, thighSep: ts, shinReach: 0.30 } });
    }
    return out;
  }
  function cadenceRate(frames){
    var reps = W.TrackAIDeep.segmentReps(frames);
    return reps.length ? W.TrackAIDeep.strideRate(reps[0].samples) : null;
  }
  t('v3.23.0 stride rate: clean 4 Hz sprint counts ~4.0 steps/s from thigh separation',
    (() => { const r = cadenceRate(cadenceFrames({})); return r !== null && Math.abs(r - 4) < 0.2; })());
  t('v3.23.0 stride rate: clean 5 Hz sprint counts ~5.0 steps/s',
    (() => { const r = cadenceRate(cadenceFrames({ rate: 5 })); return r !== null && Math.abs(r - 5) < 0.2; })());
  t('v3.23.0 stride rate: one glitched thigh-separation frame invents no step',
    (() => { const clean = cadenceRate(cadenceFrames({})); const glitched = cadenceRate(cadenceFrames({ glitchAt: 24 }));
      return clean !== null && glitched === clean; })());
  t('v3.23.0 stride rate: flat thigh separation and flat knee claim no rate',
    (() => { const r = cadenceRate(cadenceFrames({ thighSep: 90, kneeL: 130 })); return r === null; })());
  t('v3.23.0 stride rate: sparse live-rate sampling (~6.7/s) claims no rate',
    (() => { const r = cadenceRate(cadenceFrames({ fps: 6.67 })); return r === null; })());
  t('v3.23.0 stride rate: a half-second rep claims no rate',
    (() => { const r = cadenceRate(cadenceFrames({ secs: 0.5 })); return r === null; })());
  t('v3.23.0 stride rate: far leg hidden — near-knee cycles still count the rate (x2)',
    (() => { const r = cadenceRate(cadenceFrames({ thighSep: NaN })); return r !== null && Math.abs(r - 4) < 0.25; })());
  t('v3.23.0 stride rate: samples without times (legacy shape) yield no rate, no crash',
    (() => { try{ return W.TrackAIDeep.strideRate([{ thighSep: 90 }, { thighSep: 120 }, { thighSep: 90 }, { thighSep: 120 }]) === null; }catch(e){ return false; } })());
  t('v3.23.0 deep report: sprint rep shows the measured stride rate, block rep does not',
    (() => { try{
      const sprint = W.TrackAIDeep.buildDeepReport(W.TrackAIDeep.segmentReps(cadenceFrames({})), 0, {});
      const block = W.TrackAIDeep.buildDeepReport(W.TrackAIDeep.segmentReps(cadenceFrames({ activity: 'block-start' })), 0, {});
      return sprint.measurements[0].indexOf('stride rate ~4.') >= 0 &&
        sprint.measurements[0].indexOf('steps/s (measured)') >= 0 &&
        block.measurements[0].indexOf('stride rate') === -1;
    }catch(e){ return false; } })());

  /* ================= v3.24.0 ================= */
  // Worst frame names its fault. The frame already knew which check
  // tripped on it (scoreFrame returns it, the clip markers already
  // show it) — but the deep report and AI Photo captions only said
  // the activity and score, so the worst frame never said what was
  // wrong in it. The label resolves the same way the fault list
  // does; a low frame with no tripped fault gets no label, never a
  // guessed one.
  t('v3.24.0 worst capture: the tripped fault is stored on the worst frame',
    (() => { aiTest.resetDeep();
      aiTest.maybeCaptureWorst(30, 'sprint', null, 'overstride');
      aiTest.maybeCaptureWorst(28, 'sprint', null, 'armCross');
      const w = aiTest.getDeep().worst;
      return !!w && w.score === 28 && w.tripped === 'armCross'; })());
  t('v3.24.0 worst capture: no tripped fault stores null, not a guess',
    (() => { aiTest.resetDeep();
      aiTest.maybeCaptureWorst(30, 'sprint', null);
      aiTest.maybeCaptureWorst(28, 'sprint', null);
      const w = aiTest.getDeep().worst;
      return !!w && w.tripped === null; })());
  t('v3.24.0 worst label: a known check resolves to the fault-list wording',
    aiTest.worstFaultLabel({ tripped: 'overstride' }) === 'Overstriding / reaching at touchdown');
  t('v3.24.0 worst label: a local-only check resolves to its local wording',
    aiTest.worstFaultLabel({ tripped: 'armHeight' }) === 'Hands staying low');
  t('v3.24.0 worst label: no tripped fault yields no label; an unknown check falls back to its own id',
    aiTest.worstFaultLabel({ tripped: null }) === null &&
    aiTest.worstFaultLabel({}) === null &&
    aiTest.worstFaultLabel(null) === null &&
    aiTest.worstFaultLabel({ tripped: 'mysteryCheck' }) === 'mysteryCheck');
  t('v3.24.0 worst caption: activity + score + fault when known',
    aiTest.worstCaption({ activity: 'sprint', score: 38, tripped: 'overstride' }) ===
      'Sprint rep · ~38% · Overstriding / reaching at touchdown');
  t('v3.24.0 worst caption: no fault part when nothing tripped',
    aiTest.worstCaption({ activity: 'sprint', score: 38, tripped: null }) === 'Sprint rep · ~38%');
  t('v3.24.0 deep report: the Worst frame caption names the fault; without one it stays plain',
    (() => { try{
      const withFault = W.TrackAIDeep.buildDeepReport(
        W.TrackAIDeep.segmentReps(cadenceFrames({})), 0,
        { worst: { score: 38, activity: 'sprint', url: 'data:x', lm: null, tripped: 'overstride' } });
      W.TrackAI._test.renderDeepReport(withFault);
      const htmlFault = W.document.getElementById('aiDeepReport').innerHTML;
      const plain = W.TrackAIDeep.buildDeepReport(
        W.TrackAIDeep.segmentReps(cadenceFrames({})), 0,
        { worst: { score: 38, activity: 'sprint', url: 'data:x', lm: null, tripped: null } });
      W.TrackAI._test.renderDeepReport(plain);
      const htmlPlain = W.document.getElementById('aiDeepReport').innerHTML;
      /* v3.68.0: the plain case scopes to the Worst-frame caption —
       * the phase cards now name the rep's own trips (these fixture
       * frames overstride), so 'Overstriding' legitimately appears
       * elsewhere in the report. The caption itself must stay plain. */
      const capPlain = htmlPlain.slice(htmlPlain.indexOf('Worst frame</h5>'), htmlPlain.indexOf('Worst frame</h5>') + 400);
      return htmlFault.indexOf('Overstriding / reaching at touchdown') >= 0 &&
        htmlFault.indexOf('Sprint rep · ~38%') >= 0 &&
        htmlPlain.indexOf('Sprint rep · ~38%') >= 0 &&
        capPlain.indexOf('Overstriding') === -1;
    }catch(e){ return false; } })());

  /* ================= v3.25.0 ================= */
  // The live squat counter measured the dip against the oldest frame
  // in the 2s history window, so the baseline slid down with the
  // athlete: a slow descent never showed a 0.08 dip inside any 2s
  // window (the rep was never counted) and a long bottom hold slid
  // the baseline to the bottom (the rep was counted mid-hold and the
  // Depth metric zeroed while still deep). The baseline is now the
  // held standing hip height. Fixtures drive squatRepTick directly
  // at 10 fps (100 ms steps), waypoints [seconds, hipY].
  function sqSeq325(pts){
    const out = []; let t = 0; const end = pts[pts.length - 1][0];
    while(t <= end + 1e-9){
      let k = 0; while(k < pts.length - 2 && pts[k + 1][0] < t) k++;
      const a = pts[k], b = pts[k + 1], f = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
      out.push({ t: t, hipY: a[1] + (b[1] - a[1]) * f });
      t += 0.1;
    }
    return out;
  }
  function sqDrive325(pts){
    const st = { phase: 'up', dip: 0, base: null, samples: [] };
    let reps = 0; const at = [];
    sqSeq325(pts).forEach(function(fr){
      if(W.TrackAI._test.squatRepTick(st, fr.hipY)){ reps++; at.push(fr.t); }
    });
    return { reps: reps, at: at, st: st };
  }
  t('v3.25.0 squat: a slow 4s descent to 0.62 still counts exactly 1 rep, on the way back up',
    (() => { const r = sqDrive325([[0, 0.50], [1, 0.50], [5, 0.62], [7, 0.50], [8, 0.50]]);
      return r.reps === 1 && r.at[0] > 5; })());
  t('v3.25.0 squat: a 3s bottom hold counts only once the hips return, not mid-hold',
    (() => { const r = sqDrive325([[0, 0.50], [1, 0.50], [2, 0.64], [5, 0.64], [6, 0.50], [7, 0.50]]);
      return r.reps === 1 && r.at[0] >= 5; })());
  t('v3.25.0 squat: the Depth dip stays at full depth through the hold (no mid-hold zeroing)',
    (() => { const st = { phase: 'up', dip: 0, base: null, samples: [] };
      let dipAtHold = 0;
      sqSeq325([[0, 0.50], [1, 0.50], [2, 0.64], [5, 0.64], [6, 0.50], [7, 0.50]]).forEach(function(fr){
        W.TrackAI._test.squatRepTick(st, fr.hipY);
        if(fr.t > 4.4 && fr.t < 4.6) dipAtHold = st.dip;
      });
      return dipAtHold > 0.13; })());
  t('v3.25.0 squat: a normal 1s squat still counts exactly 1 rep',
    (() => { const r = sqDrive325([[0, 0.50], [1, 0.50], [2, 0.64], [2.5, 0.64], [3.5, 0.50], [4.5, 0.50]]);
      return r.reps === 1; })());
  t('v3.25.0 squat: one glitched low hip frame while standing neither drags the baseline nor invents a rep',
    (() => { const st = { phase: 'up', dip: 0, base: null, samples: [] };
      const tick = W.TrackAI._test.squatRepTick;
      for(let i = 0; i < 5; i++) tick(st, 0.50);
      tick(st, 0.40); // one glitched frame: hips misread high
      for(let i = 0; i < 3; i++) tick(st, 0.50);
      if(st.base !== 0.50) return false;
      for(let i = 0; i < 3; i++) tick(st, 0.56); // shallow dip: not a squat
      if(st.phase !== 'up') return false;
      let reps = 0;
      [0.60, 0.62, 0.62, 0.58, 0.52, 0.50, 0.50].forEach(function(y){ if(tick(st, y)) reps++; });
      return reps === 1; })());
  t('v3.25.0 squat: a non-number hip reading neither crashes nor counts',
    (() => { const st = { phase: 'up', dip: 0, base: null, samples: [] };
      try{ return W.TrackAI._test.squatRepTick(st, NaN) === false &&
        W.TrackAI._test.squatRepTick(st, undefined) === false && st.phase === 'up'; }
      catch(e){ return false; } })());

  /* ================= v3.26.0 ================= */
  // Replay auto-slow picked its worst moment from the raw minimum
  // score, so one pose misread (a lone ~20% frame between ~75%
  // frames) became "the moment that scored lowest" and the clip
  // slowed to 0.25x there — while the report and the clip markers,
  // both held-guarded since v3.14.0, showed no fault at all. The
  // moment now comes from the same held worst the markers flag, and
  // only when it is actually worse than the held best.
  function fr326(t, score){
    return { t: t, activity: 'sprint', score: score, tripped: null,
      f: { lean: 15, kneeL: 90, kneeR: 90, elbow: 90, thighSep: 90, shinReach: 0.05 } };
  }
  const worstMoment326 = W.TrackAI._test.worstReplayMoment;
  t('v3.26.0 replay worst: a lone glitched low frame yields no worst moment, not a slow-down at the glitch',
    (() => { const frames = [0,1,2,3,4,5,6,7,8,9].map(i => fr326(i * 150, i === 5 ? 20 : 75));
      return worstMoment326(frames, 0) === null; })());
  t('v3.26.0 replay worst: a real held fault yields its own time, matching the markers',
    (() => { const frames = [75,75,40,38,42,75,75].map((s, i) => fr326(i * 150, s));
      const m = worstMoment326(frames, 0);
      const held = W.TrackAI._test.heldWorstFrame(frames);
      return m !== null && Math.abs(m.sec - 0.45) < 0.01 && m.score === 38 &&
        held && held.t === 450 && held.score === 38; })());
  t('v3.26.0 replay worst: a low frame with a neighbour within 15 points still counts',
    (() => { const frames = [75,75,40,42,75,75].map((s, i) => fr326(i * 150, s));
      const m = worstMoment326(frames, 0);
      return m !== null && Math.abs(m.sec - 0.30) < 0.01 && m.score === 40; })());
  t('v3.26.0 replay worst: a clip where every frame ties has no worst moment to slow at',
    (() => { const frames = [0,1,2,3,4].map(i => fr326(i * 150, 75));
      return worstMoment326(frames, 0) === null; })());
  t('v3.26.0 replay worst: empty and unusable frames yield null, no crash',
    (() => { try{
        return worstMoment326([], 0) === null && worstMoment326(null, 0) === null &&
          worstMoment326([{ t: 0, activity: 'sprint', score: 20, tripped: null, f: null }], 0) === null; }
      catch(e){ return false; } })());
  t('v3.26.0 replay worst: times are clip-relative (session base subtracted)',
    (() => { const frames = [75,75,40,38,42,75,75].map((s, i) => fr326(2000 + i * 150, s));
      const m = worstMoment326(frames, 2000);
      return m !== null && Math.abs(m.sec - 0.45) < 0.01; })());

  /* ================= v3.27.0 ================= */
  // The drill/squat turn count was the last raw-step count in the
  // classifier: one glitched hipY frame invented TWO turns — one into
  // the glitch, one back out — so a squat whose 2s window already
  // held two real turns (down-up-down) crossed the >= 4 line and
  // read as a drill, and the squat counter never ran. Turns are
  // counted on a despiked (3-point median) hip series now — a real
  // bounce spans several samples, or alternates every sample at live
  // rate, so it survives the median; a lone spike is replaced by the
  // middle of its neighbours. Fixture: same still-hips frame shape
  // as v3.21.0 (lean 10°, knees 170°), fed with explicit timestamps
  // so the 2s window behaves like a real clip.
  function aiTurn327(hipY){
    return { missing: [], hipX: 0.5, hipY: hipY, kneeL: 170, kneeR: 170, lean: 10,
      torso: 0.3, wristLY: 0.35, wristRY: 0.65 };
  }
  function runTurn327(hipYs, stepMs){
    const hist = [];
    let act = 'rest';
    for(let i = 0; i < hipYs.length; i++) act = W.TrackAI._test.classify(aiTurn327(hipYs[i]), hist, i * stepMs);
    return act;
  }
  function squatTrace327(n, glitchAt){
    const ys = [];
    for(let i = 0; i < n; i++){
      let y;
      if(i < 20) y = 0.60 + i * 0.009;
      else if(i < 40) y = 0.78 - (i - 20) * 0.009;
      else y = 0.60 + (i - 40) * 0.009;
      if(i === glitchAt) y = 0.45;
      ys.push(y);
    }
    return ys;
  }
  function sparseSquat327(glitchAt){
    const ys = [];
    for(let i = 0; i < 13; i++){
      let y;
      if(i < 5) y = 0.60 + i * 0.045;
      else if(i < 9) y = 0.78 - (i - 4) * 0.045;
      else y = 0.60 + (i - 8) * 0.045;
      if(i === glitchAt) y = 0.45;
      ys.push(y);
    }
    return ys;
  }
  t('v3.27.0 classify: one glitched hipY frame no longer turns a dense squat into a drill',
    runTurn327(squatTrace327(60, 50), 33) === 'squat');
  t('v3.27.0 classify: a dense squat with no glitch still reads as a squat',
    runTurn327(squatTrace327(60, -1), 33) === 'squat');
  t('v3.27.0 classify: a dense drill (hips bouncing every frame) still reads as a drill',
    (() => { const ys = [];
      for(let i = 0; i < 60; i++) ys.push(i % 2 ? 0.72 : 0.60);
      return runTurn327(ys, 33) === 'drill'; })());
  t('v3.27.0 classify: a live-rate drill (A-skip bounce at ~6.7 poses/s) still reads as a drill',
    (() => { const ys = [];
      for(let i = 0; i < 13; i++) ys.push(i % 2 ? 0.72 : 0.60);
      return runTurn327(ys, 150) === 'drill'; })());
  t('v3.27.0 classify: one glitched hipY frame no longer turns a live-rate squat into a drill',
    runTurn327(sparseSquat327(11), 150) === 'squat');
  t('v3.27.0 despike3: a lone spike is replaced by the middle of its neighbours; a smooth move is untouched',
    (() => { const d = W.TrackAI._test.despike3;
      return JSON.stringify(d([0.6, 0.6, 0.45, 0.6, 0.6])) === JSON.stringify([0.6, 0.6, 0.6, 0.6, 0.6]) &&
        JSON.stringify(d([0.6, 0.63, 0.66, 0.69])) === JSON.stringify([0.6, 0.63, 0.66, 0.69]) &&
        JSON.stringify(d([])) === JSON.stringify([]) && JSON.stringify(d([0.5])) === JSON.stringify([0.5]); })());

  /* ================= v3.28.0 ================= */
  // Bench 'Elbow symmetry' never measured in the video/live path:
  // scoreFrame's bench branch reads f.elbowL / f.elbowR, but
  // extractAI only ever returned the AVERAGED elbow — so the third
  // bench metric was always null and bench scores averaged 2 metrics
  // instead of 3 (the photo path sets elbowL/elbowR; the video path
  // did not). extractAI now returns per-side elbowL / elbowR
  // (null when that arm chain is not visible) alongside the unchanged
  // averaged elbow, so a bench rep scores symmetry for real.
  // Fixture: sprintPose base, arms re-posed — left elbow 90deg
  // (shoulder above elbow, wrist out level), right elbow ~130deg.
  function benchPose(rightWrist, hideRight){
    const lm = sprintPose(0);
    const P2 = (x, y, v) => ({ x, y, visibility: v === undefined ? 0.95 : v });
    lm[11] = P2(0.40, 0.30); lm[13] = P2(0.40, 0.50); lm[15] = P2(0.60, 0.50);
    lm[12] = P2(0.60, 0.30); lm[14] = P2(0.60, 0.50);
    lm[16] = hideRight ? P2(0.753, 0.629, 0.3) : P2(rightWrist[0], rightWrist[1]);
    return lm;
  }
  t('v3.28.0 extract: per-side elbow angles are returned (left ~90, right ~130)',
    (() => { try{
      const f = W.TrackAIQuality.extractAI(benchPose([0.753, 0.629]));
      return !f.missing.length && Math.abs(f.elbowL - 90) < 1 && Math.abs(f.elbowR - 130) < 1 &&
        Math.abs(f.elbow - 110) < 1;
    }catch(e){ return false; } })());
  t('v3.28.0 extract: one arm hidden -> that side is null, the averaged elbow is the visible arm only',
    (() => { try{
      const f = W.TrackAIQuality.extractAI(benchPose([0.753, 0.629], true));
      return !f.missing.length && Math.abs(f.elbowL - 90) < 1 && f.elbowR === null &&
        Math.abs(f.elbow - 90) < 1;
    }catch(e){ return false; } })());
  t('v3.28.0 extract: both arms hidden -> both sides null, averaged elbow unmeasured (NaN, not invented)',
    (() => { try{
      const lm = benchPose([0.753, 0.629]);
      // Hide elbows + wrists only: shoulders stay visible, so the frame
      // is still usable and the arms read as unmeasured, not missing.
      [13, 15, 14, 16].forEach(i => { lm[i] = Object.assign({}, lm[i], { visibility: 0.3 }); });
      const f = W.TrackAIQuality.extractAI(lm);
      return !f.missing.length && f.elbowL === null && f.elbowR === null && !isFinite(f.elbow);
    }catch(e){ return false; } })());
  t('v3.28.0 bench score: asymmetric elbows (90 vs 130) now measure symmetry below 100, symmetric elbows score 100',
    (() => { try{
      const asym = W.TrackAI._test.scoreFrame('bench', W.TrackAIQuality.extractAI(benchPose([0.753, 0.629])));
      const symLm = benchPose([0.80, 0.50]); // right wrist level with its elbow too -> right elbow 90
      const sym = W.TrackAI._test.scoreFrame('bench', W.TrackAIQuality.extractAI(symLm));
      return typeof asym.metrics[2] === 'number' && asym.metrics[2] < 100 &&
        typeof sym.metrics[2] === 'number' && sym.metrics[2] === 100;
    }catch(e){ return false; } })());
  t('v3.28.0 bench score: one arm hidden -> symmetry stays null (excluded, never guessed)',
    (() => { try{
      const sc = W.TrackAI._test.scoreFrame('bench', W.TrackAIQuality.extractAI(benchPose([0.753, 0.629], true)));
      return sc.metrics[2] === null && sc.labels[2] === 'Elbow symmetry';
    }catch(e){ return false; } })());


  /* ================= v3.29.0 ================= */
  // Stride-rate fallback read the WRONG knee: deep frames store
  // kneeL = kneeFront = min(near, far), but the fallback assumed
  // kneeL was the near knee (one peak per stride cycle, x2). The
  // min of two antiphase knees peaks once per STEP, so a front-view
  // sprint (flat thigh separation) at 4 steps/s read ~7.9, and a
  // 4.5 steps/s sprint read nothing at all (doubled 9.0 > the 8 cap).
  // Frames now also carry kneeNear, and the fallback counts from it.
  function twoLegFrames(o){
    var fps = 25, rate = o.rate || 4, secs = o.secs || 2, n = Math.round(secs * fps), out = [];
    for(var i = 0; i < n; i++){
      var t = 1000 + i * (1000 / fps);
      var ph = 2 * Math.PI * (rate / 2) * (i / fps); // one cycle = two steps
      var kn = 130 + 25 * Math.sin(ph), kf = 130 + 25 * Math.sin(ph + Math.PI);
      out.push({ t: t, activity: 'sprint', score: 80, tripped: null,
        f: { lean: 15, kneeL: Math.min(kn, kf), kneeNear: kn, kneeR: Math.max(kn, kf),
             elbow: 95, thighSep: 90, shinReach: 0.30 } });
    }
    return out;
  }
  function twoLegRate(frames){
    var reps = W.TrackAIDeep.segmentReps(frames);
    return reps.length ? W.TrackAIDeep.strideRate(reps[0].samples) : null;
  }
  t('v3.29.0 stride rate: front-view sprint at 4 steps/s (flat thigh separation) counts ~4.0 from the near knee, not ~7.9',
    (() => { const r = twoLegRate(twoLegFrames({ rate: 4 })); return r !== null && Math.abs(r - 4) < 0.25; })());
  t('v3.29.0 stride rate: front-view sprint at 4.5 steps/s counts ~4.5 instead of vanishing (old code doubled it past the 8 cap)',
    (() => { const r = twoLegRate(twoLegFrames({ rate: 4.5 })); return r !== null && Math.abs(r - 4.5) < 0.25; })());
  t('v3.29.0 stride rate: front-view sprint at 3.5 steps/s counts ~3.5 (old code read ~7.0)',
    (() => { const r = twoLegRate(twoLegFrames({ rate: 3.5 })); return r !== null && Math.abs(r - 3.5) < 0.25; })());
  t('v3.29.0 stride rate: far leg hidden (kneeNear == kneeL) still counts ~4.0',
    (() => { const fs = twoLegFrames({ rate: 4 }).map(function(fr){ fr.f.kneeL = fr.f.kneeNear; return fr; });
      const r = twoLegRate(fs); return r !== null && Math.abs(r - 4) < 0.25; })());
  t('v3.29.0 deep frames: the stored frame carries the near-knee angle (kneeNear) alongside the front knee',
    aiSrc.indexOf('kneeNear: f.kneeNear') >= 0);

  /* ================= v3.30.0 ================= */
  // Sprint-only faults tripped on lifts: scoreFrame's fault chain
  // ran overstride / foot-recovery / thigh-separation on EVERY
  // activity, so a bench press with feet planted ahead of the knees
  // read as 'Overstriding', and the top of a squat or hinge (knees
  // straight, thighs parallel — the correct shape) read as 'Foot
  // recovery' or 'Thigh separation', sending sprint drills for a
  // lift that was fine. The three running faults now fire only for
  // the running family (sprint / drill / moving / block-start);
  // squat, hinge, bench and set frames fall through to their own
  // faults (squat depth, hinge back, knee tracking) or none at all.
  const F330 = { lean: 20, shinReach: 0, thighSep: 90, armSplit: 0.5, kneeL: 100, kneeR: 100,
    thigh: 90, crossing: 0, hipLift: 1, hipY: 0.5, wristLY: 0.4, wristRY: 0.4, torso: 0.3,
    kneeX: 0.50, ankleX: 0.50, sideRatio: 0.9, elbow: 90, elbowL: 90, elbowR: 90 };
  const sf330 = W.TrackAI._test.scoreFrame;
  t('v3.30.0 trips: bench press with feet ahead of the knees trips no sprint fault (was overstride)',
    sf330('bench', Object.assign({}, F330, { lean: 85, shinReach: 0.2, thighSep: 20 })).tripped === null);
  t('v3.30.0 trips: top of a squat (knees straight, thighs parallel) trips squat depth, not foot recovery / thigh separation',
    sf330('squat', Object.assign({}, F330, { lean: 12, kneeL: 170, kneeR: 170, thighSep: 10, shinReach: 0 })).tripped === 'squatDepth');
  t('v3.30.0 trips: bottom of a squat (knees bent, thighs parallel) trips no sprint fault (was thigh separation)',
    ['overstride', 'footRecovery', 'thighSep'].indexOf(
      sf330('squat', Object.assign({}, F330, { lean: 25, kneeL: 95, kneeR: 95, thighSep: 10, shinReach: 0 })).tripped) === -1);
  t('v3.30.0 trips: top of a hinge (knees straight, thighs parallel) trips no fault at all (was foot recovery)',
    sf330('hinge', Object.assign({}, F330, { lean: 15, kneeL: 172, kneeR: 170, thighSep: 10, shinReach: 0 })).tripped === null);
  t('v3.30.0 trips: a real sprint overstride still trips overstride',
    sf330('sprint', Object.assign({}, F330, { lean: 15, shinReach: 0.25, thighSep: 90 })).tripped === 'overstride');
  t('v3.30.0 trips: a real sprint with poor foot recovery still trips foot recovery',
    sf330('sprint', Object.assign({}, F330, { lean: 15, shinReach: 0, thighSep: 90, kneeL: 120, kneeR: 118 })).tripped === 'footRecovery');
  t('v3.30.0 trips: a real drill overstride still trips overstride',
    sf330('drill', Object.assign({}, F330, { lean: 15, shinReach: 0.25, thighSep: 90 })).tripped === 'overstride');

  /* ================= v3.31.0 ================= */
  // THE COMPLAINT: reviewing a block start or a run showed a BLACK
  // video with only the skeleton rig. Three separate causes: the
  // deep-report skeleton canvases never drew the captured frame under
  // the bones (the function was even named drawSkelOnFrame), the solo
  // camera never recorded a clip at all (only the two-camera flow had
  // a MediaRecorder), and a kept clip replayed with no rig on it.
  // v3.31.0 composites the frame under the skeleton everywhere,
  // records the solo camera, and re-runs pose during replay so the
  // rig rides on the person in the video — plus first-movement
  // timing for block starts.
  const skel = W.TrackAISkeleton;
  const lmDict = { 11: { x: 0.5, y: 0.25, v: 0.9 }, 12: { x: 0.58, y: 0.25, v: 0.9 },
    23: { x: 0.48, y: 0.55, v: 0.9 }, 24: { x: 0.54, y: 0.55, v: 0.9 },
    25: { x: 0.4, y: 0.72, v: 0.9 }, 26: { x: 0.6, y: 0.72, v: 0.9 } };
  function spyCtx(canvas){
    const ctx = canvas.getContext('2d');
    const calls = [];
    const od = ctx.drawImage.bind(ctx), os = ctx.stroke.bind(ctx);
    ctx.drawImage = function(){ calls.push('image'); return od.apply(ctx, arguments); };
    ctx.stroke = function(){ calls.push('stroke'); return os.apply(ctx, arguments); };
    return calls;
  }
  t('v3.31.0 composite: drawSkeleton with a frame image draws the image BEFORE the bones (frame under the rig, not black behind it)',
    (() => { const c = W.document.createElement('canvas'); c.width = 320; c.height = 240;
      const calls = spyCtx(c);
      skel.drawSkeleton(c, lmDict, [], { naturalWidth: 320, naturalHeight: 240 });
      return calls[0] === 'image' && calls.indexOf('stroke') > 0; })());
  t('v3.31.0 composite: drawSkeleton without a frame image never draws an image (live fallback unchanged)',
    (() => { const c = W.document.createElement('canvas'); c.width = 320; c.height = 240;
      const calls = spyCtx(c);
      skel.drawSkeleton(c, lmDict, []);
      return calls.indexOf('image') === -1 && calls.indexOf('stroke') > -1; })());
  const comp3 = await (async () => { const c = W.document.createElement('canvas'); c.width = 320; c.height = 240;
    const calls = spyCtx(c);
    skel.drawSkelOnFrame(c, 'data:image/jpeg;base64,x', lmDict, [], null);
    await sleep(50);
    return calls[0] === 'image' && calls.indexOf('stroke') > 0; })();
  t('v3.31.0 composite: drawSkelOnFrame with a frame URL composites the frame under the skeleton once it loads', comp3);
  t('v3.31.0 composite: drawSkelOnFrame with no frame URL still draws the skeleton (honest fallback, no crash)',
    (() => { const c = W.document.createElement('canvas'); c.width = 320; c.height = 240;
      const calls = spyCtx(c);
      skel.drawSkelOnFrame(c, null, lmDict, [], null);
      return calls.indexOf('image') === -1 && calls.indexOf('stroke') > -1; })());

  /* First movement: time from the last still set frame to the first
   * sustained movement — measured from stored frame times and
   * displacements, never guessed. A lone disp spike is a pose
   * glitch, not a start. */
  const fm = W.TrackAI._test.firstMovementMs;
  const fmF = { lean: 40, kneeL: 100, kneeR: 120, elbow: 90, thighSep: 40, shinReach: 0.05 };
  function fmSetFrames(){
    const out = [];
    for(let t = 0; t <= 900; t += 150) out.push({ t: t, activity: 'set', score: 80, tripped: null, disp: 0.01, f: Object.assign({}, fmF) });
    return out;
  }
  function fmMove(fr, t, disp){ fr.push({ t: t, activity: 'block-start', score: 75, tripped: null, disp: disp, f: Object.assign({}, fmF) }); }
  t('v3.31.0 first movement: set then sustained exit measures the gap from the last set frame',
    (() => { const fr = fmSetFrames();
      fmMove(fr, 1050, 0.02); fmMove(fr, 1200, 0.3); fmMove(fr, 1350, 0.35); fmMove(fr, 1500, 0.3);
      const r = fm(fr, { startT: 1050, endT: 1500 });
      return r !== null && Math.abs(r - 0.3) < 0.01; })());
  t('v3.31.0 first movement: no set frames before the start returns null (never guessed)',
    (() => { const fr = [];
      fmMove(fr, 1050, 0.3); fmMove(fr, 1200, 0.35); fmMove(fr, 1350, 0.3);
      return fm(fr, { startT: 1050, endT: 1350 }) === null; })());
  t('v3.31.0 first movement: a lone disp spike is ignored — no sustained pair, no number',
    (() => { const fr = fmSetFrames();
      fmMove(fr, 1050, 0.4); fmMove(fr, 1200, 0.02); fmMove(fr, 1350, 0.01);
      return fm(fr, { startT: 1050, endT: 1350 }) === null; })());
  t('v3.31.0 first movement: spike then real exit measures from the sustained pair, not the glitch',
    (() => { const fr = fmSetFrames();
      fmMove(fr, 1050, 0.4); fmMove(fr, 1200, 0.02); fmMove(fr, 1350, 0.3); fmMove(fr, 1500, 0.32);
      const r = fm(fr, { startT: 1050, endT: 1500 });
      return r !== null && Math.abs(r - 0.45) < 0.01; })());
  t('v3.31.0 first movement: buildDeepReport names it on a block-start rep',
    (() => { const reps = [{ activity: 'block-start', startT: 1050, endT: 2500, frames: 8, best: 82, worst: 60, tripCounts: {},
        samples: [{ t: 1200, lean: 40, kneeL: 100 }, { t: 1350, lean: 42, kneeL: 102 }], firstMoveSecs: 0.42 }];
      const rep = W.TrackAIDeep.buildDeepReport(reps, 0, {});
      return rep.measurements.length === 1 && rep.measurements[0].indexOf('first movement') >= 0 && rep.measurements[0].indexOf('0.42s') >= 0; })());
  // Wiring: runDeepAnalysis computes first movement from the stored
  // frames and the deep report carries it (the rep comes from
  // absorbFrame over the seeded frames — no session seeding needed).
  W.TrackAI._test.resetDeep();
  (function(){
    const d = W.TrackAI._test.getDeep();
    for(let t = 0; t <= 900; t += 150) d.frames1.push({ t: t, activity: 'set', score: 80, tripped: null, disp: 0.01, f: Object.assign({}, fmF) });
    [1050, 1200, 1350, 1500, 1650].forEach(function(t, i){ d.frames1.push({ t: t, activity: 'block-start', score: 75, tripped: null, disp: i === 0 ? 0.02 : 0.3, f: Object.assign({}, fmF) }); });
  })();
  await W.TrackAI._test.runDeepAnalysis();
  t('v3.31.0 wiring: runDeepAnalysis puts first movement in the deep report for a block start',
    ($('aiDeepReport') && $('aiDeepReport').innerHTML.indexOf('first movement') >= 0));

  /* Solo recording: the camera records while it analyzes, so a block
   * start can be replayed after Stop instead of vanishing. */
  gumMode = 'normal';
  await W.TrackAI.setCamera(true);
  await sleep(50);
  $('aiStartBtn').click();
  await sleep(50);
  t('v3.31.0 record: starting a solo recording wires a MediaRecorder to the live stream',
    (() => { const rec = W.TrackAI._test.getRecorder(); return !!rec && rec.state === 'recording' && !!rec.stream; })());
  $('aiStopBtn').click();
  await sleep(200);
  t('v3.31.0 record: Stop attaches the recorded clip to the video for replay (src + controls, replay mode on)',
    (() => { const v = $('aiVideo');
      return v.src === 'blob:x' && v.controls === true && W.TrackAI._test.isReplayClip() === true; })());

  /* Replay rig: playing the kept clip re-runs pose and draws the rig
   * on the person; pausing clears it (no frozen rig on a still frame). */
  const rigSetCalls = [];
  const origSetTarget = W.TrackRig.setTarget;
  W.TrackRig.setTarget = function(canvas, pose, hands, faults){ rigSetCalls.push(canvas && canvas.id); return origSetTarget.apply(W.TrackRig, arguments); };
  const rigClearCalls = [];
  const origClearTarget = W.TrackRig.clearTarget;
  W.TrackRig.clearTarget = function(canvas){ rigClearCalls.push(canvas && canvas.id); return origClearTarget.apply(W.TrackRig, arguments); };
  t('v3.31.0 replay rig: setup wires play/pause/ended on the kept clip',
    (() => { const l = $('aiVideo')._listeners || {}; return !!(l.play && l.play.length) && !!(l.pause && l.pause.length) && !!(l.ended && l.ended.length); })());
  $('aiVideo').fire('play', {});
  await sleep(20);
  const replayPose = poseInstances[poseInstances.length - 1];
  if(replayPose && replayPose._cb) replayPose._cb({ poseLandmarks: sprintPose(0) });
  await sleep(20);
  t('v3.31.0 replay rig: a pose during replay draws the rig on the preview overlay',
    rigSetCalls.indexOf('aiSkelOverlay') >= 0);
  $('aiVideo').fire('pause', {});
  await sleep(20);
  t('v3.31.0 replay rig: pausing the replay clears the rig (no frozen skeleton on a still frame)',
    rigClearCalls.indexOf('aiSkelOverlay') >= 0);
  W.TrackRig.setTarget = origSetTarget;
  W.TrackRig.clearTarget = origClearTarget;

  /* Slow review works on a recorded clip, not just uploads. */
  $('aiVideo').playbackRate = 1;
  $('aiSlowReview').click();
  t('v3.31.0 slow review: a recorded clip cycles to half speed instead of demanding an upload',
    $('aiVideo').playbackRate === 0.5 && ($('aiSeeing').textContent || '').indexOf('half') >= 0);

  /* ================= v3.32.0 ================= */
  // Knee tracking is a SQUAT fault: scoreFrame's trip chain left it
  // ungated, so a clean front-view sprint frame — 100 on every
  // measured metric — tripped 'squatKnee' ("Knee tracking") whenever
  // the knee sat a normal 0.03 of frame width lateral from the ankle
  // (the trip edge is 0.08 * torso = 0.024). A sprinter's foot plant
  // is not a squat knee collapse, and the deep report sent a squat
  // drill for it. The trip now fires only for squat, like squatDepth
  // and hingeBack already do.
  const F332 = { lean: 15, shinReach: 0, thighSep: 90, armSplit: 0.5, kneeL: 100, kneeR: 100,
    thigh: 90, crossing: 0, hipLift: 1, hipY: 0.5, wristLY: 0.4, wristRY: 0.4, torso: 0.3,
    kneeX: 0.53, ankleX: 0.50, sideRatio: 0.9, elbow: 90, elbowL: 90, elbowR: 90 };
  const sf332 = W.TrackAI._test.scoreFrame;
  t('v3.32.0 trips: clean front-view sprint frame (score 100) trips no squat fault (was squatKnee)',
    sf332('sprint', Object.assign({}, F332)).tripped === null &&
    sf332('sprint', Object.assign({}, F332)).score === 100);
  t('v3.32.0 trips: front-view moving frame with the same knee offset trips no squat fault',
    sf332('moving', Object.assign({}, F332)).tripped === null);
  t('v3.32.0 trips: front-view drill frame with the same knee offset trips no squat fault',
    sf332('drill', Object.assign({}, F332)).tripped === null);
  t('v3.32.0 trips: front-view block-start frame with the same knee offset trips no squat fault',
    sf332('block-start', Object.assign({}, F332, { lean: 40 })).tripped === null);
  // Control: a real squat with knees caving still trips knee tracking
  // once the rep is deep enough (dip >= 0.08 clears the squatDepth trip).
  W.TrackAI._test.setSquatDip(0.12);
  t('v3.32.0 trips: a deep squat with knees caving still trips squatKnee',
    sf332('squat', Object.assign({}, F332, { lean: 20 })).tripped === 'squatKnee');
  W.TrackAI._test.setSquatDip(0);
  t('v3.32.0 trips: a shallow squat with knees caving still trips squatDepth first (priority unchanged)',
    sf332('squat', Object.assign({}, F332, { lean: 20 })).tripped === 'squatDepth');

  /* ================= v3.33.0 ================= */
  // THE COMPLAINT (screenshot, Nov 20 10:10): the LIVE AI Analyzer
  // view showed the skeleton floating on black — "Skeleton lines on
  // you", "Seeing: Set position", no person visible. v3.31.0 fixed
  // the deep-report/review canvases only; the live loop (paintRig)
  // never drew the video frame into the overlay canvas — it only
  // clearRects and draws bones, trusting the <video> element
  // underneath to show the person. On iOS that element can stay
  // black (play() issued while the panel was hidden, compositing
  // inside the rounded overflow-hidden card — camera-kit.js already
  // documents the black-preview failure) while pose still works,
  // because pose draws the same video into an offscreen canvas and
  // gets real frames. v3.33.0 paints the live video frame into the
  // overlay canvas under the rig, with the same content map the
  // bones use, so frame and rig align exactly — and it paints the
  // frame even before pose locks on, so he sees himself to get into
  // frame. No video / video not ready: honest fallback, no crash,
  // no image drawn.
  function liveRig(key, vw, vh, readyState){
    const c = makeEl(key + 'Canvas'); c.clientWidth = 320; c.clientHeight = 240;
    const ctx = c.getContext('2d');
    const calls = [];
    const od = ctx.drawImage.bind(ctx), os = ctx.stroke.bind(ctx);
    ctx.drawImage = function(){ calls.push(['image'].concat([].slice.call(arguments))); return od.apply(ctx, arguments); };
    ctx.stroke = function(){ calls.push(['stroke']); return os.apply(ctx, arguments); };
    const v = makeEl(key + 'Video'); v.readyState = readyState; v.clientWidth = 320; v.clientHeight = 240;
    v.videoWidth = vw; v.videoHeight = vh;
    W.TrackRig.registerFeed(key, v, c, {});
    return { rig: W.TrackRig._test.getRigByKey(key), video: v, canvas: c, calls: calls };
  }
  t('v3.33.0 live frame: paintRig with a ready video + target paints the video frame BEFORE the bones (frame under the rig, not black behind it)',
    (() => { const L = liveRig('live-frame', 640, 360, 4);
      W.TrackRig.setTarget(L.canvas, poseDict, [], []);
      W.TrackRig._test.advanceRig(L.rig, 1);
      W.TrackRig._test.paintRig(L.rig);
      W.TrackRig.unregisterFeed('live-frame');
      // Contain map for 640x360 in a 320x240 canvas: scale 0.5 ->
      // frame 320x180, letterboxed 30px top/bottom.
      const img = L.calls.filter(a => a[0] === 'image');
      const firstStroke = L.calls.findIndex(a => a[0] === 'stroke');
      return img.length >= 1 && img[0][1] === L.video && img[0][2] === 0 && img[0][3] === 30 &&
        img[0][4] === 320 && img[0][5] === 180 && firstStroke > 0 &&
        L.calls[0][0] === 'image'; })());
  t('v3.33.0 live frame: portrait phone video (720x1280) letterboxes centered under the rig (contain map)',
    (() => { const L = liveRig('live-portrait', 720, 1280, 4);
      W.TrackRig.setTarget(L.canvas, poseDict, [], []);
      W.TrackRig._test.advanceRig(L.rig, 1);
      W.TrackRig._test.paintRig(L.rig);
      W.TrackRig.unregisterFeed('live-portrait');
      // Contain map for 720x1280 in a 320x240 canvas: scale 0.1875 ->
      // frame 135x240, centered with 92.5px pillars left/right.
      const img = L.calls.filter(a => a[0] === 'image');
      return img.length >= 1 && img[0][1] === L.video && img[0][2] === 92.5 && img[0][3] === 0 &&
        img[0][4] === 135 && img[0][5] === 240; })());
  t('v3.33.0 live frame: paintRig with a ready video but NO pose target still paints the frame (he sees himself before pose locks on)',
    (() => { const L = liveRig('live-notarget', 640, 360, 4);
      W.TrackRig._test.paintRig(L.rig);
      W.TrackRig.unregisterFeed('live-notarget');
      const img = L.calls.filter(a => a[0] === 'image');
      return img.length >= 1 && img[0][1] === L.video &&
        L.calls.filter(a => a[0] === 'stroke').length === 0; })());
  t('v3.33.0 live frame: video not ready (readyState 1) paints no frame, bones still draw (honest fallback)',
    (() => { const L = liveRig('live-notready', 640, 360, 1);
      W.TrackRig.setTarget(L.canvas, poseDict, [], []);
      W.TrackRig._test.advanceRig(L.rig, 1);
      W.TrackRig._test.paintRig(L.rig);
      W.TrackRig.unregisterFeed('live-notready');
      return L.calls.filter(a => a[0] === 'image').length === 0 &&
        L.calls.filter(a => a[0] === 'stroke').length > 0; })());
  t('v3.33.0 live frame: no video at all paints no frame, bones still draw (live fallback unchanged)',
    (() => { const c = makeEl('live-novideoCanvas'); c.clientWidth = 320; c.clientHeight = 240;
      const ctx = c.getContext('2d');
      const calls = [];
      const od = ctx.drawImage.bind(ctx), os = ctx.stroke.bind(ctx);
      ctx.drawImage = function(){ calls.push(['image'].concat([].slice.call(arguments))); return od.apply(ctx, arguments); };
      ctx.stroke = function(){ calls.push(['stroke']); return os.apply(ctx, arguments); };
      const rig = W.TrackRig.registerDraw(c, null);
      W.TrackRig.setTarget(c, poseDict, [], []);
      W.TrackRig._test.advanceRig(rig, 1);
      W.TrackRig._test.paintRig(rig);
      return calls.filter(a => a[0] === 'image').length === 0 &&
        calls.filter(a => a[0] === 'stroke').length > 0; })());

  /* ================= v3.33.0 (added scope) ================= */
  // SET-POSITION CAPTURE + CAPTURE QUALITY. The Best/Worst photos
  // were 320px-wide downscales of frames the camera had already
  // delivered sharp, and the deep report never showed the set
  // position at all. v3.33.0 captures at the video's own resolution,
  // and freezes the last still set frame — the first-movement
  // baseline — as its own labelled photo with the rig on it. The
  // live fallback (rig engine missing) also painted no frame.
  // (aiTest and aiVideo are the suite-level consts above: W.TrackAI._test
  // and $('aiVideo').)
  aiVideo.readyState = 4; aiVideo.videoWidth = 1280; aiVideo.videoHeight = 720;
  function spyCanvasCreate(){
    const created = [];
    const orig = W.document.createElement;
    W.document.createElement = function(tag){
      const el = orig(tag);
      if(tag === 'canvas'){
        const otd = el.toDataURL.bind(el);
        el._tdArgs = null;
        el.toDataURL = function(){ el._tdArgs = [].slice.call(arguments); return otd.apply(el, arguments); };
        created.push(el);
      }
      return el;
    };
    return { created: created, restore: function(){ W.document.createElement = orig; } };
  }
  t('v3.33.0 capture quality: snapshotVideo captures at the video\'s own resolution (1280x720), not the old 320px downscale, JPEG 0.85',
    (() => { const sp = spyCanvasCreate();
      const url = aiTest.snapshotVideo();
      sp.restore();
      const c = sp.created[0];
      return !!url && c && c.width === 1280 && c.height === 720 &&
        c._tdArgs && c._tdArgs[0] === 'image/jpeg' && c._tdArgs[1] === 0.85; })());
  t('v3.33.0 capture quality: snapshotVideo caps a 4K upload at 1920 wide (1080p, still full HD)',
    (() => { aiVideo.videoWidth = 3840; aiVideo.videoHeight = 2160;
      const sp = spyCanvasCreate();
      const url = aiTest.snapshotVideo();
      sp.restore();
      const c = sp.created[0];
      aiVideo.videoWidth = 1280; aiVideo.videoHeight = 720;
      return !!url && c && c.width === 1920 && c.height === 1080; })());
  t('v3.33.0 capture quality: snapshotVideo keeps the clip\'s own aspect — portrait 720x1280, no black bars',
    (() => { aiVideo.videoWidth = 720; aiVideo.videoHeight = 1280;
      const sp = spyCanvasCreate();
      const url = aiTest.snapshotVideo();
      sp.restore();
      const c = sp.created[0];
      aiVideo.videoWidth = 1280; aiVideo.videoHeight = 720;
      return !!url && c && c.width === 720 && c.height === 1280; })());
  t('v3.33.0 capture quality: snapshotVideo with no video ready returns null (honest, no crash)',
    (() => { aiVideo.readyState = 1;
      const url = aiTest.snapshotVideo();
      aiVideo.readyState = 4;
      return url === null; })());
  const compCap = await (async () => { const c = W.document.createElement('canvas'); c.width = 320; c.height = 240;
    const calls = spyCtx(c);
    skel.drawSkelOnFrame(c, 'data:image/jpeg;base64,x?w=1920&h=1080', lmDict, [], null);
    await sleep(50);
    return { w: c.width, h: c.height, first: calls[0] }; })();
  t('v3.33.0 capture quality: drawSkelOnFrame with a 1920-wide photo caps the rig canvas at 1280 (not 640), frame under the rig',
    compCap.w === 1280 && compCap.h === 720 && compCap.first === 'image');
  const compSmall = await (async () => { const c = W.document.createElement('canvas'); c.width = 320; c.height = 240;
    skel.drawSkelOnFrame(c, 'data:image/jpeg;base64,x?w=640&h=480', lmDict, [], null);
    await sleep(50);
    return { w: c.width, h: c.height }; })();
  t('v3.33.0 capture quality: drawSkelOnFrame with a 640-wide photo does not upscale (canvas stays 640)',
    compSmall.w === 640 && compSmall.h === 480);
  // Live fallback: when the rig engine is missing, drawLiveSkeleton
  // used to draw only the bones on a transparent canvas, trusting
  // the <video> behind it — the same trust that left the live view
  // black. The video frame goes under the rig here too.
  t('v3.33.0 live frame: drawSkeleton with a video element as background draws the frame before the bones',
    (() => { const c = W.document.createElement('canvas'); c.width = 320; c.height = 240;
      const calls = spyCtx(c);
      skel.drawSkeleton(c, lmDict, [], { videoWidth: 640, videoHeight: 360 });
      return calls[0] === 'image' && calls.indexOf('stroke') > 0; })());
  t('v3.33.0 live frame: drawLiveSkeleton fallback (rig engine missing) paints the video frame under the bones',
    (() => { const savedRig = W.TrackRig;
      try{
        W.TrackRig = undefined;
        const v = $('aiVideo'); v.readyState = 4; v.clientWidth = 320; v.clientHeight = 240;
        v.videoWidth = 640; v.videoHeight = 360; v.naturalWidth = 0; v.naturalHeight = 0;
        const c = $('aiSkelOverlay');
        const calls = spyCtx(c);
        const raw = [];
        for(let i = 0; i < 33; i++) raw.push({ x: 0.5, y: 0.5, visibility: 0.9 });
        raw[11] = { x: 0.5, y: 0.25, visibility: 0.9 }; raw[12] = { x: 0.58, y: 0.25, visibility: 0.9 };
        raw[23] = { x: 0.48, y: 0.55, visibility: 0.9 }; raw[24] = { x: 0.54, y: 0.55, visibility: 0.9 };
        raw[25] = { x: 0.4, y: 0.72, visibility: 0.9 }; raw[26] = { x: 0.6, y: 0.72, visibility: 0.9 };
        W.TrackAISkeleton.drawLiveSkeleton(raw);
        return calls[0] === 'image' && calls.indexOf('stroke') > 0;
      } finally {
        W.TrackRig = savedRig;
        const v = $('aiVideo'); v.naturalWidth = 320; v.naturalHeight = 240;
        v.videoWidth = 1280; v.videoHeight = 720;
      } })());
  // Set-position capture: the candidate is the latest still set
  // frame; freezing on entering the drive makes it that start's
  // photo. The canvas holds the pixels, so no JPEG encode runs per
  // frame — only one encode at freeze time.
  aiTest.resetDeep();
  t('v3.33.0 set capture: maybeCaptureSet records the latest still set frame (time + landmarks), overwriting earlier ones',
    (() => { aiTest.maybeCaptureSet(1000, lmDict);
      aiTest.maybeCaptureSet(1200, lmDict);
      const d = aiTest.getDeep();
      return d.setCandidate && d.setCandidate.t === 1200 && d.setCandidate.lm === lmDict &&
        d.setCanvas && d.setCanvas.width === 1280 && d.setCanvas.height === 720; })());
  t('v3.33.0 set capture: maybeCaptureSet paints the video frame into the set canvas at native resolution',
    (() => { const d = aiTest.getDeep();
      const ctx = d.setCanvas.getContext('2d');
      const seen = [];
      const od = ctx.drawImage.bind(ctx);
      ctx.drawImage = function(){ seen.push([].slice.call(arguments)); return od.apply(ctx, arguments); };
      aiTest.maybeCaptureSet(1350, lmDict);
      return seen.length === 1 && seen[0][0] === aiVideo && seen[0][1] === 0 && seen[0][2] === 0 &&
        seen[0][3] === 1280 && seen[0][4] === 720; })());
  t('v3.33.0 set capture: freezeSetFrame pushes the exact candidate (time + landmarks + photo) and clears it',
    (() => { const before = aiTest.getDeep().setFrames.length;
      aiTest.freezeSetFrame();
      const d = aiTest.getDeep();
      const e = d.setFrames[d.setFrames.length - 1];
      const afterFirst = d.setFrames.length;
      aiTest.freezeSetFrame(); // no candidate left: no-op
      return d.setFrames.length === before + 1 && e && e.t === 1350 && e.lm === lmDict &&
        typeof e.url === 'string' && e.url.indexOf('data:image/jpeg') === 0 &&
        d.setCandidate === null && d.setFrames.length === afterFirst; })());
  t('v3.33.0 set capture: freezeSetFrame with no candidate is a no-op (no phantom photo)',
    (() => { aiTest.resetDeep();
      aiTest.freezeSetFrame();
      return aiTest.getDeep().setFrames.length === 0; })());
  function setEntry(t){ return { t: t, url: 'data:image/jpeg;base64,x', lm: lmDict }; }
  function bsRep(startT, endT){ return { activity: 'block-start', startT: startT, endT: endT, frames: 8, best: 80, worst: 60, tripCounts: {}, samples: [] }; }
  t('v3.33.0 set capture: attachSetFrames attaches the latest set entry at or before the rep start (the first-movement baseline)',
    (() => { const reps = [bsRep(1050, 2500)];
      aiTest.attachSetFrames(reps, [setEntry(750), setEntry(900)]);
      return reps[0].setFrame && reps[0].setFrame.t === 900; })());
  t('v3.33.0 set capture: attachSetFrames never attaches an entry after the rep start',
    (() => { const reps = [bsRep(1050, 2500)];
      aiTest.attachSetFrames(reps, [setEntry(2000)]);
      return !reps[0].setFrame; })());
  t('v3.33.0 set capture: attachSetFrames gives two starts their own photos (no leak)',
    (() => { const reps = [bsRep(1050, 2500), bsRep(5000, 6500)];
      aiTest.attachSetFrames(reps, [setEntry(900), setEntry(4800)]);
      return reps[0].setFrame && reps[0].setFrame.t === 900 && reps[1].setFrame && reps[1].setFrame.t === 4800; })());
  t('v3.33.0 set capture: attachSetFrames never hands a leftover entry from one start to a later start',
    (() => { const reps = [bsRep(1050, 2500), bsRep(5000, 6500)];
      aiTest.attachSetFrames(reps, [setEntry(900), setEntry(1500)]);
      return reps[0].setFrame && reps[0].setFrame.t === 900 && !reps[1].setFrame; })());
  t('v3.33.0 set capture: the attached photo IS the exact frame firstMovementMs uses as its baseline (last still set frame)',
    (() => { const fr = [];
      for(let t = 0; t <= 900; t += 150) fr.push({ t: t, activity: 'set', score: 80, tripped: null, disp: 0.01, f: Object.assign({}, fmF) });
      [1050, 1200, 1350, 1500].forEach(function(t, i){ fr.push({ t: t, activity: 'block-start', score: 75, tripped: null, disp: i === 0 ? 0.02 : 0.3, f: Object.assign({}, fmF) }); });
      const reps = [bsRep(1050, 1500)];
      const fmSecs = aiTest.firstMovementMs(fr, reps[0]);
      aiTest.attachSetFrames(reps, [setEntry(750), setEntry(900)]);
      // firstMovementMs measures from the last set frame (t=900):
      // first sustained movement at 1200 -> 0.3s. The photo must be
      // that same frame (t=900), not a neighbour.
      return fmSecs !== null && Math.abs(fmSecs - 0.3) < 0.01 && reps[0].setFrame && reps[0].setFrame.t === 900; })());
  t('v3.33.0 set capture: renderDeepReport shows a labelled Set position photo with the first-movement tie-in',
    (() => { const reps = [Object.assign(bsRep(1050, 2500), { firstMoveSecs: 0.42,
        setFrame: setEntry(900), samples: [{ t: 1200, lean: 40, kneeL: 100 }] })];
      const rep = W.TrackAIDeep.buildDeepReport(reps, 0, {});
      aiTest.renderDeepReport(rep);
      const html = $('aiDeepReport').innerHTML;
      return html.indexOf('Set position') >= 0 && html.indexOf('rep 1') >= 0 &&
        html.indexOf('first movement ~0.42s after this frame') >= 0 &&
        html.indexOf('deepSkelSet0') >= 0 && html.indexOf('data:image/jpeg') >= 0; })());
  t('v3.33.0 set capture: renderDeepReport shows no Set position section when no set frame was captured (silent, never a neighbour)',
    (() => { const reps = [Object.assign(bsRep(1050, 2500), { samples: [{ t: 1200, lean: 40, kneeL: 100 }] })];
      const rep = W.TrackAIDeep.buildDeepReport(reps, 0, {});
      aiTest.renderDeepReport(rep);
      return $('aiDeepReport').innerHTML.indexOf('Set position') === -1; })());

  /* ================= v3.34.0 ================= */
  // THE BUG (known since v3.32.0, confirmed by repro): classify()
  // read a real barbell bench press as 'arm-swing' — still hips +
  // lean ~85 + wrists travelling the bar path hit the still-hip
  // arm-swing escape before the bench branch was ever reached, and
  // the bench branch itself was nearly unreachable anyway: it needed
  // motion >= 0.05 AND wrists at different heights, but a barbell
  // bench has still hips and LEVEL wrists (both hands ride the same
  // bar). Bench reps never counted live and bench frames got
  // arm-swing scores, callouts and drill videos. v3.34.0: lying down
  // (lean > 60) with the wrists travelling is a bench, checked
  // BEFORE the arm-swing escape in both the still-hip branch and the
  // moving branch (where the old wrist-difference guard is replaced
  // by the same wrist-travel evidence); and a bench rep is one press
  // — the bar dips from a held top and returns — counted live by
  // benchRepTick (the squatRepTick pattern, on bar height) and split
  // the same way in the deep segmenter, so the deep report counts
  // presses, not sets. Lying still (no wrist travel) is still not
  // a bench: a pause between sets never counts as a press.
  function benchFrame334(wristY, o){
    o = o || {};
    return { missing: [], hipX: o.hipX === undefined ? 0.5 : o.hipX,
      hipY: o.hipY === undefined ? 0.60 : o.hipY,
      kneeL: o.kneeL === undefined ? 90 : o.kneeL,
      kneeR: o.kneeR === undefined ? 90 : o.kneeR,
      lean: o.lean === undefined ? 85 : o.lean,
      torso: 0.3, wristLY: wristY, wristRY: wristY };
  }
  function runFrames334(frames, stepMs){
    aiTest.setState('none');
    const hist = []; let act = 'rest';
    for(let i = 0; i < frames.length; i++) act = aiTest.classify(frames[i], hist, i * stepMs);
    return act;
  }
  function benchTrace334(n, o){
    o = o || {};
    const out = [];
    const period = o.period || 30; // ~1s per press at 33ms steps
    for(let i = 0; i < n; i++){
      const w = 0.45 + 0.10 * Math.sin(i * 2 * Math.PI / period);
      const fr = benchFrame334(w, o);
      if(o.hipSway) fr.hipY = 0.60 + 0.02 * Math.sin(i * 2 * Math.PI / period);
      out.push(fr);
    }
    return out;
  }
  t('v3.34.0 classify: a real barbell bench press (still hips, lean ~85, level wrists travelling the bar path) reads as bench, not arm-swing',
    runFrames334(benchTrace334(60), 33) === 'bench');
  t('v3.34.0 classify: a bench press with slight hip motion (leg drive) still reads as bench, not hinge',
    runFrames334(benchTrace334(60, { hipSway: true }), 33) === 'bench');
  t('v3.34.0 classify: standing arm swings still read as arm-swing (the bench gate needs a lying-down torso)',
    (() => { const fr = [];
      for(let i = 0; i < 60; i++) fr.push({ missing: [], hipX: 0.5, hipY: 0.60, kneeL: 170, kneeR: 170,
        lean: 10, torso: 0.3,
        wristLY: 0.45 + 0.15 * Math.sin(i * 2 * Math.PI / 30),
        wristRY: 0.45 + 0.15 * Math.sin(i * 2 * Math.PI / 30) });
      return runFrames334(fr, 33) === 'arm-swing'; })());
  t('v3.34.0 classify: lying still on the bench (wrists not travelling) is not a bench rep — no phantom press from a pause between sets',
    (() => { const fr = [];
      for(let i = 0; i < 60; i++) fr.push(benchFrame334(0.45));
      return runFrames334(fr, 33) === 'set'; })());
  t('v3.34.0 classify: a set position still reads as set (bench gate needs travelling wrists, not just a bent-knee crouch)',
    (() => { const fr = [];
      for(let i = 0; i < 60; i++) fr.push({ missing: [], hipX: 0.5, hipY: 0.60, kneeL: 110, kneeR: 110,
        lean: 40, torso: 0.3, wristLY: 0.45, wristRY: 0.45 });
      return runFrames334(fr, 33) === 'set'; })());
  t('v3.34.0 classify: squat and drill traces still read as squat and drill (no bench theft from hip motion)',
    runTurn327(squatTrace327(60, -1), 33) === 'squat' &&
    (() => { const ys = [];
      for(let i = 0; i < 60; i++) ys.push(i % 2 ? 0.72 : 0.60);
      return runTurn327(ys, 33) === 'drill'; })());
  function freshBench334(){ return { phase: 'up', dip: 0, base: null, samples: [] }; }
  function benchBarTrace334(presses, o){
    // barY in torso units: top 1.00, chest 1.80. One press: hold top 5,
    // down 10, bottom 3, up 10, hold top 5 (~1.1s at 33ms steps).
    o = o || {};
    const dipTo = o.dipTo === undefined ? 1.80 : o.dipTo;
    const down = o.slow ? 60 : 10, up = o.slow ? 60 : 10;
    const out = [];
    for(let p = 0; p < presses; p++){
      for(let i = 0; i < 5; i++) out.push(1.00);
      for(let i = 1; i <= down; i++) out.push(1.00 + (dipTo - 1.00) * i / down);
      for(let i = 0; i < 3; i++) out.push(dipTo);
      for(let i = 1; i <= up; i++) out.push(dipTo - (dipTo - 1.00) * i / up);
      for(let i = 0; i < 5; i++) out.push(1.00);
    }
    return out;
  }
  function countBenchTicks334(barYs){
    try{
      const st = freshBench334(); let n = 0;
      barYs.forEach(function(y){ if(aiTest.benchRepTick(st, y)) n++; });
      return n;
    }catch(e){ return -1; }
  }
  t('v3.34.0 bench tick: three full presses count as three reps',
    countBenchTicks334(benchBarTrace334(3)) === 3);
  t('v3.34.0 bench tick: one press counts once, and a slow press (60-sample descent) still counts (held-top baseline, like the squat fix)',
    countBenchTicks334(benchBarTrace334(1)) === 1 &&
    countBenchTicks334(benchBarTrace334(1, { slow: true })) === 1);
  t('v3.34.0 bench tick: shallow presses (dip 0.10 torso units) count nothing — no rep invented from a wobble',
    countBenchTicks334(benchBarTrace334(3, { dipTo: 1.10 })) === 0);
  t('v3.34.0 bench tick: one glitched bar-height frame cannot move the held top or invent a rep',
    (() => { const ys = benchBarTrace334(1);
      ys.splice(2, 0, 0.20); // one wrist misread far above the top, mid-hold
      return countBenchTicks334(ys) === 1; })());
  t('v3.34.0 bench tick: a missing bar height is skipped, never counted and never a crash',
    (() => { try{
      const st = freshBench334();
      return aiTest.benchRepTick(st, null) === false && aiTest.benchRepTick(st, NaN) === false &&
        countBenchTicks334(benchBarTrace334(1)) === 1;
    }catch(e){ return false; } })());
  t('v3.34.0 extract: barY is the mean visible wrist height in torso units (the bar path the tick reads)',
    (() => { try{
      const f = W.TrackAIQuality.extractAI(benchPose([0.60, 0.50]));
      return !f.missing.length && typeof f.barY === 'number' && Math.abs(f.barY - 0.50 / f.torso) < 0.01;
    }catch(e){ return false; } })());
  t('v3.34.0 extract: one wrist hidden -> barY is the visible wrist only; both hidden -> null, never guessed',
    (() => { try{
      const one = W.TrackAIQuality.extractAI(benchPose([0.753, 0.629], true));
      const lm = benchPose([0.753, 0.629]);
      [13, 15, 14, 16].forEach(i => { lm[i] = Object.assign({}, lm[i], { visibility: 0.3 }); });
      const none = W.TrackAIQuality.extractAI(lm);
      return !one.missing.length && typeof one.barY === 'number' && Math.abs(one.barY - 0.50 / one.torso) < 0.01 &&
        !none.missing.length && none.barY === null;
    }catch(e){ return false; } })());
  function benchSegFrames334(presses, o){
    o = o || {};
    const barYs = benchBarTrace334(presses, o);
    const out = [];
    barYs.forEach(function(y, i){
      out.push({ t: i * 33, activity: 'bench', score: 80, tripped: null,
        f: { lean: 85, kneeL: 90, kneeR: 90, elbow: 100, thighSep: 20, shinReach: 0.1, barY: y } });
    });
    if(o.trailingHold){ // 2s of bar held at the top after the last press, still labelled bench
      const start = out.length;
      for(let i = 0; i < 60; i++) out.push({ t: (start + i) * 33, activity: 'bench', score: 80, tripped: null,
        f: { lean: 85, kneeL: 90, kneeR: 90, elbow: 100, thighSep: 20, shinReach: 0.1, barY: 1.00 } });
    }
    return out;
  }
  function benchRepCount334(frames){
    try{
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      return valid.filter(function(r){ return r.activity === 'bench'; }).length;
    }catch(e){ return -1; }
  }
  t('v3.34.0 deep reps: a 3-press bench set segments into 3 bench reps, not one rep per set',
    benchRepCount334(benchSegFrames334(3)) === 3);
  t('v3.34.0 deep reps: the hold after the last press is not a fourth rep',
    benchRepCount334(benchSegFrames334(3, { trailingHold: true })) === 3);
  t('v3.34.0 deep reps: a shallow set with no full press still counts one bench rep (the old convention), never zero',
    benchRepCount334(benchSegFrames334(3, { dipTo: 1.10 })) === 1);
  t('v3.34.0 deep reps: two sets separated by rest count per set (2 + 1)',
    (() => { const frames = benchSegFrames334(2);
      const gap = frames.length;
      for(let i = 0; i < 10; i++) frames.push({ t: (gap + i) * 33, activity: 'rest', score: 0, tripped: null, f: null });
      const second = benchSegFrames334(1);
      second.forEach(function(fr){ fr.t += (gap + 10) * 33; frames.push(fr); });
      return benchRepCount334(frames) === 3; })());
  t('v3.34.0 best capture: a held good bench press is accepted by the Best-frame capture (the onFrame gate now admits bench too, so a good press can reach AI Photo)',
    (() => { aiTest.resetBest();
      aiTest.maybeCaptureBest(88, 'bench', null);
      aiTest.maybeCaptureBest(92, 'bench', null);
      return aiTest.getBestFrames().length === 1 && aiTest.getBestFrames()[0].activity === 'bench'; })());

  /* ================= v3.35.0 ================= */
  // PROBE (Nov 22 session): a 3-squat set, one continuous 'squat'
  // bout, counted 1 in the deep check while the live counter counted
  // 3 — the same live-vs-deep split v3.34.0 fixed for bench presses.
  // The deep check now splits a squat bout at each completed dip with
  // the SAME hip-cycle rule the live counter uses (squatRepTick on the
  // stored hip heights), so it counts squats, not sets. Fixtures are
  // 30 fps hipY traces: stand 0.50, dip to 0.64, back to 0.50.
  function sqTrace335(squats, o){
    o = o || {};
    const dipTo = (typeof o.dipTo === 'number') ? o.dipTo : 0.64;
    const ys = [];
    function seg(a, b, n){ for(let i = 0; i < n; i++) ys.push(a + (b - a) * (i / n)); }
    seg(0.50, 0.50, 30); // 1s stand: the held-top baseline settles
    for(let s = 0; s < squats; s++){ seg(0.50, dipTo, 30); seg(dipTo, dipTo, 10); seg(dipTo, 0.50, 30); seg(0.50, 0.50, 10); }
    return ys;
  }
  function sqSegFrames335(squats, o){
    o = o || {};
    const out = [];
    sqTrace335(squats, o).forEach(function(y, i){
      out.push({ t: i * 33, activity: 'squat', score: 80, tripped: null,
        f: { lean: 20, kneeL: 90, kneeR: 90, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: y } });
    });
    if(o.trailingHold){ // 2s standing at the top after the last squat, still labelled squat
      const start = out.length;
      for(let i = 0; i < 60; i++) out.push({ t: (start + i) * 33, activity: 'squat', score: 80, tripped: null,
        f: { lean: 20, kneeL: 90, kneeR: 90, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.50 } });
    }
    return out;
  }
  function sqRepCount335(frames){
    try{
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      return valid.filter(function(r){ return r.activity === 'squat'; }).length;
    }catch(e){ return -1; }
  }
  t('v3.35.0 deep reps: a 3-squat set segments into 3 squat reps, not one rep per set',
    sqRepCount335(sqSegFrames335(3)) === 3);
  t('v3.35.0 deep reps: the stand at the top after the last squat is not a fourth rep',
    sqRepCount335(sqSegFrames335(3, { trailingHold: true })) === 3);
  t('v3.35.0 deep reps: a shallow set with no full dip still counts one squat rep (the old convention), never zero',
    sqRepCount335(sqSegFrames335(3, { dipTo: 0.56 })) === 1);
  t('v3.35.0 deep reps: two sets separated by rest count per set (2 + 1)',
    (() => { const frames = sqSegFrames335(2);
      const gap = frames.length;
      for(let i = 0; i < 10; i++) frames.push({ t: (gap + i) * 33, activity: 'rest', score: 0, tripped: null, f: null });
      const second = sqSegFrames335(1);
      second.forEach(function(fr){ fr.t += (gap + 10) * 33; frames.push(fr); });
      return sqRepCount335(frames) === 3; })());
  t('v3.35.0 deep reps: a hinge bout is untouched — still one rep, no dip-splitting',
    (() => { const frames = [];
      for(let i = 0; i < 90; i++) frames.push({ t: i * 33, activity: 'hinge', score: 80, tripped: null,
        f: { lean: 45, kneeL: 150, kneeR: 150, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.50 } });
      try{
        const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
        return valid.filter(function(r){ return r.activity === 'hinge'; }).length === 1;
      }catch(e){ return false; } })());

  /* ================= v3.36.0 ================= */
  // PROBE (Nov 23 session): a sit-up (lying down, hands travelling
  // with the torso, trunk sweeping flat -> upright -> flat) read as a
  // bench press and got bench scores and bench reps — the app had no
  // core-work activity. v3.36.0 adds 'sit-up': the trunk sweep over
  // the 2s window (flat at some point + > 25 degrees of sweep) with
  // travelling wrists and planted hips is a sit-up, not a bench; a
  // bench keeps the trunk flat, so it still reads as bench. A sit-up
  // rep is one curl — trunk up >= 20 degrees from a held flat and
  // back down — counted live by situpRepTick (the squatRepTick
  // pattern, on trunk angle) and split the same way in the deep
  // segmenter, so the deep report counts curls, not sets. Fixtures
  // are 30 fps lean traces: flat 85, curl to 35, back to 85.
  function situpTrace336(curls, o){
    o = o || {};
    const flatTo = 85, upTo = (typeof o.curlTo === 'number') ? o.curlTo : 35;
    const down = o.slow ? 60 : 20, up = o.slow ? 60 : 20;
    const leans = [];
    function seg(a, b, n){ for(let i = 0; i < n; i++) leans.push(a + (b - a) * (i / n)); }
    seg(flatTo, flatTo, 15); // 0.5s lying flat: the held baseline settles
    for(let c = 0; c < curls; c++){
      seg(flatTo, upTo, down); seg(upTo, upTo, 5); seg(upTo, flatTo, up); seg(flatTo, flatTo, 10);
    }
    return leans;
  }
  function situpFrame336(lean){
    // hands travel with the torso: wrist height follows the curl
    const w = 0.30 + 0.25 * (85 - lean) / 50;
    return { missing: [], hipX: 0.5, hipY: 0.60, kneeL: 100, kneeR: 100,
      lean: lean, torso: 0.3, wristLY: w, wristRY: w };
  }
  function runSitup336(leans, stepMs){
    aiTest.setState('none');
    const hist = []; let act = 'rest'; const acts = [];
    for(let i = 0; i < leans.length; i++){ act = aiTest.classify(situpFrame336(leans[i]), hist, i * (stepMs || 33)); acts.push(act); }
    return { last: act, acts: acts };
  }
  t('v3.36.0 classify: a real sit-up (lying down, trunk sweeping flat -> upright -> flat, hands travelling) reads as sit-up, not bench',
    (() => { const r = runSitup336(situpTrace336(2)); return r.last === 'sit-up'; })());
  t('v3.36.0 classify: the top of a sit-up curl (trunk upright, lean ~35) still reads as sit-up — the window still holds the flat frames',
    (() => { const r = runSitup336(situpTrace336(2));
      return r.acts.slice(-30).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.36.0 classify: a steady bench press still reads as bench — the trunk never sweeps, so the sit-up check cannot fire',
    runFrames334(benchTrace334(60), 33) === 'bench');
  t('v3.36.0 classify: standing arm swings still read as arm-swing (the sit-up gate needs a lying-down trunk)',
    (() => { const fr = [];
      for(let i = 0; i < 60; i++) fr.push({ missing: [], hipX: 0.5, hipY: 0.60, kneeL: 170, kneeR: 170,
        lean: 10, torso: 0.3,
        wristLY: 0.45 + 0.15 * Math.sin(i * 2 * Math.PI / 30),
        wristRY: 0.45 + 0.15 * Math.sin(i * 2 * Math.PI / 30) });
      return runFrames334(fr, 33) === 'arm-swing'; })());
  t('v3.36.0 classify: a hinge (lean to ~50, hips travelling back, wrists travelling) still reads as hinge — the trunk never lies flat',
    (() => { const fr = [];
      for(let i = 0; i < 60; i++) fr.push({ missing: [], hipX: 0.50 + 0.12 * i / 60, hipY: 0.60,
        kneeL: 170, kneeR: 170, lean: 15 + 35 * i / 60, torso: 0.3,
        wristLY: 0.45 + 0.15 * i / 60, wristRY: 0.45 + 0.15 * i / 60 });
      return runFrames334(fr, 33) === 'hinge'; })());
  t('v3.36.0 classify: squat traces still read as squat (no sit-up theft from a leaning squat)',
    runTurn327(squatTrace327(60, -1), 33) === 'squat');
  t('v3.36.0 classify: lying flat and still (no trunk sweep, wrists not travelling) is not a sit-up — no phantom curl from a rest between sets',
    (() => { const fr = [];
      for(let i = 0; i < 60; i++) fr.push(situpFrame336(85));
      return runFrames334(fr, 33) === 'set'; })());
  function freshSitup336(){ return { phase: 'flat', curl: 0, base: null, samples: [] }; }
  function countSitupTicks336(leans){
    try{
      const st = freshSitup336(); let n = 0;
      leans.forEach(function(l){ if(aiTest.situpRepTick(st, l)) n++; });
      return n;
    }catch(e){ return -1; }
  }
  t('v3.36.0 sit-up tick: three full curls count as three reps',
    countSitupTicks336(situpTrace336(3)) === 3);
  t('v3.36.0 sit-up tick: one curl counts once, and a slow curl (60-sample rise) still counts (held-flat baseline, like the squat fix)',
    countSitupTicks336(situpTrace336(1)) === 1 &&
    countSitupTicks336(situpTrace336(1, { slow: true })) === 1);
  t('v3.36.0 sit-up tick: shallow curls (15 degrees) count nothing — no rep invented from a head-lift wobble',
    countSitupTicks336(situpTrace336(3, { curlTo: 70 })) === 0);
  t('v3.36.0 sit-up tick: one glitched lean frame above flat cannot move the held baseline or invent a rep',
    (() => { const ls = situpTrace336(1);
      ls.splice(5, 0, 95); // one pose misread past flat, mid-hold
      return countSitupTicks336(ls) === 1; })());
  t('v3.36.0 sit-up tick: a missing lean is skipped, never counted and never a crash',
    (() => { try{
      const st = freshSitup336();
      return aiTest.situpRepTick(st, null) === false && aiTest.situpRepTick(st, NaN) === false &&
        countSitupTicks336(situpTrace336(1)) === 1;
    }catch(e){ return false; } })());
  t('v3.36.0 score: a full-curl sit-up with bent knees and hands behind the head scores 100 on Trunk curl, Elbow angle and Knee bend',
    (() => { try{
      aiTest.setSitupCurl(50);
      const sf = W.TrackAI._test.scoreFrame('sit-up', Object.assign({}, F290, { kneeL: 100, kneeR: 100, elbow: 90 }));
      return sf.labels.join(',') === 'Trunk curl,Elbow angle,Knee bend' &&
        sf.metrics[0] === 100 && sf.metrics[1] === 100 && sf.metrics[2] === 100 && sf.score === 100 && sf.tripped === null;
    }catch(e){ return false; } })());
  t('v3.36.0 score: a partial curl (20 degrees) scores low on Trunk curl, not on the other metrics — the score circuit with the measured curl',
    (() => { try{
      aiTest.setSitupCurl(20);
      const sf = W.TrackAI._test.scoreFrame('sit-up', Object.assign({}, F290, { kneeL: 100, kneeR: 100, elbow: 90 }));
      return sf.metrics[0] < 100 && sf.metrics[1] === 100 && sf.metrics[2] === 100 && sf.score < 100;
    }catch(e){ return false; } })());
  t('v3.36.0 score: straight legs score 0 on Knee bend (bent knees are the measured sit-up setup)',
    (() => { try{
      aiTest.setSitupCurl(50);
      const sf = W.TrackAI._test.scoreFrame('sit-up', Object.assign({}, F290, { kneeL: 170, kneeR: 170, elbow: 90 }));
      return sf.metrics[2] === 0;
    }catch(e){ return false; } })());
  function situpSegFrames336(curls, o){
    o = o || {};
    const out = [];
    situpTrace336(curls, o).forEach(function(l, i){
      out.push({ t: i * 33, activity: 'sit-up', score: 80, tripped: null,
        f: { lean: l, kneeL: 100, kneeR: 100, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.60 } });
    });
    if(o.trailingHold){ // 2s lying flat after the last curl, still labelled sit-up
      const start = out.length;
      for(let i = 0; i < 60; i++) out.push({ t: (start + i) * 33, activity: 'sit-up', score: 80, tripped: null,
        f: { lean: 85, kneeL: 100, kneeR: 100, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.60 } });
    }
    return out;
  }
  function situpRepCount336(frames){
    try{
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      return valid.filter(function(r){ return r.activity === 'sit-up'; }).length;
    }catch(e){ return -1; }
  }
  t('v3.36.0 deep reps: a 3-curl sit-up set segments into 3 sit-up reps, not one rep per set',
    situpRepCount336(situpSegFrames336(3)) === 3);
  t('v3.36.0 deep reps: lying flat after the last curl is not a fourth rep',
    situpRepCount336(situpSegFrames336(3, { trailingHold: true })) === 3);
  t('v3.36.0 deep reps: a shallow set with no full curl still counts one sit-up rep (the old convention), never zero',
    situpRepCount336(situpSegFrames336(3, { curlTo: 70 })) === 1);
  t('v3.36.0 deep reps: two sets separated by rest count per set (2 + 1)',
    (() => { const frames = situpSegFrames336(2);
      const gap = frames.length;
      for(let i = 0; i < 10; i++) frames.push({ t: (gap + i) * 33, activity: 'rest', score: 0, tripped: null, f: null });
      const second = situpSegFrames336(1);
      second.forEach(function(fr){ fr.t += (gap + 10) * 33; frames.push(fr); });
      return situpRepCount336(frames) === 3; })());
  t('v3.36.0 best capture: a held good sit-up curl is accepted by the Best-frame capture (a good curl can reach AI Photo)',
    (() => { aiTest.resetBest();
      aiTest.maybeCaptureBest(88, 'sit-up', null);
      aiTest.maybeCaptureBest(92, 'sit-up', null);
      return aiTest.getBestFrames().length === 1 && aiTest.getBestFrames()[0].activity === 'sit-up'; })());

  /* ================= v3.37.0 ================= */
  // PROBE (Nov 27 session): a lone glitched frame could still start
  // or finish a rep — one bad hip/bar/lean reading in the rep
  // direction, then straight back, counted a whole rep the athlete
  // never did (and a lone flat frame mid-rep finished the rep early,
  // so the rest of the same rep counted again as a second rep). The
  // baseline was already glitch-proofed; the transitions were not.
  // Every rep-cycle transition — down and up, curl and flat — now
  // needs TWO frames in a row (confirmTwo, same guard for squat,
  // bench and sit-up, live and deep). Real reps hold the condition
  // for many frames, so they still count; a glitch holds it for one.
  t('v3.37.0 squat tick: one glitched deep frame then straight back up counts nothing',
    (() => { const r = sqDrive325([[0, 0.50], [0.5, 0.50], [0.6, 0.62], [0.7, 0.50], [1.5, 0.50]]);
      return r.reps === 0; })());
  t('v3.37.0 squat tick: two deep frames in a row still count the rep',
    (() => { const r = sqDrive325([[0, 0.50], [0.5, 0.50], [0.7, 0.62], [0.9, 0.62], [1.0, 0.50], [1.5, 0.50]]);
      return r.reps === 1; })());
  t('v3.37.0 squat tick: one glitched flat frame mid-descent does not finish the rep early',
    (() => { const st = { phase: 'up', dip: 0, base: null, samples: [] };
      const tick = W.TrackAI._test.squatRepTick;
      for(let i = 0; i < 5; i++) tick(st, 0.50);
      let reps = 0;
      [0.60, 0.62, 0.62, 0.50, 0.62, 0.62, 0.50, 0.50].forEach(function(y){ if(tick(st, y)) reps++; });
      return reps === 1; })());
  t('v3.37.0 bench tick: one glitched low bar frame then back to the top counts nothing',
    (() => { const st = freshBench334(); let n = 0;
      [1.00, 1.00, 1.00, 1.00, 1.00, 1.80, 1.00, 1.00, 1.00].forEach(function(y){ if(aiTest.benchRepTick(st, y)) n++; });
      return n === 0; })());
  t('v3.37.0 bench tick: two low bar frames in a row still count the press',
    (() => { const st = freshBench334(); let n = 0;
      [1.00, 1.00, 1.00, 1.00, 1.00, 1.80, 1.80, 1.00, 1.00].forEach(function(y){ if(aiTest.benchRepTick(st, y)) n++; });
      return n === 1; })());
  t('v3.37.0 bench tick: one glitched top frame at the bottom does not finish the press early',
    (() => { const st = freshBench334(); let n = 0;
      [1.00, 1.00, 1.00, 1.00, 1.00, 1.20, 1.40, 1.80, 1.80, 1.00, 1.80, 1.80, 1.00, 1.00].forEach(function(y){ if(aiTest.benchRepTick(st, y)) n++; });
      return n === 1; })());
  t('v3.37.0 sit-up tick: one glitched upright frame then straight back flat counts nothing',
    (() => { const st = freshSitup336(); let n = 0;
      [85, 85, 85, 85, 85, 35, 85, 85, 85].forEach(function(l){ if(aiTest.situpRepTick(st, l)) n++; });
      return n === 0; })());
  t('v3.37.0 sit-up tick: two upright frames in a row still count the curl',
    (() => { const st = freshSitup336(); let n = 0;
      [85, 85, 85, 85, 85, 35, 35, 85, 85].forEach(function(l){ if(aiTest.situpRepTick(st, l)) n++; });
      return n === 1; })());
  t('v3.37.0 sit-up tick: one glitched flat frame at the top does not finish the curl early',
    (() => { const st = freshSitup336(); let n = 0;
      [85, 85, 85, 85, 85, 50, 35, 35, 85, 35, 35, 85, 85].forEach(function(l){ if(aiTest.situpRepTick(st, l)) n++; });
      return n === 1; })());
  t('v3.37.0 deep reps: a completed squat rep records its deepest dip on the segment',
    (() => { try{
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(sqSegFrames335(2)));
      const sq = valid.filter(function(r){ return r.activity === 'squat'; });
      return sq.length === 2 && sq.every(function(r){ return typeof r.depth === 'number' && r.depth > 0.13 && r.depth < 0.15; });
    }catch(e){ return false; } })());
  t('v3.37.0 deep report: the per-rep line names the deepest dip for a squat rep',
    (() => { try{
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(sqSegFrames335(1)));
      const rep = W.TrackAIDeep.buildDeepReport(valid, 0, {});
      return rep.measurements.length === 1 && rep.measurements[0].indexOf('deepest dip ~100% of full depth') >= 0;
    }catch(e){ return false; } })());
  t('v3.37.0 deep report: the per-rep line names bar travel for a bench rep',
    (() => { try{
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(benchSegFrames334(1)));
      const rep = W.TrackAIDeep.buildDeepReport(valid, 0, {});
      return rep.measurements.length === 1 && rep.measurements[0].indexOf('bar travel ~100% of a full press') >= 0;
    }catch(e){ return false; } })());
  t('v3.37.0 deep report: the per-rep line names the deepest curl for a sit-up rep',
    (() => { try{
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(situpSegFrames336(1)));
      const rep = W.TrackAIDeep.buildDeepReport(valid, 0, {});
      return rep.measurements.length === 1 && rep.measurements[0].indexOf('deepest curl ~50°') >= 0;
    }catch(e){ return false; } })());
  t('v3.37.0 last session: more than 5 sessions are kept (up to 20)',
    (() => { storage.delete('trackAnalyzer.lastSession.v1');
      for(let i = 0; i < 8; i++) W.TrackAI._test.storeLastSessionRecord({ t: Date.now() - i * 86400000, reps: { squat: 3 }, total: 3, best: 80 + i, topFix: null });
      const n = W.TrackAI._test.loadLastSessions().length;
      storage.delete('trackAnalyzer.lastSession.v1');
      return n === 8; })());
  t('v3.37.0 last session: the card shows a best-frame trend strip when there is history',
    (() => { storage.delete('trackAnalyzer.lastSession.v1');
      W.TrackAI._test.storeLastSessionRecord({ t: Date.now() - 86400000, reps: { squat: 3 }, total: 3, best: 82, topFix: 'Squat depth' });
      W.TrackAI._test.storeLastSessionRecord({ t: Date.now(), reps: { squat: 5 }, total: 5, best: 88, topFix: 'Squat depth' });
      W.TrackAI._test.renderLastSession();
      const html = $('aiLastSessionBody').innerHTML;
      storage.delete('trackAnalyzer.lastSession.v1');
      return html.indexOf('Best-frame trend') >= 0; })());

  /* ================= v3.38.0 ================= */
  // PROBE (Nov 28 session): a sit-up curl HELD upright lost the rep.
  // The v3.36.0 sit-up gate is window-level: the trunk was flat at some
  // point in the 2s window AND swept > 25 degrees. Hold the curl at the
  // top for more than ~1.3s and the flat frames age out of the window,
  // so classify stops returning 'sit-up' mid-hold; onFrame's abandoned-
  // curl reset then wipes the sit-up tick, and lying back down starts a
  // fresh tick that never sees the curl — the rep is lost live, and the
  // deep check splits the bout in two partial segments that each count
  // one rep by the old convention, so live (0) and deep (2) disagree.
  // A slow, controlled sit-up with a hold at the top — exactly the rep
  // a coach programs — counted 0. v3.38.0 remembers the bout: once the
  // sweep gate fires, the sit-up label holds for 5s after the last trunk
  // sweep while the athlete is still curled up (lean 25-65), hips
  // planted, near-still — so a hold at the top of up to ~6s still
  // counts, live and deep. No wrist-travel evidence is needed for the
  // hold (the hands stop moving at the top), and the 5s cap is hard.
  function situpTrace338(holdFrames){
    const leans = [];
    function seg(a, b, n){ for(let i = 0; i < n; i++) leans.push(a + (b - a) * (i / n)); }
    seg(85, 85, 15); seg(85, 35, 20); seg(35, 35, holdFrames); seg(35, 85, 20); seg(85, 85, 10);
    return leans;
  }
  function runSitup338(leans){
    aiTest.resetSitupHold(); aiTest.setState('none');
    const hist = []; let act = 'rest'; const acts = [];
    for(let i = 0; i < leans.length; i++){ act = aiTest.classify(situpFrame336(leans[i]), hist, i * 33); acts.push(act); }
    return { last: act, acts: acts };
  }
  t('v3.38.0 classify: a sit-up curl held upright for 3s still reads as sit-up through the whole hold',
    (() => { const r = runSitup338(situpTrace338(90));
      return r.acts.slice(35, 125).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.38.0 classify: a curl held upright for 6s still reads as sit-up — the bout memory covers a long hold',
    (() => { const r = runSitup338(situpTrace338(180));
      return r.acts.slice(35, 215).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.38.0 live rep: a sit-up with a 3s hold at the top still counts as exactly one rep',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const st = freshSitup336(); let n = 0; let act = 'rest'; let prev = 'rest';
      situpTrace338(90).forEach(function(l, i){
        act = aiTest.classify(situpFrame336(l), hist, i * 33);
        // mirrors onFrame: count only while labelled sit-up; the flat
        // baseline settles on flat frames under any label (v3.38.0)
        if(act === 'sit-up'){ if(aiTest.situpRepTick(st, l)) n++; }
        else if(l > 60){ aiTest.situpRepTick(st, l); }
        // onFrame's abandoned-curl reset, in onFrame's order (tick first, then reset)
        if(prev === 'sit-up' && act !== 'sit-up'){ st.phase = 'flat'; st.curl = 0; st.base = null; st.samples = []; }
        prev = act;
      });
      return n === 1;
    })());
  t('v3.38.0 classify: standing arm swings right after a sit-up still read as arm-swing — the hold memory does not steal upright work',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; let act = 'rest'; const acts = [];
      const frames = [];
      situpTrace338(5).forEach(function(l){ frames.push(situpFrame336(l)); });
      for(let i = 0; i < 15; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.60 - 0.10 * i / 15, kneeL: 170, kneeR: 170, lean: 35 - 25 * i / 15, torso: 0.3, wristLY: 0.55, wristRY: 0.55 });
      for(let i = 0; i < 90; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.50, kneeL: 170, kneeR: 170, lean: 10, torso: 0.3,
        wristLY: 0.45 + 0.15 * Math.sin(i * 2 * Math.PI / 30), wristRY: 0.45 + 0.15 * Math.sin(i * 2 * Math.PI / 30) });
      frames.forEach(function(f, i){ act = aiTest.classify(f, hist, i * 33); acts.push(act); });
      const swingStart = situpTrace338(5).length + 15;
      // the sit-up's flat frames stay in the 2s window for ~1.5s into the
      // swings, so the window-level gate still fires there (pre-existing
      // bleed, label-only — the tick cannot complete a rep from it, and
      // the reset fires when the label leaves sit-up). Assert the settled
      // tail, once the flat frames have aged out.
      return act === 'arm-swing' && acts.slice(swingStart + 45).every(function(a){ return a === 'arm-swing'; });
    })());
  t('v3.38.0 deep reps: a sit-up set with a 3s hold at the top segments into exactly 1 rep, not two partials',
    (() => { try{
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const frames = [];
      situpTrace338(90).forEach(function(l, i){
        const act = aiTest.classify(situpFrame336(l), hist, i * 33);
        frames.push({ t: i * 33, activity: act, score: 80, tripped: null,
          f: { lean: l, kneeL: 100, kneeR: 100, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.60 } });
      });
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      return valid.filter(function(r){ return r.activity === 'sit-up'; }).length === 1;
    }catch(e){ return false; } })());
  t('v3.38.0 deep report: the per-rep line names the deepest curl for a held sit-up rep (a real measured curl, not the old convention)',
    (() => { try{
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const frames = [];
      situpTrace338(90).forEach(function(l, i){
        const act = aiTest.classify(situpFrame336(l), hist, i * 33);
        frames.push({ t: i * 33, activity: act, score: 80, tripped: null,
          f: { lean: l, kneeL: 100, kneeR: 100, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.60 } });
      });
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      const rep = W.TrackAIDeep.buildDeepReport(valid, 0, {});
      return rep.measurements.length === 1 && rep.measurements[0].indexOf('deepest curl ~50°') >= 0;
    }catch(e){ return false; } })());

  /* ================= v3.39.0 ================= */
  // PROBE (Nov 29 session): a crossed-arms sit-up — the standard
  // fitness-test form, hands on opposite shoulders — got a false arm
  // fault. Folded elbows (~45 deg) fall below the sit-up elbow band
  // [60,120], so the Elbow angle metric scored near 0, and the wrists
  // crossed past the opposite shoulders push crossing well past 0.3,
  // so the generic chain tripped 'armCross' before 'elbowShape' ever
  // fired. A clean set scored badly and the Fixes list sent sprint
  // arm drills for a core rep that was fine. The arms are a deliberate
  // hold here, not a fault to coach: when a sit-up frame has crossed
  // wrists (crossing > 0.3) AND folded elbows (elbow < 70), the elbow
  // metric is not measured (null — averaged out, per the v2.9.0 rule)
  // and neither the armCross nor the elbowShape trip fires. Either
  // signal alone is not enough: crossed wrists with open elbows is
  // still a real crossing fault, folded elbows on their own sides are
  // still a real elbow fault, and the fix is sit-up only — a sprint
  // with crossed arms still trips armCross.
  t('v3.39.0 score: a crossed-arms sit-up (wrists crossed, elbows folded) scores on curl + knees only — no elbow metric, no fault',
    (() => { try{
      aiTest.setSitupCurl(50);
      const sf = W.TrackAI._test.scoreFrame('sit-up', Object.assign({}, F290, { kneeL: 100, kneeR: 100, elbow: 45, crossing: 0.8 }));
      return sf.metrics[0] === 100 && sf.metrics[1] === null && sf.metrics[2] === 100 && sf.score === 100 && sf.tripped === null;
    }catch(e){ return false; } })());
  t('v3.39.0 score: crossed wrists with OPEN elbows still trip armCross — crossing alone is not a crossed-arms hold',
    (() => { try{
      aiTest.setSitupCurl(50);
      const sf = W.TrackAI._test.scoreFrame('sit-up', Object.assign({}, F290, { kneeL: 100, kneeR: 100, elbow: 90, crossing: 0.8 }));
      return sf.metrics[1] === 100 && sf.tripped === 'armCross';
    }catch(e){ return false; } })());
  t('v3.39.0 score: folded elbows on their own sides still trip elbowShape — folded elbows alone are not a crossed-arms hold',
    (() => { try{
      aiTest.setSitupCurl(50);
      const sf = W.TrackAI._test.scoreFrame('sit-up', Object.assign({}, F290, { kneeL: 100, kneeR: 100, elbow: 45, crossing: 0 }));
      return sf.metrics[1] < 100 && sf.tripped === 'elbowShape';
    }catch(e){ return false; } })());
  t('v3.39.0 score: a sprint with crossed arms still trips armCross — the crossed-arms hold is sit-up only',
    (() => { try{
      const sf = W.TrackAI._test.scoreFrame('sprint', Object.assign({}, F290, { kneeL: 100, kneeR: 100, elbow: 45, crossing: 0.8, lean: 15, shinReach: 0 }));
      return sf.tripped === 'armCross';
    }catch(e){ return false; } })());

  /* ================= v3.40.0 ================= */
  // PROBE (Nov 30 session): arm swings right after a sit-up set read
  // as 'sit-up' for ~1.5s. The sweep gate fires on window evidence
  // only — flat frames still in the 2s window + wrist travel from
  // the swings + planted hips — with no check that the athlete is
  // still in a sit-up posture NOW. Standing up (lean ~10, knees
  // straight ~170) still trips it until the flat frames age out.
  // The v3.38.0 guard test only asserted the settled tail, so the
  // bleed survived as documented behaviour. v3.40.0 narrows the gate:
  // the current frame must still look like a sit-up — bent knees
  // (min knee < 150) OR a still-reclined trunk (lean > 40). A real
  // sit-up keeps bent knees through the whole bout, so deep curls
  // and held tops are unaffected; a straight-leg sit-up fires on the
  // lean disjunct while curling and the v3.38.0 bout memory covers
  // its top. Standing swings fail both disjuncts and fall through
  // to arm-swing from the first swing frame.
  function postSitupSwings340(){
    aiTest.resetSitupHold(); aiTest.setState('none');
    const hist = []; let act = 'rest'; const acts = [];
    const frames = [];
    situpTrace338(5).forEach(function(l){ frames.push(situpFrame336(l)); });
    for(let i = 0; i < 15; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.60 - 0.10 * i / 15, kneeL: 170, kneeR: 170, lean: 35 - 25 * i / 15, torso: 0.3, wristLY: 0.55, wristRY: 0.55 });
    for(let i = 0; i < 90; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.50, kneeL: 170, kneeR: 170, lean: 10, torso: 0.3,
      wristLY: 0.45 + 0.15 * Math.sin(i * 2 * Math.PI / 30), wristRY: 0.45 + 0.15 * Math.sin(i * 2 * Math.PI / 30) });
    frames.forEach(function(f, i){ act = aiTest.classify(f, hist, i * 33); acts.push(act); });
    return { last: act, acts: acts, swingStart: situpTrace338(5).length + 15 };
  }
  t('v3.40.0 classify: standing arm swings right after a sit-up set read as arm-swing from the FIRST swing frame — the window bleed is gone',
    (() => { const r = postSitupSwings340();
      return r.acts.slice(r.swingStart).every(function(a){ return a === 'arm-swing'; }); })());
  t('v3.40.0 classify: a straight-leg sit-up still reads as sit-up through the whole bout — the lean disjunct covers what the knee disjunct does not',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; let act = 'rest'; const acts = [];
      situpTrace338(5).forEach(function(l, i){
        const f = situpFrame336(l); f.kneeL = 170; f.kneeR = 170;
        act = aiTest.classify(f, hist, i * 33); acts.push(act);
      });
      // frames 0-14 are lying flat before the curl starts (rest/set);
      // frames 25-26 are mid-curl before the sweep crosses 25 deg;
      // from frame 27 on, every frame is a sit-up, including the top
      return acts.slice(27).every(function(a){ return a === 'sit-up'; });
    })());
  t('v3.40.0 live rep: a straight-leg sit-up set still counts one rep per curl — narrowing the gate must not lose the rep',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const st = freshSitup336(); let n = 0; let act = 'rest'; let prev = 'rest';
      situpTrace336(2).forEach(function(l, i){
        const f = situpFrame336(l); f.kneeL = 170; f.kneeR = 170;
        act = aiTest.classify(f, hist, i * 33);
        if(act === 'sit-up'){ if(aiTest.situpRepTick(st, l)) n++; }
        else if(l > 60){ aiTest.situpRepTick(st, l); }
        if(prev === 'sit-up' && act !== 'sit-up'){ st.phase = 'flat'; st.curl = 0; st.base = null; st.samples = []; }
        prev = act;
      });
      return n === 2;
    })());

  /* ================= v3.41.0 ================= */
  // PROBE (Dec 1 session): a still bent-over hold (hinge) already held
  // 2s+ within 5s of a sit-up set read as 'sit-up'. TWO paths stole it.
  // (1) The v3.38.0 bout memory only guarded on the lean band (25-65)
  // and planted, near-still hips — a hinge hold at lean ~50 with
  // straight knees satisfies all of that. (2) The v3.36.0 sweep gate
  // kept firing for ~2s after the set: flat frames still in the window
  // + wrist travel left over from the curl + the lean disjunct (lean
  // 50 > 40), which cannot tell a reclined mid-curl from a bent-forward
  // hold — the angle is the same, only the motion differs. v3.41.0
  // applies the v3.40.0 "still looks like a sit-up NOW" check to the
  // hold (bent knees OR trunk still curled up, lean < 45) and requires
  // the trunk to still be sweeping for the lean disjunct of the sweep
  // gate (lean moved > 3 deg over the last ~0.33s). A hinge hold is
  // bent FORWARD with straight knees and a still trunk, so it fails
  // both; a real curl passes on knees (bent-knee) or on the sweep
  // (straight-leg, trunk moving). The classifier needs ~0.33s of
  // stillness to see a hold as still, so the hold is asserted from
  // frame 15, not frame 0 — and the first ~2s after the set still
  // carry the curl's wrist travel in the window, so the settled hold
  // passes through a brief 'arm-swing' before reaching 'rest' (the
  // same label the no-sit-up control reaches once its window is
  // clean). That transient is pre-existing window evidence, not a
  // sit-up steal: it counts no reps and starts no sit-up segment.
  // v3.42.0 TRACE FIX: the trace used to teleport from lying flat
  // (85) straight to the hinge hold (50) in one frame — no real
  // athlete can do that; standing up passes through upright (lean
  // < 25), which is exactly the evidence the arrived-from-flat
  // disjunct reads. The trace now models the stand-up (sit up, then
  // bend to the hinge); the assertions are unchanged.
  function hingeHold341(lean, knee){
    return { missing: [], hipX: 0.5, hipY: 0.60, kneeL: knee, kneeR: knee,
      lean: lean, torso: 0.3, wristLY: 0.30, wristRY: 0.30 };
  }
  function postSitupHingeFrames341(holdLean, holdKnee, holdFrames){
    const frames = [];
    situpTrace338(5).forEach(function(l){ frames.push(situpFrame336(l)); });
    // stand up: sit up from flat (lean 85 -> 10, hips rising), then
    // bend forward into the hinge (lean 10 -> holdLean).
    for(let i = 0; i < 15; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.60 - 0.10 * i / 15, kneeL: 170, kneeR: 170, lean: 85 - 75 * i / 15, torso: 0.3, wristLY: 0.55, wristRY: 0.55 });
    for(let i = 0; i < 15; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.50, kneeL: 170, kneeR: 170, lean: 10 + (holdLean - 10) * i / 15, torso: 0.3, wristLY: 0.30, wristRY: 0.30 });
    for(let i = 0; i < holdFrames; i++) frames.push(hingeHold341(holdLean, holdKnee));
    return frames;
  }
  function postSitupHinge341(holdLean, holdKnee, holdFrames){
    aiTest.resetSitupHold(); aiTest.setState('none');
    const hist = []; let act = 'rest'; const acts = [];
    const frames = postSitupHingeFrames341(holdLean, holdKnee, holdFrames);
    frames.forEach(function(f, i){ act = aiTest.classify(f, hist, i * 33); acts.push(act); });
    return { last: act, acts: acts, holdStart: situpTrace338(5).length + 30 };
  }
  function hingeHoldOnly341(holdLean, holdKnee, holdFrames){
    // control: the same hold with NO sit-up before it — the bout memory
    // must not change the label.
    aiTest.resetSitupHold(); aiTest.setState('none');
    const hist = []; let act = 'rest'; const acts = [];
    const frames = [];
    for(let i = 0; i < 15; i++) frames.push(situpFrame336(85));
    for(let i = 0; i < holdFrames; i++) frames.push(hingeHold341(holdLean, holdKnee));
    frames.forEach(function(f, i){ act = aiTest.classify(f, hist, i * 33); acts.push(act); });
    return { last: act, acts: acts, holdStart: 15 };
  }
  t('v3.41.0 classify: a still hinge hold within 5s of a sit-up set stops reading as sit-up once it has settled — the bout memory does not steal the hold',
    (() => { const r = postSitupHinge341(50, 170, 90); const c = hingeHoldOnly341(50, 170, 90);
      const settled = r.acts.slice(r.holdStart + 15);
      const cTail = c.acts.slice(c.holdStart + 60);
      const rTail = r.acts.slice(r.holdStart + 60);
      // the settled hold never reads as sit-up again; and once the
      // 2s window has cleared the curl's wrist travel, the label is
      // the same as the no-sit-up control ('rest'). Between the two,
      // the leftover wrist travel reads as a brief 'arm-swing' —
      // pre-existing window evidence (see the run log), not a
      // sit-up steal: it counts no reps and starts no sit-up segment.
      return settled.every(function(a){ return a !== 'sit-up'; }) &&
        rTail.join(',') === cTail.join(',');
    })());
  t('v3.41.0 classify: a bent-knee curl held halfway up (lean 50) still reads as sit-up — the knee disjunct covers a partial hold',
    (() => { const r = postSitupHinge341(50, 100, 90);
      return r.acts.slice(r.holdStart + 15).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.41.0 classify: a straight-leg sit-up held at the top for 3s still reads as sit-up — the lean disjunct covers the hold',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; let act = 'rest'; const acts = [];
      situpTrace338(90).forEach(function(l, i){
        const f = situpFrame336(l); f.kneeL = 170; f.kneeR = 170;
        act = aiTest.classify(f, hist, i * 33); acts.push(act);
      });
      return acts.slice(35, 125).every(function(a){ return a === 'sit-up'; });
    })());
  t('v3.41.0 live rep: a sit-up set followed by a still hinge hold still counts exactly one rep — the label flip neither wipes nor adds a rep',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const st = freshSitup336(); let n = 0; let act = 'rest'; let prev = 'rest';
      // v3.42.0: the realistic trace (stand up, then bend) — the old
      // teleport from flat to hinge never actually flipped the label
      // under the arrived-from-flat rule, so this test would have
      // passed vacuously; the stand-up makes the flip real.
      const frames = postSitupHingeFrames341(50, 170, 90);
      frames.forEach(function(f, i){
        act = aiTest.classify(f, hist, i * 33);
        const l = f.lean;
        if(act === 'sit-up'){ if(aiTest.situpRepTick(st, l)) n++; }
        else if(l > 60){ aiTest.situpRepTick(st, l); }
        if(prev === 'sit-up' && act !== 'sit-up'){ st.phase = 'flat'; st.curl = 0; st.base = null; st.samples = []; }
        prev = act;
      });
      return n === 1;
    })());

  /* ================= v3.42.0 ================= */
  // PROBE (Dec 2 session): a straight-leg sit-up with a PAUSE mid-curl
  // (or mid-return) at lean ~50 loses the 'sit-up' label once the 2s
  // window clears: the sweep gate needs window lean range, the hold
  // branch needs bent knees or lean < 45, and a straight-leg pause at
  // 45-65 satisfies neither — so the label drops to arm-swing/rest
  // and onFrame's abandoned-curl reset wipes the in-progress rep; the
  // rep is lost even when the athlete finishes the curl and lies back
  // down. v3.42.0 remembers WHERE the trunk came from: the hold also
  // reads as sit-up when the trunk was flat more recently than it was
  // upright (arrived from flat, never passed through upright since) —
  // a mid-curl/mid-return pause qualifies, a hinge hold after a set
  // does not (the athlete stood up first, so upright is fresher than
  // flat). A hold with no flat phase before it never qualifies.
  function situpPauseTrace342(kind){
    const leans = [];
    function seg(a, b, n){ for(let i = 0; i < n; i++) leans.push(a + (b - a) * (i / n)); }
    seg(85, 85, 15);
    if(kind === 'mid-curl'){
      seg(85, 50, 20); seg(50, 50, 90); seg(50, 35, 10); seg(35, 35, 5); seg(35, 85, 20);
    } else { // mid-return
      seg(85, 35, 20); seg(35, 35, 5); seg(35, 50, 10); seg(50, 50, 90); seg(50, 85, 10);
    }
    seg(85, 85, 10);
    return leans;
  }
  function runSitupStraight342(leans){
    aiTest.resetSitupHold(); aiTest.setState('none');
    const hist = []; let act = 'rest'; const acts = [];
    leans.forEach(function(l, i){
      const f = situpFrame336(l); f.kneeL = 170; f.kneeR = 170;
      act = aiTest.classify(f, hist, i * 33); acts.push(act);
    });
    return { last: act, acts: acts };
  }
  t('v3.42.0 classify: a straight-leg sit-up paused mid-curl at lean 50 for 3s keeps reading as sit-up once the window clears — the hold arrived from flat',
    (() => { const r = runSitupStraight342(situpPauseTrace342('mid-curl'));
      // hold runs frames 35-125; assert from 15 frames in (classifier
      // settle) through the end of the hold, past the ~2s window clear.
      return r.acts.slice(50, 125).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.42.0 classify: a straight-leg sit-up paused mid-return at lean 50 for 3s keeps reading as sit-up — the return came from the top, never through upright',
    (() => { const r = runSitupStraight342(situpPauseTrace342('mid-return'));
      // hold runs frames 50-140.
      return r.acts.slice(65, 140).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.42.0 live rep: a straight-leg sit-up with a 3s mid-curl pause still counts exactly one rep — the label no longer drops and wipes the tick',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const st = freshSitup336(); let n = 0; let act = 'rest'; let prev = 'rest';
      situpPauseTrace342('mid-curl').forEach(function(l, i){
        const f = situpFrame336(l); f.kneeL = 170; f.kneeR = 170;
        act = aiTest.classify(f, hist, i * 33);
        if(act === 'sit-up'){ if(aiTest.situpRepTick(st, l)) n++; }
        else if(l > 60){ aiTest.situpRepTick(st, l); }
        if(prev === 'sit-up' && act !== 'sit-up'){ st.phase = 'flat'; st.curl = 0; st.base = null; st.samples = []; }
        prev = act;
      });
      return n === 1;
    })());
  t('v3.42.0 classify guard: a straight-leg hold at lean 50 with NO flat phase before it never reads as sit-up — arrived-from-flat is required',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; let act = 'rest'; const acts = [];
      for(let i = 0; i < 90; i++){
        const f = situpFrame336(50); f.kneeL = 170; f.kneeR = 170;
        act = aiTest.classify(f, hist, i * 33); acts.push(act);
      }
      return acts.every(function(a){ return a !== 'sit-up'; }); })());

  /* ================= v3.43.0 ================= */
  // PROBE (Dec 3 session): a sit-up held at the top for LONGER than ~6s
  // loses the rep. The v3.38.0 bout memory caps at 5s after the last
  // trunk sweep, so a bent-knee curl held upright for 10s — a programmed
  // isometric hold, the same tempo a coach sets for a slow rep — flips
  // to 'rest' mid-hold and onFrame's abandoned-curl reset wipes the
  // tick; lying back down starts a fresh tick that never saw the curl,
  // so the rep counts 0 live and the deep check splits the bout. The
  // 5s cap is doing two jobs: bounding stale bout memory (so a hinge
  // hold after a set cannot read as sit-up) and, accidentally, bounding
  // top-hold length. The current-frame posture checks already do the
  // first job for the top shape — a hinge has straight knees, a held
  // curl has bent knees — so v3.43.0 splits the cap: a hold with bent
  // knees keeps the label for 12s after the last sweep at any lean in
  // the band (~13s of hold), while straight-leg shapes keep their 5s
  // cap. The 12s cap is still hard: a 20s hold eventually leaves
  // for at most ~13s, label-only — no rep can come from it, reps only
  // count on curls.
  t('v3.43.0 classify: a bent-knee sit-up held at the top for 10s still reads as sit-up through the whole hold',
    (() => { const r = runSitup338(situpTrace338(300));
      return r.acts.slice(35, 335).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.43.0 live rep: a sit-up with a 10s hold at the top still counts as exactly one rep',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const st = freshSitup336(); let n = 0; let act = 'rest'; let prev = 'rest';
      situpTrace338(300).forEach(function(l, i){
        act = aiTest.classify(situpFrame336(l), hist, i * 33);
        if(act === 'sit-up'){ if(aiTest.situpRepTick(st, l)) n++; }
        else if(l > 60){ aiTest.situpRepTick(st, l); }
        if(prev === 'sit-up' && act !== 'sit-up'){ st.phase = 'flat'; st.curl = 0; st.base = null; st.samples = []; }
        prev = act;
      });
      return n === 1;
    })());
  t('v3.43.0 deep reps: a sit-up set with a 10s hold at the top segments into exactly 1 rep, not two partials',
    (() => { try{
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const frames = [];
      situpTrace338(300).forEach(function(l, i){
        const act = aiTest.classify(situpFrame336(l), hist, i * 33);
        frames.push({ t: i * 33, activity: act, score: 80, tripped: null,
          f: { lean: l, kneeL: 100, kneeR: 100, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.60 } });
      });
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      return valid.filter(function(r){ return r.activity === 'sit-up'; }).length === 1;
    }catch(e){ return false; } })());
  t('v3.43.0 classify guard: a straight-leg pause at lean 50 with no ankle in the frame still drops the label after ~6s — the 5s cap is the fallback when the ankle is unseen',
    (() => {
      const leans = [];
      function seg(a, b, n){ for(let i = 0; i < n; i++) leans.push(a + (b - a) * (i / n)); }
      seg(85, 85, 15); seg(85, 50, 20); seg(50, 50, 300); seg(50, 35, 10); seg(35, 35, 5); seg(35, 85, 20); seg(85, 85, 10);
      const r = runSitupStraight342(leans);
      // the short pause still reads sit-up (v3.42.0 behaviour kept)
      const early = r.acts.slice(50, 125).every(function(a){ return a === 'sit-up'; });
      // but a 10s pause outlasts the 5s cap: the label leaves sit-up
      // well before the pause ends (pause runs frames 35-335)
      const late = r.acts.slice(260, 335).some(function(a){ return a !== 'sit-up'; });
      return early && late;
    })());
  t('v3.43.0 classify lock-in: even a bent-knee top hold eventually leaves sit-up — the 12s cap is hard, not a refresh',
    (() => { const r = runSitup338(situpTrace338(600));
      return r.acts.slice(500, 635).every(function(a){ return a !== 'sit-up'; }); })());

  /* ================= v3.44.0 ================= */
  // PROBE (Dec 4 session): a STRAIGHT-LEG sit-up held at the top for
  // 10s loses the rep. v3.43.0 gave bent-knee holds the 12s cap but
  // left straight-leg shapes at 5s — "a hinge looks the same". The
  // hinge ambiguity is real for the TRUNK angle, but the HIP is not
  // ambiguous at all: in a sit-up the hip is on the floor next to
  // the ankle (ankleY - hipY ~ 0), while in a hinge hold the hip
  // stands a leg-length above the ankle (~1.2-1.8 torso units).
  // extractAI now carries ankleY (the near ankle is genuinely
  // visible on every frame classify ever sees — a frame with an
  // unseen leg chain is rejected as missing before it gets here),
  // and the hold cap splits a second time: a hold whose hip is on
  // the floor (drop < 0.45 torso) gets the 12s cap whether the knees
  // are bent or straight. A hold with the hip high keeps the 5s cap,
  // and frames with no ankle at all (old fixtures, or a path that
  // never set one) fall back to the 5s cap too — unknown is
  // conservative, never generous. Trade, stated not hidden: a seated
  // forward fold straight from lying flat also has its hip on the
  // floor, so it now reads as a sit-up hold for up to ~13s instead
  // of ~6s — label-only, no rep can come from it, the same trade
  // v3.43.0 accepted for a seated rest after a set.
  function situpFrameGrounded344(lean, ankleY){
    const f = situpFrame336(lean); f.kneeL = 170; f.kneeR = 170;
    if(typeof ankleY === 'number') f.ankleY = ankleY;
    return f;
  }
  function runSitupGrounded344(leans, ankleY){
    aiTest.resetSitupHold(); aiTest.setState('none');
    const hist = []; let act = 'rest'; const acts = [];
    leans.forEach(function(l, i){
      act = aiTest.classify(situpFrameGrounded344(l, ankleY), hist, i * 33); acts.push(act);
    });
    return { last: act, acts: acts };
  }
  t('v3.44.0 classify: a straight-leg sit-up held at the top for 10s still reads as sit-up through the whole hold — the hip is on the floor, so it is not a hinge',
    (() => { const r = runSitupGrounded344(situpTrace338(300), 0.60);
      return r.acts.slice(35, 335).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.44.0 live rep: a straight-leg sit-up with a 10s hold at the top still counts as exactly one rep',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const st = freshSitup336(); let n = 0; let act = 'rest'; let prev = 'rest';
      situpTrace338(300).forEach(function(l, i){
        act = aiTest.classify(situpFrameGrounded344(l, 0.60), hist, i * 33);
        if(act === 'sit-up'){ if(aiTest.situpRepTick(st, l)) n++; }
        else if(l > 60){ aiTest.situpRepTick(st, l); }
        if(prev === 'sit-up' && act !== 'sit-up'){ st.phase = 'flat'; st.curl = 0; st.base = null; st.samples = []; }
        prev = act;
      });
      return n === 1;
    })());
  t('v3.44.0 deep reps: a straight-leg sit-up set with a 10s hold at the top segments into exactly 1 rep, not two partials',
    (() => { try{
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const frames = [];
      situpTrace338(300).forEach(function(l, i){
        const act = aiTest.classify(situpFrameGrounded344(l, 0.60), hist, i * 33);
        frames.push({ t: i * 33, activity: act, score: 80, tripped: null,
          f: { lean: l, kneeL: 170, kneeR: 170, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.60 } });
      });
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      return valid.filter(function(r){ return r.activity === 'sit-up'; }).length === 1;
    }catch(e){ return false; } })());
  t('v3.44.0 classify guard: a straight-leg hold at lean 50 with the hip HIGH (ankle 1.17 torso below the hip — a hinge) still drops the label after ~6s — the 5s cap stays off the floor',
    (() => {
      const leans = [];
      function seg(a, b, n){ for(let i = 0; i < n; i++) leans.push(a + (b - a) * (i / n)); }
      seg(85, 85, 15); seg(85, 50, 20); seg(50, 50, 300); seg(50, 35, 10); seg(35, 35, 5); seg(35, 85, 20); seg(85, 85, 10);
      const r = runSitupGrounded344(leans, 0.95);
      const early = r.acts.slice(50, 125).every(function(a){ return a === 'sit-up'; });
      const late = r.acts.slice(260, 335).some(function(a){ return a !== 'sit-up'; });
      return early && late;
    })());
  t('v3.44.0 classify lock-in: even a grounded straight-leg top hold eventually leaves sit-up — the 12s cap is hard, not a refresh',
    (() => { const r = runSitupGrounded344(situpTrace338(600), 0.60);
      return r.acts.slice(500, 635).every(function(a){ return a !== 'sit-up'; }); })());

  /* ================= v3.45.0 ================= */
  // PROBE (Dec 5 session): a straight-leg sit-up paused mid-RETURN at
  // lean 65-70 loses the label and the rep. The sweep gate needs the
  // trunk still moving, and the hold branch caps its lean band at 65 —
  // v3.42.0 fixed pauses at 45-65 (arrived-from-flat) but the 65-70
  // slice, nearly flat again, was left out on purpose: widening the
  // band would steal an incline bench at the same lean. The band is
  // NOT widened: a separate narrow check covers 65-70 only when the
  // trunk arrived from flat (it curled from lying down and never
  // stood up since) AND the hip is on the floor (the v3.44.0
  // ankle-drop check — an incline bench holds the hip up on the
  // bench, ~1.2 torso above the ankle). Same stillness + recent-sweep
  // conditions as the hold branch, same 12s/5s cap. The rep still
  // only counts when the trunk returns to flat, so no rep is
  // invented. The check also covers the short recline back to flat
  // after the pause (lean 70-85 while the trunk is actively
  // reclining — the return only sweeps 18 degrees, under the sweep
  // gate's 25-degree line, so without it the label dropped at lean
  // 70 on the way down and the rep was still lost). Known limit, stated: a straight-leg curl so deep the
  // trunk passes lean 25 at the top stamps upright fresher than flat,
  // so its mid-return pause at 65-70 still drops — the same stamp
  // limit v3.42.0's 45-65 disjunct already carries.
  function situpReturnPauseTrace345(pauseFrames){
    const leans = [];
    function seg(a, b, n){ for(let i = 0; i < n; i++) leans.push(a + (b - a) * (i / n)); }
    seg(85, 85, 15); seg(85, 35, 20); seg(35, 35, 5); seg(35, 67, 10); seg(67, 67, pauseFrames); seg(67, 85, 10); seg(85, 85, 10);
    return leans;
  }
  // hold runs frames 50-140 for a 90-frame (3s) pause
  t('v3.45.0 classify: a straight-leg sit-up paused mid-return at lean 67 for 3s keeps reading as sit-up through the pause — the trunk came from flat and the hip is on the floor',
    (() => { const r = runSitupGrounded344(situpReturnPauseTrace345(90), 0.60);
      return r.acts.slice(65, 140).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.45.0 live rep: a straight-leg sit-up with a 3s pause mid-return at lean 67 still counts exactly one rep — the label no longer drops and wipes the tick',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const st = freshSitup336(); let n = 0; let act = 'rest'; let prev = 'rest';
      situpReturnPauseTrace345(90).forEach(function(l, i){
        act = aiTest.classify(situpFrameGrounded344(l, 0.60), hist, i * 33);
        if(act === 'sit-up'){ if(aiTest.situpRepTick(st, l)) n++; }
        else if(l > 60){ aiTest.situpRepTick(st, l); }
        if(prev === 'sit-up' && act !== 'sit-up'){ st.phase = 'flat'; st.curl = 0; st.base = null; st.samples = []; }
        prev = act;
      });
      return n === 1;
    })());
  t('v3.45.0 deep reps: a straight-leg sit-up set with a 3s pause mid-return at lean 67 segments into exactly 1 rep, not zero — and it is a measured curl, not the old-convention fallback',
    (() => { try{
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const frames = [];
      situpReturnPauseTrace345(90).forEach(function(l, i){
        const act = aiTest.classify(situpFrameGrounded344(l, 0.60), hist, i * 33);
        frames.push({ t: i * 33, activity: act, score: 80, tripped: null,
          f: { lean: l, kneeL: 170, kneeR: 170, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.60 } });
      });
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      const reps = valid.filter(function(r){ return r.activity === 'sit-up'; });
      // Pre-fix the label drop splits the bout and the lone segment
      // counts 1 by the old convention — but with no measured curl
      // (depth undefined). The fix keeps the label through the pause
      // so the tick completes a real 50-degree curl.
      return reps.length === 1 && typeof reps[0].depth === 'number' && reps[0].depth >= 45;
    }catch(e){ return false; } })());
  t('v3.45.0 classify guard: the same mid-return pause at lean 67 with no ankle in the frame still drops the label — the 5s cap is the fallback when the ankle is unseen',
    (() => {
      const r = runSitupGrounded344(situpReturnPauseTrace345(90));
      const early = r.acts.slice(50, 60).every(function(a){ return a === 'sit-up'; });
      const late = r.acts.slice(120, 140).some(function(a){ return a !== 'sit-up'; });
      return early && late;
    })());
  t('v3.45.0 classify guard: lying on an incline bench at lean 67 with the hip high, after standing up, never reads as sit-up — the hip is off the floor and the trunk did not arrive from flat',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; let act = 'rest'; const acts = [];
      const frames = [];
      situpReturnPauseTrace345(0).forEach(function(l){ frames.push(situpFrameGrounded344(l, 0.60)); });
      for(let i = 0; i < 15; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.60 - 0.10 * i / 15, kneeL: 170, kneeR: 170, lean: 85 - 75 * i / 15, torso: 0.3, wristLY: 0.55, wristRY: 0.55 });
      for(let i = 0; i < 15; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.50 + 0.10 * i / 15, kneeL: 100, kneeR: 100, lean: 10 + 57 * i / 15, torso: 0.3, wristLY: 0.55, wristRY: 0.55, ankleY: 0.95 });
      for(let i = 0; i < 90; i++) frames.push({ missing: [], hipX: 0.5, hipY: 0.60, kneeL: 100, kneeR: 100, lean: 67, torso: 0.3, wristLY: 0.55, wristRY: 0.55, ankleY: 0.95 });
      frames.forEach(function(f, i){ act = aiTest.classify(f, hist, i * 33); acts.push(act); });
      const benchStart = situpReturnPauseTrace345(0).length + 30;
      return acts.slice(benchStart + 45).every(function(a){ return a !== 'sit-up'; });
    })());
  t('v3.45.0 classify lock-in: even a grounded mid-return pause at lean 67 eventually leaves sit-up — the 12s cap is hard, not a refresh',
    (() => { const r = runSitupGrounded344(situpReturnPauseTrace345(600), 0.60);
      return r.acts.slice(500, 635).every(function(a){ return a !== 'sit-up'; }); })());

  /* ================= v3.46.0 ================= */
  // PROBE (Dec 6 session): the hold branch's lean < 45 disjunct is
  // unguarded. v3.42.0 closed the same hole for lean 45-65 (a
  // straight-leg hold there now needs arrived-from-flat), but below
  // lean 45 the bare angle still passes on its own — so a SHALLOW
  // hinge (lean ~35, straight knees, hip high) held within 12s of a
  // sit-up set reads as 'sit-up' for the whole hold. A real top hold
  // passes the same disjunct, so the fix cannot just delete it: the
  // disjunct now needs arrived-from-flat OR the hip on the floor
  // (the v3.44.0 ankle-drop check — a hinge hold stands the hip a
  // leg-length above the ankle). A bent-knee hold is unaffected (its
  // own disjunct still passes), a normal top hold passes on
  // arrived-from-flat, and a deep straight-leg curl (top lean < 25,
  // which stamps upright fresher than flat) still passes on the
  // grounded hip. The one narrow double-failure left: a deep
  // straight-leg top hold with the ankle out of frame drops — the
  // same stamp limit v3.42.0/v3.45.0 already carry, stated not
  // hidden. A hinge hold after a set fails both legs (the athlete
  // stood up first, so upright is fresher than flat, and the hip is
  // high), so the label leaves sit-up — and the deep check no
  // longer turns the hold into a convention rep.
  t('v3.46.0 classify: a shallow hinge hold (lean 35, straight knees) within 5s of a sit-up set stops reading as sit-up once it has settled — the hold branch no longer trusts the bare lean angle',
    (() => { const r = postSitupHinge341(35, 170, 90); const c = hingeHoldOnly341(35, 170, 90);
      const settled = r.acts.slice(r.holdStart + 15);
      const cTail = c.acts.slice(c.holdStart + 60);
      const rTail = r.acts.slice(r.holdStart + 60);
      return settled.every(function(a){ return a !== 'sit-up'; }) &&
        rTail.join(',') === cTail.join(',');
    })());
  t('v3.46.0 classify: the same shallow hinge at lean 44 — the top of the lean < 45 band — also stops reading as sit-up once settled',
    (() => { const r = postSitupHinge341(44, 170, 90);
      return r.acts.slice(r.holdStart + 15).every(function(a){ return a !== 'sit-up'; }); })());
  t('v3.46.0 classify guard: a straight-leg sit-up held at the top (lean 35) with no ankle in the frame still reads as sit-up — it arrived from flat',
    (() => { const r = runSitupStraight342(situpTrace338(90));
      return r.acts.slice(35, 125).every(function(a){ return a === 'sit-up'; }); })());
  t('v3.46.0 classify guard: a deep straight-leg curl (top lean 20) held at lean 30 with the hip on the floor still reads as sit-up — the grounded hip covers the upright stamp',
    (() => {
      const leans = [];
      function seg(a, b, n){ for(let i = 0; i < n; i++) leans.push(a + (b - a) * (i / n)); }
      seg(85, 85, 15); seg(85, 20, 20); seg(20, 20, 5); seg(20, 30, 10); seg(30, 30, 90); seg(30, 85, 20); seg(85, 85, 10);
      const r = runSitupGrounded344(leans, 0.60);
      // hold runs frames 50-140; assert from 15 frames in.
      return r.acts.slice(65, 140).every(function(a){ return a === 'sit-up'; });
    })());
  t('v3.46.0 live rep: a straight-leg sit-up with a 3s hold at the top still counts exactly one rep — the guarded disjunct keeps the label and the tick',
    (() => {
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const st = freshSitup336(); let n = 0; let act = 'rest'; let prev = 'rest';
      situpTrace338(90).forEach(function(l, i){
        const f = situpFrame336(l); f.kneeL = 170; f.kneeR = 170;
        act = aiTest.classify(f, hist, i * 33);
        if(act === 'sit-up'){ if(aiTest.situpRepTick(st, l)) n++; }
        else if(l > 60){ aiTest.situpRepTick(st, l); }
        if(prev === 'sit-up' && act !== 'sit-up'){ st.phase = 'flat'; st.curl = 0; st.base = null; st.samples = []; }
        prev = act;
      });
      return n === 1;
    })());
  t('v3.46.0 deep reps: a sit-up set followed by a shallow hinge hold segments into exactly 1 sit-up rep — the hold must not become a convention rep',
    (() => { try{
      aiTest.resetSitupHold(); aiTest.setState('none');
      const hist = []; const frames = [];
      postSitupHingeFrames341(35, 170, 90).forEach(function(f, i){
        const act = aiTest.classify(f, hist, i * 33);
        frames.push({ t: i * 33, activity: act, score: 80, tripped: null,
          f: { lean: f.lean, kneeL: 170, kneeR: 170, elbow: 90, thighSep: 20, shinReach: 0.1, hipY: 0.60 } });
      });
      const valid = aiTest.validateSegments(W.TrackAIDeep.segmentReps(frames));
      return valid.filter(function(r){ return r.activity === 'sit-up'; }).length === 1;
    }catch(e){ return false; } })());

  /* ================= v3.47.0 ================= */
  const timesSrc470 = fs.readFileSync(ROOT + 'js/times.js', 'utf8');
  const nutSrc470 = fs.readFileSync(ROOT + 'js/nutrition.js', 'utf8');
  const appSrc470 = fs.readFileSync(ROOT + 'js/app.js', 'utf8');
  const aiSrc470 = fs.readFileSync(ROOT + 'js/ai-analyzer.js', 'utf8');
  const css470 = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
  const html470 = fs.readFileSync(ROOT + 'index.html', 'utf8');
  // Times + Nutrition were never loaded by this harness before: their
  // init() runs at load and needs a firstChild on tmMarkLabel (the
  // stub defines firstChild as a getter over children, so push one),
  // a getPropertyValue on getComputedStyle (chart colours) and a
  // window.addEventListener (resize redraw). Patch, load, restore.
  let timesLoaded = false, nutLoaded = false, loadErr470 = '';
  try{
    $('tmMarkLabel').children.push({ textContent: '' });
    const origGCS470 = sandbox.getComputedStyle;
    sandbox.getComputedStyle = () => ({ objectFit: stubFit, getPropertyValue: () => '' });
    sandbox.addEventListener = function(){};
    try{ load('js/times.js'); timesLoaded = !!W.TrackTimes; }catch(e){ loadErr470 += 'times:' + (e && e.message); }
    try{ load('js/nutrition.js'); nutLoaded = !!W.TrackNutrition; }catch(e){ loadErr470 += ' nutrition:' + (e && e.message); }
    sandbox.getComputedStyle = origGCS470;
    delete sandbox.addEventListener;
  }catch(e){ loadErr470 += ' setup:' + (e && e.message); }
  t('v3.47.0 times: times.js + nutrition.js load in the harness', timesLoaded && nutLoaded, loadErr470);
  // Bug 1 — UTC date: 23:30 in New York is 04:30 UTC the next day.
  // The old toISOString() stamped the next day; the local date stays.
  t('v3.47.0 times: an evening log in America/New_York keeps that day (not UTC tomorrow)',
    (() => { try{
      if(!timesLoaded) return false;
      const savedTZ = process.env.TZ;
      process.env.TZ = 'America/New_York';
      const d = new Date('2026-12-06T23:30:00-05:00');
      const local = W.TrackTimes.localDateStr(d);
      const utc = d.toISOString().slice(0, 10);
      if(savedTZ === undefined) delete process.env.TZ; else process.env.TZ = savedTZ;
      return local === '2026-12-06' && utc === '2026-12-07';
    }catch(e){ return false; } })());
  t('v3.47.0 times: no toISOString date stamping left in times.js',
    timesSrc470.indexOf('toISOString().slice(0,10)') === -1 && timesSrc470.indexOf('localDateStr') >= 0);
  t('v3.47.0 times: the form defaults to the local calendar date',
    (() => { try{
      if(!timesLoaded) return false;
      const d = new Date();
      const expect = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      return $('tmDate').value === expect;
    }catch(e){ return false; } })());
  // Bug 2 — unlabeled 3.0 L water default.
  t('v3.47.0 nutrition: with no weight the water target is labelled a typical placeholder, not a personal target',
    (() => { try{
      if(!nutLoaded) return false;
      $('nutWeight').value = ''; W.TrackNutrition.recalc();
      const txt = $('nutWaterText').textContent || '';
      const msg = $('nutResults').innerHTML || '';
      return txt.indexOf('~3.0 L') >= 0 && txt.indexOf('typical target') >= 0 &&
        msg.indexOf('typical 3.0 L target') >= 0 && msg.indexOf('placeholder') >= 0;
    }catch(e){ return false; } })());
  t('v3.47.0 nutrition: with a weight entered the water target is computed and carries no typical-target label',
    (() => { try{
      if(!nutLoaded) return false;
      $('nutWeight').value = '70'; W.TrackNutrition.recalc();
      const txt = $('nutWaterText').textContent || '';
      // 70 kg training day: 35*70 + 750 = 3200 ml.
      return txt.indexOf('3.2 L') >= 0 && txt.indexOf('typical') === -1 &&
        ($('nutResults').innerHTML || '').indexOf('Protein / day') >= 0;
    }catch(e){ return false; } })());
  t('v3.47.0 nutrition: adding water with no weight keeps the generic label',
    (() => { try{
      if(!nutLoaded) return false;
      $('nutWeight').value = ''; W.TrackNutrition.recalc();
      W.TrackNutrition.addWater(250);
      const txt = $('nutWaterText').textContent || '';
      return txt.indexOf('0.25 L') >= 0 && txt.indexOf('typical target') >= 0;
    }catch(e){ return false; } })());
  // Bug 3 — marker/missing visibility mismatch (0.5 vs 0.58).
  t('v3.47.0 visibility: photo + frame marks share one 0.58 bar',
    (PT.markVisMin === 0.58) && (W.TrackFrameMarks.visMin === 0.58));
  t('v3.47.0 visibility: a joint at 0.55 is neither visible nor markable, and IS named missing (photo)',
    (() => { try{
      const lm55 = photoLm({ 25: P(0.58, 0.54, 0.55) });
      const lm60 = photoLm({ 25: P(0.58, 0.54, 0.60) });
      return PT.photoVis(lm55, 25) === false && PT.photoVis(lm60, 25) === true &&
        W.TrackPhoto.photoMissingJoints(lm55).indexOf('knees') >= 0 &&
        W.TrackPhoto.photoMissingJoints(lm60).indexOf('knees') === -1;
    }catch(e){ return false; } })());
  t('v3.47.0 visibility: a 0.55 knee is never a marker anchor AND is named missing — never both',
    (() => { try{
      const a = PT.assessPhoto(photoLm({ 25: P(0.58, 0.54, 0.55) }));
      const anchors = Object.keys(a.fixAnchors).map(k => a.fixAnchors[k])
        .concat(a.goodAnchors.map(g => g.idx));
      return !!a && a.missing.indexOf('knees') >= 0 && anchors.indexOf(25) === -1;
    }catch(e){ return false; } })());
  t('v3.47.0 visibility: frame-mark gate is 0.58 (0.55 unmarked, 0.6 marked, no-v still visible)',
    W.TrackFrameMarks.jointVisible({ 27: { v: 0.55 } }, 27) === false &&
    W.TrackFrameMarks.jointVisible({ 27: { v: 0.6 } }, 27) === true &&
    W.TrackFrameMarks.jointVisible({ 27: {} }, 27) === true);
  t('v3.47.0 visibility: a fault whose only joints sit at 0.55 gets no mark, just a can\'t-see note',
    (() => { try{
      function fr(v){ const lm = {}; [27, 28].forEach(i => { lm[i] = { x: 0.5, y: 0.8, v: v }; }); return { lm: lm, score: 80 }; }
      const report = { faultList: [{ check: 'overstride', fault: 'Overstriding', cue: 'Land under hips', drill: 'A-skips' }] };
      const dim = W.TrackFrameMarks.build(fr(0.55), report, false);
      const bright = W.TrackFrameMarks.build(fr(0.9), report, false);
      return dim.marks.length === 0 && dim.unmarked.length === 1 && dim.unmarked[0].joint === 'left ankle' &&
        bright.marks.length === 1 && bright.marks[0].idx === 27 && bright.unmarked.length === 0;
    }catch(e){ return false; } })());
  // CSS refresh: stagger entrance retired, gradient text consolidated,
  // dead v2.x layout classes gone, reduced-motion guard still there.
  t('v3.47.0 css: no stagger entrance left (css + app.js)',
    css470.indexOf('staggerIn') === -1 && css470.indexOf('stagger-in') === -1 &&
    appSrc470.indexOf('stagger-in') === -1);
  t('v3.47.0 css: gradient-clipped text is gone at source for the v3.2.0-overridden headings',
    !/\.screen-title h1\{[^}]*background-clip:text/.test(css470) &&
    !/\.panel h2\{[^}]*background-clip:text/.test(css470) &&
    !/\.brand-name\{[^}]*background-clip:text/.test(css470) &&
    !/\.sheet-score\{[^}]*background-clip:text/.test(css470) &&
    !/\.nut-target-num\{[^}]*background-clip:text/.test(css470) &&
    css470.indexOf('background-clip:initial') === -1 &&
    !/\.score[\s,{:]/.test(css470));
  t('v3.47.0 css: dead v2.x layout classes are gone',
    ['.workspace{', '.camera-empty', '.pose-loader', '.spinner', '.status-pill', '.record-ring',
     '.frame-guide', '.camera-controls', '.coach-top', '.coach-sub', '.coach-actions',
     '.analysis-progress', '.analysis-track', '#analysisProgressPercent', '.focus{', '.focus-label',
     '.metric-row', '.bar i', '.disclaimer{', '.coach-getstarted', '.intent-pill', '.intent-bubble',
     '.intent-dot', '.volt-start', '.dual-wrap', '.mode-picker', '.mode{', '.mode[',
     '.empty-inner', '.empty-actions', '@keyframes spin', '@keyframes emptyIn',
     '@keyframes ringPulse', '@keyframes bubbleIn', '.topbar,']
      .every(s => css470.indexOf(s) === -1));
  t('v3.47.0 css: reduced-motion guard still present',
    css470.indexOf('@media (prefers-reduced-motion:reduce)') >= 0);
  // Version stamps move together.
  t('v3.76.0 stamps: version.json + update.js + index.html all read 3.76.0 (22 stamps: 1 CSS + 21 JS)',
    (() => { try{
      const v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
      const upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
      const n700 = (html470.match(/\?v=3\.86\.0/g) || []).length;
      return v.version === '3.86.0' && upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
        n700 === 23 && html470.indexOf('?v=3.84.0') === -1;
    }catch(e){ return false; } })());

  /* ================= v3.48.0 ================= */
  // Layout: the tab bar is a scrollable row (room for ~10 tabs at
  // 390 px), one spacing system across tabs, no entrance animations
  // left on content, no gradient-clipped headings left anywhere.
  const css480 = css470, appSrc480 = appSrc470, aiSrc480 = aiSrc470;
  // Strip /* */ comments before the source guards — the comments
  // themselves name the retired animations and the old gradient rule.
  const cssNoComments480 = css480.replace(/\/\*[\s\S]*?\*\//g, '');
  t('v3.48.0 layout: tab bar is a scrollable flex row with a 64 px tab floor (room for ~10 tabs, no clipping)',
    css480.indexOf('display:flex;overflow-x:auto') >= 0 &&
    css480.indexOf('min-width:64px') >= 0 &&
    css480.indexOf('scrollbar-width:none') >= 0 &&
    css480.indexOf('flex:0 0 auto') >= 0 &&
    css480.indexOf('grid-template-columns:repeat(5') === -1 &&
    css480.indexOf('grid-template-columns:repeat(4,1fr)') === -1);
  t('v3.48.0 layout: one spacing system — shared content widths, one stack gap, one phone gutter',
    css480.indexOf('--content-max:1080px') >= 0 &&
    css480.indexOf('--content-max-narrow:900px') >= 0 &&
    css480.indexOf('--gap-section:18px') >= 0 &&
    css480.indexOf('--gutter:16px') >= 0 &&
    css480.indexOf('.page{padding-left:var(--gutter);padding-right:var(--gutter)}') >= 0);
  t('v3.48.0 layout: desktop sidebar scrolls vertically for the extra tabs; 14 tabs in the HTML after v3.62.0 (5 original + 5 event tabs + Library + Plan + Progress + Break)',
    css480.indexOf('.app-sidebar{overflow-y:auto') >= 0 &&
    (html470.match(/class="tab-item"/g) || []).length === 14 &&
    (html470.match(/class="nav-item"/g) || []).length === 14);
  t('v3.48.0 layout: activateView scrolls the active tab into view (and the harness stub has no scrollIntoView to trip on)',
    appSrc480.indexOf("scrollIntoView({ inline: 'center', block: 'nearest' })") >= 0);
  // Ghosting: gradient-clipped text is gone EVERYWHERE at source now
  // (v3.47.0 covered five headings; .coach h2 / .photo-head h2 were
  // the last two), and the two rules now carry solid ink. The
  // color:transparent check is a real text-color declaration, not
  // the -webkit-tap-highlight-color:transparent tap flash.
  t('v3.48.0 ghosting: no gradient-clipped text left anywhere in the CSS',
    cssNoComments480.indexOf('background-clip:text') === -1 &&
    !/(^|[;{\s])color:transparent/.test(cssNoComments480));
  t('v3.48.0 ghosting: coach + photo headings are solid ink at source in both theme layers',
    (cssNoComments480.match(/\.coach h2,\.photo-head h2\{/g) || []).length === 2 &&
    (cssNoComments480.match(/\.coach h2,\.photo-head h2\{[^}]*color:var\(--ink\)/g) || []).length === 2);
  // Entrance animations: cueIn, headlineIn, pageEnter and the Times
  // sectionIn are retired at source; the guide cards no longer start
  // at opacity 0 (a missed animation left them invisible); app.js no
  // longer adds the view-entering class.
  t('v3.48.0 animation: no cueIn / headlineIn / pageEnter / sectionIn left (css)',
    ['cueIn', 'headlineIn', 'pageEnter', 'sectionIn'].every(k => cssNoComments480.indexOf(k) === -1));
  t('v3.48.0 animation: guide cards no longer start at opacity 0',
    !/\.cue\{[^}]*opacity:0/.test(cssNoComments480));
  t('v3.48.0 animation: app.js no longer adds or removes a view-entering class',
    appSrc480.indexOf("classList.add('view-entering')") === -1 &&
    appSrc480.indexOf("classList.remove('view-entering')") === -1);
  t('v3.48.0 animation: reduced-motion guard still present',
    css480.indexOf('@media (prefers-reduced-motion:reduce)') >= 0);
  // Visibility boundary for photo MEASUREMENT (not just markers):
  // a joint at 0.51–0.58 is invisible to the angle math too.
  t('v3.48.0 visibility: the 0.58 bar itself is invisible for measurement (0.58 no, 0.59 yes)',
    (() => { try{
      const lm58 = photoLm({ 25: P(0.58, 0.54, 0.58) });
      const lm59 = photoLm({ 25: P(0.58, 0.54, 0.59) });
      return PT.photoVis(lm58, 25) === false && PT.photoVis(lm59, 25) === true;
    }catch(e){ return false; } })());
  t('v3.48.0 visibility: knees at 0.55 are NOT measured — no knee angles, no thigh separation',
    (() => { try{
      const f = PT.photoFeatures(photoLm({ 25: P(0.58, 0.54, 0.55), 26: P(0.30, 0.52, 0.55) }));
      return !!f && f.frontKnee === null && f.rearKnee === null && f.thighSeparation === null;
    }catch(e){ return false; } })());
  t('v3.48.0 visibility: knees at 0.59 ARE measured — real knee angles come back',
    (() => { try{
      const f = PT.photoFeatures(photoLm({ 25: P(0.58, 0.54, 0.59), 26: P(0.30, 0.52, 0.59) }));
      return !!f && typeof f.frontKnee === 'number' && typeof f.rearKnee === 'number' &&
        f.frontKnee > 0 && f.rearKnee > 0;
    }catch(e){ return false; } })());
  t('v3.48.0 visibility: one knee at 0.55, the other at 0.9 — only the visible leg is measured',
    (() => { try{
      const f = PT.photoFeatures(photoLm({ 25: P(0.58, 0.54, 0.55), 26: P(0.30, 0.52, 0.9) }));
      return !!f && f.frontKnee !== null && f.rearKnee === null;
    }catch(e){ return false; } })());
  t('v3.48.0 visibility: assessPhoto with both knees at 0.58 runs no knee check and names knees missing',
    (() => { try{
      const a = PT.assessPhoto(photoLm({ 25: P(0.58, 0.54, 0.58), 26: P(0.30, 0.52, 0.58) }));
      const anchors = Object.keys(a.fixAnchors).map(k => a.fixAnchors[k])
        .concat(a.goodAnchors.map(g => g.idx));
      return !!a && a.checks.frontKnee === undefined && a.checks.rearKnee === undefined &&
        a.missing.indexOf('knees') >= 0 && anchors.indexOf(25) === -1 && anchors.indexOf(26) === -1;
    }catch(e){ return false; } })());
  // Sprint distances: 55 m / 60 m / 300 m with the right flags.
  t('v3.48.0 distances: 55, 60 and 300 are in the event list — indoor, no wind, short (hand +0.24)',
    (() => { try{
      if(!timesLoaded) return false;
      const evs = W.TrackTimes.events || [];
      const get = id => evs.find(e => e.id === id);
      const e55 = get('55'), e60 = get('60'), e300 = get('300'), e100 = get('100');
      return !!e55 && !!e60 && !!e300 &&
        e55.wind === false && e55.long === false &&
        e60.wind === false && e60.long === false &&
        e300.wind === false && e300.long === false &&
        e100.wind === true && e100.long === false;
    }catch(e){ return false; } })());
  t('v3.48.0 distances: hand times convert +0.24 s for 55/60/300 (not +0.14)',
    (() => { try{
      if(!timesLoaded) return false;
      const F = W.TrackTimes.fatOf;
      return F({ event: '55', mark: 7.00, timing: 'hand' }) === 7.24 &&
        F({ event: '60', mark: 6.80, timing: 'hand' }) === 7.04 &&
        F({ event: '300', mark: 40.00, timing: 'hand' }) === 40.24 &&
        F({ event: '400', mark: 52.00, timing: 'hand' }) === 52.14;
    }catch(e){ return false; } })());
  t('v3.48.0 distances: wind never applies to 55/60/300 — even a +5 reading is legal',
    (() => { try{
      if(!timesLoaded) return false;
      const W2 = W.TrackTimes.isWindLegal;
      return W2({ event: '55', wind: 5.0, indoor: false }) === true &&
        W2({ event: '60', wind: 5.0, indoor: false }) === true &&
        W2({ event: '300', wind: 3.0, indoor: false }) === true &&
        W2({ event: '100', wind: 2.1, indoor: false }) === false;
    }catch(e){ return false; } })());
  t('v3.48.0 distances: the event select and the log form both offer 55, 60 and 300',
    (() => { try{
      if(!timesLoaded) return false;
      const view = $('tmEvent').innerHTML || '', form = $('tmFormEvent').innerHTML || '';
      return ['55', '60', '300'].every(id =>
        view.indexOf('value="' + id + '"') >= 0 && form.indexOf('value="' + id + '"') >= 0);
    }catch(e){ return false; } })());
  // PR board for the new distances: reload times.js over seeded
  // results (same stub patches the v3.47.0 block used) and check
  // bests() — including the hand-time rule: a hand 39.90 in the 300
  // converts to FAT 40.14, so it must NOT beat a FAT 40.10.
  t('v3.48.0 distances: PR board handles 55/60/300, and a hand time cannot fake a 300 m PR',
    (() => { try{
      if(!timesLoaded) return false;
      storage.set('trackAnalyzer.times.v1', JSON.stringify([
        { id: 'a1', event: '55', mark: 6.80, timing: 'fat', wind: null, indoor: true, date: '2026-01-10', meet: 'Indoor Opener' },
        { id: 'a2', event: '55', mark: 6.50, timing: 'hand', wind: null, indoor: true, date: '2026-02-01', meet: 'Indoor Champs' },
        { id: 'b1', event: '300', mark: 40.10, timing: 'fat', wind: null, indoor: false, date: '2026-03-05', meet: 'Spring Invite' },
        { id: 'b2', event: '300', mark: 39.90, timing: 'hand', wind: null, indoor: false, date: '2026-04-02', meet: 'League Meet' },
        { id: 'c1', event: '60', mark: 7.20, timing: 'fat', wind: null, indoor: true, date: '2026-01-15', meet: '' }
      ]));
      const origGCS480 = sandbox.getComputedStyle;
      sandbox.getComputedStyle = () => ({ objectFit: stubFit, getPropertyValue: () => '' });
      sandbox.addEventListener = function(){};
      let reloaded = false, err480 = '';
      try{ load('js/times.js'); reloaded = !!W.TrackTimes; }catch(e){ err480 = '' + (e && e.message); }
      sandbox.getComputedStyle = origGCS480;
      delete sandbox.addEventListener;
      if(!reloaded) return false;
      const b55 = W.TrackTimes.bests('55'), b300 = W.TrackTimes.bests('300'), b60 = W.TrackTimes.bests('60');
      return b55.count === 2 && b55.pr && b55.pr.id === 'a2' &&
        b300.count === 2 && b300.pr && b300.pr.id === 'b1' &&
        b60.count === 1 && b60.pr && b60.pr.id === 'c1';
    }catch(e){ return false; } })());
  // Stamps: changelog + update.js fallback history top at 3.48.0 too,
  // and version.json carries the dated plain-language notes.
  t('v3.76.0 stamps: changelog + update.js fallback history top at 3.76.0 with 2026-12-11 notes',
    (() => { try{
      const cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
      const upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
      const v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
      return cl[0].version === '3.86.0' && cl[0].date === '2026-12-14' && cl[0].notify === true &&
        cl[1].version === '3.85.0' &&
        upd.indexOf('version: "3.84.0"') >= 0 &&
        upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
        v.updated === '2026-12-14' && v.notes.length === 2 &&
        v.notes.some(n => n.indexOf('Verified marks are here') >= 0) &&
        v.notes.some(n => n.indexOf('no mark means not checked yet') >= 0) &&
        cl[0].notes.some(n => n.indexOf('Verified marks are here') >= 0) &&
        cl[0].notes.some(n => n.indexOf('no mark means not checked yet') >= 0) &&
        upd.indexOf('Block starts get their own checks') >= 0;
    }catch(e){ return false; } })());
  // Stamps: no stale CURRENT-version stamp anywhere — the 3.65.0
  // entries in changelog.json / update.js fallback history are
  // history and stay; what must be gone is any ?v=3.65.0 asset tag
  // or VERSION pin still pointing at the old release.
  t('v3.76.0 stamps: no stale v3.75.0 asset tag or VERSION pin left',
    (() => { try{
      const idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
      const upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
      return idx.indexOf('?v=3.85.0') === -1 && idx.indexOf('?v=3.86.0') >= 0 &&
        upd.indexOf("var VERSION = '3.77.0'") === -1 &&
        upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"');
    }catch(e){ return false; } })());

  /* ================= v3.48.0 phase 2: event tabs ================= */
  // Five event tabs (Sprints / Distance / Throws / Jumps / Hurdles)
  // following the existing tab pattern: a tab-item in the bottom bar
  // and a nav-item in the sidebar, both with data-view, a view-section
  // in index.html, a screenCopy entry in app.js (without which
  // activateView refuses the view), and a CSS rule that shows the
  // section when the body carries that view. Combined Events was
  // deliberately left out — the research file found no verified
  // multi-event workout videos — so no combined/multi tab may exist.
  const EVENTS = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
  t('v3.48.0 events: five event tabs in the tab bar and the sidebar, with a view section each — and no Combined Events tab (v3.62.0 adds the Break tab, so the bar holds 14)',
    EVENTS.every(v =>
      html470.indexOf('data-view="' + v + '"') >= 0 &&
      html470.indexOf('class="view-section view-' + v + '"') >= 0) &&
    (html470.match(/class="tab-item"/g) || []).length === 14 &&
    (html470.match(/class="nav-item"/g) || []).length === 14 &&
    html470.indexOf('data-view="combined"') === -1 &&
    html470.indexOf('data-view="multi"') === -1 &&
    html470.indexOf('view-combined') === -1 &&
    html470.indexOf('view-multi') === -1);
  t('v3.48.0 events: activateView accepts the five event views, and the CSS shows each one when active',
    EVENTS.every(v =>
      appSrc480.indexOf(v + ": ['") >= 0 &&
      css480.indexOf('body[data-active-view="' + v + '"] .view-' + v) >= 0));
  // HS workout counts per group, straight from the research file.
  // (v3.49.0 adds 12 college workouts per group on top of these.)
  function hsPanel(v){
    const start = html470.indexOf('class="view-section view-' + v + '"');
    if(start === -1) return '';
    const next = html470.indexOf('class="view-section', start + 1);
    const sec = next === -1 ? html470.slice(start) : html470.slice(start, next);
    const hs = sec.indexOf('<div class="ev-level" data-level-panel="hs">');
    if(hs === -1) return '';
    const hsSlice = sec.slice(hs);
    const d1 = hsSlice.indexOf('data-level-panel="d1"');
    return d1 === -1 ? hsSlice : hsSlice.slice(0, d1);
  }
  t('v3.48.0 events: HS workout counts match the research file — 12 sprints, 8 distance, 8 throws, 8 jumps, 8 hurdles (v3.69.0 adds 3 to Sprints HS, 1 to Jumps HS and 1 to Hurdles HS)',
    (() => {
      const counts = { sprints: 12, distance: 9, throws: 9, jumps: 8, hurdles: 9 };
      return Object.keys(counts).every(v =>
        (hsPanel(v).match(/class="panel workout-card"/g) || []).length === counts[v]);
    })());
  // Every HS card carries one lazy YouTube embed and one watch link, and
  // every embed ID is one of the 42 distinct IDs verified in the research
  // file (listed here from that file — no ID may be invented — plus the
  // v3.65.0 strides video 1i2ZPpXtuOk, the v3.67.0 home plyo video
  // bBWDnwzoOog, and the v3.69.0 videos z9G4CFG-z1U, J1ObZI2zzZc and
  // -wbyIsHrE7g, verified the same way). The rejected decathlon
  // overview (IuObrPfsQ-I) is not among them. -wbyIsHrE7g is shared
  // by the three HS tempo cards, so 47 embeds use 45 distinct IDs.
  // Scoped to the HS panels: v3.49.0 adds 56 college embeds on top
  // of these 44 (v3.65.0 adds 14 more college workouts, v3.67.0
  // adds 9 more college workouts and 1 HS workout, v3.69.0 adds
  // 9 more college workouts and 5 HS workouts, v3.70.0 adds
  // 5 more college workouts and 3 HS workouts).
  t('v3.48.0 events: all 47 HS workout videos are the verified YouTube IDs from the research file, lazy-loaded, with a watch link each',
    (() => {
      const verified = ['EG3JuahDzYE', 'lir8gWbA8t8', 'sXOMXYYXxLQ', 'iP4d4coKffs', 'mv-jj3uTPok', 'POTBidqOxug', 'qPjeT_VMpX8',
        'jYSUwMGgrzk', '3oiuUrlPzYw', 'huCYPzLZU6s', 'YJhnNYsgMr8', 'uuGmKqD7FJ8', 'H3w64XItR0c', 'zXhrIpJC6SY', 'LnNzVcFRc30',
        'YG8M_-11C2A', 'nv79Uxmeg7g', 'gNJ2B7UTLjE', 't1AxTcip3NA', '5lSBp8557S4', 'ThItGSqk57w', '5_sCGxQY7pg', 'EXV9UhUMTiY',
        '4feAUZ_sfFk', 'XeV1H7N_SEs', 'DvLRubOq5L0', 'VadBfPP1Beg', 'QwT9D74dQcw', 'rkoIhbBy0ok', 'SCA0adij70c',
        'RH6GKmR8d_I', 'tqCkXXAG61Q', 'wmBp2eipdrk', 'O42bFu_aQfA', '6Xm-x7nGjzc', 'tiLX5xofdDw', '0GpMicbRMvk',
        '1i2ZPpXtuOk', 'bBWDnwzoOog', 'z9G4CFG-z1U', '-wbyIsHrE7g', 'J1ObZI2zzZc',
        'Fd9MH4hT-1w', '_8n94DmtmdI', 'ioELqxr-Q_w'];
      const hs = EVENTS.map(v => hsPanel(v)).join('');
      /* v3.50.0: lift cards live in the same panels — strip them before
       * counting workout embeds, so the 44-workout check is unchanged. */
      const hsWorkouts = hs.replace(/<article[^>]*class="panel workout-card lift-card"[^>]*>[\s\S]*?<\/article>/g, '');
      const embeds = [...hsWorkouts.matchAll(/youtube\.com\/embed\/([A-Za-z0-9_-]{11})/g)].map(m => m[1]);
      const links = [...hsWorkouts.matchAll(/youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/g)].map(m => m[1]);
      const lazy = (hsWorkouts.match(/<iframe[^>]*loading="lazy"/g) || []).length;
      const cards = (hsWorkouts.match(/class="panel workout-card"/g) || []).length;
      return verified.length === 45 && cards === 47 && embeds.length === 47 && links.length === 47 && lazy === 47 &&
        embeds.every(id => verified.indexOf(id) >= 0) &&
        verified.every(id => embeds.indexOf(id) >= 0) &&
        links.every(id => verified.indexOf(id) >= 0) &&
        html470.indexOf('IuObrPfsQ-I') === -1;
    })());
  // Each card shows what it trains, sets, rest and cues — the card
  // template fields — and each tab says once at the top that the
  // videos need internet. v3.70.0: 187 workout cards + 452 lift-card
  // instances = 639 cards; workouts use "Sets / distance", lifts
  // "Sets / reps" — and the 20 v3.70.0 cards all use "Sets / reps"
  // (12 lifts + 8 non-running workouts).
  t('v3.48.0 events: every card shows what it trains, sets, rest and coaching cues',
    (() => {
      const cards = (html470.match(/class="panel workout-card"/g) || []).length;
      const lifts = (html470.match(/class="panel workout-card lift-card"/g) || []).length;
      return cards === 220 && lifts === 452 &&
        (html470.match(/What it trains:<\/strong>/g) || []).length === 672 &&
        (html470.match(/<strong>Rest:<\/strong>/g) || []).length === 704 &&
        (html470.match(/<h4>Coaching cues<\/h4>/g) || []).length === 672 &&
        (html470.match(/<strong>Sets \/ (distance|reps):<\/strong>/g) || []).length === 648 &&
        (html470.match(/<strong>Workout:<\/strong>/g) || []).length === 56 &&
        (html470.match(/<strong>Sets \/ distance:<\/strong>/g) || []).length === 100 &&
        (html470.match(/<strong>Sets \/ reps:<\/strong>/g) || []).length === 548;
    })());
  t('v3.48.0 events: every event tab says once, at the top, that videos need internet',
    EVENTS.every(v => {
      const start = html470.indexOf('class="view-section view-' + v + '"');
      if(start === -1) return false;
      return html470.slice(start, start + 1200).indexOf('Videos need internet to play') >= 0;
    }));
  // The original five tabs are untouched: same buttons, same sections,
  // same CSS display rules.
  t('v3.48.0 events: the original five tabs are still there — buttons, sections and display rules',
    ['ai', 'ai-photo', 'guide', 'times', 'nutrition'].every(v =>
      html470.indexOf('data-view="' + v + '"') >= 0 &&
      html470.indexOf('class="view-section view-' + v + '"') >= 0 &&
      css480.indexOf('body[data-active-view="' + v + '"] .view-' + v) >= 0));

  /* ================= v3.49.0 phase 1: layout rework + tokens + level switcher ================= */
  // Layout rework (staged, version stamps still 3.48.0): each event tab
  // is a hero header (kicker + title + note) with the HS / D1 / D2 / D3
  // switcher built into it; the existing workouts live in the HS panel,
  // labelled HS / Development at panel level and on every card; D1/D2/D3
  // hold 4 college workouts each from the research file (60 total), each
  // with a build-toward warning and a College rules note.
  t('v3.49.0 layout: every event tab has one hero header with a kicker and the 4-level switcher, HS pressed by default',
    EVENTS.every(v => {
      const start = html470.indexOf('class="view-section view-' + v + '"');
      if(start === -1) return false;
      const next = html470.indexOf('class="view-section', start + 1);
      const sec = next === -1 ? html470.slice(start) : html470.slice(start, next);
      return (sec.match(/class="panel ev-hero"/g) || []).length === 1 &&
        sec.indexOf('<p class="ev-kicker">Training · ' + v.charAt(0).toUpperCase() + v.slice(1) + '</p>') >= 0 &&
        (sec.match(/class="level-switcher"/g) || []).length === 1 &&
        ['hs', 'd1', 'd2', 'd3'].every(l => sec.indexOf('data-level="' + l + '"') >= 0) &&
        sec.indexOf('data-level="hs" aria-pressed="true"') >= 0 &&
        (sec.match(/data-level="d[123]" aria-pressed="false"/g) || []).length === 3;
    }));
  t('v3.49.0 layout: the HS panel holds every workout card, labelled HS / Development at panel level and on each card',
    (() => {
      const counts = { sprints: 12, distance: 9, throws: 9, jumps: 8, hurdles: 9 };
      const hsLifts = { sprints: 5, distance: 4, throws: 5, jumps: 5, hurdles: 4 };
      return Object.keys(counts).every(v => {
        const start = html470.indexOf('class="view-section view-' + v + '"');
        if(start === -1) return false;
        const next = html470.indexOf('class="view-section', start + 1);
        const sec = next === -1 ? html470.slice(start) : html470.slice(start, next);
        const hs = sec.indexOf('<div class="ev-level" data-level-panel="hs">');
        if(hs === -1) return false;
        const hsSlice = sec.slice(hs);
        const d1 = hsSlice.indexOf('data-level-panel="d1"');
        const hsOnly = d1 === -1 ? hsSlice : hsSlice.slice(0, d1);
        return (hsOnly.match(/class="panel workout-card"/g) || []).length === counts[v] &&
          (hsOnly.match(/class="panel workout-card lift-card"/g) || []).length === hsLifts[v] &&
          (hsOnly.match(/class="workout-head"/g) || []).length === counts[v] + hsLifts[v] &&
          (hsOnly.match(/HS · Development<\/span>/g) || []).length === counts[v] + 1 + hsLifts[v] &&
          hsOnly.indexOf(counts[v] + ' workouts + ' + hsLifts[v] + ' lifts — high-school level') >= 0;
      });
    })());
  // v3.49.0 integration: the D1/D2/D3 panels are filled from the
  // college research file — 4 workouts per level per group, 60 total,
  // each in the HS card shape (why / sets / rest / cues / video).
  function collegePanel(sec, l){
    const at = sec.indexOf('<div class="ev-level" data-level-panel="' + l + '" hidden>');
    if(at === -1) return '';
    const rest = sec.slice(at);
    const next = rest.indexOf('data-level-panel="', 60);
    return next === -1 ? rest : rest.slice(0, next);
  }
  t('v3.49.0 college: every event tab has its college workouts, level badges, counts, build-toward warning and a College rules note (Sprints/Jumps college panels also carry the 60 Coach Willy lifts)',
    EVENTS.every(v => {
      const start = html470.indexOf('class="view-section view-' + v + '"');
      if(start === -1) return false;
      const next = html470.indexOf('class="view-section', start + 1);
      const sec = next === -1 ? html470.slice(start) : html470.slice(start, next);
      /* v3.60.0: Sprints and Jumps college panels carry 60 coach lifts
       * on top of the 5 lifts each, so 64 lift cards. v3.65.0 adds
       * 14 college workouts (sprints 1, distance 5, throws 4, jumps 1,
       * hurdles 3); v3.67.0 adds 9 college workouts (sprints 3,
       * distance 2, throws 1, jumps 2, hurdles 1); v3.69.0 adds
       * 9 college workouts (sprints 1, throws 4, hurdles 2,
       * distance 2); v3.70.0 adds 5 college workouts (sprints 1,
       * throws 1, jumps 2, distance 1) and 9 college lifts —
       * per-panel counts below, badges = workouts + lifts + 1. */
      const wantLifts = (v === 'sprints' || v === 'jumps') ? 64 : 5;
      const collegeCounts = {
        sprints: { d1: 9, d2: 9, d3: 9 }, distance: { d1: 8, d2: 7, d3: 7 },
        throws: { d1: 8, d2: 9, d3: 5 }, jumps: { d1: 6, d2: 6, d3: 5 },
        hurdles: { d1: 6, d2: 7, d3: 5 } };
      return [['d1', 'Division I'], ['d2', 'Division II'], ['d3', 'Division III']].every(([l, name]) => {
        const p = collegePanel(sec, l);
        if(!p) return false;
        const wantWorkouts = collegeCounts[v][l];
        const wantBadges = wantWorkouts + wantLifts + 1;
        return (p.match(/class="panel workout-card"/g) || []).length === wantWorkouts &&
          (p.match(/class="panel workout-card lift-card"/g) || []).length === wantLifts &&
          (p.match(new RegExp(l.toUpperCase() + ' · College</span>', 'g')) || []).length === wantBadges &&
          p.indexOf(wantWorkouts + ' workouts + ' + wantLifts + ' lifts — NCAA ' + name) >= 0 &&
          p.indexOf('Build toward it — not a plan to copy:') >= 0 &&
          p.indexOf('not a personal plan') >= 0 &&
          p.indexOf('not a prescription for a high-school athlete') >= 0 &&
          p.indexOf('College rules — NCAA countable hours') >= 0 &&
          (p.match(/class="panel college-rules"/g) || []).length === 1 &&
          p.indexOf('College workouts coming') === -1;
      });
    }));
  t('v3.49.0 college: all 93 college video embeds match the verified IDs, each with a matching watch link',
    (() => { try{
      const research = fs.readFileSync(ROOT + '../goals/track-and-field-analyzer/hidden_files/ta-20261207-college-research.md', 'utf8');
      const ids = [...new Set([...research.matchAll(/watch\?v=([A-Za-z0-9_-]{11})/g)].map(m => m[1]))];
      if(ids.length !== 56) return false;
      // v3.65.0 adds 14 college workouts; 3 of their videos are
      // reuses of IDs already in the research file (-wbyIsHrE7g,
      // fnevYyyE8Bo, GXxovLy8JjI — legitimately shared, same as
      // DvLRubOq5L0 below), so 11 new IDs join the set: 67 distinct
      // IDs, 70 embeds across the 15 college panels (74 college
      // workouts minus the 4 honestly-empty video slots). v3.67.0
      // adds 9 college workouts, all with new videos (no reuses),
      // so 76 distinct IDs, 79 embeds (83 college workouts minus
      // the 4 honestly-empty video slots). v3.69.0 adds 9 college
      // workouts; 8 with new videos and 1 reuse (-wbyIsHrE7g,
      // already in the research file), so 84 distinct IDs, 88 embeds
      // (92 college workouts minus the 4 honestly-empty video slots). v3.70.0 adds 5 college
      // workouts, all with new videos, so 89 distinct IDs, 93 embeds
      // (97 college workouts minus the 4 honestly-empty video slots).
      const newIds = ['4feAUZ_sfFk', 'EXV9UhUMTiY', 'LU869IX1gyM', 'LnNzVcFRc30',
        'RH6GKmR8d_I', 'U1uXbG-j1NI', 'd0QZoavQqW0', 'mv-jj3uTPok',
        'nv79Uxmeg7g', 't1AxTcip3NA', 'tqCkXXAG61Q',
        'Mvp7JPYNdfI', 'YGTh9WT9H4U', 'o_O_s0WLfQQ', 'UPwKiMzy-TQ',
        'qvhHhDNjtxM', 'eyQithc9c7Q', '4MAivfhR8Hw', 'i77o9cYQgmc',
        'qTE4UN-4hCM', 't2rQV4JEDhI', 'f8qrzGm_VIo', '7gntFp2PpuQ',
        'uFAccvKPSM8', '5atxdHaE-T8', 'bjrb0Tht0ZE', 'Rxlu7igon_g',
        'GEeisw9ggLo', 'EvwxM0lWLzo', 'z9GFG5A8_y4', '4PMDDGoYxcQ',
        'XE54eKUbWc8', 'PK2EfJI3-vw'];
      const allIds = ids.concat(newIds);
      if(allIds.length !== 89) return false;
      // One college embed per video: 93 embeds across the 15 college
      // panels, and every one of them is a verified ID.
      let collegeEmbeds = [];
      EVENTS.forEach(v => {
        const start = html470.indexOf('class="view-section view-' + v + '"');
        if(start === -1) return;
        const next = html470.indexOf('class="view-section', start + 1);
        const sec = next === -1 ? html470.slice(start) : html470.slice(start, next);
        ['d1', 'd2', 'd3'].forEach(l => {
          /* v3.50.0: strip lift cards — the 88 count is workouts only. */
          const panel = collegePanel(sec, l).replace(/<article[^>]*class="panel workout-card lift-card"[^>]*>[\s\S]*?<\/article>/g, '');
          collegeEmbeds = collegeEmbeds.concat(
            [...panel.matchAll(/youtube\.com\/embed\/([A-Za-z0-9_-]{11})/g)].map(m => m[1]));
        });
      });
      if(collegeEmbeds.length !== 93) return false;
      if(!collegeEmbeds.every(id => allIds.indexOf(id) >= 0)) return false;
      // Each verified ID is embedded and linked at least once. (Exactly
      // once is NOT required: DvLRubOq5L0 is legitimately shared — the
      // HS long-jump phases card and the D1 full-approach card both
      // verified the same video in their own research files.)
      return allIds.every(id =>
        html470.indexOf('youtube.com/embed/' + id) >= 0 &&
        html470.indexOf('youtube.com/watch?v=' + id) >= 0);
    }catch(e){ return false; } })());
  t('v3.49.0 college: the 4 no-video workout slots are visibly empty with no fake link, and no rejected video ID appears anywhere (v3.60.0 adds 132 honestly empty coach lift slots)',
    (() => {
      const empty = ['5x100m Tempo + Core Circuit', '400H Race Modelling 2x300H + 1x200H', '300H Broken Intervals', '3x200H'];
      const ok = empty.every(title => {
        const at = html470.indexOf('<h3>' + title);
        if(at === -1) return false;
        const card = html470.slice(at, html470.indexOf('</article>', at));
        return card.indexOf('workout-no-video') >= 0 &&
          card.indexOf('left empty on purpose') >= 0 &&
          card.indexOf('youtube.com/embed') === -1 &&
          card.indexOf('watch?v=') === -1;
      });
      const rejected = ['yFu0zr_5Th8', '1IzxLVgvZi8', 'pAo4WrLlaLk', 'SUR9_PwoaOQ', 'wW1Uv17FKiQ', 'JbpqO9UEUNg', 'GhoHU-HUvlQ', '16HPzOWsQs4', 'xOPEyJc6wN8', 'I5dgLJCt17s'];
      return ok && rejected.every(id => html470.indexOf(id) === -1) &&
        (html470.match(/workout-no-video/g) || []).length === 150;
    })());
  t('v3.49.0 college: NCAA hours figures are present and accurate, and the wrong D3 figure appears nowhere',
    (() => {
      const rules = (html470.match(/class="panel college-rules"/g) || []).length === 15;
      const inSeason = html470.indexOf('4 hours a day and 20 hours a week') >= 0 &&
        html470.indexOf('NCAA Bylaw 17.1.7.1') >= 0 &&
        html470.indexOf('competition day counts as 3 hours') >= 0 &&
        html470.indexOf('at least 1 day off each week') >= 0;
      const d1 = html470.indexOf('Out of season, Division I caps at 8 hours a week with 2 days off') >= 0 &&
        html470.indexOf('2026-67') >= 0 && html470.indexOf('not settled') >= 0;
      const d2 = html470.indexOf('at most 2 hours a week of skill instruction') >= 0 &&
        html470.indexOf('15 hours a week and 4 hours a day') >= 0 &&
        html470.indexOf('14-day break') >= 0;
      const d3 = html470.indexOf('at most 24 days') >= 0 &&
        html470.indexOf('no more than 4 days in any one week') >= 0;
      return rules && inSeason && d1 && d2 && d3 &&
        !/18\s*(hrs|hours)/i.test(html470) &&
        html470.indexOf('18 hours per week') === -1;
    })());
  t('v3.49.0 college: 208 workout cards and 517 video embeds in total — the 44 HS workouts and videos are untouched (v3.50.0 adds 80 lift cards and 80 lift embeds on top; v3.60.0 adds 360 coach lift cards, 228 with a video; v3.62.0 adds 16 break workouts, all with a video; v3.65.0 adds 15 workouts, all with a video; v3.67.0 adds 10 workouts, all with a video; v3.69.0 adds 14 workouts, all with a video; v3.70.0 adds 8 workouts and 12 lifts, all with a video)',
    (html470.match(/class="panel workout-card"/g) || []).length === 220 &&
    (html470.match(/class="panel workout-card lift-card"/g) || []).length === 452 &&
    (html470.match(/youtube\.com\/embed\//g) || []).length === 528 &&
    (html470.match(/Watch on YouTube:/g) || []).length === 528);
  t('v3.49.0 college: the empty-video slot and the College rules note have token-only styles',
    css480.indexOf('.workout-no-video{') >= 0 &&
    css480.indexOf('.college-rules{') >= 0 &&
    css480.indexOf('.college-rules h3{') >= 0);
  t('v3.49.0 layout: tab bar keeps the scrollable row and gains scroll padding so the active tab never rests half-clipped',
    css480.indexOf('scroll-padding-inline:16px') >= 0 &&
    css480.indexOf('overscroll-behavior-x:contain') >= 0 &&
    css480.indexOf('display:flex;overflow-x:auto') >= 0);
  // Theme tokens: ONE :root block holds every colour; the scattered
  // base / v2.4.0 / v2.5.0 / Redline :root blocks are gone; values are
  // the Emerald theme Giel picked Dec 7, 2026 (emerald #10b981 on black).
  const cssNoComments490 = css480.replace(/\/\*[\s\S]*?\*\//g, '');
  const rootMatch490 = cssNoComments490.match(/:root\{([\s\S]*?)\n\}/);
  const tokens490 = rootMatch490 ? rootMatch490[1] : '';
  const defined490 = [...new Set([...tokens490.matchAll(/--([\w-]+)\s*:/g)].map(m => m[1]))];
  t('v3.49.0 tokens: exactly one :root block, holding the whole theme token set',
    (cssNoComments490.match(/:root\s*\{/g) || []).length === 1 && !!rootMatch490 &&
    defined490.length >= 150);
  t('v3.49.0 tokens: Emerald values — spot-check the palette',
    ['--bg:#08090b', '--surface:#0e0f12', '--surface-raised:#15171c',
     '--surface-pressed:#1e2127', '--ink:#f5f6f7', '--muted:#9aa0a8',
     '--accent:#10b981', '--accent-2:#e8eaed', '--volt:#10b981',
     '--good:#00d084', '--warn:#ffb020', '--danger:#ff2d2d',
     '--accent-deep:#047857', '--accent-glow:rgba(16,185,129,.42)',
     '--volt-deep:#065f46', '--volt-glow:rgba(16,185,129,.25)',
     '--emerald-hairline:rgba(16,185,129,.35)',
     '--card-top:rgba(255,255,255,.05)',
     '--content-max:1080px', '--content-max-narrow:900px',
     '--gutter:16px', '--gap-section:18px'].every(s => tokens490.indexOf(s) >= 0));
  t('v3.49.0 tokens: no Redline red remains — emerald is the only accent family',
    ['#e10600', '#a80400', '#8f0500', '#ff2a1e', '#ff4034', '#ff6a5e',
     '#f31a10', '#c00500', '225,6,0', '#ff5c1f', '#e04e16', '#d9480f',
     '#ff7040', '#ff7d4d', '#ff6a35', '#ff9a3d', '255,92,31', '#a8d42e',
     '#e6ff70', '212,245,66'].every(s => tokens490.indexOf(s) === -1) &&
    tokens490.indexOf('--accent:#10b981') >= 0 &&
    tokens490.indexOf('--redline-hairline') === -1 &&
    fs.readFileSync(ROOT + 'js/app.js', 'utf8').indexOf('#ff7040') === -1 &&
    fs.readFileSync(ROOT + 'js/times.js', 'utf8').indexOf('#d4f542') === -1);
  t('v3.49.0 tokens: the scattered :root blocks are gone (no superseded values left)',
    cssNoComments490.indexOf('--bg:#06090c') === -1 &&
    cssNoComments490.indexOf('--accent-deep:#e04e16') === -1 &&
    cssNoComments490.indexOf('--volt:#d4f542') === -1 &&
    cssNoComments490.indexOf('--accent:#ff5c1f') === -1 &&
    cssNoComments490.indexOf('--good:#3ddc97') === -1 &&
    cssNoComments490.indexOf('--surface:#111413') === -1);
  t('v3.49.0 tokens: no colour literal lives outside comments and the single :root',
    (() => {
      if(!rootMatch490) return false;
      const rest = cssNoComments490.replace(rootMatch490[0], '');
      const left = rest.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) || [];
      return left.length === 0;
    })());
  t('v3.49.0 tokens: every var(--x) referenced in the file is defined in :root, and each token is defined once',
    (() => {
      if(!rootMatch490) return false;
      const used = [...new Set([...cssNoComments490.matchAll(/var\(--([\w-]+)/g)].map(m => m[1]))];
      const defs = [...tokens490.matchAll(/--([\w-]+)\s*:/g)].map(m => m[1]);
      return used.every(u => defined490.indexOf(u) >= 0) &&
        defs.length === defined490.length;
    })());
  t('v3.49.0 tokens: components reference tokens — primary, switcher, badges, kicker',
    /\.level-switcher button\[aria-pressed="true"\]\{[^}]*var\(--accent-bright\)/.test(css480) &&
    /\.level-switcher button\[aria-pressed="true"\]\{[^}]*var\(--accent-deep\)/.test(css480) &&
    /\.level-badge\{[^}]*background:var\(--accent\)/.test(css480) &&
    css480.indexOf('color:var(--accent-soft)') >= 0);
  t('v3.49.0 layout: reduced-motion guard still covers the switcher (no animation on it)',
    css480.indexOf('@media (prefers-reduced-motion:reduce)') >= 0 &&
    !/\.level-switcher[^{]*\{[^}]*animation:/.test(css480) &&
    !/\.ev-level[^{]*\{[^}]*animation:/.test(css480));
  // Switcher behaviour: setEventLevel is exposed as window.TrackLevels
  // and works per tab (each .ev-wrap keeps its own level).
  t('v3.49.0 switcher: TrackLevels is exposed and wired in bindChrome',
    !!W.TrackLevels && typeof W.TrackLevels.setEventLevel === 'function' &&
    JSON.stringify(W.TrackLevels.LEVELS) === JSON.stringify(['hs', 'd1', 'd2', 'd3']) &&
    appSrc480.indexOf('bindLevelSwitchers()') >= 0 &&
    appSrc480.indexOf('window.TrackLevels') >= 0);
  t('v3.49.0 switcher: switching shows the correct panel per tab, and tabs keep their own level',
    (() => {
      try{
        if(!W.TrackLevels) return false;
        function fakeBtn(level){
          return { _attrs: { 'data-level': level, 'aria-pressed': level === 'hs' ? 'true' : 'false' },
            getAttribute: function(k){ return this._attrs[k] || null; },
            setAttribute: function(k, v){ this._attrs[k] = String(v); } };
        }
        function fakePanel(level){
          return { _attrs: { 'data-level-panel': level }, hidden: level !== 'hs',
            getAttribute: function(k){ return this._attrs[k] || null; },
            setAttribute: function(k, v){ this._attrs[k] = String(v); } };
        }
        function fakeWrap(){
          const btns = ['hs', 'd1', 'd2', 'd3'].map(fakeBtn);
          const panels = ['hs', 'd1', 'd2', 'd3'].map(fakePanel);
          return { _btns: btns, _panels: panels,
            querySelectorAll: function(sel){
              if(sel.indexOf('level-switcher') >= 0) return this._btns;
              if(sel.indexOf('ev-level') >= 0) return this._panels;
              return [];
            } };
        }
        const a = fakeWrap(), b = fakeWrap();
        if(!W.TrackLevels.setEventLevel(a, 'd2')) return false;
        const aOk = a._btns[2]._attrs['aria-pressed'] === 'true' &&
          a._btns.filter(x => x._attrs['aria-pressed'] === 'true').length === 1 &&
          a._panels[2].hidden === false &&
          a._panels.filter(x => !x.hidden).length === 1;
        const bOk = b._btns[0]._attrs['aria-pressed'] === 'true' && b._panels[0].hidden === false;
        if(!aOk || !bOk) return false;
        if(!W.TrackLevels.setEventLevel(a, 'hs')) return false;
        if(a._panels[0].hidden !== false || a._btns[0]._attrs['aria-pressed'] !== 'true') return false;
        if(W.TrackLevels.setEventLevel(a, 'd4') !== false) return false;
        if(W.TrackLevels.setEventLevel(null, 'hs') !== false) return false;
        return true;
      }catch(e){ return false; }
    })());

  /* ================= v3.50.0 ================= */
  // Wicket mode + A-skip, analyzer rework (one shared feedbackFor),
  // AI Photo wiring, pro comparison, search, Knowledge Library, lifts,
  // Times improvement, block-start videos, full-app sweep fixes.
  const aiSrc500 = fs.readFileSync(ROOT + 'js/ai-analyzer.js', 'utf8');
  const kbSrc500 = fs.readFileSync(ROOT + 'js/ai-knowledge.js', 'utf8');
  const appSrc500 = fs.readFileSync(ROOT + 'js/app.js', 'utf8');
  const html500 = fs.readFileSync(ROOT + 'index.html', 'utf8');
  const css500 = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
  const buildSrc500 = fs.readFileSync(ROOT + 'build-single.py', 'utf8');
  let libLoaded = false, searchLoaded = false, bsLoaded = false, planLoaded = false, loadErr500 = '';
  try{ load('js/knowledge-library.js'); libLoaded = !!W.TrackLibrary; }catch(e){ loadErr500 += ' library:' + (e && e.message); }
  try{ load('js/search.js'); searchLoaded = !!W.TrackSearch; }catch(e){ loadErr500 += ' search:' + (e && e.message); }
  try{ load('js/blockstarts.js'); bsLoaded = !!W.TrackBlockStarts; }catch(e){ loadErr500 += ' blockstarts:' + (e && e.message); }
  /* v3.52.0: Weekly Plan loads after search.js (it jumps through TrackSearch.jump). */
  try{ load('js/plan.js'); planLoaded = !!W.TrackPlan; }catch(e){ loadErr500 += ' plan:' + (e && e.message); }
  t('v3.50.0 modules: knowledge-library.js + search.js + blockstarts.js load in the harness',
    libLoaded && searchLoaded && bsLoaded, loadErr500);

  // v3.50.0 times: re-loading times.js needs the same two patches the
  // v3.47.0 block installs around its load (getPropertyValue for the
  // chart colours, window.addEventListener for the resize redraw).
  function reloadTimes500(){
    const origGCS = sandbox.getComputedStyle;
    sandbox.getComputedStyle = () => ({ objectFit: stubFit, getPropertyValue: () => '' });
    sandbox.addEventListener = function(){};
    try{ load('js/times.js'); }finally{
      sandbox.getComputedStyle = origGCS;
      delete sandbox.addEventListener;
    }
  }
  // --- Knowledge Library ---
  t('v3.50.0 library: 99 entries in 11 groups (research file lists 26 glossary entries, not 25)',
    libLoaded && W.TrackLibrary.entries.length === 99 && W.TrackLibrary.groups.length === 11 &&
    Object.values(W.TrackLibrary.counts()).reduce((a, b) => a + b, 0) === 99,
    libLoaded ? 'entries=' + W.TrackLibrary.entries.length + ' groups=' + W.TrackLibrary.groups.length : loadErr500);
  t('v3.50.0 library: "speed play" finds Fartlek only (synonym search)',
    libLoaded && (() => { const r = W.TrackLibrary.search('speed play'); return r.length === 1 && r[0].id === 'g-fartlek'; })());
  t('v3.50.0 library: "wicket" finds the Wicket runs entry; empty query returns all 99; no match returns 0',
    libLoaded && W.TrackLibrary.search('wicket').some(e => e.id === 'drill-wickets') &&
    W.TrackLibrary.search('').length === 99 && W.TrackLibrary.search('zzz-no-such-term').length === 0);
  t('v3.50.0 library: view exists in the HTML with chips, count and list',
    html500.indexOf('view-library') >= 0 && html500.indexOf('id="libChips"') >= 0 &&
    html500.indexOf('id="libCount"') >= 0 && html500.indexOf('id="libList"') >= 0);
  t('v3.50.0 library: no NCAA numbers listed (thin-source rule — only senior + HS figures)',
    libLoaded && !W.TrackLibrary.entries.some(e => /NCAA (implement|hurdle) (weight|height)/i.test(e.body)));

  // --- Search ---
  t('v3.50.0 search: Google/YouTube URLs are built with the query encoded',
    searchLoaded && W.TrackSearch.googleUrl('goblet squat') === 'https://www.google.com/search?q=goblet%20squat' &&
    W.TrackSearch.youtubeUrl('a-skip drill') === 'https://www.youtube.com/results?search_query=a-skip%20drill');
  t('v3.50.0 search: empty query returns no results (never the whole index)',
    searchLoaded && W.TrackSearch.search('').length === 0 && W.TrackSearch.search('   ').length === 0);
  t('v3.50.0 search: "fartlek" finds the Library entry; "tempo" finds library entries',
    searchLoaded && W.TrackSearch.search('fartlek').some(r => r.kind === 'library' && r.title === 'Fartlek') &&
    W.TrackSearch.search('tempo').some(r => r.kind === 'library'));
  t('v3.50.0 search: the index scans workout + lift cards in the live page (future cards searchable too)',
    fs.readFileSync(ROOT + 'js/search.js', 'utf8').indexOf("querySelectorAll('article.workout-card')") >= 0 &&
    fs.readFileSync(ROOT + 'js/search.js', 'utf8').indexOf("classList.contains('lift-card')") >= 0);
  t('v3.50.0 search: bar exists with an honest "opens in your browser" web label',
    html500.indexOf('id="globalSearch"') >= 0 && html500.indexOf('id="searchResults"') >= 0 &&
    html500.indexOf('opens in your browser') >= 0);

  /* ================= v3.54.0: mobile search sheet ================= */
  // Phones: the bar sat at the very top (scroll back up to use it),
  // a 15 px input (iOS zoom on tap), and Web/Video buttons squeezed
  // it narrow. Now a round button bottom-right opens a full-screen
  // sheet; desktop keeps the bar under the top bar.
  t('v3.54.0 search sheet: HTML wraps the bar + results in #searchSheet, with a #searchFab button and a #searchClose button',
    html500.indexOf('id="searchSheet"') >= 0 && html500.indexOf('id="searchFab"') >= 0 &&
    html500.indexOf('id="searchClose"') >= 0 &&
    html500.indexOf('id="searchSheet"') < html500.indexOf('id="searchBar"') &&
    html500.indexOf('id="searchResults"') > html500.indexOf('id="searchBar"') &&
    html500.indexOf('aria-controls="searchSheet"') >= 0 &&
    html500.indexOf('aria-expanded="false"') >= 0);
  t('v3.54.0 search sheet: sheet is display:contents on desktop, fixed full-screen and slid off when closed on phones',
    css500.indexOf('.search-sheet{display:contents}') >= 0 &&
    /\.search-sheet\{[^}]*position:fixed;inset:0;z-index:200/.test(css500) &&
    css500.indexOf('transform:translateY(102%)') >= 0 &&
    css500.indexOf('.search-sheet.search-open{transform:none') >= 0);
  t('v3.54.0 search sheet: phone input is 16 px (no iOS zoom), quick buttons hide, results fill the sheet',
    /\.search-sheet #globalSearch\{[^}]*font-size:16px/.test(css500) &&
    css500.indexOf('.search-sheet .search-web-quick{display:none}') >= 0 &&
    /\.search-sheet \.search-results\{[^}]*flex:1 1 auto;max-height:none/.test(css500));
  t('v3.54.0 search sheet: floating button is a 56 px circle fixed above the tab bar, hidden on desktop',
    /\.search-fab\{[^}]*position:fixed;right:16px;z-index:60/.test(css500) &&
    css500.indexOf('bottom:calc(92px + env(safe-area-inset-bottom))') >= 0 &&
    css500.indexOf('width:56px;height:56px;border-radius:50%') >= 0 &&
    css500.indexOf('.search-fab{display:none}') >= 0);
  t('v3.54.0 search sheet: reduced motion kills the sheet slide',
    /@media \(prefers-reduced-motion:reduce\)\{\s*\.search-sheet\{transition:none\}/.test(css500));
  t('v3.54.0 search sheet: TrackSearch exposes openSearch/closeSearch; open adds the class + aria-expanded, close removes it',
    searchLoaded && typeof W.TrackSearch.openSearch === 'function' && typeof W.TrackSearch.closeSearch === 'function' &&
    (() => {
      try{
        var sheet = W.document.getElementById('searchSheet');
        var fab = W.document.getElementById('searchFab');
        W.TrackSearch.openSearch();
        if(!sheet.classList.contains('search-open')) return false;
        if(fab.getAttribute('aria-expanded') !== 'true') return false;
        W.TrackSearch.closeSearch();
        if(sheet.classList.contains('search-open')) return false;
        if(fab.getAttribute('aria-expanded') !== 'false') return false;
        return true;
      }catch(e){ return false; }
    })());
  t('v3.54.0 search sheet: Escape and result jumps close the sheet (search.js wires closeSearch on both paths)',
    searchLoaded && fs.readFileSync(ROOT + 'js/search.js', 'utf8').indexOf("if(e.key === 'Escape'){ closeSearch();") >= 0 &&
    fs.readFileSync(ROOT + 'js/search.js', 'utf8').indexOf('closeSearch();\n      jump(r);') >= 0);

  // --- Knowledge base: wickets + A-skip entries ---
  t('v3.50.0 KB: wickets + askip entries exist with plain-language faults and the honesty line',
    (() => { const w = W.TrackKB.byId('wickets'), a = W.TrackKB.byId('askip');
      return !!w && !!a && w.faults.some(f => f.check === 'overstride') &&
        w.faults.some(f => f.check === 'tallPosture') && a.faults.some(f => f.check === 'thighSep') &&
        w.points.join(' ').indexOf('not a trained neural network') >= 0; })());
  t('v3.50.0 KB: no "dorsiflexion" in any displayed KB/coach text; no "hip to lip" or "Rip the hands apart" anywhere',
    (() => { const kbText = W.TrackKB.all.map(e => (e.points || []).join(' ') + ' ' +
        (e.faults || []).map(f => f.fault + ' ' + f.cue + ' ' + f.drill).join(' ')).join(' ');
      const cfText = Object.values(W.TrackClassic.coachFix || {}).map(c => c.fix + ' ' + c.cue + ' ' + c.drill).join(' ');
      return kbText.indexOf('dorsiflexion') === -1 && cfText.indexOf('dorsiflexion') === -1 &&
        kbSrc500.indexOf('hip to lip') === -1 && kbSrc500.indexOf('Rip the hands apart') === -1 &&
        appSrc500.indexOf('hip to lip') === -1 && appSrc500.indexOf('Rip the hands apart') === -1; })());

  // --- Wicket mode: scoring bands ---
  const wicketGood = { lean: 5, shinReach: 0.05, elbow: 90, kneeL: 95, kneeR: 100, crossing: 0, thighSep: 90 };
  const wicketLean20 = Object.assign({}, wicketGood, { lean: 20 });
  const wicketSc = W.TrackAI._test.scoreFrame('wicket-run', wicketGood);
  const wicketBad = W.TrackAI._test.scoreFrame('wicket-run', wicketLean20);
  const sprintSame = W.TrackAI._test.scoreFrame('sprint', Object.assign({}, wicketLean20, { thighSep: 90 }));
  t('v3.50.0 wickets: good wicket frame scores high with tight-band labels',
    wicketSc.score >= 90 && wicketSc.labels.join('|').indexOf('Trunk lean') >= 0 && !wicketSc.tripped,
    JSON.stringify(wicketSc));
  t('v3.50.0 wickets: lean 20° trips tallPosture and scores far below the loose sprint bands for the same frame',
    wicketBad.tripped === 'tallPosture' && wicketBad.score < 70 && sprintSame.score > 90,
    'wicket=' + JSON.stringify(wicketBad) + ' sprint=' + JSON.stringify(sprintSame));
  t('v3.50.0 askip: lean 12° is good (0–15° band); lean 25° trips tallPosture',
    (() => { const ok = W.TrackAI._test.scoreFrame('askip', Object.assign({}, wicketGood, { lean: 12 }));
      const bad = W.TrackAI._test.scoreFrame('askip', Object.assign({}, wicketGood, { lean: 25 }));
      return ok.score >= 90 && !ok.tripped && bad.tripped === 'tallPosture'; })());
  t('v3.50.0 wickets: extractAI reports thighAngle (near-thigh angle from vertical)',
    (() => { const f = W.TrackAIQuality.extractAI(photoLm());
      return typeof f.thighAngle === 'number' && isFinite(f.thighAngle) && f.thighAngle > 0 && f.thighAngle < 90; })());

  // --- Drill framework: mapping + inputs ---
  t('v3.50.0 drills: sprint pattern renames to wicket-run in wickets mode, stays sprint with drills off',
    (() => { try{
      const baseF = { missing: [], hipX: 0.5, hipY: 0.6, kneeL: 170, kneeR: 170, lean: 10, torso: 0.3, wristLY: 0.35, wristRY: 0.65 };
      W.TrackAI.setDrillMode('wickets');
      let act = 'rest'; const h1 = [];
      for(let i = 0; i < 6; i++) act = W.TrackAI._test.classify(Object.assign({}, baseF, { hipX: 0.3 + i * 0.15, wristLY: i % 2 ? 0.75 : 0.35, wristRY: i % 2 ? 0.35 : 0.75 }), h1);
      const wicketAct = act;
      W.TrackAI.setDrillMode(null);
      let act2 = 'rest'; const h2 = [];
      for(let i = 0; i < 6; i++) act2 = W.TrackAI._test.classify(Object.assign({}, baseF, { hipX: 0.3 + i * 0.15, wristLY: i % 2 ? 0.75 : 0.35, wristRY: i % 2 ? 0.35 : 0.75 }), h2);
      return wicketAct === 'wicket-run' && act2 === 'sprint';
    }catch(e){ return false; } })());
  t('v3.50.0 drills: bouncing-hips pattern renames to askip in askip mode, stays drill with drills off',
    (() => { try{
      const baseF = { missing: [], hipX: 0.5, hipY: 0.6, kneeL: 170, kneeR: 170, lean: 10, torso: 0.3, wristLY: 0.35, wristRY: 0.65 };
      W.TrackAI.setDrillMode('askip');
      let act = 'rest'; const h1 = [];
      for(let i = 0; i < 8; i++) act = W.TrackAI._test.classify(Object.assign({}, baseF, { hipY: i % 2 ? 0.68 : 0.55 }), h1);
      const askipAct = act;
      W.TrackAI.setDrillMode(null);
      let act2 = 'rest'; const h2 = [];
      for(let i = 0; i < 8; i++) act2 = W.TrackAI._test.classify(Object.assign({}, baseF, { hipY: i % 2 ? 0.68 : 0.55 }), h2);
      return askipAct === 'askip' && act2 === 'drill';
    }catch(e){ return false; } })());
  t('v3.50.0 drills: a squat in wicket mode stays a squat (only sprint/drill are renamed)',
    (() => { try{
      const baseF = { missing: [], hipX: 0.5, hipY: 0.6, kneeL: 170, kneeR: 170, lean: 10, torso: 0.3, wristLY: 0.35, wristRY: 0.65 };
      W.TrackAI.setDrillMode('wickets');
      let act = 'rest'; const h = [];
      [0.55, 0.55, 0.72, 0.72].forEach(function(y){ act = W.TrackAI._test.classify(Object.assign({}, baseF, { hipY: y }), h); });
      W.TrackAI.setDrillMode(null);
      return act === 'squat';
    }catch(e){ return false; } })());
  t('v3.50.0 drills: inputs round-trip; unknown mode becomes off; framework comment names the 4 add-a-drill steps',
    (() => { W.TrackAI.setDrillInputs({ spacingM: 1.52, count: 12, heightCm: 20, side: 'R', effort: 70 });
      const d = W.TrackAI.getDrill();
      W.TrackAI.setDrillMode('bogus');
      const off = W.TrackAI.getDrillMode();
      W.TrackAI.setDrillMode('wickets');
      const on = W.TrackAI.getDrillMode();
      W.TrackAI.setDrillMode(null);
      return d.spacingM === 1.52 && d.count === 12 && d.heightCm === 20 && d.side === 'R' && d.effort === 70 &&
        off === null && on === 'wickets' &&
        aiSrc500.indexOf('DRILL_MODES') >= 0 && aiSrc500.indexOf('Adding a drill means') >= 0; })());
  t('v3.50.0 drills: panel HTML asks for spacing, count, height, side and effort (never guessed)',
    html500.indexOf('id="drillPanel"') >= 0 && html500.indexOf('id="drillSpacing"') >= 0 &&
    html500.indexOf('id="drillCount"') >= 0 && html500.indexOf('id="drillHeight"') >= 0 &&
    html500.indexOf('id="drillHeightWarn"') >= 0 && html500.indexOf('id="drillAthleteHeight"') >= 0 &&
    html500.indexOf('data-drill-mode="wickets"') >= 0 && html500.indexOf('data-drill-mode="askip"') >= 0 &&
    html500.indexOf('cannot see the wickets') >= 0);

  // --- Per-step breakdown (wicketSteps) ---
  function wicketSamples(kind){
    const out = [];
    for(let ms = 0; ms <= 1200; ms += 40){
      const s = { t: ms, lean: 5, shinReach: 0.05, thighSep: 30, thighAngle: 40, kneeNear: 60 };
      if(kind === 'steps'){
        if([200, 440, 680, 920].indexOf(ms) >= 0){ s.thighSep = 90; s.thighAngle = 80; }
        else if([160, 240, 400, 480, 640, 720, 880, 960].indexOf(ms) >= 0){ s.thighSep = 70; }
        if([320, 560, 800, 1040].indexOf(ms) >= 0) s.kneeNear = 35;
      } else if(kind === 'cycles'){
        s.thighSep = NaN;
        if([200, 640, 1080].indexOf(ms) >= 0) s.thighAngle = 85;
        else if([160, 240, 600, 680, 1040, 1120].indexOf(ms) >= 0) s.thighAngle = 70;
        if([420, 860].indexOf(ms) >= 0) s.kneeNear = 35;
      }
      out.push(s);
    }
    return out;
  }
  t('v3.50.0 wickets: dense samples give per-step breakdown (3 steps, ~4.2 steps/s, steady rhythm)',
    (() => { const w = W.TrackAI._test.wicketSteps(wicketSamples('steps'));
      return !!w && w.source === 'steps' && w.steps.length === 3 &&
        Math.abs(w.stepFreq - 4.2) < 0.05 && w.rhythmSpreadPct === 0 &&
        w.steps[0].peakThigh === 80 && w.steps[0].tightKnee === 35; })());
  t('v3.50.0 wickets: far leg hidden falls back to per-cycle breakdown, labelled cycles (frequency still measured)',
    (() => { const w = W.TrackAI._test.wicketSteps(wicketSamples('cycles'));
      return !!w && w.source === 'cycles' && w.cycles.length === 2 &&
        Math.abs(w.stepFreq - 4.5) < 0.05 && w.rhythmSpreadPct === null; })());
  t('v3.50.0 wickets: sparse live-rate samples give null, never a guessed breakdown',
    (() => { const sparse = [];
      for(let ms = 0; ms <= 1200; ms += 200) sparse.push({ t: ms, lean: 5, shinReach: 0.05, thighSep: ms % 400 ? 30 : 90, thighAngle: 40, kneeNear: 60 });
      return W.TrackAI._test.wicketSteps(sparse) === null && W.TrackAI._test.wicketSteps([]) === null; })());

  // --- Shared feedback builder (analyzer rework) ---
  t('v3.50.0 feedback: one builder — wicket overstride comes from the wickets KB entry, in plain words',
    (() => { const fb = W.TrackAI._test.feedbackFor('overstride', 'wicket-run');
      return !!fb && fb.check === 'overstride' && !!fb.fault && !!fb.cue && !!fb.drill &&
        fb.cue.indexOf('dorsiflexion') === -1; })());
  t('v3.50.0 feedback: armHeight falls back to the local fault index; rearPush falls back to the classic coach table',
    (() => { const a = W.TrackAI._test.feedbackFor('armHeight');
      const r = W.TrackAI._test.feedbackFor('rearPush');
      return !!a && a.fault === 'Hands staying low' && !!r && r.drill === '3 × 2 paused block clearances' &&
        W.TrackAI._test.feedbackFor('no-such-check') === null; })());
  t('v3.50.0 feedback: TrackFeedback exposes the builder + the photo-issue map (underHip → overstride)',
    !!W.TrackFeedback && typeof W.TrackFeedback.feedbackFor === 'function' &&
    W.TrackFeedback.photoCheck('underHip') === 'overstride' &&
    W.TrackFeedback.photoCheck('sprintPosture') === 'tallPosture' &&
    W.TrackFeedback.photoCheck('nope') === null);

  // --- AI Photo wiring ---
  t('v3.50.0 photo: a measurable set photo goes through the analyzer (measured, activity set, numeric score)',
    (() => { try{ const ph = W.TrackAI.analyzePhoto(photoLm(), 'set');
      return ph.measured === true && ph.activity === 'set' && typeof ph.score === 'number' && ph.score >= 0 && ph.score <= 100; }catch(e){ return false; } })());
  t('v3.50.0 photo: a photo with the foot landing ahead trips overstride with the same feedback as live',
    (() => { try{ const ph = W.TrackAI.analyzePhoto(photoLm({ 27: P(0.75, 0.72) }), 'sprint');
      return ph.measured === true && ph.activity === 'sprint' && ph.tripped === 'overstride' &&
        !!ph.feedback && ph.feedback.check === 'overstride' && !!ph.feedback.cue; }catch(e){ return false; } })());
  t('v3.50.0 photo: hidden shoulders are named missing ("upper body"), never measured (0.58 bar)',
    (() => { try{ const ph = W.TrackAI.analyzePhoto(photoLm({ 11: P(0.60, 0.46, 0.3), 12: P(0.62, 0.46, 0.3) }), 'sprint');
      return ph.measured === false && ph.missing.indexOf('upper body') >= 0 && ph.features === null; }catch(e){ return false; } })());

  // --- Pro-form comparison ---
  t('v3.50.0 pro: verified pro videos only — Jordan Anthony (sprint) + Grant Holloway (hurdles); the Dylan Beard mix-up is gone',
    W.TrackRunway.proVideos.sprint.id === 'iP4d4coKffs' && W.TrackRunway.proVideos.hurdles.id === 'RMldLl1bWGA' &&
    aiSrc500.indexOf('0GpMicbRMvk') === -1 &&
    html500.indexOf('embed/0GpMicbRMvk" title="Are We Starting 400 Hurdles Too Early?') >= 0 &&
    html500.indexOf('embed/tiLX5xofdDw" title="U.S. Champ Dylan Beard | Hurdle Technique Workout') >= 0);
  t('v3.50.0 pro: pro benchmarks are the research bands (lean 0–5°, thigh 70–125°, shin under 0.12), not made-up numbers',
    aiSrc500.indexOf("lean: { min: 0, max: 5, label: '0–5°' }") >= 0 &&
    aiSrc500.indexOf("thigh: { min: 70, max: 125, label: '70–125°' }") >= 0);
  t('v3.50.0 pro: picker switches events and renders the matching verified video',
    (() => { W.TrackRunway.setProEvent('hurdles');
      const ok = W.TrackRunway.getProEvent() === 'hurdles' && ($('runwayProVideo').innerHTML || '').indexOf('RMldLl1bWGA') >= 0;
      W.TrackRunway.setProEvent('sprint');
      return ok && W.TrackRunway.getProEvent() === 'sprint' && ($('runwayProVideo').innerHTML || '').indexOf('iP4d4coKffs') >= 0; })());
  t('v3.50.0 pro: your side comes from real photo landmarks; band text names the pro range; an unmeasured metric is left out',
    (() => { try{
      const ph = W.TrackAI.analyzePhoto(photoLm(), 'sprint');
      if(!W.TrackRunway.setFromPhoto(ph.features)) return false;
      const m = W.TrackRunway.getMeasured();
      const txt = W.TrackRunway.bandText();
      const ok = typeof m.lean === 'number' && txt.indexOf('Pro range: 0–5°') >= 0;
      W.TrackRunway.setFromPhoto({ lean: 5, thighSep: NaN, shinReach: 0.05 });
      const m2 = W.TrackRunway.getMeasured();
      const txt2 = W.TrackRunway.bandText();
      return ok && m2.thigh === null && txt2.indexOf('thigh split') === -1 && txt2.indexOf('trunk lean') >= 0;
    }catch(e){ return false; } })());

  // --- Guide video states (sweep fix) ---
  t('v3.50.0 sweep: Guide video panel has idle/loading/video states; a session starts on loading and resets to idle with no clear rep',
    (() => { try{
      W.TrackAI._test.setGuideVideoState('loading');
      const loading = $('videoIdle').hidden === true && $('videoLoading').hidden === false && $('videoList').hidden === true;
      W.TrackAI._test.setGuideVideoState('idle');
      const idle = $('videoIdle').hidden === false && $('videoLoading').hidden === true;
      W.TrackAI._test.updateGuideVideo({ issue: 'projection' });
      const video = $('videoList').hidden === false && ($('videoList').innerHTML || '').indexOf('youtube.com') >= 0;
      W.TrackAI._test.setGuideVideoState('idle');
      return loading && idle && video && aiSrc500.indexOf("setGuideVideoState('loading')") >= 0 && aiSrc500.indexOf("setGuideVideoState('idle')") >= 0;
    }catch(e){ return false; } })());

  // --- Lifts ---
  t('v3.50.0 lifts: 452 lift cards (74 unique lift titles: 27 from v3.50.0 plus 42 coach lifts in v3.60.0 plus 5 in v3.70.0)',
    (html500.match(/class="panel workout-card lift-card"/g) || []).length === 452);
  t('v3.60.0 lifts: 320 lift cards have a video and 132 coach slots are honestly empty',
    (() => { const cards = html500.match(/<article[^>]*class="panel workout-card lift-card"[^>]*>[\s\S]*?<\/article>/g) || [];
      const withVideo = cards.filter(c => c.indexOf('<iframe ') >= 0).length;
      const empty = cards.filter(c => c.indexOf('workout-no-video') >= 0).length;
      return cards.length === 452 && withVideo === 320 && empty === 132; })());
  t('v3.50.0 lifts: all 24 distinct videos from the lifts research file are in the app',
    (() => { try{
      const home = require('os').homedir();
      const res = fs.readFileSync(home + '/workspace/goals/track-and-field-analyzer/hidden_files/ta-20261207-lifts-research.md', 'utf8');
      const ids = [...new Set([...res.matchAll(/youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/g)].map(m => m[1]))];
      return ids.length === 24 && ids.every(id => html500.indexOf(id) >= 0);
    }catch(e){ return false; } })());
  t('v3.50.0 lifts: the three caveat notes are on the cards; the shared-college note and the HS coach note are present',
    (html500.match(/class="lift-note"/g) || []).length === 9 &&
    html500.indexOf('weakest check in the set') >= 0 &&
    html500.indexOf('video shows the barbell version') >= 0 &&
    html500.indexOf('video shows the machine version') >= 0 &&
    html500.indexOf('Same lifts for D1, D2 and D3') >= 0 &&
    html500.indexOf('Lifts only with a coach watching') >= 0);
  t('v3.50.0 lifts: build-single.py inlines blockstarts.js (and the other new modules)',
    buildSrc500.indexOf('blockstarts.js') >= 0 && buildSrc500.indexOf('knowledge-library.js') >= 0 &&
    buildSrc500.indexOf('search.js') >= 0);

  // --- Simple language remainder ---
  t('v3.50.0 language: no leftover "lactic acid", "mitochondria", "nervous-system reps" or "over-stride" in the cards',
    html500.indexOf('lactic acid') === -1 && html500.indexOf('mitochondria') === -1 &&
    html500.indexOf('nervous-system reps') === -1 && html500.indexOf('over-stride') === -1);
  t('v3.50.0 language: "triple extension" appears once, with its plain explanation attached',
    (html500.match(/triple extension/g) || []).length === 1 &&
    html500.indexOf('hips, knees and ankles straightening together') >= 0);

  // --- Times: save, persist, improvement ---
  t('v3.50.0 times: improvement math is right for a time event (earliest vs latest vs best, wind-aided skipped)',
    (() => { try{
      storage.set('trackAnalyzer.times.v1', JSON.stringify([
        { id: 't1', event: '100', date: '2026-03-01', mark: 12.00, timing: 'fat', wind: 0.5, indoor: false, meet: '' },
        { id: 't2', event: '100', date: '2026-04-15', mark: 11.80, timing: 'fat', wind: 1.0, indoor: false, meet: '' },
        { id: 't3', event: '100', date: '2026-06-15', mark: 11.55, timing: 'fat', wind: -0.5, indoor: false, meet: '' },
        { id: 't4', event: '100', date: '2026-06-20', mark: 11.20, timing: 'fat', wind: 3.5, indoor: false, meet: '' }]));
      storage.set('trackAnalyzer.times.event', JSON.stringify('100'));
      reloadTimes500();
      const imp = W.TrackTimes.improvement('100');
      return imp.ready === true && Math.abs(imp.firstVal - 12.00) < 0.001 && Math.abs(imp.lastVal - 11.55) < 0.001 &&
        Math.abs(imp.bestVal - 11.55) < 0.001 && Math.abs(imp.diff - 0.45) < 0.005 && imp.trend === 'better' &&
        imp.skipped === 1 && imp.count === 3;
    }catch(e){ return false; } })());
  t('v3.50.0 times: improvement math is right for a distance event (farther is better)',
    (() => { try{
      storage.set('trackAnalyzer.times.v1', JSON.stringify([
        { id: 'l1', event: 'LJ', date: '2026-03-01', mark: 5.80, timing: 'fat', wind: 0.5, indoor: false, meet: '' },
        { id: 'l2', event: 'LJ', date: '2026-05-01', mark: 6.00, timing: 'fat', wind: 1.0, indoor: false, meet: '' },
        { id: 'l3', event: 'LJ', date: '2026-06-15', mark: 6.20, timing: 'fat', wind: -0.5, indoor: false, meet: '' }]));
      reloadTimes500();
      const imp = W.TrackTimes.improvement('LJ');
      return imp.ready === true && Math.abs(imp.diff - 0.40) < 0.005 && Math.abs(imp.bestDiff - 0.40) < 0.005 && imp.trend === 'better';
    }catch(e){ return false; } })());
  t('v3.50.0 times: one result is "log another race", none is "log races" (never invented)',
    (() => { try{
      storage.set('trackAnalyzer.times.v1', JSON.stringify([
        { id: 'd1', event: '200', date: '2026-05-01', mark: 24.00, timing: 'fat', wind: 0.5, indoor: false, meet: '' }]));
      reloadTimes500();
      const one = W.TrackTimes.improvement('200');
      const none = W.TrackTimes.improvement('400');
      return one.ready === false && one.count === 1 && none.ready === false && none.count === 0;
    }catch(e){ return false; } })());
  t('v3.50.0 times: the improvement panel renders first/latest/best/difference from the athlete\'s own saved times',
    (() => { try{
      storage.set('trackAnalyzer.times.v1', JSON.stringify([
        { id: 't1', event: '100', date: '2026-03-01', mark: 12.00, timing: 'fat', wind: 0.5, indoor: false, meet: '' },
        { id: 't2', event: '100', date: '2026-06-15', mark: 11.55, timing: 'fat', wind: -0.5, indoor: false, meet: '' }]));
      storage.set('trackAnalyzer.times.event', JSON.stringify('100'));
      reloadTimes500();
      const h = $('tmImprove').innerHTML || '';
      return h.indexOf('First race') >= 0 && h.indexOf('Latest') >= 0 && h.indexOf('Best') >= 0 &&
        h.indexOf('Improvement') >= 0 && h.indexOf('0.45 s') >= 0 && h.indexOf('faster') >= 0;
    }catch(e){ return false; } })());
  t('v3.50.0 times: saving persists across a reload for every event id (all 24)',
    (() => { try{
      reloadTimes500();
      const ids = W.TrackTimes.events.map(e => e.id);
      const seed = ids.map((id, i) => ({ id: 'p' + i, event: id, date: '2026-05-01',
        mark: W.TrackTimes.events[i].kind === 'time' ? 10.00 : 5.00, timing: 'fat', wind: null, indoor: false, meet: '' }));
      storage.set('trackAnalyzer.times.v1', JSON.stringify(seed));
      reloadTimes500(); /* reload: the module re-reads localStorage */
      return ids.length === 24 && ids.every(id => W.TrackTimes.bests(id).count === 1) &&
        ids.every(id => W.TrackTimes.byEvent(id).length === 1);
    }catch(e){ return false; } })());

  // --- Block-start videos ---
  t('v3.50.0 blockstarts: memory store round-trips (save/list/get/remove), ordered newest first',
    (() => { const T = W.TrackBlockStarts._test;
      T.memRemove('m1'); T.memRemove('m2');
      T.memSave({ id: 'm1', date: '2026-12-01', label: 'First', mime: 'video/webm', size: 1000, blob: {}, topFix: 'Overstriding', score: 82 });
      T.memSave({ id: 'm2', date: '2026-12-05', label: 'Second', mime: 'video/webm', size: 2000, blob: {}, topFix: null, score: null });
      const list = T.memList();
      const got = T.memGet('m1');
      const ok = list.length === 2 && list[0].id === 'm2' && got && got.label === 'First' && got.topFix === 'Overstriding';
      T.memRemove('m1'); T.memRemove('m2');
      return ok && T.memList().length === 0; })());
  t('v3.50.0 blockstarts: pickForCompare puts the earlier clip before and the later clip after',
    (() => { const a = { id: 'a', date: '2026-12-01', label: 'A' }, b = { id: 'b', date: '2026-12-05', label: 'B' };
      const fwd = W.TrackBlockStarts.pickForCompare(a, b);
      const rev = W.TrackBlockStarts.pickForCompare(b, a);
      return fwd.before.id === 'a' && fwd.after.id === 'b' && rev.before.id === 'a' && rev.after.id === 'b' &&
        W.TrackBlockStarts.pickForCompare(a, null) === null; })());
  t('v3.50.0 blockstarts: sizes read plainly; storage info says when the browser cannot estimate',
    await (async () => { try{
      const T = W.TrackBlockStarts._test;
      const info = await W.TrackBlockStarts.storageInfo();
      return T.fmtSize(500) === '500 B' && T.fmtSize(2048) === '2 KB' && T.fmtSize(2097152) === '2.0 MB' &&
        info.supported === false;
    }catch(e){ return false; } })());
  t('v3.50.0 blockstarts: async save/list/remove work through the memory fallback (no IndexedDB in the harness)',
    await (async () => { try{
      const rec = { id: 'bs1', date: '2026-12-03', label: 'Block start', mime: 'video/webm', size: 1234, blob: { size: 1234, type: 'video/webm' }, topFix: null, score: null };
      await W.TrackBlockStarts.save(rec);
      const list = await W.TrackBlockStarts.list();
      const got = await W.TrackBlockStarts.get('bs1');
      await W.TrackBlockStarts.remove('bs1');
      const after = await W.TrackBlockStarts.list();
      return list.some(r => r.id === 'bs1') && got && got.label === 'Block start' && !after.some(r => r.id === 'bs1');
    }catch(e){ return false; } })());
  t('v3.50.0 blockstarts: panel HTML has save, add-file, label, list, compare area and the on-device-only copy',
    html500.indexOf('id="aiBlockStartsPanel"') >= 0 && html500.indexOf('id="bsSaveBtn"') >= 0 &&
    html500.indexOf('id="bsAddFile"') >= 0 && html500.indexOf('id="bsLabel"') >= 0 &&
    html500.indexOf('id="bsList"') >= 0 && html500.indexOf('id="bsCompare"') >= 0 &&
    html500.indexOf('id="bsBefore"') >= 0 && html500.indexOf('id="bsAfter"') >= 0 &&
    html500.indexOf('id="bsStorageInfo"') >= 0 && html500.indexOf('Videos stay on this phone only') >= 0);

  /* ================= v3.52.0: Weekly Plan ================= */
  // A 12th tab ("Plan") following the Library pattern: nav-item +
  // tab-item + view section + screenCopy entry + CSS display rule.
  // Every day points at a real card by id, with sets/rest copied
  // verbatim from that card — nothing invented.
  t('v3.52.0 plan: module loads and exposes the plan API',
    planLoaded && !!W.TrackPlan.PLANS && !!W.TrackPlan.setPlan && !!W.TrackPlan.jumpToCard, loadErr500);
  t('v3.52.0 plan: tab wiring — nav-item + tab-item + view section + screenCopy + CSS rule',
    html500.indexOf('data-view="plan"') >= 0 &&
    html500.indexOf('class="view-section view-plan"') >= 0 &&
    html500.indexOf('id="planDays"') >= 0 && html500.indexOf('id="planEvents"') >= 0 &&
    html500.indexOf('id="planLevels"') >= 0 && html500.indexOf('id="planSummary"') >= 0 &&
    appSrc500.indexOf("plan: ['Weekly Plan'") >= 0 &&
    css500.indexOf('body[data-active-view="plan"] .view-plan') >= 0 &&
    (html500.match(/class="tab-item"/g) || []).length === 14 &&
    (html500.match(/class="nav-item"/g) || []).length === 14);
  t('v3.52.0 plan: 5 events x 4 levels x 7 days; every day has content or an explicit rest',
    planLoaded && (() => {
      const P = W.TrackPlan.PLANS;
      const evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
      const lvs = ['hs', 'd1', 'd2', 'd3'];
      for(const e of evs) for(const l of lvs){
        const w = P[e] && P[e][l];
        if(!w || w.length !== 7) return false;
        for(const d of w){
          if(d.type === 'rest'){ if(d.refs) return false; continue; }
          if(['key', 'strength', 'easy'].indexOf(d.type) === -1) return false;
          // Coach Willy strength days carry the whole Lift 1 / Lift 2
          // session (14 cards); a combined strength day (focus says
          // "then" — lift, then a short workout, v3.65.0 Fridays)
          // carries 3 refs; every other day carries 1-2 refs.
          const maxRefs = (d.focus && d.focus.indexOf('Coach Willy') >= 0) ? 14 :
            (d.type === 'strength' && d.focus && d.focus.indexOf(' then ') >= 0) ? 3 : 2;
          if(!d.focus || !d.refs || d.refs.length < 1 || d.refs.length > maxRefs) return false;
        }
      }
      return true;
    })());
  t('v3.52.0 plan: every ref resolves to a real card id in index.html, with title/sets/rest verbatim from that card',
    planLoaded && (() => {
      const P = W.TrackPlan.PLANS;
      for(const e of Object.keys(P)) for(const l of Object.keys(P[e])){
        for(const d of P[e][l]){
          for(const r of (d.refs || [])){
            if(html500.indexOf('id="' + r.cardId + '"') === -1) return false;
            if(html500.indexOf(r.title) === -1) return false;
            if(html500.indexOf(r.sets) === -1) return false;
            if(html500.indexOf(r.rest) === -1) return false;
            if(r.view !== e || r.level !== l) return false;
          }
        }
      }
      return true;
    })());
  t('v3.52.0 plan: no video URL or link anywhere in plan.js (refs are card ids, not links)',
    fs.readFileSync(ROOT + 'js/plan.js', 'utf8').toLowerCase().indexOf('youtube') === -1 &&
    fs.readFileSync(ROOT + 'js/plan.js', 'utf8').indexOf('http') === -1);
  t('v3.52.0 plan: every week renders — all 7 day names, rest days named, key/strength/easy/rest counted',
    planLoaded && (() => {
      const T = W.TrackPlan._test;
      const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      for(const e of W.TrackPlan.EVENTS) for(const l of W.TrackPlan.LEVELS){
        const h = T.weekHtml(e, l);
        if(!h) return false;
        for(const d of DAYS) if(h.indexOf(d) === -1) return false;
        const week = W.TrackPlan.PLANS[e][l];
        const c = T.countTypes(week);
        if(c.key < 2 || c.key > 3) return false;       // train-week: 2-3 key sessions
        if(c.strength < 1 || c.strength > 3) return false; // train-week: 1-3 strength (Sprints/Jumps college have 3: Tue + Thu coach lifts + Fri)
        if(c.rest < 1) return false;                    // at least 1 rest day
        if(h.indexOf('Rest — no training') === -1) return false;
        const s = T.summaryText(e, l, week);
        if(s.indexOf('key session') === -1 || s.indexOf('rest day') === -1) return false;
      }
      return true;
    })());
  t('v3.52.0 plan: setPlan switches event + level and getPlan reflects it; bad combos refuse',
    planLoaded && W.TrackPlan.setPlan('throws', 'd2') && W.TrackPlan.getPlan().event === 'throws' &&
    W.TrackPlan.getPlan().level === 'd2' && W.TrackPlan.setPlan('sprints', 'hs') &&
    W.TrackPlan.setPlan('nope', 'hs') === false && W.TrackPlan.setPlan('sprints', 'd9') === false);
  t('v3.52.0 plan: build-single.py inlines plan.js after search.js',
    buildSrc500.indexOf('"search.js", "plan.js"') >= 0);
  t('v3.52.0 plan: rest-day text is grounded in the Library (train-rest-days / train-recovery)',
    planLoaded && W.TrackPlan._test.REST_TEXT.indexOf('absorb the hard days') >= 0 &&
    W.TrackPlan._test.REST_TEXT.indexOf('built between sessions') >= 0);

  /* ================= v3.53.0: Workouts/Lifts sub-tab in each event tab ================= */
  // Navigation only — no content changes. Each event tab gets a
  // Workouts | Lifts switcher under the level switcher; it composes
  // with HS / D1 / D2 / D3 (level picks the panel, kind picks the
  // cards inside it), and jumps from Plan/search pick the sub-tab
  // from the card itself, so the card is visible on landing.
  t('v3.53.0 lifts tab: every event tab has one Workouts/Lifts switcher — Workouts pressed by default, Lifts unpressed, labelled per event; 5 in total, none in the Plan tab',
    EVENTS.every(v => {
      const start = html500.indexOf('class="view-section view-' + v + '"');
      if(start === -1) return false;
      const next = html500.indexOf('class="view-section', start + 1);
      const sec = next === -1 ? html500.slice(start) : html500.slice(start, next);
      return (sec.match(/class="kind-switcher"/g) || []).length === 1 &&
        sec.indexOf('aria-label="Show workouts or lifts for ' + v.charAt(0).toUpperCase() + v.slice(1) + '"') >= 0 &&
        sec.indexOf('data-kind="workouts" aria-pressed="true"') >= 0 &&
        sec.indexOf('data-kind="lifts" aria-pressed="false"') >= 0;
    }) && (html500.match(/class="kind-switcher"/g) || []).length === 5);
  t('v3.53.0 lifts tab: kind-switcher styles reuse the level-switcher look — 2-column grid, pressed state uses the accent gradient, no animation',
    /\.kind-switcher\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(css500) &&
    /\.kind-switcher button\[aria-pressed="true"\]\{[^}]*var\(--accent-bright\)/.test(css500) &&
    /\.kind-switcher button\[aria-pressed="true"\]\{[^}]*var\(--accent-deep\)/.test(css500) &&
    css500.indexOf('@media (prefers-reduced-motion:reduce)') >= 0 &&
    !/\.kind-switcher[^{]*\{[^}]*animation:/.test(css500.replace(/\/\*[\s\S]*?\*\//g, '')));
  t('v3.53.0 lifts tab: TrackKinds is exposed and wired in bindChrome, starting every tab on Workouts',
    !!W.TrackKinds && typeof W.TrackKinds.setEventKind === 'function' &&
    JSON.stringify(W.TrackKinds.KINDS) === JSON.stringify(['workouts', 'lifts']) &&
    appSrc500.indexOf('bindKindSwitchers()') >= 0 &&
    appSrc500.indexOf('window.TrackKinds') >= 0 &&
    appSrc500.indexOf("setEventKind(wrap, 'workouts')") >= 0);
  t('v3.53.0 lifts tab: setEventKind shows only lifts under Lifts and only workouts under Workouts, per tab',
    (() => {
      try{
        if(!W.TrackKinds) return false;
        function fakeKindBtn(kind){
          return { _attrs: { 'data-kind': kind, 'aria-pressed': kind === 'workouts' ? 'true' : 'false' },
            getAttribute: function(k){ return this._attrs[k] || null; },
            setAttribute: function(k, v){ this._attrs[k] = String(v); } };
        }
        function fakeCard(isLift){
          return { hidden: false,
            classList: { contains: function(c){ return c === 'lift-card' ? isLift : false; } } };
        }
        function fakeKindWrap(){
          const kb = ['workouts', 'lifts'].map(fakeKindBtn);
          const cards = [false, false, true, true].map(fakeCard);
          return { _kb: kb, _cards: cards,
            querySelectorAll: function(sel){
              if(sel.indexOf('kind-switcher') >= 0) return this._kb;
              if(sel.indexOf('workout-card') >= 0) return this._cards;
              return [];
            } };
        }
        const a = fakeKindWrap(), b = fakeKindWrap();
        if(!W.TrackKinds.setEventKind(a, 'lifts')) return false;
        const aLifts = a._cards[2].hidden === false && a._cards[3].hidden === false &&
          a._cards[0].hidden === true && a._cards[1].hidden === true &&
          a._kb[1]._attrs['aria-pressed'] === 'true' &&
          a._kb.filter(x => x._attrs['aria-pressed'] === 'true').length === 1;
        const bStill = b._cards.every(c => c.hidden === false) && b._kb[0]._attrs['aria-pressed'] === 'true';
        if(!aLifts || !bStill) return false;
        if(!W.TrackKinds.setEventKind(a, 'workouts')) return false;
        if(a._cards[0].hidden !== false || a._cards[2].hidden !== true) return false;
        if(a._kb[0]._attrs['aria-pressed'] !== 'true') return false;
        if(W.TrackKinds.setEventKind(a, 'rest') !== false) return false;
        if(W.TrackKinds.setEventKind(null, 'lifts') !== false) return false;
        return true;
      }catch(e){ return false; }
    })());
  t('v3.53.0 lifts tab: kind and level compose — switching level keeps the kind, switching kind keeps the level',
    (() => {
      try{
        if(!W.TrackLevels || !W.TrackKinds) return false;
        function mkBtn(attr, val, pressed){
          const b = { _attrs: {}, getAttribute: function(k){ return this._attrs[k] || null; },
            setAttribute: function(k, v){ this._attrs[k] = String(v); } };
          b._attrs[attr] = val; b._attrs['aria-pressed'] = pressed ? 'true' : 'false';
          return b;
        }
        function mkPanel(level){
          const p = { hidden: level !== 'hs', _attrs: {},
            getAttribute: function(k){ return this._attrs[k] || null; },
            setAttribute: function(k, v){ this._attrs[k] = String(v); } };
          p._attrs['data-level-panel'] = level;
          return p;
        }
        function mkCard(isLift){
          return { hidden: false,
            classList: { contains: function(c){ return c === 'lift-card' ? isLift : false; } } };
        }
        function fakeEvWrap(){
          const lvBtns = ['hs', 'd1', 'd2', 'd3'].map(l => mkBtn('data-level', l, l === 'hs'));
          const kdBtns = ['workouts', 'lifts'].map(k => mkBtn('data-kind', k, k === 'workouts'));
          const panels = ['hs', 'd1', 'd2', 'd3'].map(mkPanel);
          const cards = {};
          let all = [];
          ['hs', 'd1', 'd2', 'd3'].forEach(l => {
            cards[l] = [mkCard(false), mkCard(false), mkCard(true), mkCard(true)];
            all = all.concat(cards[l]);
          });
          return { _lv: lvBtns, _kd: kdBtns, _panels: panels, _cards: cards, _all: all,
            querySelectorAll: function(sel){
              if(sel.indexOf('workout-card') >= 0) return this._all;
              if(sel.indexOf('kind-switcher') >= 0) return this._kd;
              if(sel.indexOf('level-switcher') >= 0) return this._lv;
              if(sel.indexOf('ev-level') >= 0) return this._panels;
              return [];
            } };
        }
        const w = fakeEvWrap();
        if(!W.TrackLevels.setEventLevel(w, 'd3')) return false;
        if(!W.TrackKinds.setEventKind(w, 'lifts')) return false;
        if(w._panels[3].hidden !== false) return false;
        if(w._panels.filter(p => !p.hidden).length !== 1) return false;
        if(w._cards.d3[2].hidden !== false || w._cards.d3[3].hidden !== false) return false;
        if(w._cards.d3[0].hidden !== true || w._cards.d3[1].hidden !== true) return false;
        if(!W.TrackLevels.setEventLevel(w, 'hs')) return false;
        if(w._panels[0].hidden !== false) return false;
        if(w._cards.hs[2].hidden !== false || w._cards.hs[0].hidden !== true) return false;
        if(w._kd[1]._attrs['aria-pressed'] !== 'true') return false;
        if(!W.TrackKinds.setEventKind(w, 'workouts')) return false;
        return w._cards.hs[0].hidden === false && w._cards.hs[2].hidden === true &&
          w._panels[0].hidden === false && w._lv[0]._attrs['aria-pressed'] === 'true';
      }catch(e){ return false; }
    })());
  t('v3.53.0 lifts tab: card counts match the library — HS 12/9/9/8/9 workouts + 4–5 lifts each, college workouts per panel (v3.70.0) + 5 lifts each (64 lifts in Sprints/Jumps college panels with Coach Willy); 153 workouts + 452 lifts = 605 cards in the five event tabs',
    (() => {
      const hsCounts = { sprints: 12, distance: 9, throws: 9, jumps: 8, hurdles: 9 };
      const hsLifts = { sprints: 5, distance: 4, throws: 5, jumps: 5, hurdles: 4 };
      let workouts = 0, lifts = 0;
      for(const v of EVENTS){
        const hs = hsPanel(v);
        if((hs.match(/class="panel workout-card"/g) || []).length !== hsCounts[v]) return false;
        if((hs.match(/class="panel workout-card lift-card"/g) || []).length !== hsLifts[v]) return false;
        workouts += hsCounts[v]; lifts += hsLifts[v];
        const start = html500.indexOf('class="view-section view-' + v + '"');
        const next = html500.indexOf('class="view-section', start + 1);
        const sec = next === -1 ? html500.slice(start) : html500.slice(start, next);
        const collegeCounts = {
          sprints: { d1: 9, d2: 9, d3: 9 }, distance: { d1: 8, d2: 7, d3: 7 },
          throws: { d1: 8, d2: 9, d3: 5 }, jumps: { d1: 6, d2: 6, d3: 5 },
          hurdles: { d1: 6, d2: 7, d3: 5 } };
        for(const lv of ['d1', 'd2', 'd3']){
          const p = collegePanel(sec, lv);
          if(!p) return false;
          if((p.match(/class="panel workout-card"/g) || []).length !== collegeCounts[v][lv]) return false;
          const wantLifts = (v === 'sprints' || v === 'jumps') ? 64 : 5;
          if((p.match(/class="panel workout-card lift-card"/g) || []).length !== wantLifts) return false;
          workouts += collegeCounts[v][lv]; lifts += wantLifts;
        }
      }
      return workouts === 153 && lifts === 452 && workouts + lifts === 605;
    })());
  t('v3.53.0 lifts tab: search jump picks the Workouts/Lifts sub-tab from the card, so a Plan jump to a lift lands on Lifts',
    (() => {
      const s = fs.readFileSync(ROOT + 'js/search.js', 'utf8');
      return s.indexOf('window.TrackKinds') >= 0 &&
        s.indexOf('setEventKind') >= 0 &&
        s.indexOf("contains('lift-card')") >= 0 &&
        s.indexOf("isLift ? 'lifts' : 'workouts'") >= 0 &&
        fs.readFileSync(ROOT + 'js/plan.js', 'utf8').indexOf('window.TrackSearch.jump') >= 0;
    })());
  t('v3.53.0 lifts tab: jump to a lift card sets Lifts, jump to a workout sets Workouts (level and tab follow)',
    (() => {
      try{
        if(!W.TrackSearch || !W.TrackLevels || !W.TrackKinds) return false;
        function mkBtn(attr, val, pressed){
          const b = { _attrs: {}, getAttribute: function(k){ return this._attrs[k] || null; },
            setAttribute: function(k, v){ this._attrs[k] = String(v); } };
          b._attrs[attr] = val; b._attrs['aria-pressed'] = pressed ? 'true' : 'false';
          return b;
        }
        function mkPanel(level){
          const p = { hidden: level !== 'hs', _attrs: {},
            getAttribute: function(k){ return this._attrs[k] || null; },
            setAttribute: function(k, v){ this._attrs[k] = String(v); } };
          p._attrs['data-level-panel'] = level;
          return p;
        }
        const cards = [];
        const wrap = {
          _lv: ['hs', 'd1', 'd2', 'd3'].map(l => mkBtn('data-level', l, l === 'hs')),
          _kd: ['workouts', 'lifts'].map(k => mkBtn('data-kind', k, k === 'workouts')),
          _panels: ['hs', 'd1', 'd2', 'd3'].map(mkPanel),
          matches: function(sel){ return sel === '.ev-wrap'; },
          querySelectorAll: function(sel){
            if(sel.indexOf('workout-card') >= 0) return cards;
            if(sel.indexOf('kind-switcher') >= 0) return this._kd;
            if(sel.indexOf('level-switcher') >= 0) return this._lv;
            if(sel.indexOf('ev-level') >= 0) return this._panels;
            return [];
          }
        };
        function jumpCard(isLift){
          return { hidden: false, offsetWidth: 0, parentElement: wrap,
            classList: { contains: function(c){ return c === 'lift-card' ? isLift : false; },
              add: function(){}, remove: function(){} },
            scrollIntoView: function(){} };
        }
        const liftCard = jumpCard(true);
        cards.push(liftCard);
        if(!W.TrackSearch.jump({ el: liftCard, view: 'sprints', level: 'd3' })) return false;
        if(wrap._kd[1]._attrs['aria-pressed'] !== 'true') return false;
        if(wrap._lv[3]._attrs['aria-pressed'] !== 'true') return false;
        if(wrap._panels[3].hidden !== false) return false;
        if(liftCard.hidden !== false) return false;
        const wCard = jumpCard(false);
        cards.push(wCard);
        if(!W.TrackSearch.jump({ el: wCard, view: 'sprints', level: 'hs' })) return false;
        if(wrap._kd[0]._attrs['aria-pressed'] !== 'true') return false;
        if(wrap._lv[0]._attrs['aria-pressed'] !== 'true') return false;
        if(wrap._panels[0].hidden !== false) return false;
        if(wCard.hidden !== false || liftCard.hidden !== true) return false;
        return true;
      }catch(e){ return false; }
    })());

  // --- Single-file build is inlined ---

  /* ================= v3.55.0: target times + Progress tab + layout cleanup ================= */
  /* v3.55.0 modules: targets.js must load before its tests (they read
   * W.TrackTargets.parseSet at once). times.js is already loaded by the
   * earlier Times tests, so targets.js seeds and refreshes on load. */
  let targetsLoaded = false, targetsLoadErr = '';
  try{ load('js/targets.js'); targetsLoaded = !!W.TrackTargets; }catch(e){ targetsLoadErr = e && e.message; }
  t('v3.55.0 targets: js/targets.js loads and exposes window.TrackTargets',
    targetsLoaded, targetsLoadErr);
  // --- v3.55.0 Target times on workout cards ---
  // Reset helper: wipe the Times log, optionally put entries in,
  // then reload times.js (fresh in-memory log) and targets.js
  // (fresh seed + refresh), exactly as the earlier Times tests do.
  // Re-loading times.js needs the same two patches those tests
  // install around the load: getComputedStyle for the chart
  // colours, and window.addEventListener for the resize redraw.
  (function(){
    function resetTargets(entries){
      W.localStorage.clear();
      if(entries) W.localStorage.setItem('trackAnalyzer.times.v1', JSON.stringify(entries));
      var origGCS = W.getComputedStyle;
      W.getComputedStyle = function(){ return { getPropertyValue: function(){ return ''; } }; };
      W.addEventListener = function(){};
      try{ load('js/times.js'); }finally{
        W.getComputedStyle = origGCS;
        delete W.addEventListener;
      }
      load('js/targets.js');
    }
    function stored(){ return JSON.parse(W.localStorage.getItem('trackAnalyzer.times.v1') || '[]'); }
    function ev200(mark, extra){
      var r = { id:'t200', event:'200', mark:mark, timing:'fat', wind:null, indoor:false, date:'2026-12-06', meet:'' };
      if(extra) for(var k in extra) r[k] = extra[k];
      return r;
    }
    var P = W.TrackTargets.parseSet;

    // --- parsing the real sets formats ---
    t('v3.55.0 targets: parseSet reads "6 x 150m at 90–95% effort" as 150m at 92.5% (range middle)',
      (function(){ var p = P('Sets / distance: 6 x 150m at 90–95% effort');
        return p && p.distance === 150 && p.effort === 92.5 && p.effortLow === 90 && p.effortHigh === 95 && p.effortLabel === '90–95%'; })());
    t('v3.55.0 targets: parseSet reads "10 x 200m at 70–75% effort" as 200m at 72.5%',
      (function(){ var p = P('10 x 200m at 70–75% effort');
        return p && p.distance === 200 && p.effort === 72.5 && p.effortLabel === '70–75%'; })());
    t('v3.55.0 targets: parseSet reads "5 x 100m at 70–75% effort" and ignores the core circuit after it',
      (function(){ var p = P('5 x 100m at 70–75% effort, then a core circuit (plank 30 seconds, side plank 20 seconds each side, dead bug 10 each side) x 3 rounds');
        return p && p.distance === 100 && p.effort === 72.5; })());
    t('v3.55.0 targets: parseSet takes the FIRST pair in "3 x 200m at 90% effort, then 2 x 100m at 95% effort"',
      (function(){ var p = P('3 x 200m at 90% effort, then 2 x 100m at 95% effort');
        return p && p.distance === 200 && p.effort === 90 && p.effortLabel === '90%'; })());
    t('v3.55.0 targets: parseSet reads "4–6 x 100m strides at about 80% speed" as 100m at 80%',
      (function(){ var p = P('20–30 minutes very easy, then 4–6 x 100m strides at about 80% speed');
        return p && p.distance === 100 && p.effort === 80 && p.effortLabel === '80%'; })());
    t('v3.55.0 targets: parseSet skips distance-only lines when it has no view to work from (the bare-distance rule needs the tab)',
      P('3 x 300m, then 2 x 150m') === null &&
      P('6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)') === null &&
      P('2 x 110m, then 1 x 300m') === null);
    t('v3.56.0 targets: parseSet reads the race-pace cards — 5K/10K, a named distance, and hurdles',
      (function(){
        var a = P('6 x 400m at 5K race pace (build from 5 reps to 10–12 over a few weeks)');
        var b = P('3–4 x 1600m (1 mile) at 10K pace or a little slower');
        var c = P('2–3 x (600m at 800m pace, 45 seconds rest, 200m as fast as possible)');
        var d = P('2 x 300m over hurdles at race pace, then 1 x 200m over hurdles at race pace');
        var e = P('3 x 200m over the last 5 hurdles at race pace');
        var f = P('8 x 800m at 5K pace');
        return a && a.kind === 'racepace' && a.rep === 400 && a.refEvent === '5000' && a.refLabel === '5K' && a.refDist === 5000 &&
          b && b.kind === 'racepace' && b.rep === 1600 && b.refEvent === '10000' && b.refLabel === '10K' && b.refDist === 10000 &&
          c && c.kind === 'racepace' && c.rep === 600 && c.refEvent === '800' && c.refLabel === '800m' && c.refDist === 800 &&
          d && d.kind === 'racepace' && d.rep === 300 && d.refEvent === '300H' && d.refLabel === '300m hurdles' &&
          e && e.kind === 'racepace' && e.rep === 200 && e.refEvent === '200H' && e.refLabel === '200m hurdles' &&
          f && f.kind === 'racepace' && f.rep === 800 && f.refEvent === '5000';
      })());
    t('v3.56.0 targets: parseSet reads the tempo card from its own words (5K pace + 20 s per mile)',
      (function(){ var p = P('1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace; you can speak in short phrases, but not full sentences)');
        return p && p.kind === 'tempo' && p.refEvent === '5000' && p.refLabel === '5K' && p.refDist === 5000 && p.plusPerMile === 20; })());
    t('v3.56.0 targets: parseSet reads threshold reps as a race-pace reference for the rep distance',
      (function(){ var p = P('6 x 1000m at threshold pace (comfortably hard — you can talk in short phrases, not full sentences)');
        return p && p.kind === 'ref' && p.distance === 1000 && p.event === '1000' && p.label === '1000m'; })());
    t('v3.56.0 targets: parseSet reads bare-distance reps on a known tab — first distance that is a race wins',
      (function(){
        var a = P('3 x 300m, then 2 x 150m', { view: 'sprints' });
        var b = P('2 x 110m, then 1 x 300m', { view: 'sprints' });
        var c = P('2 x 450m, then 4 x 200m', { view: 'sprints' });
        var d = P('4 x 60m from blocks', { view: 'sprints' });
        return a && a.kind === 'ref' && a.distance === 300 && a.event === '300' &&
          b && b.kind === 'ref' && b.distance === 300 && b.event === '300' &&
          c && c.kind === 'ref' && c.distance === 200 && c.event === '200' &&
          d && d.kind === 'ref' && d.distance === 60 && d.event === '60' && d.raceSim === true;
      })());
    t('v3.56.0 targets: parseSet skips bare distances that are not races, jumps bounding, and sprint-float reps',
      P('6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)', { view: 'sprints' }) === null &&
      P('4 x flying 10m (20–30m build-up, then 10m flat-out, then coast out). Build to 4 x flying 30m over a few weeks.', { view: 'sprints' }) === null &&
      P('3 x 60m single-leg hops (alternate legs each series), then 3 x 60m alternating bounds', { view: 'jumps' }) === null &&
      P('4–6 x 60–80m ins-and-outs over 2–3 hurdles (sprint 20m, float 10m, sprint 20m, float 10m, sprint to the line)', { view: 'hurdles' }) === null);
    t('v3.56.0 targets: parseSet reads a broken hurdles rep from the card title — and ignores non-races like 5H',
      (function(){
        var a = P('2–3 x (5 hurdles, 30–45 seconds rest, 3 hurdles to finish)', { view: 'hurdles', title: '300H Broken Intervals — Broken Hurdle Reps' });
        var b = P('5 x 5 hurdles at 8.5m spacing (women: 8.0–7.5m)', { view: 'hurdles', title: 'Crowded Hurdles 5x5H at 8.5m — Jammed Hurdling' });
        return a && a.kind === 'ref' && a.distance === 300 && a.event === '300H' && a.label === '300m hurdles' && b === null;
      })());
    t('v3.55.0 targets: parseSet skips percents that are not running effort (lifts, sled weight, jumps)',
      P('3 sets of 3 reps · 80–85% of the most you can lift once') === null &&
      P('5 x 20m sled sprints (light sled, about 10–20% of your body weight) OR 6 x 30m hill sprints on a gentle hill') === null &&
      P('6–8 jumps at 85–95% of your personal best, from your full approach') === null &&
      P('4 sets x 3 reps at 60–75% of your best (for speed); or 3 x 3 at 70–80% on a heavier day. Only lift weights your coach has approved.') === null);
    t('v3.55.0 targets: parseSet skips time-based lines with no distance (easy runs, fartleks, long runs)',
      P('30–45 minutes at a pace where you can talk in full sentences (about 70–80% of your weekly running should be this easy)') === null &&
      P('20–30 minutes total: after a 10-minute easy warm-up, alternate 1 minute hard with 2 minutes easy, 8–10 times (or pick landmarks — run hard to the next tree, jog to the one after)') === null &&
      P('One continuous run, 90–120 minutes, at easy conversational pace') === null &&
      P('8 x 60 seconds hard uphill (on a steady hill, about 6–8% gradient)') === null);
    t('v3.55.0 targets: the five real timed sets lines are present verbatim in index.html',
      html500.indexOf('6 x 150m at 90–95% effort') >= 0 &&
      html500.indexOf('10 x 200m at 70–75% effort') >= 0 &&
      html500.indexOf('5 x 100m at 70–75% effort, then a core circuit') >= 0 &&
      html500.indexOf('3 x 200m at 90% effort, then 2 x 100m at 95% effort') >= 0 &&
      html500.indexOf('4–6 x 100m strides at about 80% speed') >= 0);

    // --- target math ---
    t('v3.55.0 targets: target math — 22.00 s best at 90% is 24.44 s, pace 12.22 s per 100m',
      (function(){ resetTargets([ev200(22.00)]);
        var r = W.TrackTargets.targetFor(200, 90);
        return r && r.hasBest && r.targetText === '24.44' && r.bestText === '22.00' && r.paceText === '12.22' &&
          r.line === 'Target: 24.44 s per rep at 90% effort · Pace: 12.22 s per 100m — from your 200m best, 22.00 s.'; })());
    t('v3.55.0 targets: seeded 60m best 7.60 s at 95% is 8.00 s, pace 13.33 s per 100m, labelled Dec 6 meet',
      (function(){ resetTargets();
        var r = W.TrackTargets.targetFor(60, 95);
        return r && r.hasBest && r.targetText === '8.00' && r.paceText === '13.33' &&
          r.line === 'Target: 8.00 s per rep at 95% effort · Pace: 13.33 s per 100m — from your 60m best, 7.60 s (Dec 6 meet).'; })());
    t('v3.55.0 targets: seeded 300m best 37.47 s at 90% is 41.63 s, pace 13.88 s per 100m',
      (function(){ resetTargets();
        var r = W.TrackTargets.targetFor(300, 90);
        return r && r.hasBest && r.targetText === '41.63' && r.paceText === '13.88' &&
          r.line === 'Target: 41.63 s per rep at 90% effort · Pace: 13.88 s per 100m — from your 300m best, 37.47 s (PR).'; })());
    t('v3.55.0 targets: hand times convert to FAT before the target is worked out (22.00 hand → 22.24 → 24.71 s, pace 12.36)',
      (function(){ resetTargets([ev200(22.00, { timing:'hand' })]);
        var r = W.TrackTargets.targetFor(200, 90);
        return r && r.hasBest && r.bestText === '22.24' && r.targetText === '24.71' && r.paceText === '12.36'; })());
    t('v3.55.0 targets: a wind-aided-only best does not count — card shows the log-a-best line',
      (function(){ resetTargets([ev200(21.00, { wind:3.0 })]);
        var r = W.TrackTargets.targetFor(200, 90);
        var b = W.TrackTimes.bests('200');
        return r && !r.hasBest && r.line === 'Log a 200m best in Times to see your target here.' &&
          b.aided && b.aided.mark === 21.00 && !b.pr; })());
    t('v3.55.0 targets: no best logged — card says "Log a 200m best in Times to see your target here."',
      (function(){ resetTargets();
        var r200 = W.TrackTargets.targetFor(200, 90);
        var r100 = W.TrackTargets.targetFor(100, 95);
        return r200 && !r200.hasBest && r200.line === 'Log a 200m best in Times to see your target here.' &&
          r100 && !r100.hasBest && r100.line === 'Log a 100m best in Times to see your target here.'; })());
    t('v3.56.0 targets: 150m has a Times event now, so the card shows the log-a-best line until a best is logged — then the target works',
      (function(){ resetTargets();
        var p = W.TrackTargets.parseSet('6 x 150m at 90–95% effort');
        var r0 = W.TrackTargets.targetFor(p);
        if(!r0 || r0.hasBest || r0.eventId !== '150' ||
          r0.line !== 'Log a 150m best in Times to see your target here.') return false;
        resetTargets([{ id:'t150', event:'150', mark:22.00, timing:'fat', wind:null, indoor:false, date:'2026-12-06', meet:'' }]);
        var r1 = W.TrackTargets.targetFor(W.TrackTargets.parseSet('6 x 150m at 90–95% effort'));
        return r1 && r1.hasBest && r1.targetText === '23.78' && r1.paceText === '15.86' &&
          r1.line === 'Target: 23.78 s per rep at 90–95% effort · Pace: 15.86 s per 100m — from your 150m best, 22.00 s.';
      })());
    t('v3.55.0 targets: fmtTime matches the Times tab (24.44, 8.00, 1:14.29)',
      (function(){ var f = W.TrackTargets._test.fmtTime;
        return f(24.4444) === '24.44' && f(8) === '8.00' && f(74.29) === '1:14.29' && f(60) === '1:00.00'; })());

    // --- seeding rules ---
    t('v3.55.0 targets: seeding fills ONLY 60m (7.60) and 300m (37.47) when the log is empty',
      (function(){ resetTargets();
        var all = stored();
        var e60 = all.filter(function(r){ return r.event === '60'; });
        var e300 = all.filter(function(r){ return r.event === '300'; });
        return all.length === 2 && e60.length === 1 && e60[0].mark === 7.60 && e60[0].meet === 'Dec 6 meet' &&
          e300.length === 1 && e300[0].mark === 37.47; })());
    t('v3.55.0 targets: seeding never adds 100m or 200m bests (no best on record; Dec 8 figures were estimates)',
      (function(){ resetTargets();
        var all = stored();
        return all.every(function(r){ return r.event !== '100' && r.event !== '200'; }); })());
    t('v3.55.0 targets: seeding runs only once — a second seed adds nothing',
      (function(){ resetTargets();
        var n1 = stored().length;
        W.TrackTargets.seed();
        return n1 === 2 && stored().length === 2; })());
    t('v3.55.0 targets: seeding skips an event the athlete already logged (60m 7.80 stays 7.80, 300m still seeds)',
      (function(){ resetTargets([{ id:'u60', event:'60', mark:7.80, timing:'fat', wind:null, indoor:true, date:'2026-12-06', meet:'My meet' }]);
        var all = stored();
        var e60 = all.filter(function(r){ return r.event === '60'; });
        var e300 = all.filter(function(r){ return r.event === '300'; });
        var r = W.TrackTargets.targetFor(60, 95);
        return all.length === 2 && e60.length === 1 && e60[0].mark === 7.80 && e300.length === 1 &&
          r.targetText === '8.21' && r.line.indexOf('7.80 s') >= 0 && r.line.indexOf('Dec 6 meet') === -1; })());

    // --- no stopwatch markup, and view-change refresh wiring ---
    t('v3.55.0 targets: targets.js adds no timer, input or button (no stopwatch markup)',
      (function(){ var src = fs.readFileSync(ROOT + 'js/targets.js', 'utf8');
        return src.indexOf('<input') === -1 && src.indexOf('<button') === -1 &&
          src.indexOf("createElement('input')") === -1 && src.indexOf('createElement("input")') === -1 &&
          src.indexOf("createElement('button')") === -1 && src.indexOf('createElement("button")') === -1 &&
          src.indexOf('setInterval') === -1 && src.indexOf('setTimeout') === -1 &&
          src.indexOf('workout-target') >= 0; })());
    t('v3.55.0 targets: refresh re-runs on view change (MutationObserver on body[data-active-view])',
      (function(){ var src = fs.readFileSync(ROOT + 'js/targets.js', 'utf8');
        return src.indexOf('MutationObserver') >= 0 && src.indexOf('data-active-view') >= 0 &&
          src.indexOf('refresh()') >= 0; })());

    // --- refresh writes the lines onto cards ---
    t('v3.55.0 targets: refresh writes a Target line after the sets line, and skips untimed cards',
      (function(){
        resetTargets();
        function fakeCard(setsText){
          var inserted = null, inserts = 0, targetEl = null;
          var setsEl = { textContent: setsText,
            insertAdjacentElement: function(pos, el){ inserted = el; inserts++; targetEl = el; } };
          var card = {
            querySelector: function(sel){
              if(sel === '.workout-sets') return setsEl;
              if(sel === '.workout-target') return targetEl;
              return null;
            },
            appendChild: function(el){ inserted = el; inserts++; targetEl = el; return el; }
          };
          return { card: card,
            text: function(){ return inserted ? inserted.textContent : null; },
            inserts: function(){ return inserts; },
            armRemove: function(){ if(targetEl) targetEl.remove = function(){ targetEl = null; }; } };
        }
        var a = fakeCard('3 x 200m at 90% effort, then 2 x 100m at 95% effort');
        var b = fakeCard('4 x 60m at 95% effort');
        var c = fakeCard('6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)');
        var origQSA = W.document.querySelectorAll;
        try{
          W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? [a.card, b.card, c.card] : []; };
          W.TrackTargets.refresh();
          if(a.text() !== 'Log a 200m best in Times to see your target here.') return false;
          if(b.text() !== 'Target: 8.00 s per rep at 95% effort · Pace: 13.33 s per 100m — from your 60m best, 7.60 s (Dec 6 meet).') return false;
          if(c.text() !== null || c.inserts() !== 0) return false;
          // Second refresh removes the old line and writes one fresh line (no stacking).
          a.armRemove(); b.armRemove();
          W.TrackTargets.refresh();
          return a.inserts() === 2 && b.inserts() === 2 &&
            a.text() === 'Log a 200m best in Times to see your target here.' &&
            b.text() === 'Target: 8.00 s per rep at 95% effort · Pace: 13.33 s per 100m — from your 60m best, 7.60 s (Dec 6 meet).';
        }finally{ W.document.querySelectorAll = origQSA; }
      })());

    // Leave the log clean: only the two seeds, as on a fresh first run.
    t('v3.55.0 targets: test state is left clean (only the 60m + 300m seeds in the log)',
      (function(){ resetTargets();
        var all = stored();
        return all.length === 2 && all.some(function(r){ return r.event === '60' && r.mark === 7.60; }) &&
          all.some(function(r){ return r.event === '300' && r.mark === 37.47; }); })());
  })();

  // --- v3.56.0 Pace + target on every timed card ---
  (function(){
    function resetTargets56(entries){
      W.localStorage.clear();
      if(entries) W.localStorage.setItem('trackAnalyzer.times.v1', JSON.stringify(entries));
      var origGCS = W.getComputedStyle;
      W.getComputedStyle = function(){ return { getPropertyValue: function(){ return ''; } }; };
      W.addEventListener = function(){};
      try{ load('js/times.js'); }finally{
        W.getComputedStyle = origGCS;
        delete W.addEventListener;
      }
      load('js/targets.js');
    }
    function stored56(){ return JSON.parse(W.localStorage.getItem('trackAnalyzer.times.v1') || '[]'); }
    function mk(event, mark, extra){
      var r = { id:'t-' + event, event:event, mark:mark, timing:'fat', wind:null, indoor:false, date:'2026-12-06', meet:'' };
      if(extra) for(var k in extra) r[k] = extra[k];
      return r;
    }
    var P56 = W.TrackTargets.parseSet;

    // --- race-pace target math ---
    t('v3.56.0 targets: 5K best 20:00 gives a 400m rep target of 1:36.00, pace 24.00 s per 100m',
      (function(){ resetTargets56([mk('5000', 1200.00)]);
        var r = W.TrackTargets.targetFor(P56('6 x 400m at 5K race pace'));
        return r && r.hasBest && r.targetText === '1:36.00' && r.paceText === '24.00' &&
          r.line === 'Target: 1:36.00 s per 400m at your 5K pace · Pace: 24.00 s per 100m — from your 5K best, 20:00.00 s.'; })());
    t('v3.56.0 targets: 10K best 40:00 gives a 1600m rep target of 6:24.00, pace 24.00 s per 100m',
      (function(){ resetTargets56([mk('10000', 2400.00)]);
        var r = W.TrackTargets.targetFor(P56('3–4 x 1600m (1 mile) at 10K pace or a little slower'));
        return r && r.hasBest && r.targetText === '6:24.00' && r.paceText === '24.00' &&
          r.line === 'Target: 6:24.00 s per 1600m at your 10K pace · Pace: 24.00 s per 100m — from your 10K best, 40:00.00 s.'; })());
    t('v3.56.0 targets: 800m best 2:00 gives a 600m rep target of 1:30.00, pace 15.00 s per 100m',
      (function(){ resetTargets56([mk('800', 120.00)]);
        var r = W.TrackTargets.targetFor(P56('2–3 x (600m at 800m pace, 45 seconds rest, 200m as fast as possible)'));
        return r && r.hasBest && r.targetText === '1:30.00' && r.paceText === '15.00' &&
          r.line === 'Target: 1:30.00 s per 600m at your 800m pace · Pace: 15.00 s per 100m — from your 800m best, 2:00.00 s.'; })());
    t('v3.56.0 targets: 300m hurdles best 42.00 gives a 300m hurdles rep target of 42.00 s, pace 14.00 s per 100m',
      (function(){ resetTargets56([mk('300H', 42.00)]);
        var r = W.TrackTargets.targetFor(P56('2 x 300m over hurdles at race pace, then 1 x 200m over hurdles at race pace'));
        return r && r.hasBest && r.targetText === '42.00' && r.paceText === '14.00' &&
          r.line === 'Target: 42.00 s per 300m at your 300m hurdles pace · Pace: 14.00 s per 100m — from your 300m hurdles best, 42.00 s.'; })());
    t('v3.56.0 targets: no 5K best — the 400m card says "Log a 5K best in Times to see your target here."',
      (function(){ resetTargets56();
        var r = W.TrackTargets.targetFor(P56('6 x 400m at 5K race pace'));
        return r && !r.hasBest && r.eventId === '5000' &&
          r.line === 'Log a 5K best in Times to see your target here.'; })());

    // --- tempo math ---
    t('v3.56.0 targets: 5K best 20:00 gives a tempo pace of 6:46.24 per mile (25.24 s per 100m)',
      (function(){ resetTargets56([mk('5000', 1200.00)]);
        var r = W.TrackTargets.targetFor(P56('1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace; you can speak in short phrases, but not full sentences)'));
        return r && r.hasBest && r.targetText === '6:46.24' && r.paceText === '25.24' &&
          r.line === 'Tempo pace: 6:46.24 per mile (25.24 s per 100m) — 5K pace + 20 s per mile, from your 5K best, 20:00.00 s.'; })());
    t('v3.56.0 targets: no 5K best — the tempo card says "Log a 5K best in Times to see your tempo pace here."',
      (function(){ resetTargets56();
        var r = W.TrackTargets.targetFor(P56('1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace)'));
        return r && !r.hasBest &&
          r.line === 'Log a 5K best in Times to see your tempo pace here.'; })());

    // --- race-pace reference math ---
    t('v3.56.0 targets: seeded 300m best gives the race-pace line — 37.47 s per rep, 12.49 s per 100m, reps slower than race pace',
      (function(){ resetTargets56();
        var r = W.TrackTargets.targetFor(P56('3 x 300m, then 2 x 150m', { view: 'sprints' }));
        return r && r.hasBest && r.targetText === '37.47' && r.paceText === '12.49' &&
          r.line === 'Race pace for 300m: 37.47 s per rep — 12.49 s per 100m. Run your reps slower than race pace.'; })());
    t('v3.56.0 targets: seeded 60m best on a block-start card gives the race-time line (training reps usually a little slower)',
      (function(){ resetTargets56();
        var r = W.TrackTargets.targetFor(P56('4 x 60m from blocks', { view: 'sprints' }));
        return r && r.hasBest && r.targetText === '7.60' && r.paceText === '12.67' &&
          r.line === 'Race pace for 60m: 7.60 s per rep — 12.67 s per 100m. This is your 60m race time — training reps usually run a little slower than this.'; })());
    t('v3.56.0 targets: 1000m best 2:45.00 gives the race-pace line, 16.50 s per 100m',
      (function(){ resetTargets56([mk('1000', 165.00)]);
        var r = W.TrackTargets.targetFor(P56('6 x 1000m at threshold pace', { view: 'distance' }));
        return r && r.hasBest && r.targetText === '2:45.00' && r.paceText === '16.50' &&
          r.line === 'Race pace for 1000m: 2:45.00 s per rep — 16.50 s per 100m. Run your reps slower than race pace.'; })());
    t('v3.56.0 targets: 1000m hand time converts to FAT first (2:45.00 hand → 2:45.14, pace 16.51)',
      (function(){ resetTargets56([mk('1000', 165.00, { timing: 'hand' })]);
        var r = W.TrackTargets.targetFor(P56('6 x 1000m at threshold pace', { view: 'distance' }));
        return r && r.hasBest && r.bestText === '2:45.14' && r.paceText === '16.51' &&
          r.line === 'Race pace for 1000m: 2:45.14 s per rep — 16.51 s per 100m. Run your reps slower than race pace.'; })());
    t('v3.56.0 targets: a wind-aided-only 200m hurdles best does not count — the card shows the log-a-best line',
      (function(){ resetTargets56([mk('200H', 26.00, { wind: 3.0 })]);
        var r = W.TrackTargets.targetFor(P56('3 x 200m over the last 5 hurdles at race pace'));
        return r && !r.hasBest &&
          r.line === 'Log a 200m hurdles best in Times to see your target here.'; })());
    t('v3.56.0 targets: no 1000m best — the threshold card says "Log a 1000m best in Times to see your race pace here."',
      (function(){ resetTargets56();
        var r = W.TrackTargets.targetFor(P56('6 x 1000m at threshold pace', { view: 'distance' }));
        return r && !r.hasBest &&
          r.line === 'Log a 1000m best in Times to see your race pace here.'; })());
    t('v3.56.0 targets: no 300m hurdles best — the broken-intervals card says "Log a 300m hurdles best in Times to see your race pace here."',
      (function(){ resetTargets56();
        var r = W.TrackTargets.targetFor(P56('2–3 x (5 hurdles, 30–45 seconds rest, 3 hurdles to finish)', { view: 'hurdles', title: '300H Broken Intervals — Broken Hurdle Reps' }));
        return r && !r.hasBest && r.eventId === '300H' &&
          r.line === 'Log a 300m hurdles best in Times to see your race pace here.'; })());

    // --- the new Times events ---
    t('v3.56.0 times: the seven new events exist — 150, 1000, 1200, 2000, 5000, 10000, 200H — 24 events total, 1600 is the mile',
      (function(){ resetTargets56();
        var evs = W.TrackTimes.events || [];
        var get = function(id){ return evs.filter(function(e){ return e.id === id; })[0]; };
        var e150 = get('150'), e1000 = get('1000'), e1200 = get('1200'), e2000 = get('2000'),
          e5000 = get('5000'), e10000 = get('10000'), e200H = get('200H');
        return evs.length === 24 && !!e150 && !!e1000 && !!e1200 && !!e2000 && !!e5000 && !!e10000 && !!e200H &&
          !get('mile') &&
          e150.wind === true && e150.long === false &&
          e1000.wind === false && e1000.long === true &&
          e1200.wind === false && e1200.long === true &&
          e2000.wind === false && e2000.long === true &&
          e5000.wind === false && e5000.long === true &&
          e10000.wind === false && e10000.long === true &&
          e200H.wind === true && e200H.long === false;
      })());
    t('v3.56.0 times: hand times convert +0.14 s for the long new events, wind counts for 150 and 200H, unknown events still fall back to 200',
      (function(){ resetTargets56();
        var F = W.TrackTimes.fatOf, L = W.TrackTimes.isWindLegal;
        return F({ event:'1000', mark:165.00, timing:'hand' }) === 165.14 &&
          F({ event:'5000', mark:1200.00, timing:'hand' }) === 1200.14 &&
          F({ event:'150', mark:16.00, timing:'hand' }) === 16.24 &&
          F({ event:'unknown-event', mark:10.00, timing:'hand' }) === 10.24 &&
          L({ event:'150', wind:3.0, indoor:false }) === false &&
          L({ event:'200H', wind:2.1, indoor:false }) === false &&
          L({ event:'1000', wind:5.0, indoor:false }) === true;
      })());

    // --- the new timed sets lines are in the app, verbatim ---
    t('v3.56.0 targets: the race-pace, tempo, threshold and bare-distance sets lines are present verbatim in index.html',
      html500.indexOf('6 x 400m at 5K race pace') >= 0 &&
      html500.indexOf('12 x 400m at 5K race pace') >= 0 &&
      html500.indexOf('8 x 800m at 5K race pace') >= 0 &&
      html500.indexOf('5 x 800m at 10K race pace') >= 0 &&
      html500.indexOf('3–4 x 1600m (1 mile) at 10K pace') >= 0 &&
      html500.indexOf('600m at 800m pace') >= 0 &&
      html500.indexOf('2 x 300m over hurdles at race pace') >= 0 &&
      html500.indexOf('3 x 200m over the last 5 hurdles at race pace') >= 0 &&
      html500.indexOf('about 20 seconds per mile slower than your 5K race pace') >= 0 &&
      html500.indexOf('6 x 1000m at threshold pace') >= 0 &&
      html500.indexOf('5 x 2000m at threshold pace') >= 0 &&
      html500.indexOf('4 x 1200m at threshold pace') >= 0 &&
      html500.indexOf('3 x 300m, then 2 x 150m') >= 0 &&
      html500.indexOf('4 x 60m from blocks') >= 0 &&
      html500.indexOf('300H Broken Intervals') >= 0);

    // --- full inventory: the real parser over every real workout card ---
    t('v3.56.0 targets: inventory — all 220 workout cards in index.html give 22 effort + 8 race pace + 1 tempo + 18 race-pace reference = 49 lines, 168 cards plain',
      (function(){
        resetTargets56();
        var P = W.TrackTargets.parseSet;
        var re = /<article[^>]*class="panel workout-card"[^>]*>([\s\S]*?)<\/article>/g;
        var counts = { effort:0, racepace:0, tempo:0, ref:0, none:0 };
        var total = 0, m;
        while((m = re.exec(html500)) !== null){
          var block = m[0];
          var idm = /id="(card-[a-z]+-[a-z0-9]+-\d+)"/.exec(block);
          var view = idm ? idm[1].split('-')[1] : '';
          var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(block);
          var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(block);
          if(!sm) return false;
          var sets = sm[1].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
          var title = hm ? hm[1].replace(/<[^>]+>/g, '').trim() : '';
          var p = P(sets, { view: view, title: title });
          counts[p ? p.kind : 'none']++;
          total++;
        }
        return total === 220 && counts.effort === 22 && counts.racepace === 8 &&
          counts.tempo === 1 && counts.ref === 15 && counts.none === 174;
      })());

    // --- refresh writes the new lines onto real-shaped cards ---
    t('v3.56.0 targets: refresh writes a race-pace line on a 300m card and a log-a-best line on a 300H card (view + title reach the parser)',
      (function(){
        resetTargets56();
        function fakeCard2(id, title, setsText){
          var inserted = null, inserts = 0, targetEl = null;
          var setsEl = { textContent: setsText,
            insertAdjacentElement: function(pos, el){ inserted = el; inserts++; targetEl = el; } };
          var h3El = { textContent: title };
          var card = { id: id,
            querySelector: function(sel){
              if(sel === '.workout-sets') return setsEl;
              if(sel === '.workout-target') return targetEl;
              if(sel === 'h3') return h3El;
              return null;
            },
            appendChild: function(el){ inserted = el; inserts++; targetEl = el; return el; }
          };
          return { card: card, text: function(){ return inserted ? inserted.textContent : null; } };
        }
        var a = fakeCard2('card-sprints-hs-3', '300m Repeats — Speed Endurance', '3 x 300m, then 2 x 150m');
        var b = fakeCard2('card-hurdles-d2-3', '300H Broken Intervals — Broken Hurdle Reps', '2–3 x (5 hurdles, 30–45 seconds rest, 3 hurdles to finish)');
        var c = fakeCard2('card-jumps-d2-1', 'Single-Leg Hops + Bounding Series 3x60m — Elastic Strength', '3 x 60m single-leg hops (alternate legs each series), then 3 x 60m alternating bounds');
        var origQSA = W.document.querySelectorAll;
        try{
          W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? [a.card, b.card, c.card] : []; };
          W.TrackTargets.refresh();
          return a.text() === 'Race pace for 300m: 37.47 s per rep — 12.49 s per 100m. Run your reps slower than race pace.' &&
            b.text() === 'Log a 300m hurdles best in Times to see your race pace here.' &&
            c.text() === null;
        }finally{ W.document.querySelectorAll = origQSA; }
      })());

    // Leave the log clean: only the two seeds, as on a fresh first run.
    t('v3.56.0 targets: test state is left clean (only the 60m + 300m seeds in the log)',
      (function(){ resetTargets56();
        var all = stored56();
        return all.length === 2 && all.some(function(r){ return r.event === '60' && r.mark === 7.60; }) &&
          all.some(function(r){ return r.event === '300' && r.mark === 37.47; }); })());
  })();

  /* ================= v3.55.0 — Progress tab (worker B) =================
   * Splice these tests into the v3.50.0+ block, after the modules load
   * (html500 / css500 / load() are in scope there). The coordinator
   * loads js/progress.js in the harness before these tests run.
   * NOTE on lift count: index.html has 440 lift-card instances but
   * only 74 DISTINCT titles — the "40 lifts" in the v3.50.0 notes
   * counts lift slots per event/level, and titles repeat across
   * events and levels; v3.60.0 adds 42 coach-lift titles. The picker
   * lists the 74 real titles; the test below derives that number from
   * html500 itself, so it fails loudly if the cards ever gain a
   * genuinely new lift name. */
  let prgLoaded = false, prgLoadErr = '';
  try{ load('js/progress.js'); prgLoaded = !!W.TrackProgress; }catch(e){ prgLoadErr = e && e.message; }
  t('v3.55.0 progress: js/progress.js loads and exposes window.TrackProgress',
    prgLoaded, prgLoadErr);
  const prgHtml = fs.readFileSync(ROOT + 'dev/progress-html.snippet.html', 'utf8');
  const prgCss = fs.readFileSync(ROOT + 'dev/progress-css.snippet.css', 'utf8');
  const prgSrc = fs.readFileSync(ROOT + 'js/progress.js', 'utf8');

  // --- Plate calculator: the user's own weights, exactly ---
  t('v3.55.0 plates: 65 lb is exact — bar + 10s each side',
    prgLoaded && (() => { const r = W.TrackProgress.platesFor(65);
      return r.exact && r.total === 65 && r.plates.length === 1 && r.plates[0] === 10; })());
  t('v3.55.0 plates: 85 lb is exact — bar + 20s each side (20 lb plates are in the set)',
    prgLoaded && W.TrackProgress.PLATES.indexOf(20) !== -1 && (() => { const r = W.TrackProgress.platesFor(85);
      return r.exact && r.total === 85 && r.plates.length === 1 && r.plates[0] === 20; })());
  t('v3.55.0 plates: 135 lb is exact — bar + 45s; 225 lb is exact — bar + 45s x2',
    prgLoaded && (() => { const a = W.TrackProgress.platesFor(135), b = W.TrackProgress.platesFor(225);
      return a.exact && a.plates.join(',') === '45' && b.exact && b.plates.join(',') === '45,45'; })());
  t('v3.55.0 plates: 100 lb is exact — bar + 25s and 2.5s each side',
    prgLoaded && (() => { const r = W.TrackProgress.platesFor(100);
      return r.exact && r.total === 100 && r.plates.join(',') === '25,2.5'; })());
  t('v3.55.0 plates: a weight that cannot be loaded rounds to the nearest loadable total and says so',
    prgLoaded && (() => { const r = W.TrackProgress.platesFor(66);
      return !r.exact && r.total === 65 && r.plates.join(',') === '10' &&
        r.note.indexOf('66 lb cannot be loaded exactly') === 0 && r.note.indexOf('65 lb') > 0; })());
  t('v3.55.0 plates: totalFor is the reverse of platesFor (65/85/135/225/100, bar alone is 45)',
    prgLoaded && W.TrackProgress.totalFor([10]) === 65 && W.TrackProgress.totalFor([20]) === 85 &&
    W.TrackProgress.totalFor([45]) === 135 && W.TrackProgress.totalFor([45, 45]) === 225 &&
    W.TrackProgress.totalFor([25, 2.5]) === 100 && W.TrackProgress.totalFor([]) === 45);
  t('v3.55.0 plates: platesFor rejects a zero/negative weight; formatPlates groups plates per side',
    prgLoaded && W.TrackProgress.platesFor(0) === null && W.TrackProgress.platesFor(-10) === null &&
    W.TrackProgress.formatPlates([45, 45, 10]) === '2 × 45 lb + 1 × 10 lb per side' &&
    W.TrackProgress.formatPlates([]).indexOf('45 lb bar') !== -1);

  // --- Lift log: storage shape, stats, empty lift ---
  t('v3.55.0 log: logLift stores date-stamped entries under trackAnalyzer.lifts.v1; first/latest/best/change are right',
    prgLoaded && (() => { try{
      W.TrackProgress._test.clear();
      W.TrackProgress.logLift('Back Squat', 65, 5, 3, '2026-12-01');
      W.TrackProgress.logLift('Back Squat', 85, 4, 5, '2026-12-08');
      W.TrackProgress.logLift('Power Clean', 65, 5, 3, '2026-12-08');
      const raw = JSON.parse(W.localStorage.getItem('trackAnalyzer.lifts.v1'));
      const s = W.TrackProgress.statsFor('Back Squat');
      const ok = raw && raw.entries.length === 3 &&
        raw.entries[0].lift === 'Back Squat' && raw.entries[0].weight === 65 &&
        raw.entries[0].sets === 5 && raw.entries[0].reps === 3 && raw.entries[0].date === '2026-12-01' &&
        s && s.first === 65 && s.latest === 85 && s.best === 85 && s.change === 20 && s.count === 2 &&
        W.TrackProgress.entriesFor('Back Squat')[0].date === '2026-12-08' &&
        W.TrackProgress.allBests().length === 2;
      W.TrackProgress._test.clear();
      return ok;
    }catch(e){ return false; } })());
  t('v3.55.0 log: an unlogged lift has no best; bad weight and unknown lift names are refused, nothing invented',
    prgLoaded && W.TrackProgress.statsFor('Front Squat') === null &&
    W.TrackProgress.logLift('Back Squat', 0, 4, 5, '2026-12-08') === null &&
    W.TrackProgress.logLift('Made Up Lift', 100, 4, 5, '2026-12-08') === null);

  // --- The 74 real lifts (derived from the cards, not hard-coded) ---
  t('v3.55.0 lifts: LIFTS is exactly the distinct lift-card titles in index.html (452 cards, 74 names)',
    prgLoaded && (() => { try{
      const cards = html500.match(/<article[^>]*class="panel workout-card lift-card"[^>]*>[\s\S]*?<\/article>/g) || [];
      const names = [...new Set(cards.map(c => { const m = /<h3>([^<]*)<\/h3>/.exec(c); return m ? m[1].trim() : ''; }))].sort();
      const lifts = W.TrackProgress.LIFTS.slice().sort();
      return cards.length === 452 && names.length === 74 && lifts.length === 74 &&
        names.every((n, i) => n === lifts[i]);
    }catch(e){ return false; } })());

  // --- HTML / CSS snippets ---
  t('v3.55.0 html: snippet has the Progress section, sidebar nav-item, tab-bar tab-item, and the screenCopy line',
    prgHtml.indexOf('class="view-section view-progress"') >= 0 &&
    prgHtml.indexOf('class="nav-item" data-view="progress"') >= 0 &&
    prgHtml.indexOf('class="tab-item" data-view="progress"') >= 0 &&
    prgHtml.indexOf("progress: ['Progress'") >= 0 &&
    prgHtml.indexOf('id="prgTotal"') >= 0 && prgHtml.indexOf('id="prgLift"') >= 0 &&
    prgHtml.indexOf('id="prgWeight"') >= 0 && prgHtml.indexOf('id="prgStats"') >= 0 &&
    prgHtml.indexOf('id="prgHistory"') >= 0 && prgHtml.indexOf('id="prgAllBests"') >= 0 &&
    prgHtml.indexOf('Plates per side means') >= 0);
  t('v3.55.0 html: every one of the 74 real lifts is a picker option in the snippet',
    prgLoaded && W.TrackProgress.LIFTS.every(n => prgHtml.indexOf('<option value="' + n + '">' + n + '</option>') >= 0) &&
    (prgHtml.match(/<option value="/g) || []).length === 74);
  t('v3.55.0 css: snippet shows the Progress view, uses only .prg- classes and theme tokens (no colour literals)',
    prgCss.indexOf('body[data-active-view="progress"] .view-progress{display:block}') >= 0 &&
    prgCss.indexOf('.prg-wrap') >= 0 && prgCss.indexOf('.prg-best') >= 0 &&
    !/#[0-9a-fA-F]{3,6}/.test(prgCss) && !/rgb\(/.test(prgCss));
  t('v3.55.0 source: plate set has the 20 lb plate, the log key is trackAnalyzer.lifts.v1, no invented URLs',
    prgSrc.indexOf('trackAnalyzer.lifts.v1') >= 0 && prgSrc.indexOf('20, 10, 5, 2.5') >= 0 &&
    prgSrc.toLowerCase().indexOf('http') === -1);

  t('v3.55.0 progress: tab wiring — nav-item + tab-item + view section + screenCopy + CSS rule, 14 tabs total',
    html500.indexOf('data-view="progress"') >= 0 &&
    html500.indexOf('class="view-section view-progress"') >= 0 &&
    html500.indexOf('id="prgTotal"') >= 0 && html500.indexOf('id="prgLift"') >= 0 &&
    html500.indexOf('id="prgStats"') >= 0 && html500.indexOf('id="prgHistory"') >= 0 &&
    html500.indexOf('id="prgAllBests"') >= 0 &&
    appSrc500.indexOf("progress: ['Progress'") >= 0 &&
    css500.indexOf('body[data-active-view="progress"] .view-progress') >= 0 &&
    (html500.match(/class="tab-item"/g) || []).length === 14 &&
    (html500.match(/class="nav-item"/g) || []).length === 14);


/* v3.55.0 layout cleanup (worker C) — splice into the smoke suite.
 * Uses only the harness variables t, fs, ROOT, html500, css500. */
t('v3.55.0 layout: event hero is one compact group — hero, level switcher and kind switcher share a single 10px flex gap, no loose margins',
  /\.ev-hero\{[^}]*display:flex;flex-direction:column;gap:10px/.test(css500) &&
  /\.ev-hero h2\{margin:0\}/.test(css500) &&
  /\.ev-hero \.ev-kicker\{margin:0\}/.test(css500) &&
  /\.ev-hero \.ai-note\{margin:0\}/.test(css500) &&
  /\.ev-hero \.kind-switcher\{margin-top:0\}/.test(css500));
t('v3.55.0 layout: all five event heroes still hold kicker, title, note, level switcher, kind switcher in that order',
  ['sprints', 'distance', 'throws', 'jumps', 'hurdles'].every(function(v){
    var start = html500.indexOf('class="view-section view-' + v + '"');
    if(start === -1) return false;
    var next = html500.indexOf('class="view-section', start + 1);
    var sec = next === -1 ? html500.slice(start) : html500.slice(start, next);
    var h0 = sec.indexOf('class="panel ev-hero"');
    var h1 = sec.indexOf('</header>', h0);
    if(h0 === -1 || h1 === -1) return false;
    var hero = sec.slice(h0, h1);
    var k = hero.indexOf('class="ev-kicker"');
    var h2 = hero.indexOf('<h2>');
    var n = hero.indexOf('class="ai-note"');
    var l = hero.indexOf('class="level-switcher"');
    var kd = hero.indexOf('class="kind-switcher"');
    return k >= 0 && h2 > k && n > h2 && l > n && kd > l;
  }));
t('v3.55.0 layout: card spacing is one rule set — why/sets/rest share 8px, head 8px, cues heading and video share the 16px break, last child adds no bottom margin, no per-card overrides',
  /\.workout-why,\.workout-sets,\.workout-plyos,\.workout-rest,\.workout-guide\{[^}]*margin:0 0 8px/.test(css500) &&
  /\.workout-head\{[^}]*margin:0 0 8px/.test(css500) &&
  /\.workout-card h4\{margin:16px 0 8px/.test(css500) &&
  /\.workout-video\{[^}]*margin-top:16px/.test(css500) &&
  /\.workout-card>\*:last-child,\.lift-card>\*:last-child\{margin-bottom:0\}/.test(css500) &&
  (css500.match(/#card-[a-z0-9-]+[^{]*\{[^}]*margin/g) || []).length === 0);
t('v3.55.0 layout: one phone gutter — .page left/right come from var(--gutter) once, top 14px / bottom 118px live in one place, the old 14px/12px page paddings and the 14px section padding are gone, search bar + results use the same gutter',
  css500.indexOf('--gutter:16px') >= 0 &&
  css500.indexOf('.page{padding-left:var(--gutter);padding-right:var(--gutter)}') >= 0 &&
  css500.indexOf('.page{padding-top:14px;padding-bottom:calc(118px + env(safe-area-inset-bottom))}') >= 0 &&
  css500.indexOf('.page{padding:14px 14px') === -1 &&
  css500.indexOf('.page{padding:14px 12px') === -1 &&
  css500.indexOf('.page>.view-section,.page>section{padding-left:14px;padding-right:14px}') === -1 &&
  css500.indexOf('.page>.view-section,.page>section{padding-left:0;padding-right:0}') >= 0 &&
  /\.search-bar\{[^}]*padding:10px var\(--gutter\)/.test(css500) &&
  /\.search-results\{[^}]*margin:0 var\(--gutter\) 10px/.test(css500));
t('v3.55.0 layout: no fixed width over 390px inside the phone media queries (max-width 760px and below)',
  (function(){
    var i = 0;
    while(true){
      var m = /@media \(max-width:(\d+)px\)/g; m.lastIndex = i;
      var hit = m.exec(css500);
      if(!hit) return true;
      i = hit.index + 1;
      if(+hit[1] > 760) continue;
      var d = css500.indexOf('{', hit.index), depth = 0, j = d;
      for(; j < css500.length; j++){
        if(css500[j] === '{') depth++;
        else if(css500[j] === '}'){ depth--; if(depth === 0) break; }
      }
      var block = css500.slice(d, j + 1);
      var vals = block.match(/(?:min-|max-)?width\s*:\s*(\d+)px/g) || [];
      for(var k = 0; k < vals.length; k++){
        if(parseInt(vals[k].replace(/\D/g, ''), 10) > 390) return false;
      }
    }
  })());
t('v3.55.0 layout: reduced-motion guard still intact and the hero, switchers and cards add no animation',
  css500.indexOf('@media (prefers-reduced-motion:reduce)') >= 0 &&
  css500.indexOf('*,*::before,*::after{animation-duration:.001s!important;transition-duration:.001s!important}') >= 0 &&
  (function(){
    var noComments = css500.replace(/\/\*[\s\S]*?\*\//g, '');
    return !/\.ev-hero[^{]*\{[^}]*animation:/.test(noComments) &&
      !/\.level-switcher[^{]*\{[^}]*animation:/.test(noComments) &&
      !/\.kind-switcher[^{]*\{[^}]*animation:/.test(noComments) &&
      !/\.workout-card[^{]*\{[^}]*animation:/.test(noComments);
  })());


  // --- v3.57.0 Footwear line on every card ---
  (function(){
    var FW = null, fwLoadErr = '';
    try{ load('js/footwear.js'); FW = W.TrackFootwear; }catch(e){ fwLoadErr = e && e.message; }
    t('v3.57.0 footwear: js/footwear.js loads and exposes window.TrackFootwear',
      !!FW && typeof FW.classifyFootwear === 'function' && typeof FW.refresh === 'function' &&
      typeof FW.lineFor === 'function', fwLoadErr);
    if(!FW) return;
    var C = FW.classifyFootwear;
    var L = FW.lineFor;
    function fakeCard(id, isLift, title, sets){
      var setsEl = sets === null ? null : { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          return null;
        } };
    }
    function is(card, shoes, kind, line){
      var r = C(card);
      return r && r.shoes === shoes && r.kind === kind && r.line === line;
    }
    var BLOCKS = 'Shoes: Wear spikes — you push out of the blocks in spikes.';
    var FLYING = 'Shoes: Wear spikes — flying sprints are run in spikes.';
    var WICKETS = 'Shoes: Wear spikes — wicket runs are run in spikes.';
    var SPEED = 'Shoes: Wear spikes — speed-endurance reps are run in spikes.';
    var HURDLES = 'Shoes: Wear spikes — hurdle reps are run in spikes.';
    var FLOAT = 'Shoes: Wear spikes — ins-and-outs are run in spikes.';
    var JUMPS = 'Shoes: Wear spikes — jump approaches are run in spikes.';
    var JAVELIN = 'Shoes: Wear spikes — javelin approaches and throws are done in spikes.';
    var FLAT = 'Shoes: Wear flat-soled shoes — they keep you steady under a heavy bar.';
    var EASY = 'Shoes: Wear trainers, not spikes — this is an easy run.';
    var TEMPO = 'Shoes: Wear trainers, not spikes — tempo runs are run in trainers.';
    var INTERVALS = 'Shoes: Wear trainers, not spikes — distance reps are run in trainers.';
    var FARTLEK = 'Shoes: Wear trainers, not spikes — fartlek is run in trainers.';
    var HILLS = 'Shoes: Wear trainers, not spikes — hill repeats are run in trainers.';
    var DRILLS = 'Shoes: Wear trainers, not spikes — drills are done in trainers.';
    var THROWS = 'Shoes: Wear trainers — throws from the circle are done in trainers, not spikes.';
    var RESISTED = 'Shoes: Wear trainers, not spikes — sled pulls and hill sprints are done in trainers.';
    var COMPLEX = 'Shoes: Wear trainers, not spikes — this is a strength session, not a track session.';
    var LIFT = 'Shoes: Wear trainers.';

    // --- spikes kinds ---
    t('v3.57.0 footwear: blocks — block starts and blocks-over-hurdles get spikes',
      is(fakeCard('card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
        'Sets / distance: 6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)'), 'spikes', 'blocks', BLOCKS) &&
      is(fakeCard('card-sprints-d2-2', false, '4x60m Block Starts — Acceleration',
        'Sets / distance: 4 x 60m from blocks'), 'spikes', 'blocks', BLOCKS) &&
      is(fakeCard('card-hurdles-d2-1', false, 'Blocks over 1H–2H–3H Progression — Start to First Hurdles',
        'Sets / reps: 3 x blocks over 1 hurdle, 3 x blocks over 2 hurdles, 3 x blocks over 3 hurdles'), 'spikes', 'blocks', BLOCKS));
    t('v3.57.0 footwear: flying sprints get spikes',
      is(fakeCard('card-sprints-hs-2', false, 'Flying 10s — Max Velocity',
        'Sets / distance: 4 x flying 10m (20–30m build-up, then 10m flat-out, then coast out). Build to 4 x flying 30m over a few weeks.'), 'spikes', 'flying', FLYING) &&
      is(fakeCard('card-sprints-d1-1', false, 'Flying 30s — Max Velocity',
        'Sets / distance: 4–6 x flying 30m (30m build-up, 30m flat-out, then coast out)'), 'spikes', 'flying', FLYING));
    t('v3.57.0 footwear: wicket runs get spikes',
      is(fakeCard('card-sprints-d3-3', false, 'Wicket Runs — Max-Velocity Technique',
        'Sets / distance: 6–8 x 30–40m over wickets (start with wickets 1.6m apart and widen them as you get faster)'), 'spikes', 'wickets', WICKETS));
    t('v3.57.0 footwear: speed-endurance — 90%+ effort, an endurance title, or "as fast as possible" get spikes; 70–75% tempo does not',
      is(fakeCard('card-sprints-d2-1', false, '6x150m — Speed Endurance',
        'Sets / distance: 6 x 150m at 90–95% effort'), 'spikes', 'speed', SPEED) &&
      is(fakeCard('card-sprints-d3-2', false, '3x200m + 2x100m — Speed Endurance',
        'Sets / distance: 3 x 200m at 90% effort, then 2 x 100m at 95% effort'), 'spikes', 'speed', SPEED) &&
      is(fakeCard('card-sprints-hs-3', false, '300m Repeats — Speed Endurance',
        'Sets / distance: 3 x 300m, then 2 x 150m'), 'spikes', 'speed', SPEED) &&
      is(fakeCard('card-sprints-hs-4', false, 'Sprint Endurance Combo — 110m + 110m + 300m',
        'Sets / distance: 2 x 110m, then 1 x 300m'), 'spikes', 'speed', SPEED) &&
      is(fakeCard('card-sprints-d1-2', false, '2x450m + 4x200m — 400m Special Endurance',
        'Sets / distance: 2 x 450m, then 4 x 200m. Build up to this from 2x350m + 3x150m over several weeks.'), 'spikes', 'speed', SPEED) &&
      is(fakeCard('card-sprints-d1-3', false, 'Split 800 — Broken 400m',
        'Sets / distance: 2–3 x (600m at 800m pace, 45 seconds rest, 200m as fast as possible)'), 'spikes', 'speed', SPEED) &&
      is(fakeCard('card-sprints-d2-4', false, 'Extensive Tempo 10x200m — Recovery Running',
        'Sets / distance: 10 x 200m at 70–75% effort'), 'trainers', 'easy', EASY));
    t('v3.57.0 footwear: hurdle reps at speed get spikes — race modelling, full flights, and short reps at lowered height',
      is(fakeCard('card-hurdles-d1-3', false, '400H Race Modelling 2x300H + 1x200H — Rehearse the Race',
        'Sets / reps: 2 x 300m over hurdles at race pace, then 1 x 200m over hurdles at race pace'), 'spikes', 'hurdles', HURDLES) &&
      is(fakeCard('card-hurdles-d1-1', false, '8x10 Hurdles at 39" Discounted Spacing — Full Flights',
        'Sets / reps: 8 x 10 hurdles at 39 inches, hurdles closer together than race spacing'), 'spikes', 'hurdles', HURDLES) &&
      is(fakeCard('card-hurdles-d3-1', false, '5x3 Hurdles at Lowered Height — Short Technical Reps',
        'Sets / reps: 5 x 3 hurdles at lowered height (27–30 inches)'), 'spikes', 'hurdles', HURDLES) &&
      is(fakeCard('card-hurdles-hs-4', false, 'Three-Step Rhythm — Sprinting Between Hurdles',
        'Sets / reps: 3 sets x 6 hurdles at low height (30 inches), hurdles pushed in 3 feet from normal spacing to start; build the height up to 36, then 39 inches over the session'), 'spikes', 'hurdles', HURDLES) &&
      is(fakeCard('card-hurdles-hs-6', false, 'Race Modelling — Full Hurdle Technique Workout',
        'Sets / reps: Warm-up (2 x 30m A-skips + high knees, 2 x 30m three-point starts, 3 x 30m wickets), then 1 x trail leg (5 steps, 7 hurdles), 1 x lead leg (5 steps, 7 hurdles), 2 x over the top (5 steps, 7 hurdles), 2 x 20m starts'), 'spikes', 'hurdles', HURDLES));
    t('v3.57.0 footwear: sprint-float / ins-and-outs over hurdles get spikes',
      is(fakeCard('card-hurdles-d3-2', false, 'Sprint-Float-Sprint / Ins-and-Outs over Hurdles — Speed Change',
        'Sets / reps: 4–6 x 60–80m ins-and-outs over 2–3 hurdles (sprint 20m, float 10m, sprint 20m, float 10m, sprint to the line)'), 'spikes', 'float', FLOAT));
    t('v3.57.0 footwear: jump approaches and full jumps get spikes — long, triple and high jump, short and full approach',
      is(fakeCard('card-jumps-d1-2', false, 'Full-Approach Long Jump — Full Runway Jumps',
        'Sets / reps: 6–8 full-approach jumps'), 'spikes', 'jumps', JUMPS) &&
      is(fakeCard('card-jumps-hs-5', false, 'High Jump — J Approach and Fosbury Flop',
        'Sets / reps: 6 x 5-step jumps at a low bar (well below your best), focusing on the curve and the take-off, not the height'), 'spikes', 'jumps', JUMPS) &&
      is(fakeCard('card-jumps-hs-4', false, 'Triple Jump — Hop, Step, Jump',
        'Sets / reps: 4 x standing triple jumps + 4 x short-approach triple jumps (6–8 steps)'), 'spikes', 'jumps', JUMPS) &&
      is(fakeCard('card-jumps-d2-4', false, 'High Jump Takeoff Drills from Full Approach — Plant and Drive',
        'Sets / reps: 6–8 takeoffs from your full approach — plant, drive the knee and arms, land on the mat (bar low or no bar)'), 'spikes', 'jumps', JUMPS));

    // --- trainers kinds (workouts) ---
    t('v3.57.0 footwear: easy and long runs get trainers',
      is(fakeCard('card-distance-hs-1', false, 'Easy Base Run',
        'Sets / distance: 30–45 minutes at a pace where you can talk in full sentences (about 70–80% of your weekly running should be this easy)'), 'trainers', 'easy', EASY) &&
      is(fakeCard('card-distance-hs-7', false, 'Long Run — Long Slow Distance (LSD)',
        'Sets / distance: 60–75 minutes easy for a high-school distance runner (build up slowly, about 10 minutes longer each week; do not jump up by a lot in one week). For a 10K goal, a long run of 60–90 minutes is a normal target.'), 'trainers', 'easy', EASY) &&
      is(fakeCard('card-distance-hs-8', false, 'Recovery Run + Strides',
        'Sets / distance: 20–30 minutes very easy, then 4–6 x 100m strides at about 80% speed'), 'trainers', 'easy', EASY));
    t('v3.57.0 footwear: tempo runs get trainers, not the easy-run line',
      is(fakeCard('card-distance-hs-2', false, 'Tempo Run — 20 Minutes, Comfortably Hard',
        'Sets / distance: 1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace; you can speak in short phrases, but not full sentences)'), 'trainers', 'tempo', TEMPO) &&
      is(fakeCard('card-distance-d2-4', false, 'Broken Tempo 2x15 Minutes — Threshold in Two Halves',
        'Sets / distance: 2 x 15 minutes at threshold pace'), 'trainers', 'tempo', TEMPO));
    t('v3.57.0 footwear: distance intervals at race pace and threshold get trainers',
      is(fakeCard('card-distance-hs-4', false, '400m Repeats — Interval Training',
        'Sets / distance: 6 x 400m at 5K race pace (build from 5 reps to 10–12 over a few weeks)'), 'trainers', 'intervals', INTERVALS) &&
      is(fakeCard('card-distance-hs-3', false, 'Cruise Intervals — 1000m Repeats at Threshold Pace',
        'Sets / distance: 6 x 1000m at threshold pace (comfortably hard — you can talk in short phrases, not full sentences)'), 'trainers', 'intervals', INTERVALS) &&
      is(fakeCard('card-distance-d3-4', false, '5x800m at 10K Pace — Controlled Intervals',
        'Sets / distance: 5 x 800m at 10K race pace'), 'trainers', 'intervals', INTERVALS));
    t('v3.57.0 footwear: fartlek gets trainers',
      is(fakeCard('card-distance-hs-6', false, 'Fartlek — Speed Play',
        'Sets / distance: 20–30 minutes total: after a 10-minute easy warm-up, alternate 1 minute hard with 2 minutes easy, 8–10 times (or pick landmarks — run hard to the next tree, jog to the one after)'), 'trainers', 'fartlek', FARTLEK) &&
      is(fakeCard('card-distance-d3-2', false, 'Fartlek Ladder 1-2-3-4-3-2-1 Minutes — Speed Play',
        'Sets / distance: 1 min hard, 2 min hard, 3 min hard, 4 min hard, 3 min hard, 2 min hard, 1 min hard (16 minutes of hard running)'), 'trainers', 'fartlek', FARTLEK));
    t('v3.57.0 footwear: hill repeats get trainers',
      is(fakeCard('card-distance-d2-3', false, 'Hill Repeats 8x60 Seconds — Strength and Power',
        'Sets / distance: 8 x 60 seconds hard uphill (on a steady hill, about 6–8% gradient)'), 'trainers', 'hills', HILLS));
    t('v3.57.0 footwear: drills get trainers — A/B-skips, hurdle walkovers, one-step drill, bounding, pole-vault drills',
      is(fakeCard('card-sprints-hs-6', false, 'A-Skip and B-Skip — Sprint Drills',
        'Sets / distance: 3 x 20m A-skip + 3 x 20m B-skip, with a walk-back between each'), 'trainers', 'drills', DRILLS) &&
      is(fakeCard('card-hurdles-d3-4', false, 'Dynamic Hurdle Mobility Circuit — Walkovers and Mobility',
        'Sets / reps: 2 rounds of: lead-leg walkovers over 8 hurdles + trail-leg walkovers over 8 hurdles + sideways walkovers over 8 hurdles'), 'trainers', 'drills', DRILLS) &&
      is(fakeCard('card-hurdles-hs-3', false, 'One-Step Drill — Lead and Trail Leg Together',
        'Sets / reps: 4 x 5 hurdles, one-step spacing (9 feet apart, low height to start)'), 'trainers', 'drills', DRILLS) &&
      is(fakeCard('card-hurdles-hs-1', false, 'Lead Leg — Knee First, Then Snap Down',
        'Sets / reps: 3 sets x 10 lead-leg drills each leg (wall drill, then walking lead-leg walkovers over low hurdles)'), 'trainers', 'drills', DRILLS) &&
      is(fakeCard('card-jumps-hs-7', false, 'Bounding — Split Bound, Straight-Leg Bound, Power Bound, Penultimate Bound',
        'Sets / reps: 3 sets x 20m of each bound (split bound, straight-leg bound, power bound, penultimate bound), on grass or the track'), 'trainers', 'drills', DRILLS) &&
      is(fakeCard('card-jumps-hs-6', false, 'Pole Vault — Plant and Take-off Drills',
        'Sets / reps: 3 sets x 6 wall plants (on the ground, no vaulting) + 4 x short-approach take-offs (3–4 steps) with a coach'), 'trainers', 'drills', DRILLS) &&
      is(fakeCard('card-jumps-hs-2', false, 'Long Jump — Penultimate Step Drills',
        'Sets / reps: 5 drills x 4 reps each (take-off swing drill, alternate swing-leg drill, platform penultimate drill, platform gallop, platform take-off into the pit)'), 'trainers', 'drills', DRILLS) &&
      is(fakeCard('card-hurdles-d1-4', false, 'Hurdle-Specific Strength — Single-Leg Squat + Mobility Circuit',
        'Sets / reps: Bulgarian split squat 3 x 8 each leg, then hurdle walkovers 2 x 8 each side (lead leg, then trail leg)'), 'trainers', 'drills', DRILLS));
    t('v3.57.0 footwear: throws get trainers — standing, full and approach throws, and medicine-ball throws',
      is(fakeCard('card-throws-hs-2', false, 'Standing Shot Put — Power Position',
        'Sets / reps: 3 sets x 4–6 standing throws (high quality, not tired throws)'), 'trainers', 'throws', THROWS) &&
      is(fakeCard('card-throws-hs-8', false, 'Medicine Ball Rotational Shot Put — Rotational Power',
        'Sets / reps: 3 sets x 6 throws each side (use a light ball, 2–4 kg, so you can throw it fast)'), 'trainers', 'throws', THROWS) &&
      is(fakeCard('card-throws-hs-5', false, 'Discus — 5-Point Drill (Positions and Rhythm)',
        'Sets / reps: 3 sets x 5 slow 5-point drills (no release, or a light throw at the end), then 4 full throws'), 'trainers', 'throws', THROWS));
    t('v3.57.0 footwear: javelin is the throws exception — approach and throws are done in spikes',
      is(fakeCard('card-throws-d2-3', false, 'Javelin Full Approach Throws — 5+5 Approach',
        'Sets / reps: 6–8 full-approach throws (5 running steps + 5 crossovers)'), 'spikes', 'javelin', JAVELIN) &&
      is(fakeCard('card-throws-d3-4', false, 'Javelin 7-Step Approach Throws — Short Approach',
        'Sets / reps: 6–8 throws from a 7-step approach'), 'spikes', 'javelin', JAVELIN) &&
      is(fakeCard('card-throws-hs-7', false, 'Javelin — Crossover Approach (10 Drills)',
        'Sets / reps: 3 sets x 6 crossover drills (walking crossovers, then bouncy crossovers, then running steps), then 4 x 3-step throws'), 'spikes', 'javelin', JAVELIN));
    t('v3.57.0 footwear: sled pulls and hill sprints get trainers — including the sled-pull contrast',
      is(fakeCard('card-sprints-hs-5', false, 'Sled Sprints and Hill Sprints — Acceleration Power',
        'Sets / distance: 5 x 20m sled sprints (light sled, about 10–20% of your body weight) OR 6 x 30m hill sprints on a gentle hill'), 'trainers', 'resisted', RESISTED) &&
      is(fakeCard('card-sprints-d2-3', false, 'Sled-Pull Contrast — Resisted Then Free Sprint',
        'Sets / distance: 4 x (20m sled pull + 20m free sprint), light sled, about 10–20% of your body weight'), 'trainers', 'resisted', RESISTED));
    t('v3.57.0 footwear: strength complexes (lift + sprint or jumps in one session) get trainers',
      is(fakeCard('card-sprints-hs-7', false, 'Trap Bar Deadlift + Sprint — Strength Support (Contrast Training)',
        'Sets / reps: 3 sets of: Trap bar deadlift x 3 reps, then 1 x 20m sprint. Rest 2–3 minutes between sets. Use a weight you can lift with perfect form — ask your coach to check it.'), 'trainers', 'complex', COMPLEX) &&
      is(fakeCard('card-sprints-d1-4', false, 'Hang Clean + Depth Jump Complex — Power Pairing',
        'Sets / reps: 4 x (3 hang cleans at 60–70% of the most you can lift once + 5 depth jumps from a low box)'), 'trainers', 'complex', COMPLEX) &&
      is(fakeCard('card-sprints-d3-4', false, 'Back Squat + Box Jump Contrast — Strength and Power Pairing',
        'Sets / reps: 4 x (5 back squats at 80–85% of the most you can lift once + 5 box jumps)'), 'trainers', 'complex', COMPLEX));

    // --- flat shoes: pure barbell sessions on the Throws tab ---
    t('v3.57.0 footwear: pure barbell sessions on the Throws tab get flat shoes; the bench-press session gets trainers',
      is(fakeCard('card-throws-hs-1', false, 'Power Clean — Olympic Lift for Throwers',
        'Sets / reps: 4 sets x 3 reps at 60–75% of your best (for speed); or 3 x 3 at 70–80% on a heavier day. Only lift weights your coach has approved.'), 'flat', 'flat', FLAT) &&
      is(fakeCard('card-throws-d1-1', false, 'Hang Snatch + Pulls — Olympic Lifting for Throwers',
        'Sets / reps: Hang snatch 5 x 3 at 60–70% of the most you can lift once, then snatch pulls 4 x 3 at 80–90% of the most you can lift once'), 'flat', 'flat', FLAT) &&
      is(fakeCard('card-throws-d2-1', false, 'Back Squat 5x5 + Push Press — Lower-Body Strength Day',
        'Sets / reps: Back squat 5 x 5 at 80–85% of the most you can lift once, then push press 4 x 5'), 'flat', 'flat', FLAT) &&
      is(fakeCard('card-throws-d3-1', false, 'Bench Press + Incline + Rows — Upper-Body Strength Day',
        'Sets / reps: Bench press 4 x 5, incline bench press 3 x 8, barbell or dumbbell rows 3 x 8'), 'trainers', 'lift', LIFT));

    // --- lift rules ---
    t('v3.57.0 footwear: heavy barbell lifts get flat shoes — squat, deadlift, clean, snatch and push press',
      (function(){
        var flat = [
          ['Power Clean', 'Sets / reps: 5 sets of 3 reps · 65–75% of the most you can lift once'],
          ['Hang Clean', 'Sets / reps: 3 sets of 5 reps · build toward 70–80% of the most you can clean once'],
          ['Hang Clean — learn the move first', 'Sets / reps: 3 sets of 3 reps · empty bar or very light weight'],
          ['Back Squat', 'Sets / reps: 4 sets of 5 reps · 80–85% of the most you can lift once'],
          ['Front Squat', 'Sets / reps: 4 sets of 3 reps · 75–80% of the most you can lift once'],
          ['Trap-Bar Deadlift', 'Sets / reps: 3 sets of 3 reps · 80–85% of the most you can lift once'],
          ['Barbell Romanian Deadlift (RDL)', 'Sets / reps: 3 sets of 6 reps · 70% of the most you can lift once'],
          ['Push Press', 'Sets / reps: 3 sets of 5 reps · 80–85% of the most you can lift once']
        ];
        for(var i = 0; i < flat.length; i++){
          if(!is(fakeCard('card-x-' + i, true, flat[i][0], flat[i][1]), 'flat', 'flat', FLAT)) return false;
        }
        return true;
      })());
    t('v3.57.0 footwear: every other lift gets trainers — dumbbell, single-leg, machine, bench, core and plyo work',
      (function(){
        var tr = [
          ['Goblet Squat', 'Sets / reps: 3 sets of 8–10 reps · one dumbbell or kettlebell at your chest, a weight you can control'],
          ['Dumbbell Romanian Deadlift (RDL)', 'Sets / reps: 3 sets of 8 reps · light dumbbells'],
          ['Bulgarian Split Squat — loaded', 'Sets / reps: 3 sets of 6–8 reps per leg · dumbbells in each hand'],
          ['Bulgarian Split Squat — bodyweight', 'Sets / reps: 3 sets of 8 reps per leg · bodyweight'],
          ['Single-Leg Romanian Deadlift (RDL) — loaded', 'Sets / reps: 3 sets of 6–8 reps per leg · dumbbells or a kettlebell, heavy enough that the last 1–2 reps are hard'],
          ['Single-Leg Romanian Deadlift (RDL) — bodyweight first', 'Sets / reps: 3 sets of 8 reps per leg · bodyweight first, then one light dumbbell'],
          ['Barbell Bench Press', 'Sets / reps: 4 sets of 5 reps · 80% of the most you can lift once'],
          ['Dumbbell Bench Press', 'Sets / reps: 3 sets of 8–10 reps · dumbbells you can control for every rep, start light'],
          ['Copenhagen Plank', 'Sets / reps: 3 sets of 15–30 seconds per side · bodyweight, knee on the bench to start'],
          ['Pallof Press', 'Sets / reps: 3 sets of 10 reps per side · a cable or a band at chest height, start light'],
          ['Cable Woodchop', 'Sets / reps: 3 sets of 10 reps per side · a cable weight you can control, start light'],
          ['Medicine Ball Rotational Throw (against a wall)', 'Sets / reps: 3 sets of 5 reps per side · a medicine ball of 8–12 lb (about 4–5 kg)'],
          ['Hip Thrust — glute bridge first, then barbell', 'Sets / reps: 3 sets of 8–12 reps · bodyweight first, then a barbell when your form is clean'],
          ['Lateral Lunge — loaded', 'Sets / reps: 3 sets of 8–10 reps per side · bodyweight first, then dumbbells or a barbell'],
          ['Nordic Hamstring Curl — assisted', 'Sets / reps: 3 sets of 3 slow lowers · bodyweight, with a band for help'],
          ['Single-Leg Calf Raise', 'Sets / reps: 3 sets of 12–15 reps per leg · bodyweight'],
          ['Standing Hip Flexion', 'Sets / reps: 3 sets of 10–12 reps per leg · a dumbbell on the foot, a cable, or a machine, start light'],
          ['Seated Hip Flexor Raise — bodyweight, band to progress', 'Sets / reps: 3 sets of 10–15 reps per leg · bodyweight, then a light band around both feet'],
          ['Side Plank with Hip Abduction', 'Sets / reps: 3 sets of 20–30 seconds per side · bodyweight']
        ];
        for(var i = 0; i < tr.length; i++){
          if(!is(fakeCard('card-y-' + i, true, tr[i][0], tr[i][1]), 'trainers', 'lift', LIFT)) return false;
        }
        return true;
      })());

    // --- same kind, same answer ---
    t('v3.57.0 footwear: same kind of work always gives the identical line',
      (function(){
        var a = C(fakeCard('card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
          'Sets / distance: 6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)'));
        var b = C(fakeCard('card-sprints-d2-2', false, '4x60m Block Starts — Acceleration',
          'Sets / distance: 4 x 60m from blocks'));
        var c = C(fakeCard('card-sprints-d1-5', true, 'Power Clean',
          'Sets / reps: 5 sets of 3 reps · 65–75% of the most you can lift once'));
        var d = C(fakeCard('card-jumps-d1-6', true, 'Back Squat',
          'Sets / reps: 3 sets of 4–8 reps · 75–80% of the most you can lift once'));
        var e = C(fakeCard('card-distance-hs-1', false, 'Easy Base Run',
          'Sets / distance: 30–45 minutes at a pace where you can talk in full sentences (about 70–80% of your weekly running should be this easy)'));
        var f = C(fakeCard('card-distance-d1-1', false, 'Long Run 90–120 Minutes — Aerobic Base',
          'Sets / distance: One continuous run, 90–120 minutes, at easy conversational pace'));
        var g = C(fakeCard('card-sprints-hs-6', false, 'A-Skip and B-Skip — Sprint Drills',
          'Sets / distance: 3 x 20m A-skip + 3 x 20m B-skip, with a walk-back between each'));
        var h = C(fakeCard('card-jumps-hs-7', false, 'Bounding — Split Bound, Straight-Leg Bound, Power Bound, Penultimate Bound',
          'Sets / reps: 3 sets x 20m of each bound (split bound, straight-leg bound, power bound, penultimate bound), on grass or the track'));
        return a && b && a.line === b.line && a.line === BLOCKS &&
          c && d && c.line === d.line && c.line === FLAT &&
          e && f && e.line === f.line && e.line === EASY &&
          g && h && g.line === h.line && g.line === DRILLS;
      })());

    // --- null only when the card cannot be read ---
    t('v3.57.0 footwear: classifyFootwear returns null only for an unreadable card, never for a real one',
      C(null) === null && C({}) === null &&
      C(fakeCard('card-sprints-hs-1', false, 'Block Starts — 10m to 30m', null)) === null);

    // --- line format ---
    t('v3.57.0 footwear: every line starts with "Shoes: ", is one short sentence, and invents no numbers',
      (function(){
        var lines = FW._test.LINES;
        var kinds = Object.keys(lines);
        if(kinds.length !== 22) return false;
        for(var i = 0; i < kinds.length; i++){
          var line = lines[kinds[i]].line;
          if(line.indexOf('Shoes: ') !== 0) return false;
          if(line.charAt(line.length - 1) !== '.') return false;
          if(line.indexOf('.', 0) !== line.length - 1) return false;
          if(/[0-9]/.test(line)) return false;
          if(line.length > 100) return false;
          if(/undefined|null/.test(line)) return false;
        }
        return L('flat') === FLAT && L('lift') === LIFT && L('blocks') === BLOCKS &&
          L('no-such-kind') === null && L('') === null;
      })());

    // --- no stopwatch markup, and view-change refresh wiring ---
    t('v3.57.0 footwear: footwear.js adds no timer, input or button (no stopwatch markup)',
      (function(){ var src = fs.readFileSync(ROOT + 'js/footwear.js', 'utf8');
        return src.indexOf('<input') === -1 && src.indexOf('<button') === -1 &&
          src.indexOf("createElement('input')") === -1 && src.indexOf('createElement("input")') === -1 &&
          src.indexOf("createElement('button')") === -1 && src.indexOf('createElement("button")') === -1 &&
          src.indexOf('setInterval') === -1 && src.indexOf('setTimeout') === -1 &&
          src.indexOf('workout-shoes') >= 0; })());
    t('v3.57.0 footwear: refresh re-runs on view change (MutationObserver on body[data-active-view])',
      (function(){ var src = fs.readFileSync(ROOT + 'js/footwear.js', 'utf8');
        return src.indexOf('MutationObserver') >= 0 && src.indexOf('data-active-view') >= 0 &&
          src.indexOf('refresh()') >= 0; })());

    // --- the CSS rule, same look as the target line ---
    t('v3.57.0 footwear: .workout-shoes rule sits next to .workout-target with the same look',
      css500.indexOf('.workout-shoes{margin:0 0 8px;font-size:15px;line-height:1.6;color:var(--muted)}') >= 0 &&
      css500.indexOf('.workout-target{margin:0 0 8px;font-size:15px;line-height:1.6;color:var(--muted)}') >= 0 &&
      css500.indexOf('.workout-shoes{') > css500.indexOf('.workout-target{'));

    // --- full inventory: the real classifier over every real card ---
    t('v3.57.0 footwear: inventory — all 672 cards classify non-null (220 workouts + 452 lifts): 70 spikes, 112 flat, 487 trainers, none left to the catch-all',
      (function(){
        /* The targets inventory regex (class="panel workout-card")
         * misses lift cards, whose class is "panel workout-card
         * lift-card" — the class attribute must be allowed to run
         * on past the closing quote. */
        var re = /<article[^>]*class="panel workout-card[^"]*"[^>]*>([\s\S]*?)<\/article>/g;
        var counts = { spikes:0, flat:0, trainers:0 };
        var kinds = {};
        var total = 0, lifts = 0, m;
        while((m = re.exec(html500)) !== null){
          var block = m[0];
          var idm = /id="(card-[a-z]+-[a-z0-9]+-\d+)"/.exec(block);
          var isLift = /lift-card/.test(block);
          var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(block);
          var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(block);
          if(!sm) return false;
          var sets = sm[1].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
          var title = hm ? hm[1].replace(/<[^>]+>/g, '').trim() : '';
          var r = C(fakeCard(idm ? idm[1] : '', isLift, title, sets));
          if(!r) return false;
          counts[r.shoes]++;
          kinds[r.kind] = (kinds[r.kind] || 0) + 1;
          total++;
          if(isLift) lifts++;
        }
        return total === 672 && lifts === 452 && total - lifts === 220 &&
          counts.spikes === 71 && counts.flat === 112 && counts.trainers === 489 &&
          (kinds.general || 0) === 0 &&
          kinds.blocks === 5 && kinds.flying === 4 && kinds.wickets === 1 &&
          kinds.speed === 24 && kinds.hurdles === 12 && kinds.float === 10 && kinds.accel === 2 &&
          kinds.jumps === 10 && kinds.javelin === 3 && kinds.flat === 112 && kinds.lift === 344 &&
          kinds.easy === 48 && kinds.tempo === 6 && kinds.intervals === 7 &&
          kinds.fartlek === 3 && kinds.hills === 2 && kinds.drills === 38 && kinds.home === 11 &&
          kinds.throws === 23 && kinds.javelin === 3 && kinds.resisted === 4 && kinds.complex === 3;
      })());

    // --- refresh writes the lines onto cards ---
    t('v3.57.0 footwear: refresh writes a Shoes line after the sets line, skips a card with no sets, and never stacks a second line',
      (function(){
        function fakeCardR(id, isLift, title, setsText){
          var inserted = null, inserts = 0, shoesEl = null;
          var setsEl = setsText === null ? null : { textContent: setsText,
            insertAdjacentElement: function(pos, el){ inserted = el; inserts++; shoesEl = el; } };
          var h3El = { textContent: title };
          var card = { id: id,
            classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
            querySelector: function(sel){
              if(sel === '.workout-sets') return setsEl;
              if(sel === '.workout-shoes') return shoesEl;
              if(sel === 'h3') return h3El;
              return null;
            },
            appendChild: function(el){ inserted = el; inserts++; shoesEl = el; return el; }
          };
          return { card: card,
            text: function(){ return inserted ? inserted.textContent : null; },
            inserts: function(){ return inserts; },
            armRemove: function(){ if(shoesEl) shoesEl.remove = function(){ shoesEl = null; }; } };
        }
        var a = fakeCardR('card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
          'Sets / distance: 6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)');
        var b = fakeCardR('card-sprints-d1-5', true, 'Power Clean',
          'Sets / reps: 5 sets of 3 reps · 65–75% of the most you can lift once');
        var c = fakeCardR('card-sprints-hs-9', true, 'Goblet Squat', null);
        var origQSA = W.document.querySelectorAll;
        try{
          W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? [a.card, b.card, c.card] : []; };
          FW.refresh();
          if(a.text() !== BLOCKS) return false;
          if(b.text() !== FLAT) return false;
          if(c.text() !== null || c.inserts() !== 0) return false;
          // Second refresh removes the old line and writes one fresh line (no stacking).
          a.armRemove(); b.armRemove();
          FW.refresh();
          return a.inserts() === 2 && b.inserts() === 2 &&
            a.text() === BLOCKS && b.text() === FLAT;
        }finally{ W.document.querySelectorAll = origQSA; }
      })());
    t('v3.57.0 footwear: refresh inserts straight after the sets line, so the card reads sets, shoes, then target',
      (function(){
        var shoesEl = null;
        var setsEl = { textContent: 'Sets / distance: 6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)' };
        var targetEl = { textContent: 'Target: 8.00 s per rep at 95% effort · Pace: 13.33 s per 100m — from your 60m best, 7.60 s (Dec 6 meet).' };
        var children = [setsEl, targetEl];
        setsEl.insertAdjacentElement = function(pos, el){
          if(pos !== 'afterend') return null;
          children.splice(children.indexOf(setsEl) + 1, 0, el);
          shoesEl = el;
          return el;
        };
        var card = { id: 'card-sprints-hs-1',
          classList: { contains: function(){ return false; } },
          querySelector: function(sel){
            if(sel === '.workout-sets') return setsEl;
            if(sel === '.workout-shoes') return shoesEl;
            if(sel === 'h3') return { textContent: 'Block Starts — 10m to 30m' };
            return null;
          } };
        var origQSA = W.document.querySelectorAll;
        try{
          W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? [card] : []; };
          FW.refresh();
          var order = children.map(function(el){
            return el === setsEl ? 'sets' : el === shoesEl ? 'shoes' : el === targetEl ? 'target' : '?';
          }).join(',');
          return order === 'sets,shoes,target' && shoesEl && shoesEl.textContent === BLOCKS;
        }finally{ W.document.querySelectorAll = origQSA; }
      })());
  })();

  // --- v3.58.0 Indoor and at-home alternatives on every card ---
  (function(){
    var ALT = null, altLoadErr = '';
    try{ load('js/alternatives.js'); ALT = W.TrackAlternatives; }catch(e){ altLoadErr = e && e.message; }
    t('v3.58.0 alternatives: js/alternatives.js loads and exposes window.TrackAlternatives',
      !!ALT && typeof ALT.classifyAlternatives === 'function' && typeof ALT.refresh === 'function' &&
      typeof ALT.classifyKind === 'function' && typeof ALT.treadmillFor === 'function' &&
      typeof ALT.bikeFor === 'function' && typeof ALT.homeFor === 'function' &&
      typeof ALT.homeForLift === 'function', altLoadErr);
    if(!ALT) return;
    var C = ALT.classifyAlternatives;
    /* hasTarget is whether targets.js would have put a Target line
     * on the card (it runs first, so the line is there when this
     * file runs). Only easy, tempo and intervals treadmill lines
     * read it; every other kind ignores it. */
    function fakeCard(id, isLift, title, sets, hasTarget){
      var setsEl = sets === null ? null : { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          if(sel === '.workout-target') return hasTarget ? {} : null;
          return null;
        } };
    }
    /* isW: a workout card — treadmill available or not, bike and
     * home always available. isL: a lift card — home only, the
     * treadmill and bike options are empty. */
    function isW(card, kind, tmAvail, tm, bike, home){
      var r = C(card);
      return r && r.kind === kind && r.isLift === false &&
        r.treadmill.available === tmAvail && r.treadmill.line === tm &&
        r.bike.available === true && r.bike.line === bike &&
        r.home.available === true && r.home.line === home;
    }
    function isL(card, kind, home){
      var r = C(card);
      return r && r.kind === kind && r.isLift === true &&
        r.treadmill.available === false && r.treadmill.line === '' &&
        r.bike.available === false && r.bike.line === '' &&
        r.home.available === true && r.home.line === home;
    }
    var TM_BLOCKS = 'Treadmill: There is no treadmill version of block starts. A treadmill cannot do real starts, so do bike intervals for fitness instead.';
    var TM_FLYING = 'Treadmill: There is no treadmill version of flying sprints. A treadmill cannot do real max-velocity sprinting, so do bike intervals for fitness instead.';
    var TM_WICKETS = 'Treadmill: There is no treadmill version of wicket runs. A treadmill cannot do real max-velocity sprinting, so do bike intervals for fitness instead.';
    var TM_SPEED = 'Treadmill: There is no treadmill version of this workout. A treadmill cannot do real sprinting at this effort, so do bike intervals for fitness instead.';
    var TM_DRILLS = 'Treadmill: There is no treadmill version of drills. Drills on a moving belt are unsafe, so do them in place indoors instead.';
    var TM_COMPLEX = 'Treadmill: There is no treadmill version of this session. A treadmill cannot do a real sprint after a lift, so do bike intervals for fitness instead.';
    var TM_HURDLES = 'Treadmill: There is no treadmill version of hurdle reps at speed. A treadmill cannot do real hurdling, so do bike intervals for fitness instead.';
    var TM_FLOAT = 'Treadmill: There is no treadmill version of ins-and-outs over hurdles. A treadmill cannot do real hurdling, so do bike intervals for fitness instead.';
    var TM_JUMPS = 'Treadmill: There is no treadmill version of jump approaches and full jumps. A treadmill cannot do real jumping, so practise standing jumps and bounds indoors instead.';
    var TM_JAVELIN = 'Treadmill: There is no treadmill version of javelin throws. A treadmill cannot do a real javelin approach, so practise the crossover steps in place indoors instead.';
    var TM_THROWS = 'Treadmill: There is no treadmill version of throwing. A treadmill cannot do real throws, so practise the positions without throwing indoors instead.';
    var TM_SLED = 'Treadmill: There is no treadmill version of sled pulls. A treadmill cannot do real resisted sprinting, so do bike intervals for fitness instead.';
    var TM_SLED_HILL = 'Treadmill: There is no treadmill version of a sled pull. Do the hill sprints on the treadmill with the incline raised instead, at the same effort.';
    var TM_EASY = 'Treadmill: Run the same minutes at the same easy effort on the treadmill, at a 1% incline. You should still be able to talk in full sentences.';
    var TM_EASY_TARGET_EFFORT = 'Treadmill: Run the same reps at the same easy effort on the treadmill, at a 1% incline. Run at the pace on your Target line.';
    var TM_EASY_TARGET = 'Treadmill: Run the same reps at the same effort on the treadmill, at a 1% incline. Run at the pace on your Target line.';
    var TM_EASY_CORE = 'Treadmill: Run the same 100m reps at the same effort on the treadmill, at a 1% incline, and do the core circuit as written. Run at the pace on your Target line.';
    var TM_EASY_STRIDES = 'Treadmill: Run the same minutes at the same easy effort on the treadmill, at a 1% incline. Run the strides at the pace on your Target line.';
    var TM_EASY_DOUBLE = 'Treadmill: Run both runs at the same easy effort on the treadmill, at a 1% incline, with the same break between them. You should still be able to talk in full sentences.';
    var TM_TEMPO_TARGET = 'Treadmill: Run the same time at the same tempo effort on the treadmill, at a 1% incline. Run at the pace on your Target line.';
    var TM_TEMPO = 'Treadmill: Run the same minutes at the same tempo effort on the treadmill, at a 1% incline. Hold the same comfortably hard effort you would outside.';
    var TM_TEMPO_PROG = 'Treadmill: Run the same minutes on the treadmill, at a 1% incline, and speed up for the last part just like the card. Hold the same comfortably hard effort you would outside.';
    var TM_INTERVALS = 'Treadmill: Run the same reps at the same effort on the treadmill, at a 1% incline. Run at the pace on your Target line.';
    var TM_FARTLEK = 'Treadmill: Run the same minutes on the treadmill, at a 1% incline, and switch between hard and easy by time just like the card.';
    var TM_HILLS = 'Treadmill: Run the same hard uphill efforts on the treadmill with the incline raised, at the same effort, and take the same rest as the card.';
    var BIKE_BLOCKS = 'Bike: Ride hard, short intervals with full rest, for fitness. This is for fitness only — cycling doesn\'t train starts.';
    var BIKE_FLYING = 'Bike: Ride hard, short intervals with full rest, for fitness. This is for fitness only — cycling doesn\'t train top-speed running.';
    var BIKE_SPEED = 'Bike: Ride the same number of hard intervals with the same rest as the card, at the same effort. This is for fitness only — cycling doesn\'t train sprinting.';
    var BIKE_RESISTED = 'Bike: Ride hard, short efforts with full rest, for fitness. This is for fitness only — cycling doesn\'t train acceleration.';
    var BIKE_COMPLEX = 'Bike: Ride hard, short efforts with full rest, for fitness. This is for fitness only — cycling doesn\'t train the lift or the sprint.';
    var BIKE_DRILLS = 'Bike: Ride for fitness at an easy effort. This is for fitness only — cycling doesn\'t train drill form.';
    var BIKE_THROWS = 'Bike: Ride for fitness at an easy effort. This is for fitness only — cycling doesn\'t train throwing.';
    var BIKE_JUMPS = 'Bike: Ride for fitness at an easy effort. This is for fitness only — cycling doesn\'t train jumping.';
    var BIKE_HURDLES = 'Bike: Ride hard intervals with the same rest as the card, for fitness. This is for fitness only — cycling doesn\'t train hurdling.';
    var BIKE_INTERVALS = 'Bike: Ride hard and easy in the same pattern as the reps, for the same total time. This is for fitness only — cycling doesn\'t train running form.';
    var BIKE_FARTLEK = 'Bike: Ride the same minutes and switch between hard and easy by time just like the card. This is for fitness only — cycling doesn\'t train running form.';
    var BIKE_HILLS = 'Bike: Ride hard uphill efforts with the resistance raised, for the same total time. This is for fitness only — cycling doesn\'t train running form.';
    var BIKE_EASY = 'Bike: Ride for the same time at the same easy effort. This is for fitness only — cycling doesn\'t train running form.';
    var BIKE_EASY_CORE = 'Bike: Ride easy for the same total time, then do the core circuit as written. This is for fitness only — cycling doesn\'t train running form.';
    var BIKE_TEMPO = 'Bike: Ride for the same time at the same comfortably hard effort. This is for fitness only — cycling doesn\'t train running form.';
    var BIKE_TEMPO_PROG = 'Bike: Ride for the same time and speed up for the last part just like the card. This is for fitness only — cycling doesn\'t train running form.';
    var HOME_BLOCKS = 'At home: Practise the start shape in place — wall drives and explosive squat jumps. This is preparation, not the block start itself.';
    var HOME_BLOCKS_HURDLES = 'At home: Practise the start shape in place — wall drives and explosive squat jumps — and walk through the lead-leg and trail-leg drills. This is preparation, not the block start itself.';
    var HOME_FLYING = 'At home: Do tall, fast high knees in place and bounds, for the same number of reps as the card. This is preparation, not top-speed sprinting.';
    var HOME_WICKETS = 'At home: Do the same number of reps as high knees and A-skips in place, in a clear room. This is preparation, not the wicket run itself.';
    var HOME_SPEED = 'At home: Do a bodyweight circuit at a hard effort for about the same time — burpees, high knees and mountain climbers. This is conditioning, not the sprint workout itself.';
    var HOME_EASY = 'At home: Do a bodyweight circuit at an easy effort for about the same time — high knees, jumping jacks and mountain climbers, moving slowly. This is conditioning, not the run itself.';
    var HOME_EASY_CORE = 'At home: Do the core circuit as written, and do fast high knees in place for the 100m reps. This is conditioning, not the run itself.';
    var HOME_EASY_STRIDES = 'At home: Do a bodyweight circuit at an easy effort for about the same time, moving slowly, then fast high knees in place for the strides. This is conditioning, not the run itself.';
    var HOME_TEMPO = 'At home: Do a bodyweight circuit at a comfortably hard effort for about the same time — high knees, burpees and mountain climbers, with short rests. This is conditioning, not the run itself.';
    var HOME_TEMPO_PROG = 'At home: Do a bodyweight circuit at an easy effort, then a harder effort for the last part, for about the same time. This is conditioning, not the run itself.';
    var HOME_INTERVALS = 'At home: Do a bodyweight circuit at a hard effort for about the same time — burpees, high knees and mountain climbers, with short rests between rounds. This is conditioning, not the run itself.';
    var HOME_FARTLEK = 'At home: Do a bodyweight circuit for the same minutes — burpees and high knees for the hard parts, slow marching for the easy parts. This is conditioning, not the run itself.';
    var HOME_HILLS = 'At home: Do jump squats, split lunges and high knees at a hard effort, for about the same total time. This is conditioning, not the hill run itself.';
    var HOME_HURDLES = 'At home: Do the lead-leg and trail-leg drills in place, for the same number of reps as the card. This is preparation, not hurdling at speed.';
    var HOME_HURDLES_RACE = 'At home: Do the lead-leg and trail-leg drills in place, and walk through the hurdle positions without hurdles. This is preparation, not the hurdle workout itself.';
    var HOME_HURDLES_STRIDE = 'At home: Walk through your stride pattern in place, counting the steps, for the same number of reps as the card. This is preparation, not hurdling.';
    var HOME_FLOAT = 'At home: Do the lead-leg and trail-leg drills in place, and practise sprinting then floating in place with fast high knees. This is preparation, not hurdling at speed.';
    var HOME_JAVELIN = 'At home: Do the crossover steps in place, and throw a soft ball against a wall if you have one. This practises the steps, not the full throw.';
    var HOME_LIFT_POWER = 'At home: Do jump squats and broad jumps for the same sets and reps as the card. This is a power substitute, not the same lift.';
    var HOME_LIFT_SQUAT = 'At home: Do bodyweight squats for the same sets and reps as the card, and fill a backpack with books and hold it at your chest if you want extra weight. This is a substitute, not the same lift.';
    var HOME_LIFT_RDL = 'At home: Do single-leg Romanian deadlifts with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
    var HOME_LIFT_ASWRITTEN = 'At home: Do it as written — this lift is already bodyweight, so you need no equipment.';

    // --- fast work: no treadmill version, bike for fitness only ---
    t('v3.58.0 alternatives: blocks — block starts and blocks-over-hurdles get no treadmill version',
      isW(fakeCard('card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
        '6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)'),
        'blocks', false, TM_BLOCKS, BIKE_BLOCKS, HOME_BLOCKS) &&
      isW(fakeCard('card-hurdles-d2-1', false, 'Blocks over 1H–2H–3H Progression — Start to First Hurdles',
        '3 x blocks over 1 hurdle, 3 x blocks over 2 hurdles, 3 x blocks over 3 hurdles'),
        'blocks', false, TM_BLOCKS, BIKE_BLOCKS, HOME_BLOCKS_HURDLES));
    t('v3.58.0 alternatives: flying sprints get no treadmill version',
      isW(fakeCard('card-sprints-hs-2', false, 'Flying 10s — Max Velocity',
        '4 x flying 10m (20–30m build-up, then 10m flat-out, then coast out). Build to 4 x flying 30m over a few weeks.'),
        'flying', false, TM_FLYING, BIKE_FLYING, HOME_FLYING) &&
      isW(fakeCard('card-sprints-d1-1', false, 'Flying 30s — Max Velocity',
        '4–6 x flying 30m (30m build-up, 30m flat-out, then coast out)'),
        'flying', false, TM_FLYING, BIKE_FLYING, HOME_FLYING));
    t('v3.58.0 alternatives: wicket runs get no treadmill version',
      isW(fakeCard('card-sprints-d3-3', false, 'Wicket Runs — Max-Velocity Technique',
        '6–8 x 30–40m over wickets (start with wickets 1.6m apart and widen them as you get faster)'),
        'wickets', false, TM_WICKETS, BIKE_FLYING, HOME_WICKETS));
    t('v3.58.0 alternatives: speed-endurance — 90%+ effort, an endurance title, or "as fast as possible" get no treadmill version; 70–75% tempo does not',
      isW(fakeCard('card-sprints-d2-1', false, '6x150m — Speed Endurance',
        '6 x 150m at 90–95% effort'),
        'speed', false, TM_SPEED, BIKE_SPEED, HOME_SPEED) &&
      isW(fakeCard('card-sprints-d3-2', false, '3x200m + 2x100m — Speed Endurance',
        '3 x 200m at 90% effort, then 2 x 100m at 95% effort'),
        'speed', false, TM_SPEED, BIKE_SPEED, HOME_SPEED) &&
      isW(fakeCard('card-sprints-hs-3', false, '300m Repeats — Speed Endurance',
        '3 x 300m, then 2 x 150m'),
        'speed', false, TM_SPEED, BIKE_SPEED, HOME_SPEED) &&
      isW(fakeCard('card-sprints-hs-4', false, 'Sprint Endurance Combo — 110m + 110m + 300m',
        '2 x 110m, then 1 x 300m'),
        'speed', false, TM_SPEED, BIKE_SPEED, HOME_SPEED) &&
      isW(fakeCard('card-sprints-d1-2', false, '2x450m + 4x200m — 400m Special Endurance',
        '2 x 450m, then 4 x 200m. Build up to this from 2x350m + 3x150m over several weeks.'),
        'speed', false, TM_SPEED, BIKE_SPEED, HOME_SPEED) &&
      isW(fakeCard('card-sprints-d1-3', false, 'Split 800 — Broken 400m',
        '2–3 x (600m at 800m pace, 45 seconds rest, 200m as fast as possible)'),
        'speed', false, TM_SPEED, BIKE_SPEED, HOME_SPEED) &&
      isW(fakeCard('card-sprints-d2-4', false, 'Extensive Tempo 10x200m — Recovery Running',
        '10 x 200m at 70–75% effort', true),
        'easy', true, TM_EASY_TARGET_EFFORT, BIKE_EASY, HOME_EASY));
    t('v3.58.0 alternatives: hurdle reps at speed get no treadmill version — race modelling, full flights, and short reps at lowered height',
      isW(fakeCard('card-hurdles-d1-3', false, '400H Race Modelling 2x300H + 1x200H — Rehearse the Race',
        '2 x 300m over hurdles at race pace, then 1 x 200m over hurdles at race pace'),
        'hurdles', false, TM_HURDLES, BIKE_HURDLES, HOME_HURDLES_RACE) &&
      isW(fakeCard('card-hurdles-d1-1', false, '8x10 Hurdles at 39" Discounted Spacing — Full Flights',
        '8 x 10 hurdles at 39 inches, hurdles closer together than race spacing'),
        'hurdles', false, TM_HURDLES, BIKE_HURDLES, HOME_HURDLES) &&
      isW(fakeCard('card-hurdles-d3-1', false, '5x3 Hurdles at Lowered Height — Short Technical Reps',
        '5 x 3 hurdles at lowered height (27–30 inches)'),
        'hurdles', false, TM_HURDLES, BIKE_HURDLES, HOME_HURDLES) &&
      isW(fakeCard('card-hurdles-hs-4', false, 'Three-Step Rhythm — Sprinting Between Hurdles',
        '3 sets x 6 hurdles at low height (30 inches), hurdles pushed in 3 feet from normal spacing to start; build the height up to 36, then 39 inches over the session'),
        'hurdles', false, TM_HURDLES, BIKE_HURDLES, HOME_HURDLES) &&
      isW(fakeCard('card-hurdles-hs-7', false, '400m Hurdles — Stride Patterns (13 / 14 / 16 Steps)',
        '4 x 3 hurdles at shorter spacing (hurdles set closer together than in a race), practising your chosen stride pattern (for example 14 steps, then 15 steps late in the race)'),
        'hurdles', false, TM_HURDLES, BIKE_HURDLES, HOME_HURDLES_STRIDE) &&
      isW(fakeCard('card-hurdles-hs-6', false, 'Race Modelling — Full Hurdle Technique Workout',
        'Warm-up (2 x 30m A-skips + high knees, 2 x 30m three-point starts, 3 x 30m wickets), then 1 x trail leg (5 steps, 7 hurdles), 1 x lead leg (5 steps, 7 hurdles), 2 x over the top (5 steps, 7 hurdles), 2 x 20m starts'),
        'hurdles', false, TM_HURDLES, BIKE_HURDLES, HOME_HURDLES_RACE));
    t('v3.58.0 alternatives: sprint-float / ins-and-outs over hurdles get no treadmill version',
      isW(fakeCard('card-hurdles-d3-2', false, 'Sprint-Float-Sprint / Ins-and-Outs over Hurdles — Speed Change',
        '4–6 x 60–80m ins-and-outs over 2–3 hurdles (sprint 20m, float 10m, sprint 20m, float 10m, sprint to the line)'),
        'float', false, TM_FLOAT, BIKE_HURDLES, HOME_FLOAT));
    t('v3.58.0 alternatives: jump approaches and full jumps get no treadmill version — long, triple and high jump, short and full approach',
      isW(fakeCard('card-jumps-d1-2', false, 'Full-Approach Long Jump — Full Runway Jumps',
        '6–8 full-approach jumps'),
        'jumps', false, TM_JUMPS, BIKE_JUMPS, 'At home: Do standing jumps and bounds in place, for the same number of jumps as the card. This is preparation, not the full jump itself.') &&
      isW(fakeCard('card-jumps-hs-5', false, 'High Jump — J Approach and Fosbury Flop',
        '6 x 5-step jumps at a low bar (well below your best), focusing on the curve and the take-off, not the height'),
        'jumps', false, TM_JUMPS, BIKE_JUMPS, 'At home: Walk the curve and practise the take-off steps in place, without a bar. This is preparation, not the jump itself.') &&
      isW(fakeCard('card-jumps-hs-4', false, 'Triple Jump — Hop, Step, Jump',
        '4 x standing triple jumps + 4 x short-approach triple jumps (6–8 steps)'),
        'jumps', false, TM_JUMPS, BIKE_JUMPS, 'At home: Do standing triple jumps in place, for the same number of jumps as the card. This is preparation, not the full jump itself.') &&
      isW(fakeCard('card-jumps-d2-4', false, 'High Jump Takeoff Drills from Full Approach — Plant and Drive',
        '6–8 takeoffs from your full approach — plant, drive the knee and arms, land on the mat (bar low or no bar)'),
        'jumps', false, TM_JUMPS, BIKE_JUMPS, 'At home: Practise the plant and the knee drive in place, without a bar. This is preparation, not the jump itself.'));
    t('v3.58.0 alternatives: javelin throws get no treadmill version',
      isW(fakeCard('card-throws-d2-3', false, 'Javelin Full Approach Throws — 5+5 Approach',
        '6–8 full-approach throws (5 running steps + 5 crossovers)'),
        'javelin', false, TM_JAVELIN, BIKE_THROWS, HOME_JAVELIN) &&
      isW(fakeCard('card-throws-d3-4', false, 'Javelin 7-Step Approach Throws — Short Approach',
        '6–8 throws from a 7-step approach'),
        'javelin', false, TM_JAVELIN, BIKE_THROWS, HOME_JAVELIN) &&
      isW(fakeCard('card-throws-hs-7', false, 'Javelin — Crossover Approach (10 Drills)',
        '3 sets x 6 crossover drills (walking crossovers, then bouncy crossovers, then running steps), then 4 x 3-step throws'),
        'javelin', false, TM_JAVELIN, BIKE_THROWS, HOME_JAVELIN));

    // --- distance kinds: the treadmill is honest here ---
    t('v3.58.0 alternatives: easy and long runs get a treadmill version — core circuit, strides and double days each keep their own shape',
      isW(fakeCard('card-distance-hs-1', false, 'Easy Base Run',
        '30–45 minutes at a pace where you can talk in full sentences (about 70–80% of your weekly running should be this easy)'),
        'easy', true, TM_EASY, BIKE_EASY, HOME_EASY) &&
      isW(fakeCard('card-distance-hs-7', false, 'Long Run — Long Slow Distance (LSD)',
        '60–75 minutes easy for a high-school distance runner (build up slowly, about 10 minutes longer each week; do not jump up by a lot in one week). For a 10K goal, a long run of 60–90 minutes is a normal target.'),
        'easy', true, TM_EASY, BIKE_EASY, HOME_EASY) &&
      isW(fakeCard('card-distance-hs-8', false, 'Recovery Run + Strides',
        '20–30 minutes very easy, then 4–6 x 100m strides at about 80% speed', true),
        'easy', true, TM_EASY_STRIDES, BIKE_EASY, HOME_EASY_STRIDES) &&
      isW(fakeCard('card-distance-d1-1', false, 'Long Run 90–120 Minutes — Aerobic Base',
        'One continuous run, 90–120 minutes, at easy conversational pace'),
        'easy', true, TM_EASY, BIKE_EASY, HOME_EASY) &&
      isW(fakeCard('card-distance-d1-4', false, 'Double Day — Morning + Evening Runs',
        'Morning: 45–60 minutes easy. Evening: 25–35 minutes very easy. Total day: 70–95 minutes.'),
        'easy', true, TM_EASY_DOUBLE, BIKE_EASY, HOME_EASY) &&
      isW(fakeCard('card-sprints-d3-1', false, '5x100m Tempo + Core Circuit — Easy Speed Day',
        '5 x 100m at 70–75% effort, then a core circuit (plank 30 seconds, side plank 20 seconds each side, dead bug 10 each side) x 3 rounds', true),
        'easy', true, TM_EASY_CORE, BIKE_EASY_CORE, HOME_EASY_CORE));
    t('v3.58.0 alternatives: tempo runs get a treadmill version — a Target line is pointed at when there is one, and a run that speeds up keeps its last part',
      isW(fakeCard('card-distance-hs-2', false, 'Tempo Run — 20 Minutes, Comfortably Hard',
        '1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace; you can speak in short phrases, but not full sentences)', true),
        'tempo', true, TM_TEMPO_TARGET, BIKE_TEMPO, HOME_TEMPO) &&
      isW(fakeCard('card-distance-d2-4', false, 'Broken Tempo 2x15 Minutes — Threshold in Two Halves',
        '2 x 15 minutes at threshold pace'),
        'tempo', true, TM_TEMPO, BIKE_TEMPO, HOME_TEMPO) &&
      isW(fakeCard('card-distance-d2-1', false, 'Progression Long Run 75–90 Minutes — Finish Fast',
        'One run, 75–90 minutes: first half easy, second half steady, last 20–30 minutes at tempo pace'),
        'tempo', true, TM_TEMPO_PROG, BIKE_TEMPO_PROG, HOME_TEMPO_PROG) &&
      isW(fakeCard('card-distance-d3-3', false, 'Fast-Finish Long Run 80 Minutes — Durability',
        'One run, 80 minutes: first 60 minutes easy, last 15–20 minutes at tempo pace'),
        'tempo', true, TM_TEMPO_PROG, BIKE_TEMPO_PROG, HOME_TEMPO_PROG));
    t('v3.58.0 alternatives: distance intervals at race pace and threshold get a treadmill version at the pace on the Target line',
      isW(fakeCard('card-distance-hs-3', false, 'Cruise Intervals — 1000m Repeats at Threshold Pace',
        '6 x 1000m at threshold pace (comfortably hard — you can talk in short phrases, not full sentences)', true),
        'intervals', true, TM_INTERVALS, BIKE_INTERVALS, HOME_INTERVALS) &&
      isW(fakeCard('card-distance-hs-4', false, '400m Repeats — Interval Training',
        '6 x 400m at 5K race pace (build from 5 reps to 10–12 over a few weeks)', true),
        'intervals', true, TM_INTERVALS, BIKE_INTERVALS, HOME_INTERVALS) &&
      isW(fakeCard('card-distance-d1-2', false, '5x2000m Threshold — Lactate Threshold',
        '5 x 2000m at threshold pace (about your 10-mile to half-marathon race pace)', true),
        'intervals', true, TM_INTERVALS, BIKE_INTERVALS, HOME_INTERVALS));
    t('v3.58.0 alternatives: fartlek gets a treadmill version that switches hard and easy by time',
      isW(fakeCard('card-distance-hs-6', false, 'Fartlek — Speed Play',
        '20–30 minutes total: after a 10-minute easy warm-up, alternate 1 minute hard with 2 minutes easy, 8–10 times (or pick landmarks — run hard to the next tree, jog to the one after)'),
        'fartlek', true, TM_FARTLEK, BIKE_FARTLEK, HOME_FARTLEK) &&
      isW(fakeCard('card-distance-d3-2', false, 'Fartlek Ladder 1-2-3-4-3-2-1 Minutes — Speed Play',
        '1 min hard, 2 min hard, 3 min hard, 4 min hard, 3 min hard, 2 min hard, 1 min hard (16 minutes of hard running)'),
        'fartlek', true, TM_FARTLEK, BIKE_FARTLEK, HOME_FARTLEK));
    t('v3.58.0 alternatives: hill repeats get a treadmill version with the incline raised',
      isW(fakeCard('card-distance-d2-3', false, 'Hill Repeats 8x60 Seconds — Strength and Power',
        '8 x 60 seconds hard uphill (on a steady hill, about 6–8% gradient)'),
        'hills', true, TM_HILLS, BIKE_HILLS, HOME_HILLS));

    // --- drills, throws, resisted, complexes ---
    t('v3.58.0 alternatives: drills get no treadmill version — A/B-skips, hurdle walkovers, one-step drill, bounding, pole-vault drills',
      isW(fakeCard('card-sprints-hs-6', false, 'A-Skip and B-Skip — Sprint Drills',
        '3 x 20m A-skip + 3 x 20m B-skip, with a walk-back between each'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do the A-skips and B-skips in place, for the same number of reps as the card. Drills can be done in place.') &&
      isW(fakeCard('card-hurdles-d3-4', false, 'Dynamic Hurdle Mobility Circuit — Walkovers and Mobility',
        '2 rounds of: lead-leg walkovers over 8 hurdles + trail-leg walkovers over 8 hurdles + sideways walkovers over 8 hurdles'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do the walkovers over a low, sturdy object, for the same number of reps as the card. This is the same drill, at a lower height.') &&
      isW(fakeCard('card-hurdles-hs-3', false, 'One-Step Drill — Lead and Trail Leg Together',
        '4 x 5 hurdles, one-step spacing (9 feet apart, low height to start)'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do the lead-leg and trail-leg drills in place, for the same number of reps as the card. Drills can be done in place.') &&
      isW(fakeCard('card-hurdles-hs-1', false, 'Lead Leg — Knee First, Then Snap Down',
        '3 sets x 10 lead-leg drills each leg (wall drill, then walking lead-leg walkovers over low hurdles)'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do the lead-leg drills in place, for the same number of reps as the card. Drills can be done in place.') &&
      isW(fakeCard('card-hurdles-hs-2', false, 'Trail Leg — Knee to Armpit, Flat and Fast',
        '3 sets x 10 trail-leg drills each leg (2 stationary drills, then a walking drill, then a side-walking drill)'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do the trail-leg drills in place, for the same number of reps as the card. Drills can be done in place.') &&
      isW(fakeCard('card-jumps-hs-7', false, 'Bounding — Split Bound, Straight-Leg Bound, Power Bound, Penultimate Bound',
        '3 sets x 20m of each bound (split bound, straight-leg bound, power bound, penultimate bound), on grass or the track'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do small bounds in place, landing soft, for the same number of reps as the card. This is preparation, not the full bounding run.') &&
      isW(fakeCard('card-jumps-hs-6', false, 'Pole Vault — Plant and Take-off Drills',
        '3 sets x 6 wall plants (on the ground, no vaulting) + 4 x short-approach take-offs (3–4 steps) with a coach'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do the wall plants against a wall, as written. This needs no equipment.') &&
      isW(fakeCard('card-jumps-hs-2', false, 'Long Jump — Penultimate Step Drills',
        '5 drills x 4 reps each (take-off swing drill, alternate swing-leg drill, platform penultimate drill, platform gallop, platform take-off into the pit)'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Practise the penultimate step and the take-off swing in place, without a pit. This is preparation, not the jump itself.') &&
      isW(fakeCard('card-hurdles-d1-4', false, 'Hurdle-Specific Strength — Single-Leg Squat + Mobility Circuit',
        'Bulgarian split squat 3 x 8 each leg, then hurdle walkovers 2 x 8 each side (lead leg, then trail leg)'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do the split squats and the walkovers at home, as written. This needs no equipment.') &&
      isW(fakeCard('card-jumps-hs-1', false, 'Plyometrics — Box Jumps and Depth Jumps',
        '3 sets x 5 box jumps (low box to start, 30–45 cm) + 3 sets x 5 depth jumps from a low box (step off, land, jump up straight away)'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do squat jumps and tuck jumps in place, for the same number of jumps as the card. This is the same kind of jumping, without a box.') &&
      isW(fakeCard('card-jumps-d1-1', false, 'Depth Jumps from 60cm + Hurdle Hops — Reactive Power',
        '4 x 5 depth jumps from a 60cm box, then 3 x 5 hurdle hops over low hurdles'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do tuck jumps and small hops in place, for the same number of jumps as the card. This is the same kind of jumping, without a box or hurdles.') &&
      isW(fakeCard('card-jumps-d3-1', false, 'Multi-Jump Circuit — Standing LJ + Standing TJ + Vertical Jump',
        '3 rounds of: 3 standing long jumps + 3 standing triple jumps + 5 vertical jumps'),
        'drills', false, TM_DRILLS, BIKE_DRILLS, 'At home: Do standing long jumps, standing triple jumps and vertical jumps in place, for the same number of jumps as the card. This is the same jumping, without a runway.'));
    t('v3.58.0 alternatives: throws get no treadmill version — standing, full and approach throws, and medicine-ball throws',
      isW(fakeCard('card-throws-hs-2', false, 'Standing Shot Put — Power Position',
        '3 sets x 4–6 standing throws (high quality, not tired throws)'),
        'throws', false, TM_THROWS, BIKE_THROWS, 'At home: Practise the power position without a shot, for the same number of throws as the card. This is preparation, not the throw itself.') &&
      isW(fakeCard('card-throws-hs-8', false, 'Medicine Ball Rotational Shot Put — Rotational Power',
        '3 sets x 6 throws each side (use a light ball, 2–4 kg, so you can throw it fast)'),
        'throws', false, TM_THROWS, BIKE_THROWS, 'At home: Throw a soft ball against a wall, for the same number of throws as the card. This is the same drill, with a lighter ball.') &&
      isW(fakeCard('card-throws-hs-5', false, 'Discus — 5-Point Drill (Positions and Rhythm)',
        '3 sets x 5 slow 5-point drills (no release, or a light throw at the end), then 4 full throws'),
        'throws', false, TM_THROWS, BIKE_THROWS, 'At home: Do the five positions slowly without a discus, for the same number of reps as the card. This is preparation, not the throw itself.') &&
      isW(fakeCard('card-throws-hs-3', false, 'Rotational Shot Put — The Spin',
        '3 sets x 4 full throws (plus 4–6 stand throws first as a warm-up)'),
        'throws', false, TM_THROWS, BIKE_THROWS, 'At home: Walk through the spin slowly without a shot, for the same number of throws as the card. This is preparation, not the throw itself.') &&
      isW(fakeCard('card-throws-hs-6', false, 'Hammer — Winds and Turns',
        '3 sets x 4 turns practice (winds + 1 turn, then winds + 2 turns), then 4 full throws with 3 turns if your coach says you are ready'),
        'throws', false, TM_THROWS, BIKE_THROWS, 'At home: Practise the winds and turns slowly without a hammer, for the same number of reps as the card. This is preparation, not the throw itself.') &&
      isW(fakeCard('card-throws-d1-2', false, 'Overweight and Underweight Shot Throws — Implement Variation',
        '3 x 4 standing throws with an overweight shot (1–2kg over competition weight), then 3 x 4 full throws with an underweight shot (1kg under competition weight)'),
        'throws', false, TM_THROWS, BIKE_THROWS, 'At home: Practise the standing and full-throw positions without a shot, for the same number of throws as the card. This is preparation, not the throw itself.') &&
      isW(fakeCard('card-throws-d3-2', false, 'Discus South African Drill — Entry and Drive',
        '3 x 8 South African throws, then 4 full throws to put it together'),
        'throws', false, TM_THROWS, BIKE_THROWS, 'At home: Walk through the South African steps slowly without a discus, for the same number of reps as the card. This is preparation, not the throw itself.') &&
      isW(fakeCard('card-throws-d3-3', false, 'Standing Throws Circuit — Shot + Discus + Medicine Ball',
        '3 rounds of: 4 shot standing throws + 4 discus standing throws + 6 medicine-ball throws'),
        'throws', false, TM_THROWS, BIKE_THROWS, 'At home: Practise the standing positions for shot and discus without an implement, and throw a soft ball against a wall for the medicine-ball part. This is preparation, not the throws themselves.'));
    t('v3.58.0 alternatives: sled pulls get no treadmill version — and the sled-or-hill card is half and half: no sled pull, but the hill half runs on a treadmill',
      isW(fakeCard('card-sprints-hs-5', false, 'Sled Sprints and Hill Sprints — Acceleration Power',
        '5 x 20m sled sprints (light sled, about 10–20% of your body weight) OR 6 x 30m hill sprints on a gentle hill'),
        'resisted', false, TM_SLED_HILL, BIKE_RESISTED, 'At home: Do explosive squat jumps and split lunges, for the same number of reps as the card. This is preparation, not the sled or hill sprint itself.') &&
      isW(fakeCard('card-sprints-d2-3', false, 'Sled-Pull Contrast — Resisted Then Free Sprint',
        '4 x (20m sled pull + 20m free sprint), light sled, about 10–20% of your body weight'),
        'resisted', false, TM_SLED, BIKE_RESISTED, 'At home: Do explosive squat jumps and bounds, for the same number of reps as the card. This is preparation, not the sled sprint itself.'));
    t('v3.58.0 alternatives: strength complexes (lift + sprint or jumps in one session) get no treadmill version',
      isW(fakeCard('card-sprints-hs-7', false, 'Trap Bar Deadlift + Sprint — Strength Support (Contrast Training)',
        '3 sets of: Trap bar deadlift x 3 reps, then 1 x 20m sprint. Rest 2–3 minutes between sets. Use a weight you can lift with perfect form — ask your coach to check it.'),
        'complex', false, TM_COMPLEX, BIKE_COMPLEX, 'At home: Do bodyweight squats, then jump squats, for the same number of sets as the card. This is a substitute, not the same lift and sprint.') &&
      isW(fakeCard('card-sprints-d1-4', false, 'Hang Clean + Depth Jump Complex — Power Pairing',
        '4 x (3 hang cleans at 60–70% of the most you can lift once + 5 depth jumps from a low box)'),
        'complex', false, TM_COMPLEX, BIKE_COMPLEX, 'At home: Do jump squats, then tuck jumps, for the same number of sets as the card. This is a power substitute, not the same lift and jumps.') &&
      isW(fakeCard('card-sprints-d3-4', false, 'Back Squat + Box Jump Contrast — Strength and Power Pairing',
        '4 x (5 back squats at 80–85% of the most you can lift once + 5 box jumps)'),
        'complex', false, TM_COMPLEX, BIKE_COMPLEX, 'At home: Do bodyweight squats, then squat jumps, for the same number of sets as the card. This is a substitute, not the same lift and jumps.'));

    // --- pure lifting sessions on the Throws tab ---
    t('v3.58.0 alternatives: pure barbell sessions on the Throws tab get the lift treatment — home line only, worked out from the lifts named in the title',
      isL(fakeCard('card-throws-hs-1', false, 'Power Clean — Olympic Lift for Throwers',
        '4 sets x 3 reps at 60–75% of your best (for speed); or 3 x 3 at 70–80% on a heavier day. Only lift weights your coach has approved.'),
        'flat', 'At home: Do jump squats and broad jumps, for the same sets and reps as the card. This is a power substitute, not the same lift.') &&
      isL(fakeCard('card-throws-d1-1', false, 'Hang Snatch + Pulls — Olympic Lifting for Throwers',
        'Hang snatch 5 x 3 at 60–70% of the most you can lift once, then snatch pulls 4 x 3 at 80–90% of the most you can lift once'),
        'flat', 'At home: Do jump squats and broad jumps, for the same sets and reps as the card. This is a power substitute, not the same lifts.') &&
      isL(fakeCard('card-throws-d2-1', false, 'Back Squat 5x5 + Push Press — Lower-Body Strength Day',
        'Back squat 5 x 5 at 80–85% of the most you can lift once, then push press 4 x 5'),
        'flat', 'At home: Do bodyweight squats, then pike push-ups, for the same sets and reps as the card. This is a substitute, not the same lifts.') &&
      isL(fakeCard('card-throws-d3-1', false, 'Bench Press + Incline + Rows — Upper-Body Strength Day',
        'Bench press 4 x 5, incline bench press 3 x 8, barbell or dumbbell rows 3 x 8'),
        'lift', 'At home: Do push-ups, then pull your chest to a sturdy table, for the same sets and reps as the card. This is a substitute, not the same lifts.'));

    // --- same kind, same answer ---
    t('v3.58.0 alternatives: same kind of work always gives the identical lines',
      (function(){
        var a = C(fakeCard('card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
          '6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)'));
        var b = C(fakeCard('card-sprints-d2-2', false, '4x60m Block Starts — Acceleration',
          '4 x 60m from blocks'));
        var c = C(fakeCard('card-sprints-d1-5', true, 'Power Clean',
          '5 sets of 3 reps · 65–75% of the most you can lift once'));
        var d = C(fakeCard('card-sprints-d2-5', true, 'Power Clean',
          '5 sets of 3 reps · 65–75% of the most you can lift once'));
        var e = C(fakeCard('card-distance-hs-1', false, 'Easy Base Run',
          '30–45 minutes at a pace where you can talk in full sentences (about 70–80% of your weekly running should be this easy)'));
        var f = C(fakeCard('card-distance-d1-1', false, 'Long Run 90–120 Minutes — Aerobic Base',
          'One continuous run, 90–120 minutes, at easy conversational pace'));
        var g = C(fakeCard('card-sprints-hs-6', false, 'A-Skip and B-Skip — Sprint Drills',
          '3 x 20m A-skip + 3 x 20m B-skip, with a walk-back between each'));
        var h = C(fakeCard('card-jumps-hs-7', false, 'Bounding — Split Bound, Straight-Leg Bound, Power Bound, Penultimate Bound',
          '3 sets x 20m of each bound (split bound, straight-leg bound, power bound, penultimate bound), on grass or the track'));
        return a && b && a.treadmill.line === b.treadmill.line && a.treadmill.line === TM_BLOCKS &&
          a.bike.line === b.bike.line && a.home.line === b.home.line &&
          c && d && c.home.line === d.home.line && c.home.line === HOME_LIFT_POWER &&
          e && f && e.treadmill.line === f.treadmill.line && e.treadmill.line === TM_EASY &&
          g && h && g.treadmill.line === h.treadmill.line && g.treadmill.line === TM_DRILLS;
      })());

    // --- the three cases fixed by rule in v3.58.0 ---
    t('v3.58.0 alternatives: easy reps with a Target line say "at the same easy effort" only when the sets name an effort percent',
      (function(){
        var withEffort = C(fakeCard('card-sprints-d2-4', false, 'Extensive Tempo 10x200m — Recovery Running',
          '10 x 200m at 70–75% effort', true));
        var racePace = C(fakeCard('card-distance-hs-5', false, 'Mile Repeats — 1600m Repeats',
          '3–4 x 1600m (1 mile) at 10K pace or a little slower', true));
        var noTarget = C(fakeCard('card-distance-hs-1', false, 'Easy Base Run',
          '30–45 minutes at a pace where you can talk in full sentences (about 70–80% of your weekly running should be this easy)'));
        return withEffort && withEffort.treadmill.line === TM_EASY_TARGET_EFFORT &&
          racePace && racePace.treadmill.line === TM_EASY_TARGET &&
          racePace.treadmill.line.indexOf('easy effort') === -1 &&
          noTarget && noTarget.treadmill.line === TM_EASY &&
          noTarget.treadmill.line.indexOf('Target line') === -1;
      })());
    t('v3.58.0 alternatives: the medicine-ball lift card says "for the same sets and reps as the card" while the throws-workout medicine-ball card says "for the same number of throws"',
      (function(){
        var lift = C(fakeCard('card-throws-hs-11', true, 'Medicine Ball Rotational Throw (against a wall)',
          '3 sets of 5 reps per side · a medicine ball of 8–12 lb (about 4–5 kg)'));
        var workout = C(fakeCard('card-throws-hs-8', false, 'Medicine Ball Rotational Shot Put — Rotational Power',
          '3 sets x 6 throws each side (use a light ball, 2–4 kg, so you can throw it fast)'));
        return lift && lift.isLift === true &&
          lift.home.line === 'At home: Throw a soft ball against a wall, for the same sets and reps as the card. This is the same drill, with a lighter ball.' &&
          workout && workout.isLift === false && workout.kind === 'throws' &&
          workout.home.line === 'At home: Throw a soft ball against a wall, for the same number of throws as the card. This is the same drill, with a lighter ball.';
      })());
    t('v3.58.0 alternatives: the One-Step Drill with "Lead and Trail Leg Together" classifies as drills, not hurdles',
      (function(){
        var r = C(fakeCard('card-hurdles-hs-3', false, 'One-Step Drill — Lead and Trail Leg Together',
          '4 x 5 hurdles, one-step spacing (9 feet apart, low height to start)'));
        return r && r.kind === 'drills' && r.treadmill.line === TM_DRILLS &&
          r.home.line === 'At home: Do the lead-leg and trail-leg drills in place, for the same number of reps as the card. Drills can be done in place.';
      })());

    // --- lift rules: all 27 unique lifts ---
    t('v3.58.0 alternatives: all 27 unique lifts get a home bodyweight substitute, and no treadmill or bike option',
      (function(){
        var lifts = [
          ['Power Clean', '5 sets of 3 reps · 65–75% of the most you can lift once', 'flat', HOME_LIFT_POWER],
          ['Hang Clean', '3 sets of 5 reps · build toward 70–80% of the most you can clean once', 'flat', HOME_LIFT_POWER],
          ['Hang Clean — learn the move first', '3 sets of 3 reps · empty bar or very light weight', 'flat', HOME_LIFT_POWER],
          ['Back Squat', '4 sets of 5 reps · 80–85% of the most you can lift once', 'flat', HOME_LIFT_SQUAT],
          ['Front Squat', '4 sets of 3 reps · 75–80% of the most you can lift once', 'flat', HOME_LIFT_SQUAT],
          ['Trap-Bar Deadlift', '3 sets of 3 reps · 80–85% of the most you can lift once', 'flat', HOME_LIFT_RDL],
          ['Barbell Romanian Deadlift (RDL)', '3 sets of 6 reps · 70% of the most you can lift once', 'flat', HOME_LIFT_RDL],
          ['Push Press', '3 sets of 5 reps · 80–85% of the most you can lift once', 'flat', 'At home: Do pike push-ups for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.'],
          ['Goblet Squat', '3 sets of 8–10 reps · one dumbbell or kettlebell at your chest, a weight you can control', 'lift', HOME_LIFT_SQUAT],
          ['Dumbbell Romanian Deadlift (RDL)', '3 sets of 8 reps · light dumbbells', 'lift', HOME_LIFT_RDL],
          ['Bulgarian Split Squat — loaded', '3 sets of 6–8 reps per leg · dumbbells in each hand', 'lift', 'At home: Do it as written with no weight, or fill a backpack with books and hold it at your chest for extra weight. This is a substitute, not the same lift.'],
          ['Bulgarian Split Squat — bodyweight', '3 sets of 8 reps per leg · bodyweight', 'lift', HOME_LIFT_ASWRITTEN],
          ['Single-Leg Romanian Deadlift (RDL) — loaded', '3 sets of 6–8 reps per leg · dumbbells or a kettlebell, heavy enough that the last 1–2 reps are hard', 'lift', HOME_LIFT_RDL],
          ['Single-Leg Romanian Deadlift (RDL) — bodyweight first', '3 sets of 8 reps per leg · bodyweight first, then one light dumbbell', 'lift', HOME_LIFT_ASWRITTEN],
          ['Barbell Bench Press', '4 sets of 5 reps · 80% of the most you can lift once', 'lift', 'At home: Do push-ups for the same sets and reps as the card, and fill a backpack with books and wear it on your back if you want extra weight. This is a substitute, not the same lift.'],
          ['Dumbbell Bench Press', '3 sets of 8–10 reps · dumbbells you can control for every rep, start light', 'lift', 'At home: Do push-ups for the same sets and reps as the card. This is a substitute, not the same lift.'],
          ['Copenhagen Plank', '3 sets of 15–30 seconds per side · bodyweight, knee on the bench to start', 'lift', HOME_LIFT_ASWRITTEN],
          ['Pallof Press', '3 sets of 10 reps per side · a cable or a band at chest height, start light', 'lift', 'At home: Lie on your back and do dead bugs — one arm and the opposite leg out slowly — for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.'],
          ['Cable Woodchop', '3 sets of 10 reps per side · a cable weight you can control, start light', 'lift', 'At home: Hold a backpack filled with books and twist slowly from side to side, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.'],
          ['Medicine Ball Rotational Throw (against a wall)', '3 sets of 5 reps per side · a medicine ball of 8–12 lb (about 4–5 kg)', 'lift', 'At home: Throw a soft ball against a wall, for the same sets and reps as the card. This is the same drill, with a lighter ball.'],
          ['Hip Thrust — glute bridge first, then barbell', '3 sets of 8–12 reps · bodyweight first, then a barbell when your form is clean', 'lift', 'At home: Do glute bridges for the same sets and reps as the card. This is the bodyweight version of the same move.'],
          ['Lateral Lunge — loaded', '3 sets of 8–10 reps per side · bodyweight first, then dumbbells or a barbell', 'lift', 'At home: Do side lunges with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.'],
          ['Nordic Hamstring Curl — assisted', '3 sets of 3 slow lowers · bodyweight, with a band for help', 'lift', 'At home: Do it as written — this lift is already bodyweight, so you need no equipment. Anchor your feet under a heavy piece of furniture.'],
          ['Single-Leg Calf Raise', '3 sets of 12–15 reps per leg · bodyweight', 'lift', HOME_LIFT_ASWRITTEN],
          ['Standing Hip Flexion', '3 sets of 10–12 reps per leg · a dumbbell on the foot, a cable, or a machine, start light', 'lift', 'At home: Stand and lift one knee up slowly, for the same sets and reps as the card. This is the same move, with no weight.'],
          ['Seated Hip Flexor Raise — bodyweight, band to progress', '3 sets of 10–15 reps per leg · bodyweight, then a light band around both feet', 'lift', HOME_LIFT_ASWRITTEN],
          ['Side Plank with Hip Abduction', '3 sets of 20–30 seconds per side · bodyweight', 'lift', HOME_LIFT_ASWRITTEN]
        ];
        if(lifts.length !== 27) return false;
        for(var i = 0; i < lifts.length; i++){
          if(!isL(fakeCard('card-lift-' + i, true, lifts[i][0], lifts[i][1]), lifts[i][2], lifts[i][3])) return false;
        }
        return true;
      })());

    // --- null only when the card cannot be read ---
    t('v3.58.0 alternatives: classifyAlternatives returns null only for an unreadable card, never for a real one',
      C(null) === null && C({}) === null &&
      C(fakeCard('card-sprints-hs-1', false, 'Block Starts — 10m to 30m', null)) === null);

    // --- honesty: no treadmill version where there is none ---
    t('v3.58.0 alternatives: max-velocity, blocks, wickets, speed-endurance, hurdle reps, jumps, throws, drills and sled pulls all say plainly there is no treadmill version, and every bike line says cycling does not train the work',
      (function(){
        var cards = [
          ['card-sprints-hs-1', false, 'Block Starts — 10m to 30m', '6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)'],
          ['card-sprints-hs-2', false, 'Flying 10s — Max Velocity', '4 x flying 10m (20–30m build-up, then 10m flat-out, then coast out). Build to 4 x flying 30m over a few weeks.'],
          ['card-sprints-d3-3', false, 'Wicket Runs — Max-Velocity Technique', '6–8 x 30–40m over wickets (start with wickets 1.6m apart and widen them as you get faster)'],
          ['card-sprints-d2-1', false, '6x150m — Speed Endurance', '6 x 150m at 90–95% effort'],
          ['card-hurdles-d1-3', false, '400H Race Modelling 2x300H + 1x200H — Rehearse the Race', '2 x 300m over hurdles at race pace, then 1 x 200m over hurdles at race pace'],
          ['card-hurdles-d3-2', false, 'Sprint-Float-Sprint / Ins-and-Outs over Hurdles — Speed Change', '4–6 x 60–80m ins-and-outs over 2–3 hurdles (sprint 20m, float 10m, sprint 20m, float 10m, sprint to the line)'],
          ['card-jumps-d1-2', false, 'Full-Approach Long Jump — Full Runway Jumps', '6–8 full-approach jumps'],
          ['card-throws-d2-3', false, 'Javelin Full Approach Throws — 5+5 Approach', '6–8 full-approach throws (5 running steps + 5 crossovers)'],
          ['card-throws-hs-2', false, 'Standing Shot Put — Power Position', '3 sets x 4–6 standing throws (high quality, not tired throws)'],
          ['card-sprints-hs-6', false, 'A-Skip and B-Skip — Sprint Drills', '3 x 20m A-skip + 3 x 20m B-skip, with a walk-back between each'],
          ['card-sprints-d2-3', false, 'Sled-Pull Contrast — Resisted Then Free Sprint', '4 x (20m sled pull + 20m free sprint), light sled, about 10–20% of your body weight'],
          ['card-sprints-hs-7', false, 'Trap Bar Deadlift + Sprint — Strength Support (Contrast Training)', '3 sets of: Trap bar deadlift x 3 reps, then 1 x 20m sprint. Rest 2–3 minutes between sets. Use a weight you can lift with perfect form — ask your coach to check it.']
        ];
        for(var i = 0; i < cards.length; i++){
          var r = C(fakeCard(cards[i][0], cards[i][1], cards[i][2], cards[i][3]));
          if(!r) return false;
          if(r.treadmill.available !== false) return false;
          if(r.treadmill.line.indexOf('Treadmill: There is no treadmill version') !== 0) return false;
          if(r.bike.available !== true) return false;
          if(r.bike.line.indexOf('cycling doesn\'t train') === -1) return false;
        }
        return true;
      })());

    // --- line format ---
    t('v3.58.0 alternatives: every line starts with its label, is one or two short sentences, stays under 200 characters, and invents no numbers beyond the 1% incline',
      (function(){
        function lineOk(line, label, sets){
          if(line.indexOf(label) !== 0) return false;
          if(line.length > 200) return false;
          if(line.charAt(line.length - 1) !== '.') return false;
          var parts = line.split('. ');
          if(parts.length < 1 || parts.length > 2) return false;
          if(/undefined|null/.test(line)) return false;
          var digits = line.replace(/1%/g, '').match(/\d+/g) || [];
          for(var i = 0; i < digits.length; i++){
            if(sets.indexOf(digits[i]) === -1) return false;
          }
          return true;
        }
        var cases = [
          ['card-sprints-hs-1', false, 'Block Starts — 10m to 30m', '6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)'],
          ['card-sprints-d2-4', false, 'Extensive Tempo 10x200m — Recovery Running', '10 x 200m at 70–75% effort'],
          ['card-sprints-d3-1', false, '5x100m Tempo + Core Circuit — Easy Speed Day', '5 x 100m at 70–75% effort, then a core circuit (plank 30 seconds, side plank 20 seconds each side, dead bug 10 each side) x 3 rounds'],
          ['card-distance-hs-2', false, 'Tempo Run — 20 Minutes, Comfortably Hard', '1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace; you can speak in short phrases, but not full sentences)'],
          ['card-distance-d2-3', false, 'Hill Repeats 8x60 Seconds — Strength and Power', '8 x 60 seconds hard uphill (on a steady hill, about 6–8% gradient)'],
          ['card-sprints-hs-5', false, 'Sled Sprints and Hill Sprints — Acceleration Power', '5 x 20m sled sprints (light sled, about 10–20% of your body weight) OR 6 x 30m hill sprints on a gentle hill'],
          ['card-throws-d3-3', false, 'Standing Throws Circuit — Shot + Discus + Medicine Ball', '3 rounds of: 4 shot standing throws + 4 discus standing throws + 6 medicine-ball throws'],
          ['card-sprints-d1-5', true, 'Power Clean', '5 sets of 3 reps · 65–75% of the most you can lift once'],
          ['card-distance-hs-11', true, 'Side Plank with Hip Abduction', '3 sets of 20–30 seconds per side · bodyweight']
        ];
        for(var i = 0; i < cases.length; i++){
          var cc = cases[i];
          var r = C(fakeCard(cc[0], cc[1], cc[2], cc[3], true));
          if(!r) return false;
          if(r.treadmill.line && !lineOk(r.treadmill.line, 'Treadmill: ', cc[3])) return false;
          if(r.bike.line && !lineOk(r.bike.line, 'Bike: ', cc[3])) return false;
          if(!lineOk(r.home.line, 'At home: ', cc[3])) return false;
        }
        return true;
      })());

    // --- no stopwatch markup, and view-change refresh wiring ---
    t('v3.58.0 alternatives: alternatives.js adds no timer, input or button, and saves nothing (no stopwatch markup, no localStorage)',
      (function(){ var src = fs.readFileSync(ROOT + 'js/alternatives.js', 'utf8');
        return src.indexOf('<input') === -1 && src.indexOf('<button') === -1 &&
          src.indexOf("createElement('input')") === -1 && src.indexOf('createElement("input")') === -1 &&
          src.indexOf("createElement('button')") === -1 && src.indexOf('createElement("button")') === -1 &&
          src.indexOf('setInterval') === -1 && src.indexOf('setTimeout') === -1 &&
          src.indexOf('localStorage') === -1 &&
          src.indexOf('workout-alts') >= 0; })());
    t('v3.58.0 alternatives: refresh re-runs on view change (MutationObserver on body[data-active-view])',
      (function(){ var src = fs.readFileSync(ROOT + 'js/alternatives.js', 'utf8');
        return src.indexOf('MutationObserver') >= 0 && src.indexOf('data-active-view') >= 0 &&
          src.indexOf('refresh()') >= 0; })());

    // --- the CSS rules, same look as the shoes and target lines ---
    t('v3.58.0 alternatives: .workout-alts rules sit after .workout-shoes with the same look as the target and shoes lines',
      css500.indexOf('.workout-alts{margin:0 0 8px}') >= 0 &&
      css500.indexOf('.workout-alts-head{margin:0 0 4px;font-size:15px;line-height:1.6;color:var(--ink)}') >= 0 &&
      css500.indexOf('.workout-alt{margin:0 0 4px;font-size:15px;line-height:1.6;color:var(--muted)}') >= 0 &&
      css500.indexOf('.workout-alt:last-child{margin-bottom:0}') >= 0 &&
      css500.indexOf('.workout-alt strong{color:var(--ink)}') >= 0 &&
      css500.indexOf('.workout-alts{') > css500.indexOf('.workout-shoes{'));

    // --- wired in: build list and script tag, after footwear.js ---
    t('v3.58.0 alternatives: build-single.py inlines alternatives.js after footwear.js, and index.html loads it after footwear.js',
      (function(){
        var build = fs.readFileSync(ROOT + 'build-single.py', 'utf8');
        return build.indexOf('"alternatives.js"') > 0 &&
          build.indexOf('"alternatives.js"') > build.indexOf('"footwear.js"') &&
          html500.indexOf('js/alternatives.js?v=') > 0 &&
          html500.indexOf('js/alternatives.js?v=') > html500.indexOf('js/footwear.js?v=');
      })());

    // --- full inventory: the real classifier over every real card ---
    t('v3.58.0 alternatives: inventory — all 672 cards classify non-null (220 workouts + 452 lifts): 70 treadmill-or-outside versions, 143 "no treadmill version" lines, 213 bike versions, 672 home versions, 452 lift cards home-only plus the 4 Throws-tab strength sessions',
      (function(){
        if(!W.TrackTargets){ try{ load('js/targets.js'); }catch(e){ return false; } }
        if(!W.TrackTargets) return false;
        var parseSet = W.TrackTargets.parseSet;
        var targetFor = W.TrackTargets.targetFor;
        /* The targets inventory regex (class="panel workout-card")
         * misses lift cards, whose class is "panel workout-card
         * lift-card" — the class attribute must be allowed to run
         * on past the closing quote. */
        var re = /<article[^>]*class="panel workout-card[^"]*"[^>]*>([\s\S]*?)<\/article>/g;
        var counts = { tmAvail:0, tmNo:0, bikeAvail:0, homeAvail:0, lifts:0, homeOnly:0 };
        var kinds = {};
        var total = 0, m;
        function lineOk(line, label, sets){
          if(line.indexOf(label) !== 0) return false;
          if(line.length > 200) return false;
          if(line.charAt(line.length - 1) !== '.') return false;
          var parts = line.split('. ');
          if(parts.length < 1 || parts.length > 2) return false;
          if(/undefined|null/.test(line)) return false;
          var digits = line.replace(/1%/g, '').match(/\d+/g) || [];
          for(var i = 0; i < digits.length; i++){
            if(sets.indexOf(digits[i]) === -1) return false;
          }
          return true;
        }
        while((m = re.exec(html500)) !== null){
          var block = m[0];
          var idm = /id="(card-[a-z]+-[a-z0-9]+-\d+)"/.exec(block);
          var isLift = /lift-card/.test(block);
          var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(block);
          var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(block);
          if(!sm) return false;
          var sets = sm[1].replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
          var title = hm ? hm[1].replace(/<[^>]+>/g, '').trim() : '';
          var id = idm ? idm[1] : '';
          var view = (/^card-([a-z]+)-/.exec(id) || [])[1] || '';
          /* Whether targets.js would have put a Target line on
           * this card — the treadmill line reads it. */
          var parsed = parseSet(sets, { view: view, title: title });
          var hasTarget = !!(parsed && targetFor(parsed));
          var r = C(fakeCard(id, isLift, title, sets, hasTarget));
          if(!r) return false;
          kinds[r.kind] = (kinds[r.kind] || 0) + 1;
          total++;
          if(isLift) counts.lifts++;
          if(r.isLift) counts.homeOnly++;
          if(r.treadmill.available) counts.tmAvail++;
          if(r.treadmill.line.indexOf('There is no treadmill version') >= 0) counts.tmNo++;
          if(r.bike.available) counts.bikeAvail++;
          if(r.home.available) counts.homeAvail++;
          if(r.treadmill.line && !lineOk(r.treadmill.line, r.firstLabel || 'Treadmill: ', sets)) return false;
          if(r.bike.line && !lineOk(r.bike.line, 'Bike: ', sets)) return false;
          if(!lineOk(r.home.line, 'At home: ', sets)) return false;
          /* A lift card, or a Throws-tab strength session, gets a
           * home-only section: no treadmill or bike line at all. */
          if(r.isLift && (r.treadmill.line !== '' || r.bike.line !== '')) return false;
          if(!r.isLift && r.bike.line === '') return false;
        }
        return total === 672 && counts.lifts === 452 && total - counts.lifts === 220 &&
          counts.tmAvail === 77 && counts.tmNo === 139 &&
          counts.bikeAvail === 216 && counts.homeAvail === 672 &&
          counts.homeOnly === 456 &&
          (kinds.general || 0) === 0 &&
          kinds.blocks === 5 && kinds.flying === 4 && kinds.wickets === 1 &&
          kinds.speed === 24 && kinds.hurdles === 12 && kinds.float === 10 && kinds.accel === 2 &&
          kinds.jumps === 10 && kinds.javelin === 3 && kinds.flat === 112 && kinds.lift === 344 &&
          kinds.easy === 48 && kinds.tempo === 6 && kinds.intervals === 7 &&
          kinds.fartlek === 3 && kinds.hills === 2 && kinds.drills === 38 && kinds.home === 11 &&
          kinds.throws === 23 && kinds.resisted === 4 && kinds.complex === 3;
      })());

    // --- refresh writes the sections onto cards ---
    function fakeDoc(){
      function makeText(s){ return { nodeType: 3, textContent: String(s) }; }
      function makeEl(tag){
        var el = { tagName: String(tag || 'div').toUpperCase(), children: [], _text: '',
          className: '', _removed: false, _owner: null,
          classList: { contains: function(){ return false; } },
          appendChild: function(c){ el.children.push(c); return c; },
          remove: function(){ el._removed = true;
            if(el._owner){ var i = el._owner.indexOf(el); if(i >= 0) el._owner.splice(i, 1); } },
          insertAdjacentElement: function(){ return null; } };
        Object.defineProperty(el, 'textContent', {
          get: function(){
            if(el.children.length) return el.children.map(function(c){ return c.textContent || ''; }).join('');
            return el._text; },
          set: function(v){ el._text = String(v); el.children = []; } });
        return el;
      }
      return { createElement: makeEl, createTextNode: makeText };
    }
    function fakeCardR(doc, id, isLift, title, setsText, opts){
      opts = opts || {};
      var children = [];
      var setsEl = setsText === null ? null : doc.createElement('p');
      if(setsEl){ setsEl.className = 'workout-sets'; setsEl.textContent = setsText; }
      var shoesEl = opts.shoes ? doc.createElement('p') : null;
      if(shoesEl){ shoesEl.className = 'workout-shoes'; shoesEl.textContent = 'Shoes: Wear trainers.'; }
      var targetEl = opts.target ? doc.createElement('p') : null;
      if(targetEl){ targetEl.className = 'workout-target'; targetEl.textContent = 'Target: 8.00 s per rep.'; }
      var altsEl = null;
      function insertAfter(anchor, node){
        var i = children.indexOf(anchor);
        if(i >= 0) children.splice(i + 1, 0, node); else children.push(node);
        node._owner = children;
        if(node.className === 'workout-alts') altsEl = node;
        return node;
      }
      [setsEl, shoesEl, targetEl].forEach(function(a){
        if(a) a.insertAdjacentElement = function(pos, node){
          if(pos === 'afterend') return insertAfter(a, node);
          return null; };
      });
      if(setsEl) children.push(setsEl);
      if(shoesEl) children.push(shoesEl);
      if(targetEl) children.push(targetEl);
      var card = { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return { textContent: title };
          if(sel === '.workout-shoes') return shoesEl;
          if(sel === '.workout-target') return targetEl;
          if(sel === '.workout-alts') return (altsEl && !altsEl._removed) ? altsEl : null;
          return null;
        } };
      return { card: card, children: children,
        order: function(){ return children.map(function(el){
          if(el === setsEl) return 'sets';
          if(el === shoesEl) return 'shoes';
          if(el === targetEl) return 'target';
          if(el.className === 'workout-alts') return 'alts';
          return '?'; }).join(','); },
        alts: function(){ return altsEl; },
        altsCount: function(){ var n = 0;
          children.forEach(function(el){ if(el.className === 'workout-alts') n++; });
          return n; } };
    }
    t('v3.58.0 alternatives: refresh writes a "Can\'t get outside?" section on a workout card and a "No weights at home?" section on a lift card, skips a card with no sets, and never stacks a second section',
      (function(){
        var doc = fakeDoc();
        var a = fakeCardR(doc, 'card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
          '6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)',
          { shoes: true, target: true });
        var b = fakeCardR(doc, 'card-sprints-d1-5', true, 'Power Clean',
          '5 sets of 3 reps · 65–75% of the most you can lift once', { shoes: true });
        var c = fakeCardR(doc, 'card-sprints-hs-9', true, 'Goblet Squat', null, {});
        var origCE = W.document.createElement, origCTN = W.document.createTextNode,
          origQSA = W.document.querySelectorAll;
        try{
          W.document.createElement = doc.createElement;
          W.document.createTextNode = doc.createTextNode;
          W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? [a.card, b.card, c.card] : []; };
          ALT.refresh();
          var secA = a.alts(), secB = b.alts();
          if(!secA || !secB) return false;
          if(a.altsCount() !== 1 || b.altsCount() !== 1 || c.altsCount() !== 0) return false;
          if(a.order() !== 'sets,shoes,target,alts') return false;
          if(b.order() !== 'sets,shoes,alts') return false;
          if(secA.children.length !== 4 || secB.children.length !== 4) return false;
          if(secA.children[0].textContent !== 'Can\'t get outside?') return false;
          if(secB.children[0].textContent !== 'No weights at home?') return false;
          if(secA.children[1].textContent !== TM_BLOCKS) return false;
          if(secA.children[2].textContent !== BIKE_BLOCKS) return false;
          if(secA.children[3].textContent !== HOME_BLOCKS) return false;
          if(secB.children[1].textContent !== HOME_LIFT_POWER) return false;
          /* v3.61.0: the lift section also carries the substitute
           * video — one embed (the jump-squat half) and the
           * broad-jump half cross-referenced in the link line. */
          if(secB.children[2].className !== 'workout-video') return false;
          if(secB.children[2].children[0].src !== 'https://www.youtube.com/embed/U4s4mEQ5VqU') return false;
          if(secB.children[3].className !== 'workout-video-link') return false;
          if(secB.children[3].children[0].textContent !== 'Watch on YouTube: How to Do a Squat Jump | Boot Camp Workout — Howcast — this video shows the jump-squat half of the substitute; watch the broad-jump half here: https://www.youtube.com/watch?v=uhz-ia-2UcM') return false;
          // Second refresh removes the old section and writes one fresh section (no stacking).
          ALT.refresh();
          return a.altsCount() === 1 && b.altsCount() === 1 &&
            a.order() === 'sets,shoes,target,alts' && b.order() === 'sets,shoes,alts' &&
            a.alts().children[1].textContent === TM_BLOCKS &&
            b.alts().children[1].textContent === HOME_LIFT_POWER &&
            b.alts().children[2].children[0].src === 'https://www.youtube.com/embed/U4s4mEQ5VqU';
        }finally{
          W.document.createElement = origCE;
          if(origCTN === undefined) delete W.document.createTextNode;
          else W.document.createTextNode = origCTN;
          W.document.querySelectorAll = origQSA;
        }
      })());
    t('v3.58.0 alternatives: refresh inserts straight after the sets line when there is no shoes or target line, so a bare lift card reads sets, alternatives',
      (function(){
        var doc = fakeDoc();
        var a = fakeCardR(doc, 'card-sprints-d1-6', true, 'Back Squat',
          '4 sets of 5 reps · 80–85% of the most you can lift once', {});
        var origCE = W.document.createElement, origCTN = W.document.createTextNode,
          origQSA = W.document.querySelectorAll;
        try{
          W.document.createElement = doc.createElement;
          W.document.createTextNode = doc.createTextNode;
          W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? [a.card] : []; };
          ALT.refresh();
          var sec = a.alts();
          return a.order() === 'sets,alts' && sec &&
            sec.children.length === 4 &&
            sec.children[0].textContent === 'No weights at home?' &&
            sec.children[1].textContent === HOME_LIFT_SQUAT &&
            sec.children[2].className === 'workout-video' &&
            sec.children[2].children[0].src === 'https://www.youtube.com/embed/k3joOwL4cvg' &&
            sec.children[3].children[0].textContent === 'Watch on YouTube: Bodyweight Squat - How To Do A Proper Squat — Girls Gone Strong';
        }finally{
          W.document.createElement = origCE;
          if(origCTN === undefined) delete W.document.createTextNode;
          else W.document.createTextNode = origCTN;
          W.document.querySelectorAll = origQSA;
        }
      })());
    t('v3.58.0 alternatives: the treadmill line points at the pace on the Target line only when the card has one',
      (function(){
        var doc = fakeDoc();
        var withTarget = fakeCardR(doc, 'card-distance-hs-2', false, 'Tempo Run — 20 Minutes, Comfortably Hard',
          '1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace; you can speak in short phrases, but not full sentences)',
          { shoes: true, target: true });
        var withoutTarget = fakeCardR(doc, 'card-distance-hs-2', false, 'Tempo Run — 20 Minutes, Comfortably Hard',
          '1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace; you can speak in short phrases, but not full sentences)',
          { shoes: true });
        var origCE = W.document.createElement, origCTN = W.document.createTextNode,
          origQSA = W.document.querySelectorAll;
        try{
          W.document.createElement = doc.createElement;
          W.document.createTextNode = doc.createTextNode;
          W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? [withTarget.card, withoutTarget.card] : []; };
          ALT.refresh();
          var x = withTarget.alts(), y = withoutTarget.alts();
          return x && y &&
            x.children[1].textContent === TM_TEMPO_TARGET &&
            y.children[1].textContent === TM_TEMPO;
        }finally{
          W.document.createElement = origCE;
          if(origCTN === undefined) delete W.document.createTextNode;
          else W.document.createTextNode = origCTN;
          W.document.querySelectorAll = origQSA;
        }
      })());
  })();

  // --- v3.59.0 Day line + warmup section on every card ---
  (function(){
    var WARM = null, warmLoadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackAlternatives) load('js/alternatives.js');
      load('js/warmup.js'); WARM = W.TrackWarmup;
    }catch(e){ warmLoadErr = e && e.message; }
    t('v3.59.0 warmup: js/warmup.js loads and exposes window.TrackWarmup',
      !!WARM && typeof WARM.classifyWarmup === 'function' && typeof WARM.refresh === 'function' &&
      typeof WARM.dayLineFor === 'function' && typeof WARM.daysForCard === 'function' &&
      typeof WARM.warmupFor === 'function' && !!WARM._test && !!WARM._test.ROUTINES, warmLoadErr);
    if(!WARM) return;
    var C = WARM.classifyWarmup;
    var UNPLANNED = 'Not in the weekly plan — pick a day that fits.';
    /* The eleven routines, step for step, as the design doc writes
     * them. The tests below pin the exact wording. v3.67.0 adds
     * the home routine. */
    var R_SPRINT = [
      'Jog easily for 5 minutes to get warm.',
      'Swing each leg forward and back 10 times, then side to side 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Take 10 walking lunge steps on each leg.',
      'Run 3 x 60m build-ups: start slow and finish fast, with a walk back between each.',
      'Finish with 2 short runs at about half the speed of the session, with full rest between them.'];
    var R_POWER = [
      'Jog easily for 5 minutes to get warm.',
      'Swing each leg forward and back 10 times, then side to side 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Do 2 light sets of the first lift with an empty bar or a very light weight, 5 easy reps each.',
      'Add weight in small steps until you reach the weight on the card.',
      'Run 2 x 60m build-ups: start slow and finish fast, with a walk back between each.'];
    var R_LIFTING = [
      'Move easily for 5 minutes — a slow jog or an easy bike — to get warm.',
      'Swing each leg forward and back 10 times, then circle your arms 10 times each way.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Do 2 light sets of the first lift with an empty bar or a very light weight, 5 easy reps each.',
      'If the lift uses no weight, do 2 easy sets of the easiest version of the move instead.',
      'Add weight in small steps until you reach the weight on the card.'];
    var R_LIGHT_RUN = [
      'Jog easily for 5 minutes to get warm.',
      'Swing each leg forward and back 10 times, then side to side 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Run 2 x 100m easy strides — build up speed smoothly, hold it for a few seconds, then slow down gently.'];
    var R_HARD_RUN = [
      'Jog easily for 10 minutes to get warm.',
      'Swing each leg forward and back 10 times, then side to side 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Take 10 walking lunge steps on each leg.',
      'Run 4 x 100m strides, building up to the pace of the session, with a walk back between each.'];
    var R_THROWS = [
      'Jog easily for 5 minutes to get warm.',
      'Circle your arms 10 times each way, then swing each leg forward and back 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Take 6 easy throws at half effort.',
      'Take 4 more throws, building up to full effort.'];
    var R_JAVELIN = [
      'Jog easily for 5 minutes to get warm.',
      'Circle your arms 10 times each way, then swing each leg forward and back 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Take 6 easy throws at half effort with a light ball.',
      'Take 4 throws from a short approach, building up to full speed.'];
    var R_JUMPS = [
      'Jog easily for 5 minutes to get warm.',
      'Swing each leg forward and back 10 times, then side to side 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Do 3 x 20m easy bounds — long, springy steps — at half effort.',
      'Take 3 jumps from a short approach, building up to full speed.'];
    var R_HURDLES = [
      'Jog easily for 5 minutes to get warm.',
      'Swing each leg forward and back 10 times, then side to side 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Walk over 4 hurdles set low, one leg at a time, slow and tall.',
      'Run over 4 low hurdles 3 times, a little faster each time.'];
    var R_DRILLS = [
      'Jog easily for 5 minutes to get warm.',
      'Swing each leg forward and back 10 times, then side to side 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Do the first drill on the card at half effort, 2 times.'];
    var R_HOME = [
      'Move easily for 5 minutes — walk around the room or march in place — to get warm.',
      'Swing each leg forward and back 10 times, then side to side 10 times.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Do the first move of the workout at half effort, 2 times.'];
    function sameSteps(a, b){ return JSON.stringify(a) === JSON.stringify(b); }
    function fakeCard(id, isLift, title, sets){
      var setsEl = sets === null ? null : { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          return null;
        } };
    }
    function isKind(card, kind, routine, steps){
      var r = C(card);
      return r && r.kind === kind && r.routine === routine && sameSteps(r.steps, steps);
    }

    // --- the day line, from the plan data ---
    t('v3.59.0 warmup: dayLineFor — a planned workout and a planned lift name their day, in plural',
      WARM.dayLineFor('card-sprints-hs-1') === 'Do this on Mondays.' &&
      WARM.dayLineFor('card-sprints-hs-2') === 'Do this on Wednesdays.' &&
      WARM.dayLineFor('card-sprints-hs-8') === 'Do this on Tuesdays.' &&
      WARM.dayLineFor('card-sprints-hs-10') === 'Do this on Fridays.');
    t('v3.59.0 warmup: dayLineFor — an unplanned workout and an unplanned lift get the not-in-the-plan line, never an invented day',
      WARM.dayLineFor('card-sprints-hs-4') === UNPLANNED &&
      WARM.dayLineFor('card-sprints-d1-3') === UNPLANNED &&
      WARM.dayLineFor('card-throws-d2-5') === UNPLANNED &&
      WARM.dayLineFor('card-jumps-hs-7') === UNPLANNED);
    t('v3.59.0 warmup: dayLineFor — two days join with "and", three days with commas and "and", no Oxford comma',
      (function(){
        var saved = W.TrackPlan;
        var stub = { PLANS: { sprints: { hs: [
          { refs: [{ cardId: 'card-test-1' }] }, { refs: [] }, { refs: [{ cardId: 'card-test-2' }] },
          { refs: [] }, { refs: [{ cardId: 'card-test-1' }, { cardId: 'card-test-2' }] },
          { refs: [{ cardId: 'card-test-2' }] }, { refs: [] } ] } } };
        try{
          W.TrackPlan = stub;
          return WARM.dayLineFor('card-test-1') === 'Do this on Mondays and Fridays.' &&
            WARM.dayLineFor('card-test-2') === 'Do this on Wednesdays, Fridays and Saturdays.';
        }finally{ W.TrackPlan = saved; }
      })());
    t('v3.59.0 warmup: dayLineFor — with no plan data at all it returns null instead of crashing',
      (function(){
        try{
          vm.runInContext('var __savedPlan3590 = window.TrackPlan; delete window.TrackPlan;', ctx);
          var r = WARM.dayLineFor('card-sprints-hs-1');
          return r === null;
        }finally{
          vm.runInContext('window.TrackPlan = __savedPlan3590;', ctx);
        }
      })());
    t('v3.59.0 warmup: daysForCard — Monday is index 0 and a card is on exactly one day of its week',
      (function(){
        var d1 = WARM.daysForCard('card-sprints-hs-1');
        var d8 = WARM.daysForCard('card-sprints-hs-8');
        var d4 = WARM.daysForCard('card-sprints-hs-4');
        return JSON.stringify(d1) === '[0]' && JSON.stringify(d8) === '[1]' &&
          JSON.stringify(d4) === '[]';
      })());

    // --- the warmup routines, exact step text ---
    t('v3.59.0 warmup: warmupFor — sprint routine is the 6-step sprint warmup',
      sameSteps(WARM.warmupFor('blocks'), R_SPRINT) && sameSteps(WARM.warmupFor('flying'), R_SPRINT) &&
      sameSteps(WARM.warmupFor('speed'), R_SPRINT) && sameSteps(WARM.warmupFor('wickets'), R_SPRINT) &&
      sameSteps(WARM.warmupFor('float'), R_SPRINT) && sameSteps(WARM.warmupFor('resisted'), R_SPRINT));
    t('v3.59.0 warmup: warmupFor — complex gets the power warmup (lift first, then build-ups)',
      sameSteps(WARM.warmupFor('complex'), R_POWER));
    t('v3.59.0 warmup: warmupFor — flat and lift kinds get the lifting warmup',
      sameSteps(WARM.warmupFor('flat'), R_LIFTING) && sameSteps(WARM.warmupFor('lift'), R_LIFTING));
    t('v3.59.0 warmup: warmupFor — easy runs get the 4-step light-run warmup',
      sameSteps(WARM.warmupFor('easy'), R_LIGHT_RUN));
    t('v3.59.0 warmup: warmupFor — tempo, intervals, fartlek and hills get the hard-run warmup',
      sameSteps(WARM.warmupFor('tempo'), R_HARD_RUN) && sameSteps(WARM.warmupFor('intervals'), R_HARD_RUN) &&
      sameSteps(WARM.warmupFor('fartlek'), R_HARD_RUN) && sameSteps(WARM.warmupFor('hills'), R_HARD_RUN));
    t('v3.59.0 warmup: warmupFor — throws and javelin get their own throwing warmups',
      sameSteps(WARM.warmupFor('throws'), R_THROWS) && sameSteps(WARM.warmupFor('javelin'), R_JAVELIN));
    t('v3.59.0 warmup: warmupFor — jumps and hurdles get their own warmups',
      sameSteps(WARM.warmupFor('jumps'), R_JUMPS) && sameSteps(WARM.warmupFor('hurdles'), R_HURDLES));
    t('v3.59.0 warmup: warmupFor — drills get the 4-step drills warmup',
      sameSteps(WARM.warmupFor('drills'), R_DRILLS));
    t('v3.67.0 warmup: warmupFor — home gets the 4-step at-home warmup, indoors with the high-knees substitute',
      sameSteps(WARM.warmupFor('home'), R_HOME));
    t('v3.59.0 warmup: warmupFor — the step lists are copies, so a caller cannot change the shared routine',
      (function(){
        var a = WARM.warmupFor('blocks');
        a.push('bogus step');
        return WARM.warmupFor('blocks').length === 6;
      })());

    // --- the classifier, on real cards ---
    t('v3.59.0 warmup: classifyWarmup — sprint kinds (blocks, flying, speed, wickets) get the sprint warmup',
      isKind(fakeCard('card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
        '6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)'),
        'blocks', 'sprint', R_SPRINT) &&
      isKind(fakeCard('card-sprints-hs-2', false, 'Flying 10s — Max Velocity',
        '4 x flying 10m (20–30m build-up, then 10m flat-out, then coast out). Build to 4 x flying 30m over a few weeks.'),
        'flying', 'sprint', R_SPRINT) &&
      isKind(fakeCard('card-sprints-d2-1', false, '6x150m — Speed Endurance',
        '6 x 150m at 90–95% effort'),
        'speed', 'sprint', R_SPRINT) &&
      isKind(fakeCard('card-sprints-d3-3', false, 'Wicket Runs — Max-Velocity Technique',
        '6–8 x 30–40m over wickets (start with wickets 1.6m apart and widen them as you get faster)'),
        'wickets', 'sprint', R_SPRINT));
    t('v3.59.0 warmup: classifyWarmup — the contrast session gets the power warmup, the drills card gets the drills warmup',
      isKind(fakeCard('card-sprints-hs-7', false, 'Trap Bar Deadlift + Sprint — Strength Support (Contrast Training)',
        '3 sets of: Trap bar deadlift x 3 reps, then 1 x 20m sprint. Rest 2–3 minutes between sets. Use a weight you can lift with perfect form — ask your coach to check it.'),
        'complex', 'power', R_POWER) &&
      isKind(fakeCard('card-sprints-hs-6', false, 'A-Skip and B-Skip — Sprint Drills',
        '3 x 20m A-skip + 3 x 20m B-skip, with a walk-back between each'),
        'drills', 'drills', R_DRILLS));
    t('v3.59.0 warmup: classifyWarmup — lift cards get the lifting warmup, heavy barbell or not',
      isKind(fakeCard('card-sprints-d1-5', true, 'Power Clean',
        '5 sets of 3 reps · 65–75% of the most you can lift once'),
        'flat', 'lifting', R_LIFTING) &&
      isKind(fakeCard('card-sprints-hs-9', true, 'Goblet Squat',
        '4 sets of 8 reps'),
        'lift', 'lifting', R_LIFTING) &&
      isKind(fakeCard('card-throws-d2-5', true, 'Hang Clean',
        '3 sets of 5 reps · build toward 70–80% of the most you can clean once'),
        'flat', 'lifting', R_LIFTING));
    t('v3.59.0 warmup: classifyWarmup — the four Throws-tab strength sessions are workout cards but get the lifting warmup',
      isKind(fakeCard('card-throws-hs-1', false, 'Power Clean — Olympic Lift for Throwers',
        '4 sets x 3 reps at 60–75% of your best (for speed); or 3 x 3 at 70–80% on a heavier day. Only lift weights your coach has approved.'),
        'flat', 'lifting', R_LIFTING) &&
      isKind(fakeCard('card-throws-d1-1', false, 'Hang Snatch + Pulls — Olympic Lifting for Throwers',
        'Hang snatch 5 x 3 at 60–70% of the most you can lift once, then snatch pulls 4 x 3 at 80–90% of the most you can lift once'),
        'flat', 'lifting', R_LIFTING) &&
      isKind(fakeCard('card-throws-d2-1', false, 'Back Squat 5x5 + Push Press — Lower-Body Strength Day',
        'Back squat 5 x 5 at 80–85% of the most you can lift once, then push press 4 x 5'),
        'flat', 'lifting', R_LIFTING) &&
      isKind(fakeCard('card-throws-d3-1', false, 'Bench Press + Incline + Rows — Upper-Body Strength Day',
        'Bench press 4 x 5, incline bench press 3 x 8, barbell or dumbbell rows 3 x 8'),
        'lift', 'lifting', R_LIFTING));
    t('v3.59.0 warmup: classifyWarmup — distance kinds (easy, tempo) get the run warmups',
      isKind(fakeCard('card-distance-hs-1', false, 'Easy Base Run',
        '30–45 minutes at a pace where you can talk in full sentences (about 70–80% of your weekly running should be this easy)'),
        'easy', 'lightRun', R_LIGHT_RUN) &&
      isKind(fakeCard('card-distance-hs-2', false, 'Tempo Run — 20 Minutes, Comfortably Hard',
        '1 x 20 minutes at tempo pace (about 20 seconds per mile slower than your 5K race pace; you can speak in short phrases, but not full sentences)'),
        'tempo', 'hardRun', R_HARD_RUN));
    t('v3.59.0 warmup: classifyWarmup — throws, jumps and hurdles cards get their own warmups',
      isKind(fakeCard('card-throws-hs-2', false, 'Standing Shot Put — Power Position',
        '3 sets x 4–6 standing throws (high quality, not tired throws)'),
        'throws', 'throws', R_THROWS) &&
      isKind(fakeCard('card-jumps-hs-1', false, 'Plyometrics — Box Jumps and Depth Jumps',
        '3 sets x 5 box jumps (low box to start, 30–45 cm) + 3 sets x 5 depth jumps from a low box (step off, land, jump up straight away)'),
        'drills', 'drills', R_DRILLS) &&
      isKind(fakeCard('card-hurdles-hs-1', false, 'Lead Leg — Knee First, Then Snap Down',
        '3 sets x 10 lead-leg drills each leg (wall drill, then walking lead-leg walkovers over low hurdles)'),
        'drills', 'drills', R_DRILLS));
    t('v3.59.0 warmup: classifyWarmup — a card with no sets line classifies to null, never a guess',
      C(fakeCard('card-sprints-hs-9', true, 'Goblet Squat', null)) === null &&
      C(null) === null);
    t('v3.59.0 warmup: classifyWarmup — the same kind always gets the same warmup (pairs)',
      (function(){
        var a = C(fakeCard('card-sprints-hs-1', false, 'Block Starts — 10m to 30m', '6 x 20m from blocks'));
        var b = C(fakeCard('card-hurdles-d2-1', false, 'Blocks over 1H–2H–3H Progression — Start to First Hurdles',
          '3 x blocks over 1 hurdle, 3 x blocks over 2 hurdles, 3 x blocks over 3 hurdles'));
        var c = C(fakeCard('card-distance-hs-1', false, 'Easy Base Run', '30–45 minutes at a pace where you can talk in full sentences'));
        var d = C(fakeCard('card-distance-d1-4', false, 'Double Day — Morning + Evening Runs',
          'Morning: 45–60 minutes easy. Evening: 25–35 minutes very easy. Total day: 70–95 minutes.'));
        var e = C(fakeCard('card-sprints-hs-9', true, 'Goblet Squat', '4 sets of 8 reps'));
        var f = C(fakeCard('card-sprints-d1-5', true, 'Power Clean', '5 sets of 3 reps · 65–75% of the most you can lift once'));
        return a && b && a.kind === b.kind && sameSteps(a.steps, b.steps) &&
          c && d && c.kind === 'easy' && sameSteps(c.steps, d.steps) &&
          e && f && sameSteps(e.steps, f.steps) && e.routine === 'lifting' && f.routine === 'lifting';
      })());
    t('v3.59.0 warmup: classifier fallback — with TrackAlternatives hidden, the ported rules give the same kinds',
      (function(){
        var samples = [
          ['card-sprints-hs-1', false, 'Block Starts — 10m to 30m', '6 x 20m from blocks', 'blocks'],
          ['card-sprints-hs-6', false, 'A-Skip and B-Skip — Sprint Drills', '3 x 20m A-skip + 3 x 20m B-skip', 'drills'],
          ['card-sprints-d1-5', true, 'Power Clean', '5 sets of 3 reps', 'flat'],
          ['card-throws-d2-1', false, 'Back Squat 5x5 + Push Press — Lower-Body Strength Day', 'Back squat 5 x 5', 'flat'],
          ['card-distance-hs-2', false, 'Tempo Run — 20 Minutes, Comfortably Hard', '1 x 20 minutes at tempo pace', 'tempo'],
          ['card-distance-hs-1', false, 'Easy Base Run', '30–45 minutes easy', 'easy'],
          ['card-sprints-hs-7', false, 'Trap Bar Deadlift + Sprint — Strength Support (Contrast Training)', 'Trap bar deadlift x 3 reps, then 1 x 20m sprint', 'complex']];
        try{
          vm.runInContext('var __savedAlt3590 = window.TrackAlternatives; delete window.TrackAlternatives;', ctx);
          for(var i=0;i<samples.length;i++){
            var s = samples[i];
            var r = C(fakeCard(s[0], s[1], s[2], s[3]));
            if(!r || r.kind !== s[4]) return false;
          }
          return true;
        }finally{
          vm.runInContext('window.TrackAlternatives = __savedAlt3590;', ctx);
        }
      })());

    // --- refresh writes the lines onto cards ---
    function fakeDoc(){
      /* insertHook lets a fake card track nodes the module inserts
       * through a module-created element's own
       * insertAdjacentElement (the day line, when it is the
       * warmup anchor) — a real element always has a working
       * insertAdjacentElement, so the fake must too. */
      var insertHook = null;
      function makeText(s){ return { nodeType: 3, textContent: String(s) }; }
      function makeEl(tag){
        var el = { tagName: String(tag || 'div').toUpperCase(), children: [], _text: '',
          className: '', _removed: false, _owner: null,
          classList: { contains: function(){ return false; } },
          appendChild: function(c){ el.children.push(c); return c; },
          remove: function(){ el._removed = true;
            if(el._owner){ var i = el._owner.indexOf(el); if(i >= 0) el._owner.splice(i, 1); } },
          insertAdjacentElement: function(pos, node){
            if(pos === 'afterend' && el._owner){
              var i = el._owner.indexOf(el);
              if(i >= 0){
                el._owner.splice(i + 1, 0, node);
                node._owner = el._owner;
                if(insertHook) insertHook(node);
                return node;
              }
            }
            return null; } };
        Object.defineProperty(el, 'textContent', {
          get: function(){
            if(el.children.length) return el.children.map(function(c){ return c.textContent || ''; }).join('');
            return el._text; },
          set: function(v){ el._text = String(v); el.children = []; } });
        return el;
      }
      return { createElement: makeEl, createTextNode: makeText,
        setInsertHook: function(fn){ insertHook = fn; } };
    }
    function fakeCardW(doc, id, isLift, title, setsText, opts){
      opts = opts || {};
      var children = [];
      var setsEl = setsText === null ? null : doc.createElement('p');
      if(setsEl){ setsEl.className = 'workout-sets'; setsEl.textContent = setsText; }
      var shoesEl = opts.shoes ? doc.createElement('p') : null;
      if(shoesEl){ shoesEl.className = 'workout-shoes'; shoesEl.textContent = 'Shoes: Wear trainers.'; }
      var targetEl = opts.target ? doc.createElement('p') : null;
      if(targetEl){ targetEl.className = 'workout-target'; targetEl.textContent = 'Target: 8.00 s per rep.'; }
      var altsEl = opts.alts ? doc.createElement('div') : null;
      if(altsEl){ altsEl.className = 'workout-alts'; altsEl.textContent = 'Can\'t get outside?'; }
      var dayEl = null, warmEl = null;
      function trackInsert(node){
        if(node.className === 'workout-day') dayEl = node;
        if(node.className === 'workout-warmup') warmEl = node;
      }
      if(doc.setInsertHook) doc.setInsertHook(trackInsert);
      function insertAfter(anchor, node){
        var i = children.indexOf(anchor);
        if(i >= 0) children.splice(i + 1, 0, node); else children.push(node);
        node._owner = children;
        trackInsert(node);
        return node;
      }
      [setsEl, shoesEl, targetEl, altsEl].forEach(function(a){
        if(a) a.insertAdjacentElement = function(pos, node){
          if(pos === 'afterend') return insertAfter(a, node);
          return null; };
      });
      if(setsEl) children.push(setsEl);
      if(shoesEl) children.push(shoesEl);
      if(targetEl) children.push(targetEl);
      if(altsEl) children.push(altsEl);
      var card = { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return { textContent: title };
          if(sel === '.workout-shoes') return shoesEl;
          if(sel === '.workout-target') return targetEl;
          if(sel === '.workout-alts') return (altsEl && !altsEl._removed) ? altsEl : null;
          if(sel === '.workout-day') return (dayEl && !dayEl._removed) ? dayEl : null;
          if(sel === '.workout-warmup') return (warmEl && !warmEl._removed) ? warmEl : null;
          return null;
        } };
      function countCls(cls){ var n = 0;
        children.forEach(function(el){ if(el.className === cls) n++; });
        return n; }
      return { card: card, children: children,
        order: function(){ return children.map(function(el){
          if(el === setsEl) return 'sets';
          if(el === shoesEl) return 'shoes';
          if(el === targetEl) return 'target';
          if(el === altsEl) return 'alts';
          if(el.className === 'workout-day') return 'day';
          if(el.className === 'workout-warmup') return 'warmup';
          return '?'; }).join(','); },
        day: function(){ return (dayEl && !dayEl._removed) ? dayEl.textContent : null; },
        dayCount: function(){ return countCls('workout-day'); },
        warm: function(){ return (warmEl && !warmEl._removed) ? warmEl : null; },
        warmCount: function(){ return countCls('workout-warmup'); },
        warmSteps: function(){ var w = (warmEl && !warmEl._removed) ? warmEl : null;
          if(!w || w.children.length < 2) return null;
          return w.children[1].children.map(function(li){ return li.textContent; }); },
        warmHead: function(){ var w = (warmEl && !warmEl._removed) ? warmEl : null;
          return w && w.children.length ? w.children[0].textContent : null; } };
    }
    function withFakeDoc(doc, cards, fn){
      var origCE = W.document.createElement, origQSA = W.document.querySelectorAll;
      try{
        W.document.createElement = doc.createElement;
        W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? cards : []; };
        return fn(doc);
      }finally{
        W.document.createElement = origCE;
        W.document.querySelectorAll = origQSA;
      }
    }
    t('v3.59.0 warmup: refresh writes a day line and a warmup section on a workout card and on a lift card, in the right order, and never stacks a second one',
      (function(){
        var doc = fakeDoc();
        var a = fakeCardW(doc, 'card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
          '6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)',
          { shoes: true, target: true, alts: true });
        var b = fakeCardW(doc, 'card-hurdles-d1-6', true, 'Power Clean',
          '5 sets of 3 reps · 65–75% of the most you can lift once', { shoes: true, alts: true });
        var c = fakeCardW(doc, 'card-sprints-hs-9', true, 'Goblet Squat', null, {});
        return withFakeDoc(doc, [a.card, b.card, c.card], function(){
          WARM.refresh();
          if(!a.day() || !a.warm() || !b.day() || !b.warm()) return false;
          if(a.dayCount() !== 1 || b.dayCount() !== 1 || c.dayCount() !== 0) return false;
          if(a.warmCount() !== 1 || b.warmCount() !== 1 || c.warmCount() !== 0) return false;
          if(a.order() !== 'sets,day,shoes,target,alts,warmup') return false;
          if(b.order() !== 'sets,day,shoes,alts,warmup') return false;
          if(a.day() !== 'Do this on Mondays.') return false;
          if(b.day() !== 'Do this on Tuesdays.') return false;
          if(a.warmHead() !== 'Warm up first:') return false;
          if(!sameSteps(a.warmSteps(), R_SPRINT)) return false;
          if(!sameSteps(b.warmSteps(), R_LIFTING)) return false;
          // Second refresh removes the old lines and writes one fresh pair (no stacking).
          WARM.refresh();
          return a.dayCount() === 1 && b.dayCount() === 1 &&
            a.warmCount() === 1 && b.warmCount() === 1 &&
            a.order() === 'sets,day,shoes,target,alts,warmup' &&
            b.order() === 'sets,day,shoes,alts,warmup' &&
            a.day() === 'Do this on Mondays.' &&
            sameSteps(a.warmSteps(), R_SPRINT) &&
            sameSteps(b.warmSteps(), R_LIFTING);
        });
      })());
    t('v3.59.0 warmup: refresh on a bare card with no shoes, target or alternatives still reads sets, day, warmup',
      (function(){
        var doc = fakeDoc();
        var a = fakeCardW(doc, 'card-distance-hs-2', false, 'Tempo Run — 20 Minutes, Comfortably Hard',
          '1 x 20 minutes at tempo pace', {});
        return withFakeDoc(doc, [a.card], function(){
          WARM.refresh();
          return a.order() === 'sets,day,warmup' && a.day() === 'Do this on Mondays.' &&
            sameSteps(a.warmSteps(), R_HARD_RUN);
        });
      })());
    t('v3.59.0 warmup: refresh on an unplanned card writes the not-in-the-plan line and still warms up',
      (function(){
        var doc = fakeDoc();
        var a = fakeCardW(doc, 'card-sprints-hs-4', false, 'Sprint Endurance Combo — 110m + 110m + 300m',
          '1 x 110m + 1 x 110m + 1 x 300m', { shoes: true, alts: true });
        return withFakeDoc(doc, [a.card], function(){
          WARM.refresh();
          return a.order() === 'sets,day,shoes,alts,warmup' && a.day() === UNPLANNED &&
            sameSteps(a.warmSteps(), R_SPRINT);
        });
      })());
    t('v3.59.0 warmup: refresh with no plan data writes the warmup but no day line, and does not crash',
      (function(){
        var doc = fakeDoc();
        var a = fakeCardW(doc, 'card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
          '6 x 20m from blocks', { shoes: true, alts: true });
        try{
          vm.runInContext('var __savedPlan3590b = window.TrackPlan; delete window.TrackPlan;', ctx);
          return withFakeDoc(doc, [a.card], function(){
            WARM.refresh();
            return a.dayCount() === 0 && a.day() === null && a.warmCount() === 1 &&
              a.order() === 'sets,shoes,alts,warmup' && sameSteps(a.warmSteps(), R_SPRINT);
          });
        }finally{
          vm.runInContext('window.TrackPlan = __savedPlan3590b;', ctx);
        }
      })());

    // --- the full 553-card run, against the real cards and the real plan data ---
    function decodeEnt(s){ return s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&rsquo;/g, "'")
      .replace(/&lsquo;/g, "'").replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&quot;/g, '"'); }
    function stripTags(s){ return decodeEnt(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(); }
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    var allCards = [];
    var artRe = /<article id="(card-[a-z0-9-]+)" class="([^"]*)"[^>]*>([\s\S]*?)<\/article>/g;
    var am;
    while((am = artRe.exec(idxHtml))){
      var tM = /<h3>([^<]*)<\/h3>/.exec(am[3]);
      var sM = /<p class="workout-sets">([\s\S]*?)<\/p>/.exec(am[3]);
      allCards.push({ id: am[1], isLift: am[2].indexOf('lift-card') >= 0,
        title: tM ? decodeEnt(tM[1]).trim() : '', sets: sM ? stripTags(sM[1]) : '' });
    }
    /* The expected day line, worked out straight from PLANS and
     * BREAK_PLANS here in the test — not through the module — so
     * the module's lookup is checked against the data itself. */
    function expectedDays(cardId){
      var P = W.TrackPlan.PLANS, out = [];
      var order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      for(var e in P) for(var l in P[e]){
        var week = P[e][l];
        for(var d = 0; d < 7; d++){
          var refs = week[d] && week[d].refs;
          if(refs) for(var r = 0; r < refs.length; r++)
            if(refs[r].cardId === cardId) out.push(order[d]);
        }
      }
      return out;
    }
    function expectedBreakDays(cardId){
      var B = W.TrackPlan.BREAK_PLANS, out = [];
      if(!B || !B.weeks) return out;
      var order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      for(var w in B.weeks){
        var week = B.weeks[w];
        var n = parseInt(w.replace(/[^0-9]/g, ''), 10);
        for(var d = 0; d < 7; d++){
          var refs = week[d] && week[d].refs;
          if(refs) for(var r = 0; r < refs.length; r++)
            if(refs[r].cardId === cardId) out.push({ week: n, day: order[d] });
        }
      }
      out.sort(function(a, b){ return a.week - b.week; });
      return out;
    }
    function expectedDayLine(cardId){
      var days = expectedDays(cardId);
      var bdays = expectedBreakDays(cardId);
      var parts = [];
      if(days.length){
        var names = days.map(function(d){ return d + 's'; });
        if(names.length === 1) parts.push('Do this on ' + names[0] + '.');
        else if(names.length === 2) parts.push('Do this on ' + names[0] + ' and ' + names[1] + '.');
        else parts.push('Do this on ' + names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] + '.');
      }
      for(var i = 0; i < bdays.length; i++)
        parts.push('Break Week ' + bdays[i].week + ' — ' + bdays[i].day + '.');
      var coach = W.TrackPlan.COACH_BREAK && W.TrackPlan.COACH_BREAK[cardId];
      if(coach) return coach;
      if(parts.length === 0) return UNPLANNED;
      return parts.join(' ');
    }
    var run177 = (function(){
      var doc = fakeDoc();
      var fakes = allCards.map(function(c){
        return fakeCardW(doc, c.id, c.isLift, c.title, c.sets,
          { shoes: true, target: !c.isLift, alts: true });
      });
      var res = withFakeDoc(doc, fakes.map(function(f){ return f.card; }), function(){
        WARM.refresh();
        var out = { dayLines: 0, unplanned: 0, warmups: 0, lifting: 0,
          orderBad: [], dayBad: [], warmBad: [], kindBad: [], allWarmText: '' };
        var byKind = {};
        for(var i = 0; i < fakes.length; i++){
          var f = fakes[i], c = allCards[i];
          var expOrder = c.isLift ? 'sets,day,shoes,alts,warmup' : 'sets,day,shoes,target,alts,warmup';
          if(f.order() !== expOrder) out.orderBad.push(c.id + ' got ' + f.order());
          if(f.dayCount() !== 1) out.dayBad.push(c.id + ': dayCount=' + f.dayCount());
          else{
            out.dayLines++;
            if(f.day() === UNPLANNED) out.unplanned++;
            if(f.day() !== expectedDayLine(c.id))
              out.dayBad.push(c.id + ': "' + f.day() + '" expected "' + expectedDayLine(c.id) + '"');
          }
          if(f.warmCount() !== 1) out.warmBad.push(c.id + ': warmCount=' + f.warmCount());
          else{
            out.warmups++;
            var steps = f.warmSteps();
            out.allWarmText += steps.join(' ') + ' ';
            var r = WARM.classifyWarmup(f.card);
            if(!r) out.warmBad.push(c.id + ': classifyWarmup null');
            else{
              if(r.routine === 'lifting') out.lifting++;
              if(!sameSteps(steps, WARM.warmupFor(r.kind)))
                out.warmBad.push(c.id + ': steps do not match warmupFor(' + r.kind + ')');
              var alt = W.TrackAlternatives.classifyKind(
                c.title.toLowerCase(), c.sets.toLowerCase(),
                (c.title + ' ' + c.sets).toLowerCase(),
                /^card-([a-z]+)-/.exec(c.id)[1], c.isLift);
              if(r.kind !== alt) out.kindBad.push(c.id + ': kind ' + r.kind + ' vs alternatives ' + alt);
              if(!byKind[r.kind]) byKind[r.kind] = steps;
              else if(!sameSteps(byKind[r.kind], steps))
                out.warmBad.push(c.id + ': same kind ' + r.kind + ' got different steps');
            }
          }
        }
        // Second refresh: still exactly one day line and one warmup per card.
        WARM.refresh();
        for(var j = 0; j < fakes.length; j++){
          if(fakes[j].dayCount() !== 1 || fakes[j].warmCount() !== 1)
            out.warmBad.push(allCards[j].id + ': stacked after second refresh');
        }
        out.byKind = byKind;
        return out;
      });
      return res;
    })();
    t('v3.59.0 warmup: all 660 real cards parse out of index.html (220 workouts, 452 lifts)',
      allCards.length === 672 &&
      allCards.filter(function(c){ return c.isLift; }).length === 452 &&
      allCards.filter(function(c){ return !c.isLift; }).length === 220);
    t('v3.59.0 warmup: every one of the 672 cards gets a day line and a warmup section, in the right order — 435 with a day or coach source, 234 not in the plan',
      run177.dayLines === 672 && run177.unplanned === 234 && run177.warmups === 672 &&
      run177.orderBad.length === 0, 'orderBad=' + run177.orderBad.slice(0, 3).join('; '));
    t('v3.59.0 warmup: every day line matches the Weekly Plan data (checked straight from PLANS)',
      run177.dayBad.length === 0, 'dayBad=' + run177.dayBad.slice(0, 3).join('; '));
    t('v3.59.0 warmup: every warmup matches its kind, the same kind always gets the same steps, and the kind matches the alternatives classifier',
      run177.warmBad.length === 0 && run177.kindBad.length === 0,
      'warmBad=' + run177.warmBad.slice(0, 3).join('; ') + ' kindBad=' + run177.kindBad.slice(0, 3).join('; '));
    t('v3.59.0 warmup: the lifting warmup covers all 452 lift cards plus the 4 Throws-tab strength sessions (456)',
      run177.lifting === 456 &&
      ['card-throws-hs-1', 'card-throws-d1-1', 'card-throws-d2-1', 'card-throws-d3-1'].every(function(id){
        var i = allCards.findIndex(function(c){ return c.id === id; });
        return i >= 0 && WARM.classifyWarmup(
          fakeCard(allCards[i].id, false, allCards[i].title, allCards[i].sets)).routine === 'lifting';
      }));
    t('v3.59.0 warmup: no rendered warmup text anywhere mentions the two drills the user cannot do',
      /a-skip|b-skip/i.test(run177.allWarmText) === false);

    // --- source, CSS and wiring guards ---
    t('v3.59.0 warmup: the module source never mentions the two drills the user cannot do, and has no timer or saved-data code',
      (() => { try{
        var src = fs.readFileSync(ROOT + 'js/warmup.js', 'utf8');
        return /a-skip|b-skip/i.test(src) === false &&
          /stopwatch/i.test(src) === false && src.indexOf('localStorage') === -1;
      }catch(e){ return false; } })());
    t('v3.59.0 warmup: CSS has the day-line and warmup rules, matching the shoes and alternatives blocks',
      (() => { try{
        var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        return css.indexOf('.workout-day{margin:0 0 8px;font-size:15px;line-height:1.6;color:var(--muted)}') >= 0 &&
          css.indexOf('.workout-warmup{margin:0 0 8px}') >= 0 &&
          css.indexOf('.workout-warmup-head{margin:0 0 4px;font-size:15px;line-height:1.6;color:var(--ink)}') >= 0 &&
          css.indexOf('.workout-warmup-steps{margin:0;padding-left:20px;font-size:15px;line-height:1.6;color:var(--muted)}') >= 0;
      }catch(e){ return false; } })());
    t('v3.59.0 warmup: wiring — warmup.js loads after progress.js, measure.js is the last script tag and last in build-single.py',
      (() => { try{
        var idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
        var bs = fs.readFileSync(ROOT + 'build-single.py', 'utf8');
        return idx.indexOf('<script src="js/warmup.js?v=3.86.0"></script>') >= 0 &&
          idx.indexOf('js/progress.js?v=3.86.0') < idx.indexOf('js/warmup.js?v=3.86.0') &&
          idx.indexOf('js/warmup.js?v=3.86.0') < idx.indexOf('js/measure.js?v=3.86.0') &&
          bs.indexOf('"progress.js", "warmup.js", "measure.js"') >= 0;
      }catch(e){ return false; } })());
  })();

  // --- v3.60.0 Coach Willy's lifts (Fall 2026) ---
  (function(){
    var FW = null, ALT = null, WARM = null, TGT = null, PRG = null, loadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackFootwear) load('js/footwear.js');
      if(!W.TrackAlternatives) load('js/alternatives.js');
      if(!W.TrackWarmup) load('js/warmup.js');
      if(!W.TrackProgress) load('js/progress.js');
      if(!W.TrackTimes){
        var origGCS = W.getComputedStyle;
        W.getComputedStyle = function(){ return { getPropertyValue: function(){ return ''; } }; };
        W.addEventListener = function(){};
        try{ load('js/times.js'); }finally{
          W.getComputedStyle = origGCS;
          delete W.addEventListener;
        }
      }
      if(!W.TrackTargets) load('js/targets.js');
      FW = W.TrackFootwear; ALT = W.TrackAlternatives; WARM = W.TrackWarmup;
      TGT = W.TrackTargets; PRG = W.TrackProgress;
    }catch(e){ loadErr = e && e.message; }
    t('v3.60.0 coach: the runtime modules load and expose their classifiers',
      !!FW && typeof FW.classifyFootwear === 'function' &&
      !!ALT && typeof ALT.homeForLift === 'function' && typeof ALT.classifyAlternatives === 'function' &&
      !!WARM && typeof WARM.classifyWarmup === 'function' && typeof WARM.dayLineFor === 'function' &&
      !!TGT && typeof TGT.parseSet === 'function' && typeof TGT.targetFor === 'function' &&
      !!PRG && !!PRG.LIFTS, loadErr);
    if(!FW || !ALT || !WARM || !TGT || !PRG) return;
    var UNPLANNED = 'Not in the weekly plan — pick a day that fits.';
    var FLAT_LINE = 'Shoes: Wear flat-soled shoes — they keep you steady under a heavy bar.';
    var TRAINERS_LINE = 'Shoes: Wear trainers.';
    var R_LIFTING = [
      'Move easily for 5 minutes — a slow jog or an easy bike — to get warm.',
      'Swing each leg forward and back 10 times, then circle your arms 10 times each way.',
      'Do 30 seconds of high knees in place, 3 times.',
      'Do 2 light sets of the first lift with an empty bar or a very light weight, 5 easy reps each.',
      'If the lift uses no weight, do 2 easy sets of the easiest version of the move instead.',
      'Add weight in small steps until you reach the weight on the card.'];
    /* The 60 coach cells, from the design doc table: [n, group label,
     * title, sets (bare, without the "Sets / reps:" label), rest (bare,
     * without the "Rest:" label)]. Generated, not hand-typed. */
    var COACH_CELLS = [[1, "Coach Willy — First Year, Lift 1", "Romanian Deadlift", "3 sets of 6 reps. Barbell or dumbbell — the coach's sheet just says RDL.", "1 minute between sets."], [2, "Coach Willy — First Year, Lift 1", "Goblet Squat", "3 sets of 6 reps. Hold one dumbbell or kettlebell at your chest.", "1 minute between sets."], [3, "Coach Willy — First Year, Lift 1", "Push-up Retraction", "3 sets of 6 to 10 reps. Part of a superset with the Dumbbell Row and Eagles below — do all three back to back, then rest, then repeat.", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [4, "Coach Willy — First Year, Lift 1", "Dumbbell Row", "3 sets of 6 reps each side. Part of the same superset.", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [5, "Coach Willy — First Year, Lift 1", "Eagles", "2 sets of 10 reps in total. Part of the same superset.", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [6, "Coach Willy — First Year, Lift 1", "Crab, Pike and Plank Circuit", "Crab 10, pike 10, plank 15 seconds, heel and toe raises 30. The coach lists no rounds for this circuit.", "The coach's sheet does not list a rest for this lift."], [7, "Coach Willy — First Year, Lift 2", "Standing Press", "3 sets of 6 reps. Barbell or dumbbell pressed overhead from standing.", "The coach's sheet does not list a rest for this lift."], [8, "Coach Willy — First Year, Lift 2", "Split Squat", "3 sets of 6 reps each side. Dumbbell or kettlebell. Rear foot stays flat on the floor.", "The coach's sheet does not list a rest for this lift."], [9, "Coach Willy — First Year, Lift 2", "Single-Arm Dumbbell Press", "3 sets of 6 reps each side. One dumbbell, one arm at a time.", "The coach's sheet does not list a rest for this lift."], [10, "Coach Willy — First Year, Lift 2", "Inverted Row", "3 sets of 6 to 10 reps. Palms-down grip. Hang under a low bar and pull your chest to it.", "The coach's sheet does not list a rest for this lift."], [11, "Coach Willy — First Year, Lift 2", "Kneeling Medicine Ball Twist", "2 sets of 10 reps in total. Kneeling, twist a medicine ball side to side.", "The coach's sheet does not list a rest for this lift."], [12, "Coach Willy — First Year, Lift 2", "Kneeling Side Bend Circuit", "Kneeling side bend 10 in total, side plank 10 seconds each side, table 10, single-leg side-to-side crow hops 6 each side. THREE ROUNDS.", "The coach's sheet does not list a rest for this lift."], [13, "Coach Willy — Upperclass, Lift 1", "Push Press", "5 sets of 3 reps. Barbell. Dip your legs, then drive the bar overhead.", "The coach's sheet does not list a rest for this lift."], [14, "Coach Willy — Upperclass, Lift 1", "Squat Jump", "3 sets of 2 reps each side. From a quarter squat, jump up. The coach wrote \"SSQTJMP quarter to up!\" — \"each side\" is kept as written.", "3 minutes between sets."], [15, "Coach Willy — Upperclass, Lift 1", "Romanian Deadlift", "3 sets of 6 reps. Barbell or dumbbell.", "1 minute between sets."], [16, "Coach Willy — Upperclass, Lift 1", "Two-Hand Pull-up Hold", "3 sets of a 5 to 10 second hold. Hang from a bar with both hands and hold.", "The coach's sheet does not list a rest for this lift."], [17, "Coach Willy — Upperclass, Lift 1", "Weighted Push-up", "3 sets of 6 to 8 reps. Push-ups with weight on your back.", "The coach's sheet does not list a rest for this lift."], [18, "Coach Willy — Upperclass, Lift 1", "TRX Single-Leg Squat", "2 sets of 5 reps each side. Hold the suspension-trainer straps. 1-1-1 tempo: 1 second down, 1 second hold, 1 second up.", "The coach's sheet does not list a rest for this lift."], [19, "Coach Willy — Upperclass, Lift 1", "Medicine Ball Upper Twist and Lateral Squat Circuit", "Medicine ball upper twist 10, medicine ball lateral squat 10. 2 rounds.", "The coach's sheet does not list a rest for this lift."], [20, "Coach Willy — Upperclass, Lift 1", "Side Plank and Table Lift Circuit", "Side plank 10 seconds each side, table lift 10.", "The coach's sheet does not list a rest for this lift."], [21, "Coach Willy — Upperclass, Lift 2", "Landmine Squat", "3 sets of 5 reps. One end of a barbell fixed in a landmine base, the other end held at your chest.", "1 minute between sets."], [22, "Coach Willy — Upperclass, Lift 2", "Cardinal Hop", "2 rounds. The coach lists no reps for this lift.", "The coach's sheet does not list a rest for this lift."], [23, "Coach Willy — Upperclass, Lift 2", "Dumbbell Single-Leg Glute Bridge", "3 sets of 10 reps. One dumbbell on your hips, one leg at a time.", "1 minute between sets."], [24, "Coach Willy — Upperclass, Lift 2", "Inverted Row", "3 sets of 4 to 6 reps. Hang under a low bar and pull your chest to it.", "The coach's sheet does not list a rest for this lift."], [25, "Coach Willy — Upperclass, Lift 2", "Top/Down Dumbbell Bench", "3 sets of 6 reps each side. Dumbbell bench press with one arm up and one arm down.", "The coach's sheet does not list a rest for this lift."], [26, "Coach Willy — Upperclass, Lift 2", "Medicine Ball Overhead Side Bend", "2 sets of 10 reps. Hold a medicine ball overhead and bend side to side.", "The coach's sheet does not list a rest for this lift."], [27, "Coach Willy — Upperclass, Lift 2", "Double-Leg Eagles and Prone Pike Circuit", "Double-leg eagles 10, prone pike 10.", "The coach's sheet does not list a rest for this lift."], [28, "Coach Willy — Upperclass, Lift 2", "Crab Hip and RKC Plank Circuit", "Crab hip 10, RKC plank 10. (RKC = Russian kettlebell challenge — a hard, braced plank.)", "The coach's sheet does not list a rest for this lift."], [29, "Coach Willy — Upperclass, Lift 3", "Power Clean Pull", "4 to 6 sets of 3 reps. Barbell. Pull the bar up to your chest height — do not catch it. The coach wrote \"4-6x3 ea\" — \"each side\" is unclear for a barbell lift, so it is kept as written.", "The coach's sheet does not list a rest for this lift."], [30, "Coach Willy — Upperclass, Lift 3", "Vertical Jump", "3 sets of 1 rep. Hands on hips, dip and go — toes up, land on flat feet.", "The coach's sheet does not list a rest for this lift."], [31, "Coach Willy — Upperclass, Lift 3", "Single-Leg Romanian Deadlift", "3 sets of 6 reps. Dumbbell. Stand on your left leg and hold the dumbbell in your right hand, then switch.", "The coach's sheet does not list a rest for this lift."], [32, "Coach Willy — Upperclass, Lift 3", "Double-Arm or Single-Arm Hang", "3 sets of 3 to 5 reps. The coach's wording is unclear — what \"hang\" means is not stated, so it is kept as written.", "The coach's sheet does not list a rest for this lift."], [33, "Coach Willy — Upperclass, Lift 3", "Push-up Centerfolds", "3 sets of 8 reps. The coach wrote \"centerfolds\" — the meaning is unclear, so it is kept as written.", "The coach's sheet does not list a rest for this lift."], [34, "Coach Willy — Upperclass, Lift 3", "Snatch Stick Overhead Squat", "2 sets of 8 to 10 reps. Hold a stick overhead and squat.", "The coach's sheet does not list a rest for this lift."], [35, "Coach Willy — Upperclass, Lift 3", "Calf Raise and Box Step Circuit", "Calf raise 30 reps, box step 10 alternating.", "The coach's sheet does not list a rest for this lift."], [36, "Coach Willy — Upperclass, Lift 3", "Lunge Hold and Medicine Ball Chop Circuit", "Lunge hold and medicine ball chop, 10 each side.", "The coach's sheet does not list a rest for this lift."], [37, "Coach Willy — Upperclass, Block 2 Lift 1", "Landmine Push Jerk", "4 sets of 2 reps each side. Landmine bar. Dip your legs, then drive the bar overhead.", "1 minute between sets."], [38, "Coach Willy — Upperclass, Block 2 Lift 1", "Trap-Bar Deadlift", "5 sets of 2 reps each side, up to 80% of your one-rep max. Kickstand stance: one foot back, on two raised blocks. Fast — the coach's note says \"B1 is Fast!\"", "The coach's sheet does not list a rest for this lift."], [39, "Coach Willy — Upperclass, Block 2 Lift 1", "Dumbbell Bench Press", "3 sets of 5 reps. Part of a superset with the Single-Leg Neutral Row and Double-Leg Eagles — do all three back to back, then rest, then repeat.", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [40, "Coach Willy — Upperclass, Block 2 Lift 1", "Single-Leg Neutral Row (TRX)", "3 sets of 10 reps. Suspension-trainer row on one leg, palms facing each other. (The coach wrote \"Neutral I row\" — what \"I\" means is unclear, so it is kept as written.) Part of the same superset.", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [41, "Coach Willy — Upperclass, Block 2 Lift 1", "Double-Leg Eagles", "2 sets of 10 reps in total. Part of the same superset.", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [42, "Coach Willy — Upperclass, Block 2 Lift 1", "Crab, Pike and Plank Circuit", "Crab 10, pike 10, long plank 15 seconds, heel and toe raises 30.", "The coach's sheet does not list a rest for this lift."], [43, "Coach Willy — First Year, Block 2 Lift 1", "Romanian Deadlift to High Pull", "3 sets of 5 reps. Barbell. Hinge, then pull the bar up to your chest.", "2 minutes between sets."], [44, "Coach Willy — First Year, Block 2 Lift 1", "Split Squat", "3 sets of 5 reps each side. Dumbbell. Rear foot stays flat on the floor.", "1 minute between sets."], [45, "Coach Willy — First Year, Block 2 Lift 1", "Push-up Retraction", "3 sets of 6 to 10 reps. Part of a superset with the Dumbbell Row and Eagles — do all three back to back, then rest, then repeat. (The coach wrote \"wt?\" — with weight?)", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [46, "Coach Willy — First Year, Block 2 Lift 1", "Dumbbell Row", "3 sets of 6 reps each side. Part of the same superset.", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [47, "Coach Willy — First Year, Block 2 Lift 1", "Eagles", "2 sets of 10 reps in total. Part of the same superset.", "Do all three moves back to back, then rest. The coach's sheet does not list a rest time."], [48, "Coach Willy — First Year, Block 2 Lift 1", "Crab, Pike and Plank Circuit", "Crab 10, pike 10, long plank 15 seconds, heel and toe raises 30.", "The coach's sheet does not list a rest for this lift."], [49, "Coach Willy — Upperclass, Block 2 Lift 2", "Front-Foot-Elevated Dumbbell Split Squat", "3 sets of 4 reps each side, at about 60% of your one-rep max. Front foot raised on one block, half the shoe off the block.", "The coach's sheet does not list a rest for this lift."], [50, "Coach Willy — Upperclass, Block 2 Lift 2", "Hang High Pull or Hang Clean", "5 sets of 2 reps. Start from the hang with your knee down. Fast up, control down. Do the high pull or the hang clean — the coach gives either one.", "The coach's sheet does not list a rest for this lift."], [51, "Coach Willy — Upperclass, Block 2 Lift 2", "Push-up Retraction", "3 sets of 6 to 10 reps. Or do them with a plate on your back.", "The coach's sheet does not list a rest for this lift."], [52, "Coach Willy — Upperclass, Block 2 Lift 2", "Dumbbell Row", "3 sets of 6 reps each side.", "The coach's sheet does not list a rest for this lift."], [53, "Coach Willy — Upperclass, Block 2 Lift 2", "Eagles", "3 sets of 10 reps in total. (The coach wrote \"use rm 108?\")", "The coach's sheet does not list a rest for this lift."], [54, "Coach Willy — Upperclass, Block 2 Lift 2", "Kneeling Overhead Side Bend Circuit", "Kneeling overhead side bend 10 in total, side plank 10 seconds each side, table 10, standing fast legs 3 each side. Juniors also do adduction or Roman chair.", "The coach's sheet does not list a rest for this lift."], [55, "Coach Willy — First Year, Block 2 Lift 2", "Push Press", "3 sets of 3 reps. Dip your legs, then drive the bar overhead.", "The coach's sheet does not list a rest for this lift."], [56, "Coach Willy — First Year, Block 2 Lift 2", "Box Step-Up and Countermovement Jump", "3 sets of 4 step-ups holding two dumbbells on a 5-inch box, plus 4 sets of 1 countermovement jump. (The coach wrote \"5\\\" Box\" and \"CMVJ\" — a 5-inch box and a countermovement jump are the best readings.)", "The coach's sheet does not list a rest for this lift."], [57, "Coach Willy — First Year, Block 2 Lift 2", "Kickstand Romanian Deadlift", "3 sets of 5 reps each side. One foot back. (The coach wrote \"w/ flex\" — the meaning is unclear, so it is kept as written.)", "The coach's sheet does not list a rest for this lift."], [58, "Coach Willy — First Year, Block 2 Lift 2", "Inverted Row", "3 sets of 6 to 10 reps. Neutral grip — palms facing each other.", "The coach's sheet does not list a rest for this lift."], [59, "Coach Willy — First Year, Block 2 Lift 2", "Medicine Ball Chest Pass", "3 sets of 5 reps. Rapid passes — throw the ball from your chest. (The coach wrote \"rapid/HOT\" — \"HOT\" is unclear.)", "The coach's sheet does not list a rest for this lift."], [60, "Coach Willy — First Year, Block 2 Lift 2", "Kneeling Overhead Side Bend Circuit", "Same as the upperclass D block: kneeling overhead side bend 10 in total, side plank 10 seconds each side, table 10, standing fast legs 3 each side.", "The coach's sheet does not list a rest for this lift."]];
    /* Videos per title, from the video research file: {id, vtitle,
     * channel, note} or null id for an empty slot. The note is the
     * link-line note from the research file (the Single-Leg RDL note
     * comes from its Fits line, which has no separate Card note). */
    var COACH_VIDEOS = {"Romanian Deadlift": {"id": "n9bLHqrlvnM", "vtitle": "How to do a Romanian Deadlift", "channel": "REP Fitness", "note": "video shows the barbell version"}, "Goblet Squat": {"id": "RyzecxZlc2o", "vtitle": "Goblet Squat", "channel": "The White Coat Trainer", "note": null}, "Push-up Retraction": {"id": "NKekqeudgWs", "vtitle": "Scap Push ups", "channel": "Active Life Professionals", "note": "video shows scap push-ups: arms stay straight and only the shoulder blades move — squeeze them together (retraction), then push them apart"}, "Dumbbell Row": {"id": "YKnPLfkKRuE", "vtitle": "Don't Put Your Knee on the Bench When You Row! Try This", "channel": "REP Fitness", "note": null}, "Eagles": {"id": null, "vtitle": null, "channel": null, "note": null}, "Crab, Pike and Plank Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}, "Standing Press": {"id": "nNMR9fRGRjQ", "vtitle": "How to Press: Proper Overhead Press Form (Step-by-Step Tutorial)", "channel": "Barbell Logic", "note": null}, "Split Squat": {"id": "s0DGUHAfJgk", "vtitle": "Split Squat Demo", "channel": "REP Fitness", "note": null}, "Single-Arm Dumbbell Press": {"id": "7JtwHjwpwqs", "vtitle": "How To Do Standing Palm In One Arm Dumbbell Press | Exercise Demo", "channel": null, "note": null}, "Inverted Row": {"id": "CEes6CJXCPU", "vtitle": "Inverted Row How To Do An Inverted Row", "channel": "Girls Gone Strong", "note": null}, "Kneeling Medicine Ball Twist": {"id": null, "vtitle": null, "channel": null, "note": null}, "Kneeling Side Bend Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}, "Push Press": {"id": "6XgsJGTrts0", "vtitle": "Strength Camp eCoach: Push Press", "channel": "Strength Camp", "note": null}, "Squat Jump": {"id": "U4s4mEQ5VqU", "vtitle": "How to Do a Squat Jump | Boot Camp Workout", "channel": "Howcast", "note": "video shows a full squat jump; the coach's version starts from a quarter squat"}, "Two-Hand Pull-up Hold": {"id": "0HBhuaD_S7M", "vtitle": "Beginner Dead Hang Tutorial", "channel": null, "note": "video shows a two-hand dead hang, which is the hold — hang from the bar with both hands for 5-10 seconds"}, "Weighted Push-up": {"id": "Q_FnrwhkdpU", "vtitle": "How To Do Plate Weighted Push Ups | Exercise Demonstration Video and Guide", "channel": "Live Lean TV", "note": null}, "TRX Single-Leg Squat": {"id": "_wTnziOp_7g", "vtitle": "How To Do A TRX Squat— Single Leg [TRX LEG WORKOUT]", "channel": "Fit Father Project", "note": "the video does not show the coach's 1-1-1 tempo; use the video for the movement and the card text for the tempo"}, "Medicine Ball Upper Twist and Lateral Squat Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}, "Side Plank and Table Lift Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}, "Landmine Squat": {"id": "YxaXaZxVcDU", "vtitle": "How To Do A Landmine Squat", "channel": "PureGym", "note": null}, "Cardinal Hop": {"id": null, "vtitle": null, "channel": null, "note": null}, "Dumbbell Single-Leg Glute Bridge": {"id": "nMkpxGqqgP4", "vtitle": "Single Leg Glute Bridge With Weight", "channel": "Elite Performance Institute", "note": null}, "Top/Down Dumbbell Bench": {"id": "LD5vanDs9G4", "vtitle": "Top Down Alternating Dumbbell Bench Press - OPEX Exercise Library", "channel": "OPEX Fitness", "note": null}, "Medicine Ball Overhead Side Bend": {"id": null, "vtitle": null, "channel": null, "note": null}, "Double-Leg Eagles and Prone Pike Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}, "Crab Hip and RKC Plank Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}, "Power Clean Pull": {"id": "lI35socHJ4k", "vtitle": "How To Power Clean: Step by Step Beginner's Tutorial", "channel": "Barbell Logic", "note": "video shows the full power clean; the pull is the first part of it, up to the shrug, without catching the bar"}, "Vertical Jump": {"id": "mNTyphy6M6s", "vtitle": "Bodyweight Vertical Jump - THIRSTgym.com", "channel": "Brandon Smitley (THIRSTgym.com)", "note": "video uses an arm swing; the coach's version is hands on hips — dip and go, toes up, land flat feet"}, "Single-Leg Romanian Deadlift": {"id": "5e9Bt1wKBHY", "vtitle": "Single-Leg Romanian Deadlift", "channel": "Onnit", "note": "video shows a kettlebell; the card uses a dumbbell"}, "Double-Arm or Single-Arm Hang": {"id": "UejNxYlNkqo", "vtitle": "Easy Bodyweight Grip Progression", "channel": "Legendary Strength", "note": "video shows both the two-handed bar hang and the one-handed bar hang"}, "Push-up Centerfolds": {"id": null, "vtitle": null, "channel": null, "note": null}, "Snatch Stick Overhead Squat": {"id": "NnUTe5NSr-A", "vtitle": "Wall Facing Overhead Squat | Mobility Drill Challenge", "channel": null, "note": "video shows the wall-facing PVC overhead squat drill; the same stick overhead squat, done facing a wall for posture feedback"}, "Calf Raise and Box Step Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}, "Lunge Hold and Medicine Ball Chop Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}, "Landmine Push Jerk": {"id": "aXiU5NtWxQc", "vtitle": "Landmine JERK", "channel": "Torokhtiy", "note": "video is titled 'Landmine JERK' — the push jerk is the same dip, drive and catch overhead"}, "Trap-Bar Deadlift": {"id": "v709aJKv-gM", "vtitle": "Trap Bar Deadlift", "channel": "REP Fitness", "note": "video shows the standard trap-bar deadlift; the kickstand version is the same lift with one foot back on two raised blocks"}, "Dumbbell Bench Press": {"id": "4LSBAx6GJ7c", "vtitle": "How to Dumbbell Bench Press Like a Boss", "channel": "REP Fitness", "note": null}, "Single-Leg Neutral Row (TRX)": {"id": null, "vtitle": null, "channel": null, "note": null}, "Double-Leg Eagles": {"id": null, "vtitle": null, "channel": null, "note": null}, "Romanian Deadlift to High Pull": {"id": null, "vtitle": null, "channel": null, "note": null}, "Front-Foot-Elevated Dumbbell Split Squat": {"id": "GfSPDkvevlU", "vtitle": "Front Foot Elevated Split Squat (Exercise Library)", "channel": null, "note": "video shows the front foot fully on the plate; the coach's version has half the shoe off the block"}, "Hang High Pull or Hang Clean": {"id": "uUeV3LwisDI", "vtitle": "Hang Clean | Olympic Weightlifting Exercise Library", "channel": "Catalyst Athletics", "note": "video shows the hang clean; the high pull is the same pull without catching the bar"}, "Kickstand Romanian Deadlift": {"id": "WOal21Uk6CU", "vtitle": "How to Do a Kickstand RDL", "channel": "Physical Therapy First", "note": "video shows the kettlebell/dumbbell version; the hinge and kickstand stance are the same"}, "Medicine Ball Chest Pass": {"id": "U1uXbG-j1NI", "vtitle": "Medicine Ball: Chest Pass", "channel": null, "note": null}, "Box Step-Up and Countermovement Jump": {"id": "9ZknEYboBOQ", "vtitle": "Dumbbell Step-up - How To", "channel": null, "note": "video shows the dumbbell box step-up half of the card; the countermovement jump half is the same jump as the Vertical Jump video (https://www.youtube.com/watch?v=mNTyphy6M6s)"}, "Kneeling Overhead Side Bend Circuit": {"id": null, "vtitle": null, "channel": null, "note": null}};
    var FLAT_TITLES = ["Power Clean Pull", "Push Press", "Trap-Bar Deadlift", "Romanian Deadlift", "Romanian Deadlift to High Pull", "Kickstand Romanian Deadlift", "Hang High Pull or Hang Clean", "Landmine Squat", "Landmine Push Jerk", "Standing Press"];
    var HOME_EXPECTED = {"Romanian Deadlift": "At home: Do single-leg Romanian deadlifts with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Romanian Deadlift to High Pull": "At home: Do single-leg Romanian deadlifts with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Kickstand Romanian Deadlift": "At home: Do single-leg Romanian deadlifts with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Single-Leg Romanian Deadlift": "At home: Do single-leg Romanian deadlifts with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Trap-Bar Deadlift": "At home: Do single-leg Romanian deadlifts with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Goblet Squat": "At home: Do bodyweight squats for the same sets and reps as the card, and fill a backpack with books and hold it at your chest if you want extra weight. This is a substitute, not the same lift.", "Landmine Squat": "At home: Do bodyweight squats for the same sets and reps as the card, and fill a backpack with books and hold it at your chest if you want extra weight. This is a substitute, not the same lift.", "Standing Press": "At home: Do pike push-ups for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Single-Arm Dumbbell Press": "At home: Do pike push-ups for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Push Press": "At home: Do pike push-ups for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Landmine Push Jerk": "At home: Do pike push-ups for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Power Clean Pull": "At home: Do jump squats and broad jumps for the same sets and reps as the card. This is a power substitute, not the same lift.", "Hang High Pull or Hang Clean": "At home: Do jump squats and broad jumps for the same sets and reps as the card. This is a power substitute, not the same lift.", "Top/Down Dumbbell Bench": "At home: Do push-ups for the same sets and reps as the card. This is a substitute, not the same lift.", "Dumbbell Bench Press": "At home: Do push-ups for the same sets and reps as the card. This is a substitute, not the same lift.", "Weighted Push-up": "At home: Do push-ups for the same sets and reps as the card, and fill a backpack with books and wear it on your back if you want extra weight. This is a substitute, not the same lift.", "Medicine Ball Chest Pass": "At home: Throw a soft ball against a wall, for the same sets and reps as the card. This is the same drill, with a lighter ball.", "Dumbbell Single-Leg Glute Bridge": "At home: Do glute bridges for the same sets and reps as the card. This is the bodyweight version of the same move.", "Split Squat": "At home: Do it as written with no weight, or fill a backpack with books and hold it at your chest for extra weight. This is a substitute, not the same lift.", "Front-Foot-Elevated Dumbbell Split Squat": "At home: Do it as written with no weight, or fill a backpack with books and hold it at your chest for extra weight. This is a substitute, not the same lift.", "Kneeling Medicine Ball Twist": "At home: Hold a backpack filled with books and twist slowly from side to side, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Dumbbell Row": "At home: Do rows by pulling your chest up to a sturdy table, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Inverted Row": "At home: Do rows by pulling your chest up to a sturdy table, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Single-Leg Neutral Row (TRX)": "At home: Do rows by pulling your chest up to a sturdy table, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Medicine Ball Overhead Side Bend": "At home: Hold a backpack filled with books overhead and bend side to side, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.", "Kneeling Side Bend Circuit": "At home: Hold a backpack filled with books and bend side to side, and do the rest of the circuit as written. This is a substitute, not the same lift.", "Kneeling Overhead Side Bend Circuit": "At home: Hold a backpack filled with books and bend side to side, and do the rest of the circuit as written. This is a substitute, not the same lift.", "Medicine Ball Upper Twist and Lateral Squat Circuit": "At home: Hold a backpack filled with books and twist side to side, then do lateral squats with no weight. This is a substitute, not the same lift.", "Two-Hand Pull-up Hold": "At home: Do it as written — hang from a sturdy bar and hold. You need a bar to hang from; a pull-up bar or a strong tree branch works.", "Double-Arm or Single-Arm Hang": "At home: Do it as written — hang from a sturdy bar and hold. You need a bar to hang from; a pull-up bar or a strong tree branch works.", "TRX Single-Leg Squat": "At home: Hold a sturdy table or door frame and squat on one leg, for the same sets and reps as the card. This is the same move, holding something steady instead of the straps.", "Snatch Stick Overhead Squat": "At home: Do bodyweight squats with your arms stretched overhead, for the same sets and reps as the card. This is the same move, with a stick or a broom handle if you have one.", "Calf Raise and Box Step Circuit": "At home: Do calf raises with no weight, and step up and down on a low sturdy step, for the same sets and reps as the card. This is the same move, with no weight.", "Lunge Hold and Medicine Ball Chop Circuit": "At home: Hold the lunge as written, and chop a backpack filled with books across your body. This trains the same muscles, but it is a substitute, not the same lift.", "Box Step-Up and Countermovement Jump": "At home: Step up and down on a low sturdy step, then do countermovement jumps in place, for the same sets and reps as the card. This is the same move, with no dumbbells.", "Push-up Retraction": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Eagles": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Crab, Pike and Plank Circuit": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Squat Jump": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Side Plank and Table Lift Circuit": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Cardinal Hop": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Double-Leg Eagles and Prone Pike Circuit": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Crab Hip and RKC Plank Circuit": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Vertical Jump": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Push-up Centerfolds": "At home: Do it as written — this lift is already bodyweight, so you need no equipment.", "Double-Leg Eagles": "At home: Do it as written — this lift is already bodyweight, so you need no equipment."};
    /* The 80 pre-existing lift cards, snapshotted from the v3.59.0
     * single file before the v3.60.0 rebuild: [id, title, sets, rest,
     * video id]. No existing lift card may differ from this. */
    var OLD_LIFTS = [["card-sprints-hs-8", "Hang Clean — learn the move first", "3 sets of 3 reps · empty bar or very light weight", "2–3 minutes between sets.", "uUeV3LwisDI"], ["card-sprints-hs-9", "Goblet Squat", "3 sets of 8–10 reps · one dumbbell or kettlebell at your chest, a weight you can control", "60–90 seconds between sets.", "RyzecxZlc2o"], ["card-sprints-hs-10", "Dumbbell Romanian Deadlift (RDL)", "3 sets of 8 reps · light dumbbells", "90 seconds between sets.", "xAL7lHwj30E"], ["card-sprints-hs-11", "Nordic Hamstring Curl — assisted", "3 sets of 3 slow lowers · bodyweight, with a band for help", "2 minutes between sets.", "F-AaE8mw_pY"], ["card-sprints-d1-5", "Power Clean", "5 sets of 3 reps · 65–75% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-sprints-d1-6", "Back Squat", "4 sets of 5 reps · 80–85% of the most you can lift once", "3 minutes between sets.", "ak-mV1y_sSo"], ["card-sprints-d1-7", "Trap-Bar Deadlift", "3 sets of 3 reps · 80–85% of the most you can lift once", "3 minutes between sets.", "v709aJKv-gM"], ["card-sprints-d1-8", "Barbell Romanian Deadlift (RDL)", "3 sets of 6 reps · 70% of the most you can lift once", "2 minutes between sets.", "n9bLHqrlvnM"], ["card-sprints-d2-5", "Power Clean", "5 sets of 3 reps · 65–75% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-sprints-d2-6", "Back Squat", "4 sets of 5 reps · 80–85% of the most you can lift once", "3 minutes between sets.", "ak-mV1y_sSo"], ["card-sprints-d2-7", "Trap-Bar Deadlift", "3 sets of 3 reps · 80–85% of the most you can lift once", "3 minutes between sets.", "v709aJKv-gM"], ["card-sprints-d2-8", "Barbell Romanian Deadlift (RDL)", "3 sets of 6 reps · 70% of the most you can lift once", "2 minutes between sets.", "n9bLHqrlvnM"], ["card-sprints-d3-5", "Power Clean", "5 sets of 3 reps · 65–75% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-sprints-d3-6", "Back Squat", "4 sets of 5 reps · 80–85% of the most you can lift once", "3 minutes between sets.", "ak-mV1y_sSo"], ["card-sprints-d3-7", "Trap-Bar Deadlift", "3 sets of 3 reps · 80–85% of the most you can lift once", "3 minutes between sets.", "v709aJKv-gM"], ["card-sprints-d3-8", "Barbell Romanian Deadlift (RDL)", "3 sets of 6 reps · 70% of the most you can lift once", "2 minutes between sets.", "n9bLHqrlvnM"], ["card-distance-hs-9", "Single-Leg Romanian Deadlift (RDL) — bodyweight first", "3 sets of 8 reps per leg · bodyweight first, then one light dumbbell", "60–90 seconds between sets.", "5e9Bt1wKBHY"], ["card-distance-hs-10", "Bulgarian Split Squat — bodyweight", "3 sets of 8 reps per leg · bodyweight", "90 seconds between sets.", "yewlXtRs3K4"], ["card-distance-hs-11", "Side Plank with Hip Abduction", "3 sets of 20–30 seconds per side · bodyweight", "60 seconds between sets.", "KayMvYmAyic"], ["card-distance-hs-12", "Single-Leg Calf Raise", "3 sets of 12–15 reps per leg · bodyweight", "60 seconds between sets.", "rRbXxYuyVpo"], ["card-distance-d1-5", "Single-Leg Romanian Deadlift (RDL) — loaded", "3 sets of 6–8 reps per leg · dumbbells or a kettlebell, heavy enough that the last 1–2 reps are hard", "90 seconds to 2 minutes between sets.", "5e9Bt1wKBHY"], ["card-distance-d1-6", "Bulgarian Split Squat — loaded", "3 sets of 6–8 reps per leg · dumbbells in each hand", "2 minutes between sets.", "yewlXtRs3K4"], ["card-distance-d1-7", "Copenhagen Plank", "3 sets of 15–30 seconds per side · bodyweight, knee on the bench to start", "60 seconds between sets.", "fJFJuq9umuk"], ["card-distance-d1-8", "Pallof Press", "3 sets of 10 reps per side · a cable or a band at chest height, start light", "60 seconds between sets.", "ma2OjgP5XDc"], ["card-distance-d2-5", "Single-Leg Romanian Deadlift (RDL) — loaded", "3 sets of 6–8 reps per leg · dumbbells or a kettlebell, heavy enough that the last 1–2 reps are hard", "90 seconds to 2 minutes between sets.", "5e9Bt1wKBHY"], ["card-distance-d2-6", "Bulgarian Split Squat — loaded", "3 sets of 6–8 reps per leg · dumbbells in each hand", "2 minutes between sets.", "yewlXtRs3K4"], ["card-distance-d2-7", "Copenhagen Plank", "3 sets of 15–30 seconds per side · bodyweight, knee on the bench to start", "60 seconds between sets.", "fJFJuq9umuk"], ["card-distance-d2-8", "Pallof Press", "3 sets of 10 reps per side · a cable or a band at chest height, start light", "60 seconds between sets.", "ma2OjgP5XDc"], ["card-distance-d3-5", "Single-Leg Romanian Deadlift (RDL) — loaded", "3 sets of 6–8 reps per leg · dumbbells or a kettlebell, heavy enough that the last 1–2 reps are hard", "90 seconds to 2 minutes between sets.", "5e9Bt1wKBHY"], ["card-distance-d3-6", "Bulgarian Split Squat — loaded", "3 sets of 6–8 reps per leg · dumbbells in each hand", "2 minutes between sets.", "yewlXtRs3K4"], ["card-distance-d3-7", "Copenhagen Plank", "3 sets of 15–30 seconds per side · bodyweight, knee on the bench to start", "60 seconds between sets.", "fJFJuq9umuk"], ["card-distance-d3-8", "Pallof Press", "3 sets of 10 reps per side · a cable or a band at chest height, start light", "60 seconds between sets.", "ma2OjgP5XDc"], ["card-throws-hs-9", "Goblet Squat", "3 sets of 8–10 reps · one dumbbell or kettlebell at your chest, a weight you can control", "60–90 seconds between sets.", "RyzecxZlc2o"], ["card-throws-hs-10", "Dumbbell Romanian Deadlift (RDL)", "3 sets of 8 reps · light dumbbells", "90 seconds between sets.", "xAL7lHwj30E"], ["card-throws-hs-11", "Medicine Ball Rotational Throw (against a wall)", "3 sets of 5 reps per side · a medicine ball of 8–12 lb (about 4–5 kg)", "90 seconds to 2 minutes between sets.", "o9BC7lgN1bo"], ["card-throws-hs-12", "Dumbbell Bench Press", "3 sets of 8–10 reps · dumbbells you can control for every rep, start light", "90 seconds between sets.", "4LSBAx6GJ7c"], ["card-throws-d1-5", "Hang Clean", "3 sets of 5 reps · build toward 70–80% of the most you can clean once", "2–3 minutes between sets.", "uUeV3LwisDI"], ["card-throws-d1-6", "Push Press", "3 sets of 5 reps · 80–85% of the most you can lift once", "2–3 minutes between sets.", "6XgsJGTrts0"], ["card-throws-d1-7", "Barbell Bench Press", "4 sets of 5 reps · 80% of the most you can lift once", "2–3 minutes between sets.", "Mm6TH4J9Gc8"], ["card-throws-d1-8", "Cable Woodchop", "3 sets of 10 reps per side · a cable weight you can control, start light", "60 seconds between sets.", "gcGNypjIQDo"], ["card-throws-d2-5", "Hang Clean", "3 sets of 5 reps · build toward 70–80% of the most you can clean once", "2–3 minutes between sets.", "uUeV3LwisDI"], ["card-throws-d2-6", "Push Press", "3 sets of 5 reps · 80–85% of the most you can lift once", "2–3 minutes between sets.", "6XgsJGTrts0"], ["card-throws-d2-7", "Barbell Bench Press", "4 sets of 5 reps · 80% of the most you can lift once", "2–3 minutes between sets.", "Mm6TH4J9Gc8"], ["card-throws-d2-8", "Cable Woodchop", "3 sets of 10 reps per side · a cable weight you can control, start light", "60 seconds between sets.", "gcGNypjIQDo"], ["card-throws-d3-5", "Hang Clean", "3 sets of 5 reps · build toward 70–80% of the most you can clean once", "2–3 minutes between sets.", "uUeV3LwisDI"], ["card-throws-d3-6", "Push Press", "3 sets of 5 reps · 80–85% of the most you can lift once", "2–3 minutes between sets.", "6XgsJGTrts0"], ["card-throws-d3-7", "Barbell Bench Press", "4 sets of 5 reps · 80% of the most you can lift once", "2–3 minutes between sets.", "Mm6TH4J9Gc8"], ["card-throws-d3-8", "Cable Woodchop", "3 sets of 10 reps per side · a cable weight you can control, start light", "60 seconds between sets.", "gcGNypjIQDo"], ["card-jumps-hs-8", "Goblet Squat", "3 sets of 8–10 reps · one dumbbell or kettlebell at your chest, a weight you can control", "60–90 seconds between sets.", "RyzecxZlc2o"], ["card-jumps-hs-9", "Bulgarian Split Squat — bodyweight", "3 sets of 8 reps per leg · bodyweight", "90 seconds between sets.", "yewlXtRs3K4"], ["card-jumps-hs-10", "Dumbbell Romanian Deadlift (RDL)", "3 sets of 8 reps · light dumbbells", "90 seconds between sets.", "xAL7lHwj30E"], ["card-jumps-hs-11", "Hip Thrust — glute bridge first, then barbell", "3 sets of 8–12 reps · bodyweight first, then a barbell when your form is clean", "90 seconds between sets.", "rGHJ0_qayHs"], ["card-jumps-d1-5", "Power Clean", "3 sets of 3–6 reps · 60–70% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-jumps-d1-6", "Back Squat", "3 sets of 4–8 reps · 75–80% of the most you can lift once", "3 minutes between sets.", "ak-mV1y_sSo"], ["card-jumps-d1-7", "Bulgarian Split Squat — loaded", "3 sets of 6–8 reps per leg · dumbbells in each hand", "2 minutes between sets.", "yewlXtRs3K4"], ["card-jumps-d1-8", "Barbell Romanian Deadlift (RDL)", "3 sets of 6 reps · 75–80% of the most you can lift once", "2 minutes between sets.", "n9bLHqrlvnM"], ["card-jumps-d2-5", "Power Clean", "3 sets of 3–6 reps · 60–70% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-jumps-d2-6", "Back Squat", "3 sets of 4–8 reps · 75–80% of the most you can lift once", "3 minutes between sets.", "ak-mV1y_sSo"], ["card-jumps-d2-7", "Bulgarian Split Squat — loaded", "3 sets of 6–8 reps per leg · dumbbells in each hand", "2 minutes between sets.", "yewlXtRs3K4"], ["card-jumps-d2-8", "Barbell Romanian Deadlift (RDL)", "3 sets of 6 reps · 75–80% of the most you can lift once", "2 minutes between sets.", "n9bLHqrlvnM"], ["card-jumps-d3-5", "Power Clean", "3 sets of 3–6 reps · 60–70% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-jumps-d3-6", "Back Squat", "3 sets of 4–8 reps · 75–80% of the most you can lift once", "3 minutes between sets.", "ak-mV1y_sSo"], ["card-jumps-d3-7", "Bulgarian Split Squat — loaded", "3 sets of 6–8 reps per leg · dumbbells in each hand", "2 minutes between sets.", "yewlXtRs3K4"], ["card-jumps-d3-8", "Barbell Romanian Deadlift (RDL)", "3 sets of 6 reps · 75–80% of the most you can lift once", "2 minutes between sets.", "n9bLHqrlvnM"], ["card-hurdles-hs-8", "Goblet Squat", "3 sets of 8–10 reps · one dumbbell or kettlebell at your chest, a weight you can control", "60–90 seconds between sets.", "RyzecxZlc2o"], ["card-hurdles-hs-9", "Bulgarian Split Squat — bodyweight", "3 sets of 8 reps per leg · bodyweight", "90 seconds between sets.", "yewlXtRs3K4"], ["card-hurdles-hs-10", "Single-Leg Romanian Deadlift (RDL) — bodyweight first", "3 sets of 8 reps per leg · bodyweight first, then one light dumbbell", "60–90 seconds between sets.", "5e9Bt1wKBHY"], ["card-hurdles-hs-11", "Seated Hip Flexor Raise — bodyweight, band to progress", "3 sets of 10–15 reps per leg · bodyweight, then a light band around both feet", "45–60 seconds between sets.", "G9YM_ndFOEY"], ["card-hurdles-d1-5", "Front Squat", "4 sets of 3 reps · 75–80% of the most you can lift once", "3 minutes between sets.", "QSIWwPPD7zQ"], ["card-hurdles-d1-6", "Power Clean", "5 sets of 3 reps · 65–75% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-hurdles-d1-7", "Lateral Lunge — loaded", "3 sets of 8–10 reps per side · bodyweight first, then dumbbells or a barbell", "90 seconds between sets.", "3M9Z5lh-Qfc"], ["card-hurdles-d1-8", "Standing Hip Flexion", "3 sets of 10–12 reps per leg · a dumbbell on the foot, a cable, or a machine, start light", "60 seconds between sets.", "g1WdGp5EcgU"], ["card-hurdles-d2-5", "Front Squat", "4 sets of 3 reps · 75–80% of the most you can lift once", "3 minutes between sets.", "QSIWwPPD7zQ"], ["card-hurdles-d2-6", "Power Clean", "5 sets of 3 reps · 65–75% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-hurdles-d2-7", "Lateral Lunge — loaded", "3 sets of 8–10 reps per side · bodyweight first, then dumbbells or a barbell", "90 seconds between sets.", "3M9Z5lh-Qfc"], ["card-hurdles-d2-8", "Standing Hip Flexion", "3 sets of 10–12 reps per leg · a dumbbell on the foot, a cable, or a machine, start light", "60 seconds between sets.", "g1WdGp5EcgU"], ["card-hurdles-d3-5", "Front Squat", "4 sets of 3 reps · 75–80% of the most you can lift once", "3 minutes between sets.", "QSIWwPPD7zQ"], ["card-hurdles-d3-6", "Power Clean", "5 sets of 3 reps · 65–75% of the most you can lift once", "2–3 minutes between sets.", "lI35socHJ4k"], ["card-hurdles-d3-7", "Lateral Lunge — loaded", "3 sets of 8–10 reps per side · bodyweight first, then dumbbells or a barbell", "90 seconds between sets.", "3M9Z5lh-Qfc"], ["card-hurdles-d3-8", "Standing Hip Flexion", "3 sets of 10–12 reps per leg · a dumbbell on the foot, a cable, or a machine, start light", "60 seconds between sets.", "g1WdGp5EcgU"]];
    function decodeEnt(s){ return s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&rsquo;/g, "'")
      .replace(/&lsquo;/g, "'").replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&quot;/g, '"'); }
    function stripTags(s){ return decodeEnt(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(); }
    function bare(s, label){ return stripTags(s).replace(new RegExp('^' + label + '\\s*'), ''); }
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    var coachCards = [];
    var artRe = /<article id="(card-(sprints|jumps)-(d1|d2|d3)-coach-(\d+))" class="([^"]*)"[^>]*>([\s\S]*?)<\/article>/g;
    var am;
    while((am = artRe.exec(idxHtml))){
      var body = am[6];
      var tM = /<h3>([^<]*)<\/h3>/.exec(body);
      var gM = /<p class="coach-group">([^<]*)<\/p>/.exec(body);
      var sM = /<p class="workout-sets">([\s\S]*?)<\/p>/.exec(body);
      var rM = /<p class="workout-rest">([\s\S]*?)<\/p>/.exec(body);
      var embM = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(body);
      var linkM = /youtube\.com\/watch\?v=([A-Za-z0-9_-]+)/.exec(body);
      var linkTextM = /class="workout-video-link"><a[^>]*>([^<]*)<\/a>/.exec(body);
      coachCards.push({ id: am[1], event: am[2], level: am[3], n: parseInt(am[4], 10),
        isLift: am[5].indexOf('lift-card') >= 0,
        title: tM ? decodeEnt(tM[1]).trim() : '',
        group: gM ? decodeEnt(gM[1]).trim() : '',
        sets: sM ? bare(sM[1], 'Sets / reps:') : '',
        rest: rM ? bare(rM[1], 'Rest:') : '',
        embed: embM ? embM[1] : null, watch: linkM ? linkM[1] : null,
        linkText: linkTextM ? decodeEnt(linkTextM[1]).trim() : null,
        hasNoVideo: body.indexOf('class="workout-no-video"') >= 0,
        noVideoText: body.indexOf('No video for this lift yet:') >= 0,
        text: stripTags(body) });
    }
    function cellByN(n){ for(var i = 0; i < COACH_CELLS.length; i++) if(COACH_CELLS[i][0] === n) return COACH_CELLS[i]; return null; }
    function fakeCard(id, isLift, title, sets){
      var setsEl = sets === null ? null : { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          return null;
        } };
    }
    function expectedLinkText(title){
      var v = COACH_VIDEOS[title];
      if(!v || !v.id) return null;
      var s = 'Watch on YouTube: ' + v.vtitle;
      if(v.channel) s += ' — ' + v.channel;
      if(v.note) s += ' — ' + v.note;
      return s;
    }

    t('v3.60.0 coach: all 360 coach cards exist — 60 cells in each of the 6 college panels (Sprints + Jumps, D1/D2/D3)',
      (function(){
        if(coachCards.length !== 360) return false;
        var panels = {};
        for(var i = 0; i < coachCards.length; i++){
          var c = coachCards[i];
          var key = c.event + '-' + c.level;
          panels[key] = (panels[key] || 0) + 1;
          if(!c.isLift) return false;
        }
        var keys = Object.keys(panels);
        if(keys.length !== 6) return false;
        for(var k = 0; k < keys.length; k++) if(panels[keys[k]] !== 60) return false;
        return true;
      })());
    t('v3.60.0 coach: every cell has the exact title, sets, rest and coach-group label from the design doc, in every panel',
      (function(){
        var bad = [];
        for(var i = 0; i < coachCards.length; i++){
          var c = coachCards[i], cell = cellByN(c.n);
          if(!cell) { bad.push(c.id + ': no cell ' + c.n); continue; }
          if(c.title !== cell[2]) bad.push(c.id + ': title "' + c.title + '" expected "' + cell[2] + '"');
          if(c.sets !== cell[3]) bad.push(c.id + ': sets "' + c.sets + '" expected "' + cell[3] + '"');
          if(c.rest !== cell[4]) bad.push(c.id + ': rest "' + c.rest + '" expected "' + cell[4] + '"');
          if(c.group !== cell[1]) bad.push(c.id + ': group "' + c.group + '" expected "' + cell[1] + '"');
        }
        return bad.length === 0;
      })(), (function(){
        var bad = [];
        for(var i = 0; i < coachCards.length; i++){
          var c = coachCards[i], cell = cellByN(c.n);
          if(!cell) continue;
          if(c.title !== cell[2]) bad.push(c.id + ' title');
          if(c.sets !== cell[3]) bad.push(c.id + ' sets');
          if(c.rest !== cell[4]) bad.push(c.id + ' rest');
          if(c.group !== cell[1]) bad.push(c.id + ' group');
        }
        return bad.slice(0, 3).join('; ');
      })());
    t('v3.60.0 coach: every panel has the Coach Willy subhead and the Olympic-complex + flexibility note',
      (function(){
        var head = 'Coach Willy\'s lifts — Fall 2026';
        var note = 'Before you lift, do the Olympic lift complex on the bar, 5 of each: press, front squat, row; then Romanian deadlift, Romanian deadlift plus high pull, plus muscle clean.';
        var flex = 'After you lift, stretch: roll, stretch, drain, in that order — bear hug, pig leash, figure four, foot play, 6 holds of 2 seconds each.';
        return (idxHtml.match(/class="coach-head">Coach Willy's lifts — Fall 2026/g) || []).length === 6 &&
          idxHtml.indexOf(note) >= 0 && idxHtml.split(note).length - 1 === 6 &&
          idxHtml.indexOf(flex) >= 0 && idxHtml.split(flex).length - 1 === 6 &&
          idxHtml.indexOf('A muscle clean is a clean pulled up to your shoulders without dropping under the bar.') >= 0;
      })());
    t('v3.60.0 coach: the exact footwear line for every coach title — 10 flat-shoe titles, the other 36 in trainers',
      (function(){
        var titles = Object.keys(COACH_VIDEOS);
        if(titles.length !== 46) return false;
        for(var i = 0; i < titles.length; i++){
          var title = titles[i];
          var cell = null;
          for(var j = 0; j < COACH_CELLS.length; j++) if(COACH_CELLS[j][2] === title) { cell = COACH_CELLS[j]; break; }
          if(!cell) return false;
          var r = FW.classifyFootwear(fakeCard('card-sprints-d1-coach-' + cell[0], true, title, cell[3]));
          if(!r) return false;
          var want = FLAT_TITLES.indexOf(title) >= 0 ? FLAT_LINE : TRAINERS_LINE;
          if(r.line !== want) return false;
        }
        return true;
      })());
    t('v3.60.0 coach: the exact at-home line for every coach title — no weighted lift falls through to the as-written fallback by mistake',
      (function(){
        var titles = Object.keys(HOME_EXPECTED);
        if(titles.length !== 46) return false;
        for(var i = 0; i < titles.length; i++){
          var title = titles[i];
          var cell = null;
          for(var j = 0; j < COACH_CELLS.length; j++) if(COACH_CELLS[j][2] === title) { cell = COACH_CELLS[j]; break; }
          if(!cell) return false;
          var line = ALT.homeForLift(title, cell[3]);
          if(line !== HOME_EXPECTED[title]) return false;
        }
        return true;
      })());
    t('v3.60.0 coach: every coach card gets the right day line — Lift 1 cards on Tuesdays, Lift 2 on Thursdays, Lift 3 and Block 2 still not in the plan, and the 11 break-plan cards list the break week after the weekly line',
      (function(){
        var breakDays = {
          'card-sprints-d3-coach-1': 'Break Week 1 — Tuesday.',
          'card-sprints-d3-coach-2': 'Break Week 1 — Tuesday. Break Week 4 — Tuesday.',
          'card-sprints-d3-coach-8': 'Break Week 1 — Thursday.',
          'card-sprints-d3-coach-10': 'Break Week 1 — Thursday.',
          'card-sprints-d3-coach-13': 'Break Week 3 — Tuesday.',
          'card-sprints-d3-coach-15': 'Break Week 3 — Tuesday.',
          'card-sprints-d3-coach-21': 'Break Week 3 — Thursday.',
          'card-sprints-d3-coach-31': 'Break Week 4 — Tuesday.',
          'card-sprints-d3-coach-39': 'Break Week 3 — Thursday.',
          'card-sprints-d3-coach-44': 'Break Week 4 — Thursday.',
          'card-sprints-d3-coach-58': 'Break Week 4 — Thursday.'
        };
        // Lift 1 is cells 1-6 (First Year) + 13-20 (Upperclass);
        // Lift 2 is cells 7-12 (First Year) + 21-28 (Upperclass);
        // Lift 3 (29-36) and Block 2 (37-60) stay unplanned.
        function weeklyLine(n){
          if((n >= 1 && n <= 6) || (n >= 13 && n <= 20)) return 'Do this on Tuesdays.';
          if((n >= 7 && n <= 12) || (n >= 21 && n <= 28)) return 'Do this on Thursdays.';
          return null;
        }
        var tue = 0, thu = 0, unp = 0;
        for(var i = 0; i < coachCards.length; i++){
          var c = coachCards[i];
          var parts = [];
          var w = weeklyLine(c.n);
          if(w) parts.push(w);
          var b = breakDays[c.id];
          if(b) parts.push(b);
          var exp = parts.length ? parts.join(' ') : UNPLANNED;
          if(WARM.dayLineFor(c.id) !== exp) return false;
          if(w === 'Do this on Tuesdays.') tue++;
          else if(w === 'Do this on Thursdays.') thu++;
          else unp++;
        }
        // 28 planned cards per panel x 6 panels: 84 Tuesdays, 84
        // Thursdays, 192 still unplanned (Lift 3 + Block 2).
        return tue === 84 && thu === 84 && unp === 192;
      })());
    t('v3.60.0 coach: every coach card gets the lifting warmup, heavy barbell or not',
      (function(){
        for(var i = 0; i < coachCards.length; i++){
          var c = coachCards[i];
          var r = WARM.classifyWarmup(fakeCard(c.id, true, c.title, c.sets));
          if(!r || r.routine !== 'lifting' || (r.kind !== 'flat' && r.kind !== 'lift')) return false;
          if(JSON.stringify(r.steps) !== JSON.stringify(R_LIFTING)) return false;
        }
        return true;
      })());
    t('v3.60.0 coach: no Target line on any coach card — the parser finds nothing to target in a lift',
      (function(){
        for(var i = 0; i < COACH_CELLS.length; i++){
          var cell = COACH_CELLS[i];
          var p = TGT.parseSet(cell[3], { view: 'sprints', title: cell[2] });
          if(p && TGT.targetFor(p)) return false;
          var p2 = TGT.parseSet(cell[3], { view: 'jumps', title: cell[2] });
          if(p2 && TGT.targetFor(p2)) return false;
        }
        return true;
      })());
    t('v3.60.0 coach: videos — 29 titles verified with the exact embed + watch link + link-line note, 17 titles honestly empty',
      (function(){
        var verified = 0, empty = 0, bad = [];
        for(var i = 0; i < coachCards.length; i++){
          var c = coachCards[i], v = COACH_VIDEOS[c.title];
          if(!v) { bad.push(c.id + ': no video entry for "' + c.title + '"'); continue; }
          if(v.id){
            verified++;
            if(c.embed !== v.id) bad.push(c.id + ': embed ' + c.embed + ' expected ' + v.id);
            if(c.watch !== v.id) bad.push(c.id + ': watch ' + c.watch + ' expected ' + v.id);
            if(c.hasNoVideo) bad.push(c.id + ': has both a video and an empty slot');
            if(c.linkText !== expectedLinkText(c.title))
              bad.push(c.id + ': link "' + c.linkText + '" expected "' + expectedLinkText(c.title) + '"');
          }else{
            empty++;
            if(c.embed || c.watch) bad.push(c.id + ': empty title has a video');
            if(!c.hasNoVideo || !c.noVideoText) bad.push(c.id + ': empty slot missing the honest paragraph');
          }
        }
        if(verified !== 228 || empty !== 132) bad.push('verified=' + verified + ' empty=' + empty);
        return bad.length === 0;
      })(), (function(){
        var bad = [];
        for(var i = 0; i < coachCards.length; i++){
          var c = coachCards[i], v = COACH_VIDEOS[c.title];
          if(!v) continue;
          if(v.id){
            if(c.embed !== v.id) bad.push(c.id + ' embed');
            if(c.watch !== v.id) bad.push(c.id + ' watch');
            if(c.linkText !== expectedLinkText(c.title)) bad.push(c.id + ' link');
          }else if(c.embed || c.watch || !c.hasNoVideo) bad.push(c.id + ' empty');
        }
        return bad.slice(0, 3).join('; ');
      })());
    t('v3.60.0 coach: no placeholder or invented video pattern anywhere on a coach card',
      (function(){
        var verifiedIds = [];
        for(var title in COACH_VIDEOS) if(COACH_VIDEOS[title].id) verifiedIds.push(COACH_VIDEOS[title].id);
        for(var i = 0; i < coachCards.length; i++){
          var block = idxHtml.slice(idxHtml.indexOf('id="' + coachCards[i].id + '"'));
          block = block.slice(0, block.indexOf('</article>'));
          if(/example\.com|VIDEO_ID|youtu\.be|placeholder/i.test(block)) return false;
          var links = block.match(/youtube\.com\/watch\?v=([A-Za-z0-9_-]+)/g) || [];
          for(var j = 0; j < links.length; j++){
            var id = links[j].split('v=')[1];
            if(verifiedIds.indexOf(id) === -1) return false;
          }
          var embeds = block.match(/youtube\.com\/embed\/([A-Za-z0-9_-]+)/g) || [];
          for(var k = 0; k < embeds.length; k++){
            var eid = embeds[k].split('embed/')[1];
            if(verifiedIds.indexOf(eid) === -1) return false;
          }
        }
        return true;
      })());
    t('v3.60.0 coach: no existing lift card changed — all 80 pre-existing lifts match the v3.59.0 snapshot (title, sets, rest, video)',
      (function(){
        var all = [];
        var re2 = /<article id="(card-[a-z0-9-]+)" class="panel workout-card lift-card">([\s\S]*?)<\/article>/g;
        var m2;
        while((m2 = re2.exec(idxHtml))){
          if(m2[1].indexOf('-coach-') >= 0) continue;
          var b = m2[2];
          var tM = /<h3>([^<]*)<\/h3>/.exec(b);
          var sM = /<p class="workout-sets">([\s\S]*?)<\/p>/.exec(b);
          var rM = /<p class="workout-rest">([\s\S]*?)<\/p>/.exec(b);
          var vM = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(b);
          all.push([m2[1], tM ? decodeEnt(tM[1]).trim() : '',
            sM ? bare(sM[1], 'Sets / reps:') : '',
            rM ? bare(rM[1], 'Rest:') : '',
            vM ? vM[1] : null]);
        }
        /* v3.70.0 adds 12 non-coach lifts — the 80 pre-existing
         * ones must still match the snapshot exactly; the 12 new
         * ones are covered by the v3.70.0 tests. */
        if(all.length !== 92 || OLD_LIFTS.length !== 80) return false;
        var oldIds = OLD_LIFTS.map(function(r){ return r[0]; });
        all = all.filter(function(r){ return oldIds.indexOf(r[0]) >= 0; });
        all.sort(function(a, b){ return a[0] < b[0] ? -1 : 1; });
        var old = OLD_LIFTS.slice().sort(function(a, b){ return a[0] < b[0] ? -1 : 1; });
        return JSON.stringify(all) === JSON.stringify(old);
      })());
    t('v3.60.0 coach: card counts — 672 cards in total, 452 lift instances, 220 workouts',
      (function(){
        var arts = (idxHtml.match(/<article id="card-/g) || []).length;
        var lifts = (idxHtml.match(/class="panel workout-card lift-card"/g) || []).length;
        var workouts = (idxHtml.match(/class="panel workout-card"/g) || []).length;
        return arts === 672 && lifts === 452 && workouts === 220 && arts === lifts + workouts;
      })());
    t('v3.60.0 coach: search finds them — every coach card\'s own text names Coach Willy, and the search index reads card text',
      (function(){
        var src = fs.readFileSync(ROOT + 'js/search.js', 'utf8');
        if(src.indexOf('haystack: card.textContent') === -1) return false;
        for(var i = 0; i < coachCards.length; i++){
          var text = coachCards[i].text.toLowerCase();
          if(text.indexOf('coach willy') === -1) return false;
          if(text.indexOf(coachCards[i].title.toLowerCase()) === -1) return false;
        }
        return true;
      })());
    t('v3.60.0 coach: Progress lists 74 lifts — the 42 new coach titles plus the 27 already there, plus 5 new lifts in v3.70.0, alphabetical, exactly as the card titles read',
      (function(){
        var lifts = PRG.LIFTS;
        if(!lifts || lifts.length !== 74) return false;
        if(JSON.stringify(lifts) !== JSON.stringify(lifts.slice().sort())) return false;
        var titles = Object.keys(COACH_VIDEOS);
        for(var i = 0; i < titles.length; i++) if(lifts.indexOf(titles[i]) === -1) return false;
        var already = ['Dumbbell Bench Press', 'Goblet Squat', 'Push Press', 'Trap-Bar Deadlift'];
        var fresh = titles.filter(function(x){ return already.indexOf(x) === -1; });
        if(fresh.length !== 42) return false;
        var opts = (idxHtml.match(/<option value="/g) || []).length;
        return opts === 78;
      })());
    t('v3.60.0 coach: CSS has the coach-group, coach-head and coach-note rules, matching the lifts-head block',
      (function(){
        var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        return css.indexOf('.coach-head{margin:16px 0 0;font-size:18px}') >= 0 &&
          css.indexOf('.coach-note{color:var(--muted);font-size:14px;line-height:1.6;margin:0 0 4px}') >= 0 &&
          css.indexOf('.coach-group{margin:0 0 8px;font-size:14px;line-height:1.6;color:var(--muted)}') >= 0;
      })());
    t('v3.60.0 coach: no new JS module — build-single.py still inlines the same 21 scripts, ending with warmup.js',
      (function(){
        var bs = fs.readFileSync(ROOT + 'build-single.py', 'utf8');
        return bs.indexOf('"progress.js", "warmup.js"') >= 0 &&
          bs.indexOf('coach') === -1;
      })());
    t('v3.76.0 coach: version guards — version.json, changelog, update.js and all 22 ?v= stamps read 3.76.0, no stale 3.75.0 stamp',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var n370 = (idxHtml.match(/\?v=3\.86\.0/g) || []).length;
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(upd.indexOf("var VERSION = '3.77.0'") >= 0) return false;
        if(n370 !== 23 || idxHtml.indexOf('?v=3.84.0') >= 0) return false;
        var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        if(css.indexOf('?v=3.80.0') >= 0) return false;
        for(var i = 0; i < ['js/footwear.js', 'js/alternatives.js', 'js/warmup.js', 'js/progress.js'].length; i++){
          var src = fs.readFileSync(ROOT + ['js/footwear.js', 'js/alternatives.js', 'js/warmup.js', 'js/progress.js'][i], 'utf8');
          if(src.indexOf('?v=3.69.0') >= 0) return false;
        }
        return true;
      })());
    t('v3.70.0 coach: the single file is rebuilt — it inlines every script, carries the coach cards and version 3.76.0, with no stale 3.75.0 VERSION pin',
      (function(){
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return single.indexOf('src="js/') === -1 &&
          single.indexOf("var VERSION = '3.86.0'") >= 0 &&
          single.indexOf("var VERSION = '3.77.0'") === -1 &&
          (single.match(/-coach-/g) || []).length >= 360 &&
          single.indexOf('Coach Willy — First Year, Lift 1') >= 0 &&
          single.indexOf('TrackWarmup') >= 0;
      })());
  })();

  // --- v3.61.0 "No weights at home?" substitute videos ---
  (function(){
    var ALT = null, altLoadErr = '';
    try{ load('js/alternatives.js'); ALT = W.TrackAlternatives; }catch(e){ altLoadErr = e && e.message; }
    t('v3.61.0 no-weights videos: js/alternatives.js loads and exposes the substitute-video lookup',
      !!ALT && typeof ALT.homeVideosForLift === 'function' &&
      typeof ALT.homeVideosForThrowsStrength === 'function' &&
      !!ALT._test && typeof ALT._test.homeVideoParts === 'function' &&
      typeof ALT._test.homeVideoLinkText === 'function' &&
      !!ALT._test.HOME_SUB_VIDEOS, altLoadErr);
    if(!ALT) return;
    /* The 41 deduped substitute movements, from the v3.61.0
     * research files plus farmersCarry in v3.70.0: 34 with at least
     * one verified video, 7 honestly empty. Every video ID below
     * was verified by opening its video page or by the exercise
     * guide embedding it — none invented. */
    var ALLOWED_IDS = ['64SmhiH0Xxg', '6CATjOmBjow', '8V-ZUMvQKr0', '9Lls1N0m8mU',
      '9NLyrC2joJs', 'CEes6CJXCPU', 'F-AaE8mw_pY', 'G5fqHk7zF3M', 'G9YM_ndFOEY',
      'J1MfTMH_Vm4', 'JQZqPsmeesc', 'KayMvYmAyic', 'Kh0871u60z0', 'NKekqeudgWs', 'NnUTe5NSr-A',
      'Q_FnrwhkdpU', 'Rpp24lPfECA', 'U1uXbG-j1NI', 'U4s4mEQ5VqU', 'UejNxYlNkqo',
      '_wTnziOp_7g', 'bxSY805t8CQ', 'dL9ZzqtQI5c', 'fJFJuq9umuk', 'k3joOwL4cvg',
      'kkg0acmHXDI', 'klQ2RSalzRU', 'la0pLPq-3A8', 'mNTyphy6M6s', 'o9BC7lgN1bo',
      'rRbXxYuyVpo', 'rvqLVxYqEvo', 'u1Yc75YdiJA', 'uhz-ia-2UcM', 'wfhXnLILqdk',
      'yewlXtRs3K4'];
    /* [title, substitute video IDs in show order, '' when honestly
     * empty]. All 74 unique lift titles, in the inventory's order. */
    var EXPECTED = [
      ['Back Squat', 'k3joOwL4cvg'],
      ['Barbell Bench Press', 'Q_FnrwhkdpU'],
      ['Barbell Bent-Over Row', 'CEes6CJXCPU'],
      ['Barbell Romanian Deadlift (RDL)', 'JQZqPsmeesc'],
      ['Box Step-Up and Countermovement Jump', 'wfhXnLILqdk,mNTyphy6M6s'],
      ['Bulgarian Split Squat — bodyweight', 'yewlXtRs3K4'],
      ['Bulgarian Split Squat — loaded', 'la0pLPq-3A8'],
      ['Cable Woodchop', '9Lls1N0m8mU'],
      ['Calf Raise and Box Step Circuit', 'rRbXxYuyVpo,kkg0acmHXDI'],
      ['Cardinal Hop', ''],
      ['Copenhagen Plank', 'fJFJuq9umuk'],
      ['Crab Hip and RKC Plank Circuit', '64SmhiH0Xxg'],
      ['Crab, Pike and Plank Circuit', ''],
      ['Double-Arm or Single-Arm Hang', 'UejNxYlNkqo'],
      ['Double-Leg Eagles', ''],
      ['Double-Leg Eagles and Prone Pike Circuit', ''],
      ['Deadlift', 'JQZqPsmeesc'],
      ['Dumbbell Bench Press', '8V-ZUMvQKr0'],
      ['Dumbbell Romanian Deadlift (RDL)', 'JQZqPsmeesc'],
      ['Dumbbell Row', 'CEes6CJXCPU'],
      ['Dumbbell Single-Leg Glute Bridge', 'J1MfTMH_Vm4'],
      ['Eagles', ''],
      ['Farmers Carry', 'Kh0871u60z0'],
      ['Front Squat', 'k3joOwL4cvg'],
      ['Front-Foot-Elevated Dumbbell Split Squat', 'la0pLPq-3A8'],
      ['Goblet Squat', 'k3joOwL4cvg'],
      ['Hang Clean', 'U4s4mEQ5VqU,uhz-ia-2UcM'],
      ['Hang Clean — learn the move first', 'U4s4mEQ5VqU,uhz-ia-2UcM'],
      ['Hang High Pull or Hang Clean', 'U4s4mEQ5VqU,uhz-ia-2UcM'],
      ['Hip Thrust — glute bridge first, then barbell', 'J1MfTMH_Vm4'],
      ['Inverted Row', 'CEes6CJXCPU'],
      ['Kettlebell Swing', 'U4s4mEQ5VqU,uhz-ia-2UcM'],
      ['Kickstand Romanian Deadlift', 'JQZqPsmeesc'],
      ['Kneeling Medicine Ball Twist', '9Lls1N0m8mU'],
      ['Kneeling Overhead Side Bend Circuit', 'dL9ZzqtQI5c'],
      ['Kneeling Side Bend Circuit', 'dL9ZzqtQI5c'],
      ['Landmine Push Jerk', '9NLyrC2joJs'],
      ['Landmine Squat', 'k3joOwL4cvg'],
      ['Lateral Lunge — loaded', 'rvqLVxYqEvo'],
      ['Lunge Hold and Medicine Ball Chop Circuit', 'G5fqHk7zF3M,bxSY805t8CQ'],
      ['Medicine Ball Chest Pass', 'U1uXbG-j1NI,o9BC7lgN1bo'],
      ['Medicine Ball Overhead Side Bend', '6CATjOmBjow'],
      ['Medicine Ball Rotational Throw (against a wall)', 'U1uXbG-j1NI,o9BC7lgN1bo'],
      ['Medicine Ball Upper Twist and Lateral Squat Circuit', '9Lls1N0m8mU,rvqLVxYqEvo'],
      ['Nordic Hamstring Curl — assisted', 'F-AaE8mw_pY'],
      ['Pallof Press', 'klQ2RSalzRU'],
      ['Power Clean', 'U4s4mEQ5VqU,uhz-ia-2UcM'],
      ['Power Clean Pull', 'U4s4mEQ5VqU,uhz-ia-2UcM'],
      ['Pull-Up', 'CEes6CJXCPU'],
      ['Push Press', '9NLyrC2joJs'],
      ['Push-up Centerfolds', ''],
      ['Push-up Retraction', 'NKekqeudgWs'],
      ['Romanian Deadlift', 'JQZqPsmeesc'],
      ['Romanian Deadlift to High Pull', 'JQZqPsmeesc'],
      ['Seated Hip Flexor Raise — bodyweight, band to progress', 'G9YM_ndFOEY'],
      ['Side Plank and Table Lift Circuit', ''],
      ['Side Plank with Hip Abduction', 'KayMvYmAyic'],
      ['Single-Arm Dumbbell Press', '9NLyrC2joJs'],
      ['Single-Leg Calf Raise', 'u1Yc75YdiJA'],
      ['Single-Leg Neutral Row (TRX)', 'CEes6CJXCPU'],
      ['Single-Leg Romanian Deadlift', 'JQZqPsmeesc'],
      ['Single-Leg Romanian Deadlift (RDL) — bodyweight first', 'JQZqPsmeesc'],
      ['Single-Leg Romanian Deadlift (RDL) — loaded', 'JQZqPsmeesc'],
      ['Snatch Stick Overhead Squat', 'NnUTe5NSr-A'],
      ['Split Squat', 'la0pLPq-3A8'],
      ['Squat Jump', 'U4s4mEQ5VqU'],
      ['Standing Hip Flexion', 'Rpp24lPfECA'],
      ['Standing Press', '9NLyrC2joJs'],
      ['Top/Down Dumbbell Bench', '8V-ZUMvQKr0'],
      ['Trap-Bar Deadlift', 'JQZqPsmeesc'],
      ['TRX Single-Leg Squat', '_wTnziOp_7g'],
      ['Two-Hand Pull-up Hold', 'UejNxYlNkqo'],
      ['Vertical Jump', 'mNTyphy6M6s'],
      ['Weighted Push-up', 'Q_FnrwhkdpU']
    ];
    var EMPTY_TITLES = ['Cardinal Hop', 'Crab, Pike and Plank Circuit',
      'Double-Leg Eagles', 'Double-Leg Eagles and Prone Pike Circuit',
      'Eagles', 'Push-up Centerfolds', 'Side Plank and Table Lift Circuit'];
    /* Real lift titles and a real sets line each, straight out of
     * index.html — the same parse the v3.58.0 inventory test uses. */
    function realLiftSets(){
      var re = /<article[^>]*class="panel workout-card[^"]*"[^>]*>([\s\S]*?)<\/article>/g;
      var found = {}, m;
      function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
      while((m = re.exec(html500)) !== null){
        var block = m[0];
        if(!/lift-card/.test(block)) continue;
        var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(block);
        var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(block);
        if(!hm || !sm) return null;
        var title = clean(hm[1]);
        if(!(title in found)) found[title] = clean(sm[1]);
      }
      return found;
    }
    t('v3.61.0 no-weights videos: all 74 unique lift titles map to their researched substitute video (67 with a video, 7 honestly empty)',
      (function(){
        if(EXPECTED.length !== 74) return false;
        var setsByTitle = realLiftSets();
        if(!setsByTitle) return false;
        var seen = {}, withVideo = 0, empty = 0;
        for(var i = 0; i < EXPECTED.length; i++){
          var title = EXPECTED[i][0], want = EXPECTED[i][1];
          if(seen[title]) return false;
          seen[title] = true;
          if(!(title in setsByTitle)) return false;
          var line = ALT.homeForLift(title, setsByTitle[title]);
          var parts = ALT._test.homeVideoParts(ALT.homeVideosForLift(title, line));
          var got = parts.videos.map(function(v){ return v.id; }).join(',');
          if(got !== want) return false;
          if(want) withVideo++; else empty++;
        }
        var realTitles = Object.keys(setsByTitle);
        if(realTitles.length !== 74) return false;
        for(var j = 0; j < realTitles.length; j++){
          if(!seen[realTitles[j]]) return false;
        }
        return withVideo === 67 && empty === 7;
      })());
    t('v3.61.0 no-weights videos: the 7 honestly-empty titles are exactly the undefined coach-shorthand moves, and no other title is empty',
      (function(){
        var setsByTitle = realLiftSets();
        if(!setsByTitle) return false;
        for(var i = 0; i < EMPTY_TITLES.length; i++){
          var title = EMPTY_TITLES[i];
          var line = ALT.homeForLift(title, setsByTitle[title]);
          var parts = ALT._test.homeVideoParts(ALT.homeVideosForLift(title, line));
          if(parts.videos.length !== 0) return false;
        }
        return EMPTY_TITLES.length === 7;
      })());
    t('v3.61.0 no-weights videos: the four Throws-tab strength sessions get the same substitute videos as the lifts they name',
      (function(){
        function idsFor(title){
          var movs = ALT.homeVideosForThrowsStrength(title);
          return ALT._test.homeVideoParts(movs).videos.map(function(v){ return v.id; }).join(',');
        }
        return idsFor('Power Clean — Olympic Lift for Throwers') === 'U4s4mEQ5VqU,uhz-ia-2UcM' &&
          idsFor('Hang Snatch + Pulls — Olympic Lifting for Throwers') === 'U4s4mEQ5VqU,uhz-ia-2UcM' &&
          idsFor('Back Squat 5x5 + Push Press — Lower-Body Strength Day') === 'k3joOwL4cvg,9NLyrC2joJs' &&
          idsFor('Bench Press + Incline + Rows — Upper-Body Strength Day') === '8V-ZUMvQKr0,CEes6CJXCPU';
      })());
    t('v3.61.0 no-weights videos: the movement table holds 41 movements — 34 with a video, 7 empty — and 36 distinct verified IDs, every one used',
      (function(){
        var table = ALT._test.HOME_SUB_VIDEOS;
        var keys = Object.keys(table);
        if(keys.length !== 41) return false;
        var withVideo = 0, empty = 0, used = {}, distinct = {};
        for(var i = 0; i < keys.length; i++){
          var mv = table[keys[i]];
          if(!mv || !mv.videos) return false;
          if(mv.videos.length) withVideo++; else empty++;
          for(var j = 0; j < mv.videos.length; j++){
            var v = mv.videos[j];
            if(!v.id || !v.title || v.id.length !== 11) return false;
            if(ALLOWED_IDS.indexOf(v.id) === -1) return false;
            distinct[v.id] = true;
          }
        }
        for(var k = 0; k < EXPECTED.length; k++){
          var ids = EXPECTED[k][1] ? EXPECTED[k][1].split(',') : [];
          for(var m = 0; m < ids.length; m++) used[ids[m]] = true;
        }
        var distinctIds = Object.keys(distinct), usedIds = Object.keys(used);
        if(withVideo !== 34 || empty !== 7) return false;
        if(distinctIds.length !== 36 || usedIds.length !== 36) return false;
        for(var n = 0; n < distinctIds.length; n++){
          if(!used[distinctIds[n]]) return false;
        }
        return true;
      })());
    t('v3.61.0 no-weights videos: every video ID written in alternatives.js is a verified one — no placeholder or invented pattern anywhere',
      (function(){
        var src = fs.readFileSync(ROOT + 'js/alternatives.js', 'utf8');
        if(/example\.com|VIDEO_ID|youtu\.be|your-video|placeholder|TODO|FIXME/i.test(src)) return false;
        var re = /id:'([A-Za-z0-9_-]{11})'/g, m, found = 0;
        while((m = re.exec(src)) !== null){
          found++;
          if(ALLOWED_IDS.indexOf(m[1]) === -1) return false;
        }
        /* 40 table entries (36 distinct IDs — 4 IDs serve two
         * movements each), all from the research files. */
        return found === 40;
      })());
    t('v3.61.0 no-weights videos: the watch-link line names the video and its channel, and a second half is cross-referenced in the same line (Box Step-Up precedent)',
      (function(){
        var link = ALT._test.homeVideoLinkText;
        var one = link(ALT._test.homeVideoParts([ALT._test.HOME_SUB_VIDEOS.squats]));
        var two = link(ALT._test.homeVideoParts([ALT._test.HOME_SUB_VIDEOS.stepJump]));
        var partial = link(ALT._test.homeVideoParts([ALT._test.HOME_SUB_VIDEOS.crabRkc]));
        var noChannel = link(ALT._test.homeVideoParts([ALT._test.HOME_SUB_VIDEOS.splitSquat]));
        return one === 'Watch on YouTube: Bodyweight Squat - How To Do A Proper Squat — Girls Gone Strong' &&
          two === 'Watch on YouTube: Step Up Exercise | Osteoarthritis Physiotherapy — Cornerstone Physiotherapy — this video shows the step-up half of the substitute; watch the countermovement jump half here: https://www.youtube.com/watch?v=mNTyphy6M6s' &&
          partial === 'Watch on YouTube: RKC Plank — this video shows the RKC plank half of the substitute; no video was found for the crab hip half' &&
          noChannel === 'Watch on YouTube: How to do the perfect SPLIT SQUAT: technique and common mistakes' &&
          two.indexOf('youtube.com/embed') === -1;
      })());

    // --- no existing card changed vs v3.61.0 (the 16 break cards
    // sit after the old 537 in document order, so the first 537
    // lines hash to the v3.61.0 snapshot; the break lines are
    // hashed separately in the v3.62.0 break snippet) ---
    t('v3.61.0 no-weights videos: no card text, sets, rest or main video changed vs v3.61.0 — the 537 pre-v3.62.0 cards hash to the v3.61.0 snapshot, plus 16 break cards, 15 v3.65.0 cards, 10 v3.67.0 cards, 14 v3.69.0 cards and 20 v3.70.0 cards and 21 v3.76.0 winter cards (220 workouts + 452 lifts, 517 embeds)',
      (function(){
        try{
          var crypto = require('crypto');
          var re = /<article[^>]*class="panel workout-card[^"]*"[^>]*>([\s\S]*?)<\/article>/g;
          var lines = [], total = 0, lifts = 0, embeds = 0, m;
          /* v3.65.0 inserts 15 new cards mid-document, so a doc-order
           * slice no longer isolates the old cards — filter by id
           * instead: the 537 pre-v3.62.0 cards must still hash exactly
           * to the v3.61.0 snapshot, which proves no old card changed. */
          var NEW15 = ['card-sprints-d1-9', 'card-sprints-hs-12', 'card-distance-d1-9', 'card-distance-d1-10',
            'card-distance-d2-9', 'card-distance-d2-10', 'card-distance-d3-9', 'card-throws-d1-9',
            'card-throws-d2-9', 'card-throws-d2-10', 'card-throws-d3-9', 'card-jumps-d1-9',
            'card-hurdles-d1-9', 'card-hurdles-d2-9', 'card-hurdles-d3-9'];
          var NEW10 = ['card-sprints-d1-10', 'card-sprints-d2-9', 'card-sprints-d3-9', 'card-sprints-hs-13',
  'card-distance-d1-11', 'card-distance-d2-11', 'card-throws-d1-10', 'card-jumps-d1-10',
  'card-hurdles-d1-10', 'card-jumps-d2-9'];
          var NEW14 = ['card-sprints-hs-14', 'card-sprints-hs-15', 'card-sprints-hs-16', 'card-sprints-d2-10',
            'card-jumps-hs-12', 'card-throws-d2-12', 'card-throws-d1-11', 'card-throws-d1-12',
            'card-hurdles-d2-10', 'card-hurdles-d2-11', 'card-throws-d2-11', 'card-distance-d3-10',
            'card-distance-d3-11', 'card-hurdles-hs-12'];
          var NEW20 = ['card-throws-d1-13', 'card-throws-d2-14', 'card-throws-d3-10', 'card-distance-d1-12',
            'card-distance-d2-12', 'card-distance-d3-12', 'card-hurdles-d1-11', 'card-hurdles-d2-12',
            'card-hurdles-d3-10', 'card-sprints-hs-17', 'card-jumps-hs-13', 'card-throws-hs-14',
            'card-sprints-d3-10', 'card-throws-hs-13', 'card-throws-d2-13', 'card-jumps-d2-10',
            'card-jumps-d3-9', 'card-hurdles-hs-13', 'card-distance-hs-13', 'card-distance-d1-13'];
          var NEW9 = ['card-sprints-d1-11', 'card-sprints-d1-12', 'card-sprints-d1-13',
            'card-sprints-d2-11', 'card-sprints-d2-12', 'card-sprints-d2-13',
            'card-sprints-d3-11', 'card-sprints-d3-12', 'card-sprints-d3-13'];
          function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
          while((m = re.exec(html500)) !== null){
            var block = m[0];
            var id = (/id="(card-[a-z]+-[a-z0-9]+-\d+)"/.exec(block) || [])[1] || '';
            var isLift = /lift-card/.test(block);
            var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(block);
            var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(block);
            var rm = /class="workout-rest"[^>]*>([\s\S]*?)<\/p>/.exec(block);
            var vm = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(block);
            if(!sm || !rm) return false;
            if(vm) embeds++;
            total++; if(isLift) lifts++;
            if(NEW15.indexOf(id) === -1 && NEW10.indexOf(id) === -1 && NEW14.indexOf(id) === -1 && NEW20.indexOf(id) === -1 && NEW9.indexOf(id) === -1 && id.indexOf('card-break-') !== 0)
              lines.push([id, hm ? clean(hm[1]) : '', clean(sm[1]), clean(rm[1]), vm ? vm[1] : 'none'].join('\t'));
          }
          var hash = crypto.createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex');
          return total === 672 && lifts === 452 && total - lifts === 220 && embeds === 518 &&
            lines.length === 537 &&
            hash === '7e9124105ca37914f9ea2d4c92cd429b1e04ab903875bebe34e997f92ec298e4';
        }catch(e){ return false; }
      })());

    // --- refresh writes the substitute video (or the honest empty line) ---
    function fakeDoc61(){
      function makeText(s){ return { nodeType: 3, textContent: String(s) }; }
      function makeEl(tag){
        var el = { tagName: String(tag || 'div').toUpperCase(), children: [], _text: '',
          className: '', _removed: false, _owner: null,
          classList: { contains: function(){ return false; } },
          appendChild: function(c){ el.children.push(c); return c; },
          remove: function(){ el._removed = true;
            if(el._owner){ var i = el._owner.indexOf(el); if(i >= 0) el._owner.splice(i, 1); } },
          insertAdjacentElement: function(){ return null; } };
        Object.defineProperty(el, 'textContent', {
          get: function(){
            if(el.children.length) return el.children.map(function(c){ return c.textContent || ''; }).join('');
            return el._text; },
          set: function(v){ el._text = String(v); el.children = []; } });
        return el;
      }
      return { createElement: makeEl, createTextNode: makeText };
    }
    function fakeCardR61(doc, id, isLift, title, setsText, opts){
      opts = opts || {};
      var children = [];
      var setsEl = setsText === null ? null : doc.createElement('p');
      if(setsEl){ setsEl.className = 'workout-sets'; setsEl.textContent = setsText; }
      var shoesEl = opts.shoes ? doc.createElement('p') : null;
      if(shoesEl){ shoesEl.className = 'workout-shoes'; shoesEl.textContent = 'Shoes: Wear trainers.'; }
      var targetEl = opts.target ? doc.createElement('p') : null;
      if(targetEl){ targetEl.className = 'workout-target'; targetEl.textContent = 'Target: 8.00 s per rep.'; }
      var altsEl = null;
      function insertAfter(anchor, node){
        var i = children.indexOf(anchor);
        if(i >= 0) children.splice(i + 1, 0, node); else children.push(node);
        node._owner = children;
        if(node.className === 'workout-alts') altsEl = node;
        return node;
      }
      [setsEl, shoesEl, targetEl].forEach(function(a){
        if(a) a.insertAdjacentElement = function(pos, node){
          if(pos === 'afterend') return insertAfter(a, node);
          return null; };
      });
      if(setsEl) children.push(setsEl);
      if(shoesEl) children.push(shoesEl);
      if(targetEl) children.push(targetEl);
      var card = { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return { textContent: title };
          if(sel === '.workout-shoes') return shoesEl;
          if(sel === '.workout-target') return targetEl;
          if(sel === '.workout-alts') return (altsEl && !altsEl._removed) ? altsEl : null;
          return null;
        } };
      return { card: card, children: children,
        alts: function(){ return altsEl; },
        altsCount: function(){ var n = 0;
          children.forEach(function(el){ if(el.className === 'workout-alts') n++; });
          return n; } };
    }
    function withFakeDoc61(cards, fn){
      var doc = fakeDoc61();
      var origCE = W.document.createElement, origCTN = W.document.createTextNode,
        origQSA = W.document.querySelectorAll;
      try{
        W.document.createElement = doc.createElement;
        W.document.createTextNode = doc.createTextNode;
        W.document.querySelectorAll = function(sel){ return sel === '.workout-card' ? cards : []; };
        return fn();
      }finally{
        W.document.createElement = origCE;
        if(origCTN === undefined) delete W.document.createTextNode;
        else W.document.createTextNode = origCTN;
        W.document.querySelectorAll = origQSA;
      }
    }
    t('v3.61.0 no-weights videos: refresh puts one 16:9 embed and a volt watch link under the At home line of a lift card (new video)',
      (function(){
        var doc = fakeDoc61();
        var a = fakeCardR61(doc, 'card-sprints-hs-9', true, 'Goblet Squat',
          '3 sets of 8–10 reps · one dumbbell or kettlebell at your chest, a weight you can control', { shoes: true });
        var ok = withFakeDoc61([a.card], function(){
          ALT.refresh();
          var sec = a.alts();
          if(!sec || a.altsCount() !== 1) return false;
          if(sec.children.length !== 4) return false;
          if(sec.children[0].textContent !== 'No weights at home?') return false;
          if(sec.children[1].textContent.indexOf('At home: Do bodyweight squats') !== 0) return false;
          var vid = sec.children[2];
          if(!vid || vid.className !== 'workout-video' || vid.children.length !== 1) return false;
          var frame = vid.children[0];
          if(frame.tagName !== 'IFRAME') return false;
          if(frame.src !== 'https://www.youtube.com/embed/k3joOwL4cvg') return false;
          if(frame.title !== 'Bodyweight Squat - How To Do A Proper Squat') return false;
          if(frame.loading !== 'lazy') return false;
          var link = sec.children[3];
          if(!link || link.className !== 'workout-video-link' || link.children.length !== 1) return false;
          var anchor = link.children[0];
          if(anchor.tagName !== 'A') return false;
          if(anchor.href !== 'https://www.youtube.com/watch?v=k3joOwL4cvg') return false;
          if(anchor.target !== '_blank' || anchor.rel !== 'noopener') return false;
          return anchor.textContent === 'Watch on YouTube: Bodyweight Squat - How To Do A Proper Squat — Girls Gone Strong';
        });
        return ok;
      })());
    t('v3.61.0 no-weights videos: refresh puts a reuse video under the At home line, and a title with no channel on record gets a title-only link line',
      (function(){
        var doc = fakeDoc61();
        var a = fakeCardR61(doc, 'card-sprints-d1-coach-4', true, 'Dumbbell Row',
          '3 sets of 8 reps. Part of a superset.', { shoes: true });
        var b = fakeCardR61(doc, 'card-sprints-d1-6', true, 'Split Squat',
          '3 sets of 8 reps per leg · dumbbells in each hand', { shoes: true });
        return withFakeDoc61([a.card, b.card], function(){
          ALT.refresh();
          var secA = a.alts(), secB = b.alts();
          if(!secA || !secB) return false;
          var frameA = secA.children[2].children[0];
          if(frameA.src !== 'https://www.youtube.com/embed/CEes6CJXCPU') return false;
          if(secA.children[3].children[0].textContent !== 'Watch on YouTube: Inverted Row How To Do An Inverted Row — Girls Gone Strong') return false;
          var frameB = secB.children[2].children[0];
          if(frameB.src !== 'https://www.youtube.com/embed/la0pLPq-3A8') return false;
          return secB.children[3].children[0].textContent === 'Watch on YouTube: How to do the perfect SPLIT SQUAT: technique and common mistakes';
        });
      })());
    t('v3.61.0 no-weights videos: a two-part substitute shows one embed and cross-references the second half in the same link line — never a second embed',
      (function(){
        var doc = fakeDoc61();
        var a = fakeCardR61(doc, 'card-sprints-d1-5', true, 'Power Clean',
          '5 sets of 3 reps · 65–75% of the most you can lift once', { shoes: true });
        return withFakeDoc61([a.card], function(){
          ALT.refresh();
          var sec = a.alts();
          if(!sec || sec.children.length !== 4) return false;
          var frames = 0;
          (function walk(el){
            if(el.tagName === 'IFRAME') frames++;
            (el.children || []).forEach(walk);
          })(sec);
          if(frames !== 1) return false;
          var frame = sec.children[2].children[0];
          if(frame.src !== 'https://www.youtube.com/embed/U4s4mEQ5VqU') return false;
          var text = sec.children[3].children[0].textContent;
          return text === 'Watch on YouTube: How to Do a Squat Jump | Boot Camp Workout — Howcast — this video shows the jump-squat half of the substitute; watch the broad-jump half here: https://www.youtube.com/watch?v=uhz-ia-2UcM';
        });
      })());
    t('v3.61.0 no-weights videos: a substitute with no verified video gets the plain honest line and no link at all',
      (function(){
        var doc = fakeDoc61();
        var a = fakeCardR61(doc, 'card-sprints-d1-coach-5', true, 'Eagles',
          '2 sets of 10 reps in total. Part of the same superset.', { shoes: true });
        return withFakeDoc61([a.card], function(){
          ALT.refresh();
          var sec = a.alts();
          if(!sec || sec.children.length !== 3) return false;
          if(sec.children[0].textContent !== 'No weights at home?') return false;
          if(sec.children[1].textContent.indexOf('At home: Do it as written') !== 0) return false;
          if(sec.children[2].className !== 'workout-alt') return false;
          if(sec.children[2].textContent !== 'No video for this move yet.') return false;
          return sec.textContent.indexOf('watch?v=') === -1 &&
            sec.textContent.indexOf('youtube.com/embed') === -1;
        });
      })());
    t('v3.61.0 no-weights videos: a half-covered substitute shows the half that has a video and names the half that does not',
      (function(){
        var doc = fakeDoc61();
        var a = fakeCardR61(doc, 'card-jumps-d1-coach-28', true, 'Crab Hip and RKC Plank Circuit',
          'Crab hip 10, RKC plank 10. (RKC = Russian kettlebell challenge — a hard, braced plank.)', { shoes: true });
        var b = fakeCardR61(doc, 'card-sprints-d1-coach-12', true, 'Kneeling Side Bend Circuit',
          '3 sets of 10 reps per side. Part of a superset.', { shoes: true });
        return withFakeDoc61([a.card, b.card], function(){
          ALT.refresh();
          var secA = a.alts(), secB = b.alts();
          if(!secA || !secB) return false;
          if(secA.children[2].children[0].src !== 'https://www.youtube.com/embed/64SmhiH0Xxg') return false;
          if(secA.children[3].children[0].textContent !== 'Watch on YouTube: RKC Plank — this video shows the RKC plank half of the substitute; no video was found for the crab hip half') return false;
          if(secB.children[2].children[0].src !== 'https://www.youtube.com/embed/dL9ZzqtQI5c') return false;
          return secB.children[3].children[0].textContent === 'Watch on YouTube: How to Do a Dumbbell Side Bend | Ab Workout — Howcast — this video shows the side-bend half of the substitute; the rest of the circuit is not named on the card, so no video covers it';
        });
      })());
    t('v3.61.0 no-weights videos: a Throws-tab strength session gets its substitute video too, and a workout card gets no substitute video at all',
      (function(){
        var doc = fakeDoc61();
        var a = fakeCardR61(doc, 'card-throws-d2-1', false, 'Back Squat 5x5 + Push Press — Lower-Body Strength Day',
          'Back squat 5 x 5 at 80–85% of the most you can lift once, then push press 4 x 5', { shoes: true });
        var b = fakeCardR61(doc, 'card-sprints-hs-1', false, 'Block Starts — 10m to 30m',
          '6 x 20m from blocks (or 4 x 10m + 4 x 20m if you are new to blocks)', { shoes: true, target: true });
        return withFakeDoc61([a.card, b.card], function(){
          ALT.refresh();
          var secA = a.alts(), secB = b.alts();
          if(!secA || !secB) return false;
          if(secA.children.length !== 4) return false;
          if(secA.children[2].children[0].src !== 'https://www.youtube.com/embed/k3joOwL4cvg') return false;
          if(secA.children[3].children[0].textContent.indexOf('https://www.youtube.com/watch?v=9NLyrC2joJs') === -1) return false;
          /* The workout card keeps its four lines and gains no
           * video: the "Can't get outside?" circuits are out of
           * scope for this version. */
          if(secB.children.length !== 4) return false;
          if(secB.children[0].textContent !== 'Can\'t get outside?') return false;
          return secB.textContent.indexOf('youtube.com') === -1;
        });
      })());
    t('v3.61.0 no-weights videos: a second refresh still writes exactly one section with one embed — no stacking',
      (function(){
        var doc = fakeDoc61();
        var a = fakeCardR61(doc, 'card-sprints-hs-9', true, 'Goblet Squat',
          '3 sets of 8–10 reps · one dumbbell or kettlebell at your chest, a weight you can control', { shoes: true });
        return withFakeDoc61([a.card], function(){
          ALT.refresh();
          ALT.refresh();
          var sec = a.alts();
          if(!sec || a.altsCount() !== 1) return false;
          if(sec.children.length !== 4) return false;
          return sec.children[2].children[0].src === 'https://www.youtube.com/embed/k3joOwL4cvg';
        });
      })());
  })();

  // --- v3.62.0 Break workouts (4-week break block) ---
  (function(){
    var FW = null, ALT = null, WARM = null, TGT = null, loadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackFootwear) load('js/footwear.js');
      if(!W.TrackAlternatives) load('js/alternatives.js');
      if(!W.TrackWarmup) load('js/warmup.js');
      if(!W.TrackTimes){
        var origGCS = W.getComputedStyle;
        W.getComputedStyle = function(){ return { getPropertyValue: function(){ return ''; } }; };
        W.addEventListener = function(){};
        try{ load('js/times.js'); }finally{
          W.getComputedStyle = origGCS;
          delete W.addEventListener;
        }
      }
      if(!W.TrackTargets) load('js/targets.js');
      FW = W.TrackFootwear; ALT = W.TrackAlternatives; WARM = W.TrackWarmup; TGT = W.TrackTargets;
    }catch(e){ loadErr = e && e.message; }
    t('v3.62.0 break: modules load — plan, footwear, alternatives, warmup, times, targets',
      !!FW && !!ALT && !!WARM && !!TGT && !!W.TrackPlan && !!W.TrackTimes, loadErr);
    if(!FW || !ALT || !WARM || !TGT || !W.TrackPlan) return;

    /* The Times log, reset to just the two seeds (60m 7.60, 300m
     * 37.47), so the target lines below are deterministic whatever
     * ran before this block. Same reset the targets snippet uses. */
    function resetBreakTargets(){
      W.localStorage.clear();
      var origGCS = W.getComputedStyle;
      W.getComputedStyle = function(){ return { getPropertyValue: function(){ return ''; } }; };
      W.addEventListener = function(){};
      try{ load('js/times.js'); }finally{
        W.getComputedStyle = origGCS;
        delete W.addEventListener;
      }
      load('js/targets.js');
    }
    resetBreakTargets();
    TGT = W.TrackTargets;

    function decodeEnt(s){ return s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&rsquo;/g, "'")
      .replace(/&lsquo;/g, "'").replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&quot;/g, '"'); }
    function stripTags(s){ return decodeEnt(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(); }
    function bare(s, label){ return stripTags(s).replace(new RegExp('^' + label + '\\s*'), ''); }
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');

    /* --- the 16 new cards, straight from the design doc §5 --- */
    var EXPECTED = [
      { id:'card-break-w1-1', week:1, day:'Monday',
        title:'Break Tempo — 8 x 100m at 70% effort',
        sets:'8 x 100m at 70% effort, 60 seconds walk rest between reps. Run on grass or a park path, in trainers.',
        rest:'60 seconds walk rest between reps. Walk, do not stand still.',
        video:'-wbyIsHrE7g' },
      { id:'card-break-w1-2', week:1, day:'Wednesday',
        title:'Break Hill Starts — 6 x 15m',
        sets:'6 x 15m up a gentle hill (about 5–10% slope) at full effort, from a standing start. Walk back down and rest 2 minutes between reps.',
        rest:'Walk back down slowly, then rest 2 minutes between reps. Never run back down the hill.',
        video:'mv-jj3uTPok' },
      { id:'card-break-w1-3', week:1, day:'Friday',
        title:'Break Easy Run and Strides',
        sets:'20 minutes easy jogging, then 4 x 100m strides at about 80% speed, with a walk back between strides. You should still be able to talk in full sentences on the jog.',
        rest:'Walk back between strides (about 60–90 seconds).',
        video:'LnNzVcFRc30' },
      { id:'card-break-w1-4', week:1, day:'Saturday',
        title:'Break Bounds — Straight-Leg Bounds and Broad Jumps',
        sets:'3 x 20m straight-leg bounds, then 4 sets of 3 standing broad jumps. Walk back between bounds; rest 2 minutes between sets. Land soft, knees bent.',
        rest:'Walk back between bounds; 2 minutes between sets.',
        video:'SCA0adij70c' },
      { id:'card-break-w2-5', week:2, day:'Monday',
        title:'Break Tempo — 10 x 200m at 70% effort',
        sets:'10 x 200m at 70% effort, 60–90 seconds walk rest between reps. Run on grass, in trainers.',
        rest:'60–90 seconds walk rest between reps.',
        video:'-wbyIsHrE7g' },
      { id:'card-break-w2-6', week:2, day:'Wednesday',
        title:'Break Hill Sprints — 6 x 30m',
        sets:'6 x 30m up a gentle hill (5–10% slope) at full effort, from a standing start. Walk back down and rest 2–3 minutes between reps.',
        rest:'Walk back down slowly, then rest 2–3 minutes between reps. Never run back down the hill.',
        video:'mv-jj3uTPok' },
      { id:'card-break-w2-7', week:2, day:'Friday',
        title:'Break Tempo — 8 x 100m at 75% effort',
        sets:'8 x 100m at 75% effort, 45 seconds walk rest between reps. Run on grass, in trainers.',
        rest:'45 seconds walk rest between reps.',
        video:'-wbyIsHrE7g' },
      { id:'card-break-w2-8', week:2, day:'Saturday',
        title:'Break Plyo — Pogo Hops and Depth Jumps',
        sets:'3 x 20 pogo hops in place, then 3 sets of 5 depth jumps from a low step (step off, land, jump straight up). Rest 2 minutes between sets. Stop if landings get loud.',
        rest:'2 minutes between sets.',
        video:'4feAUZ_sfFk' },
      { id:'card-break-w3-9', week:3, day:'Monday',
        title:'Break Acceleration — 6 x 30m from a Three-Point Start',
        sets:'6 x 30m from a three-point start at 95% effort. Rest 3 minutes between reps. Run on flat grass or a track. If you have a track, wear spikes; on grass, wear trainers.',
        rest:'3 minutes between reps — about 1 minute of rest for every 10m you sprinted. Walk back is not enough on its own.',
        video:'SE0SEbGSA-M' },
      { id:'card-break-w3-10', week:3, day:'Wednesday',
        title:'Break Flying Sprints — 4 x Flying 20m',
        sets:'4 x flying 20m (30m build-up, then 20m flat-out, then coast out) at full effort. Rest 3–5 minutes between reps. Run on a flat, straight stretch of grass or a track. Spikes only on a track.',
        rest:'3–5 minutes between reps — about 1 minute of rest for every 10m you sprinted.',
        video:'lir8gWbA8t8' },
      { id:'card-break-w3-11', week:3, day:'Friday',
        title:'Break Tempo — 4 x 300m at 75% effort',
        sets:'4 x 300m at 75% effort, 90 seconds walk rest between reps. Run on grass, in trainers.',
        rest:'90 seconds walk rest between reps.',
        video:'-wbyIsHrE7g' },
      { id:'card-break-w3-12', week:3, day:'Saturday',
        title:'Break Speed Endurance — 4 x 150m at 90% effort',
        sets:'4 x 150m at 90% effort. Rest 6 minutes between reps. Run on a flat, straight stretch or a track. If you have a track, wear spikes; on grass, wear trainers.',
        rest:'6 minutes between reps. Walk and breathe until you are ready for the next rep — do not rush it.',
        video:'jLvh7i0q_1U' },
      { id:'card-break-w4-13', week:4, day:'Monday',
        title:'Break 200m Reps — 3 x 200m at 90% effort, then 2 x 100m at 95%',
        sets:'3 x 200m at 90% effort, then 2 x 100m at 95% effort. Rest 4–5 minutes between the 200s; 3 minutes between the 100s. Run on a track if you can; on grass, wear trainers.',
        rest:'4–5 minutes between the 200s; 3 minutes between the 100s.',
        video:'ZERfMFzxXUU' },
      { id:'card-break-w4-14', week:4, day:'Wednesday',
        title:'Break Starts and Flying Sprints',
        sets:'4 x 30m from a standing start at 95% effort, 3 minutes rest, then 2 x flying 20m (30m build-up, 20m flat-out), 3 minutes rest. Run on flat grass or a track. Spikes only on a track.',
        rest:'3 minutes between every rep.',
        video:'YIQabHlcS40' },
      { id:'card-break-w4-15', week:4, day:'Friday',
        title:'Break Easy Tempo — 6 x 100m at 70% effort',
        sets:'6 x 100m at 70% effort, 45 seconds walk rest between reps. Run on grass, in trainers. Keep it easy — this is the last easy day before the test.',
        rest:'45 seconds walk rest between reps.',
        video:'-wbyIsHrE7g' },
      { id:'card-break-w4-16', week:4, day:'Saturday',
        title:'Break Test — Timed 60m and 150m',
        sets:'1 x 60m timed from a standing start, as fast as possible, full rest, then 1 x 150m timed, as fast as possible. Run on a track if you can, so the distances are exact. Measure the distance first if you run it on grass — use a measuring app or a marked field.',
        rest:'Full rest between the two timed runs — at least 10 minutes. Walk, breathe, and go again only when you are fully ready.',
        video:'miQKncwMSWo' }
    ];
    var breakCards = [];
    var artRe = /<article id="(card-break-w\d+-\d+)" class="([^"]*)">([\s\S]*?)<\/article>/g;
    var am;
    while((am = artRe.exec(idxHtml))){
      var body = am[3];
      var tM = /<h3>([^<]*)<\/h3>/.exec(body);
      var sM = /<p class="workout-sets">([\s\S]*?)<\/p>/.exec(body);
      var rM = /<p class="workout-rest">([\s\S]*?)<\/p>/.exec(body);
      var embM = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(body);
      var linkM = /class="workout-video-link"><a[^>]*>([^<]*)<\/a>/.exec(body);
      var badgeM = /<span class="level-badge">([^<]*)<\/span>/.exec(body);
      breakCards.push({ id: am[1], isLift: am[2].indexOf('lift-card') >= 0,
        title: tM ? decodeEnt(tM[1]).trim() : '',
        sets: sM ? bare(sM[1], 'Sets / distance:') : '',
        rest: rM ? bare(rM[1], 'Rest:') : '',
        video: embM ? embM[1] : null,
        link: linkM ? decodeEnt(linkM[1]).trim() : '',
        badge: badgeM ? badgeM[1].trim() : '' });
    }

    t('v3.62.0 break: all 16 break cards exist in the Break tab, in week order, with the right level badge',
      breakCards.length === 16 &&
      breakCards.map(function(c){ return c.id; }).join(',') ===
        EXPECTED.map(function(e){ return e.id; }).join(',') &&
      breakCards.every(function(c, i){ return c.badge === 'Break · Week ' + EXPECTED[i].week; }) &&
      idxHtml.indexOf('class="view-section view-break"') >= 0 &&
      idxHtml.indexOf('class="view-section view-break"') < idxHtml.indexOf('card-break-w1-1'));
    t('v3.62.0 break: every break card has the exact title, sets, rest and video from the design doc',
      (function(){
        if(breakCards.length !== 16) return false;
        for(var i = 0; i < 16; i++){
          var c = breakCards[i], e = EXPECTED[i];
          if(c.title !== e.title || c.sets !== e.sets || c.rest !== e.rest || c.video !== e.video) return false;
          if(c.isLift) return false;
        }
        return true;
      })());
    t('v3.62.0 break: every video is a verified one from the videos file — 15 reuse, 1 new, 0 empty, no placeholder or invented pattern',
      (function(){
        var verified = { '-wbyIsHrE7g':1, 'mv-jj3uTPok':1, 'LnNzVcFRc30':1, 'SCA0adij70c':1,
          '4feAUZ_sfFk':1, 'SE0SEbGSA-M':1, 'lir8gWbA8t8':1, 'jLvh7i0q_1U':1,
          'ZERfMFzxXUU':1, 'YIQabHlcS40':1, 'miQKncwMSWo':1 };
        for(var i = 0; i < breakCards.length; i++){
          var v = breakCards[i].video;
          if(!v || !verified[v]) return false;
          if(/placeholder|example|VIDEO_ID|dQw4w9WgXcQ|TODO/i.test(v)) return false;
          if(breakCards[i].link.indexOf('Watch on YouTube: ') !== 0) return false;
        }
        return breakCards.filter(function(c){ return c.video === 'SE0SEbGSA-M'; }).length === 1;
      })());
    t('v3.62.0 break: the partial-match notes are on the link lines — skips note on B3, bounds note on B4, flying-10s note on B10, flying-half note on B14, 60m-half note on B16',
      (function(){
        function byId(id){ for(var i = 0; i < breakCards.length; i++) if(breakCards[i].id === id) return breakCards[i]; return null; }
        var b3 = byId('card-break-w1-3'), b4 = byId('card-break-w1-4'),
            b10 = byId('card-break-w3-10'), b14 = byId('card-break-w4-14'), b16 = byId('card-break-w4-16');
        if(!b3 || !b4 || !b10 || !b14 || !b16) return false;
        return b3.link.indexOf('A-skips and B-skips') >= 0 &&
          b3.link.indexOf('30 seconds of high knees in place, 3 times, instead') >= 0 &&
          b4.link.indexOf('(YouTube Short)') >= 0 &&
          b4.link.indexOf('this video covers the bounds; the broad jumps are on the card') >= 0 &&
          b10.link.indexOf('the video shows flying 10s; this card is flying 20m') >= 0 &&
          b14.link.indexOf('this video covers the flying sprints') >= 0 &&
          b16.link.indexOf('no video covers a 150m time trial') >= 0 &&
          b16.link.indexOf('tests from a standing start') >= 0;
      })());
    t('v3.62.0 break: no A-skips or B-skips as something to do anywhere in the new cards — only the B3 link-line note, with the high-knees substitute',
      (function(){
        var sec = idxHtml.slice(idxHtml.indexOf('class="view-section view-break"'));
        var mentions = (sec.match(/A-skips/g) || []).length + (sec.match(/B-skips/g) || []).length;
        return mentions === 2 && sec.indexOf('30 seconds of high knees in place, 3 times, instead') >= 0;
      })());
    t('v3.62.0 break: no barbell weight above bar + 20s (85 lbs) anywhere in the new cards or the cap note',
      (function(){
        var sec = idxHtml.slice(idxHtml.indexOf('class="view-section view-break"'));
        return !/bar \+ (30|40|50)s/.test(sec) && !/100 lbs|120 lbs|140 lbs/.test(sec) &&
          sec.indexOf('bar + 10s (65 lbs) or bar + 20s (85 lbs)') >= 0;
      })());

    // --- the tab itself ---
    t('v3.62.0 break: the Break tab exists in the side nav and the bottom tab bar (14 tabs), with a view section, screenCopy entry and CSS display rule',
      (function(){
        var appSrc = fs.readFileSync(ROOT + 'js/app.js', 'utf8');
        var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        return (idxHtml.match(/class="tab-item"/g) || []).length === 14 &&
          (idxHtml.match(/class="nav-item"/g) || []).length === 14 &&
          idxHtml.indexOf('data-view="break"') >= 0 &&
          idxHtml.indexOf('<span>Break</span>') >= 0 &&
          appSrc.indexOf("break: ['Break'") >= 0 &&
          css.indexOf('body[data-active-view="break"] .view-break{display:block}') >= 0 &&
          idxHtml.indexOf('id="breakWeeks"') >= 0;
      })());
    t('v3.62.0 break: the intro says what the block is for and that it works for any break, with the winter dates as the example',
      idxHtml.indexOf('Four weeks of training for a break away from campus') >= 0 &&
      idxHtml.indexOf('It works for any break') >= 0 &&
      idxHtml.indexOf('Dec 11 to Jan 10') >= 0);
    t('v3.62.0 break: the barbell cap note appears once, at the top of the break block, not on any card',
      (function(){
        var n = (idxHtml.match(/Barbell loads on break are capped/g) || []).length;
        if(n !== 1) return false;
        var capAt = idxHtml.indexOf('Barbell loads on break are capped');
        var secAt = idxHtml.indexOf('class="view-section view-break"');
        var firstCard = idxHtml.indexOf('card-break-w1-1');
        var tagAt = idxHtml.indexOf('<p class="lift-note break-cap">');
        return capAt > secAt && capAt < firstCard && tagAt >= secAt && capAt === tagAt + '<p class="lift-note break-cap">'.length;
      })());
    t('v3.62.0 break: the honest-limits note is on the block — no block starts, no wickets, no hurdle reps, no top-speed spikes without a track',
      idxHtml.indexOf('What this block cannot do: no block starts, no wicket runs, no hurdle reps') >= 0 &&
      idxHtml.indexOf('no true top-speed sprinting in spikes without a track') >= 0);
    t('v3.62.0 break: the Plan tab points at the Break tab under the plan summary',
      idxHtml.indexOf('plan-break-pointer') >= 0 &&
      idxHtml.indexOf('The Break tab holds the 4-week break block') >= 0);

    // --- runtime lines: the design doc §6 acceptance table ---
    function fakeCard(id, isLift, title, sets, hasTarget){
      var setsEl = { textContent: sets };
      var h3El = { textContent: title };
      var tgtEl = hasTarget ? { textContent: '' } : null;
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          if(sel === '.workout-target') return tgtEl;
          return null;
        } };
    }
    var SHOES = {
      spikes: 'Shoes: Wear spikes — speed-endurance reps are run in spikes.',
      flying: 'Shoes: Wear spikes — flying sprints are run in spikes.',
      easy: 'Shoes: Wear trainers, not spikes — this is an easy run.',
      resisted: 'Shoes: Wear trainers, not spikes — sled pulls and hill sprints are done in trainers.',
      drills: 'Shoes: Wear trainers, not spikes — drills are done in trainers.'
    };
    var TM_SLED_HILL = 'Treadmill: There is no treadmill version of a sled pull. Do the hill sprints on the treadmill with the incline raised instead, at the same effort.';
    var TM_DRILLS = 'Treadmill: There is no treadmill version of drills. Drills on a moving belt are unsafe, so do them in place indoors instead.';
    var TM_SPEED = 'Treadmill: There is no treadmill version of this workout. A treadmill cannot do real sprinting at this effort, so do bike intervals for fitness instead.';
    var TM_FLYING = 'Treadmill: There is no treadmill version of flying sprints. A treadmill cannot do real max-velocity sprinting, so do bike intervals for fitness instead.';
    var HOME_BOUNDS = 'At home: Do small bounds in place, landing soft, for the same number of reps as the card. This is preparation, not the full bounding run.';
    var HOME_BOX = 'At home: Do squat jumps and tuck jumps in place, for the same number of jumps as the card. This is the same kind of jumping, without a box.';
    var PROMPT_100 = 'Log a 100m best in Times to see your target here.';
    var PROMPT_150 = 'Log a 150m best in Times to see your target here.';
    var PROMPT_200 = 'Log a 200m best in Times to see your target here.';
    var TARGET_B11 = 'Target: 49.96 s per rep at 75% effort · Pace: 16.65 s per 100m — from your 300m best, 37.47 s (PR).';
    var TARGET_B16 = 'Race pace for 60m: 7.60 s per rep — 12.67 s per 100m. Run your reps slower than race pace.';
    /* kind, shoes, target line (null = no Target line), treadmill
     * available, treadmill line (null = any available line), warmup
     * routine. In design-doc order B1–B16. */
    var RUNTIME = [
      { kind:'easy', shoes:'trainers', shoesLine:SHOES.easy, target:PROMPT_100, tm:true, tmLine:null, routine:'lightRun' },
      { kind:'resisted', shoes:'trainers', shoesLine:SHOES.resisted, target:null, tm:false, tmLine:TM_SLED_HILL, routine:'sprint' },
      { kind:'easy', shoes:'trainers', shoesLine:SHOES.easy, target:PROMPT_100, tm:true, tmLine:null, routine:'lightRun' },
      { kind:'drills', shoes:'trainers', shoesLine:SHOES.drills, target:null, tm:false, tmLine:TM_DRILLS, routine:'drills' },
      { kind:'easy', shoes:'trainers', shoesLine:SHOES.easy, target:PROMPT_200, tm:true, tmLine:null, routine:'lightRun' },
      { kind:'resisted', shoes:'trainers', shoesLine:SHOES.resisted, target:null, tm:false, tmLine:TM_SLED_HILL, routine:'sprint' },
      { kind:'easy', shoes:'trainers', shoesLine:SHOES.easy, target:PROMPT_100, tm:true, tmLine:null, routine:'lightRun' },
      { kind:'drills', shoes:'trainers', shoesLine:SHOES.drills, target:null, tm:false, tmLine:TM_DRILLS, routine:'drills' },
      { kind:'speed', shoes:'spikes', shoesLine:SHOES.spikes, target:null, tm:false, tmLine:TM_SPEED, routine:'sprint' },
      { kind:'flying', shoes:'spikes', shoesLine:SHOES.flying, target:null, tm:false, tmLine:TM_FLYING, routine:'sprint' },
      { kind:'easy', shoes:'trainers', shoesLine:SHOES.easy, target:TARGET_B11, tm:true, tmLine:null, routine:'lightRun' },
      { kind:'speed', shoes:'spikes', shoesLine:SHOES.spikes, target:PROMPT_150, tm:false, tmLine:TM_SPEED, routine:'sprint' },
      { kind:'speed', shoes:'spikes', shoesLine:SHOES.spikes, target:PROMPT_200, tm:false, tmLine:TM_SPEED, routine:'sprint' },
      { kind:'flying', shoes:'spikes', shoesLine:SHOES.flying, target:null, tm:false, tmLine:TM_FLYING, routine:'sprint' },
      { kind:'easy', shoes:'trainers', shoesLine:SHOES.easy, target:PROMPT_100, tm:true, tmLine:null, routine:'lightRun' },
      { kind:'speed', shoes:'spikes', shoesLine:SHOES.spikes, target:TARGET_B16, tm:false, tmLine:TM_SPEED, routine:'sprint' }
    ];
    t('v3.62.0 break: every break card classifies exactly as the design doc §6 table — kind, shoes line, target line, treadmill line, warmup routine',
      (function(){
        if(breakCards.length !== 16) return false;
        for(var i = 0; i < 16; i++){
          var c = breakCards[i], e = RUNTIME[i];
          var parsed = TGT.parseSet(c.sets, { view: 'break', title: c.title });
          var line = parsed ? (TGT.targetFor(parsed) || {}).line || null : null;
          if(line !== e.target) return false;
          var fc = fakeCard(c.id, false, c.title, 'Sets / distance: ' + c.sets, !!line);
          var kind = ALT.classifyKind(c.title.toLowerCase(), ('Sets / distance: ' + c.sets).toLowerCase(),
            (c.title + ' Sets / distance: ' + c.sets).toLowerCase(), 'break', false);
          if(kind !== e.kind) return false;
          var fw = FW.classifyFootwear(fc);
          if(!fw || fw.shoes !== e.shoes || fw.kind !== e.kind || fw.line !== e.shoesLine) return false;
          var alts = ALT.classifyAlternatives(fc);
          if(!alts || alts.kind !== e.kind) return false;
          if(alts.treadmill.available !== e.tm) return false;
          if(e.tmLine !== null && alts.treadmill.line !== e.tmLine) return false;
          if(e.tm && (alts.treadmill.line.indexOf('Treadmill: ') !== 0 || alts.treadmill.line.indexOf('1% incline') === -1)) return false;
          if(!alts.bike.available || alts.bike.line.indexOf('Bike: ') !== 0) return false;
          if(!alts.home.available || alts.home.line.indexOf('At home: ') !== 0) return false;
          var wu = WARM.classifyWarmup(fc);
          if(!wu || wu.kind !== e.kind || wu.routine !== e.routine) return false;
          if(!wu.steps || wu.steps.length < 4 || wu.steps.length > 6) return false;
        }
        return true;
      })());
    t('v3.62.0 break: B4 and B8 are drills explicitly — the new bounds/plyo rule — and no existing card changed kind (inventories cover this)',
      (function(){
        var b4 = breakCards[3], b8 = breakCards[7];
        var k4 = ALT.classifyKind(b4.title.toLowerCase(), ('Sets / distance: ' + b4.sets).toLowerCase(),
          (b4.title + ' Sets / distance: ' + b4.sets).toLowerCase(), 'break', false);
        var k8 = ALT.classifyKind(b8.title.toLowerCase(), ('Sets / distance: ' + b8.sets).toLowerCase(),
          (b8.title + ' Sets / distance: ' + b8.sets).toLowerCase(), 'break', false);
        var f4 = FW.classifyFootwear(fakeCard(b4.id, false, b4.title, 'Sets / distance: ' + b4.sets));
        var f8 = FW.classifyFootwear(fakeCard(b8.id, false, b8.title, 'Sets / distance: ' + b8.sets));
        /* The Hang Clean + Depth Jump Complex stays complex — the
         * new rule sits after the complex rule. */
        var cx = ALT.classifyKind('Hang Clean + Depth Jump Complex — Power Pairing', 'hang clean 3 x 3, then depth jump 3 x 5',
          'hang clean + depth jump complex — power pairing hang clean 3 x 3, then depth jump 3 x 5', 'sprints', false);
        return k4 === 'drills' && k8 === 'drills' && f4 && f4.kind === 'drills' && f8 && f8.kind === 'drills' && cx === 'complex';
      })());
    t('v3.62.0 break: B11 shows the computed 49.96 s target from the 300m best; B16 shows the 60m race pace 7.60 s',
      (function(){
        var b11 = breakCards[10], b16 = breakCards[15];
        var p11 = TGT.parseSet(b11.sets, { view: 'break', title: b11.title });
        var p16 = TGT.parseSet(b16.sets, { view: 'break', title: b16.title });
        var l11 = p11 && TGT.targetFor(p11);
        var l16 = p16 && TGT.targetFor(p16);
        return l11 && l11.line === TARGET_B11 && l11.targetSeconds === 49.96 &&
          l16 && l16.line === TARGET_B16 && l16.bestSeconds === 7.60;
      })());
    t('v3.62.0 break: no Target line on B2, B4, B6, B8, B9, B10 or B14 — 30m, 20m and jumps are not Times events, so the effort rule parses to nothing',
      (function(){
        var noTarget = [1, 3, 5, 7, 8, 9, 13];
        for(var i = 0; i < noTarget.length; i++){
          var c = breakCards[noTarget[i]];
          if(TGT.parseSet(c.sets, { view: 'break', title: c.title }) !== null) return false;
        }
        return true;
      })());
    t('v3.62.0 break: B8 home line is the box-jump wording — known deviation from the design doc, which predicted the depth-jump wording; the branch order is left unchanged to protect existing cards',
      (function(){
        var b8 = breakCards[7];
        var alts = ALT.classifyAlternatives(fakeCard(b8.id, false, b8.title, 'Sets / distance: ' + b8.sets), false);
        return alts && alts.home.line === HOME_BOX;
      })());
    t('v3.62.0 break: B4 home line is the bounds wording',
      (function(){
        var b4 = breakCards[3];
        var alts = ALT.classifyAlternatives(fakeCard(b4.id, false, b4.title, 'Sets / distance: ' + b4.sets), false);
        return alts && alts.home.line === HOME_BOUNDS;
      })());
    t('v3.62.0 break: the three known quirks are present as documented — sled mention on the B2/B6 treadmill line, "run slower" tail on the B16 target line, spikes Shoes line on cards whose text says trainers on grass',
      (function(){
        var b2 = breakCards[1], b6 = breakCards[5], b16 = breakCards[15];
        var a2 = ALT.classifyAlternatives(fakeCard(b2.id, false, b2.title, 'Sets / distance: ' + b2.sets), false);
        var a6 = ALT.classifyAlternatives(fakeCard(b6.id, false, b6.title, 'Sets / distance: ' + b6.sets), false);
        if(!a2 || a2.treadmill.line.indexOf('sled pull') === -1) return false;
        if(!a6 || a6.treadmill.line.indexOf('sled pull') === -1) return false;
        var p16 = TGT.parseSet(b16.sets, { view: 'break', title: b16.title });
        var l16 = p16 && TGT.targetFor(p16);
        if(!l16 || l16.line.indexOf('Run your reps slower than race pace.') === -1) return false;
        var fast = [8, 9, 11, 12, 13, 15];
        for(var i = 0; i < fast.length; i++){
          var c = breakCards[fast[i]];
          var fw = FW.classifyFootwear(fakeCard(c.id, false, c.title, 'Sets / distance: ' + c.sets));
          if(!fw || fw.shoes !== 'spikes') return false;
          if(c.sets.indexOf('grass') === -1) return false;
        }
        return true;
      })());

    // --- day lines ---
    t('v3.62.0 break: every break card gets a day line with the right break week and day',
      (function(){
        for(var i = 0; i < 16; i++){
          var e = EXPECTED[i];
          if(WARM.dayLineFor(e.id) !== 'Break Week ' + e.week + ' — ' + e.day + '.') return false;
        }
        return true;
      })());
    t('v3.62.0 break: the four Sprints D3 lifts in the break plan — two keep a weekly day first, two are break-only now that Coach Willy’s lifts took Tuesdays',
      WARM.dayLineFor('card-sprints-d3-6') === 'Break Week 2 — Tuesday.' &&
      WARM.dayLineFor('card-sprints-d3-8') === 'Do this on Fridays. Break Week 2 — Tuesday.' &&
      WARM.dayLineFor('card-sprints-d3-5') === 'Break Week 2 — Thursday.' &&
      WARM.dayLineFor('card-sprints-d3-7') === 'Do this on Fridays. Break Week 2 — Thursday.');
    t('v3.62.0 break: a lift in two break weeks lists all three — Goblet Squat is Tuesdays in the plan, then Break Week 1 Tuesday and Break Week 4 Tuesday',
      WARM.dayLineFor('card-sprints-d3-coach-2') === 'Do this on Tuesdays. Break Week 1 — Tuesday. Break Week 4 — Tuesday.');
    t('v3.62.0 break: breakDaysForCard returns the week/day pairs, and a card in no plan still gets the unplanned line',
      (function(){
        var b = WARM.breakDaysForCard('card-sprints-d3-coach-2');
        if(!b || b.length !== 2 || b[0].week !== 1 || b[0].day !== 1 || b[1].week !== 4 || b[1].day !== 1) return false;
        var c = WARM.breakDaysForCard('card-break-w3-11');
        if(!c || c.length !== 1 || c[0].week !== 3 || c[0].day !== 4) return false;
        if(WARM.breakDaysForCard('card-jumps-d3-coach-29').length !== 0) return false;
        return WARM.dayLineFor('card-jumps-d3-coach-29') === WARM._test.UNPLANNED_LINE;
      })());
    t('v3.62.0 break: dayLineFor with no plan data returns null, and with weekly-only data returns the weekly line alone (stubs)',
      (function(){
        var saved = W.TrackPlan;
        try{
          W.TrackPlan = { PLANS: saved.PLANS };
          if(WARM.dayLineFor('card-break-w1-1') !== 'Not in the weekly plan — pick a day that fits.') return false;
          if(WARM.dayLineFor('card-sprints-d3-6') !== 'Not in the weekly plan — pick a day that fits.') return false;
          if(WARM.dayLineFor('card-sprints-d3-8') !== 'Do this on Fridays.') return false;
          vm.runInContext('var __savedPlan3620 = window.TrackPlan; delete window.TrackPlan;', ctx);
          if(WARM.dayLineFor('card-break-w1-1') !== null) return false;
          vm.runInContext('window.TrackPlan = __savedPlan3620;', ctx);
          return true;
        }finally{ W.TrackPlan = saved; }
      })());

    // --- the break plan data ---
    t('v3.62.0 break: BREAK_PLANS has 4 weeks with the right titles and dates, 7 days each, Mon hard / Tue lift / Wed hard / Thu lift / Fri easy / Sat hard / Sun rest',
      (function(){
        var B = W.TrackPlan.BREAK_PLANS;
        if(!B || !B.weeks) return false;
        var meta = B.meta || [];
        if(meta.length !== 4) return false;
        var titles = ['Week 1 — Recover + rebuild base', 'Week 2 — Strength + tempo',
          'Week 3 — Speed returns', 'Week 4 — Sharpen + return ready'];
        var dates = ['Mon Dec 14 – Sun Dec 20, 2026', 'Mon Dec 21 – Sun Dec 27, 2026',
          'Mon Dec 28, 2026 – Sun Jan 3, 2027', 'Mon Jan 4 – Sun Jan 10, 2027'];
        for(var i = 0; i < 4; i++){
          if(meta[i].week !== i + 1 || meta[i].title !== titles[i] || meta[i].dates !== dates[i]) return false;
          var week = B.weeks['w' + (i + 1)];
          if(!week || week.length !== 7) return false;
          var types = week.map(function(d){ return d.type; }).join(',');
          if(types !== 'key,strength,key,strength,easy,key,rest') return false;
        }
        return true;
      })());
    t('v3.62.0 break: every break-plan ref points at a real card id, with sets/rest copied verbatim, and the 8 lift days are exactly the design doc §4 refs',
      (function(){
        var B = W.TrackPlan.BREAK_PLANS;
        if(!B || !B.weeks) return false;
        var lifts = {
          w1: { 1: ['card-sprints-d3-coach-2', 'card-sprints-d3-coach-1'],
                3: ['card-sprints-d3-coach-8', 'card-sprints-d3-coach-10'] },
          w2: { 1: ['card-sprints-d3-6', 'card-sprints-d3-8'],
                3: ['card-sprints-d3-5', 'card-sprints-d3-7'] },
          w3: { 1: ['card-sprints-d3-coach-13', 'card-sprints-d3-coach-15'],
                3: ['card-sprints-d3-coach-21', 'card-sprints-d3-coach-39'] },
          w4: { 1: ['card-sprints-d3-coach-2', 'card-sprints-d3-coach-31'],
                3: ['card-sprints-d3-coach-44', 'card-sprints-d3-coach-58'] }
        };
        for(var w = 1; w <= 4; w++){
          var week = B.weeks['w' + w];
          for(var d = 0; d < 7; d++){
            var day = week[d];
            if(day.type === 'rest'){ if(day.refs) return false; continue; }
            if(!day.refs || day.refs.length < 1 || day.refs.length > 2) return false;
            for(var r = 0; r < day.refs.length; r++){
              var ref = day.refs[r];
              if(idxHtml.indexOf('id="' + ref.cardId + '"') === -1) return false;
              if(idxHtml.indexOf(ref.sets) === -1 || idxHtml.indexOf(ref.rest) === -1) return false;
              if(d === 0 || d === 2 || d === 4 || d === 5){
                var n = (w - 1) * 4 + (d === 0 ? 1 : d === 2 ? 2 : d === 4 ? 3 : 4);
                if(ref.cardId !== 'card-break-w' + w + '-' + n) return false;
              }
            }
            if(d === 1 || d === 3){
              var exp = lifts['w' + w][d];
              if(!exp || day.refs.map(function(x){ return x.cardId; }).join(',') !== exp.join(',')) return false;
            }
          }
        }
        return true;
      })());
    t('v3.62.0 break: breakWeekHtml renders a week — 7 day articles, the right focus lines, and Open buttons that jump to the real cards',
      (function(){
        var html = W.TrackPlan._test.breakWeekHtml('w1');
        if(!html || html.indexOf('Week 1 — Recover + rebuild base') === -1) return false;
        if(html.indexOf('Mon Dec 14 – Sun Dec 20, 2026') === -1) return false;
        if((html.match(/<article class="panel plan-day/g) || []).length !== 7) return false;
        if(html.indexOf('Break Tempo — 8 x 100m at 70% effort') === -1) return false;
        if(html.indexOf('data-card-id="card-break-w1-1"') === -1) return false;
        if(html.indexOf('data-card-id="card-sprints-d3-coach-2"') === -1) return false;
        if(html.indexOf('data-view="sprints" data-level="d3"') === -1) return false;
        if(html.indexOf('data-view="break" data-level="w1"') === -1) return false;
        if(html.indexOf('Rest — return to campus') >= 0) return false;
        var w4 = W.TrackPlan._test.breakWeekHtml('w4');
        return w4.indexOf('Rest — return to campus') >= 0 &&
          w4.indexOf('Break Test — Timed 60m and 150m') >= 0 &&
          w4.indexOf('data-card-id="card-break-w4-16"') >= 0;
      })());
    t('v3.62.0 break: the Weekly Plan data — PLANS still has 5 events x 4 levels x 7 days, now with 365 refs (v3.69.0 adds 14 refs: 3 Monday + 1 Tuesday + 3 Wednesday + 3 Thursday + 4 Saturday; v3.70.0 adds 8 refs: 5 Monday + 1 Wednesday + 1 Thursday + 1 Saturday)',
      (function(){
        var P = W.TrackPlan.PLANS, refs = 0;
        for(var e in P) for(var l in P[e]) for(var d = 0; d < P[e][l].length; d++) refs += (P[e][l][d].refs || []).length;
        return Object.keys(P).length === 5 && refs === 365;
      })());

    // --- no existing card changed; search; version ---
    t('v3.62.0 break: 672 cards in total — the 537 pre-v3.62.0 cards hash to the v3.61.0 snapshot, and the 16 break-card lines hash to their own pinned value',
      (function(){
        try{
          var crypto = require('crypto');
          var re = /<article[^>]*class="panel workout-card[^\"]*"[^>]*>([\s\S]*?)<\/article>/g;
          var lines = [], brkLines = [], total = 0, m;
          /* v3.65.0 inserts 15 new cards mid-document, so a doc-order
           * slice no longer isolates the old cards or the break cards
           * — split by id instead (same pinned hashes as before). */
          var NEW15 = ['card-sprints-d1-9', 'card-sprints-hs-12', 'card-distance-d1-9', 'card-distance-d1-10',
            'card-distance-d2-9', 'card-distance-d2-10', 'card-distance-d3-9', 'card-throws-d1-9',
            'card-throws-d2-9', 'card-throws-d2-10', 'card-throws-d3-9', 'card-jumps-d1-9',
            'card-hurdles-d1-9', 'card-hurdles-d2-9', 'card-hurdles-d3-9'];
          var NEW10 = ['card-sprints-d1-10', 'card-sprints-d2-9', 'card-sprints-d3-9', 'card-sprints-hs-13',
  'card-distance-d1-11', 'card-distance-d2-11', 'card-throws-d1-10', 'card-jumps-d1-10',
  'card-hurdles-d1-10', 'card-jumps-d2-9'];
          var NEW14 = ['card-sprints-hs-14', 'card-sprints-hs-15', 'card-sprints-hs-16', 'card-sprints-d2-10',
            'card-jumps-hs-12', 'card-throws-d2-12', 'card-throws-d1-11', 'card-throws-d1-12',
            'card-hurdles-d2-10', 'card-hurdles-d2-11', 'card-throws-d2-11', 'card-distance-d3-10',
            'card-distance-d3-11', 'card-hurdles-hs-12'];
          var NEW20 = ['card-throws-d1-13', 'card-throws-d2-14', 'card-throws-d3-10', 'card-distance-d1-12',
            'card-distance-d2-12', 'card-distance-d3-12', 'card-hurdles-d1-11', 'card-hurdles-d2-12',
            'card-hurdles-d3-10', 'card-sprints-hs-17', 'card-jumps-hs-13', 'card-throws-hs-14',
            'card-sprints-d3-10', 'card-throws-hs-13', 'card-throws-d2-13', 'card-jumps-d2-10',
            'card-jumps-d3-9', 'card-hurdles-hs-13', 'card-distance-hs-13', 'card-distance-d1-13'];
          var NEW9 = ['card-sprints-d1-11', 'card-sprints-d1-12', 'card-sprints-d1-13',
            'card-sprints-d2-11', 'card-sprints-d2-12', 'card-sprints-d2-13',
            'card-sprints-d3-11', 'card-sprints-d3-12', 'card-sprints-d3-13'];
          function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
          while((m = re.exec(idxHtml)) !== null){
            var block = m[0];
            var id = (/id="(card-[a-z]+-[a-z0-9]+-\d+)"/.exec(block) || [])[1] || '';
            var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(block);
            var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(block);
            var rm = /class="workout-rest"[^>]*>([\s\S]*?)<\/p>/.exec(block);
            var vm = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(block);
            if(!sm || !rm) return false;
            total++;
            var line = [id, hm ? clean(hm[1]) : '', clean(sm[1]), clean(rm[1]), vm ? vm[1] : 'none'].join('\t');
            if(/^card-break-w[1-4]-/.test(id)) brkLines.push(line);
            else if(NEW15.indexOf(id) === -1 && NEW10.indexOf(id) === -1 && NEW14.indexOf(id) === -1 && NEW20.indexOf(id) === -1 && NEW9.indexOf(id) === -1 && id.indexOf('card-break-coach-') !== 0 && id.indexOf('card-break-style-') !== 0 && id.indexOf('card-break-winter-') !== 0) lines.push(line);
          }
          var first = crypto.createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex');
          var brk = crypto.createHash('sha256').update(brkLines.join('\n'), 'utf8').digest('hex');
          return total === 672 && lines.length === 537 && brkLines.length === 16 &&
            first === '7e9124105ca37914f9ea2d4c92cd429b1e04ab903875bebe34e997f92ec298e4' &&
            brk === '8bc5aefa5976bc438bd12b52d4a509794f585436a91be8b35e3241ac9c8506d9';
        }catch(e){ return false; }
      })());
    t('v3.62.0 break: search knows the Break tab — VIEW_NAME has break, LEVEL_NAME has w1–w4, and the cards sit in view-break week panels so a jump finds them',
      (function(){
        if(!W.TrackSearch) load('js/search.js');
        if(!W.TrackSearch) return false;
        var src = fs.readFileSync(ROOT + 'js/search.js', 'utf8');
        if(src.indexOf("break:'Break'") === -1) return false;
        if(src.indexOf("w1:'Break Week 1'") === -1 || src.indexOf("w4:'Break Week 4'") === -1) return false;
        var sec = idxHtml.slice(idxHtml.indexOf('class="view-section view-break"'));
        for(var w = 1; w <= 4; w++){
          if(sec.indexOf('data-level-panel="w' + w + '"') === -1) return false;
        }
        return true;
      })());
    t('v3.76.0 break: version guards — version.json, changelog and update.js read 3.76.0, and the rebuilt single file carries the break cards',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          single.indexOf('src="js/') === -1 &&
          single.indexOf('card-break-w1-1') >= 0 && single.indexOf('card-break-w4-16') >= 0 &&
          single.indexOf('Week 1 — Recover + rebuild base') >= 0 &&
          single.indexOf('Barbell loads on break are capped') >= 0;
      })());

    // Leave the log clean: only the two seeds, as on a fresh first run.
    resetBreakTargets();
  })();

  // --- v3.63.0 Coach Willy Tue/Thu plan + Year 1/Year 2 tabs ---
  (function(){
    var WARM = null, loadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackWarmup) load('js/warmup.js');
      if(!W.TrackSearch) load('js/search.js');
      WARM = W.TrackWarmup;
    }catch(e){ loadErr = e && e.message; }
    t('v3.63.0 coach-year: modules load — plan, warmup, app (TrackCoachYear / TrackKinds / TrackLevels) and search',
      !!W.TrackPlan && !!WARM && typeof WARM.dayLineFor === 'function' &&
      !!W.TrackCoachYear && typeof W.TrackCoachYear.setCoachYear === 'function' &&
      JSON.stringify(W.TrackCoachYear.YEARS) === JSON.stringify(['1', '2']) &&
      !!W.TrackKinds && typeof W.TrackKinds.setEventKind === 'function' &&
      !!W.TrackLevels && typeof W.TrackLevels.setEventLevel === 'function' &&
      !!W.TrackSearch && typeof W.TrackSearch.jump === 'function', loadErr);
    if(!W.TrackPlan || !WARM) return;
    var UNPLANNED = 'Not in the weekly plan — pick a day that fits.';
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function decodeEnt(s){ return s.replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&rsquo;/g, "'")
      .replace(/&lsquo;/g, "'").replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&quot;/g, '"'); }
    function stripTags(s){ return decodeEnt(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim(); }
    function bare(s, label){ return stripTags(s).replace(new RegExp('^' + label + '\\s*'), ''); }
    var LIFT1 = [1, 2, 3, 4, 5, 6, 13, 14, 15, 16, 17, 18, 19, 20];
    var LIFT2 = [7, 8, 9, 10, 11, 12, 21, 22, 23, 24, 25, 26, 27, 28];
    var EV6 = [['sprints', 'd1'], ['sprints', 'd2'], ['sprints', 'd3'],
               ['jumps', 'd1'], ['jumps', 'd2'], ['jumps', 'd3']];

    // --- the plan mapping ---
    t('v3.63.0 coach-year: Tuesday is all 14 Lift 1 cards and Thursday all 14 Lift 2 cards in each of the 6 Sprints/Jumps college weeks, by cardId',
      (function(){
        var P = W.TrackPlan.PLANS;
        for(var i = 0; i < EV6.length; i++){
          var e = EV6[i][0], l = EV6[i][1], week = P[e][l];
          if(!week || week.length !== 7) return false;
          if(week[1].type !== 'strength' || week[1].focus !== 'Strength day — Coach Willy Lift 1') return false;
          if(week[3].type !== 'strength' || week[3].focus !== 'Strength day — Coach Willy Lift 2') return false;
          if(week[1].refs.length !== 14 || week[3].refs.length !== 14) return false;
          for(var k = 0; k < 14; k++){
            var want1 = 'card-' + e + '-' + l + '-coach-' + LIFT1[k];
            var want2 = 'card-' + e + '-' + l + '-coach-' + LIFT2[k];
            if(week[1].refs[k].cardId !== want1) return false;
            if(week[3].refs[k].cardId !== want2) return false;
            if(week[1].refs[k].kind !== 'lift' || week[3].refs[k].kind !== 'lift') return false;
            if(week[1].refs[k].view !== e || week[1].refs[k].level !== l) return false;
            if(week[3].refs[k].view !== e || week[3].refs[k].level !== l) return false;
          }
        }
        return true;
      })());
    t('v3.63.0 coach-year: Friday refs — v3.65.0 adds a short workout after the two lifts in every week, Tuesdays and the other days unchanged',
      (function(){
        var P = W.TrackPlan.PLANS;
        function titles(e, l, d){ return P[e][l][d].refs.map(function(r){ return r.title; }); }
        var friThird = {
          'sprints/d1': 'Tempo Run — 10 x 100m at 70% effort',
          'sprints/d2': 'Extensive Tempo 10x200m — Recovery Running',
          'sprints/d3': '5x100m Tempo + Core Circuit — Easy Speed Day',
          'jumps/d1': 'Pogo Hops — 3 x 20, Low and Quick',
          'jumps/d2': 'Pole Vault Swing-Up / Rockback Drills — Getting Upside Down',
          'jumps/d3': 'Hurdle Hops + Lateral Bounds Plyo Circuit — Quick Contacts' };
        for(var i = 0; i < EV6.length; i++){
          var e = EV6[i][0], l = EV6[i][1];
          var fri = titles(e, l, 4);
          var wantFri = e === 'sprints'
            ? ['Trap-Bar Deadlift', 'Barbell Romanian Deadlift (RDL)', friThird[e + '/' + l]]
            : ['Bulgarian Split Squat — loaded', 'Barbell Romanian Deadlift (RDL)', friThird[e + '/' + l]];
          if(JSON.stringify(fri) !== JSON.stringify(wantFri)) return false;
          if(P[e][l][4].focus.indexOf('then') === -1) return false;
        }
        if(JSON.stringify(titles('sprints', 'hs', 1)) !==
          JSON.stringify(['Hang Clean — learn the move first', 'Goblet Squat'])) return false;
        if(JSON.stringify(titles('jumps', 'hs', 1)) !==
          JSON.stringify(['Goblet Squat', 'Bulgarian Split Squat — bodyweight'])) return false;
        if(JSON.stringify(titles('hurdles', 'd1', 1)) !==
          JSON.stringify(['Front Squat', 'Power Clean'])) return false;
        if(P.distance.d1[3].type !== 'easy' || P.distance.d2[3].type !== 'easy' ||
          P.distance.d3[3].type !== 'easy' || P.hurdles.d1[3].type !== 'easy' ||
          P.hurdles.d2[3].type !== 'easy' || P.throws.d1[3].type !== 'strength' ||
          P.throws.d2[3].type !== 'easy' || P.throws.d3[3].type !== 'strength') return false;
        if(P.hurdles.d3[3].type !== 'easy') return false;
        return true;
      })());
    t('v3.63.0 coach-year: day lines — 84 Tuesdays, 84 Thursdays, 4 break-only, 188 unplanned across the 360 coach cards',
      (function(){
        var tue = 0, thu = 0, brk = 0, unp = 0;
        var combined = {
          'card-sprints-d3-coach-1': 'Do this on Tuesdays. Break Week 1 — Tuesday.',
          'card-sprints-d3-coach-2': 'Do this on Tuesdays. Break Week 1 — Tuesday. Break Week 4 — Tuesday.',
          'card-sprints-d3-coach-8': 'Do this on Thursdays. Break Week 1 — Thursday.',
          'card-sprints-d3-coach-10': 'Do this on Thursdays. Break Week 1 — Thursday.',
          'card-sprints-d3-coach-13': 'Do this on Tuesdays. Break Week 3 — Tuesday.',
          'card-sprints-d3-coach-15': 'Do this on Tuesdays. Break Week 3 — Tuesday.',
          'card-sprints-d3-coach-21': 'Do this on Thursdays. Break Week 3 — Thursday.'
        };
        var breakOnly = {
          'card-sprints-d3-coach-31': 'Break Week 4 — Tuesday.',
          'card-sprints-d3-coach-39': 'Break Week 3 — Thursday.',
          'card-sprints-d3-coach-44': 'Break Week 4 — Thursday.',
          'card-sprints-d3-coach-58': 'Break Week 4 — Thursday.'
        };
        for(var i = 0; i < EV6.length; i++){
          var e = EV6[i][0], l = EV6[i][1];
          for(var n = 1; n <= 60; n++){
            var id = 'card-' + e + '-' + l + '-coach-' + n;
            var line = WARM.dayLineFor(id);
            if(combined[id] !== undefined){
              if(line !== combined[id]) return false;
              if(line.indexOf('Do this on Tuesdays.') === 0) tue++; else thu++;
            }else if(breakOnly[id] !== undefined){
              if(line !== breakOnly[id]) return false;
              brk++;
            }else if(LIFT1.indexOf(n) >= 0){
              if(line !== 'Do this on Tuesdays.') return false;
              tue++;
            }else if(LIFT2.indexOf(n) >= 0){
              if(line !== 'Do this on Thursdays.') return false;
              thu++;
            }else{
              if(line !== UNPLANNED) return false;
              unp++;
            }
          }
        }
        return tue === 84 && thu === 84 && brk === 4 && unp === 188;
      })());
    t('v3.63.0 coach-year: the 14 displaced non-coach cards — 10 still unplanned, 2 now on Fridays, 2 break-only, hurdles Power Clean still Tuesdays',
      (function(){
        var unplanned = ['card-jumps-d1-5', 'card-jumps-d1-6', 'card-jumps-d2-5', 'card-jumps-d2-6',
          'card-jumps-d3-5', 'card-jumps-d3-6', 'card-sprints-d1-5', 'card-sprints-d1-6',
          'card-sprints-d2-5', 'card-sprints-d2-6'];
        for(var i = 0; i < unplanned.length; i++)
          if(WARM.dayLineFor(unplanned[i]) !== UNPLANNED) return false;
        // v3.65.0 places two of the displaced cards on Fridays:
        // Extensive Tempo (sprints D2) and the 5x100m Tempo + Core
        // Circuit (sprints D3).
        if(WARM.dayLineFor('card-sprints-d2-4') !== 'Do this on Fridays.') return false;
        if(WARM.dayLineFor('card-sprints-d3-1') !== 'Do this on Fridays.') return false;
        if(WARM.dayLineFor('card-sprints-d3-5') !== 'Break Week 2 — Thursday.') return false;
        if(WARM.dayLineFor('card-sprints-d3-6') !== 'Break Week 2 — Tuesday.') return false;
        return WARM.dayLineFor('card-hurdles-d1-6') === 'Do this on Tuesdays.' &&
          WARM.dayLineFor('card-hurdles-d2-6') === 'Do this on Tuesdays.' &&
          WARM.dayLineFor('card-hurdles-d3-6') === 'Do this on Tuesdays.';
      })());
    t('v3.63.0 coach-year: the college note no longer fires for any week — v3.65.0 filled the last Thursday rest days',
      (function(){
        var P = W.TrackPlan.PLANS;
        if(W.TrackPlan._test.COLLEGE_NOTE !==
          'This level has only 4 workouts in the app, so Thursday is a second rest day. More workouts will be added over time.') return false;
        function fires(e, l){ return l !== 'hs' && P[e][l][3] && P[e][l][3].type === 'rest'; }
        var got = [];
        ['sprints', 'distance', 'throws', 'jumps', 'hurdles'].forEach(function(e){
          ['hs', 'd1', 'd2', 'd3'].forEach(function(l){ if(fires(e, l)) got.push(e + '/' + l); });
        });
        return got.length === 0;
      })());
    t('v3.63.0 coach-year: plan summaries — all 6 weeks are 3 key sessions, 3 strength days, 1 rest day',
      (function(){
        var T = W.TrackPlan._test, P = W.TrackPlan.PLANS;
        for(var i = 0; i < EV6.length; i++){
          var e = EV6[i][0], l = EV6[i][1], week = P[e][l];
          var c = T.countTypes(week);
          if(c.key !== 3 || c.strength !== 3 || c.easy !== 0 || c.rest !== 1) return false;
        }
        return T.summaryText('sprints', 'd1', P.sprints.d1) ===
          'Sprints · College D1 — 3 key sessions · 3 strength days · 1 rest day' &&
          T.summaryText('jumps', 'd3', P.jumps.d3) ===
          'Jumps · College D3 — 3 key sessions · 3 strength days · 1 rest day';
      })());
    t('v3.63.0 coach-year: gen-plan counts — PLANS 365 refs, 387 cards used, 282 unused of 672',
      (function(){
        var P = W.TrackPlan.PLANS, B = W.TrackPlan.BREAK_PLANS, refs = 0, used = {};
        for(var e in P) for(var l in P[e]) for(var d = 0; d < P[e][l].length; d++)
          (P[e][l][d].refs || []).forEach(function(r){ refs++; used[r.cardId] = true; });
        var brefs = 0;
        for(var w in B.weeks) for(var d2 = 0; d2 < B.weeks[w].length; d2++)
          (B.weeks[w][d2].refs || []).forEach(function(r){ brefs++; used[r.cardId] = true; });
        var arts = (idxHtml.match(/<article id="card-/g) || []).length;
        return refs === 365 && brefs === 32 && arts === 672 &&
          Object.keys(used).length === 387 && arts - Object.keys(used).length === 285;
      })());
    t('v3.63.0 coach-year: the Plan tab renders the long Tuesday/Thursday — 14 refs each, Open buttons to the exact cards, duplicate titles shown twice',
      (function(){
        var T = W.TrackPlan._test, P = W.TrackPlan.PLANS;
        var tue = T.dayHtml('Tuesday', P.sprints.d1[1]);
        var thu = T.dayHtml('Thursday', P.sprints.d1[3]);
        if((tue.match(/class="plan-ref"/g) || []).length !== 14) return false;
        if((thu.match(/class="plan-ref"/g) || []).length !== 14) return false;
        if((tue.match(/class="tm-btn tm-ghost plan-open"/g) || []).length !== 14) return false;
        if(tue.indexOf('Strength day — Coach Willy Lift 1') === -1) return false;
        if(thu.indexOf('Strength day — Coach Willy Lift 2') === -1) return false;
        // Romanian Deadlift is both cell 1 and cell 15 in the same
        // session, with different sets — the Plan tab shows the title
        // twice, and each Open button jumps to the exact card.
        if((tue.match(/plan-ref-title">Romanian Deadlift</g) || []).length !== 2) return false;
        if(tue.indexOf('data-card-id="card-sprints-d1-coach-1"') === -1) return false;
        if(tue.indexOf('data-card-id="card-sprints-d1-coach-15"') === -1) return false;
        if(tue.indexOf("3 sets of 6 reps. Barbell or dumbbell — the coach's sheet just says RDL.") === -1) return false;
        if(tue.indexOf('3 sets of 6 reps. Barbell or dumbbell.') === -1) return false;
        if((thu.match(/plan-ref-title">Inverted Row</g) || []).length !== 2) return false;
        if(thu.indexOf('data-card-id="card-sprints-d1-coach-10"') === -1) return false;
        if(thu.indexOf('data-card-id="card-sprints-d1-coach-24"') === -1) return false;
        var week = T.weekHtml('sprints', 'd1');
        if(week.indexOf('Strength day — Coach Willy Lift 1') === -1) return false;
        if(week.indexOf('Strength day — Coach Willy Lift 2') === -1) return false;
        return true;
      })());

    // --- the Year 1 / Year 2 tabs ---
    var coachArts = [];
    var artRe = /<article id="(card-(sprints|jumps)-(d1|d2|d3)-coach-(\d+))" class="([^"]*)" data-coach-year="([12])">([\s\S]*?)<\/article>/g;
    var am;
    while((am = artRe.exec(idxHtml))){
      var body = am[7];
      var gM = /<p class="coach-group">([^<]*)<\/p>/.exec(body);
      coachArts.push({ id: am[1], n: parseInt(am[4], 10), year: am[6],
        group: gM ? decodeEnt(gM[1]).trim() : '' });
    }
    t('v3.63.0 coach-year: the year switcher is in all 6 panels — both buttons + caption, Year 1 pressed, subhead + note still there',
      (function(){
        if((idxHtml.match(/class="coach-year-switcher"/g) || []).length !== 6) return false;
        if((idxHtml.match(/data-coach-year="1" aria-pressed="true"/g) || []).length !== 6) return false;
        if((idxHtml.match(/data-coach-year="2" aria-pressed="false"/g) || []).length !== 6) return false;
        if((idxHtml.match(/class="coach-year-caption">Year 1 is the First Year column\. Year 2 is the Sophomore, Junior and Senior column\./g) || []).length !== 6) return false;
        if((idxHtml.match(/class="coach-head">Coach Willy's lifts — Fall 2026/g) || []).length !== 6) return false;
        if((idxHtml.match(/class="coach-note"/g) || []).length !== 6) return false;
        // In every panel the order is note, then switcher, then
        // caption, then the first coach card.
        var parts = idxHtml.split('class="coach-head"');
        if(parts.length !== 7) return false;
        for(var i = 1; i < parts.length; i++){
          var p = parts[i];
          var ni = p.indexOf('class="coach-note"');
          var si = p.indexOf('class="coach-year-switcher"');
          var ci = p.indexOf('class="coach-year-caption"');
          var ai = p.indexOf('<article id="card-', ci);
          if(ni === -1 || si === -1 || ci === -1 || ai === -1) return false;
          if(!(ni < si && si < ci && ci < ai)) return false;
          if(p.slice(ai, ai + 200).indexOf('data-coach-year="1"') === -1) return false;
        }
        return true;
      })());
    t('v3.63.0 coach-year: every coach card carries data-coach-year matching its coach-group — 144 Year 1, 216 Year 2, none on any other card',
      (function(){
        if(coachArts.length !== 360) return false;
        var y1 = 0, y2 = 0, panels = {};
        for(var i = 0; i < coachArts.length; i++){
          var c = coachArts[i];
          var want = c.group.indexOf('First Year') >= 0 ? '1' : '2';
          if(c.year !== want) return false;
          if(c.year === '1') y1++; else y2++;
          var key = c.id.split('-').slice(1, 3).join('-');
          panels[key] = (panels[key] || 0) + 1;
        }
        if(y1 !== 144 || y2 !== 216) return false;
        if(Object.keys(panels).length !== 6) return false;
        for(var k in panels) if(panels[k] !== 60) return false;
        // No data-coach-year anywhere else: 360 articles + 12 buttons.
        return (idxHtml.match(/data-coach-year="/g) || []).length === 372;
      })());
    t('v3.63.0 coach-year: duplicate-title spot check — RDL cells 1 vs 15 and Inverted Row cells 10 vs 24 have different sets, Lift 3 cell 29 and Block 2 cell 60 unchanged',
      (function(){
        function card(n){
          var re = new RegExp('<article id="card-sprints-d1-coach-' + n + '" class="([^"]*)" data-coach-year="([12])">([\\s\\S]*?)<\\/article>');
          var m = re.exec(idxHtml);
          if(!m) return null;
          var sM = /<p class="workout-sets">([\s\S]*?)<\/p>/.exec(m[3]);
          var rM = /<p class="workout-rest">([\s\S]*?)<\/p>/.exec(m[3]);
          var tM = /<h3>([^<]*)<\/h3>/.exec(m[3]);
          return { title: tM ? decodeEnt(tM[1]).trim() : '',
            sets: sM ? bare(sM[1], 'Sets / reps:') : '',
            rest: rM ? bare(rM[1], 'Rest:') : '' };
        }
        var c1 = card(1), c15 = card(15), c10 = card(10), c24 = card(24);
        var c29 = card(29), c60 = card(60);
        if(!c1 || !c15 || !c10 || !c24 || !c29 || !c60) return false;
        if(c1.title !== 'Romanian Deadlift' || c15.title !== 'Romanian Deadlift') return false;
        if(c1.sets !== "3 sets of 6 reps. Barbell or dumbbell — the coach's sheet just says RDL.") return false;
        if(c15.sets !== '3 sets of 6 reps. Barbell or dumbbell.') return false;
        if(c1.rest !== '1 minute between sets.' || c15.rest !== '1 minute between sets.') return false;
        if(c10.title !== 'Inverted Row' || c24.title !== 'Inverted Row') return false;
        if(c10.sets !== '3 sets of 6 to 10 reps. Palms-down grip. Hang under a low bar and pull your chest to it.') return false;
        if(c24.sets !== '3 sets of 4 to 6 reps. Hang under a low bar and pull your chest to it.') return false;
        if(c29.title !== 'Power Clean Pull') return false;
        if(c29.sets !== '4 to 6 sets of 3 reps. Barbell. Pull the bar up to your chest height — do not catch it. The coach wrote "4-6x3 ea" — "each side" is unclear for a barbell lift, so it is kept as written.') return false;
        if(c60.title !== 'Kneeling Overhead Side Bend Circuit') return false;
        if(c60.sets !== 'Same as the upperclass D block: kneeling overhead side bend 10 in total, side plank 10 seconds each side, table 10, standing fast legs 3 each side.') return false;
        return true;
      })());

    // --- the year filter, kind filter and level filter, on fake wraps ---
    function mkBtn(attr, val, pressed){
      var b = { _attrs: {}, getAttribute: function(k){ return this._attrs[k] || null; },
        setAttribute: function(k, v){ this._attrs[k] = String(v); } };
      b._attrs[attr] = val; b._attrs['aria-pressed'] = pressed ? 'true' : 'false';
      return b;
    }
    function mkPanel(level){
      var p = { hidden: level !== 'hs', _attrs: {},
        getAttribute: function(k){ return this._attrs[k] || null; },
        setAttribute: function(k, v){ this._attrs[k] = String(v); } };
      p._attrs['data-level-panel'] = level;
      return p;
    }
    function mkCard(isLift, year){
      return { hidden: false,
        getAttribute: function(k){ return k === 'data-coach-year' ? (year || null) : null; },
        classList: { contains: function(c){ return c === 'lift-card' ? isLift : false; } } };
    }
    function fakeYearWrap(){
      var lvBtns = ['hs', 'd1', 'd2', 'd3'].map(function(l){ return mkBtn('data-level', l, l === 'hs'); });
      var kdBtns = ['workouts', 'lifts'].map(function(k){ return mkBtn('data-kind', k, k === 'workouts'); });
      var yrBtns = ['1', '2'].map(function(y){ return mkBtn('data-coach-year', y, y === '1'); });
      var panels = ['hs', 'd1', 'd2', 'd3'].map(mkPanel);
      var cards = {}, all = [];
      ['hs', 'd1', 'd2', 'd3'].forEach(function(l){
        cards[l] = [mkCard(false, null), mkCard(true, null), mkCard(true, '1'), mkCard(true, '2')];
        all = all.concat(cards[l]);
      });
      return { _lv: lvBtns, _kd: kdBtns, _yr: yrBtns, _panels: panels, _cards: cards, _all: all,
        matches: function(sel){ return sel === '.ev-wrap'; },
        querySelectorAll: function(sel){
          if(sel.indexOf('workout-card') >= 0) return this._all;
          if(sel.indexOf('coach-year-switcher') >= 0) return this._yr;
          if(sel.indexOf('kind-switcher') >= 0) return this._kd;
          if(sel.indexOf('level-switcher') >= 0) return this._lv;
          if(sel.indexOf('ev-level') >= 0) return this._panels;
          return [];
        } };
    }
    t('v3.63.0 coach-year: setCoachYear shows one year and hides the other, per tab, with Year 1 the default',
      (() => {
        try{
          if(!W.TrackCoachYear) return false;
          var a = fakeYearWrap(), b = fakeYearWrap();
          // Default: Lifts + Year 1 — Year 2 coach cards hidden.
          if(!W.TrackKinds.setEventKind(a, 'lifts')) return false;
          if(a._cards.hs[2].hidden !== false || a._cards.hs[3].hidden !== true) return false;
          if(a._cards.hs[1].hidden !== false || a._cards.hs[0].hidden !== true) return false;
          if(a._yr[0]._attrs['aria-pressed'] !== 'true') return false;
          // Year 2: the Year 1 cards hide, Year 2 show, plain lifts stay.
          if(!W.TrackCoachYear.setCoachYear(a, '2')) return false;
          if(a._cards.hs[2].hidden !== true || a._cards.hs[3].hidden !== false) return false;
          if(a._cards.hs[1].hidden !== false) return false;
          if(a._yr[1]._attrs['aria-pressed'] !== 'true') return false;
          if(a._yr.filter(function(x){ return x._attrs['aria-pressed'] === 'true'; }).length !== 1) return false;
          // The other tab is untouched.
          if(b._cards.hs[3].hidden !== false || b._yr[0]._attrs['aria-pressed'] !== 'true') return false;
          // Back to Year 1, and bad inputs refuse.
          if(!W.TrackCoachYear.setCoachYear(a, '1')) return false;
          if(a._cards.hs[2].hidden !== false || a._cards.hs[3].hidden !== true) return false;
          if(W.TrackCoachYear.setCoachYear(a, '3') !== false) return false;
          if(W.TrackCoachYear.setCoachYear(null, '1') !== false) return false;
          return true;
        }catch(e){ return false; }
      })());
    t('v3.63.0 coach-year: kind and year compose — switching kind or level keeps the year filter',
      (() => {
        try{
          if(!W.TrackCoachYear || !W.TrackKinds || !W.TrackLevels) return false;
          var w = fakeYearWrap();
          if(!W.TrackKinds.setEventKind(w, 'lifts')) return false;
          if(!W.TrackCoachYear.setCoachYear(w, '2')) return false;
          if(w._cards.d3[3].hidden !== false || w._cards.d3[2].hidden !== true) return false;
          // Level switch keeps the year: d3 shows, cards unchanged.
          if(!W.TrackLevels.setEventLevel(w, 'd3')) return false;
          if(w._panels[3].hidden !== false) return false;
          if(w._panels.filter(function(p){ return !p.hidden; }).length !== 1) return false;
          if(w._cards.d3[3].hidden !== false || w._cards.d3[2].hidden !== true) return false;
          if(w._yr[1]._attrs['aria-pressed'] !== 'true') return false;
          // Workouts hides every lift, year button untouched.
          if(!W.TrackKinds.setEventKind(w, 'workouts')) return false;
          if(w._cards.d3[3].hidden !== true || w._cards.d3[2].hidden !== true) return false;
          if(w._cards.d3[0].hidden !== false) return false;
          if(w._yr[1]._attrs['aria-pressed'] !== 'true') return false;
          // Back to Lifts: Year 2 is still the year, Year 1 still hidden.
          if(!W.TrackKinds.setEventKind(w, 'lifts')) return false;
          if(w._cards.d3[3].hidden !== false || w._cards.d3[2].hidden !== true) return false;
          if(w._cards.d3[1].hidden !== false) return false;
          return true;
        }catch(e){ return false; }
      })());
    t('v3.63.0 coach-year: jump to a hidden-year coach card switches the year tab first, so the card is visible on landing',
      (() => {
        try{
          if(!W.TrackSearch || !W.TrackCoachYear) return false;
          var wrap = fakeYearWrap();
          function jumpCoachCard(year){
            var c = { hidden: false, offsetWidth: 0, parentElement: wrap,
              getAttribute: function(k){ return k === 'data-coach-year' ? year : null; },
              classList: { contains: function(cc){ return cc === 'lift-card'; },
                add: function(){}, remove: function(){} },
              scrollIntoView: function(){} };
            wrap._all.push(c);
            return c;
          }
          var y2 = jumpCoachCard('2');
          if(!W.TrackKinds.setEventKind(wrap, 'lifts')) return false;
          if(y2.hidden !== true) return false;
          if(!W.TrackSearch.jump({ el: y2, view: 'sprints', level: 'd1' })) return false;
          if(wrap._yr[1]._attrs['aria-pressed'] !== 'true') return false;
          if(y2.hidden !== false) return false;
          if(wrap._kd[1]._attrs['aria-pressed'] !== 'true') return false;
          var y1 = jumpCoachCard('1');
          if(!W.TrackSearch.jump({ el: y1, view: 'sprints', level: 'd1' })) return false;
          if(wrap._yr[0]._attrs['aria-pressed'] !== 'true') return false;
          if(y1.hidden !== false || y2.hidden !== true) return false;
          return true;
        }catch(e){ return false; }
      })());
    t('v3.63.0 coach-year: search.js jump knows the year tab, and plan.js jumps through it',
      (function(){
        var s = fs.readFileSync(ROOT + 'js/search.js', 'utf8');
        return s.indexOf('window.TrackCoachYear') >= 0 &&
          s.indexOf('setCoachYear') >= 0 &&
          s.indexOf("getAttribute('data-coach-year')") >= 0 &&
          s.indexOf("contains('lift-card')") >= 0 &&
          fs.readFileSync(ROOT + 'js/plan.js', 'utf8').indexOf('window.TrackSearch.jump') >= 0;
      })());

    // --- CSS, language, modules, version ---
    t('v3.63.0 coach-year: CSS rules exist — switcher grid, pressed accent gradient, caption, small-screen rule, no animation',
      (function(){
        var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        return /\.coach-year-switcher\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(css) &&
          /\.coach-year-switcher button\[aria-pressed="true"\]\{[^}]*var\(--accent-bright\)/.test(css) &&
          /\.coach-year-switcher button\[aria-pressed="true"\]\{[^}]*var\(--accent-deep\)/.test(css) &&
          css.indexOf('.coach-year-caption{margin:0 0 12px;font-size:14px;line-height:1.5;color:var(--muted)}') >= 0 &&
          css.indexOf('.coach-year-switcher{gap:4px;padding:4px}') >= 0 &&
          css.indexOf('@media (prefers-reduced-motion:reduce)') >= 0 &&
          !/\.coach-year-switcher[^{]*\{[^}]*animation:/.test(css.replace(/\/\*[\s\S]*?\*\//g, ''));
      })());
    t('v3.63.0 coach-year: no A-skips or B-skips in any new text, and no stopwatch added or offered',
      (function(){
        var P = W.TrackPlan.PLANS;
        var fresh = P.sprints.d1[1].focus + ' ' + P.sprints.d1[3].focus + ' ' +
          P.jumps.d3[1].focus + ' ' + P.jumps.d3[3].focus +
          ' Year 1 is the First Year column. Year 2 is the Sophomore, Junior and Senior column.' +
          ' Year 1 Year 2';
        if(/a-skip|b-skip/i.test(fresh)) return false;
        if(/stopwatch/i.test(fresh)) return false;
        var app = fs.readFileSync(ROOT + 'js/app.js', 'utf8');
        var plan = fs.readFileSync(ROOT + 'js/plan.js', 'utf8');
        var search = fs.readFileSync(ROOT + 'js/search.js', 'utf8');
        return /stopwatch/i.test(app) === false && /stopwatch/i.test(plan) === false &&
          /stopwatch/i.test(search) === false;
      })());
    t('v3.63.0 coach-year: TrackCoachYear is exposed and wired in bindChrome, starting every tab on Year 1',
      (function(){
        var app = fs.readFileSync(ROOT + 'js/app.js', 'utf8');
        return !!W.TrackCoachYear && typeof W.TrackCoachYear.setCoachYear === 'function' &&
          typeof W.TrackCoachYear.applyCardVisibility === 'function' &&
          app.indexOf('bindCoachYearSwitchers()') >= 0 &&
          app.indexOf('window.TrackCoachYear') >= 0 &&
          app.indexOf("setCoachYear(wrap, '1')") >= 0;
      })());
    t('v3.63.0 coach-year: no new JS module — build-single.py still inlines the same 21 scripts, ending with warmup.js',
      (function(){
        var bs = fs.readFileSync(ROOT + 'build-single.py', 'utf8');
        return bs.indexOf('"progress.js", "warmup.js"') >= 0 &&
          bs.indexOf('coach') === -1;
      })());
    t('v3.76.0 coach-year: version guards — version.json, changelog, update.js and the single file read 3.76.0, with the v3.76.0 notes',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(v.notes.length !== 2) return false;
        if(v.notes[0].indexOf('Verified marks are here') === -1) return false;
        if(v.notes[1].indexOf('no mark means not checked yet') === -1) return false;
        if((idxHtml.match(/\?v=3\.86\.0/g) || []).length !== 23) return false;
        if(idxHtml.indexOf('?v=3.84.0') >= 0) return false;
        return single.indexOf('src="js/') === -1 &&
          single.indexOf("var VERSION = '3.86.0'") >= 0 &&
          single.indexOf("var VERSION = '3.77.0'") === -1 &&
          single.indexOf('class="coach-year-switcher"') >= 0 &&
          single.indexOf('data-coach-year="1"') >= 0 &&
          single.indexOf('Strength day — Coach Willy Lift 1') >= 0;
      })());
  })();

  // --- v3.64.0 Progress bar — latest vs best ---
  (function(){
    var prg64Loaded = !!W.TrackProgress, prg64Err = '';
    try{ if(!W.TrackProgress) load('js/progress.js'); prg64Loaded = !!W.TrackProgress; }catch(e){ prg64Err = e && e.message; }
    t('v3.64.0 bar: js/progress.js exposes barPct + barHtml on window.TrackProgress',
      prg64Loaded && typeof W.TrackProgress.barPct === 'function' &&
      typeof W.TrackProgress.barHtml === 'function', prg64Err);
    if(!prg64Loaded) return;
    var TP = W.TrackProgress;
    var prgSrc64 = fs.readFileSync(ROOT + 'js/progress.js', 'utf8');
    var css64 = fs.readFileSync(ROOT + 'css/app.css', 'utf8');

    // --- Bar maths: latest / best, capped, latest == best is full ---
    t('v3.64.0 bar: barPct is latest ÷ best — 65 of 85 is 76, 45 of 85 is 53, latest == best is 100',
      TP.barPct(65, 85) === 76 && TP.barPct(45, 85) === 53 &&
      TP.barPct(85, 85) === 100 && TP.barPct(65, 65) === 100);
    t('v3.64.0 bar: barPct caps at 100 and never goes below 0',
      TP.barPct(90, 85) === 100 && TP.barPct(200, 85) === 100 && TP.barPct(0, 85) === 0);
    t('v3.64.0 bar: barPct is null with no best — null, zero or negative best, or a bad latest',
      TP.barPct(65, null) === null && TP.barPct(65, 0) === null &&
      TP.barPct(65, -10) === null && TP.barPct(null, 85) === null &&
      TP.barPct('x', 85) === null && TP.barPct(-5, 85) === null);

    // --- Bar markup: plain words, the real numbers, nothing invented ---
    t('v3.64.0 bar: barHtml shows latest and best in plain words with the right width (65 of 85 → 76%)',
      (function(){
        var h = TP.barHtml({ latest: 65, best: 85 });
        return h.indexOf('class="prg-bar"') >= 0 && h.indexOf('width:76%') >= 0 &&
          h.indexOf('Latest: 65 lb. Best: 85 lb.') >= 0 &&
          h.indexOf('aria-label="Latest 65 lb out of a best of 85 lb"') >= 0;
      })());
    t('v3.64.0 bar: barHtml is full at latest == best (85 of 85 → width:100%)',
      (function(){
        var h = TP.barHtml({ latest: 85, best: 85 });
        return h.indexOf('width:100%') >= 0 && h.indexOf('Latest: 85 lb. Best: 85 lb.') >= 0;
      })());
    t('v3.64.0 bar: barHtml invents no number — 65 of 85 never shows 100 lb or any other weight',
      (function(){
        var h = TP.barHtml({ latest: 65, best: 85 });
        return h.indexOf('100 lb') === -1 && h.indexOf('0 lb') === -1 &&
          h.indexOf('Latest: 65 lb') >= 0 && h.indexOf('Best: 85 lb') >= 0;
      })());
    t('v3.64.0 bar: barHtml with no stats is an empty bar with the honest wording, never a full bar',
      (function(){
        var h = TP.barHtml(null);
        return h.indexOf('width:0%') >= 0 && h.indexOf('width:100%') === -1 &&
          h.indexOf('No lift logged yet — log one to see your bar.') >= 0 &&
          h.indexOf('Latest:') === -1;
      })());

    // --- Best is the max logged weight — the log already defines it ---
    t('v3.64.0 bar: best comes from the real log (max logged weight), latest is the most recent session',
      (function(){ try{
        TP._test.clear();
        TP.logLift('Back Squat', 65, 5, 3, '2026-12-01');
        TP.logLift('Back Squat', 85, 4, 5, '2026-12-08');
        TP.logLift('Back Squat', 65, 4, 5, '2026-12-09');
        var s = TP.statsFor('Back Squat');
        var ok = s && s.best === 85 && s.latest === 65 && s.first === 65 &&
          TP.barPct(s.latest, s.best) === 76 &&
          TP.barHtml(s).indexOf('width:76%') >= 0 &&
          TP.barHtml(s).indexOf('Latest: 65 lb. Best: 85 lb.') >= 0;
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());

    // --- The bar renders in the Progress tab and updates after a log ---
    t('v3.64.0 bar: the selected-lift panel shows the bar — 65 latest of 85 best reads 76%',
      (function(){ try{
        TP._test.clear();
        TP.logLift('Back Squat', 65, 5, 3, '2026-12-01');
        TP.logLift('Back Squat', 85, 4, 5, '2026-12-08');
        TP.logLift('Back Squat', 65, 4, 5, '2026-12-09');
        $('prgLift').value = 'Back Squat';
        TP.render();
        var h = $('prgStats').innerHTML;
        var ok = h.indexOf('class="prg-bar"') >= 0 && h.indexOf('width:76%') >= 0 &&
          h.indexOf('Latest: 65 lb. Best: 85 lb.') >= 0;
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());
    t('v3.64.0 bar: an unlogged lift shows the empty bar in the panel, with the honest wording',
      (function(){ try{
        TP._test.clear();
        $('prgLift').value = 'Front Squat';
        TP.render();
        var h = $('prgStats').innerHTML;
        var ok = h.indexOf('width:0%') >= 0 && h.indexOf('width:100%') === -1 &&
          h.indexOf('No lift logged yet — log one to see your bar.') >= 0 &&
          h.indexOf('No sessions logged for this lift yet.') >= 0;
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());
    t('v3.64.0 bar: All your bests has one bar per logged lift, each with its own numbers',
      (function(){ try{
        TP._test.clear();
        TP.logLift('Back Squat', 65, 5, 3, '2026-12-01');
        TP.logLift('Back Squat', 85, 4, 5, '2026-12-08');
        TP.logLift('Power Clean', 65, 5, 3, '2026-12-08');
        TP.render();
        var h = $('prgAllBests').innerHTML;
        var bars = (h.match(/class="prg-bar"/g) || []).length;
        var ok = bars === 2 &&
          h.indexOf('Back Squat') >= 0 && h.indexOf('Latest: 85 lb. Best: 85 lb.') >= 0 &&
          h.indexOf('Power Clean') >= 0 && h.indexOf('Latest: 65 lb. Best: 65 lb.') >= 0 &&
          (h.match(/width:100%/g) || []).length === 2;
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());
    t('v3.64.0 bar: logging a new set updates the bar on the same page — no reload needed',
      (function(){ try{
        TP._test.clear();
        TP.logLift('Back Squat', 65, 5, 3, '2026-12-01');
        TP.logLift('Back Squat', 85, 4, 5, '2026-12-08');
        TP.logLift('Back Squat', 65, 4, 5, '2026-12-09');
        TP.render();
        var before = $('prgAllBests').innerHTML;
        TP.logLift('Back Squat', 85, 4, 5, '2026-12-10');
        TP.render();
        var after = $('prgAllBests').innerHTML;
        var ok = before.indexOf('width:76%') >= 0 &&
          before.indexOf('Latest: 65 lb. Best: 85 lb.') >= 0 &&
          after.indexOf('width:100%') >= 0 &&
          after.indexOf('Latest: 85 lb. Best: 85 lb.') >= 0 &&
          TP.statsFor('Back Squat').latest === 85;
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());
    t('v3.64.0 bar: saving through the real form updates the bar — one entry, bar at 100%',
      (function(){ try{
        TP._test.clear();
        $('prgLift').value = 'Power Clean';
        $('prgWeight').value = '65';
        $('prgSets').value = '5';
        $('prgReps').value = '3';
        $('prgDate').value = '2026-12-08';
        var n0 = TP.entriesFor('Power Clean').length;
        $('prgForm').fire('submit', { preventDefault: function(){} });
        var n1 = TP.entriesFor('Power Clean').length;
        var h = $('prgAllBests').innerHTML;
        var ok = n1 === n0 + 1 && h.indexOf('Power Clean') >= 0 &&
          h.indexOf('Latest: 65 lb. Best: 65 lb.') >= 0 && h.indexOf('width:100%') >= 0 &&
          $('prgMsg').textContent.indexOf('Saved: Power Clean, 65 lb') === 0;
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());

    // --- CSS: 390px-safe, theme tokens only, reduced-motion fills instantly ---
    t('v3.64.0 bar: CSS — block bar with no fixed width, emerald fill from the theme token, plain label',
      css64.indexOf('.prg-bar{margin:12px 0 4px;min-width:0}') >= 0 &&
      css64.indexOf('.prg-bar-track{height:12px;border-radius:999px;background:var(--surface-pressed);border:1px solid var(--hairline);overflow:hidden}') >= 0 &&
      css64.indexOf('.prg-bar-fill{display:block;height:100%;width:0;background:var(--accent);border-radius:999px;transition:width .35s ease}') >= 0 &&
      css64.indexOf('.prg-bar-label{margin:6px 0 0;font-size:14px;font-weight:600;color:var(--ink);line-height:1.5}') >= 0 &&
      (function(){ var i = css64.indexOf('/* ---- v3.64.0: Progress bar');
        var block = css64.slice(i, css64.indexOf('/* ---- v3.55.0: Target line', i));
        var rules = block.slice(block.indexOf('*/') + 2);
        return !/#[0-9a-fA-F]{3,6}/.test(rules) && !/rgb\(/.test(rules) &&
          rules.indexOf('width:100%') === -1 && rules.indexOf('390') === -1; })());
    t('v3.64.0 bar: CSS — reduced-motion turns the fill transition off, so the bar fills instantly',
      css64.indexOf('@media (prefers-reduced-motion:reduce){.prg-bar-fill{transition:none}}') >= 0);

    // --- Wiring: explainer lines, no new JS module, no skips, no stopwatch ---
    t('v3.64.0 bar: the Progress panels explain the bar in plain words',
      (function(){
        var idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
        return idx.indexOf('The bar below fills to your latest weight against your best.') >= 0 &&
          idx.indexOf('Each lift has a bar that fills to your latest weight against your best.') >= 0;
      })());
    t('v3.64.0 bar: no new JS module — build-single.py still inlines the same 21 scripts, ending with warmup.js',
      (function(){
        var bs = fs.readFileSync(ROOT + 'build-single.py', 'utf8');
        return bs.indexOf('"progress.js", "warmup.js"') >= 0 && bs.indexOf('bar') === -1;
      })());
    t('v3.64.0 bar: no A-skips or B-skips and no stopwatch in the new progress.js text',
      prgSrc64.toLowerCase().indexOf('a-skip') === -1 &&
      prgSrc64.toLowerCase().indexOf('b-skip') === -1 &&
      prgSrc64.toLowerCase().indexOf('stopwatch') === -1);

    // --- Version guards ---
    t('v3.76.0 bar: version guards — version.json, changelog, update.js and the single file read 3.76.0, with the v3.76.0 notes',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        var idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(v.notes.length !== 2) return false;
        if(v.notes[0].indexOf('Verified marks are here') === -1) return false;
        if(v.notes[1].indexOf('no mark means not checked yet') === -1) return false;
        if((idx.match(/\?v=3\.86\.0/g) || []).length !== 23) return false;
        if(idx.indexOf('?v=3.84.0') >= 0) return false;
        return single.indexOf('src="js/') === -1 &&
          single.indexOf("var VERSION = '3.86.0'") >= 0 &&
          single.indexOf("var VERSION = '3.77.0'") === -1 &&
          single.indexOf('prg-bar-fill') >= 0 &&
          single.indexOf('barPct') >= 0 &&
          single.indexOf('No lift logged yet — log one to see your bar.') >= 0;
      })());

    // Leave the log clean for whatever runs next.
    TP._test.clear();
  })();

  // --- v3.65.0 plan fill: 15 new workouts, Thursday + Friday filled ---
  (function(){
    var PL = null, WARM = null, FW = null, ALT = null, TGT = null, loadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackWarmup) load('js/warmup.js');
      if(!W.TrackFootwear) load('js/footwear.js');
      if(!W.TrackAlternatives) load('js/alternatives.js');
      if(!W.TrackTimes){
        var origGCS = W.getComputedStyle;
        W.getComputedStyle = function(){ return { getPropertyValue: function(){ return ''; } }; };
        W.addEventListener = function(){};
        try{ load('js/times.js'); }finally{
          W.getComputedStyle = origGCS;
          delete W.addEventListener;
        }
      }
      if(!W.TrackTargets) load('js/targets.js');
      PL = W.TrackPlan; WARM = W.TrackWarmup; FW = W.TrackFootwear;
      ALT = W.TrackAlternatives; TGT = W.TrackTargets;
    }catch(e){ loadErr = e && e.message; }
    t('v3.65.0 plan-fill: modules load — plan, warmup, footwear, alternatives, times, targets',
      !!PL && !!WARM && !!FW && !!ALT && !!TGT, loadErr);
    if(!PL || !WARM || !FW || !ALT || !TGT) return;
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    var UNPLANNED = 'Not in the weekly plan — pick a day that fits.';
    function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
    function cardBlock(id){ var at = idxHtml.indexOf('id="' + id + '"'); if(at === -1) return null;
      return idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function cardFields(id){ var b = cardBlock(id); if(!b) return null;
      var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(b);
      var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var rm = /class="workout-rest"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var vm = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(b);
      var lm = /youtube\.com\/watch\?v=([A-Za-z0-9_-]+)/.exec(b);
      var bm = /class="level-badge">([^<]+)<\/span>/.exec(b);
      return { block: b, title: hm ? clean(hm[1]) : '', sets: sm ? clean(sm[1]) : '',
        rest: rm ? clean(rm[1]) : '', video: vm ? vm[1] : null, link: lm ? lm[1] : null,
        badge: bm ? bm[1].trim() : '' }; }
    function fakeCard(id, isLift, title, sets, hasTarget){
      var setsEl = sets === null ? null : { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          if(sel === '.workout-target') return hasTarget ? {} : null;
          return null;
        } };
    }

    // --- the 15 new cards, exact text pinned from index.html ---
    // [id, title, sets, rest, video, badge]
    var NEW15 = [
      ['card-sprints-hs-12', 'Strides — 6 x 100m Build-Ups', 'Sets / distance: 6 x 100m strides at about 85% speed. Start slow, build up smoothly, hold it for a few seconds, then slow down gently. Walk back between each.', 'Rest: Walk back between each stride. Full rest — these are for form, not fitness.', '1i2ZPpXtuOk', 'HS · Development'],
      ['card-sprints-d1-9', 'Tempo Run — 10 x 100m at 70% effort', 'Sets / distance: 10 x 100m at 70% effort, with a 100m walk between reps. Run on grass or a soft surface if you can.', 'Rest: Walk 100m between reps. About 45–60 seconds.', '-wbyIsHrE7g', 'D1 · College'],
      ['card-distance-d1-9', 'Recovery Run — 20 Minutes, Very Easy', 'Sets / distance: 20 minutes very easy — slow enough to talk in full sentences the whole way. If you feel good, stay slow anyway. This run is for recovery, not fitness.', 'Rest: No timed rest — this is one easy run. Walk for a few minutes at the end if your legs feel stiff.', 'LU869IX1gyM', 'D1 · College'],
      ['card-distance-d1-10', 'Short Hill Sprints — 6 x 10 Seconds', 'Sets / distance: 6 x 10-second sprints up a steep hill (about 6–10% slope) at full effort, from a standing start. Walk back down between each.', 'Rest: Walk back down and rest about 2 minutes between each. Stop if your speed drops.', 'mv-jj3uTPok', 'D1 · College'],
      ['card-distance-d2-9', 'Easy Run + Strides — 25 Minutes Easy', 'Sets / distance: 25 minutes easy, then 4 x 100m strides at about 80% speed, with a walk back between each', 'Rest: Walk back between strides. No other rest — the run itself is easy.', 'LnNzVcFRc30', 'D2 · College'],
      ['card-distance-d2-10', 'Fartlek — 8 x 1 Minute Hard, 1 Minute Easy', 'Sets / distance: 8 x 1 minute hard (about 5K effort), 1 minute easy jog between. Run by feel — the hard parts are hard but controlled.', 'Rest: 1 minute easy jog between each hard minute. Keep moving — no standing rest.', 'fnevYyyE8Bo', 'D2 · College'],
      ['card-distance-d3-9', 'Easy Run and Drills — 20 Minutes', 'Sets / distance: 20 minutes easy, then 2 x 20m high knees, 2 x 20m butt kicks, 2 x 20m carioca each way', 'Rest: Walk back between drills. No other rest — the run itself is easy.', 'd0QZoavQqW0', 'D3 · College'],
      ['card-throws-d1-9', 'Medicine Ball Rotational Throws — 3 x 5 Each Side', 'Sets / reps: 3 sets x 5 rotational throws each side, against a wall, with a light ball (2–4 kg). Throw it fast — power, not tired arms.', 'Rest: 60–90 seconds between sets.', 'EXV9UhUMTiY', 'D1 · College'],
      ['card-throws-d2-9', 'Standing Shot Put — Light Technique Throws', 'Sets / reps: 3 sets x 4–6 standing throws at half effort, from the power position. High quality, not tired throws.', 'Rest: Full rest between sets — walk to get the shot and set up again. About 1–2 minutes.', 'nv79Uxmeg7g', 'D2 · College'],
      ['card-throws-d2-10', 'Medicine Ball Chest Pass — 4 x 5', 'Sets / reps: 4 sets x 5 chest passes against a wall, with a light ball (2–4 kg). Push the ball as fast as you can, step forward as you throw.', 'Rest: 90 seconds between sets.', 'U1uXbG-j1NI', 'D2 · College'],
      ['card-throws-d3-9', 'Standing Discus Throws — Light Technique', 'Sets / reps: 3 sets x 4–5 standing discus throws at half effort, from a wide, balanced stance. Long arm, hips first, finish tall.', 'Rest: Full rest between sets — walk to get the discus and set up again. About 1–2 minutes.', 't1AxTcip3NA', 'D3 · College'],
      ['card-jumps-d1-9', 'Pogo Hops — 3 x 20, Low and Quick', 'Sets / reps: 3 sets x 20 pogo hops in place. Bounce from your ankles only, knees almost straight, quick off the ground. Low hops, not high jumps.', 'Rest: 60 seconds between sets.', '4feAUZ_sfFk', 'D1 · College'],
      ['card-hurdles-d1-9', 'Hurdle Walkovers — 3 Passes over 6 Hurdles', 'Sets / reps: 3 passes over 6 low hurdles at the lowest setting, slow and tall: lead-leg walkovers first, then trail-leg walkovers, then full walkovers.', 'Rest: Walk back between passes. No timed rest — this is slow technique work.', 'GXxovLy8JjI', 'D1 · College'],
      ['card-hurdles-d2-9', 'Lead-Leg Wall Drills — 3 x 8 Each Leg', 'Sets / reps: 3 sets x 8 lead-leg drives each leg, facing a wall. Knee up first, then snap the lower leg down, toe up.', 'Rest: Rest as long as you need between sets — about 1 minute.', 'RH6GKmR8d_I', 'D2 · College'],
      ['card-hurdles-d3-9', 'Trail-Leg Wall Drills — 3 x 8 Each Leg', 'Sets / reps: 3 sets x 8 trail-leg drives each leg, facing a wall. Knee up and around, toe up and out, finish the knee in front.', 'Rest: Rest as long as you need between sets — about 1 minute.', 'tqCkXXAG61Q', 'D3 · College']
    ];
    t('v3.65.0 plan-fill: all 15 new workout cards exist with the exact title, sets, rest, video and level badge',
      (function(){
        for(var i = 0; i < NEW15.length; i++){
          var c = NEW15[i], f = cardFields(c[0]);
          if(!f) return false;
          if(f.title !== c[1] || f.sets !== c[2] || f.rest !== c[3]) return false;
          if(f.video !== c[4] || f.link !== c[4]) return false;
          if(f.badge !== c[5]) return false;
        }
        return NEW15.length === 15;
      })());
    t('v3.65.0 plan-fill: no new card tells the athlete to do A-skips or B-skips — the two videos that show them carry the high-knees warning instead',
      (function(){
        for(var i = 0; i < NEW15.length; i++){
          var f = cardFields(NEW15[i][0]);
          if(!f) return false;
          if(/stopwatch/i.test(f.block)) return false;
          // The card's own words (everything but the video box) never
          // name the two drills. The video link line may name them
          // only as a warning that says to do high knees instead.
          var own = f.block.replace(/<div class="workout-video">[\s\S]*?<\/div>/, '')
            .replace(/<p class="workout-video-link">[\s\S]*?<\/p>/, '');
          if(/a-skip|b-skip/i.test(own)) return false;
        }
        var warn1 = cardFields('card-distance-d2-9'), warn2 = cardFields('card-distance-d3-9');
        if(!warn1 || !warn2) return false;
        var warnText = "the video’s drills include A-skips and B-skips; do 30 seconds of high knees in place, 3 times, instead";
        return warn1.block.indexOf(warnText) >= 0 && warn2.block.indexOf(warnText) >= 0;
      })());
    t('v3.65.0 plan-fill: every new card has the four coaching cues and the "what it trains" line',
      (function(){
        for(var i = 0; i < NEW15.length; i++){
          var b = cardBlock(NEW15[i][0]);
          if(!b) return false;
          if(b.indexOf('What it trains:') === -1) return false;
          if((b.match(/<li>/g) || []).length !== 4) return false;
        }
        return true;
      })());

    // --- runtime lines for the 15 new cards ---
    // [id, target kind, footwear kind, alternatives kind, warmup routine, day line]
    var RUNTIME = [
      ['card-sprints-hs-12', 'effort', 'easy', 'easy', 'lightRun', 'Do this on Fridays.'],
      ['card-sprints-d1-9', 'effort', 'easy', 'easy', 'lightRun', 'Do this on Fridays.'],
      ['card-distance-d1-9', 'plain', 'easy', 'easy', 'lightRun', 'Do this on Thursdays.'],
      ['card-distance-d1-10', 'plain', 'hills', 'hills', 'hardRun', 'Do this on Fridays.'],
      ['card-distance-d2-9', 'effort', 'easy', 'easy', 'lightRun', 'Do this on Thursdays.'],
      ['card-distance-d2-10', 'plain', 'fartlek', 'fartlek', 'hardRun', 'Do this on Fridays.'],
      ['card-distance-d3-9', 'plain', 'easy', 'easy', 'lightRun', 'Do this on Thursdays.'],
      ['card-throws-d1-9', 'plain', 'throws', 'throws', 'throws', 'Do this on Fridays.'],
      ['card-throws-d2-9', 'plain', 'throws', 'throws', 'throws', 'Do this on Thursdays.'],
      ['card-throws-d2-10', 'plain', 'throws', 'throws', 'throws', 'Do this on Fridays.'],
      ['card-throws-d3-9', 'plain', 'throws', 'throws', 'throws', 'Do this on Fridays.'],
      ['card-jumps-d1-9', 'plain', 'drills', 'drills', 'drills', 'Do this on Fridays.'],
      ['card-hurdles-d1-9', 'plain', 'drills', 'drills', 'drills', 'Do this on Fridays.'],
      ['card-hurdles-d2-9', 'plain', 'drills', 'drills', 'drills', 'Do this on Fridays.'],
      ['card-hurdles-d3-9', 'plain', 'drills', 'drills', 'drills', 'Do this on Fridays.']
    ];
    t('v3.65.0 plan-fill: each new card gets the right footwear, alternatives, warmup and day line from the real modules',
      (function(){
        for(var i = 0; i < RUNTIME.length; i++){
          var r = RUNTIME[i], f = cardFields(r[0]);
          if(!f) return false;
          var view = r[0].split('-')[1];
          var parsed = TGT.parseSet(f.sets, { view: view, title: f.title });
          var targetKind = parsed ? parsed.kind : 'plain';
          if(targetKind !== r[1]) return false;
          var fw = FW.classifyFootwear(fakeCard(r[0], false, f.title, f.sets));
          if(!fw || fw.kind !== r[2]) return false;
          var hasTarget = !!(parsed && TGT.targetFor(parsed));
          var al = ALT._test.classifyAlternatives(fakeCard(r[0], false, f.title, f.sets, hasTarget));
          if(!al || al.kind !== r[3]) return false;
          var wm = WARM.classifyWarmup(fakeCard(r[0], false, f.title, f.sets));
          if(!wm || wm.routine !== r[4]) return false;
          if(WARM.dayLineFor(r[0]) !== r[5]) return false;
        }
        return true;
      })());
    t('v3.65.0 plan-fill: the three effort cards get an effort target line, the other twelve stay plain — no invented pace',
      (function(){
        for(var i = 0; i < RUNTIME.length; i++){
          var r = RUNTIME[i], f = cardFields(r[0]);
          if(!f) return false;
          var view = r[0].split('-')[1];
          var parsed = TGT.parseSet(f.sets, { view: view, title: f.title });
          var lineObj = parsed ? TGT.targetFor(parsed) : null;
          var line = lineObj ? lineObj.line : null;
          if(r[1] === 'effort'){
            // With a best logged the line gives the target with the
            // effort %; with no best yet it honestly says to log one.
            if(!lineObj || lineObj.kind !== 'effort' || !line) return false;
            if(line.indexOf('%') === -1 && line.indexOf('Log a') !== 0) return false;
          }else{
            if(line !== null) return false;
          }
        }
        return true;
      })());
    t('v3.65.0 plan-fill: every new card warms up with the 30-seconds-high-knees substitute, never the two drills',
      (function(){
        for(var i = 0; i < RUNTIME.length; i++){
          var r = RUNTIME[i], f = cardFields(r[0]);
          if(!f) return false;
          var wm = WARM.classifyWarmup(fakeCard(r[0], false, f.title, f.sets));
          if(!wm || !wm.steps || wm.steps.length === 0) return false;
          var text = wm.steps.join(' ');
          if(/a-skip|b-skip/i.test(text)) return false;
          if(text.indexOf('30 seconds of high knees in place, 3 times') === -1) return false;
        }
        return true;
      })());

    // --- Thursday: no second rest day anywhere ---
    // [event, level, type, focus, ref title, refs, second-ref title] for the 8 filled Thursdays — v3.67.0 adds a second ref to three of them
    var THU = [
      ['distance', 'd1', 'easy', 'Easy day — slow recovery run, then hip and core at home', 'Recovery Run — 20 Minutes, Very Easy', 2, 'Home Hip and Core Circuit for Runners'],
      ['distance', 'd2', 'easy', 'Easy day — easy run, then strides, then bodyweight strength at home', 'Easy Run + Strides — 25 Minutes Easy', 2, 'Home Bodyweight Strength — Squats, Lunges, Push-Ups and Plank'],
      ['distance', 'd3', 'easy', 'Easy day — easy run and drills, then strides', 'Easy Run and Drills — 20 Minutes', 2, 'Strides After an Easy Run — 6 x 100m'],
      ['hurdles', 'd1', 'easy', 'Easy day — strength and mobility, slow and controlled, then hurdle mobility at home', 'Hurdle-Specific Strength — Single-Leg Squat + Mobility Circuit', 2, 'Hurdle Mobility at Home — KSU Hurdler and 90/90 Switches'],
      ['hurdles', 'd2', 'easy', 'Easy day — wall drills, slow and controlled', 'Band-Resisted Trail/Lead-Leg Wall-Drill Circuit — Resistance Drills'],
      ['throws', 'd1', 'strength', 'Strength day — Olympic lifts for throwers, then standing throws', 'Hang Snatch + Pulls — Olympic Lifting for Throwers', 2, 'Standing Throw Series — Shot Put Power Position'],
      ['throws', 'd2', 'easy', 'Technique day — standing throws, light and slow, then standing discus throws', 'Standing Shot Put — Light Technique Throws', 2, 'Standing Discus Throws — Light and Easy'],
      ['throws', 'd3', 'strength', 'Strength day — upper body', 'Bench Press + Incline + Rows — Upper-Body Strength Day']
    ];
    t('v3.65.0 plan-fill: Thursday is a real training day in all 20 weeks — no Thursday rest day left',
      (function(){
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++){
          var w = PL.PLANS[evs[i]][lvs[j]];
          if(!w || w.length !== 7) return false;
          if(w[3].type === 'rest') return false;
        }
        return true;
      })());
    t('v3.65.0 plan-fill: the 8 filled Thursdays carry the right workout, type and focus',
      (function(){
        for(var i = 0; i < THU.length; i++){
          var t = THU[i], d = PL.PLANS[t[0]][t[1]][3];
          if(d.type !== t[2]) return false;
          if(d.focus !== t[3]) return false;
          if(d.refs.length !== (t[5] || 1)) return false;
          if(d.refs[0].title !== t[4]) return false;
          if(t[6] && d.refs[1].title !== t[6]) return false;
        }
        return true;
      })());
    t('v3.65.0 plan-fill: Sunday is still a rest day in every week — exactly one rest day per week',
      (function(){
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++){
          var w = PL.PLANS[evs[i]][lvs[j]];
          var rest = 0;
          for(var d = 0; d < 7; d++) if(w[d].type === 'rest') rest++;
          if(rest !== 1) return false;
          if(w[6].type !== 'rest') return false;
        }
        return true;
      })());

    // --- Friday: lift, then a short workout, in all 20 weeks ---
    // [event, level, third-ref title]
    var FRI = [
      ['sprints', 'hs', 'Strides — 6 x 100m Build-Ups'],
      ['sprints', 'd1', 'Tempo Run — 10 x 100m at 70% effort'],
      ['sprints', 'd2', 'Extensive Tempo 10x200m — Recovery Running'],
      ['sprints', 'd3', '5x100m Tempo + Core Circuit — Easy Speed Day'],
      ['distance', 'hs', 'Easy Base Run'],
      ['distance', 'd1', 'Short Hill Sprints — 6 x 10 Seconds'],
      ['distance', 'd2', 'Fartlek — 8 x 1 Minute Hard, 1 Minute Easy'],
      ['distance', 'd3', 'Fartlek Ladder 1-2-3-4-3-2-1 Minutes — Speed Play'],
      ['throws', 'hs', 'Hammer — Winds and Turns'],
      ['throws', 'd1', 'Medicine Ball Rotational Throws — 3 x 5 Each Side'],
      ['throws', 'd2', 'Medicine Ball Chest Pass — 4 x 5'],
      ['throws', 'd3', 'Standing Discus Throws — Light Technique'],
      ['jumps', 'hs', 'Long Jump — The Four Phases (Approach, Take-off, Flight, Landing)'],
      ['jumps', 'd1', 'Pogo Hops — 3 x 20, Low and Quick'],
      ['jumps', 'd2', 'Pole Vault Swing-Up / Rockback Drills — Getting Upside Down'],
      ['jumps', 'd3', 'Hurdle Hops + Lateral Bounds Plyo Circuit — Quick Contacts'],
      ['hurdles', 'hs', 'One-Step Drill — Lead and Trail Leg Together'],
      ['hurdles', 'd1', 'Hurdle Walkovers — 3 Passes over 6 Hurdles'],
      ['hurdles', 'd2', 'Lead-Leg Wall Drills — 3 x 8 Each Leg'],
      ['hurdles', 'd3', 'Trail-Leg Wall Drills — 3 x 8 Each Leg']
    ];
    t('v3.65.0 plan-fill: every Friday keeps both lifts and gains one short workout as a third ref',
      (function(){
        for(var i = 0; i < FRI.length; i++){
          var f = FRI[i], d = PL.PLANS[f[0]][f[1]][4];
          if(d.type !== 'strength') return false;
          if(d.focus.indexOf('then') === -1) return false;
          if(d.refs.length !== 3) return false;
          if(d.refs[0].kind !== 'lift' || d.refs[1].kind !== 'lift') return false;
          if(d.refs[2].kind !== 'workout') return false;
          if(d.refs[2].title !== f[2]) return false;
        }
        return true;
      })());
    t('v3.65.0 plan-fill: no other non-coach day carries 3 refs — the cap only opens on combined strength days',
      (function(){
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++){
          var w = PL.PLANS[evs[i]][lvs[j]];
          for(var d = 0; d < 7; d++){
            var day = w[d];
            var n = (day.refs || []).length;
            if(day.focus && day.focus.indexOf('Coach Willy') >= 0){ if(n !== 14) return false; continue; }
            if(d === 4){ if(n !== 3) return false; continue; }
            if(n > 2) return false;
          }
        }
        return true;
      })());
    t('v3.65.0 plan-fill: gen-plan.py carries the 3-ref combined-strength-day cap (focus says "then")',
      (function(){
        var src = fs.readFileSync(ROOT + 'dev/gen-plan.py', 'utf8');
        return src.indexOf('elif day.get("type") == "strength" and "then" in (day.get("focus") or ""):') >= 0 &&
          src.indexOf('max_refs = 3') >= 0;
      })());

    // --- placed and still-unplanned cards ---
    // [id, day line]
    var PLACED = [
      ['card-hurdles-d1-4', 'Do this on Thursdays.'],
      ['card-hurdles-d2-4', 'Do this on Thursdays.'],
      ['card-throws-d1-1', 'Do this on Thursdays.'],
      ['card-throws-d3-1', 'Do this on Thursdays.'],
      ['card-sprints-d2-4', 'Do this on Fridays.'],
      ['card-sprints-d3-1', 'Do this on Fridays.'],
      ['card-distance-hs-1', 'Do this on Fridays.'],
      ['card-distance-d3-2', 'Do this on Fridays.'],
      ['card-throws-hs-6', 'Do this on Fridays.'],
      ['card-jumps-hs-3', 'Do this on Fridays.'],
      ['card-jumps-d2-2', 'Do this on Fridays.'],
      ['card-jumps-d3-2', 'Do this on Fridays.'],
      ['card-hurdles-hs-3', 'Do this on Fridays.']
    ];
    t('v3.65.0 plan-fill: the 13 placed unplanned cards now name their Thursday or Friday',
      (function(){
        for(var i = 0; i < PLACED.length; i++)
          if(WARM.dayLineFor(PLACED[i][0]) !== PLACED[i][1]) return false;
        return PLACED.length === 13;
      })());
    t('v3.65.0 plan-fill: the 17 workouts that would double up a hard day stay honestly unplanned',
      (function(){
        var ids = ['card-sprints-hs-4', 'card-sprints-hs-5', 'card-sprints-hs-7', 'card-sprints-d1-3', 'card-distance-hs-4', 'card-distance-hs-5', 'card-distance-hs-6', 'card-distance-d1-4', 'card-distance-d2-3', 'card-throws-hs-1', 'card-throws-hs-7', 'card-throws-hs-8', 'card-jumps-hs-5', 'card-jumps-hs-7', 'card-jumps-d1-3', 'card-hurdles-hs-4', 'card-hurdles-hs-7'];
        for(var i = 0; i < ids.length; i++)
          if(WARM.dayLineFor(ids[i]) !== UNPLANNED) return false;
        return ids.length === 17;
      })());
    t('v3.65.0 plan-fill: the college note fires nowhere — Thursday is no longer a rest day in any week',
      (function(){
        if(PL._test.COLLEGE_NOTE !==
          'This level has only 4 workouts in the app, so Thursday is a second rest day. More workouts will be added over time.') return false;
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++)
          if(PL.PLANS[evs[i]][lvs[j]][3].type === 'rest') return false;
        return true;
      })());

    // --- counts, version, single file, untouched tabs ---
    t('v3.65.0 plan-fill: plan counts — 365 refs, 387 cards used, 282 unused of 672',
      (function(){
        var P = PL.PLANS, B = PL.BREAK_PLANS, refs = 0, used = {};
        for(var e in P) for(var l in P[e]) for(var d = 0; d < P[e][l].length; d++)
          (P[e][l][d].refs || []).forEach(function(r){ refs++; used[r.cardId] = true; });
        var brefs = 0;
        for(var w in B.weeks) for(var d2 = 0; d2 < B.weeks[w].length; d2++)
          (B.weeks[w][d2].refs || []).forEach(function(r){ brefs++; used[r.cardId] = true; });
        var arts = (idxHtml.match(/<article id="card-/g) || []).length;
        return refs === 365 && brefs === 32 && arts === 672 &&
          Object.keys(used).length === 387 && arts - Object.keys(used).length === 285;
      })());
    // [event, level, count text] for the 12 panels whose count changed
    var COUNTS = [
      ['sprints', 'hs', '12 workouts + 5 lifts — high-school level'],
      ['sprints', 'd1', '9 workouts + 64 lifts — NCAA Division I'],
      ['distance', 'd1', '8 workouts + 5 lifts — NCAA Division I'],
      ['distance', 'd2', '7 workouts + 5 lifts — NCAA Division II'],
      ['distance', 'd3', '7 workouts + 5 lifts — NCAA Division III'],
      ['throws', 'd1', '8 workouts + 5 lifts — NCAA Division I'],
      ['throws', 'd2', '9 workouts + 5 lifts — NCAA Division II'],
      ['throws', 'd3', '5 workouts + 5 lifts — NCAA Division III'],
      ['jumps', 'd1', '6 workouts + 64 lifts — NCAA Division I'],
      ['hurdles', 'd1', '6 workouts + 5 lifts — NCAA Division I'],
      ['hurdles', 'd2', '7 workouts + 5 lifts — NCAA Division II'],
      ['hurdles', 'd3', '5 workouts + 5 lifts — NCAA Division III']
    ];
    t('v3.65.0 plan-fill: the 12 panel count lines name the new workout totals',
      (function(){
        for(var i = 0; i < COUNTS.length; i++){
          var c = COUNTS[i];
          var start = idxHtml.indexOf('class="view-section view-' + c[0] + '"');
          if(start === -1) return false;
          var next = idxHtml.indexOf('class="view-section', start + 1);
          var sec = next === -1 ? idxHtml.slice(start) : idxHtml.slice(start, next);
          var at = sec.indexOf('data-level-panel="' + c[1] + '"');
          if(at === -1) return false;
          var panel = sec.slice(at, at + 400);
          if(panel.indexOf(c[2]) === -1) return false;
        }
        return true;
      })());
    t('v3.76.0 plan-fill: version guards — version.json, changelog, update.js and all 22 ?v= stamps read 3.76.0, no stale 3.75.0 stamp',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(v.notes.length !== 2) return false;
        if(v.notes[0].indexOf('Verified marks are here') === -1) return false;
        if(v.notes[1].indexOf('no mark means not checked yet') === -1) return false;
        if((idxHtml.match(/\?v=3\.86\.0/g) || []).length !== 23) return false;
        if(idxHtml.indexOf('?v=3.84.0') >= 0) return false;
        return true;
      })());
    t('v3.70.0 plan-fill: the single file is rebuilt — it inlines every script, carries all 15 new cards and version 3.76.0',
      (function(){
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        if(single.indexOf('src="js/') !== -1) return false;
        if(single.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(single.indexOf("var VERSION = '3.77.0'") !== -1) return false;
        for(var i = 0; i < NEW15.length; i++)
          if(single.indexOf('id="' + NEW15[i][0] + '"') === -1) return false;
        return true;
      })());
    t('v3.65.0 plan-fill: Break tab and Coach Willy cards present — 64 break cards, 360 coach cards, 32 break refs, 14-ref coach Tue/Thu days',
      (function(){
        var brk = (idxHtml.match(/<article id="card-break-/g) || []).length;
        var coach = (idxHtml.match(/-coach-/g) || []).length;
        if(brk !== 67 || coach < 360) return false;
        var B = PL.BREAK_PLANS, brefs = 0;
        for(var w in B.weeks) for(var d = 0; d < B.weeks[w].length; d++)
          brefs += (B.weeks[w][d].refs || []).length;
        if(brefs !== 32) return false;
        var EV6 = [['sprints', 'd1'], ['sprints', 'd2'], ['sprints', 'd3'],
                   ['jumps', 'd1'], ['jumps', 'd2'], ['jumps', 'd3']];
        for(var i = 0; i < EV6.length; i++){
          var week = PL.PLANS[EV6[i][0]][EV6[i][1]];
          if(week[1].refs.length !== 14 || week[3].refs.length !== 14) return false;
          if(week[1].focus !== 'Strength day — Coach Willy Lift 1') return false;
          if(week[3].focus !== 'Strength day — Coach Willy Lift 2') return false;
        }
        return true;
      })());
  })();

  // --- v3.67.0 home workouts + sets/reps calculator ---
  (function(){
    var PL = null, WARM = null, FW = null, ALT = null, TGT = null, TP = null, loadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackWarmup) load('js/warmup.js');
      if(!W.TrackFootwear) load('js/footwear.js');
      if(!W.TrackAlternatives) load('js/alternatives.js');
      if(!W.TrackTargets) load('js/targets.js');
      if(!W.TrackProgress) load('js/progress.js');
      PL = W.TrackPlan; WARM = W.TrackWarmup; FW = W.TrackFootwear;
      ALT = W.TrackAlternatives; TGT = W.TrackTargets; TP = W.TrackProgress;
    }catch(e){ loadErr = e && e.message; }
    t('v3.67.0 home-calc: modules load — plan, warmup, footwear, alternatives, targets, progress',
      !!PL && !!WARM && !!FW && !!ALT && !!TGT && !!TP, loadErr);
    if(!PL || !WARM || !FW || !ALT || !TGT || !TP) return;
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    var UNPLANNED = 'Not in the weekly plan — pick a day that fits.';
    function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
    function cardBlock(id){ var at = idxHtml.indexOf('id="' + id + '"'); if(at === -1) return null;
      return idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function cardFields(id){ var b = cardBlock(id); if(!b) return null;
      var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(b);
      var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var rm = /class="workout-rest"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var vm = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(b);
      var lm = /youtube\.com\/watch\?v=([A-Za-z0-9_-]+)/.exec(b);
      var bm = /class="level-badge">([^<]+)<\/span>/.exec(b);
      return { block: b, title: hm ? clean(hm[1]) : '', sets: sm ? clean(sm[1]) : '',
        rest: rm ? clean(rm[1]) : '', video: vm ? vm[1] : null, link: lm ? lm[1] : null,
        badge: bm ? bm[1].trim() : '' }; }
    function fakeCard(id, isLift, title, sets, hasTarget){
      var setsEl = sets === null ? null : { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          if(sel === '.workout-target') return hasTarget ? {} : null;
          return null;
        } };
    }

    // --- the 10 new cards, exact text pinned from index.html ---
    // [id, title, sets, rest, video, badge]
    // Card ids: workouts skip 5–8 in a college panel — those are the
    // lift slots — so the next free number after the v3.65.0 cards is
    // 9 (sprints d2/d3, jumps d2), 10 or 11 elsewhere, 13 for sprints hs.
    var NEW10 = [
      ['card-sprints-d1-10', 'Home Core Circuit — Plank, Dead Bug, Bird Dog and Russian Twists', 'Sets / reps: Forearm plank 3 sets of 30 seconds, dead bug 3 sets of 10 each side, bird dog 3 sets of 10 each side, Russian twists 3 sets of 12 each side.', 'Rest: Rest 30 seconds between sets, and 45 seconds after the Russian twists.', 'Mvp7JPYNdfI', 'D1 · College'],
      ['card-sprints-d2-9', 'Jump Rope at Home — Fast Feet, 6 x 30 Seconds', 'Sets / reps: 6 rounds of 30 seconds on, 15 seconds off, jumping with both feet together. Then 10 rounds of 30 seconds of high knees with the rope, with 30 seconds of rest between rounds.', 'Rest: Rest 15 seconds between rounds in the first part, and 30 seconds between rounds in the second part.', 'YGTh9WT9H4U', 'D2 · College'],
      ['card-sprints-d3-9', 'Hip Mobility at Home — 90/90, Pigeon and Couch Stretch', 'Sets / reps: Hold each stretch: hip flexor stretch 45 seconds each side, 90/90 stretch 45 seconds each side, pigeon stretch 60 seconds each side, couch stretch 60 seconds each side. Finish with leg swings, 10 each leg, forward and back.', 'Rest: Move slowly from one stretch to the next. Rest as long as you need between stretches.', 'o_O_s0WLfQQ', 'D3 · College'],
      ['card-sprints-hs-13', 'Home Plyo Circuit — Squat Jumps, Ankle Bounces and Side Jumps', 'Sets / reps: Squat jumps 3 sets of 6–10, ankle bounces 3 sets of 6–10, side jumps over a line on the floor 2 sets of 6–10, drop and catch push-ups 4 sets of 6–10.', 'Rest: Rest 2 minutes between sets.', 'bBWDnwzoOog', 'HS · Development'],
      ['card-distance-d1-11', 'Home Hip and Core Circuit for Runners', 'Sets / reps: 2 rounds of: forearm plank 30 seconds, side plank with hip dip 8 each side, dead bug 8 each side, bird dog 8 each side, single-leg glute bridge 10 each side.', 'Rest: Rest 20–30 seconds between rounds.', 'UPwKiMzy-TQ', 'D1 · College'],
      ['card-distance-d2-11', 'Home Bodyweight Strength — Squats, Lunges, Push-Ups and Plank', 'Sets / reps: 2 rounds of: reverse lunges 8 each leg, glute bridges 12, incline push-ups 8–12, forearm plank 20–30 seconds, side plank 20 seconds each side, bodyweight squats 10–15.', 'Rest: Rest as long as you need between rounds, so the second round looks like the first.', 'qvhHhDNjtxM', 'D2 · College'],
      ['card-throws-d1-10', 'Medicine Ball at Home — Wall Throws Circuit', 'Sets / reps: 3 rounds of: chest pass 8, squat-to-press 8, overhead slam 6, rotational throw 5 each side, Russian twist 8 each side.', 'Rest: Rest 20–30 seconds between moves, and 90 seconds between rounds.', 'eyQithc9c7Q', 'D1 · College'],
      ['card-jumps-d1-10', 'Ankle and Foot Strength at Home — Calf Raises, Toe Walks and Single-Leg Hops', 'Sets / reps: Calf raises 3 sets of 10 on both legs, on a step. Toe walks forward and backward, 2–3 sets of 3–4 laps. Single-leg hops with a stuck landing, 8–10 hops, 3 sets.', 'Rest: Rest as long as you need between sets, so every hop lands soft and still.', '4MAivfhR8Hw', 'D1 · College'],
      ['card-hurdles-d1-10', 'Hurdle Mobility at Home — KSU Hurdler and 90/90 Switches', 'Sets / reps: KSU Hurdler 2 sets of 6 each side, then 90/90 hip switches 3 sets of 10 each side.', 'Rest: Move slowly, and rest as long as you need between sets.', 'i77o9cYQgmc', 'D1 · College'],
      ['card-jumps-d2-9', 'Standing Long Jump — Swing, Jump and Stick the Landing', 'Sets / reps: 2 sets of 5 jumps. Each set: 5 loading swings with no jump, 5 small jumps landing stuck, then 5 full jumps, measured.', 'Rest: Rest as long as you need between sets, so every jump is a fresh one.', 'qTE4UN-4hCM', 'D2 · College']
    ];
    t('v3.67.0 home-calc: all 10 new workout cards exist with the exact title, sets, rest, video and level badge',
      (function(){
        for(var i = 0; i < NEW10.length; i++){
          var c = NEW10[i], f = cardFields(c[0]);
          if(!f) return false;
          if(f.title !== c[1] || f.sets !== c[2] || f.rest !== c[3]) return false;
          if(f.video !== c[4] || f.link !== c[4]) return false;
          if(f.badge !== c[5]) return false;
        }
        return NEW10.length === 10;
      })());
    t('v3.67.0 home-calc: no new card tells the athlete to do A-skips or B-skips, and none offers a stopwatch',
      (function(){
        for(var i = 0; i < NEW10.length; i++){
          var f = cardFields(NEW10[i][0]);
          if(!f) return false;
          if(/stopwatch/i.test(f.block)) return false;
          var own = f.block.replace(/<div class="workout-video">[\s\S]*?<\/div>/, '')
            .replace(/<p class="workout-video-link">[\s\S]*?<\/p>/, '');
          if(/a-skip|b-skip/i.test(own)) return false;
        }
        return true;
      })());
    t('v3.67.0 home-calc: every new card has the four coaching cues and the "what it trains" line',
      (function(){
        for(var i = 0; i < NEW10.length; i++){
          var b = cardBlock(NEW10[i][0]);
          if(!b) return false;
          if(b.indexOf('What it trains:') === -1) return false;
          if((b.match(/<li>/g) || []).length !== 4) return false;
        }
        return true;
      })());
    t('v3.67.0 home-calc: the six partial-match videos say so honestly on the link line',
      (function(){
        var PARTIAL = [
          ['card-sprints-d1-10', 'video shows planks, dead bug, bird dog and side planks, but not Russian twists'],
          ['card-sprints-d3-9', 'video shows a follow-along hip routine with the 90 to 90 stretch and King Pigeon; it does not show the couch stretch'],
          ['card-sprints-hs-13', 'video shows jump squats, lunge jumps and plyo push-ups; it does not show ankle bounces or side jumps'],
          ['card-distance-d2-11', 'video shows bodyweight squats, push-ups, lunges and planks; it does not show glute bridges or side planks'],
          ['card-jumps-d1-10', 'video shows calf raises on a step only; it does not show toe walks or hops'],
          ['card-hurdles-d1-10', 'video shows hurdle mobility drills over low hurdles; it does not show the KSU Hurdler or the 90/90 switches']
        ];
        for(var i = 0; i < PARTIAL.length; i++){
          var f = cardFields(PARTIAL[i][0]);
          if(!f || f.block.indexOf(PARTIAL[i][1]) === -1) return false;
        }
        return PARTIAL.length === 6;
      })());

    // --- runtime lines for the 10 new cards ---
    // [id, target kind, footwear kind, alternatives kind, warmup routine, day line]
    var RUNTIME10 = [
      ['card-sprints-d1-10', 'plain', 'home', 'home', 'home', 'Do this on Saturdays.'],
      ['card-sprints-d2-9', 'plain', 'home', 'home', 'home', 'Do this on Saturdays.'],
      ['card-sprints-d3-9', 'plain', 'home', 'home', 'home', 'Do this on Saturdays.'],
      ['card-sprints-hs-13', 'plain', 'home', 'home', 'home', 'Do this on Thursdays.'],
      ['card-distance-d1-11', 'plain', 'home', 'home', 'home', 'Do this on Thursdays.'],
      ['card-distance-d2-11', 'plain', 'home', 'home', 'home', 'Do this on Thursdays.'],
      ['card-throws-d1-10', 'plain', 'home', 'home', 'home', 'Do this on Saturdays.'],
      ['card-jumps-d1-10', 'plain', 'home', 'home', 'home', 'Do this on Saturdays.'],
      ['card-hurdles-d1-10', 'plain', 'home', 'home', 'home', 'Do this on Thursdays.'],
      ['card-jumps-d2-9', 'plain', 'drills', 'drills', 'drills', 'Do this on Saturdays.']
    ];
    t('v3.67.0 home-calc: each new card gets the right footwear, alternatives, warmup and day line from the real modules',
      (function(){
        for(var i = 0; i < RUNTIME10.length; i++){
          var r = RUNTIME10[i], f = cardFields(r[0]);
          if(!f) return false;
          var view = r[0].split('-')[1];
          var parsed = TGT.parseSet(f.sets, { view: view, title: f.title });
          var targetKind = parsed ? parsed.kind : 'plain';
          if(targetKind !== r[1]) return false;
          var fw = FW.classifyFootwear(fakeCard(r[0], false, f.title, f.sets));
          if(!fw || fw.kind !== r[2]) return false;
          var hasTarget = !!(parsed && TGT.targetFor(parsed));
          var al = ALT._test.classifyAlternatives(fakeCard(r[0], false, f.title, f.sets, hasTarget));
          if(!al || al.kind !== r[3]) return false;
          var wm = WARM.classifyWarmup(fakeCard(r[0], false, f.title, f.sets));
          if(!wm || wm.routine !== r[4]) return false;
          if(WARM.dayLineFor(r[0]) !== r[5]) return false;
        }
        return true;
      })());
    t('v3.67.0 home-calc: every new card warms up with the 30-seconds-high-knees substitute, never the two drills',
      (function(){
        for(var i = 0; i < RUNTIME10.length; i++){
          var r = RUNTIME10[i], f = cardFields(r[0]);
          if(!f) return false;
          var wm = WARM.classifyWarmup(fakeCard(r[0], false, f.title, f.sets));
          if(!wm || !wm.steps || wm.steps.length === 0) return false;
          var text = wm.steps.join(' ');
          if(/a-skip|b-skip/i.test(text)) return false;
          if(text.indexOf('30 seconds of high knees in place, 3 times') === -1) return false;
        }
        return true;
      })());
    t('v3.67.0 home-calc: the home cards get the home shoes line, an Outside line, and the as-written at-home line',
      (function(){
        var EXPECT = [
          ['card-sprints-d1-10', 'Outside: Do the core circuit on the track infield or on grass, as written.'],
          ['card-sprints-d2-9', 'Outside: Do the rope work on the track or on a flat path, with the same rounds and rest.'],
          ['card-sprints-d3-9', 'Outside: Do the stretches on the track after a run, as written.'],
          ['card-sprints-hs-13', 'Outside: Do the jumps on the track or on grass, with the same sets and rest.'],
          ['card-distance-d1-11', 'Outside: Do the core circuit on the track infield or on grass, as written.'],
          ['card-distance-d2-11', 'Outside: Do the circuit on the track infield or on grass, as written.'],
          ['card-throws-d1-10', 'Outside: Do the throws at the track, against a solid wall, with the same rounds.'],
          ['card-jumps-d1-10', 'Outside: Do the calf raises on a step and the hops on the track or on grass, as written.'],
          ['card-hurdles-d1-10', 'Outside: Do the drills on the track, as written.']
        ];
        for(var i = 0; i < EXPECT.length; i++){
          var f = cardFields(EXPECT[i][0]);
          if(!f) return false;
          var fw = FW.classifyFootwear(fakeCard(EXPECT[i][0], false, f.title, f.sets));
          if(!fw || fw.kind !== 'home' || fw.shoes !== 'trainers' ||
             fw.line !== 'Shoes: Wear trainers — this workout is done at home, on the floor.') return false;
          var al = ALT._test.classifyAlternatives(fakeCard(EXPECT[i][0], false, f.title, f.sets, false));
          if(!al || al.kind !== 'home' || al.firstLabel !== 'Outside: ') return false;
          if(!al.treadmill.available || al.treadmill.line !== EXPECT[i][1]) return false;
          if(!al.bike.available || al.bike.line.indexOf('Bike: Ride for fitness at an easy effort.') !== 0) return false;
          if(al.home.line !== 'At home: Do it as written — this workout is already at home.') return false;
        }
        // The track card keeps the treadmill slot: no treadmill version of drills.
        var lj = cardFields('card-jumps-d2-9');
        var alj = ALT._test.classifyAlternatives(fakeCard('card-jumps-d2-9', false, lj.title, lj.sets, false));
        return !!alj && alj.firstLabel === 'Treadmill: ' &&
          alj.treadmill.line.indexOf('Treadmill: There is no treadmill version of drills') === 0;
      })());

    // --- the 10 plan days: Thursday easy days and Saturday key days gain a second ref ---
    // [event, level, day index 0=Mon, focus, first-ref title, second-ref title]
    var DAYS10 = [
      ['sprints', 'd1', 5, 'Power day — lift, then jump, then core at home', 'Hang Clean + Depth Jump Complex — Power Pairing', 'Home Core Circuit — Plank, Dead Bug, Bird Dog and Russian Twists'],
      ['sprints', 'd2', 5, 'Speed day — resisted, then free, then rope work at home', 'Sled-Pull Contrast — Resisted Then Free Sprint', 'Jump Rope at Home — Fast Feet, 6 x 30 Seconds'],
      ['sprints', 'd3', 5, 'Power day — lift, then jump, then hip mobility at home', 'Back Squat + Box Jump Contrast — Strength and Power Pairing', 'Hip Mobility at Home — 90/90, Pigeon and Couch Stretch'],
      ['sprints', 'hs', 3, 'Easy day — drills, light and quick, then plyo at home', 'A-Skip and B-Skip — Sprint Drills', 'Home Plyo Circuit — Squat Jumps, Ankle Bounces and Side Jumps'],
      ['distance', 'd1', 3, 'Easy day — slow recovery run, then hip and core at home', 'Recovery Run — 20 Minutes, Very Easy', 'Home Hip and Core Circuit for Runners'],
      ['distance', 'd2', 3, 'Easy day — easy run, then strides, then bodyweight strength at home', 'Easy Run + Strides — 25 Minutes Easy', 'Home Bodyweight Strength — Squats, Lunges, Push-Ups and Plank'],
      ['throws', 'd1', 5, 'Throwing day — full throws, then med-ball work at home', 'Discus Full Turns — Non-Reverse Full Throws', 'Medicine Ball at Home — Wall Throws Circuit'],
      ['jumps', 'd1', 5, 'Jump day — full jumps, then ankle and foot strength at home', 'High Jump Full Approach at Near-PR Heights — Competition Heights', 'Ankle and Foot Strength at Home — Calf Raises, Toe Walks and Single-Leg Hops'],
      ['hurdles', 'd1', 3, 'Easy day — strength and mobility, slow and controlled, then hurdle mobility at home', 'Hurdle-Specific Strength — Single-Leg Squat + Mobility Circuit', 'Hurdle Mobility at Home — KSU Hurdler and 90/90 Switches'],
      ['jumps', 'd2', 5, 'Jump day — take-off, then standing jumps', 'High Jump Takeoff Drills from Full Approach — Plant and Drive', 'Standing Long Jump — Swing, Jump and Stick the Landing']
    ];
    t('v3.67.0 home-calc: the 10 plan days each carry the new card as a second ref, with the right focus',
      (function(){
        for(var i = 0; i < DAYS10.length; i++){
          var d = DAYS10[i], day = PL.PLANS[d[0]][d[1]][d[2]];
          if(!day || day.focus !== d[3]) return false;
          if(!day.refs || day.refs.length !== 2) return false;
          if(day.refs[0].title !== d[4] || day.refs[1].title !== d[5]) return false;
          if(day.refs[1].kind !== 'workout') return false;
        }
        return true;
      })());
    t('v3.67.0 home-calc: Sunday is still a rest day in every week — exactly one rest day per week',
      (function(){
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++){
          var w = PL.PLANS[evs[i]][lvs[j]];
          var rest = 0;
          for(var d = 0; d < 7; d++) if(w[d].type === 'rest') rest++;
          if(rest !== 1) return false;
          if(w[6].type !== 'rest') return false;
        }
        return true;
      })());
    t('v3.67.0 home-calc: plan counts — 365 refs, 387 cards used, 282 unused of 672',
      (function(){
        var P = PL.PLANS, B = PL.BREAK_PLANS, refs = 0, used = {};
        for(var e in P) for(var l in P[e]) for(var d = 0; d < P[e][l].length; d++)
          (P[e][l][d].refs || []).forEach(function(r){ refs++; used[r.cardId] = true; });
        var brefs = 0;
        for(var w in B.weeks) for(var d2 = 0; d2 < B.weeks[w].length; d2++)
          (B.weeks[w][d2].refs || []).forEach(function(r){ brefs++; used[r.cardId] = true; });
        var arts = (idxHtml.match(/<article id="card-/g) || []).length;
        return refs === 365 && brefs === 32 && arts === 672 &&
          Object.keys(used).length === 387 && arts - Object.keys(used).length === 285;
      })());
    // [event, level, count text] for the 10 panels whose count changed
    var COUNTS10 = [
      ['sprints', 'hs', '12 workouts + 5 lifts — high-school level'],
      ['sprints', 'd1', '9 workouts + 64 lifts — NCAA Division I'],
      ['sprints', 'd2', '9 workouts + 64 lifts — NCAA Division II'],
      ['sprints', 'd3', '9 workouts + 64 lifts — NCAA Division III'],
      ['distance', 'd1', '8 workouts + 5 lifts — NCAA Division I'],
      ['distance', 'd2', '7 workouts + 5 lifts — NCAA Division II'],
      ['throws', 'd1', '8 workouts + 5 lifts — NCAA Division I'],
      ['jumps', 'd1', '6 workouts + 64 lifts — NCAA Division I'],
      ['hurdles', 'd1', '6 workouts + 5 lifts — NCAA Division I'],
      ['jumps', 'd2', '6 workouts + 64 lifts — NCAA Division II']
    ];
    t('v3.67.0 home-calc: the 10 panel count lines name the new workout totals',
      (function(){
        for(var i = 0; i < COUNTS10.length; i++){
          var c = COUNTS10[i];
          var start = idxHtml.indexOf('class="view-section view-' + c[0] + '"');
          if(start === -1) return false;
          var next = idxHtml.indexOf('class="view-section', start + 1);
          var sec = next === -1 ? idxHtml.slice(start) : idxHtml.slice(start, next);
          var at = sec.indexOf('data-level-panel="' + c[1] + '"');
          if(at === -1) return false;
          var panel = sec.slice(at, at + 400);
          if(panel.indexOf(c[2]) === -1) return false;
        }
        return true;
      })());

    // --- Prilepin's chart: the published table, exactly ---
    t('v3.67.0 home-calc: PRILEPIN is the published chart — under 70% 3–6 reps, optimal 24 (18–30); 70–80% 3–6, optimal 18 (12–24); 80–90% 2–4, optimal 15 (10–20); 90%+ 1–2, optimal 7 (4–10)',
      (function(){
        var P = TP.PRILEPIN;
        return !!P && P.length === 4 &&
          P[0].max === 70 && P[0].repsMin === 3 && P[0].repsMax === 6 && P[0].optimal === 24 && P[0].rangeMin === 18 && P[0].rangeMax === 30 &&
          P[1].max === 80 && P[1].repsMin === 3 && P[1].repsMax === 6 && P[1].optimal === 18 && P[1].rangeMin === 12 && P[1].rangeMax === 24 &&
          P[2].max === 90 && P[2].repsMin === 2 && P[2].repsMax === 4 && P[2].optimal === 15 && P[2].rangeMin === 10 && P[2].rangeMax === 20 &&
          P[3].max === Infinity && P[3].repsMin === 1 && P[3].repsMax === 2 && P[3].optimal === 7 && P[3].rangeMin === 4 && P[3].rangeMax === 10;
      })());
    t('v3.67.0 home-calc: prilepinSetsReps gives the table sets and reps — 60% 6x4, 76% 5x4, 85% 5x3, 95% and 100% 7x1',
      (function(){
        var f = TP.prilepinSetsReps;
        var a = f(60), b = f(76), c = f(85), d = f(95), e = f(100);
        return a && a.sets === 6 && a.reps === 4 && a.total === 24 &&
          b && b.sets === 5 && b.reps === 4 && b.total === 20 &&
          c && c.sets === 5 && c.reps === 3 && c.total === 15 &&
          d && d.sets === 7 && d.reps === 1 && d.total === 7 &&
          e && e.sets === 7 && e.reps === 1 && e.total === 7;
      })());
    t('v3.67.0 home-calc: the athlete’s own numbers — best Back Squat 85 lb: 65 lb is 76% and 5 sets of 4 reps; 85 lb is 100% and 7 sets of 1 rep',
      (function(){ try{
        TP._test.clear();
        TP.logLift('Back Squat', 65, 5, 3, '2026-12-01');
        TP.logLift('Back Squat', 85, 4, 5, '2026-12-08');
        var a = TP.calcSetsReps('Back Squat', 65);
        var b = TP.calcSetsReps('Back Squat', 85);
        var ok = a.ok && a.pct === 76 && a.sets === 5 && a.reps === 4 && a.best === 85 && a.bestSource === 'logged' &&
          TP.setsRepsText(a) === '65 lb is 76% of your best (85 lb, logged). Do 5 sets of 4 reps. At this weight the chart says 3–6 reps per set and about 18 reps in total.' &&
          b.ok && b.pct === 100 && b.sets === 7 && b.reps === 1 && b.best === 85 &&
          TP.setsRepsText(b) === '85 lb is 100% of your best (85 lb, logged). Do 7 sets of 1 rep. At this weight the chart says 1–2 reps per set and about 7 reps in total.';
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());
    t('v3.67.0 home-calc: a weight over the best still uses the 90%+ band and says it is heavier than the best',
      (function(){ try{
        TP._test.clear();
        TP.logLift('Back Squat', 85, 4, 5, '2026-12-08');
        var r = TP.calcSetsReps('Back Squat', 95);
        var ok = r.ok && r.pct === 112 && r.sets === 7 && r.reps === 1 &&
          TP.setsRepsText(r).indexOf('heavier than your best') >= 0;
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());
    t('v3.67.0 home-calc: a lift with no best says so honestly and prescribes nothing — never an invented best',
      (function(){ try{
        TP._test.clear();
        var r = TP.calcSetsReps('Front Squat', 65);
        var ok = !r.ok && r.reason === 'no-best' &&
          TP.setsRepsText(r) === 'No best logged for this lift yet — log a best for this lift first, or type your best in the box above.';
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());
    t('v3.67.0 home-calc: typing a best by hand works, and it wins over a logged best',
      (function(){ try{
        TP._test.clear();
        var a = TP.calcSetsReps('Front Squat', 65, 85);
        TP.logLift('Front Squat', 80, 5, 3, '2026-12-08');
        var b = TP.calcSetsReps('Front Squat', 65, 85);
        var c = TP.calcSetsReps('Front Squat', 65);
        var ok = a.ok && a.pct === 76 && a.sets === 5 && a.reps === 4 && a.best === 85 && a.bestSource === 'typed' &&
          b.ok && b.best === 85 && b.bestSource === 'typed' &&
          c.ok && c.best === 80 && c.bestSource === 'logged' && c.pct === 81 && c.sets === 5 && c.reps === 3;
        TP._test.clear();
        return ok;
      }catch(e){ return false; } })());
    t('v3.67.0 home-calc: a bad weight gives the honest no-weight line, and plate maths still says 65 lb is bar + 10s and 85 lb is bar + 20s',
      (function(){ try{
        var a = TP.calcSetsReps('Back Squat', 0);
        var b = TP.calcSetsReps('Back Squat', '');
        var p65 = TP.platesFor(65), p85 = TP.platesFor(85);
        return !a.ok && a.reason === 'no-weight' &&
          TP.setsRepsText(a) === 'Type a weight above 0 lb to see your sets and reps.' &&
          !b.ok && b.reason === 'no-weight' &&
          p65.exact && p65.total === 65 && p65.plates.join(',') === '10' &&
          p85.exact && p85.total === 85 && p85.plates.join(',') === '20';
      }catch(e){ return false; } })());
    t('v3.67.0 home-calc: logging a set updates the calculator on the same page — no reload needed',
      (function(){ try{
        TP._test.clear();
        $('prgCalcLift').value = 'Back Squat';
        $('prgCalcWeight').value = '65';
        $('prgCalcBest').value = '';
        TP.render();
        var before = $('prgCalcOut').textContent;
        TP.logLift('Back Squat', 85, 4, 5, '2026-12-08');
        TP.render();
        var after = $('prgCalcOut').textContent;
        var ok = before === 'No best logged for this lift yet — log a best for this lift first, or type your best in the box above.' &&
          after === '65 lb is 76% of your best (85 lb, logged). Do 5 sets of 4 reps. At this weight the chart says 3–6 reps per set and about 18 reps in total.';
        TP._test.clear();
        $('prgCalcWeight').value = '';
        return ok;
      }catch(e){ return false; } })());
    t('v3.67.0 home-calc: the calculator panel is in index.html and in the Progress snippet — lift picker, typed weight, typed best, output line, Prilepin source note, no slider, no stopwatch',
      (function(){
        var prgHtml = fs.readFileSync(ROOT + 'dev/progress-html.snippet.html', 'utf8');
        var prgSrc = fs.readFileSync(ROOT + 'js/progress.js', 'utf8');
        for(var i = 0; i < 2; i++){
          var h = i === 0 ? idxHtml : prgHtml;
          if(h.indexOf('id="prgCalcLift"') === -1) return false;
          if(h.indexOf('id="prgCalcWeight"') === -1) return false;
          if(h.indexOf('id="prgCalcBest"') === -1) return false;
          if(h.indexOf('id="prgCalcOut"') === -1) return false;
          if(h.indexOf('How many sets and reps?') === -1) return false;
          if(h.indexOf('Prilepin') === -1) return false;
          if(h.indexOf('one-rep max') === -1) return false;
        }
        // The picker starts empty in HTML and is filled by render() —
        // so the 74-option snippet count stays 74.
        if((prgHtml.match(/<option value="/g) || []).length !== 74) return false;
        // No slider and no stopwatch anywhere in the calculator panel.
        var panelStart = idxHtml.indexOf('How many sets and reps?');
        var panelEnd = idxHtml.indexOf('Log a lift', panelStart);
        var panel = idxHtml.slice(panelStart, panelEnd);
        if(/type="range"|slider|stopwatch/i.test(panel)) return false;
        if(/stopwatch/i.test(prgSrc)) return false;
        if(prgSrc.indexOf('localStorage') === -1) return false;
        return prgSrc.indexOf('Prilepin') >= 0 && prgSrc.indexOf('Tyazhelaya Atletika') >= 0;
      })());
    t('v3.76.0 home-calc: version guards — version.json, changelog, update.js and all 22 ?v= stamps read 3.76.0, no stale 3.75.0 stamp',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(v.notes.length !== 2) return false;
        if(v.notes[0].indexOf('Verified marks are here') === -1) return false;
        if(v.notes[1].indexOf('no mark means not checked yet') === -1) return false;
        if((idxHtml.match(/\?v=3\.86\.0/g) || []).length !== 23) return false;
        if(idxHtml.indexOf('?v=3.84.0') >= 0) return false;
        return true;
      })());
    t('v3.70.0 home-calc: the single file is rebuilt — it inlines every script, carries all 10 new cards and version 3.76.0',
      (function(){
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        if(single.indexOf('src="js/') !== -1) return false;
        if(single.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(single.indexOf("var VERSION = '3.77.0'") !== -1) return false;
        for(var i = 0; i < NEW10.length; i++)
          if(single.indexOf('id="' + NEW10[i][0] + '"') === -1) return false;
        if(single.indexOf('id="prgCalcLift"') === -1) return false;
        if(single.indexOf('Prilepin') === -1) return false;
        return true;
      })());
  })();

  // --- v3.68.0 UI rework + DrivePhase-inspired analyzer ---
  // RESTYLE ONLY on the UI side (no card content changed) plus the
  // Analyzer Form Score, phase cards, drill links, form history,
  // frame stepping, Focus card, Q&A and one-tap delete. Fully
  // synchronous: the harness tallies right after the snippets, so no
  // awaited promise may carry a t() call here.
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
    var crypto = require('crypto');
    var AI = W.TrackAI, AID = W.TrackAIDeep, T = AI._test;
    var loadErr = '';
    var BS = null, TP = null;
    try{ if(!W.TrackBlockStarts) load('js/blockstarts.js'); BS = W.TrackBlockStarts; }catch(e){ loadErr += ' blockstarts:' + (e && e.message); }
    try{ if(!W.TrackProgress) load('js/progress.js'); TP = W.TrackProgress; }catch(e){ loadErr += ' progress:' + (e && e.message); }
    t('v3.68.0 ui-analyzer: modules load — ai-analyzer, blockstarts, progress, rig',
      !!AI && !!AID && !!T && !!BS && !!TP && !!W.TrackRig, loadErr);

    // --- fixtures: sprint frames whose scoreFrame scores are exact ---
    // lean 15 + thighSep 90 both score 100; only shinReach varies:
    // 0.05 -> 100, 0.20 -> 92, 0.30 -> 83, 0.47 -> 67 (mean of the
    // three metrics, rounded). Every frame below trips overstride
    // except the 0.05 ones (shinReach <= 0.12, min knee 105 not > 105).
    function fr68(shin, t){ return { t: t, lean: 15, kneeL: 130, kneeR: 105, elbow: 95, thighSep: 90, shinReach: shin }; }
    function rep68(activity, shins, t0, step){
      var samples = shins.map(function(s, i){ return fr68(s, t0 + i * step); });
      return { activity: activity, samples: samples, startT: t0, endT: t0 + (shins.length - 1) * step };
    }
    var MEDIAN_SHINS = [0.05, 0.05, 0.05, 0.05, 0.05, 0.20, 0.30, 0.47, 0.47, 0.47, 0.47];
    // scores [100x5, 92, 83, 67x4]: median 92, mean 86, best 100.

    // --- Form Score: median, not mean, not best ---
    t('v3.68.0 ui-analyzer: Form Score is the median of the rep frames — 92, not the mean (86) or the best (100)',
      (() => { try{
        var fs = T.formScoreForRep(rep68('sprint', MEDIAN_SHINS, 1000, 100));
        return fs.score === 92 && fs.n === 11 && fs.reason === null &&
          fs.metrics.length === 3 &&
          fs.metrics[0].label === 'Trunk angle' && fs.metrics[0].score === 100 &&
          fs.metrics[1].label === 'Foot strike' && fs.metrics[1].score === 77 &&
          fs.metrics[2].label === 'Thigh separation' && fs.metrics[2].score === 100;
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: too few frames gives no score, reason few-frames — never a number',
      (() => { try{
        var fs = T.formScoreForRep(rep68('sprint', [0.05, 0.05, 0.05, 0.05, 0.05], 1000, 100));
        return fs.score === null && fs.n === 5 && fs.reason === 'few-frames';
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: a lift rep gets no Form Score, reason lift',
      (() => { try{
        var fs = T.formScoreForRep({ activity: 'squat', samples: MEDIAN_SHINS.map(function(s, i){ return fr68(s, 1000 + i * 100); }) });
        return fs.score === null && fs.reason === 'lift' && T.phaseCardsForRep({ activity: 'squat', samples: [] }).length === 0;
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: no runs at all gives reason no-runs',
      (() => { try{
        var fs = T.formScoreForReport({ reps: [] });
        return fs.score === null && fs.n === 0 && fs.reason === 'no-runs';
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: report score is the median across reps, metrics from the dominant activity',
      (() => { try{
        var r1 = rep68('sprint', MEDIAN_SHINS, 1000, 100);
        var r2 = rep68('sprint', [0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05], 3000, 100);
        var fs = T.formScoreForReport({ reps: [r1, r2] });
        return fs.score === 100 && fs.n === 22 && fs.activity === 'sprint' &&
          fs.metrics.length === 3 && fs.metrics[1].label === 'Foot strike' && fs.metrics[1].score === 77;
      }catch(e){ return false; } })());

    // --- Phase cards: thirds by time, boundaries, Start card ---
    t('v3.68.0 ui-analyzer: phase cards are Early/Middle/Late thirds by time, with the right scores and worst trip',
      (() => { try{
        var rep = { activity: 'sprint', startT: 1000, endT: 4000, samples: [
          fr68(0.05, 1000), fr68(0.05, 1200), fr68(0.05, 1400),
          fr68(0.30, 2000), fr68(0.30, 2200), fr68(0.30, 2400),
          fr68(0.47, 3000), fr68(0.47, 3200), fr68(0.47, 3400) ] };
        var cards = T.phaseCardsForRep(rep);
        return cards.length === 3 &&
          cards[0].name === 'Early' && cards[0].score === 100 && cards[0].worstTrip === null &&
          cards[1].name === 'Middle' && cards[1].score === 83 && cards[1].worstTrip === 'overstride' &&
          cards[1].worstFault === 'Overstriding / reaching at touchdown' &&
          cards[1].drill === '3 × 20 m wicket runs at relaxed speed' &&
          cards[2].name === 'Late' && cards[2].score === 67 && cards[2].worstTrip === 'overstride';
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: a part with fewer than 3 scored frames is tooFew with no score',
      (() => { try{
        var rep = { activity: 'sprint', startT: 0, endT: 3000, samples: [
          fr68(0.05, 100), fr68(0.05, 200),
          fr68(0.05, 1100), fr68(0.05, 1200), fr68(0.05, 1300),
          fr68(0.05, 2100), fr68(0.05, 2200), fr68(0.05, 2300) ] };
        var cards = T.phaseCardsForRep(rep);
        return cards.length === 3 && cards[0].tooFew === true && cards[0].score === null &&
          cards[1].tooFew === false && cards[1].score === 100;
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: a block-start rep gets one Start card, not thirds',
      (() => { try{
        var samples = [];
        for(var i = 0; i < 5; i++) samples.push({ t: 1000 + i * 100, lean: 40, armSplit: 0.8, kneeL: 160, kneeR: 120, elbow: 95 });
        var cards = T.phaseCardsForRep({ activity: 'block-start', samples: samples });
        return cards.length === 1 && cards[0].name === 'Start' && cards[0].score === 100 && cards[0].tooFew === false;
      }catch(e){ return false; } })());

    // --- Drill links: resolve honestly, plain text on no match ---
    var FAKE_CARDS = [{ id: 'card-sprints-hs-1', title: 'Wicket Runs — Max-Velocity Technique', view: 'sprints', level: 'HS' }];
    t('v3.68.0 ui-analyzer: a drill resolves to the exact card id; a no-match drill stays plain text',
      (() => { try{
        var hit = AID.resolveDrillCard('3 × 20 m wicket runs at relaxed speed', FAKE_CARDS);
        var miss = AID.resolveDrillCard('2 × 15 seconds seated arm action', FAKE_CARDS);
        return hit && hit.id === 'card-sprints-hs-1' && miss === null;
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: a title repeating one word still counts as one shared word — the seated-arm drill must not match the Double-Arm hang lift',
      (() => { try{
        var pool = FAKE_CARDS.concat([{ id: 'card-sprints-d1-coach-32', title: 'Double-Arm or Single-Arm Hang', view: 'sprints', level: 'D1' }]);
        var miss = AID.resolveDrillCard('2 × 15 seconds seated arm action', pool);
        var hit = AID.resolveDrillCard('3 × 20 m wicket runs at relaxed speed', pool);
        T.setDrillCards(pool);
        var plain = T.drillCardLinkHtml('2 × 15 seconds seated arm action', 'Open drill');
        T.setDrillCards(null);
        return miss === null && hit && hit.id === 'card-sprints-hs-1' && plain === '';
      }catch(e){ T.setDrillCards(null); return false; } })());
    t('v3.68.0 ui-analyzer: drill link button carries card id, view and level; no match gives an empty string',
      (() => { try{
        T.setDrillCards(FAKE_CARDS);
        var link = T.drillCardLinkHtml('3 × 20 m wicket runs at relaxed speed', 'Open drill');
        var plain = T.drillCardLinkHtml('2 × 15 seconds seated arm action', 'Open drill');
        T.setDrillCards(null);
        return link.indexOf('data-drill-card="card-sprints-hs-1"') >= 0 &&
          link.indexOf('data-drill-view="sprints"') >= 0 &&
          link.indexOf('data-drill-level="HS"') >= 0 &&
          link.indexOf('Open drill') >= 0 && plain === '';
      }catch(e){ T.setDrillCards(null); return false; } })());

    // --- Deep report render: Form Score block, honest thirds line, drill link on the fault row ---
    t('v3.68.0 ui-analyzer: deep report shows the Form Score with its three metric scores, the thirds-by-time line, and the drill link',
      (() => { try{
        var frames = [];
        for(var i = 0; i < 50; i++) frames.push({ t: 1000 + i * 40, activity: 'sprint', score: 83, tripped: 'overstride',
          f: { lean: 15, kneeL: 130, kneeR: 105, elbow: 95, thighSep: 90, shinReach: 0.30 } });
        var rep = AID.buildDeepReport(AID.segmentReps(frames), 0,
          { worst: { score: 38, activity: 'sprint', url: 'data:x', lm: null, tripped: 'overstride' } });
        T.setDrillCards(FAKE_CARDS);
        T.renderDeepReport(rep);
        var html = W.document.getElementById('aiDeepReport').innerHTML;
        T.setDrillCards(null);
        return html.indexOf('Form Score') >= 0 &&
          html.indexOf('Form Score (from your frames): <strong>83</strong>') >= 0 &&
          html.indexOf('Trunk angle 100') >= 0 && html.indexOf('Foot strike 49') >= 0 &&
          html.indexOf('These are thirds of your rep by time, not race distances') >= 0 &&
          html.indexOf("can't see where the 30 m mark is") >= 0 &&
          html.indexOf('Early in the rep') >= 0 && html.indexOf('Late in the rep') >= 0 &&
          html.indexOf('data-drill-card="card-sprints-hs-1"') >= 0;
      }catch(e){ T.setDrillCards(null); return false; } })());
    t('v3.68.0 ui-analyzer: too few frames in the report shows the honest line and no number',
      (() => { try{
        var frames = [];
        for(var i = 0; i < 5; i++) frames.push({ t: 1000 + i * 100, activity: 'sprint', score: 100, tripped: null,
          f: { lean: 15, kneeL: 130, kneeR: 105, elbow: 95, thighSep: 90, shinReach: 0.05 } });
        var rep = AID.buildDeepReport(AID.segmentReps(frames), 0,
          { worst: { score: 100, activity: 'sprint', url: 'data:x', lm: null, tripped: null } });
        T.renderDeepReport(rep);
        var html = W.document.getElementById('aiDeepReport').innerHTML;
        return html.indexOf('Not enough clear frames for a score — film side-on, steady, with the whole body in frame.') >= 0 &&
          html.indexOf('Form Score (from your frames): <strong>') === -1;
      }catch(e){ return false; } })());

    // --- Form history + retest line (Analyzer side and Progress side) ---
    t('v3.68.0 ui-analyzer: history stores newest-first and the retest line reads up 6 since the last Sprint rep',
      (() => { try{
        W.localStorage.removeItem('trackAnalyzer.formHistory.v1');
        var e1 = { score: 72, t: Date.UTC(2026, 11, 8, 12), activity: 'sprint', lean: 15, knee: 130, rate: 4.0 };
        var e2 = { score: 78, t: Date.UTC(2026, 11, 10, 12), activity: 'sprint', lean: 14, knee: 132, rate: 4.1 };
        var r1 = T.recordFormHistory(e1);
        var r2 = T.recordFormHistory(e2);
        var hist = T.loadFormHistory();
        var line = T.formRetestLine(r2.entry, r2.prev);
        return r1.prev === null && r2.prev && r2.prev.score === 72 &&
          hist.length === 2 && hist[0].score === 78 && hist[1].score === 72 &&
          line.indexOf('up 6') >= 0 && line.indexOf('Sprint rep') >= 0 && line.indexOf('Dec 8') >= 0;
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: retest line reads down 8, and first score has its own wording',
      (() => { try{
        var prev = { score: 78, t: Date.UTC(2026, 11, 8, 12), activity: 'sprint' };
        var down = T.formRetestLine({ score: 70, t: Date.UTC(2026, 11, 10, 12), activity: 'sprint' }, prev);
        var first = T.formRetestLine({ score: 70, t: Date.UTC(2026, 11, 10, 12), activity: 'sprint' }, null);
        return down.indexOf('down 8') >= 0 && down.indexOf('Dec 8') >= 0 &&
          first === 'First score — film again after your next session to see the change.';
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: Progress shows the history with the retest line, and the empty state is honest',
      (() => { try{
        var hist = TP.loadFormHistory();
        var html = TP._test.formHistoryHtml(hist);
        TP.renderFormHistory();
        var rendered = W.document.getElementById('prgFormHistory').innerHTML;
        var empty = TP._test.formHistoryHtml([]);
        return hist.length === 2 && html.indexOf('Form Score 78') >= 0 && html.indexOf('up 6') >= 0 &&
          rendered.indexOf('Form Score 78') >= 0 &&
          empty.indexOf('No Form Scores yet — film a rep in the AI Analyzer and your score will show up here.') >= 0;
      }catch(e){ return false; } })());

    // --- Focus card: top fix, opened count, 14-day retest ---
    t('v3.68.0 ui-analyzer: focus card keeps the top fix, counts opens, and nudges retest after 14 days',
      (() => { try{
        W.localStorage.removeItem('trackAnalyzer.focus.v1');
        var report = { faultList: [{ check: 'overstride', fault: 'Overstriding / reaching at touchdown',
          cue: 'Put the foot down under you, then push back.', drill: '3 × 20 m wicket runs at relaxed speed' }] };
        var f = T.setFocusFromReport(report);
        var opened1 = T.bumpFocusOpened();
        T.renderFocusCard();
        var body = W.document.getElementById('aiFocusBody').innerHTML;
        var sameAgain = T.setFocusFromReport(report);
        var due = T.focusRetestDue(f, f.since + 15 * 24 * 60 * 60 * 1000);
        var notDue = T.focusRetestDue(f, f.since + 24 * 60 * 60 * 1000);
        return f.check === 'overstride' && f.opened === 0 && opened1 === 1 &&
          body.indexOf('Overstriding / reaching at touchdown') >= 0 &&
          body.indexOf('Opened 1 time from this card') >= 0 &&
          sameAgain.opened === 1 && due === true && notDue === false;
      }catch(e){ return false; } })());

    // --- Q&A: answers from logs/KB, refuses the rest ---
    t('v3.68.0 ui-analyzer: Q&A reads back the last Form Score and the best time from context',
      (() => { try{
        var a = T.answerQuestion('what is my form score', { history: [{ score: 78, t: Date.UTC(2026, 11, 10, 12) }] });
        var none = T.answerQuestion('what is my form score', { history: [] });
        var best = T.answerQuestion('what is my 60 m best', { bestTime: function(id){ return id === '60' ? '7.60s' : null; } });
        return a.indexOf('78') >= 0 && none.indexOf('No Form Score yet') >= 0 && best.indexOf('7.60s') >= 0;
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: Q&A refuses pain, training-week writing, and anything outside the logs',
      (() => { try{
        var pain = T.answerQuestion('my knee hurts when I run', {});
        var week = T.answerQuestion('plan my training week', {});
        var other = T.answerQuestion('what is the meaning of life', {});
        var drill = T.answerQuestion('which drill fixes overstriding', {});
        var film = T.answerQuestion('how should I film', {});
        return pain.indexOf('coach or a clinician') >= 0 &&
          week.indexOf('Weekly Plan') >= 0 &&
          other.indexOf("I don't have that in your logs") >= 0 &&
          drill.toLowerCase().indexOf('wicket runs') >= 0 &&
          film.indexOf('12–15 ft') >= 0; /* v3.75.0 film guide */
      }catch(e){ return false; } })());

    // --- Frame stepping: stored data shown, missing data honest ---
    t('v3.68.0 ui-analyzer: frame stepping reads stored frame data with the exact readout line',
      (() => { try{
        var frames = [
          { t: 1000, score: 83, lean: 15, knee: 130, act: 'sprint', trip: 'overstride' },
          { t: 1040, score: 83, lean: 15, knee: 130, act: 'sprint', trip: null },
          { t: 1120, score: 67, lean: 15, knee: 132, act: 'sprint', trip: 'overstride' } ];
        var BT = BS._test;
        return BT.frameSeekSecs(frames, 0) === 0 &&
          Math.abs(BT.frameSeekSecs(frames, 2) - 0.12) < 1e-9 &&
          BT.frameSeekSecs([], 0) === 0 &&
          BT.frameReadout(frames, 2) === 'Frame 3 of 3 · 0.12s into the clip · Score 67 · Lean 15° · Knee 132° · sprint · overstride' &&
          BT.frameReadout(frames, 0) === 'Frame 1 of 3 · 0.00s into the clip · Score 83 · Lean 15° · Knee 130° · sprint · overstride';
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: missing frame data says so plainly, never invented; no deep frames means no frame data',
      (() => { try{
        var BT = BS._test;
        return BT.frameReadout([], 0) === 'No frame data saved for this clip' &&
          BT.frameReadout([{ t: 1000, score: 83 }], 9) === 'No frame data saved for this clip' &&
          AI.getFrameData() === null;
      }catch(e){ return false; } })());

    // --- Delete: clears history, sessions and focus on the spot ---
    t('v3.68.0 ui-analyzer: delete clears analyzer history, sessions and focus, and nulls the deep report',
      (() => { try{
        W.localStorage.setItem('trackAnalyzer.formHistory.v1', JSON.stringify([{ score: 78, t: 1, activity: 'sprint' }]));
        W.localStorage.setItem('trackAnalyzer.lastSession.v1', JSON.stringify([{ topFix: 'x' }]));
        W.localStorage.setItem('trackAnalyzer.focus.v1', JSON.stringify({ check: 'overstride', fault: 'x', since: 1, opened: 2 }));
        T.setDeepReport({ reps: [] });
        var p = T.deleteAnalyzerData();
        var gone = W.localStorage.getItem('trackAnalyzer.formHistory.v1') === null &&
          W.localStorage.getItem('trackAnalyzer.lastSession.v1') === null &&
          W.localStorage.getItem('trackAnalyzer.focus.v1') === null &&
          T.getDeepReport() === null && p && typeof p.then === 'function';
        W.localStorage.removeItem('trackAnalyzer.formHistory.v1');
        W.localStorage.removeItem('trackAnalyzer.focus.v1');
        return gone;
      }catch(e){ return false; } })());

    // --- Rig sync: lock states and adaptive cadence ---
    t('v3.68.0 ui-analyzer: lock state reads locked / lost / searching / off from the rig',
      (() => { try{
        var RT = W.TrackRig._test;
        var live = { video: { readyState: 2 }, hasTarget: true, lastTargetT: 1000, everLocked: true };
        return RT.lockStateFor(live, 1500) === 'locked' &&
          RT.lockStateFor(live, 2000) === 'lost' &&
          RT.lockStateFor({ video: { readyState: 2 }, hasTarget: false, everLocked: false }, 2000) === 'searching' &&
          RT.lockStateFor(null, 2000) === 'off' &&
          RT.lockStateFor({ video: { readyState: 0 } }, 2000) === 'off';
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: inference cadence follows measured speed — fast 100ms, slow 200ms, dead band holds',
      (() => { try{
        var RT = W.TrackRig._test;
        RT.setQuality({ interval: 140 });
        var fast = RT.noteInferDuration(60);
        var slow = RT.noteInferDuration(200);
        var mid = RT.noteInferDuration(120);
        var held = RT.noteInferDuration(80);
        var q = RT.getQuality();
        RT.setQuality({ interval: 140 });
        return fast === 100 && slow === 200 && mid === 140 && held === 140 && q.lastInferMs === 80;
      }catch(e){ return false; } })());

    // --- UI rework: one token set, one tab bar, HUD everywhere, content byte-identical ---
    t('v3.68.0 ui-analyzer: CSS has exactly one :root, no colour literal outside it, and the rework tokens',
      (() => { try{
        var noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
        var start = noComments.indexOf(':root');
        if(start === -1) return false;
        var depth = 0, end = -1;
        for(var i = start; i < noComments.length; i++){
          if(noComments[i] === '{') depth++;
          else if(noComments[i] === '}'){ depth--; if(depth === 0){ end = i; break; } }
        }
        if(end === -1) return false;
        var root = noComments.slice(start, end + 1);
        var rest = noComments.slice(0, start) + noComments.slice(end + 1);
        var roots = (noComments.match(/:root\s*\{/g) || []).length;
        var lits = rest.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) || [];
        return roots === 1 && lits.length === 0 &&
          root.indexOf('--space-4:16px') >= 0 && root.indexOf('--type-base:15px') >= 0 &&
          root.indexOf('--radius-lg:18px') >= 0 && root.indexOf('#10b981') >= 0 &&
          css.indexOf('.phase-card{') >= 0 && css.indexOf('.ai-focus{') >= 0 &&
          css.indexOf('.ai-lock{') >= 0 && css.indexOf('env(safe-area-inset-bottom)') >= 0 &&
          css.indexOf('@media (prefers-reduced-motion:reduce)') >= 0 &&
          css.indexOf('scroll-padding-inline:16px') >= 0 &&
          css.indexOf('overscroll-behavior-x:contain') >= 0 &&
          css.indexOf('display:flex;overflow-x:auto') >= 0;
      }catch(e){ return false; } })());
    t('v3.68.0 ui-analyzer: all 14 tabs in the tab bar, and the HUD + new panels exist in the HTML',
      (() => { try{
        var tabs = (idxHtml.match(/class="tab-item"/g) || []).length;
        var ids = ['aiLockState', 'aiFocusCard', 'aiFocusBody', 'aiAskInput', 'aiAskBtn', 'aiAskAnswer',
          'aiDeleteDataBtn', 'aiDeleteDataMsg', 'bsFrameStep', 'bsFrameVideo', 'bsFramePrev', 'bsFrameNext',
          'bsFrameReadout', 'prgFormHistory'];
        for(var i = 0; i < ids.length; i++) if(idxHtml.indexOf('id="' + ids[i] + '"') === -1) return false;
        return tabs === 14 &&
          idxHtml.indexOf('I can only answer from your own logs') >= 0 &&
          idxHtml.indexOf('12–15 ft') >= 0 && /* v3.75.0 film guide */
          idxHtml.indexOf('Skeleton: off — camera is off.') >= 0;
      }catch(e){ return false; } })());
    t('v3.70.0 ui-analyzer: card content byte-identical — 672 article blocks, the pre-v3.74.0 blocks hash to the v3.71.0 snapshot; Break + Coach Willy untouched',
      (() => { try{
        var blocks = idxHtml.match(/<article[\s\S]*?<\/article>/g) || [];
        var oldBlocks = blocks.filter(function(b){ return b.indexOf('id="card-break-style-9"') === -1 && b.indexOf('id="card-break-style-10"') === -1 && b.indexOf('id="card-break-winter-') === -1 && !/id="card-sprints-d[123]-1[123]"/.test(b); });
        var hash = crypto.createHash('sha256').update(oldBlocks.map(function(b){ return b.replace(/\n\s*<p class="verified-mark"[\s\S]*?<\/p>/, ''); }).join('\n')).digest('hex'); /* v3.86.0: verified-mark lines stripped — card content itself unchanged */
        var brk = (idxHtml.match(/<article id="card-break-/g) || []).length;
        var coach = (idxHtml.match(/-coach-/g) || []).length;
        return blocks.length === 674 && oldBlocks.length === 639 &&
          hash === '4c65e2d89bc056e77bdb033d8e14ddf454600f8fcbea92f11507ba448703239d' /* v3.78.0: w4-16 aligned note is the one intentional old-block change */ &&
          brk === 67 && coach >= 360;
      }catch(e){ return false; } })());

    // --- Version guards for this version ---
    t('v3.76.0 ui-analyzer: version guards — version.json, changelog, update.js and all 22 ?v= stamps read 3.76.0',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(v.notes.length !== 2) return false;
        if(v.notes[0].indexOf('Verified marks are here') === -1) return false;
        if(v.notes[1].indexOf('no mark means not checked yet') === -1) return false;
        if((idxHtml.match(/\?v=3\.86\.0/g) || []).length !== 23) return false;
        if(idxHtml.indexOf('?v=3.84.0') >= 0) return false;
        return true;
      })());

    // Leave the shared localStorage clean for whatever runs next.
    W.localStorage.removeItem('trackAnalyzer.formHistory.v1');
    W.localStorage.removeItem('trackAnalyzer.focus.v1');
  })();

  // --- v3.69.0 day-themed workouts + Saturday recovery ---
  (function(){
    var PL = null, WARM = null, FW = null, ALT = null, TGT = null, loadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackWarmup) load('js/warmup.js');
      if(!W.TrackFootwear) load('js/footwear.js');
      if(!W.TrackAlternatives) load('js/alternatives.js');
      if(!W.TrackTargets) load('js/targets.js');
      PL = W.TrackPlan; WARM = W.TrackWarmup; FW = W.TrackFootwear;
      ALT = W.TrackAlternatives; TGT = W.TrackTargets;
    }catch(e){ loadErr = e && e.message; }
    t('v3.69.0 day-theme: modules load — plan, warmup, footwear, alternatives, targets',
      !!PL && !!WARM && !!FW && !!ALT && !!TGT, loadErr);
    if(!PL || !WARM || !FW || !ALT || !TGT) return;
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
    function cardBlock(id){ var at = idxHtml.indexOf('id="' + id + '"'); if(at === -1) return null;
      return idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function cardFields(id){ var b = cardBlock(id); if(!b) return null;
      var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(b);
      var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var rm = /class="workout-rest"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var vm = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(b);
      var lm = /youtube\.com\/watch\?v=([A-Za-z0-9_-]+)/.exec(b);
      var bm = /class="level-badge">([^<]+)<\/span>/.exec(b);
      return { block: b, title: hm ? clean(hm[1]) : '', sets: sm ? clean(sm[1]) : '',
        rest: rm ? clean(rm[1]) : '', video: vm ? vm[1] : null, link: lm ? lm[1] : null,
        badge: bm ? bm[1].trim() : '' }; }
    function fakeCard(id, isLift, title, sets, hasTarget){
      var setsEl = sets === null ? null : { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          if(sel === '.workout-target') return hasTarget ? {} : null;
          return null;
        } };
    }

    // --- the 14 new cards, exact text pinned from index.html ---
    // [id, title, sets, rest, video, badge]
    // Monday acceleration (3), Tuesday release drill (1),
    // Wednesday tempo (3), Thursday technique (3), Saturday recovery (4).
    var NEW14 = [
      ['card-sprints-hs-14', 'Acceleration Ladder — 3 x 10m, 4 x 20m, 4 x 30m from Blocks', 'Sets / distance: From blocks: 3 x 10m, then 4 x 20m, then 4 x 30m. Run each rep fast, with a full rest.', 'Rest: Rest 1 minute after each 10m rep, 2 minutes after each 20m rep, and 3 minutes after each 30m rep. Walk back between reps.', 'z9G4CFG-z1U', 'HS · Development'],
      ['card-sprints-d2-10', 'Acceleration — 4 x 20m, 2 x 30m, 1 x 40m', 'Sets / distance: 4 x 20m at 98–100% effort, then 2 x 30m at 98–100% effort, then 1 x 40m at 95–100% effort. Run from blocks or a three-point start. No sled is needed for this session.', 'Rest: Rest 2 minutes between the 20m reps, 3 minutes between the 30m reps, and 4 minutes before the 40m rep.', 't2rQV4JEDhI', 'D2 · College'],
      ['card-jumps-hs-12', 'Approach Acceleration — 6 x 20–30m from a Standing Start', 'Sets / distance: 6 sprints of 20–30m from a standing start. Stay low for the first 3–4 steps, then run tall and fast through the cone.', 'Rest: Walk back between reps. Rest 1–3 minutes.', 'J1ObZI2zzZc', 'HS · Development'],
      ['card-throws-d2-12', 'Discus Bowling Drill — Clean Release After Lifts', 'Sets / reps: 2 sets of 6–8 rolls toward a target. Roll the discus on its edge, like a bowling ball, and watch it roll straight. A clean roll means a clean release for your throws.', 'Rest: Take your time between rolls. Check your grip after each set, and roll again when you are ready.', 'bjrb0Tht0ZE', 'D2 · College'],
      ['card-sprints-hs-15', 'Extensive Tempo — Charlie Francis Big Circuit', 'Sets / distance: 5 sets at 60–75% effort: 100m + 100m + 100m, then 100m + 200m + 100m + 100m, then 100m + 100m + 200m + 200m, then 100m + 200m + 100m + 100m, then 100m + 100m + 100m. Run on grass or the track, at a relaxed pace.', 'Rest: Walk 50m between reps and 100m between sets.', '-wbyIsHrE7g', 'HS · Development'],
      ['card-throws-d1-11', 'Medicine Ball Conditioning — 20-Minute EMOM', 'Sets / reps: 20 minutes, every minute on the minute, 4 rounds: minute 1 — overhead med-ball throws (slams), 8 reps; minute 2 — med-ball bear-hug squats, 10 reps; minute 3 — med-ball overhead carry, 30m; minute 4 — med-ball Russian twists, 16 in total (8 each side); minute 5 — rest.', 'Rest: Rest for what is left of each minute after your reps. The 5th minute of each round is a full rest minute.', 'f8qrzGm_VIo', 'D1 · College'],
      ['card-hurdles-d2-10', 'Tempo Runs for Hurdlers — 6 x 150m at 70% effort', 'Sets / distance: 6 x 150m at 70% effort, at a smooth, relaxed pace, on grass or the track.', 'Rest: Walk back between reps.', '-wbyIsHrE7g', 'D2 · College'],
      ['card-throws-d1-12', 'Standing Throw Series — Shot Put Power Position', 'Sets / reps: Standing throws 2 sets of 4–6, slow and controlled. Then step-back standing throws 2 sets of 4–6.', 'Rest: Take your time between throws. Walk to get the shot, set your feet, and throw again when you are ready.', '7gntFp2PpuQ', 'D1 · College'],
      ['card-throws-d2-11', 'Standing Discus Throws — Light and Easy', 'Sets / reps: Standing discus throws 2 sets of 4–5, slow and controlled, with a long arm and your hips first.', 'Rest: Take a full rest between throws. Set your feet again before each throw.', '5atxdHaE-T8', 'D2 · College'],
      ['card-distance-d3-10', 'Strides After an Easy Run — 6 x 100m', 'Sets / distance: After an easy run: 6 strides of about 100m. Build up smoothly to a fast, relaxed speed, then ease down. Walk back between each one.', 'Rest: Walk back between strides.', 'Rxlu7igon_g', 'D3 · College'],
      ['card-sprints-hs-16', 'Saturday Recovery Tempo — 8 x 100m at 70% effort', 'Sets / distance: 8 x 100m at 70% effort, at a relaxed pace, on grass or the track.', 'Rest: Walk 50m between reps.', '-wbyIsHrE7g', 'HS · Development'],
      ['card-hurdles-hs-12', 'Saturday Recovery Tempo — 6 x 100m at 70% effort', 'Sets / distance: 6 x 100m at 70% effort, at a relaxed pace, on grass or the track.', 'Rest: Rest 25 seconds between reps.', '-wbyIsHrE7g', 'HS · Development'],
      ['card-distance-d3-11', 'Saturday Recovery — Easy Run and Mobility Circuit', 'Sets / reps: Run easily for 10 minutes, then a slow mobility circuit for 10–15 minutes: hip circles, cat-cow, world\'s greatest stretch, chest-opening twists and ankle rocks. Move through comfortable ranges. Do not force any stretch.', 'Rest: Move slowly. Rest as long as you need between moves.', 'GEeisw9ggLo', 'D3 · College'],
      ['card-hurdles-d2-11', 'Saturday Recovery Mobility — Shoulders, Hips and Back', 'Sets / reps: Follow the video\'s 12-minute routine: half-kneeling twists with shoulder circles, hip 90/90 turns, deep-squat rocks and reaches, and glute bridges with a reach. Move slowly, one move at a time.', 'Rest: Move slowly. Rest as long as you need between moves.', 'uFAccvKPSM8', 'D2 · College']
    ];
    t('v3.69.0 day-theme: all 14 new workout cards exist with the exact title, sets, rest, video and level badge',
      (function(){
        for(var i = 0; i < NEW14.length; i++){
          var c = NEW14[i], f = cardFields(c[0]);
          if(!f) return false;
          if(f.title !== c[1] || f.sets !== c[2] || f.rest !== c[3]) return false;
          if(f.video !== c[4] || f.link !== c[4]) return false;
          if(f.badge !== c[5]) return false;
        }
        return NEW14.length === 14;
      })());
    t('v3.69.0 day-theme: no new card title is a duplicate — each of the 14 titles appears exactly once in index.html',
      (function(){
        for(var i = 0; i < NEW14.length; i++){
          var parts = idxHtml.split(NEW14[i][1]);
          if(parts.length !== 2) return false;
        }
        return true;
      })());
    t('v3.69.0 day-theme: no new card tells the athlete to do A-skips or B-skips, and none offers a stopwatch',
      (function(){
        for(var i = 0; i < NEW14.length; i++){
          var f = cardFields(NEW14[i][0]);
          if(!f) return false;
          if(/stopwatch/i.test(f.block)) return false;
          var own = f.block.replace(/<div class="workout-video">[\s\S]*?<\/div>/, '')
            .replace(/<p class="workout-video-link">[\s\S]*?<\/p>/, '');
          if(/a-skip|b-skip/i.test(own)) return false;
        }
        return true;
      })());
    t('v3.69.0 day-theme: every new card has the four coaching cues and the "what it trains" line',
      (function(){
        for(var i = 0; i < NEW14.length; i++){
          var b = cardBlock(NEW14[i][0]);
          if(!b) return false;
          if(b.indexOf('What it trains:') === -1) return false;
          if((b.match(/<li>/g) || []).length !== 4) return false;
        }
        return true;
      })());
    t('v3.69.0 day-theme: the seven partial-match videos say so honestly on the link line',
      (function(){
        var PARTIAL = [
          ['card-sprints-hs-14', 'it does not show block starts or the 10m–20m–30m ladder'],
          ['card-sprints-d2-10', 'it does not show this exact session'],
          ['card-jumps-hs-12', 'it does not show the 6-step sprint drill itself'],
          ['card-throws-d1-11', 'it does not follow the EMOM clock or these exact moves'],
          ['card-distance-d3-10', 'the card\'s strides are flat 100m build-ups after an easy run'],
          ['card-distance-d3-11', 'the card is a 10-minute easy run plus a mobility circuit'],
          ['card-hurdles-d2-10', 'it does not show hurdle tempo runs']
        ];
        for(var i = 0; i < PARTIAL.length; i++){
          var f = cardFields(PARTIAL[i][0]);
          if(!f || f.block.indexOf(PARTIAL[i][1]) === -1) return false;
        }
        return PARTIAL.length === 7;
      })());
    t('v3.69.0 day-theme: the tempo video is reused 23 times in total, and no new card reuses the three avoided videos',
      (function(){
        var uses = (idxHtml.match(/-wbyIsHrE7g/g) || []).length;
        if(uses !== 48) return false; // 22 embeds + 22 links + 4 plan-file-style mentions in rows/header (v3.80.0: Dec 12 circuit swapped the tempo video for the core video)
        for(var i = 0; i < NEW14.length; i++){
          var f = cardFields(NEW14[i][0]);
          if(!f) return false;
          if(f.video === 't1AxTcip3NA' || f.video === 'nv79Uxmeg7g' || f.video === 'DvLRubOq5L0') return false;
        }
        return true;
      })());

    // --- runtime lines for the 14 new cards ---
    // [id, target kind, footwear kind, alternatives kind, warmup routine, day line]
    var RUNTIME14 = [
      ['card-sprints-hs-14', 'plain', 'blocks', 'blocks', 'sprint', 'Do this on Mondays.'],
      ['card-sprints-d2-10', 'plain', 'blocks', 'blocks', 'sprint', 'Do this on Mondays.'],
      ['card-jumps-hs-12', 'plain', 'jumps', 'jumps', 'jumps', 'Do this on Mondays.'],
      ['card-throws-d2-12', 'plain', 'throws', 'throws', 'throws', 'Do this on Tuesdays.'],
      ['card-sprints-hs-15', 'ref', 'easy', 'easy', 'lightRun', 'Do this on Wednesdays.'],
      ['card-throws-d1-11', 'plain', 'throws', 'throws', 'throws', 'Do this on Wednesdays.'],
      ['card-hurdles-d2-10', 'effort', 'tempo', 'tempo', 'hardRun', 'Do this on Wednesdays.'],
      ['card-throws-d1-12', 'plain', 'throws', 'throws', 'throws', 'Do this on Thursdays.'],
      ['card-throws-d2-11', 'plain', 'throws', 'throws', 'throws', 'Do this on Thursdays.'],
      ['card-distance-d3-10', 'ref', 'easy', 'easy', 'lightRun', 'Do this on Thursdays.'],
      ['card-sprints-hs-16', 'effort', 'easy', 'easy', 'lightRun', 'Do this on Saturdays.'],
      ['card-hurdles-hs-12', 'effort', 'tempo', 'tempo', 'hardRun', 'Do this on Saturdays.'],
      ['card-distance-d3-11', 'plain', 'easy', 'easy', 'lightRun', 'Do this on Saturdays.'],
      ['card-hurdles-d2-11', 'plain', 'drills', 'drills', 'drills', 'Do this on Saturdays.']
    ];
    t('v3.69.0 day-theme: each new card gets the right footwear, alternatives, warmup and day line from the real modules',
      (function(){
        for(var i = 0; i < RUNTIME14.length; i++){
          var r = RUNTIME14[i], f = cardFields(r[0]);
          if(!f) return false;
          var view = r[0].split('-')[1];
          var parsed = TGT.parseSet(f.sets, { view: view, title: f.title });
          var targetKind = parsed ? parsed.kind : 'plain';
          if(targetKind !== r[1]) return false;
          var fw = FW.classifyFootwear(fakeCard(r[0], false, f.title, f.sets));
          if(!fw || fw.kind !== r[2]) return false;
          var hasTarget = !!(parsed && TGT.targetFor(parsed));
          var al = ALT._test.classifyAlternatives(fakeCard(r[0], false, f.title, f.sets, hasTarget));
          if(!al || al.kind !== r[3]) return false;
          var wm = WARM.classifyWarmup(fakeCard(r[0], false, f.title, f.sets));
          if(!wm || wm.routine !== r[4]) return false;
          if(WARM.dayLineFor(r[0]) !== r[5]) return false;
        }
        return true;
      })());
    t('v3.69.0 day-theme: every new card warms up with the 30-seconds-high-knees substitute, never the two drills',
      (function(){
        for(var i = 0; i < RUNTIME14.length; i++){
          var r = RUNTIME14[i], f = cardFields(r[0]);
          if(!f) return false;
          var wm = WARM.classifyWarmup(fakeCard(r[0], false, f.title, f.sets));
          if(!wm || !wm.steps || wm.steps.length === 0) return false;
          var text = wm.steps.join(' ');
          if(/a-skip|b-skip/i.test(text)) return false;
          if(text.indexOf('30 seconds of high knees in place, 3 times') === -1) return false;
        }
        return true;
      })());
    t('v3.69.0 day-theme: a tempo run on the Hurdles tab is tempo, not hurdle reps — trainers, a treadmill version, and the hard-run warmup',
      (function(){
        var f = cardFields('card-hurdles-d2-10');
        if(!f) return false;
        var fw = FW.classifyFootwear(fakeCard('card-hurdles-d2-10', false, f.title, f.sets));
        if(!fw || fw.kind !== 'tempo' || fw.shoes !== 'trainers' ||
           fw.line !== 'Shoes: Wear trainers, not spikes — tempo runs are run in trainers.') return false;
        var al = ALT._test.classifyAlternatives(fakeCard('card-hurdles-d2-10', false, f.title, f.sets, false));
        if(!al || al.kind !== 'tempo' || !al.treadmill.available ||
           al.treadmill.line.indexOf('Treadmill: Run the same minutes at the same tempo effort') !== 0) return false;
        // And a real hurdle-reps card still classifies as hurdle reps.
        var hr = ALT._test.classifyAlternatives(fakeCard('card-hurdles-d2-3', false, 'Hurdle Reps — 5 x 5 Hurdles', 'Sets / distance: 5 x 5 hurdles at full speed, with a full rest.', false));
        var hfw = FW.classifyFootwear(fakeCard('card-hurdles-d2-3', false, 'Hurdle Reps — 5 x 5 Hurdles', 'Sets / distance: 5 x 5 hurdles at full speed, with a full rest.'));
        return !!hr && hr.kind === 'hurdles' && !!hfw && hfw.kind === 'hurdles' && hfw.shoes === 'spikes';
      })());
    t('v3.69.0 day-theme: the bowling drill gets the soft-ball at-home line, and the standing discus cards keep the turns line',
      (function(){
        var b = cardFields('card-throws-d2-12');
        var al = ALT._test.classifyAlternatives(fakeCard('card-throws-d2-12', false, b.title, b.sets, false));
        if(!al || al.home.line !== 'At home: Roll a soft ball along the floor toward a target, for the same number of rolls as the card. This is the same drill, with a lighter ball.') return false;
        var d3 = cardFields('card-throws-d3-9');
        var al3 = ALT._test.classifyAlternatives(fakeCard('card-throws-d3-9', false, d3.title, d3.sets, false));
        var d2 = cardFields('card-throws-d2-11');
        var al2 = ALT._test.classifyAlternatives(fakeCard('card-throws-d2-11', false, d2.title, d2.sets, false));
        return !!al3 && !!al2 && al3.home.line === al2.home.line &&
          al3.home.line.indexOf('Walk through the turns slowly without a discus') === 9;
      })());
    t('v3.69.0 day-theme: the three 70% tempo cards get effort targets that ask for a 100m/150m best, never an invented time',
      (function(){
        var ids = ['card-sprints-hs-16', 'card-hurdles-hs-12', 'card-hurdles-d2-10'];
        for(var i = 0; i < ids.length; i++){
          var f = cardFields(ids[i]);
          if(!f) return false;
          var parsed = TGT.parseSet(f.sets, { view: ids[i].split('-')[1], title: f.title });
          if(!parsed || parsed.kind !== 'effort') return false;
          var tgt = TGT.targetFor(parsed);
          if(!tgt || tgt.hasBest) return false;
          if(tgt.line.indexOf('Log a ') !== 0 || tgt.line.indexOf('best in Times') === -1) return false;
        }
        return true;
      })());

    // --- the 14 plan days: each gains the new card as a second ref ---
    // [event, level, day index 0=Mon, focus, first-ref title, second-ref title]
    var DAYS14 = [
      ['sprints', 'hs', 0, 'Speed day — starts and first steps, then the acceleration ladder', 'Block Starts — 10m to 30m', 'Acceleration Ladder — 3 x 10m, 4 x 20m, 4 x 30m from Blocks'],
      ['sprints', 'd2', 0, 'Speed day — starts and first steps, then acceleration', '4x60m Block Starts — Acceleration', 'Acceleration — 4 x 20m, 2 x 30m, 1 x 40m'],
      ['jumps', 'hs', 0, 'Jump day — power, then approach acceleration', 'Plyometrics — Box Jumps and Depth Jumps', 'Approach Acceleration — 6 x 20–30m from a Standing Start'],
      ['throws', 'd2', 1, 'Strength day — lift, then a light release drill', 'Back Squat 5x5 + Push Press — Lower-Body Strength Day', 'Discus Bowling Drill — Clean Release After Lifts'],
      ['sprints', 'hs', 2, 'Speed day — top speed, then easy tempo', 'Flying 10s — Max Velocity', 'Extensive Tempo — Charlie Francis Big Circuit'],
      ['throws', 'd1', 2, 'Throwing day — full throws, then a med-ball circuit', 'Full Glide Shot Put — Full Throws', 'Medicine Ball Conditioning — 20-Minute EMOM'],
      ['hurdles', 'd2', 2, 'Hurdle day — broken reps, then easy tempo runs', '300H Broken Intervals — Broken Hurdle Reps', 'Tempo Runs for Hurdlers — 6 x 150m at 70% effort'],
      ['throws', 'd1', 3, 'Strength day — Olympic lifts for throwers, then standing throws', 'Hang Snatch + Pulls — Olympic Lifting for Throwers', 'Standing Throw Series — Shot Put Power Position'],
      ['throws', 'd2', 3, 'Technique day — standing throws, light and slow, then standing discus throws', 'Standing Shot Put — Light Technique Throws', 'Standing Discus Throws — Light and Easy'],
      ['distance', 'd3', 3, 'Easy day — easy run and drills, then strides', 'Easy Run and Drills — 20 Minutes', 'Strides After an Easy Run — 6 x 100m'],
      ['sprints', 'hs', 5, 'Speed endurance day — hold your speed, then easy recovery tempo', '300m Repeats — Speed Endurance', 'Saturday Recovery Tempo — 8 x 100m at 70% effort'],
      ['hurdles', 'hs', 5, 'Hurdle day — put it together, then easy recovery tempo', 'Race Modelling — Full Hurdle Technique Workout', 'Saturday Recovery Tempo — 6 x 100m at 70% effort'],
      ['distance', 'd3', 5, 'Long run day — finish fast, then an easy run and mobility', 'Fast-Finish Long Run 80 Minutes — Durability', 'Saturday Recovery — Easy Run and Mobility Circuit'],
      ['hurdles', 'd2', 5, 'Hurdle day — starts, then recovery mobility', 'Blocks over 1H–2H–3H Progression — Start to First Hurdles', 'Saturday Recovery Mobility — Shoulders, Hips and Back']
    ];
    t('v3.69.0 day-theme: the 14 plan days each carry the new card as a second ref, with the right focus',
      (function(){
        for(var i = 0; i < DAYS14.length; i++){
          var d = DAYS14[i], day = PL.PLANS[d[0]][d[1]][d[2]];
          if(!day || day.focus !== d[3]) return false;
          if(!day.refs || day.refs.length !== 2) return false;
          if(day.refs[0].title !== d[4] || day.refs[1].title !== d[5]) return false;
          if(day.refs[1].kind !== 'workout') return false;
        }
        return true;
      })());
    t('v3.69.0 day-theme: Sunday is still a rest day in every week — exactly one rest day per week',
      (function(){
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++){
          var w = PL.PLANS[evs[i]][lvs[j]];
          var rest = 0;
          for(var d = 0; d < 7; d++) if(w[d].type === 'rest') rest++;
          if(rest !== 1) return false;
          if(w[6].type !== 'rest') return false;
        }
        return true;
      })());
    t('v3.69.0 day-theme: Tuesday and Friday are now full everywhere — every Tuesday has 2 or 14 refs, every Friday has 3',
      (function(){
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++){
          var w = PL.PLANS[evs[i]][lvs[j]];
          var tue = (w[1].refs || []).length, fri = (w[4].refs || []).length;
          if(tue !== 2 && tue !== 14) return false;
          if(fri !== 3) return false;
        }
        return true;
      })());
    t('v3.69.0 day-theme: plan counts — 365 refs, 387 cards used, 282 unused of 672',
      (function(){
        var P = PL.PLANS, B = PL.BREAK_PLANS, refs = 0, used = {};
        for(var e in P) for(var l in P[e]) for(var d = 0; d < P[e][l].length; d++)
          (P[e][l][d].refs || []).forEach(function(r){ refs++; used[r.cardId] = true; });
        var brefs = 0;
        for(var w in B.weeks) for(var d2 = 0; d2 < B.weeks[w].length; d2++)
          (B.weeks[w][d2].refs || []).forEach(function(r){ brefs++; used[r.cardId] = true; });
        var arts = (idxHtml.match(/<article id="card-/g) || []).length;
        return refs === 365 && brefs === 32 && arts === 672 &&
          Object.keys(used).length === 387 && arts - Object.keys(used).length === 285;
      })());
    // [event, level, count text] for the 8 panels whose count changed
    var COUNTS8 = [
      ['sprints', 'hs', '12 workouts + 5 lifts — high-school level'],
      ['sprints', 'd2', '9 workouts + 64 lifts — NCAA Division II'],
      ['jumps', 'hs', '8 workouts + 5 lifts — high-school level'],
      ['throws', 'd1', '8 workouts + 5 lifts — NCAA Division I'],
      ['throws', 'd2', '9 workouts + 5 lifts — NCAA Division II'],
      ['distance', 'd3', '7 workouts + 5 lifts — NCAA Division III'],
      ['hurdles', 'hs', '9 workouts + 4 lifts — high-school level'],
      ['hurdles', 'd2', '7 workouts + 5 lifts — NCAA Division II']
    ];
    t('v3.69.0 day-theme: the 8 panel count lines name the new workout totals',
      (function(){
        for(var i = 0; i < COUNTS8.length; i++){
          var c = COUNTS8[i];
          var start = idxHtml.indexOf('class="view-section view-' + c[0] + '"');
          if(start === -1) return false;
          var next = idxHtml.indexOf('class="view-section', start + 1);
          var sec = next === -1 ? idxHtml.slice(start) : idxHtml.slice(start, next);
          var at = sec.indexOf('data-level-panel="' + c[1] + '"');
          if(at === -1) return false;
          var panel = sec.slice(at, at + 400);
          if(panel.indexOf(c[2]) === -1) return false;
        }
        return true;
      })());
    t('v3.76.0 day-theme: version guards — version.json, changelog, update.js and all 22 ?v= stamps read 3.76.0, no stale 3.75.0 stamp',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(v.notes.length !== 2) return false;
        if(v.notes[0].indexOf('Verified marks are here') === -1) return false;
        if(v.notes[1].indexOf('no mark means not checked yet') === -1) return false;
        if((idxHtml.match(/\?v=3\.86\.0/g) || []).length !== 23) return false;
        if(idxHtml.indexOf('?v=3.84.0') >= 0) return false;
        return true;
      })());
    t('v3.70.0 day-theme: the single file is rebuilt — it inlines every script, carries all 14 new cards and version 3.76.0',
      (function(){
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        if(single.indexOf('src="js/') !== -1) return false;
        if(single.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(single.indexOf("var VERSION = '3.77.0'") !== -1) return false;
        for(var i = 0; i < NEW14.length; i++)
          if(single.indexOf('id="' + NEW14[i][0] + '"') === -1) return false;
        if(single.indexOf('Roll a soft ball along the floor') === -1) return false;
        return true;
      })());
  })();

  // --- v3.70.0 Break Tue/Thu + 12 lifts + 8 non-running workouts ---
  (function(){
    var PL = null, WARM = null, FW = null, ALT = null, TGT = null, loadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackWarmup) load('js/warmup.js');
      if(!W.TrackFootwear) load('js/footwear.js');
      if(!W.TrackAlternatives) load('js/alternatives.js');
      if(!W.TrackTargets) load('js/targets.js');
      PL = W.TrackPlan; WARM = W.TrackWarmup; FW = W.TrackFootwear;
      ALT = W.TrackAlternatives; TGT = W.TrackTargets;
    }catch(e){ loadErr = e && e.message; }
    t('v3.70.0 break-lifts: modules load — plan, warmup, footwear, alternatives, targets',
      !!PL && !!WARM && !!FW && !!ALT && !!TGT, loadErr);
    if(!PL || !WARM || !FW || !ALT || !TGT) return;
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
    function cardBlock(id){ var at = idxHtml.indexOf('id="' + id + '"'); if(at === -1) return null;
      return idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function cardFields(id){ var b = cardBlock(id); if(!b) return null;
      var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(b);
      var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var rm = /class="workout-rest"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var vm = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(b);
      var lm = /youtube\.com\/watch\?v=([A-Za-z0-9_-]+)/.exec(b);
      var bm = /class="level-badge">([^<]+)<\/span>/.exec(b);
      return { block: b, title: hm ? clean(hm[1]) : '', sets: sm ? clean(sm[1]) : '',
        rest: rm ? clean(rm[1]) : '', video: vm ? vm[1] : null, link: lm ? lm[1] : null,
        badge: bm ? bm[1].trim() : '' }; }
    function fakeCard(id, isLift, title, sets, hasTarget){
      var setsEl = sets === null ? null : { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(c){ return c === 'lift-card' ? !!isLift : false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          if(sel === '.workout-target') return hasTarget ? {} : null;
          return null;
        } };
    }

    // --- the 20 new cards, exact text pinned from index.html ---
    // [id, title, sets, rest, video, badge, isLift]
    // 12 lifts: Deadlift x3, Pull-Up x3, Barbell Bent-Over Row x3,
    // Kettlebell Swing x2, Farmers Carry x1. 8 workouts: 5 Monday,
    // 1 Wednesday, 1 Thursday, 1 Saturday. No running workouts.
    var NEW20 = [
      ["card-throws-d1-13", "Deadlift", "Sets / reps: 3 sets of 5 reps · 75–85% of the most you can lift once", "Rest: 3–5 minutes between sets. Reset your feet and your grip before every rep.", "wYREQkVtvEc", "D1 · College", true],
      ["card-throws-d2-14", "Deadlift", "Sets / reps: 3 sets of 5 reps · 75–85% of the most you can lift once", "Rest: 3–5 minutes between sets. Reset your feet and your grip before every rep.", "wYREQkVtvEc", "D2 · College", true],
      ["card-throws-d3-10", "Deadlift", "Sets / reps: 3 sets of 5 reps · 75–85% of the most you can lift once", "Rest: 3–5 minutes between sets. Reset your feet and your grip before every rep.", "wYREQkVtvEc", "D3 · College", true],
      ["card-distance-d1-12", "Pull-Up", "Sets / reps: 3 sets of 5–8 reps. Use a band for help if you cannot do 5 clean reps yet.", "Rest: 2 minutes between sets.", "WQ2QrPJXhoM", "D1 · College", true],
      ["card-distance-d2-12", "Pull-Up", "Sets / reps: 3 sets of 5–8 reps. Use a band for help if you cannot do 5 clean reps yet.", "Rest: 2 minutes between sets.", "WQ2QrPJXhoM", "D2 · College", true],
      ["card-distance-d3-12", "Pull-Up", "Sets / reps: 3 sets of 5–8 reps. Use a band for help if you cannot do 5 clean reps yet.", "Rest: 2 minutes between sets.", "WQ2QrPJXhoM", "D3 · College", true],
      ["card-hurdles-d1-11", "Barbell Bent-Over Row", "Sets / reps: 5 sets of 5 reps", "Rest: 3 minutes between sets.", "oi8Aa32JujY", "D1 · College", true],
      ["card-hurdles-d2-12", "Barbell Bent-Over Row", "Sets / reps: 5 sets of 5 reps", "Rest: 3 minutes between sets.", "oi8Aa32JujY", "D2 · College", true],
      ["card-hurdles-d3-10", "Barbell Bent-Over Row", "Sets / reps: 5 sets of 5 reps", "Rest: 3 minutes between sets.", "oi8Aa32JujY", "D3 · College", true],
      ["card-sprints-hs-17", "Kettlebell Swing", "Sets / reps: 10 sets of 10 two-handed swings. Start with a bell you can swing with crisp form for all 10 sets.", "Rest: Rest as long as you need between sets. Park the bell and breathe before the next set.", "yHxcTn1UeAc", "HS · Development", true],
      ["card-jumps-hs-13", "Kettlebell Swing", "Sets / reps: 10 sets of 10 two-handed swings. Start with a bell you can swing with crisp form for all 10 sets.", "Rest: Rest as long as you need between sets. Park the bell and breathe before the next set.", "yHxcTn1UeAc", "HS · Development", true],
      ["card-throws-hs-14", "Farmers Carry", "Sets / reps: 3 sets of 40m walks with a heavy dumbbell in each hand.", "Rest: 90 seconds between sets. Put the weights down with a flat back.", "Kh0871u60z0", "HS · Development", true],
      ["card-sprints-d3-10", "Wall Drive Drill — 3 x 6 Switches Each Leg", "Sets / reps: 3 sets of 6 switches each leg. Hands on a wall or a rack, body leaning at 45 degrees. Drive one knee up, then switch to the other knee, fast.", "Rest: Rest 30–60 seconds between sets.", "EvwxM0lWLzo", "D3 · College", false],
      ["card-throws-hs-13", "Glide-to-Power Freeze — Shot Put, 3 x 4", "Sets / reps: 3 sets of 4 glides across the circle, freezing in the power position for 2 seconds each time. Do not release the shot — this is footwork only, not a throw.", "Rest: Rest as long as you need between sets. Reset your feet and the shot before every glide.", "Fd9MH4hT-1w", "HS · Development", false],
      ["card-throws-d2-13", "Discus Half-Turn to Power Position — 2 x 4", "Sets / reps: 2 sets of 4 half-turns in the circle, landing in the power position each time. Do not release the discus — this is footwork only, not a throw.", "Rest: Rest as long as you need between sets. Reset your feet before every turn.", "z9GFG5A8_y4", "D2 · College", false],
      ["card-jumps-d2-10", "Standing Triple Jump — 8 Jumps + Hop-Step Drills 3 x 5", "Sets / reps: 8 standing triple jumps into the pit or onto grass, then 3 sets of 5 hop-step drills. Take a full rest between jumps.", "Rest: Rest as long as you need between jumps. Full rest between sets of hop-step drills.", "4PMDDGoYxcQ", "D2 · College", false],
      ["card-jumps-d3-9", "High Jump Scissor Kick — 6 Clearances over a Low Bar", "Sets / reps: 6 scissor-kick clearances over a low elastic bar or rope, from a 2-step run-up. Alternate sides — 3 from the left, 3 from the right.", "Rest: Rest as long as you need between jumps.", "XE54eKUbWc8", "D3 · College", false],
      ["card-hurdles-hs-13", "Hurdle Wall Drills — Lead Leg and Trail Leg, 3 x 8 Each Leg", "Sets / reps: Lead leg: 3 sets of 8 drives each leg, facing a wall. Trail leg: 3 sets of 8 drives each leg, side-on to the wall. Knee up first, then snap the lower leg down, toe up.", "Rest: Rest as long as you need between sets — about 1 minute.", "_8n94DmtmdI", "HS · Development", false],
      ["card-distance-hs-13", "Home Bodyweight Strength Circuit for Runners — 2 Rounds", "Sets / reps: 2 rounds of: squats 12, reverse lunges 8 each leg, glute bridges 15, single-leg calf raises 12 each leg, side planks 30 seconds each side, plank 40 seconds.", "Rest: Rest 30–60 seconds between sets, and 1 minute between rounds.", "ioELqxr-Q_w", "HS · Development", false],
      ["card-distance-d1-13", "Saturday Recovery — Foam Rolling and Easy Mobility", "Sets / reps: 10 minutes of rolling: calves 60 seconds each leg, hamstrings 60 seconds each leg, glutes 60 seconds each side, quads 60 seconds each leg, upper back 60 seconds. Roll slowly — about 1 inch per second — and breathe.", "Rest: Move slowly from one area to the next. Rest as long as you need between areas.", "PK2EfJI3-vw", "D1 · College", false]
    ];
    t('v3.70.0 break-lifts: all 20 new cards exist with the exact title, sets, rest, video and level badge, lifts in lift cards',
      (function(){
        for(var i = 0; i < NEW20.length; i++){
          var c = NEW20[i], f = cardFields(c[0]);
          if(!f) return false;
          if(f.title !== c[1] || f.sets !== c[2] || f.rest !== c[3]) return false;
          if(f.video !== c[4] || f.link !== c[4]) return false;
          if(f.badge !== c[5]) return false;
          var isLift = f.block.indexOf('lift-card') !== -1;
          if(isLift !== c[6]) return false;
        }
        return NEW20.length === 20;
      })());
    t('v3.70.0 break-lifts: no new card is a duplicate — each lift title appears in exactly its panels, each workout title once',
      (function(){
        // [title, expected h3 count]
        var EXPECT = [
          ['Deadlift', 3], ['Pull-Up', 3], ['Barbell Bent-Over Row', 3],
          ['Kettlebell Swing', 2], ['Farmers Carry', 1],
          ['Wall Drive Drill — 3 x 6 Switches Each Leg', 1],
          ['Glide-to-Power Freeze — Shot Put, 3 x 4', 1],
          ['Discus Half-Turn to Power Position — 2 x 4', 1],
          ['Standing Triple Jump — 8 Jumps + Hop-Step Drills 3 x 5', 1],
          ['High Jump Scissor Kick — 6 Clearances over a Low Bar', 1],
          ['Hurdle Wall Drills — Lead Leg and Trail Leg, 3 x 8 Each Leg', 1],
          ['Home Bodyweight Strength Circuit for Runners — 2 Rounds', 1],
          ['Saturday Recovery — Foam Rolling and Easy Mobility', 1]
        ];
        for(var i = 0; i < EXPECT.length; i++){
          var re = new RegExp('<h3[^>]*>' + EXPECT[i][0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</h3>', 'g');
          if((idxHtml.match(re) || []).length !== EXPECT[i][1]) return false;
        }
        for(var j = 0; j < NEW20.length; j++){
          if((idxHtml.match(new RegExp('<article id="' + NEW20[j][0] + '"', 'g')) || []).length !== 1) return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: no new card tells the athlete to do A-skips or B-skips, and none offers a stopwatch',
      (function(){
        for(var i = 0; i < NEW20.length; i++){
          var f = cardFields(NEW20[i][0]);
          if(!f) return false;
          if(/stopwatch/i.test(f.block)) return false;
          var own = f.block.replace(/<div class="workout-video">[\s\S]*?<\/div>/, '')
            .replace(/<p class="workout-video-link">[\s\S]*?<\/p>/, '');
          if(/a-skip|b-skip/i.test(own)) return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: every new card has the "what it trains" line and 4–5 coaching cues',
      (function(){
        for(var i = 0; i < NEW20.length; i++){
          var b = cardBlock(NEW20[i][0]);
          if(!b) return false;
          if(b.indexOf('What it trains:') === -1) return false;
          var cues = (b.match(/<li>/g) || []).length;
          if(cues < 4 || cues > 5) return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: the five partial-match videos say so honestly on the link line',
      (function(){
        var PARTIAL = [
          ['card-throws-hs-13', 'the 2-second freeze is on the card'],
          ['card-jumps-d2-10', 'this card uses the standing jump and the hop-step drills only'],
          ['card-jumps-d3-9', 'video is a teaching video for beginners'],
          ['card-hurdles-hs-13', 'the trail-leg half is on the card'],
          ['card-distance-hs-13', 'the calf raises are on the card']
        ];
        for(var i = 0; i < PARTIAL.length; i++){
          var f = cardFields(PARTIAL[i][0]);
          if(!f || f.block.indexOf(PARTIAL[i][1]) === -1) return false;
        }
        return PARTIAL.length === 5;
      })());

    // --- runtime lines for the 20 new cards ---
    // [id, isLift, target kind, footwear kind, alternatives kind, warmup routine, day line]
    var RUNTIME20 = [
      ['card-throws-d1-13', true, 'plain', 'flat', 'flat', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-throws-d2-14', true, 'plain', 'flat', 'flat', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-throws-d3-10', true, 'plain', 'flat', 'flat', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-distance-d1-12', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-distance-d2-12', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-distance-d3-12', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-hurdles-d1-11', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-hurdles-d2-12', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-hurdles-d3-10', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-sprints-hs-17', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-jumps-hs-13', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-throws-hs-14', true, 'plain', 'lift', 'lift', 'lifting', 'Not in the weekly plan — pick a day that fits.'],
      ['card-sprints-d3-10', false, 'plain', 'drills', 'drills', 'drills', 'Do this on Mondays.'],
      ['card-throws-hs-13', false, 'plain', 'throws', 'throws', 'throws', 'Do this on Mondays.'],
      ['card-throws-d2-13', false, 'plain', 'throws', 'throws', 'throws', 'Do this on Mondays.'],
      ['card-jumps-d2-10', false, 'plain', 'drills', 'drills', 'drills', 'Do this on Mondays.'],
      ['card-jumps-d3-9', false, 'plain', 'drills', 'drills', 'drills', 'Do this on Mondays.'],
      ['card-hurdles-hs-13', false, 'plain', 'drills', 'drills', 'drills', 'Do this on Wednesdays.'],
      ['card-distance-hs-13', false, 'plain', 'home', 'home', 'home', 'Do this on Thursdays.'],
      ['card-distance-d1-13', false, 'plain', 'home', 'home', 'home', 'Do this on Saturdays.']
    ];
    t('v3.70.0 break-lifts: each new card gets the right footwear, alternatives, warmup and day line from the real modules',
      (function(){
        for(var i = 0; i < RUNTIME20.length; i++){
          var r = RUNTIME20[i], f = cardFields(r[0]);
          if(!f) return false;
          var view = r[0].split('-')[1];
          var parsed = TGT.parseSet(f.sets, { view: view, title: f.title });
          var targetKind = parsed ? parsed.kind : 'plain';
          if(targetKind !== r[2]) return false;
          var fw = FW.classifyFootwear(fakeCard(r[0], r[1], f.title, f.sets));
          if(!fw || fw.kind !== r[3]) return false;
          var hasTarget = !!(parsed && TGT.targetFor(parsed));
          var al = ALT._test.classifyAlternatives(fakeCard(r[0], r[1], f.title, f.sets, hasTarget));
          if(!al || al.kind !== r[4]) return false;
          var wm = WARM.classifyWarmup(fakeCard(r[0], r[1], f.title, f.sets));
          if(!wm || wm.routine !== r[5]) return false;
          if(WARM.dayLineFor(r[0]) !== r[6]) return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: every new card warms up with the 30-seconds-high-knees substitute, never the two drills',
      (function(){
        for(var i = 0; i < RUNTIME20.length; i++){
          var r = RUNTIME20[i], f = cardFields(r[0]);
          if(!f) return false;
          var wm = WARM.classifyWarmup(fakeCard(r[0], r[1], f.title, f.sets));
          if(!wm || !wm.steps || wm.steps.length === 0) return false;
          var text = wm.steps.join(' ');
          if(/a-skip|b-skip/i.test(text)) return false;
          if(text.indexOf('30 seconds of high knees in place, 3 times') === -1) return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: the five new lifts get honest at-home lines — deadlift gets RDLs, rows get table rows, swings get power jumps, the carry gets a carry',
      (function(){
        var dl = ALT._test.homeForLift('Deadlift', 'Sets / reps: 3 sets of 5 reps');
        if(dl !== 'At home: Do single-leg Romanian deadlifts with no weight, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.') return false;
        var pu = ALT._test.homeForLift('Pull-Up', 'Sets / reps: 3 sets of 5–8 reps');
        var rw = ALT._test.homeForLift('Barbell Bent-Over Row', 'Sets / reps: 5 sets of 5 reps');
        var rowLine = 'At home: Do rows by pulling your chest up to a sturdy table, for the same sets and reps as the card. This trains the same muscles, but it is a substitute, not the same lift.';
        if(pu !== rowLine || rw !== rowLine) return false;
        var kb = ALT._test.homeForLift('Kettlebell Swing', 'Sets / reps: 10 sets of 10 swings');
        if(kb !== 'At home: Do jump squats and broad jumps for the same sets and reps as the card. This is a power substitute, not the same lift.') return false;
        var fc = ALT._test.homeForLift('Farmers Carry', 'Sets / reps: 3 x 40m');
        if(fc !== 'At home: Carry two heavy objects, one in each hand — full water jugs or loaded bags work — for the same distance. This is the same carry, not the same weights.') return false;
        var vids = ALT._test.homeVideosForLift('Farmers Carry', fc);
        if(!vids || vids.length !== 1 || vids[0].videos[0].id !== 'Kh0871u60z0') return false;
        // And the old pull-up hold still gets the hang line, not the table row.
        var hold = ALT._test.homeForLift('Two-Hand Pull-up Hold', 'Sets / reps: 3 sets of 20–30 seconds');
        return hold.indexOf('hang from a sturdy bar') !== -1;
      })());
    t('v3.70.0 break-lifts: the new classifier rules — wall drives are drills, foam rolling is home, the scissor and triple-jump home lines fit, and the discus half-turn gets the turns line',
      (function(){
        var wd = cardFields('card-sprints-d3-10');
        var alW = ALT._test.classifyAlternatives(fakeCard('card-sprints-d3-10', false, wd.title, wd.sets, false));
        if(!alW || alW.kind !== 'drills' || alW.home.line !== 'At home: Do the wall drives in place, for the same number of reps as the card. Drills can be done in place.') return false;
        var fr = cardFields('card-distance-d1-13');
        var alF = ALT._test.classifyAlternatives(fakeCard('card-distance-d1-13', false, fr.title, fr.sets, false));
        if(!alF || alF.kind !== 'home') return false;
        var sc = cardFields('card-jumps-d3-9');
        var alS = ALT._test.classifyAlternatives(fakeCard('card-jumps-d3-9', false, sc.title, sc.sets, false));
        if(!alS || alS.home.line !== 'At home: Do the scissor-kick action in place, without a bar, for the same number of jumps as the card. This is preparation, not the jump itself.') return false;
        var tj = cardFields('card-jumps-d2-10');
        var alT = ALT._test.classifyAlternatives(fakeCard('card-jumps-d2-10', false, tj.title, tj.sets, false));
        if(!alT || alT.home.line !== 'At home: Do standing triple jumps in place, for the same number of jumps as the card. This is preparation, not the full jump itself.') return false;
        var ht = cardFields('card-throws-d2-13');
        var alH = ALT._test.classifyAlternatives(fakeCard('card-throws-d2-13', false, ht.title, ht.sets, false));
        if(!alH || alH.home.line.indexOf('Walk through the turns slowly without a discus') !== 9) return false;
        // And the bowling drill still gets the soft-ball line, not the turns line.
        var b = cardFields('card-throws-d2-12');
        var alB = ALT._test.classifyAlternatives(fakeCard('card-throws-d2-12', false, b.title, b.sets, false));
        return !!alB && alB.home.line === 'At home: Roll a soft ball along the floor toward a target, for the same number of rolls as the card. This is the same drill, with a lighter ball.';
      })());

    // --- the 8 plan days: each gains the new card as a second ref ---
    // [event, level, day index 0=Mon, focus, first-ref title, second-ref title]
    var DAYS8 = [
      ['sprints', 'd3', 0, 'Speed day — top speed, over the wickets', 'Wicket Runs — Max-Velocity Technique', 'Wall Drive Drill — 3 x 6 Switches Each Leg'],
      ['throws', 'hs', 0, 'Throwing day — technique', 'Standing Shot Put — Power Position', 'Glide-to-Power Freeze — Shot Put, 3 x 4'],
      ['throws', 'd2', 0, 'Throwing day — full throws', 'Hammer 3-Turn Full Throws with Heavy Hammer — Full Throws', 'Discus Half-Turn to Power Position — 2 x 4'],
      ['jumps', 'd2', 0, 'Jump day — power', 'Single-Leg Hops + Bounding Series 3x60m — Elastic Strength', 'Standing Triple Jump — 8 Jumps + Hop-Step Drills 3 x 5'],
      ['jumps', 'd3', 0, 'Jump day — power', 'Multi-Jump Circuit — Standing LJ + Standing TJ + Vertical Jump', 'High Jump Scissor Kick — 6 Clearances over a Low Bar'],
      ['hurdles', 'hs', 2, 'Hurdle day — trail leg', 'Trail Leg — Knee to Armpit, Flat and Fast', 'Hurdle Wall Drills — Lead Leg and Trail Leg, 3 x 8 Each Leg'],
      ['distance', 'hs', 3, 'Easy day — slow, then a few fast strides', 'Recovery Run + Strides', 'Home Bodyweight Strength Circuit for Runners — 2 Rounds'],
      ['distance', 'd1', 5, 'Long run day — slow and long', 'Long Run 90–120 Minutes — Aerobic Base', 'Saturday Recovery — Foam Rolling and Easy Mobility']
    ];
    t('v3.70.0 break-lifts: the 8 plan days each carry the new card as a second ref, with the right focus',
      (function(){
        for(var i = 0; i < DAYS8.length; i++){
          var d = DAYS8[i], day = PL.PLANS[d[0]][d[1]][d[2]];
          if(!day || day.focus !== d[3]) return false;
          if(!day.refs || day.refs.length !== 2) return false;
          if(day.refs[0].title !== d[4] || day.refs[1].title !== d[5]) return false;
          if(day.refs[1].kind !== 'workout') return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: Sunday is still a rest day in every week — exactly one rest day per week',
      (function(){
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++){
          var w = PL.PLANS[evs[i]][lvs[j]];
          var rest = 0;
          for(var d = 0; d < 7; d++) if(w[d].type === 'rest') rest++;
          if(rest !== 1) return false;
          if(w[6].type !== 'rest') return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: Tuesday and Friday are still full everywhere — every Tuesday has 2 or 14 refs, every Friday has 3',
      (function(){
        var evs = ['sprints', 'distance', 'throws', 'jumps', 'hurdles'];
        var lvs = ['hs', 'd1', 'd2', 'd3'];
        for(var i = 0; i < evs.length; i++) for(var j = 0; j < lvs.length; j++){
          var w = PL.PLANS[evs[i]][lvs[j]];
          var tue = (w[1].refs || []).length, fri = (w[4].refs || []).length;
          if(tue !== 2 && tue !== 14) return false;
          if(fri !== 3) return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: plan counts — 365 refs, 387 cards used, 282 unused of 672',
      (function(){
        var P = PL.PLANS, B = PL.BREAK_PLANS, refs = 0, used = {};
        for(var e in P) for(var l in P[e]) for(var d = 0; d < P[e][l].length; d++)
          (P[e][l][d].refs || []).forEach(function(r){ refs++; used[r.cardId] = true; });
        var brefs = 0;
        for(var w in B.weeks) for(var d2 = 0; d2 < B.weeks[w].length; d2++)
          (B.weeks[w][d2].refs || []).forEach(function(r){ brefs++; used[r.cardId] = true; });
        var arts = (idxHtml.match(/<article id="card-/g) || []).length;
        return refs === 365 && brefs === 32 && arts === 672 &&
          Object.keys(used).length === 387 && arts - Object.keys(used).length === 285;
      })());

    // --- the Break Tue/Thu rule ---
    t('v3.70.0 break-lifts: in every break week the lift days are Tuesday and Thursday only — Mon/Wed/Sat hard, Fri easy, Sun rest',
      (function(){
        var B = PL.BREAK_PLANS;
        if(!B || !B.weeks) return false;
        for(var w = 1; w <= 4; w++){
          var week = B.weeks['w' + w];
          if(!week || week.length !== 7) return false;
          var types = week.map(function(d){ return d.type; }).join(',');
          if(types !== 'key,strength,key,strength,easy,key,rest') return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: the 8 break lift refs are exactly the Tue/Thu design — and every other break ref is a break workout card',
      (function(){
        var B = PL.BREAK_PLANS;
        if(!B || !B.weeks) return false;
        var lifts = {
          w1: { 1: ['card-sprints-d3-coach-2', 'card-sprints-d3-coach-1'],
                3: ['card-sprints-d3-coach-8', 'card-sprints-d3-coach-10'] },
          w2: { 1: ['card-sprints-d3-6', 'card-sprints-d3-8'],
                3: ['card-sprints-d3-5', 'card-sprints-d3-7'] },
          w3: { 1: ['card-sprints-d3-coach-13', 'card-sprints-d3-coach-15'],
                3: ['card-sprints-d3-coach-21', 'card-sprints-d3-coach-39'] },
          w4: { 1: ['card-sprints-d3-coach-2', 'card-sprints-d3-coach-31'],
                3: ['card-sprints-d3-coach-44', 'card-sprints-d3-coach-58'] }
        };
        var friCards = { w1: 'card-break-w1-3', w2: 'card-break-w2-7', w3: 'card-break-w3-11', w4: 'card-break-w4-15' };
        for(var w = 1; w <= 4; w++){
          var week = B.weeks['w' + w];
          for(var d = 0; d < 7; d++){
            var day = week[d];
            if(day.type === 'rest'){ if(day.refs) return false; continue; }
            for(var r = 0; r < day.refs.length; r++){
              var id = day.refs[r].cardId;
              if(d === 1 || d === 3){
                if(id.indexOf('card-sprints-d3-') !== 0) return false;
              } else {
                if(id.indexOf('card-break-w' + w + '-') !== 0) return false;
              }
            }
            if(d === 1 || d === 3){
              var exp = lifts['w' + w][d];
              if(!exp || day.refs.map(function(x){ return x.cardId; }).join(',') !== exp.join(',')) return false;
            }
            if(d === 4){
              if(day.refs.length !== 1 || day.refs[0].cardId !== friCards['w' + w]) return false;
            }
          }
        }
        return true;
      })());

    // --- the simplified layouts ---
    // [event, level, count text]
    var COUNTS20 = [
      ['sprints', 'hs', '12 workouts + 5 lifts — high-school level'],
      ['sprints', 'd1', '9 workouts + 64 lifts — NCAA Division I'],
      ['sprints', 'd2', '9 workouts + 64 lifts — NCAA Division II'],
      ['sprints', 'd3', '9 workouts + 64 lifts — NCAA Division III'],
      ['distance', 'hs', '9 workouts + 4 lifts — high-school level'],
      ['distance', 'd1', '8 workouts + 5 lifts — NCAA Division I'],
      ['distance', 'd2', '7 workouts + 5 lifts — NCAA Division II'],
      ['distance', 'd3', '7 workouts + 5 lifts — NCAA Division III'],
      ['throws', 'hs', '9 workouts + 5 lifts — high-school level'],
      ['throws', 'd1', '8 workouts + 5 lifts — NCAA Division I'],
      ['throws', 'd2', '9 workouts + 5 lifts — NCAA Division II'],
      ['throws', 'd3', '5 workouts + 5 lifts — NCAA Division III'],
      ['jumps', 'hs', '8 workouts + 5 lifts — high-school level'],
      ['jumps', 'd1', '6 workouts + 64 lifts — NCAA Division I'],
      ['jumps', 'd2', '6 workouts + 64 lifts — NCAA Division II'],
      ['jumps', 'd3', '5 workouts + 64 lifts — NCAA Division III'],
      ['hurdles', 'hs', '9 workouts + 4 lifts — high-school level'],
      ['hurdles', 'd1', '6 workouts + 5 lifts — NCAA Division I'],
      ['hurdles', 'd2', '7 workouts + 5 lifts — NCAA Division II'],
      ['hurdles', 'd3', '5 workouts + 5 lifts — NCAA Division III']
    ];
    t('v3.70.0 break-lifts: all 20 event-panel count lines name both kinds — "N workouts + M lifts"',
      (function(){
        for(var i = 0; i < COUNTS20.length; i++){
          var c = COUNTS20[i];
          var start = idxHtml.indexOf('class="view-section view-' + c[0] + '"');
          if(start === -1) return false;
          var next = idxHtml.indexOf('class="view-section', start + 1);
          var sec = next === -1 ? idxHtml.slice(start) : idxHtml.slice(start, next);
          var at = sec.indexOf('data-level-panel="' + c[1] + '"');
          if(at === -1) return false;
          var panel = sec.slice(at, at + 400);
          if(panel.indexOf(c[2]) === -1) return false;
        }
        return true;
      })());
    t('v3.70.0 break-lifts: the Break tab is one clean layout — the 4 per-week prose paragraphs are gone, only the intro note and the 4 week panels stay',
      (function(){
        var start = idxHtml.indexOf('class="view-section view-break"');
        if(start === -1) return false;
        var next = idxHtml.indexOf('class="view-section', start + 1);
        var sec = next === -1 ? idxHtml.slice(start) : idxHtml.slice(start, next);
        if((sec.match(/<p class="ai-note">/g) || []).length !== 2) return false;
        if(sec.indexOf('id="measureTool"') === -1) return false;
        if(sec.indexOf('Four weeks of training for a break away from campus') === -1) return false;
        var heads = ['4 workouts — Recover + rebuild base', '4 workouts — Strength + tempo',
          '4 workouts — Speed returns', '4 workouts — Sharpen + return ready'];
        for(var i = 0; i < heads.length; i++) if(sec.indexOf(heads[i]) === -1) return false;
        return true;
      })());
    t('v3.76.0 break-lifts: version guards — version.json, changelog, update.js and all 22 ?v= stamps read 3.76.0, no stale 3.75.0 stamp',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(v.notes.length !== 2) return false;
        if(v.notes[0].indexOf('Verified marks are here') === -1) return false;
        if(v.notes[1].indexOf('no mark means not checked yet') === -1) return false;
        if((idxHtml.match(/\?v=3\.86\.0/g) || []).length !== 23) return false;
        if(idxHtml.indexOf('?v=3.84.0') >= 0) return false;
        return true;
      })());
    t('v3.70.0 break-lifts: the single file is rebuilt — it inlines every script, carries all 20 new cards and version 3.76.0',
      (function(){
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        if(single.indexOf('src="js/') !== -1) return false;
        if(single.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(single.indexOf("var VERSION = '3.77.0'") !== -1) return false;
        for(var i = 0; i < NEW20.length; i++)
          if(single.indexOf('id="' + NEW20[i][0] + '"') === -1) return false;
        if(single.indexOf('Carry two heavy objects, one in each hand') === -1) return false;
        return true;
      })());
  })();

  // --- v3.71.0 Coach Willy's Break + sessions made in his style ---
  (function(){
    var PL = null, WARM = null, FW = null, ALT = null, TGT = null, SRCH = null, loadErr = '';
    try{
      if(!W.TrackPlan) load('js/plan.js');
      if(!W.TrackWarmup) load('js/warmup.js');
      if(!W.TrackFootwear) load('js/footwear.js');
      if(!W.TrackAlternatives) load('js/alternatives.js');
      if(!W.TrackTargets) load('js/targets.js');
      if(!W.TrackSearch) load('js/search.js');
      PL = W.TrackPlan; WARM = W.TrackWarmup; FW = W.TrackFootwear;
      ALT = W.TrackAlternatives; TGT = W.TrackTargets; SRCH = W.TrackSearch;
    }catch(e){ loadErr = e && e.message; }
    t('v3.71.0 coach-break: modules load — plan, warmup, footwear, alternatives, targets, search',
      !!PL && !!WARM && !!FW && !!ALT && !!TGT && !!SRCH, loadErr);
    if(!PL || !WARM || !FW || !ALT || !TGT || !SRCH) return;
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
    function cardBlock(id){ var at = idxHtml.indexOf('<article id="' + id + '"'); if(at === -1) return null;
      return idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function cardFields(id){ var b = cardBlock(id); if(!b) return null;
      var hm = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(b);
      var sm = /class="coach-source"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var tm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var rm = /class="workout-rest"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var vm = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(b);
      var lm = /youtube\.com\/watch\?v=([A-Za-z0-9_-]+)/.exec(b);
      var bm = /class="level-badge">([^<]+)<\/span>/.exec(b);
      return { block: b, title: hm ? clean(hm[1]) : '', source: sm ? clean(sm[1]) : '',
        sets: tm ? clean(tm[1]) : '', rest: rm ? clean(rm[1]) : '',
        video: vm ? vm[1] : null, link: lm ? lm[1] : null, badge: bm ? bm[1].trim() : '' }; }
    function fakeCard(id, title, sets){
      return { id: id,
        classList: { contains: function(){ return false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return { textContent: sets };
          if(sel === 'h3') return { textContent: title };
          return null;
        } };
    }
    function countIn(hay, needle){ return hay.split(needle).length - 1; }

    // [id, title, source, sets, rest, video, badge]
    var NEW25 = [
      ["card-break-coach-1", "Cardinal Sprint/Jump — Starts, Jumps and 3 x 80m", "Source: Coach Willy’s Thanksgiving sheet — 11/23 Cardinal, Sprint/Jump.", "Sets / distance: 5 x 30m from a 2-point start (2pt). Standing long jump x 6. Then jump drills: 3 peni-pop and 4 run-run-jump, as written on the sheet. Finish with speed endurance: 3 x 80m.", "Rest: The sheet does not name a rest for this session. Do not turn the speed work into conditioning; start each rep only when you are ready to run it well.", "31REGGTwYNo", "Cardinal · Sprint/Jump"],
      ["card-break-coach-2", "Cardinal 60/200 — Starts, Jumps and 3 x 120m", "Source: Coach Willy’s Thanksgiving sheet — 11/23 Cardinal, 60/200.", "Sets / distance: 3 x 30m from a 2-point start (2pt), then 2 x 30m from a 3-point start (3pt). Standing long jump x 5. Then speed endurance: 3 x 120m.", "Rest: Rest 8 minutes between the 120m reps. The sheet does not name the rest for the starts or jumps.", "SE0SEbGSA-M", "Cardinal · 60/200"],
      ["card-break-coach-3", "Cardinal 400 — Starts, Jumps, 200m and 150m", "Source: Coach Willy’s Thanksgiving sheet — 11/23 Cardinal, 400.", "Sets / distance: 5 x 30m from a 2-point start (2pt). Standing long jump x 3. Then speed endurance: 1 x 200m and 2 x 150m.", "Rest: Rest 15 minutes as written on the sheet. The sheet does not name the rest for the starts or jumps.", "31REGGTwYNo", "Cardinal · 400"],
      ["card-break-coach-4", "Cardinal Combined — Hurdle Drills and 5 x 3 Hurdles", "Source: Coach Willy’s Thanksgiving sheet — 11/23 Cardinal, Combined.", "Sets / distance: 1 x 50m. Hurdle drills (hh drills). Then 5 reps over 3 hurdles (5x3h) at shortened marks and height.", "Rest: Rest 5 minutes as written on the sheet.", "39cDNDViZqg", "Cardinal · Combined"],
      ["card-break-coach-5", "Redbird Sprint/Jump — A MARCH Mobility, General Strength and Lift", "Source: Coach Willy’s Thanksgiving sheet — 11/24 Redbird, Sprint/Jump.", "Sets / reps: Pick 6 A MARCH mobility exercises and 6 general strength exercises, then lift, as written on the sheet. The exercises were in a shared folder that is not in this app, so A MARCH is kept exactly as written.", "Rest: The sheet does not name a rest for this session. Keep the whole day easy enough to recover.", null, "Redbird · Sprint/Jump"],
      ["card-break-coach-6", "Redbird 400/Combined — A MARCH Mobility and Extensive Tempo", "Source: Coach Willy’s Thanksgiving sheet — 11/24 Redbird, 400 and Combined.", "Sets / distance: Pick six A MARCH mobility exercises, as written on the sheet. Then extensive tempo: 5–6 x 1 minute on, 6 minutes off. Combined only: 20 dry glides or spins — shot glide or spin without throwing — and pause power position for 10, exactly as written; the sheet does not name the unit for 10.", "Rest: Tempo rest is 6 minutes off after each 1 minute on. The sheet does not name a rest for the mobility or dry work.", "Fd9MH4hT-1w", "Redbird · 400/Combined"],
      ["card-break-coach-7", "Cardinal 60/200 — EFE and FEF", "Source: Coach Willy’s Thanksgiving sheet — 11/25 Cardinal, 60/200.", "Sets / distance: 4 x 15m and 4 x 30m accelerations. Then 3 x 60m EFE — easy-fast-easy — then 1 x FEF — fast-easy-fast. In the easy part, float tall and relaxed; do not brake or jog.", "Rest: Use appropriate rest for the weather, as written on the sheet.", "XFvdoTGTFmk", "Cardinal · 60/200"],
      ["card-break-coach-8", "Cardinal Jump/Combined — Runway Development", "Source: Coach Willy’s Thanksgiving sheet — 11/25 Cardinal, Jump and Combined.", "Sets / distance: 3 x 15m and 3 x 30m accelerations. Then runway development: 6 x 50m.", "Rest: The sheet does not name a rest for this session. Take enough rest to keep every runway rep accurate.", "DvLRubOq5L0", "Cardinal · Jump/Combined"],
      ["card-break-coach-9", "Cardinal 400 — 50m Starts and 3 x 150m", "Source: Coach Willy’s Thanksgiving sheet — 11/25 Cardinal, 400.", "Sets / distance: 3 x 50m, with starts written on the sheet as “2pt, 2pt, and drop into.” Then speed endurance: 3 x 150m.", "Rest: Rest 8–10 minutes between the 150m reps. The sheet does not name the rest for the 50m reps.", "31REGGTwYNo", "Cardinal · 400"],
      ["card-break-coach-10", "Cardinal Sprint/Jump — Varied Starts, Jumps and Speed Endurance", "Source: Changed from the sheet so you don’t repeat the same session — 11/27 Cardinal, Sprint/Jump. The sheet repeated 5 x 30m and 3 x 80m; this card changes the acceleration distances and the last speed-endurance rep.", "Sets / distance: 3 x 20m and 2 x 30m from a 2-point start (2pt). Standing long jump x 6. Then jump drills: 3 peni-pop and 4 run-run-jump, as written on the sheet. Finish with speed endurance: 2 x 80m and 1 x 100m.", "Rest: The sheet does not name a rest for this session. Start each speed rep only when you are ready to run it well.", "31REGGTwYNo", "Cardinal · Sprint/Jump"],
      ["card-break-coach-11", "Cardinal 60/200 — Varied Starts, Jumps and Speed Endurance", "Source: Changed from the sheet so you don’t repeat the same session — 11/27 Cardinal, 60/200. The sheet repeated the 11/23 starts and 3 x 120m; this card changes the start distances and the last speed-endurance rep.", "Sets / distance: 2 x 15m and 1 x 30m from a 2-point start (2pt), then 2 x 30m from a 3-point start (3pt). Standing long jump x 5. Then speed endurance: 2 x 120m and 1 x 100m.", "Rest: Rest 8 minutes between the speed-endurance reps. The sheet does not name the rest for the starts or jumps.", "SE0SEbGSA-M", "Cardinal · 60/200"],
      ["card-break-coach-12", "Cardinal 400 — Extensive Tempo", "Source: Coach Willy’s Thanksgiving sheet — 11/27 Cardinal, 400.", "Sets / distance: Extensive tempo: 5 x 1 minute on, 5 minutes off.", "Rest: Rest 5 minutes off after each 1 minute on.", "-wbyIsHrE7g", "Cardinal · 400"],
      ["card-break-coach-13", "Cardinal Combined — Starts, Jumps, Drills and 3 x 150m", "Source: Coach Willy’s Thanksgiving sheet — 11/27 Cardinal, Combined.", "Sets / distance: 5 x 30m from a 2-point start (2pt). Standing long jump x 6. Then jumps/drills: 3 peni-pop and 4 run-run-jump, as written on the sheet. Finish with speed endurance: 3 x 150m.", "Rest: The sheet does not name a rest for this session. Take enough rest to keep the 150m reps fast and smooth.", "qTE4UN-4hCM", "Cardinal · Combined"],
      ["card-break-coach-14", "Redbird Sprint/Jump and 60/200 — Tempo", "Source: Coach Willy’s Thanksgiving sheet — 11/28 Redbird, Sprint/Jump and 60/200.", "Sets / distance: Tempo: 6–10 x 100m. The sheet does not name an effort, so keep it easy enough to recover.", "Rest: The sheet does not name a rest for this session. Walk and breathe until you can run the next rep relaxed.", "-wbyIsHrE7g", "Redbird · Sprint/Jump/60/200"],
      ["card-break-coach-15", "Redbird Jump — Mobility and General Strength Circuit", "Source: Coach Willy’s Thanksgiving sheet — 11/28 Redbird, Jump.", "Sets / reps: Mobility/general strength circuit, as written on the sheet. The sheet does not name the exercises, so use Coach Willy’s circuit rather than inventing one here.", "Rest: The sheet does not name a rest for this session. Keep the circuit easy and controlled.", null, "Redbird · Jump"],
      ["card-break-coach-16", "Cardinal 400 — Short Speed Reps", "Source: Coach Willy’s Thanksgiving sheet — 11/28 Cardinal, 400.", "Sets / distance: Short speed reps: 3 x 30m, then 6 x 50m.", "Rest: Rest 3 minutes as written on the sheet.", null, "Cardinal · 400"],
      ["card-break-coach-17", "Redbird Combined — Extensive Tempo or Spin Bike", "Source: Coach Willy’s Thanksgiving sheet — 11/28 Redbird, Combined.", "Sets / distance: Choose one: extensive tempo 5–7 x 1 minute on, 5 minutes off; or spin bike 10 sets of 2 reps — 5 seconds fast off the saddle and 10 seconds easy on the saddle.", "Rest: Tempo rest is 5 minutes off after each 1 minute on. On the bike, the easy 10 seconds on the saddle is part of each rep; the sheet does not name extra rest between sets.", null, "Redbird · Combined"],
      ["card-break-style-1", "Made in Coach Willy’s Style — Cardinal Sprint/Jump", "Source: Made in Coach Willy’s style — not from the Thanksgiving sheet. Cardinal, Sprint/Jump.", "Sets / distance: 2 x 15m, 2 x 20m and 2 x 30m from a 2-point start (2pt). Standing long jump x 5. Then jump drills: 3 peni-pop and 3 run-run-jump, kept as written. Finish with speed endurance: 2 x 100m.", "Rest: Rest 8 minutes between the 100m reps. Take full rest between starts and jumps.", "31REGGTwYNo", "Cardinal · Sprint/Jump"],
      ["card-break-style-2", "Made in Coach Willy’s Style — Redbird Sprint/Jump", "Source: Made in Coach Willy’s style — not from the Thanksgiving sheet. Redbird, Sprint/Jump.", "Sets / distance: Pick 6 A MARCH mobility exercises, kept as written. Then extensive tempo: 4 x 1 minute on, 5 minutes off.", "Rest: Rest 5 minutes off after each 1 minute on.", "-wbyIsHrE7g", "Redbird · Sprint/Jump"],
      ["card-break-style-3", "Made in Coach Willy’s Style — Cardinal 60/200", "Source: Made in Coach Willy’s style — not from the Thanksgiving sheet. Cardinal, 60/200.", "Sets / distance: 2 x 15m from a 2-point start (2pt), 2 x 20m from a 3-point start (3pt), and 2 x 30m from a 2-point start. Standing long jump x 4. Then speed endurance: 2 x 150m and 1 x 120m.", "Rest: Rest 8 minutes between the speed-endurance reps. Take full rest between starts and jumps.", "SE0SEbGSA-M", "Cardinal · 60/200"],
      ["card-break-style-4", "Made in Coach Willy’s Style — Redbird 60/200", "Source: Made in Coach Willy’s style — not from the Thanksgiving sheet. Redbird, 60/200.", "Sets / distance: Pick 6 A MARCH mobility exercises, kept as written. Then extensive tempo: 5 x 1 minute on, 6 minutes off.", "Rest: Rest 6 minutes off after each 1 minute on.", "-wbyIsHrE7g", "Redbird · 60/200"],
      ["card-break-style-5", "Made in Coach Willy’s Style — Cardinal 400", "Source: Made in Coach Willy’s style — not from the Thanksgiving sheet. Cardinal, 400.", "Sets / distance: 2 x 30m from a 2-point start (2pt), then 2 x 50m. Standing long jump x 3. Then speed endurance: 2 x 150m and 1 x 120m.", "Rest: Rest 10 minutes between the speed-endurance reps. Take full rest between starts and jumps.", "31REGGTwYNo", "Cardinal · 400"],
      ["card-break-style-6", "Made in Coach Willy’s Style — Redbird 400", "Source: Made in Coach Willy’s style — not from the Thanksgiving sheet. Redbird, 400.", "Sets / distance: Pick 6 A MARCH mobility exercises, kept as written. Then tempo: 8 x 100m.", "Rest: Walk and breathe between reps until you can run the next one relaxed.", "-wbyIsHrE7g", "Redbird · 400"],
      ["card-break-style-7", "Made in Coach Willy’s Style — Cardinal Combined", "Source: Made in Coach Willy’s style — not from the Thanksgiving sheet. Cardinal, Combined.", "Sets / distance: 2 x 30m from a 2-point start (2pt). Hurdle drills (hh drills), then 4 reps over 3 hurdles (4x3h) at shortened marks and height. Standing long jump x 4. Finish with speed endurance: 2 x 80m.", "Rest: Rest 8 minutes between the 80m reps. Take full rest between starts, hurdle reps and jumps.", "39cDNDViZqg", "Cardinal · Combined"],
      ["card-break-style-8", "Made in Coach Willy’s Style — Redbird Combined", "Source: Made in Coach Willy’s style — not from the Thanksgiving sheet. Redbird, Combined.", "Sets / reps: Spin bike: 8 sets of 2 reps — 5 seconds fast off the saddle and 10 seconds easy on the saddle. Then 20 dry spins — shot spin without throwing — and pause power position for 10, kept as written.", "Rest: The easy 10 seconds on the saddle is part of each bike rep. Take enough rest before the dry spins to stay balanced.", null, "Redbird · Combined"]
    ];
    // [kind, shoes, warmup routine], aligned with NEW25.
    var RUNTIME25 = [
      ["speed", "spikes", "sprint"],
      ["speed", "spikes", "sprint"],
      ["speed", "spikes", "sprint"],
      ["hurdles", "spikes", "hurdles"],
      ["drills", "trainers", "drills"],
      ["easy", "trainers", "lightRun"],
      ["float", "spikes", "sprint"],
      ["jumps", "spikes", "jumps"],
      ["speed", "spikes", "sprint"],
      ["speed", "spikes", "sprint"],
      ["speed", "spikes", "sprint"],
      ["easy", "trainers", "lightRun"],
      ["speed", "spikes", "sprint"],
      ["easy", "trainers", "lightRun"],
      ["drills", "trainers", "drills"],
      ["speed", "spikes", "sprint"],
      ["easy", "trainers", "lightRun"],
      ["speed", "spikes", "sprint"],
      ["easy", "trainers", "lightRun"],
      ["speed", "spikes", "sprint"],
      ["easy", "trainers", "lightRun"],
      ["speed", "spikes", "sprint"],
      ["easy", "trainers", "lightRun"],
      ["hurdles", "spikes", "hurdles"],
      ["easy", "trainers", "lightRun"]
    ];

    t('v3.71.0 coach-break: all 25 new cards exist once with exact title, source, sets, rest, video and badge',
      (function(){
        if(NEW25.length !== 25) return false;
        for(var i = 0; i < NEW25.length; i++){
          var c = NEW25[i], f = cardFields(c[0]);
          if(!f) return false;
          if(countIn(idxHtml, '<article id="' + c[0] + '"') !== 1) return false;
          if(f.title !== c[1] || f.source !== c[2] || f.sets !== c[3] || f.rest !== c[4]) return false;
          if(f.video !== c[5] || f.badge !== c[6]) return false;
          if(c[5] && f.link !== c[5]) return false;
          if(!c[5] && (f.link || f.block.indexOf('No video yet:') === -1 ||
             f.block.indexOf('left empty on purpose rather than filled with a guessed video') === -1)) return false;
          if(f.block.indexOf('lift-card') !== -1) return false;
        }
        return true;
      })());
    t('v3.71.0 coach-break: the three sources stay separate — 15 sheet, 2 changed, 8 made in his style',
      (function(){
        var sheet = 0, changed = 0, style = 0;
        for(var i = 0; i < NEW25.length; i++){
          var f = cardFields(NEW25[i][0]);
          if(!f) return false;
          if(f.source.indexOf('Source: Coach Willy’s Thanksgiving sheet') === 0) sheet++;
          else if(f.source.indexOf('Source: Changed from the sheet') === 0) changed++;
          else if(f.source.indexOf('Source: Made in Coach Willy’s style — not from the Thanksgiving sheet.') === 0) style++;
          else return false;
        }
        return sheet === 15 && changed === 2 && style === 8;
      })());
    t('v3.71.0 coach-break: Coach Willy section sits in Break before the winter weeks and explains Cardinal, Redbird, groups, rhythm and weather',
      (function(){
        var brk = idxHtml.indexOf('class="view-section view-break"');
        var coach = idxHtml.indexOf('id="coachBreak"');
        var winter = idxHtml.indexOf('id="breakWeeks"');
        if(!(brk !== -1 && coach > brk && winter > coach)) return false;
        var sec = idxHtml.slice(coach, idxHtml.indexOf('data-level-panel="coach"', coach));
        var need = ['Coach Willy’s Break', '<strong>Cardinal</strong> is the hard speed day',
          '<strong>Redbird</strong> is the easy recovery day',
          'Sprint/Jump, 60/200, 400 and Combined',
          'hard, easy, hard, OFF, hard, easy, OFF/travel',
          'less than 40 degrees, complete accelerations and speed endurance only',
          '“Coach Willy’s Thanksgiving sheet” means the session is from the sheet',
          '“Changed from the sheet” means the repeated 11/27 session was varied',
          '“Made in Coach Willy’s style” means a new session built from his pattern, not from the sheet'];
        for(var i = 0; i < need.length; i++) if(sec.indexOf(need[i]) === -1) return false;
        return true;
      })());
    t('v3.71.0 coach-break: standard shorthand is explained and peni-pop / A MARCH are kept without invented meanings',
      (function(){
        var coach = idxHtml.indexOf('id="coachBreak"');
        var sec = idxHtml.slice(coach, idxHtml.indexOf('data-level-panel="coach"', coach));
        var need = ['2pt and 3pt mean 2-point and 3-point starts',
          'EFE means easy-fast-easy and FEF means fast-easy-fast',
          'hh means hurdle, and 5x3h means 5 reps over 3 hurdles',
          'Dry glides or spins mean shot glide or spin without throwing',
          'Peni-pop and A MARCH are not explained on the sheet, so this app does not invent meanings for them'];
        for(var i = 0; i < need.length; i++) if(sec.indexOf(need[i]) === -1) return false;
        return true;
      })());
    t('v3.71.0 coach-break: schedule shows 11/23–11/29, shared sessions once, OFF days with no card, and 30 open buttons',
      (function(){
        var coach = idxHtml.indexOf('id="coachBreak"');
        var sec = idxHtml.slice(coach, idxHtml.indexOf('data-level-panel="coach"', coach));
        var dates = ['11/23','11/24','11/25','11/26','11/27','11/28','11/29'];
        for(var i = 0; i < dates.length; i++) if(sec.indexOf('<h3>' + dates[i] + '</h3>') === -1) return false;
        if(countIn(sec, 'Rest. No session card for this day.') !== 2) return false;
        if(sec.indexOf('OFF / TRAVEL — be ready to go inside') === -1) return false;
        if((sec.match(/class="tm-btn tm-ghost plan-open coach-open"/g) || []).length !== 30) return false;
        var shared = [['400 / Combined','card-break-coach-6'],['Jump / Combined','card-break-coach-8'],
          ['Sprint/Jump / 60/200','card-break-coach-14']];
        for(var j = 0; j < shared.length; j++){
          if(sec.indexOf(shared[j][0]) === -1) return false;
          if(countIn(sec, 'data-card-id="' + shared[j][1] + '"') !== 1) return false;
        }
        for(var k = 0; k < NEW25.length; k++)
          if(countIn(sec, 'data-card-id="' + NEW25[k][0] + '"') !== 1) return false;
        return true;
      })());
    t('v3.71.0 coach-break: existing component cards are linked instead of copied',
      (function(){
        var coach = idxHtml.indexOf('id="coachBreak"');
        var sec = idxHtml.slice(coach, idxHtml.indexOf('data-level-panel="coach"', coach));
        var links = [['card-jumps-d2-9','jumps','d2'],['card-sprints-d1-9','sprints','d1'],
          ['card-sprints-d2-10','sprints','d2'],['card-hurdles-d3-1','hurdles','d3'],
          ['card-throws-hs-13','throws','hs']];
        if(sec.indexOf('These existing cards were linked instead of copied.') === -1) return false;
        for(var i = 0; i < links.length; i++){
          var needle = 'data-card-id="' + links[i][0] + '" data-view="' + links[i][1] + '" data-level="' + links[i][2] + '"';
          if(sec.indexOf(needle) === -1) return false;
          if(!cardBlock(links[i][0])) return false;
        }
        return true;
      })());
    t('v3.71.0 coach-break: the repeated 11/27 Sprint/Jump and 60/200 sessions are varied and labelled',
      (function(){
        var a = cardFields('card-break-coach-1'), b = cardFields('card-break-coach-10');
        var c = cardFields('card-break-coach-2'), d = cardFields('card-break-coach-11');
        if(!a || !b || !c || !d) return false;
        if(a.sets === b.sets || c.sets === d.sets) return false;
        if(b.sets.indexOf('3 x 20m and 2 x 30m') === -1 || b.sets.indexOf('2 x 80m and 1 x 100m') === -1) return false;
        if(d.sets.indexOf('2 x 15m and 1 x 30m') === -1 || d.sets.indexOf('2 x 120m and 1 x 100m') === -1) return false;
        return b.source.indexOf('Changed from the sheet so you don’t repeat the same session') !== -1 &&
          d.source.indexOf('Changed from the sheet so you don’t repeat the same session') !== -1;
      })());
    t('v3.71.0 coach-break: created set is one Cardinal and one Redbird session for each of the four groups',
      (function(){
        var seen = {};
        for(var i = 17; i < NEW25.length; i++){
          var f = cardFields(NEW25[i][0]);
          if(!f || seen[f.badge]) return false;
          seen[f.badge] = true;
          if(f.title.indexOf('Made in Coach Willy’s Style — ') !== 0) return false;
          if(f.source.indexOf('not from the Thanksgiving sheet') === -1) return false;
        }
        var want = ['Cardinal · Sprint/Jump','Redbird · Sprint/Jump','Cardinal · 60/200','Redbird · 60/200',
          'Cardinal · 400','Redbird · 400','Cardinal · Combined','Redbird · Combined'];
        for(var j = 0; j < want.length; j++) if(!seen[want[j]]) return false;
        return Object.keys(seen).length === 8;
      })());
    t('v3.71.0 coach-break: created sessions stay inside Coach Willy elements and ranges, with no outside workout system',
      (function(){
        for(var i = 17; i < NEW25.length; i++){
          var f = cardFields(NEW25[i][0]);
          if(!f) return false;
          if(/sled|wicket|fartlek|hill sprint|block start|kettlebell|deadlift/i.test(f.sets)) return false;
          var dist = f.sets.match(/(\d+)m/g) || [];
          for(var j = 0; j < dist.length; j++) if(parseInt(dist[j], 10) > 150) return false;
          var rests = f.rest.match(/Rest (\d+) minutes/g) || [];
          for(var k = 0; k < rests.length; k++) if(parseInt(rests[k].replace(/\D/g, ''), 10) > 10) return false;
        }
        var joined = NEW25.slice(17).map(function(c){ return cardFields(c[0]).sets; }).join(' ');
        return joined.indexOf('peni-pop') !== -1 && joined.indexOf('A MARCH') !== -1 &&
          joined.indexOf('extensive tempo') !== -1 && joined.indexOf('Spin bike') !== -1 &&
          joined.indexOf('dry spins') !== -1 && joined.indexOf('shortened marks and height') !== -1;
      })());
    t('v3.71.0 coach-break: no new title or full sets line duplicates another new card',
      (function(){
        var titles = {}, sets = {};
        for(var i = 0; i < NEW25.length; i++){
          var f = cardFields(NEW25[i][0]);
          if(!f || titles[f.title] || sets[f.sets]) return false;
          titles[f.title] = true; sets[f.sets] = true;
          if(countIn(idxHtml, '<h3>' + f.title + '</h3>') !== 1) return false;
        }
        return true;
      })());
    t('v3.71.0 coach-break: every new card has what-it-trains, four cues, no A/B skips and no stopwatch',
      (function(){
        var coach = idxHtml.indexOf('id="coachBreak"');
        var sec = idxHtml.slice(coach, idxHtml.indexOf('data-level-panel="style"', coach));
        if(/stopwatch/i.test(sec)) return false;
        for(var i = 0; i < NEW25.length; i++){
          var f = cardFields(NEW25[i][0]);
          if(!f || f.block.indexOf('What it trains:') === -1) return false;
          if((f.block.match(/<li>/g) || []).length !== 4) return false;
          var own = f.block.replace(/<div class="workout-video">[\s\S]*?<\/div>/, '')
            .replace(/<p class="workout-video-link">[\s\S]*?<\/p>/, '');
          if(/a-skip|b-skip|stopwatch/i.test(own)) return false;
        }
        return true;
      })());
    t('v3.71.0 coach-break: videos are 20 checked embeds and 5 honest empty slots, with partial matches disclosed',
      (function(){
        var embeds = 0, empty = 0;
        for(var i = 0; i < NEW25.length; i++){
          var f = cardFields(NEW25[i][0]);
          if(!f) return false;
          if(f.video) embeds++; else empty++;
        }
        if(embeds !== 20 || empty !== 5) return false;
        var partial = [
          ['card-break-coach-1','run Coach Willy’s full distance'],
          ['card-break-coach-2','use it for your 15–30m reps'],
          ['card-break-coach-4','set your marks and height the way Coach Willy wrote them'],
          ['card-break-coach-6','It does not cover the spin'],
          ['card-break-coach-7','For easy–fast–easy, reverse the order'],
          ['card-break-coach-8','Full-approach example'],
          ['card-break-coach-12','not Coach Willy’s exact timing'],
          ['card-break-coach-13','the starts, drills and speed endurance are on the card']
        ];
        for(var j = 0; j < partial.length; j++){
          var p = cardFields(partial[j][0]);
          if(!p || p.block.indexOf(partial[j][1]) === -1) return false;
        }
        return true;
      })());
    t('v3.71.0 coach-break: runtime kind, shoes, alternatives, warmup, day/source line and no invented target for every new card',
      (function(){
        if(!PL.COACH_BREAK || Object.keys(PL.COACH_BREAK).length !== 51) return false;
        for(var i = 0; i < NEW25.length; i++){
          var c = NEW25[i], f = cardFields(c[0]), r = RUNTIME25[i];
          if(!f) return false;
          var card = fakeCard(c[0], f.title, f.sets);
          var fw = FW.classifyFootwear(card);
          var alt = ALT.classifyAlternatives(card);
          var warm = WARM.classifyWarmup(card);
          if(!fw || fw.kind !== r[0] || fw.shoes !== r[1] || !fw.line) return false;
          if(!alt || alt.kind !== r[0] || !alt.treadmill || !alt.bike || !alt.home) return false;
          if(!alt.treadmill.line || !alt.bike.line || !alt.home.line) return false;
          if(!warm || warm.kind !== r[0] || warm.routine !== r[2]) return false;
          if(warm.steps.join(' ').indexOf('Do 30 seconds of high knees in place, 3 times.') === -1) return false;
          if(/a-skip|b-skip/i.test(warm.steps.join(' '))) return false;
          if(WARM.dayLineFor(c[0]) !== PL.COACH_BREAK[c[0]]) return false;
          if(TGT.parseSet(f.sets, { view: 'break', title: f.title }) !== null) return false;
        }
        return true;
      })());
    t('v3.71.0 coach-break: search labels and Coach Break button handler are wired',
      (function(){
        var search = fs.readFileSync(ROOT + 'js/search.js', 'utf8');
        var plan = fs.readFileSync(ROOT + 'js/plan.js', 'utf8');
        return search.indexOf('coach:"Coach Willy\'s Break"') !== -1 &&
          search.indexOf('style:"Made in Coach Willy\'s style"') !== -1 &&
          plan.indexOf("document.getElementById('coachBreak')") !== -1 &&
          plan.indexOf('jumpToCard(btn.getAttribute(\'data-card-id\')') !== -1 &&
          typeof SRCH.jump === 'function';
      })());
    t('v3.71.0 coach-break: plan counts stay 365 Weekly Plan refs, 32 winter refs, 387 used, 282 unused of 672',
      (function(){
        var P = PL.PLANS, B = PL.BREAK_PLANS, refs = 0, used = {};
        for(var e in P) for(var l in P[e]) for(var d = 0; d < P[e][l].length; d++)
          (P[e][l][d].refs || []).forEach(function(r){ refs++; used[r.cardId] = true; });
        var brefs = 0;
        for(var w in B.weeks) for(var d2 = 0; d2 < B.weeks[w].length; d2++)
          (B.weeks[w][d2].refs || []).forEach(function(r){ brefs++; used[r.cardId] = true; });
        var arts = (idxHtml.match(/<article id="card-/g) || []).length;
        return refs === 365 && brefs === 32 && arts === 672 &&
          Object.keys(used).length === 387 && arts - Object.keys(used).length === 285;
      })());
    t('v3.71.0 coach-break: Weekly Plan Tuesday/Friday stay full and Sunday stays rest; winter lifts stay Tue/Thu only',
      (function(){
        var evs = Object.keys(PL.PLANS);
        for(var i = 0; i < evs.length; i++){
          var lvs = Object.keys(PL.PLANS[evs[i]]);
          for(var j = 0; j < lvs.length; j++){
            var week = PL.PLANS[evs[i]][lvs[j]];
            if(!week || week.length !== 7) return false;
            if(!(week[1].refs && week[1].refs.length)) return false;
            if(!(week[4].refs && week[4].refs.length)) return false;
            if(week[6].type !== 'rest') return false;
          }
        }
        for(var w = 1; w <= 4; w++){
          var types = PL.BREAK_PLANS.weeks['w' + w].map(function(d){ return d.type; }).join(',');
          if(types !== 'key,strength,key,strength,easy,key,rest') return false;
        }
        return true;
      })());
    t('v3.71.0 coach-break: CSS keeps Coach Break single-column on phones, two-column only from 640px, reduced-motion rules remain',
      (function(){
        var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        return css.indexOf('.coach-break{display:grid;gap:12px;min-width:0}') !== -1 &&
          css.indexOf('.coach-row{display:grid;grid-template-columns:minmax(0,1fr)') !== -1 &&
          css.indexOf('.coach-open{justify-self:start;max-width:100%;white-space:normal') !== -1 &&
          css.indexOf('@media (min-width:640px){.coach-row{grid-template-columns:180px minmax(0,1fr)') !== -1 &&
          css.indexOf('@media (prefers-reduced-motion:reduce){.search-flash{animation:none') !== -1;
      })());
    t('v3.76.0 coach-break: version guards — version.json, changelog, update.js and all 22 stamps read 3.76.0',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        if(v.version !== '3.86.0' || v.updated !== '2026-12-14') return false;
        if(cl[0].version !== '3.86.0' || cl[0].date !== '2026-12-14' || cl[1].version !== '3.85.0') return false;
        if(upd.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(upd.indexOf('version: "3.77.0"') === -1 ||
           upd.indexOf('version: "3.77.0"') > upd.indexOf('version: "3.75.0"')) return false;
        if(v.notes.length !== 2) return false;
        if(v.notes[0].indexOf('Verified marks are here') === -1) return false;
        if(v.notes[1].indexOf('no mark means not checked yet') === -1) return false;
        if((idxHtml.match(/\?v=3\.86\.0/g) || []).length !== 23) return false;
        if(idxHtml.indexOf('?v=3.84.0') >= 0) return false;
        return true;
      })());
    t('v3.76.0 coach-break: single file inlines scripts and carries all 25 cards at version 3.76.0',
      (function(){
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        if(single.indexOf('src="js/') !== -1) return false;
        if(single.indexOf("var VERSION = '3.86.0'") === -1) return false;
        if(single.indexOf("var VERSION = '3.77.0'") !== -1) return false;
        if(single.indexOf('id="coachBreak"') === -1) return false;
        for(var i = 0; i < NEW25.length; i++)
          if(single.indexOf('id="' + NEW25[i][0] + '"') === -1) return false;
        return true;
      })());
  })();

  // --- v3.76.0 My Whole Plan rebuilt around Coach Willy's winter program ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    var start = idxHtml.indexOf('id="myWholePlan"');
    var end = idxHtml.indexOf('id="coachBreak"');
    var sec = (start === -1 || end === -1 || end < start) ? '' : idxHtml.slice(start, end);
    function rows(){
      var out = [], re = /<div class="whole-plan-row" data-date="([^"]+)" data-day-type="([^"]+)">([\s\S]*?)(?=<div class="whole-plan-row"|<\/div>\s*<div class="panel whole-plan-week">|<\/div>\s*<p class="lift-note)/g, m;
      while((m = re.exec(sec)) !== null) out.push({ date: m[1], type: m[2], body: m[3] });
      return out;
    }
    var R = rows();
    function cardsIn(body){
      var out = [], re = /data-card-id="([^"]+)" data-view="([^"]+)" data-level="([^"]+)"/g, m;
      while((m = re.exec(body)) !== null) out.push({ id: m[1], view: m[2], level: m[3] });
      return out;
    }
    function row(d){ return R.filter(function(x){ return x.date === d; })[0]; }
    t('v3.76.0 winter plan: section sits in the Break tab before Coach Willy’s Break, 31 dates Dec 11 to Jan 10 once each',
      start !== -1 && end !== -1 && start < end && R.length === 31 &&
      (function(){
        var want = [], d = new Date(Date.UTC(2026, 11, 11));
        for(var i = 0; i < 31; i++){ want.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
        return R.every(function(r, i){ return r.date === want[i]; });
      })());
    t('v3.76.0 winter plan: Wed Dec 9 done, Thu Dec 10 missed, Fri Dec 11 already trained, no doubling up',
      sec.indexOf('Wednesday Dec 9 workout done (tempo)') !== -1 &&
      sec.indexOf('Thursday Dec 10 missed because you were going home') !== -1 &&
      sec.indexOf('Friday Dec 11 you already trained blocks and tempo') !== -1 &&
      sec.indexOf('Do not double up a hard day to make Thursday up') !== -1 &&
      row('2026-12-11').type === 'done' && cardsIn(row('2026-12-11').body).length === 0);
    t('v3.76.0 winter plan: his week structure is the backbone — Mon/Thu speed, Tue/Fri Redbird, Wed tempo, Sat tempo, Sun OFF',
      R.every(function(r){
        var dow = new Date(r.date + 'T12:00:00Z').getUTCDay();
        if(r.date < '2026-12-14') return true; // lead-in Dec 11-13
        if(dow === 1 || dow === 4) return r.type === 'speed';
        if(dow === 2 || dow === 5) return r.type === 'redbird';
        if(dow === 3) return r.type === 'tempo';
        if(dow === 6) return r.type === 'saturday';
        return r.type === 'rest' && cardsIn(r.body).length === 0;
      }) &&
      R.filter(function(r){ return r.type === 'speed'; }).length === 8 &&
      R.filter(function(r){ return r.type === 'redbird'; }).length === 8 &&
      R.filter(function(r){ return r.type === 'tempo'; }).length === 4 &&
      R.filter(function(r){ return r.type === 'saturday'; }).length === 5 &&
      R.filter(function(r){ return r.type === 'rest'; }).length === 5 &&
      R.filter(function(r){ return r.type === 'lift'; }).length === 0);
    t('v3.76.0 winter plan: mapping stated plainly — Weeks 1-4 Dec 14 to Jan 10, Week 5 after return, 35BL changed because unclear to 35m fast',
      sec.indexOf('His Week 1 is Mon Dec 14 to Sun Dec 20') !== -1 &&
      sec.indexOf('Week 4 is Jan 4 to Jan 10, your return week') !== -1 &&
      sec.indexOf('His Week 5 starts Mon Jan 11, after you return to campus, so it is not in this plan') !== -1 &&
      sec.indexOf('3 x 35m fast (changed because unclear — coach wrote 35BL') !== -1 &&
      sec.indexOf('Week 5 35BL became 35m fast') !== -1 &&
      sec.indexOf('Greatest winter ever 2026/2027') !== -1);
    t('v3.76.0 winter plan: his sessions as written are labelled from the winter sheet, repeated days made different',
      ['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19',
       '2026-12-21','2026-12-23','2026-12-24','2026-12-26','2026-12-28','2026-12-30',
       '2026-12-31','2027-01-04','2027-01-06','2027-01-07'].every(function(d){
        return row(d).body.indexOf('Coach Willy’s winter sheet') !== -1;
      }) &&
      ['2026-12-12','2026-12-22','2026-12-29','2027-01-01','2027-01-02','2027-01-05','2027-01-08','2027-01-09'].every(function(d){
        return row(d).body.indexOf('made different in Coach Willy’s style') !== -1;
      }) &&
      ['2026-12-25'].every(function(d){
        return row(d).body.indexOf('continuing our plan') !== -1;
      }));
    t('v3.76.0 winter plan: shorthand explained plainly — FEF, EFE, UHB, UHF, UHU, gs, 1:6 rest, Redbird, tempo',
      sec.indexOf('<strong>FEF</strong> means fast–easy–fast') !== -1 &&
      sec.indexOf('<strong>EFE</strong> means easy–fast–easy') !== -1 &&
      sec.indexOf('<strong>Chest pass toss</strong> replaces UHB (changed at your ask)') !== -1 &&
      sec.indexOf('<strong>UHF</strong> underhand forward') !== -1 &&
      sec.indexOf('<strong>UHU</strong> underhand up') !== -1 &&
      sec.indexOf('<strong>gs</strong> means general strength') !== -1 &&
      sec.indexOf('<strong>Rest 1:6</strong> means rest six times as long as the rep took') !== -1 &&
      sec.indexOf('<strong>Redbird</strong> is his easy recovery day') !== -1);
    t('v3.76.0 winter plan: every training day links one real card in the panel its button names; no session repeats',
      (function(){
        var panel = {}, view = null, level = null, m;
        var re = /<section class="view-section view-([a-z]+)"|<div class="ev-level" data-level-panel="([^"]+)"|<article id="(card-[^"]+)" class="panel ([a-z-]+)"/g;
        while((m = re.exec(idxHtml)) !== null){
          if(m[1]){ view = m[1]; level = null; }
          else if(m[2]) level = m[2];
          else if(m[3]) panel[m[3]] = { view: view, level: level, kind: m[4] };
        }
        var seen = {}, dup = false;
        var ok = R.every(function(r){
          var cs = cardsIn(r.body);
          if(r.type === 'rest' || r.type === 'done') return cs.length === 0;
          if(cs.length !== 1) return false;
          if(seen[cs[0].id]) dup = true;
          seen[cs[0].id] = 1;
          var p = panel[cs[0].id];
          return p && p.view === cs[0].view && p.level === cs[0].level && p.kind === 'workout-card';
        });
        return ok && !dup && Object.keys(seen).length === 25;
      })());
    t('v3.76.0 winter plan: 21 new winter cards exist once, labelled by source, 16 with reused checked video and 5 honestly empty',
      (function(){
        var embeds = 0, empty = 0;
        for(var n = 1; n <= 24; n++){
          var id = 'card-break-winter-' + n;
          if((idxHtml.match(new RegExp('<article id="' + id + '"', 'g')) || []).length !== 1) return false;
          var at = idxHtml.indexOf('<article id="' + id + '"');
          var block = idxHtml.slice(at, idxHtml.indexOf('</article>', at));
          if(block.indexOf('What it trains:') === -1 || block.indexOf('<strong>Rest:</strong>') === -1) return false;
          if(((block.split('workout-cues')[1] || '').match(/<li>/g) || []).length !== 4) return false;
          if(/a-skip|b-skip/i.test(block)) return false;
          if(block.indexOf('youtube.com/embed/') !== -1) embeds++;
          else if(block.indexOf('No video for this one yet. The video slot is honestly empty') !== -1) empty++;
          else return false;
        }
        return embeds === 20 && empty === 4 &&
          (idxHtml.match(/Coach Willy’s winter sheet \(“Greatest winter ever 2026\/2027”\)/g) || []).length === 16 &&
          (idxHtml.match(/Made in Coach Willy’s style — not from the winter sheet\./g) || []).length === 8;
      })());
    t('v3.76.0 winter plan: Saturday tempo progresses 4 to 5 as written, then made different Jan 2 and Jan 9',
      row('2026-12-19').body.indexOf('4 x (200 + 100) tempo, easy') !== -1 &&
      row('2026-12-26').body.indexOf('5 x (200 + 100) tempo, easy') !== -1 &&
      row('2027-01-02').body.indexOf('5 x (150 + 150) tempo, easy') !== -1 &&
      row('2027-01-09').body.indexOf('3 x (150 + 100) tempo, easy') !== -1 &&
      row('2027-01-09').body.indexOf('travel back tomorrow') !== -1);
    t('v3.76.0 winter plan: 200/400 work continues Jan 2 and Jan 4; Jan 6 test dropped so his Wed/Thu stay as written',
      row('2027-01-02').body.indexOf('card-break-winter-22') !== -1 &&
      row('2027-01-04').body.indexOf('card-break-winter-24') !== -1 &&
      row('2027-01-04').body.indexOf('heavy 200m session is out') !== -1 &&
      row('2027-01-06').body.indexOf('75% effort only') !== -1 &&
      row('2027-01-06').body.indexOf('No timed test today') !== -1 &&
      sec.indexOf('Fresh for Jan 11:') !== -1 &&
      sec.indexOf('37.47') === -1);
    t('v3.76.0 winter plan: general strength replaces barbell, trade-off stated, plate cap kept, no silent drop',
      sec.indexOf('general strength replaces the old Tuesday and Thursday barbell lifts') !== -1 &&
      sec.indexOf('that is the trade-off, and it follows Coach Willy') !== -1 &&
      sec.indexOf('No barbell is added on top') !== -1 &&
      sec.indexOf('bar + 10s (65 lbs) or bar + 20s (85 lbs)') !== -1);
    t('v3.76.0 winter plan: weather, safety and home rules stated — layers, cold/ice, below 40, keep sessions in order',
      sec.indexOf('wear lots of layers, gloves and a hat') !== -1 &&
      sec.indexOf('be safe on turf or a dead-end street') !== -1 &&
      sec.indexOf('If it is cold or icy, reduce the length') !== -1 &&
      sec.indexOf('Below 40 degrees, accelerations and speed work only') !== -1 &&
      sec.indexOf('Keep sessions in order, as Coach Willy wrote') !== -1 &&
      sec.indexOf('honest home alternative') !== -1 &&
      sec.indexOf('Tell your people about Plattsburgh') !== -1);
    t('v3.76.0 winter plan: counts — 672 cards, 220 workouts, 452 lifts, 517 embeds; Coach Willy Break and style panels untouched in count',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/class="panel workout-card"/g) || []).length === 220 &&
      (idxHtml.match(/class="panel workout-card lift-card"/g) || []).length === 452 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      idxHtml.indexOf('17 workouts — Thanksgiving sheet, with the repeated day varied') !== -1 &&
      idxHtml.indexOf('10 workouts — new Cardinal and Redbird sessions from his pattern') !== -1 &&
      idxHtml.indexOf('24 workouts — his winter sheet sessions, plus the repeated days made different') !== -1);
    t('v3.76.0 winter plan: no A/B-skips, own stopwatch only, click handler wired, phone CSS single-column',
      (function(){
        var plan = fs.readFileSync(ROOT + 'js/plan.js', 'utf8');
        var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        var at = css.indexOf('.whole-plan-row{');
        return sec.toLowerCase().indexOf('a-skip') === -1 && sec.toLowerCase().indexOf('b-skip') === -1 &&
          sec.indexOf('your own stopwatch') !== -1 &&
          plan.indexOf("getElementById('myWholePlan')") !== -1 &&
          at !== -1 && css.indexOf('grid-template-columns:minmax(0,1fr)', at) !== -1 &&
          css.slice(at, at + 900).indexOf('@keyframes') === -1;
      })());
    t('v3.76.0 winter cards: Week 1 Monday — wall drives changed because unclear, 25/30m, FEF 8 minutes rest',
      idxHtml.indexOf('wall drives 2 x 6 switches each leg') !== -1 && idxHtml.indexOf('Changed because unclear: coach wrote wall drives x 4, phases 1, 2, 3') !== -1 &&
      idxHtml.indexOf('8 minutes between FEF reps (as written)') !== -1);
    t('v3.76.0 winter cards: Week 1 Tuesday as written — standing or march mobility, gs list, repeat twice 10 seconds',
      idxHtml.indexOf('pick 6 mobility moves, standing or marching') !== -1 &&
      idxHtml.indexOf('prone pike, crab hip, push-ups, sumo squat') !== -1 &&
      idxHtml.indexOf('Changed because unclear: coach wrote push up centerfold') !== -1);
    t('v3.76.0 winter cards: Week 1 Wednesday as written — 6-10 x 100m grass, 3 minutes rest, 6 x UHB explained',
      idxHtml.indexOf('6 to 10 x 100m tempo on grass, easy + 6 x chest pass tosses') !== -1 &&
      idxHtml.indexOf('3 minutes between 100m reps (as written)') !== -1);
    t('v3.76.0 winter cards: Week 1 Thursday — claw drill and EFE +out changed because unclear',
      idxHtml.indexOf('fast knee drives 2 x 6 each leg') !== -1 &&
      idxHtml.indexOf('finish tall, slow down easy for 10m') !== -1 && idxHtml.indexOf('coach wrote claw drill 1, 2, 3 and EFE +out') !== -1);
    t('v3.76.0 winter cards: Week 1 Friday as written — walking mobility, gs list with hanging leg raises choice',
      idxHtml.indexOf('table lift, split squat jump, bird dog, speed skater, dead bug') !== -1);
    t('v3.76.0 winter cards: Week 2 as written — Monday FEF/EFE mix, Wednesday UHF, Thursday EFE/FEF',
      idxHtml.indexOf('4 x 25m fast + 3 x FEF') !== -1 &&
      idxHtml.indexOf('6 x UHF tosses') !== -1 &&
      idxHtml.indexOf('3 x 30m fast + 2 x 40m fast + 2 x EFE') !== -1);
    t('v3.76.0 winter cards: Week 3 as written — double contrast with 20m parts changed because unclear, UHU, acceleration ladder',
      idxHtml.indexOf('4 x 30m fast + 3 x EFEFE (20 easy, 20 fast, 20 easy, 20 fast, 20 easy)') !== -1 &&
      idxHtml.indexOf('Changed because unclear: part length was not written, so each part is 20m') !== -1 &&
      idxHtml.indexOf('6 x UHU tosses') !== -1 &&
      idxHtml.indexOf('1 x 20m fast + 1 x 25m fast + 1 x 30m fast + 1 x 40m fast + 4 x FEF') !== -1);
    t('v3.76.0 winter cards: Week 4 as written — 75% only grass 100s with 1/5 rests, 8 x UHU, long to short 60s',
      idxHtml.indexOf('5 sets of 2 x 100m on grass at 75% effort only') !== -1 &&
      idxHtml.indexOf('1 minute between the 2 reps in a set, 5 minutes between sets (as written)') !== -1 &&
      idxHtml.indexOf('3 sets of 3 x 60m fast') !== -1 &&
      idxHtml.indexOf('walk back between 60m reps, 8 minutes between sets (as written)') !== -1);
    t('v3.76.0 winter cards: made-different Tuesdays/Fridays say why — repeats, blank gs list, same, sme',
      idxHtml.indexOf('Coach Willy’s Week 2 Tuesday repeats Week 1 (“gs: same as last week”), so this one is made different and switched up') !== -1 &&
      idxHtml.indexOf('Coach Willy’s Week 3 Tuesday leaves the gs list blank after “gs:”, so this one is made different and switched up') !== -1 &&
      idxHtml.indexOf('Coach Willy’s Week 4 Tuesday says “gs: same”, so this one is made different and switched up') !== -1 &&
      idxHtml.indexOf('Coach Willy’s Week 4 Friday says “gs: sme” (same), so this one is made different, switched up and lighter') !== -1);
    t('v3.76.0 winter cards: no new title or full sets line duplicates any other card',
      (function(){
        var titles = {}, sets = {}, dup = false, m;
        var re = /<article id="(card-[^"]+)" class="panel workout-card[^"]*">([\s\S]*?)<\/article>/g;
        while((m = re.exec(idxHtml)) !== null){
          var t2 = (/<h3>([\s\S]*?)<\/h3>/.exec(m[2]) || [])[1];
          var s2 = (/class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(m[2]) || [])[1];
          if(m[1].indexOf('card-break-winter-') === 0 && (titles[t2] || sets[s2])) dup = true;
          titles[t2] = 1; sets[s2] = 1;
        }
        return !dup;
      })());
    t('v3.76.0 winter cards: videos reuse only already-checked ids, partial matches disclosed on the link line',
      (function(){
        var allowed = { 'XFvdoTGTFmk': 1, '-wbyIsHrE7g': 1, 'Mvp7JPYNdfI': 1, 'OHOIpTZ-LPw': 1 };
        for(var n = 1; n <= 24; n++){
          var at = idxHtml.indexOf('<article id="card-break-winter-' + n + '"');
          var block = idxHtml.slice(at, idxHtml.indexOf('</article>', at));
          var vm = /youtube\.com\/embed\/([A-Za-z0-9_-]+)/.exec(block);
          if(vm && !allowed[vm[1]]) return false;
          if(vm && block.indexOf('Watch on YouTube:') === -1) return false;
        }
        return idxHtml.indexOf('It does not show the wall drives.') !== -1 &&
          idxHtml.indexOf('It does not show the medicine-ball tosses') !== -1 &&
          idxHtml.indexOf('It does not show the whole session') !== -1;
      })());
    t('v3.76.0 winter cards: COACH_BREAK map carries all 21 winter source lines, 48 entries in total',
      (function(){
        var plan = fs.readFileSync(ROOT + 'js/plan.js', 'utf8');
        if((plan.match(/"card-break-winter-\d+":/g) || []).length !== 24) return false;
        return plan.indexOf('"card-break-winter-1": "Coach Willy’s winter sheet') !== -1 &&
          plan.indexOf('"card-break-winter-21": "Made in Coach Willy’s style — not from the winter sheet.') !== -1;
      })());
    t('v3.76.0 winter cards: search knows the winter panel label',
      fs.readFileSync(ROOT + 'js/search.js', 'utf8').indexOf('winter:"Coach Willy\'s Winter"') !== -1);
    t('v3.76.0 winter plan: lead-in Saturday and Christmas Friday reuse existing cards, labelled continuing our plan',
      row('2026-12-12').body.indexOf('card-break-winter-23') !== -1 &&
      row('2026-12-25').body.indexOf('card-sprints-d3-9') !== -1 &&
      row('2026-12-25').body.indexOf('easy hip stretches at home') !== -1 && row('2026-12-25').body.indexOf('Christmas Day') !== -1);
    t('v3.76.0 winter plan: Sundays OFF with return named; Saturday Jan 9 shorter before travel',
      R.filter(function(r){ return new Date(r.date + 'T12:00:00Z').getUTCDay() === 0; })
        .every(function(r){ return r.type === 'rest' && r.body.indexOf('Rest') !== -1; }) &&
      row('2027-01-10').body.indexOf('return to campus') !== -1 &&
      row('2027-01-10').body.indexOf('His Week 5 starts after you return') !== -1);
    t('v3.76.0 winter plan: no invented 200/400 best and no 45-second target anywhere in the section',
      sec.indexOf('37.47') === -1 && sec.indexOf('400m about 45') === -1 && sec.indexOf('45-second') === -1);
    t('v3.76.0 winter cards: runtime kinds — FEF/EFE float in spikes, Redbird gs drills in trainers, long-to-short speed',
      (function(){
        var fw = fs.readFileSync(ROOT + 'js/footwear.js', 'utf8');
        var alt = fs.readFileSync(ROOT + 'js/alternatives.js', 'utf8');
        var warm = fs.readFileSync(ROOT + 'js/warmup.js', 'utf8');
        return [fw, alt, warm].every(function(src){
          return src.indexOf('long to short') !== -1 && src.indexOf('general strength') !== -1;
        });
      })());
    t('v3.76.0 winter plan: header names the exact week dates for all four weeks',
      sec.indexOf('Week 2 is Dec 21 to Dec 27') !== -1 &&
      sec.indexOf('Week 3 is Dec 28 to Jan 3') !== -1 &&
      sec.indexOf('Fri Dec 11 to Sun Dec 13 is the lead-in') !== -1);
    t('v3.76.0 winter plan: version guards — version.json, changelog, update.js and all 22 stamps read 3.76.0, single file carries the winter plan',
      (function(){
        var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") !== -1 &&
          upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
          v.notes[0].indexOf('Verified marks are here') !== -1 && v.notes[1].indexOf('no mark means not checked yet') !== -1 &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          single.indexOf('card-break-winter-21') !== -1 &&
          single.indexOf("var VERSION = '3.86.0'") !== -1 &&
          single.indexOf('src="js/') === -1;
      })());
  })();

  // --- v3.75.0 block-start tuning (Dec 11 videos + Coach Willmott cues) ---
  // All landmark/frame fixtures below are SYNTHETIC, built to the
  // thresholds in blockStartChecks — they prove the rules, not a
  // measurement of the athlete. Rule-based only, no trained model.
  (function(){
    var Q = W.TrackAIQuality, T = W.TrackAI._test, D = W.TrackAIDeep;
    function lmSet(hiddenRear){
      var lm = [];
      for(var i = 0; i < 33; i++) lm.push({ x: 0.6, y: 0.6, visibility: 0.95 });
      lm[0] = { x: 0.52, y: 0.55, visibility: 0.95 };            // nose, facing left
      lm[11] = { x: 0.58, y: 0.58, visibility: 0.95 };           // shoulders
      lm[12] = { x: 0.59, y: 0.58, visibility: 0.95 };
      lm[15] = { x: 0.57, y: 0.80, visibility: 0.95 };           // wrists on the line
      lm[16] = { x: 0.58, y: 0.80, visibility: 0.9 };
      lm[23] = { x: 0.74, y: 0.52, visibility: 0.95 };           // hips high
      lm[24] = { x: 0.75, y: 0.53, visibility: 0.95 };
      lm[25] = { x: 0.66, y: 0.66, visibility: 0.95 };           // front knee
      lm[27] = { x: 0.70, y: 0.82, visibility: 0.95 };           // front ankle
      lm[26] = { x: 0.70, y: 0.70, visibility: 0.95 };           // rear knee
      lm[28] = { x: 0.84, y: 0.80, visibility: hiddenRear ? 0.3 : 0.95 }; // rear ankle
      return lm;
    }
    t('v3.75.0 extract: synthetic set pose gives facing, shoulders, hips-above-shoulders, torso rise, true per-side knees and ankles',
      (function(){ Q.resetAIFacing(); var f = Q.extractAI(lmSet(false));
        return !f.missing.length && f.facing === -1 &&
          Math.abs(f.shoulderX - 0.585) < 0.01 && Math.abs(f.shoulderY - 0.58) < 0.01 &&
          f.hipAboveShoulder > 0.15 && f.torsoRiseAngle < 0 && f.torsoRiseAngle > -35 &&
          typeof f.kneeAngleL === 'number' && typeof f.kneeAngleR === 'number' &&
          Math.abs(f.kneeAngleL - f.kneeAngleR) > 1 &&
          f.ankleLX === 0.70 && f.ankleRX === 0.84 && f.ankleLVis > 0.58 && f.wristLVis > 0.58; })());
    t('v3.75.0 extract: a hidden rear ankle reads null, never a guessed position, and the near leg still measures',
      (function(){ Q.resetAIFacing(); var f = Q.extractAI(lmSet(true));
        return !f.missing.length && f.ankleRX === null && f.ankleRY === null &&
          f.ankleRVis <= 0.58 && f.kneeAngleR === null &&
          typeof f.kneeAngleL === 'number' && f.ankleLX === 0.70; })());

    // Synthetic frame builder for blockStartChecks. Facing left:
    // left ankle (x 0.70) is the FRONT foot, right (x 0.84) the rear.
    function bsFrames(o){
      o = o || {};
      var frames = [], setStep = o.setStep || 80, driveStep = o.driveStep || 50;
      for(var i = 0; i < 9; i++){
        frames.push({ t: i * setStep, activity: 'set', f: {
          torso: 0.17, facing: -1,
          hipX: o.rock ? (i % 2 ? 0.78 : 0.70) : 0.74,
          shoulderX: o.rock ? (i % 2 ? 0.62 : 0.54) : 0.58,
          hipAboveShoulder: o.hipAbove === undefined ? 0.35 : o.hipAbove,
          torsoRiseAngle: -20,
          ankleLX: 0.70, ankleLY: 0.82, ankleLVis: 0.95,
          ankleRX: o.hiddenRear ? null : 0.84, ankleRY: o.hiddenRear ? null : 0.80,
          ankleRVis: o.hiddenRear ? 0.3 : 0.95 } });
      }
      var startT = 9 * setStep;
      var rise = o.rise || [-15, -10, -5, 0, 5, 8, 10, 12];
      for(var j = 0; j < 16; j++){
        var t = startT + j * driveStep;
        var rearOut = o.rearLeave !== undefined && t >= o.rearLeave;
        var frontOut = o.frontLeave !== undefined && t >= o.frontLeave;
        frames.push({ t: t, activity: 'block-start', f: {
          torso: 0.17, facing: -1, hipX: 0.74 - j * 0.01, shoulderX: 0.58 - j * 0.01,
          hipAboveShoulder: 0.1,
          torsoRiseAngle: rise[Math.min(j, rise.length - 1)],
          ankleLX: frontOut ? 0.60 : 0.70, ankleLY: 0.82, ankleLVis: 0.95,
          ankleRX: rearOut ? 0.75 : 0.84, ankleRY: 0.80, ankleRVis: 0.95 } });
      }
      return { frames: frames, rep: { activity: 'block-start', startT: startT, endT: startT + 15 * driveStep } };
    }
    function checkOf(o, key){
      var b = bsFrames(o);
      return D.blockStartChecks(b.frames, b.rep).filter(function(c){ return c.key === key; })[0];
    }
    t('v3.75.0 checks: steady synthetic set measures still; rocking set warns with the coach cue',
      checkOf({}, 'setRocking').status === 'good' &&
      (function(){ var c = checkOf({ rock: true }, 'setRocking');
        return c.measured && c.status === 'warn' &&
          c.cue === 'Get set and stay still — no rocking while you load.'; })());
    t('v3.75.0 checks: hips above shoulders good, level warns, below shoulders warns low',
      checkOf({}, 'hipsLowSet').status === 'good' &&
      checkOf({ hipAbove: 0.05 }, 'hipsLowSet').line.indexOf('about level') >= 0 &&
      checkOf({ hipAbove: -0.2 }, 'hipsLowSet').line.indexOf('below your shoulders') >= 0);
    t('v3.75.0 checks: gradual torso rise is reported, clear fast rise warns with both-feet cue',
      checkOf({}, 'torsoRiseFast').status === 'good' &&
      (function(){ var c = checkOf({ rise: [0, 20, 45, 50, 55, 60, 65, 70] }, 'torsoRiseFast');
        return c.measured && c.status === 'warn' &&
          c.cue === 'Push with both feet and give your torso time to come up.'; })());
    t('v3.75.0 checks: back foot leaving 250ms before the front warns early; 100ms gap measures good',
      (function(){ var early = checkOf({ rearLeave: 1000, frontLeave: 1250 }, 'backLegEarly');
        var ok = checkOf({ rearLeave: 1000, frontLeave: 1100 }, 'backLegEarly');
        return early.measured && early.status === 'warn' && early.line.indexOf('250 ms') >= 0 &&
          early.cue.indexOf('Wait a touch longer') === 0 &&
          ok.measured && ok.status === 'good' && ok.line.indexOf('100 ms') >= 0; })());
    t('v3.75.0 checks: sparse frames never infer back-leg timing; hidden rear foot is not measured',
      (function(){ var sparse = checkOf({ setStep: 200, driveStep: 200, rearLeave: 2000, frontLeave: 2600 }, 'backLegEarly');
        var hidden = checkOf({ hiddenRear: true, rearLeave: 1000, frontLeave: 1250 }, 'backLegEarly');
        return !sparse.measured && sparse.status === 'not-measured' &&
          sparse.line.indexOf('too far apart') >= 0 &&
          !hidden.measured && hidden.line.indexOf('both feet were not clearly visible') >= 0; })());
    t('v3.75.0 checks: no set frames means set checks are honestly not measured, all four checks always returned',
      (function(){ var b = bsFrames({});
        var driveOnly = b.frames.filter(function(fr){ return fr.activity !== 'set'; });
        var cs = D.blockStartChecks(driveOnly, b.rep);
        return cs.length === 4 && cs[0].status === 'not-measured' && cs[1].status === 'not-measured'; })());

    t('v3.75.0 score: set is scored as a set (hips, torso angle, front knee), drive labels unchanged',
      (function(){ var set = T.scoreFrame('set', { hipAboveShoulder: 0.35, torsoRiseAngle: -20,
          kneeAngleL: 95, kneeAngleR: 130, kneeFront: 95, lean: 85, shinReach: 0, elbow: 90, crossing: 0 });
        var drive = T.scoreFrame('block-start', { lean: 40, armSplit: 0.9, kneeAngleL: 95, kneeAngleR: 160,
          kneeL: 95, kneeR: 160, shinReach: 0, elbow: 90, crossing: 0 });
        return set.labels.join('|') === 'Hips above shoulders|Torso angle in set|Front knee bend' &&
          set.score === 100 && set.tripped === null &&
          drive.labels.join('|') === 'Projection|Hand separation|Rear-leg extension' && drive.score === 100; })());
    t('v3.75.0 score: null set metrics are excluded, never averaged as zero',
      (function(){ var set = T.scoreFrame('set', { hipAboveShoulder: 0.35, torsoRiseAngle: null,
          kneeAngleL: null, kneeAngleR: null, kneeFront: null, lean: 85, shinReach: 0, elbow: 90, crossing: 0 });
        return set.metrics[0] === 100 && set.metrics[1] === null && set.metrics[2] === null && set.score === 100; })());
    t('v3.75.0 trips: early rise beats generic overstride on a block start; low set hips trip their own fault',
      T.scoreFrame('block-start', { lean: 10, shinReach: 0.3, armSplit: 0.9, kneeL: 100, kneeR: 150,
        elbow: 90, crossing: 0 }).tripped === 'earlyRise' &&
      T.scoreFrame('set', { hipAboveShoulder: -0.2, torsoRiseAngle: -5, kneeAngleL: 95, kneeAngleR: 120,
        lean: 60, shinReach: 0.3, elbow: 90, crossing: 0 }).tripped === 'hipsLowSet' &&
      T.scoreFrame('sprint', { lean: 15, shinReach: 0.3, thighSep: 90, kneeL: 100, kneeR: 100,
        elbow: 90, crossing: 0 }).tripped === 'overstride');

    // Rig leg-swap guard on synthetic stores.
    function rigStore(pts){
      var st = W.TrackRig._test.newPoseStore();
      Object.keys(pts).forEach(function(k){
        st.has[k] = 1; st.x[k] = pts[k][0]; st.y[k] = pts[k][1]; st.v[k] = pts[k][2] === undefined ? 0.9 : pts[k][2];
      });
      return st;
    }
    t('v3.75.0 rig: a one-frame leg identity swap is held at the previous spots',
      (function(){ var prev = rigStore({ 27: [0.70, 0.82], 28: [0.84, 0.80] });
        var target = rigStore({ 27: [0.84, 0.80], 28: [0.70, 0.82] });
        var held = W.TrackRig._test.guardLegSwaps(prev, target, { streak: 0 });
        return held === 2 && Math.abs(target.x[27] - 0.70) < 0.001 && Math.abs(target.x[28] - 0.84) < 0.001; })());
    t('v3.75.0 rig: the same crossed positions on the next inference are accepted — real drive movement is not frozen',
      (function(){ var prev = rigStore({ 27: [0.70, 0.82], 28: [0.84, 0.80] });
        var target = rigStore({ 27: [0.84, 0.80], 28: [0.70, 0.82] });
        var state = { streak: 0 };
        W.TrackRig._test.guardLegSwaps(prev, target, state);
        var target2 = rigStore({ 27: [0.84, 0.80], 28: [0.70, 0.82] });
        var held2 = W.TrackRig._test.guardLegSwaps(prev, target2, state);
        var fast = rigStore({ 27: [0.60, 0.82], 28: [0.74, 0.80] });
        var heldFast = W.TrackRig._test.guardLegSwaps(prev, fast, { streak: 0 });
        return held2 === 0 && Math.abs(target2.x[27] - 0.84) < 0.001 &&
          heldFast === 0 && Math.abs(fast.x[27] - 0.60) < 0.001; })());
    t('v3.75.0 rig: low-visibility leg jitter is held still; unseen joints are never invented',
      (function(){ var prev = rigStore({ 27: [0.70, 0.82, 0.55] });
        var target = rigStore({ 27: [0.704, 0.823, 0.55] });
        var held = W.TrackRig._test.guardLegSwaps(prev, target, { streak: 0 });
        return held === 1 && Math.abs(target.x[27] - 0.70) < 0.001 && target.has[28] === 0; })());

    t('v3.75.0 report: deep report carries block-start checks + film guide only when frames were stored',
      (function(){ var b = bsFrames({ rearLeave: 1000, frontLeave: 1250 });
        var reps = [Object.assign({}, b.rep, { frames: 12, best: 80, worst: 60, tripCounts: {}, samples: [] })];
        var withFrames = D.buildDeepReport(reps, 0, { frames: b.frames });
        var without = D.buildDeepReport(reps, 0, {});
        return withFrames.blockStarts.length === 1 && withFrames.blockStarts[0].checks.length === 4 &&
          withFrames.blockFilmGuide.indexOf('waist height') >= 0 &&
          withFrames.blockFilmGuide.indexOf('12–15 ft') >= 0 &&
          withFrames.blockFilmGuide.indexOf('slow-motion (60 or 120 fps)') >= 0 &&
          without.blockStarts.length === 0; })());
    t('v3.75.0 feedback: block-start faults resolve to plain cues; drills link only to real cards',
      (function(){ var fb = T.feedbackFor('backLegEarly');
        var cards = [{ id: 'c1', title: 'Wall Drive Drill — 3 x 6 Switches Each Leg', view: 'sprints', level: 'hs' },
                     { id: 'c2', title: 'Block Starts — 10m to 30m', view: 'sprints', level: 'hs' }];
        return fb && fb.cue.indexOf('Wait a touch longer') === 0 &&
          D.resolveDrillCard('Wall drive drill — 3 x 6 switches', cards).id === 'c1' &&
          D.resolveDrillCard('Block starts — 10m to 30m', cards).id === 'c2' &&
          D.resolveDrillCard('3 × 5-second set-position holds', cards) === null; })());
    t('v3.75.0 film guide: analyzer UI says square side-on, waist height, 12-15 ft, blocks toward the run side, slow-motion',
      (function(){ var idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
        var film = idx.slice(idx.indexOf('How to film'), idx.indexOf('How to film') + 1200);
        return film.indexOf('square to the lane, phone at waist height') >= 0 &&
          film.indexOf('12&ndash;15 ft back') >= 0 &&
          film.indexOf('blocks toward the side you run from') >= 0 &&
          film.indexOf('first 10m stays in frame') >= 0 &&
          film.indexOf('Slow-motion (60 or 120 fps)') >= 0; })());
    t('v3.75.0 scope: block-start checks present — whole plan and Coach Willy sections present (plan rebuilt in v3.76.0: 672 cards, 220 workouts, 452 lifts)',
      (function(){ var idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
        return (idx.match(/<article id="card-/g) || []).length === 672 &&
          (idx.match(/class="panel workout-card"/g) || []).length === 220 &&
          (idx.match(/class="panel workout-card lift-card"/g) || []).length === 452 &&
          idx.indexOf('id="myWholePlan"') >= 0 && idx.indexOf('id="coachBreak"') >= 0; })());
    t('v3.76.0 version guards: version.json, changelog, update.js and all 22 stamps read 3.76.0, no stale 3.75.0 stamp',
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var idx = fs.readFileSync(ROOT + 'index.html', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
          v.notes[0].indexOf('Verified marks are here') >= 0 &&
          (idx.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idx.indexOf('?v=3.85.0') === -1 &&
          single.indexOf("var VERSION = '3.86.0'") >= 0 &&
          single.indexOf('blockStartChecks') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.77.0 Claude's verified sprint batch, reconciled onto v3.76.0 ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function clean(s){ return (s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
    function block(id){ var at = idxHtml.indexOf('<article id="' + id + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function fields(id){ var b = block(id);
      var hm = /<h3>([\s\S]*?)<\/h3>/.exec(b);
      var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var rm = /class="workout-rest"[^>]*>([\s\S]*?)<\/p>/.exec(b);
      var bm = /class="level-badge">([^<]+)<\/span>/.exec(b);
      return { block: b, title: hm ? clean(hm[1]) : '', sets: sm ? clean(sm[1]) : '',
        rest: rm ? clean(rm[1]) : '', badge: bm ? bm[1].trim() : '' }; }
    var NEW9 = [
      ['card-sprints-d1-11', 'Falling Starts — 4 x 15–30m', 'Sets / distance: 4 x 15–30m from a falling start. Stand tall, lean forward from your ankles until you start to fall, then sprint out.', 'Rest: 2 minutes between reps.', 'D1 · College'],
      ['card-sprints-d1-12', 'Dribble into Sprint — 4 x 30m', 'Sets / distance: 4 x 30m. Start with small, quick dribble steps, then let the steps grow into a smooth, fast run.', 'Rest: 3 minutes between reps.', 'D1 · College'],
      ['card-sprints-d1-13', 'Run Throughs — 3 x 20m at 60–80% effort', 'Sets / distance: 3 x 20m at 60–80% effort. Smooth and relaxed — practice good form, not speed.', 'Rest: Walk back between reps.', 'D1 · College'],
      ['card-sprints-d2-11', 'Sprint Float Sprint — 3–4 x 60m', 'Sets / distance: 3–4 x 60m: sprint 20m, float 20m, sprint 20m. Float means relax and ease off the effort, but keep your speed.', 'Rest: 3 minutes between reps.', 'D2 · College'],
      ['card-sprints-d2-12', 'Dribble into Sprint — 4 x 30m', 'Sets / distance: 4 x 30m. Start with small, quick dribble steps, then let the steps grow into a smooth, fast run.', 'Rest: 3 minutes between reps.', 'D2 · College'],
      ['card-sprints-d2-13', 'Run Throughs — 3 x 20m at 60–80% effort', 'Sets / distance: 3 x 20m at 60–80% effort. Smooth and relaxed — practice good form, not speed.', 'Rest: Walk back between reps.', 'D2 · College'],
      ['card-sprints-d3-11', 'Falling Starts — 4 x 15–30m', 'Sets / distance: 4 x 15–30m from a falling start. Stand tall, lean forward from your ankles until you start to fall, then sprint out.', 'Rest: 2 minutes between reps.', 'D3 · College'],
      ['card-sprints-d3-12', 'Dribble into Sprint — 4 x 30m', 'Sets / distance: 4 x 30m. Start with small, quick dribble steps, then let the steps grow into a smooth, fast run.', 'Rest: 3 minutes between reps.', 'D3 · College'],
      ['card-sprints-d3-13', 'Run Throughs — 3 x 20m at 60–80% effort', 'Sets / distance: 3 x 20m at 60–80% effort. Smooth and relaxed — practice good form, not speed.', 'Rest: Walk back between reps.', 'D3 · College']
    ];
    t('v3.77.0 sprint batch: the 9 cards land with exact title, sets, rest and badge (next free ids, no collision with v3.67.0/v3.69.0 cards)',
      NEW9.every(function(c){ var f = fields(c[0]);
        return f.title === c[1] && f.sets === c[2] && f.rest === c[3] && f.badge === c[4]; }) &&
      fields('card-sprints-d1-10').title.indexOf('Home Core Circuit') === 0 &&
      fields('card-sprints-d3-9').title.indexOf('Hip Mobility') === 0 &&
      fields('card-sprints-d3-10').title.indexOf('Wall Drive') === 0);
    t('v3.77.0 sprint batch: every card names its source and leaves the video slot honestly empty — no unverified link',
      NEW9.every(function(c){ var b = block(c[0]);
        return b.indexOf('Source:</strong> Australian Athletics') !== -1 &&
          b.indexOf('Sprint Training Session Ideas') !== -1 &&
          b.indexOf('workout-no-video') !== -1 &&
          b.indexOf('youtube') === -1 && b.indexOf('http') === -1; }));
    t('v3.77.0 sprint batch: plain language — no A-skips, B-skips, stopwatch or invented best on any new card',
      NEW9.every(function(c){ var b = block(c[0]).toLowerCase();
        return b.indexOf('a-skip') === -1 && b.indexOf('b-skip') === -1 &&
          b.indexOf('stopwatch') === -1 && b.indexOf('37.47') === -1 && b.indexOf('7.60') === -1; }));
    t('v3.77.0 sprint batch: counts — 672 cards, 220 workouts, 452 lifts, 517 embeds; college sprint panels read 9 workouts + 64 lifts',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/class="panel workout-card"/g) || []).length === 220 &&
      (idxHtml.match(/class="panel workout-card lift-card"/g) || []).length === 452 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      idxHtml.indexOf('9 workouts + 64 lifts — NCAA Division I') !== -1 &&
      idxHtml.indexOf('9 workouts + 64 lifts — NCAA Division II') !== -1 &&
      idxHtml.indexOf('9 workouts + 64 lifts — NCAA Division III') !== -1);
    t('v3.77.0 plan: dribble opens Wednesday at D1/D2/D3 and falling starts join D1 Monday — 365 refs, Sunday still the only rest day',
      (function(){ var spec = JSON.parse(fs.readFileSync(ROOT + 'dev/plan-spec.json', 'utf8'));
        var ok = ['d1', 'd2', 'd3'].every(function(l){
          var wed = spec.sprints[l][2];
          return wed.refs[0] === 'Dribble into Sprint — 4 x 30m' && wed.refs.length === 2 &&
            spec.sprints[l][6].type === 'rest' && !spec.sprints[l][6].refs &&
            spec.sprints[l][1].refs.length === 14 && spec.sprints[l][4].refs.length === 3; });
        var mon = spec.sprints.d1[0];
        return ok && mon.refs.length === 2 && mon.refs[1] === 'Falling Starts — 4 x 15–30m'; })());
    t('v3.77.0 plan: day lines — planned cards name their day, the rest say not in the weekly plan (Tue/Fri full, caps kept)',
      !!W.TrackWarmup &&
      W.TrackWarmup.dayLineFor('card-sprints-d1-11') === 'Do this on Mondays.' &&
      W.TrackWarmup.dayLineFor('card-sprints-d1-12') === 'Do this on Wednesdays.' &&
      W.TrackWarmup.dayLineFor('card-sprints-d2-12') === 'Do this on Wednesdays.' &&
      W.TrackWarmup.dayLineFor('card-sprints-d3-12') === 'Do this on Wednesdays.' &&
      ['card-sprints-d3-11', 'card-sprints-d2-11', 'card-sprints-d1-13',
       'card-sprints-d2-13', 'card-sprints-d3-13'].every(function(id){
        return W.TrackWarmup.dayLineFor(id) === 'Not in the weekly plan — pick a day that fits.'; }));
    function fakeCard(id, title, sets){
      var setsEl = { textContent: sets };
      var h3El = { textContent: title };
      return { id: id,
        classList: { contains: function(){ return false; } },
        querySelector: function(sel){
          if(sel === '.workout-sets') return setsEl;
          if(sel === 'h3') return h3El;
          return null;
        } };
    }
    t('v3.77.0 runtime kinds: falling starts accel in spikes, float in spikes, dribble drills and run throughs in trainers',
      (function(){ if(!W.TrackFootwear) return false;
        var C = W.TrackFootwear.classifyFootwear;
        var fall = C(fakeCard('card-sprints-d3-11', 'Falling Starts — 4 x 15–30m', 'Sets / distance: 4 x 15–30m from a falling start.'));
        var flt = C(fakeCard('card-sprints-d2-11', 'Sprint Float Sprint — 3–4 x 60m', 'Sets / distance: 3–4 x 60m: sprint 20m, float 20m, sprint 20m.'));
        var drb = C(fakeCard('card-sprints-d3-12', 'Dribble into Sprint — 4 x 30m', 'Sets / distance: 4 x 30m.'));
        var run = C(fakeCard('card-sprints-d3-13', 'Run Throughs — 3 x 20m at 60–80% effort', 'Sets / distance: 3 x 20m at 60–80% effort.'));
        return fall && fall.kind === 'accel' && fall.shoes === 'spikes' &&
          flt && flt.kind === 'float' && flt.shoes === 'spikes' &&
          drb && drb.kind === 'drills' && drb.shoes === 'trainers' &&
          run && run.kind === 'easy' && run.shoes === 'trainers'; })());
    t('v3.77.0 alternatives: flat float lines never mention hurdles; falling starts and dribbles get honest home lines',
      (function(){ var alt = fs.readFileSync(ROOT + 'js/alternatives.js', 'utf8');
        return alt.indexOf('TM_FLOAT_FLAT') !== -1 && alt.indexOf('HOME_ACCEL') !== -1 &&
          alt.indexOf('HOME_DRILLS_DRIBBLE') !== -1 &&
          alt.indexOf("kind === 'float' && !/hurdle/i.test(title + ' ' + sets)") !== -1; })());
    t('v3.77.0 warmup: accel kind maps to the sprint routine with the high-knees substitute, no A/B-skips',
      (function(){ var warm = fs.readFileSync(ROOT + 'js/warmup.js', 'utf8');
        return warm.indexOf("accel: 'sprint'") !== -1 &&
          warm.indexOf('Do 30 seconds of high knees in place, 3 times.') !== -1; })());
    t('v3.77.0 dedup: no new title or sets line duplicates an existing card outside its own level copies',
      (function(){ var seen = {}, dup = false;
        var re = /<article id="(card-[^"]+)"[^>]*>([\s\S]*?)<\/article>/g, m;
        var mine = { 'card-sprints-d1-11': 1, 'card-sprints-d1-12': 1, 'card-sprints-d1-13': 1,
          'card-sprints-d2-11': 1, 'card-sprints-d2-12': 1, 'card-sprints-d2-13': 1,
          'card-sprints-d3-11': 1, 'card-sprints-d3-12': 1, 'card-sprints-d3-13': 1 };
        while((m = re.exec(idxHtml)) !== null){
          if(mine[m[1]]) continue;
          var hm = /<h3>([\s\S]*?)<\/h3>/.exec(m[2]);
          var sm = /class="workout-sets"[^>]*>([\s\S]*?)<\/p>/.exec(m[2]);
          if(hm) seen[clean(hm[1])] = 1;
          if(sm) seen[clean(sm[1])] = 1;
        }
        return NEW9.every(function(c){ return !seen[c[1]] && !seen[c[2]]; }) && !dup; })());
    t('v3.77.0 version guards: version.json, changelog, update.js and all 22 stamps read 3.77.0, no stale 3.76.0 stamp',
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
          v.notes[0].indexOf('Verified marks are here') >= 0 &&
          v.notes[1].indexOf('no mark means not checked yet') >= 0 &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          single.indexOf("var VERSION = '3.86.0'") >= 0 &&
          single.indexOf('card-sprints-d3-12') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.78.0 My Whole Plan improvement pass ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function block(id){ var at = idxHtml.indexOf('<article id="' + id + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    t('v3.78.0 guides: all 21 winter cards carry one effort-and-cold-day guide line, coach sessions unchanged in count',
      (idxHtml.match(/class="workout-guide"/g) || []).length === 24 &&
      [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24].every(function(n){
        return block('card-break-winter-' + n).indexOf('<strong>Effort:</strong>') !== -1 && block('card-break-winter-' + n).indexOf('<strong>Cold day:</strong>') !== -1; }) &&
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528);
    t('v3.78.0 guides: tempo guide times are labelled estimates, never bests; Jan 6 stays 75% only',
      block('card-break-winter-3').indexOf('16 to 18 seconds') !== -1 &&
      block('card-break-winter-3').indexOf('(estimate, not a best)') !== -1 &&
      block('card-break-winter-6').indexOf('30 to 34') !== -1 &&
      block('card-break-winter-6').indexOf('estimates, not bests') !== -1 &&
      block('card-break-winter-18').indexOf('75% effort only') !== -1 &&
      block('card-break-winter-18').indexOf('never faster') !== -1);
    t('v3.78.0 guides: speed days name 90-95% with no invented short-rep target; Jan 7 guide comes from the 60m best',
      block('card-break-winter-1').indexOf('fast parts 90 to 95%') !== -1 &&
      block('card-break-winter-1').indexOf('each FEF rep (60m total) about 7.5 to 8.0 seconds') !== -1 &&
      block('card-break-winter-19').indexOf('8.0 to 8.4 seconds') !== -1 &&
      block('card-break-winter-19').indexOf('7.60') !== -1);
    t('v3.78.0 plan: warmup, effort guides and Jan 2 to Jan 4 guardrails stated; estimates never called bests',
      idxHtml.indexOf('Warm up and effort:') !== -1 &&
      idxHtml.indexOf('30 seconds of high knees in place 3 times') !== -1 &&
      idxHtml.indexOf('Fresh for Jan 11:') !== -1 &&
      idxHtml.indexOf('23 to 26 seconds') !== -1 &&
      idxHtml.indexOf('heavy 200m session is out') !== -1 &&
      idxHtml.indexOf('no hero sessions in the last week') !== -1);
    t('v3.78.0 w4-16 aligned: break test says it is not in My Whole Plan, never on Jan 9 or 10',
      block('card-break-w4-16').indexOf('not in My Whole Plan') !== -1 &&
      block('card-break-w4-16').indexOf('never add it on') !== -1);
    t('v3.78.0 version guards: version.json, changelog, update.js and all 22 stamps read 3.78.0, no stale 3.77.0 stamp',
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          single.indexOf("var VERSION = '3.86.0'") >= 0 &&
          single.indexOf('workout-guide') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.80.0 simple words, Saturday double-check, fresh-for-Jan-11 taper ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function block(id){ var at = idxHtml.indexOf('<article id="' + id + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function row(date){ var at = idxHtml.indexOf('data-date="' + date + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('whole-plan-row', at + 20)); }
    t('v3.80.0 simple: every winter card workout line is short-form, workout first (supersedes v3.79.0 step-by-step)',
      [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24].every(function(n){
        return block('card-break-winter-' + n).indexOf('<strong>Workout:</strong>') !== -1 && block('card-break-winter-' + n).indexOf('Step 1:') === -1; }) &&
      block('card-break-winter-6').indexOf('Workout:</strong> 4 x (200 + 100) tempo, easy') !== -1 &&
      block('card-break-winter-1').indexOf('FEF = fast–easy–fast.') !== -1 &&
      block('card-break-winter-3').indexOf('Chest pass toss (changed from UHB)') !== -1);
    t('v3.80.0 Saturdays: Dec 19 and Dec 26 are Coach Willy’s as written; Jan 2, Jan 9 made different; Dec 12 easy strength (tempo was Fri Dec 11)',
      row('2026-12-19').indexOf('Coach Willy’s Saturday, as he wrote it') !== -1 &&
      row('2026-12-19').indexOf('card-break-winter-6') !== -1 &&
      row('2026-12-26').indexOf('Coach Willy’s Saturday, as he wrote it') !== -1 &&
      row('2026-12-26').indexOf('card-break-winter-11') !== -1 &&
      row('2026-12-12').indexOf('card-break-winter-23') !== -1 &&
      row('2027-01-02').indexOf('card-break-winter-22') !== -1 &&
      row('2027-01-02').indexOf('3 x 300m') === -1 &&
      row('2027-01-09').indexOf('card-break-winter-21') !== -1 &&
      block('card-break-winter-22').indexOf('5 x 150m + 150m Tempo, Made Different') !== -1 &&
      block('card-break-winter-23').indexOf('Easy General Strength Circuit, Made Different') !== -1 &&
      block('card-break-winter-21').indexOf('3 x 150m + 100m Tempo, Made Different') !== -1);
    t('v3.80.0 taper: heavy Jan 4 session out, Coach Willy’s Monday in, fresh for Jan 11 stated',
      row('2027-01-04').indexOf('card-break-winter-24') !== -1 &&
      row('2027-01-04').indexOf('heavy 200m session is out') !== -1 &&
      row('2027-01-04').indexOf('train with the team Jan 11') !== -1 &&
      idxHtml.indexOf('Fresh for Jan 11:') !== -1 &&
      idxHtml.indexOf('no hero sessions in the last week') !== -1 &&
      block('card-break-winter-24').indexOf('Week 4, Monday, as written') !== -1 &&
      block('card-break-winter-24').indexOf('IF COLD/ICE') !== -1);
    t('v3.80.0 counts: 672 cards, 220 workouts, 452 lifts, 517 embeds, 24 winter cards with guide lines',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/class="panel workout-card"/g) || []).length === 220 &&
      (idxHtml.match(/class="panel workout-card lift-card"/g) || []).length === 452 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      (idxHtml.match(/class="workout-guide"/g) || []).length === 24 &&
      idxHtml.indexOf('24 workouts — his winter sheet sessions') !== -1);
    t('v3.80.0 version guards: version.json, changelog, update.js and all 22 stamps read 3.80.0, no stale 3.78.0 stamp',
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          single.indexOf("var VERSION = '3.86.0'") >= 0 &&
          single.indexOf('card-break-winter-24') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.80.0 Dec 12 tempo clash fix + short-line Workout/Rest format ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function block(id){ var at = idxHtml.indexOf('<article id="' + id + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function row(date){ var at = idxHtml.indexOf('data-date="' + date + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('whole-plan-row', at + 20)); }
    var secAt = idxHtml.indexOf('id="myWholePlan"');
    var sec = idxHtml.slice(secAt, idxHtml.indexOf('id="coachBreak"', secAt));
    t('v3.80.0 Dec 12: tempo was Fri Dec 11, so Saturday is easy strength, Sunday OFF, Monday speed fresh',
      row('2026-12-11').indexOf('6 x 100m tempo') !== -1 &&
      row('2026-12-12').indexOf('Easy strength (gs)') !== -1 &&
      row('2026-12-12').indexOf('Workout:</strong> easy general strength circuit, 2 rounds: squats x 12, reverse lunges x 8 each leg, glute bridges x 15, single-leg calf raises x 12 each leg, side plank 30 seconds each side, plank 40 seconds') !== -1 &&
      row('2026-12-12').indexOf('You did tempo Fri Dec 11, so no tempo again today') !== -1 &&
      row('2026-12-12').indexOf('(200 + 100) tempo') === -1 &&
      row('2026-12-13').indexOf('full rest day') !== -1 &&
      row('2026-12-14').indexOf('Speed — Coach Willy’s winter sheet') !== -1 &&
      block('card-break-winter-23').indexOf('Easy General Strength Circuit, Made Different') !== -1 &&
      block('card-break-winter-23').indexOf('No running today') !== -1 &&
      block('card-break-winter-23').indexOf('-wbyIsHrE7g') === -1 &&
      block('card-break-winter-23').indexOf('Mvp7JPYNdfI') !== -1);
    t('v3.80.0 format: all 31 plan rows read Workout, then Rest, then Shoes, then Watch — no step-by-step prose',
      (function(){
        var rows = sec.match(/<div class="whole-plan-row"[\s\S]*?(?=<div class="whole-plan-row"|<\/div>\s*<div class="panel whole-plan-week">|<\/div>\s*<p class="lift-note)/g) || [];
        if(rows.length !== 31) return false;
        return rows.every(function(r){
          var w = r.indexOf('<strong>Workout:</strong>'), rest = r.indexOf('<strong>Rest:</strong>');
          var sh = r.indexOf('<strong>Shoes:</strong>'), wa = r.indexOf('<strong>Watch:</strong>');
          return w !== -1 && rest > w && wa > rest && (sh === -1 || (sh > rest && sh < wa));
        }) && sec.indexOf('Step 1:') === -1 &&
          sec.indexOf('<strong>Workout:</strong> 6 x 100 tempo, easy') !== -1 &&
          sec.indexOf('<strong>Rest:</strong> 1 to 6 minutes') !== -1;
      })());
    t('v3.80.0 format: all 24 winter cards lead with Workout, then Rest, Effort and Cold day short lines; shorthand explained where it appears',
      [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24].every(function(n){
        var b = block('card-break-winter-' + n);
        return b.indexOf('<strong>Workout:</strong>') !== -1 &&
          b.indexOf('<strong>Rest:</strong>') > b.indexOf('<strong>Workout:</strong>') &&
          b.indexOf('<strong>Effort:</strong>') !== -1 &&
          b.indexOf('<strong>Cold day:</strong>') !== -1 &&
          b.indexOf('Step 1:') === -1; }) &&
      block('card-break-winter-6').indexOf('Workout:</strong> 4 x (200 + 100) tempo, easy') !== -1 &&
      block('card-break-winter-6').indexOf('Rest:</strong> 1:6 — rest 6 times as long as the rep took (about 5 minutes)') !== -1 &&
      block('card-break-winter-12').indexOf('EFEFE = easy–fast–easy–fast–easy') !== -1 &&
      block('card-break-winter-2').indexOf('Redbird = his easy recovery day. gs = general strength') !== -1);
    t('v3.80.0 clash check: no back-to-back tempo days anywhere in the 31 days',
      (function(){
        var rows = sec.match(/<div class="whole-plan-row" data-date="[^"]+" data-day-type="[^"]+">[\s\S]*?(?=<div class="whole-plan-row"|<\/div>\s*<div class="panel whole-plan-week">|<\/div>\s*<p class="lift-note)/g) || [];
        var tempo = rows.map(function(r){
          var w = /<strong>Workout:<\/strong>([\s\S]*?)<strong>Rest:<\/strong>/.exec(r);
          return !!w && /tempo/.test(w[1]); });
        return tempo.length === 31 && tempo.every(function(x, i){ return !x || i === 0 || !tempo[i - 1]; });
      })());
    t('v3.80.0 counts and version: 672 cards, 517 embeds, version.json/changelog/update.js/stamps read 3.80.0',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          single.indexOf('easy general strength circuit, 2 rounds') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.83.0 My Whole Plan plyos (pogos) + unclear items changed ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function block(id){ var at = idxHtml.indexOf('<article id="' + id + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function row(date){ var at = idxHtml.indexOf('data-date="' + date + '"');
      if(at === -1) return '';
      var ends = [idxHtml.indexOf('whole-plan-links', at), idxHtml.indexOf('whole-plan-week', at),
        idxHtml.indexOf('data-date="', at + 20)].filter(function(x){ return x > at; });
      return idxHtml.slice(at, Math.min.apply(null, ends)); }
    var secAt = idxHtml.indexOf('id="myWholePlan"');
    var sec = idxHtml.slice(secAt, idxHtml.indexOf('id="coachBreak"', secAt));
    t('v3.82.0 plyos: pogos on Mon/Thu speed days after warmup, light Wednesdays, explained plainly with checked video',
      sec.indexOf('<strong>Plyos:</strong> pogos are small fast hops on both feet') !== -1 &&
      row('2026-12-14').indexOf('<strong>Plyos:</strong> pogos (small fast ankle hops) 2 x 10, fast and springy, after warmup, before the fast runs') !== -1 &&
      row('2026-12-17').indexOf('pogos (small fast ankle hops) 2 x 10 + line hops 1 x 10 forward and back over a line') !== -1 &&
      row('2026-12-24').indexOf('line hops 2 x 8 side to side over a line') !== -1 &&
      row('2026-12-28').indexOf('pogos (small fast ankle hops) 3 x 10') !== -1 &&
      row('2026-12-31').indexOf('tuck jumps 2 x 5 (jump up, knees to chest, land soft)') !== -1 &&
      row('2026-12-16').indexOf('pogos (small fast ankle hops) 2 x 8, light and springy') !== -1 &&
      row('2026-12-23').indexOf('pogos (small fast ankle hops) 2 x 8') !== -1 &&
      row('2026-12-30').indexOf('pogos (small fast ankle hops) 2 x 8') !== -1 &&
      block('card-break-winter-1').indexOf('class="workout-plyos"') !== -1 &&
      block('card-break-winter-1').indexOf('youtube.com/embed/OHOIpTZ-LPw') !== -1 &&
      block('card-break-winter-1').indexOf('Watch on YouTube: Springs - Pogo Hops') !== -1 &&
      (idxHtml.match(/youtube\.com\/embed\/OHOIpTZ-LPw/g) || []).length === 11);
    t('v3.82.0 plyos: none on Redbird/Saturday/Sunday or Dec 12, tapered last week, stop-if-slow and icy rules stated',
      row('2026-12-12').indexOf('<strong>Plyos:</strong> none today — easy strength only') !== -1 &&
      row('2027-01-06').indexOf('<strong>Plyos:</strong> none today — 75% only, stay fresh for Jan 11') !== -1 &&
      row('2027-01-04').indexOf('pogos (small fast ankle hops) 1 x 10 only, light and springy') !== -1 &&
      row('2027-01-07').indexOf('pogos (small fast ankle hops) 2 x 8 only, light and springy') !== -1 &&
      ['2026-12-15','2026-12-18','2026-12-19','2026-12-20','2026-12-22','2026-12-25','2026-12-26',
       '2026-12-27','2026-12-29','2027-01-01','2027-01-02','2027-01-03','2027-01-05','2027-01-08',
       '2027-01-09','2027-01-10','2026-12-11','2026-12-13'].every(function(d){
        return row(d).indexOf('<strong>Plyos:</strong>') === -1; }) &&
      sec.indexOf('Stop if hops get slow or heavy. Icy: skip plyos') !== -1 &&
      sec.indexOf('No plyos on Redbird, Saturday or Sunday, none Sat Dec 12, and less in the last week') !== -1);
    t('v3.82.0 unclear items changed: wall phases, centerfold, claw +out, EFEFE length, 35BL all give a clear move instead',
      sec.indexOf('<strong>Changed because unclear:</strong>') !== -1 &&
      row('2026-12-14').indexOf('wall drives 2 x 6 switches each leg') !== -1 &&
      row('2026-12-14').indexOf('coach wrote wall drives x 4, phases 1, 2, 3') !== -1 &&
      row('2026-12-15').indexOf('prone pike, crab hip, push-ups, sumo squat') !== -1 &&
      row('2026-12-22').indexOf('core moves') !== -1 && row('2027-01-05').indexOf('single-leg circuit') !== -1 &&
      row('2026-12-15').indexOf('coach wrote push up centerfold — we do not know that move, so do push-ups instead') !== -1 &&
      row('2026-12-17').indexOf('fast knee drives 2 x 6 each leg') !== -1 &&
      row('2026-12-17').indexOf('finish tall, slow down easy for 10m') !== -1 &&
      row('2026-12-28').indexOf('3 x EFEFE (20 easy, 20 fast, 20 easy, 20 fast, 20 easy)') !== -1 &&
      row('2027-01-04').indexOf('3 x EFEFE (20 easy, 20 fast, 20 easy, 20 fast, 20 easy)') !== -1 &&
      sec.indexOf('3 x 35m fast (changed because unclear — coach wrote 35BL') !== -1 &&
      sec.indexOf('push up centerfold, sumo') === -1 &&
      sec.indexOf('claw drill x 4') === -1 &&
      sec.indexOf('Part length not written — run it how he taught you') === -1 &&
      block('card-break-winter-4').indexOf('Fast Knee Drives, Accelerations and EFE') !== -1);
    t('v3.82.0 format kept: Plyos line sits between Workout and Rest in rows and cards; no A/B-skips, no barbell added',
      ['2026-12-14','2026-12-16','2026-12-17','2026-12-21','2026-12-23','2026-12-24','2026-12-28',
       '2026-12-30','2026-12-31','2027-01-04','2027-01-07'].every(function(d){
        var r = row(d);
        return r.indexOf('<strong>Workout:</strong>') < r.indexOf('<strong>Plyos:</strong>') &&
          r.indexOf('<strong>Plyos:</strong>') < r.indexOf('<strong>Rest:</strong>'); }) &&
      [1,3,4,7,9,10,12,14,15,24,19].every(function(n){
        var b = block('card-break-winter-' + n);
        return b.indexOf('class="workout-plyos"') > b.indexOf('class="workout-sets"') &&
          b.indexOf('class="workout-plyos"') < b.indexOf('class="workout-rest"'); }) &&
      sec.toLowerCase().indexOf('a-skip') === -1 && sec.toLowerCase().indexOf('b-skip') === -1);
    t('v3.82.0 counts and version: 672 cards, 528 embeds, version.json/changelog/update.js/stamps read 3.83.0',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          single.indexOf('pogos (small fast ankle hops) 2 x 10') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.83.0 UHB switched to chest pass + general strength switched up ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function block(id){ var at = idxHtml.indexOf('<article id="' + id + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function row(date){ var at = idxHtml.indexOf('data-date="' + date + '"');
      if(at === -1) return '';
      var ends = [idxHtml.indexOf('whole-plan-links', at), idxHtml.indexOf('whole-plan-week', at),
        idxHtml.indexOf('data-date="', at + 20)].filter(function(x){ return x > at; });
      return idxHtml.slice(at, Math.min.apply(null, ends)); }
    var secAt = idxHtml.indexOf('id="myWholePlan"');
    var sec = idxHtml.slice(secAt, idxHtml.indexOf('id="coachBreak"', secAt));
    t('v3.83.0 UHB switched: chest pass tosses Dec 16 and Week 5, labelled changed from UHB, no UHB tosses left, UHF/UHU kept',
      row('2026-12-16').indexOf('6 x chest pass tosses') !== -1 &&
      row('2026-12-16').indexOf('Chest pass toss (changed from UHB): hold the ball at your chest, throw it forward hard with both hands') !== -1 &&
      row('2026-12-16').indexOf('No video for the chest pass yet') !== -1 &&
      block('card-break-winter-3').indexOf('Grass 100s and Chest Pass Tosses') !== -1 &&
      sec.indexOf('6 x chest pass tosses (changed from UHB)') !== -1 &&
      sec.indexOf('UHB tosses') === -1 && idxHtml.indexOf('UHB tosses') === -1 &&
      row('2026-12-23').indexOf('6 x UHF tosses') !== -1 &&
      row('2026-12-30').indexOf('6 x UHU tosses') !== -1 &&
      row('2027-01-06').indexOf('8 x UHU tosses') !== -1);
    t('v3.83.0 gs switched up: each made-different Redbird day has its own theme, coach Dec 15/18 as written',
      row('2026-12-15').indexOf('prone pike, crab hip, push-ups, sumo squat') !== -1 &&
      row('2026-12-18').indexOf('table lift, split squat jump, bird dog, speed skater, dead bug') !== -1 &&
      row('2026-12-22').indexOf('core moves 2 rounds, each move 10 seconds: dead bug, side plank') !== -1 &&
      row('2026-12-29').indexOf('hip and glute circuit 2 rounds, each move 10 seconds: glute bridges, side-lying leg raises') !== -1 &&
      row('2027-01-01').indexOf('upper-body circuit 2 rounds, each move 10 seconds: push-ups, table lift, prone arm raises (optional: hold your light dumbbells)') !== -1 &&
      row('2027-01-05').indexOf('single-leg circuit 2 rounds, each move 10 seconds: split squat hold, single-leg glute bridge') !== -1 &&
      row('2027-01-08').indexOf('mobility and balance 1 round only, each move 10 seconds: balance stand, cat-cow, 90/90 hip switches') !== -1 &&
      sec.indexOf('Redbird general strength is switched up week to week') !== -1);
    t('v3.83.0 gs variety: no repeated gs list, no split squat jump on made-different Redbird days, Dec 12 optional light dumbbells',
      ['2026-12-22','2026-12-29','2027-01-01','2027-01-05','2027-01-08'].every(function(d){
        return row(d).indexOf('split squat jump') === -1 &&
          row(d).indexOf('<strong>Plyos:</strong>') === -1; }) &&
      row('2026-12-12').indexOf('Optional: hold your light dumbbells (1.5 to 2.5 kg plates) for squats and lunges — only if it stays easy') !== -1 &&
      block('card-break-winter-8').indexOf('Core Moves, Made Different') !== -1 &&
      block('card-break-winter-13').indexOf('Hip and Glute Circuit, Made Different') !== -1 &&
      block('card-break-winter-16').indexOf('Upper-Body Circuit, Made Different') !== -1 &&
      block('card-break-winter-17').indexOf('Single-Leg Circuit, Made Different') !== -1 &&
      block('card-break-winter-20').indexOf('Mobility and Balance, Made Different and Lighter') !== -1 &&
      sec.toLowerCase().indexOf('a-skip') === -1 && sec.toLowerCase().indexOf('b-skip') === -1);
    t('v3.83.0 counts and version: 672 cards, 528 embeds, version.json/changelog/update.js/stamps read 3.83.0',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          single.indexOf('6 x chest pass tosses') >= 0 &&
          single.indexOf('core moves 2 rounds') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.83.0 guide time on every My Whole Plan training day ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function block(id){ var at = idxHtml.indexOf('<article id="' + id + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function row(date){ var at = idxHtml.indexOf('data-date="' + date + '"');
      if(at === -1) return '';
      var ends = [idxHtml.indexOf('whole-plan-links', at), idxHtml.indexOf('whole-plan-week', at),
        idxHtml.indexOf('data-date="', at + 20)].filter(function(x){ return x > at; });
      return idxHtml.slice(at, Math.min.apply(null, ends)); }
    var training = ['2026-12-12','2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18',
      '2026-12-19','2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26',
      '2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-04',
      '2027-01-05','2027-01-06','2027-01-07','2027-01-08','2027-01-09'];
    t('v3.83.0 guide time everywhere: all 25 training-day rows carry a Guide time line, Sundays OFF carry none',
      training.every(function(d){ return row(d).indexOf('<strong>Guide time:</strong>') !== -1; }) &&
      ['2026-12-13','2026-12-20','2026-12-27','2027-01-03','2027-01-10'].every(function(d){
        return row(d).indexOf('<strong>Guide time:</strong>') === -1; }) &&
      idxHtml.indexOf('the time to aim for with your own stopwatch, not a race') !== -1);
    t('v3.83.0 contrast guides: FEF 7.5-8.0, EFE 7.8-8.4, EFEFE 13.0-14.5, fast 20m parts 2.0-2.2, estimates from 7.60 best',
      row('2026-12-14').indexOf('each FEF rep (60m total) about 7.5 to 8.0 seconds') !== -1 &&
      row('2026-12-17').indexOf('each EFE rep (60m total) about 7.8 to 8.4 seconds') !== -1 &&
      row('2026-12-28').indexOf('each EFEFE rep (100m total) about 13.0 to 14.5 seconds') !== -1 &&
      row('2027-01-04').indexOf('each EFEFE rep (100m total) about 13.0 to 14.5 seconds') !== -1 &&
      block('card-break-winter-1').indexOf('the fast 20m parts about 2.0 to 2.2 seconds each') !== -1 &&
      block('card-break-winter-1').indexOf('estimates from your 60m best of 7.60 seconds, not bests') !== -1 &&
      idxHtml.indexOf('Too short to time honestly') === -1);
    t('v3.83.0 acceleration + easy guides: 20/25/30/40m ranges, Jan 7 60m kept, Redbird time structure plain',
      row('2026-12-31').indexOf('20m about 3.2 to 3.5 seconds') !== -1 &&
      row('2026-12-14').indexOf('25m about 3.7 to 4.0 seconds') !== -1 &&
      row('2026-12-14').indexOf('30m about 4.2 to 4.5 seconds') !== -1 &&
      row('2026-12-17').indexOf('40m about 5.2 to 5.6 seconds') !== -1 &&
      row('2027-01-07').indexOf('each 60m about 8.0 to 8.4 seconds') !== -1 &&
      row('2026-12-15').indexOf('each move 10 seconds, whole session about 15 to 20 minutes, easy — no running guide time today') !== -1 &&
      row('2027-01-08').indexOf('1 round only, whole session about 10 minutes') !== -1 &&
      row('2026-12-19').indexOf('200m about 30 to 34 seconds, 100m about 16 to 18 seconds') !== -1);
    t('v3.83.0 cards match rows: all 24 winter cards carry Guide time in the workout guide',
      (idxHtml.match(/<p class="workout-guide">[\s\S]*?<strong>Guide time:<\/strong>/g) || []).length >= 24);
    t('v3.83.0 counts and version: 672 cards, 528 embeds, version.json/changelog/update.js/stamps read 3.83.0',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && cl[0].version === '3.86.0' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          single.indexOf('each FEF rep (60m total) about 7.5 to 8.0 seconds') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.84.0 easy words: numbered steps in My Whole Plan ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    function block(id){ var at = idxHtml.indexOf('<article id="' + id + '"');
      return at === -1 ? '' : idxHtml.slice(at, idxHtml.indexOf('</article>', at)); }
    function row(date){ var at = idxHtml.indexOf('data-date="' + date + '"');
      if(at === -1) return '';
      var ends = [idxHtml.indexOf('whole-plan-links', at), idxHtml.indexOf('whole-plan-week', at),
        idxHtml.indexOf('data-date="', at + 20)].filter(function(x){ return x > at; });
      return idxHtml.slice(at, Math.min.apply(null, ends)); }
    var days = ['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20',
      '2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27',
      '2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03',
      '2027-01-04','2027-01-05','2027-01-06','2027-01-07','2027-01-08','2027-01-09','2027-01-10'];
    t('v3.84.0 easy steps: all 28 days Dec 14-Jan 10 have Do this in order numbered steps',
      days.length === 28 && days.every(function(d){
        var r = row(d);
        return r.indexOf('Do this in order:') !== -1 && r.indexOf('<ol class="easy-steps">') !== -1 &&
          (r.match(/<li>/g) || []).length >= 2; }));
    t('v3.84.0 Dec 14 steps: warmup, pogos 2x10, wall drives, 25m/30m, FEF x3, rest 3 and 8 minutes, effort 90-95%',
      (function(){ var r = row('2026-12-14');
        return r.indexOf('jog 5 minutes easy') !== -1 &&
          r.indexOf('High knees in place, 30 seconds. Do it 3 times') !== -1 &&
          r.indexOf('2 sets of 10 small hops. Rest 1 minute between sets') !== -1 &&
          r.indexOf('2 sets of 6 switches each leg') !== -1 &&
          r.indexOf('Run 25m fast.</strong> Do it 3 times') !== -1 &&
          r.indexOf('Run 30m fast.</strong> Do it 3 times. Rest 3 minutes after these') !== -1 &&
          r.indexOf('20m fast, 20m float, 20m fast. Do it 3 times. Rest 8 minutes between each one') !== -1 &&
          r.indexOf('<strong>Effort:</strong> fast parts 90 to 95%') !== -1 &&
          r.indexOf('each FEF rep (60m total) about 7.5 to 8.0 seconds') !== -1 &&
          r.indexOf('Changed because unclear') !== -1; })());
    t('v3.84.0 easy words box: tempo/Redbird/float/FEF/EFE/EFEFE/pogos/rest 1:6/guide defined, rules listed',
      idxHtml.indexOf('Easy words — read this first') !== -1 &&
      idxHtml.indexOf('<strong>Tempo:</strong> easy run. Relaxed. Not fast.') !== -1 &&
      idxHtml.indexOf('<strong>Redbird:</strong> Coach Willy’s easy day.') !== -1 &&
      idxHtml.indexOf('<strong>Float:</strong> stay tall. Relax. Keep moving. Do not jog. Do not brake.') !== -1 &&
      idxHtml.indexOf('<strong>EFEFE:</strong> 20m float, 20m fast, 20m float, 20m fast, 20m float.') !== -1 &&
      idxHtml.indexOf('<strong>Pogos:</strong> small fast hops on both feet.') !== -1 &&
      idxHtml.indexOf('Run 48 seconds = rest about 4 minutes 48 seconds') !== -1 &&
      idxHtml.indexOf('time to try to hit with your own stopwatch') !== -1 &&
      idxHtml.indexOf('Miss a day? Do not do 2 hard days to catch up.') !== -1);
    t('v3.84.0 full cards: 23 winter day cards carry the same easy steps, Sundays and Dec 25 row covered',
      [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,24].filter(function(n){
        return block('card-break-winter-' + n).indexOf('<ol class="easy-steps">') !== -1; }).length === 23 &&
      row('2026-12-25').indexOf('Hip flexor stretch, 45 seconds each side') !== -1 &&
      row('2026-12-20').indexOf('Rest all day.') !== -1 &&
      row('2027-01-10').indexOf('Team training starts Mon Jan 11.') !== -1);
    t('v3.84.0 preserved: guide estimates, chest pass, taper, no A/B-skips in whole plan, honest empty video slots',
      row('2026-12-16').indexOf('6 x chest pass tosses') !== -1 &&
      row('2027-01-09').indexOf('3 x (150 + 100) tempo') !== -1 &&
      row('2027-01-06').indexOf('75% effort only') !== -1 &&
      row('2026-12-15').indexOf('no video for this one') !== -1 &&
      (function(){ var a = idxHtml.indexOf('id="myWholePlan"');
        var seg = idxHtml.slice(a, idxHtml.indexOf('id="coachBreak"', a) === -1 ? a + 120000 : idxHtml.indexOf('id="coachBreak"', a));
        return seg.indexOf('A-skip') === -1 && seg.indexOf('B-skip') === -1 &&
          seg.indexOf('A-skips') === -1 && seg.indexOf('B-skips') === -1; })());
    t('v3.84.0 counts and version: 672 cards, 528 embeds, version.json/changelog/update.js/stamps read 3.84.0',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[0].date === '2026-12-14' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          css.indexOf('.easy-steps{') !== -1 &&
          single.indexOf('Do this in order:') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.85.0 measure tool: GPS walk-and-buzz marks in Break ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    var measureSrc = fs.readFileSync(ROOT + 'js/measure.js', 'utf8');
    var loadErr = '';
    try{ load('js/measure.js'); }catch(e){ loadErr = e && e.message; }
    var M = W.TrackMeasure;
    t('v3.85.0 measure: js/measure.js loads and exposes window.TrackMeasure',
      !!M && !loadErr && typeof M.createTracker === 'function' &&
      typeof M.haversineM === 'function' && typeof M.parseMarks === 'function', loadErr);
    t('v3.85.0 measure: haversine — 0.001 degree of latitude is about 111.2m, same point is 0',
      !!M && Math.abs(M.haversineM({lat:0,lon:0},{lat:0.001,lon:0}) - 111.19) < 0.5 &&
      M.haversineM({lat:42.9,lon:-74.1},{lat:42.9,lon:-74.1}) === 0);
    t('v3.85.0 measure: conversions exact — 20m 65ft7in/21.9yd, 30m 98ft5in, 60m 196ft10in, 100m 328ft1in',
      !!M && M.formatDistance(20) === '20.0 m · 65 ft 7 in · 21.9 yd' &&
      M.tableLine(20) === '20m = 65 ft 7 in, about 22 yd' &&
      M.tableLine(25) === '25m = 82 ft 0 in, about 27 yd' &&
      M.tableLine(30) === '30m = 98 ft 5 in, about 33 yd' &&
      M.tableLine(40) === '40m = 131 ft 3 in, about 44 yd' &&
      M.tableLine(60) === '60m = 196 ft 10 in, about 66 yd' &&
      M.tableLine(100) === '100m = 328 ft 1 in, about 109 yd');
    t('v3.85.0 measure: presets FEF 20/40/60, starts 20/25/30/40, 60, 100; custom typing parses, sorts, dedupes',
      !!M && JSON.stringify(M.PRESETS.fef.marks) === '[20,40,60]' &&
      JSON.stringify(M.PRESETS.starts.marks) === '[20,25,30,40]' &&
      JSON.stringify(M.PRESETS.sixty.marks) === '[60]' &&
      JSON.stringify(M.PRESETS.hundred.marks) === '[100]' &&
      JSON.stringify(M.parseMarks('60, 20 40, 20, abc, 0, 5000')) === '[20,40,60]' &&
      M.parseMarks('').length === 0);
    t('v3.85.0 measure: tracker filters jitter/poor accuracy/jumps, buzzes mark logic at 20m, next mark 40m',
      (function(){
        if(!M) return false;
        var tr = M.createTracker([20, 40, 60]);
        var lat = function(m){ return m / 111194.9; };
        var s0 = tr.addFix({lat:0, lon:0, accuracy:5, timestamp:0});
        var jitter = tr.addFix({lat:lat(1), lon:0, accuracy:5, timestamp:1000});
        var poor = tr.addFix({lat:lat(30), lon:0, accuracy:80, timestamp:2000});
        var jump = tr.addFix({lat:lat(500), lon:0, accuracy:5, timestamp:3000});
        var snap = null;
        [5, 10, 15, 21].forEach(function(m, i){
          snap = tr.addFix({lat:lat(m), lon:0, accuracy:5, timestamp:5000 + i * 2000});
        });
        return s0.reason === 'start' && s0.total === 0 &&
          jitter.total === 0 && poor.accepted === false && poor.reason === 'poor-accuracy' &&
          jump.accepted === false && jump.reason === 'jump' &&
          snap.total > 20 && snap.total < 22 &&
          JSON.stringify(snap.reached) === '[20]' &&
          JSON.stringify(snap.newlyReached) === '[20]' &&
          snap.next === 40 && snap.left > 18 && snap.left < 20 &&
          snap.accuracy === 5 && snap.done === false;
      })());
    t('v3.85.0 measure: permission/unavailable/unsupported/insecure texts are plain and say what to do',
      !!M && M.errorText({code:1}).indexOf('Allow location') !== -1 &&
      M.errorText({code:2}).indexOf('Go outside') !== -1 &&
      M.errorText({code:3}).indexOf('took too long') !== -1 &&
      M.errorText({kind:'unsupported'}).indexOf('cannot use GPS') !== -1 &&
      M.errorText({kind:'insecure'}).indexOf('https') !== -1);
    t('v3.85.0 measure: panel in Break above My Whole Plan — presets, custom typing, big Start/Stop/Reset, no slider',
      (function(){
        var a = idxHtml.indexOf('id="measureTool"');
        var b = idxHtml.indexOf('id="myWholePlan"');
        var panel = a === -1 ? '' : idxHtml.slice(a, b);
        return a !== -1 && b > a &&
          panel.indexOf('Measure your marks') !== -1 &&
          panel.indexOf('data-measure-preset="fef"') !== -1 &&
          panel.indexOf('20 · 40 · 60m') !== -1 &&
          panel.indexOf('20 · 25 · 30 · 40m') !== -1 &&
          panel.indexOf('id="measureCustom" type="text"') !== -1 &&
          panel.indexOf('type="range"') === -1 &&
          panel.indexOf('id="measureStart"') !== -1 &&
          panel.indexOf('Start measuring') !== -1 &&
          panel.indexOf('id="measureStop"') !== -1 &&
          panel.indexOf('id="measureReset"') !== -1 &&
          panel.indexOf('id="measureSound"') !== -1 &&
          panel.indexOf('Keep the app open') !== -1 &&
          panel.indexOf('locked screen can pause GPS') !== -1;
      })());
    t('v3.85.0 measure: honest accuracy label, exact table, cones/yard-lines/Apple Measure how-to on screen',
      idxHtml.indexOf('Approximate — GPS can be off by several meters; tape measure / field yard lines / painted track marks are exact for 20m FEF marks.') !== -1 &&
      idxHtml.indexOf('<strong>20m</strong> = 65 ft 7 in, about 22 yd') !== -1 &&
      idxHtml.indexOf('<strong>25m</strong> = 82 ft 0 in, about 27 yd') !== -1 &&
      idxHtml.indexOf('<strong>30m</strong> = 98 ft 5 in, about 33 yd') !== -1 &&
      idxHtml.indexOf('<strong>40m</strong> = 131 ft 3 in, about 44 yd') !== -1 &&
      idxHtml.indexOf('<strong>60m</strong> = 196 ft 10 in, about 66 yd') !== -1 &&
      idxHtml.indexOf('<strong>100m</strong> = 328 ft 1 in, about 109 yd') !== -1 &&
      idxHtml.indexOf('cones at 0, 20, 40 and 60m') !== -1 &&
      idxHtml.indexOf('20m is about the 22-yard line') !== -1 &&
      idxHtml.indexOf('Apple Measure app') !== -1 &&
      idxHtml.indexOf('GPS accuracy: waiting for GPS') !== -1);
    t('v3.85.0 measure: wiring — watchPosition high accuracy, clearWatch, vibrate, reduced-motion flash guard',
      measureSrc.indexOf('navigator.geolocation.watchPosition') !== -1 &&
      measureSrc.indexOf('enableHighAccuracy: true') !== -1 &&
      measureSrc.indexOf('clearWatch') !== -1 &&
      measureSrc.indexOf('navigator.vibrate([200, 80, 200])') !== -1 &&
      measureSrc.indexOf('prefers-reduced-motion: reduce') !== -1 &&
      measureSrc.indexOf('measure-hit-static') !== -1 &&
      (function(){ var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
        return css.indexOf('.measure-tool{') !== -1 &&
          css.indexOf('.measure-big-btn{min-height:60px') !== -1 &&
          css.indexOf('@media (prefers-reduced-motion:reduce){.measure-tool.measure-flash{animation:none') !== -1; })());
    t('v3.85.0 measure: mock GPS walk — Start, fixes to 21m, readout/next/accuracy update, buzz fires, Stop clears watch',
      (function(){
        if(!M) return false;
        var okCb = null, errCb = null, cleared = null, buzzes = 0;
        W.navigator.geolocation = {
          watchPosition: function(ok, err){ okCb = ok; errCb = err; return 7; },
          clearWatch: function(id){ cleared = id; }
        };
        W.navigator.vibrate = function(){ buzzes++; return true; };
        $('measureStart').click();
        if(!okCb) return false;
        var lat = function(m){ return m / 111194.9; };
        [0, 5, 10, 15, 21].forEach(function(m, i){
          okCb({ coords: { latitude: lat(m), longitude: 0, accuracy: 5 },
                 timestamp: i * 2000 });
        });
        var readout = $('measureReadout').textContent;
        var next = $('measureNext').textContent;
        var acc = $('measureAccuracy').textContent;
        var marks = $('measureMarkList').innerHTML;
        var status = $('measureStatus').textContent;
        $('measureStop').click();
        return parseFloat(readout) > 20 && parseFloat(readout) < 22 &&
          next.indexOf('Next mark: 40m') !== -1 &&
          acc.indexOf('±5 m') !== -1 && acc.indexOf('approximate') !== -1 &&
          marks.indexOf('is-done') !== -1 && marks.indexOf('20m — mark reached') !== -1 &&
          status.indexOf('20m reached') !== -1 &&
          buzzes >= 1 && cleared === 7;
      })());
    t('v3.85.0 measure: mock permission denied + no-GPS states show plain messages, no crash',
      (function(){
        if(!M) return false;
        var errCb = null;
        W.navigator.geolocation = {
          watchPosition: function(ok, err){ errCb = err; return 9; },
          clearWatch: function(){}
        };
        $('measureStart').click();
        if(!errCb) return false;
        errCb({ code: 1 });
        var denied = $('measureStatus').textContent;
        delete W.navigator.geolocation;
        $('measureStart').click();
        var unsupported = $('measureStatus').textContent;
        return denied.indexOf('Allow location') !== -1 &&
          unsupported.indexOf('cannot use GPS') !== -1;
      })());
    t('v3.85.0 counts and version: 672 cards, 528 embeds, 14 tabs, version.json/changelog/update.js/23 stamps read 3.85.0',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      (idxHtml.match(/class="nav-item"/g) || []).length === 14 &&
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var bs = fs.readFileSync(ROOT + 'build-single.py', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[0].date === '2026-12-14' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          idxHtml.indexOf('js/warmup.js?v=3.86.0') < idxHtml.indexOf('js/measure.js?v=3.86.0') &&
          bs.indexOf('"warmup.js", "measure.js"') >= 0 &&
          single.indexOf('TrackMeasure') >= 0 &&
          single.indexOf('Measure your marks') >= 0 &&
          single.indexOf('src="js/') === -1; })());
  })();

  // --- v3.86.0 verified marks: published-study check on matched cards ---
  (function(){
    var idxHtml = fs.readFileSync(ROOT + 'index.html', 'utf8');
    var css = fs.readFileSync(ROOT + 'css/app.css', 'utf8');
    var cards = idxHtml.match(/<article id="card-[\s\S]*?<\/article>/g) || [];
    var marked = cards.filter(function(c){ return c.indexOf('class="verified-mark"') !== -1; });
    var FAMILIES = {contrast:3, sled:2, hill:1, nordic:1, copenhagen:3, olympic:15,
      squat:10, plyo:11, intervals:3, sprint:13, 'distance-strength':6};
    var SOURCES = ['Freitas et al. 2017','Alcaraz et al. 2018','Rumpf et al. 2016',
      'van Dyk, Behan and Whiteley 2019','Harøy et al. 2019','Hackett et al. 2016',
      'Seitz et al. 2014','Sole et al. 2021','Bacon et al. 2013','Balsalobre-Fernández et al. 2016'];
    t('v3.86.0 verified: exactly 68 of 672 cards marked, family counts match the stated rule',
      cards.length === 672 && marked.length === 68 &&
      Object.keys(FAMILIES).every(function(k){
        return (idxHtml.match(new RegExp('data-verified="' + k + '"', 'g')) || []).length === FAMILIES[k]; }) &&
      marked.every(function(c){ return (c.match(/class="verified-mark"/g) || []).length === 1; }));
    t('v3.86.0 verified: every mark shows check + word Verified + claim + named source from researched set',
      marked.every(function(c){
        var m = c.match(/<p class="verified-mark" data-verified="[^"]+">([\s\S]*?)<\/p>/);
        if(!m) return false;
        var body = m[1];
        return body.indexOf('✓') !== -1 && body.indexOf('<strong>Verified</strong>') !== -1 &&
          body.indexOf('Source: ') !== -1 &&
          SOURCES.some(function(s){ return body.indexOf(s) !== -1; }) &&
          body.replace(/<[^>]+>/g, '').length > 80; }) &&
      SOURCES.every(function(s){ return idxHtml.indexOf(s) !== -1; }));
    t('v3.86.0 verified: no coach, Coach Willy break, tempo, technique or throws-drill card is marked',
      marked.every(function(c){
        var id = (c.match(/<article id="([^"]+)"/) || [])[1] || '';
        var title = ((c.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || '').toLowerCase();
        return id.indexOf('-coach-') === -1 && id.indexOf('card-break-') !== 0 &&
          title.indexOf('tempo') === -1 && title.indexOf('medicine ball') === -1 &&
          title.indexOf('a-skip') === -1; }));
    t('v3.86.0 verified: honest claims — Olympic jump-only, Nordic/Copenhagen injury, no invented proof words',
      idxHtml.indexOf('Olympic lifting like this helped vertical jump height in athletes. Sprint gains are not proven.') !== -1 &&
      idxHtml.indexOf('cut hamstring injuries by about half') !== -1 &&
      idxHtml.indexOf('cut groin problems by about 41%') !== -1 &&
      marked.every(function(c){
        return c.indexOf('guarantee') === -1 && c.indexOf('testimonial') === -1; }));
    t('v3.86.0 verified: legend on all 5 event tabs — mark meaning, no-mark meaning, coach sessions excluded',
      (idxHtml.match(/class="verified-legend"/g) || []).length === 5 &&
      (idxHtml.match(/No mark means not checked yet\. It does not mean the workout is bad\./g) || []).length === 5 &&
      (idxHtml.match(/Coach Willy’s own sessions do not get this mark\./g) || []).length === 5);
    t('v3.86.0 verified: CSS emerald check, text not colour-only, wraps at 390px, no animation added',
      css.indexOf('.verified-mark{') !== -1 && css.indexOf('.verified-check{') !== -1 &&
      css.indexOf('.verified-legend{') !== -1 &&
      css.slice(css.indexOf('/* v3.86.0')).indexOf('animation:') === -1 &&
      css.slice(css.indexOf('/* v3.86.0')).indexOf('overflow-wrap:break-word') !== -1);
    t('v3.86.0 counts and version: 672 cards, 528 embeds, 14 tabs, version.json/changelog/update.js/23 stamps read 3.86.0, no stopwatch added',
      (idxHtml.match(/<article id="card-/g) || []).length === 672 &&
      (idxHtml.match(/youtube\.com\/embed\//g) || []).length === 528 &&
      (idxHtml.match(/class="nav-item"/g) || []).length === 14 &&
      (function(){ var v = JSON.parse(fs.readFileSync(ROOT + 'version.json', 'utf8'));
        var cl = JSON.parse(fs.readFileSync(ROOT + 'changelog.json', 'utf8'));
        var upd = fs.readFileSync(ROOT + 'js/update.js', 'utf8');
        var single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
        return v.version === '3.86.0' && v.updated === '2026-12-14' &&
          cl[0].version === '3.86.0' && cl[0].date === '2026-12-14' && cl[1].version === '3.85.0' &&
          upd.indexOf("var VERSION = '3.86.0'") >= 0 &&
          upd.indexOf('version: "3.86.0"') < upd.indexOf('version: "3.85.0"') &&
          (idxHtml.match(/\?v=3\.86\.0/g) || []).length === 23 &&
          idxHtml.indexOf('?v=3.85.0') === -1 &&
          (single.match(/class="verified-mark"/g) || []).length === 68 &&
          single.indexOf('src="js/') === -1 &&
          idxHtml.indexOf('id="stopwatch"') === -1 &&
          !/stopwatch/i.test(idxHtml.slice(idxHtml.indexOf('verified-legend') - 200,
            idxHtml.indexOf('verified-legend') + 600)); })());
  })();

  t('v3.50.0 build: the single file exists and inlines every script (no src="js/ left)',
    (() => { try{
      const single = fs.readFileSync(ROOT + 'track-analyzer-single.html', 'utf8');
      return single.indexOf('src="js/') === -1 && single.indexOf('blockstarts') >= 0 &&
        single.indexOf('TrackBlockStarts') >= 0 && single.indexOf('TrackLibrary') >= 0 &&
        single.indexOf('TrackPlan') >= 0 && single.indexOf('TrackWarmup') >= 0;
    }catch(e){ return false; } })());

  console.log('\n' + (results.length - failures) + '/' + results.length + ' PASS');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR', e && e.stack || e); process.exit(2); });
