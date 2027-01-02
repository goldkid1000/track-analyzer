/* Track Analyzer — rig engine (v2.2.0)
 * v4.0.2: truthful scan — enter gate core visibility >0.65, stay
 * hysteresis >0.50, EMA landmark smoothing (alpha 0.5), and a crop
 * ROI second pass when the athlete is small (<80px at base input).
 * v4.0.1: HUMAN-ONLY scan — person segmentation + confidence/anatomy
 * gate on every path; background objects draw/score nothing.
 * v3.103.0 staged (Dec 28 wicket videos): small-subject second pass.
 * Athlete ~1/3 frame height; at 320px inference ~60px tall, legs guessy.
 * Weak first pose (null, <12 visible, or bbox height <0.45) retries once
 * at 640px wide; stronger result wins. No metric invented from weak pose.
 *
 * v3.51.0 (Dec 8: skeleton rig enhancement):
 * - Side colours: left arm/leg bones draw blue, right bones orange,
 *   torso stays white — in a sprint side view you can finally tell
 *   which leg is which. A joint the analyzer flagged still draws red.
 * - Live angles on the rig: hip and knee angles on both legs, plus
 *   trunk lean from upright, drawn as small arcs with the degrees —
 *   the same angles the AI feedback talks about, shown where they
 *   happen. Angles come from the drawn landmarks in screen space.
 * - Small left/right key in the corner of the camera view.
 *
 * v2.2.0 (from Giel's Oct 17 video: rig tangled over the face on
 * close-up, rig floating on a black feed):
 * - Smooth rig: the draw loop interpolates between the last two
 *   inference results at the display refresh rate (up to 120Hz on
 *   ProMotion), so the rig glides instead of jumping pose to pose.
 *   Inference itself still runs at device speed — the rig redraws
 *   between results. A huge jump snaps (teleport guard).
 * - Stale rig: if no fresh inference lands in 600ms, the rig clears
 *   instead of drawing a frozen pose over a black/frozen feed.
 * - Close-up guard: hands only draw when the pose has torso anchors
 *   (a shoulder AND a hip). On a face close-up the pose is gated off
 *   but the hand model can still hallucinate a "hand" on the face —
 *   drawing that alone was the tangled knot over the face.
 * - Live fps: TrackRig.getFps() returns {draw, infer} — the rig
 *   redraw rate and successful inferences in the last second.
 *
 * v2.1.7 fixes (from Giel's 22s screen recording of v2.1.6 dual mode):
 * - Visibility gating: only joints the model actually sees get drawn.
 *   MediaPipe returns all 33 pose landmarks even for joints it cannot
 *   see (back view, occluded, out of frame) with low visibility — drawing
 *   them put a "head blob" in the middle of the back and tangled the rig
 *   on close-ups. Fewer than 6 visible joints = no rig, not garbage.
 * - Face = one small head marker from visible face joints, never a blob
 *   of overlapping face dots. Hands = small dots + thin lines, and only
 *   when the hand is confidently detected (handedness score >= 0.6).
 * - The rig maps through the video's real displayed rect (object-fit
 *   contain/cover aware). The old code mapped straight to canvas size
 *   while the video was object-fit: cover (cropped) — the rig sat OFF
 *   the person.
 * - Status lines tell the truth: a rig that draws reports 'ok' (that
 *   was never emitted before, so the line could never say "on"), and
 *   poseFail only fires on sustained failure with NO rig drawing.
 * - Hands run on a bigger frame (640px) — at 320px a hand at arm's
 *   length is ~25px and palm detection fails most frames, which is why
 *   the app said "No hand seen" while a hand was plainly up.
 * - Gestures are smoothed: a new finger count needs 2 consecutive
 *   inferences to count, and one dropped frame keeps the last count
 *   for 500ms instead of resetting the hold timer.
 * - Unseen joints get a 300ms grace before they disappear (no pop).
 *
 * One rig engine for every camera: the single camera (draw-only — the AI
 * Analyzer already runs pose there) and BOTH two-camera feeds (the engine
 * runs pose + hands itself). The rig draws ON the person in the video:
 * full pose (all 33 landmarks the camera can see) PLUS both hands with
 * every finger joint (21 landmarks per hand).
 *
 * TIMING: inference is decoupled from drawing. Pose/hands inference
 * runs at a CAPPED rate on a DOWNSCALED frame (~320px wide —
 * pose/hands don't need full resolution), one feed at a time,
 * alternating between cameras — never two full-rate pipelines. The
 * draw loop runs on requestAnimationFrame and SNAPS to the latest
 * inference result every frame (k=1, no interpolation, no grace) —
 * v2.1.8 killed the glide; v2.1.9 also killed the step-down throttle
 * below, which used to cut each feed to ~2 fresh poses/sec on slow
 * phones and read as lag. The in-flight guard (inferBusy) is the only
 * throttle now: a new inference never starts while one is running,
 * so the pipeline can never pile up.
 *
 * v3.68.0 (Dec 10: rig sync — tighter lock, honest pace):
 * - ADAPTIVE CADENCE. The inference interval is no longer a fixed
 *   140ms: every completed inference is timed, and the interval
 *   follows the device — 100ms on a fast phone (under 70ms per
 *   inference), 200ms on a slow one (over 170ms), 140ms in between,
 *   with a dead band (70–90ms, 150–170ms) so it never flip-flops.
 *   The in-flight guard stays the only hard throttle, so the
 *   pipeline still cannot pile up. The last measured inference time
 *   is readable (TrackRig._test.getQuality().lastInferMs) — the app
 *   never claims a rate it is not measuring.
 * - LOCK STATE. TrackRig.getLockState(key) reports 'locked' (a fresh
 *   pose within 800ms), 'lost' (the rig had a body and lost it),
 *   'searching' (camera on, no body found yet) or 'off' (no camera).
 *   The Analyzer HUD shows that state in plain words, so the athlete
 *   always knows whether the skeleton is actually on them.
 * v3.75.0 (Dec 11 block-start videos: leg identity in the crouch):
 * - LEG SWAP GUARD. In a crouched set the two legs overlap and the
 *   model can swap left/right leg joints for a frame — the blue leg
 *   jumps to the orange leg's spot and back, which reads as jitter
 *   and breaks trust in the rig sync. guardLegSwaps() spots the
 *   swap signature (each twin landed where the other just was,
 *   after an implausible jump) and holds those joints at their
 *   previous spot for that one frame. A real leg crossing persists,
 *   so the same signature on the next inference is accepted — fast
 *   drive movement is delayed by at most one inference, never
 *   frozen. Low-visibility leg joints also get a small jitter
 *   deadband. Unseen joints are untouched: nothing is drawn that
 *   the model did not see.
 * - What is NOT claimed: pose still runs at device speed (typically
 *   15–30/sec per feed on a phone); the 120Hz number is the rig
 *   REDRAW rate only, and the UI says exactly that.
 * The draw loop allocates nothing per frame (preallocated stores,
 * fixed bone lists, no Object.keys, one clearRect per canvas).
 *
 * If pose/hands can't load (CDN blocked), the engine reports it through
 * each rig's onStatus callback instead of silently drawing nothing:
 * 'poseFail' = skeleton couldn't load, 'handsFail' = pose works but
 * hand tracking didn't load (no hand signs), 'ok' = running normally.
 * ('smooth' is an old stepped-down report — treated as 'ok'.)
 * v4.9.2 perf: the draw loop STOPS when no rig needs a frame (idle
 * camera-off / other tab / cleared skeleton used to spin rAF at up to
 * 120Hz forever, reading offsetParent every frame). Offscreen rigs
 * pause via IntersectionObserver, identical settled frames are not
 * repainted, angle labels use a text outline instead of shadowBlur,
 * and unregister removes every listener/observer the rig added.
 * Interpolation/extrapolation math is untouched (v4.9.0 sync).
 */
(function(){
'use strict';
/* Full pose connections (MediaPipe POSE_CONNECTIONS): face, torso, arms,
 * legs, feet — every part the camera can see. */
var POSE_BONES = [[0,1],[1,2],[2,3],[3,7],[0,4],[4,5],[5,6],[6,8],[9,10],
  [11,12],[11,13],[13,15],[15,17],[15,19],[15,21],[17,19],
  [12,14],[14,16],[16,18],[16,20],[16,22],[18,20],
  [11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28],
  [27,29],[28,30],[29,31],[30,32],[27,31],[28,32]];
/* Full hand connections: wrist -> each finger's joints, tip to tip. */
var HAND_BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],
  [5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],
  [13,17],[17,18],[18,19],[19,20],[0,17]];
var FINGER_PAIRS = [[4,3],[8,6],[12,10],[16,14],[20,18]]; // [tip, pip]

/* Pure interpolation step: moves cur toward target by fraction k.
 * Never overshoots (0 < k < 1). Used by the draw loop AND the tests. */
function lerpStep(cur, target, k){
  if(k <= 0) return cur;
  if(k >= 1) return target;
  return cur + (target - cur) * k;
}
/* Finger counting from JOINTS, not just fingertips: a finger counts
 * when its tip sits clearly farther from the wrist than its middle
 * (PIP) joint. lm = array of 21 {x, y} hand landmarks, or null. */
function countFingers(lm){
  if(!lm || lm.length < 21 || !lm[0]) return -1;
  function d(a, b){ return Math.hypot(a.x - b.x, a.y - b.y); }
  var wrist = lm[0], count = 0;
  FINGER_PAIRS.forEach(function(pair){
    if(lm[pair[0]] && lm[pair[1]] && d(wrist, lm[pair[0]]) > d(wrist, lm[pair[1]]) * 1.12) count++;
  });
  return count;
}
/* Best hand for a gesture: prefer a hand showing 1 or 2 fingers
 * (the two hand signs); otherwise the first hand's count; none => -1. */
function bestHandCount(hands){
  if(!hands || !hands.length) return -1;
  var counts = [];
  for(var i = 0; i < hands.length; i++) counts.push(countFingers(hands[i]));
  for(var j = 0; j < counts.length; j++) if(counts[j] === 1 || counts[j] === 2) return counts[j];
  return counts[0];
}
/* Face visible + roughly facing the camera: nose + both eyes visible,
 * nose near the midpoint between the eyes (not profile). lm = array of
 * pose landmarks (full 33), each {x, y, visibility}. */
function isFrontalPose(lm){
  function vis(pt){ return !!pt && (pt.visibility === undefined || pt.visibility > 0.5); }
  var nose = lm && lm[0], le = lm && lm[2], re = lm && lm[5];
  if(!vis(nose) || !vis(le) || !vis(re)) return false;
  var eyeDist = Math.abs(le.x - re.x);
  if(eyeDist < 0.02) return false;
  var mid = (le.x + re.x) / 2;
  return Math.abs(nose.x - mid) < 0.35 * eyeDist;
}

/* ---- Preallocated landmark stores: no per-frame allocations ---- */
function poseStore(){
  return { x: new Float32Array(33), y: new Float32Array(33),
    v: new Float32Array(33), has: new Uint8Array(33),
    /* Float64: grace timestamps are Date.now() values (~1.7e12) —
     * float32 cannot hold those precisely and the grace math breaks. */
    unseen: new Float64Array(33) };
}
function handStore(){
  return { x: new Float32Array(21), y: new Float32Array(21), has: new Uint8Array(21), unseen: new Float64Array(21) };
}
/* Step a display store toward a target store, in place, no allocation.
 * Joints the target can't see get a short grace window (default 300ms)
 * before they disappear — one dropped frame no longer makes the rig
 * pop or flicker. Seen joints glide. */
function stepPoseStore(display, target, k, nowMs, graceMs){
  if(nowMs === undefined) nowMs = Date.now();
  if(graceMs === undefined) graceMs = 300;
  for(var i = 0; i < 33; i++){
    if(target.has[i]){
      display.has[i] = 1;
      display.x[i] = lerpStep(display.x[i], target.x[i], k);
      display.y[i] = lerpStep(display.y[i], target.y[i], k);
      display.v[i] = target.v[i];
      display.unseen[i] = 0;
    } else if(display.has[i]){
      /* v2.1.8: grace 0 means vanish the same frame — no lingering
       * joints after the body leaves. */
      if(graceMs <= 0){ display.has[i] = 0; display.unseen[i] = 0; }
      else if(!display.unseen[i]) display.unseen[i] = nowMs;
      else if(nowMs - display.unseen[i] > graceMs){ display.has[i] = 0; display.unseen[i] = 0; }
    }
  }
}
function stepHandStore(display, target, k, nowMs, graceMs){
  if(nowMs === undefined) nowMs = Date.now();
  if(graceMs === undefined) graceMs = 300;
  for(var i = 0; i < 21; i++){
    if(target.has[i]){
      display.has[i] = 1;
      display.x[i] = lerpStep(display.x[i], target.x[i], k);
      display.y[i] = lerpStep(display.y[i], target.y[i], k);
      display.unseen[i] = 0;
    } else if(display.has[i]){
      if(graceMs <= 0){ display.has[i] = 0; display.unseen[i] = 0; }
      else if(!display.unseen[i]) display.unseen[i] = nowMs;
      else if(nowMs - display.unseen[i] > graceMs){ display.has[i] = 0; display.unseen[i] = 0; }
    }
  }
}
function clearPoseStore(s){ for(var i = 0; i < 33; i++) s.has[i] = 0; }
function clearHandStore(s){ for(var i = 0; i < 21; i++) s.has[i] = 0; }
/* Fill a pose store from a dict {idx: {x, y, v}} (single-camera path)
 * or from a raw 33-landmark array (dual inference path). */
/* v2.1.7: visibility gating — a landmark only counts when the model
 * actually sees it. MediaPipe Pose always returns all 33 landmarks, even
 * for joints it cannot see (back view, occluded, out of frame); those come
 * back with low visibility. Drawing them is what put the "head blob" in
 * the middle of the back and tangled the rig on close-ups. */
function landmarkOK(pt){
  if(!pt || pt.x === undefined || pt.y === undefined) return false;
  var v = (pt.v === undefined ? pt.visibility : pt.v);
  if(v !== undefined && v !== null && v < 0.5) return false;
  if(pt.x < -0.1 || pt.x > 1.1 || pt.y < -0.1 || pt.y > 1.1) return false;
  return true;
}

/* v4.0.1 HUMAN-ONLY GATE. MediaPipe Pose always returns 33 points,
 * even when it has latched onto a hurdle, cone, chair, fence or other
 * background object. A pose is accepted only when it is anatomically
 * a person: confident shoulder+hip anchors, enough visible joints, a
 * real arm and leg chain, plausible torso/limb proportions, and —
 * when MediaPipe's person segmentation mask is available — the core
 * joints must actually sit inside the segmented person, not on the
 * background. Anything else is rejected whole: no skeleton, no score,
 * no guessed joints. maskSample(x,y) -> 0..1 person probability. */
