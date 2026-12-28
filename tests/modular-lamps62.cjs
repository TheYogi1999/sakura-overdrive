const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return JSON.stringify({credits:9000,active:0,owned:[true,false,false],cars:[{headlight:15,taillight:13,rallyLights:2,roofLights:3,popupMode:1,plateText:'sakura <7!'},{},{}]})},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
assert.equal(profile.cars[0].headlight,15);assert.equal(profile.cars[0].roofLights,3);assert.equal(profile.cars[0].plateText,'SAKURA 7');
assert.equal(profile.cars[1].rallyLights,0);
gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};
layoutWorld();newEvent(0,1);
function validate(a,front){
 const em=front?a.frontEmitters:a.rearEmitters,material=front?12:11;
 assert(em.length>=2);
 assert(em.some(e=>e.side===1)&&em.some(e=>e.side===-1));
 for(const e of em){
   assert(e.p.every(Number.isFinite)&&e.weight>0);
   let nearest=Infinity;
   for(let i=0;i<a.body.data.length;i+=12)if(a.body.data[i+9]===material)
    nearest=min(nearest,hypot(a.body.data[i]-e.p[0],a.body.data[i+1]-e.p[1],a.body.data[i+2]-e.p[2]));
   assert(nearest<.31,'emitter must be near emissive geometry: '+nearest);
 }
}
let total=0;
for(let id=0;id<models.length;id++){
 for(let mode=0;mode<16;mode++){
   const t={...standard(id),headlight:mode,taillight:mode,bodyWidth:108},a=buildCar(id,t);
   validate(a,true);validate(a,false);total++;
   const v=spawn({x:0,z:0,a:0},id,t);v.tune=t;v.showroom=true;
   const orig=vehicleLightAnchors(v,a);v.damage=.9;
   const wrecked=vehicleLightAnchors(v,a);
   assert(orig.frontEmitters.length===a.frontEmitters.length&&orig.rearEmitters.length===a.rearEmitters.length);
   assert(wrecked.frontEmitters.every(e=>e.strength<1&&e.p.every(Number.isFinite)));
   assert(orig.lights.length===2&&wrecked.lights.length===2);
 }
 const t=standard(id),open=buildCar(id,{...t,headlight:14}),closed=buildCar(id,{...t,headlight:14,popupMode:1});
 assert(open.lampAnchors[0][1]>closed.lampAnchors[0][1]);
 const aux=buildCar(id,{...t,rallyLights:3,roofLights:1}),stock=buildCar(id,t);
 assert.equal(aux.frontEmitters.length,stock.frontEmitters.length+10);assert(aux.modules.auxLights);validate(aux,true);
}
console.log('PASS '+total+' model-light configurations, individual light anchors, movement/damage, popups, independent auxiliary lights');
const v=spawn({x:0,z:0,a:0},0,standard(0)),a=buildCar(0,standard(0));v.tune={...standard(0),plateText:'SAKURA 7'};const first=numberPlateMesh(v,a);assert.equal(first,numberPlateMesh(v,a));v.tune.plateText='DRIFT 86';assert.notEqual(first,numberPlateMesh(v,a));
console.log('PASS number plate migration, input sanitization, geometry and bounded cache reuse');
const pickup=makeCop({x:0,z:0,a:0},4),armor=makeCop({x:0,z:0,a:0},5),suv=makeCop({x:0,z:0,a:0},3);
assert(pickup.heavyPolice&&armor.heavyPolice&&armor.maxIntegrity>suv.maxIntegrity&&armor.spec.mass>suv.spec.mass);
const ap=carAssets(pickup),aa=carAssets(armor),as=carAssets(suv);
assert.notEqual(ap.body.indices.length,as.body.indices.length);assert.notEqual(aa.body.indices.length,as.body.indices.length);validate(ap,true);validate(aa,false);
console.log('PASS distinct rural pickup and armored utility body, physical lights and durability');
`);
