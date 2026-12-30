// v132: fast cars stay in the chase at level 6, heavy ones wait ahead, patrols join in.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},tip(){},document:{getElementById(){return {getContext(){return {}}}}}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
layoutWorld();
const setup=(road,s,lat,v,level)=>{newEvent(0);stage='drive';profile.traffic=false;opponents=[];player=spawn(road.at(s,lat),9,standard(9));Object.assign(player,{speed:v,u:v,vx:sin(player.a)*v,vz:-cos(player.a)*v});race.wanted=level;race.amnesty=0;race.t=1;race.incomingAt=elapsedSim;markSeen(race,player);race.seen=true};
const put=(f,s,kind)=>{const n=nearestRoadPoint(ringway,player),p=ringway.at(n.s+f,-5.9+s),o=makeCop(p,kind);opponents.push(o);return o};
// Slow vehicles far behind and out of sight are released, visible or close ones stay.
setup(ringway,3000,-5.9,55,6);const far=[put(-200,0,5),put(-190,2,3)],close=put(-60,0,5),front=put(120,0,3);
releaseStragglers(race,player);assert.equal(opponents.length,4,'not at once');elapsedSim+=5;releaseStragglers(race,player);
assert(far.every(o=>!opponents.includes(o)));assert(opponents.includes(close)&&opponents.includes(front));
// A cap full of far-away heavy cars no longer blocks fast reinforcements.
setup(ringway,3000,-5.9,55,6);for(let i=0;i<14;i++)put(-275-i*9,i%2?2:-2,i%2?3:5);reinforcements();
let fast=0,behindHeavy=0;for(let i=0;i<14;i++){elapsedSim+=1;const before=new Set(opponents);race.incomingAt=elapsedSim;reinforcements();for(const o of opponents)if(!before.has(o)){const f=localAt(player,o.x,o.z).f;if(!o.heavyPolice)fast++;else if(f<0)behindHeavy++;if(f<0)assert(o.speed>40,'arrives at speed '+o.speed)}}
assert(fast>=4,'fast reinforcements '+fast);assert.equal(behindHeavy,0,'heavy units are sent ahead only');
const chasing=opponents.filter(o=>policeReady(o)&&!o.patrol&&dist2(o,player)<260);assert(chasing.filter(o=>!o.heavyPolice).length>=chasing.filter(o=>o.heavyPolice).length);
console.log('PASS stragglers leave, fast units keep coming ('+fast+'), heavy ones only from ahead');
// Patrols near the chase join, also without having seen the car; distant ones do not.
setup(ringway,3000,-5.9,40,4);const patrol=(f,l)=>{const o=put(f,l,2);Object.assign(o,{patrol:true,route:ringway,travel:1});return o};
const chaser=put(-15,0,1),near=patrol(-120,9),ahead=patrol(130,0),away=patrol(900,0);simulationTick=30*Math.ceil(simulationTick/30);canSpot=o=>o===chaser;updateCops(STEP);
assert(!near.patrol&&!ahead.patrol&&away.patrol);assert(ahead.runUp,'lets the player come up');
race.wanted=1;const calm=patrol(-140,9);updateCops(STEP);assert(calm.patrol,'level 1 stays small');
// Even with every place taken a patrol on the spot gets one from a laggard.
setup(ringway,3000,-5.9,40,4);for(let i=0;i<policeHardCap(4);i++)put(-330-i*9,i%2?2:-2,1);const spot=patrol(-60,9),count=opponents.length;canSpot=()=>false;race.searchAge=0;simulationTick=30*Math.ceil(simulationTick/30);updateCops(STEP);assert(!spot.patrol&&opponents.length===count-1,'swap');
console.log('PASS patrols join the chase by distance and level');
}`,env);
