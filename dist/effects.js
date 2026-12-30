'use strict';
const $=id=>document.getElementById(id),fx=$('fx'),brush=fx.getContext('2d'),mini=$('mini').getContext('2d');
let width=0,heightPx=0,ratio=1,debris=[],glints=[],crashFragments=[],roadsidePieces=[],smokeRemainder=0,smokeMesh=null,smokeGpu=null;
let waterDrops=[],waterRemainder=0,waterDropMesh=null,waterDropGPU=null;
let tyreDustPrev=null,tyreDustSide=0;
let exhaustFlashes=[],exhaustHistory=new WeakMap(),headlightDust=[],dustRandom=rng(71289);
let sceneHeight=0,renderScale=1,refreshHint=60,perfElapsed=0,perfFrames=0,perfSlow=0,perfStable=0;
let idleCadence=[],idleCadenceTick=0,measuredCadence=0,lastProbeFps=0,perfProbe=null,submitMs=0,overlayAt=-1;
const highRefresh=()=>profile.fast120!==false;
const clockMs=()=>typeof performance!=='undefined'?performance.now():0;
// Gentle governor: holds the chosen quality and only gives way when the game
// stays below 60 FPS. Never chases 90 or 120 Hz at the cost of the picture.
const gentleState=()=>({wait:5,slow:0,good:0,start:null,steps:0,hold:0,holdFor:60,upAt:-99,upHold:0,clock:0,crawl:0});
let gentle=gentleState();
const gentleLimits=(crawl=false)=>({scale:[.70,.76,.80,.84][profile.quality]-(crawl?.14:0),budget:min(3,max(mobilePerf?1:0,[2,2,1,1][profile.quality])+(crawl?1:0))});
function tuneGentle(span,avg,slowShare){
 const g=gentle,goal=min(60,refreshHint),ideal=1/goal,fps=round(1/avg),base=mobilePerf?1:0;g.clock+=span;
 if(g.wait>0){g.wait-=span;return}
 const low=avg>ideal*1.12&&slowShare>.45,fine=avg<ideal*1.06&&slowShare<.15;
 g.crawl=avg>1/28?g.crawl+1:0;
 if(low){g.slow++;g.good=0}else{g.slow=0;if(fine)g.good+=span;else g.good=0}
 if(g.hold>0){g.hold-=span;return}
 const apply=(scale,budget,why)=>{const before=round(renderScale*100)+' %/'+renderBudget;renderBudget=budget;if(!profile.resolution&&abs(scale-renderScale)>.002){renderScale=scale;resizeGame()}gfxNote('Automatik',why+' · '+before+' → '+round(renderScale*100)+' %/'+renderBudget+' · '+fps+' FPS, Ziel '+goal)};
 if(g.slow>=3){
   g.slow=0;const limit=gentleLimits(g.crawl>6);
   if(!g.start)g.start={avg,scale:renderScale,budget:renderBudget};
   // Three steps without a gain: the limit is the processor or the browser.
   if(g.steps>=3&&avg>g.start.avg*.95){const s=g.start;apply(s.scale,s.budget,'Herunterstufen half nicht, zurück');g.start=null;g.steps=0;g.hold=g.holdFor;g.holdFor=min(600,g.holdFor*2);return}
   if(g.clock-g.upAt<12)g.upHold=60;
   if(!profile.resolution&&renderScale>limit.scale+.005){g.steps++;apply(max(limit.scale,renderScale-.06),renderBudget,'runter')}
   else if(renderBudget<limit.budget){g.steps++;apply(renderScale,renderBudget+1,'runter')}
   return
 }
 if(g.upHold>0){g.upHold-=span;return}
 if(g.good>5){
   g.good=0;g.start=null;g.steps=0;
   if(!profile.resolution&&renderScale<.99){g.upAt=g.clock;apply(min(1,renderScale+.06),renderBudget,'hoch')}
   else if(renderBudget>base){g.upAt=g.clock;apply(renderScale,renderBudget-1,'hoch')}
 }
}
function resetPerformance(){
 gentle=gentleState();
 renderBudget=mobilePerf&&highRefresh()?1:0;renderScale=profile.turbo120?.78:1;perfElapsed=perfFrames=perfSlow=perfStable=0;overlayAt=-1;
 if(typeof forceTiles!=='undefined')forceTiles=true;
}
function observedRate(samples){
 if(samples.length<12)return 0;
 const valid=samples.filter(n=>n>=4&&n<=42).sort((a,b)=>a-b);
 if(valid.length<12)return 0;
 return round(1000/valid[floor(valid.length*.5)]);
}
function tuneFrameRate(dt,active){
 if(dt<=0||dt>.11)return;
 if(!active){
   if(!perfProbe){
     idleCadence.push(dt*1000);if(idleCadence.length>100)idleCadence.shift();
     if(++idleCadenceTick%8===0||!measuredCadence){const n=observedRate(idleCadence);if(n){measuredCadence=n;refreshHint=n>=107?120:n>=80?90:n>=45?60:30}}
   }
   perfElapsed=perfFrames=perfSlow=0;return
 }
 if(graphicsSafety||!highRefresh()||gpu?.fallback){perfElapsed=perfFrames=perfSlow=perfStable=0;return}
 const goal=refreshHint,ideal=1/goal;
 const mode=profile.turbo120?2:profile.autoQuality??0;
 if(!mode){perfElapsed=perfFrames=perfSlow=0;return}
 perfElapsed+=dt;perfFrames++;if(dt>(mode===1?1/min(60,goal):ideal)*1.17)perfSlow++;
 if(perfElapsed<.96)return;
 const avg=perfElapsed/perfFrames,slow=perfSlow>perfFrames*.37;
 if(mode===1){const span=perfElapsed,share=perfSlow/perfFrames;perfElapsed=perfFrames=perfSlow=0;tuneGentle(span,avg,share);return}
 let next=renderScale,budget=renderBudget;
 if((avg>ideal*1.09&&slow)||perfSlow>perfFrames*.52){
   perfStable=0;
   if(profile.resolution){if(budget<3&&!profile.turbo120)budget++}
   else if(next>.76)next=max(.76,next-.085);
   else if(budget<3&&!profile.turbo120){budget++;next=max(.68,next-.035)}
   else next=max(.52,next-.065);
 }else if(avg<ideal*1.045&&perfSlow<perfFrames*.13){
   perfStable+=perfElapsed;
   if(perfStable>12){
     if(!profile.resolution&&next<.99)next=min(1,next+.025);
     else if(budget>(mobilePerf?1:0))budget--;
     perfStable=0
   }
 }else perfStable=0;
 if(budget!==renderBudget||abs(next-renderScale)>.002)gfxNote('Automatik',(budget>renderBudget||next<renderScale?'runter':'hoch')+' · '+round(next*100)+' %/'+budget+' · '+round(1/avg)+' FPS, Ziel '+goal);
 if(budget!==renderBudget)renderBudget=budget; // culling memo notices budget changes; don't force a burst of tile builds
 if(!profile.resolution&&abs(next-renderScale)>.002){renderScale=next;resizeGame()}
 perfElapsed=perfFrames=perfSlow=0
}
function startFpsProbe(){
 lastProbeFps=currentFps||0;perfProbe={start:0,last:0,samples:[]};dialog('performance');
}
function sampleFpsProbe(time){
 if(!perfProbe)return false;
 if(dialogs.at(-1)!=='performance'||menuBox.hidden){perfProbe=null;return false}
 const q=perfProbe;
 if(!q.start){q.start=q.last=time;return true}
 const dt=time-q.last;q.last=time;
 if(time-q.start>150)q.samples.push(dt);
 if(time-q.start<1700)return true;
 const passed=q.samples.reduce((s,n)=>s+n,0),fps=passed?round(q.samples.length*1000/passed):0;
 const rate=observedRate(q.samples)||fps;
 measuredCadence=rate;refreshHint=rate>=107?120:rate>=80?90:rate>=45?60:30;
 idleCadence=q.samples.slice(-100);perfProbe=null;
 $('popBody').innerHTML='<div class="perfResult"><strong>'+fps+' FPS</strong><span>Browser ohne Spielrendering</span></div><p class="helpText">Typischer Browser-Takt: ca. '+rate+' Hz'+(lastProbeFps?' · zuletzt im Spiel '+lastProbeFps+' FPS':'')+'.</p><p>'+ (rate<75?'Der Browser liefert auch ohne 3D-Last ungefähr '+fps+' Bilder/s. Prüfe die Display-Einstellung (120 Hz oder mehr), den Energiesparmodus und öffne die Spielseite direkt in einem normalen Browser. Ein Browser- oder Display-Limit kann das Spiel nicht überschreiten.':'Der Browser liefert mehr als 60 Bilder/s. Wenn das Spiel deutlich darunter liegt, aktiviere den Turbo-Modus und teste die Fahrt erneut.')+'</p><p class="helpText">Der Test misst Browser-Callbacks, nicht die physische Bildschirmfrequenz. '+(gpu?.fallback?'Canvas-Kompatibilitätsmodus aktiv.':'')+'</p><div class="actions"><button class="action" data-action="probeFps">Test wiederholen</button><button class="action primary" data-action="back">Zurück</button></div>';
 return true
}
// Timed real-game benchmark. Unlike the idle probe this measures the
// complete 3D frame and retains long frame intervals instead of clamping them.
let gameBenchmark=null,lastGameBenchmark=null;
function benchmarkMetrics(samples,cpu){
 if(!samples.length)return null;
 const ordered=[...samples].sort((a,b)=>a-b);
 const total=samples.reduce((n,v)=>n+v,0),worst=ordered.slice(-max(1,Math.ceil(samples.length*.01)));
 const percentile=q=>ordered[min(ordered.length-1,Math.ceil(ordered.length*q)-1)];
 return {fps:1000*samples.length/total,low:1000*worst.length/worst.reduce((n,v)=>n+v,0),p95:percentile(.95),max:ordered.at(-1),cpu:cpu.length?cpu.reduce((n,v)=>n+v,0)/cpu.length:0,spikes:ordered.filter(n=>n>max(25,1000/refreshHint*2)).length,frames:samples.length}
}
function startGameBenchmark(){
 if(!gpu||gpu.fallback||!['paused','drive','count','garage'].includes(stage)){tip('Starte zuerst eine 3D-Fahrt oder öffne die Garage.');return}
 closeDialog();
 if(!['drive','count','garage'].includes(stage))return;
 gameBenchmark={phase:stage==='garage'?'Garage':'Fahrt',elapsed:0,last:null,samples:[],cpu:[],lowScale:1,highBudget:0,peakGeometry:0,mode:profile.quality,webgpu:!!profile.webgpu};
 $('benchmarkHud').hidden=false;$('benchmarkHud').textContent='Benchmark · 12 s';
 tip('Benchmark läuft · normal weiterfahren')
}
// Graphics test: switches one thing at a time and writes the frame rate of each
// step to the graphics log at once. Saved settings stay untouched, the clock
// stands still, and the shader stays the same so that nothing has to be compiled.
const graphicsTests=[
 {name:'Mit WebGPU/HDR',post:true,when:()=>typeof webgpuFrameActive==='function'&&webgpuFrameActive()},{name:'Alles wie eingestellt'},
 {name:'Schatten Aus',trial:{shadowLevel:0}},{name:'Spiegelungen Aus',trial:{reflectLevel:0}},{name:'Gras Aus',trial:{plantLevel:0}},
 {name:'Raytracing Aus',swap:{rayTracing:false},when:()=>profile.rayTracing},{name:'Bildfilter Aus',swap:{visualFilter:0},when:()=>profile.visualFilter>0},{name:'Kantenglättung Aus',swap:{antialias:0}},
 {name:'Bildeffekte Aus',swap:{postBloom:0,postFlare:0,postVignette:0,postGrain:0,postChromatic:0,lightShafts:0,groundMist:0,depthOfField:0,motionBlur:0,heatHaze:0,contactAO:false}},
 {name:'Texturfilter und Normal-Maps einfach',swap:{textureFilter:0,normalDetail:0}},{name:'Szene nur 720p',trial:{resolution:1}},
 {name:'Grund-Shader, Schatten, Spiegel, Gras Aus',trial:{version:'',shadowLevel:0,reflectLevel:0,plantLevel:0},shader:''},{name:'Nochmals wie eingestellt'}];
