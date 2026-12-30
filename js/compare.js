/* Track Analyzer — Compare old vs new (v4.6.0, ghost fix v4.6.1,
 * normal-speed sync + fullscreen v4.6.2)
 *
 * Pick two clips from this device: Old form and New form.
 * Side by side: both play together, one Play/Pause, one scrub slider.
 * Overlay: the New clip sits on top of the Old clip like a ghost,
 * with a slider for how see-through the top clip is.
 *
 * Sync is by real time, never by percent of length (v4.6.2): both
 * clips play at the same normal speed (the speed buttons apply
 * equally to both), lined up at their starts. The New clip can be
 * nudged earlier/later with the offset buttons so the same moment
 * lines up. If one clip is shorter it ends and holds its last
 * frame while the longer clip keeps playing at normal speed —
 * nothing is sped up or slowed down to stretch a clip. Looping
 * only happens if the user turns Loop on.
 *
 * Fullscreen (v4.6.2): the stage plus all Compare controls go
 * fullscreen together (side by side and overlay both work), with
 * an Exit button. Where the browser has no element fullscreen
 * (older iPhone Safari), a fixed full-screen fallback is used.
 *
 * Visual compare only — this tool never scores form and never
 * invents a matching percent. Clips are object URLs on this
 * device only; nothing uploads.
 *
 * v4.9.2 perf: the rAF tick still corrects drift every frame, but
 * DOM time/scrub writes only land when the displayed tenth/scrub
 * step actually changes; scrub seeks coalesce to one per frame
 * (a seek storm on both videos read as glitching); hiding the tab
 * pauses both clips instead of letting the wall clock jump them
 * to the end on return.
 */
