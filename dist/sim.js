'use strict';
// Shared simulation coordinates: metres, seconds, clockwise heading from north.
const PI=Math.PI,TAU=2*PI,{sin,cos,atan2,hypot,abs,min,max,sqrt,floor,round,sign}=Math;
const clamp=(v,lo=0,hi=1)=>min(hi,max(lo,v)),mix=(a,b,t)=>a+(b-a)*t,expTo=(a,b,k,dt)=>mix(a,b,1-Math.exp(-k*dt));
const smooth=(a,b,v)=>{let t=clamp((v-a)/(b-a));return t*t*(3-2*t)};
const angle=a=>atan2(sin(a),cos(a)),wrap=(a,b)=>(a%b+b)%b,dist2=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const rng=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const WEDGE=1440,MAP_EDGE=WEDGE+40;
// Fictional regional airport. All apron, taxi and runway geometry shares the
// same graded plateau and pavement rectangles as the driving simulation.
const airport={name:'Shiosai Airport',x0:-425,x1:425,z0:850,z1:994,level:.45,
 runway:{x0:-403,x1:403,z0:942,z1:984},
 taxi:{x0:-385,x1:385,z0:914,z1:930},
 apron:{x0:-335,x1:320,z0:853,z1:916}};
airport.links=[-375,-110,375].map(x=>({x0:x-9,x1:x+9,z0:922,z1:963}));
airport.pavements=[airport.apron,airport.taxi,...airport.links,airport.runway];
const inAirportRect=(r,x,z,p=0)=>x>=r.x0-p&&x<=r.x1+p&&z>=r.z0-p&&z<=r.z1+p;
const airportReserved=(x,z,p=0)=>inAirportRect(airport,x,z,p);
const airportPaved=(x,z)=>airport.pavements.some(r=>inAirportRect(r,x,z));
function airportPavementOffset(x,z){
 if(inAirportRect(airport.runway,x,z))return .162;
 if(airport.links.some(r=>inAirportRect(r,x,z)))return .149;
 if(inAirportRect(airport.taxi,x,z))return .145;
 if(inAirportRect(airport.apron,x,z))return .132;
 return null
}
// Smooth natural knolls (not ramp objects) on three open road sections.
// Their compact support leaves the airport, buildings and existing stunt
// courses unchanged. The entire terrain and road mesh follows the heightfield.
const terrainCrests=[
 {x:104,z:-595,r:33,h:5.3},
 {x:635,z:179,r:31,h:4.6}
];
// Broad, smoothly rooted peaks in road-free mountain basins. Existing
// route grades, airports and stunt approaches retain their original height.
const mountainPeaks=[
 {x:450,z:-750,rx:145,rz:140,h:92,fuji:true},{x:-750,z:-950,rx:142,rz:128,h:65},
 {x:-950,z:-850,rx:126,rz:148,h:55},{x:-50,z:-350,rx:94,rz:102,h:45},
 {x:950,z:-950,rx:120,rz:120,h:67},{x:250,z:-950,rx:112,rz:125,h:54}
];
const leafGrove={x:-909,z:-233,rx:102,rz:96,name:'Momiji-Laubwald'};
// Distinct drivable landscape districts; never change road elevation when seasons change.
// Two overlapping, gently feathered alpine basins. The outer rectangle is
// only a conservative early-out for contacts and streamed snow geometry.
const snowBasin={x:-360,z:-865,rx:460,rz:275};
function snowAreaWeight(x,z){
 if(abs(x-snowBasin.x)>snowBasin.rx||abs(z-snowBasin.z)>snowBasin.rz)return 0;
 const ax=(x+395)/405,az=(z+868)/235,bx=(x+155)/220,bz=(z+855)/205;
 const a=1-smooth(.16,1,ax*ax+az*az),b=1-smooth(.18,1,bx*bx+bz*bz);
 return a+b-a*b;
}
const crimsonForest={x:-780,z:-675,rx:135,rz:116};
const duneCoast={x:806,z:678,rx:142,rz:112};
function biomeWeight(b,x,z){if(b===snowBasin)return snowAreaWeight(x,z);const u=(x-b.x)/b.rx,v=(z-b.z)/b.rz;return 1-smooth(.39,1,u*u+v*v)}
function leafGroveWeight(x,z){const dx=(x-leafGrove.x)/leafGrove.rx,dz=(z-leafGrove.z)/leafGrove.rz;return 1-smooth(.50,1.0,dx*dx+dz*dz)}
// Fuji's south-facing runoff winds down the natural grade, away from every
// drivable route. Heightfield, rendered banks and water use the same path.
const fujiStreamNodes=[[485,-695],[480,-680],[495,-662],[505,-650],[527,-632],[535,-615],[520,-590],[508,-567],[491,-550],[460,-520],[436,-503],[449,-483],[446,-471],[451,-467],[459,-469],[467,-471],[474,-472]];
const fujiLake={name:'Fujimi-See',x:482,z:-472,rx:27,rz:22,level:44.3};
function lakeRadius(a){return 1+.065*sin(a*3+.5)+.045*cos(a*5-1.3)}
function lakeMetric(x,z){
 const u=(x-fujiLake.x)/fujiLake.rx,v=(z-fujiLake.z)/fujiLake.rz;
 return hypot(u,v)/lakeRadius(atan2(v,u))
}
function lakeAt(x,z){return abs(x-fujiLake.x)<39&&abs(z-fujiLake.z)<33&&lakeMetric(x,z)<1.35&&terrainMeshHeight(x,z)<fujiLake.level}
const fujiStreamSegments=[];let fujiStreamLength=0;
for(let j=1;j<fujiStreamNodes.length;j++){
 const [x,z]=fujiStreamNodes[j-1],[X,Z]=fujiStreamNodes[j],dx=X-x,dz=Z-z,len=hypot(dx,dz);
 fujiStreamSegments.push({x,z,X,Z,dx,dz,len,s:fujiStreamLength});fujiStreamLength+=len
}
function creekAt(x,z){
 if(x<418||x>551||z<-712||z>-431)return null;
 let best=null,dist=Infinity;
 for(const q of fujiStreamSegments){
   const t=clamp(((x-q.x)*q.dx+(z-q.z)*q.dz)/(q.len*q.len)),xx=q.x+q.dx*t,zz=q.z+q.dz*t,d=hypot(x-xx,z-zz);
   if(d<dist){dist=d;best={d,s:q.s+q.len*t}}
 }
 if(dist>12)return null;
 best.fade=smooth(0,8,best.s);
 best.width=(2.10+.37*sin(best.s*.079)+.24*sin(best.s*.17))*best.fade;
 return best
}
const terrainGradedMerges=[{x:762,z:696,h:4.04,gx:.035,gz:-.055,r:54},{x:-692,z:631,h:26.02,gx:-.068,gz:-.026,r:51},{x:801,z:-91,h:31.37,gx:.065,gz:.035,r:29}];
function height(x,z) {
  if(airportReserved(x,z))return airport.level;
  let h=smooth(180,-350,z), ridge=smooth(170,610,x);
  let natural=h*(29+15*sin(x*.008)+10*cos(z*.011)+4.8*sin((x+z)*.021))+
    ridge*(32+20*sin(z*.006)+11*cos(x*.012))+smooth(-380,-830,x)*(22+12*sin(z*.012))+
    (1-smooth(-15,140,z)*smooth(220,40,x))*(.75*sin(x*.045)*sin(z*.034));
  for(const c of mountainPeaks){
   const dx=(x-c.x)/c.rx,dz=(z-c.z)/c.rz;
   if(abs(dx)>=1||abs(dz)>=1)continue;
   const w=1-dx*dx-dz*dz;
   if(w>0){
     if(c.fuji){
       const r=sqrt(max(.00001,dx*dx+dz*dz)),az=atan2(dz,dx);
       // Volcanic cone with an asymmetric rounded summit, fluted gullies and continuous foothills.
       const cone=1-smooth(.06,1,r),gully=.042*sin(az*9+r*8)+.023*cos(az*15-r*9);
       natural+=c.h*(cone**1.35)*(1+gully*smooth(.16,.55,r))-.85*(1-smooth(.02,.095,r))
     }else natural+=c.h*w*w*(.87+.13*sin(dx*8.4+dz*3.1)*sin(dz*6.2-dx*2.7));
   }
  }
  for(const c of terrainCrests){
   const dx=x-c.x,dz=z-c.z;if(abs(dx)>=c.r||abs(dz)>=c.r)continue;
   const w=1-(dx*dx+dz*dz)/(c.r*c.r);if(w>0)natural+=c.h*w*w*w
  }
  const creek=creekAt(x,z);
  if(creek){
   natural-=1.08*creek.fade*(1-smooth(1.2,8.8,creek.d));
   // The final reach empties downhill into the basin rather than fading out.
   const mouth=smooth(fujiStreamLength-39,fujiStreamLength-12,creek.s)*(1-smooth(1.4,8.8,creek.d));
   natural=mix(natural,min(natural,fujiLake.level-.38+max(0,fujiStreamLength-creek.s-14)*.066),mouth);
  }
  if(abs(x-fujiLake.x)<43&&abs(z-fujiLake.z)<37){
   const q=lakeMetric(x,z);
   const basin=fujiLake.level-2.35*(1-smooth(.12,.95,q))+.48*smooth(.96,1.15,q);
   natural=mix(basin,natural,smooth(1.02,1.42,q))
  }
  // Fuji runoff valley: widen the natural creek bed beneath the new bridge.
  if(x>420&&x<501&&z>-568&&z<-473){
    const u=x-(460+(z+520)*.60),fade=(1-smooth(5,33,abs(u)))*(1-smooth(8,47,abs(z+520)));
    natural-=4.9*fade;
  }
  // A short industrial tidal channel, with graded banks and a raised bridge.
  if(x>-195&&x<-118&&abs(z-680)<15)natural-=3.05*smooth(-195,-182,x)*(1-smooth(-132,-118,x))*(1-smooth(4.5,14,abs(z-680)));
  // Regrade the steep Kaihama crest (approximately X 633 / Z 182).
  if(x>595&&x<680&&z>133&&z<234){
    const t=clamp((z-142)/78),grade=mix(52.6,50.5,t),blend=(1-smooth(11,37,abs(x-(611+46*t))))*smooth(133,151,z)*(1-smooth(209,234,z));
    natural=mix(natural,grade,blend*.94)
  }
  // Smooth the steepest short crests in the extended forest without
  // removing the broad hills or changing the surrounding mountain peaks.
  if(x>-720&&x<-200&&z<-720){
    const yukiGrade=smooth(-720,-630,x)*(1-smooth(-310,-200,x))*(1-smooth(-820,-720,z));
    natural-=yukiGrade*h*4.8*sin((x+z)*.021)*.75
  }
  // Two reported motorway merge aprons. Blend a shallow local grade into
  // the hills instead of introducing wedges between the intersecting ribbons.
  for(const g of terrainGradedMerges){
    const dx=x-g.x,dz=z-g.z;if(abs(dx)>=g.r||abs(dz)>=g.r)continue;const d=hypot(dx,dz);
    if(d<g.r)natural=mix(natural,g.h+dx*g.gx+dz*g.gz,1-smooth(15,g.r,d))
  }
  const outer=smooth(1040,1230,max(abs(x),abs(z)));
  natural=mix(natural,17+8*sin(x*.0038)+6*cos(z*.0041)+4*sin((x+z)*.006),outer);
  if(!airportReserved(x,z,44))return natural;
  const dx=max(airport.x0-x,0,x-airport.x1),dz=max(airport.z0-z,0,z-airport.z1);
  return mix(natural,airport.level,(1-smooth(0,44,dx))*(1-smooth(0,30,dz)));
}
// Exact interpolation of the 4 m terrain mesh. Visual ground contacts use
// both the analytic terrain and the triangles so they never float on hills.
function terrainMeshHeight(x,z){
 const ix=floor(x/4)*4,iz=floor(z/4)*4,u=(x-ix)/4,v=(z-iz)/4;
 const a=height(ix,iz),c=height(ix+4,iz+4);
 return u<v?a*(1-v)+height(ix,iz+4)*(v-u)+c*u:a*(1-u)+height(ix+4,iz)*(u-v)+c*v
}
function visualGround(x,z){return max(height(x,z),terrainMeshHeight(x,z))}
class Route {
  constructor(id,title,nodes,width,ground=0,closed=false) {
    Object.assign(this,{id,title,width,ground,closed,nodes});
    this.points=[];this.length=0;
    const node=n=>nodes[closed?wrap(n,nodes.length):clamp(n,0,nodes.length-1)];
    for(let j=0;j<nodes.length-(closed?0:1);j++){
      const [a,b,c,d]=[node(j-1),node(j),node(j+1),node(j+2)];
      const n=Math.ceil(hypot(c[0]-b[0],c[1]-b[1])/3.6);
      for(let i=0;i<n;i++){
        let t=i/n;
        const curve=k=>b[k]+.5*t*((c[k]-a[k])+t*((2*a[k]-5*b[k]+4*c[k]-d[k])+t*(3*b[k]-a[k]-3*c[k]+d[k])));
        this.add(curve(0),curve(1));
      }
    }
    this.add(...node(closed?0:nodes.length-1));
    const pts=this.points;
    for(let i=0;i<pts.length;i++){
      const a=pts[i-1]||(closed?pts[pts.length-2]:pts[i]),b=pts[i+1]||(closed?pts[1]:pts[i]);
      pts[i].a=atan2(b.x-a.x,a.z-b.z);
    }
  }
  add(x,z){
    const last=this.points[this.points.length-1];
    if(last)this.length+=hypot(last.x-x,last.z-z);
    this.points.push({x,z,s:this.length});
  }
  at(s,lane=0) {
    s=this.closed?wrap(s,this.length):clamp(s,0,this.length);
    const pts=this.points;let lo=0,hi=pts.length-1;
    while(hi-lo>1){let m=(hi+lo)>>1;if(pts[m].s<s)lo=m;else hi=m}
    let p=pts[lo],q=pts[hi],t=(s-p.s)/(q.s-p.s),a=p.a+angle(q.a-p.a)*t;
    return {x:mix(p.x,q.x,t)+cos(a)*lane,z:mix(p.z,q.z,t)+sin(a)*lane,a,s};
  }
}
const pass=new Route(0,'Sakura-Pass',[
 [-180,118],[-180,6],[-153,-125],[-205,-229],[-225,-337],[-120,-457],[-7,-478],
 [83,-416],[140,-430],[160,-529],[255,-572],[375,-503],[339,-363],[275,-254],
 [330,-165],[455,-201],[561,-145],[611,-15],[550,86],[392,121],[315,223],
 [308,355],[204,438],[44,450],[-75,450],[-180,450],[-250,375],[-225,285],[-180,210]
],7.5,0,true);
const gravel=new Route(1,'Kitsune-Rallye',[
 [-180,6],[-265,-14],[-375,-96],[-491,-52],[-562,-88],[-527,-191],[-408,-245],[-389,-311],
 [-480,-390],[-610,-355],[-706,-401],[-688,-525],[-568,-610],[-441,-600],[-433,-511],[-343,-467],
 [-282,-527],[-288,-651],[-149,-736],[28,-702],[88,-614],[160,-529]
],5.8,1);
const roads=[pass,gravel];
function lane(name,nodes,width=6.4,dirt=0,closed=false){let r=new Route(roads.length,name,nodes,width,dirt,closed);roads.push(r);return r}
const boulevard=lane('Minato',[[ -620,210],[-410,210],[-180,210],[0,210],[175,210],[320,210]]);
const dock=lane('Hafenring',[[-410,210],[-479,272],[-490,402],[-427,535],[-192,580],[0,580],[183,565],[204,438]]);
lane('Kōyō-Straße',[[0,580],[0,450],[0,327],[0,210],[0,84],[27,-56],[138,-156],[275,-254]]);
lane('Laternenweg',[[-490,327],[-300,327],[-185,327],[0,327],[154,327],[309,327]]);
lane('Shinmachi',[[154,568],[154,450],[154,327],[154,210],[166,98],[244,-34],[330,-165]]);
lane('Tempelweg',[[-375,-96],[-449,48],[-460,157],[-410,210]],5,1);
lane('Südpass',[[611,-15],[758,-139],[730,-311],[632,-428],[488,-388],[375,-503]],5.5,1);
const plaza={x:-338,z:327,r:71};
const stuntRoad=lane('Kaihama',[[550,86],[615,149],[664,242],[664,316],[664,400]],7,0);
// New connected districts; retain all original road IDs and event routes.
const northRoad=lane('Fujimi-Panoramastraße',[[-288,-651],[-222,-805],[-65,-883],[112,-850],[240,-727],[255,-572]],5.9);
const harborRoad=lane('Shiosai-Hafenring',[[-427,535],[-596,630],[-628,765],[-400,837],[-165,812],[0,700],[0,580]],6.6);
const coastRoad=lane('Kaihama-Ostring',[[664,400],[782,451],[866,572],[762,696],[530,681],[345,546],[204,438]],6.6);
const expressway=lane('Minato Expressway',[[-620,210],[-716,224],[-802,318],[-811,453],[-777,573],[-695,630],[-596,630]],10.2);
expressway.highway=true;
const eastExpress=lane('Shinmachi Expressway',[[154,568],[283,624],[430,738],[600,772],[680,756],[724,727],[762,696]],9.9);eastExpress.highway=true;
const touge=lane('Yamabiko-Tōge',[[-706,-401],[-839,-482],[-775,-557],[-875,-643],[-790,-728],[-659,-798],[-538,-737],[-441,-600]],5.2);
const bayHighway=lane('Kansai Bayshore',[ [866,572],[925,435],[922,205],[910,-75],[897,-305],[865,-448],[829,-523]],12.1);bayHighway.highway=true;
const expressLink=lane('Ostgrat-Auffahrt',[[758,-139],[805,-82],[861,-76],[910,-75]],7.2);expressLink.highway=true;
const osakaCircuit=lane('Osaka Circuit',[[829,-523],[750,-522],[662,-558],[615,-665],[641,-788],[725,-858],[835,-841],[908,-761],[917,-647],[875,-563]],9,0,true);osakaCircuit.circuit=true;
const circuitLink=lane('Osaka Zufahrt',[[632,-428],[599,-482],[615,-665]],6.6);
// Extra free-roam shortcuts: the forest trail makes a loop off the rally
// course, and the northern connector offers a gravel alternative descent.
const hoshimiTrail=lane('Hoshimi-Waldschleife',[[-839,-482],[-933,-408],[-943,-300],[-882,-203],[-790,-218],[-725,-318],[-706,-401]],4.4,1);
// Separate forest trail from the neighbouring panorama asphalt. Join
// only at the northern junction and at the existing roundabout.
const fujimiTrail=lane('Fujimi-Kammweg',[[-65,-883],[-30,-853],[-45,-785],[-96,-768],[-132,-767],[-150,-755],[-149,-736]],4.7,1);
const airportAccess=lane('Shiosai Airport-Zufahrt',[[-165,812],[-124,835],[-110,858],[-110,922]],6.8);
airportAccess.airportAccess=true;
const airportLane=(name,nodes,width)=>{const r=lane(name,nodes,width);r.airport=true;return r};
const airportTaxi=airportLane('Airport Rollweg',[[-385,922],[385,922]],8);
const airportRunway=airportLane('Airport Startbahn 09 / 27',[[-403,963],[403,963]],21);
airportRunway.runway=true;
const airportLinkRoads=[-375,-110,375].map((x,i)=>airportLane('Airport Rollweg '+String.fromCharCode(65+i),[[x,922],[x,963]],9));
// A new harbour street joins the existing southern ring at its exact centre line.
const harborJoin=harborRoad.at(900),harborConnector=lane('Shiosai-Verbindung',[[-192,580],[-187,604],[-178,641],[-163,684],[-139,721],[harborJoin.x,harborJoin.z]],5.4);
const fujimiBridgeRoad=lane('Fujimi-Talbrücke',[[375,-503],[412,-520],[431,-520],[460,-520],[489,-520],[515,-520],[557,-509],[599,-482]],6.1);
// New forest course uses the existing panorama road at both ends.
const yukiRally=lane('Yuki-Wald-Rallye',[
 [-222,-805],[-265,-854],[-337,-864],[-391,-820],[-458,-795],[-502,-842],
 [-555,-805],[-613,-830],[-647,-875],[-620,-926],[-576,-948],[-534,-982],
 [-481,-1000],[-411,-1002],[-343,-985],[-280,-1000],[-211,-1006],[-154,-985],
 [-136,-952],[-184,-931],[-236,-945],[-297,-935],[-356,-942],[-415,-934],
 [-481,-943],[-524,-913],[-514,-875],[-469,-869],[-418,-888],[-357,-905],
 [-300,-901],[-248,-905],[-194,-887],[-142,-900],[-91,-912],[-65,-883]
],5.4,1);
// New long-distance motorway routes join the existing network at its nodes.
const shiosaiEntry=harborRoad.at(302),kaihamaEntry=coastRoad.at(350),fujimiEntry=bayHighway.at(752);
const shiosaiSkyway=lane('Shiosai Skyway',[[shiosaiEntry.x,shiosaiEntry.z],[-770,855],[-958,997],[-1080,1090],[-1172,1162],[-1208,1194]],8.4);
const kaihamaSkyway=lane('Kaihama Skyway',[[1382,818],[1336,808],[1262,800],[1190,826],[1118,836],[1052,806],[1000,740],[958,694],[900,654],[kaihamaEntry.x,kaihamaEntry.z]],8.4);
const fujimiSkyway=lane('Fujimi Skyway',[[fujimiEntry.x,fujimiEntry.z],[970,-206],[1040,-222],[1102,-184],[1160,-112],[1215,-42],[1272,6],[1340,18],[1388,20]],8.4);
const skyways=[shiosaiSkyway,kaihamaSkyway,fujimiSkyway];
for(const r of skyways){r.highway=true;r.viaduct=true}
const nearestRouteS=(r,x,z)=>r.points.reduce((a,p)=>hypot(p.x-x,p.z-z)<hypot(a.x-x,a.z-z)?p:a,r.points[0]).s;
const westExit=expressway.at(expressway.length*.86),southExit=eastExpress.at(eastExpress.length*.68);
// Approach Minato from the south with a distinct ramp and junction,
// instead of the old almost-parallel elevated ribbon across both roads.
const westRamp=lane('Nishiyama Abfahrt',[[-1399,384],[-1351,392],[-1270,410],[-1180,470],[-1085,560],[-965,608],[-870,629],[-808,669],[-753,688],[-715,669],[westExit.x,westExit.z]],6.6);
const southLink=lane('Shiosai Südverbindung',[[0,1373],[0,1325],[24,1240],[180,1165],[440,1100],[534,1000],[555,870],[southExit.x,southExit.z]],6.8);
const northRamp=lane('Fujimi Nord-Abfahrt',[[905,-1168],[900,-1215],[893,-1262],[886,-1330],[880,-1398]],6.4);
const northEastRamp=lane('Fujimi Ost-Abfahrt',[[905,-1168],[985,-1128],[1090,-1112],[1176,-1160],[1238,-1262],[1294,-1388]],6.0);
const northLink=lane('Fujimi Nordring',[[880,-1398],[1010,-1400],[1135,-1398],[1294,-1388]],6.4);
const newRamps=[westRamp,northRamp,northEastRamp],newRoads=[...newRamps,southLink,northLink];
// Reported northern settlements and southern industrial estate. Both ends
// of every new loop are welded to the existing street network.
const northVillageWest=lane('Fujimi Westsiedlung',[[880,-1398],[823,-1398],[787,-1378],[787,-1352],[825,-1340],[861,-1355],[880,-1398]],4.5);
const northVillageEast=lane('Fujimi Ostsiedlung',[[1135,-1398],[1152,-1356],[1205,-1337],[1259,-1351],[1294,-1388]],4.8);
const industrialRoad=lane('Shiosai Industriepark',[[-628,765],[-617,818],[-618,916],[-568,951],[-489,945],[-470,884],[-455,851],[-400,837]],5.7);
const industrialCross=lane('Shiosai Werkstraße',[[-618,916],[-565,902],[-504,901],[-470,884]],4.7);
const villageJunctionRoad=lane('Fujimi Dorfstraße',[[-222,-805],[-195,-801],[-160,-806],[-120,-814],[-82,-806],[-45,-785]],4.6);
const districtRoads=[northVillageWest,northVillageEast,industrialRoad,industrialCross,villageJunctionRoad];
const yamabikoMerge=touge.at(nearestRouteS(touge,-815,-524));
const nishiNorthLink=lane('Nishiyama Bergautobahn',[[-1393,-524],[-1345,-530],[-1240,-552],[-1130,-588],[-1020,-608],[-935,-590],[-865,-550],[yamabikoMerge.x,yamabikoMerge.z]],7.4);
nishiNorthLink.highway=true;nishiNorthLink.viaduct=true;
newRoads.push(nishiNorthLink);
const driftEntrance=lane('Minato Driftzufahrt',[[-309,210],[-309,232],[-310,254],[-314,276]],4.6);

