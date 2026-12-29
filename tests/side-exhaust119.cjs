// Side exhausts: seated on the sill, clear of the wheels; flames, smoke and jets leave sideways.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return JSON.stringify({credits:1,active:0,owned:[true,false,false],cars:[{exhaust:12},{exhaust:99},{exhaust:7}]})},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById:()=>({getContext:()=>({})}),querySelectorAll:()=>[],addEventListener(){}},window:{},addEventListener(){}});
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8');
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','effects'])vm.runInContext(read(f),env);
assert.equal(eval(read('menus').match(/ exhaust:\{name:'Auspuff',labels:(\[[^\]]+\])/)[1]).length,13);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};playSfx=()=>{};
assert.equal(exhaustStyles.length,13);assert.deepEqual([0,1,2].map(i=>profile.cars[i].exhaust),[12,12,7]);
const R=tuneRanges,extras=[{},{kit:4},{kit:13,kitWidth:R.kitWidth.max},{bodyWidth:R.bodyWidth.max,rearWheelSize:R.rearWheelSize.max,frontWheelSize:R.frontWheelSize.max,exhaustDiameter:R.exhaustDiameter.max,exhaustLength:R.exhaustLength.max},{bodyWidth:R.bodyWidth.min,exhaustDiameter:R.exhaustDiameter.min,exhaustLength:R.exhaustLength.min}];
for(const id of garageCars)for(const extra of extras)for(let exhaust=8;exhaust<13;exhaust++){
 const t={...standard(id),exhaust,...extra},a=buildCar(id,t),D=a.body.data,ex=exhaustDimensions(id,t),name=models[id].name+' '+exhaust+' '+JSON.stringify(extra),range=a.modules?.exhaust,s=vehicleShape(id,t);
 for(let i=0;i<D.length;i++)assert(Number.isFinite(D[i]),name);
 assert(ex.side&&abs(hypot(ex.dx,ex.dz)-1)<1e-9,name);
 // Outlet ahead of the rear tyre and behind the front tyre.
 assert(ex.z<a.wb-s.rearRadius-.02&&ex.z>-a.wb+s.frontRadius+.02,name+' z '+ex.z);
 const B=buildSideExhaust,parts=[];buildSideExhaust=(m,i,q)=>{const p=m.data.length;B(m,i,q);parts.push([p,m.data.length])};const b=buildCar(id,t);buildSideExhaust=B;
 assert.equal(parts.length,1,name);
 const E=new Mesh();B(E,id,t);let lo=9,hi=-9,out=0,low=9;for(let i=0;i<E.data.length;i+=12){lo=min(lo,E.data[i+2]);hi=max(hi,E.data[i+2]);out=max(out,abs(E.data[i]));low=min(low,E.data[i+1]);assert(abs(hypot(...E.data.slice(i+3,i+6))-1)<.01,name+' normal')}
 assert(lo>-a.wb+s.frontRadius-.02&&hi<a.wb-s.rearRadius,name+' in wheel arch '+lo+' '+hi);
 assert(out>sideExhaust(id,t).face&&out<s.width/s.bodyScale+.20,name+' width '+out);assert(low>.08,name+' clearance '+low)
}
for(let k=0;k<8;k++){const e=exhaustDimensions(0,{...standard(0),exhaust:k});assert(!e.side&&e.dx===0&&e.dz===1)}
// Flow direction for two headings: heading 0 faces -z, right is +x.
const ex=exhaustDimensions(0,{...standard(0),exhaust:8});let f=exhaustFlow(ex,1,0);assert(f[0]>.5&&f[1]>.5);f=exhaustFlow(ex,-1,0);assert(f[0]<-.5&&f[1]>.5);f=exhaustFlow(ex,1,PI/2);assert(f[1]>.5&&f[0]<-.5);
f=exhaustFlow({dx:0,dz:1},1,.7);assert(abs(f[0]+sin(.7))<1e-9&&abs(f[1]-cos(.7))<1e-9);
player=spawn({x:0,z:0,a:0});player.tune={...standard(0),exhaust:11};player.speed=0;exhaustFlashes=[];debris=[];exhaustBurst(player,true);
assert.equal(exhaustFlashes.length,2);for(const q of exhaustFlashes){const side=sign(q.p[0]-player.x);assert(abs(q.p[0]-player.x)>.8);assert((q.end[0]-q.p[0])*side>.1&&q.end[2]>q.p[2])}
}
console.log('PASS five side exhausts on every car with matching flame and smoke direction');`,env);
