'use strict';
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const btn=(label,action,ico='',primary=false)=>'<button class="action'+(primary?' primary':'')+'" data-action="'+action+'">'+(ico?icon(ico):'')+label+'</button>';
const menuBox=$('modal'),popup=$('popup');
let showroomOnly=false,settingsTile=-1,calibrationDirty=false;
function liveSettingsActive(){return !menuBox.hidden&&['settings','worldQuick'].includes(dialogs.at(-1))}
function setWorldQuickOpen(open){menuBox.classList.toggle('worldQuickOpen',open);$('worldQuickButton').setAttribute('aria-expanded',String(open))}
function flushCalibration(){if(calibrationDirty){calibrationDirty=false;saveGame()}}
function calibrationLabel(key,value=calibrationValue(key)){
 return key==='hdrPeakScale'?(value/100).toFixed(2)+'×':key==='hdrBlackPoint'?value.toFixed(1)+' %':Math.round(value)+' %'
}
function calibrationRange(label,key){
 const r=calibrationRanges[key],v=calibrationValue(key);
 return '<label class="calibrationControl"><span>'+label+'<output>'+calibrationLabel(key,v)+'</output></span><input type="range" aria-label="'+label+'" data-calibration="'+key+'" min="'+r.min+'" max="'+r.max+'" step="'+r.step+'" value="'+v+'"></label>'
}

