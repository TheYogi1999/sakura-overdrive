'use strict';
// Canvas renderer for WebViews without an active WebGL context. Reuse the
// same cars, route geometry, terrain heights, physics and camera matrices.
function cssRgb(col,mul=1){return 'rgb('+col.map(x=>round(clamp(x*mul)*255)).join(',')+')'}
// Approximate the same three-colour wrap on the painter's triangle meshes.
function fallbackPaintBase(t,mat,x,y,z,colors=null){
 const [main,first,second]=colors||[rgb(paintHex(t)),rgb(paintHex(t,1)),rgb(paintHex(t,2))];
 if(mat===40)return second;
 if(!t.livery)return mat===39?first:main;
 const ax=abs(x);
 if(t.livery===1){
   const line=ax>.9&&y<.68?y-.21:ax;
   return line>.037&&line<.198?first:line>.216&&line<.25?second:main
 }
 if(t.livery===2){
   const line=ax>.82&&y<.914?y-.21*z:abs(x-.4*z)*.55;
   const ring=ax>.82?hypot(z+.105,y-.61):1;
   return ring<.137?second:ring<.225?first:line<.32?first:line>.33&&line<.565?second:main
 }
 if(t.livery===12){const band=ax>.80?y-.46-.145*z:abs(x+.16*z);return ax>.80?(abs(band-.16)<.03?second:band<.15||abs(band-.225)<.03?first:main):(abs(band-.347)<.03?second:band<.32?first:main)}
 const qx=ax>.81?z:x,qy=ax>.81?y:(abs(z)-1.6)*sign(z)+.53;
 const sweep=qy-.52-.23*qx-.096*sin(qx*3.7);
 if(hypot(qx+.016,qy-.535)<.23||hypot(qx-.404,qy-.754)<.10||sweep>-.115&&sweep<-.077)return second;
 return sweep<-.09?first:main
}
function fallbackPaint(t,mat,x,y,z,colors){
 let c=fallbackPaintBase(t,mat,x,y,z,colors);
 if(finishZone(t,mat===39?1:mat===40?2:0)===5)c=c.map((v,i)=>mix(v,[.21+.23*sin(x*4),.66,.75][i],.5));
 for(const q of t.stickers||[]){
   if(!q.kind)continue;const side=q.zone<2;
   if(side&&(abs(x)<.65||(q.zone===0?x>0:x<0)))continue;
   if(!side&&(y<.48||(q.zone===2?z>-.35:z<.18)))continue;
   const px=side?z/2.23:x/1.02,py=side?(y-.65)/.54:(abs(z)-1.14)/1.1;
   const sx=(px-q.x/100)*(side?2.23:1.02)/(q.scale/110),sy=(py-q.y/100)*(side?.54:1.10)/(q.scale/110),a=q.rotation*PI/180,u=cos(a)*sx+sin(a)*sy,v=-sin(a)*sx+cos(a)*sy;
   const r=hypot(u,v),hit=q.kind===1?r<.67+.22*cos(atan2(v,u)*5):q.kind===2?abs(u)+abs(v)<.82:q.kind===3?abs(u+.42*v+(v>0?.22:-.22))<.20&&abs(v)<.82:r<.73&&wrap(floor((u+1)*3)+floor((v+1)*3),2)===1;
   if(hit)c=rgb(q.color)
 }return c
}
const fallbackStructures=new WeakMap();
function fallbackStructure(a){
 let m=fallbackStructures.get(a);if(m)return m;
 m=new Mesh();
 if(a.t==='parkingHouse'){
   const p=a.info,point=(s,f,y)=>{const q=rampPoint(p,f,s);return [q.x,y,q.z]};
   m.frame=matrix(p.x,0,p.z,p.a);
   parkingSolids(p,(s,f,w,l,b,t,vision)=>m.box(s,b,-f,w*2,t-b,l*2,vision?'9ca5ae':'77838f',32));
   m.frame=null;
   for(let f=p.start;f<p.entry;f+=2){
     const F=min(p.entry,f+2),q=(s,f)=>{const v=rampPoint(p,f,s);return point(s,f,parkingRampHeight(p,v.x,v.z,f)+.15)};
     m.quad(q(-p.rampW,f),q(p.rampW,f),q(p.rampW,F),q(-p.rampW,F),'8996a0');
   }
   for(let f=p.end-7;f<p.end;f+=1){
     const F=f+1,q=(s,f)=>point(s,f,p.top+.15+parkingLip(p,f,s));m.quad(q(-4.64,f),q(4.64,f),q(4.64,F),q(-4.64,F),'c8a35d');
   }
 }else if(a.t.startsWith('airport'))buildProp(m,a,new Mesh(),[]);else buildHideWall(m,a.info);
 fallbackStructures.set(a,m);return m
}
class CanvasRenderer {
 constructor(canvas){
   this.canvas=canvas;this.ctx=canvas.getContext('2d');this.fallback=true;this.gl={};
   vehicles.clear();this.hash=rng(173);this.plants=[]
 }
 upload(mesh){return {data:mesh.data,indices:mesh.indices}}
 remove(){}
 render(dt,input,shop){
   let g=this.ctx,w=this.canvas.width,h=this.canvas.height;
   g.setTransform(1,0,0,1,0,0);this.gl.drawingBufferWidth=w;this.gl.drawingBufferHeight=h;
   let v=shop?garageView:player;
   if(!shop){v.tune=profile.cars[v.id];if(stage!=='photo')advanceFoliage(dt,v)}
   const cam=this.cam=cameraFor(v,dt,input);
   const proj=perspective(cam.fov,w/h);proj[8]=-(cam.shift||0);proj[9]=-(cam.shiftY||0);
   const vp=this.vp=mul(proj,look(cam.eye,cam.target));
   const sky=daylight(),q=weights(),sun=(.15+.85*sky.day)*sceneAmbientScale(sky.day,shop);
   const season=colors=>colors.reduce((c,val,i)=>c.map((x,k)=>x+q[i]*rgb(val)[k]),[0,0,0]);
   const bk=cssRgb(colorMix('030611','71a7d5',sky.day)),mist=cssRgb(colorMix(colorMix('080b16','fae0cf',sky.day),'fb7387',sky.dusk*.82));
   const land=cssRgb(season(['84aa6d','649352','c98b50','dfecff']),sun),leaf=season(['ffadcc','78bb62','e56931','f5faff']);
   const pt=(x,y,z)=>{let a=project(vp,[x,y,z]);return a?[a[0]*w,a[1]*h,a[2]]:null};
   const roadP=(x,z)=>pt(x,height(x,z)+.12,z);
   let horizon=clamp(.5+(cam.target[1]-cam.eye[1])/(hypot(cam.eye[0]-cam.target[0],cam.eye[2]-cam.target[2])*Math.tan(cam.fov*.5)*2),0,1)*h;
   const grad=g.createLinearGradient(0,0,0,max(horizon,2));grad.addColorStop(0,bk);grad.addColorStop(1,mist);
   g.fillStyle=grad;g.fillRect(0,0,w,h);g.fillStyle=shop?'#273048':land;g.fillRect(0,horizon,w,h-horizon);
   function poly(points,color,out=false){
     if(points.some(p=>!p))return;
     g.fillStyle=color;g.beginPath();g.moveTo(points[0][0],points[0][1]);
     for(let i=1;i<points.length;i++)g.lineTo(points[i][0],points[i][1]);
     g.closePath();g.fill();
     if(out){g.strokeStyle=color;g.lineWidth=.68;g.stroke()}
   }
   const dot=(x,y,r,col)=>{g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,TAU);g.fill()};
   if(!shop){
     for(let i=0;i<9;i++){
       const x=w*i/7;poly([[x-w*.31,horizon],[x,horizon-h*(.059+.1*abs(sin(53*i)))],[x+w*.28,horizon]],cssRgb(colorMix('1b2442','8290ac',sky.day)))
     }
     let passTiles=[],things=[],strips=[];
     for(let t of worldTiles.values())if(hypot(t.x-v.x,t.z-v.z)<255)passTiles.push(t);
     for(let t of passTiles){
       for(let seg of t.segments){
         const {p,q,r}=seg,mid=roadP(p.x,p.z);
         if(!mid||mid[2]>215||r.airport)continue;
         strips.push({p,q,r,mid,junction:seg.junction});
       }
       for(let a of t.props){
         if(a.broken)continue;
         if(a.t==='parkingHouse'||a.t==='hideWall'||a.t.startsWith('airport')){
           if(dist2(a,v)>180)continue;
           const mesh=fallbackStructure(a),data=mesh.data,ps=[];
           for(let i=0;i<data.length;i+=12)ps.push(pt(data[i],data[i+1],data[i+2]));
           for(let i=0;i<mesh.indices.length;i+=3){
             const j=mesh.indices[i],p=ps[j],q=ps[mesh.indices[i+1]],r=ps[mesh.indices[i+2]];
             if(!p||!q||!r)continue;
             const b=[(p[0]+q[0]+r[0])/3,(p[1]+q[1]+r[1])/3,(p[2]+q[2]+r[2])/3];
             if(b[2]>195)continue;
             things.push({a:{t:'structureFace',s:4,points:[p,q,r],c:cssRgb([data[j*12+6],data[j*12+7],data[j*12+8]],sun*(.72+.28*abs(data[j*12+4])))},b})
           }
           continue
         }
         if(a.t==='poiGround'){
           if(a.info.type==='airport')continue;
           const mk=(sx,f)=>{const xx=a.x+cos(a.a)*sx+sin(a.a)*f,zz=a.z+sin(a.a)*sx-cos(a.a)*f;return roadP(xx,zz)};
           poly([mk(-14,-12),mk(14,-12),mk(14,12),mk(-14,12)],cssRgb(rgb('858087'),sun),true);
           poly([mk(-3.7,12),mk(3.7,12),mk(3.7,25),mk(-3.7,25)],cssRgb(rgb('858087'),sun),true);
           continue
         }
         const b=pt(a.x,a.y,a.z);if(b&&b[2]<205)things.push({a,b})
       }
       for(let i=0;i<t.trees.length;i++){
         let data=t.trees[i].data;
         for(let j=0;j<data.length;j+=4){
           let b=pt(data[j],data[j+1],data[j+2]);if(b&&b[2]<179)things.push({a:{s:data[j+3],t:i>=3?'pine':'tree',variant:i-3,seed:data[j]*.13+data[j+2]*.17},b})
         }
       }
     }
     for(const t of passTiles)airportTileRects(t,(a,b,c,d,r)=>{
       // Split long rectangles so a point behind the camera does not hide
       // an entire runway tile in the compatibility renderer.
       for(let x=a;x<b;x+=8)for(let z=c;z<d;z+=8){
         const X=min(b,x+8),Z=min(d,z+8),p=(x,z)=>pt(x,airport.level+r.y,z);
         poly([p(x,z),p(x,Z),p(X,Z),p(X,z)],cssRgb(rgb(r.c),r.k===7?1:sun),true)
       }
     });
     strips.sort((a,b)=>b.mid[2]-a.mid[2]);
     for(let {p,q,r,mid,junction} of strips){
       const side=(p,n)=>roadP(p.x+cos(p.a)*n*r.width,p.z+sin(p.a)*n*r.width);
       const ribbon=(a,b,c)=>poly([side(p,a),side(p,b),side(q,b),side(q,a)],c,true);
       ribbon(-1,1,r.ground?cssRgb(rgb('b5875e'),sun):cssRgb(rgb(weatherState.wet>.35?'343944':'535869'),sun));
       if(!r.ground&&!junction){
         ribbon(-.96,-.937,'#fff6df');ribbon(.937,.96,'#fff6df');
         if(floor(p.s/5)%2===0)ribbon(-.012,.012,'#ffd05e');if(r.highway&&floor(p.s/7)%2===0){ribbon(-.454,-.439,'#f6f6ef');ribbon(.439,.454,'#f6f6ef')}
       }
     }
     for(const q of roundabouts){
       if(dist2(q,v)>220)continue;
       const p=(a,r,h=.18)=>{const x=q.x+cos(a)*r,z=q.z+sin(a)*r;return pt(x,height(x,z)+h,z)};
       for(let i=0;i<64;i++){
         const a=TAU*i/64,b=TAU*(i+1)/64,c=pt(q.x,height(q.x,q.z)+.26,q.z);
         poly([p(a,q.inner),p(b,q.inner),p(b,q.outer),p(a,q.outer)],cssRgb(rgb('414651'),sun));
         poly([c,p(b,q.inner,.26),p(a,q.inner,.26)],land);
         poly([p(a,q.inner,.26),p(b,q.inner,.26),p(b,q.inner+.17,.19),p(a,q.inner+.17,.19)],'#bbbcb2')
       }
     }
     if(hypot(plaza.x-v.x,plaza.z-v.z)<200){
       const center=roadP(plaza.x,plaza.z);
       if(center)for(let i=0;i<40;i++){
         const corner=j=>roadP(plaza.x+plaza.r*sin(TAU*j/40),plaza.z+plaza.r*cos(TAU*j/40));
         poly([center,corner(i),corner(i+1)],'#343848',true)
       }
     }
     // Sparse world-space grass for the 2D compatibility renderer.
     const grid=3.1;
     for(let ix=floor((v.x-48)/grid);ix<=(v.x+48)/grid;ix++)for(let iz=floor((v.z-48)/grid);iz<=(v.z+48)/grid;iz++){
       const random=(k)=>{let n=sin(ix*127.1+iz*311.7+k*19.7)*43758.5453;return n-floor(n)};
       const x=(ix+random(1))*grid,z=(iz+random(2))*grid;
       if(surface(x,z)!==2||!openLand(x,z,.3))continue;
       const y=height(x,z),center=pt(x,y,z);if(!center||center[2]>56||center[0]<-25||center[0]>w+25)continue;
       const col=cssRgb(season(['82a54b','5f803d','b09a52','c7d9db']),sun*.92);
       for(let j=0;j<3;j++){const a=random(3+j)*TAU,d=.08,hh=.25+random(9+j)*.38;poly([pt(x-d*cos(a),y,z-d*sin(a)),pt(x+d*cos(a),y,z+d*sin(a)),pt(x+.19*sin(a),y+hh,z-.19*cos(a))],col)}
     }
     for(const mark of [...skids,...(trackStates.get(v)||[]).map(w=>w?.head).filter(Boolean)]){
       if(hypot(mark.x-v.x,mark.z-v.z)>160)continue;
       poly([pt(...mark.a[0]),pt(...mark.a[1]),pt(...mark.b[1]),pt(...mark.b[0])],'#'+mark.color)
     }
     for(const ramp of ramps){
       const {x,z,a,l,w:rw,h:rh}=ramp;
       if(hypot(x-v.x,z-v.z)>210)continue;
       const point=(f,k,top)=>{const xx=x+sin(a)*f+cos(a)*k,zz=z-cos(a)*f+sin(a)*k;return pt(xx,visualGround(xx,zz)+(top?rampRise(ramp,f)*(ramp.kind==='dirt'?rampSide(ramp,k):1)+.105:.01),zz)};
       for(let f=ramp.l+ramp.landing;f>-ramp.runup;f-=4){const q=max(-ramp.runup,f-4),mid=rampPoint(ramp,(f+q)*.5),n=nearest(mid.x,mid.z);if(inPlaza(mid.x,mid.z)||n.r&&n.d<n.r.width)continue;
         const v=(k,s)=>{const p=rampPoint(ramp,k,s*stuntWidth(ramp,k));return pt(p.x,visualGround(p.x,p.z)+.11,p.z)};
         poly([v(q,-1),v(q,1),v(f,1),v(f,-1)],ramp.kind==='dirt'?'#9b8467':'#676e77');
       }
       for(let f=l;f>0;f-=1){
         poly([point(f-1,-rw,true),point(f-1,rw,true),point(f,rw,true),point(f,-rw,true)],'#646775',true);
         for(let side of [-1,1])poly([point(f-1,side*(rw+(ramp.kind==='dirt'?2.6:0)),false),point(f,side*(rw+(ramp.kind==='dirt'?2.6:0)),false),point(f,side*rw,true),point(f-1,side*rw,true)],'#8a5739',true)
       }
     }
     if(race?.index===0){
       const guide=navigationGuide(v);
       for(const a of guide?.arrows||[])for(const face of a.faces)poly(face.map(p=>pt(...p)),'#'+a.color,true);
     }
     for(let c of opponents)if(!c.finished){
       let b=pt(c.x,c.y,c.z);if(b&&b[2]<160)things.push({a:{s:1,t:'rival',c},b})
     }
     if(helicopter){const b=pt(helicopter.x,helicopter.y,helicopter.z);if(b&&b[2]<430)things.push({a:{t:'heli',s:1,heli:helicopter},b})}
     const next=race?.targets?.[race.cp];
     if(next)for(let s of [-1,1]){
       const b=roadP(next.x+s*cos(next.a)*8,next.z+s*sin(next.a)*8);
       if(b)things.push({a:{t:'marker',s:1},b})
     }
     for(const q of roadsidePieces){const b=pt(...q.p);if(b&&b[2]<72)things.push({a:{t:'roadPiece',s:q.scale,q},b})}
     things.sort((a,b)=>b.b[2]-a.b[2]);
     for(let {a,b:[x,y,d]} of things){
       if(d<1.1)continue;
       let l=h*a.s/(2*d*Math.tan(cam.fov/2));if(x+11*l<0||x-11*l>w)continue;
       g.globalAlpha=clamp(1.24-d*.0055,.14,1);
       if(a.foot){
         const ground=pt(a.x,min(height(a.x,a.z),terrainMeshHeight(a.x,a.z)),a.z);
         if(ground&&ground[1]>y+.5){g.fillStyle='#76797c';const ww=a.foot[0]*l*2;g.fillRect(x-ww*.5,y,ww,ground[1]-y+.2)}
       }
       if(a.t==='heli'){
         // Faceted AIR ONE silhouette for the Canvas fallback.
         const hp=(pts,col)=>poly(pts.map(([u,v])=>[x+u*l,y+v*l]),col);
         hp([[.65,-.10],[4.65,-.51],[5.2,-.28],[5.1,.05],[.65,.43]],'#19437b');
         hp([[4.28,-.16],[4.45,-1.64],[4.95,-1.53],[5.23,-.40]],'#19437b');
         dot(x+4.76*l,y-.88*l,.60*l,'#19437b');dot(x+4.76*l,y-.88*l,.40*l,'#24323c');
         for(let j=0;j<7;j++){let t=(a.heli?.rotor||0)*2.6+j*TAU/7;hp([[4.76,-.88],[4.76+.36*cos(t),-.88+.36*sin(t)],[4.76+.36*cos(t+.36),-.88+.36*sin(t+.36)]],'#84929e')}
         hp([[-3.10,.25],[-2.2,-.25],[-1.36,-1.02],[.5,-.94],[1.50,-.37],[1.80,.28],[.83,.65],[-1.85,.62]],'#c5cbd1');
         hp([[-2.55,.14],[-1.38,-.88],[-.64,-.88],[-.55,-.07],[-1.48,.24]],'#222e37');
         hp([[-2.36,.11],[-1.37,-.78],[-.79,-.78],[-.67,-.13],[-1.48,.13]],'#36515c');
         hp([[-2.75,.30],[-1.65,.49],[.68,.40],[1.78,.22],[.83,.65],[-1.85,.62]],'#87939e');
         hp([[.52,-.94],[1.50,-.37],[1.80,.28],[.83,.65],[.26,.51]],'#19437b');
         hp([[.42,-.68],[.66,-.59],[.89,.55],[.67,.60]],'#e0e4e7');
         hp([[3.63,-.43],[3.79,-.45],[3.79,.13],[3.63,.14]],'#efd34c');
         hp([[.06,.10],[1.67,.19],[2.03,.36],[.25,.46]],'#19437b');
         dot(x+.84*l,y-.47*l,.53*l,'#aeb9c3');dot(x+.84*l,y-.47*l,.41*l,'#26313e');
         for(let j=0;j<8;j++){let t=j*TAU/8;hp([[.84,-.47],[.84+.37*cos(t),-.47+.37*sin(t)],[.84+.37*cos(t+.28),-.47+.37*sin(t+.28)]],'#71808c')}
         dot(x+.84*l,y-.47*l,.105*l,'#aeb9c3');
         hp([[-.72,-.94],[-.40,-1.33],[.46,-1.33],[.76,-.94]],'#87939e');
         hp([[-.09,-1.65],[.09,-1.65],[.09,-1.29],[-.09,-1.29]],'#77838d');
         hp([[-5.55,-1.69],[5.55,-1.69],[5.55,-1.60],[-5.55,-1.60]],'#53606b');
         hp([[-1.80,.58],[-1.67,.58],[-1.39,.96],[-1.54,.96]],'#788793');
         hp([[.66,.58],[.78,.58],[.89,.96],[.74,.96]],'#788793');
         hp([[-2.13,.73],[-1.76,.91],[1.41,.91],[1.69,.74],[1.69,.86],[1.43,1.02],[-1.84,1.02],[-2.13,.85]],'#788793');
         if(l>5){g.fillStyle='#102c55';g.font='bold '+(.30*l)+'px sans-serif';g.textAlign='center';g.fillText('POLICE',x-.83*l,y+.35*l);g.textAlign='start'}
         dot(x-.2*l,y+.64*l,max(1,.10*l),'#eaf5ff');dot(x+1.81*l,y+.36*l,max(1,.09*l),'#56e999');dot(x-1.65*l,y+.35*l,max(1,.09*l),'#ff4b5e');
       }else if(a.t==='structureFace'){poly(a.points,a.c);continue
       }else if(a.t==='roadPiece'){
         g.save();g.translate(x,y);g.rotate(a.q.pitch+a.q.roll);g.fillStyle=({cone:'#ed6b36',barrel:'#dc7037',beam:'#e97e42',plank:'#96714b',bin:'#426269',lid:'#283f44',sign:'#3b6496',pole:'#8d979e',foot:'#44454a'})[a.q.kind];g.fillRect(-.31*l,-.08*l,.62*l,.16*l);g.restore()
       }else if(a.t==='tree'||a.t==='pine'){
         g.fillStyle='#422c34';g.fillRect(x-l*.18,y-l*4,l*.36,l*4);
         if(a.t==='pine'){
           const v=pineVariants[a.variant],off=v.leanX*l*.65,H=v.height*l;
           for(let k=0;k<v.tiers;k++){
             const t=k/(v.tiers-1),yy=y-H*(.12+.79*t),c=x+off*t*t;
             const rad=l*v.width*Math.pow(1-t,.79)*(.86+.20*sin(a.seed+k*2.3))+.16*l;
             const col=cssRgb(rgb(v.shade),sun*(.79+.20*sin(a.seed+k*3.7)+.17*t));
             poly([[c-rad*.92,yy+rad*.19],[c-rad*.57,yy-rad*.10],[c-rad*.32,yy-rad*.44],[c+off*.16,yy-H*.13],[c+rad*.38,yy-rad*.33],[c+rad*.94,yy+rad*.16],[c+rad*.51,yy+rad*.02],[c,yy-rad*.06]],col);
             if(q[3]>.45)poly([[c-rad*.30,yy-rad*.34],[c,yy-H*.125],[c+rad*.34,yy-rad*.26],[c,yy-rad*.37]],cssRgb(rgb('c8dedf'),sun))
           }
         }
         else for(let i=0;i<15;i++)dot(x+cos(i*3.7)*2.15*l,y-l*(5+sin(i*17)*1.13),l*(.98+.55*cos(i*2)**2),cssRgb(leaf,sun*(.9+.19*sin(i))))
       }else if(a.t==='cone'){
         g.fillStyle='#35353a';g.fillRect(x-l*.29,y-l*.08,l*.58,l*.08);
         poly([[x-l*.24,y-l*.08],[x+l*.24,y-l*.08],[x+l*.035,y-l*.67],[x-l*.035,y-l*.67]],'#e96a32');
         g.fillStyle='#f4ede3';g.fillRect(x-l*.15,y-l*.39,.30*l,.10*l)
       }else if(a.t==='roadSign'){g.fillStyle='#9ba5ab';g.fillRect(x-.035*l,y-2.17*l,.07*l,2.17*l);g.fillStyle='#325c96';g.fillRect(x-.35*l,y-2.15*l,.70*l,.58*l);g.fillStyle='#eee9df';g.fillRect(x-.17*l,y-1.9*l,.34*l,.07*l)
       }else if(a.t==='workBarrier'){g.fillStyle='#55565a';g.fillRect(x-.7*l,y-.75*l,.10*l,.75*l);g.fillRect(x+.6*l,y-.75*l,.10*l,.75*l);g.fillStyle='#e0ddd2';g.fillRect(x-.86*l,y-.84*l,1.72*l,.24*l);g.fillStyle='#e76830';for(let i=0;i<5;i++)g.fillRect(x+(-.8+i*.33)*l,y-.84*l,.15*l,.24*l)
       }else if(a.t==='woodCrate'||a.t==='roadBarrel'||a.t==='streetBin'){const c=a.t==='woodCrate'?'#9b7147':a.t==='roadBarrel'?'#dd7034':'#426269';g.fillStyle=c;g.fillRect(x-.35*l,y-.82*l,.7*l,.82*l);g.fillStyle=a.t==='roadBarrel'?'#ebdfc9':'#4f4946';g.fillRect(x-.35*l,y-.45*l,.7*l,.065*l)
       }else if(a.t==='gate'){
         g.fillStyle='#b3382a';
         for(let s of [-1,1])g.fillRect(x+8.8*s*l,y-9*l,l*.41,9*l);
         g.fillRect(x-10*l,y-7.2*l,l*20,l*.37);g.fillRect(x-11*l,y-9.4*l,l*22,l*.81);
         g.fillStyle='#292334';g.fillRect(x-11.6*l,y-9.88*l,l*23.2,l*.43)
       }else if(a.t==='tower'||a.t==='house'||a.t==='warehouse'){
         let hh=l*a.info.h,ww=l*a.info.w;
         g.fillStyle='#333047';g.fillRect(x-ww/2,y-hh,ww,hh);g.fillStyle=sky.night>.21?'#ffba6c':'#8592ac';
         for(let j=0;j<floor(a.info.h/3);j++)g.fillRect(x-ww*.43,y-hh+(.55+j*3)*l,ww*.86,1.28*l);
         g.fillStyle=a.info.tone%2?'#ef3275':'#289dcc';g.fillRect(x-ww*.45,y-hh*.8,l*1.1,min(hh*.8,l*6))
       }else if(a.t==='pagoda'){
         for(let i=0;i<5;i++){
           let z=l*(6-i*.77);g.fillStyle='#b4401e';g.fillRect(x-z*.65,y-(i+1)*l*3,z*1.3,l*3);
           g.fillStyle='#fdb659';g.fillRect(x-z*.53,y-(i+.68)*l*3,z*1.06,l);
           poly([[x-z,y-(i+1)*l*3],[x,y-(i+1.7)*l*3],[x+z,y-(i+1)*l*3]],'#292337')
         }
       }else if(a.t==='paintShop'){
         g.fillStyle='#2d4858';g.fillRect(x-6.7*l,y-4.5*l,1*l,4.5*l);g.fillRect(x+5.7*l,y-4.5*l,l,4.5*l);
         g.fillStyle='#1a263b';g.fillRect(x-7*l,y-5*l,14*l,l);
         g.strokeStyle='#4affc4';g.lineWidth=max(1,.20*l);g.strokeRect(x-6.7*l,y-4.8*l,13.4*l,.15*l);
       }else if(a.t==='ramp'){
         continue
       }else if(a.t==='stall'){
         g.fillStyle='#6a5145';g.fillRect(x-1.6*l,y-1.2*l,3.2*l,1.2*l);
         g.fillStyle=['#af374b','#315d81','#287f6d','#ad7247'][a.info.tone%4];g.fillRect(x-1.75*l,y-2.6*l,3.5*l,.36*l);
         g.fillStyle='#eed6b8';for(let j of [-1,1])g.fillRect(x+j*1.46*l,y-2.6*l,.08*l,2.6*l);
         dot(x,y-2.03*l,.14*l,'#ffc16b');
       }else if(a.t==='container'){
         let c=['#405e76','#9b4d40','#47776a','#b28d44'][a.info.tone%4],hh=(a.info.stack?5.2:2.6)*l;
         g.fillStyle=c;g.fillRect(x-1.25*l,y-hh,2.5*l,hh);
         g.fillStyle='#81808b';for(let j=-2;j<=2;j++)g.fillRect(x+j*.42*l,y-hh,.06*l,hh)
       }else if(a.t==='parkcar'){
         g.fillStyle=['#a6b2bf','#743944','#2a4863','#cc9849','#28635c'][a.info.tone%5];g.fillRect(x-.91*l,y-.94*l,1.82*l,.67*l);g.fillStyle='#31455b';g.fillRect(x-.65*l,y-1.24*l,1.3*l,.38*l);g.fillStyle='#151823';for(let j of [-1,1])dot(x+j*.65*l,y-.25*l,.27*l,'#181b23')
       }else if(a.t==='marketString'){
         g.strokeStyle='#414147';g.lineWidth=max(.5,.05*l);g.beginPath();g.moveTo(x-9*l,y-4*l);g.quadraticCurveTo(x,y-2.9*l,x+9*l,y-4*l);g.stroke();
         for(let j=-5;j<=5;j++)dot(x+j*1.5*l,y-(3.2+.8*abs(j)/5)*l,.13*l,j%2?'#ffbd70':'#f5689b');
       }else if(a.t==='shrine'){
         g.fillStyle='#8a322c';g.fillRect(x-2.8*l,y-3*l,5.6*l,3*l);
         poly([[x-3.3*l,y-3*l],[x,y-4.1*l],[x+3.3*l,y-3*l]],'#292638');
       }else if(a.t==='vending'){
         g.fillStyle=a.info.tone%2?'#286ea2':'#b33645';g.fillRect(x-.55*l,y-1.9*l,1.1*l,1.9*l);g.fillStyle='#c0e7f3';g.fillRect(x-.4*l,y-1.65*l,.8*l,.93*l);
       }else if(a.t==='bench'){
         g.fillStyle='#94664b';g.fillRect(x-.9*l,y-.74*l,1.8*l,.22*l);g.fillRect(x-.9*l,y-.45*l,1.8*l,.12*l);
       }else if(a.t==='crane'){
         g.fillStyle='#d28c40';g.fillRect(x-.3*l,y-13.7*l,.6*l,13.7*l);g.fillRect(x-4*l,y-13.7*l,8*l,.48*l);
       }else if(a.t==='rival'){
         // In the 2D compatibility renderer rotate the wreck around its sprite centre.
         g.save();if(a.c.flip){g.translate(x,y-.78*l);g.rotate(a.c.flip.r);g.translate(-x,-y+.78*l);g.fillStyle='#22252e';for(let s of [-1,1])dot(x+s*.86*l,y-.13*l,l*.24,'#20242c')}
         const dx=a.c.x-v.x,dz=a.c.z-v.z,long=dx*sin(v.a)-dz*cos(v.a),side=abs(dx*cos(v.a)+dz*sin(v.a));
         const lit=clamp((.80-sun)/.44)*clamp(1-long/65)*clamp(1-side/max(1,long*.25))*+(long>2.7&&long<65);
         const paint=a.c.wreck?'#65656c':a.c.police?'#ffffff':paintHex(a.c.tune||a.c);
         g.fillStyle=lit>.01?cssRgb(rgb(paint).map((q,i)=>mix(q,[.86,.93,1][i],lit*.55)),1):paint;g.fillRect(x-l,y-l,2*l,l);
         g.fillStyle='#1d2035';g.fillRect(x-.72*l,y-1.34*l,1.44*l,.48*l);
         if(!a.c.wreck)for(let s of [-1,1])dot(x+.68*s*l,y-.6*l,l*.138,'#fa1743');g.restore()
       }else if(a.t!=='pad'){
         let high=a.t==='lamp'?6:a.t==='marker'?5:2.23;
         g.fillStyle=a.t==='marker'?'#36f5ef':'#403640';g.fillRect(x-.111*l,y-high*l,.222*l,high*l);
         dot(x,y-high*l,.29*l,a.t==='marker'?'#57fffc':'#ffa94c')
       }
     }
     g.globalAlpha=1
   }else{
     g.fillStyle='#101328';g.fillRect(0,0,w,h*.5);
     if(neonHex(v.tune)){const p=pt(v.x,.04,v.z);if(p){g.save();g.globalAlpha=.45;g.fillStyle=neonHex(v.tune);g.beginPath();g.ellipse(p[0],p[1],w*.13,h*.065,0,0,TAU);g.fill();g.restore()}}
     for(let j=0;j<12;j++){g.fillStyle=j%2?'#ff2484':'#49ceff';g.fillRect(w*j/11,0,4,h*.49)}
   }
   const frame=carFrame(v);v.frame=vehicleBodyFrame(v,frame);v.body=carAssets(v);
   let faces=[],paintColors=[0,1,2].map(zone=>rgb(paintHex(v.tune,zone))),zones=damageZones(v);
   const paintPixels=cachedPaintAtlas(v.tune.freePaint),dims=[v.body.w,v.body.nose,v.body.tail,v.body.roof];
   if(!cam.hide){
     let poses=[[v.body.body,v.frame]];
     for(let j of [-1,1])for(let dz of [-1,1])poses.push([(dz>0&&v.body.rearWheels?v.body.rearWheels:v.body.wheels)[j>0?1:0],mul(frame,mul(matrix(j*((dz<0?v.body.frontHalf:v.body.rearHalf)??v.body.wheelHalf??v.body.w-.091),(dz<0?v.body.frontWheelRadius:v.body.rearWheelRadius)??v.body.wheelRadius??.362,dz*v.body.wb,dz<0?v.steer*.49:0),Xrot(-(dz===1?v.rearSpin??v.spin:v.frontSpin??v.spin))))]);
     for(let [mesh,tr]of poses){
       let data=mesh.data,pts=[],idx=mesh.indices;
       for(let i=0;i<data.length;i+=12)pts.push(pt(...transform(tr,mesh===v.body.body?deformVehiclePoint([data[i],data[i+1],data[i+2]],v.damage,zones):[data[i],data[i+1],data[i+2]])));
       for(let j=0;j<idx.length;j+=3){
         let a=pts[idx[j]],b=pts[idx[j+1]],c=pts[idx[j+2]];if(!a||!b||!c)continue;
         let k=idx[j]*12,mt=data[k+9],col=[8,39,40].includes(mt)?fallbackPaint(v.tune,mt,(data[k]+data[idx[j+1]*12]+data[idx[j+2]*12])/3,(data[k+1]+data[idx[j+1]*12+1]+data[idx[j+2]*12+1])/3,(data[k+2]+data[idx[j+1]*12+2]+data[idx[j+2]*12+2])/3,paintColors):mt===9?rgb(v.tune.windowColor||'#293b4b').map(c=>c*(1-(v.tune.windowTint??35)/150)):mt===13?rgb(neonHex(v.tune)||'17181c'):[data[k+6],data[k+7],data[k+8]];
         if((paintPixels||shop&&typeof paintCursor!=='undefined'&&paintCursor)&&[8,39,40].includes(mt)){
           const p=[0,1,2].map(i=>(data[k+i]+data[idx[j+1]*12+i]+data[idx[j+2]*12+i])/3);
           const uv=paintPanelUV(p,data.slice(k+3,k+6),dims),q=paintPixels?samplePaintAtlas(paintPixels,uv):[0,0,0,0];if(q[3]>.001)col=col.map((a,i)=>mix(a,q[i],q[3]));if(shop&&typeof paintCursor!=='undefined'&&paintCursor?.zone===uv.zone){const r=hypot((uv.u-paintCursor.u)/(uv.zone<3?.48:.87),uv.v-paintCursor.v)/paintCursor.radius;if(abs(r-1)<.22)col=[.35,1,1]}
         }
         if([8,39,40].includes(mt)&&(v.dirt||0)>.005){
           const y=(data[k+1]+data[idx[j+1]*12+1]+data[idx[j+2]*12+1])/3;
           const stain=clamp(v.dirt*(.18+.65*(1-smooth(.18,1.06,y))),0,.77),mud=rgb('62523f');
           col=col.map((channel,i)=>mix(channel,mud[i],stain))
         }
         let color=cssRgb(col,mt>=11?1.1:(shop?1:sun)*(.73+.28*abs(data[k+4])));
         faces.push([a[2]+b[2]+c[2],[a,b,c],color])
       }
     }
   }
   if(!shop&&tunnelAt(v.x,v.z)<.15){
     const leafGeo=makeLeafMesh(cam),data=leafGeo.data;
     if(typeof makeLitterMesh==='function'){const groundGeo=makeLitterMesh().data;for(let j=0;j<groundGeo.length;j+=36){const a=pt(groundGeo[j],groundGeo[j+1],groundGeo[j+2]),b=pt(groundGeo[j+12],groundGeo[j+13],groundGeo[j+14]),c=pt(groundGeo[j+24],groundGeo[j+25],groundGeo[j+26]);if(a&&b&&c)faces.push([a[2]+b[2]+c[2],[a,b,c],cssRgb([groundGeo[j+6],groundGeo[j+7],groundGeo[j+8]],sun)])}}
     for(let j=0;j<data.length;j+=36){
       const a=pt(data[j],data[j+1],data[j+2]),b=pt(data[j+12],data[j+13],data[j+14]),c=pt(data[j+24],data[j+25],data[j+26]);
       if(a&&b&&c)faces.push([a[2]+b[2]+c[2],[a,b,c],cssRgb([data[j+6],data[j+7],data[j+8]],sun)])
     }
   }
   if(!shop&&!cam.hide&&v.boostVisual>.025){
     const e=exhaustDimensions(bodyId(v),exhaustTune(v)),k=v.boostVisual;
     for(const side of [-1,1]){
       const p=pt(...vehicleAnchor(v,[side*(e.x+e.dx*.06),e.y,e.z+e.dz*.06])),q=pt(...vehicleAnchor(v,[side*(e.x+e.dx*(1.0+v.speed*.02)*e.size*k),e.y+.04,e.z+e.dz*(1.0+v.speed*.02)*e.size*k]));
       if(p&&q){g.save();g.lineCap='round';for(const [c,w0] of [['#6947f7',12],['#32a9ff',7],['#e4faff',3]]){g.globalAlpha=.74*k;g.strokeStyle=c;g.lineWidth=max(.6,w0*h/720);g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.stroke()}g.restore()}
     }
   }
   faces.sort((a,b)=>b[0]-a[0]);for(let [d,points,col] of faces)poly(points,col,true)
   overlays(cam,dt,shop)
 }
}
