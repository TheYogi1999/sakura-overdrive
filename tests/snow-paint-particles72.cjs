const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();
weatherState.season=1;weatherState.snowCover=0;
const report={x:-340.874762654393,z:-860.9500092165428};
assert(winterWeight()===0&&snowContactLift(report.x,report.z)===0);
weatherState.season=3;assert(winterWeight()===1);
assert(snowDepthAt(report.x,report.z)>.15);
let snowV=0,roadV=0,deepV=0;
for(const tile of worldTiles.values()){
 if(abs(tile.x-snowBasin.x)>snowBasin.rx+TILE/2||abs(tile.z-snowBasin.z)>snowBasin.rz+TILE/2)continue;
 const mesh=new Mesh();buildRoads(mesh,tile);
 for(let i=0;i<mesh.data.length;i+=12){
   const depth=floor(mesh.data[i+9]/256)*.01,mat=round(mesh.data[i+9]%128);
   assert(mat!==96,'no standalone snow triangles');
   if(depth<=0)continue;
   assert(abs(depth-snowDepthAt(mesh.data[i],mesh.data[i+2]))<.0051);
   snowV++;if(mat===3||mat===99)roadV++;if(depth>.9)deepV++;
 }
}
assert(snowV>10000&&roadV>1000&&deepV>1000);
console.log('PASS one seasonally displaced ground mesh,',snowV,'snow vertices,',roadV,'on gravel,',deepV,'deep powder vertices; exact reported point restored');
const materials=new Set();
for(const tile of worldTiles.values()){
 if(!tile.segments.some(q=>q.crosswalk||q.r.highway||q.r.circuit))continue;
 const mesh=new Mesh();buildRoads(mesh,tile);
 for(let i=9;i<mesh.data.length;i+=12)if(mesh.data[i]>=103&&mesh.data[i]<=108)materials.add(mesh.data[i]);
 if([103,104,105].every(k=>materials.has(k)))break;
}
console.log('Paint materials', [...materials]);assert((materials.has(103)||materials.has(106))&&(materials.has(104)||materials.has(107))&&(materials.has(105)||materials.has(108)));
console.log('PASS markings are integral road materials: zebra crossings, circuit curbs and highway rumble strips');
profile.quality=2;weatherState.season=2;weatherState.snowCover=0;player=spawn(zones[3].p);player.speed=0;player.air=0;
advanceGroundLitter(1/120);
const p={x:player.x,z:player.z-6,y:trackHeight(player.x,player.z-6)+.05,kind:2,size:.11,a:0,col:[.6,.2,.1],phase:0,spin:2,fall:1,rest:1,tilt:0,settle:9999};
litterCells.clear();litterCells.set(litterKey(p.x,p.z),[p]);litterChunkDirty.clear();
player.speed=60;player.vx=0;player.vz=-60;player.a=0;
advanceGroundLitter(1/120);
assert(loftedLitter.includes(p));assert(litterChunkDirty.has(litterChunkKey(litterKey(p.x,p.z))));assert(!litterCells.get(litterKey(p.x,p.z)).includes(p));
const leafY=p.y;advanceGroundLitter(1/120);assert(p.y>leafY);
player.ground=1;player.air=0;player.vx=0;player.vz=-60;player.speed=60;
const first=tyreDustContacts(player);tyreDustPrev=null;debris=[];smokeRemainder=0;emitTyreDust(player,1/30,0);
player.z-=2;
emitTyreDust(player,1/30,0);
const contacts=tyreDustContacts(player),puffs=contactTyreDust(player);
assert(puffs.length===contacts.length&&puffs.length===2);
for(let i=0;i<puffs.length;i++)assert(hypot(...vsub(puffs[i].p,contacts[i]))<.15);
assert(debris.some(d=>d.p[2]<first[0][2]-.1&&d.p[2]>contacts[0][2]+.1),'dust distributed along the swept wheel path');
console.log('PASS same-frame leaf removal/lift, 120Hz loft motion, wheel-local dust contact and swept emission');
}`);
