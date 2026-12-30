// Gentle quality governor and the local graphics log.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const store={'sakura-gfx-run':JSON.stringify({t:1,x:'drive · Skala 100 %'}),'sakura-gfx-log':'[{"t":5,"k":"Alt","x":"<b>x"},{"bad":1}]'},listeners={};
const env=vm.createContext({console,assert,store,listeners,localStorage:{getItem:k=>store[k]??null,setItem(k,v){store[k]=v},removeItem(k){delete store[k]}},navigator:{userAgent:'Test'},innerWidth:800,innerHeight:400,devicePixelRatio:3,addEventListener(n,f){listeners[n]=f},document:{hidden:false,querySelector(){return null},addEventListener(n,f){listeners[n]=f},getElementById(){return {width:640,height:320,getContext(){return {}}}}},releaseKeys(){},showResults(){}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','diagnostics','effects'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
gpu=null;resizeGame=()=>{};stage='drive';player=spawn({x:0,z:0,a:0});opponents=[];
const play=(fps,s)=>{const f=typeof fps==='function'?fps:()=>fps;for(let t=0;t<s;){const dt=1/f();tuneFrameRate(dt,true);t+=dt}};
assert.equal(profile.autoQuality,0,'settings stay fixed by default');profile.autoQuality=1;initDiagnostics();
assert(gfxEntries.some(e=>e.k==='Absturz'),'unclean end is reported');assert(gfxEntries.some(e=>e.k==='Alt'));assert(!store['sakura-gfx-run']);
for(const mobile of [true,false])for(const q of [0,1,2,3]){
 mobilePerf=mobile;profile.quality=q;profile.turbo120=false;refreshHint=120;const base=mobile?1:0;
 // 70 FPS on a 120 Hz screen is fine and must not cost picture quality.
 resetPerformance();play(70,120);assert.equal(renderScale,1);assert.equal(renderBudget,base);
 // Short stutters are ignored.
 resetPerformance();play(60,10);play(30,1.5);play(60,10);assert.equal(renderScale,1,'short stutter');
 // Load that reacts to resolution settles above the floor and recovers later.
 resetPerformance();play(()=>min(60,46/renderScale**2),60);const lim=gentleLimits();
 assert(renderScale<1&&renderScale>=lim.scale-.001,q+' scale '+renderScale);assert(renderBudget<=lim.budget);
 play(60,240);assert.equal(renderScale,1,'recovers');assert.equal(renderBudget,base);
 // Fixed 38 FPS regardless of resolution: reducing does not help and is undone.
 resetPerformance();play(38,16);let seen=1;for(let i=0;i<40;i++){play(38,1);seen=min(seen,renderScale)}
 assert(gfxEntries.some(e=>/half nicht/.test(e.x)),'useless steps are reported');
 // Fixed mode never changes anything.
 profile.autoQuality=0;resetPerformance();play(20,60);assert.equal(renderScale,1);assert.equal(renderBudget,base);profile.autoQuality=1;
}
// Capped at 30 by the browser (energy saving): back at full quality while waiting.
mobilePerf=true;profile.quality=2;resetPerformance();let full=0;for(let i=0;i<300;i++){play(30,1);if(renderScale===1)full++}assert(full>230,'full quality most of the time '+full);
// Log: limited, text stays inert, report readable.
for(let i=0;i<900;i++)gfxLog('Test','Eintrag '+i);assert(gfxEntries.length<=GFX_LOG_MAX);
gfxLog('Gleich','a');gfxLog('Gleich','a');assert.equal(gfxEntries.at(-1).n,2);
const before=gfxEntries.length;for(let i=0;i<700;i++)gfxFrame(1/60,4,true);assert(gfxEntries.some(e=>e.k==='Messung'&&/60 FPS/.test(e.x)));gfxFrame(.4,300,true);assert.equal(gfxEntries.at(-1).k,'Ruckler');
listeners.error({message:'boom',filename:'https://x/y/game.js?v=1',lineno:7});assert(/boom @ game.js/.test(gfxEntries.at(-1).x));
const text=gfxReport();assert(/Grafik-Protokoll/.test(text)&&/Befund: /.test(text)&&/Programmfehler/.test(text));assert(text.length<60000,'length '+text.length);
let html='';showPop=(a,b)=>html=b;btn=()=>'';gfxEntries.push({t:1,k:'X',x:'<img onerror=1>'});graphicsLogPanel();assert(!html.includes('<img'));
listeners.pagehide();assert(!store['sakura-gfx-run']&&store['sakura-gfx-log']);
console.log('PASS gentle governor keeps quality, undoes useless steps; graphics log limited and readable');
}`,env);
