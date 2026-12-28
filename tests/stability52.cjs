const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
  const g=Object.create(Graphics.prototype);let alloc=0,uploads=0,creates=0,deletes=0,elementUploads=[];
  g.gl={ARRAY_BUFFER:1,ELEMENT_ARRAY_BUFFER:2,DYNAMIC_DRAW:3,UNSIGNED_SHORT:5123,createBuffer(){creates++;return {}},bindBuffer(){},bufferData(t,size){assert(Number.isInteger(size)&&size>0);alloc++},bufferSubData(t,o,a){assert.equal(o,0);assert(a.every(Number.isFinite));uploads++;if(t===2)elementUploads.push(a.length)},deleteBuffer(){deletes++}};
  const m=effectMesh('test'),q=()=>m.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],'ffffff',41);
  q();let dyn=g.updateDynamic(m,null);const data=m.data.array,indices=m.indices.array;
  assert.equal(alloc,2);assert.equal(creates,2);
  for(let i=0;i<240;i++){assert(effectMesh('test')===m);q();dyn=g.updateDynamic(m,dyn);assert(m.data.array===data&&m.indices.array===indices)}
  assert.equal(alloc,2);assert.equal(creates,2);assert.equal(uploads,482);
  m.reset();g.updateDynamic(m,dyn);assert.equal(dyn.n,0);assert.equal(uploads,482);
  for(let i=0;i<300;i++)q();
  dyn=g.updateDynamic(m,dyn);assert.equal(dyn.n,1800);assert.equal(alloc,4);assert.equal(creates,2);
  m.reset();q();g.updateDynamic(m,dyn);assert.equal(alloc,4);assert.equal(elementUploads.at(-1),6);
  g.remove(dyn);assert.equal(deletes,2);
  console.log('PASS 240 burst frames retain CPU arrays, GPU buffers; growth only at high-water mark; empty/shrink/delete correct');
  layoutWorld();profile.traffic=false;newEvent(0);stage='drive';
  const patrols=opponents.filter(o=>o.patrol&&policeReady(o));
  assert(patrols.length>=5&&patrols.length<=PATROL_CAP,patrols.length);
  assert(patrols.every(o=>o.maxIntegrity===policeClasses[o.copClass].hp&&o.spec.drive==='AWD'&&o.speed>0));
  assert(new Set(patrols.map(o=>o.route)).size>=4);
  player=spawn(bayHighway.at(220));opponents=patrols.filter(o=>dist2(o,player)>320);
  const before=opponents.slice();maintainPatrols(true);assert(opponents.length<=PATROL_CAP);
  const added=opponents.filter(o=>!before.includes(o));assert(added.length===1);
  opponents=opponents.filter(o=>o!==added[0]);assert(policeSpawnHidden(added[0],player,undefined,true));opponents.push(added[0]);
  assert(dist2(added[0],player)<315);
  const cop=makeCop(bayHighway.at(200),0);assert(cop.spec.grip>spec(1,standard(1)).grip);
  elapsedSim+=1;damagePolice(cop,17,true,{impact:17,nx:cos(cop.a),nz:sin(cop.a)});assert(!cop.wreck&&cop.integrity<cop.maxIntegrity);
  const remote=patrols.find(o=>dist2(o,player)>380);
  if(remote){opponents=[remote];simulationTick=1;const x=remote.x,z=remote.z;trafficMove(STEP);assert.equal(remote.x,x);assert.equal(remote.z,z);simulationTick=4;trafficMove(STEP);assert(dist2({x,z},remote)>0)}
  console.log('PASS distributed '+patrols.length+' patrols, local hidden replenishment, AWD pursuit setup and stronger side-impact stability');
  const place=airportRunway.at(90);player=spawn(place);opponents=[];race.wanted=4;markSeen(race,player);
  updateHelicopter(STEP);helicopter.x=player.x+25;helicopter.z=player.z+15;helicopter.y=player.y+48;helicopter.aim={x:player.x,z:player.z};
  let visible=0,tracked=0,err=0,maxJump=0;
  for(let i=0;i<1200;i++){
    const p=airportRunway.at(90+i*48/120);const yaw=p.a;Object.assign(player,p,{y:driveHeight(p.x,p.z),vx:sin(yaw)*48,vz:-cos(yaw)*48,speed:48});
    race.t+=STEP;const old={...helicopter.aim};
    if(updateHelicopter(STEP)){markSeen(race,player);visible++;if(i>240){tracked++;err+=dist2(helicopter.aim,player)}}
    maxJump=max(maxJump,dist2(old,helicopter.aim));
  }
  assert(visible>900,visible);assert(tracked>650&&err/tracked<8.5,err/tracked);
  assert(maxJump<=HELI_TRACK_RATE*STEP+.001);
  const known={...race.lastSeen};player=spawn(shelters[0]);race.t+=STEP;assert(!updateHelicopter(STEP)&&helicopter.covered);
  assert.equal(race.lastSeen.x,known.x);assert.equal(race.lastSeen.z,known.z);
  assert(dist2(helicopter.aimTarget,known)<30);assert(dist2(helicopter.aimTarget,player)>15);
  console.log('PASS helicopter follows a moving 173 km/h target for 10 seconds, mean visible gimbal error '+(err/tracked).toFixed(2)+' m; cover and last sighting preserved');
}`);

(async()=>{
 let wanted=[];
 env.fetch=async url=>{wanted.push(url);return {ok:true,arrayBuffer:async()=>new ArrayBuffer(url.endsWith('.flac')?2:4)}};
 run(`
   function testBuffer(n,rate){
     const samples=Float32Array.from({length:n},(_,i)=>Math.sin(i*.31));
     return {length:n,sampleRate:rate,numberOfChannels:1,getChannelData(){return samples}}
   }
   soundCtx={decodeAudioData:async b=>{if(b.byteLength===2)throw Error('unsupported FLAC');return testBuffer(1000,1000)},createBuffer:(channels,n,rate)=>testBuffer(n,rate)};
 `);
 const [a,b]=await Promise.all([run("decodeSound('fallback',true)"),run("decodeSound('fallback',true)")]);
 assert.equal(a,b);assert.equal(a.length,975);assert.deepEqual(wanted,['assets/fallback.flac','assets/fallback.mp3']);
 assert(Math.abs(a.getChannelData(0).at(-1)-Math.sin(24*.31))<1e-6);
 console.log('PASS compressed legacy decoder fallback, shared decode and smoothed loop boundary');
})().catch(e=>{console.error(e);process.exitCode=1});
