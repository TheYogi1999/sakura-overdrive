const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
let now=0;const storage={},calls=[],elements={policeRadioHud:{hidden:true},policeRadioSpeaker:{textContent:''},policeRadioText:{textContent:''}};
const ctx={state:'running',sampleRate:48000,currentTime:0,decodeAudioData:async()=>({length:48*48000,numberOfChannels:1,duration:49}),createGain(){return {gain:{value:0},connect(){},disconnect(){}}},createBufferSource(){return {connect(){},disconnect(){},start(at,offset,duration){this.at=at;this.offset=offset;this.duration=duration;calls.push(this)},stop(){this.stopped=true}}},destination:{}};
const env=vm.createContext({console,assert,localStorage:{getItem:k=>storage[k]??null,setItem(k,v){storage[k]=v},removeItem(k){delete storage[k]}},releaseKeys(){},resetFx(){},showResults(){},document:{hidden:false,getElementById:id=>elements[id]},performance:{now:()=>now},soundCtx:ctx,fetch:async url=>{assert(fs.existsSync(path.join(__dirname,'../dist',url.split('?')[0])));return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}},elements});
const run=s=>vm.runInContext(s,env),settle=()=>new Promise(r=>setImmediate(r));
for(const f of ['sim','race','radio-catalog','police-radio'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
async function frame(sec=.2){now+=sec*1000;ctx.currentTime+=sec;run(`elapsedSim+=${sec};race.t+=${sec};policeRadioFrame()`);await settle()}
async function finish(){const a=calls.findLast(x=>x.onended&&!x.stopped);if(a){a.onended();a.onended=null}await frame(.35);await frame(.85)}
(async()=>{
run(`
 assert.equal(profile.policeRadioCaptions,false);assert.equal(profile.policeRadioVolume,2);
 stage='drive';player=spawn(pass.at(75));Object.assign(player,{vx:0,vz:-25,speed:25,u:25});race={index:0,t:0,wanted:1,seen:true};profile.sound=true;markSeen(race,player);opponents=[Object.assign(makeCop({x:player.x,z:player.z+20,a:0},1),{knows:true})];
 policeRadioFrame();
 assert.equal(radioPosition(race.lastSeen).heading,'northbound');assert.equal(elements.policeRadioHud.hidden,true);
`);
await settle();assert(calls.length>=4,'actual voice sample sources scheduled without browser speech synthesis');
run(`assert.equal(policeRadio.active.talking,true);assert.equal(policeRadioDucking(),.56);assert.match(policeRadio.active.text,/White vehicle.*Kaze S.*Northbound.*Sakura Pass/i);assert.equal(elements.policeRadioHud.hidden,true);`);
assert(JSON.parse(storage['sakura-radio-history-v80']).length===1);
await finish();run(`assert.equal(policeRadioDucking(),1);race.seen=false;opponents[0].knows=false;Object.assign(player,{x:1000,z:1200,vx:45,vz:0,boosting:true,speed:45,air:2});`);
await frame(.3);await frame(1.4);
run(`assert.equal(policeRadio.active.variant.split('|')[0],'lost');assert.match(policeRadio.active.text,/Sakura Pass/i);assert.doesNotMatch(policeRadio.active.text,/Shiosai|Eastbound|airborne/i);assert.equal(policeRadio.active.talking,true);`);
await finish();run(`player.air=0;player.boosting=false;Object.assign(player,pass.at(130));player.vx=25;player.vz=0;opponents[0].knows=true;markSeen(race,player);`);
await frame(.25);await frame(.51);run(`assert.equal(policeRadio.active.variant.split('|')[0],'reacquire');assert.match(policeRadio.active.text,/Eastbound/i);`);
await finish();run(`player.boosting=true;player.speed=31;markSeen(race,player);`);
await frame(5);run(`assert.equal(policeRadio.active.variant.split('|')[0],'accelerating');assert.equal(policeRadio.active.talking,true);`);
const activeSources=calls.filter(x=>!x.stopped);run(`stage='paused';radioAudioState();assert.equal(policeRadio.active,null);assert.equal(policeRadioDucking(),1);`);
assert(activeSources.some(x=>x.stopped),'pausing stops scheduled voice buffers');
run(`stage='drive';profile.policeRadioVolume=0;profile.policeRadioCaptions=false;policeRadioFrame();assert.equal(policeRadio.active,null);profile.policeRadioCaptions=true;policeRadioFrame();assert.equal(elements.policeRadioHud.hidden,false);assert.equal(policeRadioDucking(),1);`);
run(`profile.policeRadioCaptions=false;radioAudioState();assert.equal(elements.policeRadioHud.hidden,true);profile.policeRadioVolume=2;stage='paused';`);
let before=calls.length;await run('radioTest()');assert(calls.length>before,'audio test works in the settings/pause menu');run(`assert(policeRadio.test);document.hidden=true;radioAudioState();assert.equal(policeRadio.test,null);document.hidden=false;stage='drive';`);
run(`
 // Verify every variant in a category is used before a previous variant,
 // and a new chase/reset of live queue state retains the history.
 radioStop(true);const variants=[];
 for(let i=0;i<RADIO_GROUPS.position.length;i++){const line=radioLine('position','Unit 11');variants.push(line.variant);radioRemember(line)}
 assert.equal(new Set(variants).size,RADIO_GROUPS.position.length);
 assert.equal(radioLine('position','Unit 11').variant,variants[0]);
 radioStop(true);assert.equal(radioLine('position','Unit 11').variant,variants[0]);
 policeRadio.history=null;policeRadio.historySeq=0;assert.equal(radioLine('position','Unit 11').variant,variants[0]);
 assert(Object.values(RADIO_GROUPS).reduce((n,q)=>n+q.length,0)>=200);
`);
console.log('PASS bundled spoken English clips, default no captions, position and action accuracy, mute/pause, menu audio test and persisted no-repeat phrase selection');
})().catch(e=>{console.error(e);process.exitCode=1});
