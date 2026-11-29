const SUPABASE_URL="https://rzlywtntvxxifobdcyxl.supabase.co";
const SUPABASE_ANON_KEY="sb_publishable_4ExQliFJT4XznmguVkDT3Q_JH2V8g3g";
const ADMIN_EMAIL="180498829@qq.com",BUCKET="daily-photos",GALLERY_TAG="__GALLERY_ONLY__";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY),$=id=>document.getElementById(id);
let entries=[],viewMonth=new Date(new Date().getFullYear(),new Date().getMonth(),1),selectedDate=localISO(new Date()),activeCategory='text',lightboxImages=[],lightboxIndex=0;
function localISO(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=s=>s?new Date(s+"T00:00:00").toLocaleDateString("zh-CN",{year:"numeric",month:"long",day:"numeric",weekday:"long"}):"";
const HOME_TAG="__HOME_PHOTO__", COUNT_TAG="__TEXT_COUNT__";
let activePlatform="DM", galleryFilter="ALL";
const platformOf=e=>e.platform||"DM";
const photoName=(e,url,i)=>e.photo_names?.[url]||`${e.entry_date}_${platformOf(e)}_${String(i+1).padStart(2,"0")}`;
let isAdmin=false, countSaving=false;
const dailyEntries=()=>entries.filter(e=>e.city!==GALLERY_TAG&&e.city!==HOME_TAG);
const galleryEntries=()=>entries.filter(e=>e.city===GALLERY_TAG);
// Normalize legacy photo values and rebuild public URLs from their stored object paths.
function photoUrls(entry){
 let value=entry?.photos;
 if(!value)return [];
 if(typeof value==='string'){try{value=JSON.parse(value)}catch{value=[value]}}
 if(!Array.isArray(value))return [];
 return value.map(item=>{
  const raw=typeof item==='string'?item:(item?.url||item?.publicUrl||item?.public_url||'');
  if(typeof raw!=='string'||!raw.trim())return '';
  try{
   const marker='/daily-photos/';
   const at=raw.indexOf(marker);
   if(at>=0){const objectPath=raw.slice(at+marker.length).split('?')[0];return db.storage.from(BUCKET).getPublicUrl(decodeURIComponent(objectPath)).data.publicUrl;}
   if(/^https?:\/\//i.test(raw))return raw;
   return db.storage.from(BUCKET).getPublicUrl(raw.replace(/^\/+/, '')).data.publicUrl;
  }catch{return raw}
 }).filter(Boolean);
}

const safeUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:''}catch{return ''}};
function videoInfo(value,title){try{if(value.startsWith('LINK:')){const v=JSON.parse(value.slice(5));return {url:safeUrl(v.url),title:v.title||title,cover:safeUrl(v.cover),external:true}}}catch{}const url=safeUrl(value);return {url,title,external:!!url&&!url.startsWith(SUPABASE_URL+'/storage/')}}
function thumbPath(url){try{const u=new URL(url),prefix='/storage/v1/object/public/'+BUCKET+'/';if(u.origin!==SUPABASE_URL||!u.pathname.startsWith(prefix))return '';return 'thumbs/'+decodeURIComponent(u.pathname.slice(prefix.length))+'.webp'}catch{return ''}}
function thumbUrl(url){const path=thumbPath(url);return path?db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl:url}
function previewAttrs(url){return `src="${esc(thumbUrl(url))}" data-original="${esc(url)}"`}
function bindPreviews(root=document){root.querySelectorAll('img[data-original]').forEach(img=>{const fallback=()=>{if(img.dataset.original){const original=img.dataset.original;delete img.dataset.original;if(img.src!==original){img.src=original;return}}img.alt='图片暂时无法加载';};img.onerror=fallback;if(img.hasAttribute('src')&&img.complete&&!img.naturalWidth)fallback()})}
async function makeThumb(blob,url){const path=thumbPath(url);if(!path)return;const bitmap=await createImageBitmap(blob);try{const ratio=Math.min(1,720/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);const out=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.78));if(!out||out.type!=='image/webp')throw new Error('WebP unavailable');const {error}=await db.storage.from(BUCKET).upload(path,out,{contentType:'image/webp',cacheControl:'31536000',upsert:false});if(error&&!/already exists|duplicate/i.test(error.message))throw error;}finally{bitmap.close()}}
function videoCard(e,i){const v=videoInfo(e.url,e.title||e.date);if(!v.url)return '';const host=new URL(v.url).hostname;const platform=/bilibili|b23\.tv/.test(host)?'BILIBILI':/youtube|youtu\.be/.test(host)?'YOUTUBE':/weverse/.test(host)?'WEVERSE':host;const cover=v.cover?`<img src="${esc(v.cover)}" loading="lazy" alt="视频封面">`:'<span class="video-placeholder">▶</span>';return `<article class="day-video-card"><div class="video-cover">${cover}</div><p>${esc(v.title)}</p>${v.external?`<a class="video-action" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(platform)} · 前往原平台观看 ↗</a>`:`<button class="video-action" type="button" data-play-video="${i}">▶ 播放视频</button>`}</article>`}

