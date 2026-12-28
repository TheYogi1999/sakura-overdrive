const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>null,setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
assert.equal(parkingHouses.length,3);assert(hideWalls.length>=8);
let visCount=0;
for(const p of parkingHouses){
 const near=parkingApproach(p),middle=rampPoint(p,5),edge=rampPoint(p,p.end-1,0);
 const ground=height(middle.x,middle.z);
 assert(driveHeight(middle.x,middle.z,ground)<p.top-3);
 assert.equal(driveHeight(middle.x,middle.z,p.top),p.top);
 assert(parkingCover(middle.x,middle.z,ground));assert(!parkingCover(middle.x,middle.z,p.top));
 const heli={x:middle.x,z:middle.z,y:p.top+25};
 assert(sightBlocked(heli,{...middle,y:ground},-.7,1.3),'roof should screen aerial view');
 assert(!sightBlocked(heli,{...middle,y:p.top},-.7,1.3),'roof should not cover elevated car');
 const obs=rampPoint(p,5,-p.w-5),hide=rampPoint(p,5,-p.w+5);obs.y=height(obs.x,obs.z);hide.y=height(hide.x,hide.z);
 assert(!lineOfSight(obs,hide),'garage side screen');
 const clear=v=>!(solidGrid.get(gridKey(v.x,v.z))||[]).some(b=>!b.visionOnly&&abs(b.x-v.x)<b.w+.91&&abs(b.z-v.z)<(b.l||b.w)+.91&&solidVertical(b,v.y+.55,.62));
 let v=spawn(near,0,standard(0));assert(clear(v),'blocked start '+p.name);
 let reached=false,launched=false,jump=null,maxSpeed=0;
 for(let i=0;i<120*15;i++){
   drive(v,{gas:1,steer:0,boost:i>175},STEP);
   if(parkingSurface(v.x,v.z,v.y)?.kind==='roof')reached=true;
   if(v.launchRamp===p.name+' · Dachsprung'&&v.air)launched=true;
   if(v.lastJump?.ramp){jump=v.lastJump;break}
   maxSpeed=max(maxSpeed,v.speed);
 }
 console.log(p.name,'roof',reached,'launch',launched,'jump',jump,'local',localAt(p,v.x,v.z),'speed',maxSpeed,'air',v.air);
 assert(reached&&launched&&jump&&jump.dist>15&&v.air===0,'garage climb / jump failed: '+p.name);
 const lower=rampPoint(p,p.entry-2,9.5),under=spawn(lower,0,standard(0));let crossed=false;
 for(let i=0;i<120*10;i++){
   drive(under,{gas:1,steer:0},STEP);
   if(localAt(p,under.x,under.z).f>p.end+1){crossed=true;break}
   assert(under.y<p.top-2,'car snapped to roof from lower level');
 }
 assert(crossed,'lower level not drive-through: '+p.name);
 const track=rampPoint(p,4);
 assert(trackHeight(track.x,track.z,p.top)>p.top);
 const b=solids.find(b=>b.layer&&!b.visionOnly&&abs(b.x-middle.x)<p.w+1&&abs(b.z-middle.z)<20&&b.bottom>=p.top);
 assert(b);assert(!solidVertical(b,ground+.6,.5));assert(solidVertical(b,p.top+.6,.5));
 const model=new Mesh(),lights=[];buildParkingHouse(model,p,lights,new Mesh());assert(model.data.every(Number.isFinite));assert(model.indices.length>1500);assert(lights.length>=6);
 visCount+=model.data.length/12
}
for(const w of hideWalls){
 const from=rampPoint(w,1,-7),to=rampPoint(w,1,7);from.y=height(from.x,from.z);to.y=height(to.x,to.z);
 assert(!lineOfSight(from,to),'thin wall missed');assert(concealmentAt(to.x,to.z,to.y));
 const a=rampPoint(w,1,-7),b=rampPoint(w,1,7);a.y=height(a.x,a.z)+20;b.y=height(b.x,b.z)+20;
 assert(lineOfSight(a,b),'wall must not block aircraft-level line');
}
console.log('PASS',parkingHouses.length,'elevated parking structures',hideWalls.length,'wall pockets, height-aware visibility,',visCount,'garage vertices');
let v=spawn(pass.at(400),0,standard(0));
for(let i=0;i<120;i++)drive(v,{gas:1,steer:0,boost:true},STEP);
assert(v.boostVisual>.9&&v.boosting);
v.frame=groundCarFrame(v);const jet=buildBoostJets([v],123);
assert(jet.indices.length>100&&jet.data.every(Number.isFinite));assert(jet.data.filter((_,i)=>i%12===9).every(k=>k>=57&&k<57.5));
for(let i=0;i<120;i++)drive(v,{gas:.5,steer:0,boost:false},STEP);
assert(v.boostVisual<.01);assert.equal(buildBoostJets([v],124).indices.length,0);
console.log('PASS animated boost spool, geometry, material and smooth cutoff');
`);
