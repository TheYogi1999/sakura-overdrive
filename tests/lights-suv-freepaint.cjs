const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0,1);
gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};
for(let id=0;id<models.length;id++){
 const counts=new Set();
 for(let kit=0;kit<kitExtra.length;kit++){
   const t={...standard(id),kit},a=buildCar(id,t);
   assert(a.lampAnchors.every(p=>p&&p.every(Number.isFinite)));assert(a.tailAnchors.every(p=>p&&p.every(Number.isFinite)));
   counts.add(a.body.indices.length);
   const v=spawn({x:0,z:0,a:0},id,t);v.tune=t;v.body=a;v.showroom=true;
   const before=vehicleLightAnchors(v,a);v.damage=.9;const after=vehicleLightAnchors(v,a);
   for(let j=0;j<2;j++){assert(hypot(...after.lights[j].head.map((x,i)=>x-before.lights[j].head[i]))>.28);assert(after.lights[j].strength<before.lights[j].strength);assert(after.lights[j].tail.every(Number.isFinite));}
 }
 assert(counts.size>=8,'kits must change the mesh');
}
console.log('PASS all '+models.length*kitExtra.length+' car/bodykit combinations, deformed physical lamp anchors');
const m=new Mesh();buildProp(m,{t:'roadSign',x:0,y:0,z:0,a:0,s:1,info:{variant:0}},new Mesh(),[]);
assert(m.data.some((x,i)=>i%12===9&&x===58));assert(m.data.some((x,i)=>i%12===9&&x===59));
assert(worldFragment.includes('retroReturn(uHeadA,p,N,V,0.)'));
console.log('PASS reflective sign surface and optical return shader');
race.wanted=6;markSeen(race,player);opponents=[];reinforcements();assert(opponents.some(v=>v.heavyPolice));
const suv=opponents[0],a=carAssets(suv);assert(a.roof>1.9&&a.wheelRadius>.4&&a.rollHull.length>0);assert.equal(suv.maxIntegrity,policeClasses[suv.copClass].hp);assert(suv.maxIntegrity>235);
for(let i=0;i<120;i++)updateHelicopter(1/120);
assert(helicopter.y>height(helicopter.x,helicopter.z)+20);assert(dist2(helicopter,player)<150);
assert(helicopter.rotor!==0);assert(renderHelicopter.toString().includes('430'));
console.log('PASS tier-six heavy SUV mesh and visible high-altitude helicopter');
const q={zone:0,color:'#ff3333',size:12,erase:false,points:[[200,500],[800,500]]};
const z={...q,zone:2,color:'#33ff55'};
const strokes=normalizeFreePaint([q,z]),pixels=cachedPaintAtlas(strokes);
assert.equal(cachedPaintAtlas(strokes),pixels);
let side=samplePaintAtlas(pixels,{zone:0,u:.5,v:.49}),top=samplePaintAtlas(pixels,{zone:2,u:.5,v:.49});
assert(side[0]>.9&&side[1]<.3&&side[3]>.9);assert(top[1]>.9&&top[3]>.9);
assert.equal(samplePaintAtlas(pixels,{zone:1,u:.5,v:.49})[3],0);
const erased=paintAtlasPixels([...strokes,{...q,erase:true}]);
assert(samplePaintAtlas(erased,{zone:0,u:.5,v:.49})[3]<.1);assert(samplePaintAtlas(erased,{zone:2,u:.5,v:.49})[3]>.9);
assert.equal(paintPanelUV([-1,.7,0],[-1,0,0],[1,-2,2,1.4]).zone,0);
assert.equal(paintPanelUV([1,.7,0],[1,0,0],[1,-2,2,1.4]).zone,1);
assert.equal(paintPanelUV([0,1.4,0],[0,1,0],[1,-2,2,1.4]).zone,2);
assert.equal(paintPanelUV([0,.6,-2],[0,0,-1],[1,-2,2,1.4]).zone,3);
assert.equal(paintPanelUV([0,.6,2],[0,0,1],[1,-2,2,1.4]).zone,4);
let uploads=0;const g=Object.create(Graphics.prototype);
g.gl={uniform1f(){},activeTexture(){},bindTexture(){},texImage2D(){uploads++},texParameteri(){},uniform4fv(){}};g.loc={uFreePaintOn:1,uPaintSize:2};g.freePaintTex={};stage='drive';
for(let i=0;i<120;i++)g.bindFreePaint(strokes,a);assert.equal(uploads,1);
console.log('PASS five UV projections, brush/eraser zone isolation, atlas cached across 120 frames');
`);
