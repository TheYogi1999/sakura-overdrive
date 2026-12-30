// Distance versions of cars: smaller, same outline, never for the own car.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
let removed=0;gpu={upload(m){return {data:m.data,indices:m.indices}},remove(){removed++}};opponents=[];
const T=m=>m.indices.length/3,box=m=>{const b=[9,9,9,-9,-9,-9];for(let i=0;i<m.data.length;i+=12)for(let k=0;k<3;k++){b[k]=min(b[k],m.data[i+k]);b[k+3]=max(b[k+3],m.data[i+k])}return b};
let full=0,near=0,far=0;
const cars=policeClasses.map((_,k)=>makeCop({x:0,z:0,a:0},k));cars.push({id:4,tune:standard(4)},{id:16,tune:{...standard(16),wing:3}});
for(const o of cars){
 const a=carAssets(o),wheels=2*T(a.wheels[0])+2*T((a.rearWheels||a.wheels)[0]);wall+=1;
 const one=farVehicle(a,1);assert(one&&one.wheels.length===2&&one.rearWheels.length===2);
 // Only one build in a while; until then the version at hand is used.
 assert.equal(farVehicle(a,2),one);wall+=1;const two=farVehicle(a,2);assert(two&&two!==one&&!two.wheels);
 assert.equal(a.source,null,'source meshes are released');assert.equal(farVehicle(a,1),one);
 for(const m of [one.body,two.body,...one.wheels]){const n=m.data.length/12;assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<n))}
 const A=box(a.body),B=box(one.body);// The thin aerial on the roof (4) may vanish.
 for(const k of [0,1,2,3,5])assert(abs(A[k]-B[k])<.07,'outline '+k+' '+A[k]+' '+B[k]);
 const mats=m=>{const s=new Set;for(let i=9;i<m.data.length;i+=12)s.add(m.data[i]);return s},M=mats(two.body);for(const k of [11,12])if(mats(a.body).has(k))assert(M.has(k),'lamps stay');if(o.police)assert(M.has(22),'light bar stays');
 const t1=T(one.body)+2*T(one.wheels[0])+2*T(one.rearWheels[0]);full+=T(a.body)+wheels;near+=t1;far+=T(two.body);assert(T(two.body)<t1&&t1<T(a.body)+wheels)
}
assert(near<full*.55,'near '+near/full);assert(far<full*.28,'far '+far/full);
// Levels by distance from the camera, with play at the border.
profile.quality=3;profile.fast120=false;gpu.cam={eye:[0,2,0],fov:.96};const o={x:0,z:-20,y:0,police:true,tune:standard(0),id:0};
const at=d=>{o.z=-d;return vehicleDetail(o,false,false)};
assert.deepEqual([at(20),at(42),at(44),at(38),at(36),at(99),at(103),at(95),at(93)],[0,0,1,1,0,1,2,2,1]);
gpu.cam.fov=.3;o.detail=0;assert.equal(at(100),0,'zoom keeps detail');gpu.cam.fov=.96;assert.equal(vehicleDetail(player,false,true),0);
o.detail=0;at(30);vehicleDetail(o,true,false);vehicleDetail(o,false,true);assert.equal(o.detail,0,'shadow and mirror do not change the picture');
// Cars outside the picture are skipped, trailers count too.
const planes=frustumPlanes(mul(perspective(.96,1.6,.1,500),look([0,2,0],[0,1,-10])));
assert(!vehicleOutside({x:0,y:0,z:-20},planes));assert(vehicleOutside({x:0,y:0,z:20},planes));assert(!vehicleOutside({x:0,y:0,z:24,truck:true,trailer:{x:0,y:0,z:-9}},planes));
// The remembered pose follows every change.
const c={x:10,y:height(10,10),z:10,a:.2,air:0,speed:0,vy:0,roll:0,ground:0},f=groundCarFrame(c);assert.equal(groundCarFrame(c),f);assert(!Object.keys(c).includes('poseCache'));c.a=.3;assert.notEqual(groundCarFrame(c),f);assert.deepEqual([...groundCarFrame(c)],[...measureCarFrame(c)]);
console.log('PASS '+cars.length+' cars: '+round(100*near/full)+' % and '+round(100*far/full)+' % of the triangles, levels, culling, pose');
}`,env);