function humanPoseGate(lm, maskSample, opts){
  /* v4.0.2 hysteresis: ENTERING a lock needs core visibility >0.65
   * (research bar; MediaPipe defaults are 0.5). STAYING locked uses
   * the looser >0.50 bar so a real athlete does not flicker off on
   * one softer frame — but a background object can never ENTER. */
  var stay = !!(opts && opts.stay);
  var coreMin = stay ? 0.50 : 0.65;
  var stats = { visible:0, jointsSeen:0, coreVis:0, meanVis:0, bbox:null };
  function fail(reason){ var r={ ok:false, reason:reason }; for(var k in stats) r[k]=stats[k]; return r; }
  if(!lm || lm.length < 33) return fail('no-pose');
  function vis(i){ var p=lm[i]; if(!p) return 0; var v=(p.v===undefined?p.visibility:p.v); return v===undefined?1:v; }
  function pt(i){ return lm[i]; }
  function dist(a,b){ return Math.hypot(pt(a).x-pt(b).x, pt(a).y-pt(b).y); }
  var core=[11,12,23,24];
  for(var c=0;c<core.length;c++) if(!pt(core[c]) || !isFinite(pt(core[c]).x) || !isFinite(pt(core[c]).y)) return fail('no-core');
  stats.coreVis = Math.min(Math.max(vis(11),vis(12)), Math.max(vis(23),vis(24)));
  var visible=0, minX=9,maxX=-9,minY=9,maxY=-9, visSum=0;
  for(var i=0;i<33;i++){
    if(!pt(i) || !isFinite(pt(i).x) || !isFinite(pt(i).y)) continue;
    if(pt(i).x < -0.15 || pt(i).x > 1.15 || pt(i).y < -0.15 || pt(i).y > 1.15) continue;
    if(vis(i) > 0.50){ visible++; visSum += vis(i);
      if(pt(i).x<minX)minX=pt(i).x; if(pt(i).x>maxX)maxX=pt(i).x;
      if(pt(i).y<minY)minY=pt(i).y; if(pt(i).y>maxY)maxY=pt(i).y; }
  }
  stats.visible = visible; stats.jointsSeen = visible;
  stats.meanVis = visible ? visSum/visible : 0;
  if(visible) stats.bbox = { x:minX, y:minY, w:maxX-minX, h:maxY-minY };
  if(Math.max(vis(11),vis(12)) <= coreMin) return fail('shoulder-confidence');
  if(Math.max(vis(23),vis(24)) <= coreMin) return fail('hip-confidence');
  if(visible < 10) return fail('too-few-visible-joints');
  var bw=maxX-minX, bh=maxY-minY;
  function mid(a,b){ return { x:(pt(a).x+pt(b).x)/2, y:(pt(a).y+pt(b).y)/2 }; }
  var sh=mid(11,12), hip=mid(23,24);
  var torso=Math.hypot(sh.x-hip.x, sh.y-hip.y);
  /* v4.11.4 set-position close-up: in the blocks, bent over and close
   * to the camera, a real athlete breaks the upright proportions
   * (torso most of the bbox height, bbox nearly frame-wide) and the
   * gate rejected them whole — status said skeleton on, nothing drew.
   * When MediaPipe's own person mask confirms the core joints sit
   * inside a segmented person, those proportion bars relax; without
   * mask confirmation (background object, no mask) nothing changes. */
  var maskStrong=false;
  if(typeof maskSample === 'function'){
    var probe0=[11,12,23,24,13,14,25,26,15,16,27,28], in0=0, n0=0;
    for(var m0=0;m0<probe0.length;m0++){
      if(vis(probe0[m0]) <= 0.50) continue;
      var pv0=maskSample(pt(probe0[m0]).x, pt(probe0[m0]).y);
      if(pv0 === null || pv0 === undefined || !isFinite(pv0)) continue;
      n0++; if(pv0 > 0.35) in0++;
    }
    var hipIn0=maskSample(hip.x,hip.y);
    maskStrong = n0 >= 4 && in0/n0 >= 0.75 &&
      hipIn0 !== null && hipIn0 !== undefined && isFinite(hipIn0) && hipIn0 > 0.35;
  }
  /* A crouch in the blocks is short but wide; a far bystander is short and narrow. */
  var crouched = bh >= 0.08 && bw >= 0.15 && bw > bh && visible >= 20;
  if((bh < 0.15 && !crouched) || bh > 1.10 || bw < 0.03 || bw > (maskStrong ? 1.05 : 0.90)) return fail('not-person-sized');
  if(torso < 0.05 || torso > (maskStrong ? 0.65 : 0.55)) return fail('torso-size');
  if(torso/bh < 0.10 || torso/bh > (maskStrong || crouched ? 1.2 : 0.70)) return fail('torso-proportion');
  if(dist(11,12) > 1.35*torso || dist(23,24) > 1.10*torso) return fail('torso-width');
  function chain(a,b,c2){ return Math.min(vis(a),vis(b),vis(c2)); }
  var legL=chain(23,25,27), legR=chain(24,26,28);
  var armL=chain(11,13,15), armR=chain(12,14,16);
  /* In the blocks the feet hide the ankles: a crouch may pass on hip + knee. */
  if(Math.max(legL,legR) <= 0.50 && !(crouched && Math.max(Math.min(vis(23),vis(25)), Math.min(vis(24),vis(26))) > 0.50)) return fail('no-leg-chain');
  if(Math.max(armL,armR) <= 0.45) return fail('no-arm-chain');
  var segs=[[23,25],[25,27],[24,26],[26,28],[11,13],[13,15],[12,14],[14,16]];
  var checked=0, plausible=0;
  for(var sg=0;sg<segs.length;sg++){
    var a=segs[sg][0], b=segs[sg][1];
    if(vis(a) <= 0.50 || vis(b) <= 0.50) continue;
    if(pt(a).x < -0.15 || pt(a).x > 1.15 || pt(a).y < -0.15 || pt(a).y > 1.15 || pt(b).x < -0.15 || pt(b).x > 1.15 || pt(b).y < -0.15 || pt(b).y > 1.15) continue;
    checked++;
    var r=dist(a,b)/torso;
    if(r >= 0.18 && r <= (maskStrong ? 2.20 : 1.85)) plausible++;
  }
  if(checked < 3 || plausible < checked) return fail('limb-proportions');
  if(typeof maskSample === 'function'){
    var inside=0, sampled=0;
    var probe=[11,12,23,24,13,14,25,26,15,16,27,28];
    for(var m=0;m<probe.length;m++){
      var idx=probe[m]; if(vis(idx) <= 0.50) continue;
      var pv=maskSample(pt(idx).x, pt(idx).y);
      if(pv === null || pv === undefined || !isFinite(pv)) continue;
      sampled++; if(pv > 0.35) inside++;
    }
    var coreIn=maskSample(hip.x,hip.y);
    if(sampled >= 4 && inside/sampled < 0.60) return fail('outside-person-mask');
    if(coreIn !== null && coreIn !== undefined && isFinite(coreIn) && coreIn <= 0.20) return fail('hip-outside-person-mask');
  }
  var ok={ ok:true, reason:'human', torso:torso };
  for(var k2 in stats) ok[k2]=stats[k2];
  return ok;
}
function isHumanPose(lm, maskSample, opts){ return humanPoseGate(lm, maskSample, opts).ok; }
/* v4.0.2 EMA smoothing (alpha 0.5, sports): each joint moves halfway
 * to the new measurement — jitter halves, a real sprint step still
 * lands in ~2 frames. A teleport (>0.35 frame hip jump) snaps: that
 * is a new subject/camera move, never smoothed across. Works on the
 * landmark array (analyzer/rig inference) and the pose dict. */
function emaSmoothLandmarks(prev, lm, alpha){
  if(!lm) return null;
  var a = (typeof alpha === 'number' && alpha > 0 && alpha <= 1) ? alpha : 0.5;
  function get(src,i){ return src ? src[i] : null; }
  function visOf(p){ if(!p) return 0; var v=(p.v===undefined?p.visibility:p.v); return v===undefined?1:v; }
  var ph=get(prev,23), ch=get(lm,23);
  var snap = !prev || !ph || !ch || Math.hypot(ph.x-ch.x, ph.y-ch.y) > 0.35;
  var isArr = Array.isArray(lm);
  var out = isArr ? [] : {};
  for(var i=0;i<33;i++){
    var cur=get(lm,i); if(!cur){ if(isArr) out[i]=cur; continue; }
    var old=get(prev,i);
    var pt={ x:cur.x, y:cur.y };
    if(cur.visibility !== undefined) pt.visibility=cur.visibility;
    if(cur.v !== undefined) pt.v=cur.v;
    if(cur.z !== undefined) pt.z=cur.z;
    if(!snap && old && isFinite(old.x) && isFinite(old.y) && visOf(cur) > 0.5 && visOf(old) > 0.5){
      pt.x = old.x + (cur.x-old.x)*a;
      pt.y = old.y + (cur.y-old.y)*a;
    }
    out[i]=pt;
  }
  return out;
}
/* v4.0.2 tracking hysteresis state. Enter only on a strict gate pass;
 * stay through softer passes; drop the lock after 3 misses or 600ms
 * unseen. The skeleton itself clears on the FIRST miss (no stale
 * drawing) — only the threshold memory lingers. */
function trackingStep(state, gate, nowMs){
  state = state || { locked:false, misses:0, lastOkT:0 };
  var now = (typeof nowMs === 'number' && isFinite(nowMs)) ? nowMs : Date.now();
  if(gate && gate.ok){ state.locked=true; state.misses=0; state.lastOkT=now; }
  else {
    state.misses=(state.misses||0)+1;
    if(state.misses >= 3 || (state.lastOkT && now-state.lastOkT > 600)) state.locked=false;
  }
  return state;
}
/* v4.0.2 crop ROI for a small athlete: padded bbox of the visible
 * joints, clamped to the frame. Null when the athlete already fills
 * the frame (crop would add nothing) or is too tiny to trust. */
function poseRoi(lm){
  if(!lm) return null;
  var minX=9,maxX=-9,minY=9,maxY=-9,n=0;
  for(var i=0;i<33;i++){
    var p=lm[i]; if(!p || !isFinite(p.x) || !isFinite(p.y)) continue;
    var v=(p.v===undefined?p.visibility:p.v); if(v!==undefined && v<=0.5) continue;
    if(p.x<-0.05||p.x>1.05||p.y<-0.05||p.y>1.05) continue;
    n++; if(p.x<minX)minX=p.x; if(p.x>maxX)maxX=p.x; if(p.y<minY)minY=p.y; if(p.y>maxY)maxY=p.y;
  }
  if(n<8) return null;
  var bw=maxX-minX, bh=maxY-minY;
  if(bh<0.15||bh>0.55||bw<0.03||bw>0.80) return null;
  var padX=Math.max(0.06,bw*0.45), padY=Math.max(0.05,bh*0.22);
  var x=Math.max(0,minX-padX), y=Math.max(0,minY-padY);
  var x2=Math.min(1,maxX+padX), y2=Math.min(1,maxY+padY);
  if(x2-x<0.08||y2-y<0.12) return null;
  return { x:x, y:y, w:x2-x, h:y2-y, athleteW:bw, athleteH:bh, jointsSeen:n };
}
/* Small = under ~80px tall at the base inference input height, or
 * under half the frame tall (the model internally resizes, so a
 * half-frame athlete gets half the model's pixels either way). */
function needsRoiCrop(lm, inputH){
  var roi=poseRoi(lm); if(!roi) return false;
  if(typeof inputH==='number' && inputH>0 && roi.athleteH*inputH < 80) return true;
  return roi.athleteH < 0.50;
}

/* v4.4.0 follow-lock + zoom: the crop must MOVE with the athlete.
 * followRoi shifts the crop by the subject's measured velocity over
 * the time since the last accepted frame (clamped, so a stale lock
 * never throws the crop off-frame), and widens the leading edge a
 * little at speed so a sprinting athlete stays inside the zoom.
 * expandRoi zooms OUT around the same centre to re-find a lost
 * athlete before giving up to a full tile search. adaptiveAlpha
 * keeps the drawn skeleton synced: slow movement smooths at 0.5,
 * a fast hip step draws almost at the measured place (up to 0.9)
 * instead of lagging half a step behind the athlete. */
function clampRoi(r){
  var w=Math.min(1,Math.max(0.05,r.w)), h=Math.min(1,Math.max(0.05,r.h));
  var out={ x:Math.max(0,Math.min(1-w,r.x)), y:Math.max(0,Math.min(1-h,r.y)), w:w, h:h };
  if(r.athleteW!==undefined) out.athleteW=r.athleteW;
  if(r.athleteH!==undefined) out.athleteH=r.athleteH;
  if(r.jointsSeen!==undefined) out.jointsSeen=r.jointsSeen;
  return out;
}
function followRoi(roi, vel, dtSec){
  if(!roi) return null;
  var dt=(typeof dtSec==='number'&&isFinite(dtSec))?Math.max(0,Math.min(0.5,dtSec)):0;
  var vx=(vel&&isFinite(vel.x))?vel.x:0, vy=(vel&&isFinite(vel.y))?vel.y:0;
  var leadX=Math.min(0.10,Math.abs(vx)*dt*0.5), leadY=Math.min(0.06,Math.abs(vy)*dt*0.5);
  return clampRoi({ x:roi.x+vx*dt-leadX, y:roi.y+vy*dt-leadY,
    w:roi.w+leadX*2, h:roi.h+leadY*2,
    athleteW:roi.athleteW, athleteH:roi.athleteH, jointsSeen:roi.jointsSeen });
}
function expandRoi(roi, factor){
  if(!roi) return null;
  var f=(typeof factor==='number'&&factor>1)?Math.min(2.5,factor):1.4;
  var cx=roi.x+roi.w/2, cy=roi.y+roi.h/2;
  var w=Math.min(0.98,roi.w*f), h=Math.min(0.98,roi.h*f);
  return clampRoi({ x:cx-w/2, y:cy-h/2, w:w, h:h,
    athleteW:roi.athleteW, athleteH:roi.athleteH, jointsSeen:roi.jointsSeen });
}
function adaptiveAlpha(prev, lm){
  if(!prev||!lm||!prev[23]||!lm[23]) return 0.5;
  var jump=Math.hypot(prev[23].x-lm[23].x, prev[23].y-lm[23].y);
  if(jump<=0.02) return 0.5;
  return Math.min(0.9, 0.5+jump*2.0);
}
function remapCropLandmarks(lm, roi){
  if(!lm || !roi) return lm;
  var out=[];
  for(var i=0;i<lm.length;i++){
    var p=lm[i]; if(!p){ out[i]=p; continue; }
    var q={ x:roi.x+p.x*roi.w, y:roi.y+p.y*roi.h };
    if(p.visibility!==undefined) q.visibility=p.visibility;
    if(p.v!==undefined) q.v=p.v;
    if(p.z!==undefined) q.z=p.z;
    out[i]=q;
  }
  return out;
}
function cropMaskSampler(mask, roi){
  var base=maskSampler(mask);
  if(!base || !roi) return base;
  return function(x,y){
    var cx=(x-roi.x)/roi.w, cy=(y-roi.y)/roi.h;
    if(cx<0||cx>1||cy<0||cy>1) return 0;
    return base(cx,cy);
  };
}
/* Sample MediaPipe's segmentation mask (person = bright) on a small
 * canvas. Returns null when the mask cannot be read — the anatomy /
 * confidence gate above still applies on its own. */