for(const r of newRamps)r.highway=true;
// Sakura-Ring: a continuous, grade-separated motorway around the whole map.
// Three lanes per direction plus median and shoulders. It never crosses
// another road at grade: feeders pass beneath and slip roads do the rest.
const northFeeder=lane('Fujimi Nordzubringer',[[112,-850],[108,-970],[88,-1100],[66,-1210],[58,-1297],[56,-1346]],7.2);northFeeder.highway=true;
const ringway=lane('Sakura-Ringautobahn',[
 [0,1325],[330,1318],[640,1300],[900,1250],[1120,1145],[1270,1000],[1336,808],[1350,560],[1345,300],[1340,40],[1345,-180],[1345,-365],
 [1330,-620],[1315,-860],[1285,-1060],[1200,-1205],[1060,-1262],[893,-1262],[640,-1292],[380,-1305],[151,-1300],[-150,-1292],[-450,-1285],
 [-720,-1262],[-980,-1195],[-1190,-1060],[-1310,-860],[-1345,-530],[-1350,-250],[-1352,50],[-1350,350],[-1350,632],[-1325,880],[-1250,1085],
 [-1130,1205],[-930,1290],[-600,1325],[-300,1328]],11.2,0,true);
Object.assign(ringway,{highway:true,viaduct:true,motorway:true,lift:.19});
newRoads.push(northFeeder,ringway);
const slipRoads=[],interchanges=[];
const roadLift=r=>r.lift??r.id*.004;
// Inner lane centre of the driving direction (traffic keeps left).
const laneBase=r=>r.motorway?2.45:r.slip?0:min(2.84,r.width*.44);
const elevatedInterchanges=[];
const bridgeCell=48;
function createBridge(route,a,b,name,rise=0,style=0,range=null){
 const closest=pt=>route.points.reduce((best,q)=>hypot(q.x-pt[0],q.z-pt[1])<hypot(best.x-pt[0],best.z-pt[1])?q:best,route.points[0]);
 const first=range?{s:range[0]}:closest(a),last=range?{s:range[1]}:closest(b),start=min(first.s,last.s),end=max(first.s,last.s);
 const points=route.points.filter(q=>q.s>=start&&q.s<=end),width=route.width*1.09+.48;
 const bridge={route,name,start,end,width,rise,style,h0:height(points[0].x,points[0].z),h1:height(points.at(-1).x,points.at(-1).z),
 x0:min(...points.map(q=>q.x))-width-3,x1:max(...points.map(q=>q.x))+width+3,z0:min(...points.map(q=>q.z))-width-3,z1:max(...points.map(q=>q.z))+width+3,segments:[]};
 for(let i=1;i<points.length;i++){const p=points[i-1],q=points[i],dx=q.x-p.x,dz=q.z-p.z;bridge.segments.push({p,q,dx,dz,inv:1/(dx*dx+dz*dz)})}
 // Index local bridge segments instead of scanning kilometres each query.
 bridge.cells=new Map();
 for(const q of bridge.segments){
   const pad=width+6;
   for(let i=floor((min(q.p.x,q.q.x)-pad)/bridgeCell);i<=floor((max(q.p.x,q.q.x)+pad)/bridgeCell);i++)
   for(let j=floor((min(q.p.z,q.q.z)-pad)/bridgeCell);j<=floor((max(q.p.z,q.q.z)+pad)/bridgeCell);j++){
     const key=i+':'+j;if(!bridge.cells.has(key))bridge.cells.set(key,[]);bridge.cells.get(key).push(q)
   }
 }
 route.bridge=bridge;return bridge
}
const bridges=[createBridge(fujimiBridgeRoad,[425,-520],[497,-520],'Fujimi-Talbrücke',.15,0),
 createBridge(harborConnector,[-177,647],[-145,711],'Shiosai-Kanalbrücke',1.18,1)];
// Feeders stay on the ground where they pass beneath the motorway; "from"
// and "to" mark the elevated part of the route.
function createViaduct(route,style,from=0,to=route.length){
 from=route.points.find(p=>p.s>=from-.001).s;to=route.points.findLast(p=>p.s<=to+.001).s;
 const b=createBridge(route,null,null,route.title,10,style,[from,to]);
 b.viaduct=true;b.pierSpacing=route.rampRoad?32:39;b.wallHeight=1.58;b.joints=[];b.gaps=[];
 const length=to-from,n=Math.ceil(length/9),ds=length/n,ys=[],closed=route.closed;
 for(let i=0;i<=n;i++){
   const s=i*ds,p=route.at(from+s),a=route.at(from+s,-b.width),c=route.at(from+s,b.width);
   const base=max(visualGround(p.x,p.z),visualGround(a.x,a.z),visualGround(c.x,c.z));
   const ramp=closed?1:smooth(0,205,s)*smooth(0,205,length-s);
   ys.push(base+(10+2*sin(s*(closed?TAU*3/length:.0016)+style))*ramp)
 }
 const at=i=>closed?wrap(i,n):clamp(i,0,n);
 for(let k=0;k<(closed?26:4);k++){
   const prev=ys.slice();for(let i=closed?0:1;i<n;i++)ys[i]=max(closed&&k>17?-Infinity:prev[i],(prev[at(i-1)]+2*prev[i]+prev[at(i+1)])*.25)
   if(closed)ys[n]=ys[0]
 }
 const slope=closed?.062:.095;
 for(let pass=0;pass<(closed?2:1);pass++){
   for(let i=1;i<=n;i++)ys[i]=max(ys[i],ys[i-1]-slope*ds);if(closed)ys[0]=max(ys[0],ys[n]);
   for(let i=n-1;i>=0;i--)ys[i]=max(ys[i],ys[i+1]-slope*ds);if(closed)ys[n]=max(ys[n],ys[0])
 }
 if(!closed)for(let i=0;i<=n;i++){
   // Leave the ground gently, then hold a constant grade above the slopes.
   const s=i*ds,rise=d=>.105*d*d/(d+26);ys[i]=min(ys[i],b.h0+rise(s),b.h1+rise(length-s))
 }
 b.closed=closed;b.direct=!closed;b.profile={ds,ys};return b
}
function projectRoute(r,x,z){
 let best=Infinity,out=null;
 for(let i=1;i<r.points.length;i++){
   const p=r.points[i-1],q=r.points[i],dx=q.x-p.x,dz=q.z-p.z,l=dx*dx+dz*dz,t=clamp(((x-p.x)*dx+(z-p.z)*dz)/l),d=hypot(x-p.x-dx*t,z-p.z-dz*t);
   if(d<best){best=d;out={d,s:mix(p.s,q.s,t),lat:((z-p.z)*dx-(x-p.x)*dz)/sqrt(l)}}
 }
 return out
}
bridges.push(createViaduct(ringway,0));
bridges.push(createViaduct(shiosaiSkyway,1,0,shiosaiSkyway.length-125),createViaduct(kaihamaSkyway,2,112),
 createViaduct(fujimiSkyway,0,0,fujimiSkyway.length-125),createViaduct(nishiNorthLink,1,112));
// Every interchange is a diamond: two exits and two entries, each with a
// parallel lane beside the motorway before it separates and descends.
const SLIP={width:4,reach:48,taper:385,full:318,part:262,meet:40};
function buildInterchange(name,feeder){
 let cross=null;
 for(const p of feeder.points){const q=projectRoute(ringway,p.x,p.z);if(!cross||q.d<cross.q.d)cross={q,p}}
 const node={name,x:cross.p.x,z:cross.p.z,s:cross.q.s,feeder,ramps:[]},half=ringway.width*1.09,deck=half+.48,slipDeck=SLIP.width*1.09+.48;
 const beside=half+SLIP.width*1.09,flush=deck-slipDeck;
 for(const side of [-1,1]){
   let end=null,off=Infinity;
   for(let s=max(0,cross.p.s-130);s<=min(feeder.length,cross.p.s+130);s+=.5){
     const p=feeder.at(s),q=projectRoute(ringway,p.x,p.z),d=abs(q.lat*side-SLIP.reach);if(d<off){off=d;end={p,q}}
   }
   // On the outer side the feeder simply ends at the two slip roads.
   for(const p of [feeder.points[0],feeder.points.at(-1)]){
     const q=projectRoute(ringway,p.x,p.z);if(q.lat*side>30&&q.lat*side<66&&dist2(p,cross.p)<130)end={p:feeder.at(p.s),q}
   }
   for(const e of [-1,1]){
     const exit=e===side,nodes=[];
     for(let u=SLIP.taper;u>8;u-=u>SLIP.meet?14:11){
       const l=u>SLIP.part?mix(flush,beside,smooth(SLIP.taper,SLIP.full,u)):mix(beside,abs(end.q.lat),smooth(SLIP.part,SLIP.meet,u));
       const p=ringway.at(end.q.s+e*u,side*l);nodes.push([p.x,p.z])
     }
     nodes.push([end.p.x,end.p.z]);if(!exit)nodes.reverse();
     const r=lane(name+(exit?' · Ausfahrt':' · Auffahrt'),nodes,SLIP.width);
     Object.assign(r,{highway:true,viaduct:true,rampRoad:true,slip:exit?'exit':'entry',parent:ringway,feeder,travelDir:-side,lift:.196,interchange:node});
     // Relation of every ramp point to the motorway edge.
     for(const p of r.points){
       const q=projectRoute(ringway,p.x,p.z);p.ringS=q.s;p.ringLat=q.lat;
       p.inner=sign(-side*(cos(p.a)*cos(ringway.at(q.s).a)+sin(p.a)*sin(ringway.at(q.s).a)));
       p.clip=clamp((abs(q.lat)-half)/(SLIP.width*1.09),-1,1);p.joined=abs(q.lat)-slipDeck<deck+.30&&abs(angle((q.s-end.q.s)/ringway.length*TAU))*ringway.length/TAU>60
     }
     const b=createBridge(r,null,null,r.title,0,2,[0,r.length]),n=Math.ceil(r.length/6),ds=r.length/n,ys=[];
     const joined=r.points.filter(p=>p.joined),gate=exit?joined.at(-1):joined[0],gateDeck=bridgeDeckHeight(ringway.bridge,gate.ringS,gate.x,gate.z);
     const span=(exit?r.length-gate.s:gate.s)-34,foot=r.at(exit?r.length:0),footY=visualGround(foot.x,foot.z);
     for(let i=0;i<=n;i++){
       const s=i*ds,p=r.at(s),q=projectRoute(ringway,p.x,p.z),along=exit?s-gate.s:gate.s-s;
       const parent=bridgeDeckHeight(ringway.bridge,q.s,p.x,p.z);
       // Even descent with rounded crest and sag, instead of following every hill.
       const t=clamp(along/span),fall=t<.15?t*t/.255:t>.85?1-(1-t)*(1-t)/.255:(t-.075)/.85;
       const edge=[-1,0,1].map(k=>r.at(s,k*b.width)).reduce((h,c)=>max(h,visualGround(c.x,c.z)),-Infinity);
       ys.push(along<=0?parent:max(edge,mix(mix(parent,gateDeck,smooth(0,24,along)),footY,fall)))
     }
     Object.assign(b,{viaduct:true,slip:true,pierSpacing:32,wallHeight:1.58,joints:[],profile:{ds,ys},groundEnd:exit?r.length:0,ringEnd:exit?0:r.length,
       gaps:joined.length?[{side:gate.inner,a:joined[0].s-2,b:joined.at(-1).s+.01}]:[]});
     bridges.push(b);r.gate=gate.s;
     const ring=joined.map(p=>wrap(p.ringS-end.q.s+ringway.length*.5,ringway.length)-ringway.length*.5);
     ringway.bridge.gaps.push({side,a:end.q.s+min(...ring)+(e>0?0:0),b:end.q.s+max(...ring)});
     slipRoads.push(r);node.ramps.push(r)
   }
 }
 interchanges.push(node)
}
for(const [name,feeder] of [['Shiosai Süd',southLink],['Kaihama',kaihamaSkyway],['Ostgrat',fujimiSkyway],['Fujimi Nordring',northRamp],['Fujimi',northFeeder],['Yamabiko',nishiNorthLink],['Nishiyama',westRamp],['Shiosai West',shiosaiSkyway]])buildInterchange(name,feeder);
function viaductMergeOpen(b,s,e,side){return !!b.gaps?.length&&[s,(s+e)*.5,e].every(v=>viaductWallFade(b,v)>0&&viaductWallFade(b,v,side)===0)}
function viaductWallFade(b,s,side=0){
 if(side&&b.gaps?.some(g=>g.side===side&&(b.closed?wrap(s-g.a,b.route.length)<=g.b-g.a:s>=g.a&&s<=g.b)))return 0;
 if(b.closed)return 1;
 if(b.slip){const rest=abs(s-b.groundEnd);return smooth(17,31,rest)}
 return smooth(13,29,s-b.start)*smooth(19,36,b.end-s)
}
function bridgeAt(x,z,pad=0){
 let found=null,dist=Infinity;
 for(const b of bridges){
   if(x<b.x0-pad||x>b.x1+pad||z<b.z0-pad||z>b.z1+pad)continue;
   let best=Infinity,s=0,lat=0;
   const key=floor(x/bridgeCell)+':'+floor(z/bridgeCell);
   const candidates=pad<=6?(b.cells.get(key)||[]):b.segments;
   for(const q of candidates){
     const rx=x-q.p.x,rz=z-q.p.z,t=clamp((rx*q.dx+rz*q.dz)*q.inv),d=(rx-q.dx*t)**2+(rz-q.dz*t)**2;
     if(d<best){best=d;s=mix(q.p.s,q.q.s,t);lat=(rz*q.dx-rx*q.dz)*sqrt(q.inv)}
   }
   // Compare distance to the deck edge, so a wide motorway and its slip road
   // each own their half of a shared seam.
   const edge=sqrt(best)-b.width;if(edge<pad&&edge<dist){dist=edge;found={b,s,lat}}
 }
 return found
}
function bridgeDeckHeight(b,s,x,z){
 if(b.profile){
   const p=b.profile,k=clamp((b.closed?wrap(s,b.route.length):s-b.start)/p.ds,0,p.ys.length-1),i=min(p.ys.length-2,floor(k));
   const ground=visualGround(x,z);
   let y=mix(p.ys[i],p.ys[i+1],k-i);
   if(b.closed)return max(ground,y);
   if(b.slip)return max(ground,mix(ground,y,smooth(20,44,abs(s-b.groundEnd))));
   if(b.direct)return max(ground,mix(ground,y,smooth(b.start<1?20:0,b.start<1?46:18,s-b.start)*smooth(b.end>b.route.length-1?20:0,b.end>b.route.length-1?46:18,b.end-s)));
   const first=b.joints?.find(j=>j.s<1);
   if(!first)y=mix(ground,y,smooth(21,132,s-b.start));
   y=mix(ground,y,smooth(21,132,b.end-s));
   for(const j of b.joints||[]){const d=abs(s-j.s),cap=.10*max(0,d-24);y=clamp(y,j.h-cap,j.h+cap)}
   return max(ground,y)
 }
 const t=clamp((s-b.start)/max(1,b.end-b.start)),base=height(x,z);
 const ramp=smooth(0,.17,t)*(1-smooth(.83,1,t)),grade=mix(b.h0,b.h1,t)+b.rise*sin(t*PI)**2;
 return max(base,mix(base,grade,ramp))
}
function bridgeDrivingHeight(x,z,y){
 const j=elevatedInterchanges.some(k=>abs(k.x-x)<36&&abs(k.z-z)<36)?junctionPad(x,z):null;
 if(j?.deckY!=null){const deck=max(visualGround(x,z),j.deckY);return y==null||y>=deck-1.15?deck:null}
 const q=bridgeAt(x,z);if(!q)return null;
 const deck=bridgeDeckHeight(q.b,q.s,x,z);
 return y==null||y>=deck-1.15||deck-height(x,z)<1.20?deck:null
}
function wallScrape(v,nx,nz,normalImpact,dt=1/120){
 const away=v.vx*nx+v.vz*nz,tx=v.vx-away*nx,tz=v.vz-away*nz,tangent=hypot(tx,tz);
 const loss=min(tangent,max(normalImpact*.11,tangent*(1-Math.exp(-.95*dt))));
 const f=tangent>.001?1-loss/tangent:0;
 v.vx=away*nx+tx*f;v.vz=away*nz+tz*f
}
function guardViaduct(v,oldX,oldZ,oldY,dt=1/120){
 // Evaluate both sides of the parapet, including a vehicle approaching
 // from terrain or an adjacent elevated lane. Never pull it onto a deck.
 const from=bridgeAt(oldX,oldZ,5),to=bridgeAt(v.x,v.z,5);
 const b=from?.b?.viaduct?from.b:to?.b?.viaduct?to.b:null;if(!b||!to||to.b!==b)return null;
 const s=to.s,r=b.route,p=r.at(s),a=p.a;
 const j=junctionPad(p.x,p.z,1);if(j?.deckY!=null&&j.roads.has(r))return null;
 const lat=(v.x-p.x)*cos(a)+(v.z-p.z)*sin(a),old=r.at(from?.b===b?from.s:s);
 const before=(oldX-old.x)*cos(old.a)+(oldZ-old.z)*sin(old.a);
 const side=sign(before)||sign(lat)||1,nx=side*cos(a),nz=side*sin(a),fade=viaductWallFade(b,s,side);
 if(fade<.40)return null;
 const half=v.bodyRadius?v.bodyRadius:v.heavyPolice?1.08:isKei(v.id)?.69:.91,axle=v.bodyAxle?v.bodyAxle:v.heavyPolice?1.23:isKei(v.id)?.75:.97;
 const radius=half+abs(sin(v.a-a))*axle;
 const inner=b.width-.48,outer=b.width;
 const wallY=bridgeDeckHeight(b,s,p.x+nx*outer,p.z+nz*outer)+(r.ground?.086:.122)+roadLift(r);
 // The upper deck is not an invisible wall on the ground underneath.
 const bodyLow=min(oldY,v.y),bodyHigh=max(oldY,v.y)+1.16;
 if(bodyHigh<wallY-.06||bodyLow>wallY+b.wallHeight*fade+.18)return null;
 const exterior=abs(before)>b.width-.19;
 const limit=exterior?outer+radius:inner-radius;
 const target=side*lat,overlap=exterior?limit-target:target-limit;
 if(overlap<=0)return exterior?null:b;
 const push=exterior?1:-1;
 v.x+=nx*push*(overlap+.018);v.z+=nz*push*(overlap+.018);
 const normalX=nx*push,normalZ=nz*push,closing=max(0,-(v.vx*normalX+v.vz*normalZ));
 if(closing>0){
   const restitution=clamp((closing-.6)*.008,.025,.12);
   v.vx+=normalX*closing*(1+restitution);v.vz+=normalZ*closing*(1+restitution);
   v.rot*=.85;
   if(closing>3){v.hit=max(v.hit,min(1,closing/22));if(v===player&&typeof registerPlayerImpact==='function')registerPlayerImpact(closing,normalX,normalZ);
   if(v.police&&!v.wreck&&typeof damagePolice==='function')damagePolice(v,closing*(v.heavyPolice?.62:.82),false,{impact:closing,nx:normalX,nz:normalZ})}
 }
 wallScrape(v,normalX,normalZ,closing,dt);
 return b
}
// Height of a road at its own station, independent of roads above or below.
function roadLevel(r,s,x,z){const b=r.bridge;return b&&s>=b.start-.01&&s<=b.end+.01?bridgeDeckHeight(b,s,x,z):height(x,z)}
// No concrete pier may stand on a road that passes beneath the deck.
function pierBlocked(b,mid){
 for(const seg of roadGrid.get(gridKey(mid.x,mid.z))||[]){
   if(seg.r===b.route||seg.r.parent===b.route||seg.r===b.route.parent)continue;
   const t=clamp(((mid.x-seg.p.x)*seg.dx+(mid.z-seg.p.z)*seg.dz)*seg.inv);
   if(hypot(mid.x-seg.p.x-seg.dx*t,mid.z-seg.p.z-seg.dz*t)<seg.r.width*1.13+3.2&&roadLevel(seg.r,mix(seg.p.s,seg.q.s,t),mid.x,mid.z)<bridgeDeckHeight(b,mid.s,mid.x,mid.z)-1.5)return true
 }
 return false
}
function canalAt(x,z){return x>-195&&x<-118&&abs(z-680)<15&&terrainMeshHeight(x,z)<-.85}

// City and forest roundabouts. Keep the original road IDs and event distances,
 // but supply connected clockwise paths for traffic, navigation and rendering.
