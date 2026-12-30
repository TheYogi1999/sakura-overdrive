const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>null,setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
for(const limit of [512,1024,1536,2048,4096])for(const head of [0,256,512,768])for(const dynamic of [384,512,768,1024])for(const far of [0,768]){
 const a=shadowAtlasLayout(limit,3072,head,true,dynamic,far);
 assert(a.w<=limit&&a.h<=limit&&a.sun>0);
 const row=Math.max(a.head,a.vehicle||0,a.far||0);
 assert(a.h===a.sun+row);assert(a.head*2+(a.vehicle||0)+(a.far||0)<=a.w);
 if(a.vehicle)assert.equal(a.vehicleX,a.head*2);
 if(a.far)assert.equal(a.farX,a.vehicleX+a.vehicle);
 if(a.far)assert(a.far>=512);
}
assert.equal(sunShadowPlan(3,0,false,false,true,true).far,768);
assert.equal(sunShadowPlan(3,1,false,false,true,true).far,0);
assert.equal(sunShadowPlan(3,0,false,true,true,true).far,0);
assert.equal(sunShadowPlan(3,0,false,false,true,false).far,0);
assert.equal(sunShadowPlan(3,0,false,false,false,true).vehicle,0);
const dir=norm([.5,.8,-.3]),center=[17,5,-630],size=2048,reach=44;
const a=directionalShadowVP(center,dir,reach,125,size);
for(const i of [12,13])assert(abs(a[i]*size/2-round(a[i]*size/2))<.001);
const right=norm(cross(up,dir)),step=2*reach/size;
const b=directionalShadowVP(center.map((x,i)=>x+right[i]*step),dir,reach,125,size);
assert(abs(abs(a[12]-b[12])-2/size)<.00001);
assert(abs(a[13]-b[13])<.00001);
const vehicle=vehicleShadowProjection(a,reach,24,[19,5,-627],768);
for(const p of [[19,5,-627],[15,6,-620],[35,2,-645]]){
 const n=transform(a,p).map(v=>v*.5+.5),d=transform(vehicle.vp,p).map(v=>v*.5+.5);
 assert(abs(d[0]-n[0]*vehicle.uv[0]-vehicle.uv[1])<.00001);
 assert(abs(d[1]-n[1]*vehicle.uv[0]-vehicle.uv[2])<.00001);
 assert(abs(d[2]-n[2])<.00001);
}
console.log('PASS bounded shared atlas, texel-snapped light-space translation and exact dynamic crop UV/depth');
const hero={x:0,y:1,z:0,a:0,showroom:false};
const atlas=shadowAtlasLayout(4096,2048,512,true,768,768);
const calls=[],g=Object.assign(Object.create(Graphics.prototype),{shadowAtlas:atlas,shadowSize:atlas.sun,
 shadowRegion(x,y,size,values,draw){assert(values.uVP.every(Number.isFinite));calls.push({x,y,size,values});draw()}
});
const casters=[],drawObjects=(pass,reach)=>casters.push({pass,reach});
const plan={vehicle:768,far:768,reach:24},frame=()=>{const uniforms={uShadow:atlas.sun,uVehicleShadow:[0,0,0,0],uFarShadow:[0,0,0,0]};g.refreshSunShadows(hero,uniforms,drawObjects,dir,[hero.x,hero.y,hero.z-13],125,44,plan,0,3);return uniforms};
wall=0;let u=frame();assert.deepEqual(casters.map(v=>v.pass),['static','vehicles','far']);assert(u.uVehicleShadow[0]>0);assert(u.uFarShadow[0]>0);
const firstNear=g.shadowVP,firstFar=g.farVP,firstCar=calls[1].values.uVP;
wall+=1/120;hero.x+=.3;u=frame();
assert.deepEqual(casters.map(v=>v.pass),['static','vehicles','far','vehicles']);
assert.equal(g.shadowVP,firstNear);assert.equal(g.farVP,firstFar);assert.notDeepEqual(calls.at(-1).values.uVP,firstCar);
assert.equal(u.uLight,firstNear);assert.equal(u.uFarLight,firstFar);
assert.equal(calls.at(-1).x,atlas.vehicleX);assert.equal(calls.at(-1).y,atlas.sun);
// v129: a nearly parked car reuses the static map, a moving one renews it sooner.
wall+=.2;frame();assert.deepEqual(casters.slice(-2).map(v=>v.pass),['vehicles','vehicles']);
hero.x+=1;frame();assert.deepEqual(casters.slice(-2).map(v=>v.pass),['static','vehicles']);
wall+=.65;frame();assert.deepEqual(casters.slice(-2).map(v=>v.pass).includes('static')||casters.slice(-3).map(v=>v.pass).includes('static'),true);
hero.x+=40;wall+=.01;frame();assert.deepEqual(casters.slice(-3).map(v=>v.pass),['static','vehicles','far']);
const prior=casters.length;hero.showroom=true;wall+=.01;frame();assert.deepEqual(casters.slice(prior).map(v=>v.pass),['static','vehicles']);
const simple=Object.assign(Object.create(Graphics.prototype),{shadowAtlas:{sun:1024,head:0,w:1024,h:1024},shadowSize:1024,shadowRegion(x,y,size,v,draw){draw()}});
simple.refreshSunShadows(hero,{uShadow:1024},drawObjects,dir,[0,0,0],24,8.5,plan,1,1);
assert.equal(casters.at(-1).pass,true);
console.log('PASS car recast on every 120 Hz frame, near/far static reuse, teleport invalidation and fallback');
assert(worldFragment.includes('min(staticLit,regionalShadow(local'));
assert(worldFragment.includes('mix(nearStaticShadow(n),farLit,blendFar)'));
assert(worldFragment.includes('vec2(.5/region.x)'));
`);
run(`
let now=1000;const clockMs=()=>now;
profile.gpuTiming=true;let gets=0,ended=0,deleted=0,disjoint=false,available=false;
const timer={GPU_DISJOINT_EXT:1,TIME_ELAPSED_EXT:2,QUERY_RESULT_AVAILABLE_EXT:3,QUERY_RESULT_EXT:4,
 createQueryEXT(){return {}},beginQueryEXT(){},endQueryEXT(){ended++},
 getQueryObjectEXT(q,k){gets++;return k===3?available:1250000},deleteQueryEXT(){deleted++}};
