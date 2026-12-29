// v116 roster: five new designs, retired cars paid back, saves stay valid.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8');
const load=save=>{const stored=save?{'sakura-garage-v3':JSON.stringify(save)}:{},env=vm.createContext({console,assert,stored,localStorage:{getItem:k=>stored[k]??null,setItem:(k,v)=>stored[k]=v},releaseKeys(){},resetFx(){},showResults(){},tip(){},document:{}});
 for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(read(f),env);
 // Garage price list and exchange function without the page around them.
 const m=read('menus'),a=m.indexOf('const tuning='),b=m.indexOf('function partPrice('),c=m.indexOf('function exchangeOldCars(){'),d=m.indexOf('function setModel(');
 vm.runInContext(m.slice(a,b)+m.slice(c,d),env);return env};
const fresh=load();
vm.runInContext(`{
assert.deepEqual(garageCars.map(i=>models[i].name),['Kaze S','Tanuki K','Hotaru K-Sport','Kitsune RS','Ginga V6','Tsubame 16V','Ryujin GTR','Raijin V8']);
assert.equal(profile.credits,8500);assert.equal(profile.owned.filter(Boolean).length,1);
gpu={upload(m){return m},remove(){}};const seen=new Set;
for(const id of [14,15,16,17,18]){
 const D=newCars[id],t=standard(id);assert(!isKei(id)&&!isPickup(id)&&D);
 for(const [k,v] of Object.entries(t))if(tuning[k]?.labels)assert(tuning[k].labels[v]!==undefined,id+' '+k+' '+v);
 let flat=0;for(const tune of [t,{...t,kit:8,wing:9,headlight:14,hood:2},{...t,kit:13,wing:0,susp:2,bodyWidth:tuneRanges.bodyWidth.max}]){
  const a=buildCar(id,tune),d=a.body.data;let nose=9,tail=-9;
  for(let i=0;i<d.length;i+=12){for(let k=0;k<12;k++)assert(Number.isFinite(d[i+k]),id+' finite');const n=hypot(d[i+3],d[i+4],d[i+5]);if(n<.01)flat++;else assert(abs(n-1)<.01,id+' normal '+n);nose=min(nose,d[i+2]);tail=max(tail,d[i+2]);assert(d[i+1]>.03,id+' below ground')}
  assert(nose<D.nose&&nose>D.nose-.55&&tail>D.tail&&tail<D.tail+.75,id+' length '+nose+' '+tail);assert(a.lampAnchors.length===2&&a.tailAnchors.length===2);
 }
 assert(flat<260,id+' degenerate pieces '+flat);seen.add([D.w,D.roof,D.nose].join());assert(trafficCar(id,t));const c=cockpitLayout(spawn({x:0,z:0,a:0},id));assert(c.eye.every(Number.isFinite)&&Number.isFinite(c.nose));
}
assert.equal(seen.size,5);console.log('PASS five new cars with stock, wide and track setups');
}`,fresh);
const cars=vm.runInContext('models.slice(0,14).map((_,i)=>standard(i))',fresh);
cars[7]={...cars[7],engine:2,wing:4};
const old=load({credits:1000,active:7,owned:cars.map((_,i)=>i===0||i===7||i===12),cars,unlocked:{7:{engine:[0,1,2],wing:[0,4]}},km:42});
vm.runInContext(`{
const back=7900+2*tuning.engine.cost+tuning.wing.cost;assert.equal(profile.credits,1000+back);assert.equal(profile.active,0);
assert(profile.owned[0]&&profile.owned[12]&&!profile.owned[7]);assert.equal(profile.cars.length,19);assert.equal(profile.km,42);assert.equal(profile.roster,2);
assert.equal(exchangeOldCars(),0,'paid back only once');assert.equal(JSON.parse(stored['sakura-garage-v3']).roster,2);
console.log('PASS old save: retired car and parts paid back once, kept cars untouched');
}`,old);