const roundabouts=[
 {name:'Minato Kreisel',x:0,z:210,inner:8.2,outer:19.4,radius:13.6,style:0},
 {name:'Kōyō Kreisel',x:0,z:327,inner:8.2,outer:19.4,radius:13.6,style:1},
 {name:'Shinmachi Kreisel',x:154,z:327,inner:9,outer:20.2,radius:14.5,style:2},
 {name:'Hafenkreisel',x:0,z:580,inner:8.2,outer:19.4,radius:13.6,style:0},
 {name:'Fujimi Waldkreisel',x:-222,z:-805,inner:7.2,outer:17,radius:12.1,style:1,allowGravel:true}
];
function roundaboutAt(x,z,pad=0){
 for(const q of roundabouts){const dx=x-q.x,dz=z-q.z;if(dx*dx+dz*dz<(q.outer+pad)**2)return q}return null
}
function roundPoint(q,a,r=q.radius){return {x:q.x+cos(a)*r,z:q.z+sin(a)*r,a:angle(a+PI)}}
function roundBezier(a,b,headingA,headingB,t1,t2,n=16){
 const p1={x:a.x+sin(headingA)*t1,z:a.z-cos(headingA)*t1},p2={x:b.x-sin(headingB)*t2,z:b.z+cos(headingB)*t2};
 return Array.from({length:n+1},(_,i)=>{const t=i/n,u=1-t;return {x:u*u*u*a.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*b.x,z:u*u*u*a.z+3*u*u*t*p1.z+3*u*t*t*p2.z+t*t*t*b.z}})
}
function roundPathSamples(points){
 let length=0;
 for(let i=0;i<points.length;i++){
   const p=points[i],a=points[max(0,i-1)],b=points[min(points.length-1,i+1)];
   if(i)length+=dist2(p,points[i-1]);p.d=length;p.a=atan2(b.x-a.x,a.z-b.z)
 }
 return length
}
for(const q of roundabouts){
 q.turns=[];q.arms=[];q.ends=[];
 for(const r of roads){
   if(r.ground&&!q.allowGravel||r.highway||r.circuit)continue;
   let best=Infinity,center=0;
   for(let i=1;i<r.points.length;i++){
     const a=r.points[i-1],b=r.points[i],dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz,t=clamp(((q.x-a.x)*dx+(q.z-a.z)*dz)/l);
     const d=hypot(q.x-a.x-dx*t,q.z-a.z-dz*t);if(d<best){best=d;center=mix(a.s,b.s,t)}
   }
   const reach=q.outer+7.5;if(best>2.2||center<reach||center>r.length-reach)continue;
   for(const dir of [-1,1]){
     const startS=center-dir*reach,endS=center+dir*reach,offset=-dir*min(2.84,r.width*.44);
     const start=r.at(startS,offset),end=r.at(endS,offset),entryA=atan2(start.z-q.z,start.x-q.x)+.49,exitA=atan2(end.z-q.z,end.x-q.x)-.49;
     const entry=roundPoint(q,entryA),exit=roundPoint(q,exitA),sweep=wrap(exitA-entryA,TAU);
     const enter=roundBezier(start,entry,start.a+(dir<0?PI:0),entry.a,6.4,4.8);
     const leave=roundBezier(exit,end,exit.a,end.a+(dir<0?PI:0),4.8,6.4);
     const entryLength=roundPathSamples(enter),ringCount=Math.ceil(sweep*q.radius/.92),arc=Array.from({length:ringCount+1},(_,i)=>roundPoint(q,entryA+sweep*i/ringCount));
     const ringLength=roundPathSamples(arc),points=[...enter,...arc.slice(1),...leave.slice(1)];
     const length=roundPathSamples(points),turn={q,r,dir,startS,endS,span:abs(endS-startS),entryA,exitA,entry,exit,entryLength,ringLength,length,points,enter,leave};
     q.turns.push(turn);q.arms.push(atan2(start.z-q.z,start.x-q.x));(r.roundTurns??=[]).push(turn)
   }
 }
 // Streets that end at the island get their own entry and exit arms.
 for(const r of roads){
   if(r.closed||r.highway||r.circuit||r.ground&&!q.allowGravel)continue;
   for(const tail of [false,true]){
     const tip=r.at(tail?r.length:0);if(hypot(tip.x-q.x,tip.z-q.z)>3)continue;
     const reach=q.outer+7.5,s=tail?r.length-reach:reach,inDir=tail?1:-1,dir=-inDir,lane=min(2.84,r.width*.44);
     const start=r.at(s,-inDir*lane),end=r.at(s,-dir*lane),entryA=atan2(start.z-q.z,start.x-q.x)+.49,exitA=atan2(end.z-q.z,end.x-q.x)-.49;
     const entry=roundPoint(q,entryA),exit=roundPoint(q,exitA);
     const enter=roundBezier(start,entry,start.a+(inDir<0?PI:0),entry.a,6.4,4.8),leave=roundBezier(exit,end,exit.a,end.a+(dir<0?PI:0),4.8,6.4);
     const entryLength=roundPathSamples(enter);roundPathSamples(leave);
     const arm={q,r,inDir,dir,startS:s,endS:s,entryA,exitA,entry,exit,entryLength,enter,leave};
     q.ends.push(arm);q.arms.push(atan2(start.z-q.z,start.x-q.x));(r.roundEnds??=[]).push(arm)
   }
 }
}
function trafficTurnAt(r,s,dir){
 return r.roundTurns?.find(t=>t.dir===dir&&(s-t.startS)*dir>=0&&(t.endS-s)*dir>=0)||null
}
function sampleRoundTurn(t,s){
 const d=clamp((s-t.startS)*t.dir/t.span)*t.length,pts=t.points;
 let lo=0,hi=pts.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(pts[m].d<d)lo=m;else hi=m}
 const a=pts[lo],b=pts[hi],f=clamp((d-a.d)/max(.0001,b.d-a.d));return {x:mix(a.x,b.x,f),z:mix(a.z,b.z,f),a:angle(a.a+angle(b.a-a.a)*f),s,d,turn:t}
}
function trafficPoint(r,s,dir){
 const t=trafficTurnAt(r,s,dir);if(t)return sampleRoundTurn(t,s);
 const p=r.at(s,-dir*laneBase(r));p.a=angle(p.a+(dir<0?PI:0));return p
}
function roundaboutPavement(x,z){
 const q=roundaboutAt(x,z,8);if(!q)return null;
 const d=hypot(x-q.x,z-q.z);if(d<q.outer)return d<q.inner?2:0;
 // Only the flared entry/exit strips outside the annulus need an extra check.
 for(const t of [...q.turns,...q.ends])for(const pts of [t.enter,t.leave])for(let j=1;j<pts.length;j++){
   const p=pts[j-1],r=pts[j],dx=r.x-p.x,dz=r.z-p.z,k=clamp(((x-p.x)*dx+(z-p.z)*dz)/(dx*dx+dz*dz));
   if((x-p.x-dx*k)**2+(z-p.z-dz*k)**2<3.0**2)return 0
 }
 return null
}
function makeTunnel(route,f0,f1,name,style=0){
 const a=route.points.find(p=>p.s>=route.length*f0),b=route.points.find(p=>p.s>=route.length*f1),pts=route.points.filter(p=>p.s>=a.s&&p.s<=b.s);
 return {route,start:a.s,end:b.s,name,style,x0:min(...pts.map(p=>p.x))-route.width-15,x1:max(...pts.map(p=>p.x))+route.width+15,z0:min(...pts.map(p=>p.z))-route.width-15,z1:max(...pts.map(p=>p.z))+route.width+15}
}
const tunnel=makeTunnel(expressway,.315,.65,'Minato-Tunnel',0);
const tunnels=[tunnel,
 makeTunnel(bayHighway,.16,.51,'Kansai Nordtunnel',1),
 makeTunnel(bayHighway,.77,.88,'Kansai Südtunnel',1),
 makeTunnel(circuitLink,.39,.81,'Osaka Zufahrtstunnel',0),
 makeTunnel(eastExpress,.22,.465,'Shinmachi-Tunnel',1),
 makeTunnel(northRoad,.72,.86,'Fujimi-Tunnel',2),
 makeTunnel(pass,.145,.225,'Sakura Bergtunnel',2)
];
const nearTunnelBounds=(x,z,r=0)=>tunnels.some(t=>x>=t.x0-r&&x<=t.x1+r&&z>=t.z0-r&&z<=t.z1+r);
const shelters=[{name:'Kaihama Rastplatz',...coastRoad.at(coastRoad.length*.19,13.5),w:6,l:10},{name:'Osaka Boxendach',...osakaCircuit.at(osakaCircuit.length*.12,16),w:6.5,l:15},{name:'Minato Service',...eastExpress.at(eastExpress.length*.43,17.5),w:7,l:12}];
function tunnelAt(x,z){
 if(!nearTunnelBounds(x,z))return 0;
 const n=nearest(x,z);if(!n.r||n.d>n.r.width+1)return 0;
 for(const t of tunnels)if(n.r===t.route&&n.s>t.start-9&&n.s<t.end+9)return smooth(t.start-9,t.start+12,n.s)*(1-smooth(t.end-12,t.end+9,n.s));
 return 0
}
function underShelter(x,z){return shelters.some(o=>{const q=localAt(o,x,z);return abs(q.s)<o.w-.55&&abs(q.f)<o.l-.55})||paintShops.some(o=>dist2(o,{x,z})<4.3)||washShops.some(o=>{const q=localAt(o,x,z);return abs(q.s)<4.5&&abs(q.f)<9.8})||repairShops.some(o=>{const q=localAt(o,x,z);return abs(q.s)<o.w-.4&&abs(q.f)<o.l-.4})}
function overheadCover(x,z,y=height(x,z)){const span=bridgeAt(x,z);return tunnelAt(x,z)>.75||underShelter(x,z)||!!parkingCover(x,z,y)||!!(span?.b.viaduct&&bridgeDeckHeight(span.b,span.s,x,z)-y>3.1)}

const speedTraps=[
 {road:boulevard,fraction:.52,target:110,name:'Minato Radar'},
 {road:bayHighway,fraction:.64,target:200,name:'Bayshore Radar'},
 {road:northRoad,fraction:.33,target:130,name:'Fujimi Radar'},
 {road:eastExpress,fraction:.52,target:180,name:'Shinmachi Radar'},
 {road:coastRoad,fraction:.22,target:140,name:'Kaihama Radar'},
 {road:pass,fraction:.40,target:125,name:'Sakura Radar'}
].map((t,i)=>({...t,id:'speed:'+i,p:t.road.at(t.road.length*t.fraction)}));
const spiritRoadPoint=gravel.at(gravel.length*.41);
const spiritGrove={name:'Kitsune Waldschrein · Yūrei',p:spiritRoadPoint};
const fireflyRoadPoint=gravel.at(gravel.length*.57);
const fireflyGrove={name:'Hotaru-Tal · Glühwürmchen',x:fireflyRoadPoint.x+cos(fireflyRoadPoint.a)*19,z:fireflyRoadPoint.z+sin(fireflyRoadPoint.a)*19,r:34};
const landmarks=[
 {id:'market',name:'Minato Nachtmarkt',p:boulevard.at(655),side:1,type:'market',reward:350},
 {id:'view',name:'Fujimi Aussichtspunkt',p:northRoad.at(northRoad.length*.48),side:1,type:'view',reward:400},
 {id:'port',name:'Shiosai Containerhafen',p:harborRoad.at(harborRoad.length*.53),side:-1,type:'harbor',reward:350},
 {id:'meet',name:'Kaihama Tuning-Treff',p:coastRoad.at(coastRoad.length*.48),side:1,type:'meet',reward:350},
 {id:'express',name:'Minato Expressway',p:expressway.at(expressway.length*.71),side:1,type:'view',reward:350},
 {id:'touge',name:'Yamabiko Tōge',p:touge.at(touge.length*.59),side:1,type:'view',reward:450},
 {id:'shrine',name:spiritGrove.name,p:spiritRoadPoint,side:1,type:'shrine',reward:400},
 {id:'osaka',name:'Osaka Circuit',p:osakaCircuit.at(osakaCircuit.length*.22),side:1,type:'circuit',reward:550},
 {id:'bayshore',name:'Kansai Bayshore',p:bayHighway.at(bayHighway.length*.72),side:-1,type:'view',reward:400},
 {id:'airport',name:airport.name,p:airportAccess.at(airportAccess.length),side:0,type:'airport',reward:500},
 {id:'momiji',name:'Momiji · Jahreszeitenwald',p:hoshimiTrail.at(hoshimiTrail.length*.48),side:0,type:'leaves',reward:400},
 {id:'snowbasin',name:'Yuki-Tal · Tiefschnee',p:fujimiTrail.at(fujimiTrail.length*.66),side:0,type:'leaves',reward:350},
 {id:'crimson',name:'Kurenai · Roter Ahornwald',p:touge.at(touge.length*.47),side:0,type:'leaves',reward:350},
 {id:'dunes',name:'Suna · Küstendünen',p:coastRoad.at(coastRoad.length*.46),side:0,type:'leaves',reward:350},
 {id:'hotaru',name:fireflyGrove.name,p:fireflyRoadPoint,side:0,type:'fireflies',reward:350},
 {id:'meet-minato',name:'Minato Night Meet',p:boulevard.at(260),side:-1,type:'meet',reward:350},
 {id:'meet-shiosai',name:'Shiosai Hafen-Meet',p:harborRoad.at(715),side:-1,type:'meet',reward:350},
 {id:'yuki-rally',name:'Yuki · Tannenwald-Rallye',p:yukiRally.at(yukiRally.length*.44),side:0,type:'leaves',reward:450},
 ...[...skyways,...newRoads].map((r,i)=>({id:'skyway-'+i,name:r.title,p:r.at(r.length*.52),side:0,type:'skyway',reward:450})),
 ...speedTraps.map(t=>({id:t.id,name:t.name,p:t.p,side:0,type:'speed',reward:0}))
].map(o=>({...o,x:o.p.x+cos(o.p.a)*o.side*24,z:o.p.z+sin(o.p.a)*o.side*24,a:o.p.a+(o.side>0?-PI/2:PI/2)}));
const spiritShrine=landmarks.find(p=>p.id==='shrine');
// Directional stunt courses are set back from traffic lanes. Each has
// a runway, a shaped launch and a broad unobstructed landing area.
const ramps=[
 {name:'Minato Sprung',x:-315,z:348,a:0,l:12,w:4,h:2.7,kind:'urban',runup:41,landing:125},
 {name:'Kaihama Sprung',x:712,z:362,a:.694,l:16,w:4.6,h:4,kind:'track',runup:55,landing:136},
 {name:'Waldsprung',x:-605,z:-250,a:.6,l:14,w:4.1,h:3.6,kind:'dirt',runup:46,landing:130},
 {name:'Minato Baustellensprung',x:-375,z:503,a:.807,l:15,w:4.8,h:3.8,kind:'urban',runup:55,landing:132},
 {name:'Kaihama Coastal Flight',x:691,z:462,a:-2.394,l:19,w:4.7,h:5.0,kind:'track',runup:55,landing:138},
 {name:'Kaihama Long Jump',x:764,z:750,a:-3.113,l:21,w:5.4,h:5.6,kind:'track',runup:55,landing:138},
 {name:'Kitsune Rallye-Kuppe',x:-587,z:-32,a:-2.558,l:17,w:5.2,h:3.7,kind:'dirt',runup:55,landing:130},
 {name:'Yamabiko Waldschanze',x:-753,z:-617,a:.693,l:16,w:4.4,h:4.1,kind:'dirt',runup:55,landing:133},
 {name:'Shiosai Container-Sprung',x:-425,z:778,a:.155,l:18,w:4.8,h:4.8,kind:'urban',runup:55,landing:135},
 {name:'Shiosai Speed Jump',x:-225,z:776,a:.204,l:22,w:5.5,h:5.8,kind:'track',runup:55,landing:138},
 {name:'Osaka Stunt Line',x:816,z:-788,a:-2.55,l:19,w:5.6,h:4.9,kind:'track',runup:55,landing:133},
 {name:'Ostgrat Abflug',x:817,z:-138,a:.318,l:16,w:4.5,h:4.0,kind:'dirt',runup:55,landing:133}
];
function rampPoint(r,f,side=0){return {x:r.x+sin(r.a)*f+cos(r.a)*side,z:r.z-cos(r.a)*f+sin(r.a)*side,a:r.a}}
function rampApproach(r){return {...rampPoint(r,-36),ramp:r.name}}
function rampRise(r,f){const t=clamp(f/r.l);return r.h*t*(.72+.28*t)}
function rampSlope(r,f){return r.h/r.l*(.72+.56*clamp(f/r.l))}
function rampSide(r,side){return r.kind==='dirt'?1-smooth(r.w,r.w+2.6,abs(side)):abs(side)<r.w?1:0}
function stuntWidth(r,f){
 if(f<0)return r.w+1.5+2*(1-smooth(-r.runup,-r.runup+12,f));
 return r.w+1.5+4*smooth(r.l-1,r.l+27,f)
}
function stuntStrip(x,z){
 for(const r of ramps){
   if(abs(x-r.x)>r.l+r.landing+12||abs(z-r.z)>r.l+r.landing+12)continue;
   const p=localAt(r,x,z);
   if(p.f>=(r.name==='Ostgrat Abflug'?-30:-r.runup)&&p.f<=r.l+r.landing&&abs(p.s)<stuntWidth(r,p.f))return {r,...p}
 }
 return null
}
const paintShops=[
 {name:'Minato Paint',x:-117,z:234,a:0},
 {name:'Kitsune Garage',x:-442,z:102,a:0},
 {name:'Kaihama Customs',x:684,z:337,a:-PI/2}
];
const washShops=[],fuelStations=[],repairShops=[];
function fuelAt(x,z,pad=0){
 return fuelStations.find(p=>{const q=localAt(p,x,z);return abs(q.s)<p.w+pad&&abs(q.f)<p.l+pad})||null
}
function planFuelStations(){
 fuelStations.length=0;
 for(const [name,road,frac] of [['Minato Fuel',boulevard,.72],['Kitsune Service',gravel,.25],['Kaihama Fuel',coastRoad,.21],['Shiosai Fuel',dock,.70],['Fujimi Service',pass,.65]]){
   let found;
   for(const delta of [0,32,-32,64,-64,96,-96,128,-128,160,-160,192,-192]){
    for(const side of [-1,1]){
     const s=clamp(road.length*frac+delta,32,road.length-32),q=road.at(s,side*(road.width+14.5));
     let clear=true,lo=Infinity,hi=-Infinity;
     for(const f of [-12,0,12])for(const lateral of [-10,0,10]){
       const x=q.x+sin(q.a)*f+cos(q.a)*lateral,z=q.z-cos(q.a)*f+sin(q.a)*lateral,h=height(x,z),n=nearest(x,z);
       if(reservedLand(x,z,2)||stuntStrip(x,z)||bridgeAt(x,z,7)||n.r&&n.d<n.r.width+1.25||abs(x)>995||abs(z)>995)clear=false;
       lo=min(lo,h);hi=max(hi,h)
     }
     if(clear&&hi-lo<2.6){found={...q,name,w:10.2,l:12.5,road,roadS:s,roadSide:side};break}
    }
    if(found)break
   }
   if(found)fuelStations.push(found)
 }
 return fuelStations
}
function planWashShops(){
 washShops.length=0;
 for(const [name,road,fraction] of [['Minato Aqua Wash',boulevard,.32],['Kaihama Jet Wash',coastRoad,.62],['Kitsune Wash',northRoad,.48],['Hafen Waschpark',dock,.44]]){
   let found=null;
   for(const delta of [0,34,-34,68,-68,102,-102,136,-136]){
     for(const side of [-1,1]){
       const s=clamp(road.length*fraction+delta,25,road.length-25),q=road.at(s,side*(road.width+5.8));
       let clear=true,lo=Infinity,hi=-Infinity;
       for(const f of [-11,0,11])for(const lateral of [-4.5,0,4.5]){
         const x=q.x+sin(q.a)*f+cos(q.a)*lateral,z=q.z-cos(q.a)*f+sin(q.a)*lateral,h=height(x,z),n=nearest(x,z);
         if(reservedLand(x,z,1.3)||stuntStrip(x,z)||bridgeAt(x,z,4)||n.r&&n.d<n.r.width+.3||abs(x)>1000||abs(z)>1000)clear=false;
         lo=min(lo,h);hi=max(hi,h)
       }
       if(clear&&hi-lo<2.0){found={...q,name,w:4.6,l:10.6,road,roadS:s,roadSide:side};break}
     }
     if(found)break
   }
   if(found)washShops.push(found)
 }
 return washShops
}
const requestedWorkshops=[['Osaka Pit Service',854.6,-859.7],['Minato West Service',-777.8,242.4],['Sakura-Pass Service',514.4,-196.9],['Fujimi Nordring Service',1007.4,-1380.9],['Yamabiko Service',-781,-465.6]];
function planRepairShops(){
 repairShops.length=0;
 for(const [name,road,frac] of [['Minato Auto Service',boulevard,.42],['Shiosai Pit Service',harborRoad,.62],['Kaihama Speed Service',coastRoad,.81],['Fujimi Rally Service',northRoad,.08]]){
   let found=null;
   for(const delta of [0,35,-35,70,-70,105,-105,140,-140,175,-175,210,-210]){
     for(const side of [-1,1]){
       const s=clamp(road.length*frac+delta,28,road.length-28),p=road.at(s,side*(road.width+10.5));
       let clear=true,lo=Infinity,hi=-Infinity;
       for(const f of [-12,0,12])for(const lateral of [-5.5,0,5.5]){
         const q=rampPoint(p,f,lateral),h=height(q.x,q.z),n=nearest(q.x,q.z);
         if(reservedLand(q.x,q.z,3.0)||stuntStrip(q.x,q.z)||n.r&&n.d<n.r.width+1||abs(q.x)>1000||abs(q.z)>1000)clear=false;
         lo=min(lo,h);hi=max(hi,h)
       }
       if(clear&&hi-lo<1.75){found={...p,name,w:5.1,l:10.5,road,roadS:s};break}
     }
     if(found)break
   }
   if(found)repairShops.push(found)
 }
 // Player-requested sites: closest suitable frontage to the reported point.
 for(const [name,x,z] of requestedWorkshops){
   const near=nearest(x,z,-1,true);let best=null;
   for(let delta=-170;delta<=170;delta+=6)for(const side of [-1,1])for(const back of [10.5,13,16]){
     const s=near.r.closed?wrap(near.s+delta,near.r.length):near.s+delta;if(!near.r.closed&&(s<28||s>near.r.length-28))continue;
     const p=near.r.at(s,side*(near.r.width+back));let clear=true,lo=Infinity,hi=-Infinity;
     for(const f of [-12,0,12])for(const lateral of [-5.5,0,5.5]){
       const q=rampPoint(p,f,lateral),h=height(q.x,q.z),n=nearest(q.x,q.z);
       if(reservedLand(q.x,q.z,2)||stuntStrip(q.x,q.z)||n.r&&n.d<n.r.width+1||max(abs(q.x),abs(q.z))>1420)clear=false;
       lo=min(lo,h);hi=max(hi,h)
     }
     if(!clear)continue;
     const score=hypot(p.x-x,p.z-z)+(hi-lo)*30;
     if(!best||score<best.score)best={...p,name,w:5.1,l:10.5,road:near.r,roadS:s,score,rise:hi-lo}
   }
   if(best)repairShops.push(best)
 }
 return repairShops
}
// Drive-in buildings with a roller door at both ends. len is the distance of the
// doors from the centre, half the clear width between the walls.
const garageSpec={repair:{len:10.1,half:4.35,door:4.3},paint:{len:7.35,half:6.05,door:3.9}};
const garages=()=>[...repairShops,...paintShops];
const garageType=s=>paintShops.includes(s)?'paint':'repair';
// Walls block cars. Doors use the same solids and switch them off when open.
function registerGarage(s,y){
 const type=garageType(s),{len,half,door}=garageSpec[type],wall=(lat,f,w,l)=>Object.assign(addLayerSolid(s,lat,f,w,l,height(s.x,s.z)-4,y+4.6,false,true),{garage:s});
 for(const side of [-1,1]){wall(side*(half+.30),0,.28,len+.1);if(half-door>.3)for(const end of [-1,1])wall(side*(door+half)/2,end*len,(half-door)/2,.16)}
 s.baseY=y;s.phase='idle';s.clock=0;s.unseen=1;s.leaving=false;
 s.doors=[-1,1].map(end=>{const q=rampPoint(s,end*len,0),solid=wall(0,end*len,door,.14);return {end,f:end*len,x:q.x,z:q.z,open:0,want:0,solid,ground:min(...[-3.5,0,3.5].map(l=>{const p=rampPoint(s,end*len,l);return visualGround(p.x,p.z)}))}})
}
function garageInside(s,v,margin=0){const q=localAt(s,v.x,v.z),g=garageSpec[garageType(s)];return abs(q.s)<g.half+.2&&abs(q.f)<g.len-margin&&abs(v.y-driveHeight(v.x,v.z))<1.6?q:null}
function repairAt(v){
 return repairShops.find(p=>{const q=localAt(p,v.x,v.z);return abs(q.s)<3.45&&abs(q.f)<9.6&&abs(v.y-driveHeight(v.x,v.z))<1.3})
}
function washAt(v){
 return washShops.find(o=>{const q=localAt(o,v.x,v.z);return abs(q.s)<4.2&&abs(q.f)<9.6&&abs(v.y-driveHeight(v.x,v.z))<1.8})
}
function vehicleCondition(v,dt){
 const station=fuelAt(v.x,v.z);
 if(station&&v.speed<1.2&&v===player){v.nitro=min(v.spec.nitro,v.nitro+dt*44);v.refueling=true}else v.refueling=false;
 const speed=max(0,v.speed||0),wash=washAt(v),creek=creekAt(v.x,v.z),inWater=lakeAt(v.x,v.z)||!!(creek&&creek.fade>.18&&creek.d<creek.width);
 const shower=(typeof weatherState!=='undefined'?weatherState.rain||0:0),roadWet=(typeof weatherState!=='undefined'?weatherState.wet||0:0);
 const covered=overheadCover(v.x,v.z,v.y),rain=covered?0:shower;
 let dirt=clamp(v.dirt||0),wet=clamp(v.bodyWet||0);
 const speedFactor=clamp(speed/15),off=v.ground===2?1:v.ground===1?.65:0;
 // One pass is enough at any speed: the programme runs on after the exit.
 if(wash)v.washTime=.85;else v.washTime=max(0,(v.washTime||0)-dt);
 if(v.washTime>0){wet=expTo(wet,1,9,dt);dirt=max(0,dirt-dt*2.4)}
 else if(inWater){wet=expTo(wet,1,7,dt);dirt=max(0,dirt-dt*.43)}
 else{
   wet=expTo(wet,max(rain,roadWet*speedFactor*.46),rain>.05?.65:.12,dt);
   dirt=clamp(dirt+dt*(off*speedFactor*(.020+roadWet*.039)+speedFactor*(1-off)*roadWet*.0065-rain*(off<.4?.018:.0048)-(!rain&&speed<.2?.00008:0)))
 }
 v.dirt=dirt;v.bodyWet=wet;v.washing=v.washTime>0;if(wash)v.washer=wash;return v.washing?v.washer:null
}
function serviceVehicle(v,kind){
 if(!v)return false;
 if(kind==='clean'){v.dirt=0;v.bodyWet=0;return true}
 if(kind==='repair'){v.damage=v.frontDamage=v.rearDamage=v.leftDamage=v.rightDamage=v.steerDamage=0;return true}
 return false
}
function localAt(obj,x,z){
 const dx=x-obj.x,dz=z-obj.z;return {f:dx*sin(obj.a)-dz*cos(obj.a),s:dx*cos(obj.a)+dz*sin(obj.a)}
}
// Two driveable levels. Reference altitude keeps vehicles on their own level.
const parkingHouses=[
 {id:'minato-p',name:'Minato Parkhaus',x:-188,z:380,a:PI,color:'3460a0',width:24},
 {id:'shiosai-p',name:'Shiosai Parkhaus',x:-68,z:636,a:PI,color:'b27040'},
 {id:'kaihama-p',name:'Kaihama Parkhaus',x:800,z:800,a:PI,color:'437d79'}
].map(p=>{
 let top=-Infinity;
 for(let s of [-(p.width||15),0,p.width||15])for(let f=-14;f<=26;f+=5){const q=rampPoint(p,f,s);top=max(top,visualGround(q.x,q.z))}
 return {...p,top:top+4.8,w:p.width||15,start:-40,entry:-14,end:25,rampW:5.0,lip:2.1}
});
const hideWalls=[];
function parkingApproach(p){return {...rampPoint(p,p.start-3),parking:p.id}}
function parkingLip(p,f,s){const t=clamp((f-(p.end-8))/8);return abs(s)<4.65?p.lip*t*t*(.55+.45*t):0}
function parkingRampHeight(p,x,z,f){
 const t=clamp((f-p.start)/(p.entry-p.start));
 return mix(height(x,z),p.top,t*t*(3-2*t))
}
function parkingAt(x,z){
 for(const p of parkingHouses){
   if(abs(x-p.x)>54||abs(z-p.z)>54)continue;
   const q=localAt(p,x,z);
   if(abs(q.s)<=p.w&&q.f>=p.entry&&q.f<=p.end||abs(q.s)<=p.rampW&&q.f>=p.start&&q.f<p.entry)return {p,...q}
 }
 return null
}
function parkingSurface(x,z,y){
 if(!Number.isFinite(y))return null;
 const q=parkingAt(x,z);if(!q)return null;
 const {p,f,s}=q;
 if(f<p.entry){
   const h=parkingRampHeight(p,x,z,f);
   return y>=h-.72?{...q,h,kind:'ramp'}:null
 }
 const h=p.top+parkingLip(p,f,s);
 if(y>=p.top-.82)return {...q,h,kind:'roof'};
 return null
}
function parkingCover(x,z,y=height(x,z)){
 const q=parkingAt(x,z);
 return q&&q.f>=q.p.entry&&y<q.p.top-1.0?q.p:null
}
function concealmentAt(x,z,y=height(x,z)){
 if(parkingCover(x,z,y))return true;
 return hideWalls.some(w=>{if(abs(x-w.x)>20||abs(z-w.z)>20)return false;const q=localAt(w,x,z);return abs(q.f)<w.l-1&&q.s>1.5&&q.s<11&&y<height(x,z)+2.6})
}
function parkingReserved(x,z,r=0){
 for(const p of parkingHouses){
   if(abs(x-p.x)>160+r||abs(z-p.z)>160+r)continue;
   const q=localAt(p,x,z);
   if(q.f>=p.start-8-r&&q.f<=p.entry+2&&abs(q.s)<p.rampW+5+r||
      q.f>=p.entry-5-r&&q.f<=p.end+5+r&&abs(q.s)<p.w+4+r||
      q.f>=p.end-3-r&&q.f<=p.end+120+r&&abs(q.s)<10+r)return true
 }
 return hideWalls.some(w=>{
   if(abs(x-w.x)>32+r||abs(z-w.z)>32+r)return false;
   const q=localAt(w,x,z);return abs(q.f)<w.l+3+r&&q.s>-4-r&&q.s<13+r
 })
}
function rampSurface(x,z){
 for(const r of ramps){
   if(abs(x-r.x)>r.l+r.w+3||abs(z-r.z)>r.l+r.w+3)continue;
   const p=localAt(r,x,z),side=rampSide(r,p.s);
   if(side>0&&p.f>=0&&p.f<=r.l)return {r,h:rampRise(r,p.f)*side,f:p.f,side}

 }
 return null
}
function driveHeight(x,z,y){const deck=parkingSurface(x,z,y);if(deck)return deck.h;const bridge=bridgeDrivingHeight(x,z,y);if(bridge!=null)return bridge;const q=roundaboutAt(x,z);return height(x,z)+(rampSurface(x,z)?.h||0)+(q?smooth(-.25,.55,q.inner-hypot(x-q.x,z-q.z))*.20:0)+snowContactLift(x,z)}
function reservedLand(x,z,r=0){
 if(bridgeAt(x,z,r+1.4)||x>-195-r&&x<-118+r&&abs(z-680)<14+r)return true;
 if(abs(x-fujiLake.x)<34+r&&abs(z-fujiLake.z)<29+r&&lakeMetric(x,z)<1+(r+1)/min(fujiLake.rx,fujiLake.rz))return true;
 const creek=creekAt(x,z);if(creek&&creek.fade>.12&&creek.d<creek.width+r+.60)return true;
 if(airportReserved(x,z,r))return true;
 if(accessAt(x,z,r+1.2))return true;
 if(parkingReserved(x,z,r))return true;
 if(roundaboutAt(x,z,r+6)||junctionPad(x,z,r+1))return true;
 // Keep tall vegetation and scenery out of the tunnel shell and its approach.
 if(nearTunnelBounds(x,z,r)){
   const n=nearest(x,z);if(n.r&&tunnels.some(t=>n.r===t.route&&n.s>t.start-12-r&&n.s<t.end+12+r&&n.d<t.route.width+10+r))return true
 }
 if(shelters.some(o=>{const q=localAt(o,x,z);return abs(q.s)<o.w+3+r&&abs(q.f)<o.l+4+r}))return true;
 return !!fuelAt(x,z,r+2)||landmarks.some(s=>s.type!=='leaves'&&s.type!=='speed'&&s.type!=='fireflies'&&hypot(s.x-x,s.z-z)<19+r)||paintShops.some(s=>abs(s.x-x)<13+r&&abs(s.z-z)<13+r)||washShops.some(s=>abs(s.x-x)<13+r&&abs(s.z-z)<13+r)||repairShops.some(o=>{const q=localAt(o,x,z);return abs(q.s)<o.w+3+r&&abs(q.f)<o.l+4+r})||
  ramps.some(s=>{if(abs(x-s.x)>s.l+s.landing+18+r||abs(z-s.z)>s.l+s.landing+18+r)return false;const d=localAt(s,x,z);return abs(d.s)<stuntWidth(s,d.f)+4+r&&d.f>-s.runup-5-r&&d.f<s.l+s.landing+10+r})
}

