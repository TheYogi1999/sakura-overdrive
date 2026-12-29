'use strict';
// Optional WebGPU finishing pass. The existing WebGL 3D geometry renderer
// remains authoritative; this hybrid path applies GPU bloom/contrast to it.
let gpuPostState=null,gpuPostTicket=0,hdrMediaQuery=null;
const postWGSL=`
@group(0) @binding(0) var scene: texture_2d<f32>;
@group(0) @binding(1) var linearSampler: sampler;
struct Settings { lens:vec4f, calibration:vec4f };
@group(0) @binding(2) var<uniform> settings:Settings;
struct Vary {@builtin(position) pos: vec4f,@location(0) uv: vec2f};
@vertex fn vs(@builtin(vertex_index) i:u32)->Vary{
 var positions=array<vec2f,3>(vec2f(-1.,-1.),vec2f(3.,-1.),vec2f(-1.,3.));
 var o:Vary;o.pos=vec4f(positions[i],0.,1.);o.uv=vec2f((positions[i].x+1.)*.5,(1.-positions[i].y)*.5);return o;
}
fn sampleScene(uv:vec2f)->vec3f{return textureSampleLevel(scene,linearSampler,uv,0.).rgb;}
fn luma(c:vec3f)->f32{return dot(c,vec3f(.2126,.7152,.0722));}
fn peakChannel(c:vec3f)->f32{return max(c.r,max(c.g,c.b));}
@fragment fn fs(i:Vary)->@location(0) vec4f{
 let uv=i.uv;let px=vec2f(1.)/vec2f(textureDimensions(scene,0));
 let c=sampleScene(uv);var result=c;
 // Contrast-adaptive sharpening. Reject high-contrast silhouettes and
 // avoid new extrema, so road markings/foliage do not develop halos.
 if(settings.lens.y>.001){
   let a=sampleScene(uv+vec2f(px.x,0.));let b=sampleScene(uv-vec2f(px.x,0.));
   let e=sampleScene(uv+vec2f(0.,px.y));let f=sampleScene(uv-vec2f(0.,px.y));
   let mean=(a+b+e+f)*.25;let lo=min(c,min(min(a,b),min(e,f)));let hi=max(c,max(max(a,b),max(e,f)));
   let edge=length(hi-lo);
   result=clamp(c+(c-mean)*settings.lens.y*(1.-smoothstep(.25,.78,edge)),lo-vec3f(.009),hi+vec3f(.009));
 }
 let edge=1.-settings.lens.x*smoothstep(.48,1.34,length((uv-vec2f(.5))*2.));
 // HDR_FINISH
 return vec4f(clamp(result*edge,vec3f(0.),vec3f(1.)),1.);
}`;
const sdrWGSL=postWGSL;
// Stable display-referred HDR. Preserve all SDR midtones and only
// extend local bright highlights; broad white areas receive little boost.
const hdrWGSL=postWGSL.replace('// HDR_FINISH',`
 let black=clamp(settings.calibration.y,0.,.08);
 let base=clamp((result-vec3f(black))/max(.01,1.-black),vec3f(0.),vec3f(1.));
 let paper=clamp(settings.calibration.x,.60,1.60);
 let peak=max(paper,settings.lens.w);
 let high=peakChannel(base);
 var extra=0.;
 if(high>.83&&peak>paper){
   let d=px*4.;
   let surround=(peakChannel(sampleScene(uv+vec2f(d.x,0.)))+peakChannel(sampleScene(uv-vec2f(d.x,0.)))+
                 peakChannel(sampleScene(uv+vec2f(0.,d.y)))+peakChannel(sampleScene(uv-vec2f(0.,d.y))))*.25;
   let localContrast=smoothstep(.025,.30,max(0.,high-surround));
   let onset=smoothstep(.83,.999,high);
   extra=(peak-paper)*onset*onset*(.07+localContrast*(.67+.26*settings.lens.z));
 }
 result=base*(paper+extra/max(.001,high));
 `).replace('clamp(result*edge,vec3f(0.),vec3f(1.))','clamp(result*edge,vec3f(0.),vec3f(peak))');
