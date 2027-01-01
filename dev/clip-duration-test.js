const assert=require('assert'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync(__dirname+'/../js/camera-kit.js','utf8');
const code=src.slice(src.indexOf('window.TrackCam.clipDuration'));
const window={TrackCam:{}};
vm.runInNewContext(code,{window,isFinite,Math,Promise,setTimeout:(f)=>setTimeout(f,20),clearTimeout});
function video(start,real){const l={};let t=0;return{duration:start,seekable:{length:0},
  addEventListener:(e,f)=>l[e]=f,removeEventListener:e=>delete l[e],
  get currentTime(){return t},set currentTime(x){t=x;if(x>1e6&&real)setTimeout(()=>{this.duration=real;l.durationchange&&l.durationchange()},1)}};}
(async()=>{const f=window.TrackCam.clipDuration;
  assert.equal(await f(video(8,0),0),8);            // normal file
  assert.equal(await f(video(Infinity,6.2),6),6.2); // phone recording
  assert.equal(await f(video(0.25,6.2),6),6.2);     // first fragment only
  assert.equal(await f(video(Infinity,0),6),6);     // never reports: recorded time
  assert.equal(await f(video(Infinity,0),0),0);     // nothing known
  console.log('clipDuration 5/5');})();
