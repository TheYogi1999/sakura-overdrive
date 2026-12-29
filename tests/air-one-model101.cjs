// AIR ONE regression: actual generated geometry, rotor alignment, cache and draw paths.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},document:{getElementById(){return null}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','graphics','vehicles'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
const info=run(`
const air=buildAirOneMeshes();
for(const [name,m] of Object.entries(air)){
 assert(m.data.length>0&&m.data.length%12===0&&m.indices.length%3===0,name);
 assert(m.data.every(Number.isFinite),name+' finite vertices');
 assert(m.indices.every(i=>Number.isInteger(i)&&i>=0&&i<m.data.length/12),name+' valid indices');
}
const verts=m=>Array.from({length:m.data.length/12},(_,i)=>m.data.slice(i*12,i*12+12));
const body=verts(air.heli),main=verts(air.rotor),tail=verts(air.tailRotor);
assert(body.length<22000&&air.heli.indices.length/3<10000,'static triangle budget');
assert(Math.min(...body.map(v=>v[2]))<-3&&Math.max(...body.map(v=>v[2]))>5.7,'pointed nose and long tail');
assert(Math.max(...body.map(v=>Math.abs(v[0])))>2,'swept winglets');
assert(Math.min(...body.map(v=>v[1]))<-1,'skids and searchlight');
assert(body.some(v=>v[9]===9)&&body.some(v=>v[9]===12)&&body.some(v=>v[9]===22)&&body.some(v=>v[9]===7),'glass, spotlight, siren and navigation materials');
assert(Math.max(...main.map(v=>Math.hypot(v[0],v[2])))>5.5);
assert(Math.max(...tail.map(v=>Math.hypot(v[1],v[2])))<.51,'tail fan fits inside shroud');
const [tx,ty,tz]=AIR_ONE_TAIL;
assert(body.filter(v=>Math.abs(v[0])<.17&&Math.hypot(v[1]-ty,v[2]-tz)<.34).length===0,'central fenestron opening unobstructed');
// v113: open cockpit with lit screens, faceted hull, blades clear of fin and fairing.
assert(body.filter(v=>v[9]===120).length>=20,'cockpit displays');
assert(body.every(v=>abs(hypot(v[3],v[4],v[5])-1)<.01),'unit normals');
const left=body.filter(v=>v[0]<-.001).length,right=body.filter(v=>v[0]>.001).length;assert(abs(left-right)<body.length*.02,'symmetric airframe');
const sweep=AIR_ONE_ROTOR[1]+Math.min(...main.filter(v=>hypot(v[0],v[2])>1).map(v=>v[1]));
assert(body.every(v=>hypot(v[0]-AIR_ONE_ROTOR[0],v[2]-AIR_ONE_ROTOR[2])<.4||hypot(v[0]-AIR_ONE_ROTOR[0],v[2]-AIR_ONE_ROTOR[2])>5.55||v[1]<sweep-.05),'main rotor hits the airframe');
let uploads=0,draws=[],uniforms=[];
gpu={upload(m){uploads++;return m},draw(m,f){assert(Array.from(f).every(Number.isFinite));draws.push({m,f})},loc:{uSiren:'siren'},gl:{uniform1f(k,v){uniforms.push(v)}}};
player={x:0,y:0,z:0};helicopter={x:1,y:20,z:-10,a:0,rotor:.4};
const assets=utilityModels();assert.equal(uploads,7);
assert.equal(utilityModels(),assets);assert.equal(uploads,7);
renderHelicopter(null,false);assert.equal(draws.length,3);assert.deepEqual(uniforms,[1,0]);
assert.equal(draws[1].m,assets.rotor);assert.equal(draws[2].m,assets.tailRotor);
for(const [i,anchor] of [[1,AIR_ONE_ROTOR],[2,AIR_ONE_TAIL]]){
 const p=transform(matrix(helicopter.x,helicopter.y,helicopter.z,helicopter.a,1.15),anchor);
 assert(p.every((v,j)=>Math.abs(v-draws[i].f[12+j])<.0001),'rotor anchor '+i)
}
draws=[];uniforms=[];renderHelicopter(null,true);assert.equal(draws.length,3);assert.equal(uniforms.length,0);assert.equal(uploads,7);
gpu={...gpu};utilityModels();assert.equal(uploads,14,'context rebuild');
helicopter.x=500;draws=[];renderHelicopter(null,false);assert.equal(draws.length,0,'distance culling');
JSON.stringify({meshes:Object.fromEntries(Object.entries(air).map(([k,v])=>[k,v.indices.length/3])),data:Object.fromEntries(Object.entries(air).map(([k,v])=>[k,{data:v.data,indices:v.indices}])),anchors:{rotor:AIR_ONE_ROTOR,tailRotor:AIR_ONE_TAIL}})
`);
const model=JSON.parse(info);
if(process.argv[2])fs.writeFileSync(process.argv[2],info);
console.log('PASS AIR ONE geometry, rotor clearance/alignment, materials, GPU cache, shadow and distance culling',model.meshes);
