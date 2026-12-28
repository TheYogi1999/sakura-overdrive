const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),path=require('path');
const env=vm.createContext({console,assert,document:{querySelectorAll:()=>[]},localStorage:{getItem:()=>JSON.stringify({credits:8500,active:0,owned:[true,false,false],cars:[{wheelWidth:115,wheelOffset:5},{},{}]}),setItem(){}}});
for(const f of ['sim','race','graphics','vehicles'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`
assert.equal(profile.cars[0].frontWheelWidth,115);assert.equal(profile.cars[0].rearWheelOffset,5);
gpu={upload:m=>m,remove(){}};
for(let id=0;id<models.length;id++){
 const t={...standard(id),frontWheelWidth:82,rearWheelWidth:124,frontWheelOffset:-3,rearWheelOffset:9};
 const shape=vehicleShape(id,t);assert(shape.frontHalf<shape.rearHalf);assert(shape.frontTyreScale<shape.rearTyreScale);
 let seen=new Set();
 for(let housing=0;housing<4;housing++){
   const a=buildCar(id,{...t,lampHousing:housing,headlight:0});
   assert(a.body.data.every(Number.isFinite));assert(a.lampAnchors.length===2);// The rounded corners sweep toward the axle; headlights can sit aft of the centre nose yet remain on the actual optical mesh.
 assert(a.lampAnchors.every(p=>p[2]<a.nose+.21));
   assert.equal(a.frontHalf,shape.frontHalf);assert.equal(a.rearHalf,shape.rearHalf);assert.notEqual(a.wheels,a.rearWheels);
   assert(a.rearWheels[0].data.every(Number.isFinite));seen.add(a.body.data.length);
 }
 assert(seen.size>=3);
}
console.log('PASS all twelve models: fitted lamp assemblies, independent front/rear tyres and migration');
setWorld('weather',5);assert.equal(profile.weather,5);
setWorld('time',6);assert.equal(profile.autoClock,false);for(let i=0;i<120;i++)tickWeather(.1);assert(abs(weatherState.hour-22)<.001);
setWorld('time',1);for(let i=0;i<120;i++)tickWeather(.1);assert(abs(weatherState.hour-6.5)<.001);
setWorld('season',3);for(let i=0;i<600;i++)tickWeather(.1);assert.equal(wrap(weatherState.season,4),2);
setWorld('season',0);assert.equal(profile.autoSeason,true);
setWorld('time',0);assert.equal(profile.autoClock,true);
console.log('PASS weather/time/season direct controls and smooth transitions');
`,env);
