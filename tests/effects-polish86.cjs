// Smoke billboards must match the original per-particle quad construction, and
// the title artwork, dithering and headlight cutoff must stay wired up.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const dist=path.join(__dirname,'../dist'),read=f=>fs.readFileSync(path.join(dist,f),'utf8');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])vm.runInContext(read(f+'.js'),env,{filename:f});
vm.runInContext(`
gpu={gl:new Proxy({},{get:()=>()=>{}}),upload:m=>m,remove(){},draw(){},vp:ID};
layoutWorld();newEvent(0);const cam={eye:[player.x+4,player.y+3,player.z+7],target:[player.x,player.y+1,player.z]};
debris=Array.from({length:90},(_,i)=>({p:[player.x+sin(i*2.1)*9,player.y+.2+i*.03,player.z+cos(i*1.7)*9],c:i%2?'cbd0db':'c3a182',t:.01*i,l:1.4,r:.3+.002*i,phase:i,turn:i%3-1,power:.7,tyre:i%4===0}));
function reference(){
 const forward=norm(vsub(cam.target,cam.eye)),right=norm(cross(forward,up)),vertical=norm(cross(right,forward)),m=new Mesh();
 const list=debris.concat(contactTyreDust(player)).map(p=>({p,d:vdot(vsub(p.p,cam.eye),forward)})).filter(o=>o.d>.15&&o.d<110).sort((a,b)=>b.d-a.d);
 for(const {p:o} of list){
  const t=o.t/o.l,fade=o.contactAlpha??(clamp((1-t)*1.65)*clamp((o.tyre?.57:.20)+o.t*4)),s=o.r*(1+3.5*t),ph=o.phase+o.t*o.turn,ca=cos(ph),sa=sin(ph);
  const r=right.map((v,i)=>v*ca+vertical[i]*sa),u=right.map((v,i)=>-v*sa+vertical[i]*ca),pt=(a,b)=>o.p.map((v,i)=>v+s*(r[i]*a+u[i]*b));
  m.quad(pt(-1,-1),pt(1,-1),pt(1,1),pt(-1,1),o.c,31+.44*fade*(.5+.5*o.power))
 }
 return m
}
let sent=null;gpu.updateDynamic=m=>(sent={data:Array.from(m.data.view()),indices:Array.from(m.indices.view())});
for(let pass=0;pass<2;pass++){
 const expected=reference();drawSmoke(cam);
 assert(expected.indices.length>200);assert.deepEqual(sent.indices,expected.indices);assert.equal(sent.data.length,expected.data.length);
 for(let i=0;i<sent.data.length;i++)assert(abs(sent.data[i]-expected.data[i])<=2e-4*max(1,abs(expected.data[i])*.01),'vertex component '+i);
 debris=debris.slice(0,60);
}
assert(smokePool.every(q=>q.p===null),'pooled records release particles');
assert(worldFragment.includes('result+=ditherNoise')&&skyFragment.includes('sky+=ditherNoise'));
const cut=/smoothstep\\(\\.48\\+reach\\*(\\.\\d+),1\\.1\\+reach\\*(\\.\\d+)/.exec(worldFragment).slice(1).map(Number);
const flat=r=>{const x=clamp((-.6+.1*r-.48-r*cut[0])/(.62+r*(cut[1]-cut[0])));return 1-x*x*(3-2*x)};
assert(flat(28)>.6,'low beam still reaches a flat road at 28 m');assert(flat(55)<.4,'far road stays dark');
`,env);
for(const f of ['index.html','style.css'])for(const [,asset] of read(f).matchAll(/(assets\/pass\.\w+)/g))assert(fs.statSync(path.join(dist,asset)).size<600000);
console.log('PASS smoke geometry identical to reference, pooled records, dithering, low-beam reach and compact title artwork');
