// DOM and WebGL-call harness. Shader compilation is tested separately on GLES.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const file=f=>fs.readFileSync(path.join(__dirname,'../dist',f),'utf8'),html=file('index.html');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size,'duplicate DOM IDs');
assert(!ids.includes('padHud'),'no controller status badge');
assert.equal((html.match(/data-action="worldQuick"/g)||[]).length,1,'one world quick tile');
for(const tag of html.matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g))assert(fs.existsSync(path.join(__dirname,'../dist',tag[1])),tag[1]);
for(const fallback of [false,true]){
 const frames=[],events={},windowEvents={},store={},errors=[],els={},elements=[];
 let draws=0,boxes=0,checks=0,captures=0,lostContext=false;
 const context2d=new Proxy({createRadialGradient(){return this},createLinearGradient(){return this},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},fill(){boxes++}},{get:(t,k)=>k in t?t[k]:()=>{}});
 const gl=new Proxy({MAX_TEXTURE_SIZE:10,MAX_RENDERBUFFER_SIZE:11,FRAMEBUFFER_COMPLETE:1,drawingBufferWidth:1280,drawingBufferHeight:720,TEXTURE0:33984,
  isContextLost(){return lostContext},getShaderParameter(){return true},getProgramParameter(){return true},getParameter(){return 4096},checkFramebufferStatus(){return 1},getExtension(){return null},
  getUniformLocation(_,k){return k},drawElements(){draws++},vertexAttrib4f(...values){assert(values.every(Number.isFinite))},uniformMatrix4fv(n,f,m){checks++;assert([...m].every(Number.isFinite),n)},
  bufferData(n,a){assert(typeof a==="number"?a>0:!a.some(Number.isNaN))},bufferSubData(n,o,a){assert(o===0&&!a.some(Number.isNaN))}}, {get:(t,k)=>k in t?t[k]:typeof k==='string'&&k.startsWith('create')?()=>({}):()=>{}});
 class Element{
  constructor(id){
    this.id=id;this.dataset={};this.className='';this.style={};this.handlers={};this.width=1280;this.height=720;this.textContent='';this.hidden=false;
    this.firstElementChild={style:{}};this.lastElementChild={style:{}};this.attrs={};const cs=new Set();
    this.classList={add:n=>cs.add(n),remove:n=>cs.delete(n),contains:n=>cs.has(n),toggle:(n,b)=>{if(b??!cs.has(n))cs.add(n);else cs.delete(n)}};
    elements.push(this)
  }
  toBlob(cb){captures++;cb({})}
  getContext(k){if(k==='webgl')return fallback?null:gl;context2d.canvas=this;return context2d}
  setAttribute(k,v){this.attrs[k]=v}
  closest(){return this}
  focus(){doc.activeElement=this}blur(){if(doc.activeElement===this)doc.activeElement={}}
  getClientRects(){return this.hidden?[]:[{}]}
  scrollIntoView(){}
  click(){events.click({target:this,detail:0})}
  dispatchEvent(e){events[e.type]?.({target:this})}
  addEventListener(k,fn){this.handlers[k]=fn}
  setPointerCapture(){}getBoundingClientRect(){return {left:0,top:0,width:this.id==='paintBoard'?420:1280,height:this.id==='paintBoard'?190:720}}
  querySelector(sel){if(this.id==='parts'&&sel==='canvas[data-paint-board]'){if(!this.paintBoard){this.paintBoard=new Element('paintBoard');this.paintBoard.width=420;this.paintBoard.height=190}return this.paintBoard}return new Element('stub')}
  querySelectorAll(){return this.menuItems||[]}
  set innerHTML(v){this.content=v;if(this.id==='parts')this.paintBoard=null;if(v.includes('bigMap'))els.bigMap=new Element('bigMap')}
  get innerHTML(){return this.content}
  replaceWith(fresh){els[this.id]=fresh}
 }
 ids.forEach(k=>els[k]=new Element(k));
 els.modal.hidden=true;
 const holds=['brake','hand','boost'].map(k=>{let b=new Element(k);b.dataset.hold=k;return b});
 const doc={body:new Element('body'),documentElement:new Element('html'),activeElement:{},hidden:false,getElementById:k=>{assert(els[k],'missing '+k);return els[k]},createElement:k=>new Element(k),querySelector:()=>new Element('button'),querySelectorAll:k=>k==='[data-hold]'?holds:[],addEventListener:(k,f)=>events[k]=f};
 const pads=[];const env=vm.createContext({console:{warn:(...a)=>{if(!fallback)errors.push(a)},error:(...a)=>errors.push(a),log:console.log},document:doc,HTMLElement:Element,innerWidth:1280,innerHeight:720,devicePixelRatio:1,window:{},matchMedia:()=>({matches:false}),navigator:{getGamepads:()=>pads},addEventListener:(k,f)=>windowEvents[k]=f,requestAnimationFrame:fn=>frames.push(fn),localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},Event:class{constructor(type){this.type=type}}});
 env.URL={createObjectURL(){return 'blob:mock'},revokeObjectURL(){}};env.setTimeout=(fn)=>fn();
 const run=t=>vm.runInContext(t,env);
 for(const script of html.matchAll(/script src="([^"?]+)/g))run(file(script[1]));
 let clock=10;
 const step=(n=1,dt=33)=>{for(let i=0;i<n;i++){let f=frames.splice(0);clock+=dt;for(let func of f)func(clock);if(errors.length)throw Error(errors.map(e=>e.map(v=>v.stack||v).join(' ')).join('; '))}};
 const key=(k,down=true)=>windowEvents[down?'keydown':'keyup']({code:k,preventDefault(){}});
 function selectPart(k,value){const el=new Element('select');el.dataset.partSelect=k;el.value=String(value);events.change({target:el})}
 function selectGraphic(k,value){const el=new Element('select');el.dataset.graphicsSelect=k;el.value=String(value);events.change({target:el})}
 function click(act){const b=new Element('test');if(typeof act==='string')b.dataset.action=act;else b.dataset=act;events.click({target:b,detail:1})}
 const test=(a,b)=>assert.equal(run(a),b,a);
 step();click('settings');assert.equal((els.popBody.content.match(/class="settingsTile"/g)||[]).length,10);test('settingsTile',0);test("document.body.classList.contains('liveSettings')",true);assert(els.popBody.content.includes('aria-expanded="true"'));assert(els.popBody.content.includes('HDR Weißpunkt'));
 const ambient=new Element('input');ambient.dataset.calibration='ambientBrightness';ambient.value='145';events.input({target:ambient});events.change({target:ambient});test('profile.ambientBrightness',145);assert.equal(JSON.parse(store['sakura-garage-v3']).ambientBrightness,145);click('resetCalibration');test('profile.ambientBrightness',100);
 step(5);const prevDraws=draws,prevBoxes=boxes;step(2);assert(fallback?boxes>prevBoxes:draws>prevDraws,'live settings should render actual scene');test('stage','home');click({settingTile:'0'});test('settingsTile',-1);click({settingTile:'0'});test('settingsTile',0);assert(els.popBody.content.includes('Kantenglättung'));assert(els.popBody.content.includes('Scheinwerfer-Schatten'));test('profile.headlightShadows',true);click('headlightShadows');test('profile.headlightShadows',false);click('headlightShadows');test('profile.headlightShadows',true);test('profile.headlightTerrainShadows',false);assert(!els.popBody.content.includes('data-action="headlightTerrainShadows"'));assert(els.popBody.content.includes('Straßen, Gelände und Pflanzen werfen keine Scheinwerfer-Schatten'));
 assert(els.popBody.content.includes('Zusätzlich Screen-Space'));assert(els.popBody.content.includes('Lens Flare'));test('profile.rayTracing',false);click('rayTracing');test('profile.rayTracing',true);click('rayTracing');test('profile.rayTracing',false);const initialFlare=run('profile.postFlare');click('postFlare');test('profile.postFlare',(initialFlare+1)%3);click('postFlare');click('postFlare');test('profile.postFlare',initialFlare);
 { const before=run('JSON.stringify(profile)');click({graphicsPreset:'3'});test('graphicsPresetNow()',3);test('profile.shadowLevel',3);test('profile.resolution',4);test('profile.autoQuality',0);selectGraphic('shadowLevel',1);test('profile.shadowLevel',1);test('graphicsPresetNow()',-1);assert(els.popBody.content.includes('Eigene Mischung'));selectGraphic('quality',0);test('profile.plantLevel',3);run('profile=JSON.parse('+JSON.stringify(before)+');resizeGame()');click({settingTile:'0'});click({settingTile:'0'}) }
 assert(els.popBody.content.includes('Normal-Maps'));assert(els.popBody.content.includes('Bildfilter'));test('profile.visualFilter',0);test('profile.textureFilter',0);
 selectGraphic('normalDetail',3);test('profile.normalDetail',3);selectGraphic('textureFilter',5);test('profile.textureFilter',5);selectGraphic('visualFilter',4);test('profile.visualFilter',4);test("$('world').style.filter.includes('sepia')",true);
 selectGraphic('visualFilter',0);selectGraphic('textureFilter',0);selectGraphic('normalDetail',1);test("$('world').style.filter",'none');test('profile.antialias',1);click('antialias');test('profile.antialias',2);click('antialias');test('profile.antialias',3);click('antialias');test('profile.antialias',4);click('antialias');test('profile.antialias',0);click('antialias');test('profile.antialias',1);click('probeFps');step(110,1000/60);assert(els.popBody.content.includes('60 FPS'));test('refreshHint',60);
 click('probeFps');step(220,1000/120);assert(els.popBody.content.includes('120 FPS'));test('refreshHint',120);click('back');
 click('resolution');test('profile.resolution',1);test("$('world').height",720);click('resolution');test("$('world').height",fallback?720:900);for(let i=0;i<4;i++)click('resolution');test('profile.resolution',0);click('weatherMode');test('profile.weather',1);for(let i=0;i<11;i++)click('weatherMode');test('profile.weather',0);click('quality');test('profile.quality',2);click('quality');test('profile.quality',3);assert(els.popBody.content.includes('Ultra'));click('quality');test('profile.quality',0);click('quality');test('profile.quality',1);click('turbo120');test('effectiveBudget()',3);click('turbo120');test('profile.turbo120',false);click('toggleCinematic');test('profile.cinematic',false);click('toggleCinematic');test('profile.cinematic',true);click('npcVolume');test('profile.npcVolume',3);click('npcVolume');test('profile.npcVolume',0);click('npcVolume');click('npcVolume');test('profile.npcVolume',2);click('sirenVolume');test('profile.sirenVolume',3);click('sirenVolume');test('profile.sirenVolume',0);click('sirenVolume');click('sirenVolume');test('profile.sirenVolume',2);click('sound');click('seasonAuto');click('clockAuto');click('manualShift');test('profile.manualShift',true);assert.equal(JSON.parse(store['sakura-garage-v3']).manualShift,true);click('manualShift');test('profile.manualShift',false);click('back');click('controls');click('back');
 click('free');step(5);test('stage','drive');test('!!gpu.fallback',fallback);
 // Real gameplay HUD updates, including repair and all four engine states.
 for(const [damage,front,state,percent] of [[0,0,'good',100],[.50,.25,'moderate',59],[.7,.7,'critical',24],[.84,1,'limit',0]]){
  run('player.damage='+damage+';player.frontDamage='+front+';updateHUD()');
  assert.equal(els.engineCondition.attrs['data-engine-state'],state);
  assert.equal(els.engineCondition.attrs['aria-valuenow'],String(percent));
  assert.equal(els.engineConditionArc.attrs['stroke-dashoffset'],String(100-percent));
  assert(!els.ground.textContent.includes('⚠'));
  assert(els.enginePercent.content.startsWith(String(percent)));
 }
 run("serviceVehicle(player,'repair');updateHUD()");
 assert.equal(els.engineCondition.attrs['aria-valuenow'],'100');
 assert.equal(els.engineConditionArc.attrs['stroke-dashoffset'],'0');
 console.log('PASS engine HUD conditions, ring, accessible value and repair');
 // Condition tile: surface, road state and matching weather symbol.
 for(const [w,ground,text,state] of [['wet:0,snowCover:0',0,'Asphalt · Trocken','dry'],['wet:.2,snowCover:0',0,'Asphalt · Feucht','damp'],['wet:.8,snowCover:0',1,'Schotter · Nass','wet'],['wet:0,snowCover:1',2,'Schnee','snow'],['wet:0,snowCover:1',0,'Asphalt · Schnee','snow']]){
  assert.equal(run(`(()=>{const keep={...weatherState};Object.assign(weatherState,{season:0,${w}});const q=roadCondition({ground:${ground}});Object.assign(weatherState,keep);return q.text+'|'+q.state})()`),text+'|'+state)
 }
 for(const [name,hour,id] of [['Klar',12,'wxClear'],['Klar',23,'wxNight'],['Regen',12,'wxRain'],['Starkregen',12,'wxRain'],['Sonnenschauer',12,'wxShower'],['Gewitter',12,'wxStorm'],['Sturmregen',12,'wxStorm'],['Schneesturm',12,'wxSnow'],['Bodennebel',12,'wxFog'],['Nebel',12,'wxFog'],['Wolkig',12,'wxCloud']]){
  test(`weatherSymbol({weather:'${name}',hour:${hour}})`,id);assert(html.includes('id="'+id+'"'))
 }
 console.log('PASS condition tile: road state and weather symbols');
 key('Escape');click('settings');const settingsFrozen=run('JSON.stringify([race.t,player.x,player.z])');step(3);test('JSON.stringify([race.t,player.x,player.z])',settingsFrozen);click('back');click('resume');test('stage','drive');test("document.body.classList.contains('liveSettings')",false);
 // Benchmark runs actual gameplay sampling without changing the save.
 if(!fallback){
   key('Escape');test('stage','paused');click('settings');click('gameBenchmark');assert(els.popBody.content.includes('Messung starten'));click('benchmarkStart');test('stage','drive');test('!!gameBenchmark',true);
   run('for(let i=0;i<=720;i++)sampleGameBenchmark(i*1000/60,3)');
   test('!!gameBenchmark',false);test('Math.round(lastGameBenchmark.fps)',60);test('lastGameBenchmark.cpu',3);assert(els.benchmarkHud.hidden);
   key('Escape');click('settings');click('gameBenchmark');assert(els.popBody.content.includes('1 % Low'));assert(els.popBody.content.includes('60.0'));click('benchmarkStart');run('cancelGameBenchmark()');test('gameBenchmark',null)
   console.log('PASS in-game benchmark menu, resume, results and cancellation');
 }
 // Confirm/cancel bulk deletion; only reports are removed.
 run("storeWorldReport(makeReportDraft(player),'Test A','Sound',30);storeWorldReport(makeReportDraft(player),'Test B','Sonstiges',20)");
 click('reports');assert(els.popBody.content.includes('Alle Meldungen löschen'));click('reportDeleteAll');assert(els.popBody.content.includes('2 gespeicherte'));click('back');test('worldReports.length',2);
 click('reportDeleteAll');click('reportConfirmDeleteAll');test('worldReports.length',0);test('readWorldReports().length',0);assert(!els.popBody.content.includes('Alle Meldungen löschen'));click('back');test('stage','drive');
 console.log('PASS bulk reports confirmation, cancel, delete and reload');
 run('race.wanted=3;markSeen(race,player);updateHUD()');test("$('wanted').hidden",false);
 assert.equal((els.stars.content.match(/class="lit"/g)||[]).length,3);
 assert(els.policeIntel.content.includes('eyeIcon'));assert(els.policeIntel.content.includes('carIcon'));
 assert(els.shopDistance.content.includes('wrench'));assert(!els.shopDistance.content.includes(' m'));
 run('race.seen=false;updateHUD()');assert(els.policeIntel.content.includes('targetIcon'));
 run('race.wanted=0;updateHUD()');test("$('wanted').hidden",true);
 key('KeyW');step(5);key('KeyW',false);test('player.speed>0',true);
 key('F2');test('stage','photo');const photoTime=run('race.t'),frozenWall=run('wall');click('photoLeft');step(3);test('race.t',photoTime);test('wall',frozenWall);
 if(!fallback){
   const original=els.world;
   run('var recoveryRace=race,recoveryPlayer=player,recoveryCars=opponents,recoveryTile=worldTiles.values().next().value,recoveryProp=[...worldTiles.values()].flatMap(t=>t.breakables)[0]; recoveryProp.broken=true;brokenRoadside.add(recoveryProp);var lostRenderer=gpu');
   lostContext=true;let prevented=false;original.handlers.webglcontextlost({preventDefault(){prevented=true}});
   assert(prevented);test('gpu.fallback',true);assert.notEqual(els.world,original);
   step(2);test('race.t',photoTime);test('wall',frozenWall);
   lostContext=false;original.handlers.webglcontextrestored({});step(2);
   assert.equal(els.world,original);test('!!gpu.fallback',false);
   test('gpu!==lostRenderer&&race===recoveryRace&&player===recoveryPlayer&&opponents===recoveryCars',true);
   test('worldTiles.get(recoveryTile.key)===recoveryTile&&recoveryProp.broken&&brokenRoadside.has(recoveryProp)',true);
   test('race.t',photoTime);test('wall',frozenWall);test('recoveringCanvas',null);
   test('graphicsSafety',true);test('effectiveBudget()',3);test('activeAA()',0);assert(els.world.height<=720);assert(els.graphicsRecovery.hidden);
   // Also recover when no browser restoration event will ever arrive.
   run('useFallback()');test('gpu.fallback',true);test('recoveringCanvas',null);assert(!els.graphicsRecovery.hidden);
   click('retryGraphics');test('!!gpu.fallback',false);test('race===recoveryRace&&player===recoveryPlayer',true);assert(els.graphicsRecovery.hidden);
   run('toggleGraphicsSafety()');test('graphicsSafety',false);
   run('recoveryProp.broken=false;brokenRoadside.delete(recoveryProp);dirtyRoadside(recoveryProp)');
   console.log('PASS context loss -> playable Canvas -> restored WebGL with same frozen game and world state');
 }
 // Photo services are temporary render overrides until exit; free drive commits chosen changes.
 run('Object.assign(player,{dirt:.78,bodyWet:.6,damage:.82,frontDamage:.7,rearDamage:.3,leftDamage:.4,rightDamage:.2,steerDamage:.3})');
 click('photoClean');click('photoRepair');test('photoCondition.clean&&photoCondition.repair',true);
 assert.equal(els.photoClean.attrs['aria-pressed'],'true');assert.equal(els.photoRepair.attrs['aria-pressed'],'true');
 assert(els.photoServiceStatus.textContent.includes('übernehmen'));
 run('var restoreCondition=applyPhotoCondition(player)');test('player.dirt+player.bodyWet+photoDamageKeys.reduce((sum,k)=>sum+player[k],0)',0);run('restoreCondition()');
 test('player.dirt',.78);test('player.damage',.82);test('player.leftDamage',.4);
 click('photoClean');test('photoCondition.clean',false);click('photoClean');
 step();test('player.dirt',.78);test('player.damage',.82);test('race.t',photoTime);test('wall',frozenWall);
 click('photoSave');step();assert.equal(captures,1);click('photoExit');test('stage','drive');
 test('player.dirt+player.bodyWet+photoDamageKeys.reduce((sum,k)=>sum+player[k],0)',0);
 // Wanted or race mode: never wipe actual damage, dirt or wetness, even when taking a photo.
 run('race.wanted=3;Object.assign(player,{dirt:.63,bodyWet:.52,damage:.77,rearDamage:.3})');
 key('F2');test('stage','photo');assert(els.photoServiceStatus.textContent.includes('Nur fürs Foto'));
 click('photoClean');click('photoRepair');step();test('player.dirt',.63);test('player.damage',.77);
 click('photoExit');test('stage','drive');test('player.dirt',.63);test('player.damage',.77);test('player.rearDamage',.3);test('race.wanted',3);
 run('race.wanted=0;var raceIndexBeforePhoto=race.index;race.index=1');key('F2');test('photoServiceCanCommit()',false);click('photoRepair');click('photoExit');test('player.damage',.77);run('race.index=raceIndexBeforePhoto;serviceVehicle(player,"repair");serviceVehicle(player,"clean")');
 console.log('PASS photo condition: frozen preview, reversible, commits only in free drive without pursuit');
 const pointer={clientX:3,clientY:5,pointerId:67,preventDefault(){}};
 els.world.handlers.pointerdown(pointer);els.world.handlers.pointermove({...pointer,clientX:82});step();test('cameraTurn>.1',true);els.world.handlers.pointerup(pointer);
 const steer=els.touchSteer.handlers;
 steer.pointerdown(pointer);steer.pointermove({...pointer,clientX:240,clientY:-210});test('touchForward>0',true);test('touchSteerValue>0',true);test('readInput().steer>0',true);steer.pointercancel(pointer);test('touchSteerValue',0);
 // Sample visible frame rate and persistent grass/snow trails.
 run("Object.assign(player,spawn({x:-850,z:300,a:0}));weatherState.season=3;weatherState.sTo=3;player.vz=-16;player.speed=16;player.u=16;race.amnesty=99");
 key('KeyW');step(26);key('KeyW',false);test('skids.length>0',true);test('currentFps>0',true);
 run("resetFx(true)");test('skids.length>0',true);
 holds[0].handlers.pointerdown(pointer);test('readInput().brake',1);holds[0].handlers.pointerup(pointer);test('readInput().brake',0);
 const standardPad={connected:true,id:'Standard test controller',mapping:'standard',axes:[.5,0,0,-.6],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 pads.push(standardPad);standardPad.buttons[7].value=.55;test('readInput().gas',.55);test('readInput().steer>0',true);test('readInput().lookY<0',true);test('gamepadPresent',true);
 // Every press toggles once, including when simulation time is frozen.
 const button=(n,down)=>standardPad.buttons[n]={pressed:down,value:down?1:0};
 // v54: controller camera and lookback are independent, analog pedals
 // never change slots, shoulder shifts edge-trigger once per press.
 const cameraBefore=run('cameraMode');
 button(12,true);run('padState()');test('cameraMode',(cameraBefore+1)%4);
 run('padState()');test('cameraMode',(cameraBefore+1)%4);button(12,false);run('padState()');
 button(3,true);test('readInput().back',true);test('cameraMode',(cameraBefore+1)%4);button(3,false);test('readInput().back',false);
 button(0,true);test('readInput().hand',true);button(0,false);run('padState()');
 run("var shiftTestPlayer=player;player=spawn({x:-850,z:300,a:0});profile.manualShift=true");
 standardPad.buttons[6].value=.38;test('readInput().gas',.55);test('readInput().brake',.38);
 button(5,true);run('padState()');test('player.shiftRequest',1);run('padState()');test('player.shiftRequest',1);
 run('drive(player,{steer:0},STEP);drive(player,{steer:0},STEP)');test('player.gear',2);test('player.shiftRequest',0);
 button(5,false);run('padState()');button(4,true);test('readInput().boost',false);
 run('drive(player,{steer:0},STEP)');test('player.gear',1);button(4,false);run('padState()');
 key('PageUp');key('PageUp');key('PageUp',false); // separate non-repeat keyboard events
 run('drive(player,{steer:0},STEP);drive(player,{steer:0},STEP)');test('player.gear',3);
 run("player=shiftTestPlayer;profile.manualShift=false;updateHUD()");test("$('touchShift').hidden",true);
 standardPad.buttons[6].value=0;

 button(11,true);run("padState()");test('stage','photo');const frozen=run('elapsedSim');step(3);test('stage','photo');test('elapsedSim',frozen);
 button(11,false);run("padState()");button(11,true);run("padState()");test('stage','drive');button(11,false);run("padState()");
 button(14,true);run("padState()");test('player.signal',-1);test('signalLit(player,-1)',true);button(14,false);run("padState()");
 button(15,true);run("padState()");test('player.signal',1);button(15,false);run("padState()");
 button(13,true);run("padState()");test('player.signal',2);button(13,false);run("padState()");button(13,true);run("padState()");test('player.signal',0);button(13,false);run("padState()");
 key('KeyZ');key('KeyZ',false);test('player.signal',-1);click('signalLeft');test('player.signal',0);
 standardPad.buttons[9]={pressed:true,value:1};step();test('stage','paused');standardPad.buttons[9]={pressed:false,value:0};step();standardPad.buttons[9]={pressed:true,value:1};step();test('stage','drive');pads.length=0;step();test('gamepadPresent',false);
 for(let j=0;j<4;j++){click('camera');step()}
 const expectedSeason=run('wrap(round(weatherState.sTo)+1,4)');click('season');click('time');step();test('weatherState.sTo',expectedSeason);test('profile.autoSeason',false);
 // One compact world tile, immediate preview, persistent selections and keyboard close.
 const oldWeather=run('worldSelection("weather")'),oldSeason=run('worldSelection("season")'),oldTime=run('worldSelection("time")');
 const pickWorld=(k,v)=>{const el=new Element('select');el.dataset.worldSelect=k;el.value=String(v);events.change({target:el})};
 click('worldQuick');test('stage','paused');test('liveSettingsActive()',true);
 assert(els.modal.classList.contains('worldQuickOpen'));assert.equal(els.worldQuickButton.attrs['aria-expanded'],'true');
 for(const k of ['time','weather','season'])assert.equal((els.popBody.content.match(new RegExp('data-world-select="'+k+'"','g'))||[]).length,1);
 const worldFrozen=run('JSON.stringify([race.t,player.x,player.z])');
 pickWorld('time',6);pickWorld('season',4);pickWorld('weather',1);step(3);
 test('weatherState.hour',22);test('weatherState.season',3);test('weatherState.snow',0);test('currentWorldStatus().weather','Klar');test('currentWorldStatus().season','Winter');
 assert.equal(els.liveTime.textContent,'22:00');assert.equal(els.liveWeather.textContent,'Klar');
 test('JSON.stringify([race.t,player.x,player.z])',worldFrozen);
 pickWorld('season',2);pickWorld('weather',9);step(3);
 test('weatherState.season',1);test('currentWorldStatus().weather','Schneesturm');test('currentWorldStatus().season','Sommer');
 assert.equal(JSON.parse(store['sakura-garage-v3']).weather,9);
 pickWorld('season',oldSeason);pickWorld('weather',oldWeather);pickWorld('time',oldTime);
 key('Escape');test('stage','drive');assert(!els.modal.classList.contains('worldQuickOpen'));assert.equal(els.worldQuickButton.attrs['aria-expanded'],'false');
 click('worldQuick');click('resume');test('stage','drive');test('liveSettingsActive()',false);
 click('pause');assert(els.popBody.content.includes('data-action="worldQuick"'));click('worldQuick');click('back');test('stage','paused');assert(!els.modal.classList.contains('worldQuickOpen'));click('resume');test('stage','drive');
 console.log('PASS single world quick tile, live preview, preset persistence, keyboard close and pause-menu access');

 click('map');assert(els.popBody.content.includes('Entdeckungen'));assert(els.popBody.content.includes('Waschanlagen'));click({wash:'0'});test('waypoint','wash:0');click({waypoint:'view'});test('stage','paused');test('waypoint','view');
 click({mapMode:'append'});click({waypoint:'meet'});test('navigationStops().length',2);click('mapUndo');test('navigationStops().length',1);
 click('resume');step();test('stage','drive');test('waypoint','view');click('map');click('clearWaypoint');test('waypoint',null);click({mapMode:'travel'});click({zone:'1'});step();test('stage','drive');
 // Default click is a route, while the explicit travel mode keeps teleport.
 click('map');assert(els.popBody.content.includes('width="1200"'));assert(els.popBody.content.includes('Klick / Tap'));
 assert(els.popBody.content.includes('data-map-theme="auto"'));assert(els.popBody.content.includes('Straßensperre'));
 click({mapTheme:'day'});test('profile.mapTheme','day');assert.equal(els.bigMap.dataset.mapTheme,'day');
 click({mapTheme:'night'});test('profile.mapTheme','night');assert.equal(els.bigMap.dataset.mapTheme,'night');
 assert.equal(JSON.parse(store['sakura-garage-v3']).mapTheme,'night');
 click({mapTheme:'auto'});test('profile.mapTheme','auto');test('navigationTheme("auto",12)','day');test('navigationTheme("auto",23)','night');
 console.log('PASS persistent map themes, automatic time switching and atlas controls');
 click('mapZoomIn');test('bigMapView.zoom>1',true);click('mapReset');test('bigMapView.zoom',1);
 const touchMap=els.bigMap.handlers;touchMap.pointerdown({pointerId:1,clientX:500,clientY:300});touchMap.pointerdown({pointerId:2,clientX:600,clientY:300});touchMap.pointermove({pointerId:2,clientX:700,clientY:300});test('bigMapView.zoom>1.5',true);touchMap.pointerup({pointerId:2});touchMap.pointerup({pointerId:1});touchMap.click({clientX:600,clientY:300});test('waypoint',null);click('mapReset');test('bigMapView.zoom',1);
 run('player.damage=.37;player.nitro=26');const target=run('landmarks.find(l=>l.id==="meet").p');
 const mapClick={clientX:(target.x/run("MAP_EDGE*2")+.5)*1280,clientY:(target.z/run("MAP_EDGE*2")+.5)*720};
 els.bigMap.handlers.click(mapClick);test('stage','paused');test('waypoint','meet');test('currentNavigation().reachable',true);
 click({mapMode:'travel'});els.bigMap.handlers.click(mapClick);test('stage','drive');test('player.damage',.37);test('player.nitro',26);test('dist2(player,landmarks.find(l=>l.id==="meet").p)<45',true);
 run('race.wanted=0;player.dirt=.87;player.bodyWet=.45;player.damage=.45;player.frontDamage=.4');click('pause');assert(els.popBody.content.includes('Auto reinigen'));click('serviceClean');test('player.dirt',0);test('player.bodyWet',0);click('serviceRepair');test('player.damage',0);test('player.frontDamage',0);click('resume');test('stage','drive');
 run('race.wanted=1');click('map');const before=run('player.x');click({mapMode:'travel'});test('mapMode','route');els.bigMap.handlers.click({clientX:400,clientY:400});test('stage','paused');test('player.x',before);test('race.wanted',1);test('navigationStops().length',1);run('race.wanted=0;player.damage=0');click('clearWaypoint');click('resume');step();

 click('pause');click('garage');step();test('stage','garage');
 test('garageGroup().id','paint');assert(els.garageSections.content.includes('data-section="perf"')&&!els.partTabs.content.includes('data-tab="engine"'),'look and performance are separate');click({section:'wheels'});test('shopTab','rims');assert(els.parts.content.includes('Felgendesign'));assert(els.parts.content.includes('data-tune-range="frontRimSize"'),'rim size next to the rims');assert(els.parts.content.includes('Felgenmaterial'));selectPart('rim',19);test('build.rim',19);selectPart('rimFinish',7);test('build.rimFinish',7);
 click({model:'15'});step();test('garageView.id',15);test('garageView.tune.finish',2);click({model:'16'});step();test('garageView.id',16);click({model:'17'});step();click({tab:'front'});click({part:'hood',value:'2'});step();click({part:'splitter',value:'2'});selectPart('exhaust',4);step();test('build.exhaust',4);selectPart('exhaust',2);step();
 test('garageView.id',17);test('build.hood',2);test('build.splitter',2);test('costTotal()>profile.credits',true);
 click({model:'16'});step();click({tab:'paint'});click({part:'finish',value:'3'});step();test('garageView.tune.finish',3);
 click({model:'15'});step();click({tab:'paint'});click({part:'paint',value:'3'});step();test('costTotal()',6550);const beforePurchase=run('profile.credits');click('buy');
 test('profile.active',15);test('profile.credits',beforePurchase-6550);test('profile.cars[15].paint',3);
 click({part:'paint',value:'2'});click('buy');click({part:'paint',value:'3'});test('costTotal()',0);click('buy');
 click({section:'perf'});click({part:'engine',value:'1'});click('buy');test('profile.credits',beforePurchase-8150);test('profile.cars[15].engine',1);
 click({part:'engine',value:'3'});click('buy');test('profile.credits',beforePurchase-8150);test('profile.cars[15].engine',1);
 click({model:'15'});click({tab:'paint'});assert(els.parts.content.includes('Sekundärfarbe 1'));assert(els.parts.content.includes('Sekundärfarbe 2'));assert(els.parts.content.includes('data-custom-color="customPaint3"'));
 assert.equal((els.parts.content.match(/<select/g)||[]).length,6);click({tab:'wrap'});assert(els.parts.content.includes('data-tune-range="wrapScale"'));
 click({partStep:'1',stepKey:'livery'});test('build.livery',1);click({partStep:'-1',stepKey:'livery'});test('build.livery',0);
 selectPart('livery',1);test('build.livery',1);assert(els.parts.content.includes('Automatisch · Folierung'));test("paintHex(build,1)!==paintHex(build)",true);selectPart('livery',0);
 click({tab:'extralamps'});assert(els.parts.content.includes('data-custom-color="customNeon"'));
 run("adjustGarageValue('customNeon','#11f2c0')");test("neonHex(build)",'#11f2c0');selectPart('neon',1);
 const padSelect=new Element('pad-select');padSelect.tagName='SELECT';padSelect.dataset.partSelect='paint2';padSelect.options=Array(9).fill({});padSelect.selectedIndex=0;
 Object.defineProperty(padSelect,'value',{get(){return String(this.selectedIndex)}});
 els.garage.menuItems=[padSelect];els.parts.menuItems=[padSelect];doc.activeElement=padSelect;
 const rawPad={connected:true,id:'Unmapped gamepad',mapping:'',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 pads.push(rawPad);rawPad.buttons[15]={pressed:true,value:1};step();test('gamepadPresent',true);test('build.paint2',1);
 rawPad.buttons[15]={pressed:false,value:0};step();pads.length=0;els.garage.menuItems=[];els.parts.menuItems=[];step();selectPart('paint2',0);

 selectPart('paint2',3);selectPart('finish3',2);test('build.neon',1);test('costTotal()',800);
 run("adjustGarageValue('customPaint','#355fae');adjustGarageValue('customPaint2','#ffaf2a');adjustGarageValue('customPaint3','#0aeba1')");
 click({tab:'calipers'});selectPart('frontBrakeColor','custom');run("adjustGarageValue('customBrakeFront','#12ab34')");test("brakeHex(build,'front')",'#12ab34');selectPart('frontBrakeColor',2);test('build.customBrakeFront','');
 click({tab:'kit'});assert(els.parts.content.includes('data-tune-range="bodyWidth"'));click({tab:'exhaust'});assert(els.parts.content.includes('data-tune-range="exhaustLength"'));
 run("adjustGarageValue('bodyWidth',108);adjustGarageValue('wheelSize',104);adjustGarageValue('rideHeight',5)");
 click({tab:'free'});assert(els.parts.content.includes('Freie Lackierfläche'));let paintBoard=els.parts.paintBoard;
 const brush={clientX:100,clientY:90,pointerId:16,button:0,preventDefault(){}};
 paintBoard.handlers.pointerdown(brush);paintBoard.handlers.pointermove({...brush,clientX:200});paintBoard.handlers.pointerup(brush);
 step();test('build.freePaint.length',1);test('build.freePaint[0].points.length',2);test('garageView.tune.freePaint[0].zone',0);
 click({paintTool:'eraser'});paintBoard=els.parts.paintBoard;paintBoard.handlers.pointerdown(brush);paintBoard.handlers.pointerup(brush);test('build.freePaint[1].erase',true);click('paintUndo');test('build.freePaint.length',1);click('paintRedo');test('build.freePaint.length',2);click('paintUndo');click({paintTool:'pen'});
 assert(els.parts.content.includes('data-paint-layer'));assert(els.parts.content.includes('data-paint-stamp'));
 click({paintLayer:'2'});
 const stampSelect=new Element('select');stampSelect.dataset.paintStamp='';stampSelect.value='3';events.change({target:stampSelect});
 paintBoard=els.parts.paintBoard;paintBoard.handlers.pointermove(brush);test('paintCursor.zone',0);paintBoard.handlers.pointerdown(brush);paintBoard.handlers.pointerup(brush);
 test('build.freePaint[1].layer',2);test('build.freePaint[1].stamp',3);click('paintClear');test('build.freePaint.length',1);
 click({paintLayer:'0'});stampSelect.value='0';events.change({target:stampSelect});
 step();test('garageView.tune.bodyWidth',108);test("paintHex(garageView.tune,2)",'#0aeba1');click('buy');
 test('profile.cars[15].freePaint.length',1);test('profile.cars[15].bodyWidth',108);test('profile.cars[15].stickers',undefined);test('profile.cars[15].finish3',2);test("paintHex(profile.cars[15],1)",'#ffaf2a');

 click('back');step();test('stage','drive');test('player.id',15);test('player.spec.hp>models[15].hp',true);test('player.spec.hp===spec(15).hp',true);
 key('Escape');test('stage','paused');click('resume');key('KeyG');test('stage','garage');click('back');key('KeyR');step();
 for(let k=1;k<=4;k++){
   click('pause');click('home');click('events');click({event:k});step(2);test('stage','count');test('race.index',k);
   run('race.count=.012');step(2);test('stage','drive');click('pause');click('recover');step();test('stage','drive')
 }
 run('race.t=109.99');step();test('stage','result');click('restart');step();test('stage','count');key('Escape');click('home');test('stage','home');
 const activeBefore=run('profile.active'),creditBefore=run('profile.credits');
 click('showroom');step(4);test('showroomOnly',true);test('stage','garage');assert.equal(els.partTabs.hidden,true);assert.equal(els.garagePurchase.hidden,true);test('garageView.showroom',true);
 click('showroomNext');step();test('garageView.id',run('garageCars[wrap(garageCars.indexOf('+activeBefore+')+1,garageCars.length)]'));test('profile.active',activeBefore);test('profile.credits',creditBefore);click('buy');test('profile.credits',creditBefore);click('back');test('stage','home');
 assert(store['sakura-garage-v3']);assert(!errors.length);
 store.unrelated='keep';store.sakuraBest='300';store['sakura-rally-ghost-v1']='old';
 click('settings');click('resetAllPrompt');assert(els.popBody.content.includes('endgültig löschen'));assert(store.sakuraBest);click('back');assert(store.sakuraBest);
 click('resetAllPrompt');click('resetAll');test('stage','home');test('profile.credits',8500);test('profile.active',0);test('profile.quality',1);
 assert.equal(store.unrelated,'keep');assert(!store.sakuraBest&&!store['sakura-rally-ghost-v1']);

 if(!fallback)assert(draws>8&&checks>6);else assert(boxes>300);
 console.log('PASS',fallback?'Canvas fallback':'WebGL calls','draws',draws,'polygons',boxes,'matrices',checks);
}
