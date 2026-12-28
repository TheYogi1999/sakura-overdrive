const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const image=fs.readFileSync(path.join(__dirname,'../dist/assets/environment-normals.webp'));assert.equal(image.toString('ascii',0,4),'RIFF');assert.equal(image.toString('ascii',8,16),'WEBPVP8L');const dim=image.readUInt32LE(21);assert.equal((dim&0x3fff)+1,1024);assert.equal(((dim>>>14)&0x3fff)+1,1024);
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{getElementById(){return {getContext(){return {}}}}}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks','foliage','litter','effects'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
const n=32,source=new Uint8Array(n*n*4);
for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4,v=x<n/2?x*12:225;source[k]=source[k+1]=source[k+2]=v;source[k+3]=255}
const map=buildMaterialNormalAtlas(source,n),offset=source.length;
assert.equal(map.length,source.length*2);assert(map.slice(0,offset).every((v,i)=>v===source[i]),'albedo is unchanged');
const sloped=offset+(5*n+7)*4,flat=offset+(5*n+22)*4,edge=offset+(5*n+16)*4;
assert(map[sloped]<120&&map[sloped+2]>=200,'height gradient tilted the normal');
assert.equal(map[flat],128);assert.equal(map[flat+1],128);assert.equal(map[flat+2],255);
assert.equal(map[edge],128,'no slope leakage from neighboring material quadrant');
assert.equal(materialFilterConfig(0,16).anisotropy,1);assert(materialFilterConfig(1,16).bilinear);assert(materialFilterConfig(2,16).nearest);
assert.equal(materialFilterConfig(6,8).anisotropy,8);assert.equal(materialFilterConfig(6,1).anisotropy,1);
assert.equal(profile.visualFilter,0);assert.equal(profile.textureFilter,0);assert.equal(profile.normalDetail,1);
console.log('PASS independent normal atlas, flat normals, tile edge isolation, albedo preserved, filter defaults and GPU caps');
layoutWorld();newEvent(0,1);opponents=[];
const point=mapRoadTarget({x:-845,z:-610});
assert(point&&nearest(point.p.x,point.p.z,-1,true).d<22);
const first=landmarks.find(l=>l.id==='view'),second=landmarks.find(l=>l.id==='meet');
assert(setNavigationTarget(first));assert(setNavigationTarget(second,true));assert.equal(waypoint,'view');assert.equal(navigationStops().length,2);
let nav=currentNavigation();assert(nav.reachable&&nav.legs.length===2&&nav.distance>nav.activeDistance);assert(nav.next&&Number.isFinite(nav.next.x+nav.next.z));
assert.equal(currentNavigation(),nav,'route is cached while stationary');
const oldDistance=nav.distance;player.x=nav.points[5].x;player.z=nav.points[5].z;wall+=.12;
nav=currentNavigation();assert(nav.distance<oldDistance,'progress reduces distance');
Object.assign(player,first.p);player.air=0;assert(navigationArrival());assert.equal(waypoint,'meet');assert.equal(navigationStops().length,1);
Object.assign(player,second.p);assert(navigationArrival());assert.equal(waypoint,null);assert.equal(currentNavigation(),null);
assert(setNavigationTarget(point));assert(currentNavigation().reachable);assert(setNavigationTarget(first,true));removeNavigationStop();assert.equal(navigationStops().length,1);clearNavigation();assert.equal(navigationStops().length,0);
for(const target of [pass.at(123),gravel.at(421),bayHighway.at(260),northRoad.at(380),roundPoint(roundabouts[0],.3)]){const q=mapRoadTarget(target);assert(setNavigationTarget(q));assert(currentNavigation().reachable,'route to road '+q.name);clearNavigation()}
newEvent(2);assert(!setNavigationTarget(first),'event navigation must not override its checkpoints');
console.log('PASS road snapping, multi-leg routing, live distance, arrival and queue advance, arbitrary roads, event protection');
`);