var maskCanvas=null, maskCtx=null;
function maskSampler(mask){
  if(!mask || typeof document==='undefined') return null;
  try{
    if(!maskCanvas){ maskCanvas=document.createElement('canvas'); maskCanvas.width=96; maskCanvas.height=96; maskCtx=maskCanvas.getContext('2d',{willReadFrequently:true}); }
    if(!maskCtx) return null;
    maskCtx.clearRect(0,0,96,96);
    maskCtx.drawImage(mask,0,0,96,96);
    var data=maskCtx.getImageData(0,0,96,96).data;
    var any=false; for(var i=3;i<data.length;i+=16){ if(data[i]>10){any=true;break;} }
    if(!any) return null;
    return function(x,y){
      var px=Math.max(0,Math.min(95,Math.round(x*95))), py=Math.max(0,Math.min(95,Math.round(y*95)));
      var o=(py*96+px)*4;
      return Math.max(data[o],data[o+1],data[o+2],data[o+3])/255;
    };
  }catch(e){ return null; }
}
/* Head marker: one small circle from the VISIBLE face joints only (nose,
 * eyes, ears). Face dots are never drawn — they bunch into a blob when
 * the face is close to the camera. Returns null when fewer than 2 face
 * joints are visible, so a back view gets no head marker at all. */
function headMarkerFromPoints(pts){
  var vis = [];
  for(var i = 0; i < pts.length; i++) if(pts[i]) vis.push(pts[i]);
  if(vis.length < 2) return null;
  var cx = 0, cy = 0;
  for(var j = 0; j < vis.length; j++){ cx += vis[j].x; cy += vis[j].y; }
  cx /= vis.length; cy /= vis.length;
  var spread = 0;
  for(var k = 0; k < vis.length; k++){
    var d = Math.sqrt((vis[k].x - cx) * (vis[k].x - cx) + (vis[k].y - cy) * (vis[k].y - cy));
    if(d > spread) spread = d;
  }
  return { x: cx, y: cy, r: Math.max(0.02, Math.min(0.09, spread * 1.6)) };
}
/* v3.51.0: left/right side colours (see header). MediaPipe indices:
 * left = 11,13,15,17,19,21 + 23,25,27,29,31; right = the even twins.
 * A bone is one side when both ends are; anything crossing the
 * midline (shoulders, hips, torso sides) is torso/white. */
var SIDE_LEFT = [11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31];
var SIDE_RIGHT = [12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32];
var TORSO_JOINTS = [11, 12, 23, 24];
var COLOR_LEFT = '#35d0ff';
var COLOR_RIGHT = '#ff9f1c';
var COLOR_TORSO = 'rgba(255,255,255,0.85)';
var COLOR_JOINT_OK = '#3ddc97';
function sideOf(idx){
  if(SIDE_LEFT.indexOf(idx) !== -1) return 'L';
  if(SIDE_RIGHT.indexOf(idx) !== -1) return 'R';
  return 'C';
}
function boneSide(a, b){
  /* The torso rectangle (shoulders 11/12, hips 23/24) is white even
   * though its corners are left/right indices — 11-23 is the torso's
   * left edge, not the left arm. */
  if(TORSO_JOINTS.indexOf(a) !== -1 && TORSO_JOINTS.indexOf(b) !== -1) return 'C';
  var sa = sideOf(a), sb = sideOf(b);
  return sa === sb ? sa : 'C';
}
function boneColor(a, b){
  var s = boneSide(a, b);
  return s === 'L' ? COLOR_LEFT : (s === 'R' ? COLOR_RIGHT : COLOR_TORSO);
}
/* v3.51.0: angle at joint b between a-b and c-b, in whole degrees,
 * from screen-space points (already mapped, so the angle is true on
 * screen, not stretched by the video's shape). Null when a limb has
 * no length — never NaN on screen. */
function jointAngleDeg(ax, ay, bx, by, cx, cy){
  if(ax === undefined || ay === undefined || bx === undefined ||
     by === undefined || cx === undefined || cy === undefined) return null;
  var v1x = ax - bx, v1y = ay - by, v2x = cx - bx, v2y = cy - by;
  var l1 = Math.hypot(v1x, v1y), l2 = Math.hypot(v2x, v2y);
  if(l1 < 1 || l2 < 1) return null;
  var cos = (v1x * v2x + v1y * v2y) / (l1 * l2);
  if(cos > 1) cos = 1;
  if(cos < -1) cos = -1;
  return Math.round(Math.acos(cos) * 180 / Math.PI);
}
function fillPoseFromDict(store, dict){
  clearPoseStore(store);
  if(!dict) return false;
  var any = false;
  var n = 0;
  for(var i = 0; i < 33; i++){
    var pt = dict[i];
    if(pt && landmarkOK(pt)){
      store.x[i] = pt.x; store.y[i] = pt.y;
      store.v[i] = (pt.v === undefined ? (pt.visibility === undefined ? 1 : pt.visibility) : pt.v);
      store.has[i] = 1; any = true; n++;
    }
  }
  /* Fewer than 6 visible joints is not a body — it is noise (a back
   * view with only a few guessed points, a partial frame). Draw
   * nothing rather than garbage.
   * v2.1.8: core torso anchors required — at least one shoulder
   * (11/12) AND at least one hip (23/24) must be actually seen, or
   * there is no body to draw. Without this, a few visible arm/leg
   * points could still pass the 6-joint count and draw a partial
   * rig. When the body leaves, the rig vanishes with it. */
  if(n < 6){ clearPoseStore(store); return false; }
  if(!store.has[11] && !store.has[12]){ clearPoseStore(store); return false; }
  if(!store.has[23] && !store.has[24]){ clearPoseStore(store); return false; }
  return any;
}
function fillPoseFromArray(store, lm){
  clearPoseStore(store);
  if(!lm) return false;
  var any = false;
  var n = 0;
  for(var i = 0; i < 33 && i < lm.length; i++){
    var pt = lm[i];
    if(pt && landmarkOK(pt)){
      store.x[i] = pt.x; store.y[i] = pt.y;
      store.v[i] = (pt.visibility === undefined ? 1 : pt.visibility);
      store.has[i] = 1; any = true; n++;
    }
  }
  /* Fewer than 6 visible joints is not a body — it is noise. Draw
   * nothing rather than garbage.
   * v2.1.8: core torso anchors required — at least one shoulder
   * (11/12) AND at least one hip (23/24) must be actually seen. */
  if(n < 6){ clearPoseStore(store); return false; }
  if(!store.has[11] && !store.has[12]){ clearPoseStore(store); return false; }
  if(!store.has[23] && !store.has[24]){ clearPoseStore(store); return false; }
  return any;
}
function fillHandFromArray(store, lm){
  clearHandStore(store);
  if(!lm) return false;
  var any = false;
  for(var i = 0; i < 21 && i < lm.length; i++){
    var pt = lm[i];
    if(pt && landmarkOK(pt)){
      store.x[i] = pt.x; store.y[i] = pt.y; store.has[i] = 1; any = true;
    }
  }
  return any;
}

/* ---- One rig: one canvas + one video feed ---- */
function Rig(opts){
  this.key = opts.key || '';
  this.canvas = opts.canvas || null;
  this.video = opts.video || null;
  this.mode = opts.mode || 'draw'; // 'draw' (external inference) | 'infer' (engine runs Pose+Hands)
  this.onStatus = opts.onStatus || null;
  /* v4.11.4: hands only where hand signs are read (host Camera 1).
   * Running Hands on both dual feeds doubled inference time and the
   * rig starved. staleMs: how long a drawn pose may hold waiting for
   * the next inference before it clears (dual feeds cycle slower). */
  this.wantsHands = opts.wantsHands !== false;
  this.staleMs = (typeof opts.staleMs === 'number' && opts.staleMs > 0) ? opts.staleMs : 600;
  this.poseTarget = poseStore(); this.poseDisplay = poseStore();
  /* v2.2.0 interpolation: the draw loop runs at the display refresh
   * rate (up to 120Hz on ProMotion) and interpolates between the last
   * two inference results, so the rig glides instead of jumping from
   * pose to pose. prev = the previous target, targetT/prevT = when
   * each target landed. Inference itself still runs at device speed
   * (typically 15–30/sec per feed) — the rig redraws between results. */
  this.posePrev = poseStore();
  this.handTarget = [handStore(), handStore()];
  this.handDisplay = [handStore(), handStore()];
  this.handPrev = [handStore(), handStore()];
  this.prevT = 0; this.targetT = 0;
  this.faultJoints = [];
  this.hasTarget = false;
  this.everLocked = false; /* v3.68.0: a body was locked at least once — lock state can say 'lost' instead of 'searching' */
  this.legSwapState = { streak: 0 }; /* v3.75.0: leg swap guard streak */
  this.trackState = { locked:false, misses:0, lastOkT:0 }; /* v4.0.2 hysteresis */
  this.emaLm = null; /* v4.0.2 EMA-smoothed landmarks (inference path) */
  this.gateInfo = null; /* v4.0.2 last humanPoseGate result (confidence truth) */
  this.cleared = true;
  this.ctx = null;
  this.sizeCheckedAt = 0;
  this.sizeDirty = true; this.cssW = 0; this.cssH = 0; this.dpr = 1;
  this.contentMap = null;
  this.lastTargetT = 0;
  this.lastStatus = '';
  this.gesture = { count: -1, frontal: false, handSeen: false, faceSeen: false };
  /* v2.1.7 gesture smoothing: a new finger count must appear in 2
   * consecutive inferences before it is accepted (kills flicker), and a
   * dropped frame keeps the last count for 500ms instead of resetting. */
  this.paintGen = 0; this._paintedGen = -1; this._lastAlpha = 1;
  this.visible = true; this._io = null; this._loopPaint = false;
  this.gesturePending = -1;
  this.gesturePendingStreak = 0;
  this.gestureMissingSince = 0;
}
Rig.prototype.setStatus = function(kind){
  if(kind === this.lastStatus) return;
  this.lastStatus = kind;
  if(this.onStatus){ try{ this.onStatus(kind, this.key); }catch(e){} }
};

var rigs = [];
var rigByKey = {};
var rafId = 0;
var lastRafT = 0;
/* v2.2.0 fps readout: draw = display refresh rate of the rig loop
 * (EMA), infer = successful inferences in the last second, all feeds. */
var drawEma = 0;
/* v2.3.0 rig redraw-rate selector: 120 = every display frame (up to 120Hz
 * on ProMotion), 60 = every other display frame (<=60 fps). This controls
 * the RIG REDRAW only — pose inference stays device-limited (typically
 * 15-30/sec per feed on a phone running two feeds). Never promise 120fps
 * inference; the label in the UI says exactly this. */
var rigFpsMode = 120;
var lastDrawT = 0;
var lastDrawWallT = 0;
function setRigFpsMode(m){
  m = Number(m);
  rigFpsMode = (m === 60) ? 60 : 120;
  lastDrawT = 0; /* let the next frame draw immediately */
}
function getRigFpsMode(){ return rigFpsMode; }
var inferTimes = [];
var lastInferAt = 0; /* v4.11.5: last COMPLETED inference, pose or empty */
/* v3.0.0: pure fps snapshot against an explicit clock — the logic the
 * honesty tests exercise. infer counts only timestamps inside the last
 * second; draw is the EMA while frames are actually landing, else 0. */
function computeFps(nowMs){
  var infer = 0;
  for(var i = 0; i < inferTimes.length; i++) if(nowMs - inferTimes[i] <= 1000) infer++;
  var draw = (lastDrawWallT && nowMs - lastDrawWallT <= 500) ? Math.round(drawEma || 0) : 0;
  return { draw: draw, infer: infer };
}
var inferTimer = null;
var inferIdx = 0;
var inferBusy = false;
var quality = { interval: 140, inputWidth: 320, steppedDown: false,
  /* v3.68.0: adaptive cadence — interval follows the measured inference
   * time (see noteInferDuration); lastInferMs is the last measured
   * inference duration in ms, or null before the first one. */
  lastInferMs: null, adaptive: true };
var poseInst = null, handsInst = null, handsPromise = null;
var poseFailCount = 0, handsFailed = false, poseGotResult = false;
var poseWatchdog = null;
var offscreen = null, offCtx = null;
/* v2.1.7: hands run on a BIGGER frame (640px) than pose (320px). At 320px
 * a hand at arm's length is ~25px and palm detection fails most frames —
 * that is why the app said "No hand seen" while a hand was plainly up.
 * A hand only counts when the model is confident (handedness >= 0.6). */
var HANDS_INPUT_WIDTH = 640;
var HANDS_MIN_SCORE = 0.6;
var handsOffscreen = null, handsOffCtx = null;
var poseWaiters = [], handsWaiters = [];

/* True when any rig drew from a fresh inference recently — the status
 * line may only say "couldn't load" when NO rig is drawing. */
function anyFreshTarget(){
  for(var i = 0; i < rigs.length; i++){
    if((Date.now() - rigs[i].lastTargetT) < 2000) return true;
  }
  return false;
}

/* v3.68.0: lock state for the HUD — pure over the rig's own state,
 * so the smoke test can call it directly. 'locked' = a fresh pose
 * landed within 800ms. 'lost' = the rig had a body and the pose went
 * stale while the camera is still on. 'searching' = camera on, no
 * body found yet. 'off' = no camera feed. The 800ms bar matches
 * getPoseLandmarks' freshness window. */
