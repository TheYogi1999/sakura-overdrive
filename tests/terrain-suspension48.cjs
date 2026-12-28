const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>null,setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
const n=nearest(-165,-52);
let grade=0;
for(let s=n.s-45;s<n.s+45;s+=1){
 const a=n.r.at(s),b=n.r.at(s+1);
 grade=max(grade,abs(driveHeight(a.x,a.z)-driveHeight(b.x,b.z))/dist2(a,b));
}
console.log('Sakura pass: '+n.r.title+' elevation '+height(-165,-52).toFixed(1)+' m; max grade '+(grade*100).toFixed(1)+'%');
assert(grade<.16);
layoutWorld();
for(const b of bridges){
 let clearance=0,slope=0,previous=null;
 for(let s=b.start;s<=b.end;s+=.5){
  const p=b.route.at(s),d=bridgeDeckHeight(b,s,p.x,p.z);
  clearance=max(clearance,d-height(p.x,p.z));
  if(previous)slope=max(slope,abs(previous.h-d)/dist2(previous,p));
  previous={...p,h:d};
  assert(abs(driveHeight(p.x,p.z)-d)<.08);
  assert(surface(p.x,p.z)===0);
 }
 console.log(b.name,'clearance',clearance.toFixed(2),'slope',slope.toFixed(3));
 assert(clearance>1.7);assert(slope<.27);
 const p=b.route.at((b.start+b.end)*.5),m=new Mesh();
 const tile=tileFor(p.x,p.z);buildRoads(m,tile);assert(m.data.every(Number.isFinite));
 assert(trackHeight(p.x,p.z,driveHeight(p.x,p.z))>driveHeight(p.x,p.z));
}
newEvent(0);opponents=[];
const prev=driveHeight;driveHeight=(x,z)=>x<0&&z<0?.18:0;
player=spawn({x:0,z:0,a:0},0,standard(0));player.y=0;
for(let i=0;i<180;i++)updateWheelSuspension(player,1/60,1,true);
console.log('Wheel travel',player.wheelTravel,'plane',player.wheelPlane);
assert(player.wheelTravel.every(Number.isFinite));assert(max(...player.wheelTravel)-min(...player.wheelTravel)>.04);
assert(player.wheelPlane.pitch>0&&player.wheelPlane.roll<0);
driveHeight=prev;
const b=solids.find(b=>b.breakable?.t==='lamp'),p=b.breakable,tile=worldTiles.get(p.tileKey);
assert(b);assert(solids.filter(s=>s.x===b.x&&s.z===b.z&&!s.visionOnly).length===1);
let live=new Set();
gpu={upload(m){if(!m.indices.length)return null;assert(m.data.every(Number.isFinite));const r={n:m.indices.length};live.add(r);return r},remove(r){if(r)assert(live.delete(r))},draw(){},gl:{deleteBuffer(){}}};
buildTile(tile);
assert(tile.breakLights.some(s=>s.owner===p));
player=spawn({x:p.x-1,z:p.z,a:PI/2},0,standard(0));player.vx=20;player.vz=0;
collide(player,b.x-b.w-.3,b.z,.91,b);
assert(p.broken);assert(roadsidePieces.some(s=>s.kind==='streetlamp'));
drawBreakables(tile);assert(!tile.breakLights.some(s=>s.owner===p));
resetRoadside();drawBreakables(tile);assert(tile.breakLights.some(s=>s.owner===p));releaseTile(tile);assert.equal(live.size,0);
console.log('PASS independent suspension, lamp collisions and lighting resets, bridge meshes and terrain grade');
const saveHeight=height;const saveSolids=[...solidGrid];solidGrid.clear();height=()=>0;
let lands=0;landingSound=(impact,v,g)=>{assert(impact>1.8);lands++};
player=spawn({x:350,z:500,a:0},0,standard(0));beginFlight(player,1.5,-2);
for(let i=0;i<180;i++)drive(player,{steer:0,gas:0},1/120);
assert.equal(lands,1);assert.equal(player.air,0);
height=saveHeight;for(const [k,v] of saveSolids)solidGrid.set(k,v);
console.log('PASS landing impact emitted once');
`);
