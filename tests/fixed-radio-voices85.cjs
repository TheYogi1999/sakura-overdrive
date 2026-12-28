// Test real atlas selection, fixed vehicle identity, actor lock, scheduling and failure paths.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const requested=[],sources=[];
let rejectPattern=null;
const ctx={state:'running',currentTime:0,sampleRate:48000,
  decodeAudioData:async()=>({length:48*48000,numberOfChannels:1,duration:60}),
  createGain(){return {gain:{value:0},connect(){},disconnect(){}}},
  createBufferSource(){return {playbackRate:{value:1},connect(){},disconnect(){},start(t,o,d){sources.push({t,o,d,rate:this.playbackRate.value})},stop(){}}},
  destination:{}};
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},document:{hidden:false,getElementById(){return null}},performance:{now:()=>0},soundCtx:ctx,fetch:async url=>{
  requested.push(url);assert(fs.existsSync(path.join(__dirname,'../dist',url.split('?')[0])));
  return {ok:!(rejectPattern&&url.includes(rejectPattern)),arrayBuffer:async()=>new ArrayBuffer(8)}
}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','radio-catalog','radio-natural','radio-pursuit','police-radio'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
(async()=>{
  run(`
    stage='drive';profile.sound=true;profile.policeRadioVoice='natural';race={wanted:4};radioEnsureSession();
    const copA=makeCop(pass.at(20),0),copB=makeCop(pass.at(30),3);
    const a=radioUnit(copA),b=radioUnit(copB),pa=radioSpeakerProfile(a),pb=radioSpeakerProfile(b);
    assert.notEqual(a,b);assert.notEqual(pa.rate,pb.rate);assert.equal(pa.role,'ground');
    const extras=['Northbound.','On Sakura Pass.','In Unknownville.','No recording for this.'];
    const base=radioLine('position',a,extras),expanded=radioLine('breach',a,extras);
    assert.equal(base.voiceIdentity,pa);assert.equal(expanded.voiceIdentity,pa);assert(base.natural&&expanded.natural);
    assert(base.parts.includes('In the last reported area.'));assert(!base.parts.includes('No recording for this.'));
    for(let i=0;i<80;i++){const x=radioLine(i%2?'drift':'reckless',a,extras);assert.equal(x.voiceIdentity,pa);radioRemember(x)}
    profile.policeRadioVoice='classic';
    assert.equal(radioLine('position',a).voiceIdentity,pa);
    assert.equal(radioLine('position',b).voiceIdentity,pb);
    const c=radioUnit(makeCop(pass.at(40),6)),pc=radioSpeakerProfile(c),classic=radioLine('breach',c,extras);
    assert.equal(pc.natural,false);assert.equal(classic.voiceIdentity,pc);assert.equal(classic.expansion,'breach');
    const dispatch=radioLine('block','Dispatch'),air=radioLine('airFollow','Air One');
    assert.equal(dispatch.voice,'dispatch');assert.equal(air.voice,'air');
    radioStop(true);assert.equal(radioUnit(copA),a);assert.equal(radioSpeakerProfile(a),pa);
    profile.policeRadioVoice='natural';
  `);
  await run(`radioPlay(base,{sources:[],cancelled:false},()=>true,()=>{})`);
  assert(requested.length&&requested.every(x=>x.includes('natural81-ground')));
  assert(sources.every(x=>x.rate!==1&&Math.abs(x.rate-run('pa.rate'))<1e-8));
  for(let i=1;i<sources.length;i++)assert(Math.abs(sources[i].t-sources[i-1].t-sources[i-1].d/sources[i-1].rate-.045)<1e-6);
  sources.length=0;requested.length=0;
  await run(`radioPlay(expanded,{sources:[],cancelled:false},()=>true,()=>{})`);
  assert(requested.some(x=>x.includes('natural83-ground')));
  assert(sources.every(x=>x.rate===run('pa.rate')));
  sources.length=0;requested.length=0;
  await run(`radioPlay(classic,{sources:[],cancelled:false},()=>true,()=>{})`);
  assert(requested.some(x=>x.includes('classic85-ground'))&&requested.every(x=>x.includes('ground')&&!x.includes('natural')));
  assert(sources.every(x=>x.rate===run('pc.rate')));
  // Simulate failed new atlas: fall back to a same-actor base report.
  run(`radioBankCache.clear();radioBankPending.clear();const failExpanded=radioLine('breach',a,extras)`);
  rejectPattern='natural83-ground';requested.length=0;sources.length=0;
  await run(`radioPlay(failExpanded,{sources:[],cancelled:false},()=>true,()=>{})`);
  assert(requested.some(x=>x.includes('natural83-ground'))&&requested.some(x=>x.includes('natural81-ground')));
  assert(requested.every(x=>x.includes('natural')&&x.includes('ground')));assert(sources.every(x=>x.rate===run('pa.rate')));
  // A missing base actor never silently switches to classic or Dispatch.
  rejectPattern='natural81-ground';requested.length=0;sources.length=0;
  run(`radioBankCache.clear();radioBankPending.clear();const failBase=radioLine('position',a,extras)`);
  await assert.rejects(run(`radioPlay(failBase,{sources:[],cancelled:false},()=>true,()=>{})`));
  assert(requested.length&&requested.every(x=>x.includes('natural81-ground')));assert.equal(sources.length,0);
  run(`race={wanted:2};radioEnsureSession();assert.equal(policeRadio.unitCounter,0);assert.equal(policeRadio.speakerProfiles.size,0)`);
  console.log('PASS fixed unit identity, distinct stable voice rates, actor lock across settings and radio reset, metadata, classic and natural expansion voices, same-actor fallback, no cross-actor playback, accurate audio timing, fresh session reset');
})().catch(e=>{console.error(e);process.exitCode=1});
