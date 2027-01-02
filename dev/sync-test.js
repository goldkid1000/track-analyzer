const assert=require('assert'),s=require('fs').readFileSync(__dirname+'/../js/ai-analyzer.js','utf8');
const a=s.indexOf('function poseAt'),poseAt=eval('('+s.slice(a,s.indexOf('/* AI Photo from the scan',a))+')');
const f=[{t:1,lm:[{x:0,y:0}]},{t:1.1,lm:[{x:1,y:1}]},{t:2,lm:[{x:1,y:1}]}];
assert(Math.abs(poseAt(f,1.05)[0].x-0.5)<1e-9);assert.strictEqual(poseAt(f,1.5),null);assert.strictEqual(poseAt(f,2.02),f[2].lm);assert.strictEqual(poseAt([],1),null);
console.log('sync 4/4 PASS');
