const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return JSON.stringify({credits:8500,active:0,owned:[true,false,false],cars:[{paint:2}, {}, {}]})},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
assert.equal(profile.cars[0].bodyWidth,100);assert.equal(profile.cars[0].paint2,0);assert.equal(paintHex(profile.cars[0],2),paints[2]);
const setup={...standard(0),customPaint:'#123456',customPaint2:'#a0bcff',paint3:4,finish2:2,finish3:5,kit:1,wing:1,splitter:2,exhaust:2};
assert.equal(paintHex(setup),'#123456');assert.equal(paintHex(setup,1),'#a0bcff');assert.equal(paintHex(setup,2),paints[3]);assert.equal(finishZone(setup,1),1);assert.equal(finishZone(setup,2),4);
gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};
for(let id=0;id<models.length;id++){
 for(const bound of ['min','max']){
   const t={...standard(id),...setup,...Object.fromEntries(Object.entries(tuneRanges).map(([k,r])=>[k,r[bound]]))};
   const a=buildCar(id,t),shape=vehicleShape(id,t),mats=new Set(a.body.data.filter((_,i)=>i%12===9));
   assert(mats.has(8)&&mats.has(39)&&mats.has(40));assert.equal(a.wheelHalf,shape.half);assert.equal(a.wheelRadius,shape.radius);
   const ex=exhaustDimensions(id,t);assert(ex.z>a.tail&&Number.isFinite(ex.x))
 }
}
console.log('PASS 3 independent paint/material zones, save migration, 10 dimensions on all 7 cars');
// Validate the WebGL1 index boundary without a uint extension.
let live=new Set(),maxIndex=0,indexCount=0;
const gfx=Object.create(Graphics.prototype);gfx.gl={ARRAY_BUFFER:1,ELEMENT_ARRAY_BUFFER:2,UNSIGNED_SHORT:5123,STATIC_DRAW:3,createBuffer(){const b={};live.add(b);return b},bindBuffer(){},bufferData(k,data){if(k===2){assert.equal(data.BYTES_PER_ELEMENT,2);for(const v of data)maxIndex=max(maxIndex,v);indexCount+=data.length}},deleteBuffer(b){assert(live.delete(b))}};
const vCount=70200,huge=gfx.upload({data:Array(vCount*12).fill(0),indices:Array.from({length:vCount},(_,i)=>i)});
assert(huge.parts.length>1);assert(maxIndex<60000);assert.equal(indexCount,vCount);gfx.remove(huge);assert.equal(live.size,0);
console.log('PASS large-mesh index batching and GPU buffer deletion');
// Actual scenery construction over 13 simulated minutes across all districts.
// Mock GPU accounts for each allocated tile and detail mesh.
let objects=new Set(),deleted=0,peak=0,nearPeak=0,tilePeak=0;
gpu={upload(m){if(!m.indices.length)return null;const o={n:m.indices.length};objects.add(o);return o},remove(o){if(o){assert(objects.delete(o),'double mesh removal');deleted++}},gl:{deleteBuffer(){}}};
layoutWorld();profile.quality=2;profile.fast120=true;profile.turbo120=false;
for(let i=0;i<132;i++){
 elapsedSim=wall=i*6;
 renderBudget=i%42<20?0:i%42<34?2:3;
 const road=roads[floor(i/11)%roads.length],pt=road.at((i%11+.4)*road.length/11);
 const cam={eye:[pt.x,12,pt.z],target:[pt.x+sin(pt.a)*12,1,pt.z-cos(pt.a)*12]};
 chooseTiles(cam,pt,true);
 const tiles=[...worldTiles.values()],built=tiles.filter(t=>t.built).length,near=tiles.filter(t=>t.nearBuilt).length;
 tilePeak=max(tilePeak,built);nearPeak=max(nearPeak,near);peak=max(peak,objects.size);
 assert(near<=22);assert(built<=92);assert(objects.size<500);
}
for(const t of worldTiles.values())releaseTile(t);
assert.equal(objects.size,0);assert(deleted>100);
console.log('PASS 13-minute simulated LOD traversal:',tilePeak,'tiles /',nearPeak,'near LOD peak; released',deleted,'meshes');
// Live track fronts and capacity on a repeatable road with a mock GPU.
gpu={upload(m){return {n:m.indices.length}},updateDynamic(m,last){return Object.assign(last||{}, {n:m.indices.length})},remove(){}};
resetTracks();player=spawn(zones[3].p);player.speed=25;player.brakeForce=.9;player.tune=setup;
for(let i=0;i<12;i++){player.z-=.08;sampleTracks(player);rebuildTracks(1/120)}
assert(skids.length>0);assert(traces.n>0);assert((trackStates.get(player)||[]).some(w=>w?.head));
for(let i=0;i<2400;i++){elapsedSim+=1/120;player.z-=.23;sampleTracks(player);rebuildTracks(1/120)}
assert(skids.length<=6920);assert(trackBatches.length<=23);assert(trackPending.length<320);
console.log('PASS live tyre heads, fixed-step track segments and bounded history');
// Exhaust pop trigger and smoke location.
player=spawn(zones[3].p);player.tune=setup;player.throttle=.9;player.rpm=.9;resetFx();
for(let i=0;i<30;i++)updateExhaust(player,1/120,0);
player.throttle=0;updateExhaust(player,1/120,0);
assert.equal(exhaustFlashes.length,2);assert(debris.length>0);assert(exhaustFlashes.every(q=>q.p.every(Number.isFinite)));
console.log('PASS exhaust smoke and throttle-lift flame at resized pipes');
`);
