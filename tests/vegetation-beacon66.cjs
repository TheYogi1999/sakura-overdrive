const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem:()=>null,setItem(){}}});
const run=s=>vm.runInContext(s,env);
for(const file of ['sim','race','graphics','landscape','vehicles'])run(fs.readFileSync(path.join(__dirname,'../dist',file+'.js'),'utf8'));
run(`
const hero=spawn(pass.at(12)),cam={eye:[hero.x,hero.y+3,hero.z+7],target:[hero.x,hero.y,hero.z]};
const mk=(dist,opts={})=>({...spawn(pass.at(12)),x:cam.eye[0]+dist,z:cam.eye[2]-5,y:hero.y,police:true,patrol:false,wreck:false,finished:false,body:{roof:1.45},...opts});
const close=mk(4),heavy=mk(8,{heavyPolice:true}),far=mk(60),patrol=mk(2,{patrol:true}),wreck=mk(1,{wreck:true}),civ=mk(3,{police:false});
opponents=[far,heavy,patrol,wreck,civ,close];
sightBlocked=()=>false;
const redTime=Math.PI/26,blueTime=3*Math.PI/26;
const r=policeBeaconSelection(hero,cam,0,1,redTime);
assert.equal(r.length,2);assert.equal(r[0].v,close);assert.equal(r[1].v,heavy);
for(const l of r){assert(l.red[3]>l.blue[3]*4);assert(l.red.slice(0,3).every(Number.isFinite));assert(hypot(...vsub(l.red.slice(0,3),l.blue.slice(0,3)))>.5)}
const b=policeBeaconSelection(hero,cam,2,1,blueTime);
assert.equal(b.length,1);assert(b[0].blue[3]>b[0].red[3]*4);
assert(policeBeaconSelection(hero,cam,0,0,redTime)[0].red[3]<r[0].red[3]);
assert.equal(policeBeaconSelection({...hero,showroom:true},cam,0,1).length,0);
const old=r[0].red;close.x+=2;const moved=policeBeaconSelection(hero,cam,0,1,redTime)[0].red;
assert(abs(moved[0]-old[0])>1);
assert(worldFragment.includes('groundPlantMat(mat)?1.:.88*(1.-reflectance)'));
assert(aaFragment.includes('if(contactMask(uv))continue;'));
assert(aaFragment.includes('source.a<.94)c=contactOcclusion'));
assert(worldFragment.includes('color+=policeBounce(p,lampN,V,base,shine)'));
console.log('PASS independent active police lightbars, roof positions, pursuit-only, wet lighting and adaptive source limits');
`);
