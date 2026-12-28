const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const env=vm.createContext({console,performance,assert});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','graphics','landscape','tracks'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run('layoutWorld()');
run(`
const trees=[...worldTiles.values()].flatMap(t=>t.trees.flatMap((k,kind)=>{let a=[];for(let i=0;i<k.data.length;i+=4)a.push({x:k.data[i],z:k.data[i+2],kind});return a}));
assert(!trees.some(t=>hypot(t.x+192.85,t.z-39.89)<3.2));
assert(!solids.some(s=>hypot(s.x+192.85,s.z-39.89)<3.2&&s.h>4));
assert(yukiRally.length>500);assert(dist2(yukiRally.at(0),northRoad.at(nearestAccessS(northRoad,yukiRally.at(0))))<.5);
assert(dist2(yukiRally.at(yukiRally.length),northRoad.at(nearestAccessS(northRoad,yukiRally.at(yukiRally.length))))<.5);
assert(trees.filter(t=>t.kind>=3&&nearest(t.x,t.z).r===yukiRally&&nearest(t.x,t.z).d<23).length>150);
for(let s=20;s<yukiRally.length-20;s+=4){
 const p=yukiRally.at(s);
 assert(!solids.some(b=>abs(b.x-p.x)<b.w+1.1&&abs(b.z-p.z)<(b.l||b.w)+1.1));
}
assert.equal(runs[6].route,yukiRally);assert(isRallyRace(6));assert(approachEvents.some(e=>e.id===6));
const off=yukiRally.at(yukiRally.length*.34,15),mid=yukiRally.at(yukiRally.length*.34);
assert(snowBaseDepthAt(off.x,off.z)>snowBaseDepthAt(mid.x,mid.z));
weatherState.season=0;const summer=driveHeight(off.x,off.z);assert.equal(snowContactLift(off.x,off.z),0);
weatherState.season=3;const winter=driveHeight(off.x,off.z);assert(winter>summer+.12);
assert(snowTopAt(off.x,off.z,1)>winter);assert(trackHeight(off.x,off.z,winter)>winter);
assert(snowTopAt(off.x,off.z,0)===-Infinity);
assert(repairShops.length>=4);
for(const s of repairShops){
 assert.equal(accessPaths.filter(r=>r.title.startsWith(s.name)).length,2);
 for(let f=-11;f<=11;f+=1){const p=rampPoint(s,f);assert(!solids.some(b=>abs(b.x-p.x)<b.w+1.1&&abs(b.z-p.z)<(b.l||b.w)+1.1))}
 const p=rampPoint(s,-8);player=spawn(p);player.damage=.6;player.frontDamage=.5;player.speed=15;race={index:0,wanted:0};
 for(let i=0;i<60;i++){const p=rampPoint(s,-8+i*.25);player.x=p.x;player.z=p.z;player.y=driveHeight(p.x,p.z);repairTick(1/60)}
 assert.equal(player.damage,0);assert.equal(player.frontDamage,0);
 player.damage=.4;race.wanted=2;for(let i=0;i<60;i++)repairTick(1/60);assert.equal(player.damage,.4);
}
const meets=landmarks.filter(p=>p.type==='meet');assert.equal(meets.length,3);
for(const p of meets){
 const cars=[...worldTiles.values()].flatMap(t=>t.props).filter(o=>o.t==='parkcar'&&o.info.meet&&dist2(o,p)<20);
 assert.equal(cars.length,5);assert(landmarkPad(p.x,p.z));
 assert(!solids.some(b=>abs(b.x-p.x)<b.w+1&&abs(b.z-p.z)<(b.l||b.w)+1))
}
gpu={upload(m){return m.indices.length?{data:new Float32Array(m.data),indices:new Uint16Array(m.indices)}:null},remove(){}};
const tile=tileFor(mid.x,mid.z);buildTile(tile);
assert(!tile.snow);const chunks=tile.ground.parts||[tile.ground];let snowVertices=0;
for(const c of chunks)for(let i=0;i<c.data.length;i+=12)if(c.data[i+9]>=256){assert(Number.isFinite(c.data[i+1]));assert(c.data[i+9]%128!==96);snowVertices++}
assert(snowVertices>1000);
`);
console.log('PASS cleared reported tree and trunk collision; connected Yuki rally, dense pine corridor, no obstructions; seasonal snow depth, compacted suspension and track altitude; four drive-through repair garages, wanted gate, three car meets with five tuned cars each; finite winter geometry');
