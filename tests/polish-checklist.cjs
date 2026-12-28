const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera','tracks'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
layoutWorld();newEvent(0,1);
const stroke={zone:0,layer:0,color:'#ff0000',size:19,points:[[512,512]]};
const second={...stroke,layer:1,color:'#00ff00'},third={...stroke,layer:2,color:'#0000ff'};
const sample=strokes=>samplePaintAtlas(paintAtlasPixels(normalizeFreePaint(strokes)),{zone:0,u:.5,v:.5});
assert(sample([stroke,second,third])[2]>.9);
assert(sample([stroke,second,third,{...third,erase:true}])[1]>.9);
assert(sample([stroke,second,{...second,erase:true}])[0]>.9);
const stamped=new Set();for(let stamp=1;stamp<=4;stamp++){const p=paintAtlasPixels([{...stroke,stamp,rotation:35}]);const filled=p.reduce((n,a,i)=>n+(i%4===3&&a>128),0);assert(filled>40);stamped.add(filled)}assert(stamped.size===4);
const dims=[1,-2,2,1.4];
assert.equal(paintPanelUV([-1,.6,-1],[-1,0,0],dims).u,.25);
assert.equal(paintPanelUV([1,.6,-1],[1,0,0],dims).u,.75);
assert.equal(paintPanelUV([0,.6,-2],[0,0,-1],dims).u,.5);
assert.equal(migratePaintUV([{...stroke,zone:1,points:[[256,512]]}])[0].points[0][0],767);
console.log('PASS three independently erasable layers, distinct sticker stamps, corrected UV, migration');
gpu={upload(m){assert(m.data.every(Number.isFinite));assert(m.indices.every(i=>i>=0&&i<m.data.length/12));return m},remove(){}};
for(let id=0;id<models.length;id++){
 const t={...standard(id),kit:14,neon:0,windowColor:'#6633cc',windowTint:80};
 const a=buildCar(id,t),b=buildCar(id,{...t,kitWidth:140,kitHeight:6,kitLength:80,kitOffset:10});
 assert(b.w>a.w);assert(a.body.data.some((x,i)=>i%12===9&&x===10));
 assert(b.body.data.some((x,i)=>i%12===9&&x===13));
 assert(a.body.data.some((x,i)=>x!==b.body.data[i]));
}
const mirror=new Mesh();sculptMirror(mirror,1,1,1,0);
const glass=[];for(let i=0;i<mirror.data.length;i+=12)if(mirror.data[i+9]===10)glass.push(mirror.data[i+2]);
assert(glass.length>0&&max(...glass)-min(...glass)<.00001);
assert.equal(kitExtra.length,15);
console.log('PASS 9 car models, 15 kits, geometry sliders, flat reflective mirror faces, neon geometry');
for(let tone=0;tone<2;tone++){let m=new Mesh();buildAirportProp(m,{t:'airportPlane',info:{tone}},[]);assert(m.data.every(Number.isFinite));assert(m.indices.length>3000);}
console.log('PASS both aircraft models, dense finite fuselage and wing geometry');
opponents=[];const a=spawn({x:0,z:0,a:PI/2},0,standard(0)),b=spawn({x:3.4,z:0,a:PI/2},0,standard(0));
a.y=b.y=0;a.vx=24;a.vz=b.vx=b.vz=0;
const momentum=a.vx*a.spec.mass+b.vx*b.spec.mass;
const hit=vehicleContact(a,b);assert(hit&&hit.impact>10);assert(b.vx>0&&a.vx<24);assert(abs(a.vx*a.spec.mass+b.vx*b.spec.mass-momentum)<.00001);
b.y=5;assert.equal(vehicleContact(a,b),null);
const p=spawn({x:0,z:960,a:PI/2});p.y=height(p.x,p.z);
const cam={eye:[p.x-5,p.y+4,p.z],target:[p.x+20,p.y+2,p.z],fov:.95};gpu.cam=cam;
assert(!policeSpawnHidden({x:100,z:960},p,cam));assert(policeSpawnHidden({x:-100,z:960},p,cam));
console.log('PASS two-body collision momentum, vertical collision exclusion, spawn visibility rejection');
assert(worldFragment.includes('uStudio>.5?.85'));
assert(worldFragment.includes('uVehicle>.5&&uStudio<.5&&dark'));
assert(worldFragment.includes('uBrushPreview.w>0.'));
assert(worldFragment.includes('uWindowColor.a'));
console.log('PASS garage glow, NPC headlight, 3D brush and independent window shader pathways');
`);
