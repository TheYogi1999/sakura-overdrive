const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0,3);opponents=[];stage='drive';profile.quality=2;
assert(models.length===14);assert.equal(profile.cars.length,14);
gpu={gl:{drawingBufferWidth:1280,drawingBufferHeight:720},upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){},draw(){}};
for(let id=10;id<12;id++){
 const v=spawn({x:0,z:0,a:0},id,standard(id));v.tune=standard(id);
 const a=buildCar(id,v.tune),b=trafficCar(id,v.tune);assert(a.w<.80&&a.tail-a.nose<3.41);assert(a.wheelRadius<.34);
 assert(a.body.data.length>b.body.data.length*4);assert(cockpitMeshes(v).body.data.length>2000);assert(models[id].hp===64);
 const patterns=new Set();for(let mode=0;mode<8;mode++){const a=buildCar(id,{...v.tune,taillight:mode});patterns.add(a.body.data.length)}assert(patterns.size>=6);
 v.plateCode=1;const p1=numberPlateMesh(v,a);v.plateCode=2;const p2=numberPlateMesh(v,a);assert(p1.data.some((p,i)=>p!==p2.data[i]));
}
console.log('PASS two fully modular kei cars, finite 3D cabins, actual interchangeable tail optics and different number plates');
const results=[];
for(let steer of [-1,1]){
 const v=spawn(zones[3].p,9,standard(9)),start=v.a;
 for(let i=0;i<240;i++)drive(v,{gas:1,brake:1,steer},STEP,0);
 results.push(angle(v.a-start));assert(v.burnout>.8);assert(v.speed<7);
 for(let i=0;i<200;i++)drive(v,{gas:1,brake:0,steer:0},STEP,0);assert(v.burnout===0&&v.speed>6);
}
assert(results[0]<-.7&&results[1]>.7,'steerable yaw under simultaneous full brake and gas '+results);
console.log('PASS controlled bidirectional brake burnouts and recovery');
for(const t of speedTraps){
 const n=[...worldTiles.values()].flatMap(t=>t.props).filter(p=>p.t==='speedTrap'&&dist2(p,t.p)<t.road.width+5);
 assert(n.length,'speed camera mesh at '+t.name);
 const v=spawn(t.p);v.speed=(t.target+15)/3.6;v.x+=sin(t.p.a)*.5;v.z-=cos(t.p.a)*.5;
 const old=profile.credits;speedTrapTick(v,t.p.x-sin(t.p.a)*.5,t.p.z+cos(t.p.a)*.5);
 assert(profile.speedRecords[t.id]>=t.target);assert(profile.credits>old);
 const newCredits=profile.credits;speedTrapTick(v,t.p.x-sin(t.p.a)*.5,t.p.z+cos(t.p.a)*.5);assert.equal(profile.credits,newCredits);
}
console.log('PASS six mapped speed cameras, crossing-based speed measurement and non-repeat rewards');
for(let kind=0;kind<3;kind++){
 for(const far of [true,false]){const m=treeMesh(kind,far);assert(m.data.some((a,i)=>i%12===9&&a===18));assert(!m.data.some((a,i)=>i%12===9&&a===4));}
}
const poi=landmarks.find(l=>l.id==='momiji');player=spawn(poi.p,9,standard(9));const ix=floor(player.x/8),iz=floor(player.z/8);
const sets=[0,1,2,3].map(s=>makeLitterCell(ix,iz,s,true));
assert(sets[0].filter(p=>p.kind===0).length>100);assert(sets[1].every(p=>p.kind===1));assert(sets[2].length>350&&sets[2].every(p=>p.kind===2));assert(sets[3].every(p=>p.kind===3)&&sets[3].length<sets[2].length*.2);
weatherState.season=2;weatherState.sTo=2;advanceGroundLitter(.033);
assert(distantLitter.size>litterCells.size);const d=makeDistantLitterMesh(player);assert(d.data.length>0&&d.data.length/12<42010);assert(d.data.every(Number.isFinite));
player.speed=20;player.vx=20;advanceGroundLitter(.033);assert(loftedLitter.length>0);assert(loftedLitter.length<=340);
assert([...distantLitter.values()].flat().every(p=>p.vx===undefined));
console.log('PASS flat deciduous cards, seasonal blossoms/leaves/snow, separate extended static foliage and local-only airborne simulation');
assert(cameraFor.toString().includes('photoCamera'));assert(render3D.toString().includes("stage!=='photo'&&typeof advanceFoliage"));
assert(worldFragment.includes('mat==62.'));assert(worldFragment.includes('crimson'));assert(worldFragment.includes('sand'));assert(worldFragment.includes('powder'));
console.log('PASS frozen photo foliage and three region materials');
`);
