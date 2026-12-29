// Rotors and calipers fit every rim and grow with the brake upgrade.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};let most=0;
const radius=(m,i)=>hypot(m.data[i+1],m.data[i+2]);
for(let rim=0;rim<rimStyles.length;rim++)for(const side of [-1,1]){
 let last=0;
 for(const brakes of [0,1,2]){
   const q=wheelGeometry(rim,side,{tyreScale:1,wheelScale:1,brakes});most=max(most,q.indices.length/3);
   let disc=0,face=0;for(let i=0;i<q.data.length;i+=12)if(q.data[i+9]===65){disc=max(disc,radius(q,i));face=max(face,q.data[i]*side)}
   assert(disc>=last&&disc<rimStyles[rim].r-.03,rimStyles[rim].name+' rotor '+disc);last=disc;assert(face<.065,'rotor sits behind the spokes');
   const c=brakeCaliper(side,rimStyles[rim].r,brakes,'#cf483f',1.12);
   assert(c.data.every(Number.isFinite));let out=0,x=0;for(let i=0;i<c.data.length;i+=12){out=max(out,radius(c,i));x=max(x,c.data[i]*side)}
   assert(out<rimStyles[rim].r-.019,rimStyles[rim].name+' caliper touches the barrel '+out);assert(x<.083,'caliper clears the spokes');
   for(let i=0;i<c.data.length;i+=12)assert(abs(hypot(c.data[i+3],c.data[i+4],c.data[i+5])-1)<.01,'unit normal')
 }
}
for(const id of [0,11,13]){
 const t=standard(id),a=buildCar(id,t),b=buildCar(id,{...t,brakes:2});
 assert(b.frontCalipers[0].data.length>a.frontCalipers[0].data.length,'more pistons');
 const z=m=>m.data.reduce((s,v,i)=>i%12===2?s+v:s,0);assert(z(a.frontCalipers[1])>0&&z(a.rearCalipers[1])<0,'calipers face each other');
}
console.log('PASS rotors and calipers on',rimStyles.length,'rims, three brake levels, largest wheel',most,'triangles');
}`,env);
