const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.join(__dirname,'../dist');
const param=()=>({value:0,setTargetAtTime(v){assert(Number.isFinite(v),'finite audio parameter');this.value=v}});
let sources=0;
class Audio{
 constructor(){this.state='running';this.currentTime=0;this.destination={}}
 createGain(){return {gain:param(),connect(){},disconnect(){}}}
 createBufferSource(){sources++;return {playbackRate:param(),connect(){},disconnect(){},start(){},loop:false}}
 createStereoPanner(){return {pan:param(),connect(){},disconnect(){}}}
 createBiquadFilter(){return {frequency:param(),Q:param(),connect(){},disconnect(){}}}
 createDelay(){return {delayTime:param(),connect(){},disconnect(){}}}
 async decodeAudioData(){return {duration:5}}
}
const doc={hidden:false,getElementById(){return {getContext(){return {}}}}};
const env=vm.createContext({assert,console,window:{AudioContext:Audio},document:doc,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},tip(){},fetch:async file=>{assert(fs.existsSync(path.join(dir,file)),file);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(4)}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(dir,f+'.js'),'utf8'));
for(const file of ['npc-engine','npc-diesel','police-siren','engine-load','gear-shift']){
 const b=fs.readFileSync(path.join(dir,'assets',file+'.flac'));assert.equal(b.toString('ascii',0,4),'fLaC');assert(b.length>(file==='gear-shift'?4000:32000));
}
(async()=>{
 await Promise.all([run('enableEngine()'),run('enableEngine()')]);
 assert.equal(sources,22,'10 ambience and player loops plus 12 bounded NPC loops');
 run(`
 assert.equal(npcPools.engine.length,5);assert.equal(npcPools.truck.length,2);assert.equal(npcPools.siren.length,3);
 player=spawn({x:0,z:450,a:0});stage='drive';soundCtx.currentTime=1;
 const car=(dx,dz,opts={})=>Object.assign(spawn({x:player.x+dx,z:player.z+dz,a:0},1,standard(1)),{speed:18,vx:0,vz:-18,traffic:true,...opts});
 const civilian=car(8,-10),cop=car(-22,17,{police:true,patrol:false,traffic:false}),patrol=car(15,13,{police:true,patrol:true}),truck=car(-15,-12,{truck:true}),wreck=car(1,4,{police:true,patrol:false,wreck:true}),braking=car(7,-5,{speed:22,braking:true,goal:2});
 opponents=[civilian,cop,patrol,truck,wreck,braking];audioMix({});
 assert(npcPools.engine.some(v=>v.car===civilian&&v.level>0));assert(npcPools.truck.some(v=>v.car===truck&&v.level>0));
 assert(npcPools.siren.some(v=>v.car===cop&&v.level>0));assert(!npcPools.siren.some(v=>v.car===patrol||v.car===wreck));assert(npcPools.skid.some(v=>v.car===braking&&v.level>0));
 const right=npcSpatial(civilian,player,0,'engine'),left=npcSpatial(cop,player,0,'siren');assert(right.pan>0&&left.pan<0);
 const approaching=car(0,-40,{vz:30,vx:0}),departing=car(0,-40,{vz:-30,vx:0});assert(npcSpatial(approaching,player,0,'engine').rate>npcSpatial(departing,player,0,'engine').rate);
 const near=car(0,-3),far=car(0,-80);assert(npcSpatial(near,player,0,'engine').gain>npcSpatial(far,player,0,'engine').gain*3);
 const v=npcPools.siren.find(v=>v.car===cop),prior=v.level;
 addSolid((cop.x+player.x)/2,(cop.z+player.z)/2,4,4);soundCtx.currentTime+=.3;audioMix({});assert(v.occluded);assert(v.level<prior);assert(v.filter.frequency.value<=1800);
 cop.wreck=true;soundCtx.currentTime+=.3;audioMix({});assert(npcPools.siren.every(v=>v.level===0));
 cop.wreck=false;profile.npcVolume=0;soundCtx.currentTime+=.5;audioMix({});assert(npcPools.engine.every(v=>v.level===0));assert(npcPools.truck.every(v=>v.level===0));assert(npcPools.siren.some(v=>v.level>0));
 profile.npcVolume=2;profile.sirenVolume=0;soundCtx.currentTime+=.5;audioMix({});assert(npcPools.siren.every(v=>v.level===0));assert(npcPools.engine.some(v=>v.level>0));
 profile.sirenVolume=2;stage='paused';soundCtx.currentTime+=1;audioMix({});assert(Object.values(npcPools).flat().every(v=>v.level===0));
 stage='drive';document.hidden=true;audioMix({});assert(Object.values(npcPools).flat().every(v=>v.level===0));document.hidden=false;profile.sound=false;audioMix({});assert(Object.values(npcPools).flat().every(v=>v.level===0));
 profile.sound=true;profile.turbo120=true;soundCtx.currentTime+=1;opponents=Array.from({length:30},(_,i)=>car(6+i%7,-8-i));audioMix({});assert(npcPools.engine.filter(v=>v.level>0).length<=3);
 console.log('PASS spatial audio: traffic, truck, siren, braking, stereo position, Doppler, distance, wall occlusion, mute, pause, destruction, adaptive source count');
 `);
 assert.equal(sources,22,'no per-frame allocation');
 console.log('PASS shared voice pool and duplicate-load protection');
 run(`player.speed=22;player.throttle=.85;player.gear=1;audioMix({});player.gear=2;soundCtx.currentTime+=.08;audioMix({});assert(audioShiftUntil>soundCtx.currentTime);assert(oneShots.has('gear-shift'));assert(loops[8]);`);
 assert.equal(sources,23,'one explicit shift cue, plus bounded loops');
 console.log('PASS loaded engine layer and shift cue/torque cut');
 run(`player.boosting=true;player.boostVisual=1;soundCtx.currentTime+=.08;audioMix({});assert(loops[9].gain.gain.value>0);audioMix({});assert(oneShots.has('nitro-ignite'));player.boosting=false;player.boostVisual=0;audioMix({});assert(loops[9].gain.gain.value===0&&oneShots.has('nitro-release'));`);
 assert.equal(sources,25,'boost starts and ends with one cue each; sustained loop is reused');
})().catch(e=>{console.error(e);process.exitCode=1});
