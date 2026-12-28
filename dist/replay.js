'use strict';
// Time-stamped, bounded snapshot stream. Playbacks have no authority over
// physics, collision, events or rewards. A network peer can later provide
// the same stream, with its own clock and transport behind this boundary.
const replayVersion=1,ghostKey='sakura-rally-ghost-v1';
class MotionStream {
 constructor(frames=[]){this.frames=frames;this.cursor=0}
 push(time,vehicle){
   const s=netSnapshot('local',vehicle,simulationTick);
   const entry=[round(time*1000),round(s.x*100),round(s.z*100),round(s.yaw*10000),round(s.vx*100),round(s.vz*100),round(s.steer*100),Number(s.braking)+2*Number(s.boost)];
   if(this.frames.length&&entry[0]<=this.frames.at(-1)[0])return false;
   if(this.frames.length<6001){this.frames.push(entry);return true}
   return false
 }
 sample(t,vehicle){
   const ms=t*1000,arr=this.frames;
   if(!arr.length||ms>arr.at(-1)[0])return false;
   while(this.cursor>0&&arr[this.cursor][0]>ms)--this.cursor;
   while(this.cursor+1<arr.length&&arr[this.cursor+1][0]<=ms)++this.cursor;
   const a=arr[this.cursor],b=arr[this.cursor+1]||a;
   const delta=b[0]-a[0],u=delta>280?0:clamp((ms-a[0])/max(1,delta));
   vehicle.x=mix(a[1],b[1],u)/100;vehicle.z=mix(a[2],b[2],u)/100;
   vehicle.a=a[3]/10000+angle((b[3]-a[3])/10000)*u;
   vehicle.vx=mix(a[4],b[4],u)/100;vehicle.vz=mix(a[5],b[5],u)/100;
   vehicle.steer=mix(a[6],b[6],u)/100;vehicle.braking=!!(a[7]&1);vehicle.boosting=!!(a[7]&2);
   vehicle.speed=hypot(vehicle.vx,vehicle.vz);vehicle.spin=t*vehicle.speed/.355;
   vehicle.y=height(vehicle.x,vehicle.z);vehicle.ground=surface(vehicle.x,vehicle.z);
   return true
 }
}
let lastRecord=null,ghost=null;
function startReplay(){
 ghost=null;lastRecord=null;
 if(race.index!==2)return;
 lastRecord=new MotionStream();lastRecord.push(0,player);
 if(profile.ghost===false)return;
 try{
   const d=JSON.parse(localStorage.getItem(ghostKey));
   if(!d||d.version!==replayVersion||!models[d.id]||!Array.isArray(d.frames)||d.frames.length<2||d.frames.length>6001||!d.frames.every(f=>Array.isArray(f)&&f.length===8&&f.every(Number.isFinite)))return;
   ghost=spawn(race.start,d.id,standard(d.id));ghost.stream=new MotionStream(d.frames);ghost.tune={...standard(d.id),paint:4,neon:5};ghost.ghost=true;ghost.visible=false
 }catch{}
}
function stepReplay(){
 if(!lastRecord)return;
 if(simulationTick%12===0)lastRecord.push(race.t,player);
 if(ghost)ghost.visible=ghost.stream.sample(race.t,ghost)&&dist2(ghost,player)>3.6
}
function finishReplay(){
 if(!lastRecord||lastRecord.frames.length>=6000)return;
 lastRecord.push(race.t,player);
 try{localStorage.setItem(ghostKey,JSON.stringify({version:replayVersion,id:player.id,frames:lastRecord.frames}))}catch{}
}
