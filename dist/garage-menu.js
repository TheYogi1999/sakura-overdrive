'use strict';
// Garage panel: performance, four look sections and care; small groups, every size control next to its part.
// Entry kinds: tuning key, tuneRanges key, or a block starting with '#'.
const garageSections=[
 {id:'perf',name:'Leistung',icon:'gEngine',groups:[
  {id:'engine',name:'Motor',icon:'gEngine',items:['engineSwap','engine','turbo'],view:PI-.6},
  {id:'drive',name:'Antrieb & Nitro',icon:'gGear',items:['driveTrain','gears','boost'],view:.7},
  {id:'chassis',name:'Fahrwerk & Bremsen',icon:'gSpring',items:['susp','brakes'],view:1.3},
  {id:'grip',name:'Reifenmischung',icon:'gTyre',items:['tyre'],view:1.3}]},
 {id:'colour',name:'Lack',look:1,icon:'gSpray',groups:[
  {id:'paint',name:'Lack',icon:'gSpray',items:['@Karosserie','paint','finish','@Dach & Haube','paint2','finish2','@Aero & Schweller','paint3','finish3'],view:.82},
  {id:'wrap',name:'Folierung',icon:'gWrap',items:['livery','wrapScale','#wrapColors'],view:1.2},
  {id:'free',name:'Free Paint',icon:'gBrush',items:['#free'],view:null}]},
 {id:'body',name:'Karosserie',look:1,icon:'gKit',groups:[
  {id:'kit',name:'Bodykit',icon:'gKit',items:['kit','kitWidth','kitHeight','kitLength','kitOffset','@Karosserie','bodyWidth'],view:1.1},
  {id:'front',name:'Front & Haube',icon:'gFront',items:['splitter','splitterLength','hood'],view:PI-.35},
  {id:'rear',name:'Spoiler & Heck',icon:'gWing',items:['wing','wingMaterial','wingWidth','wingHeight','wingDepth','wingTilt','@Hecklippe','rearLip','rearLipWidth','rearLipDepth','rearLipHeight'],view:.35},
  {id:'exhaust',name:'Auspuff',icon:'gPipe',items:['exhaust','exhaustLength','exhaustDiameter'],view:.45},
  {id:'glass',name:'Scheiben & Schild',icon:'gGlass',items:['#window','#plate'],view:.9}]},
 {id:'light',name:'Licht',look:1,icon:'gLamp',groups:[
  {id:'headlamps',name:'Scheinwerfer',icon:'gLamp',items:['headlight','popupMode','lampHousing','lampSize','lampTint','lampPower'],view:PI-.3},
  {id:'taillamps',name:'Rücklichter',icon:'gTail',items:['taillight'],view:.2},
  {id:'extralamps',name:'Zusatzlicht & Neon',icon:'bolt',items:['rallyLights','roofLights','neon'],view:PI-.5}]},
 {id:'wheels',name:'Räder',look:1,icon:'gRim',groups:[
  {id:'rims',name:'Felgen',icon:'gRim',items:['rim','rimFinish','rimColor','rimLipColor','frontRimSize','rearRimSize'],view:1.3},
  {id:'tyres',name:'Reifen-Look',icon:'gTyre',items:['tyreWall','tyreWallColor','tyreStripeWidth','@Aufschrift','tyreText','#tyreCustom','tyreTextColor','tyreTextSize'],view:1.3},
  {id:'stance',name:'Räder & Spur',icon:'sliders',items:['@Vorne','frontWheelSize','frontWheelWidth','frontWheelOffset','frontWheelCamber','@Hinten','rearWheelSize','rearWheelWidth','rearWheelOffset','rearWheelCamber','@Höhe','rideHeight'],view:1.0},
  {id:'calipers',name:'Bremssättel',icon:'gBrake',items:['frontBrakeColor','rearBrakeColor'],view:1.3}]},
 {id:'care',name:'Pflege',icon:'wrench',groups:[{id:'service',name:'Reinigen & Reparieren',icon:'wrench',items:['#service'],view:.82}]}
];
const garageGroups=garageSections.flatMap(s=>s.groups.map(g=>Object.assign(g,{section:s.id})));
const garageGroup=(id=shopTab)=>garageGroups.find(g=>g.id===id)||garageGroups[0];
// Every colour has presets and one free colour. A valid hex value wins.
const colorFields={paint:'customPaint',paint2:'customPaint2',paint3:'customPaint3',neon:'customNeon',rimColor:'customRimColor',rimLipColor:'customRimLip',tyreWallColor:'customTyreWall',tyreTextColor:'customTyreText',frontBrakeColor:'customBrakeFront',rearBrakeColor:'customBrakeRear'};
function colorOf(k,t=build){
 const zone=paintKeys.indexOf(k);if(zone>=0)return paintHex(t,zone);
 if(k==='neon')return neonHex(t)||'#35eafd';
 const own=t[colorFields[k]];if(validHex(own))return own;
 return tuning[k].colors?.[t[k]]||'#c3c9d0'
}
function colorRow(k){
 const t=tuning[k],custom=colorFields[k];
 return '<div class="tuneItem colorItem"><div class="itemHead"><strong>'+t.name+'</strong></div><div class="colorControl">'+partStep(k,-1)+designSelect(k)+partStep(k,1)+'<label class="ownColor" title="Eigene Farbe wählen"><input type="color" aria-label="Eigene Farbe · '+t.name+'" data-custom-color="'+custom+'" value="'+colorOf(k)+'"><span>Eigene</span></label></div></div>'
}
const partStep=(k,dir)=>'<button class="stepBtn" data-part-step="'+dir+'" data-step-key="'+k+'" aria-label="'+tuning[k].name+(dir<0?' · vorherige':' · nächste')+'">'+(dir<0?'‹':'›')+'</button>';
function partRow(k){
 const t=tuning[k],idx=build[k],price=partPrice(k,idx);
 const head='<div class="itemHead"><strong>'+t.name+'</strong><small>'+(price?money(price)+' CR':t.desc||'')+'</small></div>';
 if(t.labels.length>4)return '<div class="tuneItem">'+head+'<div class="selectControl">'+partStep(k,-1)+designSelect(k)+partStep(k,1)+'</div></div>';
 return '<div class="tuneItem">'+head+'<div class="picks">'+t.labels.map((label,n)=>{const cost=partPrice(k,n),title=label+' · '+(cost?money(cost)+' CR':'verfügbar');return '<button data-part="'+k+'" data-value="'+n+'" aria-pressed="'+(idx===n)+'" aria-label="'+title+'" title="'+title+'" class="'+(idx===n?'selected':'')+'">'+label+'</button>'}).join('')+'</div></div>'
}
const rangeShort=label=>label.replace(/^(Bodykit|Hecklippe|Reifenstreifen|Reifenschrift) · /,'').replace(/^Vorderachse · (.*)/,'$1 vorne').replace(/^Hinterachse · (.*)/,'$1 hinten');
function tuneRow(k){
 const r=tuneRanges[k],val=tuneValue(build,k),locked=r.part&&!build[r.part];
 return '<div class="tuneItem rangeItem'+(locked?' locked':'')+'"><label for="range-'+k+'">'+rangeShort(r.label)+'<output data-range-output="'+k+'">'+val+r.unit+'</output></label><input id="range-'+k+'" aria-label="'+r.label+'" type="range" data-tune-range="'+k+'" min="'+r.min+'" max="'+r.max+'" step="'+r.step+'" value="'+val+'" '+(locked?'disabled':'')+'>'+(locked?'<small>Erst „'+tuning[r.part].name+'“ einbauen</small>':'')+'</div>'
}
const garageBlocks={
 '#wrapColors':()=>'<div class="itemSection">Farben der Folie</div>'+colorRow('paint2')+colorRow('paint3'),
 '#tyreCustom':()=>'<div class="tuneItem"><div class="itemHead"><strong>Eigene Aufschrift</strong><small>Bis 12 Zeichen · A–Z, 0–9</small></div><input type="text" data-tyre-custom maxlength="12" aria-label="Eigene Reifenschrift" value="'+normalizeTyreText(build.tyreCustom)+'" placeholder="MEIN STYLE" autocomplete="off" spellcheck="false"></div>',
 '#plate':()=>'<div class="tuneItem"><div class="itemHead"><strong>Kennzeichen</strong><small>Bis 8 Zeichen · leer = automatisch</small></div><input type="text" data-plate-text maxlength="8" aria-label="Kennzeichen" value="'+normalizePlateText(build.plateText)+'" placeholder="SAKURA 7" autocomplete="off" spellcheck="false"></div>',
 '#window':()=>'<div class="tuneItem colorItem"><div class="itemHead"><strong>Fensterfarbe</strong></div><div class="colorControl"><label class="ownColor"><input type="color" data-custom-color="windowColor" aria-label="Fensterfarbe" value="'+build.windowColor+'"><span>Eigene</span></label></div></div><div class="tuneItem rangeItem"><label>Abdunkelung<output>'+build.windowTint+' %</output></label><input type="range" min="0" max="80" step="5" data-window-tint value="'+build.windowTint+'" aria-label="Fenstertönung"></div>',
 '#service':()=>servicePanel(),
 '#free':()=>freePaintEditor()
};
const garageHidden=k=>k==='hood'&&isPickup(shopModel)||k==='popupMode'&&!isPopupLamp(build);
function garageItem(k){
 if(garageHidden(k))return '';
 if(k[0]==='@')return '<div class="itemSection">'+k.slice(1)+'</div>';
 if(k[0]==='#')return garageBlocks[k]();
 if(tuneRanges[k])return tuneRow(k);
 return colorFields[k]?colorRow(k):partRow(k)
}
// Four values against the car as it stands in the garage.
function garageStats(){
 const now=spec(shopModel,build),old=spec(shopModel,profile.cars[shopModel]),brake=t=>1+(t.brakes||0)*.22;
 const rows=[['Leistung',now.hp,old.hp,620,now.hp+' PS'],['Vmax',now.limit*3.6,old.limit*3.6,340,round(now.limit*3.6)+' km/h'],['Beschleunigung',now.acc,old.acc,17,now.acc.toFixed(1)],['Grip',now.grip,old.grip,1.5,now.grip.toFixed(2)],['Bremsen',brake(build),brake(profile.cars[shopModel]),1.5,['Serie','Sport','Rennen'][build.brakes||0]]];
 $('stats').innerHTML=rows.map(([name,a,b,top,text])=>{const x=clamp(a/top)*100,y=clamp(b/top)*100,diff=a-b;return '<div class="statRow"><span>'+name+'</span><b>'+text+'</b><i class="statBar"><i style="width:'+min(x,y).toFixed(1)+'%"></i>'+(abs(diff)>1e-3?'<i class="'+(diff>0?'gain':'loss')+'" style="left:'+min(x,y).toFixed(1)+'%;width:'+abs(x-y).toFixed(1)+'%"></i>':'')+'</i></div>'}).join('')
}
function openGarageGroup(id){
 const g=garageGroups.find(g=>g.id===id);if(!g)return;
 closeLiveSelect();shopTab=g.id;paintStroke=null;paintCursor=null;
 if(g.id==='free')paintView();else if(g.view!=null){previewAngle=g.view;garTilt=.24}
 drawGarage();$('parts').scrollTop=0
}
function openGarageSection(id){const s=garageSections.find(s=>s.id===id);if(s)openGarageGroup(s.groups[0].id)}
function drawGarage(){
 const focus=padFocusKey();
 const i=shopModel,car=spec(i,build),group=garageGroup(),section=garageSections.find(s=>s.id===group.section);
 garageView=spawn({x:0,z:0,a:0},i,build);
 Object.assign(garageView,{showroom:true,tune:build,y:0});
 if(garageReturn==='drive'&&player.id===i)Object.assign(garageView,{dirt:player.dirt||0,bodyWet:player.bodyWet||0,damage:player.damage||0,frontDamage:player.frontDamage||0,rearDamage:player.rearDamage||0,leftDamage:player.leftDamage||0,rightDamage:player.rightDamage||0,steerDamage:player.steerDamage||0});
 $('modelName').textContent=car.name;
 $('modelInfo').textContent=car.tag+' · '+car.drive+' · '+money(car.mass)+' kg';
 $('modelTabs').innerHTML=garageCars.map(j=>'<button data-model="'+j+'" class="'+(i===j?'selected':'')+'" aria-pressed="'+(i===j)+'"><span>'+models[j].name+'</span><small>'+(profile.active===j?'Aktiv':profile.owned[j]?'Besitz':money(models[j].price)+' CR')+'</small></button>').join('');
 garageStats();
 for(const id of ['garageSections','partTabs','parts','garagePurchase'])$(id).hidden=showroomOnly;
 $('showroomInfo').hidden=!showroomOnly;document.body.classList.toggle('paintWide',!showroomOnly&&shopTab==='free'&&paintWide);
 if(showroomOnly){
   $('showroomInfo').innerHTML='<div class="showroomMeta"><span>'+car.drive+' · '+money(car.mass)+' kg</span><strong>'+(profile.owned[i]?'In deiner Garage':money(models[i].price)+' CR')+'</strong></div><p>Rechter Stick oder ziehen: 3D-Modell drehen. LB/RB · Ansicht wechseln.</p>'+btn('Vorheriges Auto','showroomPrev','carIcon')+btn('Nächstes Auto','showroomNext','carIcon')+btn('Zum Tuning','showroomTune','wrench');
   restorePadFocus($('garage'),focus);return
 }
 $('garageSections').innerHTML=garageSections.map(s=>'<button data-section="'+s.id+'" class="'+(s.look?'look ':'')+(s===section?'selected':'')+'" aria-pressed="'+(s===section)+'">'+icon(s.icon)+'<span>'+s.name+'</span></button>').join('');
 $('partTabs').innerHTML=section.groups.length>1?section.groups.map(g=>'<button data-tab="'+g.id+'" class="garageTile '+(g===group?'selected':'')+'" aria-pressed="'+(g===group)+'">'+icon(g.icon)+'<span>'+g.name+'</span></button>').join(''):'';
 $('parts').innerHTML=group.items.map(garageItem).join('');
 if(shopTab==='free')mountPaintEditor();else paintCursor=null;
 updatePurchase();restorePadFocus($('garage'),focus)
}
