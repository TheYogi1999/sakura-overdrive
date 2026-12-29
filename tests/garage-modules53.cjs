const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>JSON.stringify({credits:9500,active:0,owned:[true,false,false],cars:[{wheelSize:108,wing:1},{},{}]}),setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
assert.equal(profile.cars[0].frontWheelSize,108);assert.equal(profile.cars[0].rearWheelSize,108);assert.equal(profile.cars[0].wing,1);
gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};
for(let id=0;id<models.length;id++){
 // The v116 designs leave the factory with aero parts; they are modules, too.
 const t={...standard(id),wing:0,splitter:0,exhaust:0},a=buildCar(id,t),range=a.modules;
 if(newCars[id]){const f=buildCar(id,standard(id)).modules;assert(!!f.wing===!!standard(id).wing&&!!f.frontLip===!!standard(id).splitter)}
 assert.equal(t.wing,0);assert.equal(t.splitter,0);assert.equal(t.rearLip,0);
 for(const k of ['base','headlights','taillights','exhaust'])assert(range[k]&&range[k].end>range[k].start,models[id].name+' missing '+k);
 assert(!range.wing&&!range.frontLip&&!range.rearLip);
 const mats=(a,k)=>new Set(a.body.data.slice(a.modules[k].start*12,a.modules[k].end*12).filter((_,i)=>i%12===9));
 assert(mats(a,'headlights').has(12));assert(mats(a,'taillights').has(11));assert(!mats(a,'base').has(11)&&!mats(a,'base').has(12));
 const b=buildCar(id,{...t,kit:7,wing:15,splitter:2,rearLip:4,frontWheelSize:88,rearWheelSize:118,frontBrakeColor:1,rearBrakeColor:3});
 assert(b.frontWheelRadius<b.rearWheelRadius);assert.notEqual(b.wheels,b.rearWheels);
 for(const k of ['bodykit','wing','frontLip','rearLip'])assert(b.modules[k].end>b.modules[k].start);
 const f=b.frontCalipers[0].data.slice(6,9),r=b.rearCalipers[0].data.slice(6,9);
 assert(f[0]>f[2]&&r[2]>r[0]);
 const low=trafficCar(id,{...t,frontWheelSize:88,rearWheelSize:118});assert(low.frontWheelRadius<low.rearWheelRadius);assert(low.rearWheels);
}
prepareExtras();assert(studioCasters.indices.length>0);assert(showFloor.indices.length>studioCasters.indices.length);
console.log('PASS 14 models: separate factory modules, no built-in lamps or aero, independent axle sizes and brake colours; garage static shadow casters; legacy wheel-size and wing migration');
`);
