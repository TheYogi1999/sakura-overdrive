'use strict';
// Fictional in-game dispatch. Every location/action is tied to an actual
// sighting, pursuit unit or event, not to an omniscient view of the player.
const policeRadio={session:null,queue:[],active:null,heat:0,seen:false,seenSince:0,
 rawSeen:false,lastSample:-Infinity,lastReport:-Infinity,air:false,heavy:false,
 lastPlace:'',lastHeading:'',lastActivity:'',actionAt:{},keyAt:{},unitIds:new WeakMap(),unitCounter:0,speakerProfiles:new Map(),
 nextAt:0,serial:0,playback:null,captionKey:'',hidden:false,history:null,historySeq:0,test:null};
const radioNames={
 'Sakura-Ringautobahn':'the Sakura Ring motorway','Fujimi Nordzubringer':'Fujimi North Feeder',
 'Fujimi-Höhen':'Fujimi Heights','Kitsune-Wald':'Kitsune Forest','Sakura-Pass':'Sakura Pass',
 'Ostgrat':'East Ridge','Fujimi-Ost':'East Fujimi','Südliches Tal':'South Valley',
 'Shiosai Außenring':'Shiosai Outer Ring','Fujimi Nordring':'Fujimi North Ring',
 'Kaihama Hochtrasse':'Kaihama Elevated Highway','Kitsune-Rallye':'Kitsune Rally Road',
 'Yuki-Wald-Rallye':'Yuki Forest Rally Road','Minato':'Minato Boulevard','Hafenring':'Harbour Road',
 'Shiosai-Hafenring':'Shiosai Harbour Road','Fujimi-Panoramastraße':'Fujimi Scenic Road',
 'Kaihama-Ostring':'Kaihama East Ring','Ostgrat-Auffahrt':'East Ridge ramp',
 'Nishiyama Abfahrt':'Nishiyama exit','Fujimi Nord-Abfahrt':'Fujimi North exit',
 'Fujimi Ost-Abfahrt':'Fujimi East exit','Shiosai Südverbindung':'Shiosai South Link',
 'Südpass':'South Pass','Laternenweg':'Lantern Road','Tempelweg':'Temple Road',
 'Kōyō-Straße':'Koyo Road','Fujimi-Kammweg':'Fujimi Ridge Trail',
 'Fujimi Westsiedlung':'Fujimi West Village Road','Fujimi Ostsiedlung':'Fujimi East Village Road','Shiosai Industriepark':'Shiosai Industrial Park Road','Shiosai Werkstraße':'Shiosai Factory Road','Fujimi Dorfstraße':'Fujimi Village Road',
 'Nishiyama Bergautobahn':'Nishiyama Mountain Motorway','Minato Driftzufahrt':'Minato Drift Access Road',
 'Fujimi-Talbrücke':'Fujimi Valley Bridge','Shiosai-Verbindung':'Shiosai Link',
 'Osaka Zufahrt':'Osaka Access Road','Hoshimi-Waldschleife':'Hoshimi Forest Loop',
 'Shiosai Airport-Zufahrt':'Shiosai Airport Access Road','Yamabiko-Tōge':'Yamabiko Pass'
};
const radioClock=()=>typeof performance!=='undefined'?performance.now()/1000:Date.now()/1000;
const radioInterchanges={'Shiosai Süd':'Shiosai South',Kaihama:'Kaihama',Ostgrat:'East Ridge','Fujimi Nordring':'Fujimi North Ring',Fujimi:'Fujimi',Yamabiko:'Yamabiko',Nishiyama:'Nishiyama','Shiosai West':'Shiosai West'};
function radioEnglish(name){
 const ramp=String(name||'').match(/^(.+) · (Aus|Auf)fahrt$/);
 if(ramp&&radioInterchanges[ramp[1]])return 'the '+radioInterchanges[ramp[1]]+(ramp[2]==='Aus'?' exit ramp':' entry ramp');
 return radioNames[name]||String(name||'the district').replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/-/g,' ')
}
// The new elevated carriageways and ramps share horizontal coordinates
// with surface streets. Compare the actual local road segments by height
// and distance, rather than merely selecting the widest bridge footprint.
function radioRoadAt(p){
 const candidates=new Map(),x=p.x,z=p.z;
 for(const seg of roadGrid.get(gridKey(x,z))||[]){
   const {r,p:a,q:b,dx,dz,inv}=seg,rx=x-a.x,rz=z-a.z,t=clamp((rx*dx+rz*dz)*inv),d=hypot(rx-dx*t,rz-dz*t);
   if(d>r.width*(r.ground?1.13:1.09)+1.5||d>=(candidates.get(r)?.d??Infinity))continue;
   candidates.set(r,{r,d,s:mix(a.s,b.s,t)})
 }
 let result=null,best=Infinity;
 for(const c of candidates.values()){
   const y=roadLevel(c.r,c.s,x,z),dy=Number.isFinite(p.y)?abs(p.y-y):0;
   if(dy>3.3)continue;
   const score=c.d+dy*1.7;
   if(score<best){best=score;result=c}
 }
 return result
}
function radioPosition(p){
 if(!p||!Number.isFinite(p.x+p.z))return {place:'the last reported area',spoken:'in the last reported area',heading:'',speed:0,kind:''};
 const road=radioRoadAt(p)?.r||null;
 let place=radioEnglish(road?.title||p.district||zone(p.x,p.z));
 if(road?.motorway){
   const sector=abs(p.x)>abs(p.z)?(p.x>0?'East':'West'):(p.z>0?'South':'North');
   place='Sakura Ring '+sector
 }
 const kind=road?.slip?'ramp':road?.motorway?'motorway':'';
 const vx=p.vx||0,vz=p.vz||0,speed=hypot(vx,vz);
 const heading=speed>2?['northbound','northeastbound','eastbound','southeastbound','southbound','southwestbound','westbound','northwestbound'][wrap(round(atan2(vx,-vz)/(PI/4)),8)]:'';
 return {place,spoken:(road?'on ':'in ')+place,heading,speed,kind}
}
function radioColor(hex){
 if(!/^#[0-9a-f]{6}$/i.test(hex||''))return '';
 const num=parseInt(hex.slice(1),16),r=(num>>16&255)/255,g=(num>>8&255)/255,b=(num&255)/255;
 const hi=max(r,g,b),lo=min(r,g,b),d=hi-lo;if(hi<.20)return 'black';
 if(d<.12||d/max(.01,hi)<.16)return hi>.83?'white':hi>.48?'silver':'gray';
 let h=hi===r?(g-b)/d:hi===g?2+(b-r)/d:4+(r-g)/d;h=wrap(h*60,360);
 return h<13||h>=345?'red':h<47?'orange':h<68?'yellow':h<165?'green':h<192?'teal':h<258?'blue':h<302?'purple':'pink'
}
function radioCar(p){
 const model=models[p?.model],c=radioColor(p?.color),name=model?.name||'sports car';
 return [c,name].filter(Boolean).join(' ')
}
function radioUnit(o){
 if(!o)return 'Dispatch';
 if(typeof race!=='undefined'&&race)radioEnsureSession();
 if(!policeRadio.unitIds.has(o))policeRadio.unitIds.set(o,++policeRadio.unitCounter+10);
 return 'Unit '+policeRadio.unitIds.get(o)
}
// History is keyed by the actual phrase variant, not the broad event or
// dynamic coordinates. Keep the least recently used variants across chases
// and reloads. Only transmissions that actually start playback are counted.
function radioHistory(){
 const m=policeRadio;if(m.history)return m.history;
 m.history=new Map();
 try{
   const saved=JSON.parse(localStorage.getItem('sakura-radio-history-v80')||'[]');
   for(const row of Array.isArray(saved)?saved.slice(-512):[]){
     if(!Array.isArray(row)||typeof row[0]!=='string'||!Number.isFinite(row[1]))continue;
     m.history.set(row[0],row[1]);m.historySeq=max(m.historySeq,row[1])
   }
 }catch{}
 return m.history
}
function radioRemember(line){
 if(!line?.variant||line.remembered||line.test)return;
 line.remembered=true;const h=radioHistory();h.delete(line.variant);h.set(line.variant,++policeRadio.historySeq);
 while(h.size>512)h.delete(h.keys().next().value);
 try{localStorage.setItem('sakura-radio-history-v80',JSON.stringify([...h]))}catch{}
}
// Additional traffic desk call signs have their own exclusive recorded voice
// family. They relay witnessed collisions, rather than impersonating a unit.
const radioTrafficRoles=Object.freeze({'Traffic Control':'traffic-control','Traffic Supervisor':'traffic-supervisor'});
function radioTrafficRole(speaker){return Object.hasOwn(radioTrafficRoles,speaker)?radioTrafficRoles[speaker]:null}
function radioTrafficActor(speaker){
 const role=radioTrafficRole(speaker),actor=role&&typeof RADIO_CIVILIAN!=='undefined'?RADIO_CIVILIAN.speakers?.[speaker]:null;
 return actor?.role===role?actor:null
}
function radioVoice(speaker){return radioTrafficRole(speaker)||(speaker==='Dispatch'?'dispatch':speaker==='Air One'?'air':'ground')}
// A radio call sign identifies a physical unit, not a randomly picked voice.
// The setting is sampled when a speaker first reports; even if the player
// pauses, changes settings or loses visual contact, this unit keeps its actor.
const radioUnitRates=[.955,1.045,.905,1.095,.985,1.015,.93,1.07];
function radioSpeakerProfile(speaker,preview=false){
 if(!preview&&typeof race!=='undefined'&&race)radioEnsureSession();
 const role=radioVoice(speaker),m=policeRadio;
 if(!preview&&m.speakerProfiles.has(speaker))return m.speakerProfiles.get(speaker);
 const unit=Number(String(speaker).match(/^Unit (\d+)$/)?.[1]||11);
 const traffic=!!radioTrafficRole(speaker);
 // The new traffic voices have only one family, even in classic mode.
 const natural=traffic||typeof RADIO_NATURAL!=='undefined'&&profile.policeRadioVoice!=='classic'&&!!RADIO_NATURAL[role];
 const rate=role==='ground'?radioUnitRates[((unit-11)%radioUnitRates.length+radioUnitRates.length)%radioUnitRates.length]:1;
 const identity=Object.freeze({role,natural,rate,id:role+'|'+(natural?'natural':'classic')+'|'+speaker});
 if(!preview)m.speakerProfiles.set(speaker,identity);
 return identity
}
function radioRegionalTable(identity){
 const data=typeof RADIO_MOTORWAY!=='undefined'?RADIO_MOTORWAY:null;
 return data&&(identity.natural?data.cues[identity.role]:data.classicCues?.[identity.role])
}
function radioLine(group,speaker,extras=[],identity=radioSpeakerProfile(speaker),regional=true){
 const trafficRole=radioTrafficRole(speaker),traffic=radioTrafficActor(speaker);
 // Legacy actors lack the new recording group. New traffic actors likewise
 // remain silent for any group not explicitly recorded by their own actor.
 if((group==='civilianImpact'&&!traffic)||(trafficRole&&(!traffic||identity.role!==trafficRole||!traffic.groups?.[group])))return null;
 const voice=identity.role,expansion=typeof RADIO_PURSUIT!=='undefined'?RADIO_PURSUIT:null;
 const extraGroup=traffic?null:expansion?.groups[group],choices=traffic?traffic.groups[group]:(extraGroup||RADIO_GROUPS[group]||[]),h=radioHistory();
 const reserved=new Set(policeRadio.queue.map(q=>q.variant));
 if(policeRadio.active?.variant)reserved.add(policeRadio.active.variant);
 const table=traffic?traffic.cues:(identity.natural?RADIO_NATURAL[voice]:RADIO_CUES[voice]);
 const expanded=extraGroup?(identity.natural?expansion.cues[voice]:expansion.classicCues?.[voice]):null;
 const regionalTable=regional&&!traffic?radioRegionalTable(identity):null;
 const extraChoices=regionalTable?RADIO_MOTORWAY.groups[group]||[]:[];
 const entries=[];
 const add=(list,cues,prefix)=>list.forEach((t,i)=>{
   if(cues?.[t]&&!entries.some(e=>e.t===t)){const id=group+'|'+(traffic?voice+'|':'')+prefix+i;entries.push({t,id,age:h.get(id)??-1})}
 });
 add(choices,extraGroup?expanded:table,'');add(extraChoices,regionalTable,'world|');
 if(!entries.length){
   if(trafficRole)return null;
   const fallback=radioExpansionFallback(group);
   if(fallback!==group)return radioLine(fallback,speaker,extras,identity,regional);
   if(identity.natural&&extras.length&&table?.['Copy. Confirmed report.']){
     const parts=['Copy. Confirmed report.',...radioVoiceDetails(extras,table,regionalTable)];
     return {text:parts.join(' '),parts,voice,variant:group+'|confirm',natural:true,voiceIdentity:identity,speaker,group,regional}
   }
   return null
 }
 const free=entries.filter(e=>!reserved.has(e.id)),options=free.length?free:entries;
 const oldest=min(...options.map(e=>e.age)),tied=options.filter(e=>e.age===oldest),pick=tied[floor(Math.random()*tied.length)];
 const parts=[pick.t,...radioVoiceDetails(extras,table,regionalTable)];
 return {text:parts.join(' '),parts,voice,variant:pick.id,natural:identity.natural,voiceIdentity:identity,speaker,group,regional,...(extraGroup?{expansion:group}:{})}
}
function radioVoiceDetails(extras,table,regionalTable=null){
 const parts=[];
 for(const t of extras){
   if(!t)continue;
   const recorded=table?.[t]||regionalTable?.[t]?t:/^On /.test(t)&&table?.['On the reported road.']?'On the reported road.':/^In /.test(t)&&table?.['In the last reported area.']?'In the last reported area.':null;
   if(recorded&&!parts.includes(recorded))parts.push(recorded)
 }
 return parts
}
function radioExpansionFallback(group){return ({breach:'impact',reckless:'fast',offroadUnit:'heavy',blockMore:'block',airFollow:'airVisual',airLost:'lost',airRegain:'reacquire',airReckless:'fast',roadPosition:'position',rampPosition:'position'})[group]||group}
function radioPositionParts(info){
 if(!info)return ['In the last reported area.'];
 const head=info.heading?info.heading[0].toUpperCase()+info.heading.slice(1)+'.':null;
 const place=info.spoken?info.spoken[0].toUpperCase()+info.spoken.slice(1)+'.':'In the last reported area.';
 return [head,place].filter(Boolean)
}
function radioIdentityParts(p){
 const color=radioColor(p?.color),name=models[p?.model]?.name||'Sports car';
 return [color?color[0].toUpperCase()+color.slice(1)+' vehicle.':null,name+'.'].filter(Boolean)
}
function radioSay(key,speaker,group,extras=[],priority=1,condition='active',cooldown=7){
 if(elapsedSim-(policeRadio.keyAt[key]??-Infinity)<cooldown)return false;
 return radioQueue(key,speaker,radioLine(group,speaker,extras),priority,condition,cooldown)
}
function radioCaption(line=null){
 const el=typeof document!=='undefined'?document.getElementById('policeRadioHud'):null;
 if(!el)return;
 const visible=!!line&&profile.policeRadioCaptions===true&&stage==='drive'&&!document.hidden;
 const key=visible?line.speaker+'|'+line.text:'';
 if(key===policeRadio.captionKey&&el.hidden===!visible)return;
 policeRadio.captionKey=key;el.hidden=!visible;
 if(visible){const speaker=document.getElementById('policeRadioSpeaker'),body=document.getElementById('policeRadioText');if(speaker)speaker.textContent=line.speaker;if(body)body.textContent=line.text}
}
// The voice audio is shipped with the game. It does not use browser TTS,
// the operating system's language packs, or a remote synthesis API.
const radioBankCache=new Map(),radioBankPending=new Map();
let radioBankBytes=0,radioBankContext=null;
function radioAudioEnabled(test=false){return !!profile.sound&&(profile.policeRadioVolume??2)>0&&(test||stage==='drive')&&!(typeof document!=='undefined'&&document.hidden)}
function radioEnabled(){return (!!profile.sound&&(profile.policeRadioVolume??2)>0)||profile.policeRadioCaptions===true}
function radioLoadBank(name,ctx){
 if(radioBankContext!==ctx){radioBankCache.clear();radioBankPending.clear();radioBankBytes=0;radioBankContext=ctx}
 if(radioBankCache.has(name)){const e=radioBankCache.get(name);radioBankCache.delete(name);radioBankCache.set(name,e);return Promise.resolve(e.buffer)}
 if(radioBankPending.has(name))return radioBankPending.get(name);
 const task=Promise.resolve().then(async()=>{
   const response=await fetch('assets/radio/'+name+'.mp3?v=104');
   if(!response.ok)throw Error('Radio audio '+response.status);
   const buffer=await ctx.decodeAudioData(await response.arrayBuffer());
   if(radioBankContext===ctx){
     const bytes=buffer.length*buffer.numberOfChannels*4;
     radioBankCache.set(name,{buffer,bytes});radioBankBytes+=bytes;
     while(radioBankBytes>18*1024*1024&&radioBankCache.size>1){
       const first=radioBankCache.keys().next().value,e=radioBankCache.get(first);radioBankCache.delete(first);radioBankBytes-=e.bytes
     }
   }
   return buffer
 }).finally(()=>{if(radioBankContext===ctx)radioBankPending.delete(name)});
 radioBankPending.set(name,task);return task
}
function radioPrime(){
 if(typeof soundCtx==='undefined'||!soundCtx||typeof RADIO_CUES==='undefined'||!radioAudioEnabled(true)||radioBankCache.size)return;
 const first=(typeof RADIO_NATURAL!=='undefined'&&profile.policeRadioVoice!=='classic'?RADIO_NATURAL.ground[RADIO_GROUPS.start[0]]:null)||RADIO_CUES.ground[RADIO_GROUPS.start[0]];
 if(first)radioLoadBank(first[0],soundCtx).catch(()=>{});
}
function radioCancelPlayback(playback){
 if(!playback)return;
 playback.cancelled=true;
 for(const src of playback.sources){try{src.onended=null;src.stop();src.disconnect()}catch{}}
 try{playback.gain?.disconnect()}catch{}
}
function radioAbortSpeech(){
 const m=policeRadio,a=m.active,playback=m.playback;m.playback=null;
 if(a){a.talking=false;a.pending=false}
 radioCancelPlayback(playback)
}
function radioStopTest(){
 const p=policeRadio.test;policeRadio.test=null;radioCancelPlayback(p)
}
function radioResetHistory(){radioStop(true);radioStopTest();policeRadio.history=new Map();policeRadio.historySeq=0;try{localStorage.removeItem('sakura-radio-history-v80')}catch{}}
function radioStop(reset=false){
 radioAbortSpeech();policeRadio.queue.length=0;policeRadio.active=null;radioCaption();
 if(reset){policeRadio.heat=0;policeRadio.seen=false;policeRadio.rawSeen=false;policeRadio.air=false;policeRadio.airSeen=null;policeRadio.airRaw=null;policeRadio.airSince=0;policeRadio.lastAirReport=-Infinity;policeRadio.heavy=false;policeRadio.lastReport=-Infinity;policeRadio.lastSample=-Infinity;policeRadio.lastPlace='';policeRadio.lastHeading='';policeRadio.actionAt={};policeRadio.keyAt={};policeRadio.nextAt=0}
}
function radioEnsureSession(){
 if(policeRadio.session!==race){
   radioStop(true);policeRadio.session=race;policeRadio.unitIds=new WeakMap();policeRadio.unitCounter=0;policeRadio.speakerProfiles.clear()
 }
}
function radioAudioState(){
 if(policeRadio.test&&(!radioAudioEnabled(true)||stage==='drive'))radioStopTest();
 if(stage!=='drive'||(typeof document!=='undefined'&&document.hidden)||!radioEnabled()){if(policeRadio.active||policeRadio.queue.length||policeRadio.heat)radioStop(true);return}
 if(!radioAudioEnabled())radioAbortSpeech();
 if(profile.policeRadioCaptions!==true)radioCaption()
}
function policeRadioDucking(){return policeRadio.active?.talking&&radioAudioEnabled() ? .56 : 1}
function radioCue(close=false,test=false){
 if(!radioAudioEnabled(test)||typeof soundCtx==='undefined'||!soundCtx||soundCtx.state!=='running')return;
 try{
   const ctx=soundCtx,now=ctx.currentTime,t=close?.078:.115,n=Math.ceil(ctx.sampleRate*t),buffer=ctx.createBuffer(1,n,ctx.sampleRate),data=buffer.getChannelData(0);
   let seed=8621+(policeRadio.serial%53),old=0;
   for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const white=seed/4294967296*2-1;old=old*.82+white*.18;const env=min(1,i/(n*.12), (n-i)/(n*.42));data[i]=(white-old)*env*.45}
   const src=ctx.createBufferSource(),band=ctx.createBiquadFilter(),gain=ctx.createGain();
   src.buffer=buffer;band.type='bandpass';band.frequency.value=1750;band.Q.value=.7;
   gain.gain.value=[0,.026,.048,.075][profile.policeRadioVolume??2]||.048;src.connect(band);band.connect(gain);gain.connect(ctx.destination);
   src.onended=()=>{src.disconnect();band.disconnect();gain.disconnect()};src.start(now);
   // A short low-level push-to-talk chirp; no music or external assets.
   const osc=ctx.createOscillator(),og=ctx.createGain();osc.type='sine';osc.frequency.value=close?690:1040;
   og.gain.setValueAtTime(.001,now);og.gain.linearRampToValueAtTime(gain.gain.value*.65,now+.009);og.gain.exponentialRampToValueAtTime(.001,now+.054);
   osc.connect(og);og.connect(ctx.destination);osc.onended=()=>{osc.disconnect();og.disconnect()};osc.start(now);osc.stop(now+.06)
 }catch{}
}
function radioQueue(key,speaker,body,priority=1,condition='active',cooldown=7){
 if(!race||!radioEnabled()||stage!=='drive'||!body)return false;
 radioEnsureSession();const m=policeRadio,now=elapsedSim;
 if(now-(m.keyAt[key]??-Infinity)<cooldown)return false;
 m.keyAt[key]=now;
 const msg={key,speaker,...body,priority,condition,at:now,serial:++m.serial};
 // No obsolete reports after visual loss or an escape. One active voice,
 // four pending lines max, and priority before time to avoid endless chatter.
 m.queue=m.queue.filter(a=>a.key!==key);
 // Observations supersede administrative chatter. Keep the channel free
 // for the moving suspect; one fresh position replaces any old report.
 if(priority>=4)m.queue=m.queue.filter(a=>a.priority>=3);
 if(condition==='seen'&&priority>=3)m.queue=m.queue.filter(a=>a.condition!=='seen'||a.priority>priority);
 if(condition==='airSeen'||condition==='airLost')m.queue=m.queue.filter(a=>!['airSeen','airLost'].includes(a.condition)||a.priority>priority&&a.condition===condition);
 if(priority<=1&&(m.active?.priority>=3||m.queue.some(a=>a.priority>=3)))return false;
 if(condition==='end'){
   m.queue=[];
   // Finish a sentence already on the air before the final dispatch.
   // A not-yet-decoded outdated report may still be cancelled safely.
   if(!m.active?.talking){radioAbortSpeech();m.active=null;radioCaption();m.nextAt=0}
 }
 m.queue.push(msg);m.queue.sort((a,b)=>b.priority-a.priority||a.serial-b.serial);m.queue.length=min(4,m.queue.length);
 return m.queue.includes(msg)
}
function radioValid(msg){
 if(!race||msg!==policeRadio.active&&elapsedSim-msg.at>11)return false;
 if(msg.condition==='end')return !race.wanted;
 // A witnessed collision is a confirmed past event, even if the unit then
 // loses visual contact or the patrol has not initiated a pursuit yet.
 if(msg.condition==='civilianImpact')return true;
 if(!race.wanted)return false;
 if(msg.condition==='seen')return !!race.seen&&!!race.lastSeen;
 if(msg.condition==='lost')return !race.seen;
 if(msg.condition==='airSeen')return typeof helicopter!=='undefined'&&!!helicopter?.seen;
 if(msg.condition==='airLost')return typeof helicopter!=='undefined'&&!!helicopter&&!helicopter.seen;
 if(msg.condition==='breach')return true;
 return true
}
async function radioPlay(line,playback,isCurrent,done){
 const ctx=typeof soundCtx!=='undefined'?soundCtx:null;
 if(!ctx||ctx.state==='closed'||!radioAudioEnabled(!!line.test))throw Error('Audio unavailable');
 if(ctx.state==='suspended')await ctx.resume();
 if(ctx.state!=='running'||!isCurrent()||playback.cancelled)return false;
 // Never substitute a different speaker or classic/natural actor. An
 // incomplete atlas fails before scheduling any speech. Expansion failures
 // may use a base phrase only from this exact speaker's locked voice family.
 const identity=line.voiceIdentity||radioSpeakerProfile(line.speaker||({air:'Air One',ground:'Unit 11',dispatch:'Dispatch'})[line.voice]);
 const trafficRole=radioTrafficRole(line.speaker),traffic=radioTrafficActor(line.speaker);
 if(trafficRole&&(!traffic||identity.role!==trafficRole||line.voice!==trafficRole))throw Error('Missing fixed traffic voice');
 const table=traffic?traffic.cues:(identity.natural?RADIO_NATURAL[identity.role]:RADIO_CUES[identity.role]);
 const expanded=!traffic&&line.expansion&&typeof RADIO_PURSUIT!=='undefined'?(identity.natural?RADIO_PURSUIT.cues[identity.role]:RADIO_PURSUIT.classicCues?.[identity.role]):null;
 const regionalTable=!traffic&&line.regional!==false?radioRegionalTable(identity):null;
 const entries=line.parts.map(text=>expanded?.[text]||table?.[text]||regionalTable?.[text]);
 if(!entries.length||entries.some(e=>!e))throw Error('Missing phrase for fixed radio voice');
 if(trafficRole&&entries.some(e=>!new RegExp('^traffic\\d+-'+trafficRole+'-').test(e[0])))throw Error('Traffic cue belongs to another actor');
 let banks;
 try{banks=new Map(await Promise.all([...new Set(entries.map(e=>e[0]))].map(async file=>[file,await radioLoadBank(file,ctx)])))}
 catch(e){
   // A missing traffic bank is silence, not an excuse to use another actor.
   if(trafficRole)throw e;
   // A new bank may fail to load (offline or cache eviction). Drop only
   // the regional extension and retry a recorded base line of this actor.
   if(regionalTable&&line.parts.some(t=>regionalTable[t]&&!table?.[t]&&!expanded?.[t])&&isCurrent()&&!playback.cancelled){
     const replacement=radioLine(line.group||'position',line.speaker,line.parts.slice(1),identity,false);
     if(replacement){Object.assign(line,replacement,{expansion:replacement.expansion||null});radioCaption(line);return radioPlay(line,playback,isCurrent,done)}
   }
   if(line.expansion&&isCurrent()&&!playback.cancelled){
     const fallback=radioExpansionFallback(line.expansion);
     const replacement=fallback!==line.expansion?radioLine(fallback,line.speaker,line.parts.slice(1),identity,line.regional!==false):null;
     if(replacement){Object.assign(line,replacement,{expansion:null});radioCaption(line);return radioPlay(line,playback,isCurrent,done)}
   }
   // No mid-chase switch to a different recording actor. Report failure
   // to the existing queue recovery and let the next message proceed.
   throw e
 }
 if(!isCurrent()||playback.cancelled||!radioAudioEnabled(!!line.test))return false;
 // Single channel through existing WebAudio context. Schedule complete
 // sentence fragments, not separate words. Decoded banks have padded boundaries.
 const gain=playback.gain=ctx.createGain();gain.gain.value=[0,.47,.90,1.18][profile.policeRadioVolume??2]||.90;
 gain.connect(ctx.destination);
 const rate=identity.rate;let at=ctx.currentTime+.10;
 for(let i=0;i<entries.length;i++){
   const [bank,offset,length]=entries[i],src=ctx.createBufferSource(),buffer=banks.get(bank);
   src.buffer=buffer;if(src.playbackRate)src.playbackRate.value=rate;src.connect(gain);playback.sources.push(src);
   const duration=min(length,max(.01,buffer.duration-offset));
   if(i===entries.length-1)src.onended=()=>{if(!isCurrent()||playback.cancelled)return;try{gain.disconnect()}catch{};done()};
   src.start(at,offset,duration);at+=duration/rate+(identity.natural?.045:.075)
 }
 line.pending=false;line.talking=true;
 // Web Audio has its own clock. A suspended or throttled audio context
 // can stop advancing while performance.now() keeps running. The last
 // source's onended event is authoritative, with an audio-clock watchdog.
 playback.context=ctx;playback.endAt=at;line.deadline=Infinity;
 radioRemember(line);radioCue(false,!!line.test);return true
}
function radioStart(line,now){
 const a=policeRadio.active={...line,start:now,deadline:now+clamp(1.4+line.text.split(/\s+/).length/2.75,2.6,12.5),talking:false,pending:false};
 radioCaption(a);
 if(!radioAudioEnabled()){if(profile.policeRadioCaptions===true)radioRemember(a);return}
 const playback={sources:[],gain:null,cancelled:false};policeRadio.playback=playback;
 a.pending=true;a.deadline=now+20;
 radioPlay(a,playback,()=>policeRadio.active===a&&policeRadio.playback===playback,()=>{
   if(policeRadio.active!==a)return;
   policeRadio.playback=null;a.pending=false;a.talking=false;a.deadline=radioClock()+.25;radioCue(true)
 }).then(ok=>{
   if(!ok&&policeRadio.active===a){a.pending=false;a.deadline=radioClock()+.2;radioAbortSpeech()}
 }).catch(()=>{
   if(policeRadio.active!==a)return;
   radioAbortSpeech();a.deadline=radioClock()+.3;
   if(profile.policeRadioCaptions===true)radioRemember(a)
 })
}
async function radioTest(){
 if(!radioAudioEnabled(true)){if(typeof tip==='function')tip('Bitte Ton und Polizeifunk einschalten.');return}
 radioStopTest();
 try{
   // enableEngine creates/resumes the shared AudioContext during this
   // button's real click, including browsers with strict autoplay rules.
   if(typeof enableEngine==='function')enableEngine().catch(()=>{});
   if(!radioAudioEnabled(true))return;
   const line={...radioLine('test','Dispatch',[],radioSpeakerProfile('Dispatch',true)),test:true},p={sources:[],gain:null,cancelled:false};
   policeRadio.test=p;
   const ok=await radioPlay(line,p,()=>policeRadio.test===p,()=>{policeRadio.test=null;radioCue(true,true)});if(!ok&&policeRadio.test===p)radioStopTest();
 }catch{radioStopTest();if(typeof tip==='function')tip('Polizeifunk konnte nicht abgespielt werden. Bitte Ton im Browser prüfen.')}
}
function radioWitness(){
 return opponents.filter(o=>policeReady(o)&&o.knows).sort((a,b)=>dist2(a,race.lastSeen||player)-dist2(b,race.lastSeen||player))[0]||null
}
function radioCivilianImpact(details){
 const m=policeRadio,r=race,car=details.target;
 if(!car?.traffic||car.police||!Number.isFinite(details.impact)||details.impact<7||elapsedSim-(m.keyAt['civilianImpact']??-Infinity)<8)return;
 // Check the actual sightline at contact, not merely the last pursuit
 // position. A non-pursuing patrol can also witness a fresh collision.
 let witness=null,distance=Infinity;
 for(const o of opponents){
   if(!policeReady(o)||(!r.wanted&&!o.patrol))continue;
   const d=dist2(o,player);
   if(d<distance&&canSpot(o,player)){witness=o;distance=d}
 }
 const air=!!(r.wanted&&helicopter?.seen&&dist2(helicopter,player)<152&&player.y<helicopter.y-4&&!overheadCover(player.x,player.z,player.y)&&aerialLineClear(helicopter,player));
 if(!witness&&!air)return;
 // Ground/Air One may supply observations, but their old voice recordings
 // do not contain these lines. Distinct traffic desk speakers relay them.
 const speaker=details.impact>=16?'Traffic Supervisor':'Traffic Control';
 if(radioSay('civilianImpact',speaker,'civilianImpact',[],4,'civilianImpact',8))m.lastReport=elapsedSim;
}
function radioPositionLine(info){return [info.heading,info.spoken].filter(Boolean).join(' ')}
function policeRadioEvent(kind,details={}){
 if(!race||!radioEnabled()||stage!=='drive')return;
 radioEnsureSession();
 if(kind==='civilianImpact'){radioCivilianImpact(details);return}
 if(!race.wanted)return;
 const r=race,known=r.lastSeen,seen=r.seen&&known&&r.t-known.at<.4;
 switch(kind){
  case 'containment':if(seen)radioSay('containment','Dispatch','containment',[],1,'seen',40);break;
  case 'roadblock':radioSay('block','Dispatch',details.more?'blockMore':'block',radioPositionParts(radioPosition(details.position)),2,'active',11);break;
  case 'breach':{
   const speaker=helicopter?.seen&&elapsedSim-(policeRadio.lastAirReport??-Infinity)>5?'Air One':details.unit?radioUnit(details.unit):'Dispatch';
   if(radioSay('breach',speaker,'breach',[],6,'breach',4)){policeRadio.lastReport=elapsedSim;if(speaker==='Air One')policeRadio.lastAirReport=elapsedSim}
   break
  }
  case 'offroadUnit':radioSay('all-terrain','Dispatch','offroadUnit',[],2,'active',36);break;
  // Minor damage is never radio-worthy. A genuinely disabled unit can
  // report once per chase minute, only on an otherwise idle search channel.
  case 'unitDamage':break;
  case 'unitDown':
   if(!r.seen&&!policeRadio.active&&!policeRadio.queue.length&&elapsedSim-policeRadio.lastReport>8)
     radioSay('unit-down',radioUnit(details.unit),'down',[],0,'lost',70);
   break;
  case 'impact':if(seen&&radioSay('impact',radioUnit(radioWitness()),'impact',radioPositionParts(radioPosition(known)),4,'seen',18))policeRadio.lastReport=elapsedSim;break;
  case 'end':radioSay('end','Dispatch',details.busted?'busted':details.sprayed?'sprayed':'escaped',[],6,'end',.2);break
 }
}
function radioObserve(){
 const m=policeRadio,r=race;if(!r)return;
 const t=elapsedSim,heat=r.wanted||0;
 if(!heat){m.heat=0;m.seen=false;m.rawSeen=false;m.air=false;m.airSeen=null;m.airRaw=null;m.lastAirReport=-Infinity;m.heavy=false;return}
 const known=r.lastSeen,seen=!!(r.seen&&known),info=known?radioPosition(known):null;
 const witness=seen?radioWitness():null,speaker=witness?radioUnit(witness):seen&&helicopter?.seen?'Air One':'Dispatch';
 if(!m.heat){
   radioSay('start',seen?speaker:'Dispatch',seen?'start':'startLost',seen?[...radioIdentityParts(known),...radioPositionParts(info)]:radioPositionParts(info),5,seen?'seen':'active',1);
   m.seen=seen;m.rawSeen=seen;m.seenSince=t;m.lastReport=t;m.lastPlace=info?.place||'';m.lastHeading=info?.heading||''
 }else{
   if(heat>m.heat)radioSay('heat-'+heat,'Dispatch',heat===6?'maximum':'backup',[],1,'active',30);
   if(seen!==m.rawSeen){m.rawSeen=seen;m.seenSince=t}
   if(seen!==m.seen&&t-m.seenSince>(seen?.4:1.25)){
     m.seen=seen;m.lastReport=t;
     if(seen)radioSay('reacquire',speaker,'reacquire',radioPositionParts(info),5,'seen',3);
     else radioSay('lost','Dispatch','lost',radioPositionParts(info),5,'lost',3)
   }
 }
 m.heat=heat;
 const air=!!helicopter,airVisible=!!helicopter?.seen;
 if(air&&!m.air){radioSay('air','Air One','air',[],1,'active',30);m.airSeen=airVisible;m.airRaw=airVisible;m.airSince=t;m.lastAirReport=t}
 if(air){
   if(airVisible!==m.airRaw){m.airRaw=airVisible;m.airSince=t}
   if(airVisible!==m.airSeen&&t-(m.airSince??t)>(airVisible?.55:1.45)){
     m.airSeen=airVisible;
     if(radioSay('air-status','Air One',airVisible?'airRegain':'airLost',airVisible?radioPositionParts(info):[],4,airVisible?'airSeen':'airLost',5)){m.lastAirReport=t;m.lastReport=t}
   }
 }else{m.airSeen=null;m.airRaw=null;m.lastAirReport=-Infinity}
 m.air=air;
 const heavy=opponents.some(o=>policeReady(o)&&!o.patrol&&o.heavyPolice);
 if(heavy&&!m.heavy&&heat>=4)radioSay('heavy','Dispatch','heavy',[],1,'active',45);m.heavy=heavy;
 if(!seen){
   if(m.seen===false&&t-m.lastReport>13&&known){radioSay('search','Dispatch','search',radioPositionParts(info),1,'lost',14);m.lastReport=t}
   return
 }
 const v=known,activity=v.air>.5?'airborne':v.u<-3.5?'reverse':v.ground===2&&v.speed>6?'offroad':v.drift>.4&&v.speed>13?'drift':v.boosting&&v.speed>12?'accelerating':info.speed>42?'fast':v.speed<2.0?'stopped':null;
 const reckless=v.air>.7&&v.speed>22||v.drift>.68&&v.speed>29||info.speed>56||v.ground===2&&v.speed>31;
 if(reckless&&t-(m.actionAt.reckless??-Infinity)>26&&t-m.lastReport>4.5){
   const fromAir=airVisible&&t-(m.lastAirReport??-Infinity)>7,reporter=fromAir?'Air One':speaker==='Air One'?'Air One':speaker;
   if(radioSay('reckless',reporter,reporter==='Air One'?'airReckless':'reckless',radioPositionParts(info),4,reporter==='Air One'?'airSeen':'seen',26)){
     m.actionAt.reckless=t;m.lastReport=t;if(reporter==='Air One')m.lastAirReport=t
   }
 }
 if(airVisible&&t-(m.lastAirReport??-Infinity)>9&&t-m.lastReport>5){
   if(radioSay('air-follow','Air One','airFollow',radioPositionParts(info),3,'airSeen',9)){
     m.lastAirReport=t;m.lastReport=t;m.lastPlace=info.place;m.lastHeading=info.heading
   }
 }
 if(activity&&t-(m.actionAt[activity]??-Infinity)>20&&t-m.lastReport>4){
   if(radioSay('action-'+activity,speaker,activity,radioPositionParts(info),4,'seen',20)){m.actionAt[activity]=t;m.lastReport=t;m.lastPlace=info.place;m.lastHeading=info.heading}
 }
 if(t-m.lastReport>5.5&&(info.place!==m.lastPlace||info.heading!==m.lastHeading||t-m.lastReport>10)){
   const extras=radioPositionParts(info);
   if(witness&&info.speed>3){
     const d=dist2(witness,known),rel=localAt({...known,a:atan2(known.vx,-known.vz)},witness.x,witness.z);
     if(d<65&&Math.random()<.38)extras.push(rel.f<-8?'I am behind the suspect.':rel.f>8?'I am ahead of the suspect.':'I am alongside the suspect.')
   }
   // Mix the location-specific reports with normal pursuit dialogue so a
   // long motorway chase does not alternate between the same two lines.
   const special=info.place!==m.lastPlace||Math.random()<.35;
   const contextGroup=special&&info.kind==='ramp'?'rampPosition':special&&info.kind==='motorway'?'roadPosition':speaker==='Air One'?'airVisual':'position';
   if(radioSay('position',speaker,contextGroup,extras,3,'seen',5.5)){m.lastPlace=info.place;m.lastHeading=info.heading;m.lastReport=t}
 }
}
function policeRadioFrame(){
 radioEnsureSession();radioAudioState();
 if(!race||stage!=='drive'||!radioEnabled()||(typeof document!=='undefined'&&document.hidden))return;
 const m=policeRadio,now=radioClock();
 if(elapsedSim-m.lastSample>=.18){m.lastSample=elapsedSim;radioObserve()}
 m.queue=m.queue.filter(radioValid);
 // Validate messages BEFORE they go on the air. Once playing, the
 // transmission is a historical observation; let it finish. A new lost/
 // regained-contact report follows rather than cutting off a spoken word.
 if(m.active){
   const a=m.active,p=m.playback;
   const finishedWatchdog=a.talking&&p?.context?.state==='running'&&p.context.currentTime>(p.endAt??Infinity)+2;
   const expiredPending=a.pending&&(!radioValid(a)||now-a.start>20);
   const expiredSilent=!a.pending&&!a.talking&&now>=a.deadline;
   if(expiredPending||expiredSilent||finishedWatchdog){
     radioAbortSpeech();m.active=null;radioCaption();m.nextAt=now+.65;
   }else radioCaption(a);
 }
 if(!m.active&&now>=m.nextAt&&m.queue.length)radioStart(m.queue.shift(),now)
}
