const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>null,setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0);opponents=[];
const report={x:589,z:-489};
assert.equal(nearest(report.x,report.z).r,fujimiBridgeRoad);
assert(!solidPointBlocked(report.x,driveHeight(report.x,report.z)+.6,report.z,.9),'reported road clear');
const junction=fujimiBridgeRoad.at(fujimiBridgeRoad.length-3);
assert(!solidPointBlocked(junction.x,driveHeight(junction.x,junction.z)+.6,junction.z,.9),'bridge exit open');
const t=tunnels.find(t=>t.route===circuitLink);assert(t.start>85);
for(let d=t.start+5;d<t.end-5;d+=5){const p=t.route.at(d);assert(!solidPointBlocked(p.x,driveHeight(p.x,p.z)+.6,p.z,.9))}
const waterVertices=[];
for(const tile of worldTiles.values()){
 let m=new Mesh();buildCanal(m,tile);buildLake(m,tile);
 for(let i=0;i<m.data.length;i+=12){
   const [x,y,z]=m.data.slice(i,i+3);
   assert(terrainMeshHeight(x,z)<=y+.001,'water not cut by terrain');
   assert(!stuntStrip(x,z),'water outside protected landing zones');waterVertices.push([x,y,z])
 }
}
assert(waterVertices.length>1400);
const q=fujiLake;assert(lakeAt(q.x,q.z)&&waterDepth(q.x,q.z)>2);
assert(canalAt(-164,680));assert(!canalAt(-206,680));
console.log('PASS repaired tunnel connection and waterline clipped to terrain; no water in stunt corridors');
assert(fuelStations.length>=4);assert(potholes.length>100);
for(const f of fuelStations){
 assert(accessPaths.some(a=>a.title.startsWith(f.name)));
 const q=rampPoint(f,4,-3.1);
 assert(surface(q.x,q.z)===0&&!solidPointBlocked(q.x,driveHeight(q.x,q.z)+.6,q.z,.9));
 const m=new Mesh();const p=tileFor(f.x,f.z).props.find(p=>p.t==='fuelStation'&&p.info===f);assert(p);buildProp(m,p,new Mesh(),[]);assert(m.indices.length>100&&m.data.every(Number.isFinite));
 player=spawn(q);player.nitro=0;vehicleCondition(player,.5);assert(player.nitro>20&&player.refueling);
}
const h=potholes[0];assert(potholeDepth(h.x,h.z)>.025);assert(potholeDepth(h.x+2,h.z+2)===0);
assert(!tunnelAt(h.x,h.z)&&!stuntStrip(h.x,h.z));
const pm=new Mesh();buildPotholes(pm,tileFor(h.x,h.z));assert(pm.data.some((v,i)=>i%12===9&&v===76));
console.log('PASS accessible fuel stations and actual recharge; rural road potholes have physical depth and visible surfaces');
assert.equal(models.length,19);
assert.equal(tuneValue({frontWheelCamber:-6.5},'frontWheelCamber'),-6.5);
assert.equal(tuneValue({rearWheelCamber:50},'rearWheelCamber'),6);
let calls=[];
gpu={gl:new Proxy({},{get:()=>()=>{}}),loc:{},upload(m){assert(m.data.every(Number.isFinite));return m},remove(){},draw(m,mat){calls.push({m,mat})}};
for(let id=12;id<14;id++){
 const setup={...standard(id),kit:7,frontWheelCamber:-8,rearWheelCamber:3,neon:1},v=spawn({x:0,z:0,a:0},id,setup);v.tune=setup;v.showroom=true;
 const a=carAssets(v);assert(a.body.data.every(Number.isFinite));assert(a.w<.9&&a.wheelRadius<.34);
 calls=[];renderVehicle(v,true);const first=calls.filter(q=>a.wheels.includes(q.m)||a.rearWheels.includes(q.m));assert.equal(first.length,4);
 v.tune={...setup,frontWheelCamber:0,rearWheelCamber:0};calls=[];renderVehicle(v,true);const second=calls.filter(q=>a.wheels.includes(q.m)||a.rearWheels.includes(q.m));
 assert.equal(second.length,4);assert(first.every((q,i)=>q.mat.some((x,j)=>abs(x-second[i].mat[j])>.02)));
 assert(carAssets(v)===a,'camber changes transformation, not cached mesh');
}
console.log('PASS two modular pickups, front/rear camber actually changes all four wheel transforms');
const seeds=firefliesAt(10,0);assert(seeds.length>25&&seeds.every(s=>s.p.every(Number.isFinite)&&s.power>=0&&s.power<=1));assert(firefliesAt(10,2).length<seeds.length);assert.notDeepEqual(seeds,firefliesAt(11,0));
assert(landmarks.some(p=>p.id==='hotaru'));
const atlas=buildPlantAtlas();for(const slot of [11,13,14]){let covered=0;for(let y=0;y<256;y++)for(let x=0;x<256;x++){if(atlas[((floor(slot/4)*256+y)*1024+(slot%4)*256+x)*4+3]>80)covered++}assert(covered>1500&&covered<50000)}
assert(worldFragment.includes('roadSnow=mat==77.?0.')&&worldFragment.includes('uAtmosphere.z'));
console.log('PASS multiple individually textured flower species, bounded 3D fireflies and winter road shader');
player=spawn(pass.at(pass.length*.45));opponents=[];profile.traffic=true;assert(spawnStreetRace(true));const ev=race.streetEvent;
for(const c of ev.racers){assert(neonHex(c.tune));c.x=player.x+10;c.z=player.z;c.streetDistance=1600}
elapsedSim=ev.started+110;streetRaceTick(STEP);assert(race.streetEvent===ev&&ev.racers.every(c=>c.streetRacer&&c.pace>40));
gpu.cam={eye:[0,3,0],target:[0,3,-1]};assert(roadsideDebrisVisible({p:[0,0,-20]}));assert(!roadsideDebrisVisible({p:[0,0,20]}));
const big=solids.filter(s=>s.breakable&&['timberShelter','cargoCrane','signGantry'].includes(s.breakable.t));assert(new Set(big.map(s=>s.breakable.t)).size===3);
console.log('PASS race cars retain speed and neon while visible; large collapsible objects and visibility-gated cleanup');
`);
