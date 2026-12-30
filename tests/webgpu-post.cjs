const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
(async()=>{
 let copies=0,draws=0,destroyed=0,allocated=0,params=[];
 const target={width:0,height:0,hidden:true,getContext(){return ctx}},source={width:1280,height:720},profile={webgpu:true};
 let config=null,hdrSupported=true,shader='';const ctx={configure(v){config=v;},getConfiguration(){return hdrSupported?config:{...config,toneMapping:{mode:'standard'}}},unconfigure(){config=null},getCurrentTexture(){return {createView(){return {}}}}};
 const dev={
  createShaderModule(v){shader=v.code;return {async getCompilationInfo(){return {messages:[]}}}},createRenderPipelineAsync:async()=>({getBindGroupLayout(){return {}}}),createSampler(){return {}},
  createBuffer(){return {destroy(){}}},createTexture(){allocated++;return {createView(){return {}},destroy(){destroyed++}}},createBindGroup(){return {}},
  queue:{writeBuffer(b,o,values){params.push(Array.from(values))},copyExternalImageToTexture(){copies++},submit(){}},createCommandEncoder(){return {beginRenderPass(){return {setPipeline(){},setBindGroup(){},draw(){draws++},end(){}}},finish(){return {}}}},
  destroy(){},lost:new Promise(()=>{})
 };
 const navigator={gpu:{requestAdapter:async()=>({requestDevice:async()=>dev}),getPreferredCanvasFormat:()=> 'bgra8unorm'}};
 const env=vm.createContext({navigator,profile,$:id=>id==='world'?source:target,gpu:{fallback:false},tip(){},saveGame(){},GPUBufferUsage:{UNIFORM:1,COPY_DST:2},GPUTextureUsage:{TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4},console});
 vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../dist/webgpu.js'),'utf8'),env);
 const run=s=>vm.runInContext(s,env);
 assert(await run('setWebGPU(true)'));run('presentWebGPU();presentWebGPU()');assert.equal(copies,2);assert.equal(draws,2);assert.equal(allocated,1);assert.equal(target.hidden,false);assert(shader.includes('Contrast-adaptive sharpening'));assert(Math.abs(params.at(-1)[0]-.30)<.001);profile.postVignette=0;run('presentWebGPU()');assert.equal(params.at(-1)[0],0);profile.postVignette=2;run('presentWebGPU()');assert(Math.abs(params.at(-1)[0]-.55)<.001);
 source.width=900;source.height=506;run('presentWebGPU()');assert.equal(allocated,2);assert.equal(destroyed,1);
 await run('setWebGPU(false)');assert(target.hidden);assert.equal(destroyed,2);
 profile.webgpu=true;profile.hdr=true;assert(await run('setWebGPU(true)'));assert.equal(config.format,'rgba16float');assert.equal(config.toneMapping.mode,'extended');assert.equal(config.colorSpace,'srgb');assert.equal(run('gpuPostState.hdr'),true);assert(shader.includes('settings.lens.w'));assert(shader.includes('localContrast'));assert(!shader.includes('decoded('));run('presentWebGPU()');assert.equal(params.at(-1)[0],0);assert.equal(params.at(-1)[1],0);assert(Math.abs(params.at(-1)[3]-2.2)<.001);profile.hdrPeak=4;run('presentWebGPU()');assert.equal(params.at(-1)[3],4);profile.hdrPaperWhite=125;profile.hdrPeakScale=300;profile.hdrBlackPoint=2;run('presentWebGPU()');assert.equal(params.at(-1)[3],3);assert.equal(params.at(-1)[4],1.25);assert(Math.abs(params.at(-1)[5]-.02)<.0001);await run('setWebGPU(false)');
 hdrSupported=false;profile.hdr=true;assert(await run('setWebGPU(true)'));assert.equal(config.format,'bgra8unorm');assert.equal(profile.hdr,false);assert.equal(run('gpuPostState.hdr'),false);
 // Load never changes the output: the game skips pictures and waits. Only a
 // device that stops answering for five seconds hands over, once.
 let fences=[];dev.queue.onSubmittedWorkDone=()=>new Promise(resolve=>fences.push(resolve));
 const drain=async()=>{fences.splice(0).forEach(fn=>fn());await new Promise(resolve=>setImmediate(resolve))};
 run('for(let t=0;t<24;t+=8){prepareWebGPUFrame(t);presentWebGPU()}');assert.equal(run('gpuPostState.pending'),3);
 const copyBefore=copies;
 const frames=(from,to)=>run('for(let t='+from+';t<='+to+';t+=8){prepareWebGPUFrame(t);presentWebGPU()}');
 frames(24,3000);assert.equal(copies,copyBefore,'no more than three pictures on the way');assert(!target.hidden);assert.equal(run('webgpuFrameActive()'),true);assert.equal(run('webgpuMustWait()'),true);
 await drain();frames(3008,3008);assert.equal(run('webgpuMustWait()'),false);assert.equal(copies,copyBefore+1);
 // Slow for minutes, with every picture arriving late: still the same output.
 for(let t=3016;t<90000;t+=400){frames(t,t+392);await drain()}
 assert(!target.hidden);assert.equal(run('gpuPostState.suppressed'),false);assert.equal(run('gpuPostState.overloads'),0);
 frames(90000,96000);assert(target.hidden);assert.equal(run('webgpuFrameActive()'),false);assert.equal(run('webgpuMustWait()'),false);assert.equal(run('gpuPostState.overloads'),1);
 const held=copies;await drain();frames(96008,300000);assert.equal(copies,held,'never comes back by itself');assert(target.hidden);
 assert(await run('setWebGPU(true)'));run('prepareWebGPUFrame(300010);presentWebGPU()');assert.equal(copies,held+1);assert(!target.hidden);await drain();
 // The graphics test can compare without the pass; the setting stays on.
 env.graphicsTrial={noGpuPost:true};run('prepareWebGPUFrame(300020)');assert(target.hidden);assert.equal(run('gpuPostState.suppressed'),false);env.graphicsTrial=null;run('prepareWebGPUFrame(300030);presentWebGPU()');assert(!target.hidden);await drain();
 const display={matches:false};env.matchMedia=()=>display;hdrSupported=true;profile.hdr=true;
 assert(await run('setWebGPU(true)'));assert.equal(run('gpuPostState.hdr'),false);assert.equal(profile.hdr,false);
 display.matches=true;profile.hdr=true;assert(await run('setWebGPU(true)'));assert.equal(run('gpuPostState.hdr'),true);run('presentWebGPU()');display.matches=false;run('prepareWebGPUFrame(4000);presentWebGPU()');assert(target.hidden);assert.equal(run('gpuPostState.suppressed'),true);display.matches=true;await drain();run('for(let t=4008;t<6000;t+=8)prepareWebGPUFrame(t)');assert.equal(run('gpuPostState.suppressed'),false,'HDR returns with the display');
 navigator.gpu=null;assert.equal(await run('setWebGPU(true)'),false);assert.equal(profile.webgpu,false);
 console.log('PASS hybrid WebGPU finishing pass: toggle, rendering command, resize and resource release, unsupported-device fallback');
})().catch(e=>{console.error(e);process.exitCode=1});
