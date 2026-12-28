const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,performance});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','graphics','landscape'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`{
layoutWorld();
const selected=new Set();
// Confirm problem areas formerly containing near-coplanar pavement, plus
// the gravel rally, normal asphalt, crossings, airport and circuit.
for(const [x,z] of [[-149,-855],[-113,-873],[-376,-96],[-707,-410],[753,-128],[-180,6],[154,327],[0,450],[-490,327],[664,242],[375,-503],[372,950],[-112,950]])selected.add(tileFor(x,z));
for(const r of roads)for(const f of [.17,.48,.79]){const q=r.at(r.length*f);selected.add(tileFor(q.x,q.z))}
let total=0,pairs=0,groundArea=0,gravel=0,asphalt=0,patch=0,maximumError=0;
function intersection(a,b){
 let p=a;const sec=surfaceSector(b);
 for(const [u,v] of sec.edges){if(p.length<3)return [];p=splitRoadPoly(p,u,v)[0]}
 return p
}
for(const tile of selected){
 const m=new Mesh();buildRoads(m,tile);
 const rect={x0:tile.i*TILE,x1:(tile.i+1)*TILE,z0:tile.j*TILE,z1:(tile.j+1)*TILE},bins=new Map();
 let area=0;
 for(let i=0;i<m.indices.length;i+=3){
   const t=m.indices.slice(i,i+3).map(j=>m.data.slice(j*12,j*12+12)),k=round(t[0][9]%128),a=roadPolyArea(t);
   if(!ROAD_SURFACE_MATS.has(k)||a<1e-7)continue;
   const delta=t.map(p=>p[1]-terrainMeshHeight(p[0],p[2]));
   // Remove the genuine elevated bridge/vertical structures from this
   // ground-surface audit; only the ground layer must form a partition.
   if(max(...delta)>.72001||min(...delta)<-.32001)continue;
   assert(t.every(p=>p[0]>=rect.x0-1e-6&&p[0]<=rect.x1+1e-6&&p[2]>=rect.z0-1e-6&&p[2]<=rect.z1+1e-6),'surface escaped tile ownership '+tile.key);
   total++;area+=a;
   if(k===3||k===99)gravel++;
   if(k===2||k===98||k===47||k===105)asphalt++;
   if(k===76||k===0)patch++;
   for(const old of surfaceCandidates(bins,t)){
     if(old.x0>=max(...t.map(v=>v[0]))-1e-6||old.x1<=min(...t.map(v=>v[0]))+1e-6||old.z0>=max(...t.map(v=>v[2]))-1e-6||old.z1<=min(...t.map(v=>v[2]))+1e-6)continue;
     pairs++;const overlap=roadPolyArea(intersection(t,old.poly));
     assert(overlap<.000015,'double ground layer '+tile.key+' material '+k+'/'+old.mat+' overlap '+overlap);
   }
   const b=surfaceBounds(t);surfaceBins(b,key=>{let list=bins.get(key);if(!list)bins.set(key,list=[]);list.push({...b,poly:t,mat:k})});
 }
 // Every cell is covered by exactly one terrain or road polygon. A mere
 // y-offset or hidden second mesh cannot pass this coverage requirement.
 const error=abs(area-TILE*TILE);maximumError=max(maximumError,error);groundArea+=area;
 assert(error<.12,'hole or overlap in ground coverage for tile '+tile.key+': '+area);
}
assert(total>40000&&gravel>1000&&asphalt>1000&&patch>100);
console.log('PASS',selected.size,'representative tiles,',total,'ground triangles,',pairs,'candidate pairs; disjoint coverage =',groundArea.toFixed(2),'m²; largest tile area error',maximumError.toFixed(6),'m²');
console.log('PASS gravel',gravel,'asphalt',asphalt,'marking/pothole triangles',patch,'no overlapping ground surfaces');
}`);