(function(){
'use strict';

var FRAME_STEP = 1 / 30; /* one frame step, about 30 frames a second */
var OFFSET_MAX = 5;      /* New-clip start offset limit, seconds */

/* ---- pure real-time sync math (tested) ---- */
function clamp(x, lo, hi){
  x = Number(x);
  if(!isFinite(x)) return lo;
  if(x < lo) return lo;
  if(x > hi) return hi;
  return x;
}
function clamp01(x){ return clamp(x, 0, 1); }
/* Where one clip should be, in its own seconds, at a shared
 * timeline time. offset = how many seconds after the shared start
 * this clip begins (negative = it began before the shared start).
 * Before its start it holds frame 0; after its end it holds its
 * last frame. It is never stretched. */
function clipTimeAt(sharedTime, duration, offset){
  duration = Number(duration); offset = Number(offset);
  if(!isFinite(duration) || duration <= 0) return 0;
  if(!isFinite(offset)) offset = 0;
  return clamp(Number(sharedTime) - offset, 0, duration);
}
/* Length of the shared timeline: from the earliest clip start to
 * the latest clip end, in real seconds. */
function timelineLength(oldDuration, newDuration, offsetNew){
  oldDuration = Number(oldDuration); newDuration = Number(newDuration);
  offsetNew = clamp(Number(offsetNew) || 0, -OFFSET_MAX, OFFSET_MAX);
  var oldEnd = isFinite(oldDuration) && oldDuration > 0 ? oldDuration : 0;
  var newEnd = isFinite(newDuration) && newDuration > 0 ? offsetNew + newDuration : 0;
  var start = Math.min(0, offsetNew);
  return Math.max(0, Math.max(oldEnd, newEnd) - start);
}
/* Shared timeline time for a scrub slider position (0..1 of the
 * timeline — this positions the playhead, it does not stretch
 * either clip). */
function timeAtScrub(fraction, oldDuration, newDuration, offsetNew){
  offsetNew = clamp(Number(offsetNew) || 0, -OFFSET_MAX, OFFSET_MAX);
  var start = Math.min(0, offsetNew);
  return start + clamp01(fraction) *
    timelineLength(oldDuration, newDuration, offsetNew);
}
function scrubAtTime(sharedTime, oldDuration, newDuration, offsetNew){
  offsetNew = clamp(Number(offsetNew) || 0, -OFFSET_MAX, OFFSET_MAX);
  var len = timelineLength(oldDuration, newDuration, offsetNew);
  if(len <= 0) return 0;
  return clamp01((Number(sharedTime) - Math.min(0, offsetNew)) / len);
}
/* Move the shared time by one frame, clamped to the timeline. */
function stepTime(sharedTime, oldDuration, newDuration, offsetNew, dir){
  offsetNew = clamp(Number(offsetNew) || 0, -OFFSET_MAX, OFFSET_MAX);
  var start = Math.min(0, offsetNew);
  var end = start + timelineLength(oldDuration, newDuration, offsetNew);
  return clamp(Number(sharedTime) + (dir < 0 ? -1 : 1) * FRAME_STEP, start, end);
}
/* Both clips always get the exact same playback rate. Normal
 * speed is 1x for both, whatever their lengths are. */
function rateFor(speed){
  speed = Number(speed);
  return isFinite(speed) && speed > 0 ? speed : 1;
}
/* Ghost slider value = how see-through the top clip is (0-100%).
 * Slide right = more see-through = lower opacity. */
function opacityFromSlider(value){
  value = Number(value);
  if(!isFinite(value)) return 0.5;
  if(value < 0) value = 0;
  if(value > 100) value = 100;
  return 1 - value / 100;
}
function fmtTime(sec){
  sec = Number(sec);
  if(!isFinite(sec) || sec < 0) sec = 0;
  var m = Math.floor(sec / 60);
  var s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
function fmtOffset(offset){
  offset = Number(offset) || 0;
  if(Math.abs(offset) < 0.001) return 'lined up at the start';
  return 'new clip starts ' + Math.abs(offset).toFixed(1) + 's ' +
    (offset > 0 ? 'later' : 'earlier');
}

var state = {
  mode: 'side',        /* 'side' | 'overlay' */
  time: 0,             /* shared timeline position, real seconds */
  offsetNew: 0,        /* New clip start offset, seconds */
  playing: false,
  loop: false,
  speed: 1,
  opacity: 0.5,
  fullscreen: false,
  urls: { old: null, new: null },
  names: { old: '', new: '' }
};
var clockAnchor = null; /* {wall: ms, time: shared seconds} while playing */
var rafId = null;

function $(id){ return document.getElementById(id); }
function video(which){ return $(which === 'old' ? 'compareOldVideo' : 'compareNewVideo'); }
function durations(){
  return [video('old'), video('new')].map(function(v){
    return v && isFinite(v.duration) ? v.duration : 0;
  });
}
function bothPicked(){ return !!(state.urls.old && state.urls.new); }
function timelineStart(){ return Math.min(0, state.offsetNew); }
function timelineEnd(){
  var d = durations();
  return timelineStart() + timelineLength(d[0], d[1], state.offsetNew);
}
function offsetOf(which){ return which === 'new' ? state.offsetNew : 0; }
/* Is this clip inside its own playing window at the shared time? */
function clipActive(which){
  var v = video(which);
  if(!v || !isFinite(v.duration) || v.duration <= 0) return false;
  var t = state.time - offsetOf(which);
  return t >= 0 && t < v.duration;
}

function applyTime(){
  ['old', 'new'].forEach(function(which){
    var v = video(which);
    if(v && isFinite(v.duration) && v.duration > 0){
      var target = clipTimeAt(state.time, v.duration, offsetOf(which));
      if(Math.abs(v.currentTime - target) > 0.001) v.currentTime = target;
      /* Shorter clip past its end (or not started yet): hold the
       * frame, do not keep playing. */
      if(state.playing && !clipActive(which) && !v.paused) v.pause();
    }
  });
  paintTimes();
}
/* Write only on change: textContent/value writes every rAF forced
 * style/layout work 60x/sec for text that changes 10x/sec. */
function setTextIfChanged(el, text){
  if(el && el.textContent !== text) el.textContent = text;
}
function paintTimes(){
  var d = durations();
  setTextIfChanged($('compareOldTime'), 'Old ' +
    fmtTime(clipTimeAt(state.time, d[0], 0)) + ' / ' + fmtTime(d[0]));
  setTextIfChanged($('compareNewTime'), 'New ' +
    fmtTime(clipTimeAt(state.time, d[1], state.offsetNew)) + ' / ' + fmtTime(d[1]));
  var scrub = $('compareScrub');
  if(scrub && document.activeElement !== scrub){
    var sv = String(Math.round(
      scrubAtTime(state.time, d[0], d[1], state.offsetNew) * 1000));
    if(scrub.value !== sv) scrub.value = sv;
  }
  setTextIfChanged($('compareOffsetLabel'),
    'Start line-up: ' + fmtOffset(state.offsetNew));
}
function paintStatus(){
  var el = $('compareStatus');
  if(el){
    if(!state.urls.old && !state.urls.new) el.textContent = 'Pick your old clip, then your new clip.';
    else if(!state.urls.old) el.textContent = 'Now pick your old clip.';
    else if(!state.urls.new) el.textContent = 'Now pick your new clip.';
    else el.textContent = state.mode === 'overlay'
      ? 'New form is on top of Old form, both at normal speed. Slide the ghost slider to see through it.'
      : 'Both clips play at normal speed, lined up at the start. One Play button controls both.';
  }
  var play = $('comparePlayBtn');
  if(play){
    play.textContent = state.playing ? '❚❚ Pause both' : '▶ Play both';
    play.disabled = !bothPicked();
  }
  var loopBtn = $('compareLoopBtn');
  if(loopBtn) loopBtn.setAttribute('aria-pressed', state.loop ? 'true' : 'false');
  var fsBtn = $('compareFullscreenBtn');
  if(fsBtn) fsBtn.textContent = state.fullscreen ? '⛶ Exit full screen' : '⛶ Full screen';
}
function applyRates(){
  var rate = rateFor(state.speed);
  ['old', 'new'].forEach(function(which){
    var v = video(which);
    if(v) v.playbackRate = rate; /* equal for both — never stretched */
  });
}
function playActiveClips(){
  ['old', 'new'].forEach(function(which){
    var v = video(which);
    if(!v) return;
    if(clipActive(which)){
      var p = v.play();
      if(p && p.catch) p.catch(function(){});
    } else if(!v.paused){
      v.pause(); /* holds first/last frame */
    }
  });
}
function stopClock(){
  if(rafId !== null && window.cancelAnimationFrame) cancelAnimationFrame(rafId);
  rafId = null;
  clockAnchor = null;
}
function tick(){
  rafId = null;
  if(!state.playing || !clockAnchor) return;
  var elapsed = (Date.now() - clockAnchor.wall) / 1000;
  state.time = clockAnchor.time + elapsed * rateFor(state.speed);
  var end = timelineEnd();
  if(end > timelineStart() && state.time >= end){
    if(state.loop){
      state.time = timelineStart();
      clockAnchor = { wall: Date.now(), time: state.time };
      applyTime();
      playActiveClips();
    } else {
      state.time = end;
      applyTime();
      setPlaying(false);
      return;
    }
  } else {
    /* Keep each clip on the shared real-time clock; correct drift
     * only, never change a clip's speed to catch up. */
    ['old', 'new'].forEach(function(which){
      var v = video(which);
      if(!v || !isFinite(v.duration) || v.duration <= 0) return;
      var target = clipTimeAt(state.time, v.duration, offsetOf(which));
      if(Math.abs(v.currentTime - target) > 0.15) v.currentTime = target;
      if(clipActive(which) && v.paused) playActiveClips();
      if(!clipActive(which) && !v.paused) v.pause();
    });
    paintTimes();
  }
  if(window.requestAnimationFrame) rafId = requestAnimationFrame(tick);
  else rafId = setTimeout(tick, 50);
}
function setPlaying(on){
  if(on && bothPicked() && state.time >= timelineEnd() && timelineEnd() > timelineStart()){
    state.time = timelineStart(); /* finished: Play both starts over */
    applyTime();
  }
  state.playing = !!on && bothPicked();
  applyRates();
  if(state.playing){
    applyTime();
    playActiveClips();
    clockAnchor = { wall: Date.now(), time: state.time };
    if(rafId === null){
      if(window.requestAnimationFrame) rafId = requestAnimationFrame(tick);
      else rafId = setTimeout(tick, 50);
    }
  } else {
    stopClock();
    ['old', 'new'].forEach(function(which){
      var v = video(which);
      if(v) v.pause();
    });
  }
  paintStatus();
}
function setSpeed(rate){
  state.speed = rateFor(rate);
  applyRates();
  if(state.playing) clockAnchor = { wall: Date.now(), time: state.time };
  [0.25, 0.5, 1].forEach(function(r){
    var b = $('compareSpeed' + String(r).replace('.', ''));
    if(b) b.setAttribute('aria-pressed', r === state.speed ? 'true' : 'false');
  });
}
function setOffset(delta){
  state.offsetNew = clamp(
    Math.round((state.offsetNew + Number(delta || 0)) * 10) / 10,
    -OFFSET_MAX, OFFSET_MAX);
  state.time = clamp(state.time, timelineStart(), timelineEnd());
  if(state.playing) clockAnchor = { wall: Date.now(), time: state.time };
  applyTime();
  if(state.playing) playActiveClips();
  return state.offsetNew;
}
function setMode(mode){
  state.mode = mode === 'overlay' ? 'overlay' : 'side';
  var stage = $('compareStage');
  if(stage) stage.setAttribute('data-mode', state.mode);
  var sideBtn = $('compareModeSide'), overBtn = $('compareModeOverlay');
  if(sideBtn) sideBtn.setAttribute('aria-pressed', state.mode === 'side' ? 'true' : 'false');
  if(overBtn) overBtn.setAttribute('aria-pressed', state.mode === 'overlay' ? 'true' : 'false');
  var ghostRow = $('compareGhostRow');
  if(ghostRow) ghostRow.hidden = state.mode !== 'overlay';
  applyOpacity();
  paintStatus();
  return state.mode;
}
function applyOpacity(){
  var top = video('new');
  var op = state.mode === 'overlay' ? String(state.opacity) : '1';
  if(top && top.style.opacity !== op) top.style.opacity = op;
  setTextIfChanged($('compareGhostLabel'), 'New form on top — see-through ' +
    Math.round((1 - state.opacity) * 100) + '%');
}

/* ---- fullscreen: stage + controls together ---- */
function fsWrap(){ return $('compareFsWrap'); }
function setFullscreenUI(on){
  state.fullscreen = !!on;
  var wrap = fsWrap();
  if(wrap) wrap.setAttribute('data-fullscreen', state.fullscreen ? 'true' : 'false');
  paintStatus();
}
function toggleFullscreen(){
  var wrap = fsWrap();
  if(!wrap) return false;
  var doc = document;
  var fsEl = doc.fullscreenElement || doc.webkitFullscreenElement || null;
  if(state.fullscreen || fsEl){
    if(doc.exitFullscreen) doc.exitFullscreen();
    else if(doc.webkitExitFullscreen) doc.webkitExitFullscreen();
    wrap.classList.remove('compare-fs-fallback');
    setFullscreenUI(false);
    return false;
  }
  var req = wrap.requestFullscreen || wrap.webkitRequestFullscreen;
  if(req){
    var p;
    try { p = req.call(wrap); } catch(e){ p = null; }
    if(p && p.catch){
      p.then(function(){ setFullscreenUI(true); }).catch(function(){
        wrap.classList.add('compare-fs-fallback');
        setFullscreenUI(true);
      });
    } else {
      setFullscreenUI(true);
    }
  } else {
    /* No element fullscreen (older iPhone Safari): fixed
     * full-screen fallback, controls stay visible, Exit works. */
    wrap.classList.add('compare-fs-fallback');
    setFullscreenUI(true);
  }
  return true;
}

function pickClip(which, file){
  if(!file) return;
  if(state.urls[which] && window.URL && URL.revokeObjectURL){
    URL.revokeObjectURL(state.urls[which]);
  }
  state.urls[which] = URL.createObjectURL(file);
  state.names[which] = file.name || '';
  var v = video(which);
  if(v){
    v.src = state.urls[which];
    v.muted = true;
    v.playsInline = true;
    v.load();
  }
  var nameEl = $(which === 'old' ? 'compareOldName' : 'compareNewName');
  if(nameEl) nameEl.textContent = state.names[which] || 'Clip picked';
  state.time = timelineStart();
  setPlaying(false);
  applyTime();
  paintStatus();
}
function swapClips(){
  var url = state.urls.old, name = state.names.old;
  state.urls.old = state.urls.new; state.names.old = state.names.new;
  state.urls.new = url; state.names.new = name;
  state.offsetNew = -state.offsetNew; /* keep the same moments lined up */
  ['old', 'new'].forEach(function(which){
    var v = video(which);
    if(v){
      if(state.urls[which]) v.src = state.urls[which];
      else v.removeAttribute('src');
      v.muted = true;
      v.playsInline = true;
      v.load();
    }
    var nameEl = $(which === 'old' ? 'compareOldName' : 'compareNewName');
    if(nameEl) nameEl.textContent = state.names[which] || 'No clip yet';
  });
  state.time = clamp(state.time, timelineStart(), timelineEnd());
  applyTime();
  applyOpacity();
  paintStatus();
}

function init(){
  var toggle = $('compareToggleBtn'), panel = $('comparePanel');
  if(!toggle || !panel) return;
  toggle.addEventListener('click', function(){
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-pressed', panel.hidden ? 'false' : 'true');
    if(panel.hidden){ setPlaying(false); if(state.fullscreen) toggleFullscreen(); }
    else if(panel.scrollIntoView) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  [['old', 'compareOldBtn', 'compareOldInput'],
   ['new', 'compareNewBtn', 'compareNewInput']].forEach(function(row){
    var btn = $(row[1]), input = $(row[2]);
    if(btn && input) btn.addEventListener('click', function(){ input.click(); });
    if(input) input.addEventListener('change', function(){
      if(input.files && input.files[0]) pickClip(row[0], input.files[0]);
      input.value = '';
    });
  });

  var swap = $('compareSwapBtn');
  if(swap) swap.addEventListener('click', swapClips);
  var sideBtn = $('compareModeSide'), overBtn = $('compareModeOverlay');
  if(sideBtn) sideBtn.addEventListener('click', function(){ setMode('side'); });
  if(overBtn) overBtn.addEventListener('click', function(){ setMode('overlay'); });

  var fsBtn = $('compareFullscreenBtn');
  if(fsBtn) fsBtn.addEventListener('click', toggleFullscreen);
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(function(ev){
    document.addEventListener(ev, function(){
      var on = !!(document.fullscreenElement || document.webkitFullscreenElement);
      var wrap = fsWrap();
      if(!on && wrap) wrap.classList.remove('compare-fs-fallback');
      setFullscreenUI(on);
    });
  });
  document.addEventListener('keydown', function(e){
    if(e && e.key === 'Escape' && state.fullscreen){
      var wrap = fsWrap();
      if(wrap && wrap.classList.contains('compare-fs-fallback')) toggleFullscreen();
    }
  });

  var play = $('comparePlayBtn');
  if(play) play.addEventListener('click', function(){ setPlaying(!state.playing); });
  var loopBtn = $('compareLoopBtn');
  if(loopBtn) loopBtn.addEventListener('click', function(){
    state.loop = !state.loop;
    paintStatus();
  });

  var scrub = $('compareScrub');
  if(scrub){
    /* Coalesce seeks to one per animation frame: 'input' can fire
     * far faster than two videos can seek, and every extra seek
     * stalled both decoders. The playhead state updates instantly;
     * only the seek is coalesced, so sync math is unchanged. */
    var scrubRaf = null;
    scrub.addEventListener('input', function(){
      var d = durations();
      state.time = timeAtScrub(Number(scrub.value) / 1000, d[0], d[1], state.offsetNew);
      if(state.playing) clockAnchor = { wall: Date.now(), time: state.time };
      paintTimes();
      if(scrubRaf !== null) return;
      var apply = function(){
        scrubRaf = null;
        if(state.playing) clockAnchor = { wall: Date.now(), time: state.time };
        applyTime();
        if(state.playing) playActiveClips();
      };
      if(window.requestAnimationFrame) scrubRaf = requestAnimationFrame(apply);
      else apply();
    });
  }
  /* Hidden tab: rAF stops but the videos + wall clock do not, so on
   * return the shared time jumped (often straight to the end).
   * Pause both at the same shared time instead. */
  document.addEventListener('visibilitychange', function(){
    if(document.hidden && state.playing) setPlaying(false);
  });
  var back = $('compareStepBack'), fwd = $('compareStepFwd');
  function step(dir){
    setPlaying(false);
    var d = durations();
    state.time = stepTime(state.time, d[0], d[1], state.offsetNew, dir);
    applyTime();
  }
  if(back) back.addEventListener('click', function(){ step(-1); });
  if(fwd) fwd.addEventListener('click', function(){ step(1); });

  var offBack = $('compareOffsetBack'), offFwd = $('compareOffsetFwd');
  if(offBack) offBack.addEventListener('click', function(){ setOffset(-0.1); });
  if(offFwd) offFwd.addEventListener('click', function(){ setOffset(0.1); });

  [0.25, 0.5, 1].forEach(function(rate){
    var btn = $('compareSpeed' + String(rate).replace('.', ''));
    if(btn) btn.addEventListener('click', function(){ setSpeed(rate); });
  });

  var ghost = $('compareGhost');
  if(ghost){
    ghost.addEventListener('input', function(){
      state.opacity = opacityFromSlider(ghost.value);
      applyOpacity();
    });
  }

  ['old', 'new'].forEach(function(which){
    var v = video(which);
    if(!v) return;
    v.addEventListener('loadedmetadata', function(){ applyRates(); applyTime(); });
    /* A clip ending is not the end of Compare unless it is the
     * longer clip — the shared clock decides. It just holds its
     * last frame. */
    v.addEventListener('ended', function(){
      if(state.playing && !clipActive(which)) v.pause();
    });
  });

  setMode('side');
  paintTimes();
  paintStatus();
}

if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

window.TrackCompare = {
  clamp01: clamp01,
  clipTimeAt: clipTimeAt,
  timelineLength: timelineLength,
  timeAtScrub: timeAtScrub,
  scrubAtTime: scrubAtTime,
  stepTime: stepTime,
  rateFor: rateFor,
  opacityFromSlider: opacityFromSlider,
  fmtTime: fmtTime,
  fmtOffset: fmtOffset,
  setMode: setMode,
  getMode: function(){ return state.mode; },
  setOffset: setOffset,
  toggleFullscreen: toggleFullscreen,
  getState: function(){ return state; }
};
})();