const openAdmin=()=>$('admin-modal').classList.remove('hidden');
$('admin-open').onclick=openAdmin;$('nav-admin').onclick=openAdmin;
$('modal-close').onclick=()=>$('admin-modal').classList.add('hidden');
$('admin-modal').onclick=e=>{if(e.target.id==='admin-modal')e.currentTarget.classList.add('hidden')};
$('month-prev').onclick=()=>{viewMonth=new Date(viewMonth.getFullYear(),viewMonth.getMonth()-1,1);renderCalendar()};
$('month-next').onclick=()=>{viewMonth=new Date(viewMonth.getFullYear(),viewMonth.getMonth()+1,1);renderCalendar()};
function renderCalendar(){
 const y=viewMonth.getFullYear(),m=viewMonth.getMonth(),first=new Date(y,m,1).getDay(),days=new Date(y,m+1,0).getDate();
 $('month-label').textContent=`${y}年 ${String(m+1).padStart(2,'0')}月`;
 const byDate=new Map();dailyEntries().forEach(e=>{if(!byDate.has(e.entry_date))byDate.set(e.entry_date,[]);byDate.get(e.entry_date).push(e)});
 let html='';for(let i=0;i<first;i++)html+='<span class="calendar-blank"></span>';
 for(let d=1;d<=days;d++){const date=`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`,items=byDate.get(date)||[];html+=`<button class="calendar-day ${date===selectedDate?'selected':''} ${date===localISO(new Date())?'today':''}" data-date="${date}"><span>${d}</span><span style="display:flex;gap:4px">${['DM','WVS'].filter(p=>items.some(x=>platformOf(x)===p)).map(p=>`<span style="width:7px;height:7px;border-radius:50%;background:${p==='DM'?'#65b2d9':'#e4a0bf'}"></span>`).join('')}</span></button>`}
 $('calendar-days').innerHTML=html;
 document.querySelectorAll('.calendar-day').forEach(b=>b.onclick=()=>{selectedDate=b.dataset.date;renderCalendar();renderSelectedDay()});
 renderSelectedDay();
}
function renderSelectedDay(){
 $('selected-date-title').textContent=fmt(selectedDate);
 const rows=dailyEntries().filter(e=>e.entry_date===selectedDate&&platformOf(e)===activePlatform).sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||''));
 const texts=rows.filter(e=>e.city!==COUNT_TAG&&(e.content||'').trim()).map(e=>({title:e.title,city:e.city,content:e.content,date:e.entry_date}));
 const images=rows.flatMap(e=>photoUrls(e).map((url,i)=>({url,date:e.entry_date,title:photoName(e,url,i),id:e.id})));
 const videos=rows.flatMap(e=>(e.videos||[]).map(url=>({url,date:e.entry_date,title:e.title})));
 const stickers=rows.flatMap(e=>(e.stickers||[]).map(value=>({value,date:e.entry_date,title:e.title})));
 $('platform-view').value=activePlatform; $('count-label').textContent=activePlatform==='DM'?'文字':'帖子'; $('sticker-label').textContent=activePlatform==='DM'?'表情包':'评论';
 const textCountInput=$('count-text');
 const override=rows.find(e=>e.city===COUNT_TAG);
 const numericTexts=texts.filter(e=>/^\d+$/.test(e.content.trim()));
 const count=numericTexts.reduce((sum,e)=>sum+Number(e.content.trim()),0)+texts.length-numericTexts.length;
 textCountInput.value=override?Number(override.content):count;
 textCountInput.readOnly=activePlatform!=="DM"||!isAdmin||countSaving;
 textCountInput.oninput=null;
 textCountInput.onchange=async()=>{
  const date=selectedDate, value=textCountInput.valueAsNumber;
  if(activePlatform!=="DM"||!isAdmin||countSaving||!Number.isSafeInteger(value)||value<0){renderSelectedDay();return;}
  countSaving=true;textCountInput.readOnly=true;
  try{
   if(!await session())throw new Error('请先登录管理员账号');
   const existing=await findDaily(date,"DM");
   const payload={entry_date:date,platform:'DM',title:'DM COUNT',city:COUNT_TAG,content:String(value),photos:[]};
   const result=existing?await db.from('daily_entries').update({content:String(value)}).eq('id',existing.id).select('id'):await db.from('daily_entries').insert(payload).select('id');
   if(result.error||!result.data?.length)throw result.error||new Error('保存失败');
   await load();
  }catch(err){alert(err.message||'保存失败');}finally{countSaving=false;renderSelectedDay();}
 };
 $('count-stickers').textContent=stickers.length;$('count-images').textContent=images.length;$('count-videos').textContent=videos.length;
 const data={text:texts.filter(e=>!/^\d+$/.test(e.content.trim())),stickers,images,videos}[activeCategory];
 if(activeCategory==='text'){
  $('daily-category-content').innerHTML=data.length?data.map(e=>`<article class="entry-card"><div class="entry-meta"><span class="entry-date">${esc(fmt(e.date))}</span><span>✳ DAILY LOG</span></div><h3>${esc(e.title)}</h3>${e.city?`<div class="entry-city">⌖ ${esc(e.city)}</div>`:''}<div class="entry-content">${esc(e.content)}</div></article>`).join(''):'';
 }else if(activeCategory==='images'){
  lightboxImages=images.map(x=>x.url);
  $('daily-category-content').innerHTML=data.length?`<div class="day-image-grid">${data.map((e,i)=>`<div class="named-photo"><button class="day-image-button" data-image-index="${i}" aria-label="查看图片"><img ${previewAttrs(e.url)} loading="lazy" decoding="async" alt="Daily photo"></button><div class="photo-caption"><span class="photo-source ${activePlatform==='WVS'?'wvs':'dm'}">${esc(activePlatform)}</span><span class="photo-name">${esc(e.title||e.date)}</span>${isAdmin?`<button class="photo-rename" type="button" data-rename="${i}" aria-label="编辑照片" title="编辑照片">✎</button><input type="checkbox" data-photo-select="${i}" aria-label="选择照片">`:""}</div></div>`).join('')}</div>`:'';
  document.querySelectorAll('[data-rename]').forEach(b=>b.onclick=()=>editPhotoSelection([images[Number(b.dataset.rename)]]));
  if(isAdmin&&images.length){const bar=document.createElement('div');bar.className='photo-batch';bar.innerHTML='<button type="button" id="photo-batch-edit">批量修改来源</button>'; $('daily-category-content').prepend(bar);$('photo-batch-edit').onclick=()=>{const selected=[...document.querySelectorAll('[data-photo-select]:checked')].map(x=>images[Number(x.dataset.photoSelect)]);if(!selected.length)return alert('请先勾选照片');editPhotoSelection(selected)};}
  document.querySelectorAll('[data-image-index]').forEach(b=>b.onclick=()=>{lightboxImages=images.map(x=>x.url);openLightbox(Number(b.dataset.imageIndex))});bindPreviews($('daily-category-content'));
 }else if(activeCategory==='videos'){
  $('daily-category-content').innerHTML=data.length?`<div class="day-video-list">${data.map(videoCard).join('')}</div>`:`<div class="category-empty">这一天还没有视频 ♡</div>`;
  document.querySelectorAll('[data-play-video]').forEach(b=>b.onclick=()=>{const v=videoInfo(data[Number(b.dataset.playVideo)].url);if(!v.url||v.external)return;const player=document.createElement('video');player.controls=true;player.playsInline=true;player.preload='none';player.src=v.url;b.closest('article').querySelector('.video-cover').replaceWith(player);b.remove();player.play().catch(()=>{})});
 }else{
  $('daily-category-content').innerHTML=data.length?`<div class="sticker-wall">${data.map(e=>`<div class="sticker-tile"><span>${esc(e.value)}</span><small>${esc(e.title||e.date)}</small></div>`).join('')}</div>`:`<div class="category-empty">这一天还没有表情包 ♡</div>`;
 }
 document.querySelectorAll('.daily-category').forEach(b=>b.classList.toggle('active',b.dataset.category===activeCategory));
}
let photoEditing=false;
function editPhotoSelection(pics){
 if(!isAdmin||photoEditing||!pics.length)return;
 const source=activePlatform, target=source==='DM'?'WVS':'DM';
 const dialog=document.createElement('dialog');dialog.className='photo-edit-dialog';
 dialog.innerHTML=`<form><h3>编辑照片 ♡</h3>${pics.length===1?'<label>照片名称<input name="name" type="text"></label>':`<p>已选择 ${pics.length} 张照片</p>`}<label>照片来源<select name="platform"><option value="DM">DM</option><option value="WVS">WVS</option></select></label><p>仅移动所选照片，其他记录不变。</p><div><button type="button" data-cancel>取消</button><button type="submit">保存</button></div></form>`;
 document.body.append(dialog);const form=dialog.querySelector('form');form.elements.platform.value=source;if(pics.length===1)form.elements.name.value=pics[0].title;
 dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
 form.onsubmit=async e=>{e.preventDefault();if(photoEditing)return;photoEditing=true;const btn=form.querySelector('[type=submit]');btn.disabled=true;
 try{if(!await session())throw new Error('请先登录管理员');const dest=form.elements.platform.value;
 for(const pic of pics){const {data:old,error}=await db.from('daily_entries').select('*').eq('id',pic.id).single();if(error)throw error;if(!old.photos?.includes(pic.url)||platformOf(old)!==source)throw new Error('照片记录已变化，请刷新后重试');const name=pics.length===1?form.elements.name.value.trim():old.photo_names?.[pic.url]||'';
 const names={...(old.photo_names||{})};if(dest===source){if(name)names[pic.url]=name;else delete names[pic.url];const r=await db.from('daily_entries').update({photo_names:names}).eq('id',old.id).select('id');if(r.error||!r.data?.length)throw r.error||new Error('保存失败');continue;}
 const existing=await findDaily(old.entry_date,dest);const destNames={...(existing?.photo_names||{})};if(name)destNames[pic.url]=name;else delete destNames[pic.url];const payload={photos:[...new Set([...(existing?.photos||[]),pic.url])],photo_names:destNames};
 const added=existing?await db.from('daily_entries').update(payload).eq('id',existing.id).select('id'):await db.from('daily_entries').insert({...payload,entry_date:old.entry_date,platform:dest,title:dest+' LOG',city:'',content:'',videos:[],stickers:[]}).select('id');if(added.error||!added.data?.length)throw added.error||new Error('目标保存失败');
 delete names[pic.url];const removed=await db.from('daily_entries').update({photos:old.photos.filter(u=>u!==pic.url),photo_names:names}).eq('id',old.id).select('id');if(removed.error||!removed.data?.length)throw new Error('目标已保存，但原分类未移除；请刷新后重试，不要删除原图');
 }dialog.close();activePlatform=dest;activeCategory='images';await load();
 }catch(err){alert(err.message||'保存失败');await load();}finally{photoEditing=false;btn.disabled=false;}};
}
function openLightbox(index){lightboxIndex=index;$('lightbox-image').src=lightboxImages[lightboxIndex];$('lightbox-caption').textContent=`${lightboxIndex+1} / ${lightboxImages.length}`;$('image-lightbox').classList.remove('hidden')}
function moveLightbox(delta){if(!lightboxImages.length)return;lightboxIndex=(lightboxIndex+delta+lightboxImages.length)%lightboxImages.length;openLightbox(lightboxIndex)}
$('lightbox-close').onclick=()=>$('image-lightbox').classList.add('hidden');$('lightbox-prev').onclick=()=>moveLightbox(-1);$('lightbox-next').onclick=()=>moveLightbox(1);$('image-lightbox').onclick=e=>{if(e.target.id==='image-lightbox')e.currentTarget.classList.add('hidden')};
$('platform-view').onchange=()=>{activePlatform=$('platform-view').value;activeCategory='text';renderSelectedDay()};
$('entry-platform').onchange=()=>{const w=$('entry-platform').value==='WVS';$('content-label').textContent=w?'WVS 帖子正文':'文字数量（直接输入数字）';$('entry-content').placeholder=w?'帖子正文':'例如 31';$('stickers-label').textContent=w?'评论（用空格或逗号分隔）':'STICKERS / EMOJI (用空格或逗号分隔)';};
document.querySelectorAll('.daily-category').forEach(b=>b.onclick=()=>{activeCategory=b.dataset.category;renderSelectedDay()});
if($('day-prev'))$('day-prev').onclick=()=>changeSelectedDay(-1);if($('day-next'))$('day-next').onclick=()=>changeSelectedDay(1);
function changeSelectedDay(n){const d=new Date(selectedDate+'T00:00:00');d.setDate(d.getDate()+n);selectedDate=localISO(d);viewMonth=new Date(d.getFullYear(),d.getMonth(),1);renderCalendar()}
let galleryLimit=12;
function renderGallery(){const allPics=entries.filter(e=>e.city!==HOME_TAG).flatMap(e=>photoUrls(e).map((url,i)=>({url,date:e.entry_date,title:photoName(e,url,i),platform:e.city===GALLERY_TAG?"GALLERY":platformOf(e)})));
 const pics=allPics.filter(p=>galleryFilter==="ALL"||p.platform===galleryFilter).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 document.querySelectorAll("[data-gallery-filter]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.galleryFilter===galleryFilter)));
 $("gallery-empty").hidden=pics.length>0;
 lightboxImages=pics.map(p=>p.url);$('gallery').innerHTML=pics.length?pics.slice(0,galleryLimit).map((p,i)=>`<figure class="gallery-item"><button class="gallery-open-photo" data-gallery-index="${i}" aria-label="查看照片"><img class="gallery-photo" ${previewAttrs(p.url)} loading="lazy" decoding="async" alt="Gallery memory"></button><figcaption><span class="photo-source ${p.platform==='WVS'?'wvs':'dm'}">${esc(p.platform)}</span> <span>${esc(p.title)}</span></figcaption></figure>`).join(''):'';document.querySelectorAll('[data-gallery-index]').forEach(b=>b.onclick=()=>{lightboxImages=pics.map(x=>x.url);openLightbox(Number(b.dataset.galleryIndex))});bindPreviews($('gallery'));$('gallery-more').hidden=pics.length<=galleryLimit;
}
document.querySelectorAll("[data-gallery-filter]").forEach(b=>b.onclick=()=>{galleryFilter=b.dataset.galleryFilter;galleryLimit=12;renderGallery()});
$('gallery-more').onclick=()=>{galleryLimit+=12;renderGallery()};
function render(){renderHome();renderCalendar();renderGallery();manage()}
async function load(){const {data,error}=await db.from('daily_entries').select('*').order('entry_date',{ascending:false}).order('created_at',{ascending:false});if(error){console.error(error);$('daily-category-content').innerHTML='<div class="empty-state">暂时无法读取记录，请稍后刷新。</div>';return}entries=data||[];render()}
async function session(){const {data:{session}}=await db.auth.getSession(),ok=session?.user?.email?.toLowerCase()===ADMIN_EMAIL.toLowerCase();isAdmin=ok;$('count-text').readOnly=activePlatform!=='DM'||!ok||countSaving;$('admin-panel').classList.toggle('hidden',!ok);if(ok)$('login-message').textContent=`Signed in as ${session.user.email}`;return ok}
$('login-form').onsubmit=async e=>{e.preventDefault();const email=$('admin-email').value.trim().toLowerCase();if(email!==ADMIN_EMAIL){$('login-message').textContent='This email is not authorized.';return}$('login-message').textContent='Sending secure sign-in link...';const {error}=await db.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+location.pathname}});$('login-message').textContent=error?error.message:'Magic link sent! Check your inbox and open it on this device.'};
db.auth.onAuthStateChange(()=>{setTimeout(()=>session().then(load),0)});
$('logout-btn').onclick=async()=>{await db.auth.signOut();$('login-message').textContent='Signed out.';await session();renderSelectedDay()};
async function upload(files){const urls=[];for(const f of files){if(!f.type.startsWith('image/')&&!f.type.startsWith('video/'))continue;const name=f.name.replace(/[^a-zA-Z0-9._-]/g,'-'),path=`${Date.now()}-${Math.random().toString(36).slice(2,8)}-${name}`;const {error}=await db.storage.from(BUCKET).upload(path,f,{contentType:f.type,cacheControl:"31536000"});if(error)throw error;const url=db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;urls.push(url);if(f.type.startsWith('image/')&&f.type!=='image/gif')try{await makeThumb(f,url)}catch(err){console.warn('Thumbnail skipped',err)}}return urls}
async function findDaily(date,platform="DM"){
 const {data,error}=await db.from('daily_entries').select('*').eq('entry_date',date);
 if(error)throw error;
 const rows=data||[];
 const daily=rows.find(x=>x.city!==HOME_TAG&&x.city!==GALLERY_TAG&&platformOf(x)===platform);
 return daily||null;
}
let publishing=false;
$('entry-form').onsubmit=async e=>{
 e.preventDefault();if(publishing)return;publishing=true;
 const button=e.target.querySelector('button[type="submit"],button:not([type])');if(button)button.disabled=true;
 const msg=$('entry-message');msg.textContent='Publishing...';
 try{
  if(!await session())throw new Error('请先登录管理员账号');
  const platform=$('entry-platform').value,date=$('entry-date').value,id=$('entry-id').value;
  let old=await findDaily(date,platform);
  if(id&&old?.id!==id)throw new Error('编辑日期与原记录不一致，请重新选择日期');
  const link=$('video-link').value.trim(),cover=$('video-cover-url').value.trim();if(link&&!safeUrl(link))throw new Error('请输入 HTTPS 视频链接');if(cover&&!safeUrl(cover))throw new Error('请输入 HTTPS 封面链接');
  const newPhotos=await upload([...$('entry-photos').files]),newVideos=await upload([...$('entry-videos').files]);
  if(link)newVideos.push('LINK:'+JSON.stringify({url:safeUrl(link),title:$('video-link-title').value.trim(),cover:safeUrl(cover)}));
  const newStickers=$('entry-stickers').value.split(/[\s,，]+/).map(x=>x.trim()).filter(Boolean);
  const content=$('entry-content').value.trim(),title=$('entry-title').value.trim(),city=$('entry-city').value.trim();
  if([HOME_TAG,GALLERY_TAG,COUNT_TAG].includes(city))throw new Error('请使用普通地点或标签');
  const names=$("photo-names").value.split(/\r?\n/);
  const payloadFor=old=>({entry_date:date,platform,title:title||old?.title||platform+' LOG',city:city||(old?.city===COUNT_TAG?'':old?.city)||'',content:content||old?.content||'',photo_names:{...(old?.photo_names||{}),...Object.fromEntries(newPhotos.map((url,i)=>[url,names[i]?.trim()||`${date}_${platform}_${String((old?.photos?.length||0)+i+1).padStart(2,"0")}`]))},photos:[...(old?.photos||[]),...newPhotos],videos:[...(old?.videos||[]),...newVideos],stickers:[...(old?.stickers||[]),...newStickers]});
  old=await findDaily(date,platform);
  let result=old?await db.from('daily_entries').update(payloadFor(old)).eq('id',old.id).select('id'):await db.from('daily_entries').insert(payloadFor(null)).select('id');
  if(result.error?.code==='23505'&&!old){old=await findDaily(date,platform);if(old)result=await db.from('daily_entries').update(payloadFor(old)).eq('id',old.id).select('id');}
  if(result.error||!result.data?.length)throw result.error||new Error('保存失败');
  e.target.reset();$('entry-platform').onchange();activePlatform=platform;selectedDate=date;viewMonth=new Date(date+'T00:00:00');$('entry-id').value='';$('entry-date').value=localISO(new Date());msg.textContent='Published successfully ♡';await load();
 }catch(err){msg.textContent='Could not publish: '+err.message;}finally{publishing=false;if(button)button.disabled=false;}
};
$('gallery-upload-form').onsubmit=async e=>{e.preventDefault();$('gallery-upload-message').textContent='Uploading photos...';if(!await session()){$('gallery-upload-message').textContent='Please sign in first.';return}try{const urls=await upload([...$('gallery-photo-files').files]);if(!urls.length)throw new Error('请选择图片');const payload={entry_date:$('gallery-photo-date').value,title:'PHOTO GALLERY',city:GALLERY_TAG,content:'',photos:urls};const {error}=await db.from('daily_entries').insert(payload);if(error)throw error;$('gallery-upload-form').reset();$('gallery-photo-date').value=localISO(new Date());$('gallery-upload-message').textContent=`Uploaded ${urls.length} photo(s) ♡`;await load()}catch(err){$('gallery-upload-message').textContent='Upload failed: '+err.message}};
function manage(){if($('admin-panel').classList.contains('hidden'))return;$('manage-list').innerHTML=entries.filter(e=>e.city!==HOME_TAG&&e.city!==COUNT_TAG).map(e=>`<div class="manage-item"><span>${esc(e.entry_date)} · ${esc(platformOf(e))} · ${esc(e.city===GALLERY_TAG?'PHOTO GALLERY':e.title)}</span><span>${e.city===GALLERY_TAG?'PHOTO':''} <button data-del="${esc(e.id)}">DELETE</button></span></div>`).join('');document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const e=entries.find(x=>x.id===b.dataset.edit);$('entry-id').value=e.id;$('entry-date').value=e.entry_date;$('entry-title').value=e.title;$('entry-city').value=e.city||'';$('entry-content').value=e.content||'';$('entry-message').textContent='Editing: selected new photos will be added.'});document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(confirm('Delete this record?')){const {error}=await db.from('daily_entries').delete().eq('id',b.dataset.del);if(error)alert(error.message);else load()}})}
$('entry-date').value=localISO(new Date());$('gallery-photo-date').value=localISO(new Date());session().then(load);

