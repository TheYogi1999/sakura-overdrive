const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const storage={},recordings=[];
const ctx={state:'running',currentTime:0,sampleRate:48000,decodeAudioData:async()=>({length:35*48000,numberOfChannels:1,duration:36}),createGain(){return {gain:{value:0},connect(){},disconnect(){}}},createBufferSource(){return {connect(){},disconnect(){},start(t,offset,duration){recordings.push({offset,duration})},stop(){}}},destination:{}};
const files=[];
const env=vm.createContext({console,assert,localStorage:{getItem(k){return storage[k]||null},setItem(k,v){storage[k]=v}},releaseKeys(){},resetFx(){},showResults(){},document:{hidden:false,getElementById(){return null}},soundCtx:ctx,fetch:async url=>{files.push(url);assert(fs.existsSync(path.join(__dirname,'../dist',url.split('?')[0])));return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','radio-catalog','radio-natural','radio-pursuit','police-radio'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
(async()=>{
run(`
layoutWorld();newEvent(0);stage='drive';profile.sound=true;race.wanted=6;race.amnesty=0;opponents=[];
player=spawn(boulevard.at(145));markSeen(race,player);
assert.equal(heatCopCap(6),14);assert.equal(policeClasses.length,10);
for(const kind of [3,5,6,7]){
 const o=makeCop({...player,a:0},kind);
 const frontal={impact:85,nx:0,nz:1};assert(!policeFlipImpact(o,frontal));
 elapsedSim+=1;damagePolice(o,85,true,frontal);
 assert(!o.wreck&&o.integrity>=o.maxIntegrity*.82&&o.damage>0,'first frontal hit survives '+kind);
 elapsedSim+=1;damagePolice(o,60,true,{impact:60,nx:1,nz:0});
 assert(!o.wreck,'second lateral hit survives '+kind);
 for(let i=0;i<20&&!o.wreck;i++){elapsedSim+=1;damagePolice(o,70,true,frontal)}
 assert(o.wreck,'sustained collisions still cause destruction '+kind);
}
const off=makeCop(player,6),road=makeCop(player,0);
assert(off.offroadPolice&&off.spec.tyre===1&&off.spec.offroadPolice&&!road.spec.offroadPolice);
gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};for(const k of [6,7]){const a=buildPoliceSUV(makeCop(player,k).tune,k);assert(a.body.data.every(Number.isFinite));assert(a.rollHull.length>0)}
console.log('PASS nine classes; four reinforced vehicles survive first powerful frontal and lateral hits, but eventually wreck; finite new meshes and terrain setup');
race.roadblocks=[];race.blockClock=25;opponents=[];markSeen(race,player);
// Force only the visibility predicate for a deterministic spawn test.
// The production hidden-spawn function is restored immediately below.
const originalHidden=policeSpawnHidden;policeSpawnHidden=()=>true;
for(let i=0;i<4;i++){race.blockClock=25;roadblockTick(1)}
policeSpawnHidden=originalHidden;
assert(race.roadblocks.length>=2&&race.roadblocks.length<=3,'multiple blocks '+race.roadblocks.length);
assert(race.roadblocks.every(b=>b.members.length===2&&b.members.every(o=>o.roadblock)));
const block=race.roadblocks[0],q=block.point;
const at=f=>Object.assign(player,{x:q.x+sin(q.a)*f,z:q.z-cos(q.a)*f,y:block.y});
radioEnsureSession();policeRadio.queue=[];at(-9);roadblockCrossings(race,player);at(-5);roadblockCrossings(race,player);at(4);roadblockCrossings(race,player);
assert(!block.breached,'passing without contact is not a breached roadblock');
block.previous=null;block.approach=0;at(-9);roadblockCrossings(race,player);at(-4);roadblockCrossings(race,player);
block.members[0].blockHitAt=elapsedSim;at(4);roadblockCrossings(race,player);
assert(block.breached&&policeRadio.queue.some(m=>m.key==='breach'&&m.priority===6));
const line=policeRadio.queue.find(m=>m.key==='breach');assert(line.expansion==='breach'&&line.natural);
roadblockCrossings(race,player);assert(policeRadio.queue.filter(m=>m.key==='breach').length===1);
console.log('PASS concurrent roadblocks, once-only spoken breach on actual collision and crossing, clean pass does not trigger');
opponents=[];race.wanted=5;race.t=0;player=spawn(airportRunway.at(90));race.lastSeen=null;markSeen(race,player);helicopter=null;updateHelicopter(STEP);
let visible=0,forward=0,tracked=0;
for(let i=0;i<1200;i++){
 const p=airportRunway.at(90+i*36/120);Object.assign(player,p,{y:driveHeight(p.x,p.z),vx:sin(p.a)*36,vz:-cos(p.a)*36,speed:36});race.t+=STEP;
 const seen=updateHelicopter(STEP);if(seen){markSeen(race,player);visible++}
 if(i>240){tracked++;const l=localAt(player,helicopter.x,helicopter.z);if(l.f>40&&abs(l.s)<l.f*.85)forward++}
}
assert(visible>850,visible);assert(forward/tracked>.75,forward/tracked);
console.log('PASS aerial sight '+visible+'/1200 steps; ahead within forward sector '+Math.round(forward/tracked*100)+'%');
policeRadio.queue=[];policeRadio.heat=5;policeRadio.seen=true;policeRadio.rawSeen=true;policeRadio.air=true;policeRadio.airSeen=true;policeRadio.airRaw=true;policeRadio.lastReport=elapsedSim-12;policeRadio.lastAirReport=elapsedSim-12;
helicopter.seen=true;race.seen=true;markSeen(race,player);radioObserve();
assert(policeRadio.queue.some(q=>q.key==='air-follow'&&q.speaker==='Air One'&&q.expansion==='airFollow'));
policeRadio.queue=[];helicopter.seen=false;radioObserve();elapsedSim+=2;radioObserve();assert(policeRadio.queue.some(q=>q.key==='air-status'&&q.expansion==='airLost'));
policeRadio.queue=[];helicopter.seen=true;radioObserve();elapsedSim+=6;radioObserve();assert(policeRadio.queue.some(q=>q.key==='air-status'&&q.expansion==='airRegain'));
policeRadio.queue=[];policeRadio.lastReport=elapsedSim-10;policeRadio.lastAirReport=elapsedSim-10;Object.assign(player,{speed:65,vx:0,vz:-65});markSeen(race,player);radioObserve();assert(policeRadio.queue.some(q=>q.key==='reckless'&&q.expansion==='airReckless'));
const variants=new Set();for(let i=0;i<5;i++){let line=radioLine('reckless','Unit 18');variants.add(line.variant);radioRemember(line)}assert.equal(variants.size,5);
const audios=[radioLine('breach','Unit 12'),radioLine('offroadUnit','Dispatch'),radioLine('airFollow','Air One')];assert(audios.every(x=>x.natural&&x.expansion));
console.log('PASS air follow, loss, reacquisition and reckless action calls; five different ground remarks before repetition');
`);
for(let i=0;i<3;i++)await run(`radioPlay(audios[${i}],{sources:[],cancelled:false},()=>true,()=>{})`);
assert(files.some(x=>x.includes('natural83-ground'))&&files.some(x=>x.includes('natural83-dispatch'))&&files.some(x=>x.includes('natural83-air')));
console.log('PASS real local MP3 bank assets scheduled for all three speakers');
})().catch(e=>{console.error(e);process.exitCode=1});
