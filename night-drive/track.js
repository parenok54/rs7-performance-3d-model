export const DS=3,SOFT=4.7;
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const h2=(x,y,s)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,2147483647);n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
export function noise(x,y,s=1){const xi=Math.floor(x),yi=Math.floor(y),fx=x-xi,fy=y-yi,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);return lerp(lerp(h2(xi,yi,s),h2(xi+1,yi,s),u),lerp(h2(xi,yi+1,s),h2(xi+1,yi+1,s),u),v)*2-1}
export const START=60;
// Road: heading always stays within +-1.25 rad of "north", so z only decreases and the road never crosses itself.
export class Track{
 constructor(seed){this.seed=seed;this.r=rng(seed);this.x=[0];this.y=[0];this.z=[0];this.h=[0];this.k=[0];this.corners=[];this.cuts=new Map();this.plan=[];this.planS=0;this.ph=[this.r()*6,this.r()*6,this.r()*6,this.r()*6];this.push(0,START+45);this.gen(600)}
 push(k,len,c){this.plan.push({k,s0:this.planS,s1:this.planS+len,c});this.planS+=len}
 more(){const r=this.r;let h=this.planH||0;
  this.push(0,18+r()*r()*110);
  const hard=clamp(this.planS/4000,0,1);let R=r()<.46*hard?28+r()*20:lerp(72,50,Math.min(1,hard*2))+r()*95;let ang=R<48?.7+r()*1.1:.35+r()*.75;let dir=r()<.5?-1:1;
  if(Math.abs(h+dir*ang)>1.25)dir=-dir;if(Math.abs(h+dir*ang)>1.25)ang=1.25-Math.abs(h)*(Math.sign(h)===dir?1:-1);
  const len=ang*R+10,c={s0:this.planS,s1:this.planS+len,dir,R,ang};this.push(dir/R,len,c);this.corners.push(c);this.planH=h+dir*ang}
 gen(S){while(this.planS<S+60)this.more();
  while((this.x.length-1)*DS<S){const i=this.x.length-1,s=i*DS;while(this.plan.length>1&&this.plan[0].s1<=s)this.plan.shift();const p=this.plan[0];
   const e=p.k?Math.min(1,(s-p.s0)/10,(p.s1-s)/10):0,k=p.k*Math.max(0,e),h=this.h[i]+k*DS,hm=(this.h[i]+h)/2;
   this.x.push(this.x[i]+Math.sin(hm)*DS);this.z.push(this.z[i]-Math.cos(hm)*DS);this.h.push(h);this.k.push(k);this.y.push(this.y[i]+this.grade(s)*DS)}}
 grade(s){const e=smooth(40,160,s);return e*(.034+.03*Math.sin(s/95+this.ph[0])+.022*Math.sin(s/41+this.ph[1]))}
 // level ground for a yurt every 230 m
 pad(j){return(this.pc??=[])[j]??=this.pad_(j)}
 pad_(j){const q=rng(this.seed+j*977);q();return{s:44+j*230+(j?q()*60:0),d:j?(q()<.5?-1:1)*(16+q()*4):-13.5}}
 // street lamps, some of them dead
 lamp(j){return(this.lc??=[])[j]??=this.lamp_(j)}
 lamp_(j){const q=rng(this.seed*3+j*1531);q();return j?{s:92+j*98+q()*34,d:q()<.5?-1:1,warm:q()<.5,off:q()<.2}:{s:67,d:1,warm:false,off:false}}
 side(s){return Math.tanh(3*(Math.sin(s/210+this.ph[2])+.5*Math.sin(s/83+this.ph[3])))}
 // weather and road events, the same for everyone who has the code
 event(j){return(this.ec??=[])[j]??=this.event_(j)}
 event_(j){const q=rng(this.seed*7+j*2971);q();const a=['snow','drift','dark','storm'],o=this.seed>>>3&3;return{j,type:a[(j*(o&1?3:1)+(o>>1)*2)%4],s0:START+330+j*560+q()*70,s1:START+330+j*560+380+q()*60}}
 eventAt(s){const j=Math.floor((s-START-330)/560);for(const i of[j,j-1])if(i>=0){const e=this.event(i);if(s>=e.s0&&s<e.s1)return e}return null}
 // wind-blown drifts lying across part of the road
 drift(d,s){const i0=Math.floor(s/38);let h=0;for(let i=i0-1;i<=i0+1;i++){const q=(this.dc??=[])[i]??=this.drift_(i);if(!q)continue;const u=(s-q.s-(d-q.d)*q.k)/q.l,a=(d-q.d)/q.w;if(Math.abs(u)>1||Math.abs(a)>1)continue;h=Math.max(h,q.h*(u<0?(1-u*u)**1.5:(1-u*u)**2)*(1-a*a)*(1+.18*noise(d*1.3,s*1.3,9)))}return h}
 drift_(i){if(i<0)return 0;const q=rng(this.seed*11+i*4099);q();const s=i*38+q()*30,e=this.eventAt(s);if(!e||(e.type!=='drift'&&!(e.type==='storm'&&q()<.5)))return 0;return{s,d:(q()<.5?-1:1)*(1.2+q()*2.6),w:2.4+q()*1.6,l:1.7+q()*1.3,h:.60+q()*.36,k:(q()-.5)*.8}}
 // how far the bank has already been shoved aside, by half-metre steps along the road
 reach(s,d){return this.cuts.get(Math.round(s*2)*2+(d>0?1:0))||SOFT}
 shove(s,d,a){const k=Math.round(s*2)*2+(d>0?1:0),c=this.cuts.get(k)||SOFT,v=Math.abs(d);if(v>c)this.cuts.set(k,c+(v-c)*a)}
 at(s){const f=clamp(s/DS,0,this.x.length-1.001),i=Math.floor(f),t=f-i,L=a=>lerp(a[i],a[i+1],t);return{x:L(this.x),y:L(this.y),z:L(this.z),h:L(this.h),k:L(this.k)}}
 // nearest point search between indices lo..hi
 near(x,z,lo,hi,step=1){let b=1e9,bi=lo;for(let i=lo;i<=hi;i+=step){const dx=x-this.x[i],dz=z-this.z[i],q=dx*dx+dz*dz;if(q<b){b=q;bi=i}}if(step>1)return this.near(x,z,Math.max(0,bi-step),Math.min(this.x.length-1,bi+step),1);
  const h=this.h[bi],dx=x-this.x[bi],dz=z-this.z[bi],al=clamp(dx*Math.sin(h)-dz*Math.cos(h),-DS,DS),s=clamp(bi*DS+al,0,(this.x.length-2)*DS),p=this.at(s);const ex=x-p.x,ez=z-p.z;p.s=s;p.d=ex*Math.cos(p.h)+ez*Math.sin(p.h);p.D=Math.hypot(ex,ez);return p}
 idxZ(z){let a=0,b=this.z.length-1;while(a<b){const m=(a+b)>>1;if(this.z[m]>z)a=m+1;else b=m}return a}
 height(x,z){const lo=this.idxZ(z+130),hi=Math.max(lo+1,this.idxZ(z-130)),p=this.near(x,z,lo,hi,4),u=Math.max(0,p.D-8.5);
  if(u<=0)return{y:p.y-.7,u:0,s:p.s,d:p.d,m:0};
  const m=this.side(p.s)*Math.sign(p.d),t=(m+1)/2,up=u*.62+Math.max(0,u-45)*.35,dn=-46*(1-Math.exp(-u/62)),n=noise(x/34,z/34,this.seed)*.65+noise(x/11,z/11,this.seed+5)*.24+noise(x/4.7,z/4.7,this.seed+9)*.09;
  let y=p.y-.7+lerp(dn,up,t)+n*9*Math.min(1,u/26),pad=0;for(const j of[Math.floor((p.s-44)/230),Math.floor((p.s-44)/230)+1]){if(j<0)continue;const q=this.pad(j),w=1-smooth(5,11,Math.hypot(p.s-q.s,p.d-q.d));if(w>0){y=lerp(y,p.y+.1,w);pad=1}}
  return{y,pad,u,s:p.s,d:p.d,m}}
}
// road cross-section, d = lateral offset in metres
// height of the ploughed bank above the road at lateral offset d
export function bank(d,s,seed){const a=Math.abs(d);let i=0;while(i<BK.length-2&&BK[i+1][0]<a)i++;const t=clamp((a-BK[i][0])/(BK[i+1][0]-BK[i][0]),0,1),u=t*t*(3-2*t),k=smooth(4.7,5.8,a)*smooth(8.6,7.6,a),sd=d<0?seed+31:seed+57;return lerp(BK[i][1],BK[i+1][1],u)+k*(noise(s/7,a*.35,sd)*.26+noise(s/1.9,a*1.1,sd+3)*.13+noise(s/.8,a*2.4,sd+7)*.05)}
const BK=[[0,.04],[3,0],[4.5,.05],[5.2,.42],[5.9,.86],[6.6,1.02],[7.4,.86],[8.7,-1]];
export const HALF_W=.97,FRONT=2.32,REAR=2.40;
export const PROF=[[-8.6,-1],[-7.2,.9],[-6.2,.95],[-5.3,.5],[-4.6,.08],[-3,.0],[-1.5,.03],[0,.05],[1.5,.03],[3,0],[4.6,.08],[5.3,.5],[6.2,.95],[7.2,.9],[8.6,-1]];
