// Police cars must be solid for each other whatever they are doing.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{layoutWorld();const o=[];const scene=(name,mk)=>{newEvent(0);stage='drive';profile.traffic=false;player=spawn(ringway.at(3000,-5.9));player.tune=profile.cars[0];race.wanted=5;race.amnesty=0;markSeen(race,player);race.seen=true;opponents=mk();const [a,b]=opponents,side=()=>sign(localAt(b,a.x,a.z).f);const s0=side();let hit=0,over=0;const y=b.y;
 for(let i=0;i<120*4;i++){elapsedSim+=STEP;simulationTick++;updateCops(STEP);collidePolice();if(dist2(a,b)<1.3)over++;hit=max(hit,a.damage,b.damage)}assert.equal(over,0,name+' drives through');assert(hit>.05&&dist2(b,B0)>.8,name+' has no contact')};let B0;
const mov=(k,s,l,v,d=1)=>{const c=makeCop(ringway.at(s,l),k);if(d<0)c.a=angle(c.a+PI);c.speed=c.u=v;c.vx=sin(c.a)*v;c.vz=-cos(c.a)*v;return c};
const block=(s,l)=>{const c=makeCop(ringway.at(s,l),1);c.a+=PI/2;c.roadblock=true;c.blockAt=elapsedSim;B0={...c};return c};
scene('pursuer into roadblock',()=>[mov(1,2950,-5.9,35),block(2970,-5.9)]);
scene('head-on unit into roadblock',()=>{const c=mov(3,3090,-5.9,35,-1);startIncoming(c,ringway,-1);return [c,block(3060,-5.9)]});
scene('highway unit into roadblock',()=>{const c=mov(8,3080,-2.5,60);c.runUp={route:ringway,dir:1,at:elapsedSim};return [c,block(3110,-2.5)]});
scene('head-on unit into colleague',()=>{const c=mov(3,3120,-2.5,35,-1);startIncoming(c,ringway,-1);const e=mov(1,3060,-2.5,30);e.runUp={route:ringway,dir:1,at:elapsedSim};B0={...e};return [c,e]});
console.log('PASS pursuers, head-on units, highway patrol and parked roadblock cars collide with each other');
}`,env);
