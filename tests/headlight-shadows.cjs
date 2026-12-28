const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
assert.equal(profile.headlightShadows,true);
assert.equal(headShadowPlan(.8,2,0).mode,2);
assert.equal(headShadowPlan(.8,1,1).mode,1);
assert.equal(headShadowPlan(.8,2,2).mode,1);
assert.equal(headShadowPlan(.8,2,3).mode,0);
assert.equal(headShadowPlan(0,2,0).mode,0);
assert.equal(headShadowPlan(1,3,0,false).mode,0);
for(const limit of [1024,2048,4096])for(const head of [0,256,384,768])for(const sun of [false,true]){
 const a=shadowAtlasLayout(limit,3072,head,sun);
 assert(a.w<=limit&&a.h<=limit&&a.h>0);
 assert(a.head*2<=a.w);assert(a.sun+a.head===a.h);
 if(!sun&&head)assert.equal(a.sun,0);
}
layoutWorld();newEvent(0);player.tune=standard(player.id);
const lamps=vehicleLightAnchors(player),c0=headShadowCamera(lamps.lights,2,0),c1=headShadowCamera(lamps.lights,2,1),mid=headShadowCamera(lamps.lights,1,0);
assert(hypot(...vsub(c0.eye,c1.eye))>.5);
assert(hypot(...vsub(mid.eye,c0.eye))<hypot(...vsub(c0.eye,c1.eye)));
for(const c of [c0,c1,mid]){
 const p=c.eye.map((v,i)=>v+c.dir[i]*20),uv=project(c.vp,p);
 assert(abs(uv[0]-.5)<.001&&abs(uv[1]-.5)<.001);
 assert(abs(uv[2]-20)<.001);
}
assert(headShadowBounds(0,-15,2,[0,1,0],[0,0,-1]));
assert(!headShadowBounds(0,20,2,[0,1,0],[0,0,-1]));
assert(!headShadowBounds(55,-15,2,[0,1,0],[0,0,-1]));
assert(!headShadowBounds(0,-90,2,[0,1,0],[0,0,-1]));
console.log('PASS physical per-lamp projectors, cone culling, adaptive policy and bounded atlas');
const live=new Set(),calls=[];let ok=true,failNext=0,fb=null;
const create=()=>{const obj={id:live.size+1};live.add(obj);return obj},remove=o=>assert(live.delete(o));
const gl=new Proxy({FRAMEBUFFER:1,FRAMEBUFFER_COMPLETE:2,SCISSOR_TEST:3,TEXTURE0:100,RENDERBUFFER:4,
 createTexture:create,createRenderbuffer:create,deleteTexture:remove,deleteRenderbuffer:remove,
 checkFramebufferStatus(){if(failNext>0){failNext--;return 0}return ok?2:0},bindFramebuffer(_,v){fb=v},viewport(...v){calls.push(['viewport',...v])},scissor(...v){calls.push(['scissor',...v])},enable(v){calls.push(['enable',v])},disable(v){calls.push(['disable',v])},clear(){calls.push(['clear'])}
},{get(t,k){return k in t?t[k]:()=>{}}});
const g=Object.assign(Object.create(Graphics.prototype),{gl,fbo:{},shadowLimit:4096,
 texture(w,h){assert(w<=4096&&h<=4096);return create()},use(type,u){assert.equal(type,'depth');assert(u.uDepthLinear>0);assert(u.uVP.every(Number.isFinite))}});
g.resizeShadow(2048,512,true);assert.equal(live.size,2);assert.deepEqual(g.shadowAtlas,{sun:2048,head:512,w:2048,h:2560});
g.resizeShadow(2048,512,true);assert.equal(live.size,2);
let casts=0;drawHeadlightCasters=(hero,eye,dir)=>{assert.equal(hero,player);assert.equal(eye.length,3);casts++};
const uniforms={uHeadMode:0};
assert(g.refreshHeadlightShadows(player,lamps,uniforms,2));assert.equal(casts,2);assert.equal(uniforms.uHeadMode,2);
assert(calls.some(v=>v.join(':')==='scissor:512:2048:512:512'));
assert.equal(fb,null);assert.deepEqual(calls.at(-1),['disable',3]);
wall+=.01;assert(g.refreshHeadlightShadows(player,lamps,uniforms,2));assert.equal(casts,2);
wall+=.05;assert(g.refreshHeadlightShadows(player,lamps,uniforms,2));assert.equal(casts,3);
wall+=.008;assert(g.refreshHeadlightShadows(player,lamps,uniforms,2));assert.equal(casts,4);
const shifted={lights:lamps.lights.map(l=>({...l,head:l.head.map((v,i)=>v+(i===0?10:0))}))};
assert(g.refreshHeadlightShadows(player,shifted,uniforms,2));assert.equal(casts,6);
assert(g.refreshHeadlightShadows(player,shifted,uniforms,1));assert.equal(casts,7);
assert.equal(uniforms.uHeadMode,1);
g.resizeShadow(1024,384,false);assert.equal(live.size,2);assert.equal(g.shadowAtlas.sun,0);assert.equal(g.shadowAtlas.w,768);
assert(g.headCache===null);assert(!g.refreshHeadlightShadows(player,lamps,{uHeadMode:0},0));
g.resizeShadow(1536,0,true);assert.equal(live.size,2);assert.equal(g.headSize,0);
failNext=1;g.resizeShadow(2048,512,true);assert.equal(g.headSize,0);assert.equal(g.canShadow,true);assert.equal(live.size,2);
const safe=g.depthTex;g.resizeShadow(2048,512,true);assert.equal(g.depthTex,safe);assert.equal(live.size,2);
console.log('PASS shared shadow atlas scissor isolation, two independent matrices, staggered reuse, teleport refresh and resource resize');
for(const source of ['headBeam(uHeadA,p,0.)','headBeamAir(uHeadA,qp,0.)','retroReturn(uHeadA,p,N,V,0.)','uShadowLayout.xy','headDepthTap'])assert(worldFragment.includes(source));
assert(depthFragment.includes('uDepthLinear/gl_FragCoord.w'));
console.log('PASS diffuse, specular, atmospheric and retro-reflector shadow paths; linear depth encoding');
`);
run(`
failNext=1;g.resizeShadow(3072,512,true,768,768);
assert(g.canShadow);assert.equal(g.shadowAtlas.vehicle,768);assert(!g.shadowAtlas.far);assert.equal(live.size,2);
const recovered=g.depthTex;g.resizeShadow(3072,512,true,768,768);assert.equal(g.depthTex,recovered);
failNext=2;g.resizeShadow(2048,384,true,512,768);
assert(g.canShadow);assert(!g.shadowAtlas.vehicle&&!g.shadowAtlas.far);assert.equal(live.size,2);
const fallback=g.depthTex;g.resizeShadow(2048,384,true,512,768);assert.equal(g.depthTex,fallback);
console.log('PASS optional sun extras recover vehicle-only first, then legacy shared atlas without repeated allocation');
`);