let graphicsTest=null;
function startGraphicsTest(){
 if(!gpu||gpu.fallback||!['paused','drive'].includes(stage)){tip('Starte zuerst eine Fahrt.');return}
 closeDialog();if(stage!=='drive')return;
 cancelGameBenchmark();stopGraphicsTest();
 graphicsTest={list:graphicsTests.filter(t=>!t.when||t.when()),step:-1,last:null,version:solidVersion(false),done:0};
 gpu.prepareSolid?.('');gfxNote('Test','gestartet · '+graphicsTest.list.length+' Schritte');tip('Grafik-Test läuft · bitte stehen bleiben');nextGraphicsTest()
}
function nextGraphicsTest(){
 const q=graphicsTest;q.step++;Object.assign(q,{skip:0,time:0,frames:0,span:0,cpu:0,wait:0});restoreGraphicsTest();
 const t=q.list[q.step];if(!t){const n=q.done;stopGraphicsTest();gfxNote('Test','fertig · '+n+' Ergebnisse',true);tip('Grafik-Test fertig · Ergebnis steht im Grafik-Protokoll');return}
 // A new object for every step; the levels stay fixed when the detail changes.
 graphicsTrial={version:q.version,noGpuPost:!t.post,...Object.fromEntries(['shadowLevel','reflectLevel','plantLevel'].map(k=>[k,profile[k]??profile.quality])),...t.trial};
 if(t.swap){graphicsTrial.kept=Object.fromEntries(Object.keys(t.swap).map(k=>[k,profile[k]]));Object.assign(profile,t.swap)}
 gpu.applyMaterialFilter?.(true);applyVisualFilter();resizeGame();
 $('benchmarkHud').hidden=false;$('benchmarkHud').textContent='Grafik-Test '+(q.step+1)+'/'+q.list.length+' · '+t.name
}
// Swapped values go back before the next step and never reach the save.
function restoreGraphicsTest(){
 const kept=graphicsTrial?.kept;graphicsTrial=null;if(kept)for(const k in kept)if(kept[k]===undefined)delete profile[k];else profile[k]=kept[k]
}
function stopGraphicsTest(why=''){
 if(!graphicsTest)return;const q=graphicsTest;restoreGraphicsTest();graphicsTest=null;
 if(why)gfxNote('Test','abgebrochen bei Schritt '+(q.step+1)+' von '+q.list.length+' · '+why,true);
 gpu?.applyMaterialFilter?.(true);applyVisualFilter();$('benchmarkHud').hidden=true;resizeGame()
}
function sampleGraphicsTest(time,cpuMs){
 const q=graphicsTest;if(!q)return;
 if(stage!=='drive'||!menuBox.hidden){stopGraphicsTest(stage!=='drive'?'Fahrt beendet':'Menü geöffnet');tip('Grafik-Test abgebrochen');return}
 const t=q.list[q.step],dt=q.last===null?0:time-q.last;q.last=time;
 // Background tabs and rebuilds are not part of the measurement.
 if(!(dt>0)||dt>2500)return;
 if(t.shader!=null&&gpu.prepareSolid&&gpu.parallel&&!gpu.prepareSolid(t.shader)){
   q.wait+=dt;if(q.wait>45000){gfxNote('Test',t.name+': übersprungen, Shader noch nicht fertig');nextGraphicsTest()}
   else $('benchmarkHud').textContent='Grafik-Test '+(q.step+1)+'/'+q.list.length+' · Shader lädt … '+round(q.wait/1000)+' s';return
 }
 q.time+=min(dt,100);if(q.time<900||q.skip<10){q.skip++;return}q.frames++;q.span+=dt;q.cpu+=cpuMs||0;
 if(q.time<2800&&q.frames<400)return;
 gfxNote('Test',t.name+': '+round(1000*q.frames/q.span)+' FPS · '+(q.span/q.frames).toFixed(1)+' ms · CPU '+(q.cpu/q.frames).toFixed(1)+' ms · Szene '+gpu.sceneSize().join('×'),true);q.done++;nextGraphicsTest()
}
function cancelGameBenchmark(){
 if(!gameBenchmark)return;
 gameBenchmark=null;$('benchmarkHud').hidden=true;
}
function sampleGameBenchmark(time,cpuMs){
 sampleGraphicsTest(time,cpuMs);
 const q=gameBenchmark;if(!q)return;
 // Do not count time paused in a menu, hidden tabs or a frame in another mode.
 if(!menuBox.hidden||!['drive','count','garage'].includes(stage)){q.last=null;return}
 if((stage==='garage')!==(q.phase==='Garage')){cancelGameBenchmark();return}
 if(q.last===null){q.last=time;return}
 const interval=time-q.last;q.last=time;if(!Number.isFinite(interval)||interval<=0)return;
 q.elapsed+=interval;q.samples.push(interval);q.cpu.push(max(0,cpuMs||0));
 q.lowScale=min(q.lowScale,renderScale);q.highBudget=max(q.highBudget,effectiveBudget());q.peakGeometry=max(q.peakGeometry,landscapeBytes||0);
 const left=max(0,Math.ceil((12000-q.elapsed)/1000)),label='Benchmark · '+left+' s';
 if($('benchmarkHud').textContent!==label)$('benchmarkHud').textContent=label;
 if(q.elapsed<12000)return;
 const result=benchmarkMetrics(q.samples,q.cpu);
 if(!result){cancelGameBenchmark();return}
 lastGameBenchmark={...result,phase:q.phase,lowScale:q.lowScale,highBudget:q.highBudget,peakGeometry:q.peakGeometry,mode:q.mode,webgpu:q.webgpu};
 cancelGameBenchmark();tip('Benchmark: '+round(result.fps)+' FPS · 1% Low '+round(result.low)+' FPS. Details unter Einstellungen.')
}
function gameBenchmarkPanel(){
 const q=lastGameBenchmark;
 const metric=(a,b)=>'<div><span>'+a+'</span><strong>'+b+'</strong></div>';
 const result=q?'<div class="benchGrid">'+metric('Ø FPS',q.fps.toFixed(1))+metric('1 % Low',q.low.toFixed(1))+metric('95 % Framezeit',q.p95.toFixed(1)+' ms')+metric('Max. Framezeit',q.max.toFixed(1)+' ms')+metric('CPU-Submission',q.cpu.toFixed(1)+' ms')+metric('Lange Frames',q.spikes)+metric('Geometrie-Peak',round(q.peakGeometry/1048576)+' MiB')+metric('Min. Skalierung',round(q.lowScale*100)+' %')+'</div><p class="helpText">'+q.phase+' · '+['Schnell','Ausgewogen','Hoch','Ultra'][q.mode]+' · '+(q.webgpu?'WebGPU-Hybrid':'WebGL')+' · '+q.frames+' Frames · Budget '+q.highBudget+'. Geometrie-Peak enthält nur geschätzte Gelände- und Pflanzendaten, keinen gesamten VRAM.</p>':'<p>Noch keine Messung.</p>';
 const canStart=!!gpu&&!gpu.fallback&&['paused','drive','count','garage'].includes(stage);
 showPop('3D-Benchmark',result+'<p class="helpText">12 Sekunden echte Bildzeiten inklusive Nachladen und Fahrphysik, sofern du fährst. Die Ergebnisse hängen von Standort, Wetter und Verkehr ab. Für Vergleiche dieselbe Strecke nutzen.</p><div class="actions">'+(gameBenchmark?btn('Messung abbrechen','benchmarkCancel','resetIcon'):canStart?btn('Messung starten','benchmarkStart','play',true):'<p class="helpText">Starte zuerst eine Fahrt oder öffne die Garage.</p>')+btn('Zurück','back')+'</div>')
}
const petals=Array.from({length:140},()=>({x:Math.random(),y:Math.random(),s:Math.random(),a:Math.random()*TAU}));
const ash=rng(32849),randRange=(lo,hi)=>mix(lo,hi,ash());
function resizeGame(){
 let bounds=$('app').getBoundingClientRect(),w=round(bounds.width)||innerWidth,h=round(bounds.height)||innerHeight;
 let dpr=min(devicePixelRatio||1,profile.quality===0?1:profile.quality===1?1.55:profile.quality===3?2.5:2);
 let fxDpr=highRefresh()?min(dpr,1.15):dpr;
 let pixels=profile.turbo120&&highRefresh()?(mobilePerf?480000:730000):(highRefresh()?(mobilePerf?[520000,900000,1650000,2450000]:[720000,1250000,2450000,4200000]):[925000,2090000,3900000,6100000])[profile.quality];
 let worldDpr=min(dpr,sqrt(pixels/(w*h)))*(highRefresh()?renderScale:1);
 const fixed=[0,720,900,1080,1440,2160][graphicsTrial?.resolution??profile.resolution??0];
 sceneHeight=0;
 if(fixed){
   // Below the screen resolution only the scene is smaller. The picture is
   // scaled up edge by edge to the full screen in the last pass.
   const screenDpr=min(devicePixelRatio||1,4096/w,4096/h);worldDpr=min(fixed/h,4096/w,4096/h);
   if(!mobilePerf&&!graphicsSafety&&!profile.webgpu&&worldDpr<screenDpr*.97){sceneHeight=fixed;worldDpr=screenDpr}
 }
 if(graphicsSafety){worldDpr=min(worldDpr,1280/w,720/h);fxDpr=min(fxDpr,1)}
 const canvas=$('world');
 const cw=max(1,round(w*worldDpr)),ch=max(1,round(h*worldDpr));
 if(w===width&&h===heightPx&&ratio===fxDpr&&canvas.width===cw&&canvas.height===ch)return;
 width=w;heightPx=h;
 if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
 const fw=round(w*fxDpr),fh=round(h*fxDpr);
 if(fx.width!==fw||fx.height!==fh||ratio!==fxDpr){fx.width=fw;fx.height=fh}
 ratio=fxDpr;brush.setTransform(fxDpr,0,0,fxDpr,0,0);
}
function resetFx(keepTracks=false){
 if(typeof releaseNavigationGuide==='function')releaseNavigationGuide();
 resetTracks(keepTracks);resetFoliage();debris=[];waterDrops=[];waterRemainder=0;smokeRemainder=0;tyreDustPrev=null;tyreDustSide=0;glints=[];crashFragments=[];roadsidePieces=[];exhaustFlashes=[];exhaustHistory=new WeakMap();headlightDust=[];rainClock=null;rainTime=rainDriftX=rainDriftZ=0;rainMeshAt=-99;rainCamera=null;rainObserver=[0,0,0];
}
function wind(dt,isMenu=false){
 const b=brush,amount=isMenu?31:profile.quality===0?53:100;
 const w=isMenu?[1,0,0,0]:weights(),winter=w[3],k=isMenu?1:1-.74*w[1];
 const c=isMenu?[255,152,197]:[0,1,2].map(i=>round(255*([rgb('ffb9d7'),rgb('c7f68d'),rgb('ff9132'),rgb('eef8ff')].reduce((a,col,j)=>a+w[j]*col[i],0))));
 b.fillStyle='rgb('+c.join(',')+')';
 for(let i=0;i<amount;i++){
   let o=petals[i],f=isMenu?.01:player.speed*.0014+.025;
   o.x+=dt*(-.015-.045*o.s+.023*sin(o.a))*(isMenu?.6:1);
   o.y+=dt*(.025+f+o.s*.086)*(isMenu?.54:1);o.a+=dt*(1.5+o.s*2);
   if(o.y>1.045){o.y=-.05;o.x=ash()*1.1}
   if(o.x<-.025){o.x=1.02;o.y=ash()}
   let r=(isMenu?2.21:1.25)+o.s*o.s*(isMenu?7:4.5);
   b.save();b.translate(o.x*width,o.y*heightPx);b.rotate(o.a);
   b.globalAlpha=(isMenu?.43:.21)*k+o.s*.36*k;
   b.beginPath();b.ellipse(0,0,r,r*mix(.14+.47*abs(sin(o.a*.7)),1,winter),0,0,TAU);b.fill();b.restore()
 }
}
function emitCrashSparks(v,impact,nx=0,nz=0,wreck=false){
 const count=min(effectiveBudget()>=2?20:44,round(impact*1.45)+(wreck?14:0));
 const side=abs(nx)+abs(nz)>.1?[nx,nz]:[sin(v.a),-cos(v.a)];
 for(let i=0;i<count;i++){
   const a=ash()*TAU,spd=randRange(2.2,9.0),p=[v.x-side[0]*.84+randRange(-.55,.55),v.y+randRange(.31,.86),v.z-side[1]*.84+randRange(-.55,.55)];
   glints.push({p,prev:[...p],vx:cos(a)*spd+v.vx*.18,vz:sin(a)*spd+v.vz*.18,vy:randRange(1.4,5.5),t:0,l:randRange(.26,.87),c:i%3?'#ffaa63':'#fff0b0'});
 }
 for(let i=0;i<min(10,round(impact*.32));i++)debris.push({p:[v.x+randRange(-.9,.9),v.y+.38,v.z+randRange(-1,1)],c:v.ground===0?'9b9699':'bca17e',t:0,l:randRange(.6,1.4),r:randRange(.22,.48),vx:randRange(-2,2),vz:randRange(-2,2),vy:randRange(.2,1.1),phase:ash()*TAU,turn:randRange(-1,1),power:.9});
 if(glints.length>100)glints.splice(0,glints.length-100);
 if(impact>=14||wreck){
   const n=min(wreck?7:3,effectiveBudget()>=2?3:7);
   for(let i=0;i<n;i++){
     const a=ash()*TAU,k=randRange(1.4,6.0);
     crashFragments.push({p:[v.x+randRange(-.75,.75),v.y+randRange(.52,.95),v.z+randRange(-1.1,1.1)],v:[cos(a)*k+v.vx*.19,randRange(1.8,4.2),sin(a)*k+v.vz*.19],a:ash()*TAU,spin:randRange(2,7),t:0,l:randRange(2.7,5.3),kind:i===0&&wreck?2:i%2});
   }
   if(crashFragments.length>28)crashFragments.splice(0,crashFragments.length-28);
 }
}
const exhaustTune=v=>v.tune||(v===player?profile.cars[v.id]:standard(v.id));
// World direction of the exhaust stream; side pipes blow outwards and back.
function exhaustFlow(ex,side,a){const s=sin(a),c=cos(a),x=side*ex.dx;return [c*x-s*ex.dz,s*x+c*ex.dz]}
function exhaustPoint(v,side){
 const t=exhaustTune(v),ex=exhaustDimensions(bodyId(v),t),body=vehicleBodyFrame(v);
 return vehicleAnchor(v,[side*(ex.x+ex.dx*.015),ex.y,ex.z+ex.dz*.015],body)
}
function exhaustBurst(v,boost=false){
 const ex=exhaustDimensions(bodyId(v),exhaustTune(v));
 for(const side of [-1,1]){
   const p=exhaustPoint(v,side),[fx,fz]=exhaustFlow(ex,side,v.a),reach=.55+.22*ex.size;
   const end=[p[0]+fx*reach,p[1]+.06,p[2]+fz*reach];
   exhaustFlashes.push({p,end,t:0,l:boost?.18:.115,size:ex.size,boost});
   debris.push({p:[...end],c:boost?'b0c4dd':'b5b0bb',t:0,l:randRange(.45,.85),r:.12*ex.size,vx:v.vx*.65+fx*2,vz:v.vz*.65+fz*2,vy:.32,turn:ash()-.5,phase:ash()*TAU,power:.71})
 }
 if(exhaustFlashes.length>18)exhaustFlashes.splice(0,exhaustFlashes.length-18);
 if(v===player)playSfx(boost?'turbo-pop':exhaustTune(v).exhaust===2?'backfire-double':'backfire',boost?.35:.45,randRange(.93,1.08),v)
}
function updateExhaust(v,dt,snow){
 if(v.wreck||v.finished)return;
 let q=exhaustHistory.get(v);
 if(!q){q={gas:v.throttle||0,gear:v.gear,rpm:v.rpm,boost:!!v.boosting,carry:0,wait:.18,side:1};exhaustHistory.set(v,q)}
 const t=exhaustTune(v),gas=v.throttle||0,shift=v.gear>q.gear&&q.rpm>.55,lift=q.gas>.48&&gas<.19&&q.rpm>.57,release=q.boost&&!v.boosting;
 q.wait=max(0,q.wait-dt);
 if(q.wait<=0&&(release||shift&&(t.exhaust||t.engine>1)||lift&&(t.exhaust||v.rpm>.76))){
   exhaustBurst(v,release);q.wait=.36
 }
 q.gas=gas;q.gear=v.gear;q.rpm=v.rpm;q.boost=!!v.boosting;
 const rate=(v===player?1:.36)*(effectiveBudget()>=2?.6:1)*(2+gas*5+snow*5+(v.boosting?3:0));
 q.carry+=dt*rate;
 for(let n=min(4,floor(q.carry));n>0;n--){q.carry--;q.side=-q.side;
   const p=exhaustPoint(v,q.side),ex=exhaustDimensions(bodyId(v),exhaustTune(v)),[fx,fz]=exhaustFlow(ex,q.side,v.a);
   debris.push({p,c:snow>.3?'e0e7ef':'b5b8c0',t:0,l:randRange(.45,.93),r:(.075+gas*.045)*ex.size,vx:v.vx*.72+fx*1.4+randRange(-.15,.15),vz:v.vz*.72+fz*1.4+randRange(-.15,.15),vy:randRange(.17,.48),turn:randRange(-1,1),phase:ash()*TAU,power:.24+gas*.12+snow*.15})
 }
}
function updateHeadlightDust(dt){
 const v=player,dark=daylight().night+daylight().dusk*.38;
 if(dark<.035){headlightDust.length=0;return}
 const goal=(profile.quality===3?115:profile.quality===2?82:profile.quality===1?58:34)*(effectiveBudget()>=2?.55:1),sa=sin(v.a),ca=cos(v.a);
 const make=()=>{
   const f=3+Math.pow(dustRandom(),.77)*43,offset=(dustRandom()-.5)*(1.7+f*.27),x=v.x+sa*f+ca*offset,z=v.z-ca*f+sa*offset;
   return {p:[x,driveHeight(x,z,v.y)+.17+dustRandom()*2.15,z],r:.026+dustRandom()*.095,alpha:.17+dustRandom()*.40,life:1+dustRandom()*3.8}
 };
 while(headlightDust.length<floor(goal))headlightDust.push(make());
 if(headlightDust.length>goal)headlightDust.length=floor(goal);
 for(let i=0;i<headlightDust.length;i++){
   let q=headlightDust[i];q.life-=dt;q.p[0]+=(.27+.11*sin(wall+q.p[2]))*dt;q.p[1]+=.026*dt;q.p[2]+=.09*dt;
   const dx=q.p[0]-v.x,dz=q.p[2]-v.z,f=dx*sa-dz*ca,l=dx*ca+dz*sa;
   if(q.life<=0||f<1||f>51||abs(l)>2+f*.20)headlightDust[i]=make()
 }
}
// Contact dust is sampled at the actual wheel positions, including
// customised front/rear wheel offsets. A short persistent contact puff
// fills the sub-frame gap before the detached particles become visible.
function tyreDustIntensity(v){
 const slide=v.burnout>.12||v.drift>.09||(v.handbrake&&v.speed>7)||((v.brakeForce||0)>.63&&v.speed>15);
 if(v.air>.15)return 0;
 const amount=v.burnout>.12?.85+v.burnout*.3:v.speed<2.4?0:slide?clamp(.38+v.drift*1.7+(v.handbrake?.35:0),.48,1):v.ground>0?clamp(v.speed/30,.17,.83):0;
 return amount*(waterDepth(v.x,v.z)>.1?.12:1)*(v.ground>0?1-.55*clamp(weatherState.wet||0):1-.26*clamp(weatherState.wet||0))
}
function tyreDustContacts(v){
 const a=v.a,shape=vehicleShape(v.id,v.tune||profile.cars[v.id]),axles=v.burnout>.12?(v.spec.drive==='FWD'?[-1]:v.spec.drive==='AWD'?[-1,1]:[1]):[1];
 const out=[];
 for(const axle of axles)for(const side of [-1,1]){
   const half=axle<0?shape.frontHalf:shape.rearHalf,x=v.x+cos(a)*side*half-sin(a)*v.spec.base*.51*axle,z=v.z+sin(a)*side*half+cos(a)*v.spec.base*.51*axle;
   out.push([x,trackHeight(x,z,v.y)+.22,z])
 }
 return out
}
function tyreDustColor(v,snow){return v.ground===0?'cbd0db':snow>.6?'e4ecf4':v.ground===1?'c3a182':'a99c77'}
function emitTyreDust(v,dt,snow){
 const intensity=tyreDustIntensity(v),points=intensity>.01?tyreDustContacts(v):null,prev=tyreDustPrev;
 tyreDustPrev=points;
 if(!points){smokeRemainder=0;return}
 const continuous=prev&&prev.length===points.length&&hypot(...vsub(prev[0],points[0]))<max(6,v.speed*dt*2.1);
 const rate=(profile.quality===0?34:profile.quality===1?58:profile.quality===3?100:80)*(effectiveBudget()>=2?.68:1);
 // Increase the emission rate with wheel travel, not display frame count.
 // Spread all emitted samples along the swept tyre path, not just the end.
 smokeRemainder+=dt*intensity*max(rate,min(146,v.speed*2.6));
 const n=min(14,floor(smokeRemainder));smokeRemainder-=n;
 const col=tyreDustColor(v,snow);
 for(let i=0;i<n;i++){
   const k=(tyreDustSide++)%points.length,f=(i+.95)/max(1,n);
   const p=continuous?points[k].map((q,j)=>mix(prev[k][j],q,f)):points[k].slice();
   const vx=randRange(-1.40,1.40)+v.vx*.23,vz=randRange(-1.40,1.40)+v.vz*.23,vy=randRange(.48,1.00);
   debris.push({p,c:col,t:0,l:randRange(.82,1.85),r:randRange(.26,.46),vx,vz,vy,turn:randRange(-2,2),phase:ash()*TAU,power:intensity,tyre:true})
 }
}
// Fine road spray thrown up by the rear tyres on wet asphalt. It uses the
// existing smoke particles and caps, so no new draw call is added.
function emitRoadSpray(v,dt,snow=0){
 const powder=snow>.5,wet=powder?snow:clamp(max(weatherState.wet||0,weatherState.rain||0)),level=[0,1,1.5][profile.roadSpray??1];
 if(!level||v.wreck||v.finished||v.truck||v.air>.1||wet<.25||v.speed<9||(v.ground??0)!==0||tunnelAt(v.x,v.z)>.4){v.sprayCarry=0;return}
 const power=smooth(9,42,v.speed)*wet,tier=effectiveBudget()>=2?.45:1;
 v.sprayCarry=(v.sprayCarry||0)+dt*(v===player?165:55)*(powder?.72:1)*power*tier*level;
 const n=min(12,floor(v.sprayCarry));if(!n)return;v.sprayCarry-=n;
 const half=vehicleShape(v.id,v.tune||standard(v.id)).rearHalf,rear=(v.spec?.base||2.5)*.51,sa=sin(v.a),ca=cos(v.a);
 for(let i=0;i<n;i++){
   // Alternate the tyres and spread puffs along the path since the last step.
   const side=v.spraySide=-(v.spraySide||1),back=rear+.18+v.speed*dt*(i+ash())/n,x=v.x+ca*side*half-sa*back,z=v.z+sa*side*half+ca*back,ground=trackHeight(x,z,v.y);
   debris.push({p:[x,ground+.12,z],ground,dir:[sa,-ca],c:powder?'f4f8fc':'d3dfe9',t:0,l:randRange(.42,.72)*(powder?1.35:1),r:randRange(.13,.19)*(1+.30*power),
     vx:v.vx*.60+ca*side*randRange(.2,.9),vz:v.vz*.60+sa*side*randRange(.2,.9),vy:randRange(.35,1.1)*(.5+.5*power),turn:randRange(-1.2,1.2),phase:ash()*TAU,power:-.42+.26*power*min(1.3,level),tyre:true})
 }
}
function contactTyreDust(v){
 const intensity=tyreDustIntensity(v);if(intensity<.035)return [];
 const c=tyreDustColor(v,weights()[3]),contacts=tyreDustContacts(v),vel=hypot(v.vx,v.vz),fx=vel>1?v.vx/vel:sin(v.a),fz=vel>1?v.vz/vel:-cos(v.a);
 return contacts.map((p,i)=>({p:[p[0]-fx*.11,p[1]+.045,p[2]-fz*.11],c,t:0,l:1,r:.28+.18*intensity,phase:wall*1.1+i*1.4,turn:0,power:intensity,contactAlpha:clamp(intensity*.72,.03,.78)}))
}
// Rotor wash is a ground effect, not tyre smoke emitted in mid-air.
// Reuse the sorted smoke batch and global particle cap at every quality.
function emitRotorWash(h,dt,snow=0){
 if(!h||!(h.downwash>.06)||!Number.isFinite(h.flightGround)||dist2(h,player)>145){
   if(h){h.washCarry=0;h.washPrev=null}return
 }
 const prev=h.washPrev,continuous=prev&&hypot(h.x-prev.x,h.z-prev.z)<max(7,hypot(h.vx,h.vz)*dt*2.5);
 h.washPrev={x:h.x,z:h.z};
 const budget=effectiveBudget(),rate=(profile.quality===0?16:profile.quality===1?25:profile.quality===3?48:37)*(budget>=2?.58:1);
 const wet=clamp(max(weatherState.wet||0,weatherState.rain||0)),powder=snow>.48;
 h.washCarry=(h.washCarry||0)+dt*rate*h.downwash*(powder?.85:1-.4*wet);
 const count=min(8,floor(h.washCarry));h.washCarry-=count;
 for(let i=0;i<count;i++){
   const f=(i+ash())/max(1,count),cx=continuous?mix(prev.x,h.x,f):h.x,cz=continuous?mix(prev.z,h.z,f):h.z;
   const a=ash()*TAU,rad=randRange(2.7,9.2),ux=cos(a),uz=sin(a),x=cx+ux*rad,z=cz+uz*rad;
   const ground=trackHeight(x,z);
   // No dust from water, interiors, roofs, or drops below elevated decks.
   if(waterDepth(x,z)>.14||heliCovered(x,z,ground)||abs(ground-h.flightGround)>3.8||heliColumn(x,z,.25)>ground+2.1)continue;
   const type=surface(x,z),power=h.downwash*(powder?.84:mix(.72,.38,wet))*(type===0?.78:1);
   const color=powder?'e6edf4':wet>.55?'bac4c9':type===0?'b8b2a6':type===1?'c9af8c':'c1af8d';
   const speed=randRange(4.5,9.0)*h.downwash,carry=.10;
   debris.push({p:[x,ground+.18,z],ground,c:color,t:0,l:randRange(1.0,1.75),r:randRange(.37,.65),
     vx:ux*speed+h.vx*carry,vz:uz*speed+h.vz*carry,vy:randRange(.65,1.65)*h.downwash,turn:randRange(-1.1,1.1),phase:ash()*TAU,power,rotorWash:true})
 }
}

