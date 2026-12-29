// Real map positions and both fixed speaker families, with WebAudio mocked.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const requested=[],scheduled=[];let failNew=false;
const ctx={state:'running',currentTime:0,sampleRate:48000,destination:{},
 decodeAudioData:async()=>({length:35*48000,numberOfChannels:1,duration:35.1}),
 createGain(){return {gain:{value:0},connect(){},disconnect(){}}},
 createBufferSource(){return {playbackRate:{value:1},connect(){},disconnect(){},start(t,o,d){scheduled.push([t,o,d,this.playbackRate.value])},stop(){}}}
};
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},document:{hidden:false,getElementById(){return null}},soundCtx:ctx,fetch:async url=>{
 requested.push(url);assert(fs.existsSync(path.join(__dirname,'../dist',url.split('?')[0])));
 return {ok:!(failNew&&url.includes('99-ground-')),arrayBuffer:async()=>new ArrayBuffer(8)}
}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','radio-catalog','radio-natural','radio-pursuit','radio-motorway','police-radio'])
 run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
(async()=>{
 run(`
 const worldDetails=new Set();
 for(const r of slipRoads)for(const t of [.15,.3,.5,.7,.85]){
   const p=r.at(r.length*t),info=radioPosition({...p,y:roadLevel(r,p.s,p.x,p.z)});
   assert.equal(info.kind,'ramp',r.title);
   assert.equal(info.place,radioEnglish(r.title),r.title);
   assert(info.place.endsWith(r.slip==='exit'?'exit ramp':'entry ramp'));
   worldDetails.add(radioPositionParts(info).at(-1));
 }
 assert.equal(worldDetails.size,16);
 const sectors=new Set();
 for(let s=0;s<ringway.length;s+=40){
   const p=ringway.at(s),info=radioPosition({...p,y:roadLevel(ringway,p.s,p.x,p.z)});
   assert.equal(info.kind,'motorway');
   sectors.add(info.place);worldDetails.add(radioPositionParts(info).at(-1))
 }
 assert.equal(sectors.size,4);
 for(const j of interchanges){
   const p=j.feeder.at(nearestRouteS(j.feeder,j.x,j.z)),info=radioPosition({...p,y:height(p.x,p.z)});
   assert.notEqual(info.kind,'motorway','underpass '+j.name)
 }
 for(const r of [...districtRoads,nishiNorthLink,driftEntrance,northFeeder]){
   const p=r.at(r.length*.5),info=radioPosition({...p,y:roadLevel(r,p.s,p.x,p.z)});
   assert.equal(info.place,radioEnglish(r.title));worldDetails.add(radioPositionParts(info).at(-1))
 }
 assert.equal(worldDetails.size,28);
 for(const family of [RADIO_MOTORWAY.cues,RADIO_MOTORWAY.classicCues])for(const role of ['ground','air','dispatch']){
   for(const t of worldDetails)assert(family[role][t],role+' missing '+t);
   assert(Object.keys(family[role]).length>=45);
 }
 console.log('PASS 160 ramp samples, four ring sectors, eight underpasses, eight local roads, both recorded speaker families');
 stage='drive';profile.sound=true;profile.policeRadioVoice='natural';race={wanted:4,seen:true,lastSeen:{}};
 radioEnsureSession();
 const cop=makeCop(pass.at(20),0),speaker=radioUnit(cop),identity=radioSpeakerProfile(speaker);
 const location='On the Yamabiko exit ramp.',extras=['Northbound.',location];
 const regional=radioLine('rampPosition',speaker,extras);
 assert.equal(regional.voiceIdentity,identity);assert(regional.parts.includes(location));assert(regional.variant.includes('world|'));
 const options=new Set();
 const count=RADIO_GROUPS.position.filter(t=>RADIO_NATURAL.ground[t]).length+RADIO_MOTORWAY.groups.position.filter(t=>RADIO_MOTORWAY.cues.ground[t]).length;
 for(let i=0;i<count;i++){const msg=radioLine('position',speaker,extras);assert.equal(msg.voiceIdentity,identity);options.add(msg.variant);radioRemember(msg)}
 assert.equal(options.size,count);assert(count>=5);
 profile.policeRadioVoice='classic';assert.equal(radioLine('rampPosition',speaker,extras).voiceIdentity,identity);
 const other=radioUnit(makeCop(pass.at(30),2)),otherIdentity=radioSpeakerProfile(other);
 const classic=radioLine('roadPosition',other,['On Sakura Ring East.']);assert(!classic.natural);assert.equal(classic.voiceIdentity,otherIdentity);
 assert.notEqual(otherIdentity.rate,identity.rate);
 const air=radioLine('airFollow','Air One',extras),dispatch=radioLine('block','Dispatch',extras);
 assert(air.parts.includes(location)&&dispatch.parts.includes(location));
 assert.equal(air.voice,'air');assert.equal(dispatch.voice,'dispatch');
 radioQueue('observed',speaker,regional,3,'seen',0);
 assert(policeRadio.queue.some(q=>q.key==='observed'&&radioValid(q)));
 race.seen=false;assert(!radioValid(policeRadio.queue.find(q=>q.key==='observed')));
 race.seen=true;
 `);
 await run("radioPlay(regional,{sources:[],cancelled:false},()=>true,()=>{})");
 assert(requested.some(x=>x.includes('natural99-ground'))&&requested.every(x=>x.includes('ground')));
 assert(scheduled.every(x=>x[3]===run('identity.rate')));
 requested.length=0;scheduled.length=0;
 await run("radioPlay(classic,{sources:[],cancelled:false},()=>true,()=>{})");
 assert(requested.some(x=>x.includes('classic99-ground'))&&requested.every(x=>x.includes('ground')&&!x.includes('natural')));
 assert(scheduled.every(x=>x[3]===run('otherIdentity.rate')));
 // Failed new bank falls back to an actual existing base phrase, same speaker.
 run("radioBankCache.clear();radioBankPending.clear();const retry=radioLine('rampPosition',speaker,extras)");
 failNew=true;requested.length=0;scheduled.length=0;
 await run("radioPlay(retry,{sources:[],cancelled:false},()=>true,()=>{})");
 assert(requested.some(x=>x.includes('natural99-ground'))&&requested.some(x=>x.includes('natural81-ground')));
 assert(requested.every(x=>x.includes('natural')&&x.includes('ground')));
 assert(scheduled.every(x=>x[3]===run('identity.rate')));
 assert.equal(run('retry.regional'),false);assert.equal(run('retry.voiceIdentity===identity'),true);
 const html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8');
 assert(html.indexOf('radio-motorway.js?v=101')>0&&html.indexOf('radio-motorway.js?v=101')<html.indexOf('police-radio.js?v=101'));
 console.log('PASS least-recently-used variants, exact road metadata, stable actors and rate, lost-visual filtering, lazy real asset paths and same-actor fallback');
})().catch(e=>{console.error(e);process.exitCode=1});
