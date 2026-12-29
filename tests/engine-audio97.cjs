// Validate the shipped original audition derivatives and the bounded, RPM-driven mixer.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.join(__dirname,'../dist');
const param=()=>({value:0,setTargetAtTime(v){assert(Number.isFinite(v),'finite audio parameter');this.value=v}});
let sources=0,stops=0,requests=[],failFamily=null;
class Audio{
 constructor(){this.currentTime=1;this.destination={};this.state='running'}
 createGain(){return {gain:param(),connect(){},disconnect(){}}}
 createBufferSource(){sources++;return {playbackRate:param(),connect(){},disconnect(){this.disconnected=true},start(at,offset){this.offset=offset},stop(at){stops++;this.stopAt=at}}}
 createBiquadFilter(){return {frequency:param(),Q:param(),connect(){},disconnect(){}}}
 async decodeAudioData(bytes){const b=Buffer.from(bytes);return {duration:b.readUInt32LE(40)/64000}}
}
const fetch=async url=>{
 requests.push(url);const file=url.split('?')[0];if(failFamily&&file.endsWith('/'+failFamily+'.wav'))return {ok:false};
 const b=fs.readFileSync(path.join(dir,file));return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
};
const env=vm.createContext({assert,console,fetch,window:{AudioContext:Audio},document:{hidden:false,getElementById(){return {getContext(){return {}}}}},localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},tip(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(dir,f+'.js'),'utf8'));
const banks=JSON.parse(run('JSON.stringify(playerEngineBanks)'));
let bytes=0;
for(const [family,bounds] of Object.entries(banks)){
 const b=fs.readFileSync(path.join(dir,'assets/engine-banks',family+'.wav'));bytes+=b.length;
 assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');assert.equal(b.readUInt16LE(20),1);assert.equal(b.readUInt16LE(22),1);assert.equal(b.readUInt32LE(24),32000);assert.equal(b.readUInt16LE(34),16);
 assert.equal(b.toString('ascii',36,40),'data');assert.equal(b.readUInt32LE(40)/2,bounds[3]);
 for(let i=0;i<3;i++){
   const start=bounds[i],end=bounds[i+1];assert(end-start>32000*.23);
   let sum=0,peak=0;for(let j=start;j<end;j++){const x=b.readInt16LE(44+2*j)/32768;sum+=x*x;peak=Math.max(peak,Math.abs(x))}
   assert(Math.sqrt(sum/(end-start))>=.075,'audible layer');assert(peak<.85,'headroom');
   assert(Math.abs(b.readInt16LE(44+2*start)-b.readInt16LE(44+2*(end-1)))<=2,'seam continuity')
 }
}
assert(bytes<1100000,'compact audio atlas payload');
(async()=>{
 run(`
   soundCtx=new window.AudioContext();stage='drive';profile.sound=true;player=spawn({x:0,z:450,a:0},9,standard(9));player.throttle=.8;
   assert.equal(playerEngineFamily(9,standard(9)),'v8');assert.equal(playerEngineFamily(7,standard(7)),'boxer');assert.equal(playerEngineFamily(0,standard(0)),'i6');
   assert.equal(playerEngineFamily(10,standard(10)),null);assert.equal(playerEngineFamily(10,{engineSwap:3}),'v8');
   for(let i=1;i<5;i++)assert.equal(playerEngineFamily(9,{engineSwap:i}),['i4','i6','v8','rotary'][i-1]);
   for(let r=.08;r<=1;r+=.01){const w=engineBankWeights(r);assert(abs(w.reduce((a,b)=>a+b*b,0)-1)<1e-8);assert(w.every(n=>n>=0&&n<=1))}
   // Exercise the actual game mixer before and after the asynchronous bank load.
   for(const i of [0,8])loops[i]={gain:soundCtx.createGain(),node:{playbackRate:soundCtx.createGain().gain}};
   audioMix({});assert.equal(activePlayerEngine,null);
   let oldMotorLevel=loops[0].gain.gain.value,oldLoadLevel=loops[8].gain.gain.value;
   assert(oldMotorLevel>0&&oldLoadLevel>0);mixPlayerEngine(player,true,1,.8,1,1);
 `);
 await run("engineBankCache.get('v8').promise");
 assert.equal(requests.length,1);assert.equal(sources,0,'no nodes until actual driving mix');
 run(`
   audioMix({});assert(activePlayerEngine.master.gain.value>0);
   assert(loops[0].gain.gain.value<oldMotorLevel*.3);assert(loops[8].gain.gain.value<oldLoadLevel*.5);
   assert.equal(activePlayerEngine.family,'v8');
   assert.equal(activePlayerEngine.layers.length,3);assert(activePlayerEngine.layers.every(l=>l.node.loop&&l.node.offset===l.node.loopStart&&l.node.loopEnd>l.node.loopStart));
   for(let k=0;k<3;k++){player.rpm=engineRpmBands[k];mixPlayerEngine(player,true,1,.8,1,1);assert(activePlayerEngine.layers[k].gain.gain.value>.999);assert(abs(activePlayerEngine.layers[k].node.playbackRate.value-1)<1e-8)}
   player.rpm=.8;mixPlayerEngine(player,true,1,.9,1,1);const full=activePlayerEngine.master.gain.value,open=activePlayerEngine.filter.frequency.value;
   mixPlayerEngine(player,true,1,.1,1,1);assert(activePlayerEngine.master.gain.value<full);
   mixPlayerEngine(player,true,1,.9,.44,1);assert(activePlayerEngine.master.gain.value<full*.5);
   mixPlayerEngine(player,true,1,.9,1,.5);assert(activePlayerEngine.master.gain.value<full*.55);
   cameraMode=3;mixPlayerEngine(player,true,1,.9,1,1);assert(activePlayerEngine.filter.frequency.value<open*.7);cameraMode=0;
   for(let i=0;i<300;i++){player.rpm=.14+.84*(i%100)/100;mixPlayerEngine(player,true,1+i*.04,.7,1,1)}
   mixPlayerEngine(player,false,15,.8,1,1);assert.equal(activePlayerEngine.master.gain.value,0);
 `);
 assert.equal(sources,3);assert.equal(requests.length,1);
 run(`
   player.tune={...standard(9),engineSwap:2};
   assert.equal(mixPlayerEngine(player,true,16,.8,1,1),0);assert.equal(activePlayerEngine,null);assert(retiringPlayerEngine.layers.every(l=>l.node.stopAt>16));
 `);
 assert.equal(stops,3);await run("engineBankCache.get('i6').promise");
 run(`
   for(const layer of retiringPlayerEngine.layers)layer.node.onended();
   assert.equal(retiringPlayerEngine,null);
   assert(mixPlayerEngine(player,true,17,.7,1,1)>.7);assert.equal(activePlayerEngine.family,'i6');
 `);
 assert.equal(sources,6);
 failFamily='rotary';run("player.tune.engineSwap=4;mixPlayerEngine(player,true,18,.8,1,1)");
 await run("engineBankCache.get('rotary').promise");
 const n=requests.length;
 run(`assert(engineBankCache.get('rotary').failed);for(let i=0;i<20;i++)assert.equal(mixPlayerEngine(player,true,18+i*.05,.8,1,1),0);audioMix({});assert(loops[0].gain.gain.value>=oldMotorLevel*.99)`);
 assert.equal(requests.length,n,'no repeated failing fetch');assert.equal(sources,6);
 console.log('PASS 15 seamless PCM loops, all five motor mappings, RPM/gear/load/duck/cockpit, mute, bounded source reuse, swap and missing-file fallback');
})().catch(e=>{console.error(e);process.exitCode=1});
