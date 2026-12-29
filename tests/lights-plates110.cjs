// Headlights: every pattern on every car. Number plates: readable and uncovered.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
const sound=(D,from,to,name)=>{for(let i=from;i<to;i+=12){assert(D.slice(i,i+12).every(Number.isFinite),name+' not finite');assert(abs(hypot(D[i+3],D[i+4],D[i+5])-1)<.002,name+' normal')}};
let most=0,lamps=0;
for(let id=0;id<models.length;id++)for(let headlight=0;headlight<16;headlight++)for(const more of [{},{lampSize:tuneRanges.lampSize.max,lampTint:headlight%5},{lampSize:tuneRanges.lampSize.min,popupMode:1}]){
 const a=buildCar(id,{...standard(id),headlight,...more}),r=a.modules.headlights,D=a.body.data,name=models[id].name+' lamp '+headlight+JSON.stringify(more);
 sound(D,r.start*12,r.end*12,name);
 const lit=[0,0];for(let i=r.start*12;i<r.end*12;i+=12){assert(abs(D[i])<a.w*1.01,name+' stands out');if(D[i+9]===12)lit[D[i]<0?0:1]++}
 assert(lit[0]>10&&lit[0]===lit[1],name+' light '+lit);
 for(const side of [-1,1]){const e=a.frontEmitters.filter(e=>e.side===side);assert(e.length&&e.length<=10,name+' emitters '+e.length)}
 most=max(most,r.end-r.start);lamps++
}
const ray=(m,x,y,d)=>{let best=-9;const D=m.data,I=m.indices;for(let i=0;i<I.length;i+=3){const [a,b,c]=[0,1,2].map(k=>{const j=I[i+k]*12;return [D[j],D[j+1],D[j+2]]});const q=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);if(abs(q)<1e-9)continue;const u=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/q,v=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/q;if(u<0||v<0||u+v>1)continue;best=max(best,d*(a[2]+u*(b[2]-a[2])+v*(c[2]-a[2])))}return best};

let plates=0;
for(let id=0;id<models.length;id++)for(const kit of [0,8,13])for(const rearLip of [0,4]){
 const t={...standard(id),kit,rearLip,splitter:kit?2:0},a=buildCar(id,t),p=numberPlateMesh({id,tune:t},a);sound(p.data,0,p.data.length,'plate');
 for(const d of [-1,1]){const y0=(d<0?.40:a.plateY??.475)+.004;for(const x of [-.17,-.05,.05,.17])for(const y of [-.08,-.03,.03,.08])assert(ray(p,x,y0+y,d)>ray(a.body,x,y0+y,d)+.001,models[id].name+' kit '+kit+(d<0?' front':' rear')+' plate covered at '+x+','+y)}
 plates++
}
// Every allowed character has its own strokes and long texts stay on the plate.
const seen=new Set;for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'){const k=JSON.stringify(plateFont[c]);assert(plateFont[c],c);assert(c==='O'||c==='0'||!seen.has(k),c+' not unique');seen.add(k)}
const car=buildCar(0,standard(0));for(const plateText of ['W','SAKURA 7','MMMMMMMM','A-B-C-D1']){const m=numberPlateMesh({id:0,tune:{...standard(0),plateText}},car);for(let i=0;i<m.data.length;i+=12)assert(abs(m.data[i])<.199,plateText+' too wide')}
console.log('PASS '+lamps+' headlights (largest pair '+most+' vertices), '+plates+' uncovered plate pairs, complete plate alphabet');
}`,env);
