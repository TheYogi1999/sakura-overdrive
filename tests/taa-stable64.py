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

from pathlib import Path
code=(Path(__file__).resolve().parents[1]/'dist/graphics.js').read_text()
m=[re.search(r'const '+n+r'=`(.*?)`;',code,re.S).group(1) for n in ['aaVertex','aaFragment']]
pr=program()
for typ,src in zip([0x8B31,0x8B30],m):
 sh=create(typ);ptr=s(src.encode());source(sh,1,C.byref(ptr),None);compile(sh);ok=i();shader_iv(sh,0x8B81,C.byref(ok));buf=C.create_string_buffer(8192);shader_log(sh,len(buf),None,buf);print('AA compile',hex(typ),ok.value,buf.value.decode());attach(pr,sh);assert ok.value
link(pr);ok=i();prog_iv(pr,0x8B82,C.byref(ok));buf=C.create_string_buffer(8192);prog_log(pr,len(buf),None,buf);print('AA link',ok.value,buf.value.decode());assert ok.value
# Genuine GLES rendering of a staircase edge. Ensure intermediate pixels
# appear while a smooth/flat color is preserved.
def call(name,restype,*args):return bind(gl,'gl'+name,restype,*args)
call('UseProgram',None,u)(pr)
tex=u();call('GenTextures',None,i,C.POINTER(u))(1,C.byref(tex));call('BindTexture',None,u,u)(3553,tex)
N=16
data=bytes(v for y in range(N) for x in range(N) for v in ([245,245,245,255] if x>y*0.65+3 else [16,16,16,255]))
pixels=C.create_string_buffer(data)
call('TexImage2D',None,u,i,i,i,i,i,u,u,p)(3553,0,6408,N,N,0,6408,5121,C.cast(pixels,p))
for param,value in [(10241,9729),(10240,9729),(10242,33071),(10243,33071)]:call('TexParameteri',None,u,u,i)(3553,param,value)
loc=call('GetUniformLocation',i,u,s)
call('Uniform1i',None,i,i)(loc(pr,b'uScene'),0);call('Uniform2f',None,i,C.c_float,C.c_float)(loc(pr,b'uPixel'),1/N,1/N)
v=C.c_float*6;vv=v(-1,-1,3,-1,-1,3)
pos=call('GetAttribLocation',i,u,s)(pr,b'aPos')
call('EnableVertexAttribArray',None,u)(pos)
call('VertexAttribPointer',None,u,i,u,C.c_ubyte,i,p)(pos,2,5126,0,0,C.cast(vv,p))
call('Viewport',None,i,i,i,i)(0,0,N,N)
for quality in [1,2]:
 call('Uniform1f',None,i,C.c_float)(loc(pr,b'uQuality'),quality)
 call('DrawArrays',None,u,i,i)(4,0,3)
 out=C.create_string_buffer(N*N*4);call('ReadPixels',None,i,i,i,i,u,u,p)(0,0,N,N,6408,5121,out)
 assert call('GetError',u)()==0
 colors=out.raw[::4];mid=sum(20<c<240 for c in colors)
 assert mid>8,(quality,mid);assert colors[0]==16 and colors[N-1]==245
 print('PASS actual GLES AA mode',quality,'intermediate edge pixels',mid,'flat pixels retained')

# Fixed-pixel conservative history: identical frames must render identically;
# an incompatible previous image must not create a brightness flash.
call('Uniform1f',None,i,C.c_float)(loc(pr,b'uQuality'),2)
active_tex=call('ActiveTexture',None,u)
bind_tex=call('BindTexture',None,u,u)
texture_image=call('TexImage2D',None,u,i,i,i,i,i,u,u,p)
history=u();call('GenTextures',None,i,C.POINTER(u))(1,C.byref(history))
active_tex(33985);bind_tex(3553,history)
for param,value in [(10241,9728),(10240,9728),(10242,33071),(10243,33071)]:call('TexParameteri',None,u,u,i)(3553,param,value)
call('Uniform1i',None,i,i)(loc(pr,b'uHistory'),1)
def upload_history(raw):
    active_tex(33985);bind_tex(3553,history);buf=C.create_string_buffer(raw)
    texture_image(3553,0,6408,N,N,0,6408,5121,C.cast(buf,p))
def sample(enabled):
    call('Uniform1f',None,i,C.c_float)(loc(pr,b'uHistoryReady'),enabled)
    call('DrawArrays',None,u,i,i)(4,0,3)
    out=C.create_string_buffer(N*N*4);call('ReadPixels',None,i,i,i,i,u,u,p)(0,0,N,N,6408,5121,out)
    assert call('GetError',u)()==0
    return out.raw
upload_history(data)
base=sample(0);same=sample(1)
assert base==same, 'identical history changes output'
inverted=bytes(255-v if j%4!=3 else v for j,v in enumerate(data))
upload_history(inverted)
assert sample(1)==base,'large history mismatch leaked into current frame'
small=bytes(min(255,v+4) if j%4!=3 else v for j,v in enumerate(data))
upload_history(small)
close=sample(1)
assert max(abs(a-b) for a,b in zip(close,base))<=3
print('PASS real GLES stationary history: identical images unchanged; incompatible history rejected; small changes bounded')
# Real copy from the same fixed scene framebuffer into a distinct history
# texture. No second color/depth framebuffer and no feedback attachment.
fbo=u();call('GenFramebuffers',None,i,C.POINTER(u))(1,C.byref(fbo))
call('BindFramebuffer',None,u,u)(0x8D40,fbo)
call('FramebufferTexture2D',None,u,u,u,u,i)(0x8D40,0x8CE0,3553,tex,0)
assert call('CheckFramebufferStatus',u,u)(0x8D40)==0x8CD5
active_tex(33985);bind_tex(3553,history)
call('CopyTexSubImage2D',None,u,i,i,i,i,i,i,i)(3553,0,0,0,0,0,N,N)
assert call('GetError',u)()==0
call('BindFramebuffer',None,u,u)(0x8D40,0)
assert sample(1)==base
print('PASS real GLES stable framebuffer-to-history copy without ping-pong or visual change')
