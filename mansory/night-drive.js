'use strict';
// Leaves Overview through the driver's door, then hands over to night-drive/ in
// the same tab. The last frame here is a dark cabin seen from the driver's seat;
// the game opens on that same seat, so the two pages read as one shot.
function createNightDrive({T,camera,overview,reduced,sound,begin}) {
  const buttons=[...document.querySelectorAll('.nightDrive')];
  const page='night-drive/?from=studio';
  const shade=document.createElement('div');
  shade.id='nightShade';
  document.body.appendChild(shade);

  // Fetch the game while the visitor looks around the car, so it opens from cache.
  const files=['','main.js','world.js','track.js','physics.js','sound.js','post.js','i18n.js','signal.js',
    'rs7.glb','cabin.glb','t_road.webp','t_roadN.webp','t_roadR.webp','t_snowN.webp','t_branch.webp','t_grass.webp','snd/start.wav'];
  let warmed=false,idle=0;
  async function warm() {
    if(warmed || navigator.connection?.saveData)return;
    warmed=true;
    for(const file of files) {
      if(leaving)return;
      try {
        const response=await fetch('night-drive/'+file,{priority:'low'});
        await response.arrayBuffer();
      } catch { return; }
    }
  }

  // Car space: +X forward, -Z is the driver's side, metres.
  const beside=new T.Vector3(-.30,1.34,-2.75), sill=new T.Vector3(.10,1.17,-1.02), seat=new T.Vector3(-.13,1.125,-.372);
  const intoSeat=new T.Vector3(.30,.90,-.36), ahead=new T.Vector3(4,.815,-.372);
  const path=new T.CatmullRomCurve3([beside,sill,seat],false,'centripetal');
  const from=new T.Vector3(), aimFrom=new T.Vector3(), aim=new T.Vector3();
  const ease=(a,b,t)=>T.MathUtils.smootherstep(t,a,b);
  let leaving=false,clock=0,started=0,fov=0,gone=false,context=null;

  function thud(when,low,level) {
    if(sound().muted)return;
    try {
      context??=new (window.AudioContext||window.webkitAudioContext)();
      const t=context.currentTime+when, gain=context.createGain(), tone=context.createOscillator();
      const noise=context.createBufferSource(), buffer=context.createBuffer(1,4800,context.sampleRate), data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/700);
      const filter=context.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=low*9;
      noise.buffer=buffer;
      tone.frequency.setValueAtTime(low*1.7,t);tone.frequency.exponentialRampToValueAtTime(low*.6,t+.16);
      gain.gain.setValueAtTime(level*sound().level,t);gain.gain.exponentialRampToValueAtTime(.0001,t+.26);
      tone.connect(gain);noise.connect(filter).connect(gain);gain.connect(context.destination);
      tone.start(t);tone.stop(t+.3);noise.start(t);
    } catch {}
  }

  function leave() {
    if(gone)return;
    gone=true;
    const {muted,level}=sound();
    try { sessionStorage.setItem('rs7.night',JSON.stringify({muted,level})); } catch {}
    // The browser's Back button should land on Overview, not on the intro.
    const back=new URL(location.href);
    back.searchParams.set('part','overview');
    history.replaceState(null,'',back);
    location.href=page;
  }
  function start() {
    if(leaving || !begin())return;
    leaving=true;clock=0;started=performance.now();
    document.documentElement.classList.add('leaving');
    if(reduced.matches){shade.style.opacity=1;setTimeout(leave,500);return}
    for(const key of Object.keys(overview.open))overview.open[key]=key==='doorFL';
    thud(.05,170,.16);
    thud(3.62,74,.85);
    // A hidden or throttled tab stops drawing. Never strand the visitor here.
    setTimeout(()=>{shade.style.opacity=1;setTimeout(leave,500)},7000);
  }
  buttons.forEach(button=>button.onclick=start);

  const LAND=1.35, SIT=3.35, DARK=4.15;
  function pose(eye,look,dt) {
    if(!leaving || reduced.matches)return;
    if(!clock){from.copy(eye);aimFrom.copy(look);fov=camera.fov}
    clock+=dt;
    if(clock<LAND) {
      // Swing round the car, never through it.
      const k=ease(0,LAND,clock);
      const a0=Math.atan2(from.z,from.x), a1=Math.atan2(beside.z,beside.x);
      const turn=Math.atan2(Math.sin(a1-a0),Math.cos(a1-a0));
      const angle=a0+turn*k, r0=Math.hypot(from.x,from.z), r1=Math.hypot(beside.x,beside.z);
      const radius=T.MathUtils.lerp(r0,r1,k*k);
      eye.set(Math.cos(angle)*radius,T.MathUtils.lerp(from.y,beside.y,k),Math.sin(angle)*radius);
      look.lerpVectors(aimFrom,intoSeat,k);
    } else {
      path.getPoint(ease(LAND,SIT,clock),eye);
      look.lerpVectors(intoSeat,ahead,ease(LAND+.55,SIT,clock));
    }
    camera.fov=T.MathUtils.lerp(fov,camera.aspect<1?70:56,ease(LAND,SIT,clock));
    camera.updateProjectionMatrix();
    if(clock>2.75)overview.open.doorFL=false;
    shade.style.opacity=ease(DARK-.55,DARK,clock);
    if(clock>DARK+.12)leave();
  }
  return {
    pose,
    get active(){return leaving},
    // Studio lights go down once the driver is seated.
    get light(){return leaving && !reduced.matches ? 1-.94*ease(2.6,3.8,clock) : 1},
    tick(inOverview,dt) {
      if(!inOverview || leaving){idle=0;return}
      idle+=dt;
      if(idle>1.2)warm();
    }
  };
}
// One 3D scene at a time: hand the graphics memory back as soon as the page is left.
function releaseStudio(renderer) {
  addEventListener('pagehide',()=>{ if(document.documentElement.classList.contains('leaving'))renderer.forceContextLoss(); });
  addEventListener('pageshow',event=>{ if(event.persisted && renderer.getContext().isContextLost())location.reload(); });
}
