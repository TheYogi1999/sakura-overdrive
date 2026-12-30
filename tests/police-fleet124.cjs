// New police bodies: valid meshes, marking, light bar, unchanged handling, rare interceptor.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8');
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(read(f),env);
const shader=read('graphics');assert(shader.includes('if(uLivery>99.5)return policePaint(p,c);'));
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};opponents=[];
const seen=new Set;assert.equal(models.length,19,'garage list unchanged');
for(let kind=0;kind<policeClasses.length;kind++){
 const o=makeCop({x:0,z:0,a:0},kind),a=carAssets(o),D=a.body.data,I=a.body.indices,name=policeClasses[kind].name;let siren={},lo=9,hi=0,wide=0,nose=9,tail=-9;
 for(let i=0;i<D.length;i+=12){for(let k=0;k<12;k++)assert(Number.isFinite(D[i+k]),name);if(D[i+9]===22)siren[D[i+8]>D[i+6]?'blue':'red']=(siren[D[i+8]>D[i+6]?'blue':'red']||0)+1;lo=min(lo,D[i+1]);wide=max(wide,abs(D[i]));nose=min(nose,D[i+2]);tail=max(tail,D[i+2])}
 for(const i of I)assert(i<D.length/12);
 assert(siren.blue>20&&siren.red>20,name+' light bar');assert(lo>.02,name+' ground '+lo);assert(wide<1.6&&nose>-3.4&&tail<3.4,name+' size '+[wide,nose,tail]);
 assert(a.rollHull.length>8&&a.lampAnchors.length===2&&a.tailAnchors.length===2,name);assert(a.frontEmitters.length>=2&&a.rearEmitters.length>=2,name);
 const marking=policeLivery(o);if(kind===5||kind===POLICE_CARRIER)assert.equal(marking,0,'unchanged vehicles');else assert(marking>=113,name);seen.add(D.length);
 // Handling comes from the base model, not from the new shape.
 assert.equal(o.id,policeClasses[kind].id);assert.equal(o.spec.base,o.heavyPolice?o.spec.base:models[o.id].base);assert(exhaustDimensions(bodyId(o),o.tune).z>-2);
 const p=policeBeaconAnchor({...o,body:a},1,vehicleBodyFrame(o));assert(p.every(Number.isFinite));
}
assert(seen.size>=9,'distinct bodies');
// Same class, both off-roaders share the body, the heavy one has the larger bar.
assert(buildPoliceSUV(makeCop(player,7).tune,7).body.data.length>buildPoliceSUV(makeCop(player,6).tune,6).body.data.length);
let rare=0;const N=4000;for(let i=0;i<N;i++){opponents=[];const o=makeCop({x:0,z:0,a:0},1);if(o.rareLivery){rare++;assert.equal(policeLivery(o),115);assert.equal(o.maxIntegrity,policeClasses[1].hp)}}
assert(rare>N*.025&&rare<N*.08,'rare share '+rare/N);const r=Math.random;Math.random=()=>0;opponents=[makeCop({x:0,z:0,a:0},1)];assert(opponents[0].rareLivery);assert(!makeCop({x:0,z:0,a:0},1).rareLivery,'only one at a time');assert(!makeCop({x:0,z:0,a:0},0).rareLivery);Math.random=r;
opponents=[];assert.notEqual(carAssets({...makeCop(player,1),tune:{...makeCop(player,1).tune,rareLivery:true}}),carAssets({...makeCop(player,1),tune:{...makeCop(player,1).tune,rareLivery:false}}));
console.log('PASS police fleet: ten classes, marking, light bars, rare interceptor '+(100*rare/N).toFixed(1)+' %');
}`,env);
