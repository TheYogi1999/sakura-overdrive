const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects','fallback'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
const poi=landmarks.find(l=>l.id==='airport');
assert(zones.some(z=>z.name===airport.name));
assert(airportRunway.length>800);
const obstacles=solids.filter(o=>o.x+o.w>airport.runway.x0&&o.x-o.w<airport.runway.x1&&o.z+(o.l||o.w)>airport.runway.z0&&o.z-(o.l||o.w)<airport.runway.z1);
assert.equal(obstacles.length,0,'no hidden runway solids');
for(let x=-400;x<=400;x+=8)for(let z=943;z<=983;z+=4){
 assert.equal(height(x,z),airport.level);assert(abs(terrainMeshHeight(x,z)-airport.level)<.00001);
 assert.equal(surface(x,z),0);assert(trackHeight(x,z)>airport.level+.162);
 assert.equal(rampSurface(x,z),null);
}
for(const r of airportLinkRoads)for(let s=0;s<=r.length;s+=2){
 const p=r.at(s);assert.equal(surface(p.x,p.z),0);
}
for(let x=-325;x<=310;x+=5)for(let z=854;z<=912;z+=6){
 assert.equal(surface(x,z),0);
 assert(trackHeight(x,z)>airport.level+airportPavementOffset(x,z));
}
assert.equal(makeLitterCell(-10,120,2,true).length,0);
const props=[...worldTiles.values()].flatMap(t=>t.props);
assert.equal(props.filter(p=>p.t==='airportTerminal').length,3);
assert.equal(props.filter(p=>p.t==='airportHangar').length,3);
assert.equal(props.filter(p=>p.t==='airportPlane').length,2);
assert(props.some(p=>p.t==='airportTower'));
for(const t of worldTiles.values()){
 const mesh=new Mesh();buildAirportSurface(mesh,t);assert(mesh.data.every(Number.isFinite));
 for(let j=0;j<mesh.data.length;j+=12){
  const x=mesh.data[j],z=mesh.data[j+2];
  assert(x>=t.i*TILE-.001&&x<=(t.i+1)*TILE+.001&&z>=t.j*TILE-.001&&z<=(t.j+1)*TILE+.001);
 }
}
for(const p of props.filter(p=>p.t.startsWith('airport'))){
 const m=new Mesh();buildProp(m,p,new Mesh(),[]);assert(m.indices.length>0);assert(m.data.every(Number.isFinite));
 assert(fallbackStructure(p).indices.length>0);
}
newEvent(0,1);assert(opponents.filter(o=>o.traffic).every(o=>!o.route.airport&&!o.route.airportAccess));
opponents=[];
assert(setNavigationTarget(poi));assert(currentNavigation().reachable);clearNavigation();
for(const p of [airportRunway.at(100),airportRunway.at(680),airportTaxi.at(420)]){
 assert(setNavigationTarget(mapRoadTarget(p)));assert(currentNavigation().reachable);clearNavigation();
}
for(const dir of [-1,1]){
 const car=spawn({x:-dir*375,z:963,a:dir*PI/2},0,standard(0));
 let top=0;
 for(let i=0;i<20/STEP&&dir*car.x<360;i++){
  drive(car,{gas:true,boost:i<5/STEP,steer:0},STEP);
  assert(car.air<.08);assert.equal(car.ground,0);assert(abs(car.z-963)<1.5);
  top=max(top,car.speed);
 }
 assert(top>36);assert(dir*car.x>250);
}
console.log('PASS Airport: flat and clear 806m runway in both directions, paved apron and taxiways, grounded models, tile clipping, tire marks, no civilian cars, linked GPS and high-speed driving.');
`);