function stepFx(dt){stepRoadsidePieces(dt);updateHeadlightDust(dt);
 for(const q of exhaustFlashes)q.t+=dt;
 exhaustFlashes=exhaustFlashes.filter(q=>q.t<q.l);
 for(const q of glints){q.t+=dt;q.prev=[...q.p];q.vy-=9.81*dt;q.p[0]+=q.vx*dt;q.p[1]+=q.vy*dt;q.p[2]+=q.vz*dt;
   if(q.p[1]<height(q.p[0],q.p[2])+.09){q.p[1]=height(q.p[0],q.p[2])+.09;q.vy=abs(q.vy)*.22;q.vx*=.52;q.vz*=.52}}
 glints=glints.filter(q=>q.t<q.l);
 for(const q of crashFragments){
   q.t+=dt;q.v[1]-=9.81*dt;
   for(let k=0;k<3;k++)q.p[k]+=q.v[k]*dt;
   q.a+=q.spin*dt;
   const h=height(q.p[0],q.p[2])+.09;
   if(q.p[1]<h){q.p[1]=h;q.v[1]=abs(q.v[1])*.25;q.v[0]*=.56;q.v[2]*=.56;q.spin*=.64}
 }
 crashFragments=crashFragments.filter(q=>q.t<q.l);
 const v=player;const inWater=waterDepth(v.x,v.z);
 waterRemainder+=dt*clamp(v.speed/8)*clamp(inWater*1.8)*(effectiveBudget()>=2?26:67);
 const dropCount=min(8,floor(waterRemainder));waterRemainder-=dropCount;
 for(let i=0;i<dropCount&&!v.air;i++){
   const side=ash()<.5?-1:1,a=v.a,shape=vehicleShape(v.id,v.tune||standard(v.id)),x=v.x+cos(a)*side*shape.half-sin(a)*v.spec.base*.4,z=v.z+sin(a)*side*shape.half+cos(a)*v.spec.base*.4;
   waterDrops.push({p:[x,max(height(x,z)+.12,lakeAt(x,z)?min(fujiLake.level,v.y+.5):v.y+.1),z],vx:cos(a)*side*randRange(1.6,3.6)-v.vx*.14,vz:sin(a)*side*randRange(1.6,3.6)-v.vz*.14,vy:randRange(2.1,4.8),t:0,l:randRange(.32,.66)});
 }
 for(const d of waterDrops){d.t+=dt;d.vy-=9.81*dt;d.p[0]+=d.vx*dt;d.p[1]+=d.vy*dt;d.p[2]+=d.vz*dt}
 waterDrops=waterDrops.filter(d=>d.t<d.l&&d.p[1]>height(d.p[0],d.p[2])-.1).slice(-100);
 const snow=weights()[3];updateExhaust(v,dt,snow);
 for(const o of opponents)if((!o.traffic||o.streetRacer)&&dist2(o,v)<34)updateExhaust(o,dt,snow);
 emitTyreDust(v,dt,snow);
 emitRotorWash(helicopter,dt,snow);
 emitRoadSpray(v,dt,snow);for(const o of opponents)if(dist2(o,v)<60)emitRoadSpray(o,dt,snow);
 // Worn engines produce increasingly dark smoke; destroyed units keep smoking.
 for(const o of [v,...opponents])if(o.damage>.55&&dist2(o,v)<90){
   o.engineSmoke=(o.engineSmoke||0)+dt*(o.wreck?8.5:3.5)*(effectiveBudget()>=2?.65:1);
   while(o.engineSmoke>=1){o.engineSmoke--;
     const p=o.flip?transform(carFrame(o),[0,.82,-1.32]):[o.x+sin(o.a)*1.32,o.y+.82,o.z-cos(o.a)*1.32];
     debris.push({p:p,c:o.wreck?'55545a':'85868a',t:0,l:randRange(1.9,3.5),r:randRange(.22,.42),
        vx:randRange(-.32,.32)+o.vx*.06,vz:randRange(-.32,.32)+o.vz*.06,vy:randRange(.65,1.34),turn:randRange(-1.1,1.1),phase:ash()*TAU,power:o.wreck?1:.63});
   }
 }
 rebuildTracks(dt);
 let cap=(profile.quality===0?52:profile.quality===1?108:profile.quality===3?205:155)*(effectiveBudget()>=2?.63:1);
 if(debris.length>cap)debris.splice(0,Math.ceil(debris.length-cap));
 for(let o of debris){o.t+=dt;o.p[0]+=(o.vx-.43)*dt;o.p[1]+=dt*o.vy;o.p[2]+=o.vz*dt;o.vx*=Math.exp(-dt*.8);o.vz*=Math.exp(-dt*.8);o.vy*=Math.exp(-dt*.58)}
 debris=debris.filter(o=>o.t<o.l)
}
let fragmentMeshes=null,fragmentGpu=null;
let roadsideGpu=null,roadsideMeshes=null;
function emitRoadsideBreak(p,v,impact,nx,nz){
 if(typeof player!=='undefined'&&hypot(p.x-player.x,p.z-player.z)>85)return;
 const kind=roadsideTypes[p.t].kind;
 const parts=kind==='streetlamp'?['streetlamp']:kind==='lantern'?['fallenLantern']:kind==='sign'?['sign','pole']:kind==='post'?['pole']:kind==='barrier'?['beam','foot','foot']:kind==='wood'?['plank','plank','plank','plank']:kind==='barricade'?['rail','rail','plank','plank','plank','trestle','trestle']:kind==='bin'?['bin','lid']:[kind];
 const cap=effectiveBudget()>=2?28:56,imp=min(18,impact);
 for(let i=0;i<parts.length;i++){
   const k=parts[i],center=k==='streetlamp'?3.1:k==='fallenLantern'?1.48:k==='sign'?1.83:k==='pole'?min(1.15,roadsideTypes[p.t].h*.44):k==='beam'?.72:k==='foot'?.15:k==='lid'?.79:k==='rail'?.92:k==='trestle'?.45:.38;
   const scale=p.s*(.89+ash()*.17);
   roadsidePieces.push({kind:k,p:[p.x+randRange(-.13,.13),p.y+center*p.s,p.z+randRange(-.13,.13)],v:[-nx*imp*.53+v.vx*.10+randRange(-2.6,2.6),randRange(1.0,3.2)+imp*.13,-nz*imp*.53+v.vz*.10+randRange(-2.6,2.6)],a:p.a+randRange(-.2,.2),pitch:randRange(-.14,.14),roll:0,spin:k==='streetlamp'?randRange(-1.8,1.8):randRange(-5.2,5.2),twist:k==='streetlamp'?randRange(1.2,2.7):randRange(-4.8,4.8),scale,t:0,l:k==='streetlamp'?16:randRange(5.5,8.2),rest:false})
 }
 if(roadsidePieces.length>cap)roadsidePieces.splice(0,roadsidePieces.length-cap);
 const count=effectiveBudget()>=2?2:4;
 for(let i=0;i<count;i++)debris.push({p:[p.x,p.y+.18,p.z],c:kind==='wood'||kind==='barricade'?'b49b79':'9e9891',t:0,l:randRange(.45,.85),r:randRange(.12,.27),vx:randRange(-1.4,1.4)-nx*2,vz:randRange(-1.4,1.4)-nz*2,vy:randRange(.15,.55),phase:ash()*TAU,turn:ash()-.5,power:.66})
 playSfx(kind==='streetlamp'||kind==='lantern'?'metal-pole':roadsideTypes[p.t].hazard>=3?(oneShots.has('crash-heavy-v2')?'crash-heavy-v2':'crash-heavy'):'crash-light',clamp(impact*.028,.09,.65),kind==='cone'?1.44:kind==='wood'||kind==='barricade'?.83:1.08,p)
}
function stepRoadsidePieces(dt){
 for(const q of roadsidePieces){
   q.t+=dt;if(q.rest)continue;
   q.v[1]-=9.81*dt;
   for(let i=0;i<3;i++)q.p[i]+=q.v[i]*dt;
   q.a+=q.spin*dt*.48;q.pitch+=q.twist*dt;q.roll+=q.spin*dt;
   const long=q.kind==='streetlamp'?3.15:q.kind==='fallenLantern'?1.50:0;
   const support=long?max(.11,long*abs(cos(q.pitch)*cos(q.roll))):q.kind==='barrel'||q.kind==='bin'?.26:.10;
   const h=(bridgeDrivingHeight(q.p[0],q.p[2],q.p[1]+.4)??visualGround(q.p[0],q.p[2]))+support*q.scale;
   if(q.p[1]<h){q.p[1]=h;q.v[1]=abs(q.v[1])*.27;q.v[0]*=.57;q.v[2]*=.57;q.spin*=.58;q.twist*=.58;
     if(abs(q.v[1])<.55&&hypot(q.v[0],q.v[2])<.45){q.rest=true;q.pitch=PI*.5;q.roll=0}
   }
 }
 roadsidePieces=roadsidePieces.filter(q=>q.t<q.l||q.t<90&&roadsideDebrisVisible(q))
}
function drawRoadsidePieces(cam){
 if(!roadsidePieces.length&&!roadHazards.length&&!policeBarricades.length)return;
 if(roadsideGpu!==gpu){
   roadsideGpu=gpu;roadsideMeshes={};
   for(const kind of ['cone','sign','pole','beam','foot','plank','barrel','bin','lid','tire','heavywood','heavybeam','billboardPanel','cargoChunk','scaffoldBeam','streetlamp','fallenLantern','rail','trestle','barricade']){
     const m=new Mesh();
     if(kind==='cone'){m.box(0,-.31,0,.58,.07,.58,'33343b');m.tube([0,-.28,0],[0,.32,0],.245,.035,'ef5e28',0,10);m.tube([0,-.08,0],[0,.03,0],.181,.143,'efeee4',32,10)}
     else if(kind==='sign'){m.box(0,0,0,.70,.58,.048,'a7afb4',2);m.box(0,0,-.03,.63,.51,.015,'315c9c');m.box(0,0,-.041,.34,.07,.009,'f5f1e7')}
     else if(kind==='streetlamp'){
       m.tube([0,-3.12,0],[0,3.08,0],.132,.062,'555d61',35,10);
       m.tube([0,3.08,0],[.56,3.49,0],.062,.051,'555d61',35,8);
       m.tube([.56,3.49,0],[2.45,3.36,0],.051,.048,'555d61',35,8);
       m.box(2.68,3.27,0,1.02,.16,.37,'41494f',35);m.box(2.68,3.24,0,.83,.032,.26,'6e8998',9)
     }else if(kind==='fallenLantern'){
       m.tube([0,-1.42,0],[0,.47,0],.15,.08,'643c38',44,8);
       m.box(0,.98,0,.47,.63,.47,'745846',35);m.box(0,1.32,0,.72,.16,.72,'34353b',35)
     }else if(kind==='pole')m.tube([0,-.85,0],[0,.85,0],.038,.025,'919da1',2,6);
     else if(kind==='beam'){m.box(0,0,0,1.51,.23,.10,'e1dfd3');for(let i=0;i<4;i++)m.box(-.57+i*.38,0,-.058,.18,.23,.012,'ec6830')}
     else if(kind==='foot')m.box(0,0,0,.15,.13,.45,'44454a');
     else if(kind==='rail'){m.box(0,0,0,1.02,.20,.055,'e9e2d2',32);for(const x of [-.34,.17])m.box(x,0,0,.24,.202,.058,'c8352e',32);m.tri([.51,-.1,-.02],[.66,.02,.01],[.51,.1,.03],'bd9564',32)}
     else if(kind==='trestle'){m.tube([-.05,-.45,-.24],[0,.45,0],.042,.034,'a57d4e',32,6);m.box(0,-.10,0,.06,.07,.52,'8a6640',32)}
     else if(kind==='barricade'){
       // Wooden trestle: two A-frames, three planks and a diagonal brace.
       for(const x of [-.74,.74]){
         for(const z of [-1,1])m.tube([x,0,z*.36],[x,1.10,z*.03],.045,.038,'9a7244',32,6);
         m.box(x,.34,0,.06,.07,.50,'87633d',32)
       }
       for(const [y,z] of [[.98,-.10],[.98,.10],[.66,-.17],[.66,.17]]){
         m.box(0,y-.10,z,2.02,.20,.05,'ece5d6',32);
         for(let i=0;i<4;i++)m.box(-.80+i*.52,y-.101,z,.25,.202,.054,'c8352e',32)
       }
       for(const z of [-.255,.255])m.box(0,.24,z,2.0,.17,.05,'a87f50',32);
       for(const z of [-.21,.21])m.tube([-.72,.30,z],[.72,.88,z],.036,.036,'95703f',32,6);
       for(const x of [-.86,.86]){m.box(x,1.08,0,.13,.05,.13,'3b3d42',10);m.box(x,1.13,0,.11,.13,.11,'ffb03a',7)}
     }
     else if(kind==='tire'){m.tube([0,-.17,0],[0,.17,0],.37,.37,'242932',0,18,false);for(const y of [-.17,.17])for(let k=0;k<18;k++){const a=k*TAU/18,b=(k+1)*TAU/18,P=(a,r)=>[cos(a)*r,y,sin(a)*r];m.quad(P(a,.21),P(a,.37),P(b,.37),P(b,.21),'272d35')}}
     else if(kind==='heavywood'){m.box(0,-.18,0,.72,.36,2.35,'ae8d62',35);m.box(0,-.16,0,.76,.07,2.36,'7c644b',35)}
     else if(kind==='billboardPanel'){m.box(0,0,0,2.48,1.75,.18,'315679',32);m.box(0,.64,-.10,2.25,.08,.02,'e2d3ad',59)}
     else if(kind==='cargoChunk'){m.box(0,0,0,2.45,.9,1.48,'896b4d',32);for(let i=0;i<7;i++)m.box(-1.05+i*.35,.02,-.765,.08,.89,.04,'c19a70',10)}
     else if(kind==='scaffoldBeam'){m.tube([-1.7,0,0],[1.7,0,0],.08,.08,'85929b',10,8);m.box(0,.09,0,3.3,.13,.44,'b69a6d',35)}
     else if(kind==='heavybeam'){m.box(0,-.12,0,2.25,.24,.30,'717d85',10);m.box(0,-.10,0,2.25,.20,.34,'c5a04d',59);for(let i=0;i<5;i++)m.box(-.90+i*.45,-.08,-.18,.21,.16,.018,'343b43')}
     else if(kind==='plank'){m.box(0,0,0,.82,.059,.15,'9c7549',32);m.tri([.41,-.03,-.075],[.52,.03,.025],[.41,.03,.075],'bd9564',32)}
     else if(kind==='barrel'){m.tube([0,-.405,0],[0,.405,0],.315,.315,'df7434',2,10);for(const y of [-.28,0,.29])m.tube([0,y-.035,0],[0,y+.035,0],.337,.337,y===0?'e7e4d8':'914d28',2,10)}
     else if(kind==='bin'){m.box(0,0,0,.64,.78,.59,'426269',2);m.box(0,.22,-.302,.36,.13,.017,'19282d',2)}
     else m.box(0,0,0,.68,.12,.63,'283f44',2);
     roadsideMeshes[kind]=m.build()
   }
 }
 for(const q of [...roadsidePieces,...roadHazards]){if(hypot(q.p[0]-cam.eye[0],q.p[2]-cam.eye[2])>(effectiveBudget()>=2?40:72))continue;
   gpu.draw(roadsideMeshes[q.kind],mul(matrix(...q.p,q.a,q.scale),mul(Xrot(q.pitch),Zrot(q.roll))))
 }
 for(const u of policeBarricades)if(!u.broken&&hypot(u.x-cam.eye[0],u.z-cam.eye[2])<230)gpu.draw(roadsideMeshes.barricade,mul(matrix(u.x,u.y+.13,u.z,u.a),[u.half/BARRICADE.half,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
}
// Roller doors: slats slide up behind the lintel; the lamp shows red while closed.
let garageMeshes=null,garageGpu=null;
function drawGarageDoors(cam){
 if(garageGpu!==gpu){garageGpu=gpu;garageMeshes={};
   for(const type of ['repair','paint']){const w=garageSpec[type].door*2,col=type==='paint'?'56658c':'8d989e',m=new Mesh();
     m.box(0,0,0,w,.255,.07,col,33);m.box(0,.255,0,w,.035,.045,'39434b',33);garageMeshes[type]=m.build();
     const edge=new Mesh();edge.box(0,0,0,w,.12,.12,'2b3238',33);for(let k=0;k<14;k++)edge.box(-w/2+(k+.5)*w/14,.02,0,w/28,.08,.125,'f0bd3e',59);garageMeshes[type+'edge']=edge.build()}
   for(const [k,c] of [['red','ff4a55'],['green','5dff9d']]){const m=new Mesh();m.box(0,0,0,.42,.16,.10,c,7);garageMeshes[k]=m.build()}
 }
 for(const s of garages()){
   if(!s.doors||hypot(s.x-cam.eye[0],s.z-cam.eye[2])>210)continue;
   const type=garageType(s),lintel=s.baseY+3.86;
   for(const d of s.doors){
     const total=lintel-d.ground,bottom=d.ground+total*.94*d.open,ca=cos(s.a),sa=sin(s.a);
     for(let y=lintel-.29;y>bottom-.20;y-=.29)gpu.draw(garageMeshes[type],matrix(d.x,max(y,bottom),d.z,s.a));
     gpu.draw(garageMeshes[type+'edge'],matrix(d.x,bottom,d.z,s.a));
     for(const side of [-1,1]){const o=d.end*.32,l=garageSpec[type].door+.40;gpu.draw(garageMeshes[d.open>.55?'green':'red'],matrix(d.x+ca*side*l+sa*o,s.baseY+3.35,d.z+sa*side*l-ca*o,s.a))}
   }
 }
}
function drawCrashFragments(cam){
 drawGarageDoors(cam);
 drawRoadsidePieces(cam);
 if(!crashFragments.length)return;
 if(fragmentGpu!==gpu){
   fragmentGpu=gpu;fragmentMeshes=[0,1,2].map(kind=>{
     const m=new Mesh();
     if(kind===2){m.box(0,0,0,.91,.16,.15,'22252a');m.box(.22,.04,.08,.36,.086,.065,'89919b');m.tri([-.46,0,0],[-.55,.13,.08],[-.30,.17,.03],'333940')}
     else if(kind===0){m.tri([-.19,0,-.09],[.18,.07,-.06],[.02,-.03,.23],'979ba3');m.tri([-.19,0,-.09],[.02,-.03,.23],[-.04,-.06,0],'33383d')}
     else{m.box(0,0,0,.21,.085,.32,'20252c');m.tri([-.1,.04,-.15],[.13,.07,-.12],[.06,.18,.04],'707781')}
     return m.build()
   })
 }
 for(const q of crashFragments){
   if(hypot(q.p[0]-cam.eye[0],q.p[2]-cam.eye[2])>58)continue;
   gpu.draw(fragmentMeshes[q.kind],mul(matrix(...q.p,q.a),Zrot(q.a*.61)));
 }
}
// One reusable builder per live draw pass; exported builders remain independently testable.
const dynamicFxBuilders=new Map();
function effectMesh(key){let m=dynamicFxBuilders.get(key);if(!m){m=new StreamingMesh();dynamicFxBuilders.set(key,m)}return m.reset()}
// Reused sort records: smoke is rebuilt every frame, so avoid creating
// several short-lived arrays and closures for each particle.
const smokeSort=[],smokePool=[];
const smokeOrder=(a,b)=>b.d-a.d;
function drawSmoke(cam){
 const contact=contactTyreDust(player);
 if(!debris.length&&!contact.length)return;
 const forward=norm(vsub(cam.target,cam.eye)),right=norm(cross(forward,up)),vertical=norm(cross(right,forward));
 const [rx,ry,rz]=right,[vx,vy,vz]=vertical,n=norm(cross(right,vertical)),eye=cam.eye;
 smokeSort.length=0;
 for(const source of [debris,contact])for(const p of source){
   const d=(p.p[0]-eye[0])*forward[0]+(p.p[1]-eye[1])*forward[1]+(p.p[2]-eye[2])*forward[2];
   if(!(d>.15&&d<110))continue;
   const q=smokePool[smokeSort.length]||(smokePool[smokeSort.length]={p:null,d:0});q.p=p;q.d=d;smokeSort.push(q)
 }
 smokeSort.sort(smokeOrder);
 const m=effectMesh("smoke");
 for(const {p:o} of smokeSort){
   const t=o.t/o.l,fade=o.contactAlpha??(clamp((1-t)*1.65)*clamp((o.tyre?.57:.20)+o.t*4)),s=o.r*(1+3.5*t);
   const phase=o.phase+o.t*o.turn,ca=cos(phase)*s,sa=sin(phase)*s;
   let ax=rx*ca+vx*sa,ay=ry*ca+vy*sa,az=rz*ca+vz*sa,bx=vx*ca-rx*sa,by=vy*ca-ry*sa,bz=vz*ca-rz*sa;
   if(o.dir){
     // Spray is a veil stretched along the road, not a round puff.
     const flip=(rx*o.dir[0]+rz*o.dir[1]<0?-1.7:1.7)*s,long=2.0*s;
     ax=rx*flip+o.dir[0]*long;ay=ry*flip;az=rz*flip+o.dir[1]*long;bx=vx*s*.85;by=vy*s*.85;bz=vz*s*.85
   }
   // Spray grows upwards from the road instead of being cut off by it.
   const [x,y0,z]=o.p,y=o.ground==null?y0:max(y0,o.ground+s*.80),[r,g,b]=rgb(o.c),k=31+.44*fade*(.5+.5*o.power),i=m.data.length/12;
   m.data.push(x-ax-bx,y-ay-by,z-az-bz,n[0],n[1],n[2],r,g,b,k,0,0);
   m.data.push(x+ax-bx,y+ay-by,z+az-bz,n[0],n[1],n[2],r,g,b,k,1,0);
   m.data.push(x+ax+bx,y+ay+by,z+az+bz,n[0],n[1],n[2],r,g,b,k,1,1);
   m.data.push(x-ax+bx,y-ay+by,z-az+bz,n[0],n[1],n[2],r,g,b,k,0,1);
   m.indices.push(i,i+1,i+2,i,i+2,i+3)
 }
 for(let i=0;i<smokeSort.length;i++)smokePool[i].p=null;
 if(!m.indices.length)return;
 if(smokeGpu!==gpu){smokeGpu=gpu;smokeMesh=null}
 if(typeof gpu.updateDynamic==='function')smokeMesh=gpu.updateDynamic(m,smokeMesh);
 else{if(smokeMesh)gpu.remove(smokeMesh);smokeMesh=gpu.upload(m)}
 const g=gpu.gl;transparentBlend(g);
 gpu.draw(smokeMesh);endTransparent(g)
}
const haloCache=new Map();
function halo(x,y,r,col,power){
 if(r<.5||!Number.isFinite(r))return;
 let c=haloCache.get(col);
 if(!c){
   c=document.createElement('canvas');c.width=c.height=96;let b=c.getContext('2d'),grad=b.createRadialGradient(48,48,0,48,48,48);
   grad.addColorStop(0,'#'+col+'ed');grad.addColorStop(.17,'#'+col+'94');grad.addColorStop(.54,'#'+col+'27');grad.addColorStop(1,'#'+col+'00');
   b.fillStyle=grad;b.fillRect(0,0,96,96);haloCache.set(col,c);
 }
 brush.globalAlpha=clamp(power);brush.drawImage(c,x-r,y-r,2*r,2*r)
}
// All emitter glows share the regular WebGL depth buffer. A mesh at
// the light's world position cannot be painted across a nearer opaque object.
let glowMesh=null,glowGpu=null,fireflySeeds=null;
function firefliesAt(time,quality=0){
 if(!fireflySeeds){
   const r=rng(943812);fireflySeeds=Array.from({length:132},(_,i)=>{
     const a=r()*TAU,d=6+fireflyGrove.r*.90*sqrt(r()),x=fireflyGrove.x+cos(a)*d,z=fireflyGrove.z+sin(a)*d;
     return {x,z,y:visualGround(x,z)+.45+r()*2.1,p:r()*TAU,f:.35+r()*.48,amp:.30+r()*.65,blink:.49+r()*.68}
   }).filter(o=>surface(o.x,o.z)===2&&!waterDepth(o.x,o.z))
 }
 return fireflySeeds.slice(0,quality>=2?38:88).map(o=>{
   const t=time*o.f+o.p,blink=.12+.88*clamp(.5+.5*sin(time*o.blink+o.p))**3;
   return {p:[o.x+sin(t)*o.amp,o.y+sin(t*.86+o.p)*.36,o.z+cos(t*.76)*o.amp],power:blink}
 })
}
function racerNeonMesh(m,v){
 const neon=neonHex(v.tune);if(!neon||v.air>.35||v.flip||v.crashed||v.wreck)return;
 const R=(s,f)=>{const x=v.x+cos(v.a)*s*1.48+sin(v.a)*f*2.14,z=v.z+sin(v.a)*s*1.48-cos(v.a)*f*2.14;
 return [x,trackHeight(x,z,v.y)+.026,z]};
 const n=effectiveBudget()>=2?2:3,grid=Array.from({length:n+1},(_,i)=>Array.from({length:n+1},(_,j)=>R(i*2/n-1,j*2/n-1)));
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){const uv=[i/n,j/n,(i+1)/n,j/n,(i+1)/n,(j+1)/n,i/n,(j+1)/n];m.quad(grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1],neon,21,uv)}
}
// The figure is a single depth-tested world-space cutout, not a HUD overlay.
 // It appears at the forest shrine from midnight until 03:00. Slow approach
 // reveals it; crossing the courtyard makes the apparition dissolve.
 function spiritAt(time=elapsedSim,hour=weatherState.hour,viewer=player){
   hour=wrap(hour,24);const shrine=spiritShrine;
   const x=shrine.x+sin(shrine.a)*2.5,z=shrine.z-cos(shrine.a)*2.5;
   const d=hypot(viewer.x-x,viewer.z-z);
   const nocturnal=hour<3.2?smooth(3.2,2.75,hour):hour>23.85?smooth(23.85,24,hour):0;
   const power=nocturnal*smooth(70,32,d)*smooth(5,13,d)*(.88+.12*sin(time*.81));
   return {p:[x+.18*sin(time*.55),visualGround(x,z)+1.35+.09*sin(time*.92),z],power}
 }
 function spiritMesh(m,cam,right,emit){
   const s=spiritAt();if(s.power<.015)return;
   if(hypot(cam.eye[0]-s.p[0],cam.eye[2]-s.p[2])>82)return;
   const P=(x,y)=>[s.p[0]+right[0]*x,s.p[1]+y,s.p[2]+right[2]*x];
   m.quad(P(-.93,-1.22),P(.93,-1.22),P(.93,1.30),P(-.93,1.30),'c5faff',80+.45*s.power,[0,0,1,0,1,1,0,1]);
   emit([s.p[0],s.p[1]-.9,s.p[2]],'7cc2e7',1.3,s.power*.23,90,.002)
 }
 // Emit a small, bounded set of world-space sparks using the existing
 // depth-tested transparent renderer. No additional textures/shaders.
 function festivalSparks(show,budget,emit){
   if(!show)return;
   const count=budget>=2?18:budget===1?30:44;
   for(const b of show.bursts){
     const t=show.age-b.start;
     if(t<0||t>5.1)continue;
     if(t<1.35){
       for(let i=0;i<5;i++){
         const k=clamp((t-i*.075)/1.35),y=mix(b.base+3,b.y,1-(1-k)**1.4);
         if(k>0)emit([b.x,y,b.z],i?'ffb24d':'fff4cd',i?1.3-i*.12:1.75,1-i*.17,700,.001);
       }
       continue
     }
     const age=t-1.35;
     if(age<.16)emit([b.x,b.y,b.z],'fff2b9',4.2,1-age/.16,700,.001);
     for(let j=0;j<count;j++){
       const p=b.sparks[floor(j*b.sparks.length/count)],fade=1-clamp(age/p.life);
       if(fade<=0)continue;
       const pos=a=>{const drag=(1-Math.exp(-a*.62))/.62;return [b.x+p.vx*drag,b.y+p.vy*drag-(b.gold?3.4:2.6)*a*a,b.z+p.vz*drag]};
       const power=fade*(.72+.28*sin(age*12+p.phase)**2);
       emit(pos(age),p.color,b.gold?2.05:1.65,power,700,.001);
       if(budget<3&&age>.10)emit(pos(max(0,age-.12)),p.color,1.12,power*.48,700,.001);
     }
   }
 }
 function buildWorldGlow(cam,shop,m=new Mesh()){
 const sky=daylight(),forward=norm(vsub(cam.target,cam.eye)),right=norm(cross(forward,up)),vertical=norm(cross(right,forward));
 const emit=(p,c,r,power,limit=150,bias=.045,material=41)=>{
   if(power<.025||!p.every(Number.isFinite))return;
   const q=project(gpu.vp,p);if(!q||q[2]>limit||q[2]<.45||q[0]<-.20||q[0]>1.2||q[1]<-.20||q[1]>1.2)return;
   const center=p.map((n,k)=>n-forward[k]*min(bias,q[2]*.04));
   const radius=min(r*2*Math.tan(cam.fov/2),q[2]*.32);
   if(radius<.009)return;
   const point=(a,b)=>center.map((n,k)=>n+radius*(a*right[k]+b*vertical[k]));
   m.quad(point(-1,-1),point(1,-1),point(1,1),point(-1,1),c,material+.45*clamp(power));
 };
 if(!shop){
   const dark=max(.52*sky.night+.25*sky.dusk,tunnelAt(player.x,player.z)*.7,parkingCover(player.x,player.z,player.y)?.72:0);
   if(dark>.035){
     // Mobile/performance mode reduces the draw distance, not depth accuracy.
     const range=effectiveBudget()>=2?70:108;
     for(const l of lampList)if(!l.owner?.broken)emit(l.p,l.c,l.r,dark,range,.075);
   }
   if(helicopter){
     const h=helicopter;
     const hf=matrix(h.x,h.y,h.z,h.a,1.15),blink=sin(wall*5.6)>.70;
     emit(transform(hf,[0,-.79,-1.13]),'dceeff',1.0,Math.max(.25,dark),380,.035);
     emit(transform(hf,[-1.15,-.11,.18]),'ff3050',.66,.35+.50*dark,380,.025);
     emit(transform(hf,[1.15,-.11,.18]),'53ff98',.66,.35+.50*dark,380,.025);
     if(blink)emit(transform(hf,[0,.92,5.42]),'fff1da',1.2,.92,400,.03);
     if(h.aim&&h.beamClear&&dark>.08){
       emit([h.aim.x,h.aim.y+.08,h.aim.z],'bed8ff',3.1,dark*.08,150,.005);
       const from=transform(hf,[0,-.79,-1.13]),to=[h.aim.x,h.aim.y,h.aim.z],axis=vsub(to,from),len=hypot(...axis);
       if(len>3&&len<150){
         const side=norm(cross(axis,vsub(cam.eye,from))),radius=min(11,len*.147);
         const P=(t,k)=>from.map((v,i)=>v+axis[i]*t+side[i]*k*mix(.30,radius,t));
         const alpha=(.035+.09*(weatherState.fog||0))*dark*(h.lampPower||0);
         m.quad(P(0,-1),P(0,1),P(1,1),P(1,-1),'bcdfff',75+.45*alpha,[0,0,1,0,1,1,0,1])
       }
     }
   }
   if(sky.night>.18&&hypot(cam.eye[0]-fireflyGrove.x,cam.eye[2]-fireflyGrove.z)<95&&(weatherState.snow||0)<.25&&(weatherState.rain||0)<.36){
     const winter=weights()[3],time=elapsedSim;
     if(winter<.72)for(const f of firefliesAt(time,effectiveBudget())){const power=f.power*sky.night*(1-winter);emit(f.p,'b9ff61',.24+.26*power,power,95,.008);emit(f.p,'fffbb7',.075+.025*power,min(1,power*1.35),95,.006)}
   }
   if(sky.night>.65)spiritMesh(m,cam,right,emit);
   if(festivalShow&&sky.night>.65)festivalSparks(festivalShow,effectiveBudget(),emit);
   for(const v of opponents)if(v.streetRacer&&dist2(v,player)<(effectiveBudget()>=2?40:68))racerNeonMesh(m,v);
   if(dark>.035)for(const q of headlightDust)emit(q.p,'f3efdf',q.r,q.alpha,66,.004,45);
   for(const v of opponents)if(dist2(v,player)<130)carGlow(v,emit,cam);
   if(!cam.hide)carGlow(player,emit,cam);
   for(const q of glints){
     const k=clamp(1-q.t/q.l);
     emit(q.p,q.c,.085,.78*k,75,.008);
     emit(q.prev,q.c,.039,.37*k,75,.008)
   }
   for(const q of exhaustFlashes){
     const k=1-q.t/q.l,r=q.size;
     emit(q.p,q.boost?'32bbff':'ffb347',.32*r,.95*k,80,.012);
     emit(q.p.map((n,i)=>mix(n,q.end[i],.48)),q.boost?'d9f7ff':'ffe4a0',.18*r,k,80,.012);
     emit(q.end,q.boost?'8153ff':'ff4e13',.24*r,k*.8,80,.012)
   }
 }else carGlow(garageView,emit,cam);
 return m
}
function carGlow(v,emit,cam){
 if(v.finished||v.wreck)return;
 if(v.truck){const a=npcLampAnchors(v),night=max(daylight().night,tunnelAt(v.x,v.z)),rear=-cos(v.a-atan2(cam.eye[0]-v.x,v.z-cam.eye[2]));for(const l of a.lights){if(rear<-.20)emit(l.head,"e2efff",.45,.16+night*.74,120,.014);else if(rear>.13)emit(l.tail,"ff1f3d",.33,.44+night*.45,100,.016)}return}
 if(!v.frame||!v.body)return;
 const anchors=vehicleLightAnchors(v,v.body,v.frame),night=max(daylight().night,v.showroom?0:tunnelAt(v.x,v.z),parkingCover(v.x,v.z,v.y)?.72:0),eye=cam.eye,a=atan2(eye[0]-v.x,v.z-eye[2]),rear=-cos(v.a-a);
 for(const side of [-1,1]){
   const anchor=anchors.lights[side<0?0:1];
   if(typeof signalLit==='function'&&signalLit(v,side)){
     const i=side<0?0:1,front=v.body.lampAnchors?.[i]||[side*.61,.62,v.body.nose-.05],tail=v.body.tailAnchors?.[i]||[side*.64,.7,v.body.tail+.07];
     const f=vehicleAnchor(v,[front[0]+side*.105,front[1],front[2]-.035]),t=vehicleAnchor(v,[tail[0]+side*.105,tail[1],tail[2]+.035]);
     const light=(p,strength)=>{emit(p,'ff991f',.39,.93*strength,100,.010);emit(p,'ffbd43',.13,strength,100,.009)};
     if(rear<.2)light(f,anchor.strength);if(rear>-.2)light(t,anchor.backStrength)
   }
   if(rear>.12){
     for(const e of anchors.rearEmitters)if(e.side===side)emit(e.p,'ff163e',e.size*(1.25+v.braking*.45),(.52+night*.52+v.braking*.40)*rear*e.strength*min(1,e.weight+.25),120,.008);
   }else if(rear<-.23){
     const color=lampColor(v.tune).map(c=>round(clamp(c)*255).toString(16).padStart(2,'0')).join('');
     for(const e of anchors.frontEmitters)if(e.side===side)emit(e.p,color,e.size*1.35,(night*.78+.11)*e.strength*min(1,e.weight+.25),120,.008)
   }
   if((v.boostVisual||0)>.05){
     const k=v.boostVisual,ex=exhaustDimensions(bodyId(v),exhaustTune(v)),reach=.84+.10*sin(wall*31+side),p=vehicleAnchor(v,[side*(ex.x+ex.dx*.04),ex.y,ex.z+ex.dz*.04]),q=vehicleAnchor(v,[side*(ex.x+ex.dx*reach),ex.y+.04,ex.z+ex.dz*reach]);
     // Side flames show from every angle on which their own flank is visible.
     if(ex.side?side*sin(v.a-a)<.35:rear>.12){
       emit(p,'27baff',.33,.86*k,80,.015);emit(q,'7746ff',.31,.48*k,80,.012);
       emit(p.map((n,i)=>mix(n,q[i],.34)),'d6f8ff',.19,.86*k,80,.012)
     }
   }
   if(v.police&&!v.patrol)emit(policeBeaconAnchor(v,side,v.frame),side>0?'ff1245':'206aff',1.4,policeBeaconPulse(side),150,.035)
 }
}
// Crossed volumetric jet ribbons in world coordinates. All emitters reuse
// one streaming mesh; the additive pass respects opaque scene depth.
let boostGpu=null,boostMesh=null;
function buildBoostJets(vehicles,at=wall,m=new Mesh()){
 const budget=effectiveBudget(),segments=budget>=2?4:7;
 for(const v of vehicles){
   const k=v.boostVisual||0;
   if(k<.025||!v.frame||v.wreck||v.finished||v.truck)continue;
   const ex=exhaustDimensions(bodyId(v),exhaustTune(v)),speed=clamp(v.speed/58);
   const len=(1.0+.93*speed)*ex.size*(.55+.45*k);
   for(const side of [-1,1]){
     const pulse=.92+.08*sin(at*38+side*.65),root=deformVehiclePoint([side*(ex.x+ex.dx*.045),ex.y,ex.z+ex.dz*.045],v.damage||0,damageZones(v));
     for(const [scale,reach,color,opacity] of [[1.0,1.0,'5538ff',.54],[.68,.80,'168fff',.90],[.28,.52,'e5faff',.98]]){
       const L=len*reach*pulse,r=ex.size*.14*scale;
       for(let plane=0;plane<2;plane++){
         const angle=plane*PI/2+.28*sin(at*9);
         const p=(t,sign)=>{
           const spread=r*(.72+.50*sin(t*PI))*(1-t*.95),bend=sin(at*26-t*8+side)*.035*t;
           const across=cos(angle)*spread*sign+bend;
           return transform(v.frame,[root[0]+across*ex.dz+side*ex.dx*L*t,root[1]+sin(angle)*spread*sign+.028*t,root[2]-side*across*ex.dx+ex.dz*L*t])
         };
         for(let i=0;i<segments;i++){
           const t=i/segments,u=(i+1)/segments;
           m.quad(p(t,-1),p(t,1),p(u,1),p(u,-1),color,57+.45*clamp(k*opacity),[0,t,1,t,1,u,0,u])
         }
       }
     }
   }
 }
 return m
}
function drawBoostJets(cam){
 if(!gpu||gpu.fallback)return;
 const active=[player,...opponents.filter(v=>v.boostVisual>.025&&dist2(v,player)<55)].slice(0,effectiveBudget()>=2?2:5);
 const m=buildBoostJets(active,wall,effectMesh("boost"));if(!m.indices.length)return;
 if(boostGpu!==gpu){boostGpu=gpu;boostMesh=null}
 if(gpu.updateDynamic)boostMesh=gpu.updateDynamic(m,boostMesh);
 else {if(boostMesh)gpu.remove(boostMesh);boostMesh=m.build()}
 const g=gpu.gl;g.enable(g.DEPTH_TEST);transparentBlend(g,'add');gpu.draw(boostMesh);endTransparent(g)
}
function drawWorldLights(cam,shop){
 if(!gpu||gpu.fallback)return;
 const m=buildWorldGlow(cam,shop,effectMesh("glow"));if(!m.indices.length)return;
 if(glowGpu!==gpu){glowGpu=gpu;glowMesh=null}
 if(typeof gpu.updateDynamic==='function')glowMesh=gpu.updateDynamic(m,glowMesh);
 else{if(glowMesh)gpu.remove(glowMesh);glowMesh=m.build()}
 const g=gpu.gl;
 g.enable(g.DEPTH_TEST);transparentBlend(g,'add');
 gpu.draw(glowMesh);
 endTransparent(g)
}
let rainMesh=null,rainGPU=null,rainMeshAt=-99,rainClock=null,rainTime=0,rainDriftX=0,rainDriftZ=0,rainCamera=null,rainObserver=[0,0,0];
let washMesh=null,washGPU=null,washDrawAt=-99;
function drawWashSpray(cam){
 if(!gpu||gpu.fallback)return;
 const q=washShops.find(w=>dist2(w,player)<18&&hypot(cam.eye[0]-w.x,cam.eye[2]-w.z)<34);
 if(!q||!player.washing)return;
 if(washGPU!==gpu||!washMesh||stage!=='photo'&&wall-washDrawAt>=.016){
   const m=effectMesh("wash"),r=rng(2842),forward=norm(vsub(cam.target,cam.eye)),right=norm(cross(forward,up)),n=effectiveBudget()>=2?56:144;
   for(let j=0;j<n;j++){
     const f=(r()-.5)*14,phase=r(),side=(r()-.5)*7.1,fall=wrap(phase-wall*(1.8+r()),1);
     const x=q.x+sin(q.a)*f+cos(q.a)*side,z=q.z-cos(q.a)*f+sin(q.a)*side;
     const y=driveHeight(x,z)+.18+fall*3.85,w=.012+r()*.015,L=.24+r()*.37,P=[x,y,z],Q=[x+.06,y+L,z-.06];
     const pt=(v,k)=>[v[0]+right[0]*w*k,v[1]+right[1]*w*k,v[2]+right[2]*w*k];
     m.quad(pt(P,-1),pt(P,1),pt(Q,1),pt(Q,-1),[.67,.86,.99],48+.45*.72)
   }
   if(washGPU!==gpu){washGPU=gpu;washMesh=null}
   if(!gpu.updateDynamic&&washMesh)gpu.remove(washMesh);
   washMesh=gpu.updateDynamic?gpu.updateDynamic(m,washMesh):m.build();washDrawAt=wall
 }
 const g=gpu.gl;transparentBlend(g);gpu.draw(washMesh);endTransparent(g)
}
function drawWaterDrops(cam){
 if(!waterDrops.length||!gpu||gpu.fallback)return;
 const m=effectMesh("drops"),right=norm(cross(norm(vsub(cam.target,cam.eye)),up));
 for(const d of waterDrops){
   const p=d.p,fade=clamp(1-d.t/d.l),r=.022+.019*fade,q=[p[0]-d.vx*.035,p[1]-d.vy*.035,p[2]-d.vz*.035],pt=(v,i)=>[v[0]+right[0]*i*r,v[1]+right[1]*i*r,v[2]+right[2]*i*r];
   m.quad(pt(p,-1),pt(p,1),pt(q,1),pt(q,-1),'c7e7fa',48+.45*fade*.80)
 }
 if(waterDropGPU!==gpu){waterDropGPU=gpu;waterDropMesh=null}
 if(!gpu.updateDynamic&&waterDropMesh)gpu.remove(waterDropMesh);
 waterDropMesh=gpu.updateDynamic?gpu.updateDynamic(m,waterDropMesh):m.build();
 const g=gpu.gl;transparentBlend(g);gpu.draw(waterDropMesh);endTransparent(g)
}
// Real movement of the observation point, not the car's nose direction.
// In a drift or reverse the precipitation therefore tilts the correct way.
function precipitationObserver(v){
 const vx=Number.isFinite(v.vx)?v.vx:sin(v.a||0)*(v.speed||0);
 const vz=Number.isFinite(v.vz)?v.vz:-cos(v.a||0)*(v.speed||0);
 const f=min(1,110/max(1,hypot(vx,vz)));
 return [vx*f,clamp(v.vy||0,-16,16),vz*f]
}
// A periodic world volume. When the camera moves, only particles crossing
// the outer boundary recycle; those ahead of the car really approach it.
// The extra length is an exposure streak along the relative air velocity.
function precipitationParticle(seed,eye,time,flow,observer,snow,wind){
 const [sx,sz,sy,phase]=seed,span=46,vertical=20;
 const centerY=eye[1]+5,wrapWorld=(v,c,period)=>c+wrap(v-c+period*.5,period)-period*.5;
 const fall=snow?1.35+phase*2.6:11+phase*8.5;
 const p=[wrapWorld(sx*span+flow[0],eye[0],span),
          wrapWorld(sy*vertical-time*fall,centerY,vertical),
          wrapWorld(sz*span+flow[1],eye[2],span)];
 const vel=[wind[0]-observer[0],-fall-observer[1],wind[1]-observer[2]],speed=hypot(...vel);
 const len=clamp(speed*(snow?.033+.013*phase:.040+.018*phase),snow?.07:.30,snow?1.35:2.05);
 const q=p.map((v,i)=>v-vel[i]*len/max(.01,speed));
 // Fade around the torus edges and very close to the near clip plane.
 const d=hypot(...vsub(p,eye)),edge=max(abs(p[0]-eye[0]),abs(p[2]-eye[2]));
 const fade=smooth(.30,1.3,d)*(1-smooth(17.5,23,edge))*(1-smooth(7.0,10,abs(p[1]-centerY)));
 return {p,q,vel,len,fade,snow,phase,half:snow?.039+phase*.049:.012+phase*.013}
}
function makePrecipitationMesh(cam,observer,clock,flow,weather,wind,m=effectMesh("rain")){
 const snowAmount=weather.snow||0,rainAmount=weather.rain||0,amount=max(snowAmount,rainAmount),snowRatio=snowAmount/max(.001,snowAmount+rainAmount);
 const forward=norm(vsub(cam.target,cam.eye)),right=norm(cross(forward,up)),n=floor((effectiveBudget()>=2?175:profile.quality>=2?710:385)*amount),random=rng(92831);
 for(let i=0;i<n;i++){
   const seed=[random(),random(),random(),random()],snow=random()<snowRatio;
   const drop=precipitationParticle(seed,cam.eye,clock,flow,observer,snow,wind),{p,q,phase,fade,half}=drop;
   if(fade<.02||vdot(vsub(p,cam.eye),forward)<.16||p[1]<height(p[0],p[2])+.10)continue;
   // Dirt and snow are not rebased on the camera or the terrain every
   // frame. The actual world depth still hides particles behind objects.
   const axis=vsub(q,p),ray=vsub(p,cam.eye),side=cross(ray,axis),tangent=hypot(...side)>.0001?norm(side):right;
   const c=snow?[.91,.95,1]:[.65,.78,.94],pt=(v,k)=>v.map((x,j)=>x+tangent[j]*half*k);
   m.quad(pt(p,-1),pt(p,1),pt(q,1),pt(q,-1),c,48+.45*(.30+amount*.49)*fade);
   if(!snow&&i%3===0&&rainAmount>.58){
     const x=p[0],z=p[2];
     if(hypot(x-player.x,z-player.z)<19&&!overheadCover(x,z,player.y)){
       const t=wrap(phase+clock*1.8,1),h=driveHeight(x,z,player.y)+.19,sz=.045+.22*t;
       m.quad([x-sz,h,z-sz],[x+sz,h,z-sz],[x+sz,h,z+sz],[x-sz,h,z+sz],'bddef5',41+.45*(1-t)*.47)
     }
   }
 }
 return m
}
function drawRain(cam){
 drawWashSpray(cam);drawWaterDrops(cam);
 const amount=max(weatherState.rain||0,weatherState.snow||0),gust=(weatherState.wind||0)*(.73+.27*sin(wall*.48));
 if(amount<.035||(cam.eye[1]-height(cam.eye[0],cam.eye[2])<6.5&&overheadCover(cam.eye[0],cam.eye[2],cam.eye[1]))||!gpu||gpu.fallback){rainClock=wall;rainMeshAt=-99;return}
 const forward=norm(vsub(cam.target,cam.eye));
 const moved=!rainCamera||hypot(...vsub(cam.eye,rainCamera.eye))>.25||vdot(forward,rainCamera.forward)<.997;
 const photo=stage==='photo',update=rainGPU!==gpu||!rainMesh||(!photo&&(!highRefresh()||wall-rainMeshAt>=1/60-.001))||(photo&&moved);
 if(update){
   const dt=photo?0:clamp(wall-(rainClock??wall),0,.12),wind=[-.60-gust*6.2,.24+gust*1.7];
   rainClock=wall;rainTime+=dt;rainDriftX+=wind[0]*dt;rainDriftZ+=wind[1]*dt;
   if(!photo)rainObserver=precipitationObserver(player);
   const m=makePrecipitationMesh(cam,rainObserver,rainTime,[rainDriftX,rainDriftZ],weatherState,wind);
   if(rainGPU!==gpu){rainGPU=gpu;rainMesh=null}
   if(!gpu.updateDynamic&&rainMesh)gpu.remove(rainMesh);
   rainMesh=m.indices.length?(gpu.updateDynamic?gpu.updateDynamic(m,rainMesh):m.build()):null;rainMeshAt=wall;
   rainCamera={eye:[...cam.eye],forward};
 }
 if(!rainMesh)return;
 const g=gpu.gl;transparentBlend(g);gpu.draw(rainMesh);endTransparent(g)
}
function overlays(cam,dt,shop){
 const b=brush;b.clearRect(0,0,width,heightPx);
 // Screen overlays contain only HUD/camera effects. In Canvas fallback,
 // omit unoccluded light halos rather than drawing through scenery.
 b.save();
 if(!shop){
   if(gpu.fallback)for(let o of debris){
     let q=project(gpu.vp,o.p);if(!q||q[2]<1)continue;
     const a=o.t/o.l;
     halo(q[0]*width,q[1]*heightPx,heightPx*o.r*(1+3.6*a)/q[2],o.c,.44*(1-a))
   }
   const k=max(player.boostVisual||0,smooth(65,88,player.speed)*.22);
   if(k>.025){
     // Stable peripheral streaks extend outwards, never across the car or road
     // centre. No frame-random flickering or added full-screen blur.
     const count=effectiveBudget()>=2?11:20,travel=wall*(.72+.32*k);
     b.lineCap='round';
     for(let j=0;j<count;j++){
       const seed=(j*.61803398875)%1,a=seed*TAU+.11,phase=wrap(j*.369+travel,1);
       const dx=cos(a),dy=sin(a);if(abs(dx)<.24&&dy>0)continue;
       const r=.60+.54*phase,len=(.065+.16*k)*(.36+.64*phase),alpha=k*sin(phase*PI)*.20;
       const x=dx*width*.60,y=dy*heightPx*.61;
       b.globalAlpha=alpha;b.strokeStyle=j%3===0?'#b6a7ff':'#b6eaff';b.lineWidth=max(.8,min(1.7,heightPx/900));
       b.beginPath();b.moveTo(width*.5+x*(r-len),heightPx*.46+y*(r-len));b.lineTo(width*.5+x*r,heightPx*.46+y*r);b.stroke()
     }
   }
 }
 b.restore();
 if(shop)return;
 if(gpu.fallback&&weatherState.rain>.05&&tunnelAt(player.x,player.z)<.8){b.save();b.strokeStyle='rgba(195,223,249,.33)';b.lineWidth=1;for(let i=0;i<85*weatherState.rain;i++){const x=ash()*width,y=ash()*heightPx;b.beginPath();b.moveTo(x,y);b.lineTo(x-4,y+13);b.stroke()}b.restore()}
 if(cam.inside&&gpu.fallback)dash();
 if(race?.radarFlash>0){b.fillStyle='rgba(221,241,255,'+Math.min(.72,race.radarFlash*2.9)+')';b.fillRect(0,0,width,heightPx)}
 cinematicOverlay();
}
function cinematicOverlay(){
 const c=cinematic;if(!c||stage!=='drive'||!cinematicEnabled())return;
 const t=c.age/c.duration,k=smooth(0,.13,t)*(1-smooth(.76,1,t)),b=brush,h=heightPx,w=width,bar=h*.057*k;
 b.save();b.globalAlpha=k*.9;b.fillStyle='#090a11';b.fillRect(0,0,w,bar);b.fillRect(0,h-bar,w,bar);
 b.textAlign='center';b.textBaseline='middle';b.fillStyle='#e8f3ff';b.font='700 '+max(10,min(16,h*.022))+'px Inter, sans-serif';
 b.fillText(c.kind==='police'?'STREIFENWAGEN AUSSER GEFECHT':c.kind==='block'?'STRASSENSPERRE · ZEITLUPE':'KOLLISION · ZEITLUPE',w/2,h-bar*.53);
 b.restore();
}
function dash(){
 const b=brush,w=width,h=heightPx,C=cockpitLayout(player),seat=C.seat>0?.62:.38;
 b.save();
 const shade=b.createLinearGradient(0,h*.59,0,h);shade.addColorStop(0,'#464b54');shade.addColorStop(.17,'#252c36');shade.addColorStop(1,'#0b101c');
 b.fillStyle=shade;b.beginPath();b.moveTo(0,0);b.lineTo(.048*w,0);b.lineTo(.13*w,h*.72);
 b.quadraticCurveTo(w*.5,h*.65,.87*w,h*.72);b.lineTo(.952*w,0);b.lineTo(w,0);b.lineTo(w*.93,h*.85);
 b.lineTo(w,h);b.lineTo(0,h);b.lineTo(.07*w,h*.85);b.fill();
 b.strokeStyle='#6e7b8c';b.lineWidth=max(1,h*.003);b.beginPath();b.moveTo(.09*w,h*.81);b.quadraticCurveTo(w*.5,h*.73,.91*w,h*.81);b.stroke();
 const r=min(w*.105,h*.085),cy=h*.797;
 for(let k=0;k<2;k++){
   const x=seat*w+(k?1:-1)*r*1.1,v=k?clamp(player.rpm):clamp(player.speed*3.6/300);
   b.beginPath();b.arc(x,cy,r*1.04,0,TAU);b.fillStyle='#0c1723';b.fill();b.strokeStyle='#7b8f9c';b.lineWidth=max(1,r*.075);b.stroke();
   for(let i=0;i<=20;i++){const a=PI*.75+i/20*PI*1.5;b.strokeStyle=k&&i>17?'#f96347':'#a8d7e6';b.lineWidth=i%5===0?r*.038:r*.017;b.beginPath();b.moveTo(x+cos(a)*r*.76,cy+sin(a)*r*.76);b.lineTo(x+cos(a)*r*.91,cy+sin(a)*r*.91);b.stroke()}
   const angle=PI*.75+v*PI*1.5;b.strokeStyle='#ff764d';b.lineWidth=r*.05;b.beginPath();b.moveTo(x,cy);b.lineTo(x+cos(angle)*r*.73,cy+sin(angle)*r*.73);b.stroke();
   b.textAlign='center';b.font='700 '+max(9,r*.25)+'px sans-serif';b.fillStyle='#c1e7f4';b.fillText(k?round(player.rpm*8)+'k':round(player.speed*3.6),x,cy+r*.46)
 }
 b.textAlign='center';b.font='700 '+max(10,h*.022)+'px sans-serif';b.fillStyle='#9ae9f4';b.fillText(player.gear<0?'R':String(player.gear),seat*w,cy+r*.9);
 b.lineCap='round';b.translate(w*seat,h*.965);const rad=min(w*.235,h*.18);
 b.rotate(-player.steer*1.95);
 b.beginPath();b.arc(0,0,rad,0,TAU);b.strokeStyle='#070b12';b.lineWidth=.21*rad;b.stroke();
 b.strokeStyle='#3b424a';b.lineWidth=.14*rad;b.stroke();
 for(const a of [PI*.05,PI*.95,PI*.5]){b.strokeStyle='#7c8a9a';b.lineWidth=rad*.11;b.beginPath();b.moveTo(cos(a)*rad*.19,sin(a)*rad*.19);b.lineTo(cos(a)*rad*.89,sin(a)*rad*.89);b.stroke()}
 b.beginPath();b.ellipse(0,0,rad*.34,rad*.27,0,0,TAU);b.fillStyle='#161d27';b.fill();
 b.fillStyle='#ed8b51';b.fillRect(-.041*rad,-1.09*rad,.082*rad,.175*rad);b.restore()
}
// Navigation follows the existing road network instead of drawing a straight
// line across mountains. Graph cells keep junction construction inexpensive.
let navGraph=null,navMemo=null;
function buildMotorwayNav(nodes,directed){
 const streets=nodes.length,add=(r,s,lat=0)=>{
   const p=r.at(s,lat);nodes.push({x:p.x,z:p.z,y:bridgeDeckHeight(r.bridge,p.s,p.x,p.z),road:r.id,s:p.s,lat,edges:[]});return nodes.length-1
 };
 const lanes=new Map(),n=Math.ceil(ringway.length/10);
 for(const dir of [-1,1]){
   const list=[];for(let i=0;i<n;i++)list.push(add(ringway,i/n*ringway.length,-dir*5.95));
   for(let i=0;i<n;i++)directed(list[i],list[wrap(i+dir,n)]);lanes.set(dir,list)
 }
 const ringNode=(s,dir)=>lanes.get(dir)[wrap(round(s/ringway.length*n),n)];
 for(const r of slipRoads){
   const count=Math.ceil(r.length/10),list=[];
   for(let i=0;i<=count;i++){list.push(add(r,i/count*r.length));if(i)directed(list[i-1],list[i])}
   const exit=r.slip==='exit',street=exit?list.at(-1):list[0],merge=exit?r.points[0].ringS:r.points.at(-1).ringS;
   if(exit)directed(ringNode(merge-r.travelDir*6,r.travelDir),list[0]);else directed(list.at(-1),ringNode(merge+r.travelDir*6,r.travelDir));
   for(let i=0;i<streets;i++)if(dist2(nodes[i],nodes[street])<12&&abs(nodes[i].y-nodes[street].y)<2.5){if(exit)directed(street,i);else directed(i,street)}
 }
}
function buildNavGraph(){
 const nodes=[],grid=new Map(),byRoad=new Map(),key=(x,z)=>floor(x/16)+','+floor(z/16);
 const directed=(a,b)=>{if(a!==b)nodes[a].edges.push([b,dist2(nodes[a],nodes[b])])};
 const link=(a,b)=>{directed(a,b);directed(b,a)};
 for(const r of roads){
   if(r.motorway||r.slip)continue;
   let prev=-1,first=-1,n=Math.ceil(r.length/10),list=[];byRoad.set(r,list);
   for(let i=0;i<=n;i++){
     const p=r.at(i/n*r.length);
     // Never connect a straight route across a central island.
     if(roundaboutAt(p.x,p.z)){prev=-1;continue}
     const idx=nodes.length;nodes.push({x:p.x,z:p.z,y:r.bridge&&p.s>=r.bridge.start&&p.s<=r.bridge.end?bridgeDeckHeight(r.bridge,p.s,p.x,p.z):height(p.x,p.z),road:r.id,s:p.s,edges:[]});list.push(idx);
     if(first<0)first=idx;if(prev>=0)link(prev,idx);prev=idx;
     const ix=floor(p.x/16),iz=floor(p.z/16);
     for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const j of grid.get((ix+a)+','+(iz+b))||[]){
       if(nodes[j].road!==r.id&&dist2(nodes[j],p)<9.2&&abs(nodes[j].y-nodes[idx].y)<1.8)link(idx,j)
     }
     const k=key(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(idx)
   }
   if(r.closed&&prev!==first&&prev>=0&&first>=0)link(prev,first)
 }
 buildMotorwayNav(nodes,directed);
 // Explicit clockwise ring graph with incoming/outgoing connectors.
 for(const q of roundabouts){
   const n=40,base=nodes.length;
   for(let i=0;i<n;i++){const p=roundPoint(q,i/n*TAU);nodes.push({x:p.x,z:p.z,road:-1,round:q.name,edges:[]})}
   for(let i=0;i<n;i++)directed(base+i,base+(i+1)%n);
   const at=a=>base+wrap(round(a/TAU*n),n);
   for(const t of [...q.turns,...q.ends]){
     const list=byRoad.get(t.r),select=s=>list.reduce((a,b)=>abs(nodes[a].s-s)<abs(nodes[b].s-s)?a:b);
     const entry=select(t.startS),exit=select(t.endS),inNode=at(t.entryA),outNode=at(t.exitA);
     // Extra connector samples keep the GPS line over the asphalt.
     let last=entry;
     for(let i=3;i<t.enter.length-1;i+=4){const p=t.enter[i],idx=nodes.length;nodes.push({x:p.x,z:p.z,road:-1,edges:[]});directed(last,idx);last=idx}
     directed(last,inNode);last=outNode;
     for(let i=3;i<t.leave.length-1;i+=4){const p=t.leave[i],idx=nodes.length;nodes.push({x:p.x,z:p.z,road:-1,edges:[]});directed(last,idx);last=idx}
     directed(last,exit)
   }
 }
 return nodes
}
function navigationPath(from,to){
 const nodes=navGraph||(navGraph=buildNavGraph()),nearestId=p=>{
   let best=-1,d=Infinity;for(let i=0;i<nodes.length;i++){const q=hypot(dist2(p,nodes[i]),Number.isFinite(p.y)&&Number.isFinite(nodes[i].y)?(p.y-nodes[i].y)*1.8:0);if(q<d){best=i;d=q}}return best
 };
 const start=nearestId(from),dest=nearestId(to);if(start<0||dest<0)return [];
 const cost=new Float64Array(nodes.length);cost.fill(Infinity);cost[start]=0;
 const prev=new Int32Array(nodes.length);prev.fill(-1);const heap=[];
 const push=(v,p)=>{let i=heap.length;heap.push([v,p]);while(i>0){const j=(i-1)>>1;if(heap[j][1]<=p)break;heap[i]=heap[j];i=j}heap[i]=[v,p]};
 const pop=()=>{const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][1]<heap[j][1])j++;if(heap[j][1]>=last[1])break;heap[i]=heap[j];i=j}heap[i]=last}return first};
 push(start,dist2(nodes[start],nodes[dest]));
 while(heap.length){const [i,p]=pop();if(i===dest)break;if(p>cost[i]+dist2(nodes[i],nodes[dest])+.001)continue;
   for(const [j,w] of nodes[i].edges){let next=cost[i]+w;if(next+.001<cost[j]){cost[j]=next;prev[j]=i;push(j,next+dist2(nodes[j],nodes[dest]))}}
 }
 if(!Number.isFinite(cost[dest]))return [];
 const path=[];for(let i=dest;i!==-1;i=prev[i]){path.push(nodes[i]);if(i===start)break}
 return path.reverse().map(q=>({x:q.x,z:q.z,road:q.road,s:q.s,lat:q.lat,round:q.round}))
}
// Cache planned legs. Only the first leg is recomputed as the car moves.
let navLegCache=new Map();
function mapRoadTarget(q){
 const rd=nearest(q.x,q.z,-1,true);
 if(!rd.r)return null;
 const p=rd.r.at(rd.s);
 const ring=roundaboutAt(p.x,p.z);
 const at=ring?roundPoint(ring,atan2(q.z-ring.z,q.x-ring.x)):p;
 return {id:'road:'+round(at.x)+':'+round(at.z),name:rd.r.title,p:at,arrival:14};
}
function makeNavigationLeg(from,to){
 const roadPath=navigationPath(from,to),reachable=roadPath.length>0;
 const points=reachable?[{x:from.x,z:from.z},...roadPath,{x:to.x,z:to.z}]:[{x:from.x,z:from.z},{x:to.x,z:to.z}];
 let distance=0;for(let i=1;i<points.length;i++)distance+=dist2(points[i-1],points[i]);
 return {points,distance,reachable};
}
function navigationDistanceText(distance){return distance>=1000?(distance/1000).toFixed(1).replace('.',',')+' km':round(distance)+' m'}
function currentNavigation(){
 const stops=navigationStops();
 if(!stops.length){navMemo=null;navLegCache.clear();return null}
 const pin=stops[0],key=stops.map(q=>q.id).join('|');
 if(!navMemo||navMemo.key!==key||dist2(player,navMemo.start)>29||wall-navMemo.at>4){
   const legs=[makeNavigationLeg(player,pin.p)];
   for(let i=1;i<stops.length;i++){
     const k=stops[i-1].id+'>'+stops[i].id;
     if(!navLegCache.has(k)){if(navLegCache.size>=18)navLegCache.clear();navLegCache.set(k,makeNavigationLeg(stops[i-1].p,stops[i].p))}
     legs.push(navLegCache.get(k))
   }
   navMemo={key,id:pin.id,start:{x:player.x,z:player.z},at:wall,legs,points:legs[0].points,pin,stops,reachable:legs.every(l=>l.reachable),otherDistance:legs.slice(1).reduce((n,l)=>n+l.distance,0),progressAt:-Infinity};
 }
 // Nearest point on the first part of the route, then a lookahead for the
 // HUD arrow. No repeated graph searches at HUD/minimap refresh rate.
 if(wall-navMemo.progressAt>.10||!navMemo.next){
   const leg=navMemo.legs[0],path=leg.points;
   let best=Infinity,progress=0,travel=0,closest=0,tBest=0;
   for(let i=1;i<min(path.length,22);i++){
     const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,l=hypot(dx,dz);
     if(l<.001)continue;
     const t=clamp(((player.x-a.x)*dx+(player.z-a.z)*dz)/(l*l));
     const d=hypot(player.x-(a.x+t*dx),player.z-(a.z+t*dz));
     if(d<best){best=d;progress=travel+t*l;closest=i-1;tBest=t}
     travel+=l;
   }
   const activeDistance=max(0,leg.distance-progress)+min(150,Number.isFinite(best)?best:0);
   navMemo.distance=activeDistance+navMemo.otherDistance;navMemo.activeDistance=activeDistance;
   let next=path.at(-1),remaining=clamp(28+player.speed*.7,28,72);
   for(let i=closest+1;i<path.length;i++){
     const a=path[i-1],b=path[i],l=dist2(a,b),fraction=i===closest+1?tBest:0,available=l*(1-fraction);
     if(remaining<=available&&l>0){const t=fraction+remaining/l;next={x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)};break}remaining-=available;
   }
   navMemo.next=next;navMemo.closest=closest;navMemo.progressAt=wall;
 }
 return navMemo
}
// Refine the active GPS leg into world-space road samples. A* uses a sparse
// graph, so following the actual route spline between same-road nodes avoids
// cutting across hairpins. Ring connectors keep their original directed path.
const guidePathCache=new WeakMap();
function guidePath(leg){
 if(!leg?.reachable)return null;
 if(guidePathCache.has(leg))return guidePathCache.get(leg);
 const path=leg.points,points=[];let distance=0;
 const add=p=>{
   const prev=points.at(-1),d=prev?dist2(prev,p):0;if(prev&&d<.025)return;
   distance+=d;points.push({x:p.x,z:p.z,d:distance})
 };
 // The first point is the player's cached position, not necessarily on the
 // road. Begin on the road itself, never paint a shortcut through scenery.
 if(path.length<3)return null;
 add(path[1]);
 for(let i=2;i<path.length;i++){
   const a=path[i-1],b=path[i],length=dist2(a,b),r=a.road>=0&&a.road===b.road&&Number.isFinite(a.s+b.s)?roads[a.road]:null;
   if(i===path.length-1&&length>24)break;
   let ds=r?b.s-a.s:0;
   if(r?.closed&&abs(ds)>r.length*.5)ds-=sign(ds)*r.length;
   // Same-road graph links follow true spline geometry. All other short
   // segments include junction transitions and the selected destination.
   const steps=max(1,Math.ceil((r?abs(ds):length)/1.65));
   for(let j=1;j<=steps;j++){
     const f=j/steps;add(r?r.at(a.s+ds*f,mix(a.lat||0,b.lat||0,f)):{x:mix(a.x,b.x,f),z:mix(a.z,b.z,f)})
   }
   if(distance>245)break;
 }
 const result={points,length:distance};guidePathCache.set(leg,result);return result
}
function guideSample(path,d){
 const pts=path.points;if(!pts.length)return null;
 d=clamp(d,0,path.length);let lo=0,hi=pts.length-1;
 while(hi-lo>1){const m=(lo+hi)>>1;if(pts[m].d<d)lo=m;else hi=m}
 const a=pts[lo],b=pts[hi],t=clamp((d-a.d)/max(.0001,b.d-a.d));
 return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t)}
}
function guideProgress(path,v){
 let near=Infinity,progress=0;
 // Current route is replanned after 29 m, so no need to scan the full route
 // or mistakenly jump to a later parallel road / hairpin.
 for(let i=1;i<path.points.length;i++){
   const a=path.points[i-1],b=path.points[i];if(a.d>72)break;
   const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz,t=clamp(((v.x-a.x)*dx+(v.z-a.z)*dz)/max(.00001,l));
   const d=hypot(v.x-a.x-t*dx,v.z-a.z-t*dz);
   if(d<near){near=d;progress=mix(a.d,b.d,t)}
 }
 return progress
}
function guideHeight(x,z){
 // The skid/contact mesh knows the exact elevated airport and road surfaces.
 // Add a small bias above all nearby crossing roads (without levitating).
 let y=max(trackHeight(x,z),visualGround(x,z)+.065)+.028;
 if(!airportPaved(x,z)&&!rampSurface(x,z)&&!roundaboutAt(x,z,4)){
   for(const seg of roadGrid.get(gridKey(x,z))||[]){
     if(seg.r.airport)continue;const {p,dx,dz,inv,r}=seg;
     const t=clamp(((x-p.x)*dx+(z-p.z)*dz)*inv);
     if((x-p.x-dx*t)**2+(z-p.z-dz*t)**2<(r.width+.12)**2)
       y=max(y,visualGround(x,z)+(r.ground?.086:.122)+roadLift(r)+.045)
   }
 }
 return y
}
let navGuideState=null,navGuideMesh=null,navGuideGPU=null;
function releaseNavigationGuide(){
 if(navGuideMesh&&navGuideGPU&&!navGuideGPU.fallback)navGuideGPU.remove(navGuideMesh);
 navGuideMesh=null;navGuideGPU=null;navGuideState=null
}
function navigationGuide(v){
 if(profile.line===false||race?.index!==0||!navigationStops().length){if(navGuideState)releaseNavigationGuide();return null}
 const nav=currentNavigation(),leg=nav?.legs[0],path=guidePath(leg);
 if(!path||path.length<.5){if(navGuideState)releaseNavigationGuide();return null}
 const start=guideProgress(path,v),spacing=6.4,first=max(0,Math.ceil((start+2.6)/spacing)),speedBand=round(v.speed/3);
 if(navGuideState?.leg===leg&&navGuideState.first===first&&navGuideState.speedBand===speedBand)return navGuideState;
 const arrows=[],range=178,end=min(path.length-.25,start+range);
 for(let i=first;i*spacing<=end;i++){
   const d=i*spacing,p=guideSample(path,d),a=guideSample(path,d-1.6),b=guideSample(path,d+1.6);
   const heading=atan2(b.x-a.x,a.z-b.z);
   if(dist2(a,b)<.05)continue;
   // Suppress indications through off-road obstacles, but support dirt
   // rally routes, airport taxiways and both directions of travel.
   const paved=surface(p.x,p.z)!==2;
   if(!paved||solidPointBlocked(p.x,driveHeight(p.x,p.z)+.6,p.z,.3))continue;
   const later=guideSample(path,d+12),future=guideSample(path,d+24),curve=abs(angle(atan2(future.x-later.x,later.z-future.z)-heading));
   const targetSpeed=clamp(48/(1+curve*1.9),12,48)*(surface(p.x,p.z)===1?.84:1);
   const color=curve>.20&&v.speed>targetSpeed+5?'ff5263':curve>.20&&v.speed>targetSpeed-2?'ffc357':'52eaff';
   const f=(side,along)=>{
     const x=p.x+cos(heading)*side+sin(heading)*along,z=p.z+sin(heading)*side-cos(heading)*along;
     return [x,guideHeight(x,z),z]
   };
   // Bold cyan chevrons, shaped on the actual surface at each vertex.
   arrows.push({d,x:p.x,z:p.z,a:heading,color,faces:[
     [f(0,1.42),f(-1.02,.07),f(-1.02,-.64),f(0,.68)],
     [f(0,1.42),f(0,.68),f(1.02,-.64),f(1.02,.07)]
   ]});
 }
 navGuideState={leg,path,first,speedBand,arrows};return navGuideState
}
function navigationGuideGeometry(state){
 const m=new Mesh();if(!state)return m;
 for(const a of state.arrows)for(const face of a.faces)m.quad(...face,a.color,7);
 return m
}
function drawNavigationGuide(v){
 const prev=navGuideState,state=navigationGuide(v);if(!state)return;
 if(navGuideGPU!==gpu){if(navGuideMesh&&navGuideGPU&&!navGuideGPU.fallback)navGuideGPU.remove(navGuideMesh);navGuideMesh=null;navGuideGPU=gpu}
 if(prev!==state||!navGuideMesh){
   const m=navigationGuideGeometry(state);
   if(typeof gpu.updateDynamic==='function')navGuideMesh=gpu.updateDynamic(m,navGuideMesh);
   else {if(navGuideMesh)gpu.remove(navGuideMesh);navGuideMesh=m.indices.length?m.build():null}
 }
 if(navGuideMesh&&state.arrows.length)gpu.draw(navGuideMesh)
}
// Navigation appearance is independent of 3D lighting quality. Cache both
// topographic rasters lazily; the in-game clock selects the automatic theme.
const mapPalettes={
 day:{bg:'#dce5dc',grid:'#9cafa922',river:'#6ca6bd',lake:'#a5cfdf',lakeEdge:'#6ca6bd',ink:'#263f4a',halo:'#eef3ed',badge:'#f8fbf6',route:'#087b9c',routeLater:'#6282b2',routeCore:'#a0e7ed',routeCase:'#edf5f0',roadCase:'#a4b3ae',road:'#f5f6ef',highway:'#fff7dc',viaduct:'#f8efd1',gravel:'#c6b296',track:'#deab6b',access:'#e9eee5',building:'#b7c4c0',major:'#93a8a6',buildingEdge:'#8c9e9a',terrain:'#b3c6b0',tunnel:'#607b87',plaza:'#bfc8cb',panel:'#f0f5eff5',fade:'#e7efe5',sub:'#4f6a72',white:'#fcfdfb',accent:'#087b9c',service:'#11764f',water:'#176f9f',event:'#98611b',poi:'#7654a0',meet:'#a44985',snow:'#287d9b',report:'#8b469e',police:'#be344a',search:'#9b6619',patrol:'#316bc0',wreck:'#64757e'},
 night:{bg:'#101b27',grid:'#a6c5dc12',river:'#6195a8aa',lake:'#357e98b8',lakeEdge:'#86bfcbbb',ink:'#dbeef8',halo:'#101b27',badge:'#142635',route:'#4de8ff',routeLater:'#689cffb0',routeCore:'#c9faff',routeCase:'#071622',roadCase:'#0a1421',road:'#788d9e',highway:'#b0ccd9',viaduct:'#a1e0ff',gravel:'#a18b70',track:'#cfba85',access:'#728da4',building:'#65768f99',major:'#8196adbb',buildingEdge:'#9aadc36b',terrain:'#304e46',tunnel:'#203548',plaza:'#434c67',panel:'#0c1c2bf4',fade:'#091725',sub:'#a8bdce',white:'#e9faff',accent:'#67edff',service:'#7ee2b0',water:'#79c9f0',event:'#ffc477',poi:'#c7afff',meet:'#f7b0e4',snow:'#c0edff',report:'#e6a0ff',police:'#ff5972',search:'#ffcc71',patrol:'#77b1ff',wreck:'#a5adbb'}
};
function navigationTheme(mode=profile.mapTheme,hour=weatherState.hour){
 if(mode==='day'||mode==='night')return mode;
 const h=wrap(hour,24);return h>=6.25&&h<18.75?'day':'night'
}
const mapRelief={};
function mapReliefTexture(theme=navigationTheme()){
 if(mapRelief[theme]||typeof document.createElement!=='function')return mapRelief[theme]||null;
 try{
   const day=theme==='day',n=160,c=document.createElement('canvas');c.width=c.height=n;
   const g=c.getContext('2d'),image=g.createImageData(n,n);
   if(!image?.data)return null;
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){
     const wx=-MAP_EDGE+(x+.5)*(MAP_EDGE*2)/n,wz=-MAP_EDGE+(y+.5)*(MAP_EDGE*2)/n,h=height(wx,wz),s=height(wx+12,wz+12)-h;
     const city=town(wx,wz)?1:0,level=clamp(h/100),contour=(wrap(h,12)<1.3?.75:0),i=(y*n+x)*4;
     image.data[i]=round(clamp(day?(city?224:208)-level*18+s*.43-contour*7:(city?27:17)+level*15+s*.55+contour*6,0,255));
     image.data[i+1]=round(clamp(day?(city?230:224)-level*13+s*.52-contour*6:(city?37:34)+level*12+s*.70+contour*8,0,255));
     image.data[i+2]=round(clamp(day?(city?225:207)-level*19+s*.46-contour*7:(city?53:43)+level*13+s*.75+contour*8,0,255));image.data[i+3]=255
   }
   g.putImageData(image,0,0);mapRelief[theme]=c;return c
 }catch{return null}
}
// Original solid map icons. The plate shape shows the category (tile: service,
// slant: racing, circle: places, shield: police), the silhouette the detail.
// Layers: F fill, S stroke; C fill and B stroke cut out in the plate colour.
// Optional transform: scale, x, y, degrees. Canvas and SVG legend share this data.
const navCircle=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0Z`;
const navCar='M-4.9 -5.6h9.8l2.2 5L8.3 .8V6.4H5V4.4H-5V6.4H-8.3V.8L-7.1 -.6Z',navCarCut='M-3.8 -3.9H3.8L5 -.7H-5Z M-6.6 1.5h2.8v1.5h-2.8Z M3.8 1.5h2.8v1.5h-2.8Z';
const navGlyphs={
 camera:[['F','M-8 -6.5h9.5a1.2 1.2 0 0 1 1.2 1.2v5.8a1.2 1.2 0 0 1-1.2 1.2H-8a1.2 1.2 0 0 1-1.2-1.2v-5.8A1.2 1.2 0 0 1-8-6.5Z M-4.6 1.7h2.6V8.5h-2.6Z'],['C',navCircle(-3.3,-2.4,2.5)],['F',navCircle(-3.3,-2.4,1.1)],['S','M5 -5.6L8 -7.3M5.6 -2.4H9M5 .8L8 2.5',1.8]],
 meet:[['F',navCar,0,[.72,3,-3.6]],['C',navCarCut,0,[.72,3,-3.6]],['B',navCar,3.2,[.88,-1.6,2.6]],['F',navCar,0,[.88,-1.6,2.6]],['C',navCarCut,0,[.88,-1.6,2.6]]],
 tree:[['F','M0 -9L4.6 -3.2H2.5L6.2 1.7H3.9L7.2 5.8H1.4V8.8H-1.4V5.8H-7.2L-3.9 1.7H-6.2L-2.5 -3.2H-4.6Z']],
 leaf:[['F','M0 -9L1.9 -4.8 4.9 -6.4 4.2 -2.4 8.6 -2.8 6.6 .4 8 2 3.2 4.1 3.7 5.9 .9 5.3V9H-.9V5.3L-3.7 5.9-3.2 4.1-8 2-6.6 .4-8.6 -2.8-4.2 -2.4-4.9 -6.4-1.9 -4.8Z']],
 snow:[['S','M0 -8.3V8.3M-7.2 -4.15L7.2 4.15M-7.2 4.15L7.2 -4.15M-2.6 -7L0 -4.6 2.6 -7M-2.6 7L0 4.6 2.6 7M-7.5 -.9L-4 -2.3-4.6 -6M7.5 .9L4 2.3 4.6 6M-7.5 .9L-4 2.3-4.6 6M7.5 -.9L4 -2.3 4.6 -6',1.7]],
 dunes:[['F',navCircle(4.6,-5,2.6)],['F','M-9 7.2V4C-6 2.6 -5 -3.6 -2 -4.4C-.4 -1.8 1 1.4 4 1.2C6 1 7.4 .2 9 .8V7.2Z'],['B','M-2 -4.4C-3 -.6 -.8 1.6 -2.4 7.2',1.5]],
 plane:[['F','M0 -9.2C1.1 -9.2 1.6 -7.9 1.6 -6.6V-3L8.8 1.5V3.7L1.6 1.5V5.5L3.9 7.2V8.9L0 7.8-3.9 8.9V7.2L-1.6 5.5V1.5L-8.8 3.7V1.5L-1.6 -3V-6.6C-1.6 -7.9 -1.1 -9.2 0 -9.2Z']],
 pin:[['F','M-9.2 -8Q0 -5.6 9.2 -8L8.3 -4.6Q0 -3.2 -8.3 -4.6Z'],['F','M-7 -1.9H7V.4H-7Z'],['F','M-5.6 -4.6H-3V8.5H-5.6Z M3 -4.6H5.6V8.5H3Z M-1.1 -4H1.1V-1.5H-1.1Z']],
 check:[['S','M-6 .4L-1.9 4.6 6.2 -4.8',3.4]],
 paint:[['F','M-6 -1.6Q-6 -3 -4.4 -3H.8Q2.4 -3 2.4 -1.6V7.6Q2.4 8.8 1.2 8.8H-4.8Q-6 8.8 -6 7.6Z M-4 -6H.4V-3.8H-4Z M-2.9 -8.4H.4V-6.6H-2.9Z'],['C','M-6 .6H2.4V4.4H-6Z'],['F',navCircle(3.4,-7.4,.9)+navCircle(6,-8.5,1)+navCircle(6,-5.9,1)+navCircle(8.6,-7.2,1.1)+navCircle(8.4,-4.2,1)]],
 repair:[['S','M-5.4 5.6L2.4 -2.2',4.2],['F',navCircle(3.4,-3.4,5)],['C','M2.2 -4.8L4.8 -2.2 11 -8.4 8.4 -11Z'],['C',navCircle(-5.3,5.5,1)]],
 fuel:[['F','M-7.5 -7.4Q-7.5 -8.6 -6.3 -8.6H.9Q2.1 -8.6 2.1 -7.4V8.6H-7.5Z'],['C','M-5.5 -6.6H.1V-3H-5.5Z M-1.7 -1.2L-5 3.4H-3L-3.9 7L-.3 2H-2.3Z'],['S','M2.1 1.2H3.6Q4.9 1.2 4.9 2.5V5Q4.9 6.6 6.4 6.6 7.9 6.6 7.9 5V-2.6L4.9 -5.8',1.7]],
 wash:[['F',navCar,0,[.84,0,3.4]],['C',navCarCut,0,[.84,0,3.4]],['F','M-5.6 -9.2C-4.4 -7.4 -3.9 -6.6 -3.9 -5.7A1.7 1.7 0 0 1-7.3 -5.7C-7.3 -6.6 -6.8 -7.4 -5.6 -9.2Z M0 -9.8C1.3 -7.8 1.8 -7 1.8 -6A1.8 1.8 0 0 1-1.8 -6C-1.8 -7 -1.3 -7.8 0 -9.8Z M5.6 -9.2C6.8 -7.4 7.3 -6.6 7.3 -5.7A1.7 1.7 0 0 1 3.9 -5.7C3.9 -6.6 4.4 -7.4 5.6 -9.2Z']],
 ramp:[['F','M-9 7.6L7.6 7.6V-1.2Z'],['S','M-7.8 .6L1.6 -5',2.4],['F','M-.6 -8L6.4 -7.8 2.9 -1.7Z']],
 parking:[['F','M-5 -8.4H1.2A5.5 5.5 0 0 1 1.2 2.6H-1.5V8.4H-5Z M-1.5 -5.2V-.6H1A2.3 2.3 0 0 0 1 -5.2Z']],
 shelter:[['F','M0 -9.2L9.6 -2.4V.8L0 -6-9.6 .8V-2.4Z'],['F',navCar,0,[.72,0,3.6]],['C',navCarCut,0,[.72,0,3.6]]],
 helicopter:[['F','M-7.2 -7.8H9V-6.1H-7.2Z M.1 -6.4H1.8V-3.2H.1Z M-2.2 -3.6H2.8C6.2 -3.6 8.2 -.8 8.2 1.8 8.2 3.2 7.4 3.9 6 3.9H-.8C-2.8 3.9 -4 2.6 -4.4 1L-9.2 -.2V-4.2H-7.4L-6.5 -2.2Z'],['C','M2.8 -1.9C4.7 -1.7 5.8 -.4 6.2 1.1H2.8Z'],['S','M0 4V6.6M4.4 4V6.6M-2.6 7H7.2',1.6]],
 police:[['F','M-3.8 -9H-.5V-6.6H-3.8Z M.5 -9H3.8V-6.6H.5Z'],['F',navCar,0,[1,0,1.4]],['C',navCarCut,0,[1,0,1.4]]],
 block:[['F','M-9 -4.4H9V1.6H-9Z M-6.6 1.6H-4.2V7.8H-6.6Z M4.2 1.6H6.6V7.8H4.2Z'],['F',navCircle(-5.4,-6.8,1.6)+navCircle(5.4,-6.8,1.6)],['C','M-6.6 -4.4H-3.6L-6.6 1.6H-9V.4Z M-.8 -4.4H2.2L-.8 1.6H-3.8Z M5 -4.4H8L5 1.6H2Z']],
 wreck:[['F',navCar,0,[.92,0,3,180]],['C',navCarCut,0,[.92,0,3,180]],['F',navCircle(-5,-5.6,1.9)+navCircle(-1.2,-7.4,1.5)+navCircle(2.2,-6.2,1.1)]],
 target:[['F','M-9.4 0C-6.6 -4.6 -3.4 -6.4 0 -6.4S6.6 -4.6 9.4 0C6.6 4.6 3.4 6.4 0 6.4S-6.6 4.6 -9.4 0Z'],['C',navCircle(0,0,4)],['F',navCircle(0,0,2)]],
 flag:[['F','M-8 -8.8H-6V8.8H-8Z M-6 -7.6Q-2.6 -9.4 .6 -7.6T8.6 -7.8V1.8Q5 3.2 1.6 1.8T-6 2Z'],['C','M-2.6 -8.4Q-1 -8.4 .7 -7.6V-4.6Q-1 -5.3 -2.6 -5.2Z M4.2 -6.8Q6.6 -7 8.6 -7.8V-4.7Q6.6 -3.9 4.2 -3.8Z M-6 -4.5L-2.6 -5.2V-2L-6 -1.4Z M.7 -4.6Q2.4 -3.9 4.2 -3.8V-.6Q2.4 -.7 .7 -1.4Z M-2.6 -2Q-1 -2.2 .7 -1.4V1.5Q-1 .9 -2.6 1.1Z M4.2 -.6Q6.6 -.8 8.6 -1.6V1.8Q6.4 2.6 4.2 2.4Z']],
 drift:[['S','M-8 8.6C-7.8 4.4 -6 1.4 -3 .2M-2 9C-2 6 -.2 4.6 2.6 3.6',2.2],['F','M-2.6 -5.4Q-2.6 -7 0 -7T2.6 -5.4V5Q2.6 6.2 0 6.2T-2.6 5Z M-3.6 -4.6H-2.4V-1.8H-3.6Z M2.4 -4.6H3.6V-1.8H2.4Z M-3.6 2.2H-2.4V5H-3.6Z M2.4 2.2H3.6V5H2.4Z',0,[1,2.8,-2.6,42]],['C','M-1.8 -2.8Q0 -3.7 1.8 -2.8L1.5 -.8H-1.5Z M-1.5 2H1.5L1.8 3.6H-1.8Z',0,[1,2.8,-2.6,42]]],
 report:[['F','M-7 -8H7Q8.4 -8 8.4 -6.6V2.4Q8.4 3.8 7 3.8H.4L-4.6 8.6V3.8H-7Q-8.4 3.8 -8.4 2.4V-6.6Q-8.4 -8 -7 -8Z'],['C','M-1.3 -6.2H1.3L.9 -1.4H-.9Z'+navCircle(0,.7,1.25)]],
 ghost:[['F',navCar,0,[.86,2.2,.6]],['C',navCarCut,0,[.86,2.2,.6]],['S','M-9 -4.6H-5.6M-10 -.6H-7.4M-9 3.6H-7.4',1.7]]
};
const navPlates={round:navCircle(0,0,13.4),tile:'M-8 -12.6H8Q12.6 -12.6 12.6 -8V8Q12.6 12.6 8 12.6H-8Q-12.6 12.6 -12.6 8V-8Q-12.6 -12.6 -8 -12.6Z',
 slant:'M-6.6 -12.4H12.6Q15.4 -12.4 14.8 -9.7L10.9 9.6Q10.3 12.4 7.4 12.4H-12.6Q-15.4 12.4 -14.8 9.7L-10.9 -9.6Q-10.3 -12.4 -6.6 -12.4Z',
 shield:'M0 -14.6L13 -10.4V.6C13 7.6 7.6 12.2 0 15.4C-7.6 12.2 -13 7.6 -13 .6V-10.4Z'};
const navIconKinds={paint:['tile','#d94bd0'],repair:['tile','#18b271'],fuel:['tile','#f08a1d'],wash:['tile','#1aa9e0'],parking:['tile','#3672ea'],shelter:['tile','#5b6b86'],
 flag:['slant','#f0385f'],ramp:['slant','#f08a1d'],drift:['slant','#8b4df0'],meet:['slant','#e0359b'],tree:['slant','#17a08a'],
 pin:['round','#e8504f'],check:['round','#7d8aa0'],leaf:['round','#e2622b'],snow:['round','#3fa7e8'],dunes:['round','#d69a2d'],plane:['round','#3672ea'],report:['round','#e0a01c'],ghost:['round','#0fa6b5'],
 camera:['shield','#e0a01c'],police:['shield','#2f6bff'],helicopter:['shield','#2f6bff'],block:['shield','#ef3350'],target:['shield','#e0a01c'],wreck:['shield','#6b7688'],
 stop:['round','#0b93b5'],unknown:['round','#6b7688']};
const navStateColors={patrol:'#2f6bff',police:'#ef3350',search:'#d99412',wreck:'#6b7688'};
function navIconStyle(type,accent){
 const [plate,color]=navIconKinds[type]||navIconKinds.unknown;
 return {plate,color:plate==='shield'&&navStateColors[accent]||color}
}
const navLegendEntries=[
 ['route','accent','Route'],['building','major','Gebäude'],['report','report','Weltmeldung / Umkreis'],
 ['paint','service','Lackierwerkstatt'],['wash','water','Waschanlage'],['repair','service','Reparaturgarage'],
 ['fuel','event','Tankstelle · Nitro'],['meet','meet','Car Meet'],['tree','snow','Tannenwald-Rallye'],
 ['camera','water','Blitzer'],['pin','poi','Entdeckungsziel'],['plane','water','Flughafen'],
 ['lake','lake','Gewässer'],['tunnel','tunnel','Tunnel'],['ramp','event','Schanze'],
 ['shelter','water','Überdachung'],['parking','water','Parkhaus'],['wall','buildingEdge','Sichtschutzmauer'],
 ['flag','event','Rennen / Kontrolltor'],['helicopter','police','Hubschrauber'],
 ['police','patrol','Patrouille'],['police','police','Polizei mit Sichtkontakt'],['police','search','Polizei sucht'],
 ['block','police','Straßensperre'],['target','search','Letzte Sichtung'],['wreck','wreck','Fahruntüchtige Einheit']
];
function navigationGlyphSVG(type,color,accent){
 const glyph=navGlyphs[type];if(!glyph)return '<i class="navLegendSwatch" style="--lc:'+color+'"></i>';
 const style=navIconStyle(type,accent);
 return '<svg viewBox="-17 -17 34 34" aria-hidden="true"><path d="'+navPlates[style.plate]+'" fill="'+style.color+'" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/>'+glyph.map(([mode,d,width,t])=>{
   const ink=mode==='F'||mode==='S'?'#fff':style.color,solid=mode==='F'||mode==='C';
   return '<path d="'+d+'" fill-rule="evenodd" '+(solid?'fill="'+ink+'"':'fill="none" stroke="'+ink+'" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round"')+(t?' transform="translate('+t[1]+' '+t[2]+') rotate('+(t[3]||0)+') scale('+t[0]+')"':'')+'/>'
 }).join('')+'</svg>'
}
function navigationLegendMarkup(theme=navigationTheme()){
 const p=mapPalettes[theme];return '<div class="mapLegend">'+navLegendEntries.map(([type,accent,label])=>'<div>'+navigationGlyphSVG(type,p[accent],accent)+'<span>'+label+'</span></div>').join('')+'</div>'
}
function paintNavIcon(ctx,type,style,selected,blank){
 const plate=new Path2D(navPlates[style.plate]);ctx.lineJoin=ctx.lineCap='round';
 ctx.save();ctx.shadowColor='#00000080';ctx.shadowBlur=12;ctx.shadowOffsetY=4;ctx.fillStyle=style.color;ctx.fill(plate);ctx.restore();
 ctx.strokeStyle='#fff';ctx.lineWidth=selected?3.4:1.8;ctx.stroke(plate);
 if(blank)return;
 const inset=style.plate==='shield'?.86:.96;ctx.scale(inset,inset);
 for(const [mode,d,width,t] of navGlyphs[type]||navGlyphs.pin){
   const path=new Path2D(d);ctx.save();
   if(t){ctx.translate(t[1],t[2]);if(t[3])ctx.rotate(t[3]*PI/180);ctx.scale(t[0],t[0])}
   const ink=mode==='F'||mode==='S'?'#fff':style.color;
   if(mode==='F'||mode==='C'){ctx.fillStyle=ink;ctx.fill(path,'evenodd')}else{ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke(path)}
   ctx.restore()
 }
}
// Icons are drawn once and reused as sprites: the minimap redraws constantly.
const navSprites=new Map(),NAV_SPRITE=120,NAV_SPRITE_SCALE=3;
function navIconSprite(type,style,selected,blank){
 const key=type+style.color+(selected?1:0)+(blank?1:0);
 if(navSprites.has(key))return navSprites.get(key);
 let sprite=null;
 if(typeof Path2D==='function'&&typeof document.createElement==='function')try{
   const c=document.createElement('canvas');c.width=c.height=NAV_SPRITE;const g=c.getContext('2d');
   g.translate(NAV_SPRITE/2,NAV_SPRITE/2);g.scale(NAV_SPRITE_SCALE,NAV_SPRITE_SCALE);paintNavIcon(g,type,style,selected,blank);sprite=c
 }catch{}
 navSprites.set(key,sprite);return sprite
}
function drawNavBadge(ctx,type,p,accent,r=12,number=null,selected=false){
 const style=navIconStyle(type,accent),sprite=navIconSprite(type,style,selected,number!=null),k=r/12;
 ctx.save();ctx.scale(k,k);
 if(sprite){const size=NAV_SPRITE/NAV_SPRITE_SCALE;ctx.drawImage(sprite,-size/2,-size/2,size,size)}
 else{ctx.fillStyle=style.color;ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,12,0,TAU);ctx.fill();ctx.stroke()}
 if(number!=null){ctx.fillStyle='#fff';ctx.font='700 15px Inter,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(number),0,.8);ctx.textBaseline='alphabetic'}
 ctx.restore()
}
// Player: a sharp two-tone arrowhead.
function drawPlayerMarker(ctx,scale=1){
 ctx.save();ctx.scale(scale,scale);ctx.lineJoin='miter';ctx.miterLimit=12;
 // All three tips stay sharp, including the white outline.
 const right=()=>{ctx.quadraticCurveTo(11,-8,18,18);ctx.lineTo(0,9)};
 const arrow=()=>{ctx.beginPath();ctx.moveTo(0,-28);right();ctx.lineTo(-18,18);ctx.quadraticCurveTo(-11,-8,0,-28);ctx.closePath()};
 arrow();ctx.strokeStyle='#2a0a1c66';ctx.lineWidth=9;ctx.stroke();
 arrow();ctx.strokeStyle='#fff';ctx.lineWidth=5.6;ctx.stroke();ctx.fillStyle='#ff4f98';ctx.fill();
 ctx.fillStyle='#c81e6b';ctx.beginPath();ctx.moveTo(0,-28);right();ctx.closePath();ctx.fill();
 ctx.restore()
}
// Where spread icons are actually drawn, in world metres, for map taps.
const navIconPlaces=new Map(),navPlaceKey=(x,z)=>x+','+z;
function renderMap(ctx,big=false,route=null){
 const theme=navigationTheme(),palette=mapPalettes[theme],day=theme==='day';
 if(ctx.canvas.dataset&&ctx.canvas.dataset.mapTheme!==theme)ctx.canvas.dataset.mapTheme=theme;
 const w=big?816:ctx.canvas.width,h=big?816:ctx.canvas.height,zoomLevel=big?w/(MAP_EDGE*2)*bigMapView.zoom:w/(245+player.speed*2.0);
 const mid=big?bigMapView:player;
 if(big){ctx.save();ctx.setTransform(ctx.canvas.width/w,0,0,ctx.canvas.height/h,0,0)}
 const rot=big?0:-player.a;
 const point=(x,z)=>[(x-mid.x)*zoomLevel,(z-mid.z)*zoomLevel];
 const iconScale=big?1:clamp(190/(ctx.canvas.clientWidth||190),1,1.56);
 // Fixed icons on the large map move apart by at most one icon width.
 if(big)navIconPlaces.clear();
 const placed=[],movingIcons=new Set(['police','block','wreck','helicopter','target','stop','ghost','report']);
 function spreadIcon([x,y],r){
   let px=x,py=y;
   for(let pass=0;pass<4;pass++){
     let moved=false;
     for(const q of placed){
       const dx=px-q.x,dy=py-q.y,d=hypot(dx,dy),gap=(r+q.r)*1.04;if(d>=gap)continue;
       const a=d>.5?atan2(dy,dx):placed.length*2.4;px=q.x+cos(a)*gap;py=q.y+sin(a)*gap;moved=true
     }
     if(!moved)break
   }
   const d=hypot(px-x,py-y),limit=r*2;if(d>limit){px=x+(px-x)*limit/d;py=y+(py-y)*limit/d}
   placed.push({x:px,y:py,r});return [px,py]
 }
 function badge(x,z,type,accent,r=big?11:12,number=null,selected=false){
   if(!big&&abs(x-mid.x)+abs(z-mid.z)>620)return;
   let [bx,by]=point(x,z);
   if(big&&!movingIcons.has(type)){[bx,by]=spreadIcon([bx,by],r);navIconPlaces.set(navPlaceKey(x,z),{x:bx/zoomLevel+mid.x,z:by/zoomLevel+mid.z})}
   ctx.save();ctx.translate(bx,by);ctx.rotate(-rot);if(!big)ctx.scale(1,1/.78);
   drawNavBadge(ctx,type,palette,accent,r*iconScale,number,selected);ctx.restore()
 }
 function label(x,z,text,offset=-18){
   ctx.save();ctx.translate(...point(x,z));ctx.rotate(-rot);ctx.textAlign='center';ctx.font='700 12px Inter,sans-serif';
   ctx.strokeStyle=palette.halo;ctx.lineWidth=3.4;ctx.strokeText(text,0,offset);ctx.fillStyle=palette.ink;ctx.fillText(text,0,offset);ctx.restore()
 }
 ctx.clearRect(0,0,w,h);
 ctx.fillStyle=palette.bg;ctx.fillRect(0,0,w,h);
 ctx.save();ctx.translate(w/2,h*(big?.5:.64));if(!big)ctx.scale(1,.78);ctx.rotate(rot);
 const terrain=mapReliefTexture(theme);if(terrain){const corner=point(-MAP_EDGE,-MAP_EDGE);ctx.drawImage(terrain,corner[0],corner[1],(MAP_EDGE*2)*zoomLevel,(MAP_EDGE*2)*zoomLevel)}

 ctx.strokeStyle=palette.grid;ctx.lineWidth=1;
 for(let i=-Math.floor(MAP_EDGE/100)*100;i<=MAP_EDGE;i+=big?100:200){
   ctx.beginPath();ctx.moveTo(...point(-MAP_EDGE,i));ctx.lineTo(...point(MAP_EDGE,i));ctx.moveTo(...point(i,-MAP_EDGE));ctx.lineTo(...point(i,MAP_EDGE));ctx.stroke()
 }
 ctx.lineCap='round';ctx.lineJoin='round';
 // The scenic Fuji creek is water, not a routeable road.
 if(typeof fujiStreamNodes!=='undefined'){
   ctx.strokeStyle=palette.river;ctx.lineWidth=max(1.2,4.2*zoomLevel);ctx.beginPath();
   fujiStreamNodes.forEach(([x,z],i)=>i?ctx.lineTo(...point(x,z)):ctx.moveTo(...point(x,z)));ctx.stroke();
 }
 ctx.beginPath();
 for(let i=0;i<=64;i++){const a=i*TAU/64,r=lakeRadius(a),p=point(fujiLake.x+cos(a)*fujiLake.rx*r,fujiLake.z+sin(a)*fujiLake.rz*r);i?ctx.lineTo(...p):ctx.moveTo(...p)}
 ctx.closePath();ctx.fillStyle=palette.lake;ctx.strokeStyle=palette.lakeEdge;ctx.lineWidth=1.3;ctx.fill();ctx.stroke();
 ctx.beginPath();for(const [i,v] of [[0,[-185,673]],[1,[-130,673]],[2,[-130,687]],[3,[-185,687]]]){const q=point(...v);i?ctx.lineTo(...q):ctx.moveTo(...q)}ctx.closePath();ctx.fillStyle=palette.lake;ctx.fill();
 if(big&&zoomLevel>.43){ctx.save();ctx.translate(...point(fujiLake.x,fujiLake.z));ctx.rotate(-rot);ctx.fillStyle=palette.ink;ctx.font='600 12px Inter,sans-serif';ctx.textAlign='center';ctx.strokeStyle=palette.halo;ctx.lineWidth=3;ctx.strokeText(fujiLake.name,0,0);ctx.fillText(fujiLake.name,0,0);ctx.restore()}
 function dot(x,z,c,r){ctx.fillStyle=c;ctx.beginPath();ctx.arc(...point(x,z),r,0,TAU);ctx.fill()}
 // District borders are exact logical boundaries, also used by police dispatch.
 const known=race?.wanted?race.lastSeen:null,knownDistrict=known?districtAt(known.x,known.z):null;
 for(const d of districts){
   const [x,y]=point(d.x0,d.z0),ww=(d.x1-d.x0)*zoomLevel,hh=(d.z1-d.z0)*zoomLevel;
   const tint=d===knownDistrict?(race.seen?'#d4334634':'#ffb74e20'):districtAt(player.x,player.z)===d?'#74b6d414':'#18243c03';
   ctx.fillStyle=tint;ctx.fillRect(x,y,ww,hh);ctx.strokeStyle=d===knownDistrict?(race.seen?'#ff4b64b8':'#ffd28590'):'#adc6e624';ctx.lineWidth=d===knownDistrict?3:1.3;
   ctx.setLineDash(d===knownDistrict?[]:[7,8]);ctx.strokeRect(x,y,ww,hh);ctx.setLineDash([]);
   if(big){
     const [lx,ly]=point(...d.label);
     if(abs(lx)<w/2&&abs(ly)<h/2){
       ctx.save();ctx.font='700 15px Inter,sans-serif';
       const half=(ctx.measureText?.(d.name)?.width||d.name.length*7.5)/2+6;
       ctx.translate(clamp(lx,-w/2+half,w/2-half),clamp(ly,-h/2+13,h/2-9));ctx.rotate(-rot);
       ctx.textAlign='center';ctx.strokeStyle=palette.halo;ctx.lineWidth=3.6;
       ctx.strokeText(d.name,0,0);ctx.fillStyle=d===knownDistrict?palette.search:palette.ink;ctx.fillText(d.name,0,0);ctx.restore()
     }
   }
 }
 if(known){
   const [x,y]=point(known.x,known.z),r=searchRadius(race)*zoomLevel;
   ctx.fillStyle=race.seen?'#ff244d21':'#ffc75a1d';ctx.strokeStyle=race.seen?'#ff415da0':'#ffd05bb8';ctx.lineWidth=2.5;
   ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.setLineDash([7,5]);ctx.stroke();ctx.setLineDash([])
 }
 // The cones show the theoretical vision range. Actual vision is obstructed by terrain and walls.
 for(const o of opponents)if(o.police&&!o.wreck&&!o.finished&&(!big||race?.wanted)){
   const [x,y]=point(o.x,o.z),a=o.a-PI/2,cr=116*zoomLevel;
   ctx.fillStyle=o.patrol?'#5b9eff1a':o.knows?'#ff315b36':'#ffbd5425';
   ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,cr,a-1.12,a+1.12);ctx.closePath();ctx.fill();
   if(!o.patrol){ctx.strokeStyle=o.knows?'#ff385685':'#ffca6e61';ctx.lineWidth=1.6;ctx.stroke()}
 }
 dot(plaza.x,plaza.z,palette.plaza,plaza.r*zoomLevel);
 // Airfield has its own map treatment: wide paved apron and runway, with
 // a white centre line visible even on the zoomed-out overhead map.
 if(big||airportReserved(mid.x,mid.z,450)){
   for(const r of airport.pavements){
     const [x,z]=point(r.x0,r.z0),ww=(r.x1-r.x0)*zoomLevel,hh=(r.z1-r.z0)*zoomLevel;
     ctx.fillStyle=r===airport.runway?(day?'#b3bdbd':'#7b8595'):r===airport.apron?(day?'#c5cecb':'#485565'):(day?'#d4dcd7':'#5e6b7c');ctx.fillRect(x,z,ww,hh);
     ctx.strokeStyle=palette.buildingEdge;ctx.lineWidth=1.2;ctx.strokeRect(x,z,ww,hh)
   }
   ctx.beginPath();ctx.moveTo(...point(-388,963));ctx.lineTo(...point(388,963));
   ctx.setLineDash([max(3,15*zoomLevel),max(3,16*zoomLevel)]);ctx.lineWidth=big?1.2:1.7;ctx.strokeStyle='#f2f4ed';ctx.stroke();ctx.setLineDash([]);
   ctx.beginPath();ctx.moveTo(...point(-383,922));ctx.lineTo(...point(383,922));ctx.strokeStyle='#e8b94e';ctx.stroke();
 }
 // Real building footprints are rendered as a single batched path.
 for(const major of [false,true]){
   ctx.beginPath();for(const b of mapBuildings){
     if(b.major!==major||!big&&dist2(b,mid)>320)continue;
     for(const [i,j,k] of [[-1,-1,0],[1,-1,1],[1,1,1],[-1,1,1]]){
       const u=b.w*i,v=b.l*j,p=point(b.x+cos(b.a)*u-sin(b.a)*v,b.z+sin(b.a)*u+cos(b.a)*v);k?ctx.lineTo(...p):ctx.moveTo(...p)
     }ctx.closePath()
   }
   ctx.fillStyle=major?palette.major:palette.building;ctx.strokeStyle=palette.buildingEdge;ctx.lineWidth=big?1:.7;ctx.fill();ctx.stroke()
 }
 for(const r of accessPaths){
   if(!big&&dist2(r.points[0],mid)>420&&dist2(r.points.at(-1),mid)>420)continue;
   ctx.beginPath();for(let i=0;i<r.points.length;i++){const p=r.points[i];i?ctx.lineTo(...point(p.x,p.z)):ctx.moveTo(...point(p.x,p.z))}
   ctx.strokeStyle=r.ground?palette.gravel:palette.access;ctx.lineWidth=big?2.2:4.5;ctx.stroke()
 }
 const active=route||((race?.targets.length||0)?race.run.route:null);
 for(const p of [...roads.filter(x=>x!==active),...(active?[active]:[])]){
   if(p.airport)continue;
   ctx.beginPath();let moving=false;
   for(let i=0;i<p.points.length;i+=big?3:2){
     let q=p.points[i];if(!big&&abs(mid.x-q.x)+abs(mid.z-q.z)>506){moving=false;continue}
     if(!moving)ctx.moveTo(...point(q.x,q.z));else ctx.lineTo(...point(q.x,q.z));moving=true
   }
   if(moving){let q=p.points[p.points.length-1];ctx.lineTo(...point(q.x,q.z))}
   ctx.lineWidth=big?(p.rampRoad?7.5:p.highway?10:7):p.rampRoad?11:15;ctx.strokeStyle=palette.roadCase;ctx.stroke();
   ctx.lineWidth=big?p.rampRoad?4.8:p.highway?7:4.3:p.rampRoad?7.8:p.highway?11:8;ctx.strokeStyle=p===active?palette.service:p.ground?palette.gravel:p.circuit?palette.track:p.viaduct?palette.viaduct:p.highway?palette.highway:palette.road;ctx.stroke();
   if(p.highway){ctx.lineWidth=big?1.1:1.7;ctx.strokeStyle=day?'#c1ac7866':'#e2f4fa70';ctx.stroke()}
 }
 // Dashed centre line identifies covered corridors on the navigation map.
 for(const t of tunnels){
   const a=t.route.at(t.start);if(!big&&dist2(mid,a)>650)continue;
   ctx.beginPath();ctx.moveTo(...point(a.x,a.z));
   for(let d=t.start+4;d<t.end;d+=4){const p=t.route.at(d);ctx.lineTo(...point(p.x,p.z))}
   const b=t.route.at(t.end);ctx.lineTo(...point(b.x,b.z));
   ctx.lineWidth=big?2.1:3.2;ctx.setLineDash([5,4]);ctx.strokeStyle=palette.tunnel;ctx.stroke();ctx.setLineDash([])
 }
 for(const q of roundabouts){
   if(!big&&dist2(mid,q)>510)continue;
   const [x,y]=point(q.x,q.z),outer=q.outer*zoomLevel,inner=q.inner*zoomLevel;
   ctx.beginPath();ctx.arc(x,y,outer+1.1,0,TAU);ctx.fillStyle=palette.roadCase;ctx.fill();
   ctx.beginPath();ctx.arc(x,y,outer,0,TAU);ctx.fillStyle=palette.road;ctx.fill();
   ctx.beginPath();ctx.arc(x,y,max(2.4,inner),0,TAU);ctx.fillStyle=palette.terrain;ctx.fill()
 }
 // Cyan primary route, subdued later legs, and explicit numbered stops.
 const navigation=currentNavigation();
 if(navigation){
   for(let l=navigation.legs.length-1;l>=0;l--){
     const leg=navigation.legs[l],path=leg.points;
     ctx.beginPath();const first=l===0?min(navigation.closest||0,path.length-1):0;
     ctx.moveTo(...point(path[first].x,path[first].z));
     for(let i=first+1;i<path.length;i++)ctx.lineTo(...point(path[i].x,path[i].z));
     ctx.strokeStyle=palette.routeCase;ctx.lineWidth=big?10:18;ctx.stroke();
     if(!leg.reachable)ctx.setLineDash([8,8]);
     ctx.strokeStyle=l===0?palette.route:palette.routeLater;ctx.lineWidth=big?5.5:10;ctx.stroke();ctx.setLineDash([]);
     if(leg.reachable&&l===0){ctx.strokeStyle=palette.routeCore;ctx.lineWidth=big?1.3:2;ctx.stroke()}
   }
 }
 for(const poi of landmarks){
   if(!big&&dist2(poi.p,player)>330)continue;
   const seen=profile.discovered?.[poi.id],loc=poi.p,selected=waypoint===poi.id;
   let type='pin',accent='poi';
   if(poi.type==='speed'){type='camera';accent='water'}
   else if(poi.type==='meet'){type='meet';accent='meet'}
   else if(poi.id==='yuki-rally'){type='tree';accent='snow'}
   else if(poi.type==='leaves'){type=poi.id==='snowbasin'?'snow':poi.id==='dunes'?'dunes':'leaf';accent=type==='snow'?'snow':'event'}
   else if(poi.type==='airport'){type='plane';accent='water'}
   else if(seen){type='check'}
   badge(loc.x,loc.z,type,accent,undefined,null,selected);
   if(big&&(zoomLevel>.46||poi.type==='airport'||selected)){
     const text=poi.type==='speed'&&profile.speedRecords?.[poi.id]?profile.speedRecords[poi.id]+' km/h':poi.name;
     label(loc.x,loc.z,text)
   }
 }
 if(big){const q=zones[3].p;badge(q.x,q.z,'drift','poi');if(zoomLevel>.5)label(q.x,q.z,'Driftplatz')}
 if(race?.index===0&&!big)for(const ev of approachEvents)badge(ev.p.x,ev.p.z,'flag','event');
 if(race?.targets[race.cp]){const p=race.targets[race.cp];badge(p.x,p.z,'flag','event',15,null,true)}
 if(ghost?.visible)badge(ghost.x,ghost.z,'ghost','accent',10);
 for(const [list,type,accent] of [[paintShops,'paint','service'],[repairShops,'repair','service'],[fuelStations,'fuel','event'],[washShops,'wash','water']]){
   for(const shop of list){if(!big&&dist2(shop,player)>350)continue;badge(shop.x,shop.z,type,accent)}
 }
 for(const ramp of ramps){
   if(!big&&dist2(ramp,player)>360)continue;
   const launch=rampPoint(ramp,ramp.l),entry=rampPoint(ramp,-ramp.runup),land=rampPoint(ramp,ramp.l+ramp.landing);
   if(big&&zoomLevel>.75||!big){
     ctx.beginPath();ctx.moveTo(...point(entry.x,entry.z));ctx.lineTo(...point(land.x,land.z));ctx.lineWidth=big?5:7;ctx.strokeStyle='#bd955f80';ctx.stroke();
   }
   badge(ramp.x,ramp.z,'ramp','event',undefined,null,!!profile.jumpRecords?.[ramp.name]);
   if(big&&zoomLevel>1.2)label(ramp.x,ramp.z,ramp.name+(profile.jumpRecords?.[ramp.name]?' · '+round(profile.jumpRecords[ramp.name])+' m':''));
 }
 for(const w of hideWalls){
   if(!big&&dist2(w,player)>330)continue;
   const a=rampPoint(w,-w.l),b=rampPoint(w,w.l),c=rampPoint(w,-w.l,9);
   ctx.beginPath();ctx.moveTo(...point(b.x,b.z));ctx.lineTo(...point(a.x,a.z));ctx.lineTo(...point(c.x,c.z));ctx.strokeStyle=palette.buildingEdge;ctx.lineWidth=big?3.4:5;ctx.stroke()
 }
 for(const p of parkingHouses){if(!big&&dist2(p,player)>340)continue;badge(p.x,p.z,'parking','water');if(big&&zoomLevel>1)label(p.x,p.z,p.name)}
 for(const sh of shelters)if(big||dist2(sh,player)<360)badge(sh.x,sh.z,'shelter','water');
 if(helicopter&&race?.wanted){
   const h=helicopter,[x,y]=point(h.x,h.z),r=112*zoomLevel;
   ctx.fillStyle=h.seen?'#ff384e24':'#ffd05b14';ctx.strokeStyle=h.seen?'#ff4b68a0':'#f7cf68a0';ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.setLineDash([7,6]);ctx.stroke();ctx.setLineDash([]);
   badge(h.x,h.z,'helicopter',h.seen?'police':'search',15);
 }
 if(known){badge(known.x,known.z,'target',race.seen?'police':'search',14);if(big&&!race.seen)label(known.x,known.z,'Letzte Sichtung',26)}
 for(const o of opponents)if(!o.finished&&(!o.traffic||!big)){
   if(o.police){
     const accent=o.wreck?'wreck':o.patrol?'patrol':o.knows||o.roadblock?'police':'search';
     badge(o.x,o.z,o.wreck?'wreck':o.roadblock?'block':'police',accent,big?10:11)
   }else{dot(o.x,o.z,palette.halo,7);dot(o.x,o.z,o.traffic?palette.sub:palette.meet,o.traffic?4:5)}
 }
 if(navigation)navigation.stops.forEach((stop,i)=>{
   if(!big&&dist2(stop.p,player)>490)return;
   badge(stop.p.x,stop.p.z,'stop','accent',14,i+1,i===0);
 });
 for(let i=0;i<worldReports.length;i++){
   const q=worldReports[i];if(!big&&dist2(q,player)>320)continue;const [x,y]=point(q.x,q.z),r=max(4,clamp(q.radius||30,5,150)*zoomLevel);
   ctx.save();ctx.fillStyle=day?'#8b469e18':'#d49cff18';ctx.strokeStyle=palette.report;ctx.lineWidth=1.5;ctx.setLineDash([4,4]);ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.stroke();ctx.setLineDash([]);ctx.restore();
   badge(q.x,q.z,'report','report',big?10:9,big?i+1:null);
 }
 ctx.translate(...point(player.x,player.z));ctx.rotate(player.a);
 if(!big)ctx.scale(1,1/.78);
 drawPlayerMarker(ctx,big?.6:iconScale*.68);ctx.restore();
 if(!big){
   // Upright compass, edge fade and route card use screen coordinates.
   ctx.save();ctx.setTransform(1,0,0,1,0,0);
   const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,palette.fade+'9a');grad.addColorStop(.27,palette.fade+'00');grad.addColorStop(.72,palette.fade+'00');grad.addColorStop(1,palette.fade+'80');
   ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
   const north=-player.a;ctx.translate(w-33,33);
   ctx.fillStyle=palette.panel;ctx.beginPath();ctx.arc(0,0,24,0,TAU);ctx.fill();ctx.strokeStyle=palette.buildingEdge;ctx.lineWidth=1.6;ctx.stroke();
   ctx.rotate(north);ctx.fillStyle=palette.ink;ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(6,7);ctx.lineTo(0,4);ctx.lineTo(-6,7);ctx.closePath();ctx.fill();ctx.restore();
   ctx.textBaseline='alphabetic';
   if(navigation){
     const text=navigationDistanceText(navigation.activeDistance),next=navigation.pin.name;
     ctx.fillStyle=palette.panel;ctx.fillRect(0,h-64,w,64);ctx.fillStyle=palette.accent;ctx.fillRect(0,h-64,w,2);
     ctx.textAlign='left';ctx.fillStyle=palette.ink;ctx.font='700 27px Inter,sans-serif';ctx.fillText(text,17,h-29);
     ctx.fillStyle=palette.sub;ctx.font='600 15px Inter,sans-serif';ctx.fillText(next.length>29?next.slice(0,26)+'…':next,17,h-9,w-78);
     const rel=angle(atan2(navigation.next.x-player.x,player.z-navigation.next.z)-player.a);
     ctx.save();ctx.translate(w-37,h-33);ctx.rotate(rel);ctx.fillStyle=palette.accent;ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(11,12);ctx.lineTo(0,6);ctx.lineTo(-11,12);ctx.closePath();ctx.fill();ctx.restore()
   }else{
     const m=50,scale=m*zoomLevel;ctx.strokeStyle=palette.sub;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(15,h-18);ctx.lineTo(15+scale,h-18);ctx.moveTo(15,h-22);ctx.lineTo(15,h-14);ctx.moveTo(15+scale,h-22);ctx.lineTo(15+scale,h-14);ctx.stroke();ctx.fillStyle=palette.ink;ctx.font='600 13px Inter,sans-serif';ctx.textAlign='left';ctx.fillText('50 m',15,h-26)
   }
 }else{
   ctx.save();ctx.fillStyle=palette.ink;ctx.font='700 19px Inter,sans-serif';ctx.textAlign='center';ctx.fillText('N',w-31,31);
   ctx.strokeStyle=palette.sub;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(w-31,42);ctx.lineTo(w-31,66);ctx.stroke();
   const m=bigMapView.zoom>2.6?100:250,scale=m*zoomLevel;
   ctx.fillStyle=palette.panel;ctx.fillRect(w-scale-30,h-45,scale+20,34);ctx.strokeStyle=palette.ink;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(w-scale-20,h-19);ctx.lineTo(w-20,h-19);ctx.moveTo(w-scale-20,h-24);ctx.lineTo(w-scale-20,h-14);ctx.moveTo(w-20,h-24);ctx.lineTo(w-20,h-14);ctx.stroke();ctx.fillStyle=palette.ink;ctx.font='600 15px Inter,sans-serif';ctx.fillText(m+' m',w-scale/2-20,h-26);ctx.restore()
 }
 if(big)ctx.restore();
}
let audioShiftGear=null,audioShiftCar=null,audioShiftUntil=0,audioBoostCar=null,audioBoostActive=false;
let soundCtx=null,loops=[],sfxPending=false,oneShots=new Map(),sfxVoices=0,lastCrashAudio=-99;
// Five small lossless banks derived from the original engine auditions.
// Each WAV is a mono atlas of three individually seamless loops (frame bounds
// at 32 kHz). Only the currently driven motor has active player audio nodes.
// The original motor/load pair remains a quiet supporting layer and fallback.
const playerEngineBanks={
 i4:[0,34316,47809,67118],boxer:[0,35941,69566,92556],
 i6:[0,19701,51640,99353],rotary:[0,32830,43581,96604],v8:[0,25684,51142,81900]
};
const playerEngineStock=['i6','i4','i6','i4','i4',null,'i4','boxer','i4','v8',null,null,null,null];
const playerEngineSwaps=[null,'i4','i6','v8','rotary'];
const engineRpmBands=[.14,.51,.87],engineBankRate=32000;
const engineBankCache=new Map();
let activePlayerEngine=null,retiringPlayerEngine=null;
function playerEngineFamily(id,tune){
 return playerEngineSwaps[tune?.engineSwap||0]||playerEngineStock[id]||null
}
function engineBankWeights(rpm,out=[0,0,0]){
 const t=rpm<=engineRpmBands[1]?smooth(engineRpmBands[0],engineRpmBands[1],rpm):smooth(engineRpmBands[1],engineRpmBands[2],rpm);
 const a=cos(t*PI/2),b=sin(t*PI/2);
 if(rpm<=engineRpmBands[1]){out[0]=a;out[1]=b;out[2]=0}else{out[0]=0;out[1]=a;out[2]=b}
 return out
}
function engineBankPitch(rpm,band){
 // The three source excerpts were retuned to the same target curve offline.
 // Both neighboring layers therefore track one pulse-rate curve at a crossing.
 return clamp((.58+3*rpm)/(.58+3*engineRpmBands[band]),.48,2.3)
}
function requestEngineBank(family){
 if(!family||engineBankCache.has(family)||!soundCtx)return;
 const ctx=soundCtx,record={buffer:null,failed:false};engineBankCache.set(family,record);
 // Single asset request per selected family; failures keep the proven old
 // sound for this session and do not trigger a request on every audio frame.
 record.promise=Promise.resolve().then(()=>fetch('assets/engine-banks/'+family+'.wav?v=132')).then(res=>{
   if(!res.ok)throw Error('Engine bank unavailable');return res.arrayBuffer()
 }).then(bytes=>ctx.decodeAudioData(bytes)).then(buffer=>{
   if(!buffer||!Number.isFinite(buffer.duration)||buffer.duration+.001<playerEngineBanks[family][3]/engineBankRate)throw Error('Engine bank incomplete');
   record.buffer=buffer;return buffer
 }).catch(()=>{record.failed=true;return null})
}
function disconnectPlayerEngine(bank){
 if(!bank||bank.disconnected)return;
 bank.disconnected=true;
 for(const layer of bank.layers){try{layer.node.disconnect();layer.gain.disconnect()}catch{}}
 try{bank.filter?.disconnect();bank.bus?.disconnect();bank.master?.disconnect()}catch{}
 if(retiringPlayerEngine===bank)retiringPlayerEngine=null
}
function retirePlayerEngine(now){
 const bank=activePlayerEngine;if(!bank)return;
 activePlayerEngine=null;
 // Even rapid car swaps retain at most one short fading bank.
 if(retiringPlayerEngine){const old=retiringPlayerEngine;for(const layer of old.layers)try{layer.node.stop(now)}catch{}disconnectPlayerEngine(old)}
 retiringPlayerEngine=bank;bank.master.gain.setTargetAtTime(0,now,.052);
 let ended=0;
 for(const layer of bank.layers){
   layer.node.onended=()=>{if(++ended===bank.layers.length)disconnectPlayerEngine(bank)};
   try{layer.node.stop(now+.29)}catch{if(++ended===bank.layers.length)disconnectPlayerEngine(bank)}
 }
}
function createPlayerEngine(family,buffer,now){
 const bounds=playerEngineBanks[family],bank={family,layers:[],weights:[0,0,0],bus:null,master:null,filter:null,disconnected:false};
 try{
   bank.master=soundCtx.createGain();bank.master.gain.value=0;
   bank.bus=soundCtx.createGain();bank.bus.gain.value=1;
   bank.filter=soundCtx.createBiquadFilter?.();
   if(bank.filter){bank.filter.type='lowpass';bank.filter.frequency.value=4000;bank.filter.Q.value=.55;bank.bus.connect(bank.filter);bank.filter.connect(bank.master)}
   else bank.bus.connect(bank.master);
   bank.master.connect(soundCtx.destination);if(echoSend)bank.master.connect(echoSend);
   for(let i=0;i<3;i++){
     const node=soundCtx.createBufferSource(),gain=soundCtx.createGain();
     node.buffer=buffer;node.loop=true;node.loopStart=bounds[i]/engineBankRate;node.loopEnd=bounds[i+1]/engineBankRate;
     gain.gain.value=0;node.playbackRate.value=1;node.connect(gain);gain.connect(bank.bus);
     bank.layers.push({node,gain});node.start(now,node.loopStart)
   }
   return bank
 }catch{
   for(const layer of bank.layers)try{layer.node.stop(now)}catch{}
   disconnectPlayerEngine(bank);const record=engineBankCache.get(family);if(record)record.failed=true;return null
 }
}
function mixPlayerEngine(v,on,now,gas,torqueCut,duck){
 const tune=v.tune||profile.cars[v.id],family=playerEngineFamily(v.id,tune);
 if(!on){
   if(activePlayerEngine){if(stage==='garage'||stage==='home'||stage==='events'||stage==='result')retirePlayerEngine(now);else activePlayerEngine.master.gain.setTargetAtTime(0,now,.055)}
   return 0
 }
 if(activePlayerEngine&&activePlayerEngine.family!==family)retirePlayerEngine(now);
 if(!family)return 0;
 requestEngineBank(family);
 const record=engineBankCache.get(family);
 if(!activePlayerEngine&&record?.buffer&&!record.failed)activePlayerEngine=createPlayerEngine(family,record.buffer,now);
 const bank=activePlayerEngine;if(!bank)return 0;
 const rpm=clamp(Number(v.rpm)||.14,.08,1),weights=engineBankWeights(rpm,bank.weights);
 const cockpit=typeof cameraMode!=='undefined'&&cameraMode===3,hood=typeof cameraMode!=='undefined'&&cameraMode===2;
 const pressure=clamp(v.turboPressure||0);
 // Throttle shapes exhaust intensity, not just pitch. Keep a little load
 // on overrun, and cut torque briefly at the actual gear change.
 const gain=(.18+.49*gas+.12*rpm+.035*pressure+(v.boosting?.055:0))*torqueCut*(cockpit?.81:hood?.94:1)*duck;
 bank.master.gain.setTargetAtTime(gain,now,.06);
 bank.filter?.frequency.setTargetAtTime(clamp((cockpit?850:1550)+rpm*(cockpit?2400:4900)+gas*(cockpit?650:2100),800,10000),now,.075);
 for(let i=0;i<bank.layers.length;i++){
   const layer=bank.layers[i];
   layer.gain.gain.setTargetAtTime(weights[i],now,.055);
   layer.node.playbackRate.setTargetAtTime(engineBankPitch(rpm,i)*(torqueCut<1?.94:1),now,.045)
 }
 return .78
}
const cueNames=['garage-workshop-cue','crash-heavy','crash-light','crash-heavy-v2','crash-light-v2','backfire','backfire-double','turbo-pop','thunder','gear-shift','nitro-ignite','nitro-release','crash-mid','land-light','land-heavy','gravel-impact','metal-pole'];
let echoSend=null,echoOut=null;
// Reusable spatial audio voices: no per-car oscillators and no node allocation
// during driving. Only the nearest relevant vehicles occupy these shared voices.
const npcPools={engine:[],truck:[],siren:[],skid:[]};
const npcSamples={engine:'npc-engine',truck:'npc-diesel',siren:'police-siren',skid:'squeal'};
const npcLimits={engine:5,truck:2,siren:3,skid:2};
const trafficVolume=[0,.52,1,1.48],sirenVolume=[0,.46,1,1.36];
function audioHeading(){
 const cam=typeof gpu!=='undefined'?gpu?.cam:null;
 if(cam?.target&&cam?.eye){const dx=cam.target[0]-cam.eye[0],dz=cam.target[2]-cam.eye[2];if(hypot(dx,dz)>.1)return atan2(dx,-dz)}
 return player.a
}
function npcSpatial(o,listener,heading,kind){
 const dx=o.x-listener.x,dz=o.z-listener.z,d=max(.5,hypot(dx,dz)),range=kind==='siren'?205:kind==='truck'?112:kind==='skid'?48:94;
 const pan=clamp((dx*cos(heading)+dz*sin(heading))/d,-.96,.96);
 const closing=((listener.vx||0)-(o.vx||0))*dx/d+((listener.vz||0)-(o.vz||0))*dz/d;
 const doppler=clamp(343/(343-clamp(closing,-75,75)),.79,1.28);
 const falloff=Math.pow(clamp(1-d/range),kind==='siren'?1.25:1.7)/(1+d/(kind==='siren'?49:21));
 const scale=kind==='siren'?(sirenVolume[profile.sirenVolume??2]??1):(trafficVolume[profile.npcVolume??2]??1);
 const moving=clamp((o.speed||0)/20),rpm=o.traffic||o.patrol?(.22+.64*moving):clamp(o.rpm??.25);
 const strain=o.traffic||o.patrol?clamp(((o.goal||0)-(o.speed||0)+1.8)/5):clamp(o.throttle||0);
 const skid=clamp(max((o.drift||0)*1.5,o.braking?clamp(((o.speed||0)-(o.goal??0)-3)/8)*.55:0))*smooth(5,14,o.speed||0);
 const character=[.97,1.04,.88,1.12,.84,.91,1.02,1.07,1.16][o.id]??1;
 const rate=(kind==='siren'?1+(o.id%3-1)*.025:kind==='truck'?.63+.63*moving:kind==='skid'?.78+.48*moving:(.56+1.13*rpm)*character)*doppler;
 const strength=(kind==='siren'?.42:kind==='truck'?.30*(.54+.42*moving+.20*strain):kind==='skid'?.21*skid:.32*(.40+.49*moving+.28*strain))*falloff*scale;
 return {gain:strength,pan,rate:clamp(rate,.46,2.1),distance:d,cutoff:mix(8300,950,smooth(14,range,d))}
}
function makeNpcVoice(buffer,index){
 const node=soundCtx.createBufferSource(),gain=soundCtx.createGain();
 const filter=soundCtx.createBiquadFilter?.(),pan=soundCtx.createStereoPanner?.();
 node.buffer=buffer;node.loop=true;gain.gain.value=0;node.connect(gain);
 let last=gain;if(filter){filter.type='lowpass';filter.frequency.value=7000;filter.Q.value=.5;last.connect(filter);last=filter}
 if(pan){last.connect(pan);last=pan}last.connect(soundCtx.destination);
 if(echoSend)gain.connect(echoSend);
 const offset=(index*.173%1)*buffer.duration;
 node.start(0,offset);return {node,gain,pan,filter,car:null,lastOcclusion:-99,occluded:false,releaseAt:0,level:0}
}
const decodedSounds=new Map();
function bridgeLegacyLoop(buf){
 // If an older browser cannot decode FLAC, blend the MP3's loop seam in
 // decoded sample space instead of relying on encoder-delay handling.
 const overlap=min(round(buf.sampleRate*.025),floor(buf.length/8));
 if(!(overlap>1)||!soundCtx.createBuffer)return buf;
 const smoothBuffer=soundCtx.createBuffer(buf.numberOfChannels,buf.length-overlap,buf.sampleRate);
 for(let channel=0;channel<buf.numberOfChannels;channel++){
   const source=buf.getChannelData(channel),out=smoothBuffer.getChannelData(channel);
   out.set(source.subarray(overlap));
   for(let i=0;i<overlap;i++){
     const j=out.length-overlap+i,t=(i+1)/overlap;
     out[j]=out[j]*(1-t)+source[i]*t
   }
 }
 return smoothBuffer
}
function decodeSound(file,loop=false){
 const key=file+":"+Number(loop);
 if(decodedSounds.has(key))return decodedSounds.get(key);
 const load=async extension=>{
   const res=await fetch("assets/"+file+"."+extension);
   if(!res.ok)throw Error("Audio: "+file);
   return soundCtx.decodeAudioData(await res.arrayBuffer())
 };
 const pending=load('flac').catch(async()=>{
   const buffer=await load('mp3');return loop?bridgeLegacyLoop(buffer):buffer
 }).catch(e=>{decodedSounds.delete(key);throw e});
 decodedSounds.set(key,pending);return pending
}
async function loadNpcAudio(name,i){
 if(npcPools[name].length)return;
 try{const buffer=await decodeSound(npcSamples[name],true);
 for(let j=0;j<npcLimits[name];j++)npcPools[name].push(makeNpcVoice(buffer,j+i*npcLimits[name]))
 }catch{}
}
function silenceNpc(voice,now,reset=false){
 if(voice.level!==0||voice.car)voice.gain.gain.setTargetAtTime(0,now,.071);
 if(voice.car){voice.car=null;voice.releaseAt=reset?now:now+.13}
 voice.level=0;if(reset)voice.releaseAt=now
}
function mixNpcAudio(on,now,listener,inTunnel){
 if(!Object.values(npcPools).some(p=>p.length))return;
 if(!on){for(const pool of Object.values(npcPools))for(const voice of pool)silenceNpc(voice,now,true);return}
 const heading=audioHeading(),budget=effectiveBudget(),duck=typeof policeRadioDucking==='function'?policeRadioDucking():1;
 for(const [kind,pool] of Object.entries(npcPools)){
   if(!pool.length)continue;
   // Silent/parked patrols never get a siren. Destroyed and finished cars
   // leave the audio scene immediately, including after a cinematic crash.
   const candidates=[];
   const limit=min(pool.length,kind==='engine'?(budget>=2?3:5):kind==='siren'?(budget>=2?2:3):kind==='truck'?(budget>=2?1:2):2);
   for(const o of opponents){
     if(o.finished||o.wreck||o.ghost||o.crashed&&o.speed<1.2)continue;
     if(kind==='siren'&&(!o.police||o.patrol))continue;
     if(kind==='truck'&&!o.truck||kind==='engine'&&o.truck)continue;
     if(kind==='skid'&&!(o.drift>.15||o.braking&&o.speed>9))continue;
     const params=npcSpatial(o,listener,heading,kind);if(params.gain<.0025)continue;
     const occupied=pool.some(v=>v.car===o);
     candidates.push({car:o,params,rank:params.gain*(occupied?1.17:1)})
   }
   candidates.sort((a,b)=>b.rank-a.rank);candidates.length=min(limit,candidates.length);
   for(const voice of pool){
     if(voice.car&&!candidates.some(q=>q.car===voice.car))silenceNpc(voice,now);
   }
   // Preserve active assignments; fade released voices before reusing them.
   for(const q of candidates){
     let voice=pool.find(v=>v.car===q.car);
     if(!voice){voice=pool.find(v=>!v.car&&v.releaseAt<=now);if(!voice)continue;
       voice.car=q.car;voice.lastOcclusion=-99;voice.occluded=false
     }
     if(now-voice.lastOcclusion>.18){
       voice.occluded=!lineOfSight(listener,q.car);
       const outside=tunnelAt(q.car.x,q.car.z)<.36;
       if(inTunnel>.65&&outside)voice.occluded=true;
       voice.lastOcclusion=now
     }
     const p=q.params,occlusion=voice.occluded,headroom=1/sqrt(max(1,candidates.length*.66));
     const level=p.gain*headroom*duck*(occlusion?(kind==='siren'?.47:.38):1);
     voice.gain.gain.setTargetAtTime(level,now,.10);voice.level=level;
     voice.pan?.pan.setTargetAtTime(p.pan,now,.078);
     voice.filter?.frequency.setTargetAtTime(occlusion?min(p.cutoff,kind==='siren'?1800:950):p.cutoff,now,.16);
     voice.node.playbackRate.setTargetAtTime(p.rate,now,.07)
   }
 }
}
function playSfx(name,volume=.5,rate=1,v=player){
 if(!profile.sound||!soundCtx||!oneShots.has(name)||stage!=='drive'||document.hidden||sfxVoices>=8)return;
 try{
   const node=soundCtx.createBufferSource(),gain=soundCtx.createGain();
   const d=dist2(v,player);if(d>85)return;
   node.buffer=oneShots.get(name);node.playbackRate.value=rate;gain.gain.value=volume/(1+d*.085);
   node.connect(gain);
   const pan=v!==player&&soundCtx.createStereoPanner?soundCtx.createStereoPanner():null;
   if(pan){pan.pan.value=npcSpatial(v,player,audioHeading(),'engine').pan;gain.connect(pan);pan.connect(soundCtx.destination)}else gain.connect(soundCtx.destination);
   if(echoSend)gain.connect(echoSend);sfxVoices++;
   node.onended=()=>{sfxVoices=max(0,sfxVoices-1);node.disconnect();gain.disconnect();pan?.disconnect()};
   node.start()
 }catch{}
}
function crashSound(impact,v){
 if(!soundCtx||dist2(v,player)>85||soundCtx.currentTime-lastCrashAudio<.12)return;
 lastCrashAudio=soundCtx.currentTime;
 const base=impact>=18?'crash-heavy':'crash-light',modern=base+'-v2',name=impact>=9&&impact<19&&oneShots.has('crash-mid')&&ash()<.74?'crash-mid':oneShots.has(modern)&&ash()<.84?modern:base;
 playSfx(name,clamp(impact/33,.25,.82),randRange(.87,1.12),v);
 if(impact>23&&oneShots.has('crash-light-v2'))playSfx('crash-light-v2',.13,randRange(1.02,1.22),v)
}
// Distinct tyre/chassis landings, with an independent cooldown from wall
// impacts. Intensity follows the actual vertical contact speed.
function landingSound(impact,v,g){
 if(!soundCtx||dist2(v,player)>65||soundCtx.currentTime-(v.landAudioAt??-99)<.25)return;
 v.landAudioAt=soundCtx.currentTime;
 const cue=impact>6.3?'land-heavy':'land-light';
 playSfx(oneShots.has(cue)?cue:'crash-light',clamp(impact*.072,.12,.76),randRange(.90,1.12),v);
 if(g===1&&impact>3.4)playSfx('gravel-impact',clamp(impact*.032,.10,.36),randRange(.86,1.20),v)
}
function suspensionSound(v){
 if(!soundCtx||soundCtx.currentTime-(v.bumpAudioAt??-99)<.29)return;
 const strength=max(...(v.wheelVel||[0]).map(abs));
 if(strength<.34)return;
 v.bumpAudioAt=soundCtx.currentTime;
 playSfx('gravel-impact',clamp(strength*.22,.07,.28),randRange(.83,1.25),v)
}
async function enableEngine(){
 if(!profile.sound)return;
 let loading=false;
 try{
   let Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
   if(!soundCtx){
     soundCtx=new Audio();
     // Real-time echo of existing engine audio; no synthetic audio source.
     try{echoSend=soundCtx.createGain();echoOut=soundCtx.createGain();const delay=soundCtx.createDelay(.8),feedback=soundCtx.createGain(),lp=soundCtx.createBiquadFilter();
       delay.delayTime.value=.19;feedback.gain.value=.30;lp.type='lowpass';lp.frequency.value=1400;echoSend.gain.value=0;echoOut.gain.value=.55;echoSend.connect(delay);delay.connect(lp);lp.connect(feedback);feedback.connect(delay);lp.connect(echoOut);echoOut.connect(soundCtx.destination);
     }catch{echoSend=null}
   }
   if(soundCtx.state==='suspended')await soundCtx.resume();
   if(typeof radioPrime==='function')radioPrime();
   if(sfxPending||loops.length)return;
   sfxPending=loading=true;
   const npcLoading=Promise.allSettled(Object.keys(npcPools).map(loadNpcAudio));
   const cues=Promise.allSettled(cueNames.map(async name=>{
     oneShots.set(name,await decodeSound(name))
   }));
   await Promise.allSettled(['motor','skid','squeal','rain','wind','garage-workshop','rain-heavy','helicopter','engine-load','nitro-loop'].map(async(file,i)=>{
     const buf=await (i===5?decodeSound(file,true).catch(()=>decodeSound('garage-ambience',true)):decodeSound(file,true));
     let node=soundCtx.createBufferSource(),gain=soundCtx.createGain();
     node.buffer=buf;node.loop=true;gain.gain.value=0;node.connect(gain);
     const pan=i===7&&soundCtx.createStereoPanner?soundCtx.createStereoPanner():null;
     if(pan){gain.connect(pan);pan.connect(soundCtx.destination)}else gain.connect(soundCtx.destination);
     let filter=null;
     if((i===0||i===8)&&soundCtx.createBiquadFilter){
       try{filter=soundCtx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=i===8?3500:5500;filter.Q.value=.6;gain.disconnect();gain.connect(filter);filter.connect(soundCtx.destination)}catch{filter=null;gain.connect(soundCtx.destination)}
     }
     if((i<3||i===8)&&echoSend)gain.connect(echoSend);node.start();loops[i]={node,gain,pan,filter}
   }));await Promise.allSettled([cues,npcLoading]);
   // Use the proven local motor sample if a normal-car asset is unavailable.
   if(!npcPools.engine.length&&loops[0]?.node.buffer)for(let j=0;j<npcLimits.engine;j++)npcPools.engine.push(makeNpcVoice(loops[0].node.buffer,j));
 }catch(e){tip('Ton ist in diesem Browser nicht verfügbar.')}
 finally{if(loading)sfxPending=false}
}
// Short tool-contact sample from the workshop recording, instead of synthetic menu bleeps.
let garageCueAt=-99;
function garageCue(kind='fit',volume=.20,position=0){
 if(!soundCtx||!profile.sound||stage!=='garage'||document.hidden||sfxVoices>=8||soundCtx.currentTime-garageCueAt<.12)return;
 const buffer=oneShots.get('garage-workshop-cue');if(!buffer)return;
 try{
   const node=soundCtx.createBufferSource(),gain=soundCtx.createGain(),pan=soundCtx.createStereoPanner?.();
   node.buffer=buffer;node.playbackRate.value=randRange(.96,1.06);gain.gain.value=volume*.75;
   node.connect(gain);if(pan){pan.pan.value=position;gain.connect(pan);pan.connect(soundCtx.destination)}else gain.connect(soundCtx.destination);
   sfxVoices++;garageCueAt=soundCtx.currentTime;node.onended=()=>{sfxVoices=max(0,sfxVoices-1);node.disconnect();gain.disconnect();pan?.disconnect()};node.start()
 }catch{}
}
function audioMix(input={}){
 if(typeof radioAudioState==='function')radioAudioState();
 if(!soundCtx)return;
 const duck=typeof policeRadioDucking==='function'?policeRadioDucking():1;
 const now=soundCtx.currentTime,v=player;
 const on=profile.sound&&stage==='drive'&&!document.hidden,garage=profile.sound&&stage==='garage'&&!document.hidden;
 const inTunnel=max(tunnelAt(v.x,v.z),underShelter(v.x,v.z)?.55:0);if(echoSend)echoSend.gain.setTargetAtTime(on?inTunnel*.67:0,now,.18);
 const gas=clamp(v.throttle??input.gas??0),tune=v.tune||profile.cars[v.id],character=isKei(v.id)?1.21:v.id===9?.80:v.id===7?.91:v.id===5?.86:[1,.99,.87,.73,1.16][tune?.engineSwap||0];
 if(!on||audioShiftCar!==v){audioShiftCar=v;audioShiftGear=v.gear;audioShiftUntil=0}
 else if(v.gear!==audioShiftGear){
   const up=v.gear>audioShiftGear;
   if(v.gear>0&&audioShiftGear>0&&v.speed>3){audioShiftUntil=now+(up?.13:.085);playSfx('gear-shift',.28+.21*gas,up?.97+character*.08:1.19,v);if(up&&gas>.75&&tune?.turbo)playSfx('turbo-pop',.14,1.12,v)}
   audioShiftGear=v.gear;
 }
 const activeBoost=on&&!!v.boosting;
 if(audioBoostCar!==v){audioBoostCar=v;audioBoostActive=false}
 if(activeBoost&&!audioBoostActive)playSfx('nitro-ignite',.63,.96,v);
 if(!activeBoost&&audioBoostActive&&on)playSfx('nitro-release',.39,1,v);
 audioBoostActive=activeBoost;
 const torqueCut=now<audioShiftUntil?.44:1,engineBlend=mixPlayerEngine(v,on,now,gas,torqueCut,duck);
 for(let i=0;i<10;i++){
   const loop=loops[i];if(!loop)continue;
   const slip=max((v.burnout||0)*.79,clamp(v.drift*.84+(v.braking?.33:0)+(v.handbrake?.24:0))*clamp(v.speed/9));
   const heavy=clamp((weatherState.rain-.52)*2.1),rotor=helicopter?clamp(1-dist2(helicopter,v)/235)*(overheadCover(v.x,v.z,v.y)?.22:1):0;
   const volume=i===9?(.14+.46*clamp(v.speed/35))*clamp(v.boostVisual||0):i===8?(loops[8]?(isKei(v.id)?.68:1)*(.052+.42*gas)*(.46+.54*v.rpm)*torqueCut:0):i===5?.40:i===6?heavy*.69*(1-inTunnel*.85):i===7?rotor*.58:i===0?(.13+.245*gas+(v.boosting?.06:0))*(loops[8]?.73:1.12)*torqueCut:i===1?slip*(v.ground?.43:.06):i===2?slip*(v.ground?.10:.68):i===3?max(weatherState.rain||0,v.washing?.82:0)*.52*(1-heavy*.52)*(1-inTunnel*.85):(.07+v.speed/180+(weatherState.storm||0)*.18+(weatherState.wind||0)*.25)*(1-inTunnel*.91);
   const support=i===0?1-engineBlend:i===8?1-engineBlend*.83:1;
   loop.gain.gain.setTargetAtTime((i===5?garage:on)?volume*support*(i===5?1:duck):0,now,i===8?.075:i>=5?.22:.053);
   if(loop.pan&&helicopter){const dx=helicopter.x-v.x,dz=helicopter.z-v.z;loop.pan.pan.setTargetAtTime(clamp((dx*cos(followYaw)+dz*sin(followYaw))/max(1,hypot(dx,dz)),-.95,.95),now,.19)}
   if(loop.filter)loop.filter.frequency.setTargetAtTime((i===8?1500:1250)+v.rpm*3950+gas*2100,now,.06);
   loop.node.playbackRate.setTargetAtTime(i===9?.93+.15*clamp(v.speed/55):i===8?(.33+1.66*v.rpm+.07*gas)*character*(now<audioShiftUntil?.91:1):i===0?(.47+1.56*v.rpm+.11*v.boosting)*character*(now<audioShiftUntil?.90:1):i===1?.81+.27*clamp(v.speed/30):i===2?.86+.18*clamp(v.speed/35)+(v.burnout||0)*.09:1,now,.05)
 }
 mixNpcAudio(on,now,v,inTunnel);
}