function lockStateFor(rig, nowMs){
  if(!rig) return 'off';
  var now = nowMs === undefined ? Date.now() : nowMs;
  if(!rig.video || rig.video.readyState < 2) return 'off';
  if(rig.hasTarget && rig.lastTargetT && now - rig.lastTargetT <= 800) return 'locked';
  if(rig.everLocked) return 'lost';
  return 'searching';
}
/* v3.68.0: adaptive inference cadence. The interval follows the
 * device's measured inference time: under 70ms -> 100ms (measure
 * more often while the phone is fast), over 170ms -> 200ms (back
 * off so the pipeline never piles up), 90–150ms -> back to 140ms.
 * The dead bands (70–90, 150–170) hold the current interval so the
 * rate never flip-flops at a boundary. Pure over quality — the
 * smoke test can call it directly. */
function noteInferDuration(durMs){
  if(typeof durMs !== 'number' || !isFinite(durMs) || durMs < 0) return quality.interval;
  quality.lastInferMs = Math.round(durMs);
  if(durMs < 70) quality.interval = 100;
  else if(durMs > 170) quality.interval = 200;
  else if(durMs >= 90 && durMs <= 150) quality.interval = 140;
  return quality.interval;
}

function findRigByCanvas(canvas){
  for(var i = 0; i < rigs.length; i++) if(rigs[i].canvas === canvas) return rigs[i];
  return null;
}
function setTargetOnRig(rig, poseDict, hands, faultJoints){
  snapshotPrev(rig);
  /* v4.0.1: external inference must pass the human-only gate too.
   * v4.0.2: hysteresis — strict enter, looser stay; a miss clears
   * the skeleton this frame, only the threshold memory lingers. */
  if(poseDict){
    var gate = humanPoseGate(poseDict, null, { stay: !!(rig.trackState && rig.trackState.locked) });
    rig.gateInfo = gate;
    trackingStep(rig.trackState, gate);
    if(!gate.ok) poseDict = null;
  } else {
    trackingStep(rig.trackState, null);
  }
  if(!poseDict){ clearPoseStore(rig.poseDisplay); clearPoseStore(rig.posePrev); clearHandStore(rig.handTarget[0]); clearHandStore(rig.handTarget[1]);
    clearHandStore(rig.handDisplay[0]); clearHandStore(rig.handDisplay[1]);
    clearHandStore(rig.handPrev[0]); clearHandStore(rig.handPrev[1]); }
  var poseAny = fillPoseFromDict(rig.poseTarget, poseDict);
  if(poseAny && rig.prevT) guardLegSwaps(rig.posePrev, rig.poseTarget, rig.legSwapState); /* v3.75.0: fresh prev only */
  var handsArr = hands || [];
  var handAny = false;
  for(var h = 0; h < 2; h++){
    /* v4.0.1: no human pose = no hands; a hand must sit at a pose wrist,
     * so background objects never grow finger skeletons. */
    var hand = handsArr[h];
    if(!poseAny || !hand || !hand[0] || !poseDict) continue;
    var nearWrist = [15,16].some(function(wi){ var w=poseDict[wi]; return w && Math.hypot(hand[0].x-w.x, hand[0].y-w.y) < 0.14; });
    if(nearWrist && fillHandFromArray(rig.handTarget[h], hand)) handAny = true;
  }
  rig.faultJoints = faultJoints || [];
  rig.paintGen++; ensureDrawLoop();
  rig.hasTarget = poseAny || handAny;
  if(rig.hasTarget){ rig.everLocked = true; rig.lastTargetT = Date.now(); rig.targetT = rig.lastTargetT; }
  // Gesture info from this frame: frontal face + best hand count.
  var faceSeen = false, frontal = false;
  if(poseDict){
    var nose = poseDict[0];
    faceSeen = !!(nose && (nose.v === undefined || nose.v > 0.5));
    frontal = isFrontalPose(poseDict);
  }
  rig.gesture = { count: bestHandCount(handsArr), frontal: frontal,
    handSeen: handsArr.length > 0, faceSeen: faceSeen };
}
/* Advance display state toward target — pure w.r.t. the DOM (no canvas
 * access), so the smoke test can call it directly.
 * v2.1.8: grace 0 — joints vanish the frame they stop being seen. */
function advanceRig(rig, k){
  if(!rig.hasTarget) return;
  var n = Date.now();
  stepPoseStore(rig.poseDisplay, rig.poseTarget, k, n, 0);
  stepHandStore(rig.handDisplay[0], rig.handTarget[0], k, n, 0);
  stepHandStore(rig.handDisplay[1], rig.handTarget[1], k, n, 0);
}
/* v2.2.0: remember the previous target so the draw loop can
 * interpolate between it and the new target. If the previous target
 * is stale (>600ms old), mark prevT = 0 so the next draw snaps
 * instead of smearing across the gap. */
function snapshotPrev(rig){
  var now = Date.now();
  copyPoseStore(rig.posePrev, rig.poseTarget);
  copyHandStore(rig.handPrev[0], rig.handTarget[0]);
  copyHandStore(rig.handPrev[1], rig.handTarget[1]);
  rig.prevT = (now - rig.targetT > 600 || !rig.targetT) ? 0 : rig.targetT;
}
function copyPoseStore(dst, src){
  for(var i = 0; i < 33; i++){
    dst.has[i] = src.has[i]; dst.x[i] = src.x[i]; dst.y[i] = src.y[i]; dst.v[i] = src.v[i];
  }
}
function copyHandStore(dst, src){
  for(var i = 0; i < 21; i++){
    /* Hand stores have no .v (visibility) — pose stores do. */
    dst.has[i] = src.has[i]; dst.x[i] = src.x[i]; dst.y[i] = src.y[i];
  }
}
/* v3.75.0: leg identity swap guard (see header). Pure over the two
 * stores plus a small state object { streak } the rig carries, so
 * the smoke test can drive it directly. Mutates target in place:
 * swapped twin joints (knees 25/26, ankles 27/28, heels 29/30,
 * feet 31/32) are held at their previous positions for one frame.
 * Signature, per pair: both joints seen before and now, each moved
 * over 0.07 of the frame from its own previous spot, and each
 * landed within 0.045 of its TWIN's previous spot (and closer to
 * the twin's spot than half its own jump). That is an identity
 * swap, not movement: real legs crossing pass through each other
 * over several inferences and do not teleport onto each other's
 * exact previous spots in one step. If the signature repeats on
 * the next inference it is a real crossing and is accepted
 * (streak escape), so the drive is never frozen. Separately, a
 * low-visibility (< 0.65) leg joint that moved under 0.008 of the
 * frame is held still — sub-pixel jitter on a half-seen joint.
 * Returns how many joints were held. */
var LEG_TWIN_PAIRS = [[25, 26], [27, 28], [29, 30], [31, 32]];
function guardLegSwaps(prev, target, state){
  if(!prev || !target) return 0;
  state = state || { streak: 0 };
  function dist(store, i, x, y){ return Math.hypot(store.x[i] - x, store.y[i] - y); }
  var swapped = [];
  for(var p = 0; p < LEG_TWIN_PAIRS.length; p++){
    var a = LEG_TWIN_PAIRS[p][0], b = LEG_TWIN_PAIRS[p][1];
    if(!prev.has[a] || !prev.has[b] || !target.has[a] || !target.has[b]) continue;
    var jumpA = dist(target, a, prev.x[a], prev.y[a]);
    var jumpB = dist(target, b, prev.x[b], prev.y[b]);
    if(jumpA <= 0.07 || jumpB <= 0.07) continue;
    var nearTwinA = dist(target, a, prev.x[b], prev.y[b]);
    var nearTwinB = dist(target, b, prev.x[a], prev.y[a]);
    if(nearTwinA < 0.045 && nearTwinB < 0.045 &&
       nearTwinA < jumpA / 2 && nearTwinB < jumpB / 2) swapped.push([a, b]);
  }
  var held = 0;
  if(swapped.length && state.streak < 1){
    state.streak++;
    for(var q = 0; q < swapped.length; q++){
      for(var r = 0; r < 2; r++){
        var idx = swapped[q][r];
        target.x[idx] = prev.x[idx]; target.y[idx] = prev.y[idx];
        held++;
      }
    }
    return held;
  }
  state.streak = 0;
  /* Jitter deadband for half-seen leg joints (not on a swap frame). */
  for(var p2 = 0; p2 < LEG_TWIN_PAIRS.length; p2++){
    for(var r2 = 0; r2 < 2; r2++){
      var j = LEG_TWIN_PAIRS[p2][r2];
      if(!prev.has[j] || !target.has[j]) continue;
      if(target.v[j] >= 0.65) continue;
      if(dist(target, j, prev.x[j], prev.y[j]) < 0.008){
        target.x[j] = prev.x[j]; target.y[j] = prev.y[j]; held++;
      }
    }
  }
  return held;
}
/* Interpolate one pose store: display = prev + (target - prev) * alpha.
 * A joint that only exists in the target snaps in; a joint that only
 * exists in the prev vanishes (grace 0, same as advanceRig). A huge
 * jump (>0.35 of the frame) is a teleport (camera moved / new person),
 * so snap instead of sliding across the screen. */
function interpPoseStore(display, prev, target, alpha){
  var maxDelta = 0;
  for(var i = 0; i < 33; i++){
    if(prev.has[i] && target.has[i]){
      var d = Math.max(Math.abs(target.x[i] - prev.x[i]), Math.abs(target.y[i] - prev.y[i]));
      if(d > maxDelta) maxDelta = d;
    }
  }
  if(maxDelta > 0.35) alpha = 1;
  for(i = 0; i < 33; i++){
    if(!target.has[i]){ display.has[i] = 0; continue; }
    if(prev.has[i] && alpha !== 1){
      display.x[i] = Math.max(-0.05, Math.min(1.05, prev.x[i] + (target.x[i] - prev.x[i]) * alpha));
      display.y[i] = Math.max(-0.05, Math.min(1.05, prev.y[i] + (target.y[i] - prev.y[i]) * alpha));
    } else {
      display.x[i] = target.x[i]; display.y[i] = target.y[i];
    }
    display.v[i] = target.v[i]; display.has[i] = 1;
  }
}
/* v4.11.6 display smoothing (uploaded-clip feel, live): inference
 * lands in steps (~7-30/sec), so drawing each extrapolated pose
 * raw made the rig judder between steps. The extrapolated pose is
 * now the GOAL and the drawn pose eases toward it every display
 * frame with a speed-adaptive time constant (One-Euro style):
 * still/slow joints get tau 60ms (jitter melts), fast joints tau
 * 16ms (a sprint step is tracked, not lagged). A teleport
 * (>0.35 frame) or a first sighting snaps — never a slide across
 * the screen. Pure over stores + dt, so tests drive it directly.
 * Measurement never reads the display store; scores unchanged. */
function smoothDisplayStore(display, goal, dtMs, count){
  var dt = (typeof dtMs === 'number' && isFinite(dtMs)) ? dtMs : 16;
  if(dt < 0) dt = 0;
  if(dt > 250) dt = 250;
  for(var i = 0; i < count; i++){
    if(!goal.has[i]){ display.has[i] = 0; continue; }
    if(!display.has[i] || dt >= 250){
      display.x[i] = goal.x[i]; display.y[i] = goal.y[i];
    } else {
      var dx = goal.x[i] - display.x[i], dy = goal.y[i] - display.y[i];
      var dist = Math.hypot(dx, dy);
      if(dist > 0.35){ display.x[i] = goal.x[i]; display.y[i] = goal.y[i]; }
      else if(dist > 0.00001){
        var tau = dist >= 0.08 ? 12 : (dist <= 0.01 ? 80 :
          80 - (dist - 0.01) / 0.07 * 68);
        var k = 1 - Math.exp(-dt / tau);
        display.x[i] += dx * k;
        display.y[i] += dy * k;
      }
    }
    if(goal.v) display.v[i] = goal.v[i];
    display.has[i] = 1;
  }
}
function interpHandStore(display, prev, target, alpha){
  var maxDelta = 0;
  for(var i = 0; i < 21; i++){
    if(prev.has[i] && target.has[i]){
      var d = Math.max(Math.abs(target.x[i] - prev.x[i]), Math.abs(target.y[i] - prev.y[i]));
      if(d > maxDelta) maxDelta = d;
    }
  }
  if(maxDelta > 0.35) alpha = 1;
  for(i = 0; i < 21; i++){
    if(!target.has[i]){ display.has[i] = 0; continue; }
    if(prev.has[i] && alpha !== 1){
      display.x[i] = prev.x[i] + (target.x[i] - prev.x[i]) * alpha;
      display.y[i] = prev.y[i] + (target.y[i] - prev.y[i]) * alpha;
    } else {
      display.x[i] = target.x[i]; display.y[i] = target.y[i];
    }
    display.has[i] = 1;
  }
}
/* v2.2.0 draw-loop advance: interpolate between the last two inference
 * results at the display refresh rate. If no fresh inference has
 * landed in 600ms, the feed is frozen/black — clear the rig instead of
 * drawing a stale pose floating on a black screen. */
