// Scene -> depth-aware picture: soft contact shading, light scattered in the frosty air, sharpening.
import*as T from'three';
const V='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const DEP=`uniform sampler2D tD;uniform vec2 nf;uniform vec4 ip;float dz(vec2 p){float z=texture2D(tD,p).x;return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}vec3 vp(vec2 p,float z){return vec3((p*2.-1.)*ip.xy*z+ip.zw*z,-z);}float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
export class Picture{
 constructor(R){this.R=R;this.q=new T.Mesh(new T.PlaneGeometry(2,2));this.q.frustumCulled=false;this.s=new T.Scene();this.s.add(this.q);this.c=new T.OrthographicCamera(-1,1,1,-1,0,1);this.make(4,4,4);
  this.ao=new T.WebGLRenderTarget(4,4,{type:T.UnsignedByteType,depthBuffer:false});this.ao2=this.ao.clone();
  const U=()=>({tD:{value:null},nf:{value:new T.Vector2(.04,1200)},ip:{value:new T.Vector4()}});
  this.mA=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{...U(),px:{value:new T.Vector2()}},vertexShader:V,fragmentShader:DEP+`varying vec2 u;uniform vec2 px;void main(){float z=dz(u);if(z>90.){gl_FragColor=vec4(1.);return;}vec3 p=vp(u,z);
   vec2 e=px;float l=dz(u-vec2(e.x,0.)),r=dz(u+vec2(e.x,0.)),b=dz(u-vec2(0.,e.y)),t=dz(u+vec2(0.,e.y));vec3 dx=abs(l-z)<abs(r-z)?p-vp(u-vec2(e.x,0.),l):vp(u+vec2(e.x,0.),r)-p,dy=abs(b-z)<abs(t-z)?p-vp(u-vec2(0.,e.y),b):vp(u+vec2(0.,e.y),t)-p;vec3 n=normalize(cross(dx,dy));
   float R=clamp(.05*z+.05,.07,1.1),rs=R/(z*max(ip.x,ip.y))*.5,a0=ign(gl_FragCoord.xy)*6.2832,o=0.;for(int i=0;i<14;i++){float f=(float(i)+.5)/14.,a=a0+float(i)*2.39996;vec2 q=u+vec2(cos(a)*ip.y/ip.x,sin(a))*rs*sqrt(f);float zz=dz(q);vec3 d=vp(q,zz)-p;float dd=dot(d,d);o+=max(0.,dot(n,d)-.012*z*.12-.004)/(sqrt(dd)+.0001)*max(0.,1.-dd/(R*R));}
   gl_FragColor=vec4(vec3(clamp(1.-o/14.*2.3,0.,1.)),1.);}`});
  this.mB=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{...U(),tA:{value:null},d:{value:new T.Vector2()}},vertexShader:V,fragmentShader:DEP+`varying vec2 u;uniform sampler2D tA;uniform vec2 d;void main(){float z=dz(u),s=0.,w=0.;for(int i=-3;i<=3;i++){vec2 q=u+d*float(i);float k=exp(-abs(dz(q)-z)/(z*.03+.01))*(4.-abs(float(i)));s+=texture2D(tA,q).x*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`});
  // first pass of the composer
  this.uni={tC:{value:null},tA:{value:null},...U(),cw:{value:new T.Matrix4()},t:{value:0},on:{value:1},st:{value:1.4},L:{value:[0,1,2,3].map(()=>new T.Vector4())},Lc:{value:[0,1,2,3].map(()=>new T.Color())},hp:{value:new T.Vector3()},hd:{value:new T.Vector3(0,0,-1)},hk:{value:1},tl:{value:new T.Vector3()},tk:{value:1}};
  this.combine={uniforms:this.uni,vertexShader:V,fragmentShader:DEP+`varying vec2 u;uniform sampler2D tC,tA;uniform mat4 cw;uniform float t,on,st,hk,tk;uniform vec4 L[4];uniform vec3 Lc[4],hp,hd,tl;
   float n3(vec3 p){return sin(p.x*.31+t*.22+sin(p.z*.23-t*.1)*1.7)*sin(p.y*.9+p.x*.17-t*.13)*sin(p.z*.27+p.y*.4+t*.09)*.5+.5;}
   float air(vec3 o,vec3 d,float a,float b,vec3 l,float s){vec3 q=o-l;float k=dot(d,q),c=sqrt(max(dot(q,q)-k*k,0.)+s);return(atan((b+k)/c)-atan((a+k)/c))/c;}
   void main(){vec3 k=texture2D(tC,u).rgb;bool ok=k.r>=0.&&k.g>=0.&&k.b>=0.&&k.r<1e4&&k.g<1e4&&k.b<1e4;k=ok?min(k,vec3(9.)):vec3(0.);
    if(on>.5){float z=dz(u);float ao=texture2D(tA,u).x;float lum=dot(k,vec3(.3,.6,.1));k*=mix(ao,1.,smoothstep(.5,2.5,lum)*.6);
     vec3 v=vp(u,z);float D=length(v);vec3 d=normalize(mat3(cw)*v),o=cw[3].xyz;float e=min(D,95.);if(e>st){
      float N=16.,m=min(e,70.),j=ign(gl_FragCoord.xy+fract(t*7.)*61.),s=0.;for(float i=0.;i<16.;i++){float f=(i+j)/N;f*=f;float x=st+(m-st)*f,w=2.*(i+j)/N/N*(m-st);vec3 p=o+d*x,r=p-hp;float rl=length(r),ca=dot(r/max(rl,.01),hd);float c=smoothstep(.80,.985,ca)*.35+smoothstep(.955,.999,ca);s+=c/(1.6+rl*rl*.030)*w*(.45+1.1*n3(p))*exp(-x*.012);}
      k+=vec3(.93,.95,1.)*s*hk*.017;}}
    gl_FragColor=vec4(k,1.);}`}}
 make(w,h,s){this.rt?.dispose();this.rt?.depthTexture?.dispose();this.rt=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:s});this.rt.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)}
 size(w,h,s,on){this.on=on;this.make(w,h,s);const a=Math.max(2,w>>1),b=Math.max(2,h>>1);this.ao.setSize(a,b);this.ao2.setSize(a,b);this.mA.uniforms.px.value.set(1/a,1/b);this.a=a;this.b=b}
 fs(m,t){this.q.material=m;this.R.setRenderTarget(t);this.R.render(this.s,this.c)}
 draw(scene,cam){const R=this.R,U=this.uni;R.setRenderTarget(this.rt);R.clear();R.render(scene,cam);const e=cam.projectionMatrix.elements;for(const m of[this.mA.uniforms,this.mB.uniforms,U]){m.tD.value=this.rt.depthTexture;m.nf.value.set(cam.near,cam.far);m.ip.value.set(1/e[0],1/e[5],e[8]/e[0],e[9]/e[5])}
  if(this.on){const s=R.shadowMap.autoUpdate;R.shadowMap.autoUpdate=false;this.fs(this.mA,this.ao);this.mB.uniforms.tA.value=this.ao.texture;this.mB.uniforms.d.value.set(1/this.a,0);this.fs(this.mB,this.ao2);this.mB.uniforms.tA.value=this.ao2.texture;this.mB.uniforms.d.value.set(0,1/this.b);this.fs(this.mB,this.ao);R.shadowMap.autoUpdate=s}
  U.tC.value=this.rt.texture;U.tA.value=this.ao.texture;U.on.value=this.on?1:0;U.cw.value.copy(cam.matrixWorld);R.setRenderTarget(null)}
}
