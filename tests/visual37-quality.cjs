const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0);gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};
for(let id=0;id<models.length;id++){
 const a=buildCar(id,{...standard(id),kit:0}),t=buildCar(id,{...standard(id),kit:7,bodyWidth:110});
 const c=trafficCar(id,standard(id));
 assert(a.body.data.length>c.body.data.length*3);
 assert(a.body.data.some((v,i)=>i%12===9&&v===9));
 assert(t.body.data.every(Number.isFinite));
 for(let i=0;i<a.body.data.length;i+=12){
   const n=hypot(...a.body.data.slice(i+3,i+6));assert(n===0||abs(n-1)<.006);
 }
}
const rim=wheelGeometry(0,1);assert(rim.data.some((v,i)=>i%12===9&&v===65));
for(let k=3;k<TREE_KINDS;k++){let a=pineMesh(k,0),b=pineMesh(k,1);assert(a.data.some((v,i)=>i%12===9&&v===68));assert(b.data.some((v,i)=>i%12===9&&v===68))}
let streamVertices=0,rocks=0;
for(let tile of worldTiles.values()){
 const m=new Mesh();buildCreek(m,tile);assert(m.data.every(Number.isFinite));
 for(let i=0;i<m.data.length;i+=12){
   const [x,y,z]=m.data.slice(i,i+3),mat=m.data[i+9];
   if(mat===67){assert(y>=terrainMeshHeight(x,z)-1e-5);assert(y-terrainMeshHeight(x,z)<2.0);streamVertices++;const n=nearest(x,z);assert(!n.r||n.d>n.r.width+4||(n.r.bridge&&(n.d>n.r.bridge.width||driveHeight(x,z)>y+1)),'stream may pass beneath an elevated bridge only')}
   if(mat===66)rocks++;
 }
}
assert(streamVertices>1500&&rocks>100);assert(creekAt(505,-650).d<.001);assert(creekAt(0,0)===null);
console.log('PASS all twelve rounded cabins and valid normals, original tuner components, rotor materials, conifer sprays, terrain-aligned Fuji creek and banks clear of roads');
assert(sceneExposureTarget(1,0,0,0,{rain:0,fog:0},false)<0);assert(sceneExposureTarget(0,0,1,0,{rain:0},false)<.07);
assert(sceneExposureTarget(0,0,1,1,{fog:.3},false)>.18);assert(exposureEase(0,.3,.04)<.03);
assert(worldFragment.includes('ggxLight')&&worldFragment.includes('cloudShadow')&&worldFragment.includes('asphaltUV'));
const camMeta={eye:[1,2,3],heading:[0,0,-1],fov:.85,shift:0,shiftY:0,ratio:16/9,quality:2,budget:0,stage:'drive',id:0,wall:1};
assert(temporalCameraStable(camMeta,{...camMeta,wall:1.016}));
for(const changed of [{eye:[1.02,2,3]},{heading:[.01,0,-.99995]},{ratio:1.7},{fov:.86},{stage:'garage'},{quality:1},{budget:1},{wall:1.2}])
 assert(!temporalCameraStable(camMeta,{...camMeta,...changed}));
assert(Graphics.prototype.drawScene.toString().includes('uniforms.uHDRScene=0'));
assert(Graphics.prototype.drawScene.toString().includes("hero.speed||0)<.22"));
assert(!aaFragment.includes('uPreviousVP')&&aaFragment.includes('temporalResolve')&&aaFragment.includes('contactOcclusion'));
let live=new Set(),serial=0,fb,complete=true,failCopy=false,copies=0;
const create=()=>{const p={n:++serial};live.add(p);return p},remove=p=>assert(live.delete(p),'double delete');
const gl=new Proxy({FRAMEBUFFER:1,FRAMEBUFFER_COMPLETE:2,TEXTURE0:100,TEXTURE_2D:3,UNSIGNED_INT:5125,UNSIGNED_SHORT:5123,
 createTexture:create,createFramebuffer:create,createRenderbuffer:create,deleteTexture:remove,deleteFramebuffer:remove,deleteRenderbuffer:remove,
 checkFramebufferStatus(){return complete?2:0},bindFramebuffer(_,p){fb=p},copyTexSubImage2D(){if(failCopy)throw Error('copy');copies++}
},{get(t,k){return k in t?t[k]:()=>{}}});
const g=Object.assign(Object.create(Graphics.prototype),{gl,programs:{aa:{p:{},uniforms:{}}},sceneDepthExtension:{}});
gpu=g;profile.antialias=4;renderBudget=0;assert.equal(activeAA(),3);renderBudget=2;assert.equal(activeAA(),2);renderBudget=0;
assert(g.beginAA(3,640,360,true,true));assert.equal(live.size,3);const first=g.aaFbo;
assert(g.prepareTemporal(640,360));assert.equal(live.size,4);assert.equal(g.aaFbo,first);
assert(g.rememberTemporal(640,360,{stage:'drive'}));assert.equal(copies,1);assert.equal(fb,null);
assert(g.beginAA(3,640,360,true,true));assert(g.prepareTemporal(640,360));assert.equal(g.aaFbo,first);assert.equal(g.aaHistory.meta.stage,'drive');assert.equal(live.size,4);
g.releaseTemporal();assert.equal(live.size,3);
g.releaseAA();assert.equal(live.size,0);
assert(g.beginAA(3,640,360,true,true));assert(g.prepareTemporal(640,360));failCopy=true;assert(!g.rememberTemporal(640,360,{}));assert.equal(live.size,3);assert.equal(fb,null);assert(!g.prepareTemporal(640,360));g.releaseAA();assert.equal(live.size,0);
console.log('PASS fixed-framebuffer temporal history copy, depth allocation and safe failure cleanup; adaptive quality, mild exposure and normal-based contact shading');
`);
