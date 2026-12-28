const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const env=vm.createContext({console,assert,performance});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','graphics','landscape'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
const report={x:-376.64955885776425,z:-94.91215539722468};
const reported=junctionPad(report.x,report.z);
assert(reported&&reported.allDirt&&reported.roads.size===2,'reported gravel T-junction');
assert(abs(reported.x+375)<.01&&abs(reported.z+96)<.01);
let clipped=0,seams=0,pads=0;
for(const j of junctionPads){
 const m=new Mesh();buildJunctionPad(m,j);assert(m.indices.length>1500);
 assert(m.data.every(Number.isFinite));
 for(let i=0;i<m.data.length;i+=12){
   const [x,y,z]=m.data.slice(i,i+3),mat=m.data[i+9],edge=m.data[i+10];
   assert.equal(mat,j.mixed?101:j.allDirt?99:98);
   assert(m.data[i+6]===1&&m.data[i+7]>=0&&m.data[i+7]<=1);
   assert(edge>=0&&edge<=1.041,'edge profile out of bounds');
   const seam=junctionSeamHeight(j,x,z);
   if(seam!=null&&y>visualGround(x,z)+.07)assert(abs(y-seam)<1e-6,'junction rim is not stitched');
 }
 assert(junctionAppearance(j.x,j.z,j).edge<.001);
 for(const s of j.segments){
   if(s.r.bridge&&s.p.s>=s.r.bridge.start&&s.q.s<=s.r.bridge.end)continue;
   const road=s.r,pts=[roadRibbonPoint(road,s.p,-1),roadRibbonPoint(road,s.p,1),roadRibbonPoint(road,s.q,1),roadRibbonPoint(road,s.q,-1)];
   const tris=[[0,1,2],[0,2,3]].map(ids=>ids.map(i=>[...pts[i],0,0]));
   for(const tri of tris)for(const poly of cutRoadJunction(tri,j)){
     const area=roadPolyArea(poly);assert(area>1e-8);
     for(let i=1;i+1<poly.length;i++){
       const t=[poly[0],poly[i],poly[i+1]],x=t.reduce((a,v)=>a+v[0],0)/3,z=t.reduce((a,v)=>a+v[2],0)/3;
       assert(junctionBoundary(j,x,z).distance<.025,'road triangle overlaps the junction');
       clipped++
     }
     for(const v of poly)if(junctionSeamHeight(j,v[0],v[2])!=null)seams++;
   }
 }
 pads++;
}
assert(pads===junctionPads.length&&pads>=60&&clipped>500&&seams>100);
console.log('PASS exact report coordinate, all',pads,'junctions,',clipped,'non-overlapping road facets,',seams,'stitched boundary samples');
// Snow on real alpine crossings must remain a compacted lane, even where
// the fillet widens beyond the nominal road ribbon.
let snowJ=0;
for(const j of junctionPads)if(biomeWeight(snowBasin,j.x,j.z)>.12){
 for(const p of j.outline){
   const x=mix(j.x,p.x,.68),z=mix(j.z,p.z,.68),depth=snowBaseDepthAt(x,z);
   assert(Number.isFinite(depth)&&depth<.85,'powder mound on junction');
 }
 snowJ++;
}
assert(snowJ>0);
console.log('PASS',snowJ,'snow-region junctions retain compacted snow and feathered borders');
`);
