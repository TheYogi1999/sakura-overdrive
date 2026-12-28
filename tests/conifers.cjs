const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();
gpu={upload(m){return m}};
const counts=Array(TREE_KINDS).fill(0);
for(const tile of worldTiles.values()){
 assert.equal(tile.trees.length,TREE_KINDS);
 tile.trees.forEach((t,i)=>{assert.equal(t.data.length%4,0);assert(t.data.every(Number.isFinite));counts[i]+=t.data.length/4});
}
assert(counts.every(n=>n>0));
const stats=[];
for(let kind=3;kind<TREE_KINDS;kind++){
 const levels=[0,1,2].map(lod=>{
  const mesh=pineMesh(kind,lod);
  assert(mesh.data.every(Number.isFinite));assert(mesh.indices.every(i=>i>=0&&i<mesh.data.length/12));
  const ys=[];for(let i=1;i<mesh.data.length;i+=12)ys.push(mesh.data[i]);
  return {triangles:mesh.indices.length/3,height:Math.max(...ys)-Math.min(...ys)};
 });
 assert(levels[0].triangles>levels[1].triangles&&levels[1].triangles>levels[2].triangles);
 assert(Math.max(...levels.map(l=>l.height))-Math.min(...levels.map(l=>l.height))<.5);
 stats.push(levels);
}
assert.equal(new Set(stats.map(s=>s[0].height.toFixed(2))).size,4);
console.log('PASS conifer placement, diverse forms, finite geometry, three LOD levels',counts,stats.map(s=>s.map(l=>l.triangles)));
`);
