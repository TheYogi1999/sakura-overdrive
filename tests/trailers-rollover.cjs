const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
let steepest=0,error=0,cabError=0,tests=0;let grades=new Set();
for(const path of roads.filter(r=>r.highway&&!r.slip))for(const dir of [-1,1]){
 const truck=makeTraffic(path,15,dir,3);assert(truck.truck);
 for(let s=16;s<path.length-16;s+=2){
   Object.assign(truck,path.at(s,-dir*2.84));truck.a+=(dir<0?PI:0);truck.speed=18;
   updateTrailer(truck,.115);const t=truck.trailer,p=truck.truckPose;
   const hitch=truckPoint(p,0,TRUCK_HITCH_Y,TRUCK_HITCH_Z),pin=truckPoint(t,0,TRUCK_HITCH_Y,TRAILER_PIN_Z);
   assert(hypot(hitch.x-pin.x,hitch.y-pin.y,hitch.z-pin.z)<.00001,'3D joint stays connected');
   const tf=truckFrame(t),pinMesh=transform(tf,[0,TRUCK_HITCH_Y,TRAILER_PIN_Z]);
   assert(hypot(pinMesh[0]-hitch.x,pinMesh[1]-hitch.y,pinMesh[2]-hitch.z)<.0002,'rendered joint matches physics');
   if(abs(t.pitch)>.07)grades.add(sign(t.pitch));steepest=max(steepest,abs(t.pitch));
   for(const side of [-1,1]){
     for(const z of [2.85,3.85,4.75]){const wheel=truckPoint(t,side,0,z);error=max(error,abs(wheel.y-truckGround(wheel.x,wheel.z)))}
     for(const z of [-1.17,1.45]){const wheel=truckPoint(p,side*1.01,0,z);cabError=max(cabError,abs(wheel.y-truckGround(wheel.x,wheel.z)))}
   }
   tests++;
 }
}
console.log('Truck poses',tests,'max slope',round(steepest*180/PI),'degrees, rear contact delta',error.toFixed(3),'cab',cabError.toFixed(3));assert(steepest>.12&&grades.size===2);assert(error<.19);assert(cabError<.12);
layoutWorld();newEvent(0,1);
function setup(){
 const p=boulevard.at(330);const o=spawn(p,1,standard(1));o.police=true;o.integrity=100;o.a=0;o.wreck=false;opponents=[o];stage='drive';return o;
}
function ram(o,speed,side=1){
 elapsedSim+=.65;
 Object.assign(player,{x:o.x+side*2.40,z:o.z,y:o.y,a:side>0?-PI/2:PI/2,vx:-side*speed,vz:0,speed,u:speed,air:0});
 collidePlayerCars(player);
}
const mild=setup();ram(mild,7);assert(!mild.flip);assert(!mild.wreck);
const cop=setup();ram(cop,25);
assert(cop.wreck&&cop.flip&&!cop.flip.settled);assert(!canSpot(cop,player));assert(!policeReady(cop));assert.equal(cop.integrity,0);
let maxRoll=0,maxHop=0,landed=false;for(let i=0;i<840;i++){elapsedSim+=STEP;advancePoliceFlip(cop,STEP);maxRoll=max(maxRoll,abs(cop.flip.r));maxHop=max(maxHop,cop.flip.hop);if(cop.flip.settled)landed=true;assert(Number.isFinite(cop.x+cop.y+cop.z+cop.flip.r))}
assert(maxRoll>PI/2);assert(maxHop>.1);assert(landed);assert(cop.speed<.1);assert(abs(cop.flip.r/(PI/2)-round(cop.flip.r/(PI/2)))<.00001);
gpu={upload(m){return m},remove(){}};const a=buildCar(1,standard(1),true);assert(a.rollHull?.length>20);cop.flipHull=a.rollHull;
for(const angle of [0,PI/3,PI/2,PI,PI*1.5,TAU]){cop.flip.r=angle;cop.flip.hop=0;const m=carFrame(cop);assert([...m].every(Number.isFinite));assert(m[13]>height(cop.x,cop.z)-2&&m[13]<height(cop.x,cop.z)+2.6)}
console.log('PASS mild impacts do not flip police, strong side collision rolls',round(maxRoll*180/PI),'degrees, airborne and settles on stable face');
`);
