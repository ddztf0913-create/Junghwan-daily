(()=>{
 const get=id=>document.getElementById(id), a=get('site-bgm'), toggle=get('bgm-toggle'), panel=get('bgm-panel'), list=get('bgm-track'), status=get('bgm-status'), wrap=get('bgm-wrap');
 const tracks=(window.BGM_PLAYLIST||[]).filter(t=>t.title&&t.file); let index=-1;
 a.volume=.5; a.loop=true;
 const buttons=tracks.map((t,i)=>{const b=document.createElement('button');b.type='button';const label=document.createElement('span'), mark=document.createElement('span');label.textContent=t.title; b.append(label,mark);b.onclick=()=>{if(index===i&&!a.paused){a.pause();return;}if(index!==i){a.pause();index=i;a.src=t.file;}status.textContent='';a.play().catch(()=>{status.textContent='无法播放，请检查音乐文件。';sync();});sync();};list.append(b);return {b,mark};});
 function sync(){buttons.forEach(({b,mark},i)=>{const active=index===i&&!a.paused;b.setAttribute('aria-pressed',String(active));mark.textContent=active?'Ⅱ':'▶';});toggle.style.background=a.paused?'#fff8':'#f7dfec';}
 function show(open){panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));}
 toggle.onclick=()=>show(panel.hidden);document.addEventListener('click',e=>{if(!wrap.contains(e.target))show(false);});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){show(false);toggle.focus();}});
 a.addEventListener('play',sync);a.addEventListener('pause',sync);a.addEventListener('error',()=>{status.textContent='音乐文件加载失败。';sync();});sync();
})();
