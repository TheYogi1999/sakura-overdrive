// Unarmed six-wheel police carrier: geometry, collision size, deployment, driving.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},tip(){},document:{}});
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),env);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
const truck=makeCop({x:0,z:0,a:0},POLICE_CARRIER),suv=makeCop({x:0,z:0,a:0},5),a=carAssets(truck),D=a.body.data;
assert(truck.carrier&&truck.heavyPolice&&truck.offroadPolice&&!suv.carrier&&a.axles.length===3&&truck.maxIntegrity>suv.maxIntegrity&&truck.spec.mass>suv.spec.mass);
const box=[[9,-9],[9,-9],[9,-9]];
for(const m of [a.body,...a.wheels]){assert(m.indices.every(i=>i>=0&&i<m.data.length/12));for(let i=0;i<m.data.length;i+=12){const v=m.data.slice(i,i+12);assert(v.every(Number.isFinite));assert(abs(hypot(v[3],v[4],v[5])-1)<.01,'normal '+v)}}
for(let i=0;i<D.length;i+=12)for(let k=0;k<3;k++){box[k][0]=min(box[k][0],D[i+k]);box[k][1]=max(box[k][1],D[i+k])}
assert(box[2][1]-box[2][0]<6.5&&box[2][1]-box[2][0]>5.8,'length '+box[2]);assert(box[1][0]>.18&&a.roof>2.1,'ground clearance '+box[1][0]);
assert(a.frontEmitters.length===2&&a.rearEmitters.length===2&&a.rollHull.length>40);
// Tyres stay inside the flares and clear of the wheel houses, also when steered.
for(let i=0;i<D.length;i+=12)for(const axle of a.axles){const x=abs(D[i])-a.frontHalf,q=hypot(D[i+1]-a.wheelRadius,D[i+2]-axle);if(abs(x)<.15&&q<a.wheelRadius+.02&&q>.12)assert.fail('body in tyre '+[...D.slice(i,i+3)])}
// The collision capsule covers the visible body.
const car=(x,z,ang=0)=>Object.assign(spawn({x,z,a:ang},0),{vx:0,vz:0});
const gap=(place)=>{let d=0;for(let k=6;k>0;k-=.02){const o=makeCop({x:0,z:0,a:0},POLICE_CARRIER),v=place(k);o.y=v.y=0;o.vx=o.vz=0;if(vehicleContact(v,o)){d=k;break}}return d};
const side=gap(k=>car(k,0)),nose=gap(k=>car(0,-k));assert(side>2.0&&side<2.6,'side '+side);assert(nose>4.8&&nose<5.7,'nose '+nose);
// Only in the pursuit at level 6, never in a roadblock.
assert.equal(policeClassLevel[POLICE_CARRIER],6);assert.equal(policeClasses.length,policeClassLevel.length);assert.equal(policeClasses.length,wreckBounty.length);assert(!motorwayBlockKinds.includes(POLICE_CARRIER));
layoutWorld();newEvent(0);stage='drive';profile.traffic=false;
for(const [level,want] of [[4,0],[5,0],[6,1]]){race.wanted=level;opponents=[];race.incomingAt=elapsedSim;markSeen(race,player);for(let i=0;i<14;i++)reinforcements();assert.equal(opponents.filter(o=>o.carrier&&!o.incomingAttack).length,want,'level '+level)}
// It drives: heavy, slower than an interceptor, but still a pursuer.
const o=makeCop(ringway.at(4000,-5.9),POLICE_CARRIER);let v=0;for(let i=0;i<60*25;i++){drive(o,{gas:1,brake:0,steer:0},1/60);const q=nearestRoadPoint(ringway,o),u=o.speed;v=max(v,u);Object.assign(o,{x:q.x,z:q.z,a:q.a,vx:sin(q.a)*u,vz:-cos(q.a)*u})}
assert(v*3.6>110&&v*3.6<185,'top speed '+v*3.6);
// Six tyres are drawn, only the front pair steers.
const drawn=[];gpu={...gpu,draw(m,f){drawn.push({m,f})},loc:{},gl:new Proxy({},{get:()=>()=>{}})};vehicles.clear();const shown=makeCop({x:0,z:0,a:0},POLICE_CARRIER);player=car(9,9);shown.steer=1;renderVehicle(shown,true);
const wheels=drawn.filter(d=>shown&&carAssets(shown).wheels.includes(d.m));assert.equal(wheels.length,6);assert.equal(wheels.filter(d=>abs(d.f[2])>.2||abs(d.f[8])>.2&&abs(d.f[0])<.95).length,2,'steering');
// Several hits are needed.
opponents=[o];let hits=0;while(policeReady(o)&&hits<50){elapsedSim+=1;damagePolice(o,20,true,{impact:20,nx:sin(o.a),nz:-cos(o.a)});hits++}assert(hits>12,'hits '+hits);
console.log('PASS police carrier '+(D.length/12)+' vertices, '+round(v*3.6)+' km/h, side '+side.toFixed(2)+' nose '+nose.toFixed(2)+', '+hits+' frontal hits');
}`,env);
