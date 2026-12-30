// v130: film looks, pressed grass, graphics test that always reports.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8');
const env=vm.createContext({console,assert,clockMs:()=>0,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
for(const f of ['sim','race','replay','graphics','meadow','landscape','vehicles','camera','tracks'])vm.runInContext(read(f),env);
vm.runInContext(`{
 // Pressed grass: two wheel lines with the driving direction and the time.
 const at=(x,z)=>{const i=floor(x/PRESS_CELL),j=floor(z/PRESS_CELL),t=pressTiles.get(floor(i/PRESS_TILE)+','+floor(j/PRESS_TILE));if(!t)return null;const o=((j-floor(j/PRESS_TILE)*PRESS_TILE)*PRESS_TILE+i-floor(i/PRESS_TILE)*PRESS_TILE)*4,d=t.data;return d[o]+d[o+1]?{x:(d[o]-128)/127,z:(d[o+1]-128)/127,t:(d[o+2]+d[o+3]*256)/20}:null};
 elapsedSim=100;pressLine(-20.1,-3,-10.1,-3,.35,1,0);
 let m=at(-15,-3);assert(m&&m.x>.98&&abs(m.z)<.02&&abs(m.t-100)<.06);assert.equal(at(-15,-1),null);assert.equal(pressTiles.size,2,'crosses a tile border');
 pressLine(-20,-3,-10,-3,.35,1,0,.5);assert(at(-15,-3).x>.98,'the underbody does not weaken a fresh wheel mark');
 elapsedSim=110;pressLine(-20,-3,-10,-3,.35,1,0,.5);assert(abs(at(-15,-3).x-.5)<.02);
 for(let i=0;i<PRESS_MAX+40;i++)pressLine(i*16+1,500,i*16+2,500,.3,1,0);assert(pressTiles.size<=PRESS_MAX,'bounded memory');
 // Upload: window follows the camera, only changes are sent, old trails go.
 let ups=0,whole=0;const g=new Proxy({texSubImage2D(){ups++},texImage2D(){whole++},createTexture:()=>({})},{get:(t,k)=>k in t?t[k]:/^[A-Z]/.test(k)?1:()=>{}});
 gpu={gl:g,grassPress:true};pressReset();assert.equal(pressTiles.size,0);pressLine(0,0,3,0,.3,1,0);
 assert.equal(pressUpload([0,2,0]),true);assert.equal(whole,1);const first=ups;assert(first>0&&first<=4);pressUpload([0,2,0]);assert.equal(ups,first,'nothing new, nothing sent');
 pressUpload([400,2,0]);const gone=ups;assert(gone>first,'left behind: cleared in the window');pressUpload([0,2,0]);assert(ups>gone,'still there on the way back');
 elapsedSim+=PRESS_LIFE+5;const old=ups;pressUpload([0,2,0]);assert.equal(pressTiles.size,0);assert(ups>old,'a recovered trail is removed');gpu=null;
 // A car leaves marks on grass only and none in the air.
 const flat=surface;let ground=2;surface=()=>ground;const v={id:0,tune:standard(0),spec:models[0],a:0,x:0,z:0,air:0};
 pressGrass(v);v.z=-2;pressGrass(v);assert(pressTiles.size>0);pressReset();v.air=1;v.z=-4;pressGrass(v);v.z=-6;pressGrass(v);assert.equal(pressTiles.size,0);
 v.air=0;ground=0;v.z=-8;pressGrass(v);v.z=-10;pressGrass(v);assert.equal(pressTiles.size,0);surface=flat;
}`,env);
// Looks: gold by day, cold by night, close to the paint in the garage.
const game=read('game'),look=vm.createContext({profile:{visualFilter:7},gpu:{},graphicsSafety:false,clamp:(x,a=0,b=1)=>Math.min(b,Math.max(a,x))});
vm.runInContext(game.match(/const visualFilterOptions=[\s\S]*?(?=function applyVisualFilter)/)[0]+';globalThis.names=visualFilterOptions;globalThis.css=visualFilterCSS;globalThis.values=filmLookValues',look);
assert.equal(look.names.length,look.css.length);assert.equal(look.names.length,10);
assert.deepEqual([...look.values(0,false)].slice(0,2),[1,0]);assert.deepEqual([...look.values(1,false)].slice(0,3),[0,1,0]);assert(look.values(0,true)[0]<.5);
look.profile.visualFilter=8;assert.equal(look.values(1,false)[0],1);look.profile.visualFilter=9;assert.equal(look.values(0,false)[1],1);look.profile.visualFilter=3;assert.deepEqual([...look.values(0,false)],[0,0,0,0]);
// The test reports each step at once, says why it stopped, restores settings.
const fx=read('effects'),notes=[];const t=vm.createContext({profile:{quality:2,antialias:3,visualFilter:7,rayTracing:true},gpu:{sceneSize:()=>[2560,1440],prepareSolid:()=>true},stage:'drive',menuBox:{hidden:true},graphicsTrial:null,round:Math.round,min:Math.min,max:Math.max,tip(){},closeDialog(){},cancelGameBenchmark(){},resizeGame(){},applyVisualFilter(){},solidVersion:()=>'SM',gfxNote:(k,x)=>notes.push(x),$:()=>({})});
vm.runInContext(fx.slice(fx.indexOf('const graphicsTests='),fx.indexOf('function cancelGameBenchmark(){'))+';globalThis.running=()=>!!graphicsTest',t);
vm.runInContext('startGraphicsTest();let now=1000;for(let i=0;i<900;i++)sampleGraphicsTest(now+=16,3)',t);
assert(notes.filter(x=>/ FPS · /.test(x)).length>=4,'results before the end');vm.runInContext('sampleGraphicsTest(now+=9000,3);',t);assert(t.running(),'a pause does not stop it');
vm.runInContext('menuBox.hidden=false;sampleGraphicsTest(now+=16,3)',t);assert(!t.running());assert(/abgebrochen bei Schritt \d+ von \d+ · Menü/.test(notes.at(-1)));
assert.deepEqual({...t.profile},{quality:2,antialias:3,visualFilter:7,rayTracing:true});assert.equal(t.graphicsTrial,null);
vm.runInContext('menuBox.hidden=true;startGraphicsTest();for(let i=0;i<6000&&running();i++)sampleGraphicsTest(now+=16,3)',t);assert(!t.running());assert(/^fertig · 12 Ergebnisse/.test(notes.at(-1)),notes.at(-1));assert.deepEqual({...t.profile},{quality:2,antialias:3,visualFilter:7,rayTracing:true});
// Shader versions are fetched in the background; until one is ready the
// nearest finished one keeps drawing, and no call waits for the driver.
vm.runInContext(`{
 let ready=false,link=true,made=0;const notes=[];gfxNote=undefined;
 const gl={getExtension:n=>n==='KHR_parallel_shader_compile'?{COMPLETION_STATUS_KHR:99}:null,createProgram:()=>({n:++made}),createShader:()=>({}),shaderSource(){},compileShader(){},attachShader(){},deleteShader(){},deleteProgram(){},bindAttribLocation(){},linkProgram(){},getUniformLocation:(p,n)=>n,
  getProgramParameter:(p,k)=>{if(k===99)return ready;assert(ready,'the link status is only asked for when finished');return link}};
 const G=Object.create(Graphics.prototype);Object.assign(G,{gl,programs:{solid:{p:'SM'}},solidPrograms:{SM:{p:'SM'}},solidHeader:'',grassPress:true,solidKey:'SM'});
 assert.equal(G.solidProgram().p,'SM');G.solidKey='M';assert.equal(G.solidProgram().p,'SM');assert.equal(G.solidProgram().p,'SM');assert.equal(made,1,'started once');
 ready=true;const m=G.solidProgram();assert.equal(m.p.n,1);assert.equal(m.uniforms.uPress,'uPress');assert.equal(G.solidProgram(),m);
 ready=false;G.solidKey='GSM';assert.equal(G.solidProgram(),G.programs.solid);link=false;ready=true;assert.equal(G.solidProgram(),G.programs.solid,'a version that does not link falls back');assert.equal(made,2);
}`.replace('gfxNote=undefined;',''),env);
// Frame rate in the settings.
const out={},rate=vm.createContext({round:Math.round,refreshHint:120,$:()=>out});vm.runInContext(game.match(/const previewRate=[\s\S]*?\n}\n/)[0]+'for(let t=1;t<2000;t+=10)samplePreviewRate(t)',rate);
assert.equal(out.textContent,'100 FPS · 10.0 ms');assert.equal(out.className,'mid');
console.log('PASS film looks, pressed grass and graphics test');
