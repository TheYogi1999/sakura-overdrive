// Tyre stripes and lettering: palette, own text, geometry on the outer side wall.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return JSON.stringify({credits:1,active:0,owned:[true,false,false],cars:[{tyreWall:5,tyreText:9,tyreCustom:'mein <b>auto</b> ist schnell'},{tyreWall:77,tyreText:77,tyreWallColor:-3,tyreTextColor:99},{}]})},setItem(){}},releaseKeys(){},resetFx(){},showResults(){},document:{}});
const read=f=>fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8');
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])vm.runInContext(read(f),env);
const menu=read('menus')+read('garage-menu');assert.equal(eval(menu.match(/ tyreWall:\{name:'Reifenstreifen',labels:(\[[^\]]+\])/)[1]).length,10);
assert(menu.includes('data-tyre-custom')&&read('game').includes('input[data-tyre-custom]'));
vm.runInContext(`{
gpu={upload(m){return m},remove(){}};
const c=profile.cars;assert.equal(tyreLabel(c[0]),'MEIN BAUTOB');assert(!/[<>]/.test(c[0].tyreCustom)&&c[0].tyreCustom.length<=12);
assert.deepEqual([c[1].tyreWall,c[1].tyreText,c[1].tyreWallColor,c[1].tyreTextColor],[9,9,0,11]);assert.equal(tyreLabel(c[2]),'');
for(const s of tyreTexts)for(const ch of s)assert(ch===' '||plateFont[ch],'glyph '+ch);
const print=(side,r,d)=>{const m=new Mesh();printTyre(m,side,r,d);return m},deco=t=>tyreDecor({...standard(0),...t});
assert.equal(print(1,.254,deco({})).data.length,0,'plain tyre unchanged');
for(let rim=0;rim<rimStyles.length;rim++)for(const side of [-1,1])for(let wall=0;wall<10;wall++)for(const tyreText of [0,2,9])for(const width of [50,160]){
 const r=rimStyles[rim].r,m=print(side,r,deco({tyreWall:wall,tyreText,tyreCustom:'MMMMMMMMMMMM',tyreStripeWidth:width,tyreTextSize:110})),name=[rim,side,wall,tyreText,width].join('/');
 assert(!!m.data.length===!!(wall||tyreText),name);assert(m.data.length/12<9000,name+' '+m.data.length/12);
 for(let i=0;i<m.data.length;i+=12){const [x,y,z,a,b,c]=m.data.slice(i,i+6),q=hypot(y,z);assert(q>r&&q<.346&&x*side>.11&&x*side<.160,name+' off the wall '+[x,q]);assert(a*side>0&&abs(hypot(a,b,c)-1)<.01,name)}
}
// Text reads left to right from outside: a leading I sits left of a trailing M at the top.
for(const side of [-1,1]){const m=print(side,.254,deco({tyreText:9,tyreCustom:'I    M'})),left=[],right=[];for(let i=0;i<m.data.length;i+=12){const [x,y,z]=m.data.slice(i,i+3);if(y>.15)(-side*z<0?left:right).push(1)}assert(left.length&&right.length>left.length*.9,'reading direction '+side+' '+left.length+' '+right.length)}
// Different print gives a different cached car, ranges stay limited.
const base={id:0,tune:standard(0)},one=carAssets(base),two=carAssets({id:0,tune:{...standard(0),tyreText:1}});assert.notEqual(one,two);assert(two.wheels[0].data.length>one.wheels[0].data.length);
assert.equal(tuneValue({tyreStripeWidth:999},'tyreStripeWidth'),160);
for(const id of garageCars){const a=buildCar(id,{...standard(id),tyreWall:4,tyreText:3});for(const w of [...a.wheels,...a.rearWheels])for(let i=0;i<w.data.length;i++)assert(Number.isFinite(w.data[i]),models[id].name)}
console.log('PASS tyre stripes, templates and own text on every rim');
}`,env);
