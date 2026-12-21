// Loaded only by the desktop WebGL 2 renderer. Three.js r128 example passes
// are kept locally so a blocked third-party request cannot break the scene.
import '../test/vendor/Pass.js';
import '../test/vendor/SMAAShader.js';
import '../test/vendor/SMAAPass.js';

const T = window.THREE;
const vertexShader = `
varying vec2 coord;
void main() {
  coord = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}`;

const bloom = `
varying vec2 coord;
uniform sampler2D source;
uniform vec2 stepUV;
uniform bool extract;
vec3 tap(float offset) {
  vec3 c = texture2D(source,coord + stepUV * offset).rgb;
  float bright = max(c.r,max(c.g,c.b));
  return extract ? c * smoothstep(.77,.98,bright) : c;
}
void main() {
  vec3 glow = tap(0.)*.24 + (tap(-1.4)+tap(1.4))*.25
    + (tap(-3.4)+tap(3.4))*.10 + (tap(-5.4)+tap(5.4))*.03;
  gl_FragColor = vec4(glow,1.);
}`;

const composite = `
varying vec2 coord;
uniform sampler2D imageMap, depthMap, glowMap;
uniform mat4 invProjection, projection, eyeToWorld;
uniform vec2 pixel;
uniform float focus, floorStrength, aperture;
uniform bool ultra;

vec3 atPoint(vec2 p) {
  vec4 v = invProjection * vec4(p*2.-1., texture2D(depthMap,p).r*2.-1., 1.);
  return v.xyz / v.w;
}

// Only trace the planar floor. Keep the soft proxy at screen edges and misses.
vec3 mirror(vec3 pos) {
  vec3 normal = vec3(eyeToWorld[0].y,eyeToWorld[1].y,eyeToWorld[2].y);
  vec3 ray = reflect(normalize(pos),normal);
  float previous = 0., previousT=0.;
  for(int i=1;i<=24;i++) {
    float t = float(i)*(.044+.006*float(i));
    vec3 probe = pos+ray*t;
    vec4 clip = projection*vec4(probe,1.);
    vec2 uv = .5+.5*clip.xy/clip.w;
    if(min(uv.x,uv.y)<.002 || max(uv.x,uv.y)>.998) break;
    float delta = atPoint(uv).z-probe.z;
    if(delta>0. && previous<0.) {
      float low=previousT, high=t;
      for(int j=0;j<4;j++) {
        float mid=(low+high)*.5;
        vec3 point=pos+ray*mid;
        vec4 q=projection*vec4(point,1.);
        uv=.5+.5*q.xy/q.w;
        delta=atPoint(uv).z-point.z;
        if(delta>0.) high=mid;
        else low=mid;
      }
      if(abs(delta)>.085) break;
      float edge = min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
      vec2 blur = pixel*(2.+t);
      return .5*(texture2D(imageMap,uv+blur).rgb+texture2D(imageMap,uv-blur).rgb)
        *smoothstep(0.,.09,edge)*(1.-smoothstep(1.,4.6,t));
    }
    previous=delta; previousT=t;
  }
  return vec3(0.);
}

void main() {
  vec3 pos = atPoint(coord);
  vec3 n = normalize(cross(dFdx(pos),dFdy(pos)));
  // A resolved depth pixel represents just one surface. Don't use a normal
  // reconstructed across a silhouette to darken the blended colour there.
  float continuity = 1.-smoothstep(.018,.085,fwidth(pos.z));
  vec3 c = texture2D(imageMap,coord).rgb;
  vec3 world = (eyeToWorld*vec4(pos,1.)).xyz;
  if(-pos.z<15.) {
    // Estimate occlusion from neighbouring surfaces in view space.
    float ao=0.;
    vec2 dir=vec2(1.,0.);
    float radius=clamp(.04*projection[1][1]/max(.1,-pos.z),.003,.027);
    for(int i=0;i<8;i++) {
      vec3 d=atPoint(coord+dir*radius*vec2(projection[0][0]/projection[1][1],1.)*(.25+.1*float(i)))-pos;
      float dist=max(length(d),.0001);
      ao+=max(0.,dot(n,d)/dist-.14)*(1.-smoothstep(.015,.19,dist));
      dir=mat2(-.737,.676,-.676,-.737)*dir;
    }
    c*=1.-continuity*min(.32,ao*.093);
  }
  if(ultra && floorStrength>0. && abs(world.y)<.003 && length(world.xz)<5.5)
    c+=mirror(pos)*floorStrength*.125;
  // Blur distant studio elements in component shots, never the controls.
  float coc = aperture*smoothstep(.55,2.8,-pos.z-focus);
  if(coc>.01) {
    vec2 r = pixel*coc*3.;
    vec3 b = texture2D(imageMap,coord+r).rgb + texture2D(imageMap,coord-r).rgb;
    r.y=-r.y;
    b += texture2D(imageMap,coord+r).rgb + texture2D(imageMap,coord-r).rgb;
    c=mix(c,b*.25,.76*coc);
  }
  gl_FragColor=vec4(c+.25*texture2D(glowMap,coord).rgb*(1.-c),1.);
}`;

