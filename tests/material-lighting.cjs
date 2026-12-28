const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const env=vm.createContext({console,assert,localStorage:{getItem(){return null},setItem(){}},releaseKeys(){},resetFx(){},showResults(){}});
const run=s=>vm.runInContext(s,env);
for(const f of ['sim','race','replay','graphics','landscape','vehicles','camera'])run(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'));
run(`
const map=buildSurfacePixels(),again=buildSurfacePixels();
assert.equal(map.length,256*256*4);assert(map.every((x,i)=>x===again[i]));
for(let c=0;c<4;c++){
 let lo=255,hi=0,sum=0;for(let i=c;i<map.length;i+=4){lo=min(lo,map[i]);hi=max(hi,map[i]);sum+=map[i]}
 assert(hi-lo>45,'meaningful variation in packed material channel '+c);
 if(c===1||c===2)assert(abs(sum/(map.length/4)-127.5)<1,'slope channel centred');
}
layoutWorld();newEvent(0,1);player.tune=profile.cars[player.id];
lampList.push({p:[player.x+5,player.y+4,player.z],r:1.6,c:'40cdff'},
 {p:[player.x+15,player.y+6,player.z],r:1.9,c:'ff5d92'},
 {p:[player.x+90,player.y+4,player.z],r:1.6,c:'ffa057'});
const gl={drawingBufferWidth:1280,drawingBufferHeight:720,viewport(){},clearColor(){},clear(){}};
let captured;
const renderer=Object.assign(Object.create(Graphics.prototype),{gl,canShadow:false,refreshReflection(){return false},refreshRoadMirror(){return false},skyPass(){},use(name,u){captured=u}});
const cam={eye:[player.x+3,player.y+3,player.z+6],target:[player.x,player.y,player.z-10],fov:1.05};
for(const hour of [6.5,12,17.8,22]){
 weatherState.hour=hour;renderer.drawScene(cam,player,()=>{});
 assert.equal(captured.uSurface,5);assert.deepEqual(captured.uSun,captured.uDisc);
 assert(abs(hypot(...captured.uSun)-1)<1e-6);
 assert(captured.uLampA.every(Number.isFinite));
 if(hour===12)assert.equal(captured.uLampA[3],0);
 if(hour===22){assert(captured.uLampA[3]>0);assert.equal(captured.uLampA[0],player.x+5);assert.equal(captured.uLampB[0],player.x+15);assert.equal(captured.uLampC[3],0)}
}
console.log('PASS deterministic packed material texture, sun direction, nearby coloured lamps, day/night uniforms');
`);
