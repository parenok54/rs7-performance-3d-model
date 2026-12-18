// Drive the timeline from the viewer's scroll position, including when scrubbing backwards.
function createCinema({light, reduced, highlight}) {
  const picker = document.getElementById('motionMode');
  const buttons = picker.querySelectorAll('button');
  const rig = {};
  const timeline = window.gsap?.timeline({paused:true});
  // Time, orbit (degrees), horizontal radius, eye height, aim XYZ, softbox angle.
  // Cross the rear at speed, then track along the near wheels into Overview.
  const shots = [
    [0,    46, 7.85, 1.26,  0,   .64, 0,    .23],
    [.12,  86, 8.65,  .91,  0,   .68, 0,    .52],
    [.25, 149, 6.85, 1.34, -.72, .78, 0,    .79],
    [.33, 104, 9.65, 4.05, -.24, .82, 0,    .54],
    [.43,  53,10.65, 6.85,  0,   .92, 0,    .29],
    [.5,   21,10.95, 5.14,  .26, .88, 0,    .19],
    [.6,  -84, 9.05, 1.05,  .35, .74, 0,    .66],
    [.69,-169, 8.27,  .78,  .93, .72, 0,    .49],
    [.76,-256, 6.25,  .85,  .65, .62, .38,  .26],
    [.8, -308, 3.22,  .61, 1.44, .43, .84,  .37],
    [.88,-267, 3.32,  .55,-1.35, .43, .84,  .68],
    [1,  -272, 8.4,  1.7,   0,   .60, 0,    .35]
  ];
  for (let i=0; i<shots.length; i++) {
    const [at,angle,radius,y,x,aimY,z,bank] = shots[i];
    const pose = {angle,radius,y,x,aimY,z,bank};
    if (!i) Object.assign(rig,pose);
    else {
      const start = shots[i-1][0];
      timeline?.to(rig,{...pose,duration:at-start,ease:'sine.inOut'},start);
    }
  }

  let selected = new URLSearchParams(location.search).get('motion') !== 'classic';
  let scroll = null, Lenis;
  const enabled = () => selected && !reduced.matches && !!timeline;
  function sync() {
    buttons.forEach(button=>{
      button.disabled = !timeline || reduced.matches;
      button.setAttribute('aria-pressed',String((button.value==='cinema')===enabled()));
    });
    if (enabled() && !light && Lenis && !scroll) {
      scroll = new Lenis({
        autoRaf:false, lerp:.105, smoothWheel:true, syncTouch:false,
        prevent:node=>node.tagName==='DIALOG'
      });
    } else if (!enabled() && scroll) {
      scroll.destroy();
      scroll = null;
    }
  }
  for(const button of buttons)button.onclick=()=>{
    selected=button.value==='cinema';
    const url=new URL(location.href);
    url.searchParams.set('motion',button.value);
    history.replaceState(null,'',url);
    sync();
    picker.closest('dialog').close();
  };
  reduced.addEventListener('change',sync);
  sync();
  if (!light && timeline) {
    import('./vendor/lenis.js').then(module=>{
      Lenis=module.default;
      sync();
    }).catch(error=>console.warn('Using native scrolling',error));
  }
  return {
    tick(now,blocked) {
      if(!scroll)return;
      if(blocked) {
        if(scroll.isScrolling)scroll.reset();
        return;
      }
      scroll.raf(now);
    },
    visit(top) {
      if(!scroll)return false;
      scroll.resize();
      scroll.scrollTo(top,{duration:1.25,easing:t=>.5-.5*Math.cos(Math.PI*t)});
      return true;
    },
    follow(cur,target,dt) {
      if(!enabled())return cur+(target-cur)*Math.min(1,dt*4.5);
      // Lenis already interpolates wheel events. Keep only brief damping for native gestures.
      return cur+(target-cur)*(1-Math.exp(-dt*(scroll?24:10)));
    },
    camera(p,eye,aim) {
      highlight.value=-1;
      if(!enabled())return false;
      timeline.progress(p,true);
      const angle=rig.angle*Math.PI/180;
      aim.set(rig.x,rig.aimY,rig.z);
      eye.set(rig.x+Math.cos(angle)*rig.radius,rig.y,rig.z+Math.sin(angle)*rig.radius);
      highlight.value=rig.bank;
      return true;
    }
  };
}
