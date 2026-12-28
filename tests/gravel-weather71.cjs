const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();
let triangles=0,minGap=Infinity,corrected=0;
for(const seg of roadSegments){
 if(!seg.r.ground||seg.r.bridge)continue;
 const tris=gravelRibbonTriangles(seg);if(tris.length>8)corrected++;
 for(const t of tris){triangles++;
  for(let i=0;i<=6;i++)for(let j=0;j<=6-i;j++){
   const u=i/6,v=j/6,w=1-u-v,p=t[0].map((a,k)=>a*w+t[1][k]*u+t[2][k]*v);
   const sep=p[1]-terrainMeshHeight(p[0],p[2]);minGap=min(minGap,sep);
   assert(sep>=GRAVEL_GROUND_GAP-1e-6,'gravel/terrain overlap at '+p);
  }
 }
}
assert(triangles>10000&&corrected>0);
console.log('PASS',triangles,'gravel triangles across the map,',corrected,'locally subdivided road segments; min clearance',minGap.toFixed(5),'m');
const eye=[0,5,0],seed=[.10,.18,.50,.6],wind=[0,0],flow=[0,0],still=[0,0,0];
for(const snow of [false,true]){
 const stopped=precipitationParticle(seed,eye,0,flow,still,snow,wind);
 const fast=precipitationParticle(seed,eye,0,flow,precipitationObserver({vx:0,vz:60}),snow,wind);
 assert(fast.len>stopped.len&&fast.vel[2]===-60&&fast.q[2]>fast.p[2]);
 const movedEye=[0,5,2],next=precipitationParticle(seed,movedEye,0,flow,still,snow,wind);
 assert(abs(next.p[2]-stopped.p[2])<1e-9&&abs(next.p[2]-movedEye[2])<abs(stopped.p[2]-eye[2]));
 const reverse=precipitationParticle(seed,eye,0,flow,precipitationObserver({vx:0,vz:-60}),snow,wind);
 assert(reverse.q[2]<reverse.p[2]);
 const drift=precipitationParticle(seed,eye,0,flow,precipitationObserver({vx:40,vz:0,a:0}),snow,wind);
 assert(drift.q[0]>drift.p[0]&&drift.vel[0]===-40);
 const later=precipitationParticle(seed,eye,.05,flow,still,snow,wind);assert(later.p[1]<stopped.p[1]);
}
console.log('PASS rain and snow: approach world camera, velocity-oriented exposure trails, forward/reverse/drift and falling motion');
}`);
