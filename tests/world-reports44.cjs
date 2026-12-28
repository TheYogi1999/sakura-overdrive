const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const store=new Map();
const env=vm.createContext({console,assert,localStorage:{getItem(k){return store.get(k)||null},setItem(k,v){store.set(k,v)}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
 layoutWorld();profile.traffic=false;newEvent(0);stage='drive';opponents=[];
 weatherState.hour=22.5;weatherState.season=3;weatherState.snow=.9;weatherState.extreme=.9;
 const w=currentWorldStatus();assert.equal(w.time,'22:30');assert.equal(w.weather,'Schneesturm');assert.equal(w.season,'Winter');
 const d=makeReportDraft(player);assert(Number.isFinite(d.x+d.z+d.y));assert(d.district&&d.conditions.weather==='Schneesturm');
 const stored=storeWorldReport(d,'<test> Licht & Straße','Grafik / LOD',42);assert(stored.persisted);assert.equal(worldReports.length,1);assert.equal(readWorldReports()[0].comment,'<test> Licht & Straße');
 assert.equal(storeWorldReport(d,'Neue Beschreibung','Straße / Karte',500).report.radius,150);assert.equal(worldReports.length,1);
 assert.equal(JSON.parse(exportWorldReports()).reports[0].comment,'Neue Beschreibung');assert(!storeWorldReport(d,'','Sound',30));
 assert(setNavigationTarget({id:'report:'+d.id,name:'Meldung',p:{x:d.x,z:d.z},arrival:30}));clearNavigation();
 assert(mapBuildings.length>100&&mapBuildings.every(b=>[b.x,b.z,b.w,b.l].every(Number.isFinite)));
 console.log('PASS live conditions, editable local reports, export, map coordinates, building footprints',mapBuildings.length);
 const heavy=[...worldTiles.values()].flatMap(t=>t.breakables).filter(p=>roadsideTypes[p.t].hazard===5);
 assert(heavy.length>=8);const types=new Set(heavy.map(p=>p.t));assert.equal(types.size,6);
 for(const p of heavy){const m=new Mesh();buildProp(m,p,new Mesh(),[]);assert(m.indices.length>100&&m.data.every(Number.isFinite));assert(nearest(p.x,p.z).d>nearest(p.x,p.z).r.width);}
 const obj=heavy[0];collapseRoadside(obj,player,27,1,0);assert.equal(roadHazards.length,4);assert(roadHazards.every(h=>h.mass===5&&h.p.every(Number.isFinite)));
 console.log('PASS large destructible structures',heavy.length,'and dynamic heavy debris');
 player=spawn({x:1000,z:1000,a:0});
 const p=pass.at(120),a=makeTraffic(pass,120,1,1),b=makeTraffic(pass,138,1,2);
 a.speed=23;a.pace=27;Object.assign(b,{x:a.x+sin(a.a)*18,z:a.z-cos(a.a)*18,y:a.y,vx:0,vz:0,speed:0});
 const grid=trafficBuckets([a,b]);assert(grid.near(a).includes(b));assert(trafficSafety(a,27,grid.near(a),false)<10);
 let committed=false;
 for(const road of trafficRoads())for(let s=55;s<road.length-100&&!committed;s+=40){
   const c=makeTraffic(road,s,1,1),lead=makeTraffic(road,s+25,1,2);if(c.truck||lead.truck)continue;
   c.speed=22;c.pace=27;lead.speed=lead.vx=lead.vz=0;
   if(abs(localAt(c,lead.x,lead.z).s)>1.7)continue;
   trafficSafety(c,27,[lead],true);if(abs(c.avoidTarget)<2)continue;
   const target=c.avoidTarget,blocker=makeTraffic(road,s+34,1,4);
   Object.assign(blocker,{x:c.x+sin(c.a)*20+cos(c.a)*target,z:c.z-cos(c.a)*20+sin(c.a)*target,y:c.y,vx:0,vz:0});
   elapsedSim+=.15;const g=trafficSafety(c,27,[lead,blocker],true);assert.equal(c.avoidTarget,target);assert(g<=4.5);committed=true
 }
 assert(committed);console.log('PASS early NPC-to-NPC braking outside player region, stable lane commitment and braking for new blocker');
 const car=makeTraffic(pass,350,1,2);elapsedSim+=1;damageCivilian(car,7,cos(car.a),sin(car.a));assert(!car.flip);
 elapsedSim+=1;damageCivilian(car,28,cos(car.a),sin(car.a));assert(car.flip&&car.crashed);
 const truck=makeTraffic(expressway,160,1,3);elapsedSim+=1;damageCivilian(truck,34,cos(truck.a),sin(truck.a));assert(truck.flip&&truck.crashed);
 for(let i=0;i<840;i++){elapsedSim+=STEP;advancePoliceFlip(car,STEP);advancePoliceFlip(truck,STEP);updateFlippedTruck(truck,STEP);
 const h=truckPoint(truck.truckPose,0,TRUCK_HITCH_Y,TRUCK_HITCH_Z),pin=truckPoint(truck.trailer,0,TRUCK_HITCH_Y,TRAILER_PIN_Z);assert(hypot(h.x-pin.x,h.y-pin.y,h.z-pin.z)<.00001);
 assert(truckSupport(truck.truckPose,1.13,3.25,2.35)<.00001);assert(truckSupport(truck.trailer,1.28,4.10,5.32)<.00001)}
 assert(car.flip.settled&&truck.flip.settled);console.log('PASS civilian and truck rollover and coupled trailer staying above ground');
 player=spawn(pass.at(110));const npc=makeTraffic(pass,120,1,2);opponents=[npc];gpu={upload(m){return m},remove(){}};npc.body=trafficCar(npc.id,npc.tune);
 assert(npc.body.lampAnchors.every(Boolean)&&npc.body.tailAnchors.every(Boolean));const lamps=npcHeadlightSelection(player,{eye:[player.x,player.y+3,player.z]},0,1);
 assert.equal(lamps.length,1);assert(lamps[0].spread.every(Number.isFinite)&&lamps[0].spread[3]>.2&&lamps[0].rear[3]>.2);assert(lamps[0].rearDir[3]>=2);
 console.log('PASS actual front and rear lamp anchors and separate finite paired cones');
}`);