export const msaaBudget = 2500000;
export function createEffects(renderer,camera,report) {
  const gl=renderer.getContext();
  const supports4 = format => gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES)?.includes(4);
  let supported=!!T.WebGLMultisampleRenderTarget && supports4(gl.RGBA8) && supports4(gl.DEPTH_COMPONENT24);
  let requested=false, frame=null;
  const target = () => new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const horizontal=target(), vertical=target(), final=target();
  const smaa = new T.SMAAPass(1,1);
  smaa.renderToScreen=true;
  const quad = new T.FullScreenQuad(null);
  const shader = (fragmentShader, values) => new T.ShaderMaterial({
    vertexShader,fragmentShader,depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value}]))
  });
  const blur = shader(bloom,{source:null,stepUV:new T.Vector2(),extract:true});
  const finish = shader(composite,{
    imageMap:null, depthMap:null, glowMap:vertical.texture,
    projection:camera.projectionMatrix,invProjection:camera.projectionMatrixInverse,
    eyeToWorld:camera.matrixWorld,pixel:new T.Vector2(),focus:0,aperture:0,floorStrength:0,ultra:false
  });
  function pass(material,output) {
    quad.material=material;
    renderer.setRenderTarget(output);
    quad.render(renderer);
  }
  function release() {
    if (!frame) return;
    renderer.setRenderTarget(null);
    frame.dispose();
    frame=null;
  }
  function draw(renderScene,ultra,focus,detail,floorStrength) {
    const {width:w,height:h}=renderer.domElement;
    const multi=requested && supported && w*h<=msaaBudget;
    const changed=!frame || frame.width!==w || frame.height!==h ||
      !!frame.isWebGLMultisampleRenderTarget!==multi;
    if(changed) {
      release();
      frame=multi ? new T.WebGLMultisampleRenderTarget(w,h) : new T.WebGLRenderTarget(w,h);
      if(multi) frame.samples=4;
      // r128 resolves both buffers at renderer.render(). UnsignedInt selects
      // matching DEPTH_COMPONENT24 attachments for AO and floor tracing.
      frame.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
      frame.texture.encoding=T.sRGBEncoding;
      finish.uniforms.imageMap.value=frame.texture;
      finish.uniforms.depthMap.value=frame.depthTexture;
      final.setSize(multi?1:w,multi?1:h);
      smaa.setSize(multi?1:w,multi?1:h);
      horizontal.setSize(Math.ceil(w/3),Math.ceil(h/3));
      vertical.setSize(horizontal.width,horizontal.height);
      finish.uniforms.pixel.value.set(1/w,1/h);
    }
    try {
      if (multi && changed) {
        try {
          renderer.setRenderTarget(frame);
          if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE ||
             gl.getParameter(gl.SAMPLES)!==4 || gl.getParameter(gl.DEPTH_BITS)!==24)
            throw Error('Unsupported MSAA framebuffer');
          renderScene();
          if(gl.getError()!==gl.NO_ERROR) throw Error('MSAA render or resolve failed');
        } catch(error) {
          if(gl.isContextLost())return;
          console.warn('Using SMAA',error);
          supported=false;
          release();
          return draw(renderScene,ultra,focus,detail,floorStrength);
        }
      } else {
        renderer.setRenderTarget(frame);
        renderScene();
      }
      if(changed) report(multi,supported);
      const u=blur.uniforms;
      u.source.value=frame.texture;
      u.extract.value=true;
      u.stepUV.value.set(2/w,0);
      pass(blur,horizontal);
      u.source.value=horizontal.texture;
      u.extract.value=false;
      u.stepUV.value.set(0,2/h);
      pass(blur,vertical);
      finish.uniforms.ultra.value=ultra;
      finish.uniforms.focus.value=focus;
      finish.uniforms.aperture.value=ultra && detail ? 1 : 0;
      finish.uniforms.floorStrength.value=floorStrength;
      if(multi) pass(finish,null);
      else {
        pass(finish,final);
        smaa.render(renderer,null,final);
      }
    } finally {
      renderer.setRenderTarget(null);
    }
  }
  draw.requestMSAA=value=>{requested=value;};
  draw.release=release;
  return draw;
}
