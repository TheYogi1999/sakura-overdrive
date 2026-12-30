'use strict';
// Build the deterministic scenery in a separate JS realm. Gameplay state and
// WebGL stay on the main thread; only transferable vertex/index buffers leave
// this worker. No network, storage or player information is used.
importScripts('sim.js?v=132','graphics.js?v=132','landscape.js?v=132');
const packedMesh=m=>{
 if(!m.indices.length)return null;
 if(m.data.length/12<60000)return {data:new Float32Array(m.data),indices:new Uint16Array(m.indices),bounds:meshBounds(m.data)};
 // Partition oversized meshes here, away from the render thread.
 const parts=[];let data=[],indices=[],map=new Map();
 const flush=()=>{if(indices.length)parts.push({data:new Float32Array(data),indices:new Uint16Array(indices),bounds:meshBounds(data)});data=[];indices=[];map=new Map()};
 for(let i=0;i<m.indices.length;i+=3){
   if(map.size>=59996)flush();
   for(let j=0;j<3;j++){
     const src=m.indices[i+j];let dst=map.get(src);
     if(dst===undefined){dst=map.size;map.set(src,dst);for(let k=0;k<12;k++)data.push(m.data[src*12+k])}
     indices.push(dst)
   }
 }
 flush();return {parts,bounds:unionMeshBounds(parts)}
};
gpu={upload:packedMesh,remove(){}};
layoutWorld();
postMessage({ready:true});
onmessage=({data:q})=>{
 let t=worldTiles.get(q.key);
 if(!t){postMessage({id:q.id,error:'missing tile'});return}
 try{
   const result={id:q.id,key:q.key,kind:q.kind,meshes:[],lights:[],breakLights:[]};
   const broken=new Set(q.broken||[]);
   // Base tiles may include recently destroyed props. Owner references become
   // deterministic prop indices and are reconnected to the live world on receipt.
   if(q.kind==='tile'){
     t.breakables.forEach((p,i)=>p.broken=broken.has(i));
     buildTile(t);
     result.meshes=[t.ground,t.geom,t.lighting,t.breakableMesh,t.breakableLighting ];
     const lights=arr=>arr.map(l=>({...l,owner:t.props.indexOf(l.owner)}));
     result.lights=lights(t.lights);result.breakLights=lights(t.breakLights);
   }else if(q.kind==='flora'){
     buildFlora(t);
     result.chunks=t.grassChunks.map(({x,z})=>({x,z}));
     result.meshes=[t.shrubs,...t.grassChunks.flatMap(c=>[c.flora,c.meadow])];
   }else throw Error('unknown job');
   const transfer=[];
   const collect=m=>{if(!m)return;if(m.parts)m.parts.forEach(collect);else transfer.push(m.data.buffer,m.indices.buffer)};
   result.meshes.forEach(collect);postMessage(result,transfer);
 }catch(e){postMessage({id:q.id,error:String(e.message||e)})}
 finally{releaseTile(t);releaseFlora(t)}
};