const roadGrid=new Map(),solidGrid=new Map(),solids=[];
const gridKey=(x,z)=>floor(x/40)+floor(z/40)*200;
function indexRect(grid,item,x0,z0,x1,z1) {
  for(let i=floor(x0/40);i<=floor(x1/40);i++)for(let j=floor(z0/40);j<=floor(z1/40);j++){
    const k=i+j*200;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(item)
  }
}
const accessPaths=[],accessGrid=new Map();
function accessAt(x,z,pad=0){
 for(const seg of accessGrid.get(gridKey(x,z))||[]){
   const t=clamp(((x-seg.a.x)*seg.dx+(z-seg.a.z)*seg.dz)*seg.inv);
   if(hypot(x-seg.a.x-seg.dx*t,z-seg.a.z-seg.dz*t)<=seg.width+pad)return seg
 }return null
}
function addAccess(name,nodes,width=3.5,ground=0){
 const pts=nodes.map(p=>Array.isArray(p)?p:[p.x,p.z]),r=new Route(-1,name,pts,width,ground,false);
 accessPaths.push(r);
 for(let i=1;i<r.points.length;i++){
   const a=r.points[i-1],b=r.points[i],dx=b.x-a.x,dz=b.z-a.z,d=dx*dx+dz*dz;if(d<.0001)continue;
   const seg={a,b,dx,dz,inv:1/d,width,ground,r};indexRect(accessGrid,seg,min(a.x,b.x)-width-6,min(a.z,b.z)-width-6,max(a.x,b.x)+width+6,max(a.z,b.z)+width+6)
 }
 return r
}
function connectAccess(name,approach,direction,length,width,ground=0,preferred=null){
 const end={x:approach.x+sin(direction)*length,z:approach.z-cos(direction)*length};
 const n=preferred?{r:preferred,s:nearestAccessS(preferred,end)}:nearest(end.x,end.z,-1,true);if(!n.r)return;
 const road=n.r.at(n.s),middle={x:mix(end.x,road.x,.45),z:mix(end.z,road.z,.45)};
 if(dist2(approach,road)<3)return;
 return addAccess(name,[approach,end,middle,road].filter((p,i,arr)=>!i||dist2(p,arr[i-1])>1),width,ground)
}
function nearestAccessS(r,p){let best=Infinity,s=0;for(const q of r.points){const d=dist2(q,p);if(d<best){best=d;s=q.s}}return s}
function serviceAccess(p,dir,lateral,length,width){
 const r=p.road;if(!r)return;
 const start=rampPoint(p,dir*length,lateral);
 const s=clamp(p.roadS+dir*(length+23),3,r.length-3),join=r.at(s);
 const headingA=p.a+(dir<0?PI:0),headingB=join.a+(dir<0?PI:0);
 // Curve starts with the aisle direction and merges along the road, not
 // directly into a diagonal wall or a fuel pump.
 const handle=min(12,dist2(start,join)*.32);
 const samples=roundBezier(start,join,headingA,headingB,handle,handle,10);
 return addAccess(p.name+' · '+(dir>0?'Ausfahrt':'Einfahrt'),samples.filter((q,i)=>i%2===0),width,0)
}
function prepareAccessPaths(){
 accessPaths.length=0;accessGrid.clear();
 for(const p of fuelStations)for(const dir of [-1,1])serviceAccess(p,dir,-3.45,p.l,3.15);
 for(const p of washShops)for(const dir of [-1,1])serviceAccess(p,dir,0,p.l+1,3.25);
 for(const p of repairShops)for(const dir of [-1,1]){
   const start=rampPoint(p,dir*(p.l+.5)),end=rampPoint(p,dir*(p.l+4.5)),road=p.road.at(clamp(p.roadS+dir*(p.l+15),0,p.road.length));
   addAccess(p.name+' Einfahrt',[start,end,road],3.7)
 }
 for(const p of paintShops)for(const dir of [-1,1]){
   const start=rampPoint(p,dir*8.1);connectAccess(p.name+' Zufahrt',start,p.a+(dir<0?PI:0),5.5,4.0)
 }
 for(const p of parkingHouses){
   const start=rampPoint(p,p.start+1);
   if(p.id==='kaihama-p'){const join=coastRoad.at(nearestAccessS(coastRoad,{x:823,z:649}));addAccess(p.name+' Zufahrt',[start,{x:800,z:741},{x:816,z:713},{x:823,z:684},join],4.5)}
   else connectAccess(p.name+' Zufahrt',start,p.a+PI,7,4.5)
 }
 for(const p of shelters){
   const start=rampPoint(p,-p.l+1);connectAccess(p.name+' Zufahrt',start,p.a+PI,4.5,4.5)
 }
 // Exact reported jump entrances and the isolated approach at the Minato landing.
 const targets=[['Kaihama Sprung',681,396],['Kaihama Coastal Flight',732,430],['Kitsune Rallye-Kuppe',-565,-71],['Shiosai Speed Jump',-233,823],['Minato Baustellensprung',-411,537]];
 for(const [name,x,z] of targets){const r=ramps.find(p=>p.name===name),q=localAt(r,x,z);let f=clamp(q.f,-r.runup+1,-6);if(name==='Minato Sprung')f=clamp(q.f,-r.runup+1,r.l+r.landing-5);
   const a=rampPoint(r,f),n=nearest(x,z,-1,true);if(!n.r)continue;const b=n.r.at(n.s);if(dist2(a,b)>3)addAccess(name+' · Anfahrt',[b,{x,z},a].filter((p,i,arr)=>!i||dist2(p,arr[i-1])>1),4.1,r.kind==='dirt'?1:0)
 }
 // Widen the Ostgrat launch approach with one curved, paved apron.
 const ost=ramps.find(r=>r.name==='Ostgrat Abflug'),ostStart=rampPoint(ost,-30),ostMouth=expressLink.at(nearestAccessS(expressLink,rampPoint(ost,-59)));
 const ostCurve=roundBezier(ostMouth,ostStart,ostMouth.a,ost.a,5.5,9,12);
 addAccess('Ostgrat Abflug · Anfahrt',ostCurve.filter((q,i)=>i%2===0),5.6,0);
 const q=pass.at(nearestAccessS(pass,{x:-265,z:396})),r=ramps.find(p=>p.name==='Minato Baustellensprung'),end=rampPoint(r,r.l+r.landing-5);addAccess('Minato Landestrecke',[q,{x:-265,z:396},end],4.5);
 // Plaza entrance and road junctions flagged by the player.
 for(const [name,x,z,ex,ez,width] of [['Shiosai Airport-Knoten',-153,812,-165,812,5],['Minato Hafen-Knoten',-434,217,-410,210,5],['Tempelweg Kurve',-375,-97,-375,-96,3.8],['Hafenring Kreuzung',-411,537,-427,535,5]]){
   const n=nearest(x,z,-1,true);if(!n.r)continue;let b=n.r.at(n.s),a={x:ex,z:ez};if(dist2(a,b)>2.5)addAccess(name,[b,{x,z},a].filter((p,i,arr)=>!i||dist2(p,arr[i-1])>1),width,n.r.ground?1:0)
 }
}
const roadSegments=[];
for(const r of roads){
  for(let i=1;i<r.points.length;i++){
    let p=r.points[i-1],q=r.points[i],dx=q.x-p.x,dz=q.z-p.z;
    let seg={r,p,q,dx,dz,inv:1/(dx*dx+dz*dz)};
    roadSegments.push(seg);indexRect(roadGrid,seg,min(p.x,q.x)-28,min(p.z,q.z)-28,max(p.x,q.x)+28,max(p.z,q.z)+28);
  }
}
function nearest(x,z,exclude=-1,far=false) {
  let best=Infinity,s=0,r=null,lat=0,segment=null;
  for(let seg of (far?roadSegments:roadGrid.get(gridKey(x,z))||[])){
    if(seg.r.id===exclude)continue;
    const {p,q,dx,dz,inv}=seg,rx=x-p.x,rz=z-p.z,t=clamp((rx*dx+rz*dz)*inv);
    const d2=(rx-dx*t)**2+(rz-dz*t)**2;
    if(d2<best){best=d2;s=mix(p.s,q.s,t);r=seg.r;segment=seg;lat=(rz*dx-rx*dz)*sqrt(inv)}
  }
  return {s,r,d:sqrt(best),lat,segment};
}
// Shared snow depth field: deep, soft snow off road; packed tracks on
// the forest course and ploughed asphalt. Stable across worker/main thread.
function snowBaseDepthAt(x,z,n=null){
 const w=biomeWeight(snowBasin,x,z);if(w<.005)return 0;
 if(underShelter(x,z)||fuelAt(x,z)||parkingAt(x,z)||accessAt(x,z)||landmarkPad(x,z)||nearTunnelBounds(x,z)&&tunnelAt(x,z)>.35)return 0;
 const drift=.76+.31*(.5+.5*sin(x*.089+cos(z*.064)*2))+.28*(.5+.5*cos(z*.132+x*.035));
 n=n||nearest(x,z);
 if(!n.r)return w*drift;
 // Packed snow across the complete physical ribbon and the whole fillet.
 // Deep powder starts OUTSIDE the roadway, with a broader feather so the
 // shared two-metre lattice cannot drag road vertices up into the bank.
 const width=n.r.width*(n.r.ground?1.13:1.09),j=junctionPad(x,z,9);
 const jd=j?junctionBoundary(j,x,z).distance:-Infinity;
 const distance=min(n.d-width,-jd),edge=smooth(.9,7.8,distance);
 const rut=1-smooth(.26,.85,abs(abs(n.lat)-.86));
 const roadDepth=n.r.ground?.20-.065*rut:.065;
 const lane=j?mix(roadDepth,j.allDirt?.19:.075,smooth(-4,1,jd)):roadDepth;
 return w*mix(lane,drift,edge)
}
// One continuous snow displacement field shared by the owned terrain/road
// surface, driving contacts and decals. No separately rendered snow layer.
// Quantise the lattice nodes to centimetres (also used by the vertex shader).
const SNOW_SKIN_STEP=2,snowDepthGrid=new Map();
function snowNode(x,z){
 const key=x+','+z;let d=snowDepthGrid.get(key);
 if(d===undefined){d=round(snowBaseDepthAt(x,z)*100)*.01;snowDepthGrid.set(key,d)}
 return d
}
function snowDepthAt(x,z){
 if(abs(x-snowBasin.x)>snowBasin.rx+2||abs(z-snowBasin.z)>snowBasin.rz+2)return 0;
 const k=SNOW_SKIN_STEP,X=floor(x/k)*k,Z=floor(z/k)*k,u=(x-X)/k,v=(z-Z)/k;
 const a=snowNode(X,Z),b=snowNode(X,Z+k),c=snowNode(X+k,Z+k),d=snowNode(X+k,Z);
 return v>=u?a*(1-v)+b*(v-u)+c*u:a*(1-u)+c*v+d*(u-v)
}
function snowContactLift(x,z){
 if(typeof winterWeight!=='function')return 0;
 const winter=winterWeight();return winter>.001?snowDepthAt(x,z)*winter*.60:0
}
// Compatibility helper for surface queries; decals use their own bare
// contact height plus the exact same continuous displacement.
function snowTopAt(x,z,amount){
 const depth=snowDepthAt(x,z)*amount;if(depth<.001)return -Infinity;
 let base=terrainMeshHeight(x,z);const n=nearest(x,z);
 if(n.r&&n.d<n.r.width*(n.r.ground?1.10:1.065)&&typeof gravelRoadVisualHeight==='function'){
   const y=gravelRoadVisualHeight(x,z,n);if(Number.isFinite(y))base=y
 }
 return base+depth+.042
}
// Junction geometry is generated once, from centreline intersections and
// T-endpoints. Rounded paved fillets are shared by rendering and surface queries.
const junctionPads=[],junctionGrid=new Map();
function planJunctionPads(){
 const centers=[];
 const add=(x,z,r,q)=>{
   if(r===q||r.airport||q.airport||r.parent===q||q.parent===r||roundaboutAt(x,z,10)||inPlaza(x,z))return;
   const authored=elevatedInterchanges.some(k=>hypot(k.x-x,k.z-z)<15&&k.roads.includes(r)&&k.roads.includes(q));
   if(!authored&&(r.viaduct||q.viaduct)){
     const elev=road=>{if(!road.bridge)return height(x,z);const s=nearestRouteS(road,x,z);return bridgeDeckHeight(road.bridge,s,x,z)};
     if(abs(elev(r)-elev(q))>1.5)return
   }
   const existing=centers.find(j=>hypot(x-j.x,z-j.z)<11);
   if(existing){existing.roads.add(r);existing.roads.add(q);return}
   centers.push({x,z,roads:new Set([r,q])})
 };
 for(const a of roadSegments){
   if(a.r.airport)continue;
   for(const b of roadGrid.get(gridKey(a.p.x,a.p.z))||[]){
     if(a.r.id>=b.r.id||b.r.airport)continue;
     const den=a.dx*b.dz-a.dz*b.dx;if(abs(den)<.01)continue;
     const x=b.p.x-a.p.x,z=b.p.z-a.p.z,u=(x*b.dz-z*b.dx)/den,v=(x*a.dz-z*a.dx)/den;
     if(u>=-.001&&u<=1.001&&v>=-.001&&v<=1.001)add(a.p.x+a.dx*u,a.p.z+a.dz*u,a.r,b.r)
   }
 }
 for(const r of roads)if(!r.closed&&!r.airport)for(const p of [r.points[0],r.points.at(-1)]){
   const n=nearest(p.x,p.z,r.id);if(n.r&&n.d<min(11,n.r.width+1))add(p.x,p.z,r,n.r)
 }
 for(const j of centers){
   const roadSet=j.roads,reach=max(...[...roadSet].map(r=>r.width))+13;
   j.skyway=[...roadSet].some(r=>r.viaduct);
   const authored=elevatedInterchanges.find(k=>hypot(j.x-k.x,j.z-k.z)<14&&k.roads.every(r=>roadSet.has(r)));
   if(authored)j.deckY=authored.h;
   const segments=roadSegments.filter(s=>roadSet.has(s.r)&&hypot(s.p.x-j.x,s.p.z-j.z)<reach+12);
   const field=(x,z)=>{
     const best=new Map();
     for(const s of segments){
       const u=clamp(((x-s.p.x)*s.dx+(z-s.p.z)*s.dz)*s.inv),d=hypot(x-s.p.x-s.dx*u,z-s.p.z-s.dz*u)-s.r.width*(s.r.ground?1.04:1.09);
       if(d<(best.get(s.r)??Infinity))best.set(s.r,d)
     }
     let v=Infinity;for(const d of best.values()){
       const k=5.0,h=max(k-abs(v-d),0)/k;v=min(v,d)-h*h*k*.25
     }return v
   };
   j.radius=reach;j.outline=[];j.segments=segments;j.allDirt=[...j.roads].every(r=>r.ground);j.mixed=!j.allDirt&&[...j.roads].some(r=>r.ground);j.topOffset=max(.17,...[...j.roads].map(r=>(r.ground?.086:.122)+roadLift(r)+.045));
   const N=72;
   for(let i=0;i<N;i++){
     const a=i*TAU/N,dx=cos(a),dz=sin(a);let lo=0,hi=reach;
     if(field(j.x+dx*hi,j.z+dz*hi)>0)for(let k=0;k<11;k++){const m=(lo+hi)*.5;if(field(j.x+dx*m,j.z+dz*m)<=0)lo=m;else hi=m}
     else lo=hi;
     j.outline.push({x:j.x+dx*lo,z:j.z+dz*lo,r:lo,a})
   }
   if(j.outline.some(p=>p.r<1.5))continue;
   junctionPads.push(j);indexRect(junctionGrid,j,j.x-reach-9,j.z-reach-9,j.x+reach+9,j.z+reach+9)
 }
}
// The polygon edge is evaluated in world metres, not UV space. Its
// piecewise-linear boundary is shared by road clipping, snow and the pad.
function junctionBoundary(j,x,z){
 const dx=x-j.x,dz=z-j.z,d=hypot(dx,dz);
 const t=wrap(atan2(dz,dx),TAU)*j.outline.length/TAU,i=floor(t),a=j.outline[i],b=j.outline[(i+1)%j.outline.length];
 const ax=a.x-j.x,az=a.z-j.z,bx=b.x-j.x,bz=b.z-j.z;
 const cross=ax*bz-az*bx,den=dx*(bz-az)-dz*(bx-ax);
 const r=d>.0001&&abs(den)>1e-8?cross*d/den:mix(a.r,b.r,t-i);
 return {distance:r-d,index:i};
}
function junctionPad(x,z,pad=0){
 for(const j of junctionGrid.get(gridKey(x,z))||[]){
   const dx=x-j.x,dz=z-j.z,d=hypot(dx,dz);if(d>j.radius+pad)continue;
   const t=wrap(atan2(dz,dx),TAU)*j.outline.length/TAU,i=floor(t),r=mix(j.outline[i].r,j.outline[(i+1)%j.outline.length].r,t-i);
   if(d<=r+pad)return j
 }return null
}
// Common continuous carriageway edge and material fade. In a filled corner
// the edge follows the real polygon, rather than the nearest road's UVs.
function junctionAppearance(x,z,preferred=null){
 let j=preferred||null,dist=j?junctionBoundary(j,x,z).distance:-Infinity;
 if(!j)for(const q of junctionGrid.get(gridKey(x,z))||[]){
   if(hypot(x-q.x,z-q.z)>q.radius+8)continue;
   const d=junctionBoundary(q,x,z).distance;
   if(d>dist){j=q;dist=d}
 }
 if(!j||dist<=-8)return null;
 let normalized=Infinity,pavedEdge=Infinity;
 for(const seg of j.segments){
   const t=clamp(((x-seg.p.x)*seg.dx+(z-seg.p.z)*seg.dz)*seg.inv);
   const metres=hypot(x-seg.p.x-t*seg.dx,z-seg.p.z-t*seg.dz),d=metres/(seg.r.width*(seg.r.ground?1.13:1.09));
   normalized=min(normalized,d);if(!seg.r.ground)pavedEdge=min(pavedEdge,metres-seg.r.width*1.09)
 }
 const physicalEdge=min(normalized,mix(1,.76,smooth(0,3.4,dist)));
 return {j,dist,blend:smooth(-8,0,dist),edge:clamp(physicalEdge,0,1.04),gravel:j.allDirt?1:j.mixed?smooth(-.8,4.0,pavedEdge):0}
}
function junctionBaseHeight(j,x,z){return j.deckY!=null?max(visualGround(x,z),j.deckY):visualGround(x,z)}
function elevatedJunctionEdges(j){
 if(j.deckY==null)return [];
 const out=[];
 for(let i=0;i<j.outline.length;i++){
   const p=j.outline[i],q=j.outline[(i+1)%j.outline.length],x=(p.x+q.x)*.5,z=(p.z+q.z)*.5;
   // Never close a route mouth. The edge at the end of the radiating
   // polygon must stay open where it intersects a carriageway.
   let mouth=false;
   const radial=hypot(x-j.x,z-j.z);
   for(const a of j.segments){
     const t=clamp(((x-a.p.x)*a.dx+(z-a.p.z)*a.dz)*a.inv);
     const d=hypot(x-a.p.x-a.dx*t,z-a.p.z-a.dz*t);
     const w=a.r.width*1.09;
     if(d<w-.30||radial>j.radius-1.45&&d<w+.7){mouth=true;break}
   }
   if(!mouth&&dist2(p,q)>.10)out.push({p,q})
 }
 return out
}
function junctionSurfaceOffset(j,x,z){
 const edge=junctionBoundary(j,x,z).distance,n=nearest(x,z);
 const near=n.r?(n.r.ground?.086:.122)+roadLift(n.r):.14;
 const kind=j.allDirt?1:0;
 return mix(near,j.topOffset,smooth(0,3.8,edge))+roadRelief(x,z,kind)*.60
}
planJunctionPads();
function inPlaza(x,z){return (x-plaza.x)**2+(z-plaza.z)**2<plaza.r**2}
// Shielded roadside pockets, outside the driving corridor. Cardinal wall
// orientation means the exact collision and sight geometry match its mesh.
function planHideWalls(){
 for(const [road,fraction,firstSide] of [[boulevard,.37,1],[roads[5],.20,-1],[roads[6],.47,1],[dock,.22,1],[coastRoad,.59,1],[harborRoad,.39,-1],[pass,.79,-1],[expressLink,.35,1],[circuitLink,.58,-1],[northRoad,.29,1]]){
   let found=false;
   for(const off of [0,36,-36,72,-72,108,-108,144,-144]){
     for(const side of [firstSide,-firstSide]){
       const p=road.at(clamp(road.length*fraction+off,18,road.length-18),side*(road.width+8));
       const a=round(p.a/(PI*.5))*PI*.5+(side>0?0:PI),w={x:p.x,z:p.z,a,l:11,h:3.35};
       if(hideWalls.some(q=>dist2(q,w)<42))continue;
       let clear=true;
       for(let f=-14;f<=14&&clear;f+=3.5)for(let s=-2;s<=11;s+=3.25){
         const q=rampPoint(w,f,s),n=nearest(q.x,q.z);
         if(reservedLand(q.x,q.z,1.8)||inPlaza(q.x,q.z)||n.r&&n.d<n.r.width+2.2||abs(q.x)>1013||abs(q.z)>1013){clear=false;break}
       }
       if(clear){hideWalls.push(w);found=true;break}
     }
     if(found)break
   }
 }
}
planHideWalls();
function landmarkPad(x,z){
 for(const poi of landmarks){if(poi.type==='leaves'||poi.type==='speed'||poi.type==='fireflies'||poi.type==='skyway')continue;if(abs(x-poi.x)>31||abs(z-poi.z)>31)continue;const p=localAt(poi,x,z);
   if(abs(p.s)<=14&&abs(p.f)<=12||abs(p.s)<=3.7&&p.f>12&&p.f<25)return true}
 return false
}
function surface(x,z) {
  const access=accessAt(x,z);if(access)return access.ground;
  if(airportPaved(x,z)||junctionPad(x,z)||bridgeAt(x,z))return 0;
  const circ=roundaboutPavement(x,z);if(circ!=null)return circ;
  let n=nearest(x,z);
  if(fuelAt(x,z)||inPlaza(x,z)||landmarkPad(x,z)||underShelter(x,z)||paintShops.some(p=>hypot(p.x-x,p.z-z)<10))return 0;
  if(rampSurface(x,z)||parkingAt(x,z))return 0;
  const stunt=stuntStrip(x,z);if(stunt&&(!n.r||n.d>n.r.width))return stunt.r.kind==='dirt'?1:0;
  if(n.r&&n.r.highway&&n.d<n.r.width*1.09+1.8)return 0;
  if(n.r&&n.d<n.r.width)return n.r.ground;
  if(n.r&&n.d<n.r.width+1.8)return 1;
  return 2;
}
// Static breakable objects have fixed placement and per-session state. Light
// props yield rather than launch the car; heavier objects absorb momentum.
const roadsideTypes={
 cone:{w:.31,l:0,h:.69,threshold:.8,drag:.045,kind:'cone'},
 roadSign:{w:.38,l:0,h:2.15,threshold:3.0,drag:.135,kind:'sign'},
 workBarrier:{w:.87,l:.25,h:.88,threshold:4.7,drag:.20,kind:'barrier'},
 policeBarricade:{w:1.02,l:.30,h:1.12,threshold:.8,drag:.09,kind:'barricade'},
 woodCrate:{w:.47,l:.42,h:.75,threshold:3.8,drag:.16,kind:'wood'},
 roadBarrel:{w:.34,l:0,h:.88,threshold:3.1,drag:.15,kind:'barrel'},
 streetBin:{w:.34,l:.32,h:.91,threshold:2.8,drag:.12,kind:'bin'},
 lamp:{w:.20,l:0,h:6.8,threshold:4.5,drag:.23,kind:'streetlamp'},
 lantern:{w:.27,l:0,h:3.25,threshold:4.0,drag:.18,kind:'lantern'},
 post:{w:.10,l:0,h:1.05,threshold:1.6,drag:.045,kind:'post'},
 flag:{w:.12,l:0,h:4.0,threshold:1.4,drag:.045,kind:'post'},
 bench:{w:.97,l:.37,h:.83,threshold:5.3,drag:.22,kind:'wood'},
 tireStack:{w:.68,l:.68,h:1.06,threshold:3.8,drag:.16,kind:'tire',hazard:2},
 timberStack:{w:1.25,l:.64,h:1.24,threshold:5.2,drag:.24,kind:'wood',hazard:3},
 siteRack:{w:1.38,l:.68,h:2.65,threshold:7.2,drag:.28,kind:'barrier',hazard:4},
 billboardRack:{w:2.65,l:.85,h:5.0,threshold:10.5,drag:.34,kind:'barrier',hazard:5},
 cargoStack:{w:1.35,l:2.8,h:4.70,threshold:13,drag:.43,kind:'barrier',hazard:5},
 scaffoldTower:{w:1.65,l:1.25,h:5.35,threshold:9.5,drag:.32,kind:'barrier',hazard:5},
 roadFrame:{w:1.28,l:.48,h:3.0,threshold:6.8,drag:.23,kind:'sign',hazard:4},
 timberShelter:{w:3.4,l:2.8,h:5.8,threshold:12,drag:.38,kind:'barrier',hazard:5},
 cargoCrane:{w:2.45,l:2.9,h:8.5,threshold:15,drag:.44,kind:'barrier',hazard:5},
 signGantry:{w:3.9,l:1.15,h:6.7,threshold:12.5,drag:.39,kind:'sign',hazard:5}
};
const brokenRoadside=new Set();
let roadHazards=[];
function collapseRoadside(p,v,impact,nx,nz){
 const cfg=roadsideTypes[p.t],mass=cfg.hazard;if(!mass)return;
 const face=p.info&&Number.isFinite(p.info.collapseX)?[p.info.collapseX,p.info.collapseZ]:[-nx,-nz];
 const len=hypot(...face)||1,ux=face[0]/len,uz=face[1]/len,base=visualGround(p.x,p.z);
 const count=mass===5?4:mass===4?3:2;
 for(let i=0;i<count;i++){
   const spread=(i-(count-1)*.5)*1.5,reach=mass===5?7.4:mass>=3?5.4:3.8,velocity=reach+i*.75;
   roadHazards.push({kind:(p.t==='billboardRack'||p.t==='signGantry')?'billboardPanel':p.t==='cargoStack'?'cargoChunk':(p.t==='scaffoldTower'||p.t==='cargoCrane'||p.t==='timberShelter')?'scaffoldBeam':p.t==='tireStack'?'tire':p.t==='timberStack'?'heavywood':'heavybeam',p:[p.x-uz*spread*.36,base+max(.5,cfg.h*.74)-i*.19,p.z+ux*spread*.36],
     v:[ux*velocity-uz*spread*.85+v.vx*.055,2.4+min(2.8,impact*.11),uz*velocity+ux*spread*.85+v.vz*.055],
     a:p.a+.23*i,pitch:0,roll:0,spin:(i%2?-1:1)*2.1,twist:1.6,scale:['timberShelter','cargoCrane','signGantry'].includes(p.t)?1.55:1,t:0,l:18+i*.65,mass,hit:new Set(),source:v,byPlayer:v===player,rest:false})
 }
 if(roadHazards.length>24)roadHazards.splice(0,roadHazards.length-24)
}
function roadsideDebrisVisible(h){
 const cam=typeof gpu!=='undefined'?gpu?.cam:null;if(!cam?.eye||!cam?.target)return false;
 const dx=h.p[0]-cam.eye[0],dy=h.p[1]-cam.eye[1],dz=h.p[2]-cam.eye[2],d=hypot(dx,dy,dz);
 if(d>110)return false;if(d<8)return true;
 const f=vsub(cam.target,cam.eye),len=hypot(...f)||1;
 return (dx*f[0]+dy*f[1]+dz*f[2])/max(.001,d*len)>.32
}
function stepRoadHazards(dt){
 if(!roadHazards.length)return;
 const cars=[player,...opponents].filter(c=>!c.finished&&!c.wreck&&dist2(c,player)<145);
 for(const h of roadHazards){
   h.t+=dt;
   if(!h.rest){
     h.v[1]-=9.81*dt;for(let i=0;i<3;i++)h.p[i]+=h.v[i]*dt;
     h.a+=h.spin*dt*.56;h.pitch+=h.twist*dt;h.roll+=h.spin*dt;
     const y=visualGround(h.p[0],h.p[2])+(h.mass===5?.5:h.kind==='tire'?.34:.18);
     if(h.p[1]<y){h.p[1]=y;h.v[1]=abs(h.v[1])*.19;h.v[0]*=.60;h.v[2]*=.60;h.spin*=.56;h.twist*=.52;
       if(abs(h.v[1])<.55&&hypot(h.v[0],h.v[2])<.65){h.rest=true;h.pitch=h.kind==='tire'?PI*.5:0;h.roll=0}
     }
   }
   if(h.t<.20)continue;
   for(const c of cars){
     if(h.hit.has(c)||c===h.source&&h.t<1.1||abs(c.y+.58-h.p[1])>1.6)continue;
     const dx=c.x-h.p[0],dz=c.z-h.p[2],radius=h.mass===5?3.0:h.mass>=3?2.45:1.7;
     if(dx*dx+dz*dz>radius*radius)continue;
     const d=max(.01,hypot(dx,dz)),nx=dx/d,nz=dz/d,rel=hypot(c.vx-h.v[0],c.vz-h.v[2]);
     if(rel<3&&abs(h.v[1])<3)continue;
     h.hit.add(c);
     const impact=clamp(rel+abs(h.v[1])*.40,4,38),loss=min(c.speed,impact*(h.mass>=3?.52:.29));
     c.vx*=.72;c.vz*=.72;c.speed=max(0,c.speed-loss);c.hit=max(c.hit||0,.35);
     h.v[0]+=c.vx*.10;h.v[2]+=c.vz*.10;h.v[1]=max(h.v[1],1.0);h.rest=false;
     if(c.police&&typeof damagePolice==='function')damagePolice(c,impact,h.byPlayer,{nx,nz,environmentHazard:h.mass});
     else if(c===player&&typeof registerPlayerImpact==='function')registerPlayerImpact(impact*.63,nx,nz);
     else if(c.traffic&&impact>8&&typeof damageCivilian==='function')damageCivilian(c,impact,nx,nz)
     if(typeof emitCrashSparks==='function')emitCrashSparks(c,impact,nx,nz);
     if(typeof crashSound==='function')crashSound(impact,c)
   }
 }
 roadHazards=roadHazards.filter(h=>h.t<h.l||h.t<120&&roadsideDebrisVisible(h))
}
function dirtyRoadside(p){if(typeof worldTiles!=='undefined'){const t=worldTiles.get(p.tileKey);if(t)t.breakDirty=true}}
function resetRoadside(){
 for(const p of brokenRoadside){p.broken=false;dirtyRoadside(p)}
 brokenRoadside.clear();roadHazards=[]
}
function breakRoadside(p,v,impact,nx,nz){
 if(p.broken)return false;
 p.broken=true;brokenRoadside.add(p);dirtyRoadside(p);
 const cfg=roadsideTypes[p.t];
 if(typeof player!=='undefined'&&v===player&&typeof addBounty==='function')addBounty(cfg.hazard?400:60+cfg.drag*600,'Sachschaden');
 const loss=min(8.5,impact*cfg.drag);
 v.vx+=nx*loss;v.vz+=nz*loss;v.rot*=1-cfg.drag*.48;
 if(loss>2.5)v.hit=max(v.hit||0,min(.18,loss*.021));
 // No violent car damage or cinematic replay for a traffic cone. Heavier
 // objects may leave a small amount of damage at unusually high speeds.
 if(cfg.drag>.12&&loss>5){v.damage=clamp((v.damage||0)+(loss-5)*.006*damageWearRate(v),0,.84);if(cfg.kind==='streetlamp'||cfg.kind==='lantern')applyDirectionalDamage(v,impact*.57,nx,nz)}
 if(cfg.hazard)collapseRoadside(p,v,impact,nx,nz);
 if(typeof emitRoadsideBreak==='function')emitRoadsideBreak(p,v,impact,nx,nz);
 return true
}
function addSolid(x,z,w,l=0,h=null,breakable=null) {
  const b={x,z,w,l,h,breakable};solids.push(b);indexRect(solidGrid,b,x-w-4,z-(l||w)-4,x+w+4,z+(l||w)+4);return b
}
// A layered solid's absolute vertical bounds apply both to physics and vision.
function addLayerSolid(p,s,f,w,l,bottom,top,visionOnly=false,oriented=false){
 const q=rampPoint(p,f,s),wx=abs(cos(p.a))*w+abs(sin(p.a))*l,wz=abs(sin(p.a))*w+abs(cos(p.a))*l;
 const b=addSolid(q.x,q.z,wx,wz,max(0,top-height(q.x,q.z)));
 Object.assign(b,{bottom,top,layer:true,visionOnly});if(oriented)b.obb={a:p.a,w,l};return b
}
function solidVertical(b,y,pad=0){
 if(b.breakable?.broken)return false;
 const base=b.bottom??height(b.x,b.z),top=b.top??(base+(b.h??9));
 return y>=base-pad&&y<=top+pad
}
function solidPointBlocked(x,y,z,pad=.0){
 return (solidGrid.get(gridKey(x,z))||[]).some(b=>{
   if(b.breakable?.broken||!b.l||!solidVertical(b,y,pad))return false;
   if(b.obb){const dx=x-b.x,dz=z-b.z,ca=cos(b.obb.a),sa=sin(b.obb.a);return abs(dx*ca+dz*sa)<=b.obb.w+pad&&abs(dx*sa-dz*ca)<=b.obb.l+pad}
   return abs(x-b.x)<=b.w+pad&&abs(z-b.z)<=b.l+pad
 })
}
// Exact horizontal slab intersection (including thin walls between samples),
// followed by altitude interval overlap. Grid samples only gather candidates.
function sightBlocked(a,b,apad=1.7,bpad=1.3){
 const dx=b.x-a.x,dz=b.z-a.z,y0=a.y+apad,y1=b.y+bpad,dy=y1-y0;
 const d=hypot(dx,dz),n=max(1,Math.ceil(d/12)),candidates=new Set();
 for(let i=0;i<=n;i++)for(const o of solidGrid.get(gridKey(a.x+dx*i/n,a.z+dz*i/n))||[])if(o.l&&!o.breakable?.broken&&!o.garage)candidates.add(o);
 for(const o of candidates){
   let lo=.002,hi=.998;
   for(const [v,delta,center,half] of [[a.x,dx,o.x,o.w],[a.z,dz,o.z,o.l]]){
     if(abs(delta)<.0001){if(abs(v-center)>half){lo=2;break}}
     else{const t1=(center-half-v)/delta,t2=(center+half-v)/delta;lo=max(lo,min(t1,t2));hi=min(hi,max(t1,t2))}
   }
   if(lo>hi)continue;
   const yA=y0+dy*lo,yB=y0+dy*hi,base=o.bottom??height(o.x,o.z),top=o.top??(base+(o.h??9));
   if(max(yA,yB)>=base&&min(yA,yB)<=top)return true
 }
 return false
}
// Kei cars have their own scale, tyres and collision size.
const isPopupLamp=t=>t?.headlight===14||t?.headlight===15;
const isKei=id=>id>=10&&id<=13,isPickup=id=>id===12||id===13;
// Own designs added in v116. All sizes in metres, z runs from nose to tail.
// w half width, fh/rh bonnet and boot height, nh/th nose and tail height,
// a/b end of the roof and upper rim of the rear window, sharp = folded panels.
const newCars={
 14:{w:.975,nose:-2.13,tail:2.13,roof:1.405,front:-1.03,back:1.46,fh:.90,rh:1.00,nh:.735,th:.965,hp:.80,a:.66,b:.98,crown:.045,turn:.15,sculpt:.030,
  design:[.075,.070,.030,.036,.058,.080],flare:.075,flareStyle:0,two:0,grille:[1.02,.20,.42,.085,1],lamp:[.63,.66,.46,.17],slant:.030,sweep:.030,rear:[.66,.80,.50,.19],fl:3,rl:11,
  kit:[.94,1.0,1.05,.92,.50],cockpitNose:-2.13,stock:{customPaint:'#e4651b',customPaint3:'#23272e',paint2:0,rim:5,tyre:1,wing:8,splitter:1,finish:0}},
 15:{w:.985,nose:-2.28,tail:2.12,roof:1.165,front:-1.16,back:1.98,fh:.80,rh:.93,nh:.565,th:.900,hp:1,a:.34,b:.72,crown:.018,turn:.060,sculpt:.010,sharp:true,
  design:[.050,.035,.014,.010,.018,.060],flare:.030,flareStyle:1,two:0,grille:[1.10,.13,.30,.05,1],lamp:[.60,.50,.58,.10],slant:0,sweep:.004,rear:[.52,.74,.80,.13],fl:9,rl:9,plateY:.46,
  kit:[.90,.80,.80,.72,.25],cockpitNose:-2.28,stock:{customPaint:'#c8b48c',customPaint3:'#2c2622',rim:9,finish:2,exhaust:7}},
 16:{w:.90,nose:-1.99,tail:1.97,roof:1.275,front:-.93,back:1.78,fh:.795,rh:.90,nh:.655,th:.865,hp:.9,a:.50,b:.80,crown:.030,turn:.085,sculpt:.014,sharp:true,
  design:[.055,.045,.018,.014,.022,.055],flare:.045,flareStyle:1,two:0,grille:[.96,.14,.66,.07,1],lamp:[.55,.58,.44,.12],slant:0,sweep:.010,rear:[.60,.70,.46,.16],fl:8,rl:3,
  kit:[.90,.80,.85,.74,.55],cockpitNose:-1.99,stock:{customPaint:'#2d7f7c',customPaint2:'#2d7f7c',customPaint3:'#2d7f7c',rim:4,tyre:2,wing:3,headlight:15,splitter:1}},
 17:{w:1.00,nose:-2.33,tail:2.25,roof:1.345,front:-1.05,back:1.60,fh:.87,rh:.99,nh:.70,th:.955,hp:.75,a:.74,b:1.00,crown:.060,turn:.21,sculpt:.045,
  design:[.090,.060,.050,.038,.075,.100],flare:.125,flareStyle:0,two:0,grille:[1.12,.19,.50,.10,1],lamp:[.64,.655,.50,.16],slant:.020,sweep:.034,rear:[.64,.80,.54,.17],fl:12,rl:12,
  kit:[1.05,1.12,.96,1.10,.62],cockpitNose:-2.33,stock:{customPaint:'#12473b',customPaint2:'#12473b',customPaint3:'#c9a24a',rim:7,rimFinish:0,tyre:0,wing:13,splitter:2,finish:2,exhaust:6}},
 18:{w:1.00,nose:-2.45,tail:2.23,roof:1.245,front:-.90,back:1.84,fh:.86,rh:.96,nh:.700,th:.930,hp:.7,a:.60,b:.90,crown:.030,turn:.115,sculpt:.018,sharp:true,
  design:[.065,.040,.026,.026,.040,.070],flare:.065,flareStyle:1,two:0,grille:[1.18,.17,.62,.07,1],lamp:[.67,.61,.44,.13],slant:-.012,sweep:.014,rear:[.58,.76,.66,.17],fl:8,rl:8,
  kit:[1.06,1.05,.90,1.02,.70],cockpitNose:-2.45,stock:{customPaint:'#a8541f',customPaint2:'#a8541f',customPaint3:'#1d1f24',rim:12,wing:6,splitter:1,exhaust:4,finish:2}}
};
// Bodies of the police cars. Handling stays with the listed base model, so
// the garage, traffic and saves do not know these shapes.
const policeShapes={
 patrol:{base:2.48,w:.985,nose:-2.36,tail:2.36,roof:1.44,front:-1.02,back:1.60,fh:.93,rh:1.00,nh:.78,th:.98,hp:.75,a:.62,b:.94,crown:.045,turn:.11,sculpt:.016,four:true,
  design:[.060,.045,.022,.030,.030,.080],flare:.020,flareStyle:0,two:0,grille:[1.10,.15,.62,.11,1],lamp:[.64,.68,.42,.15],slant:.006,sweep:.022,rear:[.66,.80,.44,.20],fl:4,rl:3,kit:[.94,1.0,1.05,.92,.50],
  stock:{rim:6,rimFinish:1,wing:0,splitter:0,hood:0,headlight:0,taillight:0,kit:0,exhaust:0},
  police:{livery:113,badge:[-.34,.62,.175],text:[.50,.66,.155,'15181c'],num:[1.86,.74,.12,'f3f4f5'],hood:[-1.58,.19,'f3f4f5'],rear:[.84,.085],bar:[.12,.62],push:[.40,.36,.84],spot:true}},
 cruiser:{base:2.64,w:1.00,nose:-2.40,tail:2.28,roof:1.32,front:-.98,back:1.80,fh:.90,rh:.98,nh:.74,th:.98,hp:.65,a:.62,b:.90,crown:.050,turn:.17,sculpt:.030,
  design:[.085,.060,.044,.036,.060,.090],flare:.045,flareStyle:0,two:0,grille:[1.02,.17,.50,.10,1],lamp:[.66,.66,.42,.15],slant:.024,sweep:.030,rear:[.66,.80,.46,.17],fl:10,rl:11,kit:[1.02,1.06,.92,1.02,.70],
  stock:{rim:3,rimFinish:7,wing:3,splitter:1,hood:3,headlight:0,taillight:0,kit:0,exhaust:0,tyre:1},
  police:{livery:116,badge:[-.10,.62,.18],text:[1.86,.86,.085,'f3f4f5'],num:[2.03,.70,.085,'f3f4f5'],hood:[-1.98,.13,'15181c'],rear:[.80,.08],bar:[.20,.58],push:[.36,.32,.70]}},
 interceptor:{base:2.79,w:1.03,nose:-2.38,tail:2.20,roof:1.225,front:-1.10,back:1.72,fh:.82,rh:.95,nh:.60,th:.93,hp:.75,a:.60,b:.92,crown:.055,turn:.24,sculpt:.045,
  design:[.120,.075,.075,.050,.085,.095],flare:.055,flareStyle:0,two:0,grille:[1.05,.18,.36,.05,1],lamp:[.68,.56,.44,.12],slant:.050,sweep:.050,rear:[.60,.76,.56,.15],fl:11,rl:17,kit:[1.08,1.10,.86,1.10,.80],
  stock:{rim:7,rimFinish:9,wing:12,splitter:2,hood:0,headlight:0,taillight:0,kit:0,exhaust:8,tyre:2},
  police:{livery:114,badge:[-.38,.60,.165],text:[.34,.70,.125,'15181c'],num:[1.93,.80,.085,'15181c'],hood:[-1.60,.17,'15181c'],rear:[.76,.075],rare:{badge:[-.16,.60,.17],text:[.38,.79,.105,'f3f4f5'],num:[1.93,.80,.085,'f3f4f5'],hood:[-1.60,.17,'f3f4f5']},bar:[.22,.54],push:[.34,.28,.56,1]}},
 highway:{base:2.73,w:1.04,nose:-2.36,tail:2.24,roof:1.135,front:-1.28,back:1.92,fh:.76,rh:.95,nh:.50,th:.93,hp:1,a:.24,b:.62,crown:.022,turn:.12,sculpt:.018,sharp:true,
  design:[.070,.040,.030,.014,.040,.065],flare:.050,flareStyle:0,two:0,grille:[1.16,.13,.30,.04,1],lamp:[.62,.44,.50,.09],slant:0,sweep:.010,rear:[.60,.74,.56,.13],fl:9,rl:13,kit:[1.06,1.02,.82,1.0,.40],plateY:.46,
  stock:{rim:19,rimFinish:6,wing:13,splitter:1,hood:0,headlight:15,taillight:0,kit:0,exhaust:7,tyre:2},
  police:{livery:117,badge:[-.42,.54,.15],text:[.10,.56,.14,'15181c'],num:[1.88,.66,.10,'f3f4f5'],hood:[-1.62,.17,'f3f4f5'],rear:[.80,.075],bar:[.26,.52]}}
};
const bodyDesign=id=>newCars[id]||policeShapes[id],bodyId=v=>v.policeBody||v.id;
const models=[
 {name:'Kaze S',tag:'GT-Coupé',drive:'RWD',mass:1380,hp:318,limit:68,acc:8.6,grip:1.08,balance:1.0,base:2.66,price:0},
 {name:'Raiden R',tag:'Rallye',drive:'AWD',mass:1240,hp:296,limit:61,acc:9.4,grip:1.14,balance:.89,base:2.48,price:6400},
 {name:'Akari X',tag:'Fastback',drive:'RWD',mass:1430,hp:437,limit:77,acc:9.7,grip:1.03,balance:1.15,base:2.79,price:10500},
 {name:'Mizu 86',tag:'Leichtes Drift-Coupé',drive:'RWD',mass:1085,hp:211,limit:57,acc:8.2,grip:.99,balance:1.22,base:2.38,price:4600},
 {name:'Tora R',tag:'Rallye GT',drive:'AWD',mass:1490,hp:390,limit:69,acc:10.1,grip:1.18,balance:.93,base:2.64,price:12500},
 {name:'Mirai 81',tag:'Retro-Edelstahl-Coupé',drive:'RWD',mass:1285,hp:226,limit:58,acc:7.9,grip:1.02,balance:1.13,base:2.41,price:5800},
 {name:'Hachi GT',tag:'Sport-Coupé',drive:'RWD',mass:1250,hp:238,limit:65,acc:8.9,grip:1.10,balance:1.19,base:2.57,price:6800},
 {name:'Aozora RS',tag:'Boxer-Turbo · Rallye-Limousine',drive:'AWD',mass:1385,hp:298,limit:66,acc:9.7,grip:1.20,balance:.92,base:2.54,price:7900},
 {name:'Hayate R',tag:'2000er Hot Hatch · VTEC-Stil',drive:'FWD',mass:1070,hp:188,limit:59,acc:8.6,grip:1.13,balance:.87,base:2.49,price:5100},
 {name:'Shiden GTR',tag:'Silber-blaues V8-Tourenwagen-Coupé',drive:'RWD',mass:1320,hp:462,limit:80,acc:10.3,grip:1.16,balance:1.09,base:2.73,price:7900},
 {name:'Komorebi K',tag:'660 cc · Kei-Turbo-Hatch',drive:'FWD',mass:790,hp:64,limit:39,acc:4.85,grip:1.04,balance:.86,base:2.31,price:2200},
 {name:'Suzume 660',tag:'660 cc · Kei-Sportcoupé',drive:'RWD',mass:720,hp:64,limit:43,acc:5.65,grip:1.07,balance:1.18,base:2.16,price:2850},
 {name:'Tanuki K',tag:'660 cc · Kei 4×4 Pickup',drive:'AWD',mass:825,hp:64,limit:35,acc:4.55,grip:1.08,balance:.88,base:2.18,price:2550},
 {name:'Hotaru K-Sport',tag:'660 cc · Kei Street Pickup',drive:'RWD',mass:810,hp:64,limit:41,acc:5.75,grip:1.06,balance:1.16,base:2.18,price:3250},
 {name:'Kitsune RS',tag:'Rallye-Coupé · Turbo',drive:'AWD',mass:1290,hp:312,limit:64,acc:9.9,grip:1.18,balance:.92,base:2.52,price:7200},
 {name:'Ginga V6',tag:'Retro-Futur-Keil',drive:'RWD',mass:1270,hp:254,limit:66,acc:8.7,grip:1.07,balance:1.08,base:2.50,price:6200},
 {name:'Tsubame 16V',tag:'Leichtes Drift-Coupé',drive:'RWD',mass:970,hp:178,limit:57,acc:8.1,grip:1.01,balance:1.23,base:2.40,price:4400},
 {name:'Ryujin GTR',tag:'V8-Tourenwagen',drive:'RWD',mass:1310,hp:468,limit:80,acc:10.4,grip:1.17,balance:1.07,base:2.74,price:13500},
 {name:'Raijin V8',tag:'80er-Muscle-Coupé',drive:'RWD',mass:1540,hp:402,limit:73,acc:9.8,grip:1.02,balance:1.17,base:2.66,price:9200}
];
// Replaced in v116: no longer sold or driven, still used by police and traffic.
for(let i=1;i<=11;i++)models[i].retired=true;
const garageCars=models.map((_,i)=>i).filter(i=>!models[i].retired);
const paints=['#eee9e6','#d32f4c','#2859cb','#f0a42e','#23b29a','#9255c7','#212637','#ed6fa7'];
const neons=['#fc3586','#35eafd','#b353ff','#f98c37','#7ff563',null];
// Preserve the three original saved rim IDs. All other profiles generate distinct wheel geometry.
const rimStyles=[
 {name:'Graphit 6-Speiche',n:6,style:'straight',r:.254,color:'3e4352',w:.032},
 {name:'Silber 11-Speiche',n:11,style:'straight',r:.242,color:'c2c4ca',w:.018},
 {name:'Bronze Split 5',n:5,style:'split',r:.267,color:'b5915f',w:.022},
 {name:'Classic 5-Star',n:5,style:'star',r:.254,color:'bec4c8',w:.047},
 {name:'Deep Dish',n:5,style:'dish',r:.260,color:'9da4b1',w:.041},
 {name:'Rallye 8',n:8,style:'straight',r:.245,color:'e7e0d1',w:.031},
 {name:'Rallye Steel',n:10,style:'steel',r:.239,color:'73777c',w:.025},
 {name:'Forged Y',n:5,style:'split',r:.263,color:'9daeb5',w:.022},
 {name:'Turbine 12',n:12,style:'turbine',r:.265,color:'798596',w:.024},
 {name:'Aero Disc',n:6,style:'aero',r:.264,color:'b5c4cf',w:.030},
 {name:'Mesh 20',n:10,style:'mesh',r:.263,color:'c3a16b',w:.013},
 {name:'Wire 36',n:18,style:'wire',r:.254,color:'c9d2dc',w:.010},
 {name:'Retro 3-Spoke',n:3,style:'star',r:.255,color:'d7d7d2',w:.072},
 {name:'Track Centerlock',n:7,style:'centerlock',r:.267,color:'5a6a80',w:.026},
 {name:'Time Attack',n:10,style:'split',r:.266,color:'aab3c4',w:.016},
 {name:'Beadlock Offroad',n:6,style:'beadlock',r:.238,color:'545b67',w:.035},
 {name:'Concave 10',n:10,style:'concave',r:.265,color:'758294',w:.023},
 {name:'Directional 7',n:7,style:'turbine',r:.263,color:'aab1b9',w:.032},
 {name:'VIP Multi 16',n:16,style:'dish',r:.269,color:'c4c9ce',w:.013},
 {name:'Crosslace 12',n:6,style:'mesh',r:.258,color:'ad9370',w:.022}
];
const rimFinishes=[{name:'Design-Original',color:null,metal:null},{name:'Satin Schwarz',color:'252833',metal:false},{name:'Poliertes Silber',color:'d7e0ea',metal:true},{name:'Bronze',color:'c29561',metal:true},{name:'Rallye Weiß',color:'eae9e4',metal:false},{name:'Dunkelchrom',color:'5c6575',metal:true},{name:'Gold',color:'dbb45d',metal:true},{name:'Titan',color:'8799b1',metal:true},
 // Surfaces that keep the rim colour, then fixed metal tones.
 {name:'Hochglanzlack',color:null,metal:null,mat:124},{name:'Mattlack',color:null,metal:false,mat:0},{name:'Poliertes Metall',color:null,metal:true,mat:10},{name:'Gebürstetes Metall',color:null,metal:true,mat:125},{name:'Candy-Metallic',color:null,metal:true,mat:126},{name:'Farbwechsel',color:null,metal:true,mat:127},{name:'Carbon',color:'2a2e36',metal:false,mat:25},
 {name:'Roségold',color:'e3a48f',metal:true},{name:'Kupfer',color:'c0713f',metal:true},{name:'Magnesium gebürstet',color:'a79f8a',metal:true,mat:125},{name:'Gebranntes Titan',color:'6a78c8',metal:true,mat:125}];
