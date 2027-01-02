// needs: npm i --no-save fake-indexeddb
require('fake-indexeddb/auto');
const assert=require('assert'),fs=require('fs'),window={};
new Function('window','localStorage',fs.readFileSync(__dirname+'/../js/camera-kit.js','utf8'))(window,{getItem:()=>null});
(async()=>{const L=window.TrackLibrary;await L.saveClip(new Blob(['x']),'Solo');await L.saveClip(new Blob([]),'empty');
const a=await L.list();assert.strictEqual(a.length,1);assert.strictEqual(a[0].title,'Solo');console.log('library 2/2 PASS');process.exit(0);})();
