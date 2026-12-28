const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>null,setItem(){}},document:{}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','graphics','vehicles'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
let live=new Set(),draws=[],active=0,fb=null,tex=null,complete=true,serial=0,dimensions=[];
const create=()=>{const v={id:++serial};live.add(v);return v};
const remove=v=>assert(live.delete(v),'no double deletion');
const bindings=new Map(),attachments=new Map();
const gl=new Proxy({FRAMEBUFFER_COMPLETE:1,TEXTURE0:100,createFramebuffer:create,createTexture:create,createRenderbuffer:create,deleteFramebuffer:remove,deleteTexture:remove,deleteRenderbuffer:remove,checkFramebufferStatus:()=>complete?1:0,bindFramebuffer(_,v){fb=v},activeTexture(v){active=v},bindTexture(_,v){bindings.set(active,v)},framebufferTexture2D(a,b,c,t){if(t)attachments.set(fb,t)},drawArrays(){if(fb)assert.notEqual(attachments.get(fb),bindings.get(106),'no render-target feedback');draws.push(fb)},viewport(a,b,w,h){dimensions.push([w,h])}},{get:(t,k)=>k in t?t[k]:()=>{}});
const gfx=Object.assign(Object.create(Graphics.prototype),{gl,programs:{aa:{p:{},uniforms:{}},bloom:{p:{},uniforms:{}}},surface:{surface:true}});
assert(gfx.beginAA(1,1200,720));assert.equal(live.size,3);
const post={bloomQuality:2,lens:[.1,0,0,0],optics:[.5,.5,0,0]};
gfx.finishAA(1,1200,720,[0,0,.5,.6],[.5,.5,7],0,post);
assert.equal(live.size,7);assert.equal(draws.length,4);assert.deepEqual(dimensions.slice(-2),[[300,180],[1200,720]]);assert.equal(fb,null);assert.equal(bindings.get(105),gfx.surface);assert.equal(active,100);
const old=serial;gfx.beginAA(1,1200,720);gfx.finishAA(1,1200,720,[0,0,.5,.6],[.5,.5,7],0,post);assert.equal(serial,old,'reuse bloom targets');
gfx.finishAA(1,1200,720,[0,0,.5,0]);assert.equal(live.size,3,'bloom releases when disabled');
complete=false;gfx.finishAA(1,1200,720,[0,0,.5,.6],[.5,.5,7],0,post);assert.equal(live.size,3,'incomplete bloom falls back safely');
const failed=serial;gfx.finishAA(1,1200,720,[0,0,.5,.6],[.5,.5,7],0,post);assert.equal(serial,failed);
complete=true;gfx.beginAA(1,1440,900);gfx.finishAA(1,1440,900,[0,0,.5,.6],[.5,.5,7],0,post);assert.equal(live.size,7);gfx.releaseAA();assert.equal(live.size,0);
console.log('PASS three-stage bloom, real reduced resolution, safe texture binding, reuse, cleanup and graceful failure');
gpu={upload:m=>m,remove(){}};
for(let id=0;id<models.length;id++){
 const a=buildCar(id,standard(id)),mats=new Set(a.body.data.filter((_,i)=>i%12===9));
 assert(mats.has(55)&&mats.has(56));assert(a.body.indices.length>9000);
 assert(a.frontCalipers.every(q=>q.data.every(Number.isFinite)));
 assert(a.body.data.every(Number.isFinite));
 const far=trafficCar(id,standard(id));assert(far.body.indices.length<a.body.indices.length*.20);
}
console.log('PASS all nine body styles, optical housings, mesh grilles, fixed brake calipers, low-LOD preservation');
`);