const measured=Object.assign(Object.create(Graphics.prototype),{gpuTimer:timer,gl:{getParameter(){return disjoint}},gpuPassPending:[],gpuPassResults:{},gpuPassLast:{}});
assert.equal(measured.measureGpuPass('vehicle',()=>{now+=.4;return 9}),9);
assert.equal(ended,1);assert.equal(measured.gpuPassPending.length,1);
measured.measureGpuPass('vehicle',()=>{});assert.equal(ended,1);
measured.pollGpuPassTimers();assert.equal(measured.gpuPassPending.length,1);
available=true;measured.pollGpuPassTimers();assert.equal(measured.gpuPassPending.length,0);assert.equal(deleted,1);
assert(measured.gpuTimingText().includes('Autoschatten 1.25 ms'));
now+=700;measured.measureGpuPass('scene',()=>{});disjoint=true;measured.pollGpuPassTimers();assert.equal(deleted,2);
assert(!measured.gpuTimingText().includes('1.25'));
const noExt=Object.assign(Object.create(Graphics.prototype),{gpuTimer:null});
noExt.measureGpuPass('scene',()=>{now+=.5});assert(noExt.gpuTimingText().includes('CPU-Submission'));assert(noExt.gpuTimingText().includes('GPU-Timer nicht verfügbar'));
profile.gpuTiming=false;assert.equal(noExt.gpuTimingText(),'');
console.log('PASS asynchronous rate-limited profiling, disjoint rejection, deletion and CPU fallback');
`);
