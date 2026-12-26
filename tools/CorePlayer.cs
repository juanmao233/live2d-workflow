// Cubism Core mesh playback via offscreen ANGLE. Original texture atlas only. No model editing or VTS UI.
using System;
using System.Diagnostics;
using System.Linq;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Web.Script.Serialization;

class FullModelPlayback {
    // lib/native.mjs substitutes local DLL paths only in a temporary copy.
    const string lib=@"@@core@@";
    const string egl=@"@@egl@@";
    const string gles=@"@@gles@@";
    const string expectedCore="c265e8c1442afb2a73613844c3c3667ac5f8e0795ccf85e81276ad30452ec502";
    const CallingConvention C=CallingConvention.Cdecl;
    [StructLayout(LayoutKind.Sequential)] struct V { public float x,y; }
    [DllImport(lib,CallingConvention=C)] static extern uint csmGetVersion();
    [DllImport(lib,CallingConvention=C)] static extern int csmHasMocConsistency(IntPtr moc, uint size);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmReviveMocInPlace(IntPtr moc,uint size);
    [DllImport(lib,CallingConvention=C)] static extern uint csmGetSizeofModel(IntPtr moc);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmInitializeModelInPlace(IntPtr moc,IntPtr mem,uint size);
    [DllImport(lib,CallingConvention=C)] static extern void csmReadCanvasInfo(IntPtr m,out V size,out V origin,out float ppu);
    [DllImport(lib,CallingConvention=C)] static extern void csmUpdateModel(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern int csmGetParameterCount(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern int csmGetPartCount(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern int csmGetDrawableCount(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetParameterIds(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetParameterMinimumValues(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetParameterMaximumValues(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetParameterDefaultValues(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetParameterValues(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableIds(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableVertexCounts(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableVertexPositions(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableOpacities(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableTextureIndices(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableIndexCounts(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableIndices(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableVertexUvs(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableRenderOrders(IntPtr m);
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableMaskCounts(IntPtr m);
    static string Digest(byte[] buf){
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(buf)).Replace("-","").ToLowerInvariant();
    }
    static int[] I(IntPtr p,int n){var a=new int[n];if(n>0)Marshal.Copy(p,a,0,n);return a;}
    static void Check(bool ok,string msg){if(!ok)throw new Exception(msg);}
    static IntPtr Aligned(IntPtr b){return new IntPtr((b.ToInt64()+63)&~63L);}
    static float[] F(IntPtr p,int n){
        var arr=new float[n]; if(n>0)Marshal.Copy(p,arr,0,n);
        foreach(float x in arr) Check(!float.IsNaN(x)&&!float.IsInfinity(x),"Non-finite model data");
        return arr;
    }
    static string Id(IntPtr p,int i){return Marshal.PtrToStringAnsi(Marshal.ReadIntPtr(p,i*IntPtr.Size));}
    static void Local(string path){
        for(string d=Path.GetFullPath(path);d!=null;d=Path.GetDirectoryName(d))
            if(File.Exists(d)||Directory.Exists(d))
                Check((File.GetAttributes(d)&FileAttributes.ReparsePoint)==0,"Reparse points refused: "+d);
    }
    static Dictionary<string,object> r=new Dictionary<string,object>();
    [DllImport(egl)] static extern IntPtr eglGetDisplay(IntPtr n);
    [DllImport(egl)] static extern int eglInitialize(IntPtr d,out int a,out int b);
    [DllImport(egl)] static extern int eglChooseConfig(IntPtr d,int[] a, out IntPtr conf,int n, out int count);
    [DllImport(egl)] static extern IntPtr eglCreateContext(IntPtr d,IntPtr c,IntPtr sh,int[] a);
    [DllImport(egl)] static extern IntPtr eglCreatePbufferSurface(IntPtr d,IntPtr c,int[] a);
    [DllImport(egl)] static extern int eglMakeCurrent(IntPtr d,IntPtr x,IntPtr y,IntPtr c);
    [DllImport(egl)] static extern int eglGetError();
    [DllImport(gles)] static extern void glEnable(int a);
    [DllImport(gles)] static extern void glDisable(int a);
    [DllImport(gles)] static extern void glClear(int a);
    [DllImport(gles)] static extern void glClearColor(float r,float g,float b,float a);
    [DllImport(gles)] static extern int glCreateProgram();
    [DllImport(gles)] static extern int glCreateShader(int t);
    [DllImport(gles)] static extern void glShaderSource(int i,int n,string[] src,IntPtr lengths);
    [DllImport(gles)] static extern void glCompileShader(int i);
    [DllImport(gles)] static extern void glGetShaderiv(int i,int what,out int val);
    [DllImport(gles)] static extern void glAttachShader(int p,int i);
    [DllImport(gles)] static extern void glLinkProgram(int p);
    [DllImport(gles)] static extern void glGetProgramiv(int p,int t,out int val);
    [DllImport(gles)] static extern void glUseProgram(int p);
    [DllImport(gles)] static extern void glUniform1f(int k,float v);
    [DllImport(gles)] static extern void glUniform2f(int k,float v,float b);
    [DllImport(gles)] static extern int glGetUniformLocation(int p,string name);
    [DllImport(gles)] static extern int glGetAttribLocation(int p,string name);
    [DllImport(gles)] static extern void glEnableVertexAttribArray(int k);
    [DllImport(gles)] static extern void glVertexAttribPointer(int k,int size,int type,byte norm,int stride,IntPtr data);
    [DllImport(gles)] static extern void glDrawElements(int mode,int n,int t,IntPtr indices);
    [DllImport(gles)] static extern void glViewport(int x,int y,int w,int h);
    [DllImport(gles)] static extern void glGenTextures(int n,int[] names);
    [DllImport(gles)] static extern void glBindTexture(int t,int id);
    [DllImport(gles)] static extern void glTexParameteri(int t,int p,int v);
    [DllImport(gles)] static extern void glTexImage2D(int t,int l,int inner,int w,int h,int b,int format,int type,IntPtr buf);
    [DllImport(gles)] static extern void glBlendFunc(int x,int y);
    [DllImport(gles)] static extern void glStencilFunc(int func,int val,int bits);
    [DllImport(gles)] static extern void glStencilOp(int a,int b,int c);
    [DllImport(gles)] static extern void glReadPixels(int x,int y,int w,int h,int form,int type,byte[] into);
    [DllImport(gles)] static extern int glGetError();
    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableMasks(IntPtr m);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] static extern IntPtr LoadLibrary(string file);


    [DllImport(lib,CallingConvention=C)] static extern IntPtr csmGetDrawableConstantFlags(IntPtr m);
    [DllImport(gles)] static extern void glColorMask(byte r,byte g,byte b,byte a);
    [DllImport(gles)] static extern void glGenerateMipmap(int target);
    // Parameters come from the core. The pose files use design coordinates with +Y down.
    class Request {
        public string moc,poses,prefix,bg; public string[] tex,hide,show,anchors;
        public int width,height,ssaa,fps; public int[] frames;
        public bool video,summary;
    }
    static Request cfg;
    static int W,H,pos,uv,alpha,camera,pan;
    static int[] tex; static byte[] frame;
    static float centerX,centerY;
    static HashSet<string> omit,include,saveXYZ;
    static HashSet<int> capture;
    static JavaScriptSerializer json=new JavaScriptSerializer(){MaxJsonLength=268435456};
    static IntPtr At(IntPtr ptr,int j){return Marshal.ReadIntPtr(ptr,j*IntPtr.Size);}
    static void E(bool b){if(!b)throw new Exception("egl error "+eglGetError().ToString("X"));}
    static void Shader(int program,int type,string text){
        int status;int shader=glCreateShader(type);
        glShaderSource(shader,1,new string[]{text},IntPtr.Zero);glCompileShader(shader);glGetShaderiv(shader,0x8b81,out status);Check(status==1,"shader");glAttachShader(program,shader);
    }
    static void OpenDisplay(){
        var Z=IntPtr.Zero;
        E(LoadLibrary(gles)!=Z);
        var display=eglGetDisplay(Z);int major,minor,num;IntPtr conf;
        E(display!=Z); E(eglInitialize(display,out major,out minor)!=0);
        E(eglChooseConfig(display,new int[]{0x3033,1,0x3040,4,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3026,8,0x3038},out conf,1,out num)!=0&&num>0);
        var surf=eglCreatePbufferSurface(display,conf,new int[]{0x3057,W,0x3056,H,0x3038});E(surf!=Z);
        var ctx=eglCreateContext(display,conf,Z,new int[]{0x3098,2,0x3038});E(ctx!=Z);
        E(eglMakeCurrent(display,surf,surf,ctx)!=0);
        int prog=glCreateProgram(),status;
        // glReadPixels starts with the bottom scanline. Design-space Y grows downwards,
        // so submit Y as a positive coordinate and read back the buffer without vflip.
        Shader(prog,0x8b31,"attribute vec2 a; attribute vec2 b; uniform vec2 camera; uniform vec2 pan; varying vec2 uv; void main(){ gl_Position=vec4((a-pan)*camera,0.,1.); uv=vec2(b.x,1.-b.y); }");
        Shader(prog,0x8b30,"precision highp float; uniform sampler2D image; uniform float opacity; varying vec2 uv; void main(){vec4 pix=texture2D(image,uv).bgra; if(pix.a<0.006) discard; gl_FragColor=pix*opacity;}");
        glLinkProgram(prog);glGetProgramiv(prog,0x8b82,out status);Check(status==1,"program link");glUseProgram(prog);
        pos=glGetAttribLocation(prog,"a");uv=glGetAttribLocation(prog,"b");alpha=glGetUniformLocation(prog,"opacity");
        glEnableVertexAttribArray(pos);glEnableVertexAttribArray(uv);
        camera=glGetUniformLocation(prog,"camera");pan=glGetUniformLocation(prog,"pan");
        glViewport(0,0,W,H);glDisable(0xbd0);glEnable(0xbe2);glBlendFunc(1,0x303);glClearColor(Convert.ToByte(cfg.bg.Substring(0,2),16)/255f,Convert.ToByte(cfg.bg.Substring(2,2),16)/255f,Convert.ToByte(cfg.bg.Substring(4,2),16)/255f,1f);
        glGenTextures(tex.Length,tex);
        for(int i=0;i<tex.Length;i++){
          string path=cfg.tex[i];
          using(var im=new System.Drawing.Bitmap(path)){
            var bmp=im.LockBits(new System.Drawing.Rectangle(0,0,im.Width,im.Height),System.Drawing.Imaging.ImageLockMode.ReadOnly,System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            glBindTexture(3553,tex[i]); glTexParameteri(3553,10242,33071);glTexParameteri(3553,10243,33071);glTexParameteri(3553,10241,9987);glTexParameteri(3553,10240,9729);
            glTexImage2D(3553,0,6408,im.Width,im.Height,0,6408,5121,bmp.Scan0);im.UnlockBits(bmp);glGenerateMipmap(3553);
          }
        }
        Check(glGetError()==0,"texture upload");
    }
    static Process Encode(string args){
        var ffmpeg=Environment.GetEnvironmentVariable("L2D_FFMPEG");
        Check(!String.IsNullOrEmpty(ffmpeg)&&Path.IsPathRooted(ffmpeg)&&File.Exists(ffmpeg),"L2D_FFMPEG is required");
        var psi=new ProcessStartInfo(ffmpeg,"-nostdin -y -v error -f rawvideo -pix_fmt rgba -s "+W+"x"+H+" -r "+cfg.fps+" -i pipe:0 -an -filter_threads 4 -vf scale="+cfg.width+":"+cfg.height+":flags=lanczos+accurate_rnd "+args);
        psi.UseShellExecute=false;psi.RedirectStandardInput=true;psi.CreateNoWindow=true;
        return Process.Start(psi);
    }
    static void Finish(Process p){
        p.StandardInput.Close();p.WaitForExit();int rc=p.ExitCode;p.Dispose();
        Check(rc==0,"ffmpeg exited "+rc);
    }
    class Encoder:IDisposable{
        Process movie;
        public Encoder(){
            if(cfg.video)movie=Encode("-pix_fmt yuv420p -c:v libx264 -threads 4 -preset fast -crf 15 -movflags +faststart \""+cfg.prefix+".mp4\"");
        }
        public void Frame(int f,byte[] a){
            if(movie!=null)movie.StandardInput.BaseStream.Write(a,0,a.Length);
            if(capture.Contains(f)){
                Process image=Encode("-pix_fmt rgb24 -frames:v 1 -threads 1 -update 1 \""+cfg.prefix+"_"+f.ToString("D5")+".png\"");
                try {image.StandardInput.BaseStream.Write(a,0,a.Length);}
                finally {Finish(image);}
            }
        }
        public void Dispose(){if(movie!=null)Finish(movie);}
    }
    class Art{
        public string id,maskKey;
        public int index,count,ni,page;
        public byte flags;
        public float opacity;
        public int[] masks,triangles;
        public IntPtr uvs,tri;
        public float[] xy;
        public double[] rest;
        public double sx,sy;
        public bool Shown{get{return opacity>=.001f;}}
        public void Update(IntPtr buffer,float ppu){
            Marshal.Copy(buffer,xy,0,xy.Length);
            sx=0;sy=0;
            for(int i=0;i<xy.Length;i+=2){
                double x=centerX+xy[i]*(double)ppu;
                double y=centerY-xy[i+1]*(double)ppu;
                xy[i]=(float)x;xy[i+1]=(float)y;
                sx+=x;sy+=y;
            }
            sx/=count;sy/=count;
            if(Double.IsInfinity(sx+sy)||Double.IsNaN(sx+sy))throw new Exception("nonfinite position "+id);
        }
        double Area(int j){
            int a=triangles[j],b=triangles[j+1],c=triangles[j+2];
            return (double)(xy[b]-xy[a])*(xy[c+1]-xy[a+1])-(double)(xy[c]-xy[a])*(xy[b+1]-xy[a+1]);
        }
        public void Bind(){
            xy=new float[count*2];triangles=new int[ni];rest=new double[ni/3];
            for(int i=0;i<ni;i++){
                triangles[i]=2*(ushort)Marshal.ReadInt16(tri,2*i);
                if(triangles[i]>=xy.Length)throw new Exception("bad triangle "+id);
            }
        }
        public void SetRest(){
            for(int i=0;i<ni;i+=3)rest[i/3]=Area(i);
        }
        public void Inspect(out int inverted,out int collapsed,ref double minimum){
            inverted=collapsed=0;
            for(int i=0;i<ni;i+=3){
                double s=Area(i),d=rest[i/3];
                if(d==0||s==0){collapsed++;continue;}
                if(s*d<0)inverted++;
                minimum=Math.Min(minimum,s/d);
            }
        }
        public void Submit(float value){
            glBindTexture(3553,tex[page]);glUniform1f(alpha,value);
            var pin=GCHandle.Alloc(xy,GCHandleType.Pinned);
            try{
                glVertexAttribPointer(pos,2,5126,0,0,pin.AddrOfPinnedObject());
                glVertexAttribPointer(uv,2,5126,0,0,uvs);
                glDrawElements(4,ni,5123,tri);
            }finally{pin.Free();}
        }
    }
    
    
    static void Draw(int frameIndex,Art[] meshes,int[] sorted,float cx,float cy,float height,Encoder encoder){
        glClear(0x4400);

{int vh=H;glViewport(0,0,W,H);
        glUniform2f(pan,cx,cy);
        glUniform2f(camera,2f*vh/(W*height),2f/height);
        // Build the union of the active Core masks on demand. A fresh tag
        // restores overlaps correctly even when a previous mask covered it.
        int refId=0;string active=null;
        foreach(int index in sorted){
            Art a=meshes[index];if(!a.Shown||omit.Contains(a.id)||(include.Count!=0&&!include.Contains(a.id)))continue;

            if(a.masks.Length==0)glDisable(2960);
            else{
                glEnable(2960);
                if(active!=a.maskKey){
                    if(refId>=255){glClear(0x400);refId=0;}
                    glStencilFunc(519,++refId,255);glStencilOp(7680,7680,7681);
                    glColorMask(0,0,0,0);
                    foreach(int k in a.masks)meshes[k].Submit(1);
                    glColorMask(1,1,1,1);active=a.maskKey;
                }
                glStencilFunc((a.flags&8)!=0?517:514,refId,255);glStencilOp(7680,7680,7680);
            }
            if((a.flags&1)!=0)glBlendFunc(1,1);
            else if((a.flags&2)!=0)glBlendFunc(0x306,0x303);
            else glBlendFunc(1,0x303);
            a.Submit(a.opacity);
        }
        }
        glReadPixels(0,0,W,H,6408,5121,frame);
        int error=glGetError();Check(error==0,"draw error "+error);
        encoder.Frame(frameIndex,frame);
    }
    static float Value(Dictionary<string,float> pose,string key,float fallback){
        float n;return pose.TryGetValue(key,out n)?n:fallback;
    }
    static void Probe(IntPtr model){
        V size,o;float ppu;csmReadCanvasInfo(model,out size,out o,out ppu);
        centerX=o.x;centerY=o.y;
        r["canvas"]=new{size,origin=o,ppu};
        r["camera"]=new{width=cfg.width,height=cfg.height,fps=cfg.fps,ssaa=cfg.ssaa,background=cfg.bg};
        Console.Error.WriteLine("Canvas {0}x{1}, origin {2},{3}, ppu {4}",size.x,size.y,o.x,o.y,ppu);
        var inputs=json.Deserialize<List<Dictionary<string,float>>>(File.ReadAllText(cfg.poses));
        Check(inputs!=null&&inputs.Count>0,"missing poses");
        bool render=cfg.video||capture.Count>0;
        if(render)frame=new byte[checked(W*H*4)];
        int n=csmGetParameterCount(model),d=csmGetDrawableCount(model);
        var defaults=F(csmGetParameterDefaultValues(model),n);var ptr=csmGetParameterValues(model);
        var pIds=csmGetParameterIds(model);var names=csmGetDrawableIds(model);
        var index=new Dictionary<string,int>();
        for(int i=0;i<n;i++)index.Add(Id(pIds,i),i);
        var min=F(csmGetParameterMinimumValues(model),n);var max=F(csmGetParameterMaximumValues(model),n);
        r["ranges"]=index.Select(k=>new{id=k.Key,min=min[k.Value],max=max[k.Value],@default=defaults[k.Value]}).ToArray();
        Marshal.Copy(defaults,0,ptr,n);csmUpdateModel(model);
        var masks=I(csmGetDrawableMaskCounts(model),d);var maskPtr=csmGetDrawableMasks(model);
        var pages=I(csmGetDrawableTextureIndices(model),d);var flags=csmGetDrawableConstantFlags(model);
        var nv=I(csmGetDrawableVertexCounts(model),d);var ni=I(csmGetDrawableIndexCounts(model),d);
        var tris=csmGetDrawableIndices(model);var uvs=csmGetDrawableVertexUvs(model);
        var rest=csmGetDrawableVertexPositions(model);
        var all=new Art[d];
        for(int j=0;j<d;j++){
            var a=new Art{id=Id(names,j),index=j,count=nv[j],ni=ni[j],page=pages[j],flags=Marshal.ReadByte(flags,j),
                tri=At(tris,j),uvs=At(uvs,j),masks=masks[j]==0?new int[0]:I(At(maskPtr,j),masks[j])};
            a.maskKey=string.Join(",",a.masks);
            Check(a.count>0&&a.ni%3==0&&a.page>=0&&a.page<tex.Length,"invalid drawable "+a.id);
            a.Bind();a.Update(At(rest,j),ppu);a.SetRest();
            all[j]=a;
        }
        r["parameters"]=index.Keys;r["meshCount"]=d;r["vertices"]=nv.Sum();r["triangles"]=ni.Sum()/3;
        r["masks"]=all.Where(a=>a.masks.Length>0).ToDictionary(a=>a.id,a=>a.masks.Select(j=>all[j].id).ToArray());
        r["restCollapsed"]=all.Sum(a=>a.rest.Count(area=>area==0));
        r["units"]="Mesh vertex bounds and centers and the camera height are in canvas pixels. Y grows downward. Centers are arithmetic vertex means.";
        r["triangleMetric"]="Inverted / collapsed versus Core defaults, before masking. Visible means drawable opacity >= 0.001. Min area ratios are signed. A vertex box is not a visible alpha bound.";
        var nameset=new HashSet<string>(all.Select(a=>a.id));
        foreach(string a in include.Concat(omit).Concat(saveXYZ)) Check(nameset.Contains(a),"unknown drawable "+a);
        r["drawables"]=all.Select(a=>new {a.id,a.page,a.count,triangles=a.ni/3}).ToArray();
        r["parts"]=csmGetPartCount(model);
        if(saveXYZ.Count>0)r["geometry"]=all.Where(a=>saveXYZ.Contains(a.id)).ToDictionary(a=>a.id,a=>new {uv=F(a.uvs,a.count*2),tri=a.triangles.Select(i=>i/2).ToArray()});
        if(render)OpenDisplay();
        int f=0,badFrames=0,visibleBadFrames=0,peakFlips=0,peakVisibleFlips=0,peakCollapsed=0;
        Console.Error.WriteLine("{0} meshes, {1} vertices, {2} samples",d,nv.Sum(),inputs.Count);
        var sorted=Enumerable.Range(0,d).ToArray();
        var watch=Stopwatch.StartNew();
        using(var data=new StreamWriter(cfg.prefix+".jsonl",false,new UTF8Encoding(false)))
        using(var movie=render?new Encoder():null){
            foreach(var pose in inputs){
                float cx=Value(pose,"_cx",centerX),cy=Value(pose,"_cy",centerY),height=Value(pose,"_height",Math.Max(size.y,size.x*H/W));
                Check(height>0,"invalid camera height at "+f);
                var values=(float[])defaults.Clone();
                foreach(var pair in pose){
                    int k;
                    if(index.TryGetValue(pair.Key,out k)){
                        Check(pair.Value>=min[k]-.0001&&pair.Value<=max[k]+.0001,"frame "+f+" "+pair.Key+" out of range "+pair.Value);
                        values[k]=Math.Min(max[k],Math.Max(min[k],pair.Value));
                    }else Check(pair.Key=="_cx"||pair.Key=="_cy"||pair.Key=="_height","frame "+f+" unknown input "+pair.Key);
                }
                Marshal.Copy(values,0,ptr,n);csmUpdateModel(model);
                var op=F(csmGetDrawableOpacities(model),d);var xy=csmGetDrawableVertexPositions(model);
                var order=I(csmGetDrawableRenderOrders(model),d);
                Array.Sort(sorted,(i,j)=>order[i]==order[j]?i.CompareTo(j):order[i].CompareTo(order[j]));
                int flips=0,collapsed=0,visibleFlips=0,visibleCollapsed=0,visible=0;
                string minMesh=null,minShownMesh=null;double minRatio=Double.PositiveInfinity,minShown=Double.PositiveInfinity;
                var issues=new Dictionary<string,object>();
                var centers=new Dictionary<string,double[]>();var opacity=new Dictionary<string,float>();
                var layers=new Dictionary<string,int>();var dims=new Dictionary<string,double[]>();var anchors=new Dictionary<string,float[]>();
                foreach(Art a in all){
                    a.opacity=op[a.index];a.Update(At(xy,a.index),ppu);
                    double localMin=Double.PositiveInfinity;int inv,degenerate;a.Inspect(out inv,out degenerate,ref localMin);
                    if(localMin<minRatio){ minMesh=a.id;minRatio=localMin; }
                    if(a.Shown&&localMin<minShown){minShownMesh=a.id;minShown=localMin;}
                    flips+=inv;collapsed+=degenerate;
                    if(a.Shown){visible++;visibleFlips+=inv;visibleCollapsed+=degenerate;}
                    if(inv+degenerate>0)issues[a.id]=new object[]{inv,degenerate,a.opacity};
                    if(saveXYZ.Contains(a.id))anchors[a.id]=a.xy;
                    if(!cfg.summary){
                        double x0=a.xy[0],y0=a.xy[1],x1=x0,y1=y0;
                        for(int j=2;j<a.xy.Length;j+=2){
                            x0=Math.Min(x0,a.xy[j]); y0=Math.Min(y0,a.xy[j+1]);
                            x1=Math.Max(x1,a.xy[j]); y1=Math.Max(y1,a.xy[j+1]);
                        }
                        dims[a.id]=new[]{Math.Round(x0,4),Math.Round(y0,4),Math.Round(x1-x0,4),Math.Round(y1-y0,4)};
                        layers[a.id]=order[a.index];
                        centers[a.id]=new[]{Math.Round(a.sx,4),Math.Round(a.sy,4)};opacity[a.id]=a.opacity;
                    }
                }
                if(flips+collapsed>0)badFrames++;
                if(visibleFlips+visibleCollapsed>0)visibleBadFrames++;
                peakFlips=Math.Max(peakFlips,flips);peakVisibleFlips=Math.Max(peakVisibleFlips,visibleFlips);peakCollapsed=Math.Max(peakCollapsed,collapsed);
                var parameters=index.ToDictionary(pair=>pair.Key,pair=>values[pair.Value]);
                if(movie!=null&&(cfg.video||capture.Contains(f)))Draw(f,all,sorted,cx,cy,height,movie);
                if(double.IsInfinity(minShown))minShown=0;
                if(double.IsInfinity(minRatio))minRatio=0;
                data.WriteLine(json.Serialize(new{f,cx,cy,height,flips,collapsed,visibleFlips,visibleCollapsed,visible,minRatio,minMesh,minShown,minShownMesh,issues,centers,dims,layers,opacity,anchors,parameters}));
                if(++f%120==0){data.Flush();Console.Error.WriteLine("{0}/{1}  {2:F1} fps",f,inputs.Count,f/watch.Elapsed.TotalSeconds);}
            }
        }
        r["frames"]=f;r["seconds"]=watch.Elapsed.TotalSeconds;
        r["health"]=new{badFrames,visibleBadFrames,peakFlips,peakVisibleFlips,peakCollapsed};
        Console.Error.WriteLine(json.Serialize(r["health"]));
    }
    static int Main(string[] args){
        Console.InputEncoding=new UTF8Encoding(false);if(args.Length!=1)return 2;
        cfg=json.Deserialize<Request>(File.ReadAllText(args[0])); W=cfg.width*cfg.ssaa;H=cfg.height*cfg.ssaa;
        omit=new HashSet<string>(cfg.hide);include=new HashSet<string>(cfg.show);saveXYZ=new HashSet<string>(cfg.anchors);
        capture=new HashSet<int>(cfg.frames);
        tex=new int[cfg.tex.Length];
        string input=cfg.moc;
        string report=cfg.prefix+".json";var raw=IntPtr.Zero;var modelMem=IntPtr.Zero;
        int code=1;r["ok"]=false;r["input"]=input;r["poses"]=cfg.poses;r["mode"]=cfg.video||capture.Count>0?"render":"measure";
        try{
            Local(input);Local(lib);
            var info=new FileInfo(input);Check(info.Exists&&info.Length>=128&&info.Length<=Int32.MaxValue-64,"Missing or invalid local moc3");
            var buf=File.ReadAllBytes(input);Check(Encoding.ASCII.GetString(buf,0,4)=="MOC3","Invalid MOC3 header");
            string digest=Digest(buf);r["sha256"]=digest;
            var coreHash=Digest(File.ReadAllBytes(lib));r["coreSha256"]=coreHash;
            Check(coreHash==expectedCore,"Cubism Core does not match validated build");
            r["size"]=buf.Length;r["mocVersionByte"]=buf[4];
            uint coreVersion=csmGetVersion();r["coreVersion"]=(coreVersion>>24)+"."+((coreVersion>>16)&255)+"."+(coreVersion&65535);
            raw=Marshal.AllocHGlobal(checked(buf.Length+63));var ptr=Aligned(raw);
            Marshal.Copy(buf,0,ptr,buf.Length);
            bool ok=csmHasMocConsistency(ptr,(uint)buf.Length)!=0;r["consistent"]=ok;Check(ok,"Consistency failed");
            Marshal.Copy(buf,0,ptr,buf.Length);
            var moc=csmReviveMocInPlace(ptr,(uint)buf.Length);r["revived"]=moc!=IntPtr.Zero;Check(moc!=IntPtr.Zero,"Revive failed");
            uint bytes=csmGetSizeofModel(moc);r["modelBytes"]=bytes;Check(bytes>0&&bytes<Int32.MaxValue-64,"Invalid model size");
            modelMem=Marshal.AllocHGlobal(checked((int)bytes+63));var m=csmInitializeModelInPlace(moc,Aligned(modelMem),bytes);
            r["initialized"]=m!=IntPtr.Zero;Check(m!=IntPtr.Zero,"Initialization failed");
            Probe(m);r["ok"]=true;code=0;
            Console.Error.WriteLine("Frames: "+r["frames"]);
        }catch(Exception e){r["error"]=e.Message;Console.Error.WriteLine(e.ToString());}
        finally{
            if(raw!=IntPtr.Zero)Marshal.FreeHGlobal(raw);
            if(modelMem!=IntPtr.Zero)Marshal.FreeHGlobal(modelMem);
            Local(report);Directory.CreateDirectory(Path.GetDirectoryName(report));
            var serializer=new JavaScriptSerializer();serializer.MaxJsonLength=268435456;
            File.WriteAllText(report,serializer.Serialize(r),new UTF8Encoding(false));
        }
        return code;
    }
}








