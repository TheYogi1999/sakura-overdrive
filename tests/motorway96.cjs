// Ring motorway, one-way slip roads, breakable roadblocks and requested sites.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();
assert(ringway.closed&&ringway.motorway&&ringway.length>9000&&ringway.width>=11);
assert.equal(interchanges.length,8);assert.equal(slipRoads.length,32);
// No junction at grade: nothing but slip roads meets the elevated deck.
for(const j of junctionPads)assert(!j.roads.has(ringway),'crossing on the motorway');
let prev=null;
for(let s=0;s<ringway.length;s+=5){
 const p=ringway.at(s),h=roadLevel(ringway,s,p.x,p.z);
 assert(h-height(p.x,p.z)>4.5,'clearance '+s);if(prev!=null)assert(abs(h-prev)/5<.08,'grade '+s);prev=h
}
for(const r of slipRoads){
 let last=null;for(let s=0;s<=r.length;s+=2){const p=r.at(s),h=roadLevel(r,s,p.x,p.z);if(last!=null)assert(abs(h-last)/2<.18,r.title+' grade '+s);last=h}
}
// Every elevated or covered street stays free of walls and piers.
for(const r of roads)for(let s=1;s<r.length-1;s+=3)for(const lat of [-.6,0,.6]){
 const p=r.at(s,lat*r.width);if(roundaboutAt(p.x,p.z,1))continue;
 const v={...spawn(p),x:p.x,z:p.z,y:roadLevel(r,s,p.x,p.z),vx:0,vz:0};
 for(const b of solidGrid.get(gridKey(p.x,p.z))||[]){const a={...v};collide(a,p.x,p.z,.8,b);assert(dist2(a,v)<.05,r.title+' blocked at '+round(p.x)+','+round(p.z))}
}
console.log('PASS ring motorway: clearance, grades, no crossing at grade, unobstructed carriageways');
profile.traffic=false;newEvent(0);player=spawn(pass.at(40));opponents=[];
// Signposted route follows the driving direction on the ring and its slips.
for(const [a,b] of [[boulevard.at(90),ringway.at(5000,-5.95)],[ringway.at(300,-5.95),touge.at(200)],[pass.at(100),ringway.at(2600,5.95)]]){
 const p=navigationPath(a,b);assert(p.length>20&&dist2(p.at(-1),b)<18);
 for(let i=1;i<p.length;i++){
   assert(dist2(p[i],p[i-1])<15);const r=roads[p[i].road];
   if(!r||p[i-1].road!==p[i].road)continue;
   if(r.slip)assert(p[i].s>=p[i-1].s,'wrong way on '+r.title);
   if(r.motorway){const ds=angle((p[i].s-p[i-1].s)/r.length*TAU);if(abs(ds)>1e-6)assert(sign(ds)===-sign(p[i].lat),'wrong way on ring')}
 }
}
console.log('PASS navigation uses one-way carriageways and slip roads');
newEvent(0);stage='drive';profile.traffic=true;player=spawn(ringway.at(1000));trafficSpawn();
let exits=0,entries=0;const lanes=new Set(),was=new Map();
for(let i=0;i<120*70;i++){
 elapsedSim+=1/120;simulationTick++;trafficMove(1/120);if(i%30)continue;
 for(const c of opponents){if(!c.traffic||c.crashed)continue;
   if(c.route.slip){assert.equal(c.travel,1,'one-way slip road');if(was.get(c)!==c.route)c.route.slip==='exit'?exits++:entries++}
   if(c.route.motorway&&!c.routeManeuver?.active){lanes.add(c.motorLane);const p=trafficPoint(c.route,c.s,c.travel);assert(abs(c.y-roadLevel(c.route,c.s,p.x,p.z))<1.2,'car stays on deck')}
   was.set(c,c.route)
 }
}
assert(lanes.size>=2&&exits>0&&entries>0,JSON.stringify([lanes.size,exits,entries]));
console.log('PASS traffic: lanes',lanes.size,'exits',exits,'entries',entries);
// Wooden barricade between the police cars.
profile.traffic=false;
for(const r of [pass,ringway]){
 newEvent(0);opponents=[];race.wanted=4;player=spawn(r.at(r.length*.4));player.y=driveHeight(player.x,player.z);
 for(let i=0;i<9&&!race.roadblocks?.length;i++){race.lastSeen={x:player.x,z:player.z,a:player.a,at:elapsedSim};race.seen=true;race.blockClock=99;roadblockTick(1/120)}
 const block=race.roadblocks?.[0];assert(block,'roadblock on '+r.title);
 const units=policeBarricades.slice();assert(units.length>=(r===pass?2:1));
 for(const u of units)for(const o of block.members)for(const k of [-1,0,1]){
   // Cars may stand lengthwise since v100: test the real body outline.
   const q=localAt(o,u.x+cos(u.a)*k*u.half,u.z+sin(u.a)*k*u.half);
   assert(abs(q.s)>.93||abs(q.f)>2.2,'clear of the police cars '+JSON.stringify([o.copClass,q.s,q.f]))
 }
 const u=units[units.length>>1];stage='drive';race.count=0;
 player=spawn({x:u.x-sin(u.a)*9,z:u.z+cos(u.a)*9,a:u.a});player.y=block.y;player.tune=profile.cars[player.id];
 player.speed=25;player.vx=sin(u.a)*25;player.vz=-cos(u.a)*25;resetRoadside();
 for(let i=0;i<150&&!block.breached;i++)tick(1/120,{gas:1,brake:0,steer:0,handbrake:0});
 assert(units.some(q=>q.broken)&&(units.length===1||!units.every(q=>q.broken)),'only the struck part breaks');
 assert(roadsidePieces.length>=5,'planks fly');assert(block.breached);assert(hypot(player.vx,player.vz)>18,'breaks through')
}
newEvent(0);assert.equal(policeBarricades.length,0);
console.log('PASS wooden barricades fill the gap, break locally and count as a breached roadblock');
for(const [name,x,z,limit] of [['Osaka Pit Service',854.6,-859.7,110],['Minato West Service',-777.8,242.4,40],['Sakura-Pass Service',514.4,-196.9,90],['Fujimi Nordring Service',1007.4,-1380.9,40],['Yamabiko Service',-781,-465.6,70]]){
 const shop=repairShops.find(p=>p.name===name);assert(shop&&hypot(shop.x-x,shop.z-z)<limit,name);
 assert.equal(surface(shop.x,shop.z),0);assert.equal(accessPaths.filter(r=>r.title.startsWith(name+' Einfahrt')).length,2,name+' access')
}
assert(roundaboutAt(0,580)?.name==='Hafenkreisel');
console.log('PASS five requested workshops and the harbour roundabout');
}`);
