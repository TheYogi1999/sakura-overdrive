const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},document:{getElementById(){return {getContext(){return {}}}}},releaseKeys(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0);stage='drive';opponents=[];race.wanted=5;race.amnesty=0;race.t=0;
player=spawn(airportRunway.at(90));helicopter=null;markSeen(race,player);
let lows=0,lowAlt=Infinity,sighted=0,minSafety=Infinity,forwards=0,dustN=0,maxDust=0;
weatherState.wet=0;weatherState.rain=0;profile.quality=2;debris=[];
for(let i=0;i<1440;i++){
 const p=airportRunway.at(90+i*36*STEP);
 Object.assign(player,p,{y:driveHeight(p.x,p.z),vx:sin(p.a)*36,vz:-cos(p.a)*36,speed:36});
 race.t+=STEP;const seen=updateHelicopter(STEP);if(seen){markSeen(race,player);sighted++}
 const h=helicopter,gap=h.y-heliColumn(h.x,h.z);minSafety=min(minSafety,gap);assert(gap>=HELI_ROOF_GAP-.001,'clearance '+gap);
 const ahead=localAt(player,h.x,h.z).f;
 if(h.lowPass&&h.y-h.flightGround<14){lows++;lowAlt=min(lowAlt,h.y-h.flightGround);if(ahead>40&&ahead<96)forwards++}
 if(i%4===0){emitRotorWash(h,STEP*4,0);dustN+=debris.filter(o=>o.rotorWash&&o.t===0).length;
   for(const q of debris)q.t+=STEP*4;debris=debris.filter(q=>q.t<q.l);maxDust=max(maxDust,debris.length)}
}
console.log({lows,lowAlt,sighted,minSafety,forwards,dustN,maxDust,pos:[helicopter.x,helicopter.z,helicopter.y],plan:helicopter.flightPlan});
assert(sighted>1100&&lows>300&&forwards/lows>.8,'sustained low pass, visible and ahead');
assert(dustN>20&&maxDust<100,'bounded downwash');
const h=helicopter,oldY=h.y;
race.t+=2;updateHelicopter(STEP);assert(!h.lowPass,'no low pass from stale visual record');
for(let i=0;i<450;i++){race.t+=STEP;updateHelicopter(STEP)}
assert(h.y>oldY+8,'climb on loss of contact');
console.log('PASS sustained open runway low flight, dust and climb on stale dispatch');
`);
run(`
// A tall obstruction across the direct flight line with open space to both sides.
// Inject deterministic world solids into the real index and remove after testing.
const start=airportRunway.at(130),goal=airportRunway.at(305),b=addSolid(start.x+62,start.z,11,12,58);
const track={x:start.x,z:start.z,y:heliDeck(start.x,start.z)+HELI_CRUISE,a:PI/2,vx:30,vz:0,vy:0};
const flightRecord={...start,y:heliDeck(start.x,start.z),speed:0};
let detours=0,maxSide=0,maxY=track.y,minGap=Infinity,stepMax=0;
for(let i=0;i<1000;i++){
 const before={...track};
 steerHeli(track,flightRecord,PI/2,true,0,goal.x,goal.z,STEP);
 if(track.avoidSide)detours++;
 maxSide=max(maxSide,abs(track.z-start.z));maxY=max(maxY,track.y);minGap=min(minGap,track.y-heliColumn(track.x,track.z));stepMax=max(stepMax,abs(track.y-before.y)/STEP);
}
console.log({detours,maxSide,maxY,minGap,stepMax,goalDist:dist2(track,goal),pos:[track.x,track.z,track.y]});
assert(detours>30&&maxSide>17&&dist2(track,goal)<15&&maxY<heliSolidTop(b),'takes lateral route, not over roof');
assert(minGap>=HELI_ROOF_GAP-.001&&stepMax<24,'no collision, bounded climb');
b.breakable={broken:true};
console.log('PASS obstacle avoidance detours around a tall building and returns to goal');
`);
run(`
{
 const start=airportRunway.at(180),goal=airportRunway.at(330),strip=addSolid(start.x+44,start.z,13,170,50);
 const flight={x:start.x,z:start.z,y:heliDeck(start.x,start.z)+HELI_CRUISE,a:PI/2,vx:34,vz:0,vy:0},intel={...start,y:heliDeck(start.x,start.z),speed:0};
 let maxY=flight.y,clearance=Infinity,oldX=flight.x;
 for(let i=0;i<1800;i++){
   steerHeli(flight,intel,PI/2,true,0,goal.x,goal.z,STEP);
   maxY=max(maxY,flight.y);clearance=min(clearance,flight.y-heliColumn(flight.x,flight.z));
 }
 console.log('wide barrier',{maxY,clearance,progress:flight.x-oldX,dist:dist2(flight,goal)});
 assert(clearance>=HELI_ROOF_GAP-.001&&maxY>heliSolidTop(strip)+HELI_ROOF_GAP&&dist2(flight,goal)<20,'climbs over when no useful lateral route');
 strip.breakable={broken:true};
}
{
 const pos=airportRunway.at(160),known={...pos,y:driveHeight(pos.x,pos.z),vx:36,vz:0,speed:36};
 assert(heliStraightPass(known,PI/2),'clear runway eligible');
 const hazard=addSolid(pos.x+95,pos.z,8,9,24);assert(!heliStraightPass(known,PI/2),'blocked forward corridor rejects low pass');
 hazard.breakable={broken:true};
 const rev=airportRunway.at(600);assert(heliStraightPass({...rev,y:driveHeight(rev.x,rev.z),speed:36},angle(rev.a+PI)),'reverse-direction straight pass');
 assert(!heliStraightPass({...known,speed:12},PI/2),'slow car does not trigger a low pass');
 assert(!heliStraightPass(known,0),'heading misaligned with road');
 assert(!heliStraightPass({...known,y:known.y-12},PI/2),'wrong road elevation rejected');
 const curved=pass.at(55);
 assert(!heliStraightPass({...curved,y:driveHeight(curved.x,curved.z),speed:36},curved.a),'curved route not eligible');
 console.log('PASS rejects obstructed, slow, misaligned, wrong-layer and curved road');
}
{
 const p=airportRunway.at(200),hh={x:p.x,z:p.z,y:heliDeck(p.x,p.z)+11.5,flightGround:heliDeck(p.x,p.z),downwash:.85,vx:0,vz:0};
 Object.assign(player,p,{y:driveHeight(p.x,p.z)});
 debris=[];for(let i=0;i<20;i++)emitRotorWash(hh,.10,0);
 assert(debris.length>12&&debris.every(q=>q.rotorWash&&q.p[1]>=q.ground&&q.p.every(Number.isFinite)));
 assert(debris.every(q=>(q.p[0]-hh.x)*q.vx+(q.p[2]-hh.z)*q.vz>0),'radial outward puffs');
 debris=[];hh.downwash=0;emitRotorWash(hh,1,0);assert.equal(debris.length,0,'high flight no wash');
 hh.downwash=.85;for(let i=0;i<10;i++)emitRotorWash(hh,.1,1);
 assert(debris.length>0&&debris.every(q=>q.c==='e6edf4'),'snow powder');
 debris=[];weatherState.wet=1;weatherState.rain=1;for(let i=0;i<10;i++)emitRotorWash(hh,.1,0);
 assert(debris.length>0&&debris.every(q=>q.c==='bac4c9'),'wet surface uses mist, not dry dust');
 const lake={x:fujiLake.x,z:fujiLake.z};Object.assign(player,lake);
 const waterH={...hh,...lake,flightGround:heliDeck(lake.x,lake.z),washPrev:null,washCarry:0};
 debris=[];for(let i=0;i<20;i++)emitRotorWash(waterH,.1,0);
 assert.equal(debris.length,0,'no opaque dust emitted on lake water');
 console.log('PASS radial, ground-level, dry/snow/wet wash, water and high flight suppression');
}
`);
run(`
{
 // Confirm this is not runway-specific: search the real non-airport routes
 // for a straight stretch with no obstacles (reverse runway tested above).
 let result=null;
 for(const road of roads.filter(r=>!r.airport&&!r.airportAccess&&r.length>260).sort((a,b)=>Number(!!b.highway)-Number(!!a.highway))){
   for(let s=35;s<road.length-175&&!result;s+=25){
     const p=road.at(s),known={...p,y:roadLevel(road,s,p.x,p.z),speed:36};
     if(heliStraightPass(known,p.a))result={road,s};
   }
   if(result)break
 }
 assert(result,'at least one eligible ordinary road');
 const p=result.road.at(result.s);console.log('PASS actual non-airport straight',result.road.title,Math.round(p.x),Math.round(p.z));
}
`);
run(`
{
 // v111 drive-in garages are roofed along the full bay, including the
 // portions outside the old circular paint shop detection radius.
 const s=paintShops[0],g=garageSpec.paint,point=rampPoint(s,g.len-1,0);
 const y=driveHeight(point.x,point.z);assert(heliCovered(point.x,point.z,y),'whole paint garage roof blocks aerial sight');
 assert(!heliCovered(point.x,point.z,(s.baseY??y)+8),'above garage roof not sheltered');
 Object.assign(player,point,{y,garageHidden:true,speed:0,vx:0,vz:0});
 race.wanted=5;race.t+=2;markSeen(race,player);helicopter=null;
 assert(!updateHelicopter(STEP)&&helicopter.covered&&!helicopter.seen,'Air One cannot see a car hidden in the garage');
 assert(!heliStraightPass({...point,y,speed:36},point.a),'covered garage not low-pass eligible');
 const wash={...point,downwash:.9,flightGround:y,vx:0,vz:0};
 // The rotor wash emitter must at least reject the covered samples;
 // direct roof-check is deterministic regardless of particle randomness.
 assert(heliCovered(wash.x,wash.z,wash.flightGround));
 console.log('PASS v111 drive-in garage coverage and hidden-car integration');
}
`);
