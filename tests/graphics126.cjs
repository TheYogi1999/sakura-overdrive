// v126: fixed settings, presets, soft shadows, upscaling, ground cover.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
const load=save=>{const env=vm.createContext({console,assert,clockMs:()=>0,localStorage:{getItem(){return save?JSON.stringify(save):null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});for(const f of ['sim','race','replay','graphics','meadow','landscape','vehicles','camera'])vm.runInContext(read(f),env);return env};
// Saves from before are set to fixed once; a later own choice stays.
vm.runInContext(`assert.equal(profile.autoQuality,0);assert.equal(profile.turbo120,false);assert.equal(gfxLevel('shadowLevel'),3);assert.equal(gfxLevel('plantLevel'),3)`,load({credits:1,quality:3,autoQuality:2,turbo120:true,active:0,owned:[true,false,false],cars:[{},{},{}]}));
vm.runInContext(`assert.equal(profile.autoQuality,1);assert.equal(profile.shadowLevel,1);assert.equal(profile.reflectLevel,3)`,load({credits:1,quality:3,autoQuality:1,fixedGraphics:true,shadowLevel:1,reflectLevel:9,active:0,owned:[true,false,false],cars:[{},{},{}]}));
vm.runInContext(`assert.equal(profile.autoQuality,0);assert.equal(saveOK,true,'a fresh start reads without an error')`,load());
vm.runInContext(`assert.equal(saveOK,true,'saves are read to the end');assert.equal(profile.repairKits,3)`,load({credits:1,repairKits:9,active:0,owned:[true,false,false],cars:[{},{},{}]}));
const env=load();
vm.runInContext(`{
layoutWorld();
// Patches: finite, indices in range, near mesh richer than the far one.
for(let k=0;k<MEADOW_KINDS;k++){const [a,b]=[meadowPatch(k,false),meadowPatch(k,true)];
 for(const m of [a,b]){assert(m.data.every(Number.isFinite));const n=m.data.length/12;assert(n<65536&&m.indices.every(i=>i>=0&&i<n));for(let i=0;i<m.data.length;i+=12)assert(m.data[i+1]>=-.01&&m.data[i+1]<1.3&&hypot(m.data[i],m.data[i+2])<2)}
 assert(a.indices.length>b.indices.length*2,'far version '+k)}
// Packed scale and slope survive a 32 bit float.
for(const [s,x,z] of [[.5,-.7,.7],[1.2,.3,-.2],[1.7,.7,.7]]){const w=new Float32Array([meadowPack(s,x,z)])[0];assert(abs(.5+(w%64)*.02-s)<.011);assert(abs((floor(w/64)%64-32)*.025-x)<.013);assert(abs((floor(w/4096)-32)*.025-z)<.013)}
// Ground cover stays off roads, water and buildings, is repeatable and has both characters.
let n=0,flower=0,wild=0;for(let i=-22;i<22;i+=2)for(let j=-22;j<22;j+=2){const b=meadowBuild(i,j);assert.equal(b.kinds.length,MEADOW_KINDS);
 b.kinds.forEach((list,k)=>{for(let q=0;q<list.length;q+=4){const x=list[q],z=list[q+2];n++;assert.equal(surface(x,z),2);assert(!reservedLand(x,z,.35));const near=nearest(x,z);assert(!near.r||near.d>near.r.width+.35);if(k===1||k===2||k===5)flower++;if(k===3||k===4)wild++}})}
assert(n>3000,'plants '+n);assert(flower>n*.1&&wild>n*.1,'flowers '+flower+' wild '+wild);
assert.deepEqual([...meadowBuild(20,-30).kinds[0]],[...meadowBuild(20,-30).kinds[0]]);
meadowStream([0,0,0],66);assert(meadowBlocks.size>100);
// Shadow maps stay inside the limits of the graphics card.
const plan=sunShadowPlan(3,0,false,false,true,true,true),a=shadowAtlasLayout(8192,4096,1024,true,plan.vehicle,plan.far);assert(a.w<=8192&&a.h<=8192);assert.equal(a.sun,4096);
assert.equal(sunShadowPlan(3,0,false,false,true,true).vehicle,1024);
// Scene size: only smaller than the screen when asked for.
const size=(w,h,want)=>{sceneHeight=want;return Graphics.prototype.sceneSize.call({gl:{drawingBufferWidth:w,drawingBufferHeight:h},programs:{up:1}})};
var sceneHeight=0;assert.deepEqual([...size(3840,2160,1440)],[2560,1440]);assert.deepEqual([...size(3840,2160,0)],[3840,2160]);assert.deepEqual([...size(1920,1080,1440)],[1920,1080]);
console.log('PASS '+n+' patches: '+flower+' flowers, '+wild+' wild; fixed settings; scene size; shadow atlas');
}`,env);
const shader=read('graphics'),menu=read('menus');
for(const s of ['softShadowPCF','upscaleFragment','resizeReflections'])assert(shader.includes(s),s);
const sets=vm.runInNewContext('('+menu.match(/const graphicsPresets=(\[[\s\S]*?\]);/)[1]+')');assert.equal(sets.length,6);for(const q of sets)assert.deepEqual(Object.keys(q.set).sort(),Object.keys(sets[0].set).sort());
assert(html.indexOf('graphics.js')<html.indexOf('meadow.js')&&html.indexOf('meadow.js')<html.indexOf('camera.js'));
console.log('PASS presets, shaders and load order');
// v128: the running graphics test overrides levels without touching the save;
// blocks grown row by row equal those built in one go.
vm.runInContext(`{
profile.shadowLevel=3;graphicsTrial={shadowLevel:0};assert.equal(gfxLevel('shadowLevel'),0);assert.equal(profile.shadowLevel,3);graphicsTrial=null;assert.equal(gfxLevel('shadowLevel'),3);
const b=meadowStart(20,-30);let rows=0;while(b.i<MEADOW_SIDE){meadowRow(b);rows++}assert.equal(rows,MEADOW_SIDE);assert.deepEqual(meadowFinish(b).kinds.map(k=>[...k]),meadowBuild(20,-30).kinds.map(k=>[...k]));
let t=0;clockMs=()=>t+=.4;meadowReset();meadowEye=[0,0,0];assert.equal(meadowStream([0,0,0],58),false,'work stops at the time limit');assert(meadowBlocks.size<2);for(let i=0;i<4000&&!meadowStream([0,0,0],58);i++);assert(meadowBlocks.size>60);
}`,env);
// v129: features not in use are not part of the program at all.
vm.runInContext(`{
const strip=key=>{const on=new Set([...key].map(k=>solidParts[k])),out=[],stack=[];for(const line of worldFragment.split('\\n')){const m=/^\\s*#(ifdef|else|endif)\\s*(\\w*)/.exec(line);
 if(m?.[1]==='ifdef'&&Object.values(solidParts).includes(m[2]))stack.push(on.has(m[2]));else if(m?.[1]==='ifdef')stack.push(null);else if(m?.[1]==='else'&&stack.at(-1)!==null)stack.push(!stack.pop());else if(m?.[1]==='endif')stack.pop();else if(!stack.includes(false))out.push(line)}assert.equal(stack.length,0);return out.join('\\n')};
const base=strip(''),full=strip('GSMW');
for(const s of ['softShadowPCF','newWrap','coatTint','float smear=(.020','uniform float uStudio'])assert(!base.includes(s)&&full.includes(s),s);
assert(base.includes('#define uStudio 0.'));assert(solidSource('H','SM').startsWith('H#define SOFT_SHADOWS 1\\n#define FINE_MIRRORS 1\\n'));
profile.quality=3;profile.shadowLevel=profile.reflectLevel=3;assert.equal(solidVersion(false),'SM');assert.equal(solidVersion(true),'GSM');profile.shadowLevel=1;assert.equal(solidVersion(false),'M');
graphicsTrial={version:''};assert.equal(solidVersion(true),'G');assert.equal(solidVersion(false),'');
graphicsTrial={kept:{antialias:3}};profile.antialias=0;let written='';localStorage.setItem=(k,v)=>{written=v};saveGame();assert.equal(JSON.parse(written).antialias,3,'a running test is never saved');graphicsTrial=null;
}`,env);
console.log('PASS graphics test and row by row growth');
