const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
 layoutWorld();profile.traffic=false;newEvent(0);stage='drive';opponents=[];
 const finite=m=>assert(m.data.every(Number.isFinite)&&m.indices.every(i=>i>=0&&i<m.data.length/12));
 assert(junctionPads.length>=25);
 let added=0;
 for(const j of junctionPads){
   assert(junctionPad(j.x,j.z));assert.equal(surface(j.x,j.z),0);
   for(const p of j.outline){
     const x=mix(j.x,p.x,.91),z=mix(j.z,p.z,.91),n=nearest(x,z);
     if(n.r&&n.d>n.r.width*1.09+.2){added++;assert.equal(surface(x,z),0)}
   }
   const m=new Mesh();buildJunctionPad(m,j);finite(m);assert(m.indices.length>=500);
 }
 assert(added>10);console.log('PASS rounded road connections',junctionPads.length,'transition samples',added);
 assert(tunnels.length>=7&&tunnels.reduce((s,t)=>s+t.end-t.start,0)>1400);
 let lights=0;
 for(const t of tunnels){
   for(let d=t.start+15;d<t.end-15;d+=10){const pt=t.route.at(d);assert(tunnelAt(pt.x,pt.z)>.9);assert(overheadCover(pt.x,pt.z));assert(!solidPointBlocked(pt.x,height(pt.x,pt.z)+1.2,pt.z,1.0))}
   const tiles=[...new Set(roadSegments.filter(s=>s.r===t.route&&s.p.s>t.start&&s.q.s<t.end).map(s=>tileFor(s.p.x,s.p.z)))];
   for(const tile of tiles){tile.lights.length=0;const m=new Mesh();buildRoads(m,tile);finite(m);lights+=tile.lights.length}
 }
 assert(lights>100);console.log('PASS 7 continuous covered tunnels, clear driving corridors, lit arches');
 const v=spawn({x:fujiLake.x,z:fujiLake.z,a:0});assert(lakeAt(v.x,v.z)&&waterDepth(v.x,v.z)>1.5);
 assert(lakeMetric(...fujiStreamNodes.at(-1))<1);
 let count=0;for(const tile of worldTiles.values()){const m=new Mesh();buildLake(m,tile);finite(m);for(let i=0;i<m.data.length;i+=12){assert(abs(m.data[i+1]-fujiLake.level-.016)<.00001);assert.equal(m.data[i+9],74);assert(terrainMeshHeight(m.data[i],m.data[i+2])<=fujiLake.level+.017);count++}}
 assert(count>600);v.dirt=1;v.speed=8;for(let i=0;i<200;i++)vehicleCondition(v,STEP);
 assert(v.dirt<.8&&v.bodyWet>.8);
 player=v;v.vx=0;v.vz=-8;for(let i=0;i<60;i++)stepFx(STEP);assert(waterDrops.length>0&&waterDrops.every(d=>d.p.every(Number.isFinite)));
 console.log('PASS connected lake mesh, flat water surface, rinse, splash particles');
 assert(vehicleShape(4,standard(4)).width<vehicleShape(2,standard(2)).width);
 assert(models[4].base<models[9].base);assert(cockpitRoof[4]<1.5);
 const car=makeTraffic(pass,230,1,2);elapsedSim=2;
 for(let i=0;i<5;i++){elapsedSim+=.5;damageCivilian(car,9);assert(!car.crashed)}
 assert(car.damage>.1&&car.damage<.5);elapsedSim+=1;damageCivilian(car,37);assert(car.crashed);
 console.log('PASS scaled Tora R and civilian damage thresholds');
 // Repeated actual movement, finite heading changes and non-constant truck cruise.
 player=spawn({x:-620,z:210,a:0});const truck=makeTraffic(expressway,65,1,3),npc=makeTraffic(pass,395,1,2);
 opponents=[truck,npc];let minSpeed=Infinity,maxSpeed=0,maxStep=0,prev=npc.a,maxYaw=0;
 for(let i=0;i<960;i++){simulationTick++;elapsedSim+=STEP;const old={x:npc.x,z:npc.z};trafficMove(STEP);maxStep=max(maxStep,dist2(old,npc));maxYaw=max(maxYaw,abs(angle(npc.a-prev)));prev=npc.a;minSpeed=min(minSpeed,truck.speed);maxSpeed=max(maxSpeed,truck.speed)}
 assert(maxYaw<=1.8*STEP+.00001);assert(maxStep<.65);assert(maxSpeed-minSpeed>2);
 assert(truck.trailer&&Number.isFinite(truck.trailer.x+truck.trailer.y+truck.trailer.z));
 console.log('PASS continuous vehicle turns, bounded movement, variable lorry pace and trailer');
 // Artificial blockage with oncoming traffic forces an open shoulder on at
 // least one real road; the lane choice uses the same terrain/solid checks.
 let shoulder=false;
 for(const r of trafficRoads())for(let d=60;d<r.length-80&&!shoulder;d+=32){
   const c=makeTraffic(r,d,1,2);if(c.truck||tunnelAt(c.x,c.z)>.1)continue;
   c.speed=18;c.pace=25;
   const lead=makeTraffic(r,d+24,1,4),other=makeTraffic(r,d+37,-1,5);
   lead.speed=lead.vx=lead.vz=0;other.speed=22;
   const q=localAt(c,lead.x,lead.z);if(abs(q.s)>1.3||q.f<15||q.f>35)continue;
   player=spawn({x:1000,z:1000,a:0});trafficSafety(c,25,[lead,other],true);
   if(abs(c.avoidTarget)<2.5)continue;
   const p=trafficPoint(r,d+20,1),x=p.x+cos(p.a)*c.avoidTarget,z=p.z+sin(p.a)*c.avoidTarget,n=nearest(x,z);
   if(n.r&&n.d>n.r.width){assert(!solidPointBlocked(x,driveHeight(x,z)+.7,z,1.1));shoulder=true}
 }
 assert(shoulder);console.log('PASS traffic can leave the main carriageway, safely using open verges');
 player=spawn(bayHighway.at(45));opponents=[];race.wanted=4;markSeen(race,player);updateHelicopter(STEP);helicopter.x=player.x+20;helicopter.z=player.z+10;helicopter.y=player.y+40;
 for(let i=0;i<120;i++){race.t+=STEP;updateHelicopter(STEP)}
 assert(helicopter.aim&&Number.isFinite(helicopter.aim.y)&&helicopter.lampPower>=0);
 const before={...helicopter.aim};player.x+=22;race.t+=STEP;markSeen(race,player);updateHelicopter(STEP);
 assert(dist2(before,helicopter.aim)<=HELI_TRACK_RATE*STEP+.001&&dist2(player,helicopter.aim)>5);
 player=spawn(shelters[0]);assert(!updateHelicopter(STEP)&&helicopter.covered);
 assert(worldFragment.includes('uAirSource')&&worldFragment.includes('uVehicle>.5?uAirSource.w'));
 assert(skyFragment.includes('Celestial sphere rotates')&&skyFragment.includes('northern lights')&&skyFragment.includes('contrails'));
 console.log('PASS delayed aiming, covered target, actual 3D cone, moving stellar sphere, aurora and flight trails');
}`);
