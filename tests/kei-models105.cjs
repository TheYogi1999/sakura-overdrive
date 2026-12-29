// Kei cars: closed bodywork, covered wheel houses and tyres under the arches.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
// First hit of an axis-aligned ray with the body triangles.
const ray=(m,o,d)=>{let best=Infinity;const D=m.data,I=m.indices,v=i=>[D[i*12],D[i*12+1],D[i*12+2]];
 for(let i=0;i<I.length;i+=3){const a=v(I[i]),e=vsub(v(I[i+1]),a),f=vsub(v(I[i+2]),a),p=cross(d,f),k=e[0]*p[0]+e[1]*p[1]+e[2]*p[2];if(abs(k)<1e-9)continue;
  const s=vsub(o,a),u=(s[0]*p[0]+s[1]*p[1]+s[2]*p[2])/k;if(u<-1e-4||u>1.0001)continue;const q=cross(s,e),w=(d[0]*q[0]+d[1]*q[1]+d[2]*q[2])/k;if(w<-1e-4||u+w>1.0001)continue;const h=(f[0]*q[0]+f[1]*q[1]+f[2]*q[2])/k;if(h>0)best=min(best,h)}return best};
for(let id=10;id<models.length;id++)for(const low of id>=12?[false,true]:[false])for(const kit of low?[0]:[0,8]){
 const t={...standard(id),kit},a=low?trafficCar(id,t):buildCar(id,t),name=models[id].name+(low?' low':'')+' kit '+kit;
 const reach=a.wheels[1].data.reduce((r,x,i)=>i%12===0?max(r,abs(x)):r,0),outer=a.frontHalf+reach;
 assert(outer<a.w+.012,name+' tyre stands out '+(outer-a.w).toFixed(3));
 for(const side of [-1,1])for(const axle of [-1,1])for(const dz of [-.16,0,.16]){
   // Look through the slot above the tyre: the wheel house must stop the view.
   const y=a.wheelRadius*2+.018-(dz?.035:0),hit=ray(a.body,[side*2,y,axle*a.wb+dz],[-side,0,0]);
   assert(hit<2-.12,name+' open above the wheel '+[side,axle,dz,hit])
 }
 if(id>=12){
   // Closed front: cowl, corners and doors form one surface.
   for(const x of [-.5,-.2,0,.2,.5])for(const dz of [.10,.16,.20]){const y=3-ray(a.body,[x,3,a.nose+dz+.12*abs(x)**4],[0,-1,0]);assert(y>.88&&y<1.12,name+' hole in the cowl '+[x,dz,y])}
   for(const side of [-1,1])for(let z=a.nose+.16;z<-.30;z+=.08)for(const y of [.70,.86])assert(abs(2-ray(a.body,[side*2,y,z],[-side,0,0])-a.w)<.07+kit*.02,name+' hole in the door '+[side,z,y]);
   for(const y of [.30,.40,.55,.70,.85])for(const x of [-.66,-.4,0,.4,.66])assert(ray(a.body,[x,y,-4],[0,0,1])<4+a.nose+.16,name+' hole in the front '+[x,y])
 }
}
console.log('PASS kei bodies are closed, wheel houses covered, tyres inside the arches');
}`,env);
