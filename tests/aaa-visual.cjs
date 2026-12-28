const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert/strict');
const root=path.join(__dirname,'../dist'),env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},document:{}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(root,f+'.js'),'utf8'));
const image=fs.readFileSync(path.join(root,'assets/environment-materials.webp'));assert.equal(image.toString('ascii',0,4),'RIFF');assert.equal(image.toString('ascii',8,12),'WEBP');assert(image.length<1024*1024);
run(`
gpu={upload:m=>m,remove(){}};
let m=new Mesh(),l=new Mesh(),lights=[];
for(let tone=0;tone<4;tone++){
 const p={t:'tower',x:0,y:0,z:0,a:0,s:1,info:{w:15,h:23,l:14,tone,sign:0}};
 m=new Mesh();buildProp(m,p,l,lights);assert(m.data.every(Number.isFinite));
 const mats=new Set(m.data.filter((_,i)=>i%12===9));
 assert(mats.has(tone===2?50:tone===3?51:14));assert(mats.has(34));assert(mats.has(52));
}
layoutWorld();
const seg=roadSegments.find(s=>town(s.p.x,s.p.z)&&town(s.q.x,s.q.z)&&!s.r.highway&&!s.r.ground&&!s.r.circuit&&!s.junction&&!s.crosswalk);
assert(seg);m=new Mesh();buildRoads(m,{i:floor(seg.p.x/TILE),j:floor(seg.p.z/TILE),segments:[seg],roundabouts:[],lights:[]});
assert(m.data.some((v,i)=>i%12===9&&v===49));assert(m.data.every(Number.isFinite));
prepareExtras();assert(showFloor.data.some((v,i)=>i%12===9&&v===53));assert(studioCeiling.data.every(Number.isFinite));
const tyre=wheelGeometry(0,1);assert(tyre.data.some((v,i)=>i%12===9&&v===54));
console.log('PASS material atlas, four facade styles, urban curbs, studio floor/ceiling, detailed tyre');
let live=new Set(),alloc=()=>{let o={};live.add(o);return o},release=o=>{assert(live.delete(o))};
const gl=new Proxy({FRAMEBUFFER_COMPLETE:1,TEXTURE0:100,createFramebuffer:alloc,createTexture:alloc,createRenderbuffer:alloc,deleteFramebuffer:release,deleteTexture:release,deleteRenderbuffer:release,checkFramebufferStatus:()=>1},{get:(t,k)=>k in t?t[k]:()=>{}});
const gfx=Object.assign(Object.create(Graphics.prototype),{gl,programs:{aa:{p:{},uniforms:{}}},sceneDepthExtension:{}});
assert(gfx.beginAA(0,640,360,true,true));assert(gfx.aaDepthTex);assert.equal(live.size,3);
gfx.finishAA(0,640,360,[0,0,0,0],[.5,.5,6],.19);
assert(gfx.beginAA(0,640,360,true,true));assert.equal(live.size,3);
assert(gfx.beginAA(0,640,360,true,false));assert(!gfx.aaDepthTex&&gfx.aaDepth);
gfx.releaseAA();assert.equal(live.size,0);
console.log('PASS depth-based contact shading shares existing framebuffer and releases all buffers');
`);