const rimColors=[['Weiss','f0f1ee'],['Schwarz','15171b'],['Anthrazit','3c424b'],['Silber','c3c9d0'],['Gold','d9ab45'],['Bronze','a06a38'],['Rot','c8242d'],['Weinrot','6d1626'],['Orange','ee6d1f'],['Gelb','f0c928'],['Grün','2f9a4a'],['Mint','7fdcbc'],['Türkis','1fa8b4'],['Blau','1f5fd0'],['Violett','7a45d0'],['Pink','f0559f']].map(([name,color])=>({name,color}));
rimColors.push({name:'Eigene Farbe',color:null});

const kitExtra=[0,.067,.112,.034,.152,.052,.095,.138,.115,.025,.175,.085,.046,.128,.19];
// Model-specific mounting profiles: arch span, flare, skirt drop, bumper return and skirt curvature.
const kitFit=[[1.05,1.00,.91,1.03,.72],[.88,.91,1.18,.84,.42],[1.09,1.20,.83,1.12,.86],[.90,.79,.82,.72,.64],[.96,1.12,1.30,.92,.37],[.88,.73,.80,.66,.22],[1.04,1.06,.89,1.09,.90],[1.0,1.10,1.09,.96,.48],[.92,.87,1.18,.71,.36],[1.08,1.24,.96,1.20,.59],[.78,.69,1.09,.59,.42],[.84,.72,.75,.70,.88],[.80,.74,1.18,.77,.40],[.83,.89,1.12,.84,.55],...Object.values(newCars).map(d=>d.kit)];
const brakePalette=['#858c93','#cf483f','#edab30','#4588d9','#2fae86','#b77bd7','#222830','#e5e6e7'];
function kitExtension(id,t){return (kitExtra[t?.kit]||0)*tuneValue(t,'kitWidth')/100*(kitFit[id]?.[1]||1)}
const brakeHex=(t,axle)=>{const own=axle==='front'?t.customBrakeFront:t.customBrakeRear;return validHex(own)?own:brakePalette[axle==='front'?t.frontBrakeColor:t.rearBrakeColor]||brakePalette[0]};
const neonHex=t=>t?.neon===5?null:validHex(t?.customNeon)?t.customNeon:neons[t?.neon]||null;

