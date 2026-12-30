'use strict';
const themes=['Frühling','Sommer','Herbst','Winter'];
const selectedSeason=()=>wrap(round(Number(profile.fixedSeason)||0),4);
const selectedWeather=()=>clamp(round(Number(profile.weather)||0),0,11);
const weatherState={hour:profile.autoClock?16.8:profile.fixedHour,season:profile.autoSeason?0:selectedSeason(),sTo:profile.autoSeason?0:selectedSeason(),hTo:null,age:0,hold:0,rain:0,wet:0,fog:.10,storm:0,flash:0,frontAge:0,front:0,frontCycle:0,rareWeather:0,cloud:.18,wind:.12,snow:0,snowCover:0,extreme:0,nextLightning:8,thunderDelay:0};
// Each night has rare, weather-dependent festival fireworks. The show
// clock advances with simulation time, so the photo mode freezes it.
weatherState.sunsetStyle=floor(Math.random()*4);
weatherState.sunsetTarget=weatherState.sunsetStyle;
let festivalShow=null,festivalWait=24+Math.random()*32;
const festivalSites=[[-338,327],[650,315],[-560,-410],[-320,-840],[400,-360],[-400,740],[740,-720],[75,515]];
const festivalColors=['ffb44f','ff596f','fca9ef','9b7dff','60d6ff','b8ffb7','ffe8b0'];
function makeFestival(viewer,seed){
 const rand=rng(seed),sites=festivalSites.map(([x,z])=>({x,z}));
 const site=sites.reduce((a,b)=>abs(dist2(b,viewer)-270)<abs(dist2(a,viewer)-270)?b:a);
 const base=height(site.x,site.z);
 const bursts=[];
 for(let j=0;j<10;j++){
   const start=j*1.63+rand()*.55,az=rand()*TAU,spread=15+rand()*32;
   const x=site.x+cos(az)*spread,z=site.z+sin(az)*spread,y=base+59+rand()*42;
   const color=festivalColors[(j+floor(rand()*festivalColors.length))%festivalColors.length],gold=j%4===3;
   const sparks=[];
   for(let k=0;k<44;k++){
     const vertical=2*rand()-1,a=rand()*TAU,rad=sqrt(max(0,1-vertical*vertical)),speed=(gold?10:17)+rand()*12;
     sparks.push({vx:cos(a)*rad*speed,vy:vertical*speed,vz:sin(a)*rad*speed,phase:rand()*TAU,life:2.1+rand()*1.1,color:k%9===0?'fff6e3':color});
   }
   bursts.push({start,x,y,z,base,color,gold,sparks})
 }
 return {age:0,duration:21,bursts,x:site.x,z:site.z}
}
function festivalEligible(w=weatherState){
 const night=1-smooth(-.23,.18,sin((w.hour-6)*PI/12));
 return night>.85&&w.rain<.14&&w.fog<.40&&w.cloud<.68&&w.storm<.18&&(w.snow||0)<.16
}
function tickFestival(dt){
 if(!festivalEligible()){festivalShow=null;return}
 if(festivalShow){festivalShow.age+=dt;if(festivalShow.age>=festivalShow.duration){festivalShow=null;festivalWait=55+Math.random()*70}return}
 festivalWait-=dt;
 if(festivalWait<=0&&typeof player!=='undefined'&&player)festivalShow=makeFestival(player,floor(Math.random()*4294967296));
}
function weights(v=weatherState.season) {
  const w=[0,0,0,0],a=floor(v),t=smooth(0,1,v-a);
  w[wrap(a,4)]=1-t;w[wrap(a+1,4)]=t;if(arguments.length===0){const snow=clamp(weatherState.snowCover||0);for(let i=0;i<4;i++)w[i]*=1-snow;w[3]+=snow}return w;
}
// Allocation-free scalar used by wheel contacts and snow tracks.
function winterWeight(){
 const s=weatherState.season,a=floor(s),t=smooth(0,1,s-a);
 return mix(wrap(a,4)===3?1-t:wrap(a+1,4)===3?t:0,1,clamp(weatherState.snowCover||0))
}
function daylight(){
  const el=sin((weatherState.hour-6)*PI/12);
  return {day:smooth(-.20,.42,el),dusk:1-smooth(.01,.43,abs(el)),el,night:1-smooth(-.23,.18,el)};
}
const weatherNames=['Dynamisch','Klar','Nebel','Regen','Gewitter','Starkregen','Wolkig','Sonnenschauer','Schnee','Schneesturm','Sturmregen','Bodennebel'];
const timePresets=[['Automatisch',null],['Sonnenaufgang',6.5],['Vormittag',9],['Mittag',12],['Goldene Stunde',16.8],['Sonnenuntergang',18.2],['Nacht',22],['Blaue Stunde',19.25],['Mitternacht',0]];
const worldOptions={weather:weatherNames,time:timePresets.map(a=>a[0]),season:['Automatisch',...themes]};
function worldOptionIndices(k){const indices=worldOptions[k].map((_,i)=>i);return k==='time'?indices.sort((a,b)=>(timePresets[a][1]??-1)-(timePresets[b][1]??-1)):indices}
function currentWorldStatus(){
 const w=weatherState,h=wrap(w.hour,24),minutes=floor(h*60);
 const liveWeather=w.snow>.24?(w.extreme>.62?'Schneesturm':'Schnee'):w.rain>.20?(w.extreme>.65?'Sturmregen':w.storm>.36?'Gewitter':w.rain>.82?'Starkregen':w.cloud<.5?'Sonnenschauer':'Regen'):w.fog>.48?'Nebel':w.cloud>.45?'Wolkig':'Klar';
 return {weather:selectedWeather()?weatherNames[selectedWeather()]:liveWeather,time:String(floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0'),season:themes[profile.autoSeason?wrap(round(w.season),4):selectedSeason()],hour:h};
}
// Road surface and its state under the car, for the condition tile.
const surfaceNames=['Asphalt','Schotter','Wiese'];
function roadCondition(v){
 const w=weatherState.wet||0,state=winterWeight()>.65?'snow':w>.35?'wet':w>.12?'damp':'dry';
 return {state,text:state==='snow'&&v.ground===2?'Schnee':surfaceNames[v.ground]+' · '+{snow:'Schnee',wet:'Nass',damp:'Feucht',dry:'Trocken'}[state]}
}
function weatherSymbol(live=currentWorldStatus()){
 const n=live.weather;
 if(/Schnee/.test(n))return 'wxSnow';
 if(n==='Gewitter'||n==='Sturmregen')return 'wxStorm';
 if(n==='Sonnenschauer')return 'wxShower';
 if(/regen/i.test(n))return 'wxRain';
 if(/nebel/i.test(n))return 'wxFog';
 if(n==='Wolkig')return 'wxCloud';
 return live.hour<6||live.hour>=20?'wxNight':'wxClear'
}
const REPORT_KEY='sakura-world-reports-v1',REPORT_CATEGORIES=['Grafik / LOD','Straße / Karte','Kollision / Physik','NPC / Polizei','Sound','Sonstiges'];
function readWorldReports(){try{const list=JSON.parse(localStorage.getItem(REPORT_KEY)||'[]');return Array.isArray(list)?list.filter(r=>r&&typeof r.id==='string'&&Number.isFinite(r.x)&&Number.isFinite(r.z)&&abs(r.x)<=WEDGE+100&&abs(r.z)<=WEDGE+100&&typeof r.comment==='string').slice(0,150):[]}catch(e){return []}}
let worldReports=readWorldReports(),reportSequence=0;
function makeReportDraft(p,source='Fahrzeug'){
 const x=clamp(p.x,-WEDGE,WEDGE),z=clamp(p.z,-WEDGE,WEDGE),n=nearest(x,z);
 return {id:'r-'+Date.now().toString(36)+'-'+(++reportSequence).toString(36),x,z,y:Number.isFinite(p.y)?p.y:driveHeight(x,z),heading:p.a||0,district:zone(x,z),road:n.r?.title||'',roadDistance:round(n.d||0),source,conditions:currentWorldStatus(),car:models[player.id]?.name||'',created:new Date().toISOString(),version:133,category:REPORT_CATEGORIES[0],radius:30,comment:''}
}
function persistWorldReports(){try{localStorage.setItem(REPORT_KEY,JSON.stringify(worldReports));return true}catch(e){return false}}
function clearAllWorldReports(){
 const previous=worldReports;
 worldReports=[];
 if(!persistWorldReports()){worldReports=previous;return false}
 // Drop only navigation stops pointing to deleted reports; leave all
 // ordinary waypoints, cars, settings, credits and progression intact.
 const stops=navigationStops(),remaining=stops.filter(s=>!s.id.startsWith('report:'));
 if(remaining.length!==stops.length){
   navStops=remaining;waypoint=remaining[0]?.id||null;
   if(typeof navMemo!=='undefined')navMemo=null;
   if(typeof releaseNavigationGuide==='function')releaseNavigationGuide()
 }
 return true
}
function storeWorldReport(draft,comment,category,radius){
 comment=String(comment||'').trim().slice(0,1000);if(!draft||!comment)return null;
 const r={...draft,comment,category:REPORT_CATEGORIES.includes(category)?category:REPORT_CATEGORIES[0],radius:clamp(round(Number(radius)||30),5,150),updated:new Date().toISOString()};
 const i=worldReports.findIndex(o=>o.id===r.id);if(i>=0)worldReports[i]=r;else if(worldReports.length<150)worldReports.push(r);else return null;
 return {report:r,persisted:persistWorldReports()};
}
function exportWorldReports(){return JSON.stringify({game:'Sakura Overdrive',schema:1,version:133,coordinateSystem:'Spielwelt, X/Z in Metern; Y Höhe',reports:worldReports},null,2)}
function worldSelection(k){
 if(k==='weather')return selectedWeather();
 if(k==='season')return profile.autoSeason?0:1+selectedSeason();
 return profile.autoClock?0:timePresets.reduce((best,p,i)=>i&&abs(p[1]-profile.fixedHour)<abs(timePresets[best][1]-profile.fixedHour)?i:best,1)
}
function syncWorldSelects(){
 if(typeof document==='undefined'||!document.querySelectorAll)return;
 for(const el of document.querySelectorAll('[data-world-select]'))if(document.activeElement!==el)el.value=String(worldSelection(el.dataset.worldSelect))
}
function setWorld(k,i){
 i=clamp(round(Number(i)||0),0,worldOptions[k].length-1);
 const w=weatherState;
 if(k==='weather'){
   profile.weather=i;w.frontAge=0;w.rareWeather=0;w.frontCycle=0;
   // Manual selection is a fixed preset, not a slowly drifting front.
   if(i){applyFixedWeather(i,true);resetSeasonalParticles()}
   else {w.front=0;w.weatherMode=0}
 }
 else if(k==='time'){
   profile.autoClock=i===0;w.hold=0;
   if(i===5||i===4)w.sunsetTarget=(round(w.sunsetTarget)+1)%4;
   if(i){const h=timePresets[i][1];profile.fixedHour=h;w.hTo=w.hour+wrap(h-wrap(w.hour,24)+12,24)-12;if(abs(w.hTo-w.hour)<.02){w.hour=h;w.hTo=null}}
   else w.hTo=null
 }else if(k==='season'){
   profile.autoSeason=i===0;w.age=0;
   if(i){
     profile.fixedSeason=i-1;w.season=w.sTo=profile.fixedSeason;
     resetSeasonalParticles();
   }else{
     // Start the automatic cycle from the actual chosen season, not
     // an old transition that was pending before manual mode.
     w.season=w.sTo=wrap(round(w.season),4)
   }
 }
 // The settings and quick-world previews must respond now, not after unpausing physics.
 // Only explicit user selections are applied; the automatic world clock
 // and events do not progress while the settings panel is open.
 if(typeof liveSettingsActive==='function'&&liveSettingsActive()&&i){
   if(k==='time'){w.hour=timePresets[i][1];w.hTo=null;w.sunsetStyle=w.sunsetTarget}
 }
 note(worldOptions[k][i],{weather:'Wetter',time:'Tageszeit',season:'Jahreszeit'}[k],1.5);saveGame();syncWorldSelects();
 if(typeof updateWorldReadout==='function')updateWorldReadout()
}
function changeSeason(){setWorld('season',1+wrap(round(weatherState.sTo)+1,4))}
function changeTime(){const h=wrap(weatherState.hTo??weatherState.hour,24),next=worldOptionIndices('time').find(i=>i&&timePresets[i][1]>h+.22);setWorld('time',next??worldOptionIndices('time').find(i=>i))}
function changeWeather(){setWorld('weather',((profile.weather||0)+1)%weatherNames.length)}
// Rain, visibility, electricity, cloud cover, gusts, snow, extreme severity.
const atmospherePresets=[null,[0,.045,0,.16,.10,0,0],[0,.83,0,.65,.09,0,0],[.65,.30,0,.78,.32,0,0],[1,.56,1,.94,.75,0,.28],[1,.68,.12,.98,.64,0,.48],[0,.14,0,.65,.20,0,0],[.36,.12,0,.39,.22,0,0],[0,.34,0,.78,.27,.70,0],[0,.84,0,.99,1,1,1],[1,.82,1,1,1,0,1],[0,.67,0,.27,.05,0,0]];
function resetSeasonalParticles(){
 // A manual selection must not leave previous seasons' falling leaves,
 // flakes or ground litter lingering around the camera.
 if(typeof gpu!=='undefined'&&gpu&&typeof resetFoliage==='function')resetFoliage();
 if(typeof rainCamera!=='undefined'){rainCamera=null;rainMeshAt=-99}
}
function applyFixedWeather(mode,reset=false){
 const w=weatherState,[rain,fog,storm,cloud,wind,snow,extreme]=atmospherePresets[mode]||atmospherePresets[1];
 w.rain=rain;w.fog=fog;w.storm=storm;w.cloud=cloud;w.wind=wind;w.snow=snow;w.extreme=extreme;
 w.wet=rain;w.snowCover=snow*.96;w.frontAge=0;w.rareWeather=0;w.weatherMode=mode;
 if(reset){w.flash=0;w.thunderDelay=0;w.nextLightning=8}
}
// Loading a saved fixed preset must not briefly start in clear weather,
// then visibly morph into that preset after the first drive begins.
if(selectedWeather())applyFixedWeather(selectedWeather(),true);
function tickAtmosphere(dt){
 const w=weatherState,mode=selectedWeather(),winter=weights(w.season)[3]>.58;
 if(mode){
   applyFixedWeather(mode,w.weatherMode!==mode);
 }else{
   if(w.weatherMode){w.front=0;w.frontAge=0;w.frontCycle=0;w.rareWeather=0}
   w.weatherMode=0;
   w.frontAge=(w.frontAge||0)+dt;
   if(w.frontAge>78){
     w.front=(w.front+1)%5;w.frontAge=0;w.frontCycle=(w.frontCycle||0)+1;
     w.rareWeather=w.frontCycle%5===4?(winter?9:10):0;
     if(stage==='drive')note(w.rareWeather?weatherNames[w.rareWeather]:['Klar','Wolkenfront',winter?'Schneefront':'Regenfront','Gewitterfront','Aufklaren'][w.front],'Wetterwechsel',1.6)
   }
   const dynamic=[1,6,winter?8:3,winter?8:4,7][w.front],preset=atmospherePresets[w.rareWeather||dynamic]||atmospherePresets[1];
   const [rain,mist,storm,cloud,gust,snow,extreme]=preset;
   w.rain=expTo(w.rain||0,rain,.155,dt);w.fog=expTo(w.fog||0,mist,.11,dt);
   w.cloud=expTo(w.cloud??.18,cloud,.065,dt);w.wind=expTo(w.wind||0,gust,.16,dt);
   w.extreme=expTo(w.extreme||0,extreme,.09,dt);w.snow=expTo(w.snow||0,snow,.12,dt);
   w.snowCover=expTo(w.snowCover||0,w.snow*.96,w.snow>w.snowCover?.028:.012,dt);
   w.wet=expTo(w.wet||0,w.rain,w.rain>w.wet?.10:.026,dt);w.storm=expTo(w.storm||0,storm,.16,dt);
 }
 w.flash=max(0,(w.flash||0)-dt*1.8);
 if(w.storm>.4){w.nextLightning-=dt;if(w.nextLightning<=0){w.flash=1;w.nextLightning=8+7*(.5+.5*sin(elapsedSim*1.3));w.thunderDelay=.9+1.7*(.5+.5*cos(elapsedSim));}}
 if(w.thunderDelay>0){w.thunderDelay-=dt;if(w.thunderDelay<=0&&typeof playSfx==='function')playSfx('thunder',.40,1,player)}
}
function tickWeather(dt){
  const w=weatherState;
  if(!profile.autoSeason){w.season=w.sTo=selectedSeason();w.age=0}
  else{
    if(w.sTo===w.season&&((w.age+=dt)>68)){w.sTo++;w.age=0;note(themes[wrap(w.sTo,4)],'Jahreszeitenwechsel')}
    w.season=min(w.sTo,w.season+dt*(w.sTo-w.season>1.01?.35:1/11));
  }
  tickAtmosphere(dt);
  const previousHour=wrap(w.hour,24);
  w.sunsetStyle=expTo(w.sunsetStyle,w.sunsetTarget,1.2,dt);
  if(w.hTo!==null) {
    w.hour+=clamp(w.hTo-w.hour,-dt*2.5,dt*2.5);
    if(w.hour===w.hTo){w.hour=wrap(w.hour,24);w.hTo=null}
  }else if(w.hold>0)w.hold-=dt;
  else if(graphicsTrial);
  else if(profile.autoClock)w.hour=wrap(w.hour+dt/14,24);
  else w.hour=wrap(profile.fixedHour,24);
  const hour=wrap(w.hour,24);
  if(profile.autoClock&&previousHour<9&&hour>=9&&hour<10)w.sunsetTarget=(round(w.sunsetTarget)+1+floor(Math.random()*3))%4;
  tickFestival(dt);
}
const runs=[
 {id:'free',name:'Freie Fahrt',badge:'Offene Welt',desc:'Freie Streckenwahl. Sammle beim Fahren und Driften Credits.',route:pass},
 {id:'race',name:'Sakura Circuit',badge:'Straßenrennen',desc:'Schlage drei Rivalen auf einer Runde über den Pass und durch Minato.',route:pass,pay:3800},
 {id:'rally',name:'Kitsune-Rallye',badge:'Zeitprüfung',desc:'Finde die schnellste Linie auf Schotter. Jedes Tor zählt.',route:gravel,pay:3400,limit:115},
 {id:'drift',name:'Minato Drift',badge:'Drift-Challenge',desc:'Erziele in 90 Sekunden 6.000 Punkte. Halte die Kette ohne Kollisionen.',route:dock,pay:2900,limit:90},
 {id:'chase',name:'Neonflucht',badge:'Verfolgung',desc:'Hänge zwei Streifenwagen ab. Halte 130 m Abstand für 6 Sekunden.',route:boulevard,pay:4200,limit:110},
 {id:'osaka',name:'Osaka Circuit',badge:'Rundstreckenrennen',desc:'Eine Runde auf dem fiktiven Kansai-Kurs mit Curbs, Boxen und drei Gegnern.',route:osakaCircuit,pay:4600},
 {id:'yuki-grand',name:'Yuki-Wald-Rallye',badge:'Wald-Zeitprüfung',desc:'Über zwei Kilometer durch verschneite Tannenwälder, schnelle Abfahrten, Kehren und lange Bergpassagen. Tiefschnee und Spurrillen fordern im Winter die Reifen.',route:yukiRally,pay:5800,limit:165}
];
const isCircuitRace=i=>i===1||i===5;
const isRallyRace=i=>i===2||i===6;
const zones=[
 {name:'Sakura-Pass',p:pass.at(0,-2.7)}, {name:'Minato City',p:boulevard.at(545)}, {name:'Kitsune-Wald',p:gravel.at(180)},
 {name:'Driftplatz',p:{x:plaza.x,z:plaza.z+32,a:0}},{name:'Ostgrat',p:pass.at(pass.length*.56)}, {name:'Kaihama · Sprungpark',p:rampApproach(ramps[1])}, {name:'Waldsprung',p:rampApproach(ramps[2])}, ...landmarks.slice(1).map(v=>({name:v.name,p:v.p})),...shelters.map(v=>({name:v.name,p:v})),...parkingHouses.map(v=>({name:v.name,p:parkingApproach(v)})),{name:hoshimiTrail.title,p:hoshimiTrail.at(10)},{name:fujimiTrail.title,p:fujimiTrail.at(10)},...ramps.filter((r,i)=>i!==1&&i!==2).map(r=>({name:r.name,p:rampApproach(r)}))
];
// District boundaries partition the full map; names and boundaries are reused
// by the HUD, map and dispatch system.
const districts=[
 {name:'Fujimi-Höhen',x0:-1030,x1:110,z0:-1030,z1:-435,label:[-25,-918],speed:35},
 {name:'Kitsune-Wald',x0:-1030,x1:-360,z0:-435,z1:116,label:[-743,-130],speed:30},
 {name:'Sakura-Pass',x0:-360,x1:380,z0:-435,z1:116,label:[-90,-115],speed:34},
 {name:'Ostgrat',x0:380,x1:1030,z0:-1030,z1:116,label:[770,-400],speed:35},
 {name:'Fujimi-Ost',x0:110,x1:380,z0:-1030,z1:-435,label:[238,-770],speed:34},
 {name:'Minato West',x0:-1030,x1:-260,z0:116,z1:665,label:[-725,505],speed:23},
 {name:'Minato City',x0:-260,x1:380,z0:116,z1:665,label:[90,515],speed:22},
 {name:'Kaihama',x0:380,x1:1030,z0:116,z1:665,label:[760,493],speed:27},
 {name:'Südliches Tal',x0:-1030,x1:1030,z0:665,z1:1030,label:[15,789],speed:33},
 {name:'Shiosai Außenring',x0:-WEDGE,x1:WEDGE+1,z0:1030,z1:WEDGE+1,label:[0,1180],speed:42},
 {name:'Fujimi Nordring',x0:-WEDGE,x1:WEDGE+1,z0:-WEDGE,z1:-1030,label:[125,-1220],speed:42},
 {name:'Kaihama Hochtrasse',x0:1030,x1:WEDGE+1,z0:-1030,z1:1030,label:[1250,120],speed:42},
 {name:'Nishiyama',x0:-WEDGE,x1:-1030,z0:-1030,z1:1030,label:[-1240,-140],speed:38}
];
function districtAt(x,z){
 return districts.find(d=>x>=d.x0&&x<d.x1&&z>=d.z0&&z<d.z1)||districts.at(-1)
}
function zone(x,z){return districtAt(x,z).name}
const HEAT_MAX=6;
const searchDuration=level=>12+level*3.35;
function markSeen(r,v){
 r.lastSeen={x:v.x,z:v.z,y:v.y,vx:v.vx,vz:v.vz,a:v.a,speed:v.speed,air:v.air,u:v.u,drift:v.drift,boosting:v.boosting,ground:v.ground,district:zone(v.x,v.z),at:r.t,model:v.id,paint:profile.cars[v.id].paint,color:paintHex(v.tune||profile.cars[v.id])};
 r.seen=true;r.escapeClock=0;
}
function searchRadius(r){
 return 28+min(145,(r.t-(r.lastSeen?.at??r.t))*9)+r.wanted*5
}
function timeLabel(t){return floor(t/60)+':'+String(floor(t)%60).padStart(2,'0')+'.'+floor(t%1*10)}
function money(v){return round(v).toLocaleString('de-DE')}
let helicopter=null;
let player=spawn(pass.at(0)),opponents=[],race=null,stage='home',lastStage='home',record=null;
let wall=0,elapsedSim=0,simulationTick=0,sceneryReady=false;
const netSnapshot=(id,v,tick)=>({id,tick,x:v.x,z:v.z,yaw:v.a,vx:v.vx,vz:v.vz,steer:v.steer,drift:v.drift,braking:v.braking,boost:v.boosting,model:v.id});
let message={text:'',sub:'',left:0};
let cinematic=null,cinematicCooldown=0,waypoint=null,navStops=[];
const NAV_STOP_LIMIT=8;
function clearNavigation(){waypoint=null;navStops=[];if(typeof navMemo!=='undefined')navMemo=null}
function navigationStops(){
 if(navStops.length&&waypoint===navStops[0].id)return navStops;
 const landmark=landmarks.find(l=>l.id===waypoint);
 return landmark?[{id:landmark.id,name:landmark.name,p:landmark.p,arrival:24}]:[];
}
function setNavigationTarget(target,append=false){
 if(!target||!Number.isFinite(target.p?.x+target.p?.z)||race?.index!==0)return false;
 const list=append?navigationStops().slice():[];
 if(list.length>=NAV_STOP_LIMIT||list.some(q=>q.id===target.id))return false;
 list.push({id:target.id,name:target.name,p:{x:target.p.x,z:target.p.z},arrival:target.arrival||14});
 navStops=list;waypoint=list[0].id;if(typeof navMemo!=='undefined')navMemo=null;
 return true
}
function removeNavigationStop(){
 const list=navigationStops().slice(0,-1);navStops=list;waypoint=list[0]?.id||null;if(typeof navMemo!=='undefined')navMemo=null
}
function navigationArrival(){
 const list=navigationStops(),target=list[0];
 if(!target||dist2(player,target.p)>target.arrival||player.air>1.5)return false;
 navStops=list.slice(1);waypoint=navStops[0]?.id||null;if(typeof navMemo!=='undefined')navMemo=null;
 note(navStops.length?'Zwischenziel erreicht':'Ziel erreicht',target.name,2.0);
 return true
}
const cinematicEnabled=()=>profile.cinematic!==false&&!(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
function resetCinematic(){cinematic=null;cinematicCooldown=0}
function startCinematic(kind,target,impact,nx=0,nz=0){
 if(stage!=='drive'||!cinematicEnabled()||!target)return false;
 // A disabled pursuit unit takes priority over the player impact from the same crash.
 // A roadblock shot runs to its end; it only replaces the crash of the same hit.
 if(kind==='block'){if(cinematic&&(cinematic.kind!=='crash'||cinematic.age>.12))return false}
 else{
   if(cinematic&&(kind!=='police'||cinematic.kind!=='crash'))return false;
   if(!cinematic&&cinematicCooldown>0)return false
 }
 const side=nx*cos(target.a)+nz*sin(target.a);
 cinematic={kind,target,impact,age:0,duration:kind==='block'?1.75:kind==='police'?(target.flip?2.28:1.72):1.24,side:abs(side)>.1?sign(side):1,heading:target.a};
 cinematicCooldown=7;return true
}
// Slow motion at the first contact with a police roadblock, once per block.
function roadblockCinematic(block,speed,nx=0,nz=0){
 if(!block||block.filmed||speed<11)return false;
 const lateral=localAt(block.point,player.x,player.z).s;
 if(!startCinematic('block',player,speed,nx,nz))return false;
 block.filmed=true;cinematic.heading=atan2(player.vx,-player.vz);
 // Film from the open side towards the middle of the road.
 cinematic.side=cos(cinematic.heading-block.point.a)*lateral>0?-1:1;return true
}
function advanceCinematic(dt){
 cinematicCooldown=max(0,cinematicCooldown-dt);
 if(!cinematic||!cinematicEnabled()||stage!=='drive'){cinematic=null;return 1}
 cinematic.age+=dt;
 if(cinematic.age>=cinematic.duration){cinematic=null;return 1}
 return mix(cinematic.kind==='block'?.20:cinematic.kind==='police'?.26:.34,1,smooth(.62,.98,cinematic.age/cinematic.duration))
}
function registerPlayerImpact(impact,nx=0,nz=0,reportImpact=true){
 if(!Number.isFinite(impact)||impact<7||stage!=='drive')return;
 const v=player;
 if(elapsedSim-(v.impactAt??-99)<.30)return;
 v.impactAt=elapsedSim;
 v.damage=clamp((v.damage||0)+(impact-5)*.012*playerDamageRate.body,0,.84);
 applyDirectionalDamage(v,impact,nx,nz);

 v.lastCrash={impact,nx,nz,at:elapsedSim};
 if(reportImpact&&typeof policeRadioEvent==='function')policeRadioEvent('impact');
 if(typeof emitCrashSparks==='function')emitCrashSparks(v,impact,nx,nz);
 if(typeof crashSound==='function')crashSound(impact,v);
 if(impact>=16)startCinematic('crash',v,impact,nx,nz);
}
function discoveryTick(){
 if(race?.index!==0||simulationTick%12!==0)return;
 profile.discovered??={};navigationArrival();
 for(const poi of landmarks){
   if(dist2(poi.p,player)>24&&dist2(poi,player)>22)continue;
   if(poi.type==='speed'||profile.discovered[poi.id])continue;
   profile.discovered[poi.id]=true;profile.credits+=poi.reward;
   note(poi.name,'Entdeckt · +'+poi.reward+' CR',2.6);saveGame();
 }
}
function cleanPassTick(){
 if(race?.index!==0||profile.traffic===false||simulationTick%6!==0||player.speed<15||player.hit>.06)return;
 for(const o of opponents){
   if(!o.traffic||o.crashed||o.finished||o.police||dist2(o,player)>9)continue;
   const f=localAt(player,o.x,o.z);
   if(f.f>1.1&&f.f<6&&abs(f.s)>2.25&&abs(f.s)<4.0&&player.speed>o.speed+5)o.cleanApproach=elapsedSim;
   if(f.f<-1.1&&f.f>-5&&abs(f.s)>2.2&&abs(f.s)<4.3&&elapsedSim-(o.cleanApproach??-999)<1.3&&elapsedSim-(o.passRewardAt??-999)>35){
     o.passRewardAt=elapsedSim;o.cleanApproach=-99;
     race.cleanPasses=(race.cleanPasses||0)+1;profile.credits+=35;
     note('Sauber überholt','+35 CR',1.3);
   }
 }
}
function note(text,sub='',time=2){message={text,sub,left:time}}
function newEvent(index,zoneIndex=0){
 for(const s of garages())if(s.doors){s.phase='idle';s.leaving=false;s.unseen=1}
 resetRoadside();policeBarricades=[];
 const run=runs[index],p=run.route,free=index===0;
 let start=free?zones[zoneIndex].p:index===3?zones[3].p:index===4?boulevard.at(320):index===6?p.at(34):p.at(0);
 player=spawn(start);helicopter=null;resetCinematic();clearNavigation();
 race={index,run,t:0,count:free?0:3,targets:[],cp:0,drift:0,chain:0,mult:1,grace:0,distance:0,coins:0,freePoints:0,hit:0,away:0,held:0,adv:0,start,reverse:0,recovery:0,resetTimer:0,wanted:0,suspicion:0,escapeClock:0,seen:false,amnesty:9,paintProgress:0,lastSeen:null,heat:0,levelTime:0,fleeTime:0,patrolClock:0,dispatchClock:0,searchAge:0};
 if(isCircuitRace(index)||isRallyRace(index)) {
   let n=Math.ceil(p.length/(isCircuitRace(index)?100:86));
   for(let i=1;i<=n;i++)race.targets.push({...p.at(i*p.length/n),s:i*p.length/n});
 }
 opponents=[];
 if(index===0){race.nextStreet=elapsedSim+95+50*abs(sin(elapsedSim+.54));if(profile.traffic!==false)trafficSpawn();patrolSpawn()}
 if(isCircuitRace(index))for(let i=0;i<3;i++) {
   let s=8+i*8, lane=(i%2===0?1:-1)*2.45;
   let o=spawn(p.at(s,lane),[14,17,18][i]);Object.assign(o,{s,lane,pace:1+i*.082,finished:false,paint:[2,3,1][i]});opponents.push(o)
 }
 if(index===4){
   race.wanted=2;race.amnesty=0;markSeen(race,player);
   for(let i=0;i<2;i++){
     let o=makeCop(boulevard.at(304-i*12,i?2.5:-2.5),1);opponents.push(o)
   }
   if(profile.autoClock){weatherState.hour=21.4;weatherState.hTo=null}
 }
 if(index===3&&profile.autoClock){weatherState.hour=18.5;weatherState.hTo=null}
 stage=free?'drive':'count';simulationTick=0;message.left=0;startReplay();resetView();resetFx();releaseKeys();
 if(free)note(zone(player.x,player.z),'Freie Fahrt',2.45)
}
function resetCar(){
 if(!race)return;
 const r=race,cp=r.cp>0?r.targets[r.cp-1]:null;
 let pt;
 if(r.targets.length)pt=cp||r.start;
 else {let n=nearest(player.x,player.z,-1,true);pt=n.r.at(n.s);if(cos(pt.a-player.a)<0)pt.a+=PI}
 let charge=player.nitro,wear={dirt:player.dirt||0,bodyWet:player.bodyWet||0,damage:player.damage,frontDamage:player.frontDamage,rearDamage:player.rearDamage,leftDamage:player.leftDamage,rightDamage:player.rightDamage,steerDamage:player.steerDamage};player=spawn(pt);Object.assign(player,wear);player.nitro=charge;
 r.chain=0;r.grace=0;r.held=0;r.reverse=0;if(r.index!==0)r.t+=3;
 resetCinematic();resetView();resetFx(true);note('Zurück auf der Strecke',r.index?'3 s Zeitstrafe':'',1.5)
}
function routeProgress(){
 if(!race?.targets.length)return 0;
 const r=race,p0=r.targets[r.cp-1]||r.start,p1=r.targets[r.cp];
 if(!p1)return r.run.route.length;
 let u=clamp(1-dist2(player,p1)/max(1,dist2(p0,p1)));
 return mix(p0.s||0,p1.s,u);
}
const place=()=>isCircuitRace(race?.index)?1+opponents.filter(o=>o.finished||o.s>routeProgress()).length:1;
function endEvent(win,why){
 const r=race,run=r.run;let t=r.t;const resultPlace=place();
 let pay=win?run.pay:(isCircuitRace(r.index)?[0,0,2400,1850,1250][resultPlace]:floor(run.pay*.18*clamp(r.distance/800)));
 let score=r.index===3?floor(r.drift):t;
 let best=profile.best[run.id],pb=!best||(r.index===3?score>best:score<best);
 if(r.index===2&&pb)finishReplay();
 if((win||isCircuitRace(r.index)||isRallyRace(r.index)||r.index===3)&&pb)profile.best[run.id]=score;
 profile.credits+=pay;
 record={win,why,pay,amount:r.index===3?money(score)+' Pkt.':timeLabel(t),pb:pb&&profile.best[run.id]===score};
 stage='result';resetCinematic();saveGame();showResults();releaseKeys()
}
function updateRivals(dt){
 let p=race.run.route;
 for(let i=0;i<opponents.length;i++){
   let o=opponents[i];if(o.finished)continue;
   const bend=abs(angle(p.at(o.s+54).a-p.at(o.s+7).a));
   const goal=clamp(38-24*bend,13,37*roadPerformance.speed)*o.pace;
   o.speed=clamp(o.speed+clamp(goal-o.speed,-12*dt,6.7*o.pace*roadPerformance.acceleration*dt),0,50*roadPerformance.speed);
   o.s+=o.speed*dt;
   if(o.s>=p.length){o.finished=true;o.finishTime=race.t;continue}
   let pos=p.at(o.s,o.lane+sin(o.s*.02+i)*.47);
   Object.assign(o,pos);o.y=height(o.x,o.z);o.vx=sin(o.a)*o.speed;o.vz=-cos(o.a)*o.speed;
   o.spin+=o.speed*dt/.355;o.braking=o.speed>goal+1;
 }
}
// Fictional arcade damage: relative collision speed drives wear on the
// police vehicle. Debounce overlapping contact circles to avoid double hits.
const COP_DURABILITY=118;
const heatCopCap=level=>[0,3,4,6,8,11,14][clamp(level,0,6)]||2;
const policeClasses=[{name:'Patrouille',id:1,hp:136,cap:1},{name:'Interceptor',id:2,hp:156,cap:1.15},{name:'Cruiser',id:4,hp:195,cap:.95},{name:'Einsatz-SUV',id:4,hp:460,cap:1.05},{name:'Landpolizei-Pickup',id:4,hp:300,cap:.98},{name:'Gepanzerter SWAT-Truck',id:4,hp:720,cap:.92},{name:'Geländewagen',id:4,hp:390,cap:1.06},{name:'Schwerer Geländewagen',id:4,hp:535,cap:1.02},{name:'Highway Interceptor',id:9,hp:205,cap:1.15},{name:'Polizei-Radpanzer',id:4,hp:980,cap:.80}];
// First wanted level at which each class may be sent out or join a roadblock.
const policeClassLevel=Object.freeze([1,3,2,4,1,5,3,5,4,6]);
const POLICE_CARRIER=9; // six wheels, unarmed
const HIGHWAY_POLICE=8,HIGHWAY_POLICE_SPEED=300/3.6;
const policeBodyNames=Object.freeze({0:'patrol',1:'interceptor',2:'cruiser',8:'highway'});
const RARE_INTERCEPTOR=.05; // share of interceptors with the black and white shards
function makeCop(p,kind=0){
 const c=policeClasses[kind],body=policeBodyNames[kind],t={...standard(c.id),...(body?policeShapes[body].stock:{}),engine:kind?2:1,brakes:1,driveTrain:1,neon:5,tyre:kind===4||kind===6||kind===7?1:standard(c.id).tyre},o=spawn(p,c.id,t);
 // Roadworthy pursuit setup: slightly heavier and better planted, not invulnerable.
 const spec=o.spec;spec.mass*=1.12;spec.acc*=1.10;spec.limit*=1.065;spec.grip*=1.12;spec.balance*=.86;spec.turn*=1.075;
 // Patrol cars of the first level: a little quicker off the line and on top.
 if(kind===0){spec.acc*=1.12;spec.limit*=1.09}
 if(kind===HIGHWAY_POLICE){
   // Sports car with a 300 km/h top speed. It has to build that speed up
   // through drive() like every other vehicle.
   Object.assign(spec,{limit:HIGHWAY_POLICE_SPEED+.9,acc:11.6,grip:1.34,balance:.80,mass:1620});o.highwayPolice=true
 }else if(kind===POLICE_CARRIER){
   Object.assign(spec,{mass:8600,base:3.4,limit:46*roadPerformance.speed,acc:8.2*roadPerformance.acceleration,grip:1.25,hp:620,turn:.80,offroadPolice:true});
   o.heavyPolice=o.offroadPolice=o.carrier=true;Object.assign(o,{bodyRadius:1.20,bodyAxle:1.72,bodyReach:1.75});t.wing=0;t.kit=0;t.rim=10
 }else if(kind>=3){Object.assign(o.spec,{mass:[0,0,0,3300,2650,5600,2820,3620][kind],base:2.96,limit:(kind===5?61:kind===6?70:68)*roadPerformance.speed,acc:(kind===5?9.5:kind===6?11.8:11.2)*roadPerformance.acceleration,grip:kind===6?1.32:1.23,hp:kind===5?560:kind===7?540:465,turn:kind===5?.86:kind===6?1.09:.96});o.heavyPolice=true;if(kind===5){o.armoredTruck=true;Object.assign(o,{bodyRadius:1.17,bodyAxle:1.55,bodyReach:1.62})}o.offroadPolice=kind===4||kind===6||kind===7;o.spec.offroadPolice=o.offroadPolice;t.wing=0;t.kit=0;t.rim=10}
 if(body)o.policeBody=body;
 if(kind===1&&Math.random()<RARE_INTERCEPTOR&&!opponents.some(v=>v.rareLivery&&!v.wreck))o.rareLivery=t.rareLivery=true;
 return Object.assign(o,{police:true,copClass:kind,tune:t,integrity:c.hp,maxIntegrity:c.hp,damage:0,stuck:0,memory:0,paint:0});
}
// Spawn only beyond the immediate camera frustum or behind actual occluders.
// The camera can be turned independently of the vehicle, including rear view.
function policeSpawnHidden(p,v=player,cam=(typeof gpu!=='undefined'?gpu?.cam:null),strict=false){
 const d=dist2(p,v);if(d<70)return false;
 const py=driveHeight(p.x,p.z)+1.0;
 if(opponents.some(o=>!o.finished&&dist2(o,p)<10)||solidPointBlocked(p.x,py,p.z,1.1))return false;
 if(d>262&&!strict)return true;
 let eye,heading,cone;
 if(cam?.eye&&cam?.target&&hypot(cam.eye[0]-v.x,cam.eye[2]-v.z)<32){
   eye=cam.eye;heading=atan2(cam.target[0]-eye[0],eye[2]-cam.target[2]);
   const aspect=clamp((typeof gpu!=='undefined'?gpu?.gl?.drawingBufferWidth/max(1,gpu?.gl?.drawingBufferHeight):1.6)||1.6,.55,2.5);
   cone=Math.atan(Math.tan((cam.fov||.95)*.5)*aspect)+.18;
 }else{heading=v.a+(typeof cameraTurn==='number'?cameraTurn:0)+(typeof lookingBack!=='undefined'&&lookingBack?PI:0);cone=1.16;eye=[v.x,v.y+2.1,v.z]}
 if(abs(angle(atan2(p.x-eye[0],eye[2]-p.z)-heading))>cone)return true;
 const from={x:eye[0],y:eye[1],z:eye[2]},to={x:p.x,y:py,z:p.z};
 if(sightBlocked(from,to,0,0))return true;
 const n=max(2,Math.ceil(hypot(to.x-from.x,to.z-from.z)/6));
 for(let i=1;i<n;i++){const f=i/n;if(height(mix(from.x,to.x,f),mix(from.z,to.z,f))>mix(from.y,to.y,f)+.6)return true}
 return false
}
// Track the actual crossing of a spawned barrier, not just a collision
// or a nearby player. All distances are in the fictional game world.
function roadblockCrossings(r,v){
 for(const block of r.roadblocks||[]){
   if(block.breached||elapsedSim-block.at>34)continue;
   const q=localAt(block.point,v.x,v.z),last=block.previous;
   block.previous={f:q.f,s:q.s,x:v.x,z:v.z,y:v.y};
   if(!last||hypot(v.x-last.x,v.z-last.z)>24||abs(v.y-block.y)>3||abs(last.y-block.y)>3)continue;
   if(!block.approach&&abs(q.f)<20&&abs(q.s)<block.width+2&&abs(last.f)>1.2)block.approach=sign(last.f);
   if(abs(q.f)>35)block.approach=0;
   const crossed=block.approach&&sign(q.f)===-block.approach&&abs(q.f)>2.2+(block.depth||0)&&abs(q.f)<16+(block.depth||0)&&abs(q.s)<block.width+.6;
   if(!crossed||!(elapsedSim-(block.brokenAt??-99)<8)&&!block.members.some(o=>elapsedSim-(o.blockHitAt??-99)<8))continue;
   block.breached=true;block.breachedAt=elapsedSim;
   if(typeof policeRadioEvent==='function')policeRadioEvent('breach',{position:block.point,unit:block.members.find(policeReady),seen:!!r.seen});
   note('Straßensperre durchbrochen','Fahndung',1.8);addBounty(2500+750*(block.members.length-2),'Sperre durchbrochen');
 }
 r.roadblocks=(r.roadblocks||[]).filter(b=>elapsedSim-b.at<35&&!b.breached);
}
// Escalating fictional vehicle mix. Keep the two-unit spawn budget and
// hidden placement rules unchanged so barriers remain avoidable.
const roadblockClasses=Object.freeze({
 paved:Object.freeze([null,null,null,[2,2],[2,3],[3,7],[5,7]]),
 gravel:Object.freeze([null,null,null,null,[4,6],[6,7],[7,7]])
});
function roadblockClass(level,ground,side){
 const list=roadblockClasses[ground?'gravel':'paved'][clamp(round(level),3,6)];
 return list?.[side<0?0:1]??2
}
// Breakable wooden barriers fill the gap between the parked police cars.
let policeBarricades=[];
const BARRICADE={half:1.02,reach:2.15,height:1.12};
function placeBarricades(block,route,station){
 const gap=route.width-2.15-2.75;if(gap>=.75)fillBarricade(block,route,station,-gap,gap)
}
function fillBarricade(block,route,station,from,to){
 const gap=(to-from)/2;if(gap<.36)return;
 const n=max(1,round(gap/BARRICADE.half)),half=gap/n;
 for(let i=0;i<n;i++){
   const p=route.at(station,from+(2*i+1)*half);
   policeBarricades.push({t:'policeBarricade',x:p.x,z:p.z,a:p.a,y:driveHeight(p.x,p.z,block.y),s:1,half,block,at:elapsedSim,broken:false})
 }
}
// Motorway blocks: two to four cars, changing formations, and only classes
// that the current wanted level has already unlocked.
const motorwayFormations=['linie','versetzt','keil','fahrbahn','frei'];
const motorwayBlockKinds=Object.freeze([0,1,2,3,5,7,HIGHWAY_POLICE]);
function motorwayBlockPlan(level,width,dir=1,rng=Math.random){
 const pick=a=>a[min(a.length-1,floor(rng()*a.length))],edge=width-2.75,own=-dir;
 const count=level<=3?2+floor(rng()*2):level===4?2+floor(rng()*3):3+floor(rng()*2);
 const formation=pick(motorwayFormations),allowed=motorwayBlockKinds.filter(k=>policeClassLevel[k]<=level);
 const top=max(...allowed.map(k=>policeClassLevel[k])),best=allowed.filter(k=>policeClassLevel[k]===top);
 let lats=Array.from({length:count},(_,i)=>mix(-edge,edge,i/(count-1)));
 if(formation==='fahrbahn'){
   // Two cars close the player's own carriageway, the rest the other side.
   const near=[edge*own,max(2.9,edge-5.9)*own],far=[-edge*own,-max(2.9,edge-5.9)*own];
   lats=[...near,...far].slice(0,count)
 }else if(formation==='frei'){
   const spare=2*edge-5.35*(count-1),cuts=Array.from({length:count},()=>rng()*spare).sort((a,b)=>a-b);
   lats=cuts.map((v,i)=>-edge+v+5.35*i)
 }
 lats.sort((a,b)=>a-b);
 const lead=floor(rng()*count);
 // One of four cars stands almost lengthwise and leaves room for a barrier.
 const slim=count===4?(lead+1+floor(rng()*3))%4:-1;
 // At most one armoured truck per block: two of them do not fit side by side.
 let truck=false;const single=k=>k!==5?k:truck?3:(truck=true,5);
 return {formation,cars:lats.map((lat,i)=>({lat,
   along:formation==='versetzt'?(i%2?4.6:-4.6):formation==='keil'?dir*(1-abs(lat)/edge)*-6.5:formation==='frei'?mix(-3.2,3.2,rng()):mix(-.8,.8,rng()),
   turn:(i===slim?(rng()<.5?.3:-.3):PI/2)+(rng()<.5?PI:0)+mix(-.42,.42,rng())*(formation==='linie'||i===slim?.3:1),
   kind:single(i===lead?pick(best):pick(allowed))}))}
}
function barricadeTick(){
 if(!policeBarricades.length)return;
 const cars=[player,...opponents.filter(o=>!o.finished&&!o.roadblock&&!o.wreck)];
 for(const u of policeBarricades){
   if(u.broken)continue;
   for(const v of cars){
     if(abs(v.x-u.x)>6||abs(v.z-u.z)>6||abs(v.y-u.y)>1.5)continue;
     const q=localAt(u,v.x,v.z);if(abs(q.s)>u.half+.86||abs(q.f)>BARRICADE.reach)continue;
     const speed=hypot(v.vx,v.vz);if(speed<.8)continue;
     u.broken=true;u.block.brokenAt=elapsedSim;if(v===player)addBounty(200,'Sachschaden');
     const nx=-v.vx/speed,nz=-v.vz/speed,loss=min(speed*.09,2.2);
     if(v===player)roadblockCinematic(u.block,speed,nx,nz);
     v.vx+=nx*loss;v.vz+=nz*loss;v.speed=max(0,(v.speed||0)-loss);
     if(v===player&&speed>9){v.hit=max(v.hit||0,.16);registerPlayerImpact?.(min(5,speed*.13),nx,nz)}
     if(typeof emitRoadsideBreak==='function')emitRoadsideBreak(u,v,speed,nx,nz);
     break
   }
 }
 if(simulationTick%60===0)policeBarricades=policeBarricades.filter(u=>!u.broken&&(race?.roadblocks?.includes(u.block)||dist2(u,player)<140));
}
function roadblockTick(dt){
 if(!race||race.index!==0||race.wanted<3||!race.lastSeen)return;
 const r=race;roadblockCrossings(r,player);r.blockClock=(r.blockClock||0)+dt;
 const cap=r.wanted>=6?(onHighway(player)?2:3):r.wanted>=4?2:1,interval=r.wanted>=6?6.5:r.wanted>=5?8.5:12;
 if(r.blockClock<interval||!r.seen||(r.roadblocks||[]).length>=cap)return;
 r.blockClock=0;
 const known=r.lastSeen,rd=mainRoad(known);
 if(!rd.r||rd.r.width<4.6||rd.r.ground&&r.wanted<4)return;
 const route=rd.r,dir=cos(angle(known.a-route.at(rd.s).a))>0?1:-1;
 if(opponents.filter(o=>policeReady(o)&&!o.patrol).length+2>heatCopCap(r.wanted)+(route.motorway?4:2)*cap)return;
 let station=null;
 // The open motorway hides nothing nearby: set its block up far ahead instead.
 const far=(q,p)=>route.motorway&&dist2(q,p)>490;
 for(const distance of route.motorway?[235,330,455,530,580]:[145,190,235,280,330,390,455]){
   const q=rd.s+dir*distance;if(!route.closed&&(q<15||q>route.length-15))continue;
   const p=route.at(q);
   if(opponents.some(o=>policeReady(o)&&o.speed>8&&dist2(o,p)<95))continue;
   if(dist2(p,player)>(route.motorway?610:475)||tunnelAt(p.x,p.z)>.1||!far(p,player)&&!policeSpawnHidden(p,player,undefined,true)||roundaboutAt(p.x,p.z,14))continue;
   if((r.roadblocks||[]).some(b=>dist2(b.point,p)<90))continue;
   if([-1,1].every(side=>{const w=route.at(q,side*(route.width-2.15));return policeSpawnHidden(w,player,undefined,!far(w,player))})){station=q;break}
 }
 if(station==null){r.blockClock=max(0,interval-2);return}
 const point=route.at(station),block={at:elapsedSim,point,width:route.width,y:driveHeight(point.x,point.z),members:[],previous:null,approach:0,breached:false};
 if(route.motorway){
   const plan=motorwayBlockPlan(r.wanted,route.width,dir),cars=plan.cars;block.formation=plan.formation;
   for(const car of cars){
     const q=route.at(station+car.along,car.lat);q.a=angle(q.a+car.turn);
     const o=makeCop(q,car.kind);Object.assign(o,{roadblock:true,blockAt:elapsedSim});opponents.push(o);block.members.push(o);
     block.depth=max(block.depth||0,abs(car.along))
   }
   // Wooden barriers close what the cars leave open, shoulder included.
   const stops=[-route.width+.35,...cars.flatMap(car=>{const w=.12+2.4*abs(sin(car.turn))+.98*abs(cos(car.turn));return [car.lat-w,car.lat+w]}),route.width-.35];
   for(let i=0;i<stops.length;i+=2)fillBarricade(block,route,station,stops[i],stops[i+1])
 }else for(const side of [-1,1]){
   const q=route.at(station,side*(route.width-2.15));q.a+=PI/2;
   const kind=roadblockClass(r.wanted,route.ground,side);
   const o=makeCop(q,kind);Object.assign(o,{roadblock:true,blockAt:elapsedSim});opponents.push(o);block.members.push(o);
 }
 if(!route.motorway)placeBarricades(block,route,station);
 (r.roadblocks??=[]).push(block);
 if(typeof policeRadioEvent==='function')policeRadioEvent('roadblock',{position:point,more:r.roadblocks.length>1});
 note('Straßensperre voraus','Fahndung',1.9)
}

// Pursuit record: real-time clock, disabled police cars and a bounty that
// grows with every offence. Points only; the escape payout is unchanged.
const wreckBounty=Object.freeze([1500,2500,3000,6000,4000,12000,5000,9000,8000,18000]);
// The wanted level rises through what happens in the chase. Every offence is
// worth a share of the next level; being seen alone fills less than half.
const heatSteps=Object.freeze([0,100,170,260,380,520]),heatDwell=Object.freeze([0,18,25,32,40,48]);
const heatEvents=Object.freeze({'Schwerer Unfall':28,'Unfall':8,'Geisterfahrer':16,'Sachschaden':2,'Sperre durchbrochen':85,'Polizeiauto zerstört':65,'Flucht':24});
const heatUnlocks=Object.freeze(['','','Verstärkung mit Cruisern','Interceptor und Straßensperren','Highway Interceptor und Hubschrauber','SWAT-Truck und Frontalangriffe','Maximale Fahndung']);
function addHeat(points,label=''){
 const r=race;if(!r||r.index!==0||!r.wanted||!(points>0))return;
 r.heat=(r.heat||0)+points;if(!label)return;
 const share=r.heatShare??={};share[label]=(share[label]||0)+points
}
function heatProgress(r=race){return r.wanted>=HEAT_MAX?1:clamp((r.heat||0)/heatSteps[r.wanted||1])}
function heatTick(dt){
 const r=race,step=heatSteps[r.wanted];r.levelTime=(r.levelTime||0)+dt;
 if(r.seen){
   if(r.heat<step*.45)r.heat=min(step*.45,(r.heat||0)+dt*step*.45/70);
   // Three quarters of a minute at speed with the police behind is an escape.
   if(player.speed>12){r.fleeTime=(r.fleeTime||0)+dt;if(r.fleeTime>=45){r.fleeTime=0;addHeat(heatEvents.Flucht,'Flucht')}}
 }else r.heat=max(0,(r.heat||0)-dt*step*.008);
 if(r.wanted>=HEAT_MAX||r.heat<step||r.levelTime<heatDwell[r.wanted])return;
 const why=Object.entries(r.heatShare||{}).sort((a,b)=>b[1]-a[1])[0]?.[0]||'Flucht',rest=min(r.heat-step,step*.2);
 r.wanted++;Object.assign(r,{heat:rest,heatShare:{},levelTime:0});addBounty(r.wanted*1000,'Fahndungsstufe '+r.wanted);if(r.wanted>=4)reinforcements();
 note('Fahndungsstufe '+r.wanted,why+' · '+heatUnlocks[r.wanted],2.4)
}
function pursuitStats(){
 const r=race;if(!r||r.index!==0||!r.wanted)return null;
 return r.pursuit??={time:0,wrecks:0,bounty:500,crimes:{},flash:'',flashAt:-99}
}
function addBounty(points,label='',quiet=false){
 const p=pursuitStats();if(!p||!(points>0))return;
 p.bounty+=points;if(heatEvents[label])addHeat(heatEvents[label],label);
 if(label)p.crimes[label]=(p.crimes[label]||0)+1;
 if(label&&!quiet){
   // Offences in quick succession add up in one message.
   p.flashSum=elapsedSim-p.flashAt<1.2?(p.flashSum||0)+points:points;p.flash=label;p.flashAt=elapsedSim
 }
}
function pursuitTick(dt){
 const p=pursuitStats(),v=player;if(!p)return;
 p.simTime=(p.simTime||0)+dt;p.bounty+=dt*12*race.wanted;
 if(simulationTick%30)return;
 // Speeding and wrong-way driving are continuing offences.
 const rd=mainRoad(v),on=rd.r&&rd.d<rd.r.width*1.1,limit=on&&rd.r.highway?43:districtAt(v.x,v.z).speed;
 if(v.speed>limit+3)addBounty((v.speed-limit)*.9,'Raserei',true);
 if(on&&rd.r.motorway&&v.speed>14){
   const q=rd.r.at(rd.s),lat=(v.x-q.x)*cos(q.a)+(v.z-q.z)*sin(q.a),along=v.vx*sin(q.a)-v.vz*cos(q.a);
   p.wrongWay=along*lat>0&&abs(lat)>1.6&&abs(along)>12?(p.wrongWay||0)+.25:0;
   if(p.wrongWay>=1.5){p.wrongWay=0;addBounty(400,'Geisterfahrer')}
 }else p.wrongWay=0
}
function pursuitTime(p){return p.time||p.simTime||0}
function pursuitClock(t){const s=floor(t),h=floor(s/3600);return (h?h+':'+String(floor(s/60)%60).padStart(2,'0'):floor(s/60))+':'+String(s%60).padStart(2,'0')}
function finishPursuit(){
 const p=race?.pursuit;if(!p)return '';
 race.pursuit=null;
 const old=profile.pursuitRecords||{},now={bounty:round(p.bounty),time:floor(pursuitTime(p)),wrecks:p.wrecks};
 const best=Object.keys(now).some(k=>now[k]>(old[k]||0));
 profile.pursuitRecords={bounty:max(old.bounty||0,now.bounty),time:max(old.time||0,now.time),wrecks:max(old.wrecks||0,now.wrecks)};
 race.lastPursuit=now;
 return 'Kopfgeld '+money(now.bounty)+(now.bounty>(old.bounty||0)?' (Rekord)':'')+' · '+pursuitClock(now.time)+' · '+now.wrecks+' zerstört'+(best&&now.bounty<=(old.bounty||0)?' · Neuer Rekord':'')
}
function policeReady(o){return !!o.police&&!o.wreck&&!o.finished}
// Strong off-centre impacts inject angular momentum into the entire wreck.
function policeFlipImpact(o,h){
 const lateral=h.nx*cos(o.a)+h.nz*sin(o.a);
 if(o.heavyPolice)return abs(lateral)>.72&&h.impact>=(o.carrier?50:o.copClass===5?39:32);
 const extra=o.copClass==null?0:4;
 return h.impact>=31+extra||h.impact>=16.5+extra&&abs(lateral)>.55
}
function startPoliceFlip(o,h){
 if(o.flip&&!o.flip.settled||elapsedSim-(o.lastFlipAt??-99)<.5)return;
 o.lastFlipAt=elapsedSim;
 const lateral=h.nx*cos(o.a)+h.nz*sin(o.a),dir=sign(lateral)||sign(o.rot)||1;
 o.flip={r:o.flip?.r||0,vr:dir*clamp(2.65+h.impact*.17,5.1,12.5),p:0,vp:clamp((h.nx*sin(o.a)-h.nz*cos(o.a))*h.impact*.044,-1.5,1.5),hop:.06,vy:clamp(1.5+(h.impact-13)*.135,1.9,5.5),age:0,settled:false,dir,contacts:0};
 o.vy=o.flip.vy;o.air=.06;o.drift=0;o.brakeForce=0;o.handbrake=false;o.burnout=0;o.roll=0;o.pitch=0;o.heave=0;
}
function advancePoliceFlip(o,dt){
 const f=o.flip;
 f.age+=dt;
 if(!f.settled){
   const oldHop=f.hop;
   f.vy-=9.81*dt;f.hop+=f.vy*dt;
   f.r+=f.vr*dt;f.p=clamp(f.p+f.vp*dt,-.42,.42);
   f.vr*=Math.exp(-dt*(f.hop>.02?.38:1.56));f.vp*=Math.exp(-dt*2.6);f.p*=Math.exp(-dt*1.45);
   if(f.hop<=0){
     if(oldHop>0&&f.vy<-1.25){
       f.contacts++;f.vy=-f.vy*(f.contacts<3?.28:.13);f.vr*=.68;
       if(dist2(o,player)<75){if(typeof emitCrashSparks==='function')emitCrashSparks(o,clamp(abs(f.vr)*2.6+abs(f.vy)*4,5,16),0,0,false);if(typeof crashSound==='function')crashSound(clamp(abs(f.vr)*2.4+abs(f.vy)*5,5,17),o)}
     }else f.vy=0;
     f.hop=0;
   }
   // At low energy the body falls onto its nearest supporting face.
   if(f.hop<=.025&&(abs(f.vr)<1.1||f.age>3.4)){
     if(f.target==null)f.target=round(f.r/(PI/2))*(PI/2);
     f.r=expTo(f.r,f.target,8,dt);f.p=expTo(f.p,0,10,dt);f.vr=0;f.vp=0;f.hop=f.vy=0;
     if(abs(f.r-f.target)<.012){f.r=f.target;f.p=0;f.settled=true}
   }
 }
 const damping=Math.exp(-dt*(f.hop>.05?.38:f.settled?3.7:1.85));
 o.vx*=damping;o.vz*=damping;o.speed=hypot(o.vx,o.vz);
 if(o.speed<.09){o.vx=o.vz=o.speed=0}
 const yaw=o.rot||0;o.a=angle(o.a+yaw*dt);o.rot=yaw*Math.exp(-dt*3);
 o.x=clamp(o.x+o.vx*dt,-WEDGE,WEDGE);o.z=clamp(o.z+o.vz*dt,-WEDGE,WEDGE);
 o.air=f.hop;if(o.speed>.1||!f.settled)o.ground=surface(o.x,o.z);
 if(o.speed>.1)for(const j of [-.95,.95]){const x=o.x+j*sin(o.a),z=o.z-j*cos(o.a);for(const b of solidGrid.get(gridKey(x,z))||[])collide(o,x,z,.95,b)}
 o.y=driveHeight(o.x,o.z,o.y)+f.hop;o.vy=f.vy;o.u=o.vx*sin(o.a)-o.vz*cos(o.a);
 o.spin=wrap(o.spin+o.speed*dt*.6,TAU);o.drift=0;o.roll=0;o.pitch=0;o.heave=0;
}
function damagePolice(o,impact,byPlayer=false,contact=null){
 if(!policeReady(o)||!Number.isFinite(impact)||impact<4.8)return false;
 const now=elapsedSim;
 if(now-(o.lastDamageAt??-99)<.27)return false;
 o.lastDamageAt=now;
 const durability=o.maxIntegrity||COP_DURABILITY;
 const hazard=contact?.environmentHazard||0,lateral=contact?abs(contact.nx*cos(o.a)+contact.nz*sin(o.a)):0;
 const reinforce=o.heavyPolice&&hazard<3,front=reinforce&&lateral<.48;
 const damage=hazard>=3?clamp((impact-3)*(hazard>=4?7.8:5.7),3,durability):reinforce?clamp((impact-4)*(front?1.55:2.2),3,durability*(front?.17:.26)):clamp((impact-4)*(o.copClass==null?3.45:3.22),3,78);
 const remaining=clamp((o.integrity??durability)-damage,0,durability);
 // Heavy vehicles retain their structural integrity on the first hit.
 // A catastrophic lateral rollover requires both substantial momentum
 // and existing damage. Frontal contact never forces a rollover.
 const flip=byPlayer&&contact&&!hazard&&policeFlipImpact(o,contact)&&(!o.heavyPolice||remaining<durability*.24);
 o.integrity=flip?0:remaining;
 o.damage=1-o.integrity/durability;
 if(contact)applyDirectionalDamage(o,impact,contact.nx*(byPlayer&&!hazard?-1:1),contact.nz*(byPlayer&&!hazard?-1:1));
 if(byPlayer&&race?.index===0){
   if(o.patrol){o.patrol=false;o.traffic=false;o.stuck=0;o.memory=0}
   if(!race.wanted){race.wanted=1;race.amnesty=0;race.heat=0;race.levelTime=0}
   markSeen(race,player);
   // Only the part of the impact that came from the player counts.
   const blame=contact?.blame??1;if(o.integrity>0){addBounty(min(600,impact*12)*blame,blame>.4?'Polizei gerammt':'',blame<=.4);addHeat(18*blame*clamp(impact/14,.4,1.7),'Polizei gerammt')}
 }
 if(o.integrity>0){if(typeof policeRadioEvent==='function')policeRadioEvent('unitDamage',{unit:o});return true}
 o.wreck=true;o.patrol=false;o.traffic=false;o.knows=false;o.wreckAt=now;o.boosting=false;o.braking=false;o.memory=0;o.stuck=0;
 o.vx*=flip?.85:.55;o.vz*=flip?.85:.55;o.rot*=.35;
 if(flip){startPoliceFlip(o,contact);o.rot+=clamp((contact.nx*cos(o.a)+contact.nz*sin(o.a))*.8,-.8,.8)}
 if(race){race.disabledUnits=(race.disabledUnits||0)+1;if(byPlayer)note('Streifenwagen außer Gefecht','',1.3);const stats=pursuitStats();if(stats){stats.wrecks++;addBounty(wreckBounty[o.copClass]||1500,'Polizeiauto zerstört')}}
 if(typeof policeRadioEvent==='function')policeRadioEvent('unitDown',{unit:o});
 if(dist2(o,player)<75){
   if(typeof emitCrashSparks==='function')emitCrashSparks(o,max(impact,18),0,0,true);
   if(typeof crashSound==='function')crashSound(max(18,impact),o);
   if(byPlayer||dist2(o,player)<24)startCinematic('police',o,impact,contact?.nx||0,contact?.nz||0)
 }
 return true
}
const WRECK_LIFETIME=150;
function wreckInView(o,v=player,cam=(typeof gpu!=='undefined'?gpu?.cam:null)){
 const points=[o,...(o.trailer?[o.trailer]:[])],maxRange=o.traffic?180:244;
 if(points.some(p=>dist2(p,v)<28))return true;
 let eye,heading,cone;
 if(cam?.eye&&cam?.target){
   if(hypot(cam.eye[0]-v.x,cam.eye[2]-v.z)>35)return true;
   eye=cam.eye;heading=atan2(cam.target[0]-eye[0],eye[2]-cam.target[2]);
   const aspect=clamp((typeof gpu!=='undefined'?gpu?.gl?.drawingBufferWidth/max(1,gpu?.gl?.drawingBufferHeight):1.8)||1.8,.55,3.5);
   cone=Math.atan(Math.tan((cam.fov||.95)*.5)*aspect)+.20;
 }else{eye=[v.x,v.y+2,v.z];heading=v.a+(typeof cameraTurn==='number'?cameraTurn:0)+(typeof lookingBack!=='undefined'&&lookingBack?PI:0);cone=1.30}
 return points.some(p=>dist2(p,v)<maxRange&&abs(angle(atan2(p.x-eye[0],eye[2]-p.z)-heading))<cone+Math.atan2(o.truck?7:3,max(1,hypot(p.x-eye[0],p.z-eye[2]))));
}
function cleanupWrecks(){
 // Recheck every simulated second. Old wrecks must remain out of the
 // camera's padded field of view for three seconds before removal.
 const kept=[];
 for(const o of opponents){
   if(!o.wreck&&!o.crashed){kept.push(o);continue}
   const age=elapsedSim-(o.wreckAt??o.crashAt??elapsedSim);
   if(age<WRECK_LIFETIME||o===cinematic?.target||o.speed>.20||o.flip&&!o.flip.settled||wreckInView(o)){o.hiddenWreckSince=null;kept.push(o);continue}
   o.hiddenWreckSince??=elapsedSim;
   if(elapsedSim-o.hiddenWreckSince<3){kept.push(o);continue}
   for(const car of opponents)if(car.followVehicle===o||car.followTarget===o||car.followTarget===o.trailer){car.followTarget=null;car.followVehicle=null;car.goal=null}
 }
 opponents=kept
}
function moveWrecks(dt){
 for(const o of opponents)if(o.wreck){
   o.knows=false;o.braking=false;o.boosting=false;
   if(o.flip){advancePoliceFlip(o,dt);continue}
   if(o.speed>.10||o.air>0||hypot(o.vx,o.vz)>.10){
     drive(o,{gas:0,brake:0,steer:0,hand:false},dt,weights()[3]);
     const damp=Math.exp(-dt*2.1);o.vx*=damp;o.vz*=damp;o.speed=hypot(o.vx,o.vz);
   }else{o.vx=o.vz=o.speed=o.u=0;o.rot=0;o.steer=0}
 }
 if(simulationTick%120===0)cleanupWrecks();
}
const PLAYER_FIRMNESS=1.35,POLICE_FIRMNESS=1.7,PLAYER_POLICE_DAMAGE=.72;
// A single mass-weighted body contact per pair per step. Overlapping
// capsule samples are gathered before applying an impulse, preventing
// four separate pushes or double damage from the same physical collision.
function truckContactSamples(v){
 if(!v.truck){const w=v.bodyRadius?v.bodyRadius:clamp(vehicleShape(v.id,v.tune||standard(v.id)).width-.05,.78,1.19),l=v.bodyReach?v.bodyReach:models[v.id].base*.43;return [-l,0,l].map(d=>({x:v.x+sin(v.a)*d,z:v.z-cos(v.a)*d,y:v.y+.65,r:w}))}
 const parts=[{pose:v.truckPose||tractorPose(v),zs:[-1.6,0,1.6],r:1.16},...(v.trailer?[{pose:v.trailer,zs:[-4.3,-2.1,0,2.1,4.3],r:1.28}]:[])];
 return parts.flatMap(q=>q.zs.map(z=>({...truckPoint(q.pose,0,q.pose===v.trailer?1.7:1.15,z),r:q.r})))
}
function truckVehicleContact(a,b){
 if(dist2(a,b)>24)return null;
 const A=truckContactSamples(a),B=truckContactSamples(b),rvx=a.vx-b.vx,rvz=a.vz-b.vz;let hit=null;
 for(const p of A)for(const q of B){
   if(abs(p.y-q.y)>2.05)continue;const dx=p.x-q.x,dz=p.z-q.z,d=hypot(dx,dz),depth=p.r+q.r-d;
   if(depth<=0||hit&&hit.depth>=depth)continue;
   const nx=d>.001?dx/d:cos(a.a),nz=d>.001?dz/d:sin(a.a);
   hit={nx,nz,depth,impact:max(0,-rvx*nx-rvz*nz)}
 }
 if(!hit)return null;
 const {nx,nz,depth,impact}=hit,m=a.truck?7800:a.spec?.mass||1400,n=b.truck?7800:b.spec?.mass||1400,am=n/(n+m),bm=1-am,push=max(0,depth-.01)*.85;
 a.x+=nx*push*am;a.z+=nz*push*am;b.x-=nx*push*bm;b.z-=nz*push*bm;
 if(impact>.02){const impulse=impact*1.16;a.vx+=nx*impulse*am;a.vz+=nz*impulse*am;b.vx-=nx*impulse*bm;b.vz-=nz*impulse*bm;for(const v of [a,b]){v.speed=hypot(v.vx,v.vz);v.u=v.vx*sin(v.a)-v.vz*cos(v.a);v.hit=max(v.hit||0,clamp(impact/30));if(v.truck&&!v.flip)updateTrailer(v,0)}}
 return hit
}
function vehicleContact(a,b){
 if(a.truck||b.truck)return truckVehicleContact(a,b);
 if(abs(a.y-b.y)>1.55||dist2(a,b)>5.8)return null;
 const shape=v=>v.bodyRadius?{r:v.bodyRadius,l:v.bodyReach}:v.heavyPolice?{r:1.10,l:1.38}:{r:clamp(vehicleShape(v.id,v.tune||standard(v.id)).width-.05,.78,1.19),l:models[v.id].base*.43};
 // Against police cars the player's own car stands firmer than its weight.
 const firm=(v,w)=>typeof player!=='undefined'&&v===player&&w.police?PLAYER_FIRMNESS:1;
 const A=shape(a),B=shape(b),m=(a.spec?.mass||1400)*firm(a,b),n=(b.spec?.mass||1400)*firm(b,a);let hit=null;
 // Active police cars are hard to shove aside, without hitting the player any
 // harder. Only a car braking in front brings its full weight to bear.
 const planted=(v,w)=>typeof player!=='undefined'&&w===player&&v.police&&!v.wreck&&!v.roadblock?POLICE_FIRMNESS:1,blocks=v=>v.pursuitRole==='front'||v.pursuitRole==='front2';
 const pa=planted(a,b),pb=planted(b,a),ma=m*pa,nb=n*pb,mShare=blocks(a)?ma:m,nShare=blocks(b)?nb:n;
 for(const i of [-A.l,0,A.l])for(const j of [-B.l,0,B.l]){
   const x=a.x+sin(a.a)*i-b.x-sin(b.a)*j,z=a.z-cos(a.a)*i-b.z+cos(b.a)*j,d=hypot(x,z),depth=A.r+B.r-d;
   if(depth<=0||hit&&depth<=hit.depth)continue;
   const rvx=a.vx-b.vx,rvz=a.vz-b.vz,l=hypot(rvx,rvz);
   const nx=d>.001?x/d:l>.01?-rvx/l:sin(a.a),nz=d>.001?z/d:l>.01?-rvz/l:-cos(a.a);
   hit={nx,nz,depth,impact:max(0,-rvx*nx-rvz*nz)}
 }
 if(!hit)return null;
 // Bumper to bumper is a flat contact: without this the round shapes let the
 // player slide off sideways past the car braking in front.
 const wall=blocks(a)&&b===player?a:blocks(b)&&a===player?b:null;
 if(wall){
   const me=wall===a?b:a,q=localAt(wall,me.x,me.z);
   if(q.f<-2.3&&abs(q.s)<1.45&&cos(angle(me.a-wall.a))>.8){
     const t=1-smooth(.95,1.45,abs(q.s)),k=wall===a?1:-1,x=mix(hit.nx,sin(wall.a)*k,t),z=mix(hit.nz,-cos(wall.a)*k,t),l=hypot(x,z)||1;
     hit.nx=x/l;hit.nz=z/l;hit.impact=max(0,-(a.vx-b.vx)*hit.nx-(a.vz-b.vz)*hit.nz)
   }
 }
 const {nx,nz,depth,impact}=hit,am=nShare/(ma+nShare),bm=mShare/(mShare+nb),push=max(0,depth-.005)*.84;
 a.x+=nx*push*am;a.z+=nz*push*am;b.x-=nx*push*bm;b.z-=nz*push*bm;
 if(impact>.02){
   const impulse=impact*(a.heavyPolice||b.heavyPolice?1.055:1.12);
   a.vx+=nx*impulse*am;a.vz+=nz*impulse*am;b.vx-=nx*impulse*bm;b.vz-=nz*impulse*bm;
   a.rot*=.78;b.rot*=.78;
   for(const v of [a,b]){v.speed=hypot(v.vx,v.vz);v.u=v.vx*sin(v.a)-v.vz*cos(v.a);v.hit=max(v.hit||0,clamp(impact/25))}
 }
 return hit
}
// Ordinary traffic survives sideswipes and small collisions; only a heavy
// impact or accumulated damage stops it. Cooldown prevents one contact from
// being counted dozens of times at 120 Hz.
function damageCivilian(o,impact,nx=0,nz=0){
 if(o.crashed||o.wreck||impact<4.5||elapsedSim-(o.lastCivilImpact??-99)<.32)return false;
 o.lastCivilImpact=elapsedSim;
 o.damage=clamp((o.damage||0)+(impact-4)*.0125,0,.96);
 applyDirectionalDamage(o,impact,nx,nz);
 o.hit=max(o.hit||0,clamp(impact/29));
 o.braking=true;
 o.recoveryUntil=elapsedSim+1.45;
 const lateral=abs(nx*cos(o.a)+nz*sin(o.a)),flip=impact>=(o.truck?39:32)||impact>=(o.truck?27:21)&&lateral>.66;
 if(flip||impact>=34||o.damage>=.84){
   o.crashed=true;o.crashAt=elapsedSim;o.rot+=nx*.25;o.cleanApproach=-99;
   if(flip){o.damage=max(o.damage,.78);startPoliceFlip(o,{impact,nx,nz});if(o.truck){o.flip.vr*=.71;o.flip.vy*=.7;updateFlippedTruck(o,0)}}
 }
 if(impact>11&&typeof emitCrashSparks==='function')emitCrashSparks(o,impact,-nx,-nz);
 return true
}
function collidePlayerCars(v){
 for(const o of opponents)if(!o.finished&&(o.truck||abs(o.y-v.y)<1.65)&&dist2(o,v)<(o.truck?16:5.7)){
   const own=[v.vx,v.vz],his=[o.vx,o.vz],strongest=vehicleContact(v,o);
   if(!strongest||strongest.impact<.1)continue;
   const civilian=o.traffic&&!o.police;
   if(o.police){
     // Who drove into whom: speed of each car towards the other one.
     const {nx,nz}=strongest,a=max(0,-own[0]*nx-own[1]*nz),b=max(0,his[0]*nx+his[1]*nz);
     strongest.blame=a/max(.01,a+b)*(o.pursuitRole==='front'||o.pursuitRole==='front2'||o.incomingAttack?.commit?.35:1);
     policeNudge(v,o,strongest)
   }
   registerPlayerImpact(strongest.impact*(o.police&&!o.roadblock&&!o.incomingAttack?PLAYER_POLICE_DAMAGE:1),strongest.nx,strongest.nz,!civilian);
   if(civilian){
     if(damageCivilian(o,strongest.impact,-strongest.nx,-strongest.nz))addBounty(o.crashed?1200:250,o.crashed?'Schwerer Unfall':'Unfall');
     // A direct player/traffic contact is distinct from hitting an obstacle
     // or a police car. The radio has its own debounce and witness check.
     if(v===player&&strongest.impact>=7&&typeof policeRadioEvent==='function')
       policeRadioEvent('civilianImpact',{impact:strongest.impact,target:o});
   }
   if(o.police){
     const h=strongest;if(h.impact>3)o.shovedAt=elapsedSim;
     if(o.roadblock&&h.impact>2.8){
       o.blockHitAt=elapsedSim;
       if(h.impact>7)roadblockCinematic(race?.roadblocks?.find(b=>b.members.includes(o)),max(v.speed||0,h.impact),h.nx,h.nz)
     }
     if(o.wreck&&policeFlipImpact(o,h))startPoliceFlip(o,h);
     else damagePolice(o,h.impact,true,h)
   }
 }
}
function collidePoliceTraffic(){
 // Only check active police versus nearby civilian cars; capped police
 // population and broad phase keep the 120 Hz simulation predictable.
 for(const cop of opponents)if(cop.police&&!cop.finished&&!cop.flip&&dist2(cop,player)<170)
   for(const car of opponents)if(car!==cop&&car.traffic&&!car.police&&!car.finished&&dist2(cop,car)<(car.truck?16:5.7)){
     const h=vehicleContact(cop,car);
     if(h&&h.impact>7){
       if(!cop.wreck)damagePolice(cop,h.impact,false,h);
       damageCivilian(car,h.impact,-h.nx,-h.nz)
     }
   }
}
// Fictional arcade air support. Only a visible player updates dispatch; a
// covered vehicle is not picked up by the aerial camera.
function aerialLineClear(h,point,pad=1.2){
 if(sightBlocked(h,point,-.7,pad))return false;
 const n=max(2,Math.ceil(dist2(h,point)/12));
 for(let i=1;i<n;i++){const t=i/n;if(height(mix(h.x,point.x,t),mix(h.z,point.z,t))>mix(h.y-.7,point.y+pad,t)+.18)return false}
 return true
}
// Air One's flight envelope is in world metres; the 1.15-scaled rotor is
// 6.4 m in radius. Use an inflated footprint and room below the skids.
const HELI_RADIUS=8,HELI_ROOF_GAP=4.8,HELI_CRUISE=29,HELI_LOW=11.5,HELI_TRACK_RATE=84;
const heliSolidHeights=new WeakMap();
function heliSolidTop(b){
 let y=heliSolidHeights.get(b);
 if(y==null){y=b.top??((b.bottom??visualGround(b.x,b.z))+(b.h??9));heliSolidHeights.set(b,y)}
 return y
}
function heliDeck(x,z){
 // Topmost surface, not the player's layer: Air One never flies UNDER a deck.
 const ground=visualGround(x,z),q=bridgeAt(x,z,4),deck=q?bridgeDeckHeight(q.b,q.s,x,z):ground;
 const j=elevatedInterchanges.some(k=>abs(k.x-x)<40&&abs(k.z-z)<40)?junctionPad(x,z,4):null;
 return max(ground,deck,j?.deckY??ground)
}
function heliCovered(x,z,y){
 if(overheadCover(x,z,y))return true;
 // v111 garages have drive-through roofs with independently moving doors.
 // Honour the whole footprint, not just the old service-zone centre.
 for(const shops of [repairShops,paintShops])for(const s of shops){
   if(abs(s.x-x)>16||abs(s.z-z)>16)continue;
   const q=localAt(s,x,z),g=garageSpec[garageType(s)];
   if(abs(q.s)<g.half+.5&&abs(q.f)<g.len+.3&&y<(s.baseY??height(s.x,s.z))+4.6)return true
 }
 return false
}
function heliSolidCrown(b){
 // Trunks are thin in driving physics. Allow room for the visible tree crown.
 return !b.l&&!b.breakable&&b.w>.18&&(b.h??0)>4?min(3.8,(b.h??0)*.28):0
}
// Exact swept horizontal slab test. Unlike eye-to-eye visibility this is
// deliberately conservative for rotated buildings and the full rotor disk.
function heliSolidOnLeg(b,ax,az,bx,bz,pad){
 const crown=heliSolidCrown(b),w=max(crown,b.w),l=max(crown,b.l||b.w);let lo=0,hi=1;
 for(const [p,d,c,r] of [[ax,bx-ax,b.x,w+pad],[az,bz-az,b.z,l+pad]]){
   if(abs(d)<.0001){if(abs(p-c)>r)return false}
   else{const a=(c-r-p)/d,z=(c+r-p)/d;lo=max(lo,min(a,z));hi=min(hi,max(a,z));if(lo>hi)return false}
 }
 return true
}
function heliLeg(ax,az,bx,bz,pad=HELI_RADIUS){
 let ground=-Infinity,roof=-Infinity;const d=hypot(bx-ax,bz-az),n=max(1,Math.ceil(d/11));
 const sx=d>.1?(bz-az)/d:1,sz=d>.1?-(bx-ax)/d:0;
 for(let i=0;i<=n;i++){
   const x=mix(ax,bx,i/n),z=mix(az,bz,i/n);
   ground=max(ground,heliDeck(x,z),visualGround(x+sx*pad*.75,z+sz*pad*.75),visualGround(x-sx*pad*.75,z-sz*pad*.75))
 }
 const seen=new Set();
 for(let i=floor((min(ax,bx)-pad-4)/40);i<=floor((max(ax,bx)+pad+4)/40);i++)for(let j=floor((min(az,bz)-pad-4)/40);j<=floor((max(az,bz)+pad+4)/40);j++){
   for(const b of solidGrid.get(i+j*200)||[]){
     if(seen.has(b)||b.breakable?.broken)continue;seen.add(b);
     if(heliSolidOnLeg(b,ax,az,bx,bz,pad))roof=max(roof,heliSolidTop(b))
   }
 }
 return {ground,roof,top:max(ground,roof)}
}
// Cheap local interlock: the planner runs at 6–7 Hz, but the next swept
// movement is checked at simulation rate so inertia cannot push into a roof.
function heliColumn(x,z,pad=HELI_RADIUS){
 let top=heliDeck(x,z);
 for(let i=floor((x-pad-4)/40);i<=floor((x+pad+4)/40);i++)for(let j=floor((z-pad-4)/40);j<=floor((z+pad+4)/40);j++){
   for(const b of solidGrid.get(i+j*200)||[]){
     if(b.breakable?.broken)continue;
     const crown=heliSolidCrown(b),w=max(crown,b.w),l=max(crown,b.l||b.w);
     if(abs(b.x-x)<=w+pad&&abs(b.z-z)<=l+pad)top=max(top,heliSolidTop(b))
   }
 }
 return top
}
// A low pass needs almost 180 m of straight, open road ahead of the last
// confirmed car. Sample road heading, lateral deviation, elevation and the
// relevant world layer; no shortcuts through tunnels or around blind bends.
function heliStraightPass(known,heading){
 if((known.speed||0)<24||(known.air||0)>.2||heliCovered(known.x,known.z,known.y))return null;
 const near=nearest(known.x,known.z),road=near.r;
 if(!road||near.d>road.width+1||road.length<190)return null;
 const at=road.at(near.s),dir=cos(angle(at.a-heading))>=0?1:-1;
 const a=angle(at.a+(dir<0?PI:0));
 if(abs(angle(a-heading))>.20||abs(roadLevel(road,near.s,at.x,at.z)-known.y)>3.0)return null;
 const lead=clamp(49+(known.speed||0)*.22,55,72),span=lead+105;
 if(!road.closed&&(near.s+dir*span<0||near.s+dir*span>road.length))return null;
 let low=Infinity,high=-Infinity,previous=null;
 const samples=Math.ceil(span/15);
 for(let i=0;i<=samples;i++){
   const f=span*i/samples,s=near.s+dir*f,p=road.at(s),q=angle(p.a+(dir<0?PI:0));
   if(abs(angle(q-a))>.18||abs((p.x-at.x)*cos(a)+(p.z-at.z)*sin(a))>9||tunnelAt(p.x,p.z)>.12)return null;
   const deck=roadLevel(road,road.closed?wrap(s,road.length):s,p.x,p.z);
   if(heliCovered(p.x,p.z,deck)||abs(heliDeck(p.x,p.z)-deck)>2.5)return null;
   low=min(low,deck);high=max(high,deck);
   // Check the corridor that the aircraft itself is likely to occupy.
   if(previous&&f>=26){
     const c=heliLeg(previous.x,previous.z,p.x,p.z);
     if(c.top>min(previous.deck,deck)+HELI_LOW-HELI_ROOF_GAP-.7)return null
   }
   previous={...p,deck};
 }
 if(high-low>10)return null;
 const s=near.s+dir*lead,p=road.at(s);
 return {x:p.x,z:p.z,y:roadLevel(road,road.closed?wrap(s,road.length):s,p.x,p.z)+HELI_LOW,heading:a}
}
function planHeliFlight(h,known,heading,fresh,age,tx,tz,dt){
 const pass=fresh&&age<.75?heliStraightPass(known,heading):null;
 h.straightTime=pass?min(2,(h.straightTime||0)+dt):0;
 let low=!!pass&&h.straightTime>.65;
 if(low){
   // Never dive through the terrain/objects between the helicopter and the road.
   const join=heliLeg(h.x,h.z,pass.x,pass.z);
   if(join.top+HELI_ROOF_GAP>pass.y+1.2)low=false
 }
 if(low){tx=pass.x;tz=pass.z}
 const dx=tx-h.x,dz=tz-h.z,d=hypot(dx,dz),a=d>.1?atan2(dx,-dz):heading;
 const speed=hypot(h.vx,h.vz),look=min(max(1,d),clamp(speed*1.55+26,45,115));
 const leg=turn=>heliLeg(h.x,h.z,h.x+sin(a+turn)*look,h.z-cos(a+turn)*look);
 const direct=leg(0),desired=low?max(pass.y,direct.ground+HELI_LOW):max(known.y+28,direct.ground+HELI_CRUISE);
 const targetY=c=>max(low?max(pass.y,c.ground+HELI_LOW):max(known.y+28,c.ground+HELI_CRUISE),c.roof+HELI_ROOF_GAP+2);
 let best=direct,turn=0,score=max(0,targetY(direct)-desired)*4;
 // If a roof blocks the normal altitude, try lateral paths first. Cost
 // penalises climbing and turning; side preference prevents zigzagging.
 if(!low&&direct.roof+HELI_ROOF_GAP+2>desired){
   for(const delta of [.48,.88,1.35])for(const side of [-1,1]){
     const t=delta*side,c=leg(t),cost=max(0,targetY(c)-desired)*4+delta*20+(h.avoidSide&&side!==h.avoidSide?7:0);
     if(cost<score-1){score=cost;best=c;turn=t}
   }
 }
 h.avoidSide=turn?sign(turn):0;
 const pathY=targetY(best);
 const cap=min(74,d*2.2,turn?max(25,62-abs(turn)*18):74);
 h.flightPlan={vx:sin(a+turn)*cap,vz:-cos(a+turn)*cap,y:pathY,low,avoidSide:h.avoidSide};
 h.lowPass=low
}
function steerHeli(h,known,heading,fresh,age,tx,tz,dt){
 h.flightClock=(h.flightClock||0)-dt;h.planElapsed=(h.planElapsed||0)+dt;
 if(h.flightClock<=0||!h.flightPlan||!fresh&&h.lowPass){
   planHeliFlight(h,known,heading,fresh,age,tx,tz,h.planElapsed);
   h.flightClock=.15;h.planElapsed=0
 }
 const p=h.flightPlan;
 const ox=h.vx,oz=h.vz;
 let vx=expTo(h.vx||0,p.vx,3.9,dt),vz=expTo(h.vz||0,p.vz,3.9,dt);
 const x=clamp(h.x+vx*dt,-WEDGE+20,WEDGE-20),z=clamp(h.z+vz*dt,-WEDGE+20,WEDGE-20);
 const local=heliColumn(h.x,h.z),next=heliColumn(x,z),floorY=max(local,next)+HELI_ROOF_GAP;
 // Inertia and braking distance: raise early along the actual velocity,
 // even if the planned detour points the other way.
 h.guardClock=(h.guardClock||0)-dt;
 if(h.guardClock<=0){
   const q=heliLeg(h.x,h.z,clamp(h.x+vx*.60,-WEDGE+20,WEDGE-20),clamp(h.z+vz*.60,-WEDGE+20,WEDGE-20));
   h.guardY=q.top+HELI_ROOF_GAP+1;h.guardClock=.10
 }
 const goal=max(p.y,h.guardY??-Infinity,floorY);
 const rate=clamp((goal-h.y)*2.15,-5.2,16);
 h.vy=expTo(h.vy||0,rate,4.8,dt);
 // No sinking below the current safe height. If a new obstruction requires
 // a climb, hold the horizontal step until the swept rotor can clear it.
 h.y=max(local+HELI_ROOF_GAP,h.y+h.vy*dt);
 if(h.y+1e-5>=floorY){h.x=x;h.z=z}
 else{vx=expTo(vx,0,9,dt);vz=expTo(vz,0,9,dt);h.lowPass=false;h.flightClock=min(h.flightClock,.04)}
 h.vx=vx;h.vz=vz;
 const speed=hypot(vx,vz);
 if(speed>.5)h.a=angle(h.a+angle(atan2(vx,-vz)-h.a)*clamp(dt*2.6));
 const ax=(vx-ox)/max(dt,.001),az=(vz-oz)/max(dt,.001),side=ax*cos(h.a)+az*sin(h.a);
 h.roll=expTo(h.roll||0,clamp(-side*.012,-.24,.24),4,dt);
 h.pitch=expTo(h.pitch||0,clamp(-speed*.002-(ax*sin(h.a)-az*cos(h.a))*.003,-.19,.10),4,dt);
 h.flightGround=heliDeck(h.x,h.z);
 h.downwash=clamp((20-(h.y-h.flightGround))/10)*clamp((h.y-h.flightGround-5)/4);
}

function updateHelicopter(dt){
 const r=race,v=player;if(!r||r.wanted<4){helicopter=null;return false}
 const known=r.lastSeen;if(!known)return false;
 if(!helicopter){
   const a=known.a+.52,x=clamp(known.x+sin(a)*102,-WEDGE+20,WEDGE-20),z=clamp(known.z-cos(a)*102,-WEDGE+20,WEDGE-20);
   helicopter={x,z,y:max(height(x,z)+39,heliColumn(x,z)+HELI_ROOF_GAP+5),a:angle(a+PI),vx:0,vz:0,vy:0,pitch:0,roll:0,rotor:0,seen:false,orbit:a,aim:{x:known.x,z:known.z},aimClock:0,beamClear:false};note('Luftunterstützung','Fahndung',1.8)
 }
 const h=helicopter;
 // The only target position used in flight is the dispatch record.
 // Move the orbit centre ahead of the LAST confirmed velocity, never a hidden player.
 const age=max(0,r.t-known.at),lead=clamp(.56-age*.42,0,.56);
 // Fly visibly ahead of the last observed driving direction. On a loss
 // of contact, fall back to an expanding search orbit around that record.
 const fresh=age<1.7,heading=(known.speed||0)>4?atan2(known.vx,-known.vz):known.a;
 const desiredOrbit=heading+sin(r.t*.26)*.34+.09;
 h.orbit=angle(h.orbit+(fresh?angle(desiredOrbit-h.orbit)*min(1,dt*1.5):dt*.27));
 const radius=fresh?clamp(103-(known.speed||0)*.12,91,105):min(103,76+age*2.5);
 const targetX=clamp(known.x+(known.vx||0)*lead+sin(h.orbit)*radius,-WEDGE+20,WEDGE-20),targetZ=clamp(known.z+(known.vz||0)*lead-cos(h.orbit)*radius,-WEDGE+20,WEDGE-20);
 steerHeli(h,known,heading,fresh,age,targetX,targetZ,dt);
 h.rotor=wrap(h.rotor+dt*43,TAU);
 h.covered=!!v.garageHidden||heliCovered(v.x,v.z,v.y);
 h.seen=!h.covered&&dist2(h,v)<152&&v.y<h.y-4&&aerialLineClear(h,v);
 // Gimbal uses a short velocity prediction to compensate its physical lag.
 // There is still bounded movement and a small search drift, not a perfect lock.
 h.aimClock=(h.aimClock||0)-dt;
 if(h.aimClock<=0||!h.aimTarget||h.aimSeen!==h.seen){
   const point=h.seen?v:known,search=h.seen?.85:10+min(12,age*1.2),predict=h.seen?.16:0;
   h.aimTarget={x:clamp(point.x+(point.vx||0)*predict+sin(r.t*.91+1.3)*search,-WEDGE+10,WEDGE-10),
      z:clamp(point.z+(point.vz||0)*predict+cos(r.t*.73)*search,-WEDGE+10,WEDGE-10)};
   h.aimSeen=h.seen;h.aimClock=h.seen?.075:.35
 }
 const aim=h.aim??(h.aim={x:known.x,z:known.z}),ex=h.aimTarget.x-aim.x,ez=h.aimTarget.z-aim.z,span=hypot(ex,ez);
 const shift=min(span,dt*HELI_TRACK_RATE,span*(1-Math.exp(-dt*(h.seen?9:3.5))));
 if(span>.001){aim.x+=ex/span*shift;aim.z+=ez/span*shift}
 aim.y=driveHeight(aim.x,aim.z)+.3;
 h.beamClear=!heliCovered(aim.x,aim.z,aim.y)&&dist2(h,aim)<162&&aerialLineClear(h,aim,.3);
 h.lampPower=expTo(h.lampPower||0,h.beamClear?1:0,7,dt);
 return h.seen
}
// Use road look-ahead for distant turns on the same route. This prevents
// pursuit vehicles from trying to drive straight through a mountain bend.
function pursuitRoadAim(o,location,d){
 if(d<35)return null;
 if(!o.roadAim||elapsedSim-o.roadAim.at>.17){
   const from=nearest(o.x,o.z,-1,true),to=nearest(location.x,location.z,-1,true);
   let aim=null;
   if(from.r&&from.r===to.r&&from.d<from.r.width+4&&to.d<to.r.width+5){
     const path=from.r,delta=path.closed?wrap(to.s-from.s+path.length/2,path.length)-path.length/2:to.s-from.s;
     if(abs(delta)>25){
       const direction=sign(delta),look=clamp(o.speed*.72+14,17,o.highwayPolice?74:42);
       aim=trafficPoint(path,from.s+direction*min(abs(delta),look),direction)
     }
   }
   o.roadAim={at:elapsedSim,aim}
 }
 return o.roadAim.aim
}
// Fictional arcade pursuit roles. Targets are local game-world offsets
// around the last confirmed moving car. Steering/braking still go through
// drive(), and every contact still uses the usual vehicle collision model.
function releaseContainment(r,cops){
 if(!r.containment)return;
 for(const o of r.containment.valid)o.pursuitRole=null;
 for(const o of cops)o.pursuitRole=null;
 r.containment=null
}
function containmentBasis(known){
 const speed=hypot(known.vx||0,known.vz||0),a=speed>3.4?atan2(known.vx,-known.vz):known.a||0;
 return {x:known.x,z:known.z,y:known.y,a,speed,fx:sin(a),fz:-cos(a),sx:cos(a),sz:sin(a)}
}
function containmentPoint(b,f,s){
 return {x:b.x+b.fx*f+b.sx*s,z:b.z+b.fz*f+b.sz*s}
}
function containmentRoom(b,v){
 const n=nearest(b.x,b.z),deck=bridgeAt(b.x,b.z),onDeck=deck&&abs(bridgeDeckHeight(deck.b,deck.s,b.x,b.z)-b.y)<2.5;
 let left=true,right=true;
 // Keep the formation on the correct road level and leave enough road
 // surface for a whole car, especially on viaducts and narrow rally tracks.
 if(onDeck||n.r&&n.d<n.r.width+1.2){
   const road=onDeck?deck.b.route:n.r,lat=onDeck?deck.lat:n.lat,
     tangent=road.at(onDeck?deck.s:n.s).a,alignment=cos(angle(b.a-tangent)),width=onDeck?deck.b.width:road.width;
   if(abs(alignment)>.66){
     const offset=lat*sign(alignment);
     left=width+offset>3.45;right=width-offset>3.45
   }else if(onDeck){left=right=false}
 }
 const clear=(f,s)=>{
   const p=containmentPoint(b,f,s),h=driveHeight(p.x,p.z,b.y);
   return abs(h-b.y)<2.4&&waterDepth(p.x,p.z)<.28&&!solidPointBlocked(p.x,h+.65,p.z,.85)
 };
 left=left&&clear(0,-2.7)&&clear(min(8,b.speed*.35),-2.7);
 right=right&&clear(0,2.7)&&clear(min(8,b.speed*.35),2.7);
 return {left,right,front:clear(6+min(6,b.speed*.14),0),rear:clear(-4.4,0)}
}
// Light, fast cars overtake and stop the player from the front. Heavy ones
// close the back; only they may push.
const fastPolice=o=>!o.heavyPolice&&o.spec.limit>62;
const policeTop=o=>o.highwayPolice&&onHighway(o)?HIGHWAY_POLICE_SPEED:onHighway(o)?o.spec.limit*.985:min(o.spec.limit*.985,o.heavyPolice?66:74);
const boxBraking=[0,1.8,2.7,4.2,5.2,6.2,7.2];
// The plan has one of these forms, the driving is shared:
//  follow   level 1: everybody keeps a lane and a gap behind the player
//  stop     one car overtakes and brakes in front, the others keep back
//  box      front, rear and both flanks close in, then all slow down together
//  rolling  two cars side by side ahead on a wide, fast road, slowing together
//  pit      single push at the rear corner if none of this works for a while
function containmentPlan(r,cops,v,seen){
 const k=r.lastSeen,heat=r.wanted||1;
 if(!seen||!k||v.air>.6){releaseContainment(r,cops);return null}
 const b=containmentBasis(k),prev=r.containment,now=elapsedSim;
 // Cheap live basis each tick; plan geometry/assignment only a few times
 // per second. Reset immediately on sharp heading reversals / jumps.
 if(prev&&abs(angle(prev.heading-b.a))<.85&&now-prev.at<.27&&prev.valid.every(o=>policeReady(o)&&!(o.memory>0))){prev.b=b;return prev}
 const room=containmentRoom(b,v),near=cops.filter(o=>policeReady(o)&&!o.incomingAttack&&!o.roadblock&&!o.runUp&&!(o.memory>0)&&abs(o.y-b.y)<4.0&&dist2(o,b)<118);
 const slots={},used=new Set(),old=prev?.slots||{},frontF=5.8+min(6,b.speed*.13),sideS=heat>=5?1.95:heat>=4?2.1:2.38;
 const road=nearest(b.x,b.z),wide=!!road.r&&road.r.width>=7.2&&road.d<road.r.width&&room.left&&room.right,narrow=!!road.r&&road.r.width<6.2,clear=now<(r.clearFront||0);
 const rolling=heat>=4&&wide&&b.speed>(prev?.form==='rolling'?24:33);
 const shape={front:{f:frontF,s:0},front2:{f:frontF,s:1.09},rear:{f:-5.4,s:0},left:{f:-.3,s:-sideS},right:{f:-.3,s:sideS}};
 // Stay with assigned units instead of changing role every tick. Battered
 // cars hand over to a fresh colleague.
 function pick(role,valid,penalty=()=>0){
   const target=shape[role];let best=null,bestCost=Infinity;
   for(const o of near){
     if(used.has(o))continue;
     const rel=localAt(b,o.x,o.z),turn=abs(angle(o.a-b.a));
     if(!valid(rel,turn,o))continue;
     const cost=hypot((rel.f-target.f)*.8,(rel.s-target.s)*2.8)+turn*9+max(0,(o.damage||0)-.55)*40+penalty(rel,o)-(old[role]?.car===o?13:0);
     if(cost<bestCost){bestCost=cost;best=o}
   }
   if(best){used.add(best);slots[role]={...target,role,car:best};return best}
   return null
 }
 // Ahead cars can cut speed; fast cars still behind first overtake using an
 // open side. Do not send a unit through a closed guardrail or tunnel wall.
 let passSide=0;
 const ahead=(q,turn,o)=>q.f>2&&q.f<84&&turn<1.25||fastPolice(o)&&q.f>-72&&q.f<=2&&turn<.8&&(room.left||room.right)&&policeTop(o)>b.speed+1.5;
 const lead=(q,o)=>(q.f<2?10:0)+(fastPolice(o)?0:q.f>2?16:60)-(o.highwayPolice?8:o.copClass===1?4:0);
 const overtaking=(slot,name,taken)=>{
   const rel=localAt(b,slot.car.x,slot.car.z);if(!(rel.f<max(6.2,frontF-2.5)&&abs(rel.s-slot.s)>2.5||rel.f<2))return 0;
   let side=old[name]?.car===slot.car&&old[name].passSide||((room.right&&(!room.left||rel.s>=0))?1:-1);
   if(side===taken&&(side>0?room.left:room.right))side=-side;
   return side>0&&!room.right||side<0&&!room.left?0:side
 };
 if(heat>=2&&near.length&&room.front&&b.speed>4&&!clear){
   if(pick('front',ahead,lead))passSide=slots.front.passSide=overtaking(slots.front,'front',0);
   // On a wide fast road a second car joins it and both lanes are closed.
   if(rolling&&slots.front&&near.length>=3&&pick('front2',ahead,lead)){
     const a=localAt(b,slots.front.car.x,slots.front.car.z).s,c=localAt(b,slots.front2.car.x,slots.front2.car.z).s,keep=old.front2&&old.front?.car===slots.front.car?sign(old.front2.s):a>c?-1:1;
     slots.front2.s=1.09*keep;
     // The first car blocks the middle until its partner has arrived.
     slots.front.s=localAt(b,slots.front2.car.x,slots.front2.car.z).f>4?-1.09*keep:0;
     passSide=slots.front.passSide=overtaking(slots.front,'front',0);slots.front2.passSide=overtaking(slots.front2,'front2',passSide)
   }
 }
 if(heat>=2&&room.rear)pick('rear',(q,turn)=>q.f<2&&q.f>-83&&turn<2.35,(q,o)=>(q.f>-.5?8:0)+(heat>=5&&o.heavyPolice?-7:0));
 if(heat>=3&&(!rolling||near.length>=5||!slots.front2)){
   // Lower wanted levels may use one flank. At four or more, independent
   // left/right slots are possible. Reserve an overtake lane for the lead car.
   const sides=[['left',-1],['right',1]].filter(([role,side])=>room[role]&&passSide!==side&&slots.front2?.passSide!==side);
   if(heat===3||narrow)sides.sort((a,b)=>{
     const cost=side=>min(999,...near.filter(o=>!used.has(o)).map(o=>{const q=localAt(b,o.x,o.z);return abs(q.s-side*sideS)*2+abs(q.f)*.45}));
     return cost(a[1])-cost(b[1])
   });
   for(const [role,side] of sides){
     const car=pick(role,(q,turn)=>q.f>-49&&q.f<22&&turn<1.55,q=>q.s*side<-.65?13:0);
     if(car&&(heat===3||narrow))break
   }
 }
 // Nobody gets past for a while: one car pushes at the rear corner.
 const place=slot=>slot&&localAt(b,slot.car.x,slot.car.z),F=place(slots.front),G=place(slots.front2),H=place(slots.rear),L=place(slots.left),R=place(slots.right);
 const frontSet=!!F&&!slots.front.passSide&&F.f>3.4&&F.f<frontF+7&&abs(F.s-slots.front.s)<2.5,pairSet=frontSet&&!!G&&!slots.front2.passSide&&abs(G.f-F.f)<7,rearSet=!!H&&H.f<-2.6&&H.f>-13&&abs(H.s)<2.6,
   leftSet=!room.left||!!L&&abs(L.f)<3.6&&L.s>-3.7,rightSet=!room.right||!!R&&abs(R.f)<3.6&&R.s<3.7;
 // All in place: the whole formation slows down at the same rate. A short
 // swerve does not dissolve it, and nobody waits forever for a late colleague.
 const setAt=frontSet?now:prev?.setAt??-99,kept=!!slots.front&&!slots.front.passSide&&now-setAt<.9,formed=frontSet||kept?prev?.formed??now:null,since=formed==null?0:now-formed;
 const closed=formed!=null&&(rolling?pairSet||since>4:heat<=2?since>.8:rearSet&&(heat===3||narrow?leftSet||rightSet:leftSet&&rightSet)||since>3.5);
 const squeeze=closed?{...(prev?.squeeze??{at:now,from:b.speed}),ok:now}:prev?.squeeze&&now-prev.squeeze.ok<1.3?prev.squeeze:null;
 const idle=frontSet||b.speed<9?now:prev?.idle??now;
 let pit=prev?.pit||null;
 if(pit&&(now-pit.at>5||!policeReady(pit.car)||frontSet||pit.done))pit=null;
 if(!pit&&heat>=4&&now-idle>(heat>=6?7:11)&&now-(r.pitAt??-99)>(heat>=6?11:17)&&b.speed>13&&b.speed<56){
   const side=room.left&&(!room.right||(H?.s??0)<0)?-1:room.right?1:0,car=side&&near.filter(o=>!used.has(o)||o.pursuitRole!=='front'&&o!==slots.front?.car&&o!==slots.front2?.car).find(o=>{const q=localAt(b,o.x,o.z);return !o.heavyPolice&&q.f<-1&&q.f>-17&&abs(angle(o.a-b.a))<.5});
   if(car){for(const n in slots)if(slots[n].car===car)delete slots[n];used.add(car);pit={car,side,at:now};r.pitAt=now}
 }
 if(pit){for(const n in slots)if(slots[n].car===pit.car)delete slots[n];used.add(pit.car);slots.pit={role:'pit',car:pit.car,f:-2.3,s:pit.side*2.05,side:pit.side}}
 if(prev)for(const o of prev.valid)o.pursuitRole=null;
 for(const o of cops)o.pursuitRole=null;
 for(const slot of Object.values(slots))slot.car.pursuitRole=slot.role;
 // Everyone else keeps formation too: two staggered lanes behind, or a
 // column ahead, instead of all aiming at the player's centre.
 const reserves=new Map(),spare=near.filter(o=>!used.has(o)).map(o=>({o,q:localAt(b,o.x,o.z)})).filter(({o,q})=>abs(q.s)<13&&q.f>-95&&q.f<95&&abs(angle(o.a-b.a))<.85).sort((a,b)=>abs(a.q.f)-abs(b.q.f));
 const taken=new Set(),keep=new Map();
 for(const {o,q} of spare){const was=prev?.reserves.get(o),key=(q.f>6?'v':'h')+was?.i;if(was&&was.front===q.f>6&&!taken.has(key)){taken.add(key);keep.set(o,was.i)}}
 for(const {o,q} of spare){
   const front=q.f>6,tag=front?'v':'h';let i=keep.get(o)??0;if(!keep.has(o)){while(taken.has(tag+i))i++;taken.add(tag+i)}
   // Close the ranks when the place in front has become free.
   else while(i>0&&!taken.has(tag+(i-1))){taken.delete(tag+i);i--;taken.add(tag+i)}
   const side=i%2?1:-1,open=side<0?room.left:room.right;
   reserves.set(o,{role:'reserve',car:o,i,front,f:front?clear?70:frontF+13+i*6.5:-(heat<=1?8.5:15)-i*(narrow?8.5:7),s:open?side*(narrow?.5:front?2.3:1.9):0})
 }
 const plan=r.containment={b,at:now,heading:b.a,slots,room,reserves,valid:[...used],form:pit?'pit':rolling&&slots.front2?'rolling':heat<=1?'follow':heat===2?'stop':'box',formed,setAt,squeeze,idle,pit};
 // Dispatch describes an order, not a guaranteed completed box.
 if(heat>=3&&slots.front&&slots.rear&&(slots.left||slots.right)&&!r.containmentCalled){
   r.containmentCalled=now||.001;
   if(typeof policeRadioEvent==='function')policeRadioEvent('containment')
 }
 if(r.containmentCalled&&now-r.containmentCalled>24)r.containmentCalled=0;
 return plan
}
// Colleagues keep clear of each other: match the speed of the car ahead and
// give way sideways. Returns the allowed speed and a steering correction.
// Evasive steering never leads off the road or into the barrier.
function roadKeeping(o,steer){
 const k=o.roadEdge;
 if(!k||elapsedSim-k.at>.12){const n=mainRoad(o),p=n.r&&n.d<n.r.width+6?n.r.at(n.s):null;const dir=p&&cos(angle(o.a-p.a))<0?-1:1;o.roadEdge={at:elapsedSim,p,width:n.r?.width||0,r:p?n.r:null,dir,lat:p?((o.x-p.x)*cos(p.a)+(o.z-p.z)*sin(p.a))*dir:0}}
 const {p,width}=o.roadEdge;if(!p||(o.offroadPolice&&race?.lastSeen?.ground!==0))return steer;
 const along=cos(angle(o.a-p.a));if(abs(along)<.8)return steer;
 const lat=((o.x-p.x)*cos(p.a)+(o.z-p.z)*sin(p.a))*sign(along),drift=(o.vx*cos(o.a)+o.vz*sin(o.a))+sin(angle(o.a-p.a-(along<0?PI:0)))*o.speed,then=lat+drift*.45,edge=width-1.55;
 if(abs(then)>edge-1.2&&steer*then>0)steer*=clamp((edge-abs(then))/1.2);
 if(abs(then)>edge)steer-=sign(then)*clamp((abs(then)-edge)*.16,0,.45);
 return steer
}
const policeRank={front:5,front2:5,pit:4,left:3,right:3,rear:2,reserve:1};
function policeSpacing(o,desired){
 const fx=sin(o.a),fz=-cos(o.a),sx=cos(o.a),sz=sin(o.a),rank=policeRank[o.pursuitRole]||0;let steer=0;
 for(const p of opponents){
   if(p===o||!p.police||p.finished)continue;
   const dx=p.x-o.x,dz=p.z-o.z;if(abs(dx)>92||abs(dz)>92||abs(p.y-o.y)>4)continue;
   const f=dx*fx+dz*fz,s=dx*sx+dz*sz,along=p.vx*fx+p.vz*fz,across=(p.vx-o.vx)*sx+(p.vz-o.vz)*sz,reach=(o.bodyReach?1.9:0)+(p.bodyReach?1.9:0),closing=o.speed-along;
   if(f>1.4&&f<90){
     // Lateral distance at the moment of arrival, not only now.
     // In a bend the lane counts, not the straight line through the corner.
     const mine=o.roadEdge,his=p.roadEdge,lane=f>14&&mine?.r&&mine.r===his?.r&&mine.dir===his.dir&&elapsedSim-his.at<.5&&elapsedSim-mine.at<.5;
     const t=closing>.5?min(1.4,max(0,f-4.8)/closing):0,then=lane?his.lat-mine.lat:s+across*t,gap=f-5.0-reach;
     if((lane?abs(then):min(abs(s),abs(then)))<2.25+reach*.12){
       const stay=abs(then)<2.25?1:.55;
       desired=min(desired,mix(desired,max(0,along)+(gap>0?sqrt(2*7.5*max(0,gap-.6))*.8:gap*2),stay));
       if(closing>1.5&&gap<closing*1.5)steer-=(sign(then)||(o.uidSide??=Math.random()<.5?-1:1))*clamp((2.6-abs(then))*.13)*clamp(1-gap/max(28,closing*1.7))
     }
   }
   if(abs(f)<5.4+reach&&abs(s)<3.0){
     const pair=o.pursuitRole?.startsWith('front')&&p.pursuitRole?.startsWith('front'),push=clamp(((pair?2.12:2.75)+reach*.12-abs(s))*.28+max(0,-across*(sign(s)||1))*.05,0,.34);
     steer-=(sign(s)||1)*push*(policeRank[p.pursuitRole]>rank?1:.6);
     // Side by side in the same lane: the lower role drops back.
     if(!pair&&abs(s)<2.3&&((policeRank[p.pursuitRole]||0)>rank||(policeRank[p.pursuitRole]||0)===rank&&f>0))desired=min(desired,max(0,along-2.5))
   }
 }
 return {desired,steer:roadKeeping(o,clamp(steer,-.5,.5))}
}
// Pursuers know their own roadblocks: they slow down in time and take the
// widest opening between the parked cars.
function blockOpening(block){
 if(block.opening&&elapsedSim-block.opening.at<.5)return block.opening;
 const p=block.point,edge=block.width+.6,cars=block.members.filter(o=>!o.finished).map(o=>({q:localAt(p,o.x,o.z),turn:angle(o.a-p.a)})).filter(({q})=>abs(q.f)<14&&abs(q.s)<edge+3).map(({q,turn})=>{const w=.25+2.4*abs(sin(turn))+.98*abs(cos(turn));return [q.s-w,q.s+w]}).sort((a,b)=>a[0]-b[0]);
 let from=-edge,best={at:elapsedSim,s:0,room:0};
 for(const [a,b] of [...cars,[edge,edge]]){if(a-from>best.room)best={at:elapsedSim,s:(a+from)/2,room:a-from};from=max(from,b)}
 return block.opening=best
}
function ownBlockAhead(o){
 let hit=null;
 for(const block of race?.roadblocks||[]){
   if(abs(block.y-o.y)>4)continue;
   const p=block.point,d=hypot(p.x-o.x,p.z-o.z);if(d>230||hit&&d>hit.d)continue;
   const q=localAt(p,o.x,o.z),dir=sign(-q.f),flow=(o.vx*sin(p.a)-o.vz*cos(p.a))*dir;
   if(abs(q.f)<1.5||flow<2&&d>25||abs(q.s)>block.width+d*.8+3)continue;
   hit={d,f:abs(q.f),dir,block,straight:abs(q.s)<block.width+4}
 }
 if(!hit)return null;
 const gap=blockOpening(hit.block),p=hit.block.point,edge=max(0,gap.room-2.1)*.4,own=localAt(p,o.x,o.z).s,s=clamp(own,gap.s-edge,gap.s+edge),near=max(0,hit.d-10),pass=gap.room>7?44:gap.room>4?32:gap.room>2.7?17:6;
 // Straighten up a little before the opening, then drive through it.
 const lead=hit.f>16?-8:6;
 return {limit:sqrt(pass*pass+2*7.5*near),near:hit.straight&&(hit.f<70||hit.f<o.speed*1.8),x:p.x+cos(p.a)*s+sin(p.a)*hit.dir*lead,z:p.z+sin(p.a)*s-cos(p.a)*hit.dir*lead}
}
// Push at the rear corner: turns the tail a little, never a full spin.
function policeNudge(v,o,h){
 const plan=race?.containment,pit=plan?.pit;if(pit?.car!==o||pit.done||h.impact<.4)return;
 const q=localAt(v,o.x,o.z);if(q.f>-.6||abs(q.s)<.35)return;
 pit.done=true;v.rot=clamp((v.rot||0)+sign(q.s)*clamp(.42+h.impact*.05,.42,.85),-1.5,1.5);
 if(typeof policeRadioEvent==='function')policeRadioEvent('impact')
}
function driveContainment(o,slot,plan,r,dt){
 const b=plan.b,q=localAt(b,o.x,o.z),heat=r.wanted,role=slot.role,front=role==='front'||role==='front2',rear=role==='rear',side=role==='left'||role==='right',pit=role==='pit',frontF=5.8+min(6,b.speed*.13);
 let wantF=slot.f,wantS=slot.s;
 const held=!!plan.squeeze,ready=held||plan.formed!=null;
 // Front unit passes beside the player's car, then moves into the front
 // position. It cannot skip across the player if it has not yet overtaken.
 const passing=front&&!!slot.passSide;
 if(passing){wantF=frontF+7;wantS=slot.passSide*3.35}
 else if(front)wantF=frontF;
 // Flanks and rear wait until a car is in front, then close in.
 if(side){// Come alongside first, then close in sideways: no push from behind.
   const lateral=abs(q.f)>2.6?max(abs(wantS),2.95):ready?abs(wantS):max(3.0,abs(wantS));wantS=sign(wantS)*lateral;if(!ready)wantF=-5.6}
 if(rear&&!ready)wantF=-8.2-min(4,b.speed*.06);
 if(pit&&abs(q.f-slot.f)<1.5&&abs(q.s)<2.9)wantS=slot.side*.5;
 const longError=wantF-q.f,latError=wantS-q.s,align=abs(angle(o.a-b.a)),aligned=align<1.1,
   moving=b.speed>3.2,far=hypot(longError,latError)>35;
 let target=containmentPoint(b,wantF,wantS);
 // For aligned cars use a forward look-ahead, not the angle to a point
 // beside/behind the bumper: this avoids spinning while side by side.
 if(aligned&&moving&&!far){
   // Cars in front answer a change of lane quickly.
   const look=front&&!passing?clamp(5+o.speed*.20,5,14):clamp(5+o.speed*.31+max(0,longError)*.24,5,22);
   target=containmentPoint(b,q.f+look,q.s+clamp(latError,-8,8));
   // Cars further away follow the bend of the road, not the player's tangent.
   if(abs(q.f)>16){
     if(!slot.path||elapsedSim-slot.path.at>.2){const n=mainRoad(o),m=n.r?nearestRoadPoint(n.r,b):null;slot.path=n.r&&n.d<n.r.width+3&&m&&dist2(m,b)<n.r.width+3?{at:elapsedSim,r:n.r,s:n.s,dir:cos(angle(b.a-n.r.at(n.s).a))>=0?1:-1,lat:(b.x-m.x)*cos(m.a)+(b.z-m.z)*sin(m.a)}:{at:elapsedSim}}
     const w=slot.path;if(w.r){const edge=w.r.width-1.3,p=w.r.at(w.s+w.dir*(look+o.speed*(elapsedSim-w.at)),clamp(w.lat+w.dir*wantS,-edge,edge));target={x:p.x,z:p.z}}
   }
 }else if(far){
   const roadAim=pursuitRoadAim(o,target,dist2(o,target));if(roadAim)target=roadAim
 }
 const block=ownBlockAhead(o);if(block?.near)target=block;
 const dx=target.x-o.x,dz=target.z-o.z,dir=angle(atan2(dx,-dz)-o.a),turn=abs(dir);
 let desired=b.speed+clamp(longError*.73,-16,passing?34:28);
 if(front&&aligned&&q.f>2.4&&q.f<26&&abs(q.s-slot.s)<2.4&&!slot.passSide){
   // Real brakes in the front car; the player's velocity is never changed.
   // Gentle until the formation is complete, then everybody slows together.
   const paced=held?min(b.speed+1,plan.squeeze.from-boxBraking[heat]*(elapsedSim-plan.squeeze.at)):b.speed;
   desired=min(desired,max(0,min(paced,b.speed-(held?heat>=5?11:heat>=4?9:heat>=3?6.5:4.6:heat>=5?5:3.4)))+(held&&q.f<7?-2.5:clamp((wantF-q.f)*.55,-3,2.4)))
 }
 if(rear&&held&&aligned&&abs(q.s)<2.1&&q.f<-2.6&&q.f>-12&&(o.heavyPolice&&heat>=5)){
   // Heavy vehicles push slowly from behind once the box is closed; continue
   // using the normal collision solver rather than welding to the player.
   desired=max(desired,b.speed+2.6)
 }else if((rear||role==='reserve')&&q.f<0&&q.f>-34&&abs(q.s)<2.6)desired=min(desired,b.speed+sqrt(9*max(0,-q.f-5.0)));
 if(pit)desired=min(desired,b.speed+(abs(q.f-slot.f)<1.5?1.2:9));
 if(!aligned||!moving)desired=max(0,min(26,max(desired,sqrt(14*max(0,hypot(longError,latError)-1.6)))));
 if(turn>1.12)desired=min(desired,10);else if(turn>.52)desired=min(desired,24);else if(turn>.34)desired=min(desired,38);
 if(block)desired=min(desired,block.limit);
 const space=policeSpacing(o,desired);
 desired=clamp(space.desired,0,policeTop(o));
 // Proportional throttle and brake prevents stuttering in close formation.
 const e=desired-o.speed,gas=clamp(.15+e*.18),brake=e<-.75&&o.u>.65?clamp(-e*.18,.12,1):0;
 // Stop instead of going into reverse while holding a slot; existing
 // recovery remains available to the general pursuit AI on losing the slot.
 const stop=desired<.6&&o.speed<1.3,steer=clamp(dir*2.3+space.steer,-1,1);
 o.stuck=o.speed<1.45&&desired>5&&hypot(longError,latError)>7?(o.stuck||0)+dt:0;
 if(o.stuck>2.2){o.memory=1.12;o.stuck=0}
 drive(o,{gas:stop||brake?0:gas,brake:stop?0:brake,steer,hand:!aligned&&turn>1.2&&o.speed>11&&o.speed<21},dt,weights()[3]);
 return true
}
// Every police car is solid for every other one: pursuers, head-on units,
// highway patrol, patrols, parked roadblocks and wrecks. One pass per step,
// independent of what each unit is currently doing.
const policeBodies=[];
function collidePolice(){
 policeBodies.length=0;
 for(const o of opponents)if(o.police&&!o.finished&&dist2(o,player)<700)policeBodies.push(o);
 for(let i=0;i<policeBodies.length;i++)for(let j=i+1;j<policeBodies.length;j++){
   const a=policeBodies[i],b=policeBodies[j];
   if(abs(b.x-a.x)>5.7||abs(b.z-a.z)>5.7||abs(b.y-a.y)>1.55||a.roadblock&&b.roadblock&&elapsedSim-max(a.shovedAt??-99,b.shovedAt??-99)>2.2)continue;
   const h=vehicleContact(a,b);if(!h||h.impact<3)continue;
   a.shovedAt=b.shovedAt=elapsedSim;
   if(!a.wreck)damagePolice(a,h.impact*(a.heavyPolice?.55:.75),false,h);
   if(!b.wreck)damagePolice(b,h.impact*(b.heavyPolice?.55:.75),false,{...h,nx:-h.nx,nz:-h.nz});
   if(h.impact>8&&dist2(a,player)<90){if(typeof emitCrashSparks==='function')emitCrashSparks(b,h.impact,h.nx,h.nz);if(typeof crashSound==='function')crashSound(h.impact*.6,b)}
 }
}
const targetPace=v=>hypot(v.vx,v.vz);
// Where the player will be after t seconds, following the current turn.
function predictPlayer(v,t,out={}){
 const swing=clamp((v.rot||0)*t*.42,-.6,.6),c=cos(swing),s=sin(swing);
 out.x=v.x+(v.vx*c-v.vz*s)*t;out.z=v.z+(v.vz*c+v.vx*s)*t;return out
}
const policeHardCap=level=>heatCopCap(level)+(level<=4?1:level===5?2:3);
// A patrol car changes to pursuit. If it is ahead and drives the same way, it
// lets the player come up instead of turning round.
function joinPursuit(o,v){
 const route=o.route,dir=o.travel;
 o.patrol=false;o.traffic=false;o.memory=0;o.stuck=0;
 const q=localAt(v,o.x,o.z);
 if(route&&dir&&race.wanted>=2&&v.speed>10&&q.f>35&&q.f<300&&cos(angle(o.a-v.a))>.6&&!opponents.some(c=>c.runUp&&dist2(c,o)<40))o.runUp={route,dir,at:elapsedSim}
}
function updateCops(dt){
 const r=race,v=player,cops=opponents.filter(o=>policeReady(o)&&!o.patrol);
 // Dispatch only gets a new coordinate from a unit that can actually see the car.
 const observers=opponents.filter(policeReady);
 for(const o of observers)o.knows=canSpot(o,v);
 const witnesses=observers.filter(o=>o.knows);
 const aerial=updateHelicopter(dt);const seen=witnesses.length>0||aerial;r.seen=seen;
 if(seen){
   markSeen(r,v);r.searchAge=0;
   // Patrols join when they independently identify the wanted car.
   for(const o of witnesses)if(o.patrol&&cops.length<policeHardCap(r.wanted)){joinPursuit(o,v);cops.push(o)}
 }else r.searchAge+=dt;
 // No patrol car lets a chase drive past: whoever is near hears the sirens
 // or gets the call, even without having seen the car.
 if(simulationTick%30===0&&r.lastSeen&&(seen||r.searchAge<8)){
   const range=[0,70,150,190,230,260,290][r.wanted]||0;
   for(const o of observers)if(o.patrol&&(dist2(o,r.lastSeen)<range||cops.some(c=>c.knows&&dist2(c,o)<45))){
     if(cops.length>=policeHardCap(r.wanted)){
       // Full: the unit furthest behind makes room for the one on the spot.
       const late=cops.filter(c=>!c.roadblock&&!c.runUp&&!c.incomingAttack&&dist2(c,v)>max(150,dist2(o,v)+30)&&!wreckInView(c,v)).sort((a,b)=>dist2(b,v)-dist2(a,v))[0];
       if(!late)break;
       opponents.splice(opponents.indexOf(late),1);cops.splice(cops.indexOf(late),1)
     }
     joinPursuit(o,v);cops.push(o)
   }
 }
 if(!r.lastSeen||!cops.length){releaseContainment(r,cops);r.gap=999;r.away+=dt;r.held=max(0,r.held-dt*2);return}
 if(seen)assignHeadOn(r,v,cops);
 const formation=containmentPlan(r,cops,v,seen);
 for(let i=0;i<cops.length;i++){
   const o=cops[i],known=r.lastSeen;
   if(!policeReady(o))continue;
   if(o.incomingAttack&&updateIncomingSUV(o,v,r,dt))continue;
   if(o.runUp&&updateRunUp(o,v,dt))continue;
   if(o.roadblock&&elapsedSim-(o.shovedAt??-99)<2.2){
     // A struck roadblock car is pushed aside with locked wheels.
     drive(o,{gas:0,brake:0,steer:0,hand:true},dt,weights()[3]);const f=Math.exp(-dt*2.4);o.vx*=f;o.vz*=f;o.speed=hypot(o.vx,o.vz);continue
   }
   if(o.roadblock&&elapsedSim-(o.blockAt||0)<28){o.vx=o.vz=o.speed=o.u=0;o.braking=true;continue}o.roadblock=false;
   let locate=known;
   if(!seen){
     // Travel to the last sighting, then investigate streets in the mapped search area.
     const age=r.searchAge,lead=min(1.5,age),ahead={x:known.x+known.vx*lead,z:known.z+known.vz*lead};
     if(dist2(o,ahead)<21||age>6){
       const radius=min(searchRadius(r)*.78,22+age*5),bearing=known.a+i*2.4+floor(age/5)*1.31;
       const key=floor(age/5)+':'+known.at;
       if(o.searchKey!==key){
         const tx=clamp(ahead.x+sin(bearing)*radius,-WEDGE+30,WEDGE-30),tz=clamp(ahead.z-cos(bearing)*radius,-WEDGE+30,WEDGE-30),road=nearest(tx,tz,-1,true);
         o.searchPoint=road.r?{...road.r.at(road.s),vx:0,vz:0}:{x:tx,z:tz,vx:0,vz:0};o.searchKey=key
       }
       locate=o.searchPoint
     }else locate={...ahead,vx:known.vx*.25,vz:known.vz*.25}
   }
   const slot=formation?(o.pursuitRole&&formation.slots[o.pursuitRole]||formation.reserves.get(o)):null;
   if(slot&&slot.car===o&&o.memory<=0){
     driveContainment(o,slot,formation,r,dt);
   }else{
   let d=dist2(o,locate);
   o.stuck=o.speed<2&&d>7?o.stuck+dt:0;
   if(o.stuck>2.2){o.memory=1.12;o.stuck=0}
   const heat=r.wanted||1,reach=heat>=4?2.15:1.4;
   let meet=null;
   if(seen&&d<75){
     // Aim at the point where both cars can meet, not at the current position.
     const pace=max(12,o.speed,targetPace(v)+3);let t=d/pace;for(let k=0;k<3;k++){meet=predictPlayer(v,min(t,reach),meet||{});t=hypot(meet.x-o.x,meet.z-o.z)/pace}
   }
   const lead=seen?min(reach,d/50):0;
   const flank=seen&&d>11?min(heat===6?4.2:2.8,d*.16)*(i%2?-1:1):0;
   const offroad=o.offroadPolice&&seen&&known.ground!==0;
   let direct=offroad;
   if(offroad&&d>10){const f=min(1,18/d),x=mix(o.x,locate.x,f),z=mix(o.z,locate.z,f),y=driveHeight(x,z,o.y);
     direct=abs(y-o.y)<max(2,d*f*.43)&&!solidPointBlocked(x,y+1,z,1.3)}
   const roadAim=direct?null:pursuitRoadAim(o,locate,d);
   const dx=(roadAim?roadAim.x:(meet?meet.x:locate.x+lead*locate.vx)+cos(known.a||0)*flank)-o.x,dz=(roadAim?roadAim.z:(meet?meet.z:locate.z+lead*locate.vz)+sin(known.a||0)*flank)-o.z;
   const block=ownBlockAhead(o);let dir=angle((block?.near?atan2(block.x-o.x,o.z-block.z):atan2(dx,-dz))-o.a);o.memory=max(0,o.memory-dt);
   const rev=o.memory>0,targetSpeed=hypot(locate.vx,locate.vz);
   const rapid=!o.heavyPolice&&onHighway(o);
   const cap=rapid?(abs(dir)>1?13:abs(dir)>.42?30:abs(dir)>.24?58:seen||r.searchAge<9?policeTop(o):45):(abs(dir)>1?13:abs(dir)>.42?27:seen?min(heat>=4?76:68,(heat<=2?53:49)+i*2.4+r.wanted*2.95):29)*(policeClasses[o.copClass||0]?.cap||1);
   // Fast cars do not ram from behind: they keep a gap until they can pass.
   const behind=seen&&!o.heavyPolice&&d<40&&cos(angle(o.a-known.a))>.5&&localAt(known,o.x,o.z).f<0,hold=behind?6.2+min(4,targetSpeed*.08):3.8;
   const space=policeSpacing(o,min(cap,block?block.limit:cap,seen&&d<150&&!o.incomingAttack?targetSpeed+3+max(0,d-hold)*.30:cap,targetSpeed*(heat>=4&&!behind?1.08:.98)+sqrt((heat>=4?25:20)*max(0,d-hold))));
   const desired=space.desired,stop=seen&&d<6.5&&targetSpeed<3.8;
   const slow=o.speed>desired+1.6||stop;
   drive(o,{gas:!rev&&!slow,steer:rev?(dir>0?-1:1):clamp(dir*2.4+space.steer,-1,1),brake:rev||slow&&o.u>.8,hand:!rev&&abs(dir)>1.19&&o.speed>11&&o.speed<23},dt,weights()[3]);
   }
 }
 const active=cops.filter(policeReady);const gap=active.length?min(...active.map(o=>hypot(dist2(o,v),(o.y-v.y)*2.4))):999;r.gap=gap;
 r.away=gap>130?r.away+dt:max(0,r.away-dt*2);
 r.held=gap<7.5&&v.speed<3.8&&active.some(o=>o.knows&&abs(o.y-v.y)<2.0)?r.held+dt:max(0,r.held-dt*1.5)
}
const STEP=1/120;
function speedTrapTick(v,px,pz){
 if(race?.index!==0||v.air>1.2||v.speed<5)return;
 for(const trap of speedTraps){
   if(hypot(v.x-trap.p.x,v.z-trap.p.z)>trap.road.width+12)continue;
   const a=localAt(trap.p,px,pz),b=localAt(trap.p,v.x,v.z);
   if(a.f*b.f>0||abs(a.f-b.f)<.001)continue;
   const q=clamp(a.f/(a.f-b.f)),cross=mix(a.s,b.s,q);
   if(abs(cross)>trap.road.width||elapsedSim-(race.trapAt?.[trap.id]??-99)<3)continue;
   race.trapAt??={};race.trapAt[trap.id]=elapsedSim;
   const speed=round(v.speed*3.6),records=profile.speedRecords??={},old=records[trap.id]||0,newBest=speed>old;
   if(newBest){records[trap.id]=speed;const pay=speed>=trap.target?(old<trap.target?350:100):0;profile.credits+=pay;profile.discovered[trap.id]=true;saveGame();
     note(trap.name+' · '+speed+' km/h','Neuer Rekord'+(pay?' · +'+pay+' CR':' · Ziel '+trap.target+' km/h'),3)}
   else note(trap.name+' · '+speed+' km/h','Bestwert '+old+' km/h',2.3);
   race.radarFlash=.22
 }
}
function tick(dt,input){
 let r=race,v=player;
 if(!r||!(stage==='count'||stage==='drive'))return;
 if(stage==='count'){
   r.count-=dt;if(r.count<=0){stage='drive';note('LOS!','',.85)}return
 }
 ++simulationTick;elapsedSim+=dt;r.t+=dt;tickWeather(dt);
 let px=v.x,pz=v.z;
 drive(v,input,dt,weights()[3]);
 const beforeDirt=v.dirt||0,washer=vehicleCondition(v,dt);
 if(washer&&r.index===0&&beforeDirt>.025&&v.dirt<=.025)note('Fahrzeug gewaschen',washer.name,2);
 garageTick(dt);if(stage==='result')return;
 speedTrapTick(v,px,pz);r.radarFlash=max(0,(r.radarFlash||0)-dt);
 r.distance+=v.speed*dt;profile.km+=v.speed*dt/1000;stepReplay();
 moveWrecks(dt);
 if(r.index===0){trafficMove(dt);wantedTick(dt);barricadeTick();stepRoadHazards(dt);}
 if(isCircuitRace(r.index))updateRivals(dt);
 if(r.index===4){updateCops(dt);stepRoadHazards(dt);if(!r.seen)r.escapeClock+=dt}
 if(r.index===0||r.index===4)collidePolice();
 collidePlayerCars(v);if(r.index===0){collidePoliceTraffic();if(simulationTick%3===0)collideTrafficPairs()}discoveryTick();cleanPassTick();engineTick();
 if(typeof sampleTracks==='function'){
   sampleTracks(v);
   if(simulationTick%3===0)for(const o of opponents)if(!o.finished&&(!o.traffic||o.crashed)&&dist2(o,v)<70)sampleTracks(o,true)
 }
 if(v.lastJump){
   const jump=v.lastJump;v.lastJump=null;
   if(jump.ramp&&jump.time>.45&&r.index===0){
     const records=profile.jumpRecords??={},old=records[jump.ramp]||0,newBest=jump.dist>old+.1;
     if(newBest)records[jump.ramp]=round(jump.dist*10)/10;
     const pay=min(320,round(jump.dist*3))+(newBest?75:0);profile.credits+=pay;
     note(jump.ramp+' · '+round(jump.dist)+' m',(newBest?'Persönlicher Rekord · ':'')+'+'+pay+' CR',2.6);saveGame()
   }else if(jump.time>.45)note('Sprung · '+round(jump.dist)+' m','',1.25)
 }
 r.grace-=dt;
 if(v.hit>.05&&r.chain>0){r.grace=0;r.mult=1;r.chain=0}
 if(v.drift>.01&&!v.hit){
   r.mult=min(5,r.mult+dt*.41);
   let gain=dt*(30+v.speed*6)*v.drift*r.mult*(v.ground===2?.57:1);
   r.chain+=gain;r.drift+=gain;r.grace=1.1;
 }else if(r.grace<=0){r.chain=0;r.mult=1}
 if(r.index===0){
   const coins=80*floor(r.distance/500)+50*floor(r.drift/500);
   if(coins>r.coins){let bonus=coins-r.coins;profile.credits+=bonus;r.coins=coins;note('+'+bonus+' CR','Freie Fahrt',1.25);saveGame()}
 }
 if(r.targets.length){
   let pt=r.targets[r.cp],prev=r.targets[r.cp-1]||r.start;
   const dx=sin(pt.a),dz=-cos(pt.a),forward=(v.x-pt.x)*dx+(v.z-pt.z)*dz,lat=(v.x-pt.x)*(-dz)+(v.z-pt.z)*dx;
   const passed=(px-pt.x)*dx+(pz-pt.z)*dz<=0&&forward>=0&&abs(lat)<r.run.route.width+3.8;
   if(passed){
     ++r.cp;
     if(r.cp===r.targets.length){
       const pos=place(),win=isCircuitRace(r.index)?pos===1:r.t<=r.run.limit;
       endEvent(win,isCircuitRace(r.index)?pos+'. Platz':win?'Zielzeit geschafft':'Zeit überschritten');return
     }
     r.reverse=0;
   }else{
     r.reverse=forward>1.2||((pt.x-v.x)*v.vx+(pt.z-v.z)*v.vz<-3*dist2(pt,v)&&v.speed>4)?r.reverse+dt:0;
   }
 }
 if(r.index===3&&r.t>=r.run.limit)endEvent(r.drift>=6000,r.drift>=6000?'Driftziel geschafft':'Ziel verpasst');
 if(r.index===4&&(r.away>=6||r.held>=4||r.t>=r.run.limit))endEvent(r.away>=6,r.away>=6?'Entkommen':r.held>=4?'Gestellt':'Zeit abgelaufen');
 if(abs(v.x)>WEDGE-20||abs(v.z)>WEDGE-20){if(message.left<=0)note('Kartenrand','Wenden oder zurücksetzen',1.5)}
}
// Distance along the active sector, restricted to a short window so a
// nearby crossing cannot jump the player to a later part of the course.
function alongStage(){
 const p=race.run.route,prev=race.targets[race.cp-1]?.s||0,next=race.targets[race.cp]?.s||p.length;
 let best=Infinity,here=prev;
 for(let s=prev;s<=next;s+=3.5){
   let q=p.at(s),d=dist2(q,player);
   if(d<best){best=d;here=s}
 }
 return here
}
function paceCall(){
 const p=race.run.route;
 if(!race.targets.length||race.reverse>1.1)return '';
 const start=alongStage(),look=max(105,player.speed*3.8);
 let amount=0,dir=0,distance=0;
 for(let n=14;n<look;n+=5){
   const s=start+n;
   if(s>p.length-25)break;
   const turn=angle(p.at(s+24).a-p.at(s-10).a);
   if(abs(turn)>amount){amount=abs(turn);dir=sign(turn);distance=n}
   else if(amount>.27&&abs(turn)<amount*.82)break;
 }
 if(amount<.212)return '';
 const grade=clamp(7-round(amount*6.55),1,6);
 return '<b class="corner c'+grade+'">'+(dir<0?'Links ':'Rechts ')+grade+'</b><span>'+max(10,round((distance-8)/10)*10)+' m</span>'
}
const approachEvents=[
 {id:1,p:pass.at(43,-5.4)}, {id:2,p:gravel.at(65,3)}, {id:3,p:zones[3].p}, {id:4,p:boulevard.at(540,-2.5)}, {id:5,p:osakaCircuit.at(0,-3.7)}, {id:6,p:yukiRally.at(36,0)}
];
function nearbyEvent(){
 return race?.index===0&&!race.wanted?approachEvents.find(x=>dist2(x.p,player)<28):null
}
let trafficSerial=0;
const trafficRoads=()=>roads.filter(r=>!r.ground&&!r.circuit&&!r.airport&&!r.airportAccess);
let trafficLinks=null;
const trafficCross=(x,z,u,v)=>x*v-z*u;
function buildTrafficLinks(){
 const usable=new Set(trafficRoads()),links=new Map([...usable].map(r=>[r,[]]));
 const add=(r,s,q,t,x,z)=>{
   if(r===q||!usable.has(r)||!usable.has(q)||r.parent===q||q.parent===r||roundaboutAt(x,z,5))return;
   // Overpasses share a map position with the street below, not a junction.
   if(abs(roadLevel(r,s,x,z)-roadLevel(q,t,x,z))>2.2)return;
   if(links.get(r).some(v=>v.to===q&&abs(v.s-s)<13&&abs(v.t-t)<13))return;
   const a={from:r,s,to:q,t,x,z},b={from:q,s:t,to:r,t:s,x,z};links.get(r).push(a);links.get(q).push(b)
 };
 // Exact centre-line intersections, using the existing spatial road grid.
 for(const a of roadSegments){
   if(!usable.has(a.r))continue;
   for(const b of roadGrid.get(gridKey(a.p.x,a.p.z))||[]){
     if(!usable.has(b.r)||b.r.id<=a.r.id)continue;
     const den=trafficCross(a.dx,a.dz,b.dx,b.dz);
     if(abs(den)<.012)continue;
     const x=b.p.x-a.p.x,z=b.p.z-a.p.z,u=trafficCross(x,z,b.dx,b.dz)/den,v=trafficCross(x,z,a.dx,a.dz)/den;
     if(u<-.001||u>1.001||v<-.001||v>1.001)continue;
     add(a.r,mix(a.p.s,a.q.s,clamp(u)),b.r,mix(b.p.s,b.q.s,clamp(v)),a.p.x+a.dx*u,a.p.z+a.dz*u)
   }
 }
 // Some T-junctions are a metre short of a centre line: weld their endpoints,
 // but never connect parallel roads merely because the edges overlap.
 for(const r of usable)if(!r.closed)for(const s of [0,r.length]){
   const p=r.at(s),near=new Map();
   for(const b of roadGrid.get(gridKey(p.x,p.z))||[]){
     if(b.r===r||!usable.has(b.r))continue;
     const t=clamp(((p.x-b.p.x)*b.dx+(p.z-b.p.z)*b.dz)*b.inv),x=b.p.x+b.dx*t,z=b.p.z+b.dz*t,d=hypot(p.x-x,p.z-z);
     if(d<5.4&&(!near.has(b.r)||d<near.get(b.r).d))near.set(b.r,{d,t:mix(b.p.s,b.q.s,t),x,z})
   }
   for(const [q,b] of near)add(r,s,q,b.t,(p.x+b.x)*.5,(p.z+b.z)*.5)
 }
 // Slip roads join the outer motorway lane along their parallel section.
 for(const slip of slipRoads){
   const exit=slip.slip==='exit',p=slip.points[0],q=slip.at(slip.length-78),ring=slip.parent;
   if(exit)links.get(ring).push({from:ring,s:p.ringS,to:slip,t:0,x:p.x,z:p.z,slip});
   else links.get(slip).push({from:slip,s:slip.length-78,to:ring,t:slip.points.at(-1).ringS,x:q.x,z:q.z,slip})
 }
 for(const list of links.values())list.sort((a,b)=>a.s-b.s);
 return links
}
// One-way rule: exits are entered from the motorway, entries from the street.
function trafficMayEnter(j){const slip=j.to.slip;return !slip||j.slip||slip==='entry'&&j.t<20}
const motorwayLaneOffset=lane=>-3.5*lane;
function motorwayMerge(car,j,d){
 const exit=j.slip.slip==='exit',ring=j.slip.parent,dir=j.slip.travelDir,outer=motorwayLaneOffset(2);
 const shift=(p,o)=>({...p,x:p.x+cos(p.a)*o,z:p.z+sin(p.a)*o});
 if(exit){
   if(car.travel!==dir||(car.motorLane??1)<2)return null;
   const lead=min(20,d-.5),startS=wrap(j.s-dir*lead,ring.length),a=shift(trafficPoint(ring,startS,dir),car.raceOffset||0),b=trafficPoint(j.slip,68,1);
   return {...trafficCurve(a,b,30,30),startS,to:j.slip,endS:68,dir:1,d:0,active:false,limit:car.truck?17:22,junction:null,kind:'slip',keepOffset:true,toOffset:0}
 }
 const endS=wrap(j.t+dir*34,ring.length),a=trafficPoint(j.slip,j.s,1),b=shift(trafficPoint(ring,endS,dir),outer);
 return {...trafficCurve(a,b,36,36),startS:j.s,to:ring,endS,dir,d:0,active:false,limit:car.truck?19:25,junction:null,kind:'slip',keepOffset:true,toOffset:outer,toLane:2}
}
const trafficAhead=(r,s,target,dir)=>r.closed?wrap((target-s)*dir,r.length):(target-s)*dir;
function trafficCurve(a,b,handleA,handleB){
 // Cubic lane-to-lane path, sampled by distance rather than time. This
 // preserves heading and velocity at both joins and supports tight U-turns.
 const points=roundBezier(a,b,a.a,b.a,handleA,handleB,32);points[0].a=a.a;points.at(-1).a=b.a;
 return {points,length:roundPathSamples(points)}
}
function trafficArcSample(plan,d){
 const p=plan.points;d=clamp(d,0,plan.length);
 let lo=0,hi=p.length-1;while(hi-lo>1){const i=(lo+hi)>>1;if(p[i].d<d)lo=i;else hi=i}
 const a=p[lo],b=p[hi],t=clamp((d-a.d)/max(.001,b.d-a.d));
 return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),a:angle(a.a+angle(b.a-a.a)*t)}
}
function trafficPlanFor(car){
 if(car.routeManeuver||car.crashed)return;
 const r=car.route,dir=car.travel,links=trafficLinks??(trafficLinks=buildTrafficLinks()),serial=car.navSerial??0;
 const left=r.closed?Infinity:dir>0?r.length-car.s:car.s;
 const options=(links.get(r)||[]).map(j=>({j,d:trafficAhead(r,car.s,j.s,dir)})).filter(q=>q.d>=5&&q.d<36&&trafficMayEnter(q.j));
 options.sort((a,b)=>a.d-b.d);
 // Streets ending at an island always continue on one of its other arms.
 const arm=r.roundEnds?.find(t=>t.inDir===dir&&trafficAhead(r,car.s,t.startS,dir)>=0&&trafficAhead(r,car.s,t.startS,dir)<38);
 if(arm){
   const exits=[...arm.q.turns,...arm.q.ends].filter(t=>t.r!==r&&!t.r.ground),out=exits[(serial+(car.plateCode||0))%exits.length];
   if(out){
     const sweep=wrap(out.exitA-arm.entryA,TAU),n=max(4,Math.ceil(sweep*arm.q.radius/.8)),arc=Array.from({length:n+1},(_,i)=>roundPoint(arm.q,arm.entryA+sweep*i/n));
     const points=[...arm.enter.map(p=>({...p})),...arc.slice(1),...out.leave.slice(1).map(p=>({...p}))];
     car.navSerial=serial+1;car.lastChoice='arm:'+arm.q.name;
     car.routeManeuver={points,length:roundPathSamples(points),startS:arm.startS,to:out.r,endS:out.endS,dir:out.dir,d:0,active:false,limit:car.truck?6.5:9,junction:{x:arm.q.x,z:arm.q.z},kind:'round'};
     return
   }
 }
 // Roundabout exits use the existing established entry/exit paths.
 const turn=r.roundTurns?.find(t=>t.dir===dir&&trafficAhead(r,car.s,t.startS,dir)>=0&&trafficAhead(r,car.s,t.startS,dir)<38);
 if(turn&&(!options.length||trafficAhead(r,car.s,turn.startS,dir)<options[0].d)){
   const key='round:'+turn.q.x+':'+turn.q.z+':'+dir;
   if(car.lastChoice!==key){
     car.lastChoice=key;car.navSerial=serial+1;
     const exits=[...turn.q.turns,...turn.q.ends].filter(t=>t.r!==r&&!t.r.ground&&(!t.r.highway||r.highway));
     if(exits.length&&serial>0&&((serial+car.plateCode)%4===1||car.streetRacer&&serial%2===1)){
       const out=exits[(serial+car.plateCode)%exits.length],sweep=wrap(out.exitA-turn.entryA,TAU);
       const n=max(4,Math.ceil(sweep*turn.q.radius/.8)),arc=Array.from({length:n+1},(_,i)=>roundPoint(turn.q,turn.entryA+sweep*i/n));
       const points=[...turn.enter.map(p=>({...p})),...arc.slice(1),...out.leave.slice(1).map(p=>({...p}))];
       car.routeManeuver={points,length:roundPathSamples(points),startS:turn.startS,to:out.r,endS:out.endS,dir:out.dir,d:0,active:false,limit:car.truck?6.5:9,junction:{x:turn.q.x,z:turn.q.z},kind:'round'}
     }
   }
   if(car.routeManeuver)return
 }
 if(options.length){
   const {j,d}=options[0],key=r.id+':'+round(j.s)+':'+dir;
   if(car.lastChoice!==key){
     car.lastChoice=key;car.navSerial=serial+1;
     if(j.slip){
       if(j.slip.slip==='entry'||(serial+(car.plateCode||0)*3)%5<2){const merge=motorwayMerge(car,j,d);if(merge)car.routeManeuver=merge}
       return
     }
     const atEnd=!r.closed&&(dir>0?r.length-j.s:j.s)<9;
     if(atEnd||(!car.streetRacer&&(serial+(car.plateCode||0)*3+r.id)%5<2)){
       const target=j.to;
       const possible=[-1,1].filter(v=>target.closed||(v>0?target.length-j.t:j.t)>17);
       if(possible.length){
         const a0=trafficPoint(r,j.s,dir),outDir=possible.reduce((a,b)=>abs(angle(trafficPoint(target,j.t,a).a-a0.a))<abs(angle(trafficPoint(target,j.t,b).a-a0.a))?a:b);
         const bend=abs(angle(trafficPoint(target,j.t,outDir).a-a0.a)),reach=car.truck?13:10;
         const lead=min(reach,max(3,d-.5)),startS=r.closed?wrap(j.s-dir*lead,r.length):clamp(j.s-dir*lead,0,r.length);
         const endS=target.closed?wrap(j.t+outDir*reach,target.length):clamp(j.t+outDir*reach,0,target.length);
         const a=trafficPoint(r,startS,dir),b=trafficPoint(target,endS,outDir),handle=clamp(dist2(a,b)*.40,3.0,car.truck?12:9);
         const curve=trafficCurve(a,b,handle,handle);
         if(curve.length>2&&bend<2.90){
           car.routeManeuver={...curve,startS,to:target,endS,dir:outDir,d:0,active:false,limit:car.truck?6.1:bend>1.2?7.4:11,junction:j,kind:'turn'}
           return
         }
       }
     }
   }
 }
 // A short radius lane-to-lane U-turn at the end, not a 180-degree teleport.
 if(left<29&&!r.closed&&!r.slip){
   const back=min(car.truck?12:7.0,max(2,left-.4)),startS=clamp((dir>0?r.length:0)-dir*back,0,r.length);
   const a=trafficPoint(r,startS,dir),b=trafficPoint(r,startS,-dir),handle=min(back+1,car.truck?10.5:6.5);
   const curve=trafficCurve(a,b,handle,handle);
   car.routeManeuver={...curve,startS,to:r,endS:startS,dir:-dir,d:0,active:false,limit:car.truck?3.6:5.2,junction:null,kind:'uturn'}
 }
}
function trafficPose(car){
 const m=car.routeManeuver;
 const p=m?.active?trafficArcSample(m,m.d):trafficPoint(car.route,car.s,car.travel);
 const bounds=trafficLaneBounds(car),offset=clamp((car.raceOffset||0)+(car.avoidOffset||0),bounds.min,bounds.max);
 if(offset&&!m?.active&&!trafficTurnAt(car.route,car.s,car.travel)){
   let remaining=m?trafficAhead(car.route,car.s,m.startS,car.travel):Infinity;
   for(const t of car.route.roundTurns||[])if(t.dir===car.travel){const d=trafficAhead(car.route,car.s,t.startS,car.travel);if(d>=0)remaining=min(remaining,d)}
   const fade=m?.keepOffset?1:smooth(0,25,remaining);
   p.x+=cos(p.a)*offset*fade;p.z+=sin(p.a)*offset*fade
 }
 return p
}
function advanceTrafficPath(car,meters){
 let r=car.route,m=car.routeManeuver;
 if(m?.active){
   m.d+=meters;
   if(m.d>=m.length){
     const extra=m.d-m.length;car.route=m.to;car.travel=m.dir;car.s=m.endS;car.routeManeuver=null;if(m.toOffset!=null){car.raceOffset=m.toOffset;car.avoidOffset=car.avoidTarget=0}if(m.toLane!=null)car.motorLane=m.toLane;car.lastChoice=null;
     r=car.route;car.s=r.closed?wrap(car.s+car.travel*extra,r.length):clamp(car.s+car.travel*extra,0,r.length)
   }return
 }
 const upcoming=m?trafficAhead(r,car.s,m.startS,car.travel):Infinity;
 if(m&&upcoming>=-.08&&upcoming<=meters+.001){
   m.active=true;m.d=max(0,meters-upcoming);car.s=m.startS;return
 }
 const turn=trafficTurnAt(r,car.s,car.travel);
 car.s+=car.travel*meters*(turn?turn.span/turn.length:1);
 if(r.closed)car.s=wrap(car.s,r.length);
 else if(car.s>r.length||car.s<0){
   car.s=clamp(car.s,0,r.length);car.routeManeuver=null;trafficPlanFor(car);
   if(car.routeManeuver){car.routeManeuver.active=true;car.routeManeuver.d=0}else{car.travel*=-1}
 }
}
// Fictional, ambient street races. They run autonomously and don't change
// the player's event, progress, upgrades or save file.
function spawnStreetRace(force=false){
 if(!race||race.index!==0||race.streetEvent||profile.traffic===false&&!force)return false;
 const n=nearest(player.x,player.z,-1,true),r=n.r;
 if(!r||!trafficRoads().includes(r)||r.length<520||r.roundTurns?.some(t=>abs(t.startS-n.s)<36))return false;
 const dir=cos(r.at(n.s).a-player.a)>=0?1:-1;
 const s=r.closed?wrap(n.s-dir*155,r.length):n.s-dir*155;
 if(!r.closed&&(s<14||s>r.length-14))return false;
 const a=trafficPoint(r,s,dir);
 if(!force&&(dist2(a,player)<87||opponents.some(o=>dist2(o,a)<10)||!policeSpawnHidden(a)))return false;
 const seed=(floor(elapsedSim*37)+trafficSerial*13+7)>>>0,rand=rng(seed),racers=[];
 for(let j=0;j<2;j++){
   const car=makeTraffic(r,r.closed?wrap(s-j*9*dir,r.length):clamp(s-j*9*dir,2,r.length-2),dir,trafficSerial++);
   const id=[0,14,16,17,18][floor(rand()*5)],tune={...standard(id),paint:[1,3,2,5,4][floor(rand()*5)],kit:3+floor(rand()*10),wing:1+floor(rand()*9),rim:2+floor(rand()*17),engine:2,turbo:2,neon:floor(rand()*5),finish:2,livery:2+floor(rand()*9)};
   car.id=id;car.tune=tune;car.spec=spec(id,tune);car.paint=tune.paint;car.streetRacer=true;car.goal=car.pace;car.streetDistance=0;car.pace=(48+j*5+rand()*8)*roadPerformance.speed;car.speed=28+j*2;car.raceOffset=0;car.raceLane=j===1?-min(3.3,max(0,r.width-laneBase(r)-1.25)):0;car.truck=false;car.trailer=null;
   car.vx=sin(car.a)*car.speed;car.vz=-cos(car.a)*car.speed;racers.push(car);opponents.push(car)
 }
 race.streetEvent={racers,started:elapsedSim,announced:false};return true
}
function streetRaceTick(dt){
 if(!race||race.index!==0)return;
 const ev=race.streetEvent;
 if(ev){
   if(!ev.announced&&ev.racers.some(c=>dist2(c,player)<110)){
     ev.announced=true;note('Nachtläufer · spontanes Straßenrennen','Getunte Rivalen unterwegs',3)
   }
   const done=ev.racers.every(c=>c.streetDistance>1450||c.crashed||c.wreck);
   const away=ev.racers.every(c=>c.crashed||c.wreck||dist2(c,player)>165&&!roadsideDebrisVisible({p:[c.x,c.y,c.z]}));
   // Never convert a watched race car to slow civilian traffic mid-race.
   if((done||elapsedSim-ev.started>100)&&away){
     for(const c of ev.racers){if(!c.crashed&&!c.wreck)c.finished=true}
     opponents=opponents.filter(c=>!c.finished||!ev.racers.includes(c));
     race.streetEvent=null;race.nextStreet=elapsedSim+125+80*abs(sin(elapsedSim*.7))
   }
 }else if(elapsedSim>=(race.nextStreet??Infinity)){
   if(profile.traffic!==false&&!race.wanted&&spawnStreetRace())return;
   race.nextStreet=elapsedSim+22
 }
}
function makeTraffic(path,s,travel,index=trafficSerial++){
 // A car never starts on the stub between an approach and its island.
 const arm=path.roundEnds?.find(t=>t.inDir===travel);if(arm)s=travel>0?min(s,arm.startS-2):max(s,arm.startS+2);
 const pt=trafficPoint(path,s,travel),id=index%models.length;
 const tune={...standard(id),paint:[0,6,4,2,3,1,5][index%7],wing:0,neon:5};
 const car=spawn(pt,id,tune);
 Object.assign(car,{traffic:true,s:pt.s,route:path,pace:11+((index*29)%83)/10,travel,paint:tune.paint,tune,plateCode:(index*37+path.id*11)%96,goal:11,speed:8+(index%5)});
 if(path.motorway){car.motorLane=(index+2)%3;car.raceOffset=motorwayLaneOffset(car.motorLane);car.pace+=5}
 if(path.highway&&!path.slip&&index%3===0){
   if(path.motorway){car.motorLane=2;car.raceOffset=motorwayLaneOffset(2)}
   car.truck=true;car.pace=18+(index%6);car.speed=min(car.speed,car.pace);car.cruisePhase=index*1.618;
   car.spec={...car.spec,mass:18000,acc:2.7};car.trailerA=car.a;updateTrailer(car,0)
 }
 if(car.raceOffset){const p=trafficPose(car);car.x=p.x;car.z=p.z}
 car.y=trafficGround(car,car.x,car.z,true);
 car.vx=sin(car.a)*car.speed;car.vz=-cos(car.a)*car.speed;
 return car
}
function trafficSpawn(){
 trafficSerial=0;
 for(const path of trafficRoads()){
   if(path.slip)continue;
   const count=path.motorway?14:path.viaduct?2:path===pass?12:clamp(round(path.length/240),2,6);
   for(let i=0;i<count;i++){
     const s=(i+.5)*path.length/count,travel=(i+path.id)%2?1:-1;
     const v=makeTraffic(path,s,travel);
     if(dist2(v,player)>16)opponents.push(v)
   }
 }
}
function maintainTraffic(){
 if(profile.traffic===false||simulationTick%180!==0)return;
 const active=opponents.filter(o=>o.traffic&&!o.police&&!o.streetRacer),near=active.filter(o=>!o.crashed&&dist2(o,player)<230);
 if(near.length>=7)return;
 const road=nearest(player.x,player.z,-1,true);
 if(!road.r||road.d>100)return;
 const paths=trafficRoads(),path=(road.r.ground||road.r.airport||road.r.airportAccess)?paths.reduce((a,b)=>nearestRoadDistance(a,player)<nearestRoadDistance(b,player)?a:b):road.r.parent||road.r;
 if(!path)return;
 let anchor=path===road.r?road.s:path===road.r.parent?projectRoute(path,player.x,player.z).s:nearestRoadPoint(path,player).s;
 // Recycle distant traffic; create only when the global population is below its cap.
 for(const off of [185,-185,242,-242,315,-315]){
   let s=path.closed?wrap(anchor+off,path.length):clamp(anchor+off,5,path.length-5),p=path.at(s);
   if(dist2(p,player)<157||dist2(p,player)>350||active.some(o=>dist2(o,p)<14))continue;
   const old=active.find(o=>!o.crashed&&!o.wreck&&!o.flip&&dist2(o,player)>375&&!wreckInView(o));
   const car=makeTraffic(path,s,off>0?-1:1);
   if(old)opponents[opponents.indexOf(old)]=car;
   else if(active.length<52)opponents.push(car);
   return
 }
}
function nearestRoadPoint(path,v){
 let result=path.points[0],best=Infinity;
 for(let i=0;i<path.points.length;i+=5){const p=path.points[i],d=(p.x-v.x)**2+(p.z-v.z)**2;if(d<best){best=d;result=p}}
 return result
}
function nearestRoadDistance(path,v){return dist2(nearestRoadPoint(path,v),v)}
function connectTraffic(car){
 const old=car.route,exit=old.at(car.s),next=nearest(exit.x,exit.z,old.id,true);
 if(!next.r||next.r.ground||next.r.airport||next.r.airportAccess||next.d>9)return false;
 const path=next.r,p=path.at(next.s);
 const options=[1,-1].filter(d=>path.closed||(d>0?path.length-next.s:next.s)>17);
 if(!options.length)return false;
 const dir=options.reduce((a,b)=>abs(angle(p.a+(a<0?PI:0)-car.a))<abs(angle(p.a+(b<0?PI:0)-car.a))?a:b);
 car.route=path;car.s=next.s;car.travel=dir;car.speed=min(car.speed,7.5);return true
}
// Rigid tractor and semi-trailer share exactly one 3D fifth-wheel joint.
// Wheelbase and axle positions match the rendered meshes (all in metres).
const TRUCK_HITCH_Z=1.53,TRUCK_HITCH_Y=1.10,TRAILER_PIN_Z=-4.65,TRAILER_AXLE_Z=3.85;
// Street traffic stays below an overpass; elevated routes use their deck.
function trafficGround(car,x,z,place=false){
 const r=car.route,known=Number.isFinite(car.y);
 if(r&&!car.routeManeuver?.active){
   // A car on an elevated route stands on that deck; anything else keeps its
   // own level and is checked against its street twice a second.
   if(!car.truck&&r.bridge&&car.s>r.bridge.start&&car.s<r.bridge.end)return roadLevel(r,car.s,x,z);
   if(place||!known||simulationTick%60===0)return driveHeight(x,z,roadLevel(r,car.s,x,z))
 }
 return driveHeight(x,z,known?car.y:undefined)
}
let truckCar=null;
function truckGround(x,z){return (truckCar?trafficGround(truckCar,x,z):driveHeight(x,z))+.17}
function truckLocalGround(x,z,a,side,fwd){return truckGround(x+cos(a)*side-sin(a)*fwd,z+sin(a)*side+cos(a)*fwd)}
function truckPoint(p,side,y,z){
 const sa=sin(p.a),ca=cos(p.a),sr=sin(p.roll),cr=cos(p.roll),sp=sin(p.pitch),cp=cos(p.pitch);
 const xx=side*cr-y*sr,yy=side*sr+y*cr,zz=yy*sp+z*cp;
 return {x:p.x+ca*xx-sa*zz,y:p.y+yy*cp-z*sp,z:p.z+sa*xx+ca*zz}
}
function tractorPose(car){
 const {x,z,a}=car,w=1.01,fr=-1.17,re=1.45,g=(s,f)=>truckLocalGround(x,z,a,s,f);
 const fl=g(-w,fr),frh=g(w,fr),rl=g(-w,re),rr=g(w,re),front=(fl+frh)*.5,rear=(rl+rr)*.5;
 const pitch=clamp(atan2(front-rear,re-fr),-.64,.64),roll=clamp(atan2(frh+rr-fl-rl,4*w),-.55,.55);
 return {x,z,a,y:mix(front,rear,-fr/(re-fr)),pitch,roll}
}
function updateTrailer(car,dt){
 if(!car.truck)return;
 truckCar=car;
 if(!Number.isFinite(car.trailerA)||abs(angle(car.a-car.trailerA))>2.4&&car.speed<2)car.trailerA=car.a;
 const delta=angle(car.a-car.trailerA);
 car.trailerA=angle(car.trailerA+delta*(1-Math.exp(-max(.25,car.speed/5.8)*dt)));
 const pose=car.truckPose=tractorPose(car),hitch=truckPoint(pose,0,TRUCK_HITCH_Y,TRUCK_HITCH_Z),a=car.trailerA;
 const length=TRAILER_AXLE_Z-TRAILER_PIN_Z,w=1.0;
 const rearX=hitch.x-sin(a)*length,rearZ=hitch.z+cos(a)*length;
 let left=truckLocalGround(rearX,rearZ,a,-w,0),right=truckLocalGround(rearX,rearZ,a,w,0);
 const t={x:0,y:0,z:0,a,pitch:clamp(atan2(hitch.y-TRUCK_HITCH_Y-(left+right)*.5,length),-.7,.7),roll:clamp(atan2(right-left,2*w),-.55,.55)};
 // Solve pitch/roll against the rear bogie while pinning the trailer to the cab.
 // Re-sample the actual transformed tyre positions to avoid floating on crests.
 const pin=()=>{t.x=t.y=t.z=0;const off=truckPoint(t,0,TRUCK_HITCH_Y,TRAILER_PIN_Z);t.x=hitch.x-off.x;t.y=hitch.y-off.y;t.z=hitch.z-off.z};
 for(let i=0;i<2;i++){
   pin();const l=truckPoint(t,-w,0,TRAILER_AXLE_Z),r=truckPoint(t,w,0,TRAILER_AXLE_Z);
   left=truckGround(l.x,l.z);right=truckGround(r.x,r.z);
   t.pitch=clamp(t.pitch+((l.y-left)+(r.y-right))*.5/length,-.7,.7);
   t.roll=clamp(t.roll+((right-r.y)-(left-l.y))/(2*w),-.55,.55)
 }
 pin();car.trailer=t
}
// Anticipatory traffic: time headway, closing speed and a bounded passing
// corridor. No forced lane jumps or movement through a roadside barrier.
function trafficBuckets(list,cell=88){
 const grid=new Map(),key=(x,z)=>floor(x/cell)+','+floor(z/cell);
 for(const v of list)if(!v.finished){const k=key(v.x,v.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(v)}
 return {near(v,range=112){const out=[];for(let i=floor((v.x-range)/cell);i<=floor((v.x+range)/cell);i++)for(let j=floor((v.z-range)/cell);j<=floor((v.z+range)/cell);j++)for(const o of grid.get(i+','+j)||[])if(o!==v&&dist2(v,o)<range)out.push(o);return out}}
}
function collideTrafficPairs(){
 const cars=opponents.filter(o=>o.traffic&&!o.police&&!o.finished),grid=trafficBuckets(cars,30),visited=new Set();
 for(const a of cars){visited.add(a);for(const b of grid.near(a,22)){if(visited.has(b))continue;const h=vehicleContact(a,b);if(h&&h.impact>4.5){damageCivilian(a,h.impact,h.nx,h.nz);damageCivilian(b,h.impact,-h.nx,-h.nz)}}}
}
function truckSupport(p,w,h,l){
 let rise=0;for(const x of [-w,w])for(const y of [0,h])for(const z of [-l,l]){const q=truckPoint(p,x,y,z);rise=max(rise,visualGround(q.x,q.z)+.045-q.y)}
 return rise
}
function updateFlippedTruck(car,dt){
 const f=car.flip;if(!f)return;
 const cab={x:car.x,z:car.z,a:car.a,y:trafficGround(car,car.x,car.z),pitch:f.p,roll:angle(f.r)};
 cab.y+=truckSupport(cab,1.13,3.25,2.35)+f.hop;
 const t={x:0,y:0,z:0,a:angle((car.trailer?.a??car.a)+angle(car.a-(car.trailer?.a??car.a))*clamp(dt*2)),pitch:f.p,roll:cab.roll};
 const pin=truckPoint(cab,0,TRUCK_HITCH_Y,TRUCK_HITCH_Z),off=truckPoint(t,0,TRUCK_HITCH_Y,TRAILER_PIN_Z);
 t.x=pin.x-off.x;t.y=pin.y-off.y;t.z=pin.z-off.z;const rise=truckSupport(t,1.28,4.10,5.32);cab.y+=rise;t.y+=rise;
 car.truckPose=cab;car.trailer=t;car.trailerA=t.a
}
function trafficLaneBounds(car){
 const lane=laneBase(car.route),margin=car.truck?1.65:1.18;
 if(car.route.motorway)return {min:motorwayLaneOffset(2)-.35,max:.3};
 if(car.route.slip)return {min:-.6,max:.6};
 // Elevated carriageways have a parapet instead of a shoulder.
 return {min:lane-car.route.width+(car.route.bridge?margin:-2.4),max:max(0,lane-margin-.22)};
}
function trafficSafety(car,goal,local,canPass){
 const path=car.route,lane=laneBase(path),base=trafficPoint(path,car.s,car.travel);
 const list=[player,...local].filter(o=>o!==car&&!o.finished&&abs(o.y-car.y)<2.1);
 const bounds=trafficLaneBounds(car),current=clamp((car.raceOffset||0)+(car.avoidOffset||0),bounds.min,bounds.max),margin=car.truck?1.65:1.15;
 const range=clamp(18+car.speed*1.75,32,100);
 let lead=null,best=Infinity;
 for(const other of list){
   const focus=other.truck&&other.trailer&&dist2(car,other.trailer)<dist2(car,other)?other.trailer:other;
   const q=localAt(car,focus.x,focus.z),width=other.truck?2.85:2.25;
   if(q.f<=0||q.f>range||abs(q.s)>width+q.f*.019)continue;
   const forward=(other.vx||0)*sin(car.a)-(other.vz||0)*cos(car.a);
   const gap=q.f-(car.truck||other.truck?10.5:5.1);
   const safe=max(5,car.speed*(car.streetRacer?.83:car.truck?1.7:1.40)+4.4);
   const desired=clamp(forward+(gap-safe)*.57,0,goal);
   const braking=sqrt(max(0,max(0,forward)**2+2*(car.streetRacer?8.0:6.6)*max(0,gap-safe*.55)));
   const cap=min(desired,braking);
   if(cap<best){best=cap;lead={other,focus,q,forward,gap}}
 }
 car.followTarget=lead?.focus||null;car.followVehicle=lead?.other||null;
 const prior=car.avoidTarget||0;
 // A committed lane change cannot switch sides because a new candidate appeared.
 let target=canPass&&abs(prior)>.2&&car.passUntil>elapsedSim?clamp(prior,bounds.min,bounds.max):0;
 if(target){
   const corridor=(car.raceOffset||0)+target;
   const blocker=list.find(other=>{const q=localAt(base,other.x,other.z);return q.f>0&&q.f<max(24,car.speed*1.5)&&abs(q.s-corridor)<(other.truck?3.3:2.7)});
   if(blocker){const q=localAt(base,blocker.x,blocker.z);goal=min(goal,4.5,max(0,(q.f-7)*.20));if(abs(localAt(car,blocker.x,blocker.z).s)<2.6){car.followTarget=blocker;car.followVehicle=blocker}}
   const originalOccupied=list.some(other=>{const q=localAt(base,other.x,other.z);return q.f>-9&&q.f<20&&abs(q.s)<2.9});
   if(originalOccupied)car.passUntil=max(car.passUntil,elapsedSim+1.1);
 }
 if(canPass&&!target&&abs(car.avoidOffset||0)<.8&&!car.truck&&lead&&lead.q.f>8&&lead.q.f<range*.82&&lead.forward<car.pace*.68&&path.width>=4.5){
   const f=lead.q.f,shift=lead.q.s+current;
   // Only the same-direction lane and its left shoulder are candidates.
   // Never cross the centre line merely because the opposite lane is empty.
   const options=[...(path.motorway?[shift+3.5]:[]),shift-3.25,lane-path.width+margin,lane-path.width-1.6,lane-path.width-2.4].map(o=>clamp(o,bounds.min,bounds.max));
   for(const o of options){
     if(abs(o-shift)<3.0||o<bounds.min||o>bounds.max)continue;
     let clear=true;
     for(const other of list){
       if(other===lead.other)continue;
       const q=localAt(base,other.x,other.z),forward=(other.vx||0)*sin(car.a)-(other.vz||0)*cos(car.a);
       if(q.f>-12&&q.f<max(f+25,forward<0?car.speed*2.4+35:f+18)&&abs(q.s-o)<(other.truck?3.3:2.7)){clear=false;break}
     }
     for(const advance of [6,10,14,18,22,26,30,34,min(62,f+9)]){
       const p=trafficPoint(path,car.s+car.travel*advance,car.travel);
       const x=p.x+cos(p.a)*o,z=p.z+sin(p.a)*o;
       const h=driveHeight(x,z),off=surface(x,z)===2;
       const grade=max(abs(height(x+1.5,z)-height(x-1.5,z)),abs(height(x,z+1.5)-height(x,z-1.5)))/3;
       if(solidPointBlocked(x,h+.7,z,margin)||off&&(grade>.19||waterDepth(x,z)>.05||stuntStrip(x,z)||parkingAt(x,z)||tunnelAt(x,z)>.1)){clear=false;break}
     }
     if(clear){target=o-(car.raceOffset||0);car.passUntil=elapsedSim+5.0;break}
   }
 }
 // Keep the lateral corridor until safely past, then smoothly merge back.
 if(canPass&&!target&&car.passUntil>elapsedSim&&abs(car.avoidTarget||0)>.2){
   const corridor=(car.raceOffset||0)+car.avoidTarget;
   if(!list.some(other=>{const q=localAt(base,other.x,other.z);return q.f>0&&q.f<28&&abs(q.s-corridor)<2.6}))target=car.avoidTarget;
 }
 // Avoid a solid obstacle in the selected corridor, with a bounded
 // shoulder deviation. Never steer into a wall or cross a tunnel shell.
 if(canPass&&!target&&abs(car.avoidOffset||0)<.8&&!car.truck&&car.speed>2){
   const clearAt=(o,f)=>{const p=trafficPoint(path,car.s+car.travel*f,car.travel),x=p.x+cos(p.a)*o,z=p.z+sin(p.a)*o,h=driveHeight(x,z);
      return !solidPointBlocked(x,h+.72,z,margin)&&waterDepth(x,z)<.1&&abs(height(x+1.5,z)-height(x-1.5,z))<.57&&abs(height(x,z+1.5)-height(x,z-1.5))<.57};
   if(!clearAt(current,10)||!clearAt(current,20)){
     goal=min(goal,9);
     for(const o of [-3.2,-5,bounds.min]){
       if(o<bounds.min||o>bounds.max||list.some(other=>{const q=localAt(base,other.x,other.z);return q.f>-6&&q.f<35&&abs(q.s-o)<3.0}))continue;
       if([6,10,14,18,22,26,30].every(f=>clearAt(o,f))){target=o-(car.raceOffset||0);car.passUntil=elapsedSim+3.8;break}
     }
   }
 }
 car.avoidTarget=clamp(target,bounds.min-(car.raceOffset||0),bounds.max-(car.raceOffset||0));
 if(lead){
   const passing=target&&abs(current-((car.raceOffset||0)+target))<.9&&abs(lead.q.s)>2.25;
   if(!passing)goal=min(goal,best)
 }
 return goal
}
function trafficMove(step){
 maintainTraffic();streetRaceTick(step);
 const refresh=simulationTick%12===0,grid=refresh?trafficBuckets(opponents):null;
 for(const car of opponents){
   if(car.wreck||!car.traffic&&!car.patrol)continue;
   const dist=dist2(car,player),remotePatrol=car.patrol&&!car.crashed&&dist>380;
   // Distant patrols are beyond the rendered range and all player contacts.
   // Continue their route at 30 Hz; nearby units retain the full 120 Hz tick.
   if(remotePatrol&&simulationTick%4!==0)continue;
   const dt=remotePatrol?step*4:step;
   if(car.crashed){
     if(car.flip){advancePoliceFlip(car,dt);if(car.truck)updateFlippedTruck(car,dt);continue}
     if(car.speed>.25||hypot(car.vx,car.vz)>.25){
       drive(car,{gas:0,brake:0,steer:0,hand:false},dt,weights()[3]);
       const damping=Math.exp(-dt*1.45);car.vx*=damping;car.vz*=damping;car.speed=hypot(car.vx,car.vz);
     }else{car.speed=car.u=car.vx=car.vz=0;car.braking=true}
     updateTrailer(car,dt);continue
   }
   let path=car.route,turn=trafficTurnAt(path,car.s,car.travel);
   if(refresh)trafficPlanFor(car);
   const maneuver=car.routeManeuver,remaining=maneuver?(maneuver.active?0:trafficAhead(path,car.s,maneuver.startS,car.travel)):Infinity;
   if(refresh||car.goal==null){
     const local=grid?grid.near(car):opponents.filter(o=>dist2(o,car)<112);
     const look=clamp(16+car.speed*.92,20,52),heading=path.at(car.s).a;
     const bend=max(abs(angle(path.at(car.s+car.travel*look*.53).a-heading)),abs(angle(path.at(car.s+car.travel*look).a-heading))*.78);
     let goal=min(car.pace,car.streetRacer?clamp(68-35*bend,15,69):clamp((path.motorway?33:24)-18*bend,6,path.motorway?33:24));
     if(path.motorway)goal=min(car.truck?23:34,goal*(car.truck?1.15:1.85-.13*(car.motorLane??1)));
     if(car.truck){
       const a=path.at(car.s),b=path.at(car.s+car.travel*20),grade=(driveHeight(b.x,b.z)-driveHeight(a.x,a.z))/20;
       const cruise=car.pace*(.90+.075*sin(elapsedSim*.18+(car.cruisePhase||0))+.045*cos(car.s*.018));
       goal=min(goal,clamp(cruise-grade*23,9,25))
     }
     if(car.recoveryUntil>elapsedSim)goal=min(goal,8+10*clamp(1.45-(car.recoveryUntil-elapsedSim)));
     if(maneuver){
       goal=min(goal,maneuver.limit+max(0,remaining-1)*.65);
       if(!maneuver.active&&remaining<13&&maneuver.junction&&(car.yieldTime||0)<4.2){
         const j=maneuver.junction;
         const occupied=[player,...local].some(other=>other!==car&&abs(other.y-car.y)<2.5&&dist2(other,j)<10.5&&(other.speed>1.1||other.routeManeuver?.active)&&dist2(other,car)<26);
         if(occupied){goal=min(goal,max(0,(remaining-2)*.8));car.yieldTime=(car.yieldTime||0)+.1}else car.yieldTime=0
       }else if(maneuver.active)car.yieldTime=0
     }
     const upcoming=turn||path.roundTurns?.find(t=>t.dir===car.travel&&(t.startS-car.s)*car.travel>=0&&(t.startS-car.s)*car.travel<22);
     if(upcoming){
       goal=min(goal,car.truck?7.0:9.0);
       if(turn&&!maneuver?.active){
         const pos=sampleRoundTurn(turn,car.s),left=turn.entryLength-pos.d;
         if(left>0&&left<12){
           const incoming=turn.q,entry=turn.entryA;
           // Circulating traffic has priority. Wait for an opening at the merge.
           for(const other of [player,...opponents]){
             if(other===car||other.finished)continue;
             const r=dist2(other,incoming);if(r<incoming.inner+1||r>incoming.outer-.6)continue;
             const a=atan2(other.z-incoming.z,other.x-incoming.x),arc=wrap(entry-a,TAU)*incoming.radius;
             if((arc<10.5||arc>TAU*incoming.radius-3)&&other.speed>1){
               goal=min(goal,max(0,(left-2.3)*.70));break
             }
           }
         }
       }
     }
     if(!path.closed&&!maneuver)goal=min(goal,max(3,(car.travel>0?path.length-car.s:car.s)*.74));
     {
       const safePass=!upcoming&&!maneuver&&bend<(car.streetRacer?.36:.22)&&(!path.closed?min(car.s,path.length-car.s)>35:true);
       goal=trafficSafety(car,goal,local,safePass);
     }
     if(car.streetRacer){
     car.slowRaceTime=car.speed<7&&goal<9?(car.slowRaceTime||0)+.10:0;
     if(car.slowRaceTime>2.7){car.passUntil=0;car.avoidTarget=0;car.raceLane=0;car.slowRaceTime=0}
   }
   car.goal=goal;
   }
   const goal=car.goal??car.pace;
   car.braking=goal<car.speed-.8;
   const accelTarget=clamp((goal-car.speed)*(car.truck?1.03:2.1),-(car.truck?5.9:car.streetRacer?12:9.4),car.truck?1.75:car.streetRacer?8.2*roadPerformance.acceleration:3.5);
   car.trafficAccel=expTo(car.trafficAccel||0,accelTarget,car.truck?2.1:5.9,dt);
   car.speed=max(0,car.speed+car.trafficAccel*dt);
   car.avoidOffset=expTo(car.avoidOffset||0,(turn||maneuver?0:car.avoidTarget)||0,1.25,dt);
   const follow=car.followTarget;
   if(follow&&abs(follow.y-car.y)<2){
     const q=localAt(car,follow.x,follow.z),gap=car.truck||car.followVehicle?.truck?11.0:5.5;
     if(q.f>0&&q.f<gap+2.4&&abs(q.s)<2.15){
       const cap=max(0,(q.f-gap)/max(dt,.001));
       car.speed=min(car.speed,cap);car.braking=true
     }
   }
   if(car.streetRacer){car.streetDistance+=car.speed*dt;const nearRing=car.route.roundTurns?.some(t=>t.dir===car.travel&&trafficAhead(car.route,car.s,t.startS,car.travel)<28&&trafficAhead(car.route,car.s,t.startS,car.travel)>=0);const shift=turn||maneuver||nearRing?0:car.raceLane||0;car.raceOffset=expTo(car.raceOffset||0,shift,1.65,dt)}
   else if(path.motorway&&!maneuver?.active)car.raceOffset=expTo(car.raceOffset||0,motorwayLaneOffset(car.motorLane??1),.55,dt);
   else if(car.raceOffset&&!maneuver?.active)car.raceOffset=expTo(car.raceOffset,0,1.8,dt);
   advanceTrafficPath(car,car.speed*dt);
   const pt=trafficPose(car),dx=pt.x-car.x,dz=pt.z-car.z,dis=hypot(dx,dz),prevA=car.a;
   // Follow a continuous target with a limited physical correction. Damage
   // displacement and lateral evasions return gradually, not in one frame.
   const move=min(dis,(car.speed+(follow&&car.speed<.7?0:min(car.truck?1.35:3.2,dis*3.0)))*dt);
   const mx=dis>.0001?dx/dis*move:0,mz=dis>.0001?dz/dis*move:0;
   const desired=dis>.025&&car.speed>.35?angle(pt.a+clamp(angle(atan2(dx,-dz)-pt.a),-.51,.51)):pt.a;
   const yawError=angle(desired-prevA),yawRate=clamp(yawError*(car.truck?3.2:5.5),-(car.truck?.90:1.8),car.truck?.90:1.8);
   car.a=angle(prevA+yawRate*dt*clamp(car.speed/1.3,0,1));
   car.x+=mx;car.z+=mz;car.y=trafficGround(car,car.x,car.z);
   if(!car.truck&&dist2(car,player)<55)updateWheelSuspension(car,dt,car.ground??0);
   const steer=clamp(yawRate*(car.truck?1.05:.89),-1,1);
   car.steer=expTo(car.steer||0,steer,car.truck?3.1:6,dt);
   car.roll=expTo(car.roll||0,clamp(-yawRate*car.speed*(car.truck?.012:.013),-.16,.16),4.3,dt);
   car.pitch=expTo(car.pitch||0,clamp(-(car.trafficAccel||0)*.012,-.055,.075),3.8,dt);
   car.vx=mx/max(dt,.001);car.vz=mz/max(dt,.001);
   car.spin=wrap(car.spin+car.speed*dt/.355,TAU);if(refresh&&dist<85){car.ground=surface(car.x,car.z);vehicleCondition(car,dt*12)}updateTrailer(car,dt)
 }
}
const PATROL_CAP=8,PATROL_NEAR=3;
function addPatrol(path,s,travel,strict=true,recycle=null){
 if(!path.closed&&(s<12||s>path.length-12))return false;
 const pt=trafficPoint(path,s,travel);
 if(tunnelAt(pt.x,pt.z)>.1||roundaboutAt(pt.x,pt.z,10)||!policeSpawnHidden(pt,player,undefined,strict))return false;
 if(opponents.some(o=>o.patrol&&!o.wreck&&dist2(o,pt)<62))return false;
 const rural=!path.highway&&districtAt(pt.x,pt.z).speed>=30;
 const o=makeCop(pt,path.highway?2:rural&&(path.id+floor(s/100))%3!==0?4:0),speed=13.5;
 Object.assign(o,{patrol:true,route:path,s:pt.s,travel,pace:19,goal:19,speed,u:speed,vx:sin(pt.a)*speed,vz:-cos(pt.a)*speed,knows:false});
 if(recycle)opponents[opponents.indexOf(recycle)]=o;else opponents.push(o);
 return true
}
function patrolSpawn(){
 const sites=[[pass,150,1],[boulevard,390,-1],[pass,1830,1],[dock,402,1]];
 // Retain the established routes and spread the extra cars across the map.
 for(const r of trafficRoads())if(r!==pass&&r!==boulevard&&r!==dock&&r.length>195)sites.push([r,r.length*.42,r.id%2?1:-1]);
 let count=opponents.filter(o=>o.patrol&&policeReady(o)).length;
 for(const [path,s,travel] of sites){
   if(count>=PATROL_CAP)break;
   if(addPatrol(path,s,travel,false))count++
 }
 maintainPatrols(true)
}
function maintainPatrols(force=false){
 if(!race||race.index!==0||!force&&simulationTick%240!==0)return;
 const patrols=opponents.filter(o=>o.patrol&&policeReady(o)),near=patrols.filter(o=>dist2(o,player)<310);
 if(near.length>=PATROL_NEAR||race.wanted&&opponents.filter(policeReady).length>=heatCopCap(race.wanted)+4)return;
 const distant=patrols.filter(o=>dist2(o,player)>405&&!wreckInView(o)).sort((a,b)=>dist2(b,player)-dist2(a,player))[0];
 if(patrols.length>=PATROL_CAP&&!distant)return;
 const nearby=nearest(player.x,player.z,-1,true),paths=trafficRoads(),ranked=paths.map(r=>({r,at:r===nearby.r?{...nearby.r.at(nearby.s),s:nearby.s}:nearestRoadPoint(r,player)}))
   .filter(q=>dist2(q.at,player)<250).sort((a,b)=>dist2(a.at,player)-dist2(b.at,player));
 for(const {r,at} of ranked.slice(0,6)){
   for(const off of [135,-135,190,-190,245,-245,290,-290]){
     const s=at.s+off,p=r.closed?r.at(s):s>12&&s<r.length-12?r.at(s):null;
     if(!p||dist2(p,player)<95||dist2(p,player)>315)continue;
     if(addPatrol(r,s,off>0?-1:1,true,patrols.length>=PATROL_CAP?distant:null))return
   }
 }
}
function lineOfSight(a,b){
 if(sightBlocked(a,b))return false;
 let d=dist2(a,b),n=max(1,Math.ceil(d/8));
 for(let i=1;i<n;i++){
   let t=i/n,x=mix(a.x,b.x,t),z=mix(a.z,b.z,t);
   if(height(x,z)>mix(a.y+1.7,b.y+1.3,t))return false
 }
 return true
}
function canSpot(o,v){
 if(o.wreck||o.finished||v.garageHidden)return false;
 const d=dist2(o,v);
 if(d>116)return false;
 const booth=nearPaint(v);
 if(booth&&d>9){
   const q=localAt(booth,o.x,o.z);
   // The booth's side panels screen a parked car; its entrances stay visible.
   if(abs(q.s)>abs(q.f)*.73+2)return false
 }
 // A highway unit running ahead of the chase watches its mirrors.
 return (d<24||o.runUp||abs(angle(atan2(v.x-o.x,o.z-v.z)-o.a))<1.12)&&lineOfSight(o,v)
}
// Head-on units of levels 5 and 6. They keep correcting towards the point
// where both cars meet and lock their heading only for the last moment:
// driving straight on ends in a crash, a late swerve just gets past.
function incomingRules(level){return level>=6?{limit:3,every:4.5,commit:.60,cap:58}:level>=5?{limit:2,every:7,commit:.74,cap:50}:null}
function startIncoming(o,route,dir){o.incomingAttack={route,dir,started:elapsedSim,commit:null,closest:Infinity,lat:null};return o}
function spawnIncomingSUV(r,v,active){
 const known=r.lastSeen,rd=known&&mainRoad(known);
 if(!rd?.r||rd.r.ground||rd.r.airport||rd.r.circuit||rd.r.slip||rd.d>rd.r.width+12)return false;
 const route=rd.r,travel=cos(angle((known.a||0)-route.at(rd.s).a))>=0?1:-1;
 const kinds=r.wanted>=6?[active.some(o=>o.copClass===3)?7:3]:[1,3];if(route.highway)kinds.push(HIGHWAY_POLICE);
 for(const off of [185,235,285,335,395,465,520,570]){
   const s=rd.s+travel*off;
   if(!route.closed&&(s<20||s>route.length-20))continue;
   const point=trafficPoint(route,s,-travel),forward=localAt(known,point.x,point.z).f,d=dist2(point,v);
   if(forward<110||d<145||d>(route.motorway?590:500)||tunnelAt(point.x,point.z)>.15||roundaboutAt(point.x,point.z,16))continue;
   if(!policeSpawnHidden(point,v,undefined,!(route.motorway&&d>490))||active.some(o=>dist2(o,point)<28))continue;
   const o=startIncoming(makeCop(point,kinds[floor(simulationTick/7)%kinds.length]),route,-travel);
   o.speed=o.u=20;o.vx=sin(o.a)*20;o.vz=-cos(o.a)*20;
   opponents.push(o);r.incomingAt=elapsedSim;note(o.heavyPolice?policeClasses[o.copClass].name+' voraus':'Frontalangriff voraus','Gegenverkehr · ausweichen!',2.0);return true
 }
 return false
}
// A car is already braking in front of the player, or about to.
function frontBusy(r){
 const b=r.containment?.b;if(elapsedSim<(r.clearFront||0))return false;
 if(opponents.some(o=>o.runUp&&policeReady(o)&&dist2(o,player)<320))return true;
 return !!b&&['front','front2'].some(k=>{const c=r.containment.slots[k]?.car;return c&&policeReady(c)&&localAt(b,c.x,c.z).f>-6})
}
// Pursuers that already come towards the player use the chance as well.
function assignHeadOn(r,v,cops){
 const rule=incomingRules(r.wanted);if(!rule||simulationTick%12||v.speed<13||frontBusy(r))return;
 let count=cops.filter(o=>o.incomingAttack).length;if(count>=rule.limit)return;
 const rd=mainRoad(v);if(!rd.r||rd.d>rd.r.width+4)return;
 for(const o of cops){
   if(count>=rule.limit)return;
   if(o.incomingAttack||o.roadblock||o.runUp||o.memory>0||!o.knows||o.speed<9||elapsedSim-(o.headOnAt??-99)<9)continue;
   const q=localAt(v,o.x,o.z),d=hypot(q.f,q.s);
   if(d<45||d>190||q.f<d*.86||cos(angle(o.a-v.a))>-.76||abs(o.y-v.y)>4)continue;
   const near=mainRoad(o);if(near.r!==rd.r)continue;
   startIncoming(o,rd.r,cos(angle(o.a-rd.r.at(near.s).a))>=0?1:-1);o.headOnAt=elapsedSim;count++
 }
}
function updateIncomingSUV(o,v,r,dt){
 const a=o.incomingAttack,rule=incomingRules(r.wanted),d=dist2(o,v);
 if(!a||!rule||elapsedSim-a.started>24||o.wreck){o.incomingAttack=null;return false}
 const q=localAt(o,v.x,v.z);a.closest=min(a.closest,d);
 if(!a.commit&&d<150&&simulationTick%10===0&&frontBusy(r)){o.incomingAttack=null;return false}
 if(a.closest<17&&(q.f<-3||d>a.closest+12)||a.commit&&elapsedSim-a.commit.at>1.5){o.incomingAttack=null;return false}
 const dx=v.x-o.x,dz=v.z-o.z,closing=max(6,-(dx*(v.vx-o.vx)+dz*(v.vz-o.vz))/max(.1,d)),time=d/closing;
 const engaged=!a.commit&&o.knows&&abs(v.y-o.y)<4&&q.f>0&&(time<1.9||d<62);
 if(engaged){
   // Meeting point of both paths, refreshed every step.
   const lead=min(time,1.9);let {x,z}=predictPlayer(v,lead);
   if(simulationTick%4===0||!a.road){const n=nearest(v.x,v.z);a.road=n.r===a.route&&n.d<n.r.width+3?n:0}
   if(a.road&&time>.8){
     // Farther out the player follows the bend, not the current tangent.
     const c=a.route.at(a.road.s),along=v.vx*sin(c.a)-v.vz*cos(c.a),lat=(v.x-c.x)*cos(c.a)+(v.z-c.z)*sin(c.a);
     const p=a.route.at(a.road.s+along*lead,lat),f=smooth(.8,1.3,time);x=mix(x,p.x,f);z=mix(z,p.z,f)
   }
   a.target={x,z};
   if(time<rule.commit)a.commit={heading:atan2(a.target.x-o.x,o.z-a.target.z),at:elapsedSim}
 }else if(!a.commit&&(simulationTick%8===0||!a.target)){
   // Follow the road and move over into the player's lane on the way.
   const n=nearestRoadPoint(a.route,o);a.at=n.s;const m=nearestRoadPoint(a.route,v),look=clamp(o.speed*.76+11,14,46);
   const lane=trafficPoint(a.route,n.s+a.dir*look,a.dir),edge=a.route.width-1.5,own=(v.x-m.x)*cos(m.a)+(v.z-m.z)*sin(m.a);
   const f=a.route.at(n.s+a.dir*look),keep=(lane.x-f.x)*cos(f.a)+(lane.z-f.z)*sin(f.a),lat=mix(keep,clamp(own,-edge,edge),smooth(290,130,d));
   a.target={x:f.x+cos(f.a)*lat,z:f.z+sin(f.a)*lat}
 }
 const bearing=a.commit?a.commit.heading:atan2(a.target.x-o.x,o.z-a.target.z),turn=angle(bearing-o.a);
 const ahead=a.route.at((a.at??a.route.points[0].s)+a.dir*(o.speed*1.1+8)).a+(a.dir<0?PI:0),bend=a.commit||engaged?0:abs(angle(ahead-o.a));
 const top=min(o.highwayPolice&&onHighway(o)?70:rule.cap,bend>.22?max(17,9/bend+12):99),cap=abs(turn)>.72?16:abs(turn)>.34?28:top;
 drive(o,{gas:o.speed<cap,brake:o.speed>cap+1.8,steer:clamp(turn*(engaged?5.2:2.5),-1,1),hand:false},dt,weights()[3]);return true
}
// Beside a slip road the nearest centre line can be the ramp although the
// car is still on the main carriageway.
function mainRoad(p,skip=-1){
 const n=nearest(p.x,p.z,skip,true);if(!n.r?.slip)return n;
 const q=projectRoute(n.r.parent,p.x,p.z);return q.d<n.r.parent.width?{r:n.r.parent,s:q.s,d:q.d}:n
}
// Highway patrol joins at normal traffic speed and accelerates from there.
function onHighway(o){
 if(simulationTick%24===0||o.highwayNow==null){const n=nearest(o.x,o.z);o.highwayNow=!!n.r?.highway&&n.d<n.r.width*1.15}
 return o.highwayNow
}
// A unit ahead of the chase builds up speed on its own carriageway, so that it
// is already moving fast when the player arrives.
function updateRunUp(o,v,dt){
 const a=o.runUp;if(simulationTick%6===0||!a.aim){
   const n=nearest(o.x,o.z),s=n.r===a.route?n.s:nearestRoadPoint(a.route,o).s,c=a.route.at(s),f={x:sin(c.a)*a.dir,z:-cos(c.a)*a.dir};
   a.gap=(o.x-v.x)*f.x+(o.z-v.z)*f.z;a.pace=v.vx*f.x+v.vz*f.z;a.aim=trafficPoint(a.route,s+a.dir*clamp(o.speed*.72+14,17,74),a.dir)
 }
 if(a.gap<30||a.gap>700||a.pace<(o.highwayPolice?14:8)||elapsedSim-a.at>30||o.stuck>1){o.runUp=null;return false}
 const block=ownBlockAhead(o),aim=block?.near?block:a.aim,turn=angle(atan2(aim.x-o.x,o.z-aim.z)-o.a),goal=policeSpacing(o,clamp(a.pace-max(o.highwayPolice?4:2.5,(a.gap-20)*.10),o.highwayPolice?24:9,min(policeTop(o),block?block.limit:999))).desired;
 o.stuck=o.speed<2?(o.stuck||0)+dt:0;
 drive(o,{gas:o.speed<goal,brake:o.speed>goal+3,steer:clamp(turn*2.4,-1,1),hand:false},dt,weights()[3]);return true
}
const highwayUnitCap=level=>[0,0,0,0,2,3,4][clamp(level,0,6)];
function spawnHighwayUnit(r,v,active){
 const known=r.lastSeen,rd=known&&mainRoad(known);
 if(r.wanted<policeClassLevel[HIGHWAY_POLICE]||!rd?.r?.highway||rd.r.slip||rd.r.ground||rd.d>rd.r.width+6)return false;
 if(active.filter(o=>o.highwayPolice&&!o.roadblock).length>=highwayUnitCap(r.wanted))return false;
 const route=rd.r,at=route.at(rd.s),along=(known.vx||0)*sin(at.a)-(known.vz||0)*cos(at.a),travel=abs(along)>3?sign(along):cos(angle((known.a||0)-at.a))>=0?1:-1;
 for(const off of v.speed>24?[210,280,360,440,510,570,-110,-150]:[-110,-150,-200,210,280,360]){
   const q=rd.s+travel*off;if(!route.closed&&(q<14||q>route.length-14))continue;
   const p=trafficPoint(route,q,travel),d=dist2(p,v);
   if(d<90||d>610||tunnelAt(p.x,p.z)>.1||roundaboutAt(p.x,p.z,12)||active.some(o=>dist2(o,p)<18))continue;
   if(!policeSpawnHidden(p,v,undefined,d<490))continue;
   const o=makeCop(p,HIGHWAY_POLICE),u=off<0?clamp(v.speed*1.12+4,22,66):22;o.speed=o.u=u;o.vx=sin(o.a)*u;o.vz=-cos(o.a)*u;
   if(off>0)o.runUp={route,dir:travel,at:elapsedSim};
   opponents.push(o);if(!r.highwayCalled){r.highwayCalled=true;note('Autobahnpolizei','Bis zu 300 km/h schnell',2)}
   return o
 }
 return false
}
// Units that cannot keep up leave the chase as soon as nobody sees them, so
// that fresh cars can take their place. Heavy vehicles do so much earlier.
function releaseStragglers(r,v){
 opponents=opponents.filter(o=>{
   if(!policeReady(o)||o.patrol||o.roadblock||o.incomingAttack||o.runUp)return true;
   const d=dist2(o,v),lost=v.speed>9&&d>(o.heavyPolice?150:250)||d>(o.heavyPolice?300:420);
   if(!lost){o.lagSince=null;return true}
   o.lagSince??=elapsedSim;
   return elapsedSim-o.lagSince<(o.heavyPolice?4:7)||wreckInView(o,v)
 })
}
const frontBusyWith=test=>opponents.filter(o=>policeReady(o)&&test(o)).length>=2;
function sendHeavyAhead(rd,known,v,active,add){
 const at=rd.r.at(rd.s),flow=sin(known.a)*sin(at.a)+cos(known.a)*cos(at.a)>=0?1:-1,free=p=>dist2(p,v)>=95&&dist2(p,v)<=430&&tunnelAt(p.x,p.z)<=.1&&policeSpawnHidden(p,v,undefined,true)&&!active.some(o=>dist2(o,p)<24);
 const roll=(o,u)=>{o.speed=o.u=u;o.vx=sin(o.a)*u;o.vz=-cos(o.a)*u};
 for(const off of [150,190,235,280,330,390]){
   const s=rd.s+flow*off;if(!rd.r.closed&&(s<12||s>rd.r.length-12))break;
   const p=trafficPoint(rd.r,s,flow);if(!free(p)||localAt(v,p.x,p.z).f<60)continue;
   const o=add(p,false);roll(o,clamp(v.speed*.5,8,20));o.runUp={route:rd.r,dir:flow,at:elapsedSim};return true
 }
 for(const route of roads){
   if(route===rd.r||route.ground||route.airport||route.circuit||route.slip)continue;
   const q=nearestRoadPoint(route,{x:v.x+sin(v.a)*170,z:v.z-cos(v.a)*170});if(q.d>150)continue;
   for(const off of [0,-60,60,-110,110]){
     const s=q.s+off;if(!route.closed&&(s<12||s>route.length-12))continue;
     const c=route.at(s),toward=(v.x-c.x)*sin(c.a)-(v.z-c.z)*cos(c.a)>=0?1:-1,p=trafficPoint(route,s,toward);
     if(!free(p)||localAt(v,p.x,p.z).f<50)continue;
     roll(add(p,false),10);return true
   }
 }
 return false
}
function reinforcements(){
 const r=race,v=player;
 releaseStragglers(r,v);
 const active=opponents.filter(o=>policeReady(o)&&!o.patrol);
 const known=r.lastSeen;
 if(!known)return;
 // Only units that still take part count towards the limit.
 const pursuing=active.filter(o=>!o.roadblock&&(o.runUp||o.incomingAttack||dist2(o,v)<260)),heavies=pursuing.filter(o=>o.heavyPolice).length,quick=pursuing.length-heavies;
 const out=active.filter(o=>!o.roadblock);if(out.length>=policeHardCap(r.wanted))return;
 const needHeavy=r.wanted>=5&&pursuing.filter(o=>o.heavyPolice&&!o.offroadPolice).length<(r.wanted>=6?4:2);
 const needArmor=r.wanted>=5&&out.filter(o=>o.copClass===5).length<(r.wanted>=6?2:1);
 const needCarrier=r.wanted>=6&&!out.some(o=>o.carrier);
 const needOffroad=r.wanted>=3&&(known.ground!==0||districtAt(known.x,known.z).speed>=30)&&pursuing.filter(o=>o.offroadPolice).length<(r.wanted>=5?3:2);
 const highway=!!mainRoad(known).r?.highway;
 // Levels 1 and 2: local patrol or pickup. Cruisers come on motorways and
 // expressways at once, elsewhere from level 2, and stay in the mix at 3.
 const lightKind=p=>r.wanted>=(highway?1:2)&&pursuing.filter(o=>o.copClass===2).length*(highway?1:2)<=pursuing.length?2:districtAt(p.x,p.z).speed>=30?4:0;
 // At most every other pursuer is a heavy one, and at speed they are only
 // sent out in front of the player: from behind they would never arrive.
 const fastKind=()=>pursuing.length%4===3?2:1;
 const kindFor=(p,behind=false)=>r.wanted>=4&&known.ground===0&&(behind&&v.speed>14||heavies>=2&&heavies>=quick)?fastKind():needOffroad?6:needCarrier?POLICE_CARRIER:needArmor?5:needHeavy?3:r.wanted>=6?(pursuing.length%3===0?7:1):r.wanted>=5?(pursuing.length%3===0?3:1):r.wanted>=3?(r.wanted===3&&pursuing.length%3===2?2:1):lightKind(p);
 const add=(p,behind)=>{const o=makeCop(p,kindFor(p,behind));opponents.push(o);if(o.carrier)note('Radpanzer im Einsatz','langsam, aber sehr schwer',2);if(o.offroadPolice&&r.wanted>=3&&typeof policeRadioEvent==='function')policeRadioEvent('offroadUnit',{unit:o});return o};
 if(pursuing.length>=heatCopCap(r.wanted))return;
 const ram=incomingRules(r.wanted);
 // Overdue head-on attack: the cars in front are told to clear the road.
 if(ram&&v.speed>16&&elapsedSim-(r.incomingAt??r.t)>ram.every*3.2&&frontBusy(r)){r.clearFront=elapsedSim+11;for(const o of active)o.runUp=null}
 if(ram&&active.filter(o=>o.incomingAttack).length<ram.limit&&elapsedSim-(r.incomingAt??-99)>ram.every&&!frontBusy(r)&&spawnIncomingSUV(r,v,active))return;
 if(spawnHighwayUnit(r,v,active))return;
 const rd=nearest(known.x,known.z,-1,true);
 if(!rd.r)return;
 // The big vehicles of levels 5 and 6 wait further along the way: on the same
 // road driving ahead, or in a side road the player is about to pass.
 const wantHeavy=v.speed>14&&known.ground===0&&heavies<(r.wanted>=6?4:r.wanted>=5?2:0)&&!frontBusyWith(o=>o.heavyPolice&&o.runUp);
 if(wantHeavy&&sendHeavyAhead(rd,known,v,active,add))return;
 for(let j=0;j<14;j++){
   const travel=j%2?-1:1,s=rd.s+travel*(108+floor(j/2)*39);if(!rd.r.closed&&(s<8||s>rd.r.length-8))continue;const p=rd.r.at(s,-travel*min(2.6,rd.r.width*.44));
   if(dist2(p,known)<76||dist2(p,known)>365||!policeSpawnHidden(p,v,undefined,true))continue;
   if(active.some(o=>dist2(o,p)<20))continue;
   // Units ahead do not turn round into the player: they drive on in the
   // same direction, let the player come up and are then already in front.
   const at=rd.r.at(rd.s),along=sin(known.a)*sin(at.a)+cos(known.a)*cos(at.a),flow=along>=0?1:-1,same=r.wanted>=2&&travel===flow&&v.speed>10&&!active.some(o=>o.incomingAttack)&&active.filter(o=>o.runUp).length<2;
   // Never set one down as unannounced oncoming traffic for the cars in front.
   if(!same&&r.wanted>=2&&travel===flow&&v.speed>10)continue;
   if(same){const lane=trafficPoint(rd.r,s,flow);if(policeSpawnHidden(lane,v,undefined,true)&&!active.some(o=>dist2(o,lane)<20))Object.assign(p,lane)}
   else p.a=angle(p.a+(travel<0?PI:0));
   const o=add(p,!same);const go=u=>{o.speed=o.u=u;o.vx=sin(o.a)*u;o.vz=-cos(o.a)*u};
   // Cars from behind arrive at pursuit speed, not from a standstill.
   if(!same&&travel!==flow&&v.speed>10)go(min(v.speed*1.12+4,policeTop(o)*.96,62));
   if(same){const u=clamp(v.speed*.55,8,24);go(u);o.runUp={route:rd.r,dir:flow,at:elapsedSim}}
   return
 }
 for(const route of roads){
   if(route.ground||route.airport||route.circuit||route===rd.r&&v.speed>10)continue;
   const at=nearestRoadPoint(route,known);
   for(const off of [-185,185,-285,285]){
     const s=at.s+off;if(!route.closed&&(s<8||s>route.length-8))continue;
     const p=route.at(s,off>0?2.6:-2.6);
     if(dist2(p,known)<90||dist2(p,known)>365||!policeSpawnHidden(p,v,undefined,true)||tunnelAt(p.x,p.z)>.1)continue;
     if(off>0)p.a=angle(p.a+PI);
     const o=add(p,true),u=v.speed>10?18:0;o.speed=o.u=u;o.vx=sin(o.a)*u;o.vz=-cos(o.a)*u;return
   }
 }
}
function clearWanted(sprayed=false,busted=false){
 const r=race,level=r.wanted,summary=finishPursuit();
 if(level&&typeof policeRadioEvent==='function')policeRadioEvent('end',{sprayed,busted});
 releaseContainment(r,opponents.filter(o=>o.police));r.containmentCalled=0;helicopter=null;r.blockClock=0;r.roadblocks=[];r.wanted=0;r.suspicion=0;r.escapeClock=0;r.held=0;r.seen=false;r.amnesty=15;r.paintProgress=0;r.heat=0;r.heatShare={};r.levelTime=0;r.fleeTime=0;r.lastSeen=null;r.searchAge=0;r.incomingAt=-99;r.clearFront=0;
 opponents=opponents.filter(o=>!o.police||o.patrol||o.wreck);
 if(r.index===0){
   const pay=level*180;if(level>0&&!busted){const kit=level>=3&&addRepairKit();profile.credits+=pay;note(sprayed?'Neue Identität':'Polizei abgehängt','+'+money(pay)+' CR'+(kit?' · Notfall-Kit +1':'')+(summary?'\n'+summary:''),summary?5:2.2);saveGame()}
   maintainPatrols(true)
 }
}
function nearPaint(v=player){return paintShops.find(s=>dist2(s,v)<7.3)}
// ---------- Drive-in garages. A door opens for the player unless the police can
// see the car. Inside, both doors close, the work runs, the exit opens.
const garageWork={repair:v=>.8+.9*clamp(v.damage||0),paint:()=>1.6};
function garagePolice(s,r=race){
 const len=garageSpec[garageType(s)].len;
 return opponents.some(o=>policeReady(o)&&!o.finished&&dist2(o,s)<18&&(q=>abs(q.s)<4.6&&abs(q.f)<len+1)(localAt(s,o.x,o.z)))
}
function moveGarageDoor(s,d,dt){
 const blocked=v=>{const q=localAt(s,v.x,v.z);return abs(q.s)<5.4&&abs(q.f-d.f)<2.75};
 // A door never comes down on a car.
 const want=d.want||blocked(player)||opponents.some(o=>!o.finished&&dist2(o,s)<18&&blocked(o))?1:0;
 d.open=want>d.open?min(1,d.open+dt/.42):max(0,d.open-dt/.42);
 d.solid.breakable=d.open>.55?garageDoorOpen:null
}
const garageDoorOpen={broken:true};
// Rolls the car to a stop in front of the closed exit.
function garageBrake(s,v,q,dt,hold){
 const dx=sin(s.a),dz=-cos(s.a),len=garageSpec[garageType(s)].len;let along=v.vx*dx+v.vz*dz,side=v.vx*cos(s.a)+v.vz*sin(s.a);
 const dir=sign(along)||1,room=max(0,len-2.95-dir*q.f),limit=sqrt(60*room);
 if(hold)along=expTo(along,0,7,dt);else if(abs(along)>limit)along=dir*limit;
 if(hold)side=expTo(side,0,7,dt);
 v.vx=along*dx+side*cos(s.a);v.vz=along*dz+side*sin(s.a);v.speed=hypot(v.vx,v.vz);v.u=v.vx*sin(v.a)-v.vz*cos(v.a)
}
function finishGarage(s,type,chase){
 const r=race,v=player;
 if(type==='paint'&&chase){
   const tune=profile.cars[v.id],old=tune.paint;tune.paint=(old+1+floor(r.t)%3)%paints.length;tune.customPaint="";v.tune=tune;
   serviceVehicle(v,'repair');r.paintProgress=0;saveGame();
   if(r.index===4){endEvent(true,'Umlackiert · entkommen');return}
   clearWanted(true);return
 }
 const damaged=v.damage>.025||v.frontDamage>.025;serviceVehicle(v,'repair');
 let extra=s.name;
 if(type==='repair'&&r.index===0){const key='kit:'+s.name;if(!profile.discovered[key]){profile.discovered[key]=true;if(addRepairKit())extra+=' · Notfall-Kit +1';saveGame()}}
 note(damaged?'Fahrzeug repariert':'Werkstatt',extra,2)
}
function garageTick(dt){
 const r=race,v=player;v.garageHidden=false;r.paintProgress=0;
 const chase=r.wanted>0||r.index===4,service=r.index===0||r.index===4;
 for(const s of garages()){
   if(!s.doors)continue;
   const d=dist2(s,v);
   if(d>90){if(s.phase!=='idle'||s.doors.some(q=>q.open)){s.phase='idle';s.leaving=false;for(const q of s.doors){q.open=q.want=0;q.solid.breakable=null}}continue}
   const type=garageType(s),g=garageSpec[type],q=localAt(s,v.x,v.z),inside=garageInside(s,v,1.2),need=service&&(chase||v.damage>.025||v.frontDamage>.025);
   if(!inside&&s.phase!=='idle'){s.phase='idle';s.leaving=true}
   if(s.leaving&&d>g.len+13)s.leaving=false;
   if(s.phase==='idle'){
     const sheltered=garageInside(s,v,3.2),seen=chase&&!sheltered&&d<70&&(r.seen||opponents.some(o=>policeReady(o)&&!o.patrol&&canSpot(o,v)));
     s.unseen=seen?0:s.unseen+dt;
     const near=abs(q.s)<16&&abs(q.f)<g.len+20+v.speed*1.1,ok=!chase||s.unseen>.35;
     for(const x of s.doors){
       const front=q.f*x.end>g.len*.35;
       x.want=near&&ok&&!s.leaving&&(!need||front&&!inside)?1:s.leaving&&front?1:0
     }
     if(near&&!ok&&!inside&&need&&abs(q.f)<g.len+22&&elapsedSim-(s.warned??-99)>7){s.warned=elapsedSim;note('Tor bleibt zu','Polizei sieht dich · erst abhängen',1.8)}
     if(inside&&need&&!s.leaving){
       garageBrake(s,v,inside,dt,false);
       if(garageInside(s,v,2.9)&&(inside.f*(v.vx*sin(s.a)-v.vz*cos(s.a))>-1||v.speed<1.5)){s.phase='closing';s.clock=0}
     }
   }
   if(s.phase==='closing'||s.phase==='work'){
     if(garagePolice(s)){s.phase='leave';s.clock=0}
     else{
       for(const x of s.doors)x.want=0;
       garageBrake(s,v,q,dt,v.speed<4||s.phase==='work');
       if(s.phase==='closing'&&s.doors.every(x=>x.open<=0)){s.phase='work';s.clock=0;if(typeof playSfx==='function')playSfx('garage-workshop-cue',.5)}
       if(s.phase==='work'){
         const time=garageWork[type](v);s.clock+=dt;v.garageHidden=true;
         if(type==='paint'&&chase)r.paintProgress=2.2*clamp(s.clock/time);
         if(s.clock>=time){s.phase='leave';s.clock=0;finishGarage(s,type,chase);if(stage==='result')return}
       }
     }
   }else if(s.phase==='leave'){
     // The door ahead of the car first; the other one follows for reversing.
     s.clock+=dt;const ahead=cos(angle(v.a-s.a))>=0?1:-1;
     for(const x of s.doors)x.want=x.end===ahead||s.clock>4?1:0
   }
   for(const x of s.doors)moveGarageDoor(s,x,dt);
   if(s.doors.every(x=>x.open<.12)&&garageInside(s,v,1.2))v.garageHidden=true
 }
}
// Emergency kits: carried in the car, usable during a chase.
function addRepairKit(){const had=profile.repairKits||0;profile.repairKits=min(REPAIR_KIT_MAX,had+1);return profile.repairKits>had}
function useRepairKit(){
 const v=player;if(stage!=='drive'||!race||race.index!==0&&race.index!==4)return false;
 if(!(profile.repairKits>0)){tip('Kein Notfall-Kit dabei. Fahre in eine Werkstatt.');return false}
 if(engineCondition(v)>.6){tip('Der Motor läuft noch gut genug.');return false}
 profile.repairKits--;v.damage=min(v.damage||0,.30);v.frontDamage=min(v.frontDamage||0,.30);v.steerDamage=(v.steerDamage||0)*.4;
 if(typeof playSfx==='function')playSfx('garage-workshop-cue',.6);
 note('Notfall-Kit benutzt','Motor '+round(engineCondition(v)*100)+' % · noch '+profile.repairKits,2);saveGame();return true
}
function engineTick(){
 const v=player,limp=engineLimp(v);
 if(limp&&!v.limpNoted)note('Motor kaputt',profile.repairKits>0?'Notfall-Kit benutzen oder in die Werkstatt':'Notlauf · fahre in eine Werkstatt',3);
 v.limpNoted=limp
}
function wantedTick(dt){
 const r=race,v=player;
 r.amnesty=max(0,r.amnesty-dt);
 maintainPatrols();
 r.patrolClock+=dt;
 if(r.patrolClock>.22){
   let time=r.patrolClock;r.patrolClock=0;
   if(!r.wanted&&!r.amnesty){
     const rd=nearest(v.x,v.z);const limit=rd.r?.highway&&rd.d<rd.r.width?43:districtAt(v.x,v.z).speed;
     for(const o of opponents)if(o.patrol&&!o.wreck)o.knows=canSpot(o,v);
     const patrol=opponents.find(o=>o.patrol&&!o.wreck&&o.knows&&(v.speed>limit||v.drift>.38||v.hit>.38));
     r.suspicion=patrol?r.suspicion+time*(v.hit>.4?2.2:1):max(0,r.suspicion-time*.7);
     if(patrol&&r.suspicion>1.05){
       patrol.patrol=false;patrol.traffic=false;patrol.stuck=0;patrol.memory=0;r.wanted=1;markSeen(r,v);note('Fahndungsstufe 1','Polizei im Nacken',2)
     }
   }
 }
 if(!r.wanted)return;
 pursuitTick(dt);updateCops(dt);
 if(r.seen)r.escapeClock=0;else r.escapeClock+=dt;
 heatTick(dt);
 if(simulationTick%(r.wanted>=6?130:r.wanted>=4?165:300)===0&&r.searchAge<8)reinforcements();
 roadblockTick(dt);
 if(r.escapeClock>searchDuration(r.wanted)&&(r.gap>36||!r.seen&&r.gap>5.5&&concealmentAt(v.x,v.z,v.y))){clearWanted();return}
 if(r.held>(r.wanted>=6?2.9:r.wanted>=4?3.4:4)){
   let fine=min(profile.credits,250+r.wanted*150);
   profile.credits-=fine;clearWanted(false,true);const total=r.lastPursuit;note('Gestellt','-'+money(fine)+' CR'+(total?'\nKopfgeld '+money(total.bounty)+' · '+pursuitClock(total.time)+' · '+total.wrecks+' zerstört':''),total?5:2.1);saveGame();return
 }
}
function provoke(){
 if(race?.index!==0||race.wanted||race.amnesty>0)return;
 let o=opponents.filter(c=>c.patrol&&!c.wreck).sort((a,b)=>dist2(a,player)-dist2(b,player))[0];
 if(o&&dist2(o,player)<150){o.patrol=false;o.stuck=0;o.memory=0;race.wanted=1;markSeen(race,player);note('Fahndungsstufe 1','Polizei im Nacken',2)}
}
