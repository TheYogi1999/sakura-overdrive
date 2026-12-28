// Compare version 86 to the old powertrain on identical flat, dry asphalt.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
 assert.equal(roadPerformance.speed,.95);assert.equal(roadPerformance.acceleration,1.045);
 const near=(a,b)=>assert(abs(a-b)<1e-8,a+' != '+b);
 for(let i=0;i<models.length;i++){
  for(const tune of [standard(i),{...standard(i),engine:3,engineSwap:1,turbo:2,gears:2}]){
   const s=spec(i,tune),m=models[i],e=engines[tune.engineSwap]||engines[0],t=turbos[tune.turbo]||turbos[0];
   const oldLimit=(m.limit+4.2*tune.engine)*Math.pow(e.hp*t.hp,.34)*(tune.gears===1?.91:tune.gears===2?1.10:1);
   const oldAcc=m.acc*(1+tune.engine*.113)*e.torque*(m.mass/(m.mass+e.mass))*(tune.gears===1?1.16:tune.gears===2?.94:1);
   near(s.limit/oldLimit,.95);near(s.acc/oldAcc,1.045);
   assert.equal(s.hp,round(m.hp*(1+.12*tune.engine)*e.hp*t.hp));
   assert.equal(s.nitro,100+tune.boost*26);assert.equal(s.extra,8+1.6*tune.boost);assert.equal(s.brake,14.6+tune.brakes*1.65);
  }
 }
 for(let k=3;k<8;k++){
  const cop=makeCop({x:0,z:0,a:0},k);
  near(cop.spec.limit,(k===5?61:k===6?70:68)*.95);
  near(cop.spec.acc,(k===5?9.5:k===6?11.8:11.2)*1.045);
 }
 // Isolate the drive integrator from terrain, traffic and boundaries.
 surface=()=>0;height=()=>0;driveHeight=()=>0;waterDepth=()=>0;
 biomeWeight=()=>0;bridgeAt=()=>null;parkingSurface=()=>null;rampSurface=()=>null;roundaboutAt=()=>null;guardViaduct=()=>null;
 profile.manualShift=false;weatherState.wet=0;
 function measure(id,tune,legacy){
  const v=spawn({x:0,z:0,a:0},id,tune);
  if(legacy){v.spec.acc/=roadPerformance.acceleration;v.spec.limit/=roadPerformance.speed}
  let zero60=Infinity,zero100=Infinity,peak=0;
  for(let i=0;i<60/STEP;i++){
   drive(v,{gas:1,steer:0},STEP,0);v.x=0;v.z=0;
   const kmh=v.speed*3.6;
   if(kmh>=60&&zero60===Infinity)zero60=(i+1)*STEP;
   if(kmh>=100&&zero100===Infinity)zero100=(i+1)*STEP;
   peak=max(peak,kmh)
  }
  return {zero60,zero100,peak};
 }
 for(const [id,tune] of [[0,standard(0)],[1,standard(1)],[9,standard(9)],[10,standard(10)],[0,{...standard(0),engine:3,engineSwap:1,turbo:2,gears:2}]]){
  const prev=measure(id,tune,true),now=measure(id,tune,false);
  assert(now.zero60<prev.zero60,'better acceleration '+models[id].name);
  assert(now.zero60/prev.zero60>.90,'not excessive '+models[id].name);
  assert(now.peak<prev.peak&&now.peak/prev.peak>.92,'moderate top-speed reduction '+models[id].name);
  console.log(models[id].name+(tune.engine?' tuned':''), '0–60:',prev.zero60.toFixed(2),'→',now.zero60.toFixed(2),'s; top:',prev.peak.toFixed(1),'→',now.peak.toFixed(1),'km/h');
 }
 console.log('PASS 14 stock/tuned vehicle specs, unchanged horsepower/brakes/nitro, heavy police balance and 5 simulated acceleration/top-speed comparisons');
`);
