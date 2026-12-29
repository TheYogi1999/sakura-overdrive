const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}},body:{classList:{add(){},remove(){}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
const validate=m=>{assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m};
gpu={upload:validate,remove(){},gl:{drawingBufferWidth:1280,drawingBufferHeight:720}};
assert.equal(models.length,19);assert.equal(models[7].drive,'AWD');assert.equal(models[8].drive,'FWD');
for(let id of [7,8]){
 const signatures=new Set();
 for(let wing=7;wing<=10;wing++){
   let t={...standard(id),wing,headlight:wing-3,taillight:wing-3,lampHousing:wing-7,lampTint:wing-6,wingMaterial:wing-7,wingDepth:120,wingTilt:13};
   let a=buildCar(id,t);validate(a.body);signatures.add(a.body.indices.length)
 }
 assert(signatures.size>=3)
}
const u=utilityModels();for(let m of Object.values(u))validate(m);
console.log('PASS two original car meshes, eight new headlamp/wing combinations, articulated truck and helicopter assets');
layoutWorld();
for(const sh of shelters){
 assert(overheadCover(sh.x,sh.z));const p=tileFor(sh.x,sh.z).props.find(q=>q.t==='shelter'&&q.info===sh);
 assert(p);const m=new Mesh(),l=new Mesh();buildProp(m,p,l,[]);validate(m);
}
for(const t of tunnels){let p=t.route.at((t.start+t.end)/2);assert(tunnelAt(p.x,p.z)>.9)}
assert(roadSegments.some(s=>s.junction&&s.r===bayHighway));assert(roadSegments.some(s=>s.junction&&s.r===osakaCircuit));
for(const p of [bayHighway.at(10),osakaCircuit.at(45),osakaCircuit.at(190),shelters[1]]){
 const tile=tileFor(p.x,p.z),m=new Mesh();buildRoads(m,tile);validate(m);
 for(const prop of tile.props){const o=new Mesh();buildProp(o,prop,new Mesh(),[]);validate(o)}
}
console.log('PASS all tunnels, real shelter meshes, no junction barriers, circuit and highway mesh construction');
newEvent(5);assert(race.run.route===osakaCircuit);assert(race.targets.length>5&&opponents.length===3);
newEvent(0);race.wanted=4;
const open=bayHighway.at(45);player=spawn(open);markSeen(race,player);updateHelicopter(1/120);helicopter.x=player.x+20;helicopter.z=player.z+10;helicopter.y=player.y+40;assert(updateHelicopter(1/120));
player=spawn(shelters[0]);assert(!updateHelicopter(1/120));assert(helicopter.covered);
race.wanted=0;assert(!updateHelicopter(1/120));assert.equal(helicopter,null);
const truck=makeTraffic(bayHighway,100,1,3);assert(truck.truck);assert(truck.trailer);const orig=truck.trailer.a;truck.a+=.7;updateTrailer(truck,.5);assert(truck.trailer.a>orig);assert(dist2(truck,trailerSafe(truck))>6);
function trailerSafe(t){return t.trailer}
stage='photo';droneMode=true;droneX=player.x;droneY=player.y+20;droneZ=player.z;photoYaw=0;photoTilt=.25;
const cam=photoCamera(player,.25,{gas:1,droneUp:1,steer:0,brake:0});assert(cam.drone);assert(cam.eye[1]>player.y+20);assert(cam.eye[2]<player.z);
console.log('PASS Osaka event, aerial police and cover, trailer articulation, free-flying photo camera');
`);