var RIG_FADE_MS = 220; /* v3.0.0: dropout fade window (see below) */
function advanceRigInterp(rig, nowMs){
  if(!rig.hasTarget) return;
  var now = nowMs === undefined ? Date.now() : nowMs;
  if(rig.lastTargetT > 0 && now - rig.lastTargetT > (rig.staleMs || 600) && !(rig.video && rig.video.paused)){
    rig.hasTarget = false;
    if(rig.setStatus) rig.setStatus(rig.everLocked ? 'lost' : 'searching');
    clearPoseStore(rig.poseDisplay);
    clearHandStore(rig.handDisplay[0]);
    clearHandStore(rig.handDisplay[1]);
    rig.prevT = 0; rig._lastAdvanceT = 0;
    rig.paintGen++;
    return;
  }
  var span = rig.targetT - rig.prevT;
  var alpha = 1;
  if(rig.prevT && span > 0){
    alpha = (now - rig.prevT) / span;
    if(alpha < 0) alpha = 0;
    /* v4.9.0 frame-exact sync: interpolating prev->target displays the
     * athlete one inference interval in the PAST (skeleton lagging
     * behind a sprint). Extrapolate along the measured velocity to
     * NOW, capped at +0.75 segment so a stall never flings joints. */
    if(alpha > 1.75) alpha = 1.75;
    if(alpha <= 1) alpha = alpha * alpha * (3 - 2 * alpha);
  }
  rig._lastAlpha = alpha;
  /* v4.11.6: extrapolate into GOAL stores, then ease the drawn
   * pose toward the goal (smoothDisplayStore) so the rig glides
   * at display rate instead of stepping at inference rate. */
  if(!rig.poseGoal){ rig.poseGoal = poseStore(); rig.handGoal = [handStore(), handStore()]; }
  interpPoseStore(rig.poseGoal, rig.posePrev, rig.poseTarget, alpha);
  interpHandStore(rig.handGoal[0], rig.handPrev[0], rig.handTarget[0], alpha);
  interpHandStore(rig.handGoal[1], rig.handPrev[1], rig.handTarget[1], alpha);
  var dtMs = rig._lastAdvanceT ? (now - rig._lastAdvanceT) : 250;
  rig._lastAdvanceT = now;
  smoothDisplayStore(rig.poseDisplay, rig.poseGoal, dtMs, 33);
  smoothDisplayStore(rig.handDisplay[0], rig.handGoal[0], dtMs, 21);
  smoothDisplayStore(rig.handDisplay[1], rig.handGoal[1], dtMs, 21);
  /* v3.0.0: dropout fade. A joint the newest inference lost (occluded
   * for a frame or two) used to vanish the same frame — the rig popped.
   * It now holds its last interpolated position for up to RIG_FADE_MS
   * while paintRig fades its opacity to zero, then it is gone. Joints
   * the target still sees clear their fade stamp. */
  for(var i = 0; i < 33; i++){
    if(rig.poseTarget.has[i]){ rig.poseDisplay.unseen[i] = 0; continue; }
    if(!rig.posePrev.has[i]) continue;
    if(!rig.poseDisplay.unseen[i]) rig.poseDisplay.unseen[i] = now;
    if(now - rig.poseDisplay.unseen[i] <= RIG_FADE_MS){
      rig.poseDisplay.has[i] = 1;
      rig.poseDisplay.x[i] = rig.posePrev.x[i];
      rig.poseDisplay.y[i] = rig.posePrev.y[i];
      rig.poseDisplay.v[i] = rig.posePrev.v[i];
    } else {
      rig.poseDisplay.has[i] = 0;
      rig.poseDisplay.unseen[i] = 0;
    }
  }
}
/* Where the video frame actually sits inside the canvas.
 * The video uses object-fit: contain (full frame visible, letterboxed),
 * but the canvas covers the whole card — so a landmark at normalized
 * (x, y) must be mapped through the letterboxed content rect, NOT the
 * raw canvas size. The old code mapped straight to canvas size while
 * the video was object-fit: cover (cropped) — that is why the rig sat
 * OFF the person. Cover is handled too, so the mapping stays right
 * whatever the CSS says. Returns an affine map {mx, bx, my, by}. */
/* v4.9.0 PC glitch fix: backing store follows CSS size x DPR (cap 2)
 * so the rig is sharp on HiDPI PC screens, while all mapping stays in
 * CSS pixels via ctx.setTransform(dpr,...). Pure for tests. */
function overlayBacking(cssW, cssH, dpr){
  var d = Math.max(1, Math.min(2, Number(dpr) || 1));
  return { w: Math.max(1, Math.round(cssW * d)), h: Math.max(1, Math.round(cssH * d)), dpr: d };
}
var _framePaintCache = null;
function needsFramePaint(nav){
  var explicit = !!nav;
  nav = nav || (typeof navigator !== 'undefined' ? navigator : null);
  if(!nav) return true;
  var ua = String(nav.userAgent || '');
  if(!explicit && _framePaintCache && _framePaintCache.ua === ua &&
     _framePaintCache.touch === (nav.maxTouchPoints || 0)) return _framePaintCache.out;
  /* iOS Safari can leave the <video> black under a transparent canvas;
   * desktop browsers composite it fine, so repainting every frame there
   * only duplicated work and made PC playback stutter. The UA never
   * changes mid-session, so the default answer is cached instead of
   * running two regexes per rig per frame. */
  var out = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints || 0) > 1);
  if(!explicit) _framePaintCache = { ua: ua, touch: nav.maxTouchPoints || 0, out: out };
  return out;
}
/* v4.9.2 perf: does this rig need the rAF loop alive at all? A target
 * (interp/fade/stale-clear), a pending clear, or an iOS frame-paint
 * over a playing video. Idle/cleared/offscreen rigs need nothing —
 * setTarget, IO re-entry, video play and visibilitychange restart it. */
