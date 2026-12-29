// Civilian collision event: real contact geometry, map visibility, fixed speaker,
// non-omniscient reporting and mocked WebAudio (asset paths from repository tree).
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const requested=[],scheduled=[];
const ctx={state:'running',currentTime:0,sampleRate:48000,destination:{},
 decodeAudioData:async()=>({length:48*48000,numberOfChannels:1,duration:49}),
 createGain(){return {gain:{value:0},connect(){},disconnect(){}}},
 createBufferSource(){return {playbackRate:{value:1},connect(){},disconnect(){},start(t,o,d){scheduled.push({t,o,d,rate:this.playbackRate.value})},stop(){}}}
};
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},
 document:{hidden:false,getElementById(){return null}},soundCtx:ctx,fetch:async url=>{
 requested.push(url);assert(fs.existsSync(path.join(__dirname,'../dist',url.split('?')[0])));
 return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}
}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','radio-catalog','radio-natural','radio-pursuit','radio-motorway','police-radio'])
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
   const cop=setup(),car=ram();
   assert(car.damage>0&&player.lastCrash.impact>=7);
   const first=policeRadio.queue.find(q=>q.key==='civilianImpact');
   assert(first&&first.speaker===radioUnit(cop)&&first.voiceIdentity===radioSpeakerProfile(first.speaker));
   assert.equal(first.group,'civilianImpact');assert(first.parts.includes('That driver is taking some serious chances.'));
   assert(!policeRadio.queue.some(q=>q.key==='impact'),'no duplicate obstacle report for a civilian collision');
   assert(radioCivilianImpactPhrases.includes(first.parts[0]));
   const identity=first.voiceIdentity;
   elapsedSim+=1;ram();assert.equal(policeRadio.queue.filter(q=>q.key==='civilianImpact').length,1);
   assert.equal(policeRadio.queue.find(q=>q.key==='civilianImpact'),first,'repeat contact during cooldown');
   race.seen=false;assert(radioValid(first),'historical witnessed collision survives loss of sight');
   race.seen=true;radioRemember(first);profile.policeRadioVoice='classic';
   elapsedSim+=8;ram();const next=policeRadio.queue.find(q=>q.key==='civilianImpact');
   assert(next&&next.voiceIdentity===identity&&next.variant!==first.variant,'same unit keeps natural actor and cycles variants');
   const secondCop=makeCop({...player,x:player.x-sin(player.a)*8,z:player.z+cos(player.a)*8},2);
   opponents=[cop,secondCop];elapsedSim+=9;
   const fakeActive={key:'ongoing',talking:true,priority:3};policeRadio.active=fakeActive;
   ram();const second=policeRadio.queue.find(q=>q.key==='civilianImpact');
   assert(second.speaker===radioUnit(secondCop)&&second.speaker!==first.speaker);
   assert.equal(second.voiceIdentity.natural,false);assert.notEqual(second.voiceIdentity.rate,identity.rate);
   assert.equal(policeRadio.active,fakeActive,'do not interrupt ongoing speech');
   policeRadio.active=null;
 `);
 await run("radioPlay(first,{sources:[],cancelled:false},()=>true,()=>{})");
 assert(requested.length&&requested.every(x=>x.includes('natural')&&x.includes('ground')));
 assert(scheduled.every(x=>x.rate===run('identity.rate')));
 requested.length=0;scheduled.length=0;
 await run("radioPlay(second,{sources:[],cancelled:false},()=>true,()=>{})");
 assert(requested.length&&requested.every(x=>x.includes('ground')&&!x.includes('natural')));
 assert(scheduled.every(x=>x.rate===run('second.voiceIdentity.rate')));
 run(`
   setup();opponents=[];ram();assert(!policeRadio.queue.length,'no reporter sees the collision');
   setup();ram(3);assert(!policeRadio.queue.length,'light contact does not trigger chatter');
   const patrol=setup(0,true);ram();const beforePursuit=policeRadio.queue[0];
   assert(beforePursuit&&beforePursuit.speaker===radioUnit(patrol)&&radioValid(beforePursuit));
   assert.equal(race.wanted,0,'report alone does not raise wanted level');
   elapsedSim+=12;assert(!radioValid(beforePursuit),'old collision reports time out');
   setup();profile.policeRadioVolume=0;ram();assert(!policeRadio.queue.length,'muted radio without captions');
   setup();opponents=[];helicopter={x:player.x,z:player.z,y:player.y+45,seen:true};
   assert(!overheadCover(player.x,player.z,player.y)&&aerialLineClear(helicopter,player));
   ram();const air=policeRadio.queue.find(q=>q.key==='civilianImpact');
   assert(air&&air.speaker==='Air One'&&air.voiceIdentity.role==='air');
   setup();opponents=[];helicopter={x:player.x,z:player.z,y:player.y+45,seen:false};ram();
   assert(!policeRadio.queue.length,'Air One without visual does not report');
   setup();registerPlayerImpact(18,1,0);
   assert(policeRadio.queue.some(q=>q.key==='impact')&&!policeRadio.queue.some(q=>q.key==='civilianImpact'),'obstacles retain generic report');
   setup();const a=spawn(pass.at(75)),b=spawn({...a,x:a.x+sin(a.a)*3.5,z:a.z-cos(a.a)*3.5});
   a.traffic=b.traffic=true;a.vx=sin(a.a)*24;a.vz=-cos(a.a)*24;opponents=[a,b];collideTrafficPairs();
   assert(!policeRadio.queue.length,'NPC-only contact is not attributed to the player');
 `);
 console.log('PASS direct civilian contacts, threshold/debounce, patrol/air/hidden witnesses, no duplicate or false reports, stable locked natural/classic speaker playback and existing queue');
})().catch(e=>{console.error(e);process.exitCode=1});
