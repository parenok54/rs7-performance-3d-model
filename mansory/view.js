'use strict';
// Local viewer for the packed float attributes and uint32 indices from build.py.
const canvas=document.querySelector('canvas'), gl=canvas.getContext('webgl2',{antialias:true});
const statusText=document.querySelector('#msg'), zoom=document.querySelector('#zoom'), maps=document.querySelector('#maps');
const vs=`#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 uv;
uniform mat4 model;
uniform vec3 eye,right,up;
uniform vec2 lens;
uniform bool ground;
out vec3 n,p;
out vec2 tex;
void main(){
  vec3 world=(model*vec4(point,1.)).xyz;
  if(ground)world=vec3((gl_VertexID==1?30.:-10.),-.026,(gl_VertexID==2?30.:-10.));
  p=world; n=transpose(inverse(mat3(model)))*normal; tex=uv;
  vec3 d=world-vec3(0.,.65,-.08);
  float z=9.-dot(eye,d);
  gl_Position=vec4(vec2(dot(d,right),dot(d,up))*lens,1.01*z-.41,z);
}`;
const fs=`#version 300 es
precision highp float;
in vec3 n,p;
in vec2 tex;
out vec4 frag;
uniform vec3 eye,emission;
uniform vec4 base;
uniform vec2 surface;
uniform sampler2D albedo;
uniform bool textured,ground,mask;
float band(float x,float center,float width,float softness){
 return 1.-smoothstep(width,width+softness,abs(x-center));
}
void main(){
 if(ground){
   float d=length(vec2(p.x/1.06,(p.z+.08)/2.55));
   float shade=.28*exp(-d*d)+.51*(1.-smoothstep(.64,1.14,d));
   shade+=.62*exp(-32.*dot(abs(p.xz)-vec2(.81,1.4),abs(p.xz)-vec2(.81,1.4)));
   frag=vec4(.035,.04,.05,min(.95,shade));return;
 }
 vec4 t=textured?texture(albedo,tex):vec4(1.);
 if(mask && t.a<.4) discard;
 vec3 color=base.rgb*pow(t.rgb,vec3(2.2));
 vec3 V=normalize(eye*9.+vec3(0.,.65,-.08)-p);
 vec3 N=normalize(n);if(dot(N,V)<0.) N=-N;
 vec3 R=reflect(-V,N);
 float rough=surface.y, metal=surface.x;
 float s=.018+rough*rough*.36;
 float studio=.08+.38*smoothstep(-.1,.66,R.y)
   +1.45*band(R.y,.64,.07,s)*smoothstep(-.8,.4,R.z)
   +.76*band(R.y,.12,.025,s)*smoothstep(.25,.9,abs(R.x))
   +.9*band(R.z,-.68,.035,s)*smoothstep(.1,.6,R.y)
   +.4*band(R.y,-.52,.12,s);
 float light=.42+.44*N.y+.48*max(0.,dot(N,normalize(vec3(.65,.72,.52))));
 vec3 F=mix(vec3(.045),color,metal);
 F=mix(F,vec3(.86),pow(1.-max(0.,dot(N,V)),5.));
 vec3 c=color*max(.15,light)*(1.-.52*metal)+F*studio*(1.-.64*rough);
 c*=.52+.48*smoothstep(.0,.44,p.y);
 c+=emission;
 frag=vec4(pow(c/(.78+c*.56),vec3(1./2.2)),base.a);
}`;
async function start(){
 if(!gl)throw Error('Требуется WebGL 2');
 const program=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  gl.attachShader(program,sh);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const u={};
 for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
   const key=gl.getActiveUniform(program,i).name;u[key]=gl.getUniformLocation(program,key);
 }
 const response=await fetch('./Mansory.glb',{cache:'no-cache'});
 if(!response.ok)throw Error('Mansory.glb HTTP '+response.status);
 const data=await response.arrayBuffer(), size=new DataView(data).getUint32(12,true);
 const g=JSON.parse(new TextDecoder().decode(new Uint8Array(data,20,size)));
 function bytes(id){
   const v=g.bufferViews[id];return new Uint8Array(data,28+size+v.byteOffset,v.byteLength);
 }
 const textures=await Promise.all(g.images.map(async image=>{
   const bitmap=await createImageBitmap(new Blob([bytes(image.bufferView)],{type:image.mimeType}));
   const id=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,id);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
   gl.generateMipmap(gl.TEXTURE_2D);bitmap.close();return id;
 }));
 const buffers=new Map(),draws=[];
 function bind(id,target){
   const a=g.accessors[id];
   if(!buffers.has(id)){
     const buffer=gl.createBuffer();buffers.set(id,buffer);
     gl.bindBuffer(target,buffer);gl.bufferData(target,bytes(a.bufferView),gl.STATIC_DRAW);
   }else gl.bindBuffer(target,buffers.get(id));
   return a.count;
 }
 for(const node of g.nodes)for(const part of g.meshes[node.mesh].primitives){
   const vao=gl.createVertexArray();gl.bindVertexArray(vao);
   for(const [i,key] of ['POSITION','NORMAL','TEXCOORD_0'].entries()){
     if(!(key in part.attributes))continue;
     bind(part.attributes[key],gl.ARRAY_BUFFER);gl.enableVertexAttribArray(i);
     gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,0,0);
   }
   const count=bind(part.indices,gl.ELEMENT_ARRAY_BUFFER);
   const mat=g.materials[part.material];
   draws.push({vao,count,mat,model:node.matrix,transparent:mat.alphaMode==='BLEND'});
 }
 draws.sort((a,b)=>a.transparent-b.transparent);
 gl.enable(gl.DEPTH_TEST);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 let yaw=Number(new URLSearchParams(location.search).get('yaw')||.79), pitch=.18;
 function draw(){
   const scale=Math.min(2,devicePixelRatio*1.3,Math.sqrt(4600000/(innerWidth*innerHeight)));
   const w=Math.floor(innerWidth*scale),h=Math.floor(innerHeight*scale);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   const x=Math.sin(yaw),z=Math.cos(yaw),c=Math.cos(pitch),s=Math.sin(pitch);
   gl.uniform3f(u.eye,x*c,s,z*c);gl.uniform3f(u.right,z,0,-x);gl.uniform3f(u.up,-x*s,c,-z*s);
   const f=Math.min(w*1.46,h*2.48)*zoom.value/100;
   gl.uniform2f(u.lens,f*2/w,f*2/h);
   gl.bindVertexArray(null);gl.enable(gl.BLEND);gl.depthMask(false);
   gl.uniform1i(u.ground,1);gl.drawArrays(gl.TRIANGLES,0,3);gl.uniform1i(u.ground,0);
   gl.depthMask(true);gl.disable(gl.BLEND);
   for(const item of draws){
     const {vao,count,mat,model,transparent}=item;
     if(transparent){gl.enable(gl.BLEND);gl.depthMask(false);}
     const m=mat.pbrMetallicRoughness;
     gl.uniformMatrix4fv(u.model,false,model);
     gl.uniform4fv(u.base,m.baseColorFactor);gl.uniform3fv(u.emission,mat.emissiveFactor||[0,0,0]);
     gl.uniform2f(u.surface,m.metallicFactor,m.roughnessFactor);
     gl.uniform1i(u.mask,mat.alphaMode==='MASK');
     const tex=m.baseColorTexture;
     gl.uniform1i(u.textured,!!tex&&maps.checked);
     if(tex)gl.bindTexture(gl.TEXTURE_2D,textures[g.textures[tex.index].source]);
     gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
   }
   gl.depthMask(true);
   if(gl.getError()!==gl.NO_ERROR)throw Error('Ошибка отрисовки WebGL');
 }
 let pending=false;
 function update(){if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;draw()})}}
 canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
 canvas.onpointermove=e=>{
   if(!canvas.hasPointerCapture(e.pointerId))return;
   yaw-=e.movementX*.009;pitch=Math.max(.035,Math.min(1.42,pitch+e.movementY*.008));update();
 };
 canvas.onwheel=e=>{zoom.value=Number(zoom.value)-e.deltaY*.06;update()};
 for(const button of document.querySelectorAll('button'))button.onclick=()=>{yaw=+button.dataset.yaw;pitch=.18;update()};
 zoom.oninput=maps.onchange=window.onresize=update;
 draw();statusText.hidden=true;
}
start().catch(error=>{statusText.textContent=error.message;console.error(error)});