function rigNeedsLoop(rig){
  if(!rig) return false;
  if(rig._io && rig.visible === false) return false;
  if(rig.hasTarget || !rig.cleared) return true;
  var v = rig.video;
  return !!(v && v.readyState >= 2 && !v.paused && needsFramePaint());
}
function anyRigNeedsLoop(){
  for(var i = 0; i < rigs.length; i++) if(rigNeedsLoop(rigs[i])) return true;
  return false;
}
function contentMapFor(rig, refreshFit){
  var canvas = rig.canvas, video = rig.video;
  var cw = rig.cssW || canvas.clientWidth || canvas.width, ch = rig.cssH || canvas.clientHeight || canvas.height;
  var vw = (video && video.videoWidth) || 0, vh = (video && video.videoHeight) || 0;
  if(!vw || !vh) return { mx: cw, bx: 0, my: ch, by: 0 };
  /* v4.9.2 perf: object-fit is a stylesheet fact, not a per-poll one.
   * getComputedStyle forced a style recalc twice a second per rig;
   * read it on size changes only and cache it on the rig. */
  var fit = rig._objectFit || 'contain';
  if(refreshFit || !rig._objectFit){
    try{
      if(typeof getComputedStyle !== 'undefined' && video) fit = getComputedStyle(video).objectFit || 'contain';
    }catch(e){}
    rig._objectFit = fit;
  }
  if(fit === 'cover'){
    var s = Math.max(cw / vw, ch / vh);
    return { mx: vw * s, bx: -(vw - cw / s) / 2 * s, my: vh * s, by: -(vh - ch / s) / 2 * s };
  }
  if(fit === 'fill' || fit === 'none') return { mx: cw, bx: 0, my: ch, by: 0 };
  var sc = Math.min(cw / vw, ch / vh);
  var w = vw * sc, h = vh * sc;
  return { mx: w, bx: (cw - w) / 2, my: h, by: (ch - h) / 2 };
}
function paintRig(rig){
  var canvas = rig.canvas;
  if(!canvas) return;
  /* Hidden/offscreen panel: skip the work. IntersectionObserver is
   * the source of truth when present (no layout read per frame);
   * offsetParent is only the no-IO fallback and is throttled to
   * 4x/sec instead of forcing layout every frame. */
  if(rig._io){ if(rig.visible === false) return; }
  else if(typeof canvas.offsetParent !== 'undefined'){
    var nowMs = Date.now();
    if(!rig._hiddenCheckedAt || nowMs - rig._hiddenCheckedAt > 250){
      rig._hiddenCheckedAt = nowMs;
      rig._hiddenCached = canvas.offsetParent === null;
    }
    if(rig._hiddenCached) return;
  }
  var video = rig.video;
  if(video && video.readyState < 2 && !rig.hasTarget) return;
  /* v4.9.2 perf (loop paints only; direct paintRig calls always
   * paint): nothing to draw — no target, already cleared, and no
   * iOS frame to composite — is a no-op, not a full repaint. */
  var framePaint = !!(video && video.readyState >= 2) && needsFramePaint();
  if(rig._loopPaint && !rig.hasTarget && rig.cleared && !framePaint) return;
  var n = Date.now();
  /* ResizeObserver/fullscreen marks sizeDirty, so a PC window drag or
   * fullscreen switch remaps THIS frame — the old 500ms poll left the
   * skeleton offset/stretched for up to half a second. */
  if(rig.sizeDirty || n - rig.sizeCheckedAt > 500){
    rig.sizeCheckedAt = n; rig.sizeDirty = false;
    var w = (video && video.clientWidth) || canvas.clientWidth || 320;
    var h = (video && video.clientHeight) || canvas.clientHeight || 240;
    var bk = overlayBacking(w, h, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    rig.cssW = w; rig.cssH = h; rig.dpr = bk.dpr;
    if(w > 0 && (canvas.width !== bk.w || canvas.height !== bk.h)){
      canvas.width = bk.w; canvas.height = bk.h; rig.cleared = true;
    }
    rig.contentMap = contentMapFor(rig, true);
  }
  if(!rig.contentMap) rig.contentMap = contentMapFor(rig);
  if(!rig.ctx){ rig.ctx = canvas.getContext('2d'); if(!rig.ctx) return; }
  var ctx = rig.ctx;
  if(ctx.setTransform) ctx.setTransform(rig.dpr || 1, 0, 0, rig.dpr || 1, 0, 0);
  var map = rig.contentMap;
  /* v3.33.0: paint the live video frame UNDER the rig. The overlay
   * canvas is transparent and the design trusted the <video> element
   * underneath to show the person — on iOS that element can stay
   * black (play() issued while the panel was hidden, compositing
   * inside the rounded overflow-hidden card) while pose still works,
   * because pose draws the same video into an offscreen canvas and
   * gets real frames. Painting the frame here makes the live view
   * show him with the rig on him no matter what the <video> element
   * does. Same content map as the bones, so frame and rig align
   * exactly. Painted even before pose locks on, so he sees himself
   * to get into frame. No video / video not ready: no frame, bones
   * still draw (honest fallback, no crash). */
  var hasFrame = framePaint;
  /* v4.9.2 perf (loop only): the settled extrapolated pose is pixel-
   * identical until the next inference lands (alpha capped at 1.75,
   * or snapped with no prev). Repainting it at 60-120Hz over a
   * transparent desktop overlay was pure waste. Any new target,
   * fade, resize or iOS frame-paint repaints immediately. */
  if(rig._loopPaint && rig.hasTarget && !hasFrame && !rig.sizeDirty &&
     rig._paintedGen === rig.paintGen &&
     (rig._lastAlpha >= 1.75 || !rig.prevT)){
    var fading = false;
    for(var fi = 0; fi < 33; fi++) if(rig.poseDisplay.unseen[fi]){ fading = true; break; }
    if(!fading) return;
  }
  function paintFrame(){
    /* A frame that cannot be drawn (remote stream mid-renegotiation)
     * must never kill the bones with it. */
    try{ ctx.drawImage(video, map.bx, map.by, map.mx, map.my); }catch(e){}
  }
  if(!rig.hasTarget){
    if(hasFrame){ paintFrame(); rig.cleared = false; }
    else if(!rig.cleared){ ctx.clearRect(0, 0, rig.cssW || canvas.width, rig.cssH || canvas.height); rig.cleared = true; }
    return;
  }
  rig.cleared = false;
  ctx.clearRect(0, 0, rig.cssW || canvas.width, rig.cssH || canvas.height);
  if(hasFrame) paintFrame();
  var cw = rig.cssW || canvas.width, ch = rig.cssH || canvas.height;
  function MX(x){ return x * map.mx + map.bx; }
  function MY(y){ return y * map.my + map.by; }
  var i, a, b, x1, y1, x2, y2;
  /* v3.0.0 rig rendering: tapered, proportionate bones (torso + thigh
   * thickest, forearms + feet thinnest — one uniform 3px stick figure
   * read as "terrible"), and per-joint opacity from the model's own
   * visibility: a joint the model is unsure about FAINTS instead of
   * drawing at full strength in a guessed place, and a joint in its
   * dropout-fade window fades to zero. Draw order: bones, joints,
   * head marker, hands. */
  var wf = Math.max(0.85, Math.min(1.5, Math.min(cw, ch) / 320));
  function jointAlpha(idx){
    var v = rig.poseDisplay.v[idx];
    var al = (v === undefined || v === null) ? 1 : (v <= 0.5 ? 0.35 : 0.45 + 0.55 * Math.min(1, (v - 0.5) / 0.4));
    var un = rig.poseDisplay.unseen[idx];
    if(un){ var f = 1 - (n - un) / RIG_FADE_MS; al *= Math.max(0, Math.min(1, f)); }
    return al;
  }
  function boneWidth(a2, b2){
    var lo = Math.min(a2, b2), hi = Math.max(a2, b2);
    if(lo === 11 && hi === 12) return 4.5;                    // shoulders
    if(lo === 23 && hi === 24) return 4.5;                    // hips
    if(hi === 23 || hi === 24) return 4.5;                    // torso sides
    if((lo === 23 && hi === 25) || (lo === 24 && hi === 26)) return 4.5; // thighs
    if((lo === 25 && hi === 27) || (lo === 26 && hi === 28)) return 3.5; // shins
    if((lo === 11 && hi === 13) || (lo === 12 && hi === 14)) return 3.5; // upper arms
    if((lo === 13 && hi === 15) || (lo === 14 && hi === 16)) return 2.75; // forearms
    if(hi >= 27) return 2.5;                                  // feet
    return 3;
  }
  // Pose bones (face bones skipped — the face is one head marker, below).
  // v4.11.6: same skeleton as an uploaded clip (drawSkeleton) —
  // thick white bones with a dark halo so they read on any
  // background, green joints, red fault joints. A thin side-colour
  // centre line (left blue, right orange) keeps the legs apart in
  // a side view without the old thin coloured stick look.
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  function bonePath(a2, b2){
    ctx.beginPath();
    ctx.moveTo(MX(rig.poseDisplay.x[a2]), MY(rig.poseDisplay.y[a2]));
    ctx.lineTo(MX(rig.poseDisplay.x[b2]), MY(rig.poseDisplay.y[b2]));
  }
  for(var pass = 0; pass < 3; pass++){
    for(i = 0; i < POSE_BONES.length; i++){
      a = POSE_BONES[i][0]; b = POSE_BONES[i][1];
      if(a < 11 && b < 11) continue;
      if(!(rig.poseDisplay.has[a] && rig.poseDisplay.has[b])) continue;
      var bw2 = (boneWidth(a, b) + 0.75) * wf;
      ctx.globalAlpha = Math.min(jointAlpha(a), jointAlpha(b));
      if(pass === 0){ ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = bw2 + 3 * wf; }
      else if(pass === 1){ ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = bw2; }
      else {
        if(boneSide(a, b) === 'C') continue;
        ctx.strokeStyle = boneColor(a, b); ctx.lineWidth = Math.max(1.25, bw2 * 0.34);
      }
      bonePath(a, b); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  // Pose joints: red = joint to fix, green = looked good (uploaded
  // clip style, white ring so the dot reads on skin/clothes).
  // Face joints (0-10) get NO dots — they bunch into a blob.
  for(i = 11; i < 33; i++){
    if(!rig.poseDisplay.has[i]) continue;
    x1 = MX(rig.poseDisplay.x[i]); y1 = MY(rig.poseDisplay.y[i]);
    var isFault = rig.faultJoints.indexOf(i) !== -1;
    var jr = (isFault ? 9 : ((i === 27 || i === 28 || i === 15 || i === 16) ? 4.5 : 5.5)) * wf;
    ctx.globalAlpha = jointAlpha(i);
    ctx.beginPath();
    ctx.arc(x1, y1, jr, 0, Math.PI * 2);
    ctx.fillStyle = isFault ? '#ff5c5c' : COLOR_JOINT_OK;
    ctx.fill();
    ctx.strokeStyle = isFault ? '#ffd23d' : 'rgba(255,255,255,0.9)';
    ctx.lineWidth = isFault ? 2.25 : 1.5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // v3.51.0: live joint angles on the rig — hip and knee on both legs,
  // plus trunk lean. Angles come from the drawn landmarks in screen
  // space, so they match what you see. An angle only draws when all
  // three of its landmarks are actually seen.
  /* v4.11.6 label pill: dark rounded backing + white bold text,
   * clamped inside the canvas so a label at the frame edge is
   * never cut off. No shadowBlur (priciest canvas op in loop). */
  function drawLabelPill(text, tx, ty){
    ctx.font = 'bold 11px system-ui, sans-serif';
    var tw = ctx.measureText ? ctx.measureText(text).width : text.length * 7;
    var pw = tw + 10, ph = 17;
    var px = Math.max(2, Math.min(cw - pw - 2, tx - pw / 2));
    var py = Math.max(2, Math.min(ch - ph - 2, ty - ph / 2));
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(px, py, pw, ph, 8);
    else ctx.rect(px, py, pw, ph);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px + pw / 2, py + ph / 2 + 0.5);
  }
  function angleAt(a, b, c){
    if(!rig.poseDisplay.has[a] || !rig.poseDisplay.has[b] || !rig.poseDisplay.has[c]) return null;
    var deg = jointAngleDeg(MX(rig.poseDisplay.x[a]), MY(rig.poseDisplay.y[a]),
      MX(rig.poseDisplay.x[b]), MY(rig.poseDisplay.y[b]),
      MX(rig.poseDisplay.x[c]), MY(rig.poseDisplay.y[c]));
    if(deg === null) return null;
    return { deg: deg,
      ax: MX(rig.poseDisplay.x[a]), ay: MY(rig.poseDisplay.y[a]),
      bx: MX(rig.poseDisplay.x[b]), by: MY(rig.poseDisplay.y[b]),
      cx: MX(rig.poseDisplay.x[c]), cy: MY(rig.poseDisplay.y[c]) };
  }
  function drawAngleArc(m){
    if(!m) return;
    var a1 = Math.atan2(m.ay - m.by, m.ax - m.bx);
    var a2 = Math.atan2(m.cy - m.by, m.cx - m.bx);
    var d = a2 - a1;
    while(d > Math.PI) d -= 2 * Math.PI;
    while(d < -Math.PI) d += 2 * Math.PI;
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = COLOR_JOINT_OK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(m.bx, m.by, 16, a1, a1 + d, d < 0);
    ctx.stroke();
    var mid = a1 + d / 2;
    var tx = m.bx + Math.cos(mid) * 32, ty = m.by + Math.sin(mid) * 32;
    drawLabelPill(m.deg + '°', tx, ty);
    ctx.globalAlpha = 1;
  }
  drawAngleArc(angleAt(11, 23, 25));
  drawAngleArc(angleAt(12, 24, 26));
  drawAngleArc(angleAt(23, 25, 27));
  drawAngleArc(angleAt(24, 26, 28));
  // Trunk lean: angle of the mid-shoulder to mid-hip line from
  // straight up, in degrees — 0 is upright. Shown beside the torso.
  if(rig.poseDisplay.has[11] && rig.poseDisplay.has[12] &&
     rig.poseDisplay.has[23] && rig.poseDisplay.has[24]){
    var shx = (MX(rig.poseDisplay.x[11]) + MX(rig.poseDisplay.x[12])) / 2;
    var shy = (MY(rig.poseDisplay.y[11]) + MY(rig.poseDisplay.y[12])) / 2;
    var hpx = (MX(rig.poseDisplay.x[23]) + MX(rig.poseDisplay.x[24])) / 2;
    var hpy = (MY(rig.poseDisplay.y[23]) + MY(rig.poseDisplay.y[24])) / 2;
    var lean = jointAngleDeg(hpx, hpy - 100, hpx, hpy, shx, shy);
    if(lean !== null){
      drawLabelPill('lean ' + lean + '°', (shx + hpx) / 2 + 34, (shy + hpy) / 2);
    }
  }
  // v3.51.0: side key in the corner — which colour is left, which right.
  if((rig.poseDisplay.has[11] || rig.poseDisplay.has[12]) &&
     (rig.poseDisplay.has[23] || rig.poseDisplay.has[24])){
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = COLOR_LEFT;
    ctx.beginPath(); ctx.arc(12, 12, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('left', 20, 12);
    ctx.fillStyle = COLOR_RIGHT;
    ctx.beginPath(); ctx.arc(12, 28, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText('right', 20, 28);
    ctx.globalAlpha = 1;
  }
  // One small head marker from the visible face joints (nose, eyes,
  // ears). No marker at all when the face is not seen (back view).
  var facePts = rig._facePts || (rig._facePts = []);
  facePts.length = 0;
  var faceIdx = [0, 2, 5, 7, 8];
  for(var fii = 0; fii < faceIdx.length; fii++){
    var fi2 = faceIdx[fii];
    if(rig.poseDisplay.has[fi2]) facePts.push({ x: rig.poseDisplay.x[fi2], y: rig.poseDisplay.y[fi2] });
  }
  var marker = headMarkerFromPoints(facePts);
  if(marker){
    var hr = Math.max(6, Math.min(24, marker.r * Math.min(map.mx, map.my)));
    ctx.beginPath();
    ctx.arc(MX(marker.x), MY(marker.y), hr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath();
    ctx.arc(MX(marker.x), MY(marker.y), hr, 0, Math.PI * 2);
    ctx.strokeStyle = COLOR_JOINT_OK; ctx.lineWidth = 2.25; ctx.stroke();
  }
  // Hands: small dots + thin lines (they are small features — body-size
  // dots made 21 joints cram into clumps and spiderwebs).
  // v2.2.0: hands only draw when the pose has torso anchors (a shoulder
  // AND a hip). On a face close-up the pose is gated off but the hand
  // model can still hallucinate a "hand" on the face — drawing that
  // alone is the tangled knot over the face. No torso, no hands.
  var poseDrawn = (rig.poseDisplay.has[11] || rig.poseDisplay.has[12]) &&
    (rig.poseDisplay.has[23] || rig.poseDisplay.has[24]);
  if(poseDrawn)
  for(var h = 0; h < 2; h++){
    var hd = rig.handDisplay[h];
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.25; ctx.lineCap = 'round';
    for(i = 0; i < HAND_BONES.length; i++){
      a = HAND_BONES[i][0]; b = HAND_BONES[i][1];
      if(hd.has[a] && hd.has[b]){
        ctx.beginPath();
        ctx.moveTo(MX(hd.x[a]), MY(hd.y[a]));
        ctx.lineTo(MX(hd.x[b]), MY(hd.y[b]));
        ctx.stroke();
      }
    }
    ctx.fillStyle = COLOR_JOINT_OK;
    for(i = 0; i < 21; i++){
      if(!hd.has[i]) continue;
      ctx.beginPath();
      ctx.arc(MX(hd.x[i]), MY(hd.y[i]), 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  rig._paintedGen = rig.paintGen;
}
function frame(ts){
  rafId = 0;
  /* Hidden tab: rAF normally pauses on its own; in webviews that
   * keep firing it, stop instead of painting nobody. The
   * visibilitychange hook in ensureDrawLoop restarts on return. */
  if(typeof document !== 'undefined' && document.hidden) return;
  var dt = lastRafT ? (ts - lastRafT) : 16;
  lastRafT = ts;
  if(dt < 0) dt = 16;
  if(dt > 100) dt = 100;
  /* v2.3.0: honor the redraw-rate selector. At 60 the loop skips frames
   * so the rig draws at most 60/sec; interpolation uses wall-clock time
   * so skipping frames never makes the rig jump. */
  var minInterval = 1000 / rigFpsMode;
  if(lastDrawT && ts - lastDrawT < minInterval - 1){ /* tolerance: 144Hz PC */
    if(anyRigNeedsLoop()) rafId = requestAnimationFrame(frame);
    return;
  }
  var drawDt = lastDrawT ? (ts - lastDrawT) : dt;
  lastDrawT = ts;
  lastDrawWallT = Date.now(); /* v3.0.0: wall-clock of the last drawn frame (fps honesty) */
  /* v2.2.0: draw fps (EMA) + interpolate between the last two
   * inference results at the display refresh rate, so the rig glides
   * at up to 120Hz on ProMotion instead of jumping pose to pose. */
  if(drawDt > 0) drawEma = drawEma ? drawEma * 0.95 + (1000 / drawDt) * 0.05 : 1000 / drawDt;
  for(var i = 0; i < rigs.length; i++){
    rigs[i]._loopPaint = true;
    try{ advanceRigInterp(rigs[i]); paintRig(rigs[i]); }catch(e){ /* one rig never blocks others */ }
    rigs[i]._loopPaint = false;
  }
  /* v4.9.2 perf: keep the loop alive only while a rig needs frames.
   * Idle (camera off, other tab, cleared) used to spin rAF forever. */
  if(anyRigNeedsLoop()) rafId = requestAnimationFrame(frame);
  else lastDrawT = 0;
}
function watchRigSize(rig){
  if(!rig || rig._sizeWatched) return; rig._sizeWatched = true;
  var mark = function(){ rig.sizeDirty = true; rig.contentMap = null; ensureDrawLoop(); };
  rig._markSize = mark;
  rig._playMark = function(){ ensureDrawLoop(); };
  try{
    if(typeof ResizeObserver !== 'undefined' && rig.canvas){
      rig._ro = new ResizeObserver(mark); rig._ro.observe(rig.canvas);
      if(rig.video && rig.video !== rig.canvas) rig._ro.observe(rig.video);
    }
  }catch(e){}
  /* v4.9.2 perf: offscreen/hidden-view rigs pause painting and drop
   * out of the rAF loop; scrolling back restarts + remaps. */
  try{
    if(typeof IntersectionObserver !== 'undefined' && rig.canvas){
      rig._io = new IntersectionObserver(function(entries){
        for(var i = 0; i < entries.length; i++){
          rig.visible = !!entries[i].isIntersecting;
          if(rig.visible){ rig.sizeDirty = true; rig.contentMap = null; ensureDrawLoop(); }
        }
      });
      rig._io.observe(rig.canvas);
    }
  }catch(e){ rig._io = null; }
  try{
    if(typeof window !== 'undefined' && window.addEventListener){
      window.addEventListener('resize', mark, { passive: true });
      document.addEventListener('fullscreenchange', mark);
    }
    if(rig.video && rig.video.addEventListener){
      rig.video.addEventListener('loadedmetadata', mark);
      rig.video.addEventListener('resize', mark);
      /* iOS frame-paint rigs: a video starting to play must wake a
       * stopped loop even before the first pose lands. */
      rig.video.addEventListener('playing', rig._playMark);
    }
  }catch(e){}
}
/* v4.9.2 perf/leak: every listener/observer watchRigSize added is
 * removed here. Before, each register/unregister cycle left window
 * resize + fullscreen handlers (and the rig they close over) behind
 * forever. */
function unwatchRigSize(rig){
  if(!rig) return;
  try{ if(rig._ro) rig._ro.disconnect(); }catch(e){}
  try{ if(rig._io) rig._io.disconnect(); }catch(e){}
  rig._ro = null; rig._io = null; rig.visible = true;
  try{
    if(typeof window !== 'undefined' && window.removeEventListener && rig._markSize){
      window.removeEventListener('resize', rig._markSize);
      document.removeEventListener('fullscreenchange', rig._markSize);
    }
    if(rig.video && rig.video.removeEventListener && rig._markSize){
      rig.video.removeEventListener('loadedmetadata', rig._markSize);
      rig.video.removeEventListener('resize', rig._markSize);
      if(rig._playMark) rig.video.removeEventListener('playing', rig._playMark);
    }
  }catch(e){}
  rig._markSize = null; rig._playMark = null; rig._sizeWatched = false;
}
var _visHooked = false;
function ensureDrawLoop(){
  if(!_visHooked && typeof document !== 'undefined' && document.addEventListener){
    _visHooked = true;
    document.addEventListener('visibilitychange', function(){
      if(!document.hidden && anyRigNeedsLoop()) ensureDrawLoop();
    });
  }
  if(!rafId && typeof requestAnimationFrame === 'function') { lastRafT = 0; rafId = requestAnimationFrame(frame); }
}
function stopLoopsIfIdle(){
  if(!rigs.length){
    if(rafId){ try{ cancelAnimationFrame(rafId); }catch(e){} rafId = 0; }
    if(inferTimer){ clearTimeout(inferTimer); inferTimer = null; }
  }
}

/* ---- Shared Pose + Hands: serialized sends, one at a time ---- */
var poseScriptLoading = false, poseScriptRetryAt = 0;
function loadPoseScript(){
  if(window.Pose || poseScriptLoading || Date.now() < poseScriptRetryAt) return;
  poseScriptLoading = true;
  var urls = ['https://cdn.jsdelivr.net/npm/@mediapipe/pose/pose.js',
    'https://unpkg.com/@mediapipe/pose/pose.js'];
  (function next(i){
    if(window.Pose){ poseScriptLoading = false; poseFailCount = 0; notifyAll('starting'); return; }
    if(i >= urls.length){
      poseScriptLoading = false;
      poseScriptRetryAt = Date.now() + 5000; /* keep retrying, never latch dead */
      return;
    }
    var sc = document.createElement('script');
    sc.src = urls[i]; sc.async = true;
    sc.onload = function(){ next(i + 1); };
    sc.onerror = function(){ next(i + 1); };
    document.head.appendChild(sc);
  })(0);
}
function ensurePose(){
  if(poseInst) return poseInst;
  if(!window.Pose){ loadPoseScript(); throw new Error('Pose not available'); }
  var p = new Pose({ locateFile: function(f){ return 'https://cdn.jsdelivr.net/npm/@mediapipe/pose/' + f; } });
  /* v3.0.0: smoothLandmarks ON — MediaPipe's own temporal filter is the
   * first line of defence against rig jitter; the draw loop's eased
   * interpolation (below) is the second. It used to be off everywhere,
   * so every inference's raw noise drew straight onto the athlete. */
  p.setOptions({ modelComplexity: 1, smoothLandmarks: true, enableSegmentation: true, smoothSegmentation: true, minDetectionConfidence: 0.6, minTrackingConfidence: 0.6 });
  p.onResults(function(res){
    var w = poseWaiters.shift();
    if(w) w.resolve(res ? { lm: res.poseLandmarks || null, mask: res.segmentationMask || null } : null);
  });
  poseInst = p;
  return p;
}
function bootHands(){
  if(!window.Hands) return null;
  var h = new Hands({ locateFile: function(f){ return 'https://cdn.jsdelivr.net/npm/@mediapipe/hands/' + f; } });
  h.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  h.onResults(function(res){
    var w = handsWaiters.shift();
    /* v2.1.7: pass handedness scores through — a hand only counts when
     * the model is confident it is a hand (score >= 0.6). Without this,
     * phantom "hands" (a shirt fold, an arm) drew spiderweb skeletons. */
    if(w) w.resolve({ landmarks: res && res.multiHandLandmarks, handedness: res && res.multiHandedness });
  });
  handsInst = h;
  return h;
}
function ensureHands(){
  if(handsInst) return Promise.resolve(handsInst);
  if(handsFailed && Date.now() < (window.__handsRetryAt || 0)) return Promise.resolve(null);
  if(handsFailed){ handsFailed = false; handsPromise = null; }
  if(handsPromise) return handsPromise;
  handsPromise = new Promise(function(resolve){
    if(window.Hands){ resolve(bootHands()); return; }
    var urls = ['https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js',
      'https://unpkg.com/@mediapipe/hands/hands.js'];
    (function next(i){
      if(i >= urls.length){ handsFailed = true; window.__handsRetryAt = Date.now() + 10000; handsPromise = null; notifyAll('handsFail'); resolve(null); return; }
      var sc = document.createElement('script');
      sc.src = urls[i]; sc.async = true;
      sc.onload = function(){ resolve(bootHands()); };
      sc.onerror = function(){ next(i + 1); };
      document.head.appendChild(sc);
    })(0);
  });
  return handsPromise;
}
function notifyAll(kind){
  for(var i = 0; i < rigs.length; i++) rigs[i].setStatus(kind);
}
function sendPose(image){
  return new Promise(function(resolve){
    var settled = false;
    var waiter = { resolve: function(lm){ if(!settled){ settled = true; clearTimeout(timer); resolve(lm); } } };
    var timer = setTimeout(function(){
      if(!settled){ settled = true;
        var idx = poseWaiters.indexOf(waiter);
        if(idx >= 0) poseWaiters.splice(idx, 1);
        resolve(null);
      }
    }, 700);
    poseWaiters.push(waiter);
    try{
      var pr = poseInst.send({ image: image });
      if(pr && pr.catch) pr.catch(function(){
        if(!settled){ settled = true; clearTimeout(timer);
          var j = poseWaiters.indexOf(waiter);
          if(j >= 0) poseWaiters.splice(j, 1);
          resolve(null);
        }
      });
    }catch(e){
      if(!settled){ settled = true; clearTimeout(timer);
        var k = poseWaiters.indexOf(waiter);
        if(k >= 0) poseWaiters.splice(k, 1);
        resolve(null);
      }
    }
  });
}
function sendHands(image){
  return new Promise(function(resolve){
    if(!handsInst){ resolve(null); return; }
    var settled = false;
    var waiter = { resolve: function(lm){ if(!settled){ settled = true; clearTimeout(timer); resolve(lm); } } };
    var timer = setTimeout(function(){
      if(!settled){ settled = true;
        var idx = handsWaiters.indexOf(waiter);
        if(idx >= 0) handsWaiters.splice(idx, 1);
        resolve(null);
      }
    }, 700);
    handsWaiters.push(waiter);
    try{
      var pr = handsInst.send({ image: image });
      if(pr && pr.catch) pr.catch(function(){
        if(!settled){ settled = true; clearTimeout(timer);
          var j = handsWaiters.indexOf(waiter);
          if(j >= 0) handsWaiters.splice(j, 1);
          resolve(null);
        }
      });
    }catch(e){
      if(!settled){ settled = true; clearTimeout(timer);
        var k = handsWaiters.indexOf(waiter);
        if(k >= 0) handsWaiters.splice(k, 1);
        resolve(null);
      }
    }
  });
}
/* v2.1.7 gesture smoothing: a new finger count must appear in 2
 * consecutive inferences before it counts (kills flicker), and one
 * dropped frame keeps the last count for 500ms instead of resetting. */
function smoothGestureCount(rig, rawCount, rawSeen){
  if(rawSeen){
    rig.gestureMissingSince = 0;
    if(rawCount === rig.gesture.count){ rig.gesturePending = -1; rig.gesturePendingStreak = 0; }
    else if(rawCount === rig.gesturePending){
      rig.gesturePendingStreak++;
      if(rig.gesturePendingStreak >= 1){ rig.gesture.count = rawCount; rig.gesturePending = -1; rig.gesturePendingStreak = 0; }
    } else { rig.gesturePending = rawCount; rig.gesturePendingStreak = 0; }
    rig.gesture.handSeen = true;
  } else {
    if(!rig.gestureMissingSince) rig.gestureMissingSince = Date.now();
    if(Date.now() - rig.gestureMissingSince > 500){
      rig.gesture.count = -1; rig.gesture.handSeen = false;
      rig.gesturePending = -1; rig.gesturePendingStreak = 0;
    }
  }
}
function poseStrength(lm){
  if(!lm || !lm.length) return {visible:0,height:0,score:0};
  var vis=0,minY=1,maxY=0;
  for(var i=0;i<lm.length;i++){var pt=lm[i]; if(!pt) continue;
    var v=(pt.visibility===undefined?1:pt.visibility);
    if(v>0.5){vis++; if(pt.y<minY)minY=pt.y; if(pt.y>maxY)maxY=pt.y;}}
  var h=vis?Math.max(0,maxY-minY):0;
  return {visible:vis,height:h,score:vis+Math.min(10,h*10)};
}
function poseWeak(lm){var st=poseStrength(lm); return !lm||st.visible<12||st.height<0.45;}
/* v4.11.4: inference input keeps the LONG side at base px. The old
 * fixed-width sizing fed portrait phone video at 320x569 — nearly
 * double the pixels of landscape for the same model — so the
 * portrait feed's inference crawled and its rig kept going stale. */
function inferInputSize(vw, vh, base){
  vw = Math.max(1, vw || 320); vh = Math.max(1, vh || 240); base = base || 320;
  var s = base / Math.max(vw, vh);
  return { w: Math.max(1, Math.round(vw * s)), h: Math.max(1, Math.round(vh * s)) };
}
function runInference(rig){
  if(inferBusy) return Promise.resolve();
  if(!rig.video || rig.video.readyState < 2) return Promise.resolve();
  inferBusy = true;
  var inferStartedAt = Date.now(); /* v3.68.0: adaptive cadence times each inference */
  var chain = Promise.resolve();
  return chain.then(function(){
    var pose = ensurePose();
    if(!pose) throw new Error('Pose not available');
    if(!poseWatchdog){
      poseWatchdog = setTimeout(function(){
        /* v2.1.7: the watchdog only reports failure when NO rig is
         * drawing. The old code latched poseFail forever after one
         * transient error, so the line lied while rigs drew fine. */
        if(!poseGotResult && !anyFreshTarget()) notifyAll('poseFail');
      }, 6000);
    }
    if(!offscreen){
      offscreen = document.createElement('canvas');
      offCtx = offscreen.getContext('2d');
    }
    var vw = rig.video.videoWidth || rig.video.clientWidth || 320;
    var vh = rig.video.videoHeight || rig.video.clientHeight || 240;
    var inSize = inferInputSize(vw, vh, quality.inputWidth);
    var iw = inSize.w, ih = inSize.h;
    if(offscreen.width !== iw) offscreen.width = iw;
    if(offscreen.height !== ih) offscreen.height = ih;
    if(offCtx) offCtx.drawImage(rig.video, 0, 0, iw, ih);
    var stay = !!(rig.trackState && rig.trackState.locked);
    function gateOf(out, sampler){
      if(!out || !out.lm) return { ok:false, reason:'no-pose' };
      return humanPoseGate(out.lm, sampler || maskSampler(out.mask), { stay: stay });
    }
    /* v4.0.2 crop ROI pass: the athlete is small in frame (<80px at
     * the base input, or under half the frame tall), so crop around
     * them, upscale the crop to 640px wide, re-run pose, and remap
     * the landmarks back to full-frame coordinates. The crop result
     * must pass the same human gate (mask sampled in crop space) —
     * background inside a crop still draws/scores nothing. */
    function cropPass(seedLm, current){
      var roi = poseRoi(seedLm);
      if(!roi || !needsRoiCrop(seedLm, ih)) return Promise.resolve(current);
      var cw = 640;
      var ch = Math.max(160, Math.min(640, Math.round(cw * (roi.h*vh) / Math.max(1, roi.w*vw))));
      if(offscreen.width!==cw) offscreen.width=cw;
      if(offscreen.height!==ch) offscreen.height=ch;
      if(offCtx) offCtx.drawImage(rig.video, roi.x*vw, roi.y*vh, roi.w*vw, roi.h*vh, 0, 0, cw, ch);
      return sendPose(offscreen).then(function(crop){
        if(!crop || !crop.lm) return current;
        var remapped = { lm: remapCropLandmarks(crop.lm, roi), mask: crop.mask, roi: roi };
        var cg = gateOf(remapped, cropMaskSampler(crop.mask, roi));
        if(!cg.ok) return current;
        if(!current || !current.lm) return remapped;
        /* Prefer the crop when it sees at least as many joints: its
         * joints were measured on ~2-3x the pixels. */
        if(poseStrength(remapped.lm).visible >= poseStrength(current.lm).visible - 2) return remapped;
        return current;
      }).catch(function(){ return current; });
    }
    return sendPose(offscreen).then(function(first){
      var firstLm = first && first.lm;
      var firstGate = gateOf(first);
      /* v4.11.5: a gate-ok first pose is accepted as-is. The old code
       * re-ran 640px + crop whenever the pose was "weak" (athlete
       * close/cropped — exactly block starts), tripling inference
       * time per feed and starving both skeletons. Crop only for a
       * genuinely small athlete. */
      if(firstLm && firstGate.ok){
        if(needsRoiCrop(firstLm, ih) && poseStrength(firstLm).height < 0.35) return cropPass(firstLm, first);
        return first;
      }
      var in2=inferInputSize(vw, vh, 640), iw2=in2.w, ih2=in2.h;
      if(offscreen.width!==iw2) offscreen.width=iw2;
      if(offscreen.height!==ih2) offscreen.height=ih2;
      if(offCtx) offCtx.drawImage(rig.video,0,0,iw2,ih2);
      return sendPose(offscreen).then(function(second){
        var secondLm = second && second.lm;
        var secondGate = gateOf(second);
        var chosen = null;
        if(secondLm && secondGate.ok && (!firstGate.ok || poseStrength(secondLm).score>poseStrength(firstLm).score)) chosen = second;
        else if(firstLm && firstGate.ok) chosen = first;
        var seed = (chosen && chosen.lm) || secondLm || firstLm;
        if(seed && needsRoiCrop(seed, ih)) return cropPass(seed, chosen);
        return chosen;
      });
    });
  }).then(function(poseOut){
    var poseLm = poseOut && poseOut.lm;
    /* v4.0.1: background object = no pose, no hands, no skeleton.
     * v4.0.2: hysteresis gate + EMA smoothing on the accepted pose. */
    var finalGate = poseLm ? humanPoseGate(poseLm,
      poseOut.roi ? cropMaskSampler(poseOut.mask, poseOut.roi) : maskSampler(poseOut.mask),
      { stay: !!(rig.trackState && rig.trackState.locked) }) : null;
    rig.gateInfo = finalGate;
    trackingStep(rig.trackState, finalGate);
    if(poseLm && !(finalGate && finalGate.ok)) poseLm = null;
    if(poseLm){
      rig.missStreak = 0;
      poseLm = emaSmoothLandmarks(rig.emaLm, poseLm, 0.5);
      rig.emaLm = poseLm;
      poseGotResult = true;
    }
    if(!poseLm){
      /* v4.11.5: hold the last pose through brief misses instead of
       * erasing the skeleton on ONE empty inference (the flicker in
       * the Dec 31 video). Freshness for auto-stop still expires via
       * lastTargetT, so holding the drawing never fakes presence. */
      rig.missStreak = (rig.missStreak || 0) + 1;
      if(rig.hasTarget && rig.missStreak <= 2 && Date.now() - rig.lastTargetT < 900){
        return null;
      }
      rig.emaLm = null;
      snapshotPrev(rig); clearPoseStore(rig.poseTarget);
      clearPoseStore(rig.poseDisplay);
      clearHandStore(rig.handTarget[0]); clearHandStore(rig.handTarget[1]);
      clearHandStore(rig.handDisplay[0]); clearHandStore(rig.handDisplay[1]);
      rig.hasTarget = false;
      /* v4.11.4: 'ok' must not latch. The line said "rig follows you
       * on both cameras" while nothing drew, because a lost pose
       * never reported back. Searching/lost is the truth. */
      rig.setStatus(rig.everLocked ? 'lost' : 'searching');
      rig.paintGen++; ensureDrawLoop();
      return null;
    }
    rig.inferCount = (rig.inferCount || 0) + 1;
    if(rig.wantsHands === false || rig.inferCount % 2 === 0) return { poseLm: poseLm, handsOut: null };
    return ensureHands().then(function(){
      /* Hands on a bigger frame (640px) — see HANDS_INPUT_WIDTH. */
      if(!handsOffscreen){
        handsOffscreen = document.createElement('canvas');
        handsOffCtx = handsOffscreen.getContext('2d');
      }
      var vw2 = rig.video.videoWidth || rig.video.clientWidth || 320;
      var vh2 = rig.video.videoHeight || rig.video.clientHeight || 240;
      var hSize = inferInputSize(vw2, vh2, HANDS_INPUT_WIDTH);
      var hw = hSize.w, hh = hSize.h;
      if(handsOffscreen.width !== hw) handsOffscreen.width = hw;
      if(handsOffscreen.height !== hh) handsOffscreen.height = hh;
      if(handsOffCtx) handsOffCtx.drawImage(rig.video, 0, 0, hw, hh);
      return sendHands(handsOffscreen).then(function(handsOut){
        return { poseLm: poseLm, handsOut: handsOut || null };
      });
    });
  }).then(function(out){
    if(out){
      snapshotPrev(rig);
      var poseAny = fillPoseFromArray(rig.poseTarget, out.poseLm);
      if(poseAny && rig.prevT) guardLegSwaps(rig.posePrev, rig.poseTarget, rig.legSwapState); /* v3.75.0: fresh prev only */
      /* Keep only confident hands: handedness score >= 0.6 and wrist
       * in frame. Phantom hands draw nothing — no spiderwebs. */
      var keptHands = [];
      var rawHands = (out.handsOut && out.handsOut.landmarks) ? out.handsOut.landmarks : (Array.isArray(out.handsOut) ? out.handsOut : []);
      var scores = (out.handsOut && out.handsOut.handedness) ? out.handsOut.handedness : null;
      for(var i = 0; i < rawHands.length; i++){
        var hand = rawHands[i];
        if(!hand || !hand[0] || !landmarkOK(hand[0])) continue;
        var score = (scores && scores[i] && scores[i].score !== undefined) ? scores[i].score : 1;
        if(score < HANDS_MIN_SCORE) continue;
        var nearPoseWrist = [15,16].some(function(wi){ var w=out.poseLm[wi]; return w && Math.hypot(hand[0].x-w.x, hand[0].y-w.y) < 0.14; });
        if(!nearPoseWrist) continue;
        keptHands.push(hand);
      }
      var handAny = false;
      for(var h = 0; h < 2; h++){
        if(fillHandFromArray(rig.handTarget[h], keptHands[h])) handAny = true;
      }
      rig.hasTarget = poseAny || handAny;
      if(rig.hasTarget){ rig.everLocked = true; rig.lastTargetT = Date.now(); rig.targetT = rig.lastTargetT; }
      rig.paintGen++; ensureDrawLoop();
      var faceSeen = rig.poseTarget.has[0] === 1;
      var frontal = isFrontalPose(out.poseLm);
      /* v2.1.7 gesture smoothing: a new finger count must appear in 2
       * consecutive inferences before it counts (kills flicker), and
       * one dropped frame keeps the last count for 500ms instead of
       * resetting the hold timer. */
      var rawCount = bestHandCount(keptHands);
      var rawSeen = keptHands.length > 0;
      smoothGestureCount(rig, rawCount, rawSeen);
      rig.gesture.frontal = frontal;
      rig.gesture.faceSeen = faceSeen;
      /* v2.1.7: the status line follows reality — a rig that draws
       * from fresh inference reports 'ok', which clears any earlier
       * failure message. 'ok' was never emitted before, so the line
       * could never say the skeleton was on. */
      if(rig.hasTarget){
        poseFailCount = 0;
        rig.setStatus('ok');
      }
    }
    /* v2.1.9: NO step-down. The old code cut the inference interval to
     * 260ms + 256px input after 5 slow inferences — on a phone running
     * two feeds that left each feed at ~2 fresh poses/sec, which read
     * as a laggy rig. The inferBusy guard is the only throttle:
     * inference never overlaps itself, so it can't pile up. */
  }).catch(function(){
    /* v2.1.7: failures are recoverable and only reported when sustained
     * AND no rig is drawing. One transient error no longer latches
     * "couldn't load" forever. */
    poseFailCount++;
    if(poseFailCount >= 3){
      /* Recreate a wedged Pose instance / reload script on next tick. */
      poseInst = null; poseScriptRetryAt = 0; loadPoseScript();
      if(!anyFreshTarget()) notifyAll('poseFail');
    }
  }).then(function(){
    /* v4.11.5: count EVERY completed inference, including empty
     * frames. Before, only pose-found frames counted, so fps.infer
     * hit 0 exactly when the athlete left — auto-stop read that as
     * "model stalled" and its countdown reset forever. */
    lastInferAt = Date.now();
    inferTimes.push(lastInferAt);
    while(inferTimes.length && lastInferAt - inferTimes[0] > 1000) inferTimes.shift();
    /* v3.68.0: time this inference and let the cadence follow the
     * device — fast phones measure more often, slow ones back off. */
    if(quality.adaptive) noteInferDuration(Date.now() - inferStartedAt);
    inferBusy = false;
  });
}
function inferTick(){
  if(inferBusy) return;
  var feeds = [];
  for(var i = 0; i < rigs.length; i++){
    var r = rigs[i];
    if(r.mode === 'infer' && r.video && r.video.readyState >= 2) feeds.push(r);
  }
  if(!feeds.length) return;
  inferIdx = inferIdx % feeds.length;
  var rig = feeds[inferIdx];
  inferIdx++;
  runInference(rig);
}
function scheduleInfer(){
  if(inferTimer) clearTimeout(inferTimer);
  inferTimer = setTimeout(function(){
    inferTick();
    scheduleInfer();
  }, quality.interval);
}

window.TrackRig = {
  POSE_BONES: POSE_BONES,
  HAND_BONES: HAND_BONES,
  countFingers: countFingers,
  bestHandCount: bestHandCount,
  isFrontalPose: isFrontalPose,
  humanPoseGate: humanPoseGate, isHumanPose: isHumanPose, maskSampler: maskSampler,
  emaSmoothLandmarks: emaSmoothLandmarks, trackingStep: trackingStep,
  poseRoi: poseRoi, needsRoiCrop: needsRoiCrop,
  remapCropLandmarks: remapCropLandmarks, cropMaskSampler: cropMaskSampler,
  followRoi: followRoi, expandRoi: expandRoi, adaptiveAlpha: adaptiveAlpha,
  registerDraw: function(canvas, video, opts){
    if(!canvas) return null;
    var existing = findRigByCanvas(canvas);
    if(existing){ if(video&&video!==existing.video){unwatchRigSize(existing);existing.video=video;watchRigSize(existing);} existing.sizeDirty=true; existing.contentMap=null; ensureDrawLoop(); return existing; }
    var rig = new Rig({ canvas: canvas, video: video || null, mode: 'draw',
      onStatus: (opts && opts.onStatus) || null });
    rigs.push(rig); watchRigSize(rig);
    ensureDrawLoop();
    return rig;
  },
  registerFeed: function(key, video, canvas, opts){
    if(!key || !video || !canvas) return null;
    var existing = rigByKey[key];
    if(existing){
      if(canvas!==existing.canvas){ unwatchRigSize(existing); existing.canvas=canvas; existing.ctx=null; existing.cssW=0; existing.cssH=0; }
      existing.video = video; existing.sizeDirty=true; existing.contentMap=null; watchRigSize(existing);
      if(opts && opts.onStatus) existing.onStatus = opts.onStatus;
      if(opts && typeof opts.wantsHands !== 'undefined') existing.wantsHands = opts.wantsHands !== false;
      if(opts && typeof opts.staleMs === 'number' && opts.staleMs > 0) existing.staleMs = opts.staleMs;
      return existing;
    }
    var rig = new Rig({ key: key, canvas: canvas, video: video, mode: 'infer',
      wantsHands: !opts || opts.wantsHands !== false,
      staleMs: (opts && opts.staleMs) || 600,
      onStatus: (opts && opts.onStatus) || null });
    rigs.push(rig); watchRigSize(rig);
    rigByKey[key] = rig;
    ensureDrawLoop();
    if(!inferTimer) scheduleInfer();
    rig.setStatus('starting');
    return rig;
  },
  unregisterFeed: function(key){
    var rig = rigByKey[key];
    if(!rig) return;
    delete rigByKey[key];
    for(var i = 0; i < rigs.length; i++){
      if(rigs[i] === rig){ rigs.splice(i, 1); break; }
    }
    unwatchRigSize(rig);
    stopLoopsIfIdle();
  },
  setTarget: function(canvas, poseDict, hands, faultJoints){
    var rig = findRigByCanvas(canvas);
    if(!rig) return;
    setTargetOnRig(rig, poseDict, hands, faultJoints);
  },
  setHands: function(canvas, hands){
    var rig = findRigByCanvas(canvas);
    if(!rig) return;
    snapshotPrev(rig);
    var handsArr = hands || [];
    var handAny = false;
    for(var h = 0; h < 2; h++){
      var hand2 = handsArr[h];
      if(!hand2 || !hand2[0]) continue;
      var near2 = [15,16].some(function(wi){ return rig.poseTarget.has[wi] && Math.hypot(hand2[0].x-rig.poseTarget.x[wi], hand2[0].y-rig.poseTarget.y[wi]) < 0.14; });
      if(near2 && fillHandFromArray(rig.handTarget[h], hand2)) handAny = true;
    }
    if(handAny) rig.hasTarget = true;
    if(rig.hasTarget){ rig.lastTargetT = Date.now(); rig.targetT = rig.lastTargetT; }
    rig.gesture.count = bestHandCount(handsArr);
    rig.gesture.handSeen = handsArr.length > 0;
    rig.paintGen++; ensureDrawLoop();
  },
  clearTarget: function(canvas){
    var rig = findRigByCanvas(canvas);
    if(!rig) return;
    rig.hasTarget = false;
    clearPoseStore(rig.poseTarget);
    clearHandStore(rig.handTarget[0]);
    clearHandStore(rig.handTarget[1]);
    clearPoseStore(rig.posePrev);
    clearHandStore(rig.handPrev[0]);
    clearHandStore(rig.handPrev[1]);
    rig.prevT = 0; rig.targetT = 0;
    rig.trackState = { locked:false, misses:0, lastOkT:0 };
    rig.emaLm = null; rig.gateInfo = null; rig.everLocked = false;
    clearPoseStore(rig.poseDisplay);
    clearHandStore(rig.handDisplay[0]); clearHandStore(rig.handDisplay[1]);
    rig.gesture = { count: -1, frontal: false, handSeen: false, faceSeen: false };
    rig.cleared = false; /* next paint clears — no frozen skeleton */
    rig.paintGen++; ensureDrawLoop();
    if(rig.canvas && rig.ctx){ try{ rig.ctx.clearRect(0, 0, rig.cssW || rig.canvas.width, rig.cssH || rig.canvas.height); rig.cleared = true; }catch(e){} }
  },
  getGesture: function(key){
    var rig = rigByKey[key];
    if(!rig) return { count: -1, frontal: false, handSeen: false, faceSeen: false, fresh: false };
    var fresh = (Date.now() - rig.lastTargetT) < 1500;
    return { count: fresh ? rig.gesture.count : -1, frontal: fresh ? rig.gesture.frontal : false,
      handSeen: fresh ? rig.gesture.handSeen : false,
      faceSeen: fresh ? rig.gesture.faceSeen : false, fresh: fresh };
  },
  getPoseLandmarks: function(key){
    var rig = rigByKey[key];
    if(!rig) return null;
    if((Date.now() - rig.lastTargetT) > 800) return null;
    var out = [];
    for(var i = 0; i < 33; i++){
      if(rig.poseTarget.has[i]) out[i] = { x: rig.poseTarget.x[i], y: rig.poseTarget.y[i], visibility: rig.poseTarget.v[i] };
      else out[i] = { x: 0, y: 0, visibility: 0 };
    }
    return out;
  },
  /* Live fps — draw = rig redraw rate (display refresh, up to 120Hz
   * on ProMotion), infer = successful inferences in the last second,
   * all feeds combined.
   * v3.0.0 HONESTY FIX: the old getFps returned inferTimes.length, but
   * that array was only pruned inside the inference success path — the
   * moment inference stalled (person left the frame, a send timed out),
   * pruning stopped too and the line froze at its last value forever,
   * claiming poses were still landing when none were. Both numbers are
   * now computed against the wall clock at read time: stale inference
   * timestamps never count, and the draw rate reads 0 once no frame
   * has been drawn for half a second. */
  getLastInferAt: function(){ return lastInferAt; },
  getFps: function(){
    var now = Date.now();
    while(inferTimes.length && now - inferTimes[0] > 1000) inferTimes.shift();
    return computeFps(now);
  },
  setRigFpsMode: setRigFpsMode,
  getRigFpsMode: getRigFpsMode,
  /* v3.68.0: lock state for the Analyzer HUD — 'locked', 'lost',
   * 'searching' or 'off'. */
  getLockState: function(key){
    var rig = rigByKey[key];
    if(!rig) return 'off';
    return lockStateFor(rig);
  },
  /* v3.68.0: same, for a draw-only rig found by its canvas (the
   * solo camera registers with no key). */
  getLockStateByCanvas: function(canvas){
    var rig = findRigByCanvas(canvas);
    if(!rig) return 'off';
    return lockStateFor(rig);
  },
  /* Test hooks (smoke tests only — the app never calls these on its own). */
  _test: {
    advanceRigInterp: advanceRigInterp,
    interpPoseStore: interpPoseStore,
    interpHandStore: interpHandStore,
    smoothDisplayStore: smoothDisplayStore,
    snapshotPrev: snapshotPrev,
    lerpStep: lerpStep,
    newPoseStore: poseStore,
    newHandStore: handStore,
    stepPoseStore: stepPoseStore,
    stepHandStore: stepHandStore,
    advanceRig: advanceRig,
    paintRig: paintRig, overlayBacking: overlayBacking, needsFramePaint: needsFramePaint, contentMapFor: contentMapFor,
    rigNeedsLoop: rigNeedsLoop, unwatchRigSize: unwatchRigSize,
    headMarkerFromPoints: headMarkerFromPoints,
    landmarkOK: landmarkOK,
    jointAngleDeg: jointAngleDeg,
    boneSide: boneSide,
    sideOf: sideOf,
    contentMapFor: contentMapFor,
    smoothGestureCount: smoothGestureCount,
    handsInputWidth: HANDS_INPUT_WIDTH,
    handsMinScore: HANDS_MIN_SCORE,
    registeredKeys: function(){ var ks = []; for(var k in rigByKey) ks.push(k); return ks; },
    getRigByKey: function(key){ return rigByKey[key] || null; },
    getQuality: function(){ return { interval: quality.interval, inputWidth: quality.inputWidth, steppedDown: quality.steppedDown,
      /* v3.68.0 */ lastInferMs: quality.lastInferMs, adaptive: quality.adaptive }; },
    /* v3.68.0 rig sync hooks */
    lockStateFor: lockStateFor,
    /* v3.75.0 leg swap guard */
    guardLegSwaps: guardLegSwaps,
    poseWeak: poseWeak, poseStrength: poseStrength, inferInputSize: inferInputSize, humanPoseGate: humanPoseGate, isHumanPose: isHumanPose, maskSampler: maskSampler,
    emaSmoothLandmarks: emaSmoothLandmarks, trackingStep: trackingStep, poseRoi: poseRoi,
    needsRoiCrop: needsRoiCrop, remapCropLandmarks: remapCropLandmarks, cropMaskSampler: cropMaskSampler,
  followRoi: followRoi, expandRoi: expandRoi, adaptiveAlpha: adaptiveAlpha,
    noteInferDuration: noteInferDuration,
    setQuality: function(q){ if(q && typeof q.interval === 'number') quality.interval = q.interval; if(q && typeof q.lastInferMs !== 'undefined') quality.lastInferMs = q.lastInferMs; },
    /* v3.0.0 fps honesty hooks */
    computeFps: computeFps,
    noteInfer: function(ts){ inferTimes.push(ts); },
    setDrawState: function(ema, wallT){ drawEma = ema; lastDrawWallT = wallT; }
  }
};
})();
