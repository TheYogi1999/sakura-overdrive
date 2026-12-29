// Pop-up lamps fit the bonnet; auxiliary lamps leave the number plate free.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
const part=(a,name)=>{const r=a.modules[name],out=[];if(r)for(let i=r.start;i<r.end;i++)out.push(a.body.data.slice(i*12,i*12+10));return out};
for(let id=0;id<models.length;id++){
 const base=standard(id);
 for(const mode of [14,15,16]){
   const open=buildCar(id,{...base,headlight:mode}),closed=buildCar(id,{...base,headlight:mode,popupMode:1});
   const up=part(open,'headlights'),down=part(closed,'headlights'),top=l=>max(...l.map(p=>p[1]));
   assert(top(up)-top(down)>.045,models[id].name+' '+mode+' rises '+(top(up)-top(down)));
   assert(top(up)-top(down)<.24);assert(up.filter(p=>p[9]===8).length>100,'painted shell');
   for(const p of [...up,...down])assert(abs(p[0])<open.w+.03,models[id].name+' lamp beyond the body '+p[0]);
 }
 for(const n of [1,2,3]){
   const a=buildCar(id,{...base,rallyLights:n}),lamps=part(a,'auxLights'),low=min(...lamps.filter(p=>p[9]===12||p[9]===10).map(p=>p[1]));
   assert(low>.485,models[id].name+' covers the plate '+low);assert.equal(a.frontEmitters.length-buildCar(id,base).frontEmitters.length,n*2)
 }
 for(const n of [1,2,3]){const lamps=part(buildCar(id,{...base,roofLights:n}),'auxLights'),roof=buildCar(id,base).roof;assert(min(...lamps.map(p=>p[1]))<roof&&max(...lamps.map(p=>p[1]))<roof+.27,'roof lights are attached')}
}
console.log('PASS pop-up shells on every car, free number plates, attached roof lights');
}`,env);
