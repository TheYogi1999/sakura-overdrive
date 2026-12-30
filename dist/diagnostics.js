'use strict';
// Local graphics log. Nothing is sent anywhere: the player copies or shares the
// text. It holds device data, graphics settings, frame times and game position.
const GFX_LOG_KEY='sakura-gfx-log',GFX_RUN_KEY='sakura-gfx-run',GFX_LOG_MAX=220;
let gfxEntries=[],gfxStored=0,gfxFrames=[],gfxCpu=[],gfxElapsed=0,gfxLongAt=-1e9,gfxLast='';
const gfxStart=Date.now();
const gfxVersion=()=>document.querySelector?.('script[src*="sim.js"]')?.src?.match(/v=(\d+)/)?.[1]||'?';
function gfxPersist(force=false){
 const now=Date.now();if(!force&&now-gfxStored<4000)return;gfxStored=now;
 try{localStorage.setItem(GFX_LOG_KEY,JSON.stringify(gfxEntries))}catch{}
}
function gfxLog(type,text='',urgent=false){
 const line=type+text;
 // Identical messages in a row are counted instead of filling the log.
 if(line===gfxLast&&gfxEntries.length&&type!=='Messung'){const e=gfxEntries.at(-1);e.n=(e.n||1)+1;e.t=Date.now()}
 else{gfxEntries.push({t:Date.now(),k:type,x:String(text).slice(0,420)});gfxLast=line}
 if(gfxEntries.length>GFX_LOG_MAX){
   // Drop old measurements first, events are worth more.
   const i=gfxEntries.findIndex(e=>e.k==='Messung');gfxEntries.splice(i>=0&&i<gfxEntries.length-40?i:0,1)
 }
 gfxPersist(urgent)
}
function gfxState(){
 const c=$('world');
 return 'Skala '+round(renderScale*100)+' % · Stufe '+effectiveBudget()+(graphicsSafety?' · SCHUTZMODUS':'')+(gpu?.fallback?' · 2D-ERSATZ':'')+(profile.webgpu?' · WebGPU '+(typeof gpuPostState==='undefined'||!gpuPostState?'inaktiv':gpuPostState.suppressed?'PAUSIERT':gpuPostState.hdr?'HDR':'SDR'):'')+' · '+(c?.width||0)+'×'+(c?.height||0)+(gpu?.sceneSize&&!gpu.fallback&&gpu.sceneSize()[1]<(c?.height||0)?' aus '+gpu.sceneSize().join('×'):'')
}
let gfxWasHidden=false;
function gfxFrame(dt,cpu,active){
 if(active&&dt>5&&!gfxWasHidden)gfxLog('Stillstand',dt.toFixed(1)+' s ohne Bild · '+stage,true);
 gfxWasHidden=false;if(!active||!(dt>0)||dt>5)return;
 const ms=dt*1000;gfxFrames.push(ms);gfxCpu.push(max(0,cpu||0));gfxElapsed+=dt;
 if(ms>180&&wall-gfxLongAt>5){gfxLongAt=wall;gfxLog('Ruckler',round(ms)+' ms · CPU '+round(cpu||0)+' ms · '+stage)}
 if(gfxElapsed<10)return;
 const s=gfxFrames.sort((a,b)=>a-b),n=s.length,sum=s.reduce((a,b)=>a+b,0),p=player||{};
 gfxLog('Messung',round(1000*n/sum)+' FPS · p95 '+s[floor(n*.95)].toFixed(0)+' ms · max '+s[n-1].toFixed(0)+' ms · CPU '+(gfxCpu.reduce((a,b)=>a+b,0)/n).toFixed(1)+' ms · Takt '+refreshHint+' · '+gfxState()+' · Gelände '+round((landscapeBytes||0)/1048576)+'/'+round(landscapeMemoryLimit()/1048576)+' MiB, Kacheln '+landscapeTileCap+', Pflanzen '+landscapeDetailCap+' · '+stage+' '+round((p.speed||0)*3.6)+' km/h @'+round(p.x||0)+','+round(p.z||0)+' · Autos '+opponents.length+' · '+round(weatherState.hour)+' h Regen '+(weatherState.rain||0).toFixed(1)+' Schnee '+(weatherState.snow||0).toFixed(1));
 gfxFrames=[];gfxCpu=[];gfxElapsed=0;
 try{localStorage.setItem(GFX_RUN_KEY,JSON.stringify({t:Date.now(),x:stage+' · '+gfxState()}))}catch{}
}
const gfxCleanExit=()=>{gfxPersist(true);try{localStorage.removeItem(GFX_RUN_KEY)}catch{}};
function gfxGpuName(){
 try{const g=gpu?.gl;if(!g?.getParameter)return gpu?.fallback?'2D-Ersatzgrafik':'noch nicht gestartet';
   const e=g.getExtension('WEBGL_debug_renderer_info');return String(g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER))+' · max. Textur '+g.getParameter(g.MAX_TEXTURE_SIZE)}catch{return 'unbekannt'}
}
function gfxHeader(){
 const n=navigator,p=profile,o=k=>p[k]===false?'aus':'an';
 return ['SAKURA OVERDRIVE · Grafik-Protokoll · v'+gfxVersion(),
  'Erstellt '+new Date().toISOString()+' · Sitzung '+round((Date.now()-gfxStart)/60000)+' min',
  'Browser: '+(n.userAgent||'?'),
  'Bildschirm: '+innerWidth+'×'+innerHeight+' · Pixeldichte '+(devicePixelRatio||1)+' · Takt '+(measuredCadence||'?')+' Hz · Touch-Gerät '+(mobilePerf?'ja':'nein')+' · Kerne '+(n.hardwareConcurrency||'?')+' · RAM '+(n.deviceMemory||'?')+' GB',
  'GPU: '+gfxGpuName(),
  'Einstellung: '+['Schnell','Ausgewogen','Hoch','Ultra'][p.quality]+' · Automatik '+AUTO_QUALITY[p.autoQuality??0]+' · Auflösung '+['dynamisch','720p','900p','1080p','1440p','2160p'][p.resolution||0]+' · 120-FPS '+o('fast120')+' · Turbo '+(p.turbo120?'an':'aus')+' · AA '+(p.antialias??1)+' · Schatten '+gfxLevel('shadowLevel')+' · Spiegelung '+(p.reflections===false?0:gfxLevel('reflectLevel'))+' · Pflanzen '+gfxLevel('plantLevel')+' · Filter '+(p.visualFilter||0)+' · Raytracing '+(p.rayTracing?'an':'aus')+' · WebGPU '+(p.webgpu?'an':'aus')+' · HDR '+(p.hdr?'an':'aus'),
  'Jetzt: '+gfxState()]
}
// Plain statement of what the log shows; the first match is the likely cause.
function gfxFindings(){
 const count=(k,re=/./)=>gfxEntries.filter(e=>e.k===k&&re.test(e.x)).reduce((n,e)=>n+(e.n||1),0),out=[];
 const lost=count('Kontext',/verloren/),crash=count('Absturz'),err=count('Fehler'),down=count('Automatik',/runter/),up=count('Automatik',/hoch|zurück/),useless=count('Automatik',/half nicht/),long=count('Ruckler'),memory=count('Speicher');
 if(crash)out.push(crash+'× wurde die Seite unerwartet neu geladen (oft zu wenig Speicher)');
 if(lost)out.push(lost+'× hat der Browser die 3D-Grafik abgeschaltet');
 if(err)out.push(err+'× ein Programmfehler');
 if(graphicsSafety)out.push('Der Schutzmodus ist gerade aktiv');
 if(down)out.push(down+'× automatisch heruntergestuft, '+up+'× wieder hoch');
 if(useless)out.push(useless+'× half das Herunterstufen nicht, die Grenze liegt nicht bei der Grafikkarte');
 const still=count('Stillstand',/./);if(still)out.push(still+'× stand das Bild länger als 5 Sekunden');
 const paused=count('WebGPU',/Lastpause|antwortet nicht|meldet sich ab|abgeschaltet/);if(paused)out.push(paused+'× wurde der HDR- und WebGPU-Bildpass pausiert');
 if(memory)out.push(memory+'× Gelände wegen Speichergrenze reduziert');
 if(long)out.push(long+'× ein langer Ruckler');
 return out
}
function gfxReport(){
 const time=t=>new Date(t).toISOString().slice(5,19).replace('T',' ');
 return [...gfxHeader(),'Befund: '+(gfxFindings().join('; ')||'nichts Auffälliges'),'---',...gfxEntries.map(e=>time(e.t)+' | '+e.k+' | '+e.x+(e.n>1?' (×'+e.n+')':''))].join('\n')
}
function graphicsLogPanel(){
 const found=gfxFindings(),safe=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
 showPop('Grafik-Protokoll','<p>'+(found.length?'Bisher aufgefallen:</p><ul class="gfxFindings">'+found.map(f=>'<li>'+f+'</li>').join('')+'</ul>':'Bisher ist nichts Auffälliges aufgezeichnet. Fahre ein paar Minuten, bis das Problem auftritt, und komm dann zurück.</p>')+'<textarea id="gfxLogText" readonly aria-label="Protokolltext" rows="8">'+safe(gfxReport())+'</textarea><p class="helpText">Bleibt auf deinem Gerät, bis du es selbst weitergibst. Enthält Gerätedaten, Grafikeinstellungen, Bildzeiten und die Position im Spiel.</p><div class="actions">'+btn('Alles kopieren','gfxCopy','reportIcon',true)+btn('Als Datei teilen','gfxShare','reportIcon')+btn('Protokoll leeren','gfxClear','resetIcon')+btn('Zurück','back')+'</div>')
}
async function gfxCopy(){
 const text=gfxReport();
 try{await navigator.clipboard.writeText(text);tip('Protokoll kopiert · jetzt im Chat einfügen');return true}catch{}
 const box=$('gfxLogText');if(box?.select){box.select();box.setSelectionRange?.(0,text.length);try{if(document.execCommand('copy')){tip('Protokoll kopiert · jetzt im Chat einfügen');return true}}catch{}}
 tip('Kopieren blockiert · Text im Feld markieren');return false
}
async function gfxShare(){
 const name='sakura-grafik-protokoll.txt',blob=new Blob([gfxReport()],{type:'text/plain'});
 try{const file=new File([blob],name,{type:'text/plain'});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Grafik-Protokoll'});return}}catch(e){if(e?.name==='AbortError')return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)
}
function gfxClear(){gfxEntries=[];gfxLast='';gfxPersist(true);graphicsLogPanel()}
function initDiagnostics(){
 try{const old=JSON.parse(localStorage.getItem(GFX_LOG_KEY)||'[]');if(Array.isArray(old))gfxEntries=old.filter(e=>e&&typeof e.k==='string'&&typeof e.x==='string'&&Number.isFinite(e.t)).slice(-160)}catch{}
 try{const run=JSON.parse(localStorage.getItem(GFX_RUN_KEY)||'null');if(run)gfxLog('Absturz','Seite ohne sauberes Ende neu geladen · zuletzt '+String(run.x).slice(0,200));localStorage.removeItem(GFX_RUN_KEY)}catch{}
 gfxLog('Start','v'+gfxVersion()+' · '+['Schnell','Ausgewogen','Hoch','Ultra'][profile.quality]+(graphicsSafety?' · Schutzmodus aus voriger Ladung aktiv':''));
 addEventListener('error',e=>gfxLog('Fehler',(e.message||'?')+' @ '+String(e.filename||'').split('/').pop()+':'+(e.lineno||0),true));
 addEventListener('unhandledrejection',e=>gfxLog('Fehler','Promise: '+(e.reason?.message||e.reason||'?'),true));
 addEventListener('pagehide',gfxCleanExit);
 document.addEventListener('visibilitychange',()=>{gfxWasHidden=true;gfxLog('Seite',document.hidden?'im Hintergrund':'wieder sichtbar');if(document.hidden)gfxCleanExit()})
}
