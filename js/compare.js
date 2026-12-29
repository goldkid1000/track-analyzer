/* Track Analyzer — Compare old vs new (v4.6.0, ghost fix v4.6.1)
 *
 * Pick two clips from this device: Old form and New form.
 * Side by side: both play together, one Play/Pause, one scrub slider.
 * Overlay: the New clip sits on top of the Old clip like a ghost,
 * with a slider for how see-through the top clip is.
 *
 * Sync is by percent of each clip's length, because the two clips
 * may not be the same length. Visual compare only — this tool
 * never scores form and never invents a matching percent.
 * Clips are object URLs on this device only; nothing uploads.
 */
(function(){
'use strict';

var FRAME_STEP = 1 / 30; /* one frame step, about 30 frames a second */

/* ---- pure sync math (tested) ---- */
function clamp01(x){
  x = Number(x);
  if(!isFinite(x)) return 0;
  if(x < 0) return 0;
  if(x > 1) return 1;
  return x;
}
/* Where a clip should be, in seconds, at a shared percent. */
function timeAtPercent(percent, duration){
  duration = Number(duration);
  if(!isFinite(duration) || duration <= 0) return 0;
  return clamp01(percent) * duration;
}
/* The shared percent a clip is at right now. */
function percentAtTime(time, duration){
  duration = Number(duration);
  time = Number(time);
  if(!isFinite(duration) || duration <= 0 || !isFinite(time)) return 0;
  return clamp01(time / duration);
}
/* Move the shared percent by one frame step. The step is sized by
 * the longer clip so neither clip jumps more than one frame. */
function stepPercent(percent, durations, dir){
  var longest = 0;
  (durations || []).forEach(function(d){
    d = Number(d);
    if(isFinite(d) && d > longest) longest = d;
  });
  if(longest <= 0) return clamp01(percent);
  return clamp01(clamp01(percent) + (dir < 0 ? -1 : 1) * (FRAME_STEP / longest));
}
/* Ghost slider value = how see-through the top clip is (0-100%).
 * Slide right = more see-through = lower opacity. v4.6.1: this was
 * backwards (right made it more solid), so it felt broken. */
function opacityFromSlider(value){
  value = Number(value);
  if(!isFinite(value)) return 0.5;
  if(value < 0) value = 0;
  if(value > 100) value = 100;
  return 1 - value / 100;
}
/* Playback rate for the New clip so both clips move at the same
 * percent per second even when their lengths differ. */
function followerRate(speed, leaderDuration, followerDuration){
  speed = Number(speed); leaderDuration = Number(leaderDuration);
  followerDuration = Number(followerDuration);
  if(!isFinite(speed) || speed <= 0) speed = 1;
  if(!isFinite(leaderDuration) || leaderDuration <= 0 ||
     !isFinite(followerDuration) || followerDuration <= 0) return speed;
  return speed * (followerDuration / leaderDuration);
}
function fmtTime(sec){
  sec = Number(sec);
  if(!isFinite(sec) || sec < 0) sec = 0;
  var m = Math.floor(sec / 60);
  var s = sec - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

var state = {
  mode: 'side',        /* 'side' | 'overlay' */
  percent: 0,          /* shared position, 0..1 */
  playing: false,
  speed: 1,
  opacity: 0.5,
  urls: { old: null, new: null },
  names: { old: '', new: '' }
};

function $(id){ return document.getElementById(id); }
function video(which){ return $(which === 'old' ? 'compareOldVideo' : 'compareNewVideo'); }
function durations(){
  return [video('old'), video('new')].map(function(v){
    return v && isFinite(v.duration) ? v.duration : 0;
  });
}
function bothPicked(){ return !!(state.urls.old && state.urls.new); }

function applyPercent(){
  ['old', 'new'].forEach(function(which){
    var v = video(which);
    if(v && isFinite(v.duration) && v.duration > 0){
      var target = timeAtPercent(state.percent, v.duration);
      if(Math.abs(v.currentTime - target) > 0.001) v.currentTime = target;
    }
  });
  paintTimes();
}
function paintTimes(){
  var d = durations();
  var oldEl = $('compareOldTime'), newEl = $('compareNewTime');
  if(oldEl) oldEl.textContent = 'Old ' + fmtTime(timeAtPercent(state.percent, d[0])) +
    ' / ' + fmtTime(d[0]);
  if(newEl) newEl.textContent = 'New ' + fmtTime(timeAtPercent(state.percent, d[1])) +
    ' / ' + fmtTime(d[1]);
  var scrub = $('compareScrub');
  if(scrub && document.activeElement !== scrub){
    scrub.value = String(Math.round(state.percent * 1000));
  }
}
function paintStatus(){
  var el = $('compareStatus');
  if(!el) return;
  if(!state.urls.old && !state.urls.new) el.textContent = 'Pick your old clip, then your new clip.';
  else if(!state.urls.old) el.textContent = 'Now pick your old clip.';
  else if(!state.urls.new) el.textContent = 'Now pick your new clip.';
  else el.textContent = state.mode === 'overlay'
    ? 'New form is on top of Old form. Slide the ghost slider to see through it.'
    : 'Both clips move together. One Play button controls both.';
  var play = $('comparePlayBtn');
  if(play){
    play.textContent = state.playing ? '❚❚ Pause both' : '▶ Play both';
    play.disabled = !bothPicked();
  }
}
function applyRates(){
  var d = durations();
  var oldV = video('old'), newV = video('new');
  if(oldV) oldV.playbackRate = state.speed;
  if(newV) newV.playbackRate = followerRate(state.speed, d[0], d[1]);
}
function setPlaying(on){
  if(on && bothPicked() && state.percent >= 1){
    state.percent = 0; /* finished: Play both starts over */
    applyPercent();
  }
  state.playing = !!on && bothPicked();
  applyRates();
  ['old', 'new'].forEach(function(which){
    var v = video(which);
    if(!v) return;
    if(state.playing){
      var p = v.play();
      if(p && p.catch) p.catch(function(){});
    } else {
      v.pause();
    }
  });
  paintStatus();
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
  if(top) top.style.opacity = state.mode === 'overlay' ? String(state.opacity) : '1';
  var label = $('compareGhostLabel');
  if(label) label.textContent = 'New form on top — see-through ' +
    Math.round((1 - state.opacity) * 100) + '%';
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
  state.percent = 0;
  setPlaying(false);
  paintTimes();
  paintStatus();
}
function swapClips(){
  var url = state.urls.old, name = state.names.old;
  state.urls.old = state.urls.new; state.names.old = state.names.new;
  state.urls.new = url; state.names.new = name;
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
  applyPercent();
  applyOpacity();
  paintStatus();
}

function init(){
  var toggle = $('compareToggleBtn'), panel = $('comparePanel');
  if(!toggle || !panel) return;
  toggle.addEventListener('click', function(){
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-pressed', panel.hidden ? 'false' : 'true');
    if(panel.hidden) setPlaying(false);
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

  var play = $('comparePlayBtn');
  if(play) play.addEventListener('click', function(){ setPlaying(!state.playing); });

  var scrub = $('compareScrub');
  if(scrub){
    scrub.addEventListener('input', function(){
      state.percent = clamp01(Number(scrub.value) / 1000);
      applyPercent();
    });
  }
  var back = $('compareStepBack'), fwd = $('compareStepFwd');
  function step(dir){
    setPlaying(false);
    state.percent = stepPercent(state.percent, durations(), dir);
    applyPercent();
  }
  if(back) back.addEventListener('click', function(){ step(-1); });
  if(fwd) fwd.addEventListener('click', function(){ step(1); });

  [0.25, 0.5, 1].forEach(function(rate){
    var btn = $('compareSpeed' + String(rate).replace('.', ''));
    if(!btn) return;
    btn.addEventListener('click', function(){
      state.speed = rate;
      applyRates();
      [0.25, 0.5, 1].forEach(function(r){
        var b = $('compareSpeed' + String(r).replace('.', ''));
        if(b) b.setAttribute('aria-pressed', r === rate ? 'true' : 'false');
      });
    });
  });

  var ghost = $('compareGhost');
  if(ghost){
    ghost.addEventListener('input', function(){
      state.opacity = opacityFromSlider(ghost.value);
      applyOpacity();
    });
  }

  /* While playing, the Old clip leads: read its percent and pull
   * the New clip to the same percent if it drifts. */
  var leader = video('old');
  if(leader){
    leader.addEventListener('timeupdate', function(){
      if(!state.playing) return;
      state.percent = percentAtTime(leader.currentTime, leader.duration);
      var other = video('new');
      if(other && isFinite(other.duration) && other.duration > 0){
        var target = timeAtPercent(state.percent, other.duration);
        if(Math.abs(other.currentTime - target) > 0.15) other.currentTime = target;
      }
      paintTimes();
    });
    leader.addEventListener('ended', function(){
      state.percent = 1;
      setPlaying(false);
      applyPercent();
    });
    leader.addEventListener('loadedmetadata', function(){ applyRates(); applyPercent(); });
  }
  var follower = video('new');
  if(follower) follower.addEventListener('loadedmetadata', function(){ applyRates(); applyPercent(); });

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
  timeAtPercent: timeAtPercent,
  percentAtTime: percentAtTime,
  stepPercent: stepPercent,
  opacityFromSlider: opacityFromSlider,
  followerRate: followerRate,
  fmtTime: fmtTime,
  setMode: setMode,
  getMode: function(){ return state.mode; },
  getState: function(){ return state; }
};
})();
