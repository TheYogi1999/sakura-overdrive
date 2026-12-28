// Node worker_threads emulate the browser worker transport, including
// transferable typed arrays; the production scripts are not rewritten.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),{Worker}=require('node:worker_threads'),{createHash}=require('node:crypto');
const dist=path.resolve(__dirname,'../dist');
const worker=new Worker(`
const {parentPort,workerData}=require('node:worker_threads'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const ctx=vm.createContext({console,performance,onmessage:null,postMessage:(m,transfer)=>parentPort.postMessage(m,transfer)});
ctx.importScripts=(...files)=>{for(const f of files)vm.runInContext(fs.readFileSync(path.join(workerData,f.split('?')[0]),'utf8'),ctx)};
vm.runInContext(fs.readFileSync(path.join(workerData,'terrain-worker.js'),'utf8'),ctx);
parentPort.on('message',data=>ctx.onmessage({data}));
`,{eval:true,workerData:dist});
const env=vm.createContext({console,performance,assert});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','graphics','landscape'])run(fs.readFileSync(path.join(dist,f+'.js'),'utf8'));
const wait=()=>new Promise((res,rej)=>{worker.once('message',res);worker.once('error',rej)});
const sha=v=>createHash('sha256').update(Buffer.from(v.buffer,v.byteOffset,v.byteLength)).digest('hex');
const summarize=m=>!m?null:m.parts?m.parts.map(summarize):[sha(m.data),sha(m.indices),m.indices.length];
(async()=>{
 const ready=await wait();assert(ready.ready);
 run('layoutWorld();var testTile=tileFor(-165,-52);var testKey=testTile.key;gpu={upload(m){return m.indices.length?{data:new Float32Array(m.data),indices:new Uint16Array(m.indices)}:null},remove(){}}');
 const key=run('testKey'),broken=run('testTile.breakables.length?[0]:[]');
 let pending=wait();worker.postMessage({id:1,key,kind:'tile',broken});const base=await pending;assert.equal(base.error,undefined);assert.equal(base.id,1);
 run('if(testTile.breakables.length)testTile.breakables[0].broken=true;buildTile(testTile)');
 const expected=run('[testTile.ground,testTile.geom,testTile.lighting,testTile.breakableMesh,testTile.breakableLighting]');
 assert.deepEqual(base.meshes.map(summarize),Array.from(expected,summarize));
 assert.deepEqual(base.breakLights.map(l=>l.owner),Array.from(run('testTile.breakLights.map(l=>testTile.props.indexOf(l.owner))')));
 pending=wait();worker.postMessage({id:2,key,kind:'flora',broken:[]});const flora=await pending;assert.equal(flora.error,undefined);
 run('buildFlora(testTile)');
 const near=run('[testTile.shrubs,...testTile.grassChunks.flatMap(c=>[c.flora,c.meadow])]');
 assert.deepEqual(flora.meshes.map(summarize),Array.from(near,summarize));
 console.log('PASS real background worker: byte-identical vertices and indices for base and vegetation, correct damaged prop light owners');
 // Main-thread acceptance: stage <=2 uploads, keep partial geometry hidden.
 env.packet=base;
 run(`testTile.built=false;testTile.nearBuilt=false;testTile.breakables.forEach(p=>p.broken=false);
 let meshCount=0,removed=0;gpu={upload(m){meshCount++;return {n:m.indices.length,bytes:m.data.byteLength+m.indices.byteLength}},remove(){removed++}};
 desiredTiles=new Set([testKey]);landscapeJob={id:1,key:testKey,kind:'tile',packet,uploaded:[],next:0,part:0,partial:[],broken:${JSON.stringify(broken)}};
 `);
 let prev=0,frames=0;
 while(run('!!landscapeJob')&&frames++<20){
   run('advanceLandscapeUpload()');const count=run('meshCount');assert(count-prev<=2);prev=count;
   if(run('!!landscapeJob'))assert(!run('testTile.built'));
 }
 assert(run('testTile.built'));assert.equal(run('testTile.breakDirty'),broken.length>0);
 env.packet=flora;
 run(`desiredFlora=new Set([testKey]);landscapeJob={id:2,key:testKey,kind:'flora',packet,uploaded:[],next:0,part:0,partial:[],broken:[]};
 advanceLandscapeUpload();var acceptedBeforeCancel=meshCount;desiredFlora.clear();advanceLandscapeUpload()`);
 assert(!run('!!landscapeJob'));assert(!run('testTile.nearBuilt'));assert(run('removed>0'));assert.equal(run('meshCount'),run('acceptedBeforeCancel'));
 assert.equal(run('terrainStreamStats.completed'),1);assert.equal(run('terrainStreamStats.discarded'),1);
 console.log('PASS bounded per-frame upload, no partially visible geometry, damage-state reconciliation, stale result disposal');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>worker.terminate());
