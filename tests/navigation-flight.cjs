const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects','fallback'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
newEvent(0,1);opponents=[];
const a=landmarks.find(l=>l.id==='airport'),b=landmarks.find(l=>l.id==='view');
assert(setNavigationTarget(a));assert(setNavigationTarget(b,true));
let state=navigationGuide(player);assert(state.arrows.length>=10);
assert.equal(state.leg,currentNavigation().legs[0]);assert(state===navigationGuide(player),'guide cached until progress/speed changes');
const mesh=navigationGuideGeometry(state);assert(mesh.indices.length>0&&mesh.data.every(Number.isFinite));
assert(mesh.data.length/12<=260);
for(const arrow of state.arrows){
 assert(surface(arrow.x,arrow.z)!==2);
 for(const face of arrow.faces)for(const p of face)assert(p[1]>=visualGround(p[0],p[2])+.025);
}
Object.assign(player,currentNavigation().points[4]);wall+=.12;
assert(navigationGuide(player)!==state,'route guides update with actual progress');
Object.assign(player,a.p,{air:0});assert(navigationArrival());assert.equal(waypoint,b.id);
state=navigationGuide(player);assert(state&&state.leg===currentNavigation().legs[0]&&currentNavigation().pin.id===b.id);
Object.assign(player,b.p,{air:0});assert(navigationArrival());assert.equal(navigationGuide(player),null);
newEvent(0,1);opponents=[];
const q=roundabouts[0],turn=q.turns[0],from=turn.r.at(turn.startS-15*turn.dir),to=turn.r.at(turn.endS+17*turn.dir);
player=spawn(from);assert(setNavigationTarget(mapRoadTarget(to)));
state=navigationGuide(player);assert(state.arrows.some(p=>abs(dist2(p,q)-q.radius)<2));
assert(state.arrows.every(p=>dist2(p,q)>q.inner-.1));
profile.line=false;assert.equal(navigationGuide(player),null);profile.line=true;assert(navigationGuide(player)?.arrows.length);
clearNavigation();assert.equal(navigationGuide(player),null);
newEvent(2);assert.equal(navigationGuide(player),null);
console.log('PASS active-leg road chevrons, actual altitude, cache/progress, switching stops, circle direction, settings and clearing');
const originalHeight=height;
// A smooth, analytically known test crest. Fixed world surface elsewhere.
height=(x,z)=>{const a=abs(x);return a<10?5-.024*x*x:a<20?2.6-.48*(a-10)+.024*(a-10)**2:.2};
const oldSolids=[...solidGrid];solidGrid.clear();
function syntheticRun(speed,heading=PI/2){
 const v=spawn({x:heading>0?-12:12,z:40,a:heading},0,standard(0));
 v.vx=sin(heading)*speed;v.vz=-cos(heading)*speed;v.u=speed;v.speed=speed;
 let maxAir=0,launches=0,landed=false,previous=0;
 for(let i=0;i<120*7&&abs(v.x)<160;i++){
   drive(v,{steer:0,gas:speed<12?.5:0},STEP);
   if(v.air>0&&!previous)launches++;
   if(!v.air&&previous)landed=true;
   previous=v.air;maxAir=max(maxAir,v.air);
   assert(v.y>=driveHeight(v.x,v.z,v.y)-.001);
   assert(Number.isFinite(v.y+v.vy+v.flightPitch));
 }
 return {maxAir,launches,landed,v};
}
const low=syntheticRun(8),fast=syntheticRun(27),reverseFast=syntheticRun(27,-PI/2);
console.log('Synthetic crest: low, fast, reverse max air',low.maxAir,fast.maxAir,reverseFast.maxAir);
assert.equal(low.launches,0);assert(fast.launches>0&&fast.maxAir>.65&&fast.landed);assert(reverseFast.launches>0&&reverseFast.maxAir>.65&&reverseFast.landed);
height=(x,z)=>.16*x;const constant=syntheticRun(33);assert.equal(constant.launches,0,'constant slope does not launch');
height=originalHeight;
for(const [k,v] of oldSolids)solidGrid.set(k,v);
// Find an unobstructed natural convex crest on the actual map with sufficient
// curvature. No special ramp flags or airport grading involved.
let actual=null;
outer:for(const r of roads){
 if(r.airport||r.airportAccess)continue;
 for(let s=30;s<r.length-30;s+=5){
   const p=r.at(s),dx=sin(p.a),dz=-cos(p.a);
   if(rampSurface(p.x,p.z)||parkingAt(p.x,p.z)||roundaboutAt(p.x,p.z,5)||airportReserved(p.x,p.z,5))continue;
   const ct=crestContact(p.x,p.z,dx,dz,40,2.6);
   if(ct.required>-12)continue;
   const v=spawn(p,0,standard(0));v.vx=dx*40;v.vz=dz*40;v.speed=v.u=40;
   let peak=0;
   for(let i=0;i<120*3;i++){drive(v,{steer:0,gas:.75},STEP);if(v.air&&v.launchRamp)break;peak=max(peak,v.air)}
   if(peak>.15){actual={road:r.title,x:p.x,z:p.z,peak};break outer}
 }
}
console.log('Live map crest',actual);assert(actual,'natural terrain launch in shipped landscape');
console.log('PASS speed-dependent natural launch, direction independence, uphill landing, constant grade and existing terrain');
`);
