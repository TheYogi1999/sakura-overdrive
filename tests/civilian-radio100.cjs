// Civilian collision event: real contact geometry, map visibility, fixed speaker,
// non-omniscient reporting and mocked WebAudio (asset paths from repository tree).
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const requested=[],scheduled=[];let rejectBank=null;
const ctx={state:'running',currentTime:0,sampleRate:48000,destination:{},
 decodeAudioData:async()=>({length:48*48000,numberOfChannels:1,duration:49}),
 createGain(){return {gain:{value:0},connect(){},disconnect(){}}},
 createBufferSource(){return {playbackRate:{value:1},connect(){},disconnect(){},start(t,o,d){scheduled.push({t,o,d,rate:this.playbackRate.value})},stop(){}}}
};
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},
 document:{hidden:false,getElementById(){return null}},soundCtx:ctx,fetch:async url=>{
 requested.push(url);assert(fs.existsSync(path.join(__dirname,'../dist',url.split('?')[0])));
 return {ok:!rejectBank||!url.includes(rejectBank),arrayBuffer:async()=>new ArrayBuffer(8)}
}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','radio-catalog','radio-natural','radio-pursuit','radio-motorway','radio-civilian','police-radio'])
 run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
(async()=>{
 run(`
   function setup(wanted=2,patrol=false){
     stage='drive';profile.sound=true;profile.policeRadioVolume=2;profile.policeRadioCaptions=false;profile.policeRadioVoice='natural';
     elapsedSim+=20;race={index:0,wanted,t:0,seen:false};player=spawn(pass.at(75));helicopter=null;
     const cop=makeCop({...player,x:player.x-sin(player.a)*15,z:player.z+cos(player.a)*15},0);
     cop.knows=true;cop.patrol=patrol;opponents=[cop];
     if(wanted)markSeen(race,player);
     assert(canSpot(cop,player));radioEnsureSession();return cop
   }
   function ram(speed=24){
     player=spawn(pass.at(75));player.vx=sin(player.a)*speed;player.vz=-cos(player.a)*speed;player.speed=speed;
     const car=spawn({...player,x:player.x+sin(player.a)*3.5,z:player.z-cos(player.a)*3.5},1);
     car.traffic=true;opponents=opponents.filter(o=>o.police);opponents.push(car);
     collidePlayerCars(player);return car
   }
   const cop=setup(),car=ram(12),legacy=radioUnit(cop),oldIdentity=radioSpeakerProfile(legacy);
   assert(car.damage>0&&player.lastCrash.impact>=7);
   const first=policeRadio.queue.find(q=>q.key==='civilianImpact');
   assert(first&&first.speaker==='Traffic Control'&&first.voiceIdentity===radioSpeakerProfile(first.speaker));
   assert.equal(first.group,'civilianImpact');assert.equal(first.parts.length,1);
   assert(!policeRadio.queue.some(q=>q.key==='impact'),'no duplicate obstacle report for a civilian collision');
   assert(RADIO_CIVILIAN.speakers[first.speaker].groups.civilianImpact.includes(first.parts[0]));
   for(const s of [legacy,'Air One','Dispatch'])assert.equal(radioLine('civilianImpact',s,['Northbound.']),null,'legacy actor has no new recordings');
   for(const s of ['Traffic Control','Traffic Supervisor'])assert.equal(radioLine('position',s),null,'new actor cannot borrow legacy lines');
   const identity=first.voiceIdentity;
   elapsedSim+=1;ram();assert.equal(policeRadio.queue.filter(q=>q.key==='civilianImpact').length,1);
   assert.equal(policeRadio.queue.find(q=>q.key==='civilianImpact'),first,'repeat contact during cooldown');
   race.seen=false;assert(radioValid(first),'historical witnessed collision survives loss of sight');
   race.seen=true;radioRemember(first);profile.policeRadioVoice='classic';
   elapsedSim+=8;ram(12);const next=policeRadio.queue.find(q=>q.key==='civilianImpact');
   assert(next&&next.voiceIdentity===identity&&next.variant!==first.variant,'same traffic desk keeps its voice and cycles variants');
   assert.equal(radioSpeakerProfile(legacy),oldIdentity,'old physical unit keeps its voice');
   const secondCop=makeCop({...player,x:player.x-sin(player.a)*8,z:player.z+cos(player.a)*8},2);
   opponents=[cop,secondCop];elapsedSim+=9;
   const fakeActive={key:'ongoing',talking:true,priority:3};policeRadio.active=fakeActive;
   ram();const second=policeRadio.queue.find(q=>q.key==='civilianImpact');
   assert(second.speaker==='Traffic Supervisor'&&second.speaker!==first.speaker);
   assert.equal(second.voiceIdentity.natural,true);assert.notEqual(second.voiceIdentity.id,identity.id);
   const supervisorIdentity=second.voiceIdentity;
   profile.policeRadioVoice='natural';assert.equal(radioSpeakerProfile(second.speaker),supervisorIdentity);
   assert.equal(radioSpeakerProfile(first.speaker),identity);
   assert.equal(policeRadio.active,fakeActive,'do not interrupt ongoing speech');
   policeRadio.active=null;
 `);
 await run("radioPlay(first,{sources:[],cancelled:false},()=>true,()=>{})");
 assert(requested.length&&requested.every(x=>x.includes('traffic100-traffic-control-')));
 assert(scheduled.every(x=>x.rate===run('identity.rate')));
 requested.length=0;scheduled.length=0;
 await run("radioPlay(second,{sources:[],cancelled:false},()=>true,()=>{})");
 assert(requested.length&&requested.every(x=>x.includes('traffic100-traffic-supervisor-')));
 assert(scheduled.every(x=>x.rate===run('second.voiceIdentity.rate')));
 requested.length=0;scheduled.length=0;rejectBank='traffic100-traffic-control-';
 run('radioBankCache.clear();radioBankPending.clear()');
 await assert.rejects(run("radioPlay(first,{sources:[],cancelled:false},()=>true,()=>{})"));
 assert(requested.length&&requested.every(x=>x.includes('traffic100-traffic-control-')));
 assert.equal(scheduled.length,0,'missing bank never falls back to another voice');rejectBank=null;
 requested.length=0;scheduled.length=0;
 run(`const originalCue=RADIO_CIVILIAN.speakers[first.speaker].cues[first.parts[0]];
   RADIO_CIVILIAN.speakers[first.speaker].cues[first.parts[0]]=['traffic100-traffic-supervisor-00',0,2]`);
 await assert.rejects(run("radioPlay(first,{sources:[],cancelled:false},()=>true,()=>{})"),/another actor/);
 assert.equal(requested.length,0);assert.equal(scheduled.length,0);
 run('RADIO_CIVILIAN.speakers[first.speaker].cues[first.parts[0]]=originalCue');
 run(`
   setup();opponents=[];ram();assert(!policeRadio.queue.length,'no reporter sees the collision');
   setup();ram(3);assert(!policeRadio.queue.length,'light contact does not trigger chatter');
   setup(0,true);ram(12);const beforePursuit=policeRadio.queue[0];
   assert(beforePursuit&&beforePursuit.speaker==='Traffic Control'&&radioValid(beforePursuit));
   assert.equal(race.wanted,0,'report alone does not raise wanted level');
   elapsedSim+=12;assert(!radioValid(beforePursuit),'old collision reports time out');
   setup();profile.policeRadioVolume=0;ram();assert(!policeRadio.queue.length,'muted radio without captions');
   setup();opponents=[];helicopter={x:player.x,z:player.z,y:player.y+45,seen:true};
   assert(!overheadCover(player.x,player.z,player.y)&&aerialLineClear(helicopter,player));
   ram();const air=policeRadio.queue.find(q=>q.key==='civilianImpact');
   assert(air&&air.speaker==='Traffic Supervisor'&&air.voiceIdentity.role==='traffic-supervisor');
   setup();opponents=[];helicopter={x:player.x,z:player.z,y:player.y+45,seen:false};ram();
   assert(!policeRadio.queue.length,'Air One without visual does not report');
   setup();registerPlayerImpact(18,1,0);
   assert(policeRadio.queue.some(q=>q.key==='impact')&&!policeRadio.queue.some(q=>q.key==='civilianImpact'),'obstacles retain generic report');
   setup();const a=spawn(pass.at(75)),b=spawn({...a,x:a.x+sin(a.a)*3.5,z:a.z-cos(a.a)*3.5});
   a.traffic=b.traffic=true;a.vx=sin(a.a)*24;a.vz=-cos(a.a)*24;opponents=[a,b];collideTrafficPairs();
   assert(!policeRadio.queue.length,'NPC-only contact is not attributed to the player');
   setup();
   for(const s of ['Traffic Control','Traffic Supervisor']){
     const seen=new Set();for(let i=0;i<5;i++){const line=radioLine('civilianImpact',s);assert(line);seen.add(line.variant);radioRemember(line)}
     assert.equal(seen.size,5,'each actor cycles independently');
   }
   // Missing catalog/cue is safe silence, even if the old actors have
   // generic impact recordings. The script must be loaded before the radio.
   const saved=RADIO_CIVILIAN.speakers['Traffic Control'];delete RADIO_CIVILIAN.speakers['Traffic Control'];
   assert.equal(radioLine('civilianImpact','Traffic Control'),null);
   RADIO_CIVILIAN.speakers['Traffic Control']=saved;
 `);
 const html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
 assert(html.indexOf('radio-civilian.js?v=100')>0&&html.indexOf('radio-civilian.js?v=100')<html.indexOf('police-radio.js?v=100'));
 console.log('PASS direct civilian contacts, threshold/debounce, patrol/air/hidden witnesses, two exclusive new actors, no legacy line borrowing, classic/natural setting lock, independent variants, missing-bank silence and existing queue');
})().catch(e=>{console.error(e);process.exitCode=1});
