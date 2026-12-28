const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const env=vm.createContext({console,performance,assert});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','graphics','landscape','tracks'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
assert(yukiRally.length>2000&&yukiRally.length<2200);
assert.equal(runs[6].route,yukiRally);assert.equal(runs[6].limit,165);
assert.equal(runs[6].id,'yuki-grand'); // different route must not reuse old PB
const grade=max(...yukiRally.points.slice(1).map((p,i)=>abs(height(p.x,p.z)-height(yukiRally.points[i].x,yukiRally.points[i].z))/dist2(p,yukiRally.points[i])));
assert(grade<.25);
let deepest=0;
for(let x=-560;x<10;x+=8)for(let z=-1020;z<-690;z+=8)deepest=max(deepest,snowBaseDepthAt(x,z));
assert(deepest>1.3&&deepest<=1.35);
const road=yukiRally.at(410),off=yukiRally.at(410,18);
assert(snowBaseDepthAt(off.x,off.z)>snowBaseDepthAt(road.x,road.z)+.3);
weatherState.season=0;let h=driveHeight(off.x,off.z);
weatherState.season=3;assert(driveHeight(off.x,off.z)>h+.2);
assert(snowTopAt(off.x,off.z,1)>driveHeight(off.x,off.z));
for(const g of [0,1,2]){
 assert(winterGripFactor(1,0,g)<winterGripFactor(1,3,g));
 assert(winterGripFactor(0,0,g)===1);
}
function brakeDistance(tyre,snow){
 weatherState.season=snow?3:0;
 const a=boulevard.at(75),v=spawn(a,0,{...standard(0),tyre});player=v;
 v.vx=sin(v.a)*20;v.vz=-cos(v.a)*20;v.speed=20;
 for(let i=0;i<1800&&v.speed>.4;i++)drive(v,{gas:0,brake:1,steer:0,hand:false,boost:false},1/120,snow);
 assert(v.speed<.4);return dist2(a,v)
}
const dry=brakeDistance(0,0),snow=brakeDistance(0,1),winter=brakeDistance(3,1);
assert(snow>dry*1.09);assert(winter<snow*.95);
console.log('PASS 2.06km rally; max grade',grade.toFixed(3),'snow depth',deepest.toFixed(2),'brake distances (dry / snow / winter tyre)',dry.toFixed(2),snow.toFixed(2),winter.toFixed(2));
// A road-tyred car can crawl out of deep powder, but snow tyres are much faster.
weatherState.season=3;
let spot=null;
for(let z=-980;z<-720&&!spot;z+=5)for(let x=-490;x<-90&&!spot;x+=5)
 if(snowBaseDepthAt(x,z)>1.12&&surface(x,z)===2&&openLand(x,z,4)&&abs(height(x+2,z)-height(x-2,z))<.3&&abs(height(x,z+2)-height(x,z-2))<.3)spot={x,z,a:0};
assert(spot);
const dig=tyre=>{let v=spawn(spot,0,{...standard(0),tyre});player=v;for(let i=0;i<720;i++)drive(v,{gas:1,brake:0,steer:0,hand:false,boost:false},1/120,1);return dist2(v,spot)};
const crawl=dig(0),snowTyres=dig(3);assert(crawl>2&&snowTyres>crawl*1.8);
console.log('PASS deep powder crawl',crawl.toFixed(1),'m; snow tyres',snowTyres.toFixed(1),'m');
// Every pothole triangle must be projected onto the identical road triangle
// with a constant 24mm offset, including at grade changes and band seams.
let facets=0,steep=0;
for(const o of potholes){
 const m=new Mesh();buildPotholes(m,{potholes:[o]});assert(m.indices.length>0);assert(m.data.every(Number.isFinite));
 const tris=potholeRibbonTriangles(o);
 for(let j=0;j<m.data.length;j+=12){
   const [x,y,z,nx,ny,nz]=m.data.slice(j,j+6);assert(ny>0);
   let inside=false;
   for(const [A,B,C] of tris){
     const side=(a,b,p)=>(b[0]-a[0])*(p[1]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
     const area=side(A,B,[C[0],C[2]]);if(abs(area)<1e-7)continue;
     const v=side(A,B,[x,z])/area,u=side(C,A,[x,z])/area,w=1-u-v;
     if(min(u,v,w)<-1e-6)continue;
     const expected=A[1]*w+B[1]*u+C[1]*v+.024;
     if(abs(y-expected)<1e-6){inside=true;break}
   }
   assert(inside,'pothole vertex detached from rendered ribbon');
   if(ny<.98)steep++;
 }
 facets+=m.indices.length/3
}
assert(facets>180*24);assert(steep>30);
console.log('PASS',potholes.length,'potholes;',facets,'clipped facets;',steep,'vertices on slopes');

`);