let dialogs=[],garageReturn='home',shopModel=0,shopTab=0,build=null,tipTimer=0,rendering=false;
let backTo=null,stickerSlot=0,liveSelect=null,previewAngle=null;
let paintZone=0,paintBrushColor='#ff385f',paintBrushSize=6,paintErase=false,paintStroke=null,paintBoardPending=false,paintLayer=0,paintStamp=0,paintRotation=0,paintCursor=null;
let reportDraft=null;
const reportEscape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function beginReport(p=player,source='Fahrzeug'){reportDraft=makeReportDraft(p,source);dialog('reportEdit')}
function reportMeta(r){return reportEscape(r.district)+' · X '+round(r.x)+' / Z '+round(r.z)+' · Höhe '+round(r.y||0)+' m · '+reportEscape(r.conditions?.time||'')+' · '+reportEscape(r.conditions?.weather||'')+' · '+reportEscape(r.conditions?.season||'')}
function reportEditPanel(){
 const r=reportDraft;if(!r){closePanel();return}
 showPop('Stelle melden','<div class="reportForm"><p class="reportMeta">'+reportMeta(r)+'</p><label>Kategorie<select data-report-category>'+REPORT_CATEGORIES.map(k=>'<option '+(r.category===k?'selected':'')+'>'+reportEscape(k)+'</option>').join('')+'</select></label><label>Umkreis (Meter)<input type="number" min="5" max="150" step="5" data-report-radius value="'+clamp(Number(r.radius)||30,5,150)+'"></label><label>Was soll an dieser Stelle angepasst werden?<textarea maxlength="1000" data-report-comment placeholder="Beschreibe das Problem oder die gewünschte Änderung.">'+reportEscape(r.comment)+'</textarea></label><div class="actions">'+btn('Meldung speichern','reportSave','reportIcon',true)+btn('Abbrechen','back')+(worldReports.some(o=>o.id===r.id)?btn('Meldung löschen','reportDelete','resetIcon'):'')+'</div></div>');
}
function reportListPanel(){
 const items=worldReports.map((r,i)=>'<article class="reportEntry"><strong>'+(i+1)+'. '+reportEscape(r.category)+' · '+round(r.radius||30)+' m</strong><small>'+reportMeta(r)+'</small><p>'+reportEscape(r.comment)+'</p><div class="actions"><button class="action" data-report-edit="'+reportEscape(r.id)+'">'+icon('reportIcon')+'Bearbeiten</button><button class="action" data-report-focus="'+reportEscape(r.id)+'">'+icon('mapIcon')+'Karte</button>'+(race?.index===0?'<button class="action" data-report-route="'+reportEscape(r.id)+'">'+icon('targetIcon')+'Route</button>':'')+'</div></article>').join('');
 showPop('Weltmeldungen','<p class="helpText">Markiere Stellen direkt in der Welt oder auf der Karte. Meldungen bleiben in diesem Browser. Exportiere die JSON-Datei, um sie weiterzugeben.</p><div class="actions">'+btn('Hier melden','reportHere','reportIcon',true)+btn('JSON exportieren','reportExport','pin')+(worldReports.length?'<button class="action danger" data-action="reportDeleteAll">'+icon('resetIcon')+'Alle Meldungen löschen</button>':'')+'</div><div class="reportList">'+(items||'<p class="helpText">Noch keine Meldung vorhanden.</p>')+'</div>',true)
}
function saveReportPanel(){
 const body=$('popBody'),comment=body.querySelector('[data-report-comment]')?.value,category=body.querySelector('[data-report-category]')?.value,radius=body.querySelector('[data-report-radius]')?.value;
 const saved=storeWorldReport(reportDraft,comment,category,radius);
 if(!saved){tip('Bitte einen Kommentar eingeben (maximal 150 Meldungen).');return}
 reportDraft=null;closePanel();tip(saved.persisted?'Meldung gespeichert.':'Meldung nur im Arbeitsspeicher – bitte exportieren.')
}
function showReportExport(){showPop('Meldungen exportieren','<p class="helpText">Datei herunterladen und im Chat anhängen. Es wird nichts automatisch gesendet.</p><textarea class="reportExport" readonly>'+reportEscape(exportWorldReports())+'</textarea><div class="actions">'+btn('JSON herunterladen','reportDownload','pin',true)+btn('Zurück','back')+'</div>')}
function downloadReports(){const blob=new Blob([exportWorldReports()],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='sakura-weltmeldungen.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)}
const bigMapView={x:0,z:0,zoom:1};let mapMode='route';
function drawBigMap(){const c=$('bigMap');if(c){renderMap(c.getContext('2d'),true);updateMapPlanning()}}
function setMapTheme(mode){
 if(!['auto','day','night'].includes(mode))return;
 profile.mapTheme=mode;saveGame();drawBigMap()
}
function mapThemeControls(){
 return '<div class="mapThemeControls" role="group" aria-label="Kartendarstellung">'+[['auto','Auto'],['day','Tag'],['night','Nacht']].map(([mode,label])=>'<button data-map-theme="'+mode+'" aria-pressed="'+String((profile.mapTheme||'auto')===mode)+'">'+label+'</button>').join('')+'</div>'
}
function updateMapPlanning(){
 const body=$('popBody'),summary=body.querySelector('[data-nav-summary]'),nav=currentNavigation();
 const modeText=body.querySelector('[data-map-instruction]'),resume=body.querySelector('[data-map-resume]');
 if(resume)resume.textContent=nav?'Route fahren':'Weiterfahren';
 if(modeText)modeText.textContent=mapMode==='report'?'Klick / Tap = Stelle melden oder vorhandenen Pin öffnen.':race?.index?'Folge den markierten Kontrolltoren.':mapMode==='travel'?'Klick / Tap = Schnellreise zur nächsten sicheren Straße.':mapMode==='append'?'Klick / Tap = Zwischenziel hinzufügen.':'Klick / Tap = neues Routenziel setzen.';
 for(const el of body.querySelectorAll('[data-map-mode]')){const selected=el.dataset.mapMode===mapMode;el.setAttribute('aria-pressed',String(selected));el.classList.toggle('selected',selected)}
 for(const el of body.querySelectorAll('[data-nav-clear]'))el.disabled=!nav;
 for(const el of body.querySelectorAll('button[data-map-theme]'))el.setAttribute('aria-pressed',String(el.dataset.mapTheme===(profile.mapTheme||'auto')));
 const legend=body.querySelector('[data-map-legend]'),theme=navigationTheme();
 if(legend&&legend.dataset.theme!==theme){legend.dataset.theme=theme;legend.innerHTML=navigationLegendMarkup(theme)}
 if(summary){
   summary.innerHTML=nav?'<div class="routeTotal"><strong>'+navigationDistanceText(nav.distance)+'</strong><span>'+nav.stops.length+' '+(nav.stops.length===1?'Ziel':'Stopps')+(nav.reachable?'':' · Teilstrecke ohne Straßenweg')+'</span></div><ol class="routeStops">'+nav.stops.map((q,i)=>'<li><span>'+(i+1)+'</span><div>'+q.name+(i===0?'<small>Nächstes Ziel · '+navigationDistanceText(nav.activeDistance)+'</small>':'')+'</div></li>').join('')+'</ol>':'<div class="routeEmpty">Noch kein Ziel gesetzt</div>';
 }
}
function changeMapMode(mode){
 if(race?.index!==0&&mode!=='report')return;
 if(mode==='travel'&&race.wanted){tip('Schnellreise während der Fahndung gesperrt.');return}
 mapMode=mode;updateMapPlanning()
}
function targetForZone(index){
 const z=zones[index];if(!z)return null;
 const poi=landmarks.find(l=>l.p===z.p||l.name===z.name);
 return poi?{...poi,arrival:24}:{id:'zone:'+index,name:z.name,p:z.p,arrival:20};
}
function mapTargetAt(q){
 const radius=35/bigMapView.zoom,candidates=[
   ...landmarks.map(l=>({x:l.p.x,z:l.p.z,id:l.id,name:l.name,p:l.p,arrival:24})),
   ...paintShops.map((o,i)=>({...o,id:'paint:'+i,p:o,arrival:14})),
   ...washShops.map((o,i)=>({...o,id:'wash:'+i,p:o,arrival:12})),
   ...fuelStations.map((o,i)=>({...o,id:'fuel:'+i,p:o,arrival:14})),
   ...repairShops.map((o,i)=>({...o,id:'repair:'+i,p:o,arrival:12})),
   ...ramps.map((r,i)=>({...r,id:'ramp:'+i,p:rampApproach(r),arrival:20})),
   ...parkingHouses.map((p,i)=>({...p,id:'parking:'+i,p:parkingApproach(p),arrival:20})),
   ...shelters.map((p,i)=>({...p,id:'shelter:'+i,p,arrival:14}))
 ];
 let nearestPin=null,d=radius;for(const pin of candidates){const v=dist2(navIconPlaces.get(navPlaceKey(pin.x,pin.z))||pin,q);if(v<d){d=v;nearestPin=pin}}
 return nearestPin||mapRoadTarget(q)
}
function planMapTarget(target){
 if(!target)return false;
 if(race?.index!==0){tip('Eigene Routen sind in der freien Fahrt verfügbar.');return false}
 if(!setNavigationTarget(target,mapMode==='append')){tip('Ziel bereits vorhanden oder maximal '+NAV_STOP_LIMIT+' Ziele.');return false}
 drawBigMap();return true
}
function selectMapZone(index){
 if(mapMode==='travel')return travel(index);
 return planMapTarget(targetForZone(index))
}

function mapWorldAt(canvas,x,y){const r=canvas.getBoundingClientRect();return {x:bigMapView.x+((x-(r.left||0))/r.width-.5)*(MAP_EDGE*2)/bigMapView.zoom,z:bigMapView.z+((y-(r.top||0))/r.height-.5)*(MAP_EDGE*2)/bigMapView.zoom}}
function clampBigMap(){const edge=max(0,(MAP_EDGE+30)-MAP_EDGE/bigMapView.zoom);bigMapView.x=clamp(bigMapView.x,-edge,edge);bigMapView.z=clamp(bigMapView.z,-edge,edge)}
function zoomBigMap(factor){bigMapView.zoom=clamp(bigMapView.zoom*factor,1,5);clampBigMap();drawBigMap()}
function installBigMap(){
 const c=$('bigMap');let drag=null,suppress=false,pinch=null;const pointers=new Map();
 const beginPinch=()=>{const [a,b]=[...pointers.values()];if(!a||!b)return;const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
   pinch={dist:max(1,hypot(a.x-b.x,a.y-b.y)),zoom:bigMapView.zoom,anchor:mapWorldAt(c,x,y)};drag=null;suppress=true};
 c.addEventListener('pointerdown',e=>{
   if(e.button!=null&&e.button!==0)return;
   if(!pointers.size)suppress=false;
   pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});c.setPointerCapture?.(e.pointerId);
   if(pointers.size===2){beginPinch();return}
   if(pointers.size===1)drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:bigMapView.x,oz:bigMapView.z,moved:false}
 });
 c.addEventListener('pointermove',e=>{
   if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(pinch&&pointers.size>=2){const [a,b]=[...pointers.values()],x=(a.x+b.x)/2,y=(a.y+b.y)/2;
     bigMapView.zoom=clamp(pinch.zoom*hypot(a.x-b.x,a.y-b.y)/pinch.dist,1,5);
     const q=mapWorldAt(c,x,y);bigMapView.x+=pinch.anchor.x-q.x;bigMapView.z+=pinch.anchor.z-q.z;clampBigMap();drawBigMap();return
   }
   if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&hypot(dx,dy)<7)return;
   drag.moved=true;const r=c.getBoundingClientRect();bigMapView.x=drag.ox-dx/r.width*(MAP_EDGE*2)/bigMapView.zoom;bigMapView.z=drag.oz-dy/r.height*(MAP_EDGE*2)/bigMapView.zoom;clampBigMap();drawBigMap()
 });
 const end=(e,cancel=false)=>{pointers.delete(e.pointerId);suppress=suppress||cancel||!!drag?.moved||!!pinch;drag=null;pinch=null;if(pointers.size>=2)beginPinch()};
 c.addEventListener('pointerup',e=>end(e));c.addEventListener('pointercancel',e=>end(e,true));
 c.addEventListener('wheel',e=>{e.preventDefault();const a=mapWorldAt(c,e.clientX,e.clientY);bigMapView.zoom=clamp(bigMapView.zoom*(e.deltaY>0?.82:1.22),1,5);const b=mapWorldAt(c,e.clientX,e.clientY);bigMapView.x+=a.x-b.x;bigMapView.z+=a.z-b.z;clampBigMap();drawBigMap()},{passive:false});
 c.addEventListener('click',e=>{
   if(suppress){suppress=false;return}const q=mapWorldAt(c,e.clientX,e.clientY);
   if(mapMode==='report'){
     const r=worldReports.find(o=>dist2(o,q)<max(8,22/bigMapView.zoom));
     if(r){reportDraft={...r};dialog('reportEdit')}else beginReport(q,'Karte');return
   }
   if(mapMode==='travel'){
     const r=ramps.reduce((best,r)=>dist2(r,q)<dist2(best,q)?r:best,ramps[0]),p=parkingHouses.find(p=>dist2(p,q)<25/bigMapView.zoom);
     teleportTo(p?parkingApproach(p):dist2(r,q)<36/bigMapView.zoom?rampApproach(r):q);return
   }
   planMapTarget(mapTargetAt(q))
 });
 c.addEventListener('contextmenu',e=>{e.preventDefault();if(e.button===2&&race?.index===0){const old=mapMode;mapMode='append';planMapTarget(mapTargetAt(mapWorldAt(c,e.clientX,e.clientY)));mapMode=old;updateMapPlanning()}});
}
function tip(text){$('tip').textContent=text;$('tip').hidden=false;tipTimer=3.2}
function refreshBalance(){
 document.querySelectorAll('[data-money]').forEach(el=>el.textContent=money(profile.credits));
 const sound=document.querySelector('#home [data-action="sound"]');
 sound.innerHTML=icon(profile.sound?'sound':'silent');
 sound.setAttribute('aria-pressed',profile.sound?'true':'false')
}
function switchScreen(id){
 flushCalibration();document.body.classList.remove("liveSettings");setWorldQuickOpen(false);
 for(let k of ['home','drive','events','garage'])$(k).hidden=k!==id;
 document.body.dataset.stage=id;menuBox.hidden=true;dialogs.length=0;
 for(const k of ['home','events','drive','garage'])$(k).inert=false;
 refreshBalance();releaseKeys();lastUi=0;
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
}
function home(){
 cancelGameBenchmark();
 showroomOnly=false;document.body.classList.remove('showroomOnly');
 resetCinematic();clearNavigation();helicopter=null;stage='home';race=null;opponents.length=0;garageReturn='home';switchScreen('home');resetFx();saveGame();audioMix();
}
function closeDialog(){
 flushCalibration();document.body.classList.remove("liveSettings");setWorldQuickOpen(false);
 menuBox.hidden=true;
 for(const id of ['home','events','drive','garage'])$(id).inert=false;
 dialogs.length=0;
 if(stage==='paused')stage=lastStage;
 if(backTo&&backTo.isConnected&&backTo.offsetParent)backTo.focus({preventScroll:true});backTo=null;
 releaseKeys();audioMix()
}
function closePanel(){
 closeLiveSelect();
 if(stage==='photo'){exitPhoto();return}
 if(!menuBox.hidden){
   if(dialogs[dialogs.length-1]==='result'){home();return}
   if(dialogs.length>1){dialogs.pop();dialog(dialogs.pop());return}
   closeDialog();return
 }
 if(stage==='events')home();
 else if(stage==='garage'){
   if(garageReturn==='drive'){
     stage=lastStage;
     if(player.id!==profile.active||player.tune!==profile.cars[profile.active]){
       const prev=player;let f=spawn(player);if(f.id===prev.id)Object.assign(f,{damage:prev.damage,frontDamage:prev.frontDamage,rearDamage:prev.rearDamage,leftDamage:prev.leftDamage,rightDamage:prev.rightDamage,steerDamage:prev.steerDamage,dirt:prev.dirt||0,bodyWet:prev.bodyWet||0});f.nitro=min(player.nitro,f.spec.nitro);player=f;resetView();resetFx(true)
     }
     switchScreen('drive');enableEngine()
   }else home()
 }else if(stage==='drive'||stage==='count')dialog('pause')
}
function padFocusKey(){
 const el=document.activeElement,d=el?.dataset;
 if(!d||typeof gamepadPresent==='undefined'||!gamepadPresent)return null;
 for(const k of ['settingTile','worldSelect','calibration','action','model','tab','partSelect','tuneRange','customColor','stickerSlot','stickerEdit','zone','waypoint','event','mapMode','mapTheme','graphicsSelect','plateText','tyreCustom','rimCustom'])if(d[k]!=null)return {k,value:d[k]};
 if(d.part!=null)return {k:'part',value:d.part,option:d.value};
 return null
}
function restorePadFocus(scope,key){
 if(!key)return false;
 const el=Array.from(scope.querySelectorAll('button,select,input')).find(e=>e.dataset?.[key.k]===key.value&&(key.option==null||e.dataset?.value===key.option));
 if(!el)return false;
 padFocus(el);return true
}
function showPop(title,contents,wide=false,close=true){
 const same=$('popTitle').textContent===title,was=same?padFocusKey():null;
 const live=title==='Einstellungen',scroll=live&&same?popup.scrollTop:0;
 if(!live)flushCalibration();
 document.body.classList.toggle('liveSettings',live);setWorldQuickOpen(title==='Welt & Atmosphäre');
 popup.classList.toggle('wide',wide);popup.classList.toggle('mapOpen',title==='Karte');$('popTitle').textContent=title;
 $('popBody').innerHTML=contents;popup.querySelector('header button').hidden=!close;
 popup.scrollTop=scroll;menuBox.hidden=false;
 for(let k of ['home','events','drive','garage'])$(k).inert=true;
 const first=popup.querySelector('#popBody button')||popup.querySelector('header button');
 if(!restorePadFocus(popup,was))first?.focus({preventScroll:true})
}
function dialog(type){
 if(!dialogs.length)backTo=document.activeElement;
 if(stage==='drive'||stage==='count'){resetCinematic();lastStage=stage;stage='paused'}
 releaseKeys();audioMix();
 dialogs.push(type);
 if(type==='reportEdit')reportEditPanel();
 if(type==='reports')reportListPanel();
 if(type==='reportExport')showReportExport();
 if(type==='reportDeleteAll')showPop('Alle Weltmeldungen löschen?','<p>'+worldReports.length+' gespeicherte Weltmeldungen werden endgültig aus diesem Browser entfernt. Bei Bedarf vorher als JSON exportieren. Spielstand, Fahrzeuge und Einstellungen bleiben erhalten.</p><div class="actions">'+btn('Abbrechen','back','',true)+'<button class="action danger" data-action="reportConfirmDeleteAll">Alle endgültig löschen</button></div>');
 if(type==='reportDelete')showPop('Meldung löschen?','<p>Diese lokale Meldung endgültig löschen?</p><div class="actions">'+btn('Abbrechen','back')+btn('Löschen','reportConfirmDelete','resetIcon')+'</div>');
 if(type==='pause')showPop('Pause',pursuitRecordLine()+'<div class="actions">'+btn('Weiterfahren','resume','play',true)+btn('Karte','map','mapIcon')+btn('Welt & Atmosphäre','worldQuick','cloudIcon')+btn('Weltmeldungen','reports','reportIcon')+btn('Garage &amp; Tuning','garage','wrench')+(race.index===0&&!race.wanted?btn('Auto reinigen','serviceClean','paintIcon')+btn('Auto reparieren','serviceRepair','wrench'):'')+btn('Fotomodus','photo','camera')+((profile.cars[player.id]?.headlight||0)>=14?btn('Klappscheinwerfer wechseln','popupLights','viewIcon'):'')+btn('Zurück auf die Straße','recover','resetIcon')+(race.index?btn('Event neu starten','restart','raceFlag'):'')+btn('Steuerung','controls','keys')+btn('Einstellungen','settings','sliders')+btn('Hauptmenü','home')+'</div>');
 if(type==='controls'){
   const pairs=[['Beschleunigen','W / ↑'],['Bremsen & rückwärts','S / ↓'],['Manuell hoch / runter','Bild ↑ / Bild ↓'],['Burnout (im Stand)','W + S'],['Lenken','A D / ← →'],['Handbremse & Drift','Leertaste'],['Nitro','Umschalt'],['Kamera wechseln','C'],['Fotomodus','F2 / R3'],['Blinker links / rechts','Z / X'],['Warnblinker','U'],['Klappscheinwerfer','L (bei Klapplampen)'],['Wetter wechseln','V'],['Umsehen','Ziehen / Q E'],['Nach hinten schauen','B'],['Karte & Schnellreise','M'],['Stelle melden','J'],['Zurücksetzen','R'],['Jahreszeit','T'],['Uhrzeit','N'],['Garage','G'],['Event vor Ort','Enter'],['Pause','Esc / P']];
   showPop('Steuerung','<div class="keys">'+pairs.map(([a,k])=>'<div>'+a+'<kbd>'+k+'</kbd></div>').join('')+'</div><p class="helpText">Kurvenhinweise reichen von 1 (eng) bis 6 (schnell). Halte S oder LT/L2 nach dem Bremsen für den Rückwärtsgang – auch bei manueller Schaltung. Die sechs Vorwärtsgänge werden bei manueller Schaltung mit Bild ↑/↓ oder RB/LB gewechselt. Halte Gas und Bremse gleichzeitig bei niedriger Geschwindigkeit für einen Burnout. Lenke in eine Kurve ein und tippe die Handbremse an, um einen Drift einzuleiten. Gegenlenken stabilisiert das Auto.</p><p class="helpText">Touch: Joystick nach oben für Gas, seitlich zum Lenken, nach unten zum Bremsen und Rückwärtsfahren. Rechts liegen Brake, Boost und Drift. Ziehe in der Spielwelt, um dich umzusehen. Controller (Xbox/PlayStation): linker Stick lenkt, rechter Stick schaut. A/Kreuz driftet, X/Quadrat aktiviert Boost, Y/Dreieck schaut nach hinten (halten), R3 öffnet und schließt den Fotomodus. Steuerkreuz oben wechselt die Kamera, links/rechts blinkt, unten schaltet Warnblinker. B/Kreis startet ein Event vor Ort. Start pausiert, Select/Touchpad öffnet die Karte. RT/R2 Gas, LT/L2 Bremse und rückwärts in beiden Schaltmodi. Manuell: RB/R1 hochschalten, LB/L1 runterschalten. Die Automatik behält LB/L1 als zusätzliche Boost-Taste. Im Menü wählst du per D-Pad/Stick und A/Kreuz aus; links/rechts ändert Dropdowns und Regler, B/Kreis geht zurück.</p>',true)
 }
 if(type==='settings'){settingsTile=0;settingsPanel()}
 if(type==='worldQuick')showPop('Welt & Atmosphäre','<div class="worldQuickOptions">'+worldSelect('time','Tageszeit','clock')+worldSelect('weather','Wetter','cloudIcon')+worldSelect('season','Jahreszeit','bloom')+btn('Weiterfahren','resume','play',true)+'</div>');
 if(type==='resetAll')showPop('Spielstand löschen?','<p>Alle Credits, erworbenen Autos und Teile, Tuning-Setups, Bestzeiten, Entdeckungen und Einstellungen dieses Browsers werden gelöscht. Das kann nicht rückgängig gemacht werden.</p><div class="actions">'+btn('Abbrechen','back','',true)+'<button class="action danger" data-action="resetAll">Alles endgültig löschen</button></div>');

 if(type==='gameBenchmark')gameBenchmarkPanel();
 if(type==='graphicsLog')graphicsLogPanel();
 if(type==='performance')showPop('FPS-Diagnose','<p>Messung läuft … Die Spielgrafik pausiert für 1,7 Sekunden.</p><div class="actions"><button class="action" data-action="back">Abbrechen</button></div>');
 if(type==='network')showPop('Multiplayer-Plan','<p>Aktuell spielst du allein. Bei der Kitsune-Rallye kannst du bereits gegen den Geist deiner eigenen Bestfahrt antreten.</p><div class="roadmap"><h3>Zeitduelle</h3><p>Bestfahrten mit Freunden teilen und gegen ihre Geister antreten.</p><h3>Private Treffen</h3><p>Geplant sind Räume für zwei bis vier Autos mit einem Einladungscode sowie gemeinsamer Uhrzeit und Jahreszeit.</p><h3>Online-Events</h3><p>Danach folgen gemeinsame Rennen, Rallyes und Verfolgungen. Ein Server soll Zieleinläufe, Tuningklassen und Prämien prüfen.</p></div>');
 if(type==='map'){
   const event=race?.index!==0,blocked=event||race?.wanted;
   Object.assign(bigMapView,{x:0,z:0,zoom:1});mapMode='route';
   const modes=(event?'<div class="mapModeSwitch"><button data-map-mode="report">'+icon('reportIcon')+'Melden</button></div>':'<div class="mapModeSwitch" role="group" aria-label="Kartenmodus"><button data-map-mode="route" aria-pressed="true">'+icon('targetIcon')+'Ziel</button><button data-map-mode="append" aria-pressed="false">'+icon('pin')+'Zwischenziel</button><button data-map-mode="travel" aria-pressed="false" '+(blocked?'disabled':'')+'>'+icon('bolt')+ 'Schnellreise</button><button data-map-mode="report" aria-pressed="false">'+icon('reportIcon')+'Melden</button></div>')+btn('Weltmeldungen','reports','reportIcon');
   const legend='<div data-map-legend data-theme="'+navigationTheme()+'">'+navigationLegendMarkup()+'</div>';
   const places=event?'':'<div class="routeDestinations"><h3>Car Meets</h3><div class="actions">'+landmarks.filter(l=>l.type==='meet').map(l=>'<button class="zoneBtn" data-waypoint="'+l.id+'">'+icon('pin')+l.name+'</button>').join('')+'</div><h3>Reparaturgaragen</h3><div class="actions">'+repairShops.map((w,i)=>'<button class="zoneBtn" data-repair="'+i+'">'+icon('pin')+w.name+'</button>').join('')+'</div><h3>Entdeckungen</h3><div class="actions">'+landmarks.filter(l=>l.type!=='meet').map(l=>'<button class="zoneBtn" data-waypoint="'+l.id+'">'+icon('pin')+l.name+(l.type==='speed'&&profile.speedRecords?.[l.id]?' · '+profile.speedRecords[l.id]+' km/h':profile.discovered?.[l.id]?' · ✓':'')+'</button>').join('')+'</div><h3>Orte &amp; Sprünge</h3><div class="actions">'+zones.map((z,i)=>'<button class="zoneBtn" data-zone="'+i+'">'+icon(z.p.ramp?'raceFlag':'pin')+z.name+(profile.jumpRecords?.[z.p.ramp]?' · '+round(profile.jumpRecords[z.p.ramp])+' m':'')+'</button>').join('')+'</div><h3>Waschanlagen</h3><div class="actions">'+washShops.map((w,i)=>'<button class="zoneBtn" data-wash="'+i+'">'+icon('pin')+w.name+'</button>').join('')+'</div><h3>Tankstellen</h3><div class="actions">'+fuelStations.map((w,i)=>'<button class="zoneBtn" data-fuel="'+i+'">'+icon('bolt')+w.name+'</button>').join('')+'</div></div>';
   showPop('Karte','<div class="mapInfo"><div class="mapCanvasWrap"><canvas id="bigMap" width="1200" height="1200" aria-label="Interaktive Streckenkarte"></canvas><div class="mapZoom">'+btn('−','mapZoomOut')+btn('+','mapZoomIn')+btn('Übersicht','mapReset','mapIcon')+btn('Position','mapCenter','targetIcon')+'</div></div><div class="mapSide">'+mapThemeControls()+modes+'<div class="mapInstruction" data-map-instruction>'+(event?'Folge den markierten Kontrolltoren.':'Klick / Tap = neues Routenziel setzen.')+'</div><small class="mapHint">Scrollen / Pinch zum Zoomen · Ziehen zum Verschieben</small>'+(race?.wanted?'<p class="mapBlocked">Schnellreise während der Fahndung gesperrt.</p>':'')+(event?btn('Weiterfahren','resume','play',true):'<section class="routePanel"><h3>Deine Route</h3><div data-nav-summary aria-live="polite"></div><div class="routeTools"><button data-action="mapUndo" data-nav-clear>'+icon('resetIcon')+'Letztes Ziel</button><button data-action="clearWaypoint" data-nav-clear>Route löschen</button></div>'+'<button class="action primary" data-action="resume">'+icon('play')+'<span data-map-resume>Weiterfahren</span></button></section>')+'<details class="mapLegendBox"><summary>Kartenlegende</summary>'+legend+'</details>'+places+'</div></div>',true);
   drawBigMap();installBigMap()
 }
}
function worldSelect(k,label,ico,compact=false){
 const options=worldOptionIndices(k).map(i=>'<option value="'+i+'" '+(worldSelection(k)===i?'selected':'')+'>'+worldOptions[k][i]+'</option>').join('');
 return '<label class="'+(compact?'hudBtn worldQuick':'option worldSetting')+'" title="'+label+'"><span>'+icon(ico)+(compact?'':label)+'</span><select data-world-select="'+k+'" aria-label="'+label+'">'+options+'</select></label>'
}
function settingsPanel(){
 const on=v=>v?'An':'Aus';
 const opt=(label,action,state,ico='sliders')=>'<button class="option" data-action="'+action+'"><span>'+icon(ico)+label+'</span><strong>'+state+'</strong></button>';
 const select=(label,key,labels)=>'<label class="option gfxSelect"><span>'+icon('sliders')+label+'</span><select data-graphics-select="'+key+'" aria-label="'+label+'">'+labels.map((value,i)=>'<option value="'+i+'" '+((profile[key]??0)===i?'selected':'')+'>'+value+'</option>').join('')+'</select></label>';
 let groupId=0;
 const group=(title,ico,contents)=>{
   const i=groupId++,open=settingsTile===i;
   return '<section class="settingGroup '+(open?'expanded':'')+'"><button class="settingsTile" data-setting-tile="'+i+'" aria-expanded="'+open+'">'+icon(ico)+'<span>'+title+'</span><b>'+(open?'−':'+')+'</b></button><div class="actions settingsInside" '+(open?'':'hidden')+'>'+contents+'</div></section>'
 };
 const calibration=group('HDR & Helligkeit','bolt',
  opt('HDR-Ausgabe · Beta','hdrMode',typeof hdrStatus==='function'?hdrStatus():on(profile.hdr),'bolt')+
  calibrationRange('Umgebungslicht · Tag / Garage','ambientBrightness')+
  calibrationRange('Umgebungslicht · Nacht','nightBrightness')+
  calibrationRange('HDR Weißpunkt','hdrPaperWhite')+
  calibrationRange('HDR Spitzenlicht · × SDR','hdrPeakScale')+
  calibrationRange('HDR Schwarzpunkt','hdrBlackPoint')+
  '<p class="helpText">Umgebungslicht gilt auch in SDR. Die HDR-Regler wirken bei aktiver HDR-Ausgabe; die Werte sind relativ zum SDR-Weiß deines Systems, keine gemessenen Nits.</p>'+
  btn('Kalibrierung zurücksetzen','resetCalibration','resetIcon'));
 const perf=group('Grafik & Leistung','viewIcon',
  opt('Grafik-Schutzmodus','graphicsSafety',on(graphicsSafety),'viewIcon')+(gpu?.fallback?btn('3D-Grafik erneut starten','retryGraphics','viewIcon'):'')+(graphicsSafety?'<p class="helpText">GPU-Schutz aktiv: maximal 720p, ohne aufwendige Schatten, Spiegelung, AA und Post-Processing. Deine normalen Grafikoptionen bleiben gespeichert.</p>':'')+
  opt('Grafik','quality',['Schnell','Ausgewogen','Hoch','Ultra'][profile.quality],'viewIcon')+opt('Automatische Anpassung','autoQuality',profile.fast120===false?'Aus · 120-FPS-Modus nötig':profile.turbo120?'Turbo':['Fest · nie reduzieren','Sanft · Ziel 60 FPS','FPS zuerst · volle Bildrate'][profile.autoQuality??1],'sliders')+opt('Kantenglättung','antialias',aaStatus())+opt('Kontaktverschattung','contactAO',profile.contactAO===false?'Aus':'Auto · Hoch/Ultra')+opt('Scheinwerfer-Schatten','headlightShadows',profile.headlightShadows===false?'Aus':graphicsSafety?'Pausiert · Schutzmodus':gpu?.fallback?'An · WebGL nötig':effectiveBudget()>=3?'An · FPS-Pause':gpu?.shadowAtlasFailure&&!gpu?.headSize?'An · GPU-Limit':'An · Adaptiv')+
  opt('Fernschatten','farShadows',profile.farShadows===false?'Aus':profile.quality===3&&effectiveBudget()===0&&!mobilePerf?'Auto · Ultra':'Auto · nur Ultra','viewIcon')+opt('Render-Auflösung','resolution',['Dynamisch','720p','900p','1080p','1440p','2160p'][profile.resolution||0])+
  opt('Renderer','webgpuMode',graphicsSafety?'WebGL · Schutzmodus':profile.webgpu?(typeof gpuPostState!=='undefined'&&gpuPostState?.suppressed?'WebGL · WebGPU pausiert':'WebGPU-Effekte (Beta)'):'WebGL')+
  opt('Dynamische Spiegelung','toggleReflection',on(profile.reflections!==false))+opt('Raytracing · Screen-Space','rayTracing',!profile.rayTracing?'Aus':gpu?.fallback||!gpu?.sceneDepthExtension?'An · GPU nicht unterstützt':effectiveBudget()>=2?'An · FPS-Pause':'An (Beta)','viewIcon')+opt('120-FPS-Modus','fast120',on(profile.fast120!==false),'bolt')+
  opt('Turbo · FPS zuerst','turbo120',on(profile.fast120!==false&&profile.turbo120===true),'bolt')+opt('FPS-Anzeige','toggleFps',on(profile.fps!==false))+
  opt('GPU-Passzeiten','gpuTiming',on(profile.gpuTiming),'sliders')+btn('FPS-Diagnose','probeFps','sliders')+btn('3D-Benchmark · 12 s','gameBenchmark','sliders')+btn('Grafik-Protokoll','graphicsLog','reportIcon')+'<p class="helpText">Straßen, Gelände und Pflanzen werfen keine Scheinwerfer-Schatten. Fahrzeuge und feste Objekte bleiben Schattenwerfer. Raytracing nutzt Tiefenstrahlen für lokale Spiegelungen. Bei knappem FPS-Budget pausiert es automatisch; kein Hardware-RT nötig. TAA 2F nutzt bei Bewegung FXAA Hoch, bei hoher Last FXAA Schnell. Bei ruhiger Kamera kann der Verlauf aktiv werden.</p>');
 const post=group('Post-Processing','camera',opt('Bewegungsunschärfe','motionBlurMode',['Aus','Leicht','Mittel'][profile.motionBlur||0])+opt('Tiefenschärfe','depthOfFieldMode',['Aus','Leicht','Mittel'][profile.depthOfField||0])+opt('Farblook &amp; Licht','colorGradeMode',['Neutral','Filmisch','Intensiv'][profile.colorGrade||0])+opt('Bloom / Lichtschein','postBloom',['Aus','Dezent','Stark'][profile.postBloom??1])+opt('Lens Flare · Linsenreflexe','postFlare',['Aus','Dezent','Stark'][profile.postFlare??1])+opt('Randabdunklung (Vignette)','postVignette',['Aus','Sanft','Stärker'][profile.postVignette??1])+opt('Hitzeflimmern','heatHaze',['Aus','Natürlich','Intensiv'][profile.heatHaze??1])+opt('Filmkorn','postGrain',['Aus','Dezent','Stark'][profile.postGrain??0])+opt('Chromatische Aberration','postChromatic',['Aus','Dezent','Stark'][profile.postChromatic??0])+opt('Automatische Belichtung','autoExposure',on(profile.autoExposure!==false))+opt('Belichtung','postExposure',((profile.postExposure||0)*.35).toFixed(2)+' EV')+'<p class="helpText">Bewegungsunschärfe und Tiefenschärfe bleiben während der Fahrt sehr dezent; im Fotomodus ist der Fokus etwas stärker. HDR nutzt einen separaten Ausgabe-Pass.</p>');
 const materials=group('Oberflächen & Filter','viewIcon',select('Normal-Maps','normalDetail',['Aus','Standard','Hoch','Ultra'])+select('Auflösungs-Schärfung','sharpen',['Aus','Natürlich','Stark'])+select('Texturfilter','textureFilter',['Aus (Trilinear)','Bilinear','Nearest (Pixel)','Anisotrop 2×','Anisotrop 4×','Anisotrop 8×','Anisotrop 16×'])+select('Bildfilter','visualFilter',visualFilterOptions)+'<p class="helpText">Normal-Maps erzeugen Lichtrelief. Höhere Texturfilter schärfen schräge Flächen, sofern die GPU sie unterstützt. Ohne Zusatzfilter bleibt die trilineare Standardtextur aktiv. Bildfilter ändern nur die Spielgrafik.</p>');
 const world=group('Welt & Atmosphäre','cloudIcon',worldSelect('weather','Wetter','cloudIcon')+worldSelect('time','Tageszeit','clock')+worldSelect('season','Jahreszeit','bloom')+opt('Lichtstrahlen','lightShafts',['Aus','Natürlich','Stark'][profile.lightShafts??1],'eyeIcon')+opt('Bodennebel','groundMist',['Aus','Natürlich','Stark'][profile.groundMist??1],'cloudIcon')+opt('Gischt bei Nässe','roadSpray',['Aus','Natürlich','Stark'][profile.roadSpray??1],'carIcon')+opt('Verkehr','toggleTraffic',on(profile.traffic!==false),'carIcon')+'<p class="helpText">Lichtstrahlen brauchen Bloom. Bodennebel erscheint vor allem im Morgengrauen und abends. Bei knappem FPS-Budget pausieren beide automatisch.</p>');
 const drive=group('Kamera & Steuerung','gamepadIcon',opt('Getriebe · Fahrmodus','manualShift',profile.manualShift?'Manuell':'Automatik','gamepadIcon')+opt('Kamera FOV','fovMode',(profile.fov||55)+'° · Basis','camera')+opt('Touch-Steuerung','toggleTouch',on(document.body.classList.contains('touch')),'gamepadIcon')+opt('Touch-Empfindlichkeit','touchSense',['Sanft','Normal','Direkt'][profile.touchSense??1],'sliders')+opt('Filmische Unfallkamera','toggleCinematic',on(profile.cinematic!==false),'camera')+opt('Ideallinie · Rennen & Navi','toggleLine',on(profile.line!==false),'road')+opt('Rallye-Geist','toggleGhost',on(profile.ghost!==false),'raceFlag')+(document.fullscreenEnabled||document.webkitFullscreenEnabled?opt('Vollbild','fullscreen',on(document.fullscreenElement||document.webkitFullscreenElement),'full'):''));
 const system=group('Audio & Spielstand','sound',opt('Ton','sound',on(profile.sound),'sound')+opt('NPC-Motoren','npcVolume',['Aus','Leise','Normal','Laut'][profile.npcVolume??2],'carIcon')+opt('Polizeisirenen','sirenVolume',['Aus','Leise','Normal','Laut'][profile.sirenVolume??2],'siren')+opt('Polizeifunk · Englisch','policeRadioVolume',['Aus','Leise','Normal','Laut'][profile.policeRadioVolume??2],'sound')+opt('Funkstimme','policeRadioVoice',profile.policeRadioVoice==='classic'?'Klassisch':'Natürlich','sound')+opt('Funk-Untertitel','policeRadioCaptions',on(profile.policeRadioCaptions===true),'siren')+btn('Polizeifunk testen','policeRadioTest','sound')+btn('Multiplayer-Plan','network','gamepadIcon')+btn('Spielstand zurücksetzen','resetAllPrompt','resetIcon'));
 showPop('Einstellungen','<div class="settingsPreviewMeta"><span class="previewDot"></span> Live-Vorschau · Fahrt angehalten</div><div class="settingsGrid">'+calibration+perf+post+materials+world+drive+system+'</div><p class="helpText">Ziel: '+refreshHint+' FPS · Budget: '+['Volle Details','Sparsam','Reduziert','Turbo'][effectiveBudget()]+' · 3D '+($('world').width)+' × '+($('world').height)+' px. HDR-Beta erweitert nur helle Spitzen auf kompatiblen Displays. TAA 2F behält eine aktive Kantenglättung: FXAA Hoch beim Fahren, FXAA Schnell im Turbo-Budget; Verlauf bei ruhiger Kamera. '+money(profile.km)+' km gefahren. '+(saveOK?'Spielstand lokal gespeichert.':'Browser-Speicher blockiert.')+'</p>',true)
}
// Current pursuit and personal bests, shown in the pause menu.
function pursuitRecordLine(){
 const p=race?.index===0?race.pursuit:null,best=profile.pursuitRecords;
 const row=(name,b,time,w)=>'<div><b>'+name+'</b><span>Kopfgeld '+money(b)+'</span><span>'+pursuitClock(time)+'</span><span>'+w+' zerstört</span></div>';
 return race?.index===0&&(p||best?.bounty)?'<div class="pursuitRecords">'+(p?row('Verfolgung',p.bounty,pursuitTime(p),p.wrecks):'')+(best?.bounty?row('Rekorde',best.bounty,best.time,best.wrecks):'')+'</div>':''
}
function eventsScreen(){
 stage='events';switchScreen('events');const info=['','1 Runde · '+(pass.length/1000).toFixed(1).replace('.',',')+' km',(gravel.length/1000).toFixed(1).replace('.',',')+' km · Ziel 1:55','90 s · 6.000 Pkt.','110 s · Nacht','1 Runde · '+(osakaCircuit.length/1000).toFixed(1).replace('.',',')+' km',(yukiRally.length/1000).toFixed(2).replace('.',',')+' km · Ziel '+timeLabel(runs[6].limit).split('.')[0]];
 $('eventCards').innerHTML=runs.slice(1).map((r,n)=>{
   let i=n+1,best=profile.best[r.id];
   return '<button class="eventCard" data-event="'+i+'" style="--stripe:'+['#ff74a3','#f9bc65','#66e4e8','#a5abff','#f5d16a','#bde8ff'][n]+'"><div class="eventIntro">'+icon(['raceFlag','mount','driftIcon','siren','raceFlag','mount'][n])+r.badge+'</div><h3>'+r.name+'</h3><p>'+r.desc+'</p><div class="prizes"><span>'+info[i]+'</span>'+(best?'<span>Rekord '+(i===3?money(best):timeLabel(best))+'</span>':'')+'<span>'+money(r.pay)+' CR</span></div></button>'
 }).join('')
}
function showResults(){
 dialogs=['result'];audioMix();
 let summary='<div class="resultScore">'+record.amount+'</div><p>'+race.run.name+' · +'+money(record.pay)+' CR'+(record.pb?' · Persönlicher Rekord':'')+'</p>';
 showPop(record.why,summary+'<div class="actions">'+btn('Nochmal','restart','raceFlag',true)+btn('Andere Events','events')+btn('Garage','garage','wrench')+btn('Hauptmenü','home')+'</div>',false,false)
}
const tuning={
 engineSwap:{name:'Motorumbau',labels:engines.map(e=>e.name),cost:3000,desc:'Andere Leistung, Drehmoment, Gewicht und eigener Motorklang'},
 turbo:{name:'Turbolader',labels:['Serie','Street','Twin Scroll','Big Turbo'],cost:1600,desc:'Ladedruck und Ansprechzeit'},
 engine:{name:'Motor',labels:['Serie','Stufe 1','Stufe 2','Stufe 3'],cost:1250,desc:'Mehr Leistung und Tempo'},
 brakes:{name:'Bremsen',labels:['Serie','Sport','Rennen'],cost:750,desc:'Kürzerer Bremsweg'},
 susp:{name:'Fahrwerk',labels:['Serie','Sport','Tief'],cost:850,desc:'Direkteres Einlenken'},
 boost:{name:'Nitro',labels:['Serie','Sport','Pro'],cost:800,desc:'Mehr Schub und Vorrat'},
 tyre:{name:'Reifen',labels:['Straße','Rallye','Drift','Winter'],cost:650,desc:'Grip je nach Untergrund'},
 wing:{name:'Heckflügel',labels:['Ohne','GT','Lip','Ducktail','Swan Neck','Rallye-Doppelflügel','Flush Lip','Dachflügel','Rallye High','Time Attack Dual','Drag Aero','Club Pedestal','Reverse Swan','GT Endplate','Roof Arc','Hillclimb Twin','Street Bridge','Bügelflügel'],cost:500,desc:'Heckprofil'},
 rearLip:{name:'Hecklippe & Diffusor',labels:['Ohne','OEM+','Street Lip','Track Diffusor','Rallye Schutz','Time Attack'],cost:420,desc:'Eigenständig montierter Heckabschluss'},
 frontBrakeColor:{name:'Bremssättel vorne',labels:['Silber','Rot','Gold','Blau','Grün','Violett','Schwarz','Weiß'],cost:120,colors:brakePalette},
 rearBrakeColor:{name:'Bremssättel hinten',labels:['Silber','Rot','Gold','Blau','Grün','Violett','Schwarz','Weiß'],cost:120,colors:brakePalette},
 wingMaterial:{name:'Spoilermaterial',labels:['Sekundärfarbe 2','Carbon','Metall','Sekundärfarbe 1'],cost:250,desc:'Unabhängiges Material'},
 kit:{name:'Bodykit',labels:['Serie','Widebody','Rivet Track','Street Aero','Time Attack','Club Sport','Retro Works','Rally Raid','Drift Works','Neo Street','Circuit Pro','Touring GT','Street OEM+','Hillclimb RS','Hyper Aero'],cost:1000,desc:'15 passgenaue Ausführungen je Fahrzeugmodell'},
 rim:{name:'Felgendesign',labels:rimStyles.map(r=>r.name),cost:450,desc:'20 unterschiedliche 3D-Modelle'},
 tyreWall:{name:'Reifenstreifen',labels:['Ohne','Feine Linie','Weisswand schmal','Weisswand mittel','Weisswand breit','Weisswand voll','Doppellinie','Dreifachlinie','Weisswand + Linie','Aussenring'],cost:220,desc:'Ringe auf der Reifenflanke · Breite unten einstellbar'},
 tyreWallColor:{name:'Streifenfarbe',labels:tyrePalette.map(c=>c.name),colors:tyrePalette.map(c=>'#'+c.color),cost:60,desc:'Farbe der Reifenstreifen'},
 tyreText:{name:'Reifenschrift',labels:['Ohne',...tyreTexts.slice(1),'Eigener Text'],cost:180,desc:'Aufschrift auf der Reifenflanke'},
 tyreTextColor:{name:'Schriftfarbe',labels:tyrePalette.map(c=>c.name),colors:tyrePalette.map(c=>'#'+c.color),cost:60,desc:'Farbe der Reifenschrift'},
 rimFinish:{name:'Felgenmaterial',labels:rimFinishes.map(r=>r.name),cost:160,desc:'Oberfläche der Felge'},
 rimColor:{name:'Felgenfarbe',labels:['Wie Material',...rimColors.slice(0,-1).map(c=>c.name)],colors:['#8b9098',...rimColors.slice(0,-1).map(c=>'#'+c.color)],cost:120,desc:'Eigene Farbe für die Speichen'},
 rimLipColor:{name:'Felgenrand',labels:['Poliert',...rimColors.slice(0,-1).map(c=>c.name)],colors:['#d5dbe1',...rimColors.slice(0,-1).map(c=>'#'+c.color)],cost:80,desc:'Farbe des äusseren Rings'},
 paint:{name:'Hauptfarbe',labels:['Perlweiß','Karmin','Kobalt','Safran','Jade','Violett','Graphit','Sakura'],cost:350,colors:paints},
 paint2:{name:'Sekundärfarbe 1 · Dach & Haube',labels:['Hauptfarbe','Perlweiß','Karmin','Kobalt','Safran','Jade','Violett','Graphit','Sakura'],cost:150,colors:[null,...paints]},
 paint3:{name:'Sekundärfarbe 2 · Aero & Schweller',labels:['Hauptfarbe','Perlweiß','Karmin','Kobalt','Safran','Jade','Violett','Graphit','Sakura'],cost:150,colors:[null,...paints]},
 finish2:{name:'Material · Dach & Haube',labels:['Hauptmaterial','Glanz','Matt','Metallic','Chrom','Carbon','Farbwechsel'],cost:250,desc:'Eigene Oberfläche'},
 finish3:{name:'Material · Aero & Schweller',labels:['Hauptmaterial','Glanz','Matt','Metallic','Chrom','Carbon','Farbwechsel'],cost:250,desc:'Eigene Oberfläche'},
 livery:{name:'Folierung',labels:['Ohne','Twin GT','Rallye','Sakura','Kanagawa Wave','Retro Racing','Digital Camo','Neon Grid','Touge Arrow','Sunburst','Shiro Racing','Night Flash','Shiden Circuit'],cost:550,desc:'Dekor auf dem Lack'},
 finish:{name:'Hauptmaterial',labels:['Glanz','Matt','Metallic','Chrom','Carbon','Farbwechsel'],cost:680,desc:'Reflexion und Oberfläche'},
 driveTrain:{name:'Antrieb',labels:['Serie','Allrad','Heck','Front'],cost:2200,desc:'Traktion und Driftverhalten'},
 gears:{name:'Getriebe',labels:['Serie','Kurz','Lang'],cost:1200,desc:'Beschleunigung oder Vmax'},
 headlight:{name:'Scheinwerfer',labels:['Serie','Segment LED','Warmgelb','Triple Beam','Dual Projektor','Pixel Array','L-DRL','Halo','Retro Rechteck','Durchgehendes Lichtband','Triple Projektor','Slash LED','Brow & Rings','Chevron','Klappscheinwerfer Rund','Klappscheinwerfer Dual','Infinity Mirror'],cost:450,desc:'17 Gehäuse- und Leuchtmuster mit passgenauen Optiken'},
 taillight:{name:'Rücklichter',labels:['Serie','Segment LED','Outline','Triple Bar','Double Ring','Pixel Matrix','Blade LED','Smoked Strip','Retro 80s Segmente','Durchgehende Lightbar','Triple Round','Slash LED','Brow & Rings','Chevron','Single Round','Twin Block','Retro Blockraster','Infinity Mirror','Diagonalraster'],cost:450,desc:'Leuchtmuster'},
 rallyLights:{name:'Rallye-Scheinwerfer',labels:['Ohne','2 Rundscheinwerfer','4 Rallye-Spots','6 Rallye-Spots'],cost:550,desc:'Zusatzleuchten an der Front'},
 roofLights:{name:'Offroad-Dachleuchten',labels:['Ohne','4 Rundspots','Doppel-Lightbar','6 LED-Module'],cost:650,desc:'Dachträger mit Zusatzscheinwerfern'},
 popupMode:{name:'Klappstellung',labels:['Ausgeklappt','Eingeklappt'],cost:0,desc:'Nur bei Klappscheinwerfern · eingeklappt mit schmalem Fahrlicht'},
 lampHousing:{name:'Scheinwerfergehäuse',labels:['Automatisch / Serie','Doppelprojektor','Pixel LED','L-Tagfahrlicht'],cost:520,desc:'Passgenauer Austausch, keine überlagerten Lampen'},
 lampTint:{name:'Scheinwerferglas',labels:['Klar','Smoke','Amber','Ice Blue','Violett'],cost:200,desc:'Tönung & Lichtfarbe'},
 lampPower:{name:'Lichtleistung',labels:['Gedimmt','Serie','Sport','High Beam'],cost:320,desc:'Helligkeit und Leuchtweite'},
 hood:{name:'Motorhaube',labels:['Serie','Lüftungsschlitze','Scoop','Doppel-Scoop','Power Dome','Flachkanäle','Renn-Auslass','Carbon-Haube','Rallye','Shaker','Kompressor','Turbo-Durchbruch'],cost:560,desc:'Lufteinlässe, Auslässe und Motoraufbauten'},
 splitter:{name:'Frontlippe',labels:['Ohne','Sport','Racing'],cost:620,desc:'Splitter und Aero-Finnen'},
 exhaust:{name:'Auspuff',labels:['Serie','Sport Rund','Titan Rund','Quadratisch','Rechteckig','Oval','Vierfach','Mitte Racing','Seitlich Rund','Seitlich Doppelrohr','Seitlich Eckig','Sidepipes','Seitlich Renn-Dreier'],cost:470,desc:'Endrohre hinten oder an der Seite'},
 neon:{name:'Unterbodenlicht',labels:['Pink','Cyan','Violett','Orange','Grün','Aus'],cost:400,colors:neons}
};
const tabs=[['engineSwap','turbo','engine','brakes','susp','boost','gears','driveTrain'],['rim','rimFinish','rimColor','rimLipColor','tyre','tyreWall','tyreWallColor','tyreText','tyreTextColor','frontBrakeColor','rearBrakeColor','wing','wingMaterial'],['livery','paint','finish','paint2','finish2','paint3','finish3','neon'],['kit','hood','splitter','rearLip','exhaust','headlight','popupMode','lampHousing','lampTint','lampPower','rallyLights','roofLights','taillight'],[],[]];
const upgradeKeys=['engine','brakes','susp','boost'];
function partPrice(k,value){
 const available=profile.unlocked?.[shopModel]?.[k]||[];
 if(value===profile.cars[shopModel][k]||value===standard(shopModel)[k]||available.includes(value)||k==='neon'&&value===5||['wing','rearLip','splitter','kit'].includes(k)&&value===0)return 0;
 if(upgradeKeys.includes(k))return max(0,value-max(...available,profile.cars[shopModel][k]))*tuning[k].cost;
 return tuning[k].cost
}
function costTotal(){return (profile.owned[shopModel]?0:models[shopModel].price)+Object.keys(tuning).reduce((a,k)=>a+partPrice(k,build[k]),0)}
// Saves from before v116: cars that are no longer available are paid back in
// full, including every part that was bought for them.
function exchangeOldCars(){
 if(profile.roster>=2)return 0;
 let back=0;
 models.forEach((m,i)=>{
   if(!m.retired||!profile.owned[i])return;
   back+=m.price;const parts=profile.unlocked?.[i]||{},stock=standard(i);
   for(const k of Object.keys(tuning)){
     const list=new Set([...(parts[k]||[]),profile.cars[i]?.[k]]);
     for(const v of list)if(v!=null&&v!==stock[k]&&!(k==='neon'&&v===5)&&!(['wing','rearLip','splitter','kit'].includes(k)&&!v)&&!(upgradeKeys.includes(k)&&!v))back+=tuning[k].cost
   }
   profile.owned[i]=false
 });
 if(!profile.owned[profile.active])profile.active=0;
 profile.credits+=back;profile.roster=2;profile.exchanged=back;saveGame();return back
}
exchangeOldCars();
function setModel(i){
 if(models[i]?.retired||!models[i])i=0;
 closeLiveSelect();shopModel=i;stickerSlot=0;paintStroke=null;paintCursor=null;build={...profile.cars[i],stickers:normalizeStickers(profile.cars[i].stickers),freePaint:normalizeFreePaint(profile.cars[i].freePaint)};if(shopTab===6)paintView();drawGarage();$('workbench').scrollTop=0;
}
function goGarage(showcase=false){
 if(race?.wanted&&(isPlaying()||stage==='paused')){tip('Erst die Polizei abhängen. Lackierwerkstätten sind auf der Karte grün markiert.');return}
 if(stage==='drive'||stage==='count'){lastStage=stage;stage='paused'}
 garageReturn=stage==='paused'?'drive':'home';
 stage='garage';showroomOnly=showcase;document.body.classList.toggle('showroomOnly',showcase);$('garageTitle').textContent=showcase?'Autoschau':'Garage';shopTab=0;garAngle=.82;garTilt=.257;
 switchScreen('garage');enableEngine();audioMix();setModel(profile.active);
 if(profile.exchanged){tip('Alte Autos eingetauscht · +'+money(profile.exchanged)+' CR');profile.exchanged=0;saveGame()}
}
const paintKeys=['paint','paint2','paint3'],customKeys=['customPaint','customPaint2','customPaint3'];
function designSelect(k){
 const t=tuning[k],zone=paintKeys.indexOf(k),custom=zone>=0?customKeys[zone]:k==='neon'?'customNeon':null;
 const selected=custom&&build[custom]&&!(k==='neon'&&build.neon===5)?'custom':String(build[k]);
 const labels=t.labels.map((name,n)=>({
   value:String(n),name:zone>0&&n===0&&build.livery?'Automatisch · Folierung':name,price:partPrice(k,n)
 }));
 if(custom)labels.push({value:'custom',name:'Eigene Farbe',price:0});
 return '<select aria-label="'+t.name+'" data-part-select="'+k+'">'+labels.map(o=>'<option value="'+o.value+'"'+(selected===o.value?' selected':'')+'>'+o.name+(o.price?' · '+money(o.price)+' CR':'')+'</option>').join('')+'</select>'
}
function previewPart(k,value){
 if(!build||!garageView||!tuning[k])return;
 const prior=build,zone=paintKeys.indexOf(k),preview={...build};
 if(value==='custom')return;
 const n=Number(value);if(!Number.isInteger(n)||n<0||n>=tuning[k].labels.length)return;
 preview[k]=n;if(zone>=0)preview[customKeys[zone]]='';if(k==='neon')preview.customNeon='';
 garageView.tune=preview;garageView.spec=spec(shopModel,preview);
 if(['headlight','popupMode','rallyLights','roofLights','lampHousing','lampSize','lampTint','lampPower','hood','splitter'].includes(k))previewAngle=PI;
 else if(k.startsWith('tyre')||k.startsWith('rim'))previewAngle=1.30;
 else if(['taillight','wing','wingMaterial','rearLip','exhaust'].includes(k))previewAngle=k==='exhaust'&&exhaustStyles[n]?.side?1.15:.20;
}
function closeLiveSelect(){
 if(!liveSelect)return;
 clearTimeout(liveSelect.timer);liveSelect.box.remove();liveSelect=null;
 if(garageView&&build){garageView.tune=build;garageView.spec=spec(shopModel,build)}previewAngle=null
}
function showLiveSelect(select){
 closeLiveSelect();
 const k=select.dataset.partSelect;if(!tuning[k])return;
 const box=document.createElement('div');box.className='liveDropdown';box.setAttribute('role','listbox');box.setAttribute('aria-label',tuning[k].name);
 for(const o of select.options){
   const b=document.createElement('button');b.type='button';b.className='liveOption'+(o.selected?' chosen':'');b.textContent=o.textContent;b.setAttribute('role','option');b.setAttribute('aria-selected',String(o.selected));
   b.addEventListener('pointerenter',()=>{if(!liveSelect)return;clearTimeout(liveSelect.timer);liveSelect.timer=setTimeout(()=>{previewPart(k,o.value);for(const row of box.children)row.classList.toggle('hovered',row===b)},80)});
   b.addEventListener('focus',()=>previewPart(k,o.value));
   b.addEventListener('click',e=>{e.stopPropagation();closeLiveSelect();selectGaragePart(k,o.value)});
   box.appendChild(b)
 }
 const r=select.getBoundingClientRect(),w=min(350,max(r.width,185)),maxH=min(350,max(140,innerHeight-r.bottom-10));
 box.style.width=w+'px';box.style.left=clamp(r.left,8,innerWidth-w-8)+'px';
 if(innerHeight-r.bottom>=160){box.style.top=r.bottom+5+'px';box.style.maxHeight=maxH+'px'}
 else{box.style.bottom=innerHeight-r.top+5+'px';box.style.maxHeight=min(340,r.top-12)+'px'}
 document.body.appendChild(box);liveSelect={box,select,timer:null};
 box.addEventListener('pointerleave',()=>{if(!liveSelect)return;clearTimeout(liveSelect.timer);garageView.tune=build;garageView.spec=spec(shopModel,build);previewAngle=null});
}
document.addEventListener('pointerdown',e=>{
 if(stage!=='garage'||e.pointerType==='touch')return;
 const select=e.target.closest?.('select[data-part-select]');
 if(select?.dataset?.partSelect){e.preventDefault();if(liveSelect?.select===select)closeLiveSelect();else showLiveSelect(select);return}
 if(liveSelect&&!liveSelect.box.contains(e.target))closeLiveSelect()
});
function designZone(zone,title,description){
 const key=paintKeys[zone],finish=['finish','finish2','finish3'][zone],custom=customKeys[zone];
 return '<div class="designZone"><div class="designZoneHead"><strong>'+title+'</strong><small>'+description+'</small></div><div class="designFields"><div class="designField"><label>Farbe</label><div class="colorControl">'+designSelect(key)+'<input aria-label="Eigene '+title+'" title="Eigene Farbe wählen" type="color" data-custom-color="'+custom+'" value="'+paintHex(build,zone)+'"></div></div><div class="designField"><label>Material</label>'+designSelect(finish)+'</div></div></div>'
}
function designPanel(){
 return '<div class="designPanel"><section class="designFeature"><label for="designLivery">Folierung</label>'+designSelect('livery').replace('<select ','<select id="designLivery" ')+'<small>Das Muster verwendet deine beiden Sekundärfarben.</small></section>'+
 designZone(0,'Hauptfarbe','Karosserie')+designZone(1,'Sekundärfarbe 1','Dach, Haube & Folierung')+designZone(2,'Sekundärfarbe 2','Aero, Schweller & Folierung')+
 '<section class="designFeature"><label>Fenster separat</label><div class="colorControl"><input type="color" data-custom-color="windowColor" aria-label="Fensterfarbe" value="'+build.windowColor+'"><label>Abdunkelung <input type="range" min="0" max="80" step="5" data-window-tint value="'+build.windowTint+'" aria-label="Fenstertönung"><output>'+build.windowTint+' %</output></label></div></section>'+
 '<div class="designFeature"><label>Unterbodenlicht</label><div class="colorControl">'+designSelect('neon')+'<input type="color" data-custom-color="customNeon" title="Eigene Neonfarbe" aria-label="Eigene Neonfarbe" value="'+(neonHex(build)||'#35eafd')+'"></div></div></div>'
}
function stickerEditor(){
 const q=build.stickers[stickerSlot],select=(name,field,opts)=>'<div class="designField"><label>'+name+'</label><select data-sticker-edit="'+field+'">'+opts.map((v,i)=>'<option value="'+i+'" '+(q[field]===i?'selected':'')+'>'+v+'</option>').join('')+'</select></div>';
 const slider=(name,k,lo,hi,step)=>'<div class="partRow measureRow"><label>'+name+'<output>'+q[k]+'</output></label><input type="range" aria-label="'+name+'" data-sticker-edit="'+k+'" min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+q[k]+'"></div>';
 return '<div class="designPanel"><div class="designFeature"><label>Sticker-Ebene</label><select data-sticker-slot aria-label="Sticker-Ebene">'+[0,1,2].map(i=>'<option value="'+i+'" '+(i===stickerSlot?'selected':'')+'>Sticker '+(i+1)+'</option>').join('')+'</select></div>'+select('Motiv','kind',['Kein Sticker','Sakura','Raute','Blitz','Schachbrett'])+select('Fläche','zone',['Linke Seite','Rechte Seite','Motorhaube','Heck'])+slider('Position horizontal','x',-100,100,2)+slider('Position vertikal','y',-100,100,2)+slider('Größe','scale',12,100,2)+slider('Drehung','rotation',-180,180,5)+'<div class="colorControl"><label>Sticker-Farbe</label><input type="color" data-sticker-edit="color" value="'+q.color+'" aria-label="Sticker-Farbe"></div><small>Alle drei Ebenen bleiben lokal am Fahrzeug gespeichert. Drehe die 3D-Ansicht zur ausgewählten Fläche.</small></div>'
}
const paintZoneNames=['Linke Seite','Rechte Seite','Dach & Haube','Front','Heck'];
function freePaintEditor(){
 const options=(labels,val)=>labels.map((v,i)=>'<option value="'+i+'" '+(val===i?'selected':'')+'>'+v+'</option>').join('');
 const layers=[0,1,2].map(i=>'Ebene '+(i+1)+' · '+build.freePaint.filter(q=>(q.layer||0)===i).length+' Striche');
 return '<div class="freePaintPanel designPanel"><div class="designFields"><div class="designField"><label>Malfläche</label><select data-paint-zone aria-label="Malfläche">'+options(paintZoneNames,paintZone)+'</select></div><div class="designField"><label>Aktive Ebene</label><select data-paint-layer aria-label="Aktive Ebene">'+options(layers,paintLayer)+'</select></div></div><div class="paintCanvasWrap"><canvas data-paint-board width="420" height="190" tabindex="0" aria-label="Freie Lackierfläche"></canvas><canvas data-brush-overlay width="420" height="190" aria-hidden="true"></canvas></div><div class="paintToolRow"><label>Farbe<input data-paint-brush type="color" value="'+paintBrushColor+'" aria-label="Pinsel-Farbe"></label><label>Größe<input data-paint-size type="range" min="1" max="20" step="1" value="'+paintBrushSize+'" aria-label="Pinselgröße"><output>'+paintBrushSize+'</output></label></div><div class="designFields"><div class="designField"><label>Sticker-Stempel</label><select data-paint-stamp aria-label="Sticker-Stempel">'+options(['Pinsel','Sakura','Raute','Blitz','Schachbrett'],paintStamp)+'</select></div><label>Drehung <input data-paint-rotation type="range" min="-180" max="180" step="5" value="'+paintRotation+'" aria-label="Stempeldrehung"><output>'+paintRotation+'°</output></label></div><div class="paintTools"><button data-action="paintPen" class="'+(!paintErase?'selected':'')+'">Malen</button><button data-action="paintEraser" class="'+(paintErase?'selected':'')+'">Radierer</button><button data-action="paintUndo">Rückgängig</button><button data-action="paintClear">Ebene löschen</button></div><div class="brushPreviewRow"><canvas data-brush-swatch width="92" height="56" aria-label="Pinselvorschau"></canvas><span data-brush-description></span></div><small data-paint-count>'+build.freePaint.length+' / '+FREE_PAINT_LIMIT+' · 3 Ebenen · Live am Auto</small></div>';
}
function paintView(){
 const angles=[PI/2,-PI/2,PI/2,PI,0];previewAngle=angles[paintZone];garTilt=paintZone===2?.93:.25
}
function redrawPaintBoard(){
 if(shopTab!==6)return;
 const c=$('parts').querySelector('canvas[data-paint-board]');if(!c)return;
 const g=c.getContext('2d'),w=c.width,h=c.height;
 g.clearRect(0,0,w,h);c.style.backgroundColor=paintHex(build,paintZone===2?1:0);
 // A transparent raster preview uses the identical atlas as the 3D car.
 const atlas=cachedPaintAtlas(build.freePaint),T=PAINT_TILE,ox=paintZone%3*T,oy=floor(paintZone/3)*T;
 if(atlas&&typeof g.createImageData==='function'&&typeof g.putImageData==='function'){
   const data=g.createImageData(w,h);
   if(data?.data){for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const k=((oy+1+floor(y*(T-3)/max(1,h-1)))*PAINT_ATLAS_W+ox+1+floor(x*(T-3)/max(1,w-1)))*4,d=(y*w+x)*4;
     for(let j=0;j<4;j++)data.data[d+j]=atlas[k+j]
   }g.putImageData(data,0,0)}
 }
 // Thin non-painted vehicle silhouette guide.
 g.save();if(paintZone===1&&g.scale){g.translate(w,0);g.scale(-1,1)}g.strokeStyle='rgba(230,240,255,.53)';g.lineWidth=1.3;g.setLineDash([5,5]);
 g.beginPath();
 if(paintZone<2){g.moveTo(w*.03,h*.75);g.lineTo(w*.065,h*.48);g.lineTo(w*.27,h*.37);g.lineTo(w*.38,h*.12);g.lineTo(w*.69,h*.08);g.lineTo(w*.82,h*.35);g.lineTo(w*.97,h*.53);g.lineTo(w*.97,h*.77);g.closePath();g.stroke();for(const x of [.23,.77]){g.beginPath();g.arc(w*x,h*.78,h*.18,PI,TAU);g.stroke()}}
 else{const left=paintZone===2?w*.025:w*.15,right=paintZone===2?w*.95:w*.85;g.strokeRect(left,h*.08,right-left,h*.84);if(paintZone===2){g.strokeRect(w*.30,h*.20,w*.43,h*.60)}}
 g.restore();
 const q=$('parts').querySelector('[data-paint-count]');if(q)q.textContent=build.freePaint.length+' / '+FREE_PAINT_LIMIT+' · 3 Ebenen · Live am Auto';
}
let brushShapeCache=null;
function paintPreviewShape(){
 const key=[paintStamp,paintErase,paintBrushColor,paintRotation].join('/');
 if(brushShapeCache?.key===key)return brushShapeCache.canvas;
 const c=document.createElement('canvas');c.width=c.height=84;
 const g=c.getContext?.('2d');if(!g?.createImageData||!g?.putImageData)return null;
 const d=g.createImageData(84,84),color=rgb(paintErase?'eaf6ff':paintBrushColor),r=paintRotation*PI/180,stamp=paintErase?0:paintStamp;
 for(let y=0;y<84;y++)for(let x=0;x<84;x++){
   const dx=(x-41.5)/37,dy=(y-41.5)/37,X=dx*cos(r)+dy*sin(r),Y=-dx*sin(r)+dy*cos(r),m=paintBrushMask(stamp,X,Y),k=(x+y*84)*4;
   const outline=clamp(1-abs(m)*30),a=paintErase?outline:clamp(m*26)*.56+outline*.43;
   for(let i=0;i<3;i++)d.data[k+i]=round(255*mix(color[i],1,outline*.6));d.data[k+3]=round(255*clamp(a));
 }
 g.putImageData(d,0,0);brushShapeCache={key,canvas:c};return c
}
function updateBrushPreview(){
 const root=$('parts'),swatch=root.querySelector('[data-brush-swatch]'),overlay=root.querySelector('[data-brush-overlay]'),desc=root.querySelector('[data-brush-description]');
 const shape=paintPreviewShape();if(!shape)return;
 const radius=paintBrushSize*.005*(paintStamp&&!paintErase?2.5:1),aspect=paintZone<3?.48:.87;
 if(desc)desc.textContent=(paintErase?'Radierer':['Rundpinsel','Sakura-Stempel','Raute','Blitz','Schachbrett'][paintStamp])+' · '+paintBrushSize;
 if(swatch?.getContext){const g=swatch.getContext('2d');g.clearRect(0,0,92,56);const sz=min(53,6+paintBrushSize*(paintStamp&&!paintErase?2.7:2));g.drawImage?.(shape,46-sz*aspect/2,28-sz/2,sz*aspect,sz)}
 if(overlay?.getContext){const g=overlay.getContext('2d');g.clearRect(0,0,420,190);
   if(paintCursor){const rx=radius*420*aspect,ry=radius*190;g.drawImage?.(shape,paintCursor.u*420-rx,paintCursor.v*190-ry,rx*2,ry*2)}
 }
 if(paintCursor){paintCursor.radius=radius;paintCursor.stamp=paintErase?0:paintStamp;paintCursor.rotation=paintRotation;paintCursor.color=paintErase?'#eaf6ff':paintBrushColor}
}
function paintChanged(){
 build.freePaint=[...build.freePaint];garageView.tune=build;
 if(!paintBoardPending){paintBoardPending=true;requestAnimationFrame(()=>{paintBoardPending=false;if(stage==='garage'&&shopTab===6){redrawPaintBoard();updatePurchase()}})}
 updatePurchase()
}
function mountPaintEditor(){
 const c=$('parts').querySelector('canvas[data-paint-board]');if(!c)return;
 const point=e=>{const r=c.getBoundingClientRect();return [clamp(round((e.clientX-(r.left||0))/max(1,r.width)*1023),0,1023),clamp(round((e.clientY-(r.top||0))/max(1,r.height)*1023),0,1023)]};
 const cursor=e=>{const q=point(e);paintCursor={zone:paintZone,u:q[0]/1023,v:q[1]/1023,radius:paintBrushSize*.005*(paintStamp&&!paintErase?2.5:1)};updateBrushPreview()};
 c.addEventListener('pointerleave',()=>{paintCursor=null;updateBrushPreview()});
 c.addEventListener('pointerdown',e=>{
   cursor(e);
   if(e.button!=null&&e.button!==0||paintStroke)return;
   if(build.freePaint.length>=FREE_PAINT_LIMIT){tip('Maximale Strichzahl. Entferne zuerst einen Strich.');return}
   e.preventDefault();c.setPointerCapture?.(e.pointerId);
   const q={zone:paintZone,layer:paintLayer,stamp:paintErase?0:paintStamp,rotation:paintRotation,color:paintBrushColor,size:paintBrushSize,erase:paintErase,points:[point(e)]};
   paintStroke={id:e.pointerId,q};build.freePaint.push(q);paintChanged();
 });
 c.addEventListener('pointermove',e=>{
   cursor(e);if(!paintStroke||e.pointerId!==paintStroke.id)return;e.preventDefault();
   const q=paintStroke.q,p=point(e),last=q.points.at(-1);if(hypot(p[0]-last[0],p[1]-last[1])<(q.stamp?max(24,q.size*12):3))return;
   if(q.points.length>=FREE_PAINT_POINTS)q.points=q.points.filter((_,i)=>i%2===0||i===q.points.length-1);
   q.points.push(p);paintChanged()
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(event,e=>{if(paintStroke?.id===e.pointerId){paintStroke=null;paintChanged()}});
 redrawPaintBoard();updateBrushPreview()
}
function paintTool(erase){paintErase=erase;paintStroke=null;paintCursor=null;drawGarage()}
function undoPaint(){let i=build.freePaint.length-1;while(i>=0&&(build.freePaint[i].zone!==paintZone||(build.freePaint[i].layer||0)!==paintLayer))i--;if(i>=0){build.freePaint.splice(i,1);paintChanged()}}
function clearPaintZone(){build.freePaint=build.freePaint.filter(q=>q.zone!==paintZone||(q.layer||0)!==paintLayer);paintChanged()}
function editSticker(key,value){
 const q=build.stickers[stickerSlot];if(!Object.hasOwn(q,key))return;
 q[key]=key==='color'?value:Number(value);build.stickers=normalizeStickers(build.stickers);garageView.tune=build;updatePurchase();
}
function selectGaragePart(k,value){
 closeLiveSelect();
 if(!Object.hasOwn(tuning,k))return false;
 const zone=paintKeys.indexOf(k);
 if(value==='custom'&&k==='neon'){build.customNeon=neonHex(build)||'#35eafd';if(build.neon===5)build.neon=1}
 else if(value==='custom'&&zone>=0){build[customKeys[zone]]=paintHex(build,zone)}
 else{
   const n=Number(value);if(!Number.isInteger(n)||n<0||n>=tuning[k].labels.length)return false;
   build[k]=n;if(zone>=0)build[customKeys[zone]]='';if(k==='neon')build.customNeon=''
 }
 if(typeof garageCue==='function')garageCue('fit');drawGarage();return true
}
// Free rim colour plus rim and wheel sizes directly below the rim options.
const rimExtras=()=>'<div class="partRow"><label>Eigene Felgenfarbe<small>Freie Farbwahl für die Speichen</small></label><div class="picks"><label class="customColor"><input type="color" aria-label="Eigene Felgenfarbe" data-rim-custom value="'+(validHex(build.customRimColor)?build.customRimColor:'#c3c9d0')+'"><span>Eigene Farbe</span></label></div></div>'+['frontRimSize','rearRimSize','frontWheelSize','rearWheelSize','frontWheelWidth','rearWheelWidth'].map(k=>tuneRow([k,tuneRanges[k]])).join('');
// Own text and size controls directly below the tyre options.
const tyreExtras=()=>'<div class="partRow designPanel"><label>Eigene Reifenschrift<small>Bis 12 Zeichen · A–Z, 0–9, Leerzeichen und Bindestrich</small></label><input type="text" data-tyre-custom maxlength="12" aria-label="Eigene Reifenschrift" value="'+normalizeTyreText(build.tyreCustom)+'" placeholder="MEIN STYLE" autocomplete="off" spellcheck="false"></div>'+['tyreStripeWidth','tyreTextSize'].map(k=>tuneRow([k,tuneRanges[k]])).join('');
const tuneRow=([k,r])=>{const val=tuneValue(build,k),locked=r.part&&!build[r.part];return '<div class="partRow measureRow"><label for="range-'+k+'">'+r.label+'<output data-range-output="'+k+'">'+val+r.unit+'</output></label><input id="range-'+k+'" aria-label="'+r.label+'" type="range" data-tune-range="'+k+'" min="'+r.min+'" max="'+r.max+'" step="'+r.step+'" value="'+val+'" '+(locked?'disabled':'')+'>'+(locked?'<small>Passendes Anbauteil zuerst montieren</small>':'')+'</div>'};
function measurePanel(){
 const groups=[['Karosserie & Bodykit',k=>k==='bodyWidth'||k==='rideHeight'||k.startsWith('kit')],['Vorder- & Hinterachse',k=>k==='wheelSize'||k.includes('Wheel')||k.includes('RimSize')],['Anbauteile & Licht',k=>!['bodyWidth','rideHeight','wheelSize'].includes(k)&&!k.startsWith('kit')&&!k.includes('Wheel')&&!k.includes('RimSize')&&!k.startsWith('tyre')]];
 return groups.map(([t,filter])=>'<section class="measureGroup"><h3>'+t+'</h3>'+Object.entries(tuneRanges).filter(([k])=>filter(k)).map(tuneRow).join('')+'</section>').join('')
}
function drawGarage(){
 const focus=padFocusKey();
 const i=shopModel,car=spec(i,build),cost=costTotal();
 garageView=spawn({x:0,z:0,a:0},i,build);
 Object.assign(garageView,{showroom:true,tune:build,y:0});
 if(garageReturn==='drive'&&player.id===i)Object.assign(garageView,{dirt:player.dirt||0,bodyWet:player.bodyWet||0,damage:player.damage||0,frontDamage:player.frontDamage||0,rearDamage:player.rearDamage||0,leftDamage:player.leftDamage||0,rightDamage:player.rightDamage||0,steerDamage:player.steerDamage||0});
 $('modelName').textContent=car.name;
 $('modelInfo').textContent=car.tag+'  /  '+car.drive+'  /  '+money(car.mass)+' kg';
 $('modelTabs').innerHTML=garageCars.map(j=>[models[j],j]).map(([v,j])=>'<button data-model="'+j+'" class="'+(i===j?'selected':'')+'" aria-pressed="'+(i===j)+'"><span>'+v.name+'</span><small>'+ (profile.owned[j]?'Besitz':money(v.price)+' CR')+'</small></button>').join('');
 $('stats').innerHTML=[['Leistung',car.hp+' PS'],['Vmax',round(car.limit*3.6)+' km/h'],['Reifen',tuning.tyre.labels[build.tyre]]].map(([label,val])=>'<div><span>'+label+'</span><b>'+val+'</b></div>').join('');
 $('showroomInfo').hidden=!showroomOnly;$('partTabs').hidden=showroomOnly;$('parts').hidden=showroomOnly;$('garagePurchase').hidden=showroomOnly;
 if(showroomOnly){
   $('showroomInfo').innerHTML='<div class="showroomMeta"><span>'+car.drive+' · '+money(car.mass)+' kg</span><strong>'+(profile.owned[i]?'In deiner Garage':money(models[i].price)+' CR')+'</strong></div><p>Rechter Stick oder ziehen: 3D-Modell drehen. LB/RB · Ansicht wechseln.</p>'+btn('Vorheriges Auto','showroomPrev','carIcon')+btn('Nächstes Auto','showroomNext','carIcon')+btn('Zum Tuning','showroomTune','wrench');
   restorePadFocus($('workbench'),focus);return
 }
 const shopCategories=[['Motor & Fahrwerk','Leistung · Antrieb','wrench'],['Räder & Aero','Felgen · Bremsen · Flügel','carIcon'],['Lack & Glas','Finish · Neon','paintIcon'],['Karosserie & Licht','Kits · Module','viewIcon'],['Maße & Position','Achsen · Anbauteile','sliders'],['Sticker','Dekor','bloom'],['Free Paint','3 Ebenen','paintIcon'],['Pflege','Reparatur · Reinigung','wrench']];
 $('partTabs').innerHTML=shopCategories.map(([v,sub,ico],j)=>'<button data-tab="'+j+'" class="garageTile '+(shopTab===j?'selected':'')+'" aria-pressed="'+(shopTab===j)+'">'+icon(ico)+'<span><strong>'+v+'</strong><small>'+sub+'</small></span></button>').join('');
 $('parts').innerHTML=shopTab===7?servicePanel():shopTab===2?designPanel():shopTab===5?stickerEditor():shopTab===6?freePaintEditor():shopTab===4?measurePanel():tabs[shopTab].filter(k=>k!=='hood'||!isPickup(shopModel)).map(k=>{
   let t=tuning[k],idx=build[k],price=partPrice(k,idx),zone=['paint','paint2','paint3'].indexOf(k),custom=zone===0?'customPaint':zone===1?'customPaint2':'customPaint3';
   if((t.labels.length>4||['wingMaterial','lampHousing','lampPower'].includes(k))&&!t.colors)return '<div class="partRow designPanel"><label>'+t.name+'<small>'+t.desc+'</small></label>'+designSelect(k)+'</div>';
   return '<div class="partRow"><label>'+t.name+'<small>'+(t.colors?t.labels[idx]:t.desc)+(price?' · '+money(price)+' CR':'')+'</small></label><div class="picks">'+t.labels.map((label,n)=>{
     let col=t.colors?.[n],title=label+' · '+(partPrice(k,n)?money(partPrice(k,n))+' CR':'verfügbar');
     return '<button data-part="'+k+'" data-value="'+n+'" aria-pressed="'+(idx===n&&!(zone>=0&&build[custom]))+'" aria-label="'+title+'" title="'+title+'" class="'+(col?'swatch ':'')+(idx===n&&!(zone>=0&&build[custom])?'selected':'')+'" '+(col?'style="--swatch:'+col+'"':'')+'>'+(col?'':label)+'</button>'
   }).join('')+(zone>=0?'<label class="customColor"><input aria-label="Eigene '+t.name+'" type="color" data-custom-color="'+custom+'" value="'+paintHex(build,zone)+'"><span>Eigene Farbe</span></label>':'')+'</div></div>'
 }).map((row,i)=>shopTab===1&&tabs[1][i]==='tyreTextColor'?row+tyreExtras():shopTab===1&&tabs[1][i]==='rimLipColor'?row+rimExtras():row).join('')+(shopTab===3?'<div class="partRow designPanel"><label>Kennzeichen<small>Eigener Text · A–Z, 0–9, Leerzeichen und Bindestrich · leer = automatisch · Controller: Links/Rechts für Vorlagen</small></label><input type="text" data-plate-text maxlength="8" aria-label="Kennzeichen" value="'+normalizePlateText(build.plateText)+'" placeholder="SAKURA 7" autocomplete="off" spellcheck="false"></div>':'');
 if(shopTab===6)mountPaintEditor();else paintCursor=null;updatePurchase();restorePadFocus($('workbench'),focus)
}
function servicePanel(){
 const v=garageReturn==='drive'&&player.id===shopModel?player:garageView;
 return '<div class="partRow"><label>Verschmutzung<small>'+round((v.dirt||0)*100)+' %</small></label>'+btn('Reinigen','serviceClean','paintIcon')+'</div>'+
 '<div class="partRow"><label>Schäden<small>'+round((v.damage||0)*100)+' %</small></label>'+btn('Reparieren','serviceRepair','wrench')+'</div>'
}
function menuService(kind){
 if(race?.wanted&&kind!=='clean'){tip('Während der Fahndung gesperrt.');return}
 if(stage==='garage'&&garageReturn==='drive'&&player.id!==shopModel){tip('Wähle das aktuell gefahrene Auto.');return}
 if(stage==='garage'&&garageReturn!=='drive'){serviceVehicle(garageView,kind);tip('Fahrzeug ist bereit.');return}
 if(!race||race.index!==0){tip('In der freien Fahrt verfügbar.');return}
 serviceVehicle(player,kind);
 if(stage==='garage')drawGarage();
 tip(kind==='clean'?'Auto gereinigt.':'Auto repariert.')
}
function updatePurchase(){
 const i=shopModel,car=spec(i,build),cost=costTotal(),installed=profile.active===i&&Object.keys(build).every(k=>['stickers','freePaint'].includes(k)?JSON.stringify(build[k])===JSON.stringify(profile.cars[i][k]):build[k]===profile.cars[i][k]);
 const carCost=profile.owned[i]?0:models[i].price;
 $('cartNote').textContent=cost>profile.credits?'Es fehlen '+money(cost-profile.credits)+' CR. Fahre Events oder sammle Driftpunkte.':carCost?'Auto '+money(carCost)+' CR · Teile '+money(cost-carCost)+' CR':installed?'Dieses Setup ist aktiv.':cost?'Teile für '+car.name+' · '+money(cost)+' CR':'Alle gewählten Teile sind verfügbar.';
 $('buy').disabled=cost>profile.credits;
 $('buy').textContent=installed?(garageReturn==='drive'?'Weiterfahren':'Freie Fahrt'):cost?'Kaufen & einbauen · '+money(cost)+' CR':'Setup übernehmen';
 $('buy').dataset.installed=installed?'yes':'no';
 refreshBalance()
}
function buySetup(){
 if(showroomOnly)return;
 const i=shopModel,price=costTotal();
 if(price>profile.credits)return;
 if($('buy').dataset.installed==='yes'){
   if(garageReturn==='drive')closePanel();else startGame(0);
   return
 }
 profile.credits-=price;profile.owned[i]=true;profile.active=i;
 const unlocked=profile.unlocked??={};unlocked[i]??={};
 for(let k of Object.keys(tuning)){
   const v=build[k],p=unlocked[i][k]??=[];
   for(let value of [v,profile.cars[i][k]])if(!p.includes(value))p.push(value);
   if(upgradeKeys.includes(k))for(let j=0;j<v;j++)if(!p.includes(j))p.push(j)
 }
 profile.cars[i]={...build,stickers:normalizeStickers(build.stickers),freePaint:normalizeFreePaint(build.freePaint)};
 saveGame();drawGarage();tip(saveOK?'Setup eingebaut · '+models[i].name:'Eingebaut. Dein Browser blockiert das Speichern.')
}
function safeJumpStart(r){
 for(const f of [-36,-42,-28,-48]){
   const p=rampPoint(r,f);
   if(!(solidGrid.get(gridKey(p.x,p.z))||[]).some(b=>!b.breakable?.broken&&abs(b.x-p.x)<b.w+2.1&&abs(b.z-p.z)<(b.l||b.w)+2.1)&&!opponents.some(o=>!o.finished&&dist2(o,p)<9))return p;
 }
 return null
}
function safeTeleportPoint(x,z){
 const q=roundaboutAt(x,z);
 if(q){const a=atan2(z-q.z,x-q.x);for(const k of [0,.6,-.6,1.2,-1.2,PI]){const p=roundPoint(q,a+k);if(!opponents.some(o=>!o.finished&&dist2(o,p)<9))return p}}
 const rd=nearest(x,z,-1,true);if(!rd.r)return null;
 for(const offset of [0,7,-7,14,-14,24,-24,40,-40,65,-65])for(const lane of [1.8,-1.8,0]){
   const p=rd.r.at(rd.s+offset,lane);
   if(roundaboutAt(p.x,p.z))continue;
   if((solidGrid.get(gridKey(p.x,p.z))||[]).some(b=>!b.breakable?.broken&&abs(b.x-p.x)<b.w+2.1&&abs(b.z-p.z)<(b.l||b.w)+2.1))continue;
   if(rampSurface(p.x,p.z)||ramps.some(b=>hypot(b.x-p.x,b.z-p.z)<13)||opponents.some(o=>!o.finished&&dist2(o,p)<9))continue;
   return p
 }
 return null
}
function teleportTo(target,label){
 if(!race||race.index!==0||race.wanted){tip('Schnellreise während Event oder Fahndung gesperrt.');return false}
 const ramp=ramps.find(r=>r.name===target.ramp)||ramps.find(r=>dist2(r,target)<15);
 const garage=parkingHouses.find(g=>g.id===target.parking);
 const arrival=garage?parkingApproach(garage):null;
 const p=garage?(opponents.some(o=>!o.finished&&dist2(o,arrival)<9)?safeTeleportPoint(arrival.x,arrival.z):arrival):ramp?safeJumpStart(ramp):safeTeleportPoint(target.x,target.z);if(!p){tip('Hier ist keine freie Straße. Wähle ein anderes Ziel.');return false}
 const prev=player;player=spawn(p);for(const k of ['nitro','damage','frontDamage','rearDamage','leftDamage','rightDamage','steerDamage','dirt','bodyWet'])player[k]=prev[k];race.amnesty=max(race.amnesty||0,5);race.suspicion=0;clearNavigation();resetView();resetFx(true);closeDialog();
 stage='drive';note(label||garage?.name||ramp?.name||zone(p.x,p.z),'Schnellreise');audioMix();return true
}
function travel(index){if(zones[index])teleportTo(zones[index].p,zones[index].name)}
async function fullscreen(){
 try{
   if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
   else {const el=document.documentElement;await (el.requestFullscreen||el.webkitRequestFullscreen).call(el)}
   if(dialogs.at(-1)==='settings')settingsPanel()
 }catch{tip('Vollbild ist hier nicht verfügbar.')}
}
function resetGameState(){
 // Only the game's own keys are removed; never clear other browser data.
 let removed=true;try{for(const k of ['sakura-garage-v3','sakuraBest',ghostKey])localStorage.removeItem(k)}catch{removed=false}
 if(typeof radioResetHistory==='function')radioResetHistory();if(typeof setWebGPU==='function')setWebGPU(false);profile=blankProfile();ghost=null;lastRecord=null;navMemo=null;elapsedSim=0;simulationTick=0;accumulator=0;saveDelay=0;
 Object.assign(weatherState,{hour:16.8,season:0,sTo:0,hTo:null,age:0,hold:0,rain:0,wet:0,fog:.10,storm:0,flash:0,frontAge:0,front:0,frontCycle:0,rareWeather:0,weatherMode:0,cloud:.18,wind:.12,snow:0,snowCover:0,extreme:0,nextLightning:8,thunderDelay:0});
 perfProbe=null;document.body.classList.toggle('touch',mobilePerf);resetPerformance();resizeGame();applyVisualFilter();gpu?.applyMaterialFilter?.(true);
 player=spawn(pass.at(0));home();saveGame();tip(removed&&saveOK?'Spielstand zurückgesetzt.':'Spielstand im Arbeitsspeicher zurückgesetzt. Browser-Speicher nicht verfügbar.')
}
function togglePopupLights(){
 const t=profile.cars[player?.id];if(!isPopupLamp(t)){tip('Nur mit montierten Klappscheinwerfern.');return}
 t.popupMode=t.popupMode===1?0:1;if(player.tune)player.tune.popupMode=t.popupMode;saveGame();note(t.popupMode?'Scheinwerfer eingeklappt':'Scheinwerfer ausgeklappt','Licht',1.7)
}
const menuActions={
 worldQuick:()=>dialog('worldQuick'),
 resetCalibration:()=>{for(const key of Object.keys(calibrationRanges))profile[key]=calibrationRanges[key].def;profile.hdrPeak=2;calibrationDirty=false;saveGame();settingsPanel()},
 popupLights:togglePopupLights,
 retryGraphics:()=>retryGraphics(),graphicsSafety:()=>{toggleGraphicsSafety();if(dialogs.at(-1)==='settings')settingsPanel()},
 manualShift:()=>{profile.manualShift=!profile.manualShift;if(player){player.manualGear=null;player.shiftRequest=0;player.shiftCut=0}},gearUp:()=>{if(isPlaying())queueGearShift(player,1)},gearDown:()=>{if(isPlaying())queueGearShift(player,-1)},
 signalLeft:()=>toggleSignal(-1),signalRight:()=>toggleSignal(1),signalHazard:()=>toggleSignal(2),
 showroom:()=>withRenderer(()=>goGarage(true)),showroomPrev:()=>setModel(garageCars[wrap(garageCars.indexOf(shopModel)-1,garageCars.length)]),showroomNext:()=>setModel(garageCars[wrap(garageCars.indexOf(shopModel)+1,garageCars.length)]),
 showroomTune:()=>{showroomOnly=false;document.body.classList.remove('showroomOnly');$('garageTitle').textContent='Garage';drawGarage();},
 reportDeleteAll:()=>{if(worldReports.length)dialog('reportDeleteAll')},reportConfirmDeleteAll:()=>{if(dialogs.at(-1)!=='reportDeleteAll')return;const ok=clearAllWorldReports();if(ok)reportDraft=null;closePanel();tip(ok?'Alle Weltmeldungen gelöscht.':'Löschen nicht möglich · Meldungen erhalten.')},
 reportHere:()=>beginReport(),reports:()=>dialog('reports'),reportSave:saveReportPanel,reportExport:()=>dialog('reportExport'),reportDownload:downloadReports,reportDelete:()=>dialog('reportDelete'),reportConfirmDelete:()=>{if(!reportDraft)return;worldReports=worldReports.filter(r=>r.id!==reportDraft.id);const ok=persistWorldReports();reportDraft=null;dialogs.pop();closePanel();tip(ok?'Meldung gelöscht.':'Meldung nur im Arbeitsspeicher gelöscht.')},
 drone:toggleDrone,photoWide:()=>{photoFov=clamp(photoFov+.09,.35,1.45)},photoNarrow:()=>{photoFov=clamp(photoFov-.09,.35,1.45)},fovMode:()=>{profile.fov=profile.fov>=90?40:profile.fov+5},hdrPeak:()=>{profile.hdrPeak=(profile.hdrPeak||2)%4+1;profile.hdrPeakScale=[145,220,300,400][profile.hdrPeak-1]},
 mapZoomIn:()=>zoomBigMap(1.45),mapZoomOut:()=>zoomBigMap(1/1.45),mapReset:()=>{Object.assign(bigMapView,{x:0,z:0,zoom:1});drawBigMap()},mapCenter:()=>{Object.assign(bigMapView,{x:player.x,z:player.z,zoom:2.8});clampBigMap();drawBigMap()},mapUndo:()=>{removeNavigationStop();drawBigMap()},
 resetAllPrompt:()=>dialog('resetAll'),resetAll:()=>resetGameState(),photo:()=>enterPhoto(),photoExit:()=>exitPhoto(),photoClean:()=>togglePhotoCondition('clean'),photoRepair:()=>togglePhotoCondition('repair'),photoSave:()=>{photoCapture=true},photoLeft:()=>{if(droneMode)droneMove(-4,0,0);else photoYaw-=.2},photoRight:()=>{if(droneMode)droneMove(4,0,0);else photoYaw+=.2},photoUp:()=>{if(droneMode)droneMove(0,4,0);else photoTilt=clamp(photoTilt+.12,.03,1.24)},photoDown:()=>{if(droneMode)droneMove(0,-4,0);else photoTilt=clamp(photoTilt-.12,.03,1.24)},photoIn:()=>{if(droneMode)droneMove(0,0,5);else photoDistance=max(2.8,photoDistance-1)},photoOut:()=>{if(droneMode)droneMove(0,0,-5);else photoDistance=min(24,photoDistance+1)},
 postBloom:()=>profile.postBloom=((profile.postBloom??1)+1)%3, postFlare:()=>profile.postFlare=((profile.postFlare??1)+1)%3, postVignette:()=>profile.postVignette=((profile.postVignette??1)+1)%3, heatHaze:()=>profile.heatHaze=((profile.heatHaze??1)+1)%3, lightShafts:()=>profile.lightShafts=((profile.lightShafts??1)+1)%3, groundMist:()=>profile.groundMist=((profile.groundMist??1)+1)%3, roadSpray:()=>profile.roadSpray=((profile.roadSpray??1)+1)%3, postGrain:()=>profile.postGrain=((profile.postGrain??0)+1)%3, postChromatic:()=>profile.postChromatic=((profile.postChromatic??0)+1)%3,autoExposure:()=>profile.autoExposure=profile.autoExposure===false,postExposure:()=>profile.postExposure=(profile.postExposure||0)>=2?-2:(profile.postExposure||0)+1,
 gpuTiming:()=>{profile.gpuTiming=!profile.gpuTiming;},farShadows:()=>{profile.farShadows=profile.farShadows===false;},headlightShadows:()=>{profile.headlightShadows=profile.headlightShadows===false;if(gpu){gpu.headCache=null;if(profile.headlightShadows)gpu.shadowAtlasFailure=null}},contactAO:()=>profile.contactAO=profile.contactAO===false,motionBlurMode:()=>profile.motionBlur=((profile.motionBlur||0)+1)%3,depthOfFieldMode:()=>profile.depthOfField=((profile.depthOfField||0)+1)%3,colorGradeMode:()=>profile.colorGrade=((profile.colorGrade||0)+1)%3,antialias:()=>{profile.antialias=((profile.antialias??1)+1)%5;if(gpu){gpu.aaFailed=null;gpu.temporalFailed=null}},weatherMode:changeWeather,resolution:()=>{profile.resolution=((profile.resolution||0)+1)%6;resizeGame()},webgpuMode:()=>{profile.webgpu=!profile.webgpu;if(!profile.webgpu)profile.hdr=false;if(typeof setWebGPU==='function')setWebGPU(profile.webgpu)},hdrMode:()=>{profile.hdr=!profile.hdr;if(profile.hdr)profile.webgpu=true;if(typeof setWebGPU==='function')setWebGPU(profile.webgpu)},
 localEvent:()=>{let spot=nearbyEvent();if(spot)startGame(spot.id)},free:()=>startGame(0),events:eventsScreen,garage:()=>{if(profile.sound)enableEngine();withRenderer(()=>goGarage(false))},back:closePanel,home,
 sound:()=>{profile.sound=!profile.sound;if(profile.sound)enableEngine();refreshBalance();audioMix()},npcVolume:()=>{profile.npcVolume=((profile.npcVolume??2)+1)%4;audioMix()},sirenVolume:()=>{profile.sirenVolume=((profile.sirenVolume??2)+1)%4;audioMix()},policeRadioVolume:()=>{profile.policeRadioVolume=((profile.policeRadioVolume??2)+1)%4;audioMix()},policeRadioVoice:()=>{profile.policeRadioVoice=profile.policeRadioVoice==='classic'?'natural':'classic';if(typeof radioStopTest==='function')radioStopTest();audioMix()},policeRadioCaptions:()=>{profile.policeRadioCaptions=profile.policeRadioCaptions!==true;audioMix()},policeRadioTest:()=>{if(typeof radioTest==='function')radioTest()},
 toggleTraffic:()=>{profile.traffic=profile.traffic===false;if(race?.index===0){opponents=opponents.filter(o=>o.police);if(profile.traffic)trafficSpawn()}},toggleLine:()=>profile.line=profile.line===false,toggleCinematic:()=>{profile.cinematic=profile.cinematic===false;resetCinematic()},clearWaypoint:()=>{clearNavigation();if(dialogs.at(-1)==='map')drawBigMap();else closeDialog()},network:()=>dialog('network'),toggleGhost:()=>{profile.ghost=profile.ghost===false;if(!profile.ghost)ghost=null},settings:()=>dialog('settings'),gameBenchmark:()=>dialog('gameBenchmark'),graphicsLog:()=>dialog('graphicsLog'),gfxCopy:()=>gfxCopy(),gfxShare:()=>gfxShare(),gfxClear:()=>gfxClear(),benchmarkStart:startGameBenchmark,benchmarkCancel:()=>{cancelGameBenchmark();gameBenchmarkPanel()},probeFps:()=>{if(dialogs.at(-1)==='performance'){dialogs.pop()}startFpsProbe()},controls:()=>dialog('controls'),map:()=>dialog('map'),fullscreen,
 rayTracing:()=>{profile.rayTracing=!profile.rayTracing;if(gpu)gpu.aaFailed=null},toggleReflection:()=>profile.reflections=profile.reflections===false,toggleFps:()=>profile.fps=profile.fps===false,touchSense:()=>profile.touchSense=((profile.touchSense??1)+1)%3,
 autoQuality:()=>{profile.autoQuality=((profile.autoQuality??1)+1)%3;resetPerformance();resizeGame();gfxNote('Einstellung','Automatik '+AUTO_QUALITY[profile.autoQuality])},quality:()=>{profile.quality=(profile.quality+1)%4;gfxNote('Einstellung','Grafik '+['Schnell','Ausgewogen','Hoch','Ultra'][profile.quality]);resetPerformance();resizeGame()},fast120:()=>{profile.fast120=profile.fast120===false;resetPerformance();resizeGame()},turbo120:()=>{profile.turbo120=profile.turbo120!==true;if(profile.turbo120)profile.fast120=true;resetPerformance();resizeGame()},clockAuto:()=>{if(profile.autoClock){profile.fixedHour=wrap(weatherState.hour,24);profile.autoClock=false;weatherState.hTo=null}else setWorld('time',0);syncWorldSelects()},
 seasonAuto:()=>setWorld('season',profile.autoSeason?1+wrap(round(weatherState.season),4):0),toggleTouch:()=>{document.body.classList.toggle('touch');profile.touch=document.body.classList.contains('touch')},
 paintPen:()=>paintTool(false),paintEraser:()=>paintTool(true),paintUndo:undoPaint,paintClear:clearPaintZone,
 repairKit:()=>useRepairKit(),serviceClean:()=>menuService('clean'),serviceRepair:()=>menuService('repair'),pause:()=>dialog('pause'),restart:()=>startGame(race.index),resume:()=>{closeDialog();enableEngine()},
 recover:()=>{if(race?.wanted&&race.index===0){tip('Während der Fahndung gesperrt.');return}resetCar();closeDialog()},camera:nextCamera,season:changeSeason,time:changeTime,buy:buySetup
};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(!b||b.disabled||rendering)return;
 const d=b.dataset;
 if(d.settingTile!=null){const n=Number(d.settingTile);settingsTile=settingsTile===n?-1:n;settingsPanel();return}
 else if(d.event!=null)startGame(Number(d.event));
 else if(d.model!=null){garageCue('fit',.12);setModel(Number(d.model))}
 else if(d.tab!=null){garageCue('fit',.08);closeLiveSelect();shopTab=Number(d.tab);paintStroke=null;if(shopTab===6)paintView();drawGarage()}
 else if(d.part){selectGaragePart(d.part,d.value)}
 else if(d.reportEdit){const r=worldReports.find(r=>r.id===d.reportEdit);if(r){reportDraft={...r};dialog('reportEdit')}}
 else if(d.reportFocus){const r=worldReports.find(r=>r.id===d.reportFocus);if(r){dialog('map');Object.assign(bigMapView,{x:r.x,z:r.z,zoom:3});clampBigMap();changeMapMode('report');drawBigMap()}}
 else if(d.reportRoute){const r=worldReports.find(r=>r.id===d.reportRoute);if(r){mapMode='route';if(planMapTarget({id:'report:'+r.id,name:'Meldung: '+(REPORT_CATEGORIES.includes(r.category)?r.category:'Sonstiges'),p:{x:r.x,z:r.z,a:r.heading||0},arrival:clamp(r.radius||30,5,150)}))closeDialog()}}
 else if(d.mapTheme!=null)setMapTheme(d.mapTheme);
 else if(d.mapMode!=null)changeMapMode(d.mapMode);
 else if(d.zone!=null)selectMapZone(Number(d.zone));
 else if(d.repair!=null){const w=repairShops[Number(d.repair)];if(w){if(mapMode==='travel')teleportTo(rampPoint(w,-13),w.name);else planMapTarget({...w,id:'repair:'+d.repair,p:w,arrival:12})}}
 else if(d.fuel!=null){const w=fuelStations[Number(d.fuel)];if(w){if(mapMode==='travel')teleportTo(rampPoint(w,-9.5,-3),w.name);else planMapTarget({...w,id:'fuel:'+d.fuel,p:w,arrival:14})}}
 else if(d.wash!=null){const w=washShops[Number(d.wash)];if(w){if(mapMode==='travel')teleportTo(w,w.name);else planMapTarget({...w,id:'wash:'+d.wash,p:w,arrival:12})}}
 else if(d.waypoint){const poi=landmarks.find(l=>l.id===d.waypoint);if(poi){if(mapMode==='travel')teleportTo(poi.p,poi.name);else planMapTarget({...poi,arrival:24})}}
 else if(d.action&&menuActions[d.action]){
   menuActions[d.action]();
   if(['manualShift','sound','npcVolume','sirenVolume','policeRadioVolume','policeRadioVoice','policeRadioCaptions','quality','autoQuality','fast120','turbo120','seasonAuto','clockAuto','toggleTouch','toggleGhost','toggleLine','toggleTraffic','toggleCinematic','toggleFps','toggleReflection','rayTracing','touchSense','weatherMode','resolution','webgpuMode','hdrMode','antialias','fovMode','hdrPeak','motionBlurMode','depthOfFieldMode','colorGradeMode','headlightShadows','farShadows','gpuTiming','contactAO','postBloom','postFlare','postVignette','heatHaze','lightShafts','groundMist','roadSpray','postGrain','postChromatic','postExposure','autoExposure'].includes(d.action)){
     saveGame();if(dialogs.at(-1)==='settings')settingsPanel()
   }
 }
 if(e.detail>0)b.blur()
});
function adjustGarageValue(k,value){
 if(Object.hasOwn(tuneRanges,k)){build[k]=tuneValue({[k]:value},k);if(k==='wheelSize'){build.frontWheelSize=build.rearWheelSize=build[k]}}
 else if(['customPaint','customPaint2','customPaint3','customNeon','windowColor'].includes(k)&&validHex(value)){build[k]=value;if(k==='customNeon'&&build.neon===5)build.neon=1}
 else return false;
 garageView.tune=build;garageView.spec=spec(shopModel,build);updatePurchase();return true
}
document.addEventListener('input',e=>{
 const el=e.target,d=el.dataset;
 if(d.calibration&&Object.hasOwn(calibrationRanges,d.calibration)){
   const key=d.calibration,r=calibrationRanges[key];
   profile[key]=clamp(Number.isFinite(+el.value)?+el.value:r.def,r.min,r.max);
   const o=el.parentElement?.querySelector('output');if(o)o.textContent=calibrationLabel(key);
   calibrationDirty=true;return
 }
 if(stage!=='garage')return;
 if(d.rimCustom!=null){if(!validHex(el.value))return;build.customRimColor=el.value;build.rimColor=rimColors.length;garageView.tune=build;for(const b of $('parts').querySelectorAll('[data-part="rimColor"]')){b.classList.remove('selected');b.setAttribute('aria-pressed','false')}updatePurchase();return}
 if(d.tyreCustom!=null){const value=normalizeTyreText(el.value);if(el.value!==value)el.value=value;build.tyreCustom=value;garageView.tune=build;if(build.tyreText!==tyreTexts.length){build.tyreText=tyreTexts.length;const s=$('parts').querySelector?.('[data-part-select="tyreText"]');if(s)s.value=String(build.tyreText);const size=$('parts').querySelector?.('[data-tune-range="tyreTextSize"]');if(size)size.disabled=false}updatePurchase();return}
 if(d.plateText!=null){const value=normalizePlateText(el.value);if(el.value!==value)el.value=value;build.plateText=value;garageView.tune=build;updatePurchase();return}
 if(d.windowTint!=null){build.windowTint=clamp(round(+el.value),0,80);garageView.tune=build;const o=el.parentElement.querySelector('output');if(o)o.textContent=build.windowTint+' %';updatePurchase();return}
 if(d.paintRotation!=null){paintRotation=clamp(round(+el.value),-180,180);const o=el.parentElement.querySelector('output');if(o)o.textContent=paintRotation+'°';updateBrushPreview();return}
 if(d.paintBrush!=null){if(validHex(el.value))paintBrushColor=el.value;updateBrushPreview();return}
 if(d.paintSize!=null){paintBrushSize=clamp(round(+el.value),1,20);const out=el.parentElement.querySelector('output');if(out)out.textContent=paintBrushSize;updateBrushPreview();return}
 if(d.partSelect){previewPart(d.partSelect,el.value);return}
 if(d.stickerEdit){editSticker(d.stickerEdit,el.value);const out=el.parentElement.querySelector('output');if(out)out.textContent=el.value;return}
 if(d.tuneRange&&adjustGarageValue(d.tuneRange,el.value)){
   const output=el.parentElement.querySelector('output');if(output)output.textContent=build[d.tuneRange]+tuneRanges[d.tuneRange].unit
 }else if(d.customColor&&adjustGarageValue(d.customColor,el.value)){
   const select=el.parentElement.querySelector('select');if(select)select.value='custom';
   for(const color of $('parts').querySelectorAll('[data-custom-color]')){
     if(color!==el){const zone=customKeys.indexOf(color.dataset.customColor);if(zone>=0)color.value=paintHex(build,zone)}
   }
 }
});
document.addEventListener('change',e=>{
 const el=e.target,d=el.dataset;
 if(d.calibration){flushCalibration();return}
 if(d.worldSelect){setWorld(d.worldSelect,el.value);return}
 if(d.graphicsSelect){
   const key=d.graphicsSelect,limit={normalDetail:3,textureFilter:6,visualFilter:6,sharpen:2}[key];
   if(limit==null)return;profile[key]=clamp(round(Number(el.value)||0),0,limit);
   if(key==='visualFilter')applyVisualFilter();
   if(key==='textureFilter'){gpu?.applyMaterialFilter?.(true);if(profile.textureFilter>=3&&gpu&&!gpu.fallback&&gpu.maxAnisotropy<2)tip('Anisotropie wird von dieser GPU nicht unterstützt.');}
   saveGame();return
 }
 if(stage==='garage'&&d.paintLayer!=null){paintLayer=clamp(round(+el.value),0,2);paintStroke=null;paintCursor=null;return}
 if(stage==='garage'&&d.paintStamp!=null){paintStamp=clamp(round(+el.value),0,4);paintErase=false;paintStroke=null;paintCursor=null;drawGarage();return}
 if(stage==='garage'&&d.paintZone!=null){paintZone=clamp(round(+el.value),0,PAINT_ZONE_COUNT-1);paintStroke=null;paintCursor=null;paintView();redrawPaintBoard();updateBrushPreview();return}
 if(stage==='garage'&&d.partSelect)selectGaragePart(d.partSelect,el.value);
 if(stage==='garage'&&d.stickerSlot!=null){stickerSlot=clamp(Number(el.value)||0,0,2);drawGarage()}
 if(stage==='garage'&&d.stickerEdit)editSticker(d.stickerEdit,el.value)
});
menuBox.addEventListener('click',e=>{if(e.target===menuBox&&stage!=='result')closePanel()});