const engines=[{name:'Serie',hp:1,torque:1,mass:0},{name:'2.0 Turbo I4',hp:1.18,torque:1.13,mass:-22},{name:'3.0 Twin-Turbo I6',hp:1.43,torque:1.25,mass:45},{name:'4.0 V8',hp:1.64,torque:1.40,mass:72},{name:'Rotary 13B-T',hp:1.32,torque:1.09,mass:-64}];
const turbos=[{hp:1,torque:1,lag:0},{hp:1.12,torque:1.16,lag:.18},{hp:1.29,torque:1.32,lag:.48},{hp:1.46,torque:1.47,lag:.78}];

// Compact bounded edit history: a stroke is a zone, RGB color, brush width,
// erase flag, and integer points in normalized 0..1023 coordinates.
const FREE_PAINT_LIMIT=320,FREE_PAINT_POINTS=128,PAINT_ZONE_COUNT=5,PAINT_TILE=256,PAINT_ATLAS_W=768,PAINT_ATLAS_H=512;
function normalizeFreePaint(strokes){
 if(!Array.isArray(strokes))return [];
 return strokes.slice(-FREE_PAINT_LIMIT).flatMap(q=>{
   if(!q||!Array.isArray(q.points))return [];
   const points=q.points.slice(0,FREE_PAINT_POINTS).flatMap(p=>Array.isArray(p)&&Number.isFinite(+p[0]+ +p[1])?[[clamp(round(+p[0]*4)/4,0,1023),clamp(round(+p[1]*4)/4,0,1023)]]:[]);
   return points.length?[{zone:clamp(round(Number(q.zone)||0),0,PAINT_ZONE_COUNT-1),layer:clamp(round(Number(q.layer)||0),0,2),stamp:clamp(round(Number(q.stamp)||0),0,10),alpha:clamp(round(Number(q.alpha??100)||100),2,100),rotation:clamp(Number(q.rotation)||0,-180,180),color:validHex(q.color)?q.color:'#ffffff',size:clamp(round((Number(q.size)||5)*2)/2,.5,30),erase:!!q.erase,points}]:[]
 })
}
function migratePaintUV(strokes){
 return normalizeFreePaint(strokes).map(q=>({...q,points:q.points.map(([u,v])=>[q.zone===1||q.zone===3?1023-u:u,q.zone===2?1023-v:v])}))
}
// Three independent transparent paint layers. Erasing a layer reveals the
// underlying artwork; stamps and strokes share the same raster.
function paintBrushMask(stamp,X,Y){
 const r=hypot(X,Y);
 if(stamp===1)return .70+.24*cos(5*atan2(Y,X))-r;
 if(stamp===2)return .91-abs(X)-abs(Y);
 if(stamp===3)return min(.22-abs(X+.43*Y+(Y>0?.22:-.22)),.90-abs(Y));
 if(stamp===4)return min(.93-r,(wrap(floor((X+1)*3)+floor((Y+1)*3),2)===1?1:-1));
 if(stamp===7)return (.69+.29*cos(5*atan2(Y,X)+PI/2))-r;
 if(stamp===8)return .165-abs(r-.785);
 if(stamp===9)return min(.98-abs(X),.22-abs(Y));
 if(stamp===10)return 9;
 return 1.10-r
}
function paintAtlasPixels(strokes){
 const pixels=new Uint8Array(PAINT_ATLAS_W*PAINT_ATLAS_H*4),T=PAINT_TILE,W=PAINT_ATLAS_W;
 const layers=[0,1,2].map(i=>(strokes||[]).filter(q=>(q.layer||0)===i));
 for(const list of layers){
   if(!list.length)continue;
   const layer=new Uint8Array(pixels.length);
   for(const stroke of list){
     const {zone,color,size,erase,points}=stroke,stamp=[5,6].includes(stroke.stamp)?0:stroke.stamp||0,strength=(stroke.alpha??100)/100;
     if(!points?.length)continue;
     const col=parseInt(color.slice(1),16),C=[col>>16&255,col>>8&255,col&255],ox=zone%3*T,oy=floor(zone/3)*T;
     const ry=max(.9,size*T*.005)*(stamp?2.5:1),rx=ry*(zone<3?.48:.87),rot=(stroke.rotation||0)*PI/180;
     const dab=(u,v)=>{
       const x=1+u*(T-3)/1023,y=1+v*(T-3)/1023,extent=stamp?max(rx,ry):null;
       for(let i=max(1,floor(x-(extent||rx)-1));i<=min(T-2,Math.ceil(x+(extent||rx)+1));i++)for(let j=max(1,floor(y-(extent||ry)-1));j<=min(T-2,Math.ceil(y+(extent||ry)+1));j++){
         const dx=(i-x)/rx,dy=(j-y)/ry,X=dx*cos(rot)+dy*sin(rot),Y=-dx*sin(rot)+dy*cos(rot),r=hypot(X,Y);
         const mask=paintBrushMask(stamp,X,Y);
         const a=clamp(mask*min(rx,ry))*strength;if(a<=0)continue;
         const k=((oy+j)*W+ox+i)*4,old=layer[k+3]/255;
         if(erase){layer[k+3]=round(old*(1-a)*255);continue}
         const alpha=a+old*(1-a);
         for(let c=0;c<3;c++)layer[k+c]=round((C[c]*a+layer[k+c]*old*(1-a))/max(.001,alpha));
         layer[k+3]=round(alpha*255)
       }
     };
     if(stamp===10){for(let i=1;i<T-1;i++)for(let j=1;j<T-1;j++){const k=((oy+j)*W+ox+i)*4;for(let c=0;c<3;c++)layer[k+c]=C[c];layer[k+3]=erase?0:round(255*strength)}continue}
     dab(...points[0]);
     for(let j=1;j<points.length;j++){
       const a=points[j-1],b=points[j];
       if(stamp){dab(...b);continue}
       const n=max(1,Math.ceil(hypot(b[0]-a[0],b[1]-a[1])/max(3,size*1.15)));
       for(let i=1;i<=n;i++)dab(mix(a[0],b[0],i/n),mix(a[1],b[1],i/n))
     }
   }
   for(let k=0;k<pixels.length;k+=4){
     const a=layer[k+3]/255;if(!a)continue;
     const old=pixels[k+3]/255,alpha=a+old*(1-a);
     for(let c=0;c<3;c++)pixels[k+c]=round((layer[k+c]*a+pixels[k+c]*old*(1-a))/max(.001,alpha));
     pixels[k+3]=round(alpha*255)
   }
 }
 return pixels
}
const paintRasterCache=new WeakMap();
function cachedPaintAtlas(strokes){
 if(!strokes||!strokes.length)return null;
 let pixels=paintRasterCache.get(strokes);
 if(!pixels){pixels=paintAtlasPixels(strokes);paintRasterCache.set(strokes,pixels)}
 return pixels
}
function paintPanelUV(p,n,dims){
 const [x,y,z]=p,[nx,ny,nz]=n,[w,nose,tail,roof]=dims,side=abs(nx)>abs(nz),long=clamp((z-nose)/max(.01,tail-nose));
 let zone,u,v;
 if(ny>.58&&abs(ny)>=abs(nx)&&abs(ny)>=abs(nz)){zone=2;u=long;v=.5-x/(2*w)}
 else if(side||abs(z)<max(-nose,tail)*.48){zone=x<0?0:1;u=x<0?long:1-long;v=1-y/max(.01,roof)}
 else{zone=z<0?3:4;u=.5+(z<0?-x:x)/(2*w);v=1-y/max(.01,roof)}
 return {zone,u:clamp(u),v:clamp(v)}
}
function samplePaintAtlas(pixels,uv){
 const x=uv.zone%3*PAINT_TILE+1+round(uv.u*(PAINT_TILE-3)),y=floor(uv.zone/3)*PAINT_TILE+1+round(uv.v*(PAINT_TILE-3)),k=(y*PAINT_ATLAS_W+x)*4;
 return [pixels[k]/255,pixels[k+1]/255,pixels[k+2]/255,pixels[k+3]/255]
}
const tuneRanges={
 kitWidth:{min:65,max:145,step:5,def:100,label:'Bodykit · Breite',unit:'%',part:'kit'},
 kitHeight:{min:-3,max:7,step:1,def:0,label:'Bodykit · Höhe',unit:' cm',part:'kit'},
 kitLength:{min:70,max:115,step:5,def:100,label:'Bodykit · Schwellerlänge',unit:'%',part:'kit'},
 kitOffset:{min:-12,max:12,step:2,def:0,label:'Bodykit · Schwellerposition',unit:' cm',part:'kit'},
 bodyWidth:{min:92,max:112,step:2,def:100,label:'Karosseriebreite',unit:'%'},
 wheelSize:{min:90,max:110,step:2,def:100,label:'Raddurchmesser (beide)',unit:'%'},
 frontWheelSize:{min:86,max:116,step:2,def:100,label:'Vorderachse · Raddurchmesser',unit:'%'},
 rearWheelSize:{min:86,max:120,step:2,def:100,label:'Hinterachse · Raddurchmesser',unit:'%'},
 frontRimSize:{min:84,max:112,step:2,def:100,label:'Vorderachse · Felgengrösse',unit:'%'},
 rearRimSize:{min:84,max:112,step:2,def:100,label:'Hinterachse · Felgengrösse',unit:'%'},
 rearLipWidth:{min:80,max:115,step:5,def:100,label:'Hecklippe · Breite',unit:'%',part:'rearLip'},
 rearLipDepth:{min:70,max:145,step:5,def:100,label:'Hecklippe · Tiefe',unit:'%',part:'rearLip'},
 rearLipHeight:{min:-3,max:6,step:1,def:0,label:'Hecklippe · Höhe',unit:' cm',part:'rearLip'},
 frontWheelWidth:{min:82,max:124,step:3,def:100,label:'Vorderachse · Reifenbreite',unit:'%'},
 rearWheelWidth:{min:82,max:124,step:3,def:100,label:'Hinterachse · Reifenbreite',unit:'%'},
 frontWheelOffset:{min:-3,max:9,step:1,def:0,label:'Vorderachse · Spurversatz je Rad',unit:' cm'},
 rearWheelOffset:{min:-3,max:9,step:1,def:0,label:'Hinterachse · Spurversatz je Rad',unit:' cm'},
 frontWheelCamber:{min:-12,max:6,step:.5,def:0,label:'Vorderachse · Radsturz',unit:'°'},
 rearWheelCamber:{min:-12,max:6,step:.5,def:0,label:'Hinterachse · Radsturz',unit:'°'},
 rideHeight:{min:-4,max:10,step:1,def:0,label:'Bodenfreiheit',unit:' cm'},
 wingWidth:{min:75,max:125,step:5,def:100,label:'Spoilerbreite',unit:'%',part:'wing'},
 wingHeight:{min:-5,max:18,step:1,def:0,label:'Spoilerhöhe',unit:' cm',part:'wing'},
 wingDepth:{min:65,max:150,step:5,def:100,label:'Spoilertiefe',unit:'%',part:'wing'},
 wingTilt:{min:-12,max:18,step:1,def:0,label:'Spoilerwinkel',unit:'°',part:'wing'},
 lampSize:{min:75,max:125,step:5,def:100,label:'Scheinwerfergröße',unit:'%'},
 splitterLength:{min:75,max:140,step:5,def:100,label:'Splitterlänge',unit:'%',part:'splitter'},
 exhaustLength:{min:70,max:150,step:5,def:100,label:'Endrohrlänge',unit:'%',part:'exhaust'},
 exhaustDiameter:{min:75,max:135,step:5,def:100,label:'Endrohrdurchmesser',unit:'%',part:'exhaust'},
 wrapScale:{min:60,max:180,step:10,def:100,label:'Mustergrösse',unit:'%',part:'livery'},
 tyreStripeWidth:{min:50,max:160,step:10,def:100,label:'Reifenstreifen · Breite',unit:'%',part:'tyreWall'},
 tyreTextSize:{min:60,max:110,step:5,def:100,label:'Reifenschrift · Grösse',unit:'%',part:'tyreText'}
};
const tuneValue=(t,k)=>{const r=tuneRanges[k]||tuneRanges[k==='wheelWidth'?'frontWheelWidth':'frontWheelOffset'],legacy=k.endsWith('WheelWidth')?'wheelWidth':k.endsWith('WheelOffset')?'wheelOffset':k.endsWith('WheelSize')?'wheelSize':null,n=Number(t?.[k]??(legacy?t?.[legacy]:undefined));return Number.isFinite(n)?clamp(n,r.min,r.max):r.def};
const validHex=h=>typeof h==='string'&&/^#[0-9a-fA-F]{6}$/.test(h);
function paintHex(t,zone=0){
 const main=validHex(t?.customPaint)?t.customPaint:paints[t?.paint]||paints[0];
 if(zone===0)return main;
 const custom=zone===1?t?.customPaint2:t?.customPaint3;
 const index=zone===1?t?.paint2:t?.paint3;
 if(validHex(custom))return custom;
 if(index>0&&paints[index-1])return paints[index-1];
 // A wrap with automatic colours is legible even on a car that has not
 // purchased secondary paint. Explicit secondary colours always take precedence.
 if(t?.livery){
   const n=parseInt(main.slice(1),16),lum=((n>>16)*.299+(n>>8&255)*.587+(n&255)*.114)/255;
   if(zone===1)return t.livery===1?(lum>.53?'#25283d':'#f6f4ee'):t.livery===2?'#263044':'#44234a';
   return t.livery===2?'#ed453d':t.livery===3?'#ffa7d3':'#fa3577'
 }
 return main
}
function finishZone(t,zone=0){return zone===0?(t?.finish||0):((zone===1?t?.finish2:t?.finish3)||0)>0?(zone===1?t.finish2:t.finish3)-1:(t?.finish||0)}
function vehicleShape(id,t={}){
 const extension=kitExtension(id,t),width=(policeShapes[id]?.w??([1.006,.965,1.045,.89,.985,.963,.925,.925,.865,1.025,.88,.86,.87,.90,...Object.values(newCars).map(d=>d.w)][id]||.96))+extension,flare=(bodyDesign(id)?.flare||0)*.72;
 const bodyScale=tuneValue(t,'bodyWidth')/100*(isKei(id)?.84:1),baseScale=(isKei(id)?.84:id===4?.965:1),frontWheelScale=tuneValue(t,'frontWheelSize')/100*baseScale,rearWheelScale=tuneValue(t,'rearWheelSize')/100*baseScale,wheelScale=(frontWheelScale+rearWheelScale)*.5,slim=isKei(id)?.80:1,frontTyreScale=tuneValue(t,'frontWheelWidth')/100*slim,rearTyreScale=tuneValue(t,'rearWheelWidth')/100*slim,inset=isKei(id)?.062:0,frontHalf=(width-.091-extension*.31)*bodyScale-inset+flare+tuneValue(t,'frontWheelOffset')/100,rearHalf=(width-.091-extension*.31)*bodyScale-inset+flare+tuneValue(t,'rearWheelOffset')/100;
 return {width:width*bodyScale,bodyScale,wheelScale,frontWheelScale,rearWheelScale,frontRadius:.362*frontWheelScale,rearRadius:.362*rearWheelScale,frontTyreScale,rearTyreScale,frontHalf,rearHalf,tyreScale:(frontTyreScale+rearTyreScale)*.5,half:(frontHalf+rearHalf)*.5,radius:.362*wheelScale,ride:tuneValue(t,'rideHeight')/100}
}
// Tyre print: own invented labels, the last entry uses the player's own text.
const tyrePalette=[['Weiss','f1f0ea'],['Creme','e6d9b8'],['Gelb','f2c531'],['Orange','ee7b26'],['Rot','d32f35'],['Pink','f0559f'],['Violett','8d55d8'],['Blau','2f78dc'],['Türkis','35b8b0'],['Grün','4aa84c'],['Gold','c2a052'],['Silber','b5bcc3']].map(([name,color])=>({name,color}));
const tyreTexts=['','SAKURA','OVERDRIVE','TOUGE','DRIFT','KAIHAMA GP','YUKIMI ICE','RACING 7','SEMI SLICK'];
const normalizeTyreText=value=>String(value??"").toUpperCase().replace(/[^A-Z0-9 -]/g,"").slice(0,12);
const tyreLabel=t=>(t?.tyreText===tyreTexts.length?normalizeTyreText(t.tyreCustom):tyreTexts[t?.tyreText]||'').trim();
const normalizePlateText=value=>String(value??"").toUpperCase().replace(/[^A-Z0-9 -]/g,"").slice(0,8);
const standard=(i)=>({...oldStandard(i),...newCars[i]?.stock});
const oldStandard=(i)=>({paint:[0,2,3,7,4,0,2,2,0,0,4,3,0,4][i]||0,neon:[0,1,5,5,1][i]??5,rim:i===9?13:i===5?1:i%3,rimFinish:i===9?2:0,wing:0,kit:0,rearLip:0,frontBrakeColor:0,rearBrakeColor:0,livery:i===9?12:0,tyre:[0,1,2,2,1,0,2,1,0,2,0,2,1,0][i]||0,engine:0,brakes:0,boost:0,susp:0,finish:i===5||i===9?2:0,hood:i===7||i===9?2:0,splitter:0,exhaust:0,driveTrain:0,engineSwap:0,turbo:0,headlight:0,taillight:0,rallyLights:0,roofLights:0,popupMode:0,plateText:"",rimColor:0,rimLipColor:0,customRimColor:'',customRimLip:'',customTyreWall:'',customTyreText:'',customBrakeFront:'',customBrakeRear:'',tyreWall:0,tyreWallColor:0,tyreText:0,tyreTextColor:0,tyreCustom:"MEIN STYLE",lampHousing:0,lampTint:0,lampPower:1,wingMaterial:0,freePaint:[],paintUVVersion:2,windowColor:"#293b4b",windowTint:35,gears:0,paint2:0,paint3:0,finish2:0,finish3:0,customPaint:i===9?'#c7d0db':'',customPaint2:i===9?'#145cba':'',customPaint3:i===9?'#163563':'',customNeon:'',...Object.fromEntries(Object.entries(tuneRanges).map(([k,r])=>[k,r.def]))});
const blankProfile=()=>({mapTheme:"auto",manualShift:false,credits:8500,active:0,owned:models.map((_,i)=>i===0),cars:models.map((_,i)=>standard(i)),best:{},jumpRecords:{},speedRecords:{},pursuitRecords:{bounty:0,time:0,wrecks:0},repairKits:1,roster:2,sound:true,npcVolume:2,sirenVolume:2,policeRadioVolume:2,policeRadioCaptions:false,policeRadioAudioVersion:80,policeRadioVoice:'natural',quality:1,autoQuality:0,fixedGraphics:true,autoClock:true,autoSeason:true,km:0,discovered:{},cinematic:true,weather:0,resolution:0,webgpu:false,hdr:false,rayTracing:false,antialias:1,autoExposure:true,headlightShadows:true,headlightTerrainShadows:false,farShadows:true,gpuTiming:false,sharpen:1,fov:55,hdrPeak:2,hdrPeakScale:null,hdrPaperWhite:100,hdrBlackPoint:0,ambientBrightness:100,nightBrightness:100,motionBlur:1,depthOfField:0,colorGrade:1,normalDetail:1,textureFilter:0,visualFilter:0,postBloom:1,postFlare:1,postVignette:1,heatHaze:1,lightShafts:1,groundMist:1,roadSpray:1,postGrain:0,postChromatic:0,postExposure:0,fixedHour:16.8,fixedSeason:0});
const calibrationRanges={
 ambientBrightness:{min:40,max:200,step:5,def:100,unit:'%'},
 nightBrightness:{min:25,max:200,step:5,def:100,unit:'%'},
 hdrPaperWhite:{min:60,max:160,step:5,def:100,unit:'%'},
 hdrPeakScale:{min:100,max:600,step:5,def:220,unit:'%'},
 hdrBlackPoint:{min:0,max:8,step:.5,def:0,unit:'%'}
};
function calibrationValue(key,p=profile){
 const r=calibrationRanges[key];if(!r)return 0;
 const legacy=key==='hdrPeakScale'?([145,220,300,400][(p.hdrPeak||2)-1]||220):r.def;
 const n=p[key]==null?legacy:Number(p[key]);
 return clamp(Number.isFinite(n)?n:legacy,r.min,r.max)
}
function sceneAmbientScale(day,studio=false,p=profile){
 const a=calibrationValue('ambientBrightness',p),n=calibrationValue('nightBrightness',p);
 return (studio?a:mix(n,a,clamp(day)))/100
}
let profile=blankProfile(),saveOK=true,renderBudget=0,mobilePerf=false;
// Session-local recovery: never overwrite garage, progress or quality preferences.
let graphicsSafety=false,graphicsSafetyAuto=false;
// Optional log module; the simulation also runs without it.
const gfxNote=(type,text,urgent)=>{if(typeof gfxLog==='function')gfxLog(type,text,urgent)};
const AUTO_QUALITY=['Fest','Sanft','FPS zuerst'];
try{
 // A shareable recovery URL also works when the browser crashes before
 // dispatching a context-loss event. It affects only the current session.
 const requested=typeof location!=='undefined'&&new URLSearchParams(location.search).get('safe')==='1';
 const stored=sessionStorage.getItem('sakura-graphics-safety');graphicsSafetyAuto=!requested&&stored==='auto';
 graphicsSafety=requested||stored==='1'||graphicsSafetyAuto;
 if(requested)sessionStorage.setItem('sakura-graphics-safety','1')
}catch{}
// Shadows, reflections and ground plants have their own fixed levels, 0 to 3.
// graphicsTrial holds the values of a running graphics test, never saved.
let graphicsTrial=null;
const gfxLevel=k=>graphicsSafety?0:graphicsTrial?.[k]!=null?graphicsTrial[k]:max(0,(profile[k]??profile.quality)-(mobilePerf&&profile[k]==null?1:0));
// Needed while the save is read below, so it has to stand above it.
const REPAIR_KIT_MAX=3;
const effectiveBudget=()=>graphicsSafety?3:profile.fast120===false?0:profile.turbo120===true?3:renderBudget;
try {
  const saved=JSON.parse(localStorage.getItem('sakura-garage-v3'));
  if(saved&&saved.cars?.length>=3&&saved.owned?.[saved.active]&&Number.isFinite(saved.credits))profile={...profile,...saved,roster:saved.roster||1};
  profile.cars=models.map((_,i)=>{
    const old={...profile.cars[i]},t={...standard(i),...old};
    // v121: new cars start in one colour. Untouched v116 factory colours follow.
    if(!profile.plainCars){const s=standard(i);if(i===15&&t.customPaint2==='#22242a'&&t.finish2===1){t.customPaint2=s.customPaint2;t.finish2=s.finish2}if(i===16&&t.customPaint3==='#efe6cf')t.customPaint3=s.customPaint3}
    for(const axle of ['front','rear'])for(const prop of ['Width','Offset','Size'])if(old[axle+'Wheel'+prop]==null&&old['wheel'+prop]!=null)t[axle+'Wheel'+prop]=old['wheel'+prop];
    for(const k of Object.keys(tuneRanges))t[k]=tuneValue(t,k);
    for(const k of ['customPaint','customPaint2','customPaint3','customNeon','customRimColor','customRimLip','customTyreWall','customTyreText','customBrakeFront','customBrakeRear'])if(!validHex(t[k]))t[k]='';
    for(const k of ['paint2','paint3'])t[k]=clamp(round(Number(t[k])||0),0,paints.length);
    for(const k of ['finish2','finish3'])t[k]=clamp(round(Number(t[k])||0),0,6);
    t.finish=clamp(round(Number(t.finish)||0),0,5);delete t.stickers;t.freePaint=old.paintUVVersion===2?normalizeFreePaint(t.freePaint):migratePaintUV(t.freePaint);t.paintUVVersion=2;t.windowColor=validHex(t.windowColor)?t.windowColor:"#293b4b";t.windowTint=clamp(Number(t.windowTint)||0,0,80);
    for(const [k,n] of Object.entries({driveTrain:3,engineSwap:4,turbo:3,headlight:16,taillight:18,hood:11,exhaust:12,tyreWall:9,tyreWallColor:tyrePalette.length-1,tyreText:tyreTexts.length,tyreTextColor:tyrePalette.length-1,rallyLights:3,roofLights:3,popupMode:1,lampHousing:3,lampTint:4,lampPower:3,wing:17,rimColor:rimColors.length-1,rimLipColor:rimColors.length-1,rearLip:5,frontBrakeColor:brakePalette.length-1,rearBrakeColor:brakePalette.length-1,wingMaterial:3,kit:kitExtra.length-1,livery:24,rim:rimStyles.length-1,rimFinish:rimFinishes.length-1}))t[k]=clamp(round(Number(t[k])||0),0,n);
    if(old.rimColor!=null&&old.customRimLip==null){if(old.rimColor===rimColors.length)t.rimColor=0;else t.customRimColor=''}
    t.plateText=normalizePlateText(t.plateText);t.tyreCustom=normalizeTyreText(t.tyreCustom);
    return t
  });
  profile.plainCars=true;
  profile.mapTheme=["auto","day","night"].includes(profile.mapTheme)?profile.mapTheme:"auto";
  profile.manualShift=profile.manualShift===true;profile.rayTracing=profile.rayTracing===true;profile.antialias=clamp(round(Number(profile.antialias)||0),0,4);profile.resolution=clamp(round(Number(profile.resolution)||0),0,5);profile.weather=clamp(round(Number(profile.weather)||0),0,11);profile.fov=clamp(round(Number(profile.fov)||55),40,90);profile.hdrPeak=clamp(round(Number(profile.hdrPeak)||2),1,4);
  for(const k of Object.keys(calibrationRanges))profile[k]=calibrationValue(k,profile);
  profile.npcVolume=clamp(round(Number(profile.npcVolume??2)||0),0,3);profile.sirenVolume=clamp(round(Number(profile.sirenVolume??2)||0),0,3);profile.policeRadioVolume=clamp(round(Number(profile.policeRadioVolume??2)||0),0,3);// v80: audible radio is the standard, including an existing v78/79 save.
  if(saved?.policeRadioAudioVersion!==80){profile.policeRadioAudioVersion=80;profile.policeRadioCaptions=false;if(!profile.policeRadioVolume)profile.policeRadioVolume=2}else profile.policeRadioCaptions=profile.policeRadioCaptions===true;profile.policeRadioVoice=profile.policeRadioVoice==='classic'?'classic':'natural';
  for(const k of ['motionBlur','depthOfField','colorGrade','postBloom','postFlare','postVignette','heatHaze','lightShafts','groundMist','roadSpray','postGrain','postChromatic'])profile[k]=clamp(round(Number(profile[k])||0),0,2);
  profile.repairKits=clamp(round(Number(profile.repairKits??1)||0),0,REPAIR_KIT_MAX);
  profile.normalDetail=clamp(round(Number(profile.normalDetail??1)||0),0,3);profile.sharpen=clamp(round(Number(profile.sharpen??1)||0),0,2);profile.autoExposure=profile.autoExposure!==false;profile.headlightShadows=profile.headlightShadows!==false;profile.headlightTerrainShadows=false;profile.farShadows=profile.farShadows!==false;profile.gpuTiming=profile.gpuTiming===true;
  profile.textureFilter=clamp(round(Number(profile.textureFilter)||0),0,6);
  profile.visualFilter=clamp(round(Number(profile.visualFilter)||0),0,6);
  profile.postExposure=clamp(round(Number(profile.postExposure)||0),-2,2);
  profile.autoSeason=profile.autoSeason!==false;profile.autoClock=profile.autoClock!==false;
  profile.fixedHour=wrap(Number.isFinite(Number(profile.fixedHour))?Number(profile.fixedHour):16.8,24);profile.fixedSeason=wrap(round(Number(profile.fixedSeason)||0),4);
  profile.quality=clamp(round(Number(profile.quality)||0),0,3);
  // v126: settings stay as chosen. Saves from before are switched over once.
  profile.autoQuality=saved?.fixedGraphics===true?clamp(round(Number(profile.autoQuality)||0),0,2):0;
  if(saved?.fixedGraphics!==true){profile.turbo120=false;profile.fixedGraphics=true}
  for(const k of ['shadowLevel','reflectLevel','plantLevel'])if(profile[k]!=null)profile[k]=clamp(round(Number(profile[k])||0),0,3);
  profile.owned=models.map((_,i)=>i===0||!!profile.owned[i]);
  if(!profile.owned[profile.active])profile.active=0;
  let pb=Number(localStorage.getItem('sakuraBest'));if(pb>0)profile.legacy=pb;
}catch(e){saveOK=false}
function saveGame(){try{localStorage.setItem('sakura-garage-v3',JSON.stringify(graphicsTrial?.kept?{...profile,...graphicsTrial.kept}:profile));saveOK=true}catch(e){saveOK=false}}
// Small arcade balance adjustment, applied after each car and tune modifier.
const roadPerformance={speed:.95,acceleration:1.045};
function spec(i=profile.active,c=profile.cars[i]){
 const m=models[i],e=engines[c.engineSwap]||engines[0],t=turbos[c.turbo]||turbos[0],mass=m.mass+e.mass;
 const drivetrain=c.driveTrain===1?'AWD':c.driveTrain===2?'RWD':c.driveTrain===3?'FWD':m.drive;
 return {...m,mass,drive:drivetrain,hp:round(m.hp*(1+.12*c.engine)*e.hp*t.hp),limit:(m.limit+4.2*c.engine)*Math.pow(e.hp*t.hp,.34)*(c.gears===1?.91:c.gears===2?1.10:1)*roadPerformance.speed,acc:m.acc*(1+c.engine*.113)*e.torque*(m.mass/mass)*(c.gears===1?1.16:c.gears===2?.94:1)*roadPerformance.acceleration,turbo:t,brake:14.6+c.brakes*1.65,spring:12+c.susp*2.1,turn:1+.055*c.susp,tyre:c.tyre,
   grip:m.grip*(1+.038*c.susp),nitro:100+c.boost*26,extra:8+1.6*c.boost};
}
function spawn(pt,car=profile.active,tune=profile.cars[car]){
  let s=spec(car,tune);return {x:pt.x,z:pt.z,y:driveHeight(pt.x,pt.z),a:pt.a,vy:0,air:0,airTime:0,jumpDist:0,jumpPeak:0,lastJump:null,launchRamp:null,flightPitch:0,flightPitchRate:0, vx:0,vz:0,steer:0,rot:0,roll:0,pitch:0,heave:0,heaveRate:0,bodyPitch:0,pitchRate:0,spin:0,rearSpin:0,burnout:0,
    speed:0,u:0,slip:0,drift:0,signal:0,signalAt:0,dirt:0,bodyWet:0,washing:false,damage:0,frontDamage:0,rearDamage:0,leftDamage:0,rightDamage:0,steerDamage:0,wheelTravel:[0,0,0,0],wheelVel:[0,0,0,0],wheelCompression:[0,0,0,0],wheelPlane:null,wheelClock:0,wheelContactFactor:1,loadFront:.51,loadSide:0,turboPressure:0,frontSpin:0,braking:false,boosting:false,boostVisual:0,nitro:s.nitro,gear:1,manualGear:null,shiftCut:0,shiftRequest:0,rpm:.14,hit:0,ground:surface(pt.x,pt.z),spec:s,id:car};
}
function collide(v,x,z,rad,b,other=false){
 if(b.breakable?.broken||b.visionOnly||b.layer&&!solidVertical(b,v.y+.55,.62))return;
 let dx=x-b.x,dz=z-b.z;
 const obb=b.obb,ca=obb?cos(obb.a):1,sa=obb?sin(obb.a):0,w=obb?.w??b.w,l=obb?.l??b.l;
 if(obb){const tx=dx*ca+dz*sa;dz=dx*sa-dz*ca;dx=tx}
 // Clear objects only when the vehicle is actually above them.
 if(!b.layer&&b.h!=null&&v.y>height(b.x,b.z)+b.h+.7)return;
 if(v.air>1.5&&!b.l&&b.h==null)return;
 let inner=null;
 if(l&&abs(dx)<w&&abs(dz)<l){
   const xgap=w-abs(dx),zgap=l-abs(dz);
   inner=xgap<zgap?{x:sign(dx)||1,z:0,d:-xgap}:{x:0,z:sign(dz)||1,d:-zgap};
 }
 if(l){dx-=clamp(dx,-w,w);dz-=clamp(dz,-l,l)}else rad+=b.w;
 let d=dx*dx+dz*dz;if(d>=rad*rad)return;
 d=sqrt(d);if(inner){dx=inner.x;dz=inner.z;d=1}else if(d<.0001){
   const speed=hypot(v.vx,v.vz);
   if(b.breakable&&speed>.01){dx=-v.vx/speed;dz=-v.vz/speed}else{dx=sin(v.a);dz=-cos(v.a)}
   d=1
 }
 dx/=d;dz/=d;if(inner)d=inner.d;
 if(obb){const nx=dx*ca+dz*sa;dz=dx*sa-dz*ca;dx=nx}
 const closing=(v.vx-(b.vx||0))*dx+(v.vz-(b.vz||0))*dz;
 if(b.breakable){
   const cfg=roadsideTypes[b.breakable.t];
   if(-closing>=cfg.threshold){
     breakRoadside(b.breakable,v,-closing,dx,dz);
     return {impact:-closing*cfg.drag,nx:dx,nz:dz,broken:true}
   }
   // A gentle contact deflects softly; it does not bounce the car off a cone.
   if(closing<0){const k=max(0,rad-d+.005)*.25;v.x+=dx*k;v.z+=dz*k;v.vx-=closing*dx*.18;v.vz-=closing*dz*.18}
   return
 }
 let k=rad-d+.01;v.x+=dx*k;v.z+=dz*k;
 if(closing<0){
   // Small speed-dependent restitution: release the car from the wall,
   // without the old pinball rebound. Scraping contacts get almost no bounce.
   const restitution=other?0:clamp((-closing-.6)*.009,.025,.13);
   const impulse=-closing*(other?.83:1+restitution);
   v.vx+=impulse*dx;v.vz+=impulse*dz;
   if(!other){
     wallScrape(v,dx,dz,-closing)
   }
   v.rot*=other?.78:.82;
   if(closing<-3)v.hit=max(v.hit,min(1,-closing/22));
   // Only genuine new contacts carry an impact event, not persistent overlap.
   if(!other&&typeof registerPlayerImpact==='function'&&v===player)registerPlayerImpact(-closing,dx,dz);
   if(!other&&v.police&&!v.wreck&&typeof damagePolice==='function')damagePolice(v,-closing*(v.heavyPolice?.62:.82),false,{nx:dx,nz:dz});
   return {impact:-closing,nx:dx,nz:dz}
 }
 if(!other)wallScrape(v,dx,dz,0);
}
// A tyre can push against the surface, but cannot pull the vehicle down.
// On a convex crest the required normal acceleration is v² times the local
// curvature. If gravity cannot keep the chassis following that curvature,
// release contact with the actual slope velocity instead of gluing it down.
const GRAVITY=9.81;
function crestContact(x,z,dx,dz,speed,wheelbase){
 const span=clamp(wheelbase*.49,1.05,1.65),center=height(x,z);
 const back=height(x-dx*span,z-dz*span),ahead=height(x+dx*span,z+dz*span);
 const curvature=(ahead-2*center+back)/(span*span);
 const h=.28,tangent=(height(x+dx*h,z+dz*h)-height(x-dx*h,z-dz*h))/(2*h);
 return {curve:curvature,required:curvature*speed*speed,vy:tangent*speed,pitch:Math.atan(tangent)}
}
function beginFlight(v,y,vy,ramp=null,pitch=null,rate=0){
 v.vy=vy;v.y=y;v.air=.01;v.airTime=0;v.jumpDist=0;v.jumpPeak=0;v.launchRamp=ramp;
 v.flightPitch=clamp(pitch??Math.atan2(vy,max(5,hypot(v.vx,v.vz))),-.67,.67);
 v.flightPitchRate=clamp(rate,-.85,.65);
}
// Fixed-step, body-frame arcade model. Tyres steer the velocity vector at a
// rate limited by available grip. Handbraking reduces rear lateral force.
function waterDepth(x,z){
 if(canalAt(x,z)&&!bridgeAt(x,z))return max(0,-.85-height(x,z));
 if(lakeAt(x,z))return max(0,fujiLake.level-height(x,z));
 const c=creekAt(x,z);return c&&c.d<c.width?(.25+.39*(1-smooth(0,c.width,c.d)))*c.fade:0
}
const potholes=[],potholeGrid=new Map();
function planPotholes(){
 potholes.length=0;potholeGrid.clear();const r=rng(52974);
 for(const road of roads){
   if(road.airport||road.airportAccess||road.highway||road.circuit)continue;
   for(let at=31+r()*27;at<road.length-25;at+=37+r()*44){
     const side=r()<.5?-1:1,q=road.at(at,side*(road.width*(.17+r()*.52)));
     if(q.z>130&&abs(q.x)<360||reservedLand(q.x,q.z,1.8)||stuntStrip(q.x,q.z)||junctionPad(q.x,q.z,3)||tunnelAt(q.x,q.z)>.02||nearest(q.x,q.z).r!==road)continue;
     const o={...q,road,rx:.23+r()*.42,rz:.32+r()*.67,deep:.035+r()*.065,phase:r()*TAU};
     potholes.push(o);indexRect(potholeGrid,o,o.x-1.1,o.z-1.1,o.x+1.1,o.z+1.1)
   }
 }
}
function potholeDepth(x,z){
 let d=0;for(const o of potholeGrid.get(gridKey(x,z))||[]){
   const q=localAt(o,x,z),v=hypot(q.s/o.rx,q.f/o.rz);if(v<1)d=max(d,o.deep*(1-smooth(.28,1,v)))
 }return d
}
function roadRelief(x,z,g){
 const broad=sin(x*.78+z*.41)*cos(z*.91-x*.19),chips=sin(x*2.38-z*1.67)*cos(z*2.12+x*.57);
 return broad*[.010,.040,.042][g]+chips*[.004,.028,.026][g]-(g===2?0:potholeDepth(x,z))
}
// Four spring/damper states independently follow wheel contact patches.
// The average plane supports the body; residual diagonal motion articulates
// the suspension rather than moving every wheel with one body animation.
function updateWheelSuspension(v,dt,g,force=false){
 if(v.truck||v.flip||v.showroom)return;
 v.wheelClock=(v.wheelClock||0)+dt;
 const close=typeof player==='undefined'||v===player||dist2(v,player)<55;
 const interval=v===player?1/60:close?1/30:1/12;
 if(!force&&v.wheelClock<interval-.00001)return;
 dt=clamp(v.wheelClock,.005,.10);v.wheelClock=0;
 const tune=v.tune||profile.cars[v.id]||standard(v.id),shape=vehicleShape(v.id,tune);
 const half=[shape.frontHalf,shape.frontHalf,shape.rearHalf,shape.rearHalf],axle=v.spec.base*.5,ca=cos(v.a),sa=sin(v.a);
 const travel=v.wheelTravel||(v.wheelTravel=[0,0,0,0]),vel=v.wheelVel||(v.wheelVel=[0,0,0,0]),compression=v.wheelCompression||(v.wheelCompression=[0,0,0,0]);
 if(v.air>0){for(let i=0;i<4;i++){travel[i]=expTo(travel[i],-.065,12,dt);vel[i]*=.65;compression[i]=0}v.wheelPlane=null;v.wheelContactFactor=1;return}
 const h=[];
 for(let i=0;i<4;i++){
   const side=i%2?1:-1,f=i<2?axle:-axle;
   const x=v.x+ca*side*half[i]+sa*f,z=v.z+sa*side*half[i]-ca*f;
   h.push(driveHeight(x,z,v.y)+roadRelief(x,z,g)*(1-smooth(0,.9,v.air||0)))
 }
 const front=(h[0]+h[1])*.5,rear=(h[2]+h[3])*.5,mean=(front+rear)*.5;
 const cross=(h[1]+h[3]-h[0]-h[2])/(2*(half[0]+half[2]));
 const longitudinal=(front-rear)/max(1,v.spec.base);
 const old=v.wheelPlane,filter=old&&hypot(v.x-old.x,v.z-old.z)<3.5,ratePlane=g===0?19:7.8;
 const pitch=clamp(Math.atan(longitudinal),-.47,.47),roll=clamp(Math.atan(cross),-.40,.40),lift=clamp(mean-v.y,-.19,.22);
 v.wheelPlane={pitch:filter?expTo(old.pitch,pitch,ratePlane,dt):pitch,roll:filter?expTo(old.roll,roll,ratePlane,dt):roll,lift:filter?expTo(old.lift,lift,ratePlane,dt):lift,x:v.x,z:v.z};
 const soft=g===1? .70:g===2?.80:1,rate=(14+v.spec.spring*.25)*soft,drag=2*rate*(g===0?.89:1.02),steps=max(1,Math.ceil(dt/(1/60))),step=dt/steps;
 let grip=0;
 for(let i=0;i<4;i++){
   const side=i%2?1:-1,f=i<2?axle:-axle,baseline=mean+longitudinal*f+cross*side*half[i];
   const limit=g===0?.13:.22,residual=clamp(h[i]-baseline,-limit,limit);
   for(let k=0;k<steps;k++){vel[i]+=(rate*rate*(residual-travel[i])-drag*vel[i])*step;travel[i]=clamp(travel[i]+vel[i]*step,-limit-.02,limit+.02)}
   compression[i]=clamp(.42+travel[i]*2.7+(i<2?1:-1)*((v.loadFront??.51)-.5)*.78+side*(v.loadSide||0)*.6,0,1);
   grip+=1-.13*smooth(.18,.85,abs(vel[i]))
 }
 v.wheelContactFactor=grip*.25
}
// Six forward ratios with pedal-assisted reverse. A shift is an edge-triggered command
// on the vehicle, not a continuously held input consumed by every physics step.
const manualRatios=[0,.222,.372,.525,.688,.848,1.0];
function manualGearLimit(v,gear){return gear<0?15:gear>0?max(14,v.spec.limit*manualRatios[gear]):0}
function queueGearShift(v,dir){
 if(!profile.manualShift||!v||!dir)return false;
 v.shiftRequest=clamp((v.shiftRequest||0)+sign(dir),-3,3);return true
}
function updateManualGear(v,u,speed,dt){
 const enabled=profile.manualShift===true&&v===player;
 if(!enabled){v.manualGear=null;v.shiftRequest=0;v.shiftCut=0;return null}
 if(v.manualGear==null){v.manualGear=speed<2||u<-.45?1:clamp(v.gear||1,1,6);if(u>=0)while(v.manualGear<6&&speed>manualGearLimit(v,v.manualGear))v.manualGear++}
 v.shiftCut=max(0,(v.shiftCut||0)-dt);
 const dir=sign(v.shiftRequest||0);
 if(dir){
   v.shiftRequest-=dir;
   const next=clamp(v.manualGear+dir,1,6);
   // Reverse is still selected using the brake/reverse pedal. Reject
   // downshifts that would mechanically over-rev the selected ratio.
   const permitted=u>-.9&&(dir>0||speed<=manualGearLimit(v,next)*1.07);
   if(next!==v.manualGear&&permitted){v.manualGear=next;v.shiftCut=.13}
 }
 return v.manualGear
}
// Snow tyres retain a useful edge, but packed snow is slippery even on asphalt.
function winterGripFactor(snow,tyre,g){
 const loss=tyre===3?(g===0?.10:g===1?.09:.13):(g===0?.27:g===1?.23:.30);
 return 1-clamp(snow)*loss
}
// Player-only arcade durability; NPC integrity and collision impulses remain unchanged.
const playerDamageRate={body:.72,panels:.85};
function damageWearRate(v){return typeof player!=="undefined"&&v===player?playerDamageRate.body:1}
// Relative remaining damage reserve for the engine HUD. Use the same
// general/front damage weights as drive()'s existing engine power penalty.
// Zero is the existing maximum engine damage, not a new immobilization rule.
function engineCondition(v){
 const general=clamp(v.damage||0,0,.84),front=clamp(v.frontDamage||0);
 return clamp(1-(.28*general+.26*front)/(.28*.84+.26))
}
// Below this reserve the engine only runs in emergency mode (free ride, chase).
const ENGINE_BROKEN=.15;
function engineBroken(v){return engineCondition(v)<=ENGINE_BROKEN}
function engineLimp(v){return typeof player!=='undefined'&&v===player&&typeof race!=='undefined'&&(race?.index===0||race?.index===4)&&engineBroken(v)}
function drive(v,input,dt,snow=0){
 const cfg=v.spec, g=v.ground=surface(v.x,v.z),forward=sin(v.a),north=cos(v.a);
 const u=v.vx*forward-v.vz*north, sideways=v.vx*north+v.vz*forward;
 const speed=hypot(u,sideways),st=clamp(input.steer,-1,1),oldVx=v.vx,oldVz=v.vz,oldX=v.x,oldZ=v.z,wasAir=v.air>0;
 v.hit=max(0,v.hit-dt*2.5);
 v.steer=expTo(v.steer,st,abs(st)>.02?6.8:10,dt);
 const hand=input.hand&&speed>3.5,awd=cfg.drive==='AWD',fwd=cfg.drive==='FWD',driftTyre=cfg.tyre===2;
 const wet=typeof weatherState!=='undefined'?(weatherState.wet||0):0;
 const damage=clamp(v.damage||0),frontDamage=v.frontDamage||0,rearDamage=v.rearDamage||0;
 const transfer=clamp(v.loadFront??.51,.24,.79),sideTransfer=abs(v.loadSide||0);
 const powder=snow>.005?snow*snowBaseDepthAt(v.x,v.z):0,sand=biomeWeight(duneCoast,v.x,v.z)*(g===0?0:1);
 const grip=(1-min(1.08,powder)*(cfg.tyre===3?.12:.28))*cfg.grip*(cfg.offroadPolice&&g!==0?1.18:1)*[[1.08,.72,.57],[.98,1.05,.83],[.96,.73,.59],[.94,.93,.80]][cfg.tyre][g]*winterGripFactor(snow,cfg.tyre,g)*(1-wet*(g===0?.23:g===1?.13:.26))*(1-damage*.22)*clamp(v.wheelContactFactor??1,.86,1)*(1-.075*smooth(2,12,(abs(tuneValue(v.tune||profile.cars[v.id],'frontWheelCamber'))+abs(tuneValue(v.tune||profile.cars[v.id],'rearWheelCamber')))*.5));
 const gas=clamp(Number(input.gas)||0),brake=clamp(Number(input.brake)||0);
 const manual=updateManualGear(v,u,speed,dt),isManual=manual!==null,gearLimit=manualGearLimit(v,manual||1);
 const burnout=(!isManual||manual===1)&&!v.air&&gas>.42&&brake>.36&&u>-.9&&speed<17?clamp((gas-.35)*1.8)*smooth(17,6,speed):0;
 v.burnout=burnout;
 let throttle=burnout>.04?gas:brake>.06?-brake:gas,braking=burnout>.04||throttle*u<-.65;
 if(burnout<=.04&&gas>.06&&brake>.06&&brake>.65){throttle=-brake;braking=u>0}
 if(isManual&&burnout<=.04){
   // LT keeps the established brake/reverse control even with a manual
   // gearbox. It slows forward movement first, then engages reverse at
   // crawling speed. RT brakes reverse movement before pulling forward.
   if(brake>.06&&u>.35){throttle=-brake;braking=true}
   else if(brake>.06&&gas>.06){throttle=-brake;braking=true}
   else if(gas>.06&&u<-.35){throttle=gas;braking=true}
   else if(throttle<0){v.manualGear=1;braking=false}
 }
 v.throttle=isManual&&!braking?abs(throttle):max(0,throttle);v.brakeForce=burnout>.04?brake:braking?abs(throttle):0;v.handbrake=!!hand;
 v.braking=hand||braking;
 v.boosting=!!(input.boost&&throttle>.35&&u>1.5&&v.nitro>1&&!braking&&!wasAir&&(!isManual||v.shiftCut<=0&&u<gearLimit*.95));
 v.boostVisual=expTo(v.boostVisual||0,v.boosting?1:0,v.boosting?9:5.5,dt);
 const vmax=cfg.limit*(g===2?(awd?.79:.68):g===1?.88:1);
 const turbo=cfg.turbo||turbos[0];
 v.turboPressure=expTo(v.turboPressure||0,max(0,throttle)*smooth(.20,.65,v.rpm),turbo.lag?1.5/turbo.lag:12,dt);
 let power=throttle>0?cfg.acc*(1-.4*clamp(u/vmax))*(1+(turbo.torque-1)*v.turboPressure)*(1-.28*damage-.26*frontDamage):5.9;
 if(throttle>0&&engineLimp(v))power*=.62*(1-smooth(11.5,15,u));
 if(isManual&&throttle>0){
   const fraction=max(0,u)/gearLimit;
   const pull=mix(.28,1,smooth(.10,.40,fraction))*(1.18-(manual-1)*.085);
   const launch=manual===1?max(.73,pull):pull;
   power*=launch*(1-smooth(.91,1.015,fraction))*(v.shiftCut>0?.16:1)
 }else if(isManual&&throttle<0&&!braking)power*=1-smooth(.90,1.04,abs(u)/15)

 const axle=awd?1.16:fwd?clamp(transfer/.51,.61,1.22):clamp((1-transfer)/.49,.63,1.23);
 const traction=clamp(grip*axle*(awd?1.09:1.04)*(g===2?1.16-.06*snow:1)*(1-(fwd?frontDamage:rearDamage)*.14),.28,1.23);
 const fromRamp=rampSurface(v.x,v.z);
 const fromDeck=parkingSurface(v.x,v.z,v.y),oldHeight=driveHeight(v.x,v.z,v.y);
 const deckSlope=fromDeck?(()=>{const p=fromDeck.p,f=fromDeck.f,s=fromDeck.s;
   if(fromDeck.kind==='roof')return abs(s)<4.65?clamp((parkingLip(p,min(p.end,f+.65),s)-parkingLip(p,max(p.entry,f-.65),s))/max(.3,min(p.end,f+.65)-max(p.entry,f-.65))*cos(v.a-p.a),-.40,.40):0;
   const a=clamp(f-.65,p.start,p.entry),b=clamp(f+.65,p.start,p.entry),A=rampPoint(p,a,s),B=rampPoint(p,b,s);
   return clamp((parkingRampHeight(p,B.x,B.z,b)-parkingRampHeight(p,A.x,A.z,a))/max(.1,b-a)*cos(v.a-p.a),-.40,.40)
 })():null;
 const slope=(deckSlope??(bridgeAt(v.x,v.z)?(driveHeight(v.x+forward,v.z-north,v.y)-driveHeight(v.x-forward,v.z+north,v.y))*.5:(height(v.x+forward,v.z-north)-height(v.x-forward,v.z+north))*.5))+(fromRamp?rampSlope(fromRamp.r,fromRamp.f)*fromRamp.side*cos(v.a-fromRamp.r.a):0);
 let acc=braking?-sign(u)*cfg.brake*(1-damage*.23)*min(1.06,grip*1.12)*max(.13,isManual?v.brakeForce:abs(throttle)):throttle*power*traction;
 if(isManual&&!braking&&gas<.08&&brake<.06)acc-=sign(u)*min(2.25,abs(u)*.14)*(u<0?.85:1.1-(manual-1)*.12);
 if(v.boosting)acc+=cfg.extra;
 let push=acc-9.2*slope*clamp(speed/2)-u*abs(u)*(.00068+g*.00031);
 let longitudinal=u+push*dt;
 if(isManual&&braking&&sign(longitudinal)!==sign(u))longitudinal=0;
 let resistance=waterDepth(v.x,v.z)*(1.8+abs(u)*.34)+min(1.18,powder)*(cfg.tyre===3?1.65:4.65)*(.46+.54*smooth(0,10,abs(u)))*(1+abs(u)*.025)+sand*.95+(g===2?1.82+.33*snow:g===1?1.08:.46)*(cfg.offroadPolice&&g!==0?.57:1)+(throttle===0?1.12:0)+(hand?4.45:0);
 // At walking pace let driven wheels dig out a shallow track rather
 // than locking a road-tyred car permanently in a metre of powder.
 // The assist fades out quickly and cannot help with braking or uphill grades.
 if(g===2&&powder>.4&&throttle>.1&&!braking&&!hand&&!wasAir&&waterDepth(v.x,v.z)<.12){
   const crawl=(1-smooth(1.1,5.2,abs(u)))*smooth(.4,.82,powder);
   resistance=mix(resistance,min(resistance,max(.65,acc*.67)),crawl)
 }
 longitudinal=sign(longitudinal)*max(0,abs(longitudinal)-dt*resistance);
 if(longitudinal>vmax+(v.boosting?16:0))longitudinal=expTo(longitudinal,vmax+(v.boosting?16:0),2.8,dt);
 longitudinal=max(-15,longitudinal);
 if(burnout>.04){
   // Brakes hold the car while driven rear wheels slip. Brake release restores traction.
   const creep=max(0,gas-brake)*4.5+abs(v.steer)*burnout*(fwd?1.45:2.5);
   longitudinal=expTo(u,creep,5+brake*8,dt);
   if(abs(longitudinal)<.015)longitudinal=0
 }
 const turnMax=min(1.63,abs(u)*.265,26/(abs(u)+4)+.17)*cfg.turn*(2.65/cfg.base);
 const steerPull=(v.steerDamage||0)*clamp(speed/12)*.13;
 const driveTurn=fwd?1-.28*gas*smooth(8,30,speed):awd?1-.07*gas:1+.10*gas*smooth(8,28,speed);
 const wanted=sign(u)*turnMax*(v.steer+steerPull)*(hand?1.53:1)*driveTurn*clamp(grip+.18,.62,1.24)*(1-frontDamage*.22)*(1-sideTransfer*.16);
 const burnoutYaw=burnout*v.steer*(fwd?.80:awd?1.53:2.12)*(1-.24*grip);
 const yawTarget=mix(wanted,burnoutYaw,clamp(burnout*1.30));
 v.rot=wasAir?expTo(v.rot,wanted*.12,1.65,dt):expTo(v.rot,yawTarget,burnout>.04?5.3:hand?5.6:8.5,dt);
 const da=v.rot*dt;
 v.a=angle(v.a+da);
 const pre=longitudinal*cos(da)+sideways*sin(da);
 let lateral=sideways*cos(da)-longitudinal*sin(da);
 const slipAngle=abs(atan2(lateral,max(2,abs(pre))));
 const sliding=smooth(.12,.48,slipAngle);
 const sideLimit=(hand?6.2:26.8)*grip*(driftTyre?.87:1)*(1-.21*sliding)*(1-rearDamage*.16)*(1-.10*max(v.leftDamage||0,v.rightDamage||0))*(fwd?1.08:awd?1.04:1)*(1-.18*sideTransfer);
 const catchRate=(hand?1.36:9.2)*grip/(cfg.balance*(driftTyre?1.31:1))*(fwd?1.15:awd?1.08:1);
 const latChange=clamp(lateral*(1-Math.exp(-dt*catchRate)),-sideLimit*dt,sideLimit*dt);
 lateral-=latChange;
 if(burnout>.04&&!wasAir)lateral=expTo(lateral,-v.steer*burnout*(fwd?.47:awd?1.35:2.10),3.7,dt);
 // Preserve a portion of momentum as rear tyres regain grip.
 const f=sign(pre)*sqrt(max(0,pre*pre+(hand?.19:.77)*latChange*(2*lateral+latChange)));
 v.vx=f*sin(v.a)+lateral*cos(v.a);v.vz=-f*cos(v.a)+lateral*sin(v.a);
 // While airborne, retain horizontal momentum and allow mild yaw correction.
 if(v.air>0){
   const damp=max(.96,1-dt*(.018+speed*.0018));
   v.vx=oldVx*damp;v.vz=oldVz*damp;
 }
 v.x+=v.vx*dt;v.z+=v.vz*dt;
 const guardedBridge=guardViaduct(v,oldX,oldZ,v.y,dt);
 const toRamp=rampSurface(v.x,v.z),toDeck=parkingSurface(v.x,v.z,v.y),nextH=driveHeight(v.x,v.z,v.y);
 // Authored jumps remain compatible with their landing zones and records.
 // All other ledges and natural convex profiles use contact physics.
 const planar=hypot(v.vx,v.vz),mx=v.x-oldX,mz=v.z-oldZ,move=hypot(mx,mz);
 if(!v.air&&fromDeck&&!toDeck&&oldHeight-nextH>.5){
   const q=localAt(fromDeck.p,v.x,v.z),launch=fromDeck.kind==='roof'&&q.f>fromDeck.p.end&&abs(q.s)<4.8;
   const vy=launch&&planar>4?clamp(planar*.39,1.3,15):min(0,v.vy);
   beginFlight(v,oldHeight,vy,launch?fromDeck.p.name+' · Dachsprung':null,null,launch?-.025:0)
 }
 if(!v.air&&fromRamp&&!toRamp){
   const d=localAt(fromRamp.r,v.x,v.z);
   if(speed>9&&d.f>fromRamp.r.l&&cos(v.a-fromRamp.r.a)>.5){
     const terrainGrade=(height(v.x+forward,v.z-north)-height(v.x-forward,v.z+north))*.5;
     const vy=clamp(speed*(rampSlope(fromRamp.r,fromRamp.r.l)*fromRamp.side*cos(v.a-fromRamp.r.a)+terrainGrade),2,15);
     beginFlight(v,oldHeight,vy,fromRamp.r.name,null,-.025)
   }else if(oldHeight-nextH>.32)beginFlight(v,oldHeight,clamp(v.vy,-6,3))
 }
 if(!v.air&&!fromRamp&&!toRamp&&!fromDeck&&!toDeck&&!bridgeAt(oldX,oldZ)&&!bridgeAt(v.x,v.z)&&planar>7.5&&move>.025&&!roundaboutAt(oldX,oldZ,1)&&!roundaboutAt(v.x,v.z,1)){
   const c=crestContact(oldX,oldZ,mx/move,mz/move,planar,cfg.base);
   const projected=oldHeight+c.vy*dt-.5*GRAVITY*dt*dt;
   // Compare against the surface reached this very step as well as the
   // wheelbase-scale curvature. Flat and constant-grade tracks stay planted.
   if(c.required<-GRAVITY*1.035&&projected>nextH+dt*dt*.16){
     const reverse=u<-.5?-1:1;
     beginFlight(v,oldHeight,c.vy,null,c.pitch*reverse,c.curve*planar*.42*reverse)
   }
 }
 if(v.air>0){
   const groundRate=(nextH-oldHeight)/dt;
   v.y+=v.vy*dt-.5*GRAVITY*dt*dt;v.vy-=GRAVITY*dt;
   v.flightPitchRate=expTo(v.flightPitchRate||0,-.045,1.05,dt);
   v.flightPitch=clamp((v.flightPitch||0)+v.flightPitchRate*dt,-.65,.65);
   v.airTime+=dt;v.jumpDist+=move;v.air=max(.01,v.y-nextH);v.jumpPeak=max(v.jumpPeak,max(0,v.y-nextH));
   // Collision is relative to the approaching terrain, including an uphill
   // landing while the car still has positive world-space vertical velocity.
   if(v.y<=nextH&&v.vy<=groundRate+.1){
     const impact=max(0,groundRate-v.vy);
     v.y=nextH;v.air=0;v.heaveRate=clamp(-impact*.22,-2.3,0);v.heave=clamp(v.heave-impact*.004,g===0?-.076:-.11,g===0?.119:.17);
     v.vy=groundRate;v.flightPitchRate=0;
     if(typeof landingSound==='function'&&impact>1.8&&v.airTime>.075)landingSound(impact,v,g);
     if(v.wheelVel)for(let i=0;i<4;i++)v.wheelVel[i]+=clamp(impact*.085,0,.9)*(i<2?1:.74);
     if(impact>8.5){v.damage=clamp((v.damage||0)+(impact-8.5)*.009*damageWearRate(v),0,.84);v.hit=max(v.hit,min(.65,(impact-7)*.04))}
     if(v.airTime>.38)v.lastJump={time:v.airTime,dist:v.jumpDist,peak:v.jumpPeak,ramp:v.launchRamp};
   }else if(v.y<nextH){
     // Never allow a roundoff-sized terrain penetration on a transition.
     v.y=nextH;v.air=0;v.vy=groundRate;v.flightPitchRate=0
   }
 }else {v.vy=(nextH-oldHeight)/dt;v.y=nextH}

 for(let j of v.bodyAxle?[-v.bodyAxle,0,v.bodyAxle]:v.heavyPolice?[-1.23,1.23]:isKei(v.id)?[-.75,.75]:[-.97,.97]){
   let x=v.x+j*sin(v.a),z=v.z-j*cos(v.a);
   for(const obj of solidGrid.get(gridKey(x,z))||[]){
     if(guardedBridge&&obj.viaductWall===guardedBridge)continue;
     const ox=v.x,oz=v.z;collide(v,x,z,v.bodyRadius?v.bodyRadius:v.heavyPolice?1.08:isKei(v.id)?.69:.91,obj);
     x+=v.x-ox;z+=v.z-oz
   }
 }
 for(let axis of ['x','z'])if(abs(v[axis])>WEDGE){const side=sign(v[axis]);v[axis]=side*WEDGE;if(v['v'+axis]*side>0)v['v'+axis]=0;v.hit=max(v.hit,.3)}
 v.speed=hypot(v.vx,v.vz);v.u=v.vx*sin(v.a)-v.vz*cos(v.a);
 if(!v.air)v.y=driveHeight(v.x,v.z,v.y);
 // Damped vertical travel, body roll and pitch are independent of the tyres.
 const rough=[.003,.018,.035][g]*clamp(speed*.09);
 const displacement=(sin(v.x*1.62+v.z*.86)+.55*cos(v.z*2.8-v.x))*rough;
 const k=cfg.spring*(g===1?.75:g===2?.84:1), rate=min(25,k*(g===0?1.52:2.03));
 const crest=fromDeck||bridgeAt(v.x,v.z)?0:clamp((height(v.x+forward*2,v.z-north*2)-2*height(v.x,v.z)+height(v.x-forward*2,v.z+north*2))*speed*speed*.25,-18,18);
 v.heaveRate+=(k*k*(displacement-v.heave)-rate*v.heaveRate-crest)*dt;
 v.heave=clamp(v.heave+v.heaveRate*dt,-.076,.119);
 v.loadFront=expTo(transfer,clamp(.51-push*.53/(9.81*cfg.base),.25,.78),8,dt);
 v.loadSide=expTo(v.loadSide||0,clamp(v.rot*u*.53/(9.81*1.55),-.48,.48),8,dt);
 const pitchTarget=clamp(push*.0053,-.079,.079)+rough*.39*sin(v.spin*.59);
 v.pitchRate+=(k*k*(pitchTarget-v.pitch)-rate*v.pitchRate)*dt;
 v.pitch=clamp(v.pitch+v.pitchRate*dt,-.082,.072);
 v.roll=expTo(v.roll,clamp((v.rot*u)*.036/k,-.085,.085),7.7,dt);
 updateWheelSuspension(v,dt,g);
 if(v===player&&g===1&&v.speed>6&&typeof suspensionSound==='function')suspensionSound(v);


 const wheelShape=vehicleShape(v.id,v.tune||profile.cars[v.id]),frontStep=v.u*dt/wheelShape.frontRadius,rearStep=v.u*dt/wheelShape.rearRadius,spinStep=(frontStep+rearStep)*.5;
 v.frontSpin=wrap((v.frontSpin??v.spin)+frontStep+(fwd||awd?burnout*dt*(40+gas*32)*(awd?.58:1):0),TAU);
 v.rearSpin=wrap((v.rearSpin??v.spin)+rearStep+(fwd?0:burnout*dt*(40+gas*32)*(awd?.68:1)),TAU);
 v.spin=wrap(v.spin+spinStep,TAU);v.slip=slipAngle;
 v.drift=!v.air&&u>6&&v.speed>8&&slipAngle<1.25&&abs(v.rot)>.13?smooth(.115,.48,slipAngle):0;
 v.nitro=clamp(v.nitro+dt*(v.boosting?-24:input.boost&&v.nitro<2?0:2.6+15*v.drift),0,cfg.nitro);
 if(isManual){
   const reverse=v.u<-.4;v.gear=reverse?-1:v.manualGear;
   const coupled=.15+.85*clamp(abs(v.u)/max(1,reverse?15:manualGearLimit(v,v.manualGear)));
   const rpmTarget=burnout>.04?.57+.40*gas:clamp(max(coupled,v.gear<=1?.15+.27*(reverse?brake:gas):.15+.09*gas));
   v.rpm=expTo(v.rpm,rpmTarget,v.shiftCut>0?20:11,dt)
 }else{
   v.gear=v.u<-.4?-1:clamp(1+floor(v.speed/12),1,6);
   v.rpm=expTo(v.rpm,burnout>.04?.57+.40*gas:v.gear<0?.2+.5*clamp(speed/15):.16+clamp((speed-12*(v.gear-1))/(v.gear===6?23:12))*(v.gear===1?.79:.51)+(v.gear===1?0:.28),11,dt)
 }
}

function applyDirectionalDamage(v,impact,nx=0,nz=0){
 const magnitude=Math.hypot(nx,nz),severity=clamp((impact-5)*.024)*(typeof player!=="undefined"&&v===player?playerDamageRate.panels:1);
 if(magnitude<.001||severity<=0)return;
 nx/=magnitude;nz/=magnitude;
 const along=nx*sin(v.a)-nz*cos(v.a),side=nx*cos(v.a)+nz*sin(v.a);
 const f=smooth(.18,.93,-along),r=smooth(.18,.93,along),l=smooth(.18,.93,side),rr=smooth(.18,.93,-side);
 for(const [key,weight] of [['frontDamage',f],['rearDamage',r],['leftDamage',l],['rightDamage',rr]])v[key]=clamp((v[key]||0)+severity*weight);
 v.steerDamage=clamp((v.steerDamage||0)+(l-rr)*severity,-1,1)
}
