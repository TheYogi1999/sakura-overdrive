// Infinity mirror lamps front and rear, block tail lamps, pop-ups unchanged.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return JSON.stringify({credits:1,active:0,owned:[true,false,false],cars:[{headlight:16,taillight:17},{headlight:99,taillight:99},{}]})},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8');
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(read(f),env);
const menu=read('menus'),count=k=>eval(menu.match(new RegExp(' '+k+":\\{name:'[^']+',labels:(\\[[^\\]]+\\])"))[1]).length;
assert.equal(count('headlight'),17);assert.equal(count('taillight'),19);
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
assert.equal(profile.cars[0].headlight,16);assert.equal(profile.cars[0].taillight,17);assert.equal(profile.cars[1].headlight,16);assert.equal(profile.cars[1].taillight,18);
assert(isPopupLamp({headlight:14})&&isPopupLamp({headlight:15})&&!isPopupLamp({headlight:16})&&!isPopupLamp({}));
for(const id of garageCars)for(const more of [{},{lampSize:tuneRanges.lampSize.max},{lampSize:tuneRanges.lampSize.min,bodyWidth:tuneRanges.bodyWidth.max}])for(const taillight of [16,17,18]){
 const a=buildCar(id,{...standard(id),headlight:16,taillight,...more}),D=a.body.data,name=models[id].name+' '+taillight;let front=0,rear=0;
 for(let i=0;i<D.length;i+=12){for(let k=0;k<12;k++)assert(Number.isFinite(D[i+k]),name);if(D[i+9]!==123)continue;
  // Corner data stay inside the half sizes that the shader receives.
  assert(D[i+6]>.02&&D[i+7]>.012&&abs(D[i+10])<=D[i+6]+.003&&abs(D[i+11])<=D[i+7]+.003,name+' mirror size '+[...D.slice(i+6,i+12)]);
  if(D[i+8]>.5){rear++;assert(D[i+5]>.9&&D[i+2]>0)}else{front++;assert(D[i+5]<-.9&&D[i+2]<0)}}
 assert(front>30,name+' front '+front);assert(taillight===17?rear===64:rear===0,name+' rear '+rear);
 for(const list of [a.frontEmitters,a.rearEmitters])for(const s of [-1,1]){const n=list.filter(e=>e.side===s).length;assert(n>=3&&n<=10,name+' emitters '+n)}
 assert(a.lampAnchors.length===2&&a.tailAnchors.length===2)
}
console.log('PASS infinity mirror front and rear and block and slanted tail lamps on '+garageCars.length+' cars, saved options valid');
}`,env);
