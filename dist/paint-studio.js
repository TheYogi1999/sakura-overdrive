'use strict';
// Free Paint: sharp vector raster for the car texture, the drawing board with
// the real outline of the car, and the tools around it.
const paintBrushes=['Rundpinsel','Sakura','Raute','Blitz','Schachbrett','Airbrush','Sprühdose','Stern','Ring','Balken','Fläche füllen'];
const PAINT_FILL=10,paintZoneNames=['Linke Seite','Rechte Seite','Dach & Haube','Front','Heck'];
const paintSwatches=['#ffffff','#14161b','#d32f35','#f07c28','#f2c531','#35b05a','#1fa8b4','#2f62dc','#7a45d0','#f0559f'];
let paintTool='pen',paintWide=false,paintMirror=false,paintAlpha=100,paintRedo=[],paintLook={x:0,y:0,s:1};
const paintAspect=zone=>zone<3?.48:.87;
// Texture edge per surface: three by two surfaces have to fit the GPU limit.
function paintResolution(limit=4096){
 const wish=typeof graphicsSafety!=='undefined'&&graphicsSafety||mobilePerf&&profile.quality<2?512:profile.quality>=2&&!mobilePerf?1024:768;
 return max(256,min(wish,floor(limit/3)))
}
function paintShape(g,stamp){
 g.beginPath();
 if(stamp===1){for(let i=0;i<=60;i++){const a=i/60*TAU,r=.70+.24*cos(5*a);g[i?'lineTo':'moveTo'](cos(a)*r,sin(a)*r)}}
 else if(stamp===2){g.moveTo(0,-.91);g.lineTo(.91,0);g.lineTo(0,.91);g.lineTo(-.91,0)}
 else if(stamp===3){for(const [i,[x,y]] of [[.387,-.9],[.827,-.9],[.44,0],[0,0],[-.387,.9],[-.827,.9],[-.44,0],[0,0]].entries())g[i?'lineTo':'moveTo'](x,y)}
 else if(stamp===4){for(let i=-3;i<3;i++)for(let j=-3;j<3;j++)if((i+j)&1&&hypot((i+.5)/3,(j+.5)/3)<.93)g.rect(i/3,j/3,1/3,1/3)}
 else if(stamp===7){for(let i=0;i<10;i++){const a=i*PI/5-PI/2,r=i%2?.40:.98;g[i?'lineTo':'moveTo'](cos(a)*r,sin(a)*r)}}
 else if(stamp===8){g.arc(0,0,.95,0,TAU);g.arc(0,0,.62,TAU,0,true)}
 else if(stamp===9)g.rect(-.98,-.22,1.96,.44);
 else g.arc(0,0,1.05,0,TAU);
 g.closePath()
}
// One stroke on a square surface of T pixels. Strokes are drawn as smooth
// curves instead of dabs, so that edges stay sharp at any size.
function drawPaintStroke(g,q,T){
 const k=T/1023,ax=paintAspect(q.zone),ry=max(.6,q.size*T*.005),stamp=q.stamp||0,alpha=clamp((q.alpha??100)/100,.02,1),P=q.points;
 g.save();g.globalCompositeOperation=q.erase?'destination-out':'source-over';g.fillStyle=g.strokeStyle=q.color;g.globalAlpha=alpha;
 if(stamp===PAINT_FILL){g.fillRect(0,0,T,T);g.restore();return}
 if(stamp&&stamp!==5&&stamp!==6){
   for(const [u,v] of P){g.save();g.translate(u*k,v*k);g.scale(ry*2.5*ax,ry*2.5);g.rotate((q.rotation||0)*PI/180);paintShape(g,stamp);g.fill();g.restore()}
   g.restore();return
 }
 g.scale(ax,1);const X=u=>u*k/ax,Y=v=>v*k;
 if(stamp===6){
   // Spray: fixed random seed per point, the pattern never flickers.
   g.beginPath();for(let i=0;i<P.length;i++){const n=min(90,round(16+ry*.8)),dot=max(.7,T/900);for(let j=0;j<n;j++){const s=Math.sin((P[i][0]*12.9898+P[i][1]*78.233+j*37.719+i)*.731)*43758.5453,a=(s-floor(s))*TAU,s2=Math.sin((P[i][0]*39.346+P[i][1]*11.135+j*83.155+i)*.417)*24634.6345,r=sqrt(s2-floor(s2))*ry*1.7,x=X(P[i][0])+cos(a)*r,y=Y(P[i][1])+sin(a)*r;g.moveTo(x+dot,y);g.arc(x,y,dot,0,TAU)}}
   g.fill();g.restore();return
 }
 const path=()=>{g.beginPath();g.moveTo(X(P[0][0]),Y(P[0][1]));
   if(P.length===1)g.lineTo(X(P[0][0])+.01,Y(P[0][1]));
   else if(P.length===2)g.lineTo(X(P[1][0]),Y(P[1][1]));
   else{for(let i=1;i<P.length-1;i++)g.quadraticCurveTo(X(P[i][0]),Y(P[i][1]),X((P[i][0]+P[i+1][0])/2),Y((P[i][1]+P[i+1][1])/2));g.lineTo(X(P.at(-1)[0]),Y(P.at(-1)[1]))}};
 g.lineCap=g.lineJoin='round';
 if(stamp===5){const n=10;for(let i=1;i<=n;i++){g.globalAlpha=1-(1-alpha*.94)**(1/n);g.lineWidth=ry*3.4*i/n;path();g.stroke()}}
 else{g.lineWidth=ry*2.2;path();g.stroke()}
 g.restore()
}
let paintScratch=null;
function paintCanvas(T){const c=document.createElement('canvas');c.width=c.height=T;return c}
function drawPaintZone(target,strokes,zone,T){
 const g=target.getContext('2d');if(!g?.drawImage)return false;
 g.clearRect(0,0,T,T);
 for(let layer=0;layer<3;layer++){
   const list=strokes.filter(q=>q.zone===zone&&(q.layer||0)===layer);if(!list.length)continue;
   if(!paintScratch||paintScratch.width!==T)paintScratch=paintCanvas(T);
   const s=paintScratch.getContext('2d');s.clearRect(0,0,T,T);for(const q of list)drawPaintStroke(s,q,T);
   g.drawImage(paintScratch,0,0)
 }
 return true
}
// Signature per surface: only the surface that changed is drawn and uploaded.
const strokeIds=new WeakMap();let strokeSerial=0;
function paintSignature(strokes,zone){
 let s='';for(const q of strokes)if(q.zone===zone){if(!strokeIds.has(q))strokeIds.set(q,++strokeSerial);const e=q.points.at(-1);s+=strokeIds.get(q)+':'+q.points.length+','+e[0]+','+e[1]+'|'}
 return s
}
class PaintRaster{
 constructor(T){this.T=T;this.tiles=Array.from({length:PAINT_ZONE_COUNT},()=>null);this.keys=Array(PAINT_ZONE_COUNT).fill('')}
 // Returns the surfaces whose picture changed.
 update(strokes){
   const changed=[];
   for(let z=0;z<PAINT_ZONE_COUNT;z++){const key=paintSignature(strokes,z);if(key===this.keys[z])continue;
     this.tiles[z]??=paintCanvas(this.T);if(!drawPaintZone(this.tiles[z],strokes,z,this.T))return null;
     this.keys[z]=key;changed.push(z)}
   return changed
 }
}
let boardRaster=null;
// ---------- car picture behind the drawing board
let paintGuide=null;
function carPaintGuide(zone){
 const key=[shopModel,build.kit,build.wing,build.hood,build.splitter,build.bodyWidth,build.headlight,build.taillight,build.exhaust,build.kitWidth].join('/');
 if(paintGuide?.key!==key){
   const real=gpu;let a=null;
   try{gpu={upload:m=>m,remove(){}};a=buildCar(shopModel,build)}catch{}finally{gpu=real}
   paintGuide={key,a,zones:{}}
 }
 const a=paintGuide.a;if(!a?.body?.data)return null;
 const id=zone+'/'+paintHex(build,0)+paintHex(build,1)+paintHex(build,2);if(paintGuide.zones[id])return paintGuide.zones[id];
 const W=1260,H=570,base=document.createElement('canvas'),top=document.createElement('canvas');base.width=top.width=W;base.height=top.height=H;
 const g=base.getContext('2d'),o=top.getContext('2d');if(!g?.fill||!o?.fill||typeof g.createLinearGradient!=='function')return null;
 const D=a.body.data,I=a.body.indices,dims=[a.w,a.nose,a.tail,a.roof],tri=[],colors=[0,1,2].map(z=>rgb(paintHex(build,z)));
 const place=p=>zone===2?[clamp((p[2]-a.nose)/(a.tail-a.nose),-.1,1.1),.5-p[0]/(2*a.w)]:zone<2?[zone===0?(p[2]-a.nose)/(a.tail-a.nose):1-(p[2]-a.nose)/(a.tail-a.nose),1-p[1]/a.roof]:[.5+(zone===3?-p[0]:p[0])/(2*a.w),1-p[1]/a.roof];
 const axis=[[-1,0,0],[1,0,0],[0,1,0],[0,0,-1],[0,0,1]][zone];
 for(let i=0;i<I.length;i+=3){
   const p=[0,1,2].map(j=>{const k=I[i+j]*12;return [D[k],D[k+1],D[k+2]]}),k=I[i]*12,n=[0,1,2].map(j=>(D[I[i]*12+3+j]+D[I[i+1]*12+3+j]+D[I[i+2]*12+3+j])/3),face=vdot(n,axis);
   if(face<.05)continue;const mat=D[k+9],depth=(vdot(p[0],axis)+vdot(p[1],axis)+vdot(p[2],axis))/3,paint=mat===8||mat===39||mat===40;
   const c=paint?colors[mat===39?1:mat===40?2:0]:mat===9?[.10,.14,.19]:[D[k+6],D[k+7],D[k+8]];
   tri.push([depth,p.map(place),c.map(v=>v*(.55+.45*face)),paint])
 }
 tri.sort((x,y)=>x[0]-y[0]);
 for(const [,q,c,paint] of tri)for(const [ctx,use] of [[g,true],[o,!paint]]){
   ctx.beginPath();ctx.moveTo(q[0][0]*W,q[0][1]*H);ctx.lineTo(q[1][0]*W,q[1][1]*H);ctx.lineTo(q[2][0]*W,q[2][1]*H);ctx.closePath();
   if(use){const s=cssRgb(c);ctx.fillStyle=ctx.strokeStyle=s;ctx.lineWidth=.8;ctx.fill();ctx.stroke()}
   else{ctx.save();ctx.globalCompositeOperation='destination-out';ctx.fill();ctx.restore()}
 }
 if(zone<2){const R=a.wheelRadius||.36;for(const s of [-a.wb,a.wb]){const [u,v]=place([0,R,s]),rx=R/(a.tail-a.nose)*W,ry=R/a.roof*H;for(const ctx of [g,o]){ctx.fillStyle='#101216';ctx.beginPath();ctx.ellipse(u*W,v*H,rx,ry,0,0,TAU);ctx.fill();ctx.fillStyle='#8c949c';ctx.beginPath();ctx.ellipse(u*W,v*H,rx*.66,ry*.66,0,0,TAU);ctx.fill();ctx.fillStyle='#2a2e34';ctx.beginPath();ctx.ellipse(u*W,v*H,rx*.18,ry*.18,0,0,TAU);ctx.fill()}}}
 return paintGuide.zones[id]={base,top}
}
// ---------- panel
function freePaintEditor(){
 const counts=[0,1,2].map(i=>build.freePaint.filter(q=>(q.layer||0)===i).length),tool=(id,name,ico)=>'<button data-paint-tool="'+id+'" class="'+(paintTool===id?'selected':'')+'" aria-pressed="'+(paintTool===id)+'">'+icon(ico)+'<span>'+name+'</span></button>';
 const range=(name,attr,lo,hi,step,val,unit='')=>'<div class="tuneItem rangeItem"><label>'+name+'<output>'+val+unit+'</output></label><input type="range" '+attr+' min="'+lo+'" max="'+hi+'" step="'+step+'" value="'+val+'" aria-label="'+name+'"></div>';
 return '<div class="freePaint"><div class="paintZones">'+paintZoneNames.map((n,i)=>'<button data-paint-zone="'+i+'" class="'+(i===paintZone?'selected':'')+'" aria-pressed="'+(i===paintZone)+'">'+n+'</button>').join('')+'</div>'+
 '<div class="paintCanvasWrap"><canvas data-paint-board width="1260" height="570" tabindex="0" aria-label="Freie Lackierfläche"></canvas><canvas data-brush-overlay width="1260" height="570" aria-hidden="true"></canvas><div class="paintZoom"><button data-paint-zoom="-1" aria-label="Verkleinern">−</button><b data-zoom-label>'+round(paintLook.s*100)+' %</b><button data-paint-zoom="1" aria-label="Vergrössern">+</button><button data-action="paintWide">'+(paintWide?'Klein':'Gross')+'</button></div></div>'+
 '<div class="paintTools">'+tool('pen','Malen','gBrush')+tool('line','Linie','gLine')+tool('fill','Füllen','gFill')+tool('eraser','Radierer','gErase')+tool('pan','Schieben','gMove')+'</div>'+
 '<div class="paintColors"><label class="ownColor"><input data-paint-brush type="color" value="'+paintBrushColor+'" aria-label="Pinselfarbe"><span>Eigene</span></label>'+paintSwatches.map(c=>'<button data-paint-color="'+c+'" style="--swatch:'+c+'" class="swatch'+(c===paintBrushColor?' selected':'')+'" aria-label="Farbe '+c+'"></button>').join('')+'</div>'+
 '<div class="tuneItem"><div class="itemHead"><strong>Pinselform</strong></div><select data-paint-stamp aria-label="Pinselform">'+paintBrushes.slice(0,-1).map((v,i)=>'<option value="'+i+'" '+(paintStamp===i?'selected':'')+'>'+v+'</option>').join('')+'</select></div>'+
 range('Grösse','data-paint-size',.5,30,.5,paintBrushSize)+range('Deckkraft','data-paint-alpha',5,100,5,paintAlpha,' %')+(paintStamp&&paintStamp!==5&&paintStamp!==6?range('Drehung','data-paint-rotation',-180,180,5,paintRotation,'°'):'')+
 '<div class="tuneItem"><div class="itemHead"><strong>Ebene</strong><small data-paint-count>'+build.freePaint.length+' / '+FREE_PAINT_LIMIT+' Striche</small></div><div class="picks">'+[0,1,2].map(i=>'<button data-paint-layer="'+i+'" class="'+(i===paintLayer?'selected':'')+'" aria-pressed="'+(i===paintLayer)+'">'+(i+1)+' · '+counts[i]+'</button>').join('')+'</div></div>'+
 '<div class="paintTools"><button data-action="paintMirror" class="'+(paintMirror?'selected':'')+'" aria-pressed="'+paintMirror+'">'+icon('gMirror')+'<span>Spiegeln</span></button><button data-action="paintUndo">'+icon('gUndo')+'<span>Zurück</span></button><button data-action="paintRedo">'+icon('gRedo')+'<span>Wieder</span></button><button data-action="paintClear">'+icon('cross')+'<span>Leeren</span></button></div></div>'
}
function paintView(){previewAngle=[PI/2,-PI/2,PI/2,PI,0][paintZone];garTilt=paintZone===2?.93:.25}
function clampPaintLook(){const q=paintLook;q.s=clamp(q.s,1,6);q.x=clamp(q.x,0,1-1/q.s);q.y=clamp(q.y,0,1-1/q.s)}
function redrawPaintBoard(){
 if(shopTab!=='free')return;
 const c=$('parts').querySelector('canvas[data-paint-board]'),g=c?.getContext?.('2d');if(!g?.drawImage)return;
 const w=c.width,h=c.height,{x,y,s}=paintLook,guide=carPaintGuide(paintZone);
 if(!boardRaster)boardRaster=new PaintRaster(1024);
 const ok=boardRaster.update(build.freePaint),ink=ok&&boardRaster.tiles[paintZone],view=im=>g.drawImage(im,x*im.width,y*im.height,im.width/s,im.height/s,0,0,w,h);
 g.clearRect(0,0,w,h);if(guide)view(guide.base);if(ink)view(ink);if(guide)view(guide.top);
 const n=$('parts').querySelector('[data-paint-count]');if(n)n.textContent=build.freePaint.length+' / '+FREE_PAINT_LIMIT+' Striche'
}
const paintRadius=()=>paintBrushSize*.005*(paintStamp&&paintStamp!==5&&paintStamp!==6&&paintTool!=='eraser'?2.5:paintStamp===5?1.5:paintStamp===6?1.7:1.1);
function updateBrushPreview(){
 const overlay=$('parts').querySelector('[data-brush-overlay]'),g=overlay?.getContext?.('2d');
 if(paintCursor)Object.assign(paintCursor,{radius:paintRadius(),stamp:paintTool==='eraser'?0:paintStamp>4?0:paintStamp,rotation:paintRotation,color:paintTool==='eraser'?'#eaf6ff':paintBrushColor});
 if(!g?.ellipse)return;const w=overlay.width,h=overlay.height;g.clearRect(0,0,w,h);if(!paintCursor||paintTool==='pan'||paintTool==='fill')return;
 const {x,y,s}=paintLook,r=paintRadius(),px=(paintCursor.u-x)*s*w,py=(paintCursor.v-y)*s*h;
 g.save();g.translate(px,py);g.scale(r*paintAspect(paintZone)*s*w,r*s*h);if(paintStamp&&paintTool!=='eraser'&&paintStamp!==5&&paintStamp!==6){g.rotate(paintRotation*PI/180);paintShape(g,paintStamp)}else{g.beginPath();g.arc(0,0,1,0,TAU)}g.restore();
 g.globalAlpha=.35;g.fillStyle=paintTool==='eraser'?'#eaf6ff':paintBrushColor;g.fill();g.globalAlpha=1;g.lineWidth=3;g.strokeStyle='#0a0d12';g.stroke();g.lineWidth=1.4;g.strokeStyle='#fff';g.stroke();
 if(paintStroke?.line){const a=paintStroke.q.points[0];g.beginPath();g.moveTo((a[0]/1023-x)*s*w,(a[1]/1023-y)*s*h);g.lineTo(px,py);g.stroke()}
}
function paintChanged(){
 build.freePaint=[...build.freePaint];garageView.tune=build;
 if(!paintBoardPending){paintBoardPending=true;requestAnimationFrame(()=>{paintBoardPending=false;if(stage==='garage'&&shopTab==='free'){redrawPaintBoard();updatePurchase()}})}
 updatePurchase()
}
// The same stroke on the other side, or across the centre line of the roof.
function mirrorStroke(q){return {...q,zone:q.zone===0?1:q.zone===1?0:q.zone,rotation:-(q.rotation||0),points:q.points.map(([u,v])=>q.zone===2?[u,1023-v]:[1023-u,v])}}
function addPaintStroke(q){build.freePaint.push(q);if(paintMirror)build.freePaint.push(q.twin=mirrorStroke(q));Object.defineProperty(q,'twin',{enumerable:false,value:q.twin,writable:true});paintRedo=[]}
function mountPaintEditor(){
 const c=$('parts').querySelector('canvas[data-paint-board]');if(!c)return;
 const raw=e=>{const r=c.getBoundingClientRect();return [(e.clientX-(r.left||0))/max(1,r.width),(e.clientY-(r.top||0))/max(1,r.height)]};
 const point=e=>{const [a,b]=raw(e),f=n=>clamp(round(n*4092)/4,0,1023);return [f(paintLook.x+a/paintLook.s),f(paintLook.y+b/paintLook.s)]};
 const cursor=e=>{const q=point(e);paintCursor={zone:paintZone,u:q[0]/1023,v:q[1]/1023};updateBrushPreview()};
 c.addEventListener('pointerleave',()=>{if(!paintStroke){paintCursor=null;updateBrushPreview()}});
 c.addEventListener('wheel',e=>{e.preventDefault();const [a,b]=raw(e);zoomPaint(e.deltaY<0?1.25:.8,a,b)},{passive:false});
 c.addEventListener('pointerdown',e=>{
   cursor(e);if(e.button!=null&&e.button!==0&&e.button!==1||paintStroke)return;
   e.preventDefault();c.setPointerCapture?.(e.pointerId);
   if(paintTool==='pan'||e.button===1){paintStroke={id:e.pointerId,pan:raw(e),x:paintLook.x,y:paintLook.y};return}
   if(build.freePaint.length>=FREE_PAINT_LIMIT-1){tip('Maximale Strichzahl. Entferne zuerst einen Strich.');return}
   const erase=paintTool==='eraser',fill=paintTool==='fill';
   const q={zone:paintZone,layer:paintLayer,stamp:fill?PAINT_FILL:erase?0:paintStamp,rotation:paintRotation,color:paintBrushColor,size:paintBrushSize,alpha:paintAlpha,erase,points:[point(e)]};
   addPaintStroke(q);paintStroke={id:e.pointerId,q,line:paintTool==='line',fill};paintChanged()
 });
 c.addEventListener('pointermove',e=>{
   const S=paintStroke;if(S?.pan&&S.id===e.pointerId){const p=raw(e);paintLook.x=S.x-(p[0]-S.pan[0])/paintLook.s;paintLook.y=S.y-(p[1]-S.pan[1])/paintLook.s;clampPaintLook();redrawPaintBoard();return}
   cursor(e);if(!S||S.fill||e.pointerId!==S.id)return;e.preventDefault();
   const q=S.q,p=point(e),sync=()=>{if(q.twin)q.twin.points=mirrorStroke(q).points;paintChanged()};
   if(S.line){q.points=[q.points[0],p];sync();return}
   const last=q.points.at(-1),shape=q.stamp&&q.stamp!==5&&q.stamp!==6;
   if(hypot(p[0]-last[0],p[1]-last[1])<(shape?max(20,q.size*12):q.stamp===6?max(4,q.size*2):max(1.5,3/paintLook.s)))return;
   if(q.points.length>=FREE_PAINT_POINTS)q.points=q.points.filter((_,i)=>i%2===0||i===q.points.length-1);
   q.points.push(p);sync()
 });
 for(const event of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(event,e=>{if(paintStroke?.id===e.pointerId){const pan=paintStroke.pan;paintStroke=null;updateBrushPreview();if(!pan)paintChanged()}});
 redrawPaintBoard();updateBrushPreview()
}
function zoomPaint(f,a=.5,b=.5){const q=paintLook,u=q.x+a/q.s,v=q.y+b/q.s;q.s=clamp(q.s*f,1,6);q.x=u-a/q.s;q.y=v-b/q.s;clampPaintLook();redrawPaintBoard();updateBrushPreview();const l=$('parts').querySelector('[data-zoom-label]');if(l)l.textContent=round(q.s*100)+' %'}
function selectPaintTool(id){paintTool=id;paintStroke=null;drawGarage()}
function selectPaintZone(n){paintZone=clamp(round(n)||0,0,PAINT_ZONE_COUNT-1);paintStroke=null;paintCursor=null;paintLook={x:0,y:0,s:1};paintView();drawGarage()}
function undoPaint(){
 const list=build.freePaint;let i=list.length-1;while(i>=0&&(list[i].zone!==paintZone||(list[i].layer||0)!==paintLayer))i--;if(i<0)return;
 const gone=list.splice(i,1),pair=list.findIndex(q=>q.twin===gone[0]||gone[0].twin===q);if(pair>=0)gone.push(...list.splice(pair,1));
 paintRedo.push(gone);paintChanged()
}
function redoPaint(){const back=paintRedo.pop();if(back){build.freePaint.push(...back);paintChanged()}}
function clearPaintZone(){const gone=build.freePaint.filter(q=>q.zone===paintZone&&(q.layer||0)===paintLayer);if(!gone.length)return;paintRedo.push(gone);build.freePaint=build.freePaint.filter(q=>!gone.includes(q));paintChanged()}
