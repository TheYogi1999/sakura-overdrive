// Rim surfaces, colours and sizes; plain new cars; hoop spoiler option.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8');
const load=save=>{const env=vm.createContext({console,assert,localStorage:{getItem(){return save?JSON.stringify(save):null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(read(f),env);return env};
const env=load(),menu=read('menus')+read('garage-menu');
assert.equal(eval(menu.match(/ wing:\{name:'Heckflügel',labels:(\[[^\]]+\])/)[1]).length,18);assert(menu.includes("rimColor:'customRimColor'"));
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
assert.equal(rimFinishes.length,19);assert.equal(rimColors.length,17);
// Shader materials below the packing limit and present in the shader source.
for(const f of rimFinishes)if(f.mat!=null)assert(f.mat<128);
const mats=m=>{const s=new Set;for(let i=9;i<m.data.length;i+=12)s.add(m.data[i]);return s};
for(let rim=0;rim<rimStyles.length;rim++)for(const k of [.84,1,1.12])for(let finish=0;finish<rimFinishes.length;finish+=k===1?1:6){
 const m=wheelGeometry(rim,1,{tyreScale:1,wheelScale:1,rim:k,look:{color:'#39ff14',lip:'c8242d'},tyre:tyreDecor({...standard(0),tyreWall:4,tyreText:2})},finish),name=[rim,k,finish].join('/');let outer=0;
 for(let i=0;i<m.data.length;i+=12){for(let j=0;j<12;j++)assert(Number.isFinite(m.data[i+j]),name);outer=max(outer,hypot(m.data[i+1],m.data[i+2]))}
 assert(abs(outer-.362)<.004,name+' tyre diameter must not change '+outer);assert(mats(m).has(124),name+' lip');if(rimFinishes[finish].mat)assert(mats(m).has(rimFinishes[finish].mat),name)}
const t=standard(14),id=a=>a.wheels[0].data.length+'/'+a.wheels[0].data.reduce((x,y)=>x+y,0).toFixed(4);
const a=buildCar(14,t),b=buildCar(14,{...t,frontRimSize:112}),c=buildCar(14,{...t,rearRimSize:84});
assert.notEqual(id(a),id(b));assert.equal(a.wheels,a.rearWheels);assert.notEqual(b.wheels,b.rearWheels);assert.equal(id(a),id(c));
assert.notEqual(carAssets({id:14,tune:t}),carAssets({id:14,tune:{...t,rimColor:3}}));assert.equal(rimColorHex({...t,rimColor:17,customRimColor:'#123456'}),'#123456');assert.equal(rimColorHex({...t,rimColor:0,customRimColor:'x'}),null);
// Factory cars in one colour: no second body colour, no wrap, no printed stripes.
for(const i of [14,15,16,17,18]){const s=standard(i);assert.equal(s.livery,0);assert.equal(paintHex(s,1),paintHex(s,0),models[i].name);assert(!newCars[i].two);const D=buildCar(i,s).body.data;for(let k=0;k<D.length;k+=12)assert(!(D[k+9]===0&&D[k+6]>.9&&D[k+7]>.9&&abs(D[k])>.7),models[i].name+' white print')}
console.log('PASS rim surfaces, colours and sizes on 20 rims; new cars plain');
}`,env);
// Untouched factory colours of v116 saves follow, own colours stay.
const cars=vm.runInContext('models.map((_,i)=>standard(i))',env);cars[15]={...cars[15],customPaint2:'#22242a',finish2:1};cars[16]={...cars[16],customPaint3:'#efe6cf',customPaint2:'#ff0000'};
const base={credits:5,active:0,owned:cars.map((_,i)=>i===0),cars,roster:2};
vm.runInContext("assert.equal(profile.cars[15].customPaint2,standard(15).customPaint2);assert.equal(profile.cars[16].customPaint3,'#2d7f7c');assert.equal(profile.cars[16].customPaint2,'#ff0000');assert.equal(profile.plainCars,true)",load(base));
vm.runInContext("assert.equal(profile.cars[15].customPaint2,'#22242a','later own choice stays')",load({...base,plainCars:true}));
console.log('PASS saves: factory two-tone replaced once, own colours kept');
