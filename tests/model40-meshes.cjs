const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
gpu={upload(m){check(m);return m},remove(){}};
function check(m){
 assert(m.data.length%12===0&&m.indices.length%3===0);
 assert(m.data.every(Number.isFinite)&&m.indices.every(i=>i>=0&&i<m.data.length/12));
 for(let i=0;i<m.data.length;i+=12){const q=hypot(...m.data.slice(i+3,i+6));assert(q<.0001||abs(q-1)<.006,'unit mesh normal')}
}
for(const side of [-1,1]){
 const m=new Mesh();radialProfile(m,[[-.15,.24],[-.15,.32],[-.1,.36],[.1,.36],[.15,.32],[.15,.24]],side,'25282c',54,32);
 check(m);assert.equal(m.data.length/12,192);assert.equal(m.indices.length/3,320);
 assert(m.data[3]*side<-.95,'sidewall faces outward');assert(m.data.at(-9)*side>.95,'outer sidewall faces outward')
}
let maxHi=0,maxLow=0,maxWheel=0;
for(let id=0;id<models.length;id++){
 const t=standard(id),hi=buildCar(id,t),lo=trafficCar(id,t);
 maxHi=max(maxHi,hi.body.indices.length/3);maxLow=max(maxLow,lo.body.indices.length/3);maxWheel=max(maxWheel,...hi.wheels.map(m=>m.indices.length/3));
 assert(hi.body.indices.length>lo.body.indices.length*3);
 assert(lo.body.indices.length/3<1200&&lo.wheels[0].indices.length/3<450);
 assert(hi.lampAnchors.length===2&&hi.tailAnchors.every(Boolean));
 for(const anchor of hi.lampAnchors){
   let closest=Infinity;
   for(let i=0;i<hi.body.data.length;i+=12)if(hi.body.data[i+9]===12)closest=min(closest,hypot(...anchor.map((v,j)=>v-hi.body.data[i+j])));
   assert(closest<.18,'headlights follow the optical mesh');
 }
 for(const wing of [0,1,2,3,4,5,6,7,8,9,10])check(buildCar(id,{...t,wing,wingWidth:114,wingDepth:105,wingTilt:7}).body)
}
for(let i=0;i<rimStyles.length;i++)for(const side of [-1,1])check(wheelGeometry(i,side));
const utility=utilityModels();for(const m of Object.values(utility))check(m);
for(let tone=0;tone<5;tone++){
 const m=new Mesh();buildProp(m,{t:'parkcar',x:0,y:0,z:0,a:0,s:1,info:{tone}},new Mesh(),[]);check(m);assert(m.indices.length>750);
}
for(let tone of [0,1]){const m=new Mesh();buildAirportProp(m,{t:'airportPlane',info:{tone}},[]);check(m)}
console.log('PASS 12 distinct high/low vehicle bodies, 132 spoiler variants, 40 wheels, aircraft, utility models, parked cars, indexed tyre normals, physical light anchors');
console.log('Largest base body',maxHi,'triangles; largest low body',maxLow,'triangles; largest standard wheel',maxWheel,'triangles');
`);
