const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
let now=0,stops=0;
const sounds=[];
const ctx={state:'running',currentTime:0,sampleRate:48000,decodeAudioData:async()=>({length:40*48000,numberOfChannels:1,duration:40}),createGain(){return {gain:{value:0},connect(){},disconnect(){}}},createBufferSource(){const src={connect(){},disconnect(){},start(t,offset,length){this.end=t+length;sounds.push(this)},stop(){stops++}};return src},destination:{}};
const env=vm.createContext({console,assert,performance:{now:()=>now*1000},localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{hidden:false,getElementById(){return {getContext(){return {}}}}},mockCtx:ctx,fetch:async url=>{assert(fs.existsSync(path.join(__dirname,'../dist',url.split('?')[0])));return {ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects','radio-catalog','radio-natural','radio-pursuit','police-radio'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
(async()=>{
 run(`
layoutWorld();
for(const [x,z] of [[-182.88,-839.21],[-93.01,-872.29]]){
 const n=nearest(x,z,-1,true);
 assert(n.r===northRoad&&n.d<6,'panorama restored');
 const s=nearestRouteS(fujimiTrail,x,z),p=fujimiTrail.at(s);
 assert(dist2(p,{x,z})>24,'former overlapping gravel track');
 const m=new Mesh();buildRoads(m,tileFor(x,z));assert(m.data.every(Number.isFinite)&&m.indices.length>100)
}
const q=roundabouts.at(-1);assert.equal(q.turns.length+q.ends.length,4);
// The feeders end at grade beneath the ring motorway; no elevated forks remain.
assert.equal(elevatedInterchanges.length,0);assert(westRamp.highway&&nishiNorthLink.highway);
for(const r of [westRamp,nishiNorthLink]){
 let grade=0,prev=null;
 for(let s=0;s<=r.length;s+=2){const p=r.at(s),h=roadLevel(r,s,p.x,p.z);if(prev!==null)grade=max(grade,abs(h-prev)/2);prev=h}
 assert(grade<.16,'road grade '+r.title+' '+grade);
}
console.log('PASS reports 1,2,3,6,7: separated road footprints, preserved roundabout and viable feeder grades');
// Collision from either side: test continuous guard on both parapets.
const r=ringway,b=r.bridge,station=3300;
for(const side of [-1,1])for(const outside of [false,true]){
 const p=r.at(station,side*(outside?b.width+1.40:b.width-1.70)),v=spawn(p);v.y=bridgeDeckHeight(b,station,p.x,p.z);
 const forward={x:sin(p.a),z:-cos(p.a)},nx=cos(p.a)*side,nz=sin(p.a)*side;
 v.vx=forward.x*22+nx*(outside?-12:12);v.vz=forward.z*22+nz*(outside?-12:12);
 const ox=v.x,oz=v.z,oy=v.y;
 v.x+=nx*(outside?-.75:.75);v.z+=nz*(outside?-.75:.75);
 assert.equal(guardViaduct(v,ox,oz,oy),b,'guard contact '+outside);
 const local=localAt(r.at(station),v.x,v.z);
 assert(outside?abs(local.s)>=b.width+.8:abs(local.s)<=b.width-1.1,'preserves side');
 assert(v.vx*forward.x+v.vz*forward.z<21.8,'wall removes tangential speed');
}
const highPt=r.at(station,b.width+1.4),v=spawn(highPt);v.y=bridgeDeckHeight(b,station,highPt.x,highPt.z)+5;
const ox=v.x,oz=v.z;v.x-=cos(highPt.a)*.7;v.z-=sin(highPt.a)*.7;assert.equal(guardViaduct(v,ox,oz,v.y),null,'air above wall not blocked');
let a={...spawn({x:-.6,z:0,a:0}),vx:8,vz:23,y:0};collide(a,a.x,a.z,.91,{x:0,z:0,w:.1,l:9,h:null});
assert(a.vz<22.5&&a.vx<0,'normal wall friction');
console.log('PASS report 5: inside/outside contacts, scraping slowdown, no phantom wall above barrier');
const minato=junctionPad(-307.89,211.56);assert(minato?.roads.has(driftEntrance)&&minato.roads.has(boulevard));
assert(!accessPaths.some(r=>r.title==='Driftplatz Nord'||r.title==='Minato Sprung · Anfahrt'));
const ost=accessPaths.find(r=>r.title==='Ostgrat Abflug · Anfahrt');assert(ost&&ost.length>12);
for(const point of ost.points){assert(accessAt(point.x,point.z));assert(surface(point.x,point.z)===0)}
for(const [x,z] of [[-307.89,211.56],[801.17,-91.01],[-1162.59,1134.39],[-751.53,609.72],[-1291.6,670.55],[-814.68,-523.79]]){
 const m=new Mesh();buildRoads(m,tileFor(x,z));assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12))
}
console.log('PASS reports 8 & 9: one joined paved Minato road, rounded Ostgrat entrance, valid meshes at all reported merges');
newEvent(0);stage='drive';soundCtx=mockCtx;profile.sound=true;race.wanted=5;race.seen=true;markSeen(race,player);
radioEnsureSession();policeRadio.heat=5;policeRadio.lastSample=elapsedSim;policeRadio.lastReport=elapsedSim;
radioStart({key:'speech',speaker:'Air One',...radioLine('airFollow','Air One',['Northbound.']),at:elapsedSim,condition:'airSeen',priority:3},0);
helicopter={seen:true};
`);
 // Flush bank decoding and scheduling, then flip visibility while the
 // scheduled audio has not reached its final source.
 await new Promise(r=>setImmediate(r));
 run(`assert(policeRadio.active.talking&&policeRadio.playback.sources.length>=1);helicopter.seen=false;race.seen=false;policeRadioFrame();assert(policeRadio.active.talking);`);
 assert.equal(stops,0);
 // Wall clock leaps forward while audio clock remains paused/lagging.
 now=100;ctx.currentTime=.2;run(`policeRadioFrame();assert(policeRadio.active?.talking)`);assert.equal(stops,0);
 run(`radioQueue('end','Dispatch',radioLine('escaped','Dispatch'),6,'end',.2);race.wanted=0;policeRadioFrame();assert(policeRadio.active.talking&&policeRadio.queue.some(m=>m.key==='end'))`);assert.equal(stops,0);
 // Finish naturally, then terminal message can start.
 const last=sounds.at(-1);ctx.currentTime=last.end;last.onended();
 now+=2;run(`policeRadioFrame();assert(!policeRadio.active?.talking)`);
 now+=1;run(`policeRadioFrame();assert(policeRadio.active?.key==='end')`);
 console.log('PASS radio reports finish across visibility change, audio/real-time drift and chase end; final transmission preserved');
})().catch(e=>{console.error(e);process.exitCode=1})