function hdrShader(){return hdrWGSL}
function gpuPostSettings(hdr){
 const budget=typeof effectiveBudget==='function'?effectiveBudget():0,scale=typeof renderScale==='number'?renderScale:1;
 const sharp=([0,.16,.31][profile.sharpen??1]||0)*Math.min(1,Math.max(.18,(1-scale)*2.9));
 const cv=(key,fallback)=>typeof calibrationValue==='function'?calibrationValue(key):Math.max(0,Number(profile[key]??fallback)||0);
 const peak=cv('hdrPeakScale',[145,220,300,400][(profile.hdrPeak||2)-1]||220)/100;
 return [hdr?0:([0,.30,.55][profile.postVignette??1]||0),!hdr&&budget<2?sharp:0,hdr?([0,.5,1][profile.postBloom??1]||0):0,hdr?peak:0,
   hdr?cv('hdrPaperWhite',100)/100:1,hdr?cv('hdrBlackPoint',0)/100:0,0,0]
}
function hdrDisplay(){return typeof matchMedia==='function'&&(hdrMediaQuery??=matchMedia('(dynamic-range: high)')).matches}
function hdrOutputAllowed(){return typeof matchMedia!=='function'||hdrDisplay()}
function hdrStatus(){return profile.hdr?(gpuPostState?.hdr?(gpuPostState.frameActive===false?(gpuPostState.suppressReason==='display'?'SDR · HDR-Display fehlt':'HDR · Lastpause'):hdrDisplay()?'Aktiv':'Canvas aktiv · Display prüfen'):'Startet …'):'Aus'}
async function configureHDR(context,device){
 let configured=null,error=null,scoped=false;
 try{
   if(device.pushErrorScope&&device.popErrorScope){device.pushErrorScope('validation');scoped=true}
   context.configure({device,format:'rgba16float',alphaMode:'opaque',colorSpace:'srgb',toneMapping:{mode:'extended'}});
   configured=context.getConfiguration?.();
 }catch(e){error=e}
 finally{if(scoped)try{error=(await device.popErrorScope())||error}catch(e){error=e}}
 return !error&&configured?.format==='rgba16float'&&configured?.toneMapping?.mode==='extended'
}
function stopWebGPU(){
 const s=gpuPostState;gpuPostState=null;
 const canvas=$('gpuPost');if(canvas)canvas.hidden=true;
 if(s){s.texture?.destroy();s.params?.destroy?.();s.context.unconfigure?.();s.device.destroy?.()}
}
async function setWebGPU(on){
 const ticket=++gpuPostTicket;stopWebGPU();if(!on)return false;
 if(typeof graphicsSafety!=='undefined'&&graphicsSafety){tip('WebGPU pausiert im Grafik-Schutzmodus.');return false}
 if(!navigator.gpu){profile.webgpu=false;profile.hdr=false;saveGame();tip('WebGPU ist in diesem Browser nicht verfügbar. WebGL bleibt aktiv.');return false}
 let device=null;
 try{
   const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});if(ticket!==gpuPostTicket)return false;if(!adapter)throw Error('Adapter fehlt');
   device=await adapter.requestDevice();if(ticket!==gpuPostTicket){device.destroy();return false}
   const canvas=$('gpuPost'),context=canvas.getContext('webgpu');if(!context)throw Error('Kontext fehlt');
   const wantHDR=!!profile.hdr;let hdr=wantHDR&&hdrOutputAllowed()?await configureHDR(context,device):false;
   if(ticket!==gpuPostTicket){device.destroy();return false}
   async function createPipeline(extended){
     const format=extended?'rgba16float':navigator.gpu.getPreferredCanvasFormat(),module=device.createShaderModule({code:extended?hdrShader():sdrWGSL});
     if(module.getCompilationInfo){const info=await module.getCompilationInfo();if(info.messages.some(m=>m.type==='error'))throw Error('Shader konnte nicht kompiliert werden')}
     const desc={layout:'auto',vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint:'fs',targets:[{format}]},primitive:{topology:'triangle-list'}};
     const pipeline=device.createRenderPipelineAsync?await device.createRenderPipelineAsync(desc):device.createRenderPipeline(desc);
     return {format,pipeline}
   }
   let result;
   try{result=await createPipeline(hdr)}catch(e){if(!hdr)throw e;hdr=false;result=await createPipeline(false)}
   if(ticket!==gpuPostTicket){device.destroy();return false}
   if(!hdr)context.configure({device,format:result.format,alphaMode:'opaque',colorSpace:'srgb'});
   if(wantHDR&&!hdr){profile.hdr=false;saveGame()}
   gpuPostState={device,context,canvas,hdr,pipeline:result.pipeline,sampler:device.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'clamp-to-edge',addressModeV:'clamp-to-edge'}),texture:null,params:device.createBuffer({size:32,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),values:new Float32Array(8),paramsReady:false,pending:0,frameActive:true,suppressed:false,overloads:0,skipFrame:false,stallMs:0,skipShare:0,restMs:0,lastAt:null};
   device.lost?.then(()=>{if(ticket===gpuPostTicket){stopWebGPU();profile.webgpu=false;profile.hdr=false;saveGame();gpuPostNote('Gerät verloren, WebGPU und HDR abgeschaltet');tip('WebGPU-Gerät verloren. WebGL bleibt aktiv.')}});
   device.addEventListener?.('uncapturederror',()=>{if(ticket===gpuPostTicket){++gpuPostTicket;stopWebGPU();profile.webgpu=false;profile.hdr=false;saveGame();gpuPostNote('Validierungsfehler, WebGPU und HDR abgeschaltet');tip('WebGPU-Validierungsfehler. WebGL bleibt aktiv.')}});
   gpuPostNote(hdr?'gestartet · HDR an':wantHDR?'gestartet · HDR nicht verfügbar':'gestartet · SDR');
   tip(hdr?'HDR-Ausgabe aktiv · stabile Grundhelligkeit.':(wantHDR?'HDR-Ausgabe oder Display nicht verfügbar. WebGPU läuft in SDR.':'WebGPU-Effektpass aktiv (WebGL-3D-Geometrie).'));return true
 }catch(e){if(device)device.destroy?.();if(ticket===gpuPostTicket){stopWebGPU();profile.webgpu=false;profile.hdr=false;saveGame();gpuPostNote('Start fehlgeschlagen, WebGPU und HDR abgeschaltet');tip('WebGPU konnte nicht gestartet werden. WebGL bleibt aktiv.')}return false}
 finally{if(ticket===gpuPostTicket&&typeof dialogs!=='undefined'&&dialogs.at(-1)==='settings')settingsPanel()}
}
// The hybrid path has a cross-API image copy and can be slower than native
// WebGL. Bound outstanding work; overload falls back to WebGL with at most
// two automatic returns instead of cycling visibly between the two renderers every 750 ms.
const gpuPostNote=text=>{if(typeof gfxNote==='function')gfxNote('WebGPU',text,true)};
function webgpuFrameActive(){const s=gpuPostState;return !!(s&&profile.webgpu&&s.frameActive!==false&&!gpu?.fallback)}
function prepareWebGPUFrame(time){
 const s=gpuPostState;if(!s)return;
 const step=Math.min(100,Math.max(0,time-(s.lastAt??time)));s.lastAt=time;
 if(!s.suppressed&&s.hdr&&!hdrOutputAllowed()){
   s.suppressed=true;s.suppressReason='display';s.restMs=0;gpuPostNote('HDR-Display meldet sich ab');tip('HDR-Display nicht mehr aktiv · Stabiles SDR.')
 }
 // A single hitch holds the presented image for a moment. The output changes
 // only after .45 s without progress or when most frames of about 2 s wait.
 s.skipFrame=s.pending>=2;
 s.stallMs=s.skipFrame?s.stallMs+step:0;
 s.skipShare+=((s.skipFrame?1:0)-s.skipShare)*(1-Math.exp(-step/2000));
 if(!s.suppressed&&(s.stallMs>=450||s.skipShare>.6)){
   s.overloads++;s.suppressed=true;s.suppressReason='load';s.restMs=0;
   gpuPostNote('Lastpause '+s.overloads+(s.hdr?' · HDR aus':'')+' · '+(s.stallMs>=450?'Stillstand '+Math.round(s.stallMs)+' ms':'zu viele wartende Bilder'));
   tip(s.overloads>2?'WebGPU-Lastpause · WebGL bis zum erneuten Aktivieren.':'WebGPU-Lastpause · kommt von selbst zurück.')
 }
 // Bounded return: twice after overload, and whenever the HDR display is back.
 if(s.suppressed){
   const ready=!s.skipFrame&&(s.suppressReason==='display'?hdrOutputAllowed():s.overloads<=2);
   s.restMs=ready?s.restMs+step:0;
   if(ready&&s.restMs>=(s.suppressReason==='display'?1500:s.overloads===1?15000:60000)){s.suppressed=false;s.suppressReason='';s.stallMs=s.skipShare=0;gpuPostNote('wieder aktiv'+(s.hdr?' · HDR an':''))}
 }
 s.frameActive=!s.suppressed;
 if(!s.frameActive)s.canvas.hidden=true
}
function presentWebGPU(){
 const s=gpuPostState;
 if(!s||!webgpuFrameActive()||s.skipFrame||s.pending>=2)return;
 const source=$('world'),w=source.width,h=source.height;if(!w||!h)return;
 try{
   if(!s.texture||s.w!==w||s.h!==h){
     s.texture?.destroy();s.w=w;s.h=h;s.canvas.width=w;s.canvas.height=h;
     s.texture=s.device.createTexture({size:[w,h,1],format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
     s.group=s.device.createBindGroup({layout:s.pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:s.texture.createView()},{binding:1,resource:s.sampler},{binding:2,resource:{buffer:s.params}}]});
   }
   const values=gpuPostSettings(s.hdr);
   if(!s.paramsReady||values.some((v,i)=>Math.abs(v-s.values[i])>.00001)){
     s.values.set(values);s.device.queue.writeBuffer(s.params,0,s.values);s.paramsReady=true
   }
   s.device.queue.copyExternalImageToTexture({source},{texture:s.texture,colorSpace:'srgb'},[w,h]);
   const encoder=s.device.createCommandEncoder(),pass=encoder.beginRenderPass({colorAttachments:[{view:s.context.getCurrentTexture().createView(),loadOp:'clear',clearValue:{r:0,g:0,b:0,a:1},storeOp:'store'}]});
   pass.setPipeline(s.pipeline);pass.setBindGroup(0,s.group);pass.draw(3);pass.end();s.device.queue.submit([encoder.finish()]);s.canvas.hidden=false;
   if(typeof s.device.queue.onSubmittedWorkDone==='function'){
     s.pending++;
     // No more than two promises in normal operation; a lost device rejects
     // the fence and the existing device-loss handler takes care of cleanup.
     Promise.resolve(s.device.queue.onSubmittedWorkDone()).then(()=>{s.pending=Math.max(0,s.pending-1)},()=>{s.pending=Math.max(0,s.pending-1)})
   }
 }catch(e){++gpuPostTicket;stopWebGPU();profile.webgpu=false;profile.hdr=false;saveGame();gpuPostNote('Fehler im Bildpass, WebGPU und HDR abgeschaltet');tip('WebGPU-Effektpass deaktiviert. WebGL bleibt aktiv.')}
}
