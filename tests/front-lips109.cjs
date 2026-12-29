// Front lips: closed contact with the bumper on every car, clear of road and tyres.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
// Surface samples in 2 cm cells. Cells of the wing that cannot be reached from
// the bodywork through neighbouring cells belong to a floating part.
const S=.02,key=(x,y,z)=>x+','+y+','+z;
const cells=(m,use,box)=>{const D=m.data,I=m.indices,out=new Map,v=i=>[D[i*12],D[i*12+1],D[i*12+2]];
 for(let i=0;i<I.length;i+=3){if(!use(I[i]))continue;const a=v(I[i]),b=v(I[i+1]),c=v(I[i+2]);
  if(box&&(max(a[2],b[2],c[2])<box[0]||min(a[2],b[2],c[2])>box[1]))continue;
  const n=max(1,Math.ceil(max(hypot(...vsub(a,b)),hypot(...vsub(a,c)),hypot(...vsub(b,c)))/(S*.7)));
  for(let j=0;j<=n;j++)for(let k=0;k<=n-j;k++){const p=[0,1,2].map(q=>Math.floor((a[q]+(b[q]-a[q])*j/n+(c[q]-a[q])*k/n)/S));out.set(key(...p),p)}}
 return out};
let most=0,count=0;
for(let id=0;id<models.length;id++){
 const plain=buildCar(id,standard(id)),body=cells(plain.body,()=>true,[-9,-.6]);
 for(const splitter of [1,2])for(const splitterLength of [75,100,140]){
  const a=buildCar(id,{...standard(id),splitter,splitterLength}),r=a.modules.frontLip,name=models[id].name+' lip '+splitter+' length '+splitterLength,D=a.body.data;
  assert(r&&r.end>r.start,name+' missing');
  let back,half=0,low=9,high=0;for(let i=r.start*12;i<r.end*12;i+=12){assert(D.slice(i,i+12).every(Number.isFinite),name+' not finite');assert(abs(hypot(D[i+3],D[i+4],D[i+5])-1)<.002,name+' normal');half=max(half,abs(D[i]));low=min(low,D[i+1]);high=max(high,D[i+1])}
  assert(half<a.w*1.20,name+' too wide '+(half/a.w).toFixed(2));assert(low>.07&&high<.60,name+' height '+low.toFixed(3)+'..'+high.toFixed(3));const R=a.frontWheelRadius;back=9;for(let i=r.start*12;i<r.end*12;i+=12)back=min(back,hypot(D[i+2]+a.wb,D[i+1]-R)-R);assert(back>0,name+' '+back.toFixed(3)+' reaches into the front tyre');
  const part=cells(a.body,i=>i>=r.start&&i<r.end),seen=new Set,open=[];
  const around=(p,f)=>{for(let x=-1;x<2;x++)for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)f([p[0]+x,p[1]+y,p[2]+z])};
  let left=0,right=0;
  for(const [k,p] of part){let hit=false;around(p,q=>{hit=hit||body.has(key(...q))});if(hit){seen.add(k);open.push(p);p[0]<0?left++:right++}}
  assert(left&&right,name+' touches the car on one side only');
  while(open.length)around(open.pop(),q=>{const k=key(...q);if(part.has(k)&&!seen.has(k)){seen.add(k);open.push(q)}});
  assert(seen.size>=part.size*.995,name+' floats: '+(part.size-seen.size)+' of '+part.size+' cells');
  most=max(most,r.end-r.start);count++
 }
}
console.log('PASS '+count+' front lips on '+models.length+' cars: attached to the body on both sides, nothing floating, unit normals; largest '+most+' vertices');
}`,env);
