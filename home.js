(function () {
  'use strict';

  const slides = window.HomePhotos;
  const $ = selector => document.querySelector(selector);
  const backgrounds = [...document.querySelectorAll('.home-background')];
  const cards = $('#cover-cards');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const direct=$('#home-direct');
  const names={meili:'梅里雪山',erhai:'洱海',yulong:'玉龙雪山',shangri:'阿布吉措',banna:'热带雨林'};
  const interval=7200;
  let active = 0, requested=0;
  let manualChoice=false;
  let overActions=false;
  let actionFocused=false;
  let busy=false;
  let visibleBackground = 0;
  let requestVersion = 0;
  let timer = 0;
  let userPaused = false;
  let pointerOnGallery = false;
  let keyboardOnGallery = false;
  let progressAnimation = null;

  function stopProgress() {
    if (progressAnimation) progressAnimation.cancel();
    progressAnimation = null;
    $('#cover-progress').style.transform = 'scaleX(0)';
  }

  function syncPlayback() {
    window.clearTimeout(timer);
    timer = 0;
    stopProgress();
    const paused = userPaused || manualChoice || busy || overActions || actionFocused ||
      pointerOnGallery || keyboardOnGallery || document.hidden || document.querySelector('dialog[open]') || reducedMotion.matches;
    $('#cover-pause').setAttribute('aria-pressed', String(userPaused || manualChoice || reducedMotion.matches));
    $('#cover-pause').setAttribute('aria-label', userPaused || manualChoice || reducedMotion.matches ? '开启自动轮播' : '暂停自动轮播');
    $('#cover-pause').textContent = userPaused || manualChoice || reducedMotion.matches ? '▷' : 'Ⅱ';
    $('#cover-pause').disabled=reducedMotion.matches;
    if (paused) return;

    const bar = $('#cover-progress');
    if (bar.animate) {
      progressAnimation = bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: interval, easing: 'linear', fill: 'forwards' });
    }
    timer = window.setTimeout(() => select(active + 1, true), interval);
  }

  function setCopy(element, lines) {
    element.replaceChildren(...lines.flatMap((line, index) => index
      ? [document.createElement('br'), document.createTextNode(line)]
      : [document.createTextNode(line)]));
  }

  // Let a manual choice take effect before a slow photograph finishes decoding.
  let backgroundIndex=0;
  function showDestination(next){
    active=next;
    const slide=slides[next];
    const wasReduced=reducedMotion.matches;
    const title=$('#cover-title');
    title.replaceChildren(...slide.title.map(line=>{
      const span=document.createElement('span');span.textContent=line;return span;
    }));
    setCopy($('#cover-description'),slide.description);

    direct.href='/explore/yunnan/planner/?place='+slide.id+'&view=edit';
    direct.querySelector('span').textContent='规划'+slide.city+'行程';
    $('#cover-location').textContent = `${slide.city} · ${slide.place}`;
    $('#cover-english').textContent = slide.english;
    $('#cover-author').textContent = slide.author;
    $('#cover-current-label').textContent = slide.place;
    cards.querySelectorAll('.home-card').forEach((card, cardIndex) => {
      const selected = cardIndex === active;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-pressed', String(selected));
    });
    const selectedCard = cards.querySelector('.home-card.is-selected');
    if (selectedCard && innerWidth<=950) {
      const rail = cards.getBoundingClientRect();
      const card = selectedCard.getBoundingClientRect();
      const offset = card.left < rail.left + 3 ? card.left - rail.left - 3
        : card.right > rail.right - 3 ? card.right - rail.right + 3 : 0;
      if (offset) {
        if (typeof cards.scrollBy === 'function') cards.scrollBy({ left: offset, behavior: wasReduced ? 'instant' : 'smooth' });
        else cards.scrollLeft += offset;
      }
    }
    $('#cover-announcement').textContent = `${slide.city} · ${slide.place}`;
  }

  async function select(index,automatic=false){
    const next=(index+slides.length)%slides.length;
    const version=++requestVersion;
    requested=next;
    if(!automatic){
      manualChoice=true;
      showDestination(next);
    }
    const slide=slides[next];
    const image=backgrounds[1-visibleBackground];
    try{
      if(next===backgroundIndex){
        if(automatic)showDestination(next);
        return;
      }
      busy=true;syncPlayback();
      image.src=slide.background;
      try{await image.decode();}
      catch{
        if(version!==requestVersion)return;
        image.src=slide.card;
        await image.decode();
      }
      if(version!==requestVersion)return;
      if(automatic){
        if(userPaused||manualChoice||overActions||actionFocused||pointerOnGallery||keyboardOnGallery||
           document.hidden||reducedMotion.matches||document.querySelector('dialog[open]'))return;
        showDestination(next);
      }
      image.style.objectPosition=slide.position;
      image.classList.add('is-visible');
      backgrounds[visibleBackground].classList.remove('is-visible');
      visibleBackground=1-visibleBackground;backgroundIndex=next;
    }catch{
      if(version===requestVersion)$('#cover-announcement').textContent='照片暂时无法加载，仍可以继续规划行程。';
    }finally{
      if(version===requestVersion){
        $('#cover-index').textContent=String(active+1).padStart(2,'0');
        requested=active;busy=false;syncPlayback();
      }
    }
  }

  function openDialog(dialog) {
    if (!dialog.open) dialog.showModal();
    window.clearTimeout(timer);
    timer = 0;
    stopProgress();
    window.requestAnimationFrame(() => dialog.querySelector('[data-close]').focus());
  }

  cards.innerHTML = `<div class="home-card-track">${slides.map((slide, index) => `
    <button class="home-card ${index === active ? 'is-selected' : ''}" type="button" data-slide="${index}" aria-label="选择${slide.city}：${slide.place}" aria-pressed="${index === active}">
      <img src="${slide.card}" alt="${slide.city}实景摄影：${slide.place}" loading="${index < 4 ? 'eager' : 'lazy'}" decoding="async" style="object-position:${slide.position}">
      <span class="card-arrow" aria-hidden="true">↗</span>
      <span class="card-copy"><small>${slide.city}</small><strong>${names[slide.id]||slide.place}</strong><i>${slide.english}</i></span>
    </button>`).join('')}</div>`;

  cards.addEventListener('click', event => {
    const button = event.target.closest('[data-slide]');
    if (button) select(Number(button.dataset.slide));
  });
  $('#cover-prev').addEventListener('click', () => select(requested - 1));
  $('#cover-next').addEventListener('click', () => select(requested + 1));
  $('#cover-pause').addEventListener('click', () => {
    userPaused = !(userPaused||manualChoice);manualChoice=false;
    syncPlayback();
  });
  const actions=$('.home-actions');
  actions.addEventListener('pointerenter',()=>{overActions=true;syncPlayback();});
  actions.addEventListener('pointerleave',()=>{overActions=false;syncPlayback();});
  actions.addEventListener('focusin',()=>{actionFocused=true;syncPlayback();});
  actions.addEventListener('focusout',event=>{if(!actions.contains(event.relatedTarget)){actionFocused=false;syncPlayback();}});
  cards.addEventListener('pointerenter', () => { pointerOnGallery = true; syncPlayback(); });
  cards.addEventListener('pointerleave', () => { pointerOnGallery = false; syncPlayback(); });
  cards.addEventListener('focusin', () => { keyboardOnGallery = true; syncPlayback(); });
  cards.addEventListener('focusout', event => {
    if (!cards.contains(event.relatedTarget)) { keyboardOnGallery = false; syncPlayback(); }
  });
  $('#cover-cards').addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      select(requested + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  $('#travel-cover').addEventListener('keydown', event => {
    if (event.target.closest('button, a, dialog, input, select')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      select(requested + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  let touchStart = null;
  $('#travel-cover').addEventListener('touchstart', event => {
    touchStart = event.target.closest('.home-cards') ? null : { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  $('#travel-cover').addEventListener('touchend', event => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart.x;
    const dy = event.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) select(requested + (dx < 0 ? 1 : -1));
    touchStart = null;
  }, { passive: true });
  // Homepage and exploration navigation use native anchors; the carousel stays independent.
  const resume=$('#home-resume'),shelf=$('#home-trips'),library=window.RoamTripLibrary;
  function tripLink(t){
    const params=new URLSearchParams({place:t.area,trip:t.id,view:t.hasPlan?'result':'edit'});
    if(!t.hasPlan&&t.step)params.set('step',t.step);
    return '/explore/yunnan/planner/?'+params;
  }
  function refreshResume(){
    const last=library?.list()[0];
    resume.hidden=!last;
    if(!last)return;
    resume.href=tripLink(last);
    resume.querySelector('strong').textContent=last.title;
    resume.title='继续上次旅行 · '+last.title;
  }
  function showTrips(){
    const list=$('#home-trip-list'),trips=library.list();
    list.replaceChildren();
    for(const t of trips){
      const row=document.createElement('a'),title=document.createElement('strong'),detail=document.createElement('small');
      row.href=tripLink(t);
      title.textContent=t.title;
      detail.textContent=[window.RoamDestinations.get(t.area).city,t.days+'天',t.startDate,t.hasPlan?'继续编辑':'规划草稿'].filter(Boolean).join(' · ');
      row.append(title,detail);list.append(row);
    }
    if(!trips.length)list.textContent=library.available()?'还没有旅行，先去地图选一个目的地吧。':'无法读取本地旅行，请检查浏览器存储设置。';
    openDialog(shelf);
  }
  $('#home-library').addEventListener('click',showTrips);
  // Load catalogue and planning rules only when a visitor requests a real example.
  const sample=$('#sample-trip'),sampleOpen=$('#sample-open'),info=$('#sample-info');
  const guide=$('#sample-guide'),photo=$('#sample-photo'),credit=$('#sample-credit'),days=$('#sample-days');
  let example=null,previewDay=0,previewId='',previewRun=0;
  function savedExample(){
    library.refresh();
    return library.list().find(t=>t.sample==='dali-four'&&t.hasPlan);
  }
  function showDay(index){
    previewDay=index;
    const day=example.days[index],spots=day.stops.map(id=>window.RoamAttractions.get(id)).filter(Boolean);
    const spot=spots.find(s=>window.RoamAttractionPhotos?.[s.id]?.licenseUrl)||spots[0];
    const paint=window.RoamAttractionPhotos?.[spot?.id];
    for(const [i,b] of [...days.querySelectorAll('button')].entries())b.setAttribute('aria-pressed',String(i===index));
    $('#sample-day-label').textContent='DAY '+String(index+1).padStart(2,'0')+'　/　'+spots.length+' 个景点';
    $('#sample-place').textContent=spot?.name||'自由安排';
    $('#sample-description').textContent=spot?.intro||'可以在工作台补充这一天的地点。';
    photo.hidden=credit.hidden=true;
    if(paint?.licenseUrl){
      photo.alt=spot.name;
      photo.onload=()=>{photo.hidden=credit.hidden=false;};
      photo.onerror=()=>{photo.hidden=credit.hidden=true;};
      photo.src='/'+paint.src;
      credit.textContent=paint.author+' · '+paint.license+' ↗';
      credit.href=paint.source||paint.record;
    }else{photo.removeAttribute('src');}
    guide.textContent=spots.length?'从第 '+(index+1)+' 天开始导览 →':'开始导览 →';
  }
  async function preview(){
    const run=++previewRun;
    example=null;sampleOpen.disabled=guide.disabled=true;
    info.textContent='正在准备行程…';
    days.replaceChildren();photo.hidden=credit.hidden=true;
    for(const id of ['#sample-day-label','#sample-place','#sample-description'])$(id).textContent='';
    try{
      // Let people choose a day while optional photo credits and images load.
      const current=()=>sample.open&&run===previewRun;
      if(!window.RoamAttractionPhotos){
        Promise.all([import('./dali-attraction-photos.js?v=phase-1-photos'),import('./attraction-photo-data.js?v=spot-photos-1')])
          .then(()=>import('./attraction-photos.js?v=spot-photos-2'))
          .then(()=>{if(current()&&example)showDay(previewDay);})
          .catch(()=>{});
      }
      await Promise.all([
        import('./attractions.js?v=route-v2'),import('./travel-templates.js?v=route-v2'),import('./travel-rules.js?v=flow-2')
      ]);
      if(!current())return;
      const saved=savedExample();
      previewId=saved?.id||'';
      example=saved?library.get(saved.id).plan:window.RoamRules.generate({
        area:'erhai',days:4,pace:'standard',transport:'drive',planningMode:'manual',
        selected:['dali-old-city','dali-wuhua','dali-longkan','dali-panxi','dali-xizhou','dali-shuanglang','dali-xiaoputuo','dali-wenbi','dali-three-pagodas','dali-fengyangyi']
      });
      if(!saved)example.planningMode='manual';
      $('#sample-title').textContent=saved?saved.title:'大理 · 四天三晚';
      days.replaceChildren(...example.days.map((d,i)=>{
        const li=document.createElement('li'),b=document.createElement('button'),day=document.createElement('strong'),route=document.createElement('span');
        b.type='button';b.onclick=()=>showDay(i);
        day.textContent='第 '+(i+1)+' 天';
        route.textContent=d.stops.map(id=>window.RoamAttractions.get(id)?.name).filter(Boolean).join(' → ')||'自由安排';
        b.append(day,route);li.append(b);return li;
      }));
      days.scrollTop=0;
      showDay(Math.max(0,example.days.findIndex(d=>d.stops.length)));
      info.textContent=saved?'已保留上次编辑的行程。住宿和自选地点可进入工作台查看。':'导览会在本机保存示例副本。地图加载时，也可以沿时间轴逐站预演。';
      sampleOpen.textContent=saved?'继续编辑':'直接编辑';
      sampleOpen.disabled=guide.disabled=false;
    }catch{if(sample.open&&run===previewRun)info.textContent='示例暂时无法加载，请刷新后再试。';}
  }
  $('#home-demo').addEventListener('click',()=>{openDialog(sample);preview();});
  function startSample(guided){
    if(!example||sampleOpen.disabled)return;
    const saved=savedExample();
    if((saved?.id||'')!==previewId){preview();return;}
    const id=saved?.id||library.id();
    if(!saved){
      const title='大理四天三晚 · 示例',plan={...example,tripId:id,title,createdAt:new Date().toISOString()};
      if(!library.available()||!library.save({id,title,sample:'dali-four',mode:'manual',settings:plan.settings,plan})){
        info.textContent='浏览器无法保存副本，请检查本地存储空间。';return;
      }
    }
    location.assign(tripLink(saved||{id,area:'erhai',hasPlan:true})+(guided?'&guideDay='+(previewDay+1):''));
  }
  sampleOpen.onclick=()=>startSample(false);
  guide.onclick=()=>startSample(true);
  window.addEventListener('pageshow',()=>{library.refresh();refreshResume();if(sample.open)preview();});
  window.addEventListener('storage',e=>{if(!e.key||e.key==='roam.yunnan.journeys.v1'){library.refresh();refreshResume();if(shelf.open)showTrips();if(sample.open)preview();}});
  refreshResume();
  $('#photo-credits').addEventListener('click', () => openDialog($('#credits-dialog')));
  $('#photo-credit-link').addEventListener('click', () => openDialog($('#credits-dialog')));
  document.addEventListener('visibilitychange', syncPlayback);
  reducedMotion.addEventListener?.('change', syncPlayback);

  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
  document.querySelectorAll('.home-dialog').forEach(dialog => {
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => { if (!document.querySelector('dialog[open]')) syncPlayback(); });
  });
  $('#credits-list').innerHTML = slides.map(slide => `
    <article class="photo-credit"><img src="${slide.card}" alt="" loading="lazy"><div><h3>${slide.city} · ${slide.place}</h3><p>摄影：${slide.author} · ${slide.license}</p><a href="${slide.source}" target="_blank" rel="noopener noreferrer">原图与作者</a><a href="${slide.licenseUrl}" target="_blank" rel="noopener noreferrer">授权</a></div></article>`).join('');

  backgrounds[0].style.objectPosition = slides[0].position;
  syncPlayback();

})();
