// Camera offsets belong to the exploded view only. A picked part can borrow
// the same camera, then return to the user's angle and zoom.
function createXray(T,canvas) {
  const tools=document.getElementById('xrayTools');
  const plus=document.getElementById('xrayIn'), minus=document.getElementById('xrayOut');
  const reset=document.getElementById('xrayReset');
  const toggle=document.getElementById('xrayLabels');
  const offset=new T.Vector3(), angles=new T.Spherical();
  let yaw=0, pitch=0, zoom=1, show=true;
  function setZoom(value){
    zoom=value>2.48 ? 2.5 : Math.max(.75,value);
    minus.disabled=zoom<=.75;
    plus.disabled=zoom>=2.5;
    reset.textContent=Math.round(zoom*100)+'%';
  }
  plus.onclick=()=>setZoom(zoom*1.2);
  minus.onclick=()=>setZoom(zoom/1.2);
  function resetView(){yaw=pitch=0;setZoom(1)}
  reset.onclick=resetView;
  toggle.onclick=()=>{
    show=!show;
    toggle.setAttribute('aria-pressed',String(show));
  };
  function drag(dx,dy){
    yaw-=dx*2*Math.PI/Math.max(320,canvas.clientWidth);
    pitch-=dy*2.4/canvas.clientHeight;
    pitch=T.MathUtils.clamp(pitch,-1.4,1.4);
  }
  function apply(eye,target,blend,enabled){
    if(tools.hidden===enabled)tools.hidden=!enabled;
    if(!blend){
      if(yaw || pitch || zoom!==1)resetView();
      return 1;
    }
    if(yaw || pitch){
      angles.setFromVector3(offset.subVectors(eye,target));
      angles.theta+=yaw*blend;
      angles.phi=T.MathUtils.clamp(angles.phi+pitch*blend,.09,Math.PI/2-.04);
      eye.copy(offset.setFromSpherical(angles)).add(target);
    }
    return 1+(zoom-1)*blend;
  }

  // Project anchors first, then place the actual button rectangles. The red
  // dots stay on their components even when a caption moves to another row.
  const point=new T.Vector3();
  function layout(labels,car,camera,inspection,opacity,panel,interactive){
    const visible=opacity>.01 && (show || inspection);
    const width=canvas.clientWidth,height=canvas.clientHeight;
    const blocked=[], candidates=[];
    if(visible){
      for(const node of [panel,tools,document.querySelector('header'),document.querySelector('.counter'),document.querySelector('.signature')]){
        const rect=node.getBoundingClientRect();
        if(rect.width && rect.height)blocked.push(rect);
      }
    }
    for(const l of labels){
      const {el}=l;
      if(!l.leader && visible){
        l.leader=document.createElement('div');
        l.leader.className='xrayLeader';
        el.before(l.leader);
      }
      if(visible && (!l.closeOnly || inspection===l.area) && (!inspection || inspection===l.area)){
        point.copy(l.a).add(l.part.position).sub(l.part.userData.base).applyMatrix4(car.matrixWorld).project(camera);
        if(Math.abs(point.x)<.98 && Math.abs(point.y)<.98 && Math.abs(point.z)<1){
          const x=(point.x+1)*width/2,y=(1-point.y)*height/2;
          candidates.push({el,leader:l.leader,x,y,w:el.offsetWidth,h:el.offsetHeight,below:l.below});
          continue;
        }
      }
      if(el.style.opacity!=='0')el.style.opacity='0';
      if(l.leader)l.leader.hidden=true;
      if(!el.inert)el.inert=true;
    }
    if(!candidates.length)return;
    const clamp=T.MathUtils.clamp;
    const mobile=width<600;
    const top=mobile ? Math.max((blocked[0]?.bottom || 0)+20,height*.34) : height*.21;
    const bottom=height*(mobile ? .74 : .79);
    const byHeight=candidates.slice().sort((a,b)=>a.y-b.y);
    const lower=new Set(byHeight.slice(Math.ceil(byHeight.length/2)));
    const placements=[];
    for(const item of candidates.sort((a,b)=>a.x-b.x)){
      const {x,y,w,h}=item;
      const preferBelow=inspection ? item.below : lower.has(item);
      let best=null;
      for(const below of [preferBelow,!preferBelow]){
        const base=below?Math.max(bottom,y+34):Math.min(top,y-34);
        for(let row=0;row<=8;row++){
          const shift=Math.ceil(row/2)*(row%2?1:-1)*(h+6);
          const cy=base+shift;
          if(cy<h/2+6 || cy>height-h/2-6 || (below?cy-y:y-cy)<26)continue;
          const atY=blocked.filter(b=>cy+h/2+5>b.top && cy-h/2-5<b.bottom);
          const spots=[clamp(x,w/2+8,width-w/2-8)];
          for(const b of atY)spots.push(b.left-w/2-8,b.right+w/2+8);
          for(const cx of spots){
            if(cx<w/2+6 || cx>width-w/2-6)continue;
            if(atY.some(b=>cx+w/2+5>b.left && cx-w/2-5<b.right))continue;
            const cost=Math.abs(cx-x)+Math.abs(shift)*3.3+(below===preferBelow?0:100);
            if(!best || cost<best.cost)best={cx,cy,cost};
          }
          if(best?.cost===0)break;
        }
        if(best?.cost===0)break;
      }
      if(best){
        const {cx,cy}=best;
        blocked.push({left:cx-w/2,right:cx+w/2,top:cy-h/2,bottom:cy+h/2});
      }
      placements.push({item,best});
    }
    for(const {item:{el,leader,x,y},best} of placements){
      el.style.opacity=best?opacity.toFixed(2):'0';
      const clickable=!!best && interactive && opacity>.35;
      if(el.inert===clickable)el.inert=!clickable;
      leader.hidden=!best;
      if(!best)continue;
      leader.style.opacity=el.style.opacity;
      const {cx,cy}=best;
      leader.style.left=el.style.left=cx+'px';
      leader.style.top=el.style.top=cy+'px';
      leader.style.setProperty('--dx',(x-cx)+'px');
      leader.style.setProperty('--dy',(y-cy)+'px');
      leader.style.setProperty('--length',Math.hypot(x-cx,y-cy)+'px');
      leader.style.setProperty('--angle',Math.atan2(y-cy,x-cx)+'rad');
    }
  }
  return {drag,apply,layout};
}
