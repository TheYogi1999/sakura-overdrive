const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();profile.traffic=false;newEvent(0);stage='drive';player=spawn(pass.at(400));opponents=[];
const links=buildTrafficLinks();assert([...links.values()].flat().length>10);
let turns=0;for(const [r,js] of links)for(const j of js){
 if(j.s<20||j.s>r.length-20)continue;
 const c=makeTraffic(r,j.s-16,1,1);c.navSerial=2;trafficPlanFor(c);
 if(c.routeManeuver?.kind==='turn'){
   turns++;const m=c.routeManeuver;assert(m.points.every(p=>surface(p.x,p.z)===0));let p=trafficArcSample(m,0);
   for(let d=.2;d<=m.length;d+=.2){const q=trafficArcSample(m,d);assert(dist2(p,q)<.32);assert(abs(angle(q.a-p.a))<.4);p=q}
 }
}
assert(turns>0);console.log('PASS curved intersection connections:',turns);
let car=null;for(const road of trafficRoads().filter(r=>!r.closed&&!r.highway&&r.length>100))for(const dir of [-1,1]){
 const c=makeTraffic(road,dir>0?road.length-20:20,dir,1);c.plateCode=0;trafficPlanFor(c);if(c.routeManeuver?.kind==='uturn'&&!car)car=c
}
assert(car,'at least one dead-end U-turn');const m=car.routeManeuver;assert(m.points.every(p=>surface(p.x,p.z)===0));
let before=trafficPose(car);for(let i=0;i<250;i++){advanceTrafficPath(car,.15);const next=trafficPose(car);assert(dist2(before,next)<.5);assert(Number.isFinite(next.a));before=next;if(!car.routeManeuver)break}
assert(!car.routeManeuver&&car.travel===m.dir);console.log('PASS continuous road-end maneuver',m.kind);
profile.traffic=true;player=spawn(pass.at(pass.length*.45));opponents=[];assert(spawnStreetRace(true));assert(race.streetEvent.racers.length===2);assert(race.streetEvent.racers.every(c=>c.streetRacer&&c.tune.kit>=3&&c.pace>30));
const racers=race.streetEvent.racers;for(let i=0;i<180;i++){simulationTick++;trafficMove(STEP)}assert(racers.every(c=>c.streetDistance>18&&Number.isFinite(c.x+c.y+c.z)));console.log('PASS tuned autonomous racers drive');
const prop=solids.find(s=>s.breakable?.t==='siteRack').breakable;player=spawn({x:prop.x,z:prop.z+3,a:0});player.vz=-24;player.speed=24;opponents=[];assert(breakRoadside(prop,player,25,0,1));assert(roadHazards.length>=2);
const h=roadHazards[0];h.t=.4;h.v=[1,0,0];h.p=[player.x+8,player.y+.85,player.z];const cop=makeCop({x:h.p[0],z:h.p[2],a:0},0);cop.y=h.p[1]-.58;cop.integrity=100;cop.maxIntegrity=100;cop.speed=30;cop.vx=-30;cop.vz=0;opponents=[cop];stepRoadHazards(STEP);assert(cop.wreck&&race.disabledUnits>0);console.log('PASS heavy destructible environment disables a police car');
weatherState.season=0;profile.weather=9;for(let i=0;i<1600;i++)tickAtmosphere(.04);assert(weatherState.snow>.95&&weatherState.snowCover>.7&&weatherState.wind>.95&&weights()[3]>.7);
profile.weather=10;for(let i=0;i<500;i++)tickAtmosphere(.04);assert(weatherState.rain>.94&&weatherState.storm>.94);
weatherState.season=3;setWorld('weather',0);weatherState.frontCycle=3;weatherState.frontAge=79;tickAtmosphere(.1);assert.equal(weatherState.rareWeather,9);
console.log('PASS snowstorm, ground cover, extreme rainfall and rare seasonal front');
player=spawn(pass.at(400));const traffic=makeTraffic(pass,410,1,2);opponents=[traffic];wall=4;
const cam={eye:[player.x,player.y+2,player.z]};let lamps=npcHeadlightSelection(player,cam,0,1);assert.equal(lamps.length,1);assert(lamps[0].source.every(Number.isFinite)&&lamps[0].source[3]>.8&&lamps[0].direction[3]>=2);
assert.equal(npcHeadlightSelection(player,cam,0,0).length,0);assert(worldFragment.includes('npcDualLights(uNpcB')&&lamps[0].rear.every(Number.isFinite));
console.log('PASS NPC headlight selection, finite direction, distance and disabled clear daytime lights');
}`);