let homeIndex=0;
function renderHome(){
 const rows=entries.filter(e=>e.city===HOME_TAG).sort((a,b)=>(a.created_at||'').localeCompare(b.created_at||''));
 const pics=rows.flatMap(e=>photoUrls(e));const track=$('home-track');homeIndex=Math.min(homeIndex,Math.max(0,pics.length-1));
 track.innerHTML=pics.length?pics.map((url,i)=>`<button type="button" class="home-slide" data-home-index="${i}"><img ${i===homeIndex?`${previewAttrs(url)} fetchpriority="high"`:`data-src="${esc(thumbUrl(url))}" data-original="${esc(url)}"`} decoding="async" alt="首页照片 ${i+1}"></button>`).join(''):'<div class="home-slide">YOUR FAVORITE<br>JUNG HWAN PHOTO</div>';
 $('home-dots').innerHTML=pics.map((_,i)=>`<button type="button" aria-label="第${i+1}张" data-dot="${i}">●</button>`).join('');
 function go(i){homeIndex=Math.max(0,Math.min(pics.length-1,i));track.scrollTo({left:homeIndex*track.clientWidth,behavior:'smooth'});dots()}
 function dots(){const slides=track.querySelectorAll('img[data-src]');slides.forEach(img=>{const i=Number(img.closest('[data-home-index]').dataset.homeIndex);if(i===homeIndex){img.src=img.dataset.src;delete img.dataset.src;bindPreviews(track);}});document.querySelectorAll('[data-dot]').forEach(b=>b.classList.toggle('current',Number(b.dataset.dot)===homeIndex))}
 track.onscroll=()=>{homeIndex=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));dots()};
 document.querySelectorAll('[data-dot]').forEach(b=>b.onclick=()=>go(Number(b.dataset.dot)));document.querySelectorAll('[data-home-index]').forEach(b=>b.onclick=()=>{lightboxImages=pics;openLightbox(Number(b.dataset.homeIndex))});
 $('home-prev').hidden=$('home-next').hidden=pics.length<2;$('home-prev').onclick=()=>go(homeIndex-1);$('home-next').onclick=()=>go(homeIndex+1);dots();bindPreviews(track);track.scrollLeft=homeIndex*track.clientWidth;
 $('home-manage').innerHTML=rows.map(e=>`<div class="manage-item"><span>${photoUrls(e).length} 张首页照片</span><button type="button" data-home-delete="${esc(e.id)}">删除</button></div>`).join('');
 document.querySelectorAll('[data-home-delete]').forEach(b=>b.onclick=async()=>{if(!await session()||!confirm('仅移除这组首页照片？'))return;const {error}=await db.from('daily_entries').delete().eq('id',b.dataset.homeDelete).eq('city',HOME_TAG);if(error)alert(error.message);else await load()});
}
$('home-upload-form').onsubmit=async e=>{e.preventDefault();if(!await session())return;const msg=$('home-message');msg.textContent='上传中…';try{const urls=await upload([...$('home-files').files].filter(f=>f.type.startsWith('image/')));if(!urls.length)throw new Error('请选择图片');const {error}=await db.from('daily_entries').insert(urls.map(url=>({entry_date:localISO(new Date()),title:'HOME PHOTO',city:HOME_TAG,content:'',photos:[url]})));if(error)throw error;e.target.reset();msg.textContent='上传成功 ♡';await load()}catch(err){msg.textContent=err.message}};

$('thumb-backfill').onclick=async()=>{const b=$('thumb-backfill'),msg=$('thumb-message');if(!await session())return;b.disabled=true;let ok=0,failed=0;const urls=[...new Set(entries.flatMap(photoUrls))].filter(u=>thumbPath(u)&&! /\.gif$/i.test(u));try{for(const url of urls){msg.textContent=`处理中 ${ok+failed}/${urls.length}…`;try{const check=await fetch(thumbUrl(url),{method:'HEAD'});if(!check.ok){const r=await fetch(url);if(!r.ok)throw new Error('原图读取失败');await makeThumb(await r.blob(),url)}ok++}catch(e){failed++;console.warn(e)}}msg.textContent=`完成：${ok} 张可用，${failed} 张未生成（保留原图）。`;render()}finally{b.disabled=false}};
