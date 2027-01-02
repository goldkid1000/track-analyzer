// needs: npm i --no-save fake-indexeddb
require('fake-indexeddb/auto');
const assert=require('assert'),fs=require('fs'),window={};
new Function('window','localStorage',fs.readFileSync(__dirname+'/../js/camera-kit.js','utf8'))(window,{getItem:()=>null});
(async()=>{const L=window.TrackLibrary;await L.saveClip(new Blob(['x']),'Solo');await L.saveClip(new Blob([]),'empty');
const a=await L.list();assert.strictEqual(a.length,1);assert.strictEqual(a[0].title,'Solo');await new Promise(ok=>{const o=indexedDB.open('track-analyzer',1);o.onsuccess=()=>{const t=o.result.transaction('blockstarts','readwrite');t.objectStore('blockstarts').put({id:'b',date:'2027-01-01',label:'start 1'});t.oncomplete=()=>{o.result.close();ok();};};});
const b=await L.list();assert.strictEqual(b.length,2);assert(b[1].readOnly);console.log('library 4/4 PASS');process.exit(0);})();
