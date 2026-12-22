import{clamp,lerp,DS,bank,HALF_W,FRONT,REAR,START,SOFT}from'./track.js';
const OUT=8.1;// nothing goes past the far foot of the bank
const G=9.81,M=2065,IZ=3700,A=1.34,B=1.47,LL=A+B,HC=.52;
// the road starts grippy with driver aids and slowly turns to ice: 0 at the start, 1 after `ramp` metres
export const icy=(s,ramp)=>clamp((s-START-150)/ramp,0,1);
const RAT=[5,3.2,2.14,1.72,1.31,1,.82,.64],FD=3.2,WR=.35;// 8-speed automatic, all-wheel drive 40:60
export class Car{
 constructor(t,s){this.t=t;this.ramp=5000;this.reset(s)}
 reset(s){const p=this.t.at(s);Object.assign(this,{ice:0,fresh:0,gust:0,bump:0,nose:0,x:p.x,y:p.y,z:p.z,h:p.h,vx:0,vy:0,r:0,st:0,ax:0,ay:0,s,d:0,gear:0,rpm:850,thr:0,slip:0,shift:0,hit:0,wheel:0,rev:false,lift:0,roll:0,pitch:0,cin:[0,0,0,0],hc:null})}
 step(dt,inp){const g=G,sp=Math.hypot(this.vx,this.vy);
  const p=this.t.near(this.x,this.z,Math.max(0,Math.floor(this.s/DS)-6),Math.min(this.t.x.length-2,Math.floor(this.s/DS)+8));
  this.s=p.s;this.d=p.d;this.y=p.y;this.hr=p.h;const K=this.ice=icy(p.s,this.ramp),E=1-K,MU=lerp(1.0,.56,K)*(1-.10*this.fresh);this.gradeNow=this.t.grade(p.s);
  // steering: speed-sensitive, plus gentle self-aligning towards the direction of travel
  const base=lerp(.6,lerp(.25,.17,K),clamp(sp/34,0,1)),lim=lerp(base,Math.min(base,Math.atan(LL*MU*G*1.02/Math.max(sp*sp,9))),E),slipA=this.vx>3?Math.atan2(this.vy,this.vx):0;
  const tgt=clamp(inp.steer*lim+clamp(slipA*.62,-.42,.42)*(this.vx>5?1:0),-.68,.68);
  this.st+=clamp(tgt-this.st,-dt*lerp(3.6,2.8,K),dt*lerp(3.6,2.8,K));
  this.thr=lerp(this.thr,inp.gas,1-Math.exp(-dt*9));
  // gearbox
  const wr=Math.abs(this.vx)/WR*9.549*FD;let rp=wr*RAT[this.gear];this.shift=Math.max(0,this.shift-dt);
  if(!this.shift){if(rp>6200&&this.gear<7){this.gear++;this.shift=.13}else if(rp<(this.thr>.5?2700:1500)&&this.gear>0){this.gear--;this.shift=.12}}
  rp=wr*RAT[this.gear];
  const spin=this.thr*clamp(1-sp/16,0,1)*1500;this.rpm+=(clamp(Math.max(rp,850+this.thr*900)+spin*(.4+this.slip),850,6700)-this.rpm)*(1-Math.exp(-dt*(this.shift?9:16)));
  let fx=0;const Nf=M*g*B/LL-this.ax*M*HC/LL,Nr=M*g*A/LL+this.ax*M*HC/LL;
  if(!this.shift)fx+=this.thr*Math.min(10800,330000/Math.max(sp,5));
  let fb=0;this.rev=false;
  if(inp.brake>0){if(this.vx>.6)fb=inp.brake*MU*M*g*.9;else{this.rev=true;fx-=inp.brake*5000*(this.vx>-7?1:0)}}
  const mr=MU*Nr,mf=MU*Nf;let fxr=clamp(fx*.62,-mr*.97,mr*.97),fxf=clamp(fx*.38,-mf*.8,mf*.8);
  const sg=Math.sign(this.vx)||0;fxf-=sg*Math.min(fb*.62,mf*lerp(.62,.86,K));fxr-=sg*Math.min(fb*.38,mr*lerp(.5,.7,K));
  if(inp.hand&&sp>.5)fxr=-sg*mr*.72;
  let fyf=0,fyr=0;const vxa=Math.max(Math.abs(this.vx),2.5);
  const af=Math.atan2(this.vy+A*this.r,vxa)-this.st*(this.vx>=-.2?1:-1),ar=Math.atan2(this.vy-B*this.r,vxa);
  const tyre=(a)=>-Math.sin(1.35*Math.atan(7.5*a));
  fyf=mf*tyre(af)*Math.sqrt(Math.max(.12,1-(fxf/mf)**2));
  fyr=mr*1.05*tyre(ar)*Math.sqrt(Math.max(.16,1-(fxr/mr)**2*.8))*(inp.hand?.42:1);
  // stability aid, fades out with the ice: trims speed the corner can't take and calms the tail
  let aid=0,ayaw=0;if(!inp.hand&&this.vx>5&&E>0){const cap=MU*g*.92/this.vx,want=this.vx*Math.tan(this.st)/LL,ask=Math.abs(want)/cap;aid=E*M*clamp((ask-1)*6,0,1.6);if(aid>0){const lift=1-E*clamp((ask-.95)*3,0,.35);fxf*=fxf>0?lift:1;fxr*=fxr>0?lift:1}
   ayaw=E*IZ*clamp((clamp(want,-cap,cap)-this.r)*5.5,-5,5)}
  // drifts and fresh snow drag on the wheels
  let dh=0;for(let i=0;i<4;i++){const f=i<2?1.4:-1.41,w=i%2?.82:-.82,a=this.h-p.h;dh+=this.t.drift(p.d+Math.sin(a)*f+Math.cos(a)*w,p.s+Math.cos(a)*f-Math.sin(a)*w)}this.bump=dh/4;{const a=this.h-p.h,f=this.vx<0?-REAR:FRONT;this.nose=Math.max(this.t.drift(p.d+Math.sin(a)*f-.7,p.s+f),this.t.drift(p.d+Math.sin(a)*f+.7,p.s+f))}
  const drag=aid+sg*Math.min(1,sp)*M*g*(.022*this.fresh+this.bump)+.42*this.vx*sp+M*g*.016*sg*Math.min(1,sp)+M*g*Math.sin(Math.atan(this.gradeNow))*Math.cos(this.h-p.h);
  // deep snow on the shoulder
  this.hit=0;this.hc=null;let sx=0,sy=0,sr=0,deep=0;const rh=p.h,nX=Math.cos(rh),nZ=Math.sin(rh),cH=Math.cos(this.h),sH=Math.sin(this.h);
  for(let i=0;i<4;i++){const f=i<2?FRONT:-REAR,w=i%2?HALF_W:-HALF_W,cx=this.x+sH*f+cH*w,cz=this.z-cH*f+sH*w,dc=(cx-p.x)*nX+(cz-p.z)*nZ,al=(cx-p.x)*Math.sin(rh)-(cz-p.z)*Math.cos(rh),pen=Math.abs(dc)-this.t.reach(p.s+al,dc);if(pen<=0){this.cin[i]=0;continue}
   const sd=Math.sign(dc),ux=this.vx,uy=this.vy,cvx=ux-w*this.r,cvy=uy+f*this.r,wx=sH*cvx+cH*cvy,wz=-cH*cvx+sH*cvy,vn=(wx*nX+wz*nZ)*sd,q=Math.min(pen,1.15),z_=Math.max(0,Math.abs(dc)-7.2);
   if(pen>.22&&!this.cin[i]){this.cin[i]=1;if(vn>this.hit){this.hit=vn;this.hc=[cx,cz,sd]}}
   const Fn=42000*q*q+clamp(vn,0,5.2)*13000*q+(vn>0?z_*90000:0),cs_=Math.hypot(cvx,cvy)||1,dr=(1500+260*cs_)*q*Math.min(1,cs_);
   let Fx=-(nX*sd)*Fn-wx/cs_*dr,Fz=-(nZ*sd)*Fn-wz/cs_*dr;const fl=sH*Fx-cH*Fz,fs=cH*Fx+sH*Fz;sx+=fl;sy+=fs;sr+=f*fs-w*fl;deep=Math.max(deep,q)}
  const cs=Math.cos(this.st),sn=Math.sin(this.st);
  const ax=(fxr+fxf*cs-fyf*sn-drag+sx)/M,ay=(fyr+fyf*cs+fxf*sn+sy)/M;
  this.vx+=(ax+this.vy*this.r)*dt;this.vy+=(ay-this.vx*this.r)*dt;this.r+=(A*(fyf*cs+fxf*sn)-B*fyr+sr+ayaw)/IZ*dt;this.deep=deep;this.r*=Math.exp(-dt*.5);
  // at walking pace use plain geometry so the car does not jitter
  const lo=1-clamp((sp-1.2)/2.8,0,1);if(lo>0){this.vy*=1-lo*clamp(dt*14,0,1);this.r=lerp(this.r,this.vx*Math.tan(this.st)/LL,lo*clamp(dt*14,0,1))}
  if(!inp.gas&&!inp.brake&&Math.abs(this.vx)<.25){this.vx=0;this.vy=0;this.r=0}
  this.ax=lerp(this.ax,clamp(ax,-8,8),dt*8);this.ay=lerp(this.ay,clamp(ay,-8,8),dt*8);
  this.h+=this.r*dt;const c=Math.cos(this.h),s=Math.sin(this.h);
  let wx=s*this.vx+c*this.vy,wz=-c*this.vx+s*this.vy;this.x+=wx*dt;this.z+=wz*dt;
  // packed core of the bank: corners may not go deeper than this
  this.vy+=this.gust*dt*(sp>4?1:0);
  const c2=Math.cos(this.h),s2=Math.sin(this.h);for(let i=0;i<4;i++){const f=i<2?FRONT:-REAR,w=i%2?HALF_W:-HALF_W,cx=this.x+s2*f+c2*w,cz=this.z-c2*f+s2*w,dc=(cx-p.x)*nX+(cz-p.z)*nZ,ov=Math.abs(dc)-OUT;if(ov<=0)continue;const sd=Math.sign(dc);this.x-=nX*sd*ov;this.z-=nZ*sd*ov;
   // impulse at the corner, so a nose hit turns the car along the road
   const nl=(s2*nX-c2*nZ)*sd,ns=(c2*nX+s2*nZ)*sd,vn=(this.vx-w*this.r)*nl+(this.vy+f*this.r)*ns;if(vn>0){const ar=f*ns-w*nl,J=vn*1.12/(1/M+ar*ar/IZ);this.vx-=J*nl/M;this.vy-=J*ns/M;this.r-=J*ar/IZ}}
  // the snow stays where the body pushed it
  if(Math.abs(p.d)>1.9){const a=1-Math.exp(-dt*7);const T1=(f,w)=>{const rx=s2*f+c2*w,rz=-c2*f+s2*w,d=(this.x+rx-p.x)*nX+(this.z+rz-p.z)*nZ;if(Math.abs(d)>SOFT)this.t.shove(p.s+(this.x+rx-p.x)*Math.sin(rh)-(this.z+rz-p.z)*Math.cos(rh),d,a)};for(let f=-REAR;f<=FRONT+.01;f+=.472){T1(f,HALF_W);T1(f,-HALF_W)}for(const w of[-.5,0,.5]){T1(FRONT,w);T1(-REAR,w)}}
  // wheels climb the compressed snow: lift, roll and pitch of the body
  let hs=[0,0,0,0];for(let i=0;i<4;i++){const f=i<2?1.4:-1.41,w=i%2?.82:-.82,dw=(this.x+s2*f+c2*w-p.x)*nX+(this.z-c2*f+s2*w-p.z)*nZ;hs[i]=Math.abs(dw)>4.5?Math.max(0,bank(dw,p.s+f,this.t.seed))*.22:0}
  const kf=1-Math.exp(-dt*11);this.lift=lerp(this.lift,(hs[0]+hs[1]+hs[2]+hs[3])/4,kf);this.roll=lerp(this.roll,(hs[1]+hs[3]-hs[0]-hs[2])/2/1.64,kf);this.pitch=lerp(this.pitch,(hs[0]+hs[1]-hs[2]-hs[3])/2/2.81,kf);
  if(this.s<8&&this.vx<0){this.vx=0}
  this.slip=clamp((Math.abs(Math.atan2(this.vy-B*this.r,vxa))-.07)*3.2,0,1)*clamp(sp/4,0,1);this.beta=slipA;
  this.wheel=lerp(this.wheel,this.st*7.5,1-Math.exp(-dt*18))}
}
export function autopilot(c,t){const sp=Math.hypot(c.vx,c.vy),la=t.at(c.s+7+sp*.62);let a=Math.atan2(la.x-c.x,-(la.z-c.z))-c.h;a=Math.atan2(Math.sin(a),Math.cos(a));let v=40;for(let q=0;q<90;q+=6){const k=Math.abs(t.at(c.s+q).k);if(k>.002)v=Math.min(v,Math.sqrt(3.6/k+2*3.2*Math.max(0,q-6)))}
 return{steer:clamp(a*2.4,-1,1),gas:sp<v?1:0,brake:sp>v+1.5?.8:0,hand:false}}
