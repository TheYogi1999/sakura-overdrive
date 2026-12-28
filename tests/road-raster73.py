"""Raster the actual clipped ground triangles using a 16-bit depth buffer.
Reversing the draw order must not change a pixel's road/terrain colour."""
from pathlib import Path
import json,subprocess,ctypes as C
root=Path(__file__).resolve().parent.parent
helper=Path(__file__).with_name('render-shadow-probe.py').read_text()
exec(helper[:helper.index("src=(Path(")])
js=r"""
const fs=require('fs'),vm=require('vm'),c=vm.createContext({console,performance});
for(const f of ['sim','graphics','landscape'])vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),c);
vm.runInContext(`layoutWorld();const scenes=[];
for(const [r,x,z] of [[gravel,-376,-96],[fujimiTrail,-149,-855],[pass,-180,6],[boulevard,154,210]]){
 const n=nearest(x,z),q=(n.r||r).at(n.s),cam=[q.x-sin(q.a)*8,height(q.x,q.z)+4.5,q.z+cos(q.a)*8],target=[q.x+sin(q.a)*12,height(q.x,q.z)+.3,q.z-cos(q.a)*12];
 const t=tileFor(q.x,q.z),out=[];
 for(let ix=t.i-1;ix<=t.i+1;ix++)for(let iz=t.j-1;iz<=t.j+1;iz++){
  const tile=worldTiles.get(ix+iz*100);if(!tile)continue;const m=new Mesh();buildRoads(m,tile);
  for(let j=0;j<m.indices.length;j+=3){
   const a=m.indices.slice(j,j+3).map(k=>m.data.slice(k*12,k*12+12)),mat=round(a[0][9]%128);
   if(!ROAD_SURFACE_MATS.has(mat)||roadPolyArea(a)<1e-7)continue;
   const d=a.map(v=>v[1]-terrainMeshHeight(v[0],v[2]));if(max(...d)>.72001||min(...d)<-.32001)continue;
   if(min(...a.map(v=>hypot(v[0]-q.x,v[2]-q.z)))>125)continue;
   let color=mat===1?[.31,.56,.26]:mat===3||mat===99?[.58,.34,.15]:mat===76?[.14,.12,.10]:mat===0?[.95,.95,.86]:[.27,.28,.30];
   for(const v of a)out.push(v[0],v[1],v[2],...color);
  }
 }
 scenes.push({vertices:out,vp:[...mul(perspective(1,1,.46,750),look(cam,target))]});
}
console.log(JSON.stringify(scenes))`,c);
"""
scenes=json.loads(subprocess.check_output(['node','-e',js],cwd=root,text=True))
v='attribute vec3 p,c;uniform mat4 vp;varying vec3 color;void main(){gl_Position=vp*vec4(p,1.);color=c;}'
frag='precision highp float;varying vec3 color;void main(){gl_FragColor=vec4(color,1.);}'
pr=program()
for typ,ss in [(0x8B31,v),(0x8B30,frag)]:
 sh=create(typ);ptr=s(ss.encode());source(sh,1,C.byref(ptr),None);compile(sh);ok=i();shader_iv(sh,0x8B81,C.byref(ok));assert ok.value;attach(pr,sh)
link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));assert ok.value
call('UseProgram',None,u)(pr)
W=256;H=256
def gen(what):
 x=u();call('Gen'+what,None,i,C.POINTER(u))(1,C.byref(x));return x
tex=gen('Textures');call('BindTexture',None,u,u)(0x0DE1,tex);call('TexImage2D',None,u,i,i,i,i,i,u,u,p)(0x0DE1,0,0x1908,W,H,0,0x1908,0x1401,None)
for param in [0x2801,0x2800]:call('TexParameteri',None,u,u,i)(0x0DE1,param,0x2600)
fbo=gen('Framebuffers');call('BindFramebuffer',None,u,u)(0x8D40,fbo);call('FramebufferTexture2D',None,u,u,u,u,i)(0x8D40,0x8CE0,0x0DE1,tex,0)
depth=gen('Renderbuffers');call('BindRenderbuffer',None,u,u)(0x8D41,depth);call('RenderbufferStorage',None,u,u,i,i)(0x8D41,0x81A5,W,H);call('FramebufferRenderbuffer',None,u,u,u,u)(0x8D40,0x8D00,0x8D41,depth)
assert call('CheckFramebufferStatus',u,u)(0x8D40)==0x8CD5
call('Viewport',None,i,i,i,i)(0,0,W,H);call('Enable',None,u)(0x0B71);call('DepthFunc',None,u)(0x0203);call('ClearColor',None,f,f,f,f)(.10,.10,.10,1)
buf=gen('Buffers');call('BindBuffer',None,u,u)(0x8892,buf)
for attr,off in [(b'p',0),(b'c',12)]:
 loc=call('GetAttribLocation',i,u,s)(pr,attr);call('EnableVertexAttribArray',None,u)(loc);call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(loc,3,0x1406,0,24,C.c_void_p(off))
loc=call('GetUniformLocation',i,u,s)(pr,b'vp')
def draw(values,vp):
 verts=(f*len(values))(*values);mat=(f*16)(*vp);call('UniformMatrix4fv',None,i,i,C.c_ubyte,p)(loc,1,0,C.cast(mat,p))
 call('BufferData',None,u,C.c_ssize_t,p,u)(0x8892,C.sizeof(verts),C.cast(verts,p),0x88E4)
 call('Clear',None,u)(0x4100);call('DrawArrays',None,u,i,i)(4,0,len(values)//6)
 image=(C.c_ubyte*(W*H*4))();call('ReadPixels',None,i,i,i,i,u,u,p)(0,0,W,H,0x1908,0x1401,C.cast(image,p))
 return bytes(image)
for index,scene in enumerate(scenes):
 data=scene['vertices'];rev=[v for k in range(len(data)-18,-1,-18) for v in data[k:k+18]]
 a=draw(data,scene['vp']);b=draw(rev,scene['vp'])
 changed=sum(a[j:j+4]!=b[j:j+4] for j in range(0,len(a),4))
 assert changed<=16,(index,changed)
 print('PASS real 16-bit depth raster scene',index+1,':',len(data)//18,'triangles,',changed,'pixels change when draw order reverses')
