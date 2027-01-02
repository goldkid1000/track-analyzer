const assert=require('assert'),s=require('fs').readFileSync(__dirname+'/../js/ai-analyzer.js','utf8');
const a=s.indexOf('function poseAt'),poseAt=eval('('+s.slice(a,s.indexOf('/* AI Photo from the scan',a))+')');
const f=[{t:1,lm:[{x:0,y:0}]},{t:1.1,lm:[{x:1,y:1}]},{t:2,lm:[{x:1,y:1}]}];
assert(Math.abs(poseAt(f,1.05)[0].x-0.5)<1e-9);assert.strictEqual(poseAt(f,1.5),null);assert.strictEqual(poseAt(f,2.02),f[2].lm);assert.strictEqual(poseAt([],1),null);
const c=s.indexOf('function zoomFor'),zoomFor=eval('('+s.slice(c,s.indexOf('function scanZoom',c))+')');
const lm=Array.from({length:12},(_,i)=>({x:i%2?0.2:0.4,y:i<6?0.4:0.5,visibility:1}));
const z=zoomFor(lm);assert.strictEqual(z.s,2);assert(z.x>0&&z.x<=50);assert.strictEqual(zoomFor(lm.map(p=>({x:p.x*3,y:p.y,visibility:1}))),null);assert.strictEqual(zoomFor([]),null);
console.log('sync+zoom 8/8 PASS');
