// v131: vehicles per level, levels tied to events, coordinated driving, steadier player.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},tip(){},document:{getElementById(){return {getContext(){return {}}}}}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
layoutWorld();
const setup=(road,s,lat,v,level)=>{newEvent(0);stage='drive';profile.traffic=false;opponents=[];player=spawn(road.at(s,lat),9,standard(9));Object.assign(player,{speed:v,u:v,vx:sin(player.a)*v,vz:-cos(player.a)*v});race.wanted=level;race.amnesty=0;race.t=1;markSeen(race,player);race.seen=true};
const cop=(f,s,v,kind=1)=>{const b=containmentBasis(player),p=containmentPoint(b,f,s),o=makeCop({...p,a:player.a},kind);Object.assign(o,{speed:v,u:v,vx:sin(o.a)*v,vz:-cos(o.a)*v});opponents.push(o);return o};
const kinds=(road,s,level,n=10)=>{const out=new Set();setup(road,s,-2.6,8,level);race.incomingAt=elapsedSim;const hidden=policeSpawnHidden;policeSpawnHidden=()=>true;for(let i=0;i<n;i++){reinforcements();for(const o of opponents)if(!o.patrol){out.add(o.copClass);if(opponents.length>2)opponents=opponents.slice(1)}}policeSpawnHidden=hidden;return out};
// Cruiser: motorway from level 1, elsewhere from 2. Highway unit from 4.
assert(kinds(ringway,3000,1).has(2));assert(!kinds(boulevard,200,1).has(2));assert(kinds(boulevard,200,2).has(2));
assert(!kinds(ringway,3000,3).has(HIGHWAY_POLICE));assert(kinds(ringway,3000,4).has(HIGHWAY_POLICE));assert.equal(policeClassLevel[HIGHWAY_POLICE],4);
console.log('PASS cruisers and highway interceptors per level and road');
// Being seen alone never fills a level; offences do, and are named.
setup(boulevard,200,-2.6,0,1);for(let i=0;i<120*400;i++)heatTick(STEP);assert.equal(race.wanted,1);assert(heatProgress()>.4&&heatProgress()<.5);
for(let i=0;i<3;i++)addBounty(1200,'Schwerer Unfall');heatTick(STEP);assert.equal(race.wanted,2);assert(message.sub.startsWith('Schwerer Unfall'));
addBounty(9000,'Sperre durchbrochen');addBounty(9000,'Sperre durchbrochen');addBounty(9000,'Sperre durchbrochen');heatTick(STEP);assert.equal(race.wanted,2,'not two levels at once');
for(let i=0;i<120*26;i++)heatTick(STEP);assert.equal(race.wanted,3);assert(heatProgress()<=.21);
setup(boulevard,200,-2.6,25,1);let t=0;while(race.wanted<2&&t<400){heatTick(STEP);t+=STEP}assert(t>60&&t<200,'flight counts as an event '+t);
race.seen=false;const kept=race.heat=50;for(let i=0;i<1200;i++)heatTick(STEP);assert(race.heat<kept);clearWanted();assert.equal(race.heat,0);
console.log('PASS levels rise by events, one at a time, slower than before; pure flight '+round(t)+' s');
// Blame: being rammed from behind is not the player's offence.
setup(boulevard,200,-2.6,15,2);cop(-4.3,0,26);collidePlayerCars(player);const own=race.heat||0;setup(boulevard,200,-2.6,26,2);cop(4.3,0,15);collidePlayerCars(player);assert(race.heat>own+5,'ramming counts, being rammed does not '+[own,race.heat]);
// Steadier: the same push moves the player less than an equal car.
const push=(police)=>{setup(boulevard,200,-2.6,20,2);const o=cop(0,1.7,20,0);if(!police)o.police=false;o.spec.mass=player.spec.mass;o.vx-=cos(player.a)*6;o.vz-=sin(player.a)*6;const x=player.vx,z=player.vz;vehicleContact(player,o);return hypot(player.vx-x,player.vz-z)};
const hard=push(false),soft=push(true);assert(soft>0&&soft<hard*.9,'firm '+[soft,hard]);
console.log('PASS offences need the player as cause; pushes move the player '+round(100-100*soft/hard)+' % less');
// Roles: a fast car overtakes, a heavy one stays behind.
setup(ringway,3000,-5.9,40,2);const fast=cop(-14,1.5,44,1),heavy=cop(-9,-1,42,6);let plan=containmentPlan(race,opponents,player,true);
assert.equal(plan.slots.front.car,fast);assert.equal(plan.slots.rear.car,heavy);assert(plan.slots.front.passSide,'passes on an open side');
const run=(sec,each=()=>{})=>{for(let i=0;i<120*sec;i++){elapsedSim+=STEP;simulationTick++;race.t+=STEP;const n=nearestRoadPoint(ringway,player),p=ringway.at(n.s+30,-5.9),turn=angle(atan2(p.x-player.x,player.z-p.z)-player.a);drive(player,{gas:player.speed<40?.8:0,brake:0,steer:clamp(turn*2.4,-1,1)},STEP,0);markSeen(race,player);updateCops(STEP);collidePolice();collidePlayerCars(player);each(i)}};
let ram=0;run(9,()=>{const q=localAt(player,fast.x,fast.z);if(elapsedSim-(player.impactAt??-99)<STEP*1.5&&q.f<0)ram++});
const q=localAt(player,fast.x,fast.z);assert(q.f>3,'fast unit is in front '+q.f);assert.equal(ram,0,'without ramming from behind');
console.log('PASS fast units overtake and stop from the front, without a push from behind');
// Two abreast on a motorway from level 4.
setup(ringway,3000,-5.9,40,4);cop(12,-1.6,40);cop(12,1.8,40,8);cop(-10,0,40,2);plan=containmentPlan(race,opponents,player,true);
assert.equal(plan.form,'rolling');assert(plan.slots.front.s*plan.slots.front2.s<0);let level=0,least=99;run(7,()=>{level=max(level,race.containment?.squeeze?1:0);least=min(least,player.speed)});assert(level,'both lanes slow down together');assert(least<35,'slowed to '+least);
// Spare units queue in stable, separate places.
setup(ringway,3000,-5.9,30,4);for(let i=0;i<8;i++)cop(-9-i*6,i%2?2:-2,30,i%3?1:2);plan=containmentPlan(race,opponents,player,true);const spots=[...plan.reserves.values()];assert(spots.length>=3);for(const a of spots)for(const b of spots)if(a!==b)assert(hypot(a.f-b.f,a.s-b.s)>4.9,'places too close');
// Colleagues brake for each other instead of shoving.
setup(ringway,3000,5.9,30,1);opponents=[];const slow=cop(40,0,12,0),quick=cop(0,1,45,0);assert(policeSpacing(quick,45).desired<45);quick.x=slow.x+cos(slow.a)*2.1;quick.z=slow.z+sin(slow.a)*2.1;quick.speed=slow.speed;quick.vx=slow.vx;quick.vz=slow.vz;assert(policeSpacing(quick,12).steer>0,'gives way sideways');
console.log('PASS rolling block, separate places in the queue, spacing between police cars');
// Own roadblock: slow down in time and use the opening.
const at=ringway.at(3300),wall=[-8,-3,8].map(l=>{const p=ringway.at(3300,l);p.a+=PI/2;return Object.assign(makeCop(p,1),{roadblock:true,blockAt:elapsedSim})});
race.roadblocks=[{at:elapsedSim,point:at,width:ringway.width,y:driveHeight(at.x,at.z),members:wall}];const gap=blockOpening(race.roadblocks[0]);assert(gap.s>-.6&&gap.s<5.7&&gap.room>4,'opening '+gap.s);
const p0=ringway.at(3220,-5.9),runner=Object.assign(makeCop(p0,1),{speed:60,vx:sin(p0.a)*60,vz:-cos(p0.a)*60}),info=ownBlockAhead(runner);assert(info&&info.limit<60&&localAt(at,info.x,info.z).s>gap.s-3);
// Head-on attack only when no colleague is in front.
setup(ringway,3000,-5.9,40,5);cop(12,0,40);race.containment=null;containmentPlan(race,opponents,player,true);assert(frontBusy(race));race.clearFront=elapsedSim+5;assert(!frontBusy(race));race.containment=null;elapsedSim+=1;assert(!containmentPlan(race,opponents,player,true).slots.front,'front is told to clear the road');
// Rear corner push: once, limited, never a spin.
setup(ringway,3000,-5.9,35,4);const pusher=cop(-2.4,1.9,35);race.containment={pit:{car:pusher,side:1,at:elapsedSim}};player.rot=0;policeNudge(player,pusher,{impact:4});const twist=player.rot;assert(twist>.3&&twist<.9);policeNudge(player,pusher,{impact:4});assert.equal(player.rot,twist);
console.log('PASS own roadblocks, head-on timing and a single limited push at the rear corner');
// v133: active police is hard to shove aside; the player is not hit harder for it.
const shove=(ready)=>{setup(boulevard,200,-2.6,20,3);const o=cop(0,1.7,20,2);if(!ready)o.roadblock=true;const c=cos(player.a),n=sin(player.a),x=o.vx,z=o.vz;player.vx+=c*7;player.vz+=n*7;vehicleContact(player,o);return hypot(o.vx-x,o.vz-z)};
const free=shove(false),firmly=shove(true);assert(firmly>0&&firmly<free*.7,'planted '+[firmly,free]);
// A car braking in front really slows a driver who keeps his foot down.
const stopped=(level)=>{setup(ringway,3000,-5.9,30,level);cop(12,0,30,2);cop(-9,0,30);cop(-8,3.2,30);cop(-8,-3.2,30);let low=99;run(9,()=>low=min(low,player.speed));return low};
const l2=stopped(2),l4=stopped(4);assert(l4<16&&l2<24,'braked to '+[l2,l4]);
assert(makeCop(ringway.at(3000),0).spec.limit*3.6>250);
console.log('PASS planted police cars ('+round(100-100*firmly/free)+' % less shoved), braking to '+round(l2*3.6)+' and '+round(l4*3.6)+' km/h, quicker patrol cars');
}`,env);
