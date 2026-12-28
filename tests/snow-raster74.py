"""Raster the actual game vertex shader, including seasonal displacement, with a 16-bit depth buffer.
Reversing the draw order must not change a pixel's road/terrain colour."""
from pathlib import Path
import json,subprocess,ctypes as C,re
root=Path(__file__).resolve().parent.parent
helper=Path(__file__).with_name('render-shadow-probe.py').read_text()
exec(helper[:helper.index("src=(Path(")])
js=r"""
const fs=require('fs'),vm=require('vm'),c=vm.createContext({console,performance});
for(const f of ['sim','graphics','landscape'])vm.runInContext(fs.readFileSync('dist/'+f+'.js','utf8'),c);
vm.runInContext(`layoutWorld();const scenes=[];
for(const [r,x,z] of [[yukiRally,-340.874762654393,-860.9500092165428],[fujimiTrail,-149,-855],[gravel,-376,-96],[pass,-180,6],[boulevard,154,210]]){
 const n=nearest(x,z),q=(n.r||r).at(n.s); q.x=x;q.z=z; if(r===yukiRally)q.a=-1.7874292775972238; const cam=[q.x-sin(q.a)*8,height(q.x,q.z)+4.5,q.z+cos(q.a)*8],target=[q.x+sin(q.a)*12,height(q.x,q.z)+.3,q.z-cos(q.a)*12];
 const t=tileFor(q.x,q.z),out=[];
 for(let ix=t.i-1;ix<=t.i+1;ix++)for(let iz=t.j-1;iz<=t.j+1;iz++){
  const tile=worldTiles.get(ix+iz*100);if(!tile)continue;const m=new Mesh();buildRoads(m,tile);
  for(let j=0;j<m.indices.length;j+=3){
   const a=m.indices.slice(j,j+3).map(k=>m.data.slice(k*12,k*12+12)),mat=round(a[0][9]%128);
   if(!ROAD_SURFACE_MATS.has(mat)||roadPolyArea(a)<1e-7)continue;
   const d=a.map(v=>v[1]-terrainMeshHeight(v[0],v[2]));if(max(...d)>.72001||min(...d)<-.32001)continue;
   if(min(...a.map(v=>hypot(v[0]-q.x,v[2]-q.z)))>125)continue;
   let color=mat===1?[.31,.56,.26]:mat===3||mat===99?[.58,.34,.15]:mat===76?[.14,.12,.10]:mat===0?[.95,.95,.86]:[.27,.28,.30];
   for(const v of a)out.push(...v.slice(0,6),...color,...v.slice(9,12));
  }
 }
 scenes.push({vertices:out,vp:[...mul(perspective(1,1,.46,750),look(cam,target))]});
}
console.log(JSON.stringify(scenes))`,c);
"""
scenes=json.loads(subprocess.check_output(['node','-e',js],cwd=root,text=True))
v=re.search(r'const worldVertex=`([\s\S]*?)`;', (root/'dist/graphics.js').read_text())[1]
frag='precision highp float;varying mediump vec3 vCol;varying highp vec3 vMaterial;void main(){gl_FragColor=vec4(vCol,1.);}'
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
for attr,off in [(b'aPos',0),(b'aNorm',12),(b'aColor',24),(b'aMat',36)]:
 loc=call('GetAttribLocation',i,u,s)(pr,attr)
 if loc>=0:
  call('EnableVertexAttribArray',None,u)(loc);call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(loc,3,0x1406,0,48,C.c_void_p(off))
