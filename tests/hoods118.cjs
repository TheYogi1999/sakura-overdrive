// Bonnet variants on every garage car: valid geometry, seated on the bonnet,
// stock bonnet details removed, wheel houses below the bodywork.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return JSON.stringify({credits:1,active:0,owned:[true,false,false],cars:[{hood:11},{hood:99},{hood:-4}]})},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8');
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(read(f),env);
const menu=read('menus')+read('garage-menu'),labels=eval(menu.match(/ hood:\{name:'Motorhaube',labels:(\[[^\]]+\])/)[1]);
assert.equal(labels.length,12);assert.equal(new Set(labels).size,12);
assert(menu.includes("k==='hood'&&isPickup(shopModel)"),'no bonnet option on cab-over trucks');
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
assert.deepEqual([0,1,2].map(i=>profile.cars[i].hood),[11,11,0]);
for(const id of garageCars.filter(i=>!isPickup(i))){
 const counts=new Set();
 for(const extra of [{},{bodyWidth:tuneRanges.bodyWidth.max,susp:2}])for(let hood=0;hood<12;hood++){
  const name=models[id].name+' hood '+hood,parts=[];const old=buildHoodPart;
  buildHoodPart=(m,s,c)=>{const a=m.data.length;old(m,s,c);parts.push([a,m.data.length,c])};
  const a=buildCar(id,{...standard(id),hood,...extra}),D=a.body.data;buildHoodPart=old;
  for(let i=0;i<D.length;i++)assert(Number.isFinite(D[i]),name);
  for(let i=0;i<a.body.indices.length;i++)assert(a.body.indices[i]<D.length/12,name);
  assert.equal(parts.length,hood?1:0,name);if(!hood)continue;
  const [s,e,c]=parts[0];assert((e-s)/12<9000,name+' vertices '+(e-s)/12);counts.add(e-s);
  // Stay on the bonnet, below the driver's line of sight.
  for(let t=0;t<=1;t+=.25)for(const x of [-c.half,0,c.half]){const p=c.at(t,x,0);assert(p[1]>.4&&p[1]<1.05,name+' surface '+p)}
 }
 assert(counts.size>=10,models[id].name+' variants differ');
}
// Direct geometry limits on a flat reference bonnet.
for(let s=1;s<12;s++){const m=new Mesh();buildHoodPart(m,s,{L:1,half:.55,at:(t,x,h)=>[x,h,t]});let top=0;
 for(let i=0;i<m.data.length;i+=12){const [x,y,z]=m.data.slice(i,i+3);top=max(top,y);assert(abs(x)<.62&&z>-.02&&z<1.02&&y>-.10,'style '+s+' leaves the bonnet '+[x,y,z]);const n=hypot(...m.data.slice(i+3,i+6));assert(abs(n-1)<.01,'normal '+s)}
 assert(top>.012&&top<.26,'height '+s+' '+top)}
console.log('PASS 11 bonnet variants on all cars with a bonnet');
}`,env);
