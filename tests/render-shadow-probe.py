from pathlib import Path
import ctypes as C,re,sys,os
os.environ['EGL_PLATFORM']='surfaceless'
egl=C.CDLL('libEGL.so.1'); gl=C.CDLL('libGLESv2.so.2')
i=C.c_int; u=C.c_uint; p=C.c_void_p; s=C.c_char_p
def bind(lib,name,ret,*args):
 f=getattr(lib,name);f.restype=ret;f.argtypes=args;return f
getDisplay=bind(egl,'eglGetDisplay',p,p); init=bind(egl,'eglInitialize',u,p,C.POINTER(i),C.POINTER(i)); api=bind(egl,'eglBindAPI',u,u)
choose=bind(egl,'eglChooseConfig',u,p,C.POINTER(i),C.POINTER(p),i,C.POINTER(i))
surf=bind(egl,'eglCreatePbufferSurface',p,p,p,C.POINTER(i)); context=bind(egl,'eglCreateContext',p,p,p,p,C.POINTER(i))
make=bind(egl,'eglMakeCurrent',u,p,p,p,p)
d=getDisplay(None); a=i();b=i()
assert init(d,C.byref(a),C.byref(b)), 'EGL init failed';assert api(0x30A0)
attrs=(i*7)(0x3033,1,0x3040,4,0x3024,8,0x3038);c=p();n=i();assert choose(d,attrs,C.byref(c),1,C.byref(n)) and n.value
sa=(i*5)(0x3057,16,0x3056,16,0x3038);su=surf(d,c,sa);ca=(i*3)(0x3098,2,0x3038);cx=context(d,c,None,ca);assert make(d,su,su,cx), 'make current'
create=bind(gl,'glCreateShader',u,u);source=bind(gl,'glShaderSource',None,u,i,C.POINTER(s),C.POINTER(i));compile=bind(gl,'glCompileShader',None,u);shader_iv=bind(gl,'glGetShaderiv',None,u,u,C.POINTER(i));shader_log=bind(gl,'glGetShaderInfoLog',None,u,i,C.POINTER(i),p);program=bind(gl,'glCreateProgram',u);attach=bind(gl,'glAttachShader',None,u,u);link=bind(gl,'glLinkProgram',None,u);prog_iv=bind(gl,'glGetProgramiv',None,u,u,C.POINTER(i));prog_log=bind(gl,'glGetProgramInfoLog',None,u,i,C.POINTER(i),p)

f=C.c_float
def call(n,ret,*args):return bind(gl,'gl'+n,ret,*args)
src=(Path(__file__).resolve().parent.parent/'dist/graphics.js').read_text()
frag=src[src.index('float lightPass(vec2 pixel'):src.index('vec3 env(vec3 r')]
vertex='attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.,1.);}'
fragment='''precision highp float;
uniform vec3 vLight,vWorld,uSun;
uniform vec4 uShadowLayout,uVehicleShadow,uVehicleShadowUV,uFarShadow,uParams;
uniform mat4 uFarLight;
uniform float uStudio,uBudget,uShadow;
uniform sampler2D uMap;
'''+frag+'''void main(){float lit=shadow(vec3(0.,1.,0.));gl_FragColor=vec4(vec3(lit),1.);}'''
pr=program()
for typ,ss in [(0x8B31,vertex),(0x8B30,fragment)]:
 sh=create(typ);ptr=s(ss.encode());source(sh,1,C.byref(ptr),None);compile(sh)
 ok=i();shader_iv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(8192);shader_log(sh,len(buf),None,buf);assert ok.value,buf.value.decode();attach(pr,sh)
link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));assert ok.value
call('UseProgram',None,u)(pr)
loc=call('GetUniformLocation',i,u,s)
def uni(k,val):
 l=loc(pr,k.encode())
 if isinstance(val,(list,tuple)):
  arr=(f*len(val))(*val)
  if len(val)==16:call('UniformMatrix4fv',None,i,i,C.c_ubyte,p)(l,1,0,C.cast(arr,p))
  else:call('Uniform'+str(len(val))+'fv',None,i,i,p)(l,1,C.cast(arr,p))
 else:call('Uniform1f',None,i,f)(l,val)
tex=u();call('GenTextures',None,i,C.POINTER(u))(1,C.byref(tex));call('BindTexture',None,u,u)(0x0de1,tex)
for key,val in [(10241,9728),(10240,9728),(10242,33071),(10243,33071)]:call('TexParameteri',None,u,u,i)(0x0de1,key,val)
call('Uniform1i',None,i,i)(loc(pr,b'uMap'),0)
W,H=64,96
def atlas(vehicle=None,near=False,far=False):
 raw=bytearray([255,255,0,255]*(W*H))
 for y in range(H):
  for x in range(W):
   blocked=(near and y<64) or (y>=64 and ((vehicle=='left' and x<16) or (vehicle=='right' and 16<=x<32) or (far and x>=32)))
   if blocked:raw[(y*W+x)*4:(y*W+x)*4+2]=bytes([76,128])
 buf=C.create_string_buffer(bytes(raw));call('TexImage2D',None,u,i,i,i,i,i,u,u,p)(3553,0,6408,W,H,0,6408,5121,C.cast(buf,p))
for k,v in {'uShadowLayout':[1,64/96,1/64,1/96],'uVehicleShadow':[32,.5,32/96,0],'uVehicleShadowUV':[1,0,0,0],'uFarShadow':[32,.5,32/96,.5],'uFarLight':[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],'uSun':[0,1,0],'uStudio':0,'uBudget':0,'uShadow':64,'uParams':[3,0,0,0]}.items():uni(k,v)
pos=call('GetAttribLocation',i,u,s)(pr,b'aPos');verts=(f*6)(-1,-1,3,-1,-1,3)
call('EnableVertexAttribArray',None,u)(pos);call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(pos,2,5126,0,0,C.cast(verts,p))
call('Viewport',None,i,i,i,i)(0,0,16,16)
def draw(x=.25):
 uni('vLight',[x,.5,.6]);uni('vWorld',[0,0,.2])
 call('DrawArrays',None,u,i,i)(4,0,3)
 a=(C.c_ubyte*4)();call('ReadPixels',None,i,i,i,i,u,u,p)(8,8,1,1,6408,5121,C.cast(a,p));return a[0]
atlas('left');assert draw(.25)<10 and draw(.75)>245
atlas('right');assert draw(.25)>245 and draw(.75)<10
atlas(near=True);assert draw(.25)<10
atlas(far=True);assert draw(.999)<10
uni('uFarShadow',[0,0,0,0]);assert draw(.999)>245
print('PASS real GLES pixel probe: moving vehicle shadow leaves no stale silhouette; static, far and disabled regions correct')

# The edge crosses a full shadow texel continuously, not in discrete steps.
uni('uVehicleShadow',[32,.5,32/96,0]);atlas('left')
samples=[draw(.5+(j-8)/512) for j in range(17)]
assert all(a<=b for a,b in zip(samples,samples[1:])),samples
assert max(b-a for a,b in zip(samples,samples[1:]))<=18,samples
assert len(set(samples))>=12,samples
print('PASS smooth sub-texel vehicle-shadow edge:',samples)
