const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
assert.equal(models.length,19);assert.equal(profile.cars.length,19);
assert(roads.includes(northRoad)&&roads.includes(harborRoad)&&roads.includes(coastRoad));
assert(roads.reduce((n,r)=>n+r.length,0)>15000);
const props=[...worldTiles.values()].flatMap(t=>t.props);
for(const p of landmarks){
 if(p.type==='leaves'||p.type==='speed'||p.type==='fireflies'){assert(nearest(p.p.x,p.p.z).d<1);assert.equal(surface(p.x,p.z),nearest(p.p.x,p.p.z).r.ground);continue}
 assert.equal(surface(p.x,p.z),0,'POI paved ground');
 assert(props.some(q=>q.t==='poiGround'&&dist2(q,p)<1));
 assert(props.filter(q=>dist2(q,p)<22).length>=4,'POI has actual scenery: '+p.id);
 assert(nearest(p.p.x,p.p.z).d<1);
}
assert(props.filter(p=>p.t==='stall').length>=10,'night market actual stalls');
assert(props.filter(p=>p.t==='container').length>=8);
newEvent(0,1);assert(opponents.filter(o=>o.traffic).length>=35);
const credit=profile.credits;
player=spawn(landmarks[0].p);waypoint=landmarks[0].id;simulationTick=12;discoveryTick();
assert(profile.discovered[landmarks[0].id]);assert.equal(profile.credits,credit+landmarks[0].reward);assert.equal(waypoint,null);
discoveryTick();assert.equal(profile.credits,credit+landmarks[0].reward,'no repeat reward');
const r=pass,lead=makeTraffic(r,100,1,0),follow=makeTraffic(r,93,1,1);
lead.speed=0;lead.pace=0;follow.speed=14;player=spawn(r.at(80));opponents=[lead,follow];simulationTick=24;trafficMove(STEP);assert(follow.goal<follow.pace);
player=spawn(r.at(100));opponents=[];stage='drive';elapsedSim=1;registerPlayerImpact(22,1,0);
assert(cinematic?.kind==='crash');assert(player.damage>0);assert(glints.length>0&&crashFragments.length>0);
assert(advanceCinematic(.20)<.6);
gpu={gl:{drawingBufferWidth:1280,drawingBufferHeight:720},upload(m){return m},remove(){}};
const cam=cameraFor(player,.016,{});assert(cam.eye.every(Number.isFinite));assert(cam.eye[1]>=height(cam.eye[0],cam.eye[2])+.5);
const cop=spawn({x:player.x+3,z:player.z,a:player.a},1,standard(1));Object.assign(cop,{police:true,integrity:10,tune:standard(1)});opponents=[cop];damagePolice(cop,24,true);
assert(cop.wreck);assert.equal(cinematic.kind,'police','police cut takes priority over crash');
assert.equal(advanceCinematic(2),1);assert.equal(cinematic,null);
resetCinematic();profile.cinematic=false;elapsedSim+=1;registerPlayerImpact(25,1,0);assert.equal(cinematic,null);
for(let i=0;i<120;i++)stepFx(STEP);assert(crashFragments.every(q=>q.p.every(Number.isFinite)));
for(let id of [5,6]){
 const tune={...standard(id),kit:1,wing:2,rim:1,hood:2,splitter:2,exhaust:2};
 const hi=buildCar(id,tune),lo=trafficCar(id,tune);
 assert(hi.body.data.every(Number.isFinite));assert(hi.body.indices.length>0);
 assert(lo.body.indices.length<hi.body.indices.length*.4,'cheaper traffic geometry');
 assert(hi.wheels.every(m=>m.data.every(Number.isFinite)));
}
console.log('PASS expanded connected roads, five paved destinations, additional traffic, one-time rewards, braking AI, collision camera, priority, slow-motion recovery, particles, new cars and LOD');
`);
