// Highway police, head-on units, motorway roadblocks and the pursuit record.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();newEvent(0);stage='drive';profile.traffic=false;
assert.equal(policeClassLevel.length,policeClasses.length);assert.equal(wreckBounty.length,policeClasses.length);
const follow=(c,road,lat)=>{const n=nearestRoadPoint(road,c),p=road.at(n.s+20+c.speed*.7,lat);return angle(atan2(p.x-c.x,c.z-p.z)-c.a)};
const car=makeCop(ringway.at(5000,-5.9),HIGHWAY_POLICE);assert(!car.heavyPolice&&car.highwayPolice);let at200=0,at295=0;
for(let i=0;i<120*20&&!at295;i++){drive(car,{gas:car.speed<83.4,steer:clamp(follow(car,ringway,-5.9)*2.4,-1,1),brake:false},STEP,0);if(!at200&&car.speed*3.6>200)at200=i/120;if(car.speed*3.6>295)at295=i/120}
assert(at200>3&&at295>7&&at295<16,'accelerates '+at200+' '+at295);assert(car.speed*3.6<305);
console.log('PASS highway police: 0-200 in '+at200.toFixed(1)+' s, 0-295 in '+at295.toFixed(1)+' s, top speed 300 km/h');
// Spawn rules: level 3 and motorway only, rolling at traffic speed.
const cruise=(road,s,lat,v)=>{player=spawn(road.at(s,lat));Object.assign(player,{speed:v,u:v,vx:sin(player.a)*v,vz:-cos(player.a)*v,tune:profile.cars[0]});markSeen(race,player)};
opponents=[];race.wanted=2;cruise(ringway,3000,-5.9,60);assert(!spawnHighwayUnit(race,player,[]));
race.wanted=3;const unit=spawnHighwayUnit(race,player,[]);assert(unit&&unit.highwayPolice&&unit.speed<25);assert(spawnHighwayUnit(race,player,[unit]));assert(!spawnHighwayUnit(race,player,[unit,{...unit}]));
cruise(boulevard,145,-2.6,30);assert(!spawnHighwayUnit(race,player,[]));
// Motorway roadblocks.
const formations=new Set(),counts=new Set(),mixes=new Set();
for(let level=3;level<=6;level++)for(let k=0;k<240;k++){
 const plan=motorwayBlockPlan(level,ringway.width,k%2?1:-1);formations.add(plan.formation);counts.add(plan.cars.length);
 assert(plan.cars.length>=2&&plan.cars.length<=4);mixes.add(plan.cars.map(c=>c.kind).join());
 for(const c of plan.cars){assert(policeClassLevel[c.kind]<=level,'class above level');assert(abs(c.lat)<=ringway.width-2.6)}
 for(let i=1;i<plan.cars.length;i++)assert(plan.cars[i].lat-plan.cars[i-1].lat>5,'cars overlap '+plan.formation);
 assert(plan.cars.some(c=>policeClassLevel[c.kind]===max(...motorwayBlockKinds.filter(q=>policeClassLevel[q]<=level).map(q=>policeClassLevel[q]))))
}
assert(formations.size===5&&counts.size===3&&mixes.size>25);
race.wanted=5;race.roadblocks=[];opponents=[];policeBarricades=[];cruise(ringway,3000,-5.9,60);race.seen=true;race.blockClock=99;roadblockTick(STEP);
const block=race.roadblocks[0];const ramp=slipRoads[4];assert(mainRoad(ringway.at(ramp.points[6].ringS,-ramp.travelDir*5.9)).r===ringway);assert(block&&block.members.length>=2&&block.members.length<=4&&policeBarricades.length>=1);
for(const u of policeBarricades)for(const o of block.members){const q=localAt({...o,a:block.point.a},u.x,u.z);assert(abs(q.s)>u.half+1.5||abs(q.f)>1.2,'barrier inside a car')}
console.log('PASS motorway roadblocks: 2-4 cars,',formations.size,'formations,',mixes.size,'mixes, no class above the wanted level');
// Head-on: straight on is hit, a decisive late swerve gets past.
const attack=(road,s,lat,v,swerve,level)=>{
 newEvent(0);stage='drive';race.wanted=level;cruise(road,s,lat,v);const c=startIncoming(makeCop(trafficPoint(road,s+230,-1),1),road,-1);c.speed=c.u=20;c.vx=sin(c.a)*20;c.vz=-cos(c.a)*20;opponents=[c];
 let turn=0;for(let i=0;i<1400&&c.incomingAttack;i++){
   elapsedSim+=STEP;simulationTick++;c.knows=dist2(c,player)<116;if(swerve&&dist2(c,player)/(c.speed+player.speed)<swerve)turn=1;
   drive(player,{gas:player.speed<v,brake:false,steer:turn||clamp(follow(player,road,lat)*3,-1,1)},STEP,0);updateIncomingSUV(c,player,race,STEP);
   if(dist2(c,player)<6&&vehicleContact(player,c)?.impact>6)return true
 }return false};
for(const level of [5,6]){let straight=0,dodged=0;for(let k=0;k<8;k++){const s=boulevard.length*(.12+.06*k);straight+=attack(boulevard,s,-2.6,32,0,level);dodged+=!attack(boulevard,s,-2.6,32,.85,level)}
 assert(straight>=7&&dodged>=(level===5?7:5),level+' '+straight+' '+dodged)}
assert.equal(incomingRules(4),null);
console.log('PASS head-on units hit a straight course and can be dodged late');
// Record: clock, wrecks, bounty.
newEvent(0);stage='drive';opponents=[];cruise(boulevard,145,-2.6,20);const cop=makeCop(player,0);opponents=[cop];damagePolice(cop,20,true);
assert.equal(race.wanted,1);const p=race.pursuit;assert(p&&p.bounty>500&&p.wrecks===0);
const before=p.bounty;for(let i=0;i<12&&!cop.wreck;i++){elapsedSim+=1;damagePolice(cop,60,true)}assert(cop.wreck&&p.wrecks===1&&p.bounty>before+1500);
let last=p.bounty;addBounty(250,'Unfall');assert(p.bounty===last+250&&p.crimes.Unfall===1);
last=p.bounty;for(let i=0;i<120;i++){simulationTick++;pursuitTick(STEP)}assert(p.bounty>last+11&&abs(p.simTime-1)<.02);
cruise(ringway,3000,5.9,40);last=p.crimes.Geisterfahrer||0;for(let i=0;i<120*3;i++){simulationTick++;pursuitTick(STEP)}assert(p.crimes.Geisterfahrer>last,'wrong-way');
assert.equal(pursuitClock(65),'1:05');assert.equal(pursuitClock(3725),'1:02:05');
const credits=profile.credits,level=race.wanted;p.time=65;clearWanted();assert.equal(race.pursuit,null);assert.equal(profile.credits,credits+level*180,'bounty is points only');
assert(profile.pursuitRecords.bounty===race.lastPursuit.bounty&&profile.pursuitRecords.time===65&&profile.pursuitRecords.wrecks===1);assert(message.sub.includes('Kopfgeld')&&message.sub.includes('1:05'));
race.wanted=1;addBounty(100,'Unfall');clearWanted();assert(profile.pursuitRecords.wrecks===1&&profile.pursuitRecords.time===65,'records keep the best');
race.wanted=0;addBounty(500,'x');assert(!race.pursuit);
console.log('PASS pursuit clock, wreck counter, rising bounty, records and unchanged payout');
}`);
