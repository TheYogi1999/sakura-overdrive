const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},showResults(){},resetFx(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
const atlas=buildPlantAtlas(),base=buildSurfacePixels(),n=PLANT_ATLAS_SIZE;
assert.equal(atlas.length,n*n*4);
for(let y=0;y<512;y+=17)for(let x=0;x<512;x+=13)for(let c=0;c<4;c++)assert.equal(atlas[(y*n+x)*4+c],base[((y%256)*256+x%256)*4+c]);
const coverage=[];
for(const slot of [2,3,6,7,8,9,10,11,12]){
  const x=(slot%4)*256,y=floor(slot/4)*256;
  let opaque=0,transparent=0,values=new Set();
  for(let j=0;j<256;j++)for(let i=0;i<256;i++){
    const k=((y+j)*n+x+i)*4,a=atlas[k+3];
    if(i<5||j<5||i>=251||j>=251)assert.equal(a,0);
    if(a>90){opaque++;values.add(atlas[k])}else transparent++;
  }
  const ratio=opaque/65536;coverage.push(ratio.toFixed(2));
  assert(ratio>.09&&ratio<.82,'visible cutout with substantial open space '+slot+' '+ratio);
  assert(values.size>25,'shaded leaf details');
}
console.log('PASS nine botanical cutouts, mipmap-safe borders, preserved surface channels, coverage',coverage);
layoutWorld();gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};
const tris=m=>m.indices.length/3;
for(let k=0;k<TREE_KINDS;k++){
 const a=treeMesh(k),b=treeMesh(k,1),c=treeMesh(k,true);
 assert(tris(a)>tris(b)&&tris(b)>tris(c));
 const material=k<3?18:68;
 assert(c.data.some((v,i)=>i%12===9&&v===material),'far crown uses cutouts');
 assert(!c.data.some((v,i)=>i%12===9&&(v===4||v===36)),'no solid foliage hulls');
}
let total=0,maxTile=0,types=new Set();
for(const tile of worldTiles.values()){
 const m=new Mesh();plantBeds(m,tile);maxTile=max(maxTile,tris(m));total+=tris(m);
 for(let i=0;i<m.data.length;i+=12){
   const [x,y,z]=m.data.slice(i,i+3),mat=m.data[i+9];types.add(mat);
   assert(y>=terrainMeshHeight(x,z)-.04&&y<=terrainMeshHeight(x,z)+1.7,'terrain-aligned cards');
   assert(!reservedLand(x,z,0),'no plants in marked restricted areas');
   assert(surface(x,z)===2,'plants stay off roads');
 }
}
assert(total>100000&&maxTile<1500&&types.size===7);
console.log('PASS three foliage LODs, seven ground species, dense yet bounded persistent plants',total,maxTile);
assert(worldFragment.includes('samplePlant(mat,uv)')&&depthFragment.includes('samplePlant(k,vMaterial.yz)'));
console.log('PASS common shadow/colour cutout atlas and seasonal visibility');
`);
