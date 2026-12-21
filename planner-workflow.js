/* Choose places first; existing form controls retain their state and event handlers. */
(function(){
  'use strict';
  if(!document.body.matches('.planner-page.editorial-route'))return;
  document.body.classList.add('planner-workspace');
  const $=s=>document.querySelector(s),make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const form=$('#travel-form'),[dates,preferences,spots,personal]=[...form.querySelectorAll('.form-section')],aside=$('.planning-aside');
  const hero=make('section','planner-hero planner-banner');hero.setAttribute('aria-label','当前目的地摄影');
  const photo=aside.querySelector('figure');photo.classList.add('planner-banner-photo');
  const image=photo.querySelector('img');image.fetchPriority='high';
  const caption=photo.querySelector('figcaption');caption.prepend(make('span','planner-banner-kicker','THE YUNNAN JOURNAL / PLAN YOUR JOURNEY'));
  const english=caption.querySelector('small');english.id='planner-banner-english';
  const credit=make('a','planner-banner-credit');credit.target='_blank';credit.rel='noopener noreferrer';
  hero.append(photo,credit);$('.travel-main').before(hero);
  function syncBanner(){
    const place=window.RoamDestinations.items.find(item=>'/'+item.background===image.getAttribute('src'));
    if(!place)return;
    hero.style.setProperty('--planner-banner-position',place.journal.plannerPhotoPosition||place.position||'50% 50%');
    document.body.style.setProperty('--planner-page-photo','url("/'+place.background+'")');
    english.textContent=place.english;credit.textContent='摄影 / '+place.author+' ↗';credit.href=place.source;
    hero.setAttribute('aria-label',place.shortName+' · 目的地摄影');
  }
  new MutationObserver(syncBanner).observe(image,{attributes:true,attributeFilter:['src']});syncBanner();
  const placeStep=make('section','planner-step-pane');placeStep.id='choose-places-step';
  const arrangeStep=make('section','planner-step-pane');arrangeStep.id='arrange-trip-step';arrangeStep.hidden=true;
  const personalStep=make('section','planner-step-pane');personalStep.id='stay-food-step';personalStep.hidden=true;
  const destination=$('#plan-area').closest('.planner-field');destination.classList.add('planner-destination-field');
  const intro=make('div','place-step-heading');intro.append(destination);
  const quick=make('button','quick-pick-spots','选入常见地点');quick.type='button';quick.id='quick-pick-spots';intro.append(quick);
  spots.querySelector('h2').textContent='想去哪些地方？';spots.querySelector('.form-small-note').textContent='点选加入，★ 标记最想去的景点。路线在下一步自动分天。';
  personal.querySelector('h2').textContent='酒店与餐厅';personal.querySelector('.form-small-note').textContent='有订好的酒店、想吃的餐厅，可以一起加入。也可以稍后再补。';
  dates.querySelector('h2').textContent='玩几天，怎么出发';preferences.querySelector('h2').textContent='按你的喜好安排';
  for(const section of [dates,preferences,spots,personal])section.querySelector('.form-section-title>span')?.remove();
  const advanced=make('details','planner-advanced');advanced.id='planner-advanced';advanced.append(make('summary','','抵离时间、住宿片区与跨地区设置'));
  const advancedBody=make('div','planner-advanced-body');advancedBody.append($('#start-location').closest('.planner-field'),$('.end-location-field'),$('.more-regions-field'),$('#arrival-window').closest('fieldset'));advanced.append(advancedBody);dates.append(advanced);
  const next=make('button','gold-button planner-next','下一步 · 安排行程 →');next.type='button';next.id='continue-to-arrange';
  const nextNote=make('p','selection-empty-hint','先选择至少一个景点或地点，再让 AI 为你安排。');nextNote.id='selection-empty-hint';
  const modeTabs=make('div','place-mode-tabs');modeTabs.setAttribute('role','tablist');modeTabs.setAttribute('aria-label','选择地点方式');
  const recommendationPanel=make('section','place-mode-panel');recommendationPanel.id='recommended-spots-panel';recommendationPanel.setAttribute('role','tabpanel');
  const searchPanel=make('section','place-mode-panel');searchPanel.id='free-search-panel';searchPanel.hidden=true;searchPanel.setAttribute('role','tabpanel');
  const searchForm=make('div','spot-search-form');searchForm.id='spot-search-form';
  const searchInput=make('input');searchInput.type='search';searchInput.id='spot-search-keyword';searchInput.placeholder='搜索想去的景点或地点';searchInput.maxLength=100;searchInput.setAttribute('aria-label','搜索想去的景点或地点');
  const searchButton=make('button','gold-button','搜索地点 ↗');searchButton.type='button';searchForm.append(searchInput,searchButton);
  const searchHint=make('p','free-search-intro','搜索当前目的地的真实地点，确认位置后加入。酒店与餐厅放在下一步。');
  searchPanel.append(searchHint,searchForm);
  recommendationPanel.append(spots);
  [['recommend','推荐景点',recommendationPanel],['search','自由搜索',searchPanel]].forEach(([id,label,panel],index)=>{const button=make('button',index===0?'is-current':'',label);button.type='button';button.id='place-mode-'+id;button.setAttribute('role','tab');button.setAttribute('aria-selected',String(index===0));button.setAttribute('aria-controls',panel.id);button.addEventListener('click',()=>showPlaceMode(id));modeTabs.append(button);});
  const placeBody=make('div','wizard-scroll');placeBody.append(recommendationPanel,searchPanel);
  const placeFooter=make('div','wizard-footer');next.textContent='下一步 · 酒店与餐厅 →';placeFooter.append(nextNote,next);
  placeStep.append(intro,modeTabs,placeBody,placeFooter);
  const stayHint=make('section','stay-location-hint');
  const stayTitle=make('strong'),stayDetail=make('p'),staySearch=make('button','','搜索附近住宿 ↗');
  staySearch.type='button';
  staySearch.addEventListener('click',()=>window.RoamPlaceSearch.open('hotel',null,null,staySearch.dataset.keyword));
  stayHint.append(stayTitle,stayDetail,staySearch);
  const personalBody=make('div','wizard-scroll');personalBody.append(personal,stayHint);
  const personalFooter=make('div','wizard-footer'),personalBack=make('button','planner-step-back','← 返回选择景点'),personalNext=make('button','gold-button','下一步 · 规划设置 →');personalBack.type=personalNext.type='button';personalBack.id='back-to-spots';personalNext.id='continue-to-settings';personalFooter.append(personalBack,personalNext);personalStep.append(personalBody,personalFooter);
  const back=make('button','planner-step-back','← 返回调整地点');back.type='button';back.id='back-to-places';
  const compare=make('button','pc-open','对比三种玩法');
  compare.type='button';compare.onclick=()=>window.RoamJourneyController.compare();
  const submit=make('div','planner-submit-bar');submit.append($('.generation-note'),compare,$('#generate-plan'));
  const settingsBody=make('div','wizard-scroll settings-grid');settingsBody.append(dates,preferences,$('.ai-expectation'));
  back.textContent='← 返回酒店与餐厅';submit.classList.add('wizard-footer');submit.prepend(back);
  arrangeStep.append(settingsBody,submit);form.replaceChildren(placeStep,personalStep,arrangeStep);
  const nav=make('nav','planner-step-nav');nav.setAttribute('aria-label','规划步骤');
  const buttons=[['01','选择景点'],['02','酒店与餐厅'],['03','规划设置'],['04','生成路线']].map(([num,label],i)=>{const b=make('button','');b.type='button';b.append(make('span','',num),document.createTextNode(label));if(i<3)b.addEventListener('click',()=>showStep(i+1,true));else b.disabled=true;nav.append(b);return b;});
  $('.planning-heading').before(nav);$('.planning-heading .eyebrow').textContent='YOUR YUNNAN JOURNEY';$('.planning-heading p:not(.eyebrow)').textContent='先选你真正想去的地方，剩下的交给安排。';
  $('.demo-buttons')?.remove();$('.rule-explanation')?.remove();
  const heading=make('div','selection-summary-heading');heading.append(make('span','','我的地点清单'),make('strong','','0'));
  const ledger=make('div','selection-ledger');ledger.id='selection-ledger';aside.prepend(heading);aside.append(ledger,make('p','selection-summary-footnote','地点会保留在当前浏览器，调整后可以重新安排。'));
  function update(){
    const ids=[...form.querySelectorAll('input[name=spot]:checked')].map(n=>n.value),custom=window.RoamPlannerPersonal.context().places;
    const zones=new Map();
    for(const id of ids){
      const zone=window.RoamAttractions.get(id)?.zone;
      if(zone)zones.set(zone,(zones.get(zone)||0)+1);
    }
    const [zone,count]=[...zones].sort((a,b)=>b[1]-a[1])[0]||[];
    const hasHotel=custom.some(p=>p.kind==='hotel');
    stayHint.hidden=hasHotel||!zone;
    if(!stayHint.hidden){
      stayTitle.textContent='还没订酒店？可以先看'+zone;
      stayDetail.textContent='你选的景点中，有 '+count+' 个在这里。按景点分布推荐，预订前请核对到店路线。';
      const lead=ids.map(id=>window.RoamAttractions.get(id)).find(spot=>spot?.zone===zone);
      staySearch.dataset.keyword=lead.name+' 酒店';
      staySearch.textContent='搜索'+lead.name+'附近住宿 ↗';
    }
    personalNext.textContent=!custom.some(p=>['hotel','restaurant'].includes(p.kind))?'暂不添加，去规划设置 →':'下一步 · 规划设置 →';
    heading.querySelector('strong').textContent=String(ids.length+custom.length);ledger.replaceChildren();
    if(!ids.length&&!custom.length)ledger.append(make('p','selection-ledger-empty','还没有想去的地方。可以从左侧景点开始选，也可以搜索自己的酒店和餐厅。'));
    for(const id of ids){const spot=window.RoamAttractions.get(id),row=make('div','selection-ledger-row'),remove=make('button','','×');remove.type='button';remove.setAttribute('aria-label','从清单移除'+spot.name);remove.addEventListener('click',()=>{const input=form.querySelector('input[name=spot][value="'+id+'"]');input.checked=false;input.dispatchEvent(new Event('change',{bubbles:true}));});row.append(make('span','',spot.name),remove);ledger.append(row);}
    for(const p of custom){const row=make('div','selection-ledger-row'),remove=make('button','','×');remove.type='button';remove.setAttribute('aria-label','从清单移除'+p.name);remove.addEventListener('click',()=>window.RoamPlannerPersonal.remove(p.id));row.append(make('span','',p.name),make('small','',p.kind==='hotel'?'住宿':p.kind==='restaurant'?'用餐':'自选'),remove);ledger.append(row);}
    next.disabled=!ids.length&&!custom.length;$('#selection-empty-hint').hidden=!next.disabled;buttons[1].disabled=buttons[2].disabled=next.disabled;
    form.querySelectorAll('input[name=spot]').forEach(input=>input.closest('.planner-choice-row').classList.toggle('is-selected',input.checked));
  }
  function showPlaceMode(mode){
    const recommendation=mode==='recommend';recommendationPanel.hidden=!recommendation;searchPanel.hidden=recommendation;
    modeTabs.querySelectorAll('button').forEach(button=>{const active=button.id==='place-mode-'+mode;button.classList.toggle('is-current',active);button.setAttribute('aria-selected',String(active));});
  }
  function showStep(step,push=false){
    const before=Number(document.body.dataset.plannerStep);
    update();if((step===2||step===3)&&next.disabled)return;
    placeStep.hidden=step!==1;personalStep.hidden=step!==2;arrangeStep.hidden=step!==3;document.body.dataset.plannerStep=String(step);
    buttons.forEach((b,i)=>{b.classList.toggle('is-current',i+1===step);if(i+1===step)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current');});
    const titles={1:['先选地点，再出发。','从推荐景点中挑选，也可以搜索自己想去的地方。'],2:['安顿住处，也安排好每一餐。','添加酒店与餐厅；还没决定，可以跳过这一步。'],3:['按你的节奏，安排这一程。','选择天数、旅行偏好和出行方式，再生成路线。']};
    $('#planning-title').textContent=titles[step][0];$('.planning-heading p:not(.eyebrow)').textContent=titles[step][1];
    if(document.body.dataset.plannerView==='edit'){const qs=new URLSearchParams(location.search);qs.set('step',String(step));const selected=[...form.querySelectorAll('input[name=spot]:checked')].map(input=>input.value),must=[...form.querySelectorAll('input[name=must]:checked')].map(input=>input.value);if(selected.length)qs.set('spots',selected.join(','));else qs.delete('spots');if(must.length)qs.set('must',must.join(','));else qs.delete('must');const method=push&&before!==step?'pushState':'replaceState';
      history[method]({plannerStep:step,trip:qs.get('trip'),place:qs.get('place')},'',location.pathname+'?'+qs);
      if(push&&before!==step)window.RoamJourneyController.saveStep();
    }
    if($('#arrival-window').value!=='full'||$('#departure-window').value!=='full'||$('#arrival-time').value||$('#departure-time').value||!$('#same-end').checked||$('#additional-areas input:checked'))advanced.open=true;
  }
  next.addEventListener('click',()=>showStep(2,true));back.addEventListener('click',()=>showStep(2,true));personalBack.addEventListener('click',()=>showStep(1,true));personalNext.addEventListener('click',()=>showStep(3,true));
  form.addEventListener('change',update);new MutationObserver(update).observe($('#personal-places-list'),{childList:true,subtree:true});new MutationObserver(update).observe($('#planner-spot-choices'),{childList:true,subtree:true});$('#plan-area').addEventListener('change',()=>showStep(1));
  function searchPlaces(){if(searchInput.value.trim().length<2){searchHint.textContent='请输入至少两个字，再搜索你想去的地方。';searchInput.focus();return;}window.RoamPlaceSearch.open('other',null,null,searchInput.value.trim());}
  searchButton.addEventListener('click',searchPlaces);searchInput.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();event.stopPropagation();searchPlaces();}});
  quick.addEventListener('click',()=>{const draft=window.RoamRules.generate(window.RoamPlannerPersonal.settings());for(const id of draft.days.flatMap(d=>d.stops)){const input=form.querySelector('input[name=spot][value="'+id+'"]');if(input&&!input.checked){input.checked=true;input.dispatchEvent(new Event('change',{bubbles:true}));}}update();});
  const references=make('details','result-references');references.id='result-references';references.append(make('summary','','出发前要确认的事'));
  const referenceBody=make('div','result-reference-body');referenceBody.append($('#result-photo-note'),$('#template-reason'),$('#plan-warnings'));references.append(referenceBody);$('.travel-result-layout').after(references);
  const aiPanel=$('#ai-result-summary'),aiDetails=make('details','ai-result-summary');aiDetails.id=aiPanel.id;aiDetails.hidden=aiPanel.hidden;aiDetails.append(make('summary','','为什么这样安排？'));while(aiPanel.firstChild)aiDetails.append(aiPanel.firstChild);aiPanel.replaceWith(aiDetails);
  const refreshWarnings=()=>{const count=$('#plan-warnings').querySelectorAll('p').length;references.querySelector('summary').textContent='出发前要确认的事'+(count?' · '+count+' 条':'');if($('#plan-warnings .critical-warning'))references.open=true;};new MutationObserver(refreshWarnings).observe($('#plan-warnings'),{childList:true,subtree:true});refreshWarnings();
  $('#edit-plan').textContent='调整地点';$('#regenerate-plan').textContent='重新安排';$('#save-plan').firstChild.textContent='保存行程 ';
  const waitDialog=make('dialog','wizard-generation-dialog');waitDialog.id='wizard-generation-dialog';waitDialog.setAttribute('aria-labelledby','wizard-generation-title');
  const waitVisual=make('div','generation-orbit');waitVisual.setAttribute('aria-hidden','true');
  const waitKicker=make('p','step-kicker','04 / YOUR JOURNEY IS TAKING SHAPE'),waitTitle=make('h2','','正在安排，你的云南之旅');waitTitle.id='wizard-generation-title';
  const waitCopy=make('p','generation-description','DeepSeek 正在结合你选的地点与旅行偏好编排。生成后还会核验道路交通。');
  const progress=$('#ai-generation-progress'),dismissWait=make('button','wizard-dismiss','返回调整');dismissWait.id='dismiss-generation';dismissWait.type='button';dismissWait.hidden=true;dismissWait.addEventListener('click',dismiss);
  const waitInfo=make('section','generation-info'),summary=make('strong'),elapsed=make('span','generation-elapsed');
  const chosen=make('div','generation-places'),infoLine=make('div','generation-summary');
  infoLine.append(summary,elapsed);waitInfo.append(infoLine,chosen);
  waitDialog.append(waitKicker,waitVisual,waitTitle,waitCopy,waitInfo,progress,dismissWait);document.body.append(waitDialog);
  const steps=make('ol','generation-steps'),track=make('div','generation-clock');
  steps.setAttribute('aria-label','行程生成进度');
  for(const label of ['地点与偏好','AI 编排','路线校验'])steps.append(make('li','',label));
  waitCopy.after(steps);infoLine.after(track);
  waitTitle.setAttribute('aria-live','polite');
  const reference=make('details','generation-reference'),toggle=make('summary'),routeList=make('div','generation-days');
  const copyButton=make('button','generation-copy','另存为手动行程'),referenceNote=make('p');
  copyButton.type='button';
  reference.append(toggle,routeList,referenceNote,copyButton);waitInfo.after(reference);
  let clock=0,referencePlan=null;
  function stopClock(){clearInterval(clock);clock=0;}
  function dismiss(){
    endGeneration();
    if(document.body.dataset.plannerView==='result')window.RoamJourneyController.ensureTraffic();
  }
  waitDialog.addEventListener('close',()=>{if(!waitDialog.open)stopClock();});
  waitDialog.addEventListener('cancel',event=>{event.preventDefault();if(waitDialog.dataset.state==='loading')$('#cancel-ai-generation').click();else dismiss();});

  function preview(settings){
    referencePlan=null;reference.hidden=true;reference.open=false;routeList.replaceChildren();
    if(innerWidth<951)return;
    // Work on a separate template. Keep only selected stops and preserve hotel/meal slots.
    const R=window.RoamRules,places=window.RoamTraffic;
    const draft=R.generate({...settings,planningMode:'manual'});
    draft.planningMode='manual';
    for(const d of draft.days){
      d.stops=d.stops.filter(id=>settings.selected.includes(id));
      delete d.traffic;
    }
    const checked=R.validatePlan(draft);
    if(!checked?.validation.valid)return;
    for(const d of checked.days){
      const row=make('div'),names=places.entries(d,checked.settings).map(e=>e.name);
      row.append(make('strong','','第 '+d.dayNumber+' 天'),make('span','',names.join(' → ')||(d.type==='transfer'?'跨地区转场，班次待确认':'自由安排')));
      routeList.append(row);
    }
    if(checked.unassigned.length){
      const row=make('div');
      row.append(make('strong','','待安排'),make('span','',checked.unassigned.map(id=>window.RoamAttractions.get(id).name).join('、')));
      routeList.append(row);
    }
    referencePlan=checked;
    reference.hidden=false;copyButton.hidden=true;copyButton.disabled=false;
    toggle.textContent='先看本地参考路线';
    referenceNote.textContent='查看时 AI 会继续生成。取消后可另存这份模板路线，交通仍待核实。';
  }
  copyButton.addEventListener('click',()=>{
    if(!referencePlan||waitDialog.dataset.state!=='error'||copyButton.disabled)return;
    const library=window.RoamTripLibrary,controller=window.RoamJourneyController;
    const source=controller.context().trip,settings=referencePlan.settings,id=library.id();
    const title=(source?.title||window.RoamDestinations.get(settings.area)?.city||'云南旅行').slice(0,60)+' · 参考路线';
    const copy={...referencePlan,tripId:id,title,createdAt:new Date().toISOString()};
    copyButton.disabled=true;
    if(!library.save({id,title,mode:'manual',startDate:settings.startDate,settings,plan:copy})){
      copyButton.disabled=false;
      referenceNote.textContent='浏览器未能保存副本，请检查可用空间。原行程未改动。';return;
    }
    endGeneration();controller.open(id);controller.notify('已另存参考路线，可在工作台继续调整。');
  });
  function generationStage(stage){
    const checking=stage==='checking';
    waitDialog.dataset.stage=stage;
    waitTitle.textContent=checking?'正在核对返回的路线':'正在编排你的行程';
    waitCopy.textContent=checking?'正在核对景点、行程日期和固定地点。':'已提交旅行偏好，正在等待 DeepSeek 返回方案。';
    for(const [i,item] of [...steps.children].entries()){
      const current=checking?2:1;
      item.className=i<current?'complete':i===current?'current':'';
      if(i===current)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
    }
    // Allow a paint before validation. Never wait for a frame in a background tab.
    if(checking&&!document.hidden)return new Promise(resolve=>{
      const fallback=setTimeout(resolve,80);
      requestAnimationFrame(()=>{clearTimeout(fallback);setTimeout(resolve,0);});
    });
  }
  function beginGeneration(settings,limitMs){
    stopClock();
    const started=performance.now();
    const places=[...settings.selected.map(id=>window.RoamAttractions.get(id)?.name),...settings.personalPlaces.map(p=>p.name)].filter(Boolean);
    const cities=settings.areas.map(id=>window.RoamDestinations.get(id)?.city).filter(Boolean);
    waitDialog.dataset.state='loading';waitDialog.removeAttribute('data-reason');
    generationStage('waiting');
    waitKicker.textContent='04 / 生成行程';
    summary.textContent=(cities.join(' · ')||'云南')+' · '+settings.days+' 天 · 已选 '+places.length+' 处';
    chosen.replaceChildren(...places.map(name=>make('span','',name)));
    try{preview(settings);}catch{reference.hidden=true;referencePlan=null;}
    track.textContent='本次最多等待 '+Math.ceil(limitMs/1000)+' 秒';
    function tick(){
      const seconds=Math.floor((performance.now()-started)/1000);
      elapsed.textContent='已等待 '+seconds+' 秒';
      if(waitDialog.dataset.stage!=='waiting')return;
      if(seconds>=60)waitCopy.textContent='还没收到完整方案。你可以继续等待，也可以取消后重试。';
      else if(seconds>=20)waitCopy.textContent='仍在等待方案。取消后会保留已选地点和偏好。';
    }
    tick();clock=setInterval(tick,1000);
    dismissWait.hidden=true;progress.hidden=false;
    if(!waitDialog.open)waitDialog.showModal();
    $('#cancel-ai-generation').focus({preventScroll:true});
    waitDialog.scrollTop=0;chosen.scrollTop=0;
    buttons[3].classList.add('is-current');
  }
  function generationFailed(reason){
    stopClock();waitDialog.dataset.state='error';
    const msg=$('#ai-generation-message'),retry=$('#retry-ai-generation');
    const titles={user:'已取消本次生成',timeout:'等待行程超时',NETWORK:'暂时连不上规划服务',
      BUSY:'规划服务正忙',INPUT_INVALID:'请调整旅行安排',KEY_NOT_CONFIGURED:'AI 服务尚未配置',
      BAD_RESPONSE:'未收到完整的行程',INVALID_PLAN:'路线未通过校验',PROVIDER_ERROR:'AI 服务暂不可用'};
    if(reason==='AI_RESULT_REJECTED'&&msg.textContent.includes('超时'))reason='timeout';
    waitDialog.dataset.reason=reason;
    waitTitle.textContent=titles[reason]||'这次安排还未完成';
    waitCopy.textContent='已保留本次地点和偏好，原行程未改动。';
    track.textContent='';
    if(reason==='user')msg.textContent='已取消请求。重新生成时，无需再填写偏好。';
    if(reason==='timeout')msg.textContent=reference.hidden?'服务未能及时返回方案，请稍后重试。':'服务未能及时返回方案。可以稍后重试，或先查看本地参考路线。';
    if(reason==='INPUT_INVALID')retry.hidden=true;
    retry.textContent=reason==='user'?'重新生成':'按原偏好重试';
    dismissWait.textContent=document.body.dataset.plannerView==='result'?'回到原行程':'返回调整';
    dismissWait.hidden=false;
    toggle.textContent='查看并另存本地参考路线';
    referenceNote.textContent='按本地模板排列，交通尚未核实。副本可以编辑，不会替换原行程。';
    copyButton.hidden=false;
    waitDialog.scrollTop=0;
    (retry.hidden?dismissWait:retry).focus({preventScroll:true});
  }
  function endGeneration(){stopClock();referencePlan=null;progress.hidden=true;waitDialog.close();buttons[3].classList.remove('is-current');}
  function restoreStep(state){
    if(!state?.plannerStep||document.body.dataset.plannerView!=='edit')return false;
    const qs=new URLSearchParams(location.search);
    const current=window.RoamJourneyController.context();
    if(qs.get('view')!=='edit'||(current.trip?.id||null)!==state.trip||current.settings.area!==state.place)return false;
    showStep(next.disabled?1:state.plannerStep);
    window.RoamJourneyController.saveStep();
    return true;
  }
  window.RoamPlannerUI=Object.freeze({showStep,restoreStep,update,showPlaceMode,beginGeneration,generationStage,generationFailed,endGeneration});
  const initialStep=Number(new URLSearchParams(location.search).get('step'));showStep([1,2,3].includes(initialStep)&&!next.disabled?initialStep:1);showPlaceMode('recommend');
})();
