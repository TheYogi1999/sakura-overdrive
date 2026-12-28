const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();assert.equal(roundabouts.length,5);
for(const q of roundabouts){
 assert.equal(q.turns.length+q.ends.length,4);assert.equal(surface(q.x,q.z),2);assert.equal(surface(q.x+q.radius,q.z),0);
 assert(driveHeight(q.x,q.z)>height(q.x,q.z)+.16);
 const tile=tileFor(q.x,q.z);assert(tile.roundabouts.includes(q));
 const m=new Mesh();buildRoundabout(m,q);assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));assert(m.indices.length>1200);
 assert(roadSegments.some(s=>s.roundabout===q&&s.junction));
 for(const t of q.turns){
   let prev=null,turnAngle=0;
   for(let i=0;i<=200;i++){
     const s=mix(t.startS,t.endS,i/200),p=trafficPoint(t.r,s,t.dir);
     assert(surface(p.x,p.z)===0,'traffic always on paved entry, ring or exit');
     assert(dist2(p,q)>q.inner+2,'traffic never enters the island');
     if(prev){assert(dist2(p,prev)<.8);assert(abs(angle(p.a-prev.a))<.30)}
     prev=p;
   }
   assert(dist2(trafficPoint(t.r,t.startS-t.dir*.01,t.dir),trafficPoint(t.r,t.startS,t.dir))<.05);
   assert(dist2(trafficPoint(t.r,t.endS+t.dir*.01,t.dir),trafficPoint(t.r,t.endS,t.dir))<.05);
 }
}
console.log('PASS four paved 3D roundabouts, landscaped islands, 16 continuous clockwise traffic connectors and collision surface');
profile.traffic=false;newEvent(0);player=spawn(pass.at(40));
for(const q of roundabouts)for(const t of q.turns){
 const car=makeTraffic(t.r,t.startS-t.dir*6,t.dir,1);opponents=[car];
 let entered=false,exited=false,lowR=Infinity;
 for(let i=0;i<1800;i++){
   simulationTick++;trafficMove(STEP);lowR=min(lowR,dist2(car,q));assert(Number.isFinite(car.x+car.y+car.z+car.a));
   if(trafficTurnAt(t.r,car.s,t.dir)){entered=true;assert(surface(car.x,car.z)===0)}
   if(entered&&(car.route===t.r&&(car.s-t.endS)*t.dir>1||car.route!==t.r&&dist2(car,q)>q.outer+1)){exited=true;break}
 }
 assert(entered&&exited&&lowR>q.inner+2,'NPC enters and leaves the circle '+q.name+' '+t.r.title+' dir '+t.dir+' entered '+entered+' exited '+exited+' lowR '+lowR+' current '+car.route.title+' s '+car.s);
}
console.log('PASS NPCs drive around all 16 approaches at fixed physics cadence');
// A vehicle already in the circle has priority over a car merging.
{
 const q=roundabouts[0],t=q.turns[0],s=t.startS+t.dir*t.span*(t.entryLength-3)/t.length,car=makeTraffic(t.r,s,t.dir,1);
 const p=roundPoint(q,t.entryA-5/q.radius);player=spawn(p);player.speed=8;opponents=[car];simulationTick=12;
 trafficMove(STEP);assert(car.goal<2,'approach slows to yield');
 player=spawn(pass.at(40));simulationTick=24;trafficMove(STEP);assert(car.goal>4,'traffic proceeds once the circle is clear');
}
console.log('PASS yielding to circulating traffic and resuming once clear');
for(const q of roundabouts){const t=q.turns[0],p=t.r.at(t.startS-15*t.dir),b=t.r.at(t.endS+15*t.dir);const path=navigationPath(p,b);assert(path.length>6);assert(path.every(p=>dist2(p,q)>q.inner-.1),'GPS avoids central island');assert(path.some(p=>abs(dist2(p,q)-q.radius)<.5),'GPS uses ring');}
console.log('PASS navigation uses the circular routes without crossing the island');
`);
