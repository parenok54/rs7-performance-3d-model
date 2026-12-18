(()=>{
  const byId=id=>document.getElementById(id);
  const stage=byId('vtxStage'), mount=byId('vtxMount'), shots=byId('vtxShots');
  const status=byId('vtxStatus'), back=byId('vtxBack');
  const uid='49b0fe063fd341f9a8d0e1ea811b4932';
  let session,previous;
  function close(){
    if(!session)return;
    const old=session;
    session=null;
    clearTimeout(old.timer);
    stage.classList.remove('preview','pending');
    document.body.classList.remove('vtxHero');
    if(old.ready)old.api.stop();
    mount.replaceChildren();
    stage.hidden=true;
    document.body.classList.remove('vtxActive');
    previous?.focus({preventScroll:true});
  }
  function open(e){
    const preview=e.type==='alphaHero';
    if(session){
      if(preview)return;
      close();
    }
    const menu=byId('chapters');
    previous=preview?null:menu.open?byId('menuBtn'):e.currentTarget;
    if(menu.open)menu.close();
    stage.hidden=false;
    if(preview)stage.classList.add('preview','pending');
    else{
      document.body.classList.add('vtxActive');
      back.focus({preventScroll:true});
    }
    const current=session={};
    const frame=document.createElement('iframe');
    frame.title='Audi ABT RS7-R 2020 by VTX';
    frame.allow='autoplay; fullscreen; xr-spatial-tracking; web-share';
    frame.allowFullscreen=true;
    mount.append(frame);
    shots.hidden=true;
    status.textContent='Loading VTX…';
    const failed=()=>{
      if(session!==current)return;
      clearTimeout(current.timer);
      if(preview){close();return;}
      status.textContent='VTX unavailable. Returning to RS 7…';
      current.timer=setTimeout(close,2200);
    };
    current.timer=setTimeout(failed,60000);
    function init(){
      if(session!==current)return;
      new Sketchfab('1.12.1',frame).init(uid,{
        autostart:1,ui_theme:'dark',ui_infos:0,ui_stop:0,ui_hint:0,
        error:failed,
        success(api){
          if(session!==current)return;
          current.api=api;
          api.addEventListener('viewerready',()=>{
            if(session!==current)return;
            clearTimeout(current.timer);
            current.ready=true;
            status.textContent='';
            if(preview){
              stage.classList.remove('pending');
              document.body.classList.add('vtxHero');
            }
            api.getCameraLookAt((err,pose)=>{
              if(err||session!==current||!pose)return;
              const [x,y,z]=pose.position.map((v,i)=>v-pose.target[i]);
              const radius=Math.hypot(x,y);
              if(!radius)return;
              if(preview){
                const a=Math.atan2(y,x)+.52;
                const off=[Math.cos(a)*radius*1.55,Math.sin(a)*radius*1.55,z*1.55];
                api.setCameraLookAt(pose.target.map((v,i)=>v+off[i]),pose.target,0);
                return;
              }
              shots.hidden=false;
              shots.onclick=e=>{
                const deg=Number(e.target.dataset.angle);
                if(!Number.isFinite(deg)||session!==current)return;
                const a=Math.atan2(y,x)+deg*Math.PI/180;
                const scale=Math.max(1,Math.min(2.6,1.45*frame.clientHeight/frame.clientWidth));
                const offset=[Math.cos(a)*radius*scale,Math.sin(a)*radius*scale,z*scale];
                api.setCameraLookAt(deg<0?pose.position:pose.target.map((v,i)=>v+offset[i]),pose.target,.75);
              };
            });
          });
          api.start();
        }
      });
    }
    if(window.Sketchfab)init();
    else{
      const script=document.createElement('script');
      script.src='https://static.sketchfab.com/api/sketchfab-viewer-1.12.1.js';
      script.onload=init;
      script.onerror=failed;
      document.head.append(script);
    }
  }
  document.querySelectorAll('.vtxOpen').forEach(btn=>btn.onclick=open);
  window.addEventListener('alphaHero',open,{once:true});
  function leaveHero(){if(stage.classList.contains('preview'))close()}
  window.addEventListener('scroll',()=>{if(scrollY>5)leaveHero()},{passive:true});
  document.addEventListener('click',e=>{
    if(e.target.closest('#partsStart,#menuBtn,.counter'))leaveHero();
  },true);
  back.onclick=close;
  document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
})();
