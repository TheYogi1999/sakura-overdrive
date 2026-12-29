const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const stageMock={hidden:false},calls=[],files=[];const storage={};
const ctx={state:'running',currentTime:0,sampleRate:48000,decodeAudioData:async()=>({length:35*48000,numberOfChannels:1,duration:49}),createGain(){return {gain:{value:0},connect(){},disconnect(){}}},createBufferSource(){return {connect(){},disconnect(){},start(t,start,duration){calls.push({start,duration})},stop(){}}},destination:{}};
let failNatural=false;
const env=vm.createContext({console,assert,localStorage:{getItem(k){return storage[k]||null},setItem(k,v){storage[k]=v}},document:{hidden:false,getElementById:()=>stageMock},performance:{now:()=>0},soundCtx:ctx,fetch:async url=>{files.push(url);assert(fs.existsSync(path.join(__dirname,'../dist',url.split('?')[0])));return {ok:!(failNatural&&url.includes('natural81-')),arrayBuffer:async()=>new ArrayBuffer(8)}},calls,files});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','radio-catalog','radio-natural','police-radio'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
(async()=>{
 run(`assert.equal(profile.policeRadioVoice,'natural');assert.equal(profile.policeRadioCaptions,false);stage='drive';
 const metadata=['White vehicle.','Kaze S.','Northbound.','On Sakura Pass.'];
 const lines=[radioLine('start','Unit 14',metadata),radioLine('airVisual','Air One',metadata),radioLine('lost','Dispatch',['Northbound.','On Sakura Pass.'])];
 assert(lines.every(l=>l.natural));assert(lines.every(l=>l.parts.every(t=>RADIO_NATURAL[l.voice][t])));
 assert(lines.every(l=>l.parts.length>=3));
 const distinct=new Set();
 const count=RADIO_GROUPS.position.filter(t=>RADIO_NATURAL.ground[t]).length;
 for(let i=0;i<count;i++){const line=radioLine('position','Unit 14',metadata);distinct.add(line.variant);radioRemember(line)}
 assert.equal(distinct.size,count);
 assert(count>=2);
 `);
 await run(`radioPlay(lines[0],{sources:[],cancelled:false},()=>true,()=>{})`);
 assert(files.length&&files.every(x=>x.includes('natural81-ground')));assert(calls.length>=5);
 run(`profile.policeRadioVoice='classic';const same=radioLine('start','Unit 14',metadata),classic=radioLine('start','Unit 15',metadata);assert(same.natural);assert(!classic.natural);profile.policeRadioVoice='natural'`);
 // The second speaker's recordings get their own atlases, rather than
 // a pitch-shifted copy or a mix of natural and legacy audio.
 files.length=0;await run(`radioPlay(lines[1],{sources:[],cancelled:false},()=>true,()=>{})`);
 assert(files.length&&files.every(x=>x.includes('natural81-air')));
 files.length=0;failNatural=true;
 await assert.rejects(run(`radioPlay(lines[2],{sources:[],cancelled:false},()=>true,()=>{})`));
 assert(files.some(x=>x.includes('natural81-dispatch')));assert(!files.some(x=>x.includes('/dispatch-')),'a failed bank must never switch actors');
 const html=fs.readFileSync(path.join(__dirname,'../dist/index.html'),'utf8'),menus=fs.readFileSync(path.join(__dirname,'../dist/menus.js'),'utf8');
 assert(html.indexOf('radio-natural.js?v=100')>0&&html.indexOf('radio-natural.js?v=100')<html.indexOf('police-radio.js?v=100'));
 assert(menus.includes("policeRadioVoice:()=>"));
 console.log('PASS natural default, three distinct full-utterance voice banks, dynamic metadata, no-repeat history, classic setting for new units and no actor-changing fallback');
})().catch(e=>{console.error(e);process.exitCode=1});