getloc=lambda name:call('GetUniformLocation',i,u,s)(pr,name)
loc=getloc(b'uVP')
identity=(f*16)(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)
call('UniformMatrix4fv',None,i,i,C.c_ubyte,p)(getloc(b'uModel'),1,0,C.cast(identity,p))
inst=call('GetAttribLocation',i,u,s)(pr,b'aInstance')
call('VertexAttrib4f',None,u,f,f,f,f)(inst,0,0,0,1)
def draw(values,vp,winter):
 call('Uniform4f',None,i,f,f,f,f)(getloc(b'uState'),1,0,0,winter)
 verts=(f*len(values))(*values);mat=(f*16)(*vp);call('UniformMatrix4fv',None,i,i,C.c_ubyte,p)(loc,1,0,C.cast(mat,p))
 call('BufferData',None,u,C.c_ssize_t,p,u)(0x8892,C.sizeof(verts),C.cast(verts,p),0x88E4)
 call('Clear',None,u)(0x4100);call('DrawArrays',None,u,i,i)(4,0,len(values)//12)
 image=(C.c_ubyte*(W*H*4))();call('ReadPixels',None,i,i,i,i,u,u,p)(0,0,W,H,0x1908,0x1401,C.cast(image,p))
 return bytes(image)
for index,scene in enumerate(scenes):
 data=scene['vertices'];rev=[v for k in range(len(data)-36,-1,-36) for v in data[k:k+36]]
 winter_images=[]
 for winter in [0.,1.]:
  a=draw(data,scene['vp'],winter);b=draw(rev,scene['vp'],winter)
  changed=sum(a[j:j+4]!=b[j:j+4] for j in range(0,len(a),4))
  assert changed<=16,(index,winter,changed)
  winter_images.append(a)
  print('PASS actual vertex shader, 16-bit depth, scene',index+1,'winter',winter,':',len(data)//36,'triangles,',changed,'order-sensitive pixels')
 if index<2:
  assert winter_images[0]!=winter_images[1], 'snow displacement did not affect geometry'

# Regression for the *actual* reported triangular speckling: interpolation
# of an integer material ID can be slightly below that integer. A fract()
# decoder then turns ordinary road into a fully blended crossing on random
# raster pixels. Probe the production fragment's material decoder, not a
# reimplementation, on the report's real triangles.
src=(root/'dist/graphics.js').read_text()
worldfrag=re.search(r'const worldFragment=`([\s\S]*?)`;',src)[1]
prefix=worldfrag.split(' vec2 uv=vMaterial.yz;')[0]
probe=prefix+'''
 gl_FragColor=vec4(junctionBlend,1.,0.,1.);
}'''
def material_probe(fragment):
 pr=program()
 for typ,ss in [(0x8B31,v),(0x8B30,fragment)]:
  sh=create(typ);ptr=s(ss.encode());source(sh,1,C.byref(ptr),None);compile(sh)
  ok=i();shader_iv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(16384);shader_log(sh,len(buf),None,buf);assert ok.value,buf.value.decode();attach(pr,sh)
 link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));buf=C.create_string_buffer(16384);prog_log(pr,len(buf),None,buf);assert ok.value,buf.value.decode()
 return pr
def init_probe(pr):
 global getloc,loc
 call('UseProgram',None,u)(pr)
 # Reset attributes from the previous test program.
 for k in range(8):call('DisableVertexAttribArray',None,u)(k)
 getloc=lambda name:call('GetUniformLocation',i,u,s)(pr,name)
 loc=getloc(b'uVP')
 call('UniformMatrix4fv',None,i,i,C.c_ubyte,p)(getloc(b'uModel'),1,0,C.cast(identity,p))
 for attr,off in [(b'aPos',0),(b'aNorm',12),(b'aColor',24),(b'aMat',36)]:
  n=call('GetAttribLocation',i,u,s)(pr,attr)
  if n>=0:
   call('EnableVertexAttribArray',None,u)(n);call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(n,3,0x1406,0,48,C.c_void_p(off))
 inst=call('GetAttribLocation',i,u,s)(pr,b'aInstance')
 call('VertexAttrib4f',None,u,f,f,f,f)(inst,0,0,0,1)
# Only unblended ordinary road faces. All their covered pixels must have
# a zero blend in both summer and winter, regardless of vertex interpolation.
for index,mat in [(0,3),(4,2)]:
 scene=scenes[index];data=scene['vertices']
 pure=[val for j in range(0,len(data),36)
       if all(abs(data[j+k*12+9]%256-mat)<1.e-6 for k in range(3))
       for val in data[j:j+36]]
 assert len(pure)>1000
 init_probe(material_probe(probe))
 for winter in (0,1):
  img=draw(pure,scene['vp'],winter)
  road_pixels=sum(img[j+1]==255 for j in range(0,len(img),4))
  bad=sum(img[j+1]==255 and img[j]>2 for j in range(0,len(img),4))
  assert road_pixels>1000,(index,road_pixels)
  assert bad==0,(index,winter,bad)
  print('PASS actual material decoder', 'gravel' if mat==3 else 'asphalt','winter',winter,':',road_pixels,'road pixels,',bad,'false crossing pixels')
# Negative control: the old decoder must exhibit the very problem we
# intend to catch, at the same reported coordinate.
legacy=probe.replace('clamp(materialBlend/.4,0.,1.)','clamp(fract(mod(vMaterial.x,128.))/.4,0.,1.)')
scene=scenes[0];data=scene['vertices']
pure=[val for j in range(0,len(data),36) if all(abs(data[j+k*12+9]%256-3)<1.e-6 for k in range(3)) for val in data[j:j+36]]
init_probe(material_probe(legacy))
img=draw(pure,scene['vp'],0)
bad=sum(img[j+1]==255 and img[j]>2 for j in range(0,len(img),4))
assert bad>100,('legacy decoder unexpectedly passed',bad)
print('PASS negative control: old decoder misclassified',bad,'ordinary gravel pixels at the reported point')
