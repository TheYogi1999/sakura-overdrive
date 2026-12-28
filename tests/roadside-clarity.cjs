const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>null,setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
profile.motionBlur=2;profile.depthOfField=2;
const hero={speed:65},cam={inside:false};
for(const [w,h] of [[1280,720],[1920,1080],[3840,2160],[5120,1440]]){
 const high=lensBlurValues(hero,cam,false,0,w,h);
 assert(high.motion>0&&high.motion<=3.5);assert(high.dof<=1.52);
 assert.equal(lensBlurValues({speed:10},cam,false,0,w,h).motion,0);
 assert.equal(lensBlurValues(hero,{inside:true},false,0,w,h).motion,0);
 assert.equal(lensBlurValues(hero,{inside:true},false,0,w,h).dof,0);
 assert.equal(lensBlurValues(hero,cam,false,2,w,h).dof,0);
 assert.equal(lensBlurValues(hero,cam,true,0,w,h).motion,0);
 assert(lensBlurValues(hero,cam,true,0,w,h).dof>high.dof);
}
profile.motionBlur=0;profile.depthOfField=0;assert.deepEqual(lensBlurValues(hero,cam,false,0,1920,1080),{motion:0,dof:0});
console.log('PASS pixel-bounded motion blur and DOF, cockpit focus, photo mode and adaptive rendering');
layoutWorld();
const freshTypes=['cone','roadSign','workBarrier','woodCrate','roadBarrel','streetBin'];
const bs=solids.filter(b=>b.breakable),fresh=bs.filter(b=>freshTypes.includes(b.breakable.t));
let counts={};
for(const b of bs){
 const p=b.breakable;counts[p.t]=(counts[p.t]||0)+1;assert(worldTiles.get(p.tileKey).breakables.includes(p));assert(!stuntStrip(p.x,p.z));
 if(freshTypes.includes(p.t)){const n=nearest(p.x,p.z);assert(n.d>n.r.width,'prop in travel lane')}
}
for(const t of freshTypes)assert(counts[t]>=3,t+' missing');
assert(fresh.length>120);
console.log('PASS verge placement:',fresh.length,'new objects;',JSON.stringify(counts));
const b=bs.find(b=>b.breakable.t==='cone'),p=b.breakable,tile=worldTiles.get(p.tileKey);
let live=new Set(),draws=0;
gpu={upload(m){if(!m.indices.length)return null;assert(m.data.every(Number.isFinite));const r={n:m.indices.length};live.add(r);return r},remove(r){if(r)assert(live.delete(r),'double removal')},draw(){draws++},gl:{deleteBuffer(){}}};
buildTile(tile);
const oldMesh=tile.breakableMesh,ground=tile.ground,geom=tile.geom;
assert(oldMesh);player=spawn({x:p.x-1,z:p.z,a:PI/2},0,standard(0));
player.vx=20;player.vz=0;
collide(player,b.x-.7,b.z,.91,b);assert(p.broken);assert(brokenRoadside.has(p));assert(tile.breakDirty);assert(roadsidePieces.length===1);assert(player.vx>=18);
const vx=player.vx;collide(player,b.x-.7,b.z,.91,b);assert.equal(player.vx,vx);
drawBreakables(tile);assert(!tile.breakDirty);assert(!live.has(oldMesh));assert.equal(tile.ground,ground);assert.equal(tile.geom,geom);
const n=live.size;drawBreakables(tile);assert.equal(live.size,n);
releaseTile(tile);assert.equal(live.size,0);assert(p.broken);
buildTile(tile);assert(p.broken);resetRoadside();assert(!p.broken);assert(tile.breakDirty);
drawBreakables(tile);assert(tile.breakableMesh);releaseTile(tile);
player.vx=.2;player.vz=0;collide(player,b.x-.7,b.z,.91,b);assert(!p.broken);
player.vx=20;player.air=2;player.y=height(b.x,b.z)+8;collide(player,b.x-.7,b.z,.91,b);assert(!p.broken);
player.air=0;player.y=height(b.x,b.z);
for(const t of freshTypes){const b=bs.find(b=>b.breakable.t===t),p=b.breakable;player.x=p.x-1;player.z=p.z;player.y=height(p.x,p.z);player.vx=28;player.vz=0;collide(player,b.x-b.w-.3,b.z,.91,b);assert(p.broken,t);assert(player.vx>20)}
assert(roadsidePieces.length>5);drawRoadsidePieces({eye:[player.x,player.y+4,player.z]});assert(draws>0);
for(let i=0;i<1200;i++)stepRoadsidePieces(1/120);
assert.equal(roadsidePieces.length,0);
resetRoadside();assert.equal(brokenRoadside.size,0);
console.log('PASS impact thresholds, inertia, low-speed and airborne contact, fragment geometry and expiry, persistent tile reload and reset without static geometry reallocations');
`);
