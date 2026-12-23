/* Desktop canvas and conversational assistant share the persisted journey model. */
(function(root){
 'use strict';
 const $=s=>document.querySelector(s),C=()=>root.RoamJourneyController,A=root.RoamAttractions,E=root.RoamJourneyEdit,M=root.RoamTripModel,F=root.RoamTraffic;
 const colors=['#3f6b51','#b4884f','#668a89','#9b6f5b'];
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const button=(label,fn,cls='')=>{const b=node('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
 // Keep button text for accessible names and for the original narrow layout.
 const paths={
  find:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zm-2 5 6 6',
  library:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v5H3z M14 15h7v5h-7z',
  assist:'M10 3Q10 11 2 12Q10 13 10 21Q11 13 19 12Q11 11 10 3Z M19 2v5m-2.5-2.5h5',
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
  undo:'M9 5L3 11l6 6M4 11h11q6 0 6 6v2',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2',
  edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',
  export:'M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6',
  check:'M2 12h5l3-8 4 16 3-8h5',
  route:'M5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 1 0 0 5ZM19 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 1 0 0 5ZM8 5.5h9a3.25 3.25 0 0 1 0 6.5H7a3.25 3.25 0 0 0 0 6.5h9',
  compact:'M4 5h16M4 10h16M4 15h16M4 20h16',
  fit:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6'
 };
 function withIcon(b,key){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',paths[key]);svg.append(path);svg.classList.add('wb-icon');
  b.title=b.textContent;b.prepend(svg);return b;
 }
 const clone=x=>JSON.parse(JSON.stringify(x));
 let plan=null,cache=new Map(),tripId='',selected='',mode='all',active=0,scale=1,pan={x:18,y:18},fitMode=true,drag=null,placement=null;
 let redrawAfterDrag=false;
 let dragFrame=0,dragPointer=null;
 let view={assistant:true,map:false};try{view={...view,...JSON.parse(localStorage.getItem('roam.workbench.view')||'{}')};}catch{}
  const desktop=()=>innerWidth>=951;
  let restoreAssistant=false;
  if(desktop()&&view.map&&view.assistant){view.assistant=false;restoreAssistant=true;}
 const shell=$('#workbench-shell');if(!shell)return;
  const saveIndicator=$('#save-status');if(saveIndicator){const statusLine=$('.wb-statusline');if(statusLine)statusLine.prepend(saveIndicator);}
 let legacy=$('.wb-legacy');if(!legacy){legacy=node('div','wb-legacy');legacy.hidden=true;$('#result-section').append(legacy);}
 const legacyPool=$('#unassigned-spots');if(legacyPool)legacy.append(legacyPool);
 for(const id of ['unassigned-spots','result-days','day-itinerary','plan-warnings'])if(!$('#'+id)){const hook=node('div');hook.id=id;legacy.append(hook);}
 shell.className='wb2-shell';shell.replaceChildren();
 const assistant=node('aside','wb2-assistant'),canvas=node('section','wb2-canvas'),mapPanel=node('aside','wb2-map-panel');shell.append(assistant,canvas,mapPanel);
 assistant.setAttribute('aria-label','漫游助手对话');canvas.setAttribute('aria-label','可缩放行程画布');
 const ah=node('header','wb2-pane-head');ah.append(node('strong','','✦ 漫游助手'),button('云南体验',()=>openLocal(),'lx-open'),button('收起',()=>collapse('assistant')));
 const chatList=node('div','wb2-chat-list'),profile=node('details','wb2-profile'),quick=node('div','wb2-quick'),chatForm=node('form','wb2-chat-form'),input=node('textarea');input.placeholder='告诉我你的想法，例如：带父母出游，第二天少走一点路';input.rows=3;input.maxLength=2000;
 const send=node('button','wb2-send','发送');send.type='submit';const stop=node('button','wb2-stop','停止回复');stop.type='button';stop.hidden=true;chatForm.append(input,stop,send);assistant.append(ah,profile,chatList,quick,chatForm);
 const ch=node('header','wb2-canvas-head'),tools=node('div','wb2-zoom-tools'),zoomLabel=node('span','','100%');tools.append(button('−',()=>zoom(scale-.1)),zoomLabel,button('＋',()=>zoom(scale+.1)),button('适合窗口',fit));
 const pendingButton=button('待安排',()=>{pool.hidden=!pool.hidden;},'wb2-pending-button');
 const outingButton=button('途中调整',()=>openOuting(),'wb2-outing');
 const reviewButton=button('行程体检',()=>openReview(),'wb2-review');
 const controls=node('div','wb2-canvas-controls');
 const optimize=button('优化路线',openOptimizer,'wb2-optimize'),addPlace=button('＋ 添加地点',()=>search(active),'wb2-add-place');
 const recheck=button('重查交通',()=>$('#traffic-recheck').click(),'wb2-recheck');
 const canvasLabel=node('span','wb2-label','每日行程');
 canvasLabel.title='滚轮浏览 · 触控板捏合缩放 · 拖动卡片排序';
 const compact=button('紧凑',()=>setCompact(!canvas.classList.contains('compact')),'wb2-density');
 const display=node('div','wb2-display');
 if(desktop()){
  withIcon(reviewButton,'check');withIcon(optimize,'route');
  withIcon(compact,'compact');compact.title='紧凑视图 · 收起卡片操作与备注';
  withIcon(tools.lastChild,'fit');
  tools.firstChild.setAttribute('aria-label','缩小行程');
  tools.children[2].setAttribute('aria-label','放大行程');
  $('#traffic-verification').after(withIcon(recheck,'refresh'));
  display.append(compact,tools);
  controls.append(reviewButton,optimize,outingButton,addPlace,pendingButton);
  ch.append(canvasLabel,controls,display);
 }else{
  controls.append(reviewButton,optimize,outingButton,addPlace,pendingButton,recheck,tools);
  ch.append(node('span','','滚轮上下浏览 · 触控板捏合缩放 · 拖动卡片排序'),controls);
 }
 function setCompact(value){
  // Keep the first visible card anchored when the list above it changes height.
  const bounds=viewport.getBoundingClientRect();
  const anchor=[...world.querySelectorAll('.wb2-card')].find(card=>{
   const r=card.getBoundingClientRect();
   return r.right>bounds.left&&r.left<bounds.right&&r.bottom>bounds.top&&r.top<bounds.bottom;
  });
  const top=anchor?.getBoundingClientRect().top;
  canvas.classList.toggle('compact',value);
  compact.setAttribute('aria-pressed',String(value));
  compact.title=value?'返回完整视图':'紧凑视图 · 收起卡片操作与备注';
  for(const card of world.querySelectorAll('.expanded-card')){
   card.classList.remove('expanded-card');
   card.querySelector('.wb2-expand-card')?.setAttribute('aria-expanded','false');
  }
  if(anchor&&pan.y<18)pan.y+=top-anchor.getBoundingClientRect().top;
  transform();
  if(view.map&&mode==='single')revealSelection();
 }

 const viewport=node('div','wb2-viewport'),world=node('div','wb2-world'),pool=node('div','wb2-pool');pool.hidden=true;viewport.append(world);canvas.append(ch,viewport,pool);
 const timeline=node('div','wb2-timeline'),track=node('div','wb2-track'),rail=node('div');
 track.append(rail);track.tabIndex=0;track.setAttribute('aria-label','横向浏览行程');
 const prev=button('← 前一天',()=>slide(1)),nextDay=button('后一天 →',()=>slide(-1));
 const position=node('span','wb2-position');
 const jump=node('select','wb2-jump');
 jump.setAttribute('aria-label','跳到指定日期');
 jump.addEventListener('change',()=>{
  if(!jump.value)return;
  if(jump.value==='find'){jump.value='';openFinder();return;}
  const index=Number(jump.value)-1;
  jump.value='';pan.y=18;
  if(view.map)daySelection(index);
  else{
   active=index;C().setActiveDay(index);
   if(view.assistant&&browsing&&plan.days[index].type!=='transfer'){
    targetDay.value=String(index+1);listSpots();
   }
  }
  revealDay(index);
  world.children[index].querySelector('.wb2-date-badge').focus({preventScroll:true});
 });
 function updateJump(){
  const labels=plan.days.map((day,i)=>{
   const date=M.dayDate(plan.settings.startDate,i);
   return '第 '+(i+1)+' 天'+(date?' · '+date.slice(5):'')+' · '+(day.type==='transfer'?'转场':entries(day).length+' 站');
  });
  const key=labels.join('|');
  if(jump.dataset.key===key)return;
  jump.dataset.key=key;
  jump.replaceChildren(new Option('跳转日期',''),new Option('查找站点…','find'),...labels.map((label,i)=>new Option(label,String(i+1))));
 }
 timeline.append(jump,prev,track,position,nextDay);canvas.append(timeline);timeline.hidden=true;
 function slide(direction){pan.x+=direction*312*scale;transform();}
 track.addEventListener('scroll',()=>{
  if(timeline.hidden)return;
  if(Math.abs(track.scrollLeft+pan.x-18)>1){pan.x=18-track.scrollLeft;transform();}
 });
 function revealDay(i){
  const left=pan.x+i*312*scale,right=left+290*scale;
  if(left<17)pan.x+=18-left;
  else if(right>viewport.clientWidth-17)pan.x+=viewport.clientWidth-18-right;
  transform();
 }
 const mh=node('header','wb2-pane-head');const expand=button('展开地图',()=>fullMap(!shell.classList.contains('map-wide')));
 mh.append(node('strong','','路线地图'),expand,button('收起',()=>collapse('map')));
 function fullMap(value){
  shell.classList.toggle('map-wide',value);if(!value&&selected)revealSelection();expand.textContent=value?'返回分栏':'展开地图';
  requestAnimationFrame(()=>{root.RoamWorkbenchMap?.resize();scheduleMap();});
 }
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&shell.classList.contains('map-wide')&&!document.querySelector('dialog[open]'))fullMap(false);});
 const divider=node('div','wb2-divider');
 divider.setAttribute('role','separator');divider.setAttribute('aria-label','调整地图宽度');
 divider.setAttribute('aria-orientation','vertical');divider.tabIndex=0;divider.title='左右拖动调整地图宽度，双击还原';
 mapPanel.append(divider);
 function setMapWidth(px){
  const width=Math.round(Math.max(320,Math.min(px,shell.clientWidth-500)));
  shell.style.setProperty('--map-width',width+'px');divider.setAttribute('aria-valuenow',width);
 }
 divider.addEventListener('pointerdown',e=>{if(e.button===0)divider.setPointerCapture(e.pointerId);});
 divider.addEventListener('pointermove',e=>{if(divider.hasPointerCapture(e.pointerId))setMapWidth(shell.getBoundingClientRect().right-e.clientX);});
 divider.addEventListener('dblclick',()=>shell.style.removeProperty('--map-width'));
 divider.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();setMapWidth(mapPanel.clientWidth+(e.key==='ArrowLeft'?32:-32));}});
 const mapTabs=node('div','wb2-map-tabs'),map=node('div','wb2-map');
 map.id='workbench-map';map.setAttribute('role','region');map.setAttribute('aria-label','行程路线地图');
 const stage=node('div','wb2-map-stage'),stops=node('div','wb2-stop-list');
 const mapStatus=node('div','wb2-map-status'),statusText=node('span');
 const retryMap=button('重试地图',()=>{
  delete map.dataset.state;listMode=false;drawMap();C().ensureTraffic();
 });
 mapStatus.append(statusText,retryMap);
 const focusBox=node('section','wb2-route-focus');
 const focusCopy=node('div','wb2-route-copy'),focusMeta=node('small'),focusName=node('strong'),focusNote=node('p');
 focusCopy.setAttribute('aria-live','polite');
 focusCopy.append(focusMeta,focusName,focusNote);
 const controlsRow=node('div','wb2-route-controls');
 const back=button('← 上一站',()=>stepStop(-1)),forward=button('下一站 →',()=>stepStop(1));
 function choosePosition(spot){
  if(!spot)return;
  const currentTrip=tripId;
  root.RoamPlaceSearch.bind(spot,poi=>{
   if(currentTrip!==tripId)return;
   const next=clone(plan),day=next.days.find(d=>d.stops.includes(spot.id));
   if(!day)return;
   const bindings=root.RoamPersonalPlaces.normalizeBindings({...next.settings.poiBindings,[spot.id]:poi});
   if(!bindings[spot.id]){C().notify('位置与景点地区不符，请重新选择。');return;}
   next.settings.poiBindings=bindings;delete day.traffic;
   C().update(next,'确认地图位置：'+spot.name);
  });
 }
 const bind=button('确认位置',()=>choosePosition(A.get(bind.dataset.stop)));
 const modeField=node('label','wb2-leg-mode'),transport=node('select');
 modeField.append(node('span','','本段交通'),transport);
 for(const [value,label] of [['','跟随行程'],['walk','步行'],['drive','驾车'],['public','公交']]){
  transport.add(new Option(label,value));
 }
 modeField.hidden=true;
 transport.addEventListener('change',()=>{
  const next=clone(plan),day=next.days[active],list=F.entries(day,next.settings);
  const i=list.findIndex(e=>e.key===selected);
  if(i<0||!selectedTo||list[i+1]?.key!==selectedTo)return;
  const key=F.legKey(day,list[i],list[i+1]);
  const modes={...next.settings.legModes};
  if(transport.value)modes[key]=transport.value;else delete modes[key];
  next.settings.legModes=modes;delete day.traffic;
  if(!C().update(next,'调整交通：'+list[i].name+' → '+list[i+1].name))scheduleMap();
 });
 const seeCard=button('查看卡片',()=>{
  if(shell.classList.contains('map-wide'))fullMap(false);
  revealSelection(true);
 });
 controlsRow.append(back,seeCard,bind,forward);focusBox.append(focusCopy,modeField,controlsRow);
 let selectedTo='',listMode=false,stopListKey='',mapDraw=0,focusRequest=0;
 const listToggle=button('站点列表',()=>{
  listMode=!listMode;showMapState();
  if(!listMode)requestAnimationFrame(()=>root.RoamWorkbenchMap?.resize());
 },'wb2-list-toggle');
 expand.before(listToggle);
 // Find an existing stop across the whole trip, independently of the map's day filter.
 const finder=node('dialog','wb-find');
 finder.setAttribute('aria-label','查找行程站点');
 const findButton=withIcon(button('查找站点',openFinder,'wb-find-button'),'find');
 findButton.setAttribute('aria-haspopup','dialog');
 if(desktop()){
  listToggle.before(findButton);
  document.body.append(finder);
 }
 const findHead=node('header'),findQuery=node('input'),findRows=node('div','wb-find-rows');
 const findClose=button('×',()=>finder.close());
 findClose.setAttribute('aria-label','关闭查找');
 findHead.append(node('h2','','查找行程站点'),findClose);
 const findCount=node('span'),findBar=node('div','wb-find-bar');
 findCount.setAttribute('role','status');
 const missingOnly=button('仅看待定位',()=>{
  missingOnly.setAttribute('aria-pressed',String(missingOnly.getAttribute('aria-pressed')!=='true'));
  filterStops();findQuery.focus();
 });
 findBar.append(findCount,missingOnly);
 findQuery.type='search';findQuery.autocomplete='off';
 findQuery.placeholder='搜索名称、片区或日期，例如 喜洲、海西、5月12日';
 findQuery.setAttribute('aria-label','搜索行程站点');
 findQuery.setAttribute('role','combobox');findQuery.setAttribute('aria-expanded','true');
 findRows.id='wb-find-results';findRows.setAttribute('role','listbox');
 findRows.setAttribute('aria-label','匹配的站点');
 findQuery.setAttribute('aria-controls',findRows.id);
 finder.append(findHead,findQuery,findBar,findRows,node('footer','','↑ ↓ 选择站点　 Enter 定位到行程　 Esc 关闭'));
 let findItems=[],findIndex=-1;
 function openFinder(){
  if(!plan||finder.open)return;
  findQuery.value='';missingOnly.setAttribute('aria-pressed','false');
  indexStops(mapDays());
  finder.showModal();findQuery.focus();
 }
 function indexStops(days){
  const items=[];
  for(const day of days){
   const n=day.dayNumber,date=M.dayDate(plan.settings.startDate,n-1);
   const dateText=date?date.slice(5).replace('-','/'):'';
   const chineseDate=date?Number(date.slice(5,7))+'月'+Number(date.slice(8))+'日':'';
   const located=new Set(day.points.map(p=>p.key));
   day.list.forEach((e,i)=>{
    const name=e.name+(e.role==='start'?' · 出发':e.role==='end'?' · 返回':'');
    const zone=e.spot?.zone||e.place?.address||'自选地点';
    const title='第 '+n+' 天',time=plan.days[n-1].timings?.[e.key]?.start;
    const detail=[dateText,'第 '+(i+1)+' 站',time,zone].filter(Boolean).join(' · ');
    const text=[title,date,chineseDate,name,detail,e.place?.name].join(' ').replace(/\s/g,'').toLowerCase();
    items.push({n,name,detail,text,key:e.key,located:located.has(e.key),color:day.color});
   });
  }
  if(finder.open&&JSON.stringify(items)===JSON.stringify(findItems))return;
  const previous=finder.open&&findRows.children[findIndex]?.item;
  findItems=items;filterStops(previous);
 }
 function filterStops(previous){
  const words=findQuery.value.trim().toLowerCase().replace(/第\s*(\d+)\s*天/g,'第$1天').replace(/day\s*(\d+)/g,'第$1天').split(/\s+/);
  const only=missingOnly.getAttribute('aria-pressed')==='true';
  const items=findItems.filter(x=>(!only||!x.located)&&words.every(w=>x.text.includes(w)));
  findCount.textContent='全程 '+findItems.length+' 站 · 匹配 '+items.length+' 站';
  findRows.replaceChildren(...items.map((item,i)=>{
   const row=button('',()=>{
    finder.close();daySelection(item.n-1,item.key);
    if(!shell.classList.contains('map-wide'))revealSelection(true);
   });
   row.item=item;
   row.id='wb-find-'+i;row.tabIndex=-1;row.setAttribute('role','option');
   row.setAttribute('aria-selected','false');
   row.style.setProperty('--day',item.color);
   const copy=node('span');
   copy.append(node('strong','',item.name),node('small','',item.detail));
   row.append(node('b','','第 '+item.n+' 天'),copy,node('small',item.located?'':'missing',item.located?'已定位':'待定位'));
   return row;
  }));
  findRows.scrollTop=0;findIndex=-1;findQuery.removeAttribute('aria-activedescendant');
  if(!items.length){
   findRows.append(node('p','',!findItems.length?'还没有安排站点。':only?'没有匹配的待定位站点，可关闭筛选查看全部。':'未找到站点，试试更短的名称或日期。'));
  }else{
   const index=previous?items.findIndex(x=>x.key===previous.key&&x.n===previous.n):0;
   highlightResult(Math.max(0,index));
  }
 }
 function highlightResult(index){
  findRows.children[findIndex]?.setAttribute('aria-selected','false');
  findIndex=index;
  const row=findRows.children[index];
  row.setAttribute('aria-selected','true');findQuery.setAttribute('aria-activedescendant',row.id);
  if(finder.open)row.scrollIntoView({block:'nearest'});
 }
 findQuery.oninput=()=>filterStops();
 findQuery.onkeydown=event=>{
  if(event.isComposing)return;
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();finder.close();return;
  }
  if(findIndex<0)return;
  if(event.key==='Enter'){event.preventDefault();findRows.children[findIndex].click();}
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   event.preventDefault();
   highlightResult(Math.max(0,Math.min(findRows.childElementCount-1,findIndex+(event.key==='ArrowDown'?1:-1))));
  }
 };
 finder.onclick=e=>{if(e.target===finder)finder.close();};
 finder.onclose=()=>{if(!finder.open){findItems=[];findRows.replaceChildren();findQuery.value='';}};

 stage.append(map,stops);mapPanel.append(mh,mapTabs,mapStatus,stage,focusBox);
 // Keep legacy hooks for save, history and generation; only this module renders the result.
 const top=$('.wb-actions');const assistantToggle=button('AI 助手',()=>togglePane(false)),mapToggle=button('路线地图',()=>collapse('map'));
 let browsing=false,guidePanel=null;
 // Only the explicit sample tour uses this pane. Never persist the temporary layout.
 function startGuide(number){
  if(!number||!desktop())return;
  const savedView={...view},savedRestore=restoreAssistant,savedBrowsing=browsing;
  const panel=node('section','wb-tour'),top=node('header'),progress=node('small');
  const list=node('div','tour-list'),seen=new Set();
  panel.setAttribute('aria-label','示例导览');
  progress.setAttribute('role','status');
  top.append(node('span','','大理行程导览'),progress);
  const leave=button('结束导览',()=>{finish();assistantToggle.focus();},'tour-leave');
  panel.append(top,list,leave);
  function finish(){
   panel.remove();assistant.classList.remove('touring');guidePanel=null;
   view=savedView;restoreAssistant=savedRestore;browsing=savedBrowsing;updateLayout();
  }
  guidePanel={finish};
  view={assistant:true,map:false};restoreAssistant=false;browsing=false;active=number-1;
  assistant.classList.add('touring');assistant.append(panel);updateLayout();
  const actions=[
   ['路线预演','沿途看实景，拖动进度条跳到下一站。',()=>root.RoamRouteReplay.open(plan,route,number),'.rp-dialog'],
   ['云南体验','给古城加一项扎染体验，看看行程卡片的变化。',()=>openLocal('tie-dye',active),'.lx-dialog'],
   ['行程体检','查看每天的时间安排和待核实的交通。',()=>openReview(),'.review-dialog'],
   ['导出攻略','预览长图和 PDF，选择要分享的内容。',()=>root.RoamTripExport.exportTrip(tripId,plan),'#trip-export']
  ];
  const rows=actions.map(([title,hint,open,selector],i)=>{
   const row=button('',()=>{
    open();
    if(!$(selector+'[open]'))return;
    seen.add(i);
    row.firstChild.textContent='✓';row.classList.add('visited');
    row.setAttribute('aria-label',title+'，已查看。'+hint);
    progress.textContent='已查看 '+seen.size+' / '+actions.length;
    const next=rows.findIndex((_,j)=>!seen.has(j));
    rows.forEach((b,j)=>b.classList.toggle('suggested',j===next));
    if(next<0)leave.textContent='完成导览，继续编辑';
   },'tour-step');
   row.append(node('span','',String(i+1).padStart(2,'0')),node('strong','',title),node('small','',hint));
   list.append(row);return row;
  });
  progress.textContent='已查看 0 / '+actions.length;
  if(plan.days.some(d=>entries(d).length))rows[0].click();
  requestAnimationFrame(()=>{if(guidePanel&&plan.days[active])revealDay(active);});
 }
 const browseToggle=button('景点库',()=>togglePane(true),'wb2-browse');
 const catalogue=node('section','wb2-catalogue'),catalogueHead=node('header','wb2-pane-head');
 const keyword=node('input'),targetDay=node('select'),results=node('div','wb2-results'),total=node('span');
 keyword.type='search';keyword.placeholder='搜索景点或片区';keyword.setAttribute('aria-label',keyword.placeholder);
 targetDay.setAttribute('aria-label','添加到哪一天');
 catalogueHead.append(node('strong','','景点库'),total,button('云南体验',()=>openLocal(),'lx-open'),button('收起',()=>togglePane(true)));
 const filters=node('div','wb2-filters');
 const remaining=button('只看未安排',()=>{
  remaining.setAttribute('aria-pressed',String(remaining.getAttribute('aria-pressed')!=='true'));
  results.scrollTop=0;filterSpots();
 },'wb2-remaining');
 remaining.setAttribute('aria-pressed','false');
 const filterLine=node('div','wb2-filter-line');
 filterLine.append(node('small','','点 ＋ 添加，或拖入当天'),remaining);
 filters.append(keyword,targetDay,filterLine);
 const mapSearch=button('在高德搜索更多地点 ↗',()=>search(Number(targetDay.value||1)-1,keyword.value.trim()),'wb2-more');
 catalogue.append(catalogueHead,filters,results,mapSearch);assistant.append(catalogue);
 keyword.addEventListener('input',()=>{results.scrollTop=0;filterSpots();});
 targetDay.addEventListener('change',()=>{active=Number(targetDay.value)-1;revealDay(active);listSpots();});
 function togglePane(wantLibrary){
  if(guidePanel){
   guidePanel.finish();
   if(view.assistant&&browsing===wantLibrary)return;
  }
  if(view.assistant&&browsing===wantLibrary){collapse('assistant');return;}
  browsing=wantLibrary;
  if(!view.assistant)collapse('assistant');else updateLayout();
  if(browsing)keyword.focus();
 }
 let catalogueKey='';
 function refreshCatalogue(){
  const last=targetDay.value;
  const key=JSON.stringify([tripId,plan.settings.startDate,plan.settings.areas,plan.days.map(d=>[d.type,d.area,[...d.stops].sort()])]);
  if(key===catalogueKey&&last)return;
  catalogueKey=key;
  targetDay.replaceChildren();
  for(const day of plan.days){
   const n=day.dayNumber,date=M.dayDate(plan.settings.startDate,n-1);
   const opt=new Option('添加到第 '+n+' 天'+(date?' · '+date.slice(5):''),String(n));
   opt.disabled=day.type==='transfer';targetDay.append(opt);
  }
  if([...targetDay.options].some(o=>o.value===last&&!o.disabled))targetDay.value=last;
  else targetDay.value=[...targetDay.options].find(o=>!o.disabled)?.value||'';
  listSpots();
 }
 let rowKey='',spotRows=[];
 const missing=node('p','wb2-missing');
 function filterSpots(){
  const term=keyword.value.trim().toLowerCase(),onlyFree=remaining.getAttribute('aria-pressed')==='true';
  let count=0;
  for(const item of spotRows){
   const hide=(onlyFree&&!!item.used)||!item.text.includes(term);
   if(item.row.hidden!==hide)item.row.hidden=hide;
   if(!hide)count++;
  }
  total.textContent=count+' 处';
  missing.hidden=count>0;
  if(!count)missing.textContent=term?'没有匹配的景点，试试其他名称或片区。':spotRows.length?'所有景点均已安排。':'暂无收录景点，可以使用高德搜索。';
 }
 function locateCard(day,id){
  revealDay(day-1);
  const card=world.children[day-1]?.querySelector('[data-key="'+CSS.escape(id)+'"]');
  if(!card)return;
  const top=card.getBoundingClientRect().top-viewport.getBoundingClientRect().top;
  pan.y+=Math.min(0,viewport.clientHeight-card.offsetHeight*scale-16-top)+Math.max(0,16-top);
  transform();card.focus({preventScroll:true});
 }
 function createSpotRow(s){
  const row=node('article','wb2-spot'),copy=node('div');
  const item={row,text:(s.name+' '+s.zone).toLowerCase(),used:0};
  const photo=root.RoamAttractionPhotos?.[s.id];
  if(photo){const img=node('img');img.alt='';img.src='/'+photo.src;img.loading='lazy';img.draggable=false;row.append(img);}
  copy.append(node('strong','',s.name),node('small','',s.zone));
  if(s.estimate)copy.append(node('small','',s.estimate.min+'–'+s.estimate.max+' 分钟'));
  row.append(copy);row.dataset.spot=s.id;
  const action=button('＋',()=>{
   if(item.used){locateCard(item.used,s.id);return;}
   const day=Number(targetDay.value);
   if(commit([{type:'add_stop',stopId:s.id,toDay:day}],'添加景点：'+s.name)){
    locateCard(day,s.id);C().notify('已将'+s.name+'加入第 '+day+' 天');
   }
  });
  copy.append(root.RoamSpotDetails.button(s,()=>item.used||action.disabled?null:
   {label:'＋ 加入第 '+targetDay.value+' 天',run:()=>action.click()}));
  row.append(action);item.action=action;
  row.addEventListener('dragstart',event=>{
   if(item.used){event.preventDefault();return;}
   drag={entry:{type:'attraction',id:s.id,key:s.id,spot:s,name:s.name},day:0};
   event.dataTransfer.setData('text/plain',s.id);event.dataTransfer.effectAllowed='move';
  });
  row.addEventListener('dragend',()=>{if(redrawAfterDrag){redrawAfterDrag=false;renderBoard();}});
  return item;
 }
 function listSpots(){
  if(!plan)return;
  const day=Number(targetDay.value),target=plan.days[day-1];
  const assigned=new Map(plan.days.flatMap(d=>d.stops.map(id=>[id,d.dayNumber])));
  const key=JSON.stringify(plan.settings.areas);
  if(key!==rowKey){
   rowKey=key;
   spotRows=plan.settings.areas.flatMap(a=>A.byRegion[a]||[]).map(createSpotRow);
   results.replaceChildren(...spotRows.map(item=>item.row),missing);
  }
  for(const item of spotRows){
   const {row,action}=item,s=A.get(row.dataset.spot),used=assigned.get(s.id)||0;
   const state=used?'used:'+used:'add:'+day;
   const disabled=!used&&(target?.area!==s.area||target?.type==='transfer');
   if(item.state===state&&action.disabled===disabled)continue;
   item.state=state;item.used=used;row.draggable=!used;
   action.className=used?'wb2-used':'wb2-add';
   action.textContent=used?'第'+used+'天':'＋';
   action.disabled=disabled;
   action.title=used?'定位到第'+used+'天的'+s.name:disabled?'请切换到同地区的游玩日':'添加'+s.name+'到第'+day+'天';
   action.setAttribute('aria-label',action.title);
  }
  filterSpots();
 }
 const replay=button('路线预演',()=>root.RoamRouteReplay.open(plan,route),'rp-open');
 const meta=button('旅行信息',()=>root.RoamJourneyUI.editMeta(),'wb2-meta'),historyButton=button('历史',()=>root.RoamJourneyUI.revisions(),'wb2-history');
 if(desktop()){
  const panes=node('div','wb2-panes');
  panes.setAttribute('role','group');panes.setAttribute('aria-label','工作台面板');
  panes.append(withIcon(browseToggle,'library'),withIcon(assistantToggle,'assist'),withIcon(mapToggle,'map'));
  const dates=node('div','wb2-trip-meta');
  dates.append($('#wb-date'),$('#wb-duration'));
  $('#result-title').after(withIcon(meta,'edit'),dates);
  top.prepend(panes,replay,withIcon(historyButton,'history'));
  withIcon($('#wb-undo'),'undo');withIcon($('#wb-export'),'export');
 }else top.prepend(browseToggle,assistantToggle,mapToggle,replay,meta,historyButton);
 function collapse(which){
  if(guidePanel){
   guidePanel.finish();
   if(view[which])return;
  }
  if(shell.classList.contains('map-wide'))fullMap(false);
  view[which]=!view[which];
  if(which==='map'&&desktop()){
   if(view.map){restoreAssistant=view.assistant;view.assistant=false;}
   else{view.assistant=restoreAssistant;restoreAssistant=false;}
  }else if(which==='assistant'&&view.assistant)view.map=false;
  else if(which==='map'&&view.map)view.assistant=false;
  if(!view.map){selected=selectedTo='';mode='all';}
  markSelection();updateLayout();
  if(view.map){
   if(map.dataset.state==='error')delete map.dataset.state;
   drawMap();C().ensureTraffic();
  }
  try{localStorage.setItem('roam.workbench.view',JSON.stringify(view));}catch{}
 }
 let layoutFrame=0;
 function updateLayout(){shell.classList.toggle('no-assistant',!view.assistant);shell.classList.toggle('no-map',!view.map);assistant.classList.toggle('is-browsing',browsing);assistant.setAttribute('aria-label',guidePanel?'行程导览':browsing?'景点库':'漫游助手对话');
  assistantToggle.setAttribute('aria-pressed',String(view.assistant&&!browsing&&!guidePanel));
  browseToggle.setAttribute('aria-pressed',String(view.assistant&&browsing));
  if(view.assistant&&browsing)refreshCatalogue();
  mapToggle.setAttribute('aria-pressed',String(view.map));
  if(layoutFrame)return;
  layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;if(fitMode)fit(true);else transform();if(view.map){root.RoamWorkbenchMap?.resize();if(mode==='single')revealDay(active);scheduleMap();}});}
 // Coalesce trackpad and pointer events. Discrete actions still position the canvas immediately.
 let panFrame=0;
 function schedulePan(){
  if(!panFrame)panFrame=requestAnimationFrame(()=>{panFrame=0;transform();});
 }
 function transform(){
  const width=viewport.clientWidth;
  if(!width||!plan)return;
  if(desktop()){
   const overflow=Math.max(0,Math.ceil(world.offsetWidth*scale+36-width));
   if(timeline.hidden!==!overflow)timeline.hidden=!overflow;
   pan.x=overflow?Math.max(18-overflow,Math.min(18,pan.x)):(width-world.offsetWidth*scale)/2;
   if(overflow){
    const railWidth='calc(100% + '+overflow+'px)';
    if(rail.style.width!==railWidth)rail.style.width=railWidth;
    const first=Math.max(1,1+Math.floor((18-pan.x+145*scale)/(312*scale)));
    const last=Math.min(plan.days.length,1+Math.floor((width-pan.x-145*scale)/(312*scale)));
    const label=(first<last?first+'–'+last:first)+' / '+plan.days.length+' 天';
    if(position.textContent!==label)position.textContent=label;
    if(Math.abs(track.scrollLeft+pan.x-18)>1)track.scrollLeft=18-pan.x;
    if(prev.disabled!==(pan.x>=17))prev.disabled=pan.x>=17;
    if(nextDay.disabled!==(pan.x<=19-overflow))nextDay.disabled=pan.x<=19-overflow;
   }
  }
  const minY=Math.min(18,viewport.clientHeight-world.offsetHeight*scale-24);pan.y=Math.max(minY,Math.min(18,pan.y));world.style.transform=`translate(${pan.x}px,${pan.y}px) scale(${scale})`;updateZoomLabel();
 }
 function updateZoomLabel(){
  const zoomText=Math.round(scale*100)+'%';
  if(zoomLabel.textContent!==zoomText)zoomLabel.textContent=zoomText;
 }
 function fit(keepPosition=false){if(!plan||!viewport.clientWidth)return;fitMode=true;const width=plan.days.length*290+(plan.days.length-1)*22;scale=Math.min(1,(viewport.clientWidth-36)/width);scale=Math.max(desktop() ? .95 : .35,scale);if(keepPosition!==true)pan={x:Math.max(18,(viewport.clientWidth-width*scale)/2),y:18};transform();}
 function zoom(next,anchor,batched=false){fitMode=false;const old=scale;scale=Math.max(.35,Math.min(1.65,next));const point=anchor||{x:viewport.clientWidth/2,y:viewport.clientHeight/2};pan={x:point.x-(point.x-pan.x)*scale/old,y:point.y-(point.y-pan.y)*scale/old};if(batched){updateZoomLabel();schedulePan();}else transform();}
 viewport.addEventListener('wheel',event=>{
  event.preventDefault();
  if(drag)return;
  if(event.ctrlKey||event.metaKey){
   const r=viewport.getBoundingClientRect();
   zoom(scale*Math.exp(-event.deltaY*.0015),{x:event.clientX-r.left,y:event.clientY-r.top},true);
   return;
  }
  const unit=event.deltaMode===1?18:event.deltaMode===2?viewport.clientHeight:1;
  if(event.shiftKey)pan.x-=(event.deltaY||event.deltaX)*unit;
  else{pan.x-=event.deltaX*unit;pan.y-=event.deltaY*unit;}
  schedulePan();
 },{passive:false});
 viewport.addEventListener('pointerdown',event=>{if(event.button!==0||event.target.closest('button,select,input,.wb2-card,.wb2-day-body'))return;const start={x:event.clientX,y:event.clientY,px:pan.x,py:pan.y};viewport.setPointerCapture(event.pointerId);const move=e=>{fitMode=false;pan={x:start.px+e.clientX-start.x,y:start.py+e.clientY-start.y};schedulePan();};const end=()=>{viewport.removeEventListener('pointermove',move);viewport.removeEventListener('pointerup',end);viewport.classList.remove('panning');};viewport.classList.add('panning');viewport.addEventListener('pointermove',move);viewport.addEventListener('pointerup',end);});
 viewport.addEventListener('dblclick',event=>{if(!event.target.closest('.wb2-card,button,select'))fit();});
 shell.addEventListener('dragstart',()=>{if(drag)world.classList.add('drag-active');});
 function stopDragPan(){cancelAnimationFrame(dragFrame);dragFrame=0;dragPointer=null;viewport.classList.remove('drag-edge-active');}
 function dragPan(){if(!drag||!dragPointer){stopDragPan();return;}const r=viewport.getBoundingClientRect(),edge=75;
  const speed=(p,start,end)=>p<start+edge?Math.min(16,(start+edge-p)*.22):p>end-edge?-Math.min(16,(p-end+edge)*.22):0;
  const dx=speed(dragPointer.x,r.left,r.right),dy=speed(dragPointer.y,r.top,r.bottom);
  if(!dx&&!dy){stopDragPan();return;}
  const {x,y}=pan;
  pan.x+=dx;pan.y+=dy;transform();
  if(x===pan.x&&y===pan.y){stopDragPan();return;}
  viewport.classList.add('drag-edge-active');
  dragFrame=requestAnimationFrame(dragPan);
 }
 viewport.addEventListener('dragover',event=>{if(!drag)return;event.preventDefault();dragPointer={x:event.clientX,y:event.clientY};if(!dragFrame)dragFrame=requestAnimationFrame(dragPan);},true);
 viewport.addEventListener('dragleave',event=>{
  if(!dragFrame)return;
  const r=viewport.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)stopDragPan();
 });
 function finishDrag(){
  stopDragPan();
  world.classList.remove('drag-active');
  world.querySelectorAll('.wb2-end-drop.over').forEach(n=>n.classList.remove('over'));
 }
 document.addEventListener('dragend',()=>{finishDrag();drag=null;},true);
 document.addEventListener('drop',finishDrag,true);
 function entries(day){return F.entries(day,plan.settings);}
 const mover=node('dialog','wb2-mover');
 mover.setAttribute('aria-labelledby','wb2-move-title');
 document.body.append(mover);
 mover.addEventListener('click',e=>{if(e.target===mover)mover.close();});
 function moveSpot(from,entry){
  const box=node('section'),heading=node('h2','','移动'+entry.name),choices=node('div','wb2-move-days');
  heading.id='wb2-move-title';
  const close=button('×',()=>mover.close(),'wb2-move-close');
  close.setAttribute('aria-label','取消移动');
  const info=node('p','wb2-move-info','当前在第 '+from+' 天，选择新日期后将放在当天景点末尾。');
  const warning=node('p','wb2-move-warning');warning.setAttribute('role','alert');
  function apply(to){
   warning.textContent='';
   const action=to?{type:'move_stop',stopId:entry.id,toDay:to}:{type:'defer_stop',stopId:entry.id};
   const label=entry.name+'移到'+(to?'第 '+to+' 天':'待安排');
   if(!commit([action],label,msg=>warning.textContent=msg)){
    if(!warning.textContent)warning.textContent='未能修改行程，请先检查已完成的行程和时间安排。';
    return;
   }
   mover.close();
   if(to){
    if(view.map)daySelection(to-1,entry.id);
    locateCard(to,entry.id);
   }else pendingButton.focus({preventScroll:true});
   C().notify('已将'+label+'，可撤销');
  }
  for(const day of plan.days){
   const n=day.dayNumber,date=M.dayDate(plan.settings.startDate,n-1);
   const reason=n===from?'当前日期':day.type==='transfer'?'转场日':day.area!==entry.spot.area?'其他地区':'';
   const option=button('',()=>apply(n));
   option.dataset.toDay=n;option.disabled=!!reason;
   option.append(node('strong','','第 '+n+' 天'+(date?' · '+date.slice(5):'')),
    node('span','',reason||('已排 '+entries(day).length+' 站')));
   choices.append(option);
  }
  const defer=button('移回待安排',()=>apply(0),'wb2-defer');
  box.append(close,heading,info,choices,warning,defer);mover.replaceChildren(box);mover.showModal();
 }
 const budget=node('dialog','wb2-budget');
 budget.setAttribute('aria-labelledby','wb2-budget-title');
 document.body.append(budget);
 budget.addEventListener('click',e=>{if(e.target===budget)budget.close();});
 function minutes(value){
  if(!Number.isFinite(value))return '待确认';
  const h=Math.floor(value/60),m=value%60;
  return (h?h+'小时':'')+(m||!h?m+'分钟':'');
 }
 function spanTime(low,high){return low===high?minutes(low):minutes(low)+' – '+minutes(high);}
 function openLocal(initial='',index=active){
  root.RoamExperiences.open({initial,index,commit(next,label,spot){
   if(!C().update(next,label))return false;
   chat.invalidate('已更新当地体验，请按最新行程重新讨论。');
   const day=next.days.findIndex(d=>d.stops.includes(spot));
   if(guidePanel&&day>=0){
    active=day;
    const card=[...world.children[day].querySelectorAll('.wb2-card')].find(n=>n.dataset.key===spot);
    if(card)revealBoardItem(card);
   }
   return true;
  }});
 }
 function openWeather(index){
  root.RoamTripWeather.open(index,(next,n)=>{
   if(!C().update(next,'天气调整 · 第 '+n+' 天'))return false;
   chat.invalidate('已根据天气调整，请按最新行程重新讨论。');
   if(view.map)daySelection(n-1);else{active=n-1;revealDay(active);}
   C().notify('行程已调整，可通过「撤销」恢复。');return true;
  });
 }
 function openOptimizer(){
  root.RoamRouteOptimizer.open(active,(next,n)=>{
   if(!C().update(next,'优化路线 · 第 '+n+' 天'))return false;
   chat.invalidate('路线顺序已调整，请按最新行程重新讨论。');
   if(view.map)daySelection(n-1);else{active=n-1;revealDay(active);}
   C().notify('第 '+n+' 天路线已更新，可通过「撤销」恢复。');return true;
  });
 }
 function openOuting(index){
  root.RoamOuting.open(index,active,(next,n)=>{
   if(!C().update(next,'途中调整 · 第 '+n+' 天'))return false;
   chat.invalidate('路线已变更，请重新讨论最新安排。');
   if(view.map)daySelection(n-1);else{active=n-1;revealDay(active);}
   C().notify('第 '+n+' 天已更新，可通过「撤销」恢复。');return true;
  });
 }
 function openReview(day){
  if(budget.open)budget.close();
  root.RoamTripReview.open(day,next=>{
   if(!C().update(next,'行程体检 · 应用调整'))return false;
   chat.invalidate('行程已调整，旧建议已失效。');
   C().notify('调整已应用，可用「撤销」恢复上一版。');
   return true;
  });
 }
 function showBudget(number){
  const d=plan.days[number-1],a=F.assess(plan,d);
  const restoreFocus=budget.contains(document.activeElement);
  const box=node('section',''),h=node('h2','','第 '+number+' 天 · 时间安排');
  h.id='wb2-budget-title';
  const close=button('×',()=>budget.close(),'wb2-budget-close');close.setAttribute('aria-label','关闭时间安排');
  box.append(close,h,node('p','wb2-budget-status',a.label));
  if(a.status!=='empty'&&a.status!=='transfer'){
   const rows=node('dl','');
   const line=(name,value)=>rows.append(node('dt','',name),node('dd','',value));
   line('当天可用时间',minutes(a.usableMinutes));
   line('游览与停留',spanTime(a.visitMin,a.visitMax)+(a.unknownStops?'（部分）':''));
   line('用餐与休息',minutes(a.mealMinutes+a.restMinutes));
   line('机动时间',minutes(a.bufferMinutes));
   line('路上时间',!a.totalLegs?'无相邻路段':a.knownLegs?minutes(a.roadMinutes)+(a.missingLegs?'（部分）':''):'待核实');
   line(a.complete?'预计合计':'已知部分合计',spanTime(a.minimumMinutes,a.maximumMinutes));
   box.append(rows);
  }
  for(const note of a.notes)box.append(node('p','wb2-budget-note',note));
  if(desktop()&&['over','tight'].includes(a.status))box.append(button('查看调整方案 →',()=>openReview(number),'wb2-review-link'));
  budget.replaceChildren(box);budget.dataset.day=number;
  if(!budget.open)budget.showModal();else if(restoreFocus)close.focus({preventScroll:true});
 }
 function refreshSummary(column,day,list=entries(day)){
  const progress=column.querySelector('.wb2-progress');
  if(progress)progress.textContent=root.RoamOuting.summary(plan,day);
  const badge=column.querySelector('.wb2-summary');
  if(!badge)return;
  const a=F.assess(plan,day);
  const road=a.totalLegs?(a.missingLegs?a.missingLegs+' 段待核实':a.accessLegs?'接驳待核实':'路上 '+minutes(a.roadMinutes)):'';
  const tag=a.status==='over'||a.status==='tight'?a.label:'时间明细';
  const label=a.status==='transfer'?'转场待核实':!list.length?'还没有安排':'共 '+list.length+' 站';
  const text=[label,road].filter(Boolean).join(' · ');
  badge.dataset.status=a.status;
  if(badge.firstChild.textContent!==text)badge.firstChild.textContent=text;
  const action=list.length||a.status==='transfer'?tag+' ↗':'打开景点库 ↗';
  if(badge.lastChild.textContent!==action)badge.lastChild.textContent=action;
  if(budget.open&&Number(budget.dataset.day)===day.dayNumber)showBudget(day.dayNumber);
 }
 function daySummary(day){
  const b=button('',()=>{
   if(day.type==='transfer'||entries(day).length){showBudget(day.dayNumber);return;}
   if(!browsing||!view.assistant)togglePane(true);
   targetDay.value=String(day.dayNumber);targetDay.dispatchEvent(new Event('change'));keyword.focus();
  },'wb2-summary');
  b.append(node('span'),node('strong'));return b;
 }
 function route(day){const c=cache.get(day.dayNumber);return c&&Date.now()-c.loadedAt<F.TTL&&c.fingerprint===F.fingerprint(day,plan.settings)?c:null;}
 function textLeg(day,from,to){
  const cached=route(day)?.legs.find(l=>l.from.key===from.key&&l.to.key===to.key)?.result;
  const record=F.fresh(day,plan.settings)?day.traffic?.legs?.find(l=>l.fromKey===from.key&&l.toKey===to.key):null;
  const leg=cached||record;
  if(!leg)return /暂不可用|暂时无法|超时/.test($('#traffic-verification-text')?.textContent||'')?'道路待核实':'查询交通中…';
  if(leg.status==='missing')return '位置待确认';
  if(!['same','ok'].includes(leg.status))return leg.message||'道路待核实';
  if(!cached&&!F.verifiedLegs(day,plan.settings).includes(record))return '交通待核实';
  if(leg.queriedAt&&Date.now()-Date.parse(leg.queriedAt)>=F.TTL)return '交通已过期';
  if(leg.status==='same')return '同一地点';
  const label=({drive:'驾车',walk:'步行',public:'公交'})[leg.mode];
  return label+' '+root.RoamJourneyRouting.distance(leg.distanceMeters)+' · '+root.RoamJourneyRouting.duration(leg.durationSeconds)+(leg.needsAccess?' · 接驳待核实':'');
 }
 function commit(actions,label,onError=msg=>C().notify(msg)){try{const next=E.apply(C().context().plan,actions);const ok=C().update(next,label);if(ok){chat.invalidate('路线已手动调整，旧建议已失效。');}return ok;}catch(e){onError('未能移动地点：'+e.message);return false;}}
 function currentCard(){
  return selected?world.children[active]?.querySelector('[data-key="'+CSS.escape(selected)+'"]'):null;
 }
 function markSelection(){
  for(const [i,column] of [...world.children].entries()){
   const current=mode==='single'&&i===active;
   column.classList.toggle('map-day',current&&view.map);
   const cards=column.querySelectorAll('.wb2-card');
   cards.forEach(card=>{
    const picked=current&&card.dataset.key===selected;
    card.classList.toggle('selected',picked);
    card.classList.toggle('leg-end',current&&card.dataset.key===selectedTo);
    if(picked)card.setAttribute('aria-current','step');else if(card.hasAttribute('aria-current'))card.removeAttribute('aria-current');
   });
   column.querySelectorAll('.wb2-leg').forEach((leg,j)=>{
    const picked=!!(current&&selectedTo&&cards[j]?.dataset.key===selected&&cards[j+1]?.dataset.key===selectedTo);
    leg.classList.toggle('selected',picked);
    if(leg.getAttribute('aria-pressed')!==String(picked))leg.setAttribute('aria-pressed',String(picked));
   });
  }
 }
 let revealFrame=0;
 function revealBoardItem(target,leg=false,index=active){
  revealDay(index);
  const rect=target.getBoundingClientRect(),area=viewport.getBoundingClientRect();
  const margin=leg?Math.min(122,area.height*.3):16;
  if(rect.top<area.top+margin)pan.y+=area.top+margin-rect.top;
  else if(rect.bottom>area.bottom-margin)pan.y+=area.bottom-margin-rect.bottom;
  transform();
 }
 function revealSelection(focus=false){
  cancelAnimationFrame(revealFrame);
  revealFrame=requestAnimationFrame(()=>{
   if(!view.map||mode!=='single'||shell.classList.contains('map-wide'))return;
   if(!selected){pan.y=18;revealDay(active);return;}
   const target=selectedTo?world.children[active]?.querySelector('.wb2-leg.selected'):currentCard();
   if(!target)return;
   revealBoardItem(target,Boolean(selectedTo));
   if(focus)target.focus({preventScroll:true});
  });
 }
 function daySelection(index,key='',to=''){
  if(!plan?.days[index])return;
  const list=entries(plan.days[index]),at=list.findIndex(e=>e.key===key);
  if(key&&at<0)return;
  focusRequest++;active=index;C().setActiveDay(index);selected=key;selectedTo=to&&list[at+1]?.key===to?to:'';mode='single';
  if(!view.map)collapse('map');
  else{
   markSelection();
   // With no map SDK, the fallback list is the only navigation surface.
   if(map.dataset.state==='error'){
    cancelAnimationFrame(mapFrame);mapFrame=0;drawMap();
   }else scheduleMap();
  }
  revealSelection();
 }
 function stepStop(delta){
  const list=entries(plan.days[active]),at=list.findIndex(e=>e.key===selected);
  const next=list[at+delta];
  if(next)daySelection(active,next.key,selectedTo?list[at+delta+1]?.key:'');
 }
 function overview(){
  focusRequest++;mode='all';selected='';selectedTo='';pan.y=18;transform();markSelection();scheduleMap();
 }
 function reconcileSelection(){
  if(!selected)return;
  let list=entries(plan.days[active]);
  if(!list.some(e=>e.key===selected)){
   const moved=plan.days.findIndex(d=>entries(d).some(e=>e.key===selected));
   if(moved<0){selected=selectedTo='';return;}
   active=moved;list=entries(plan.days[active]);
  }
  const i=list.findIndex(e=>e.key===selected);
  if(selectedTo&&list[i+1]?.key!==selectedTo)selectedTo='';
 }
 function card(day,entry,index){const n=node('article','wb2-card');n.tabIndex=0;n.dataset.key=entry.key;n.dataset.day=day.dayNumber;n.draggable=!entry.role;n.title=entry.role?'住宿起终点随入住日期固定，请用“编辑”修改住宿日期':'拖动此卡片调整当天顺序或移动到其他日期';n.style.setProperty('--day',colors[(day.dayNumber-1)%4]);
  const heading=node('div','wb2-card-heading'),photo=entry.spot&&root.RoamAttractionPhotos?.[entry.id];if(photo){const img=node('img');img.src='/'+photo.src;img.alt=photo.subject||entry.name;img.draggable=false;img.loading='lazy';heading.append(img);}const copy=node('div','wb2-card-copy');copy.append(node('small','',entry.type==='personal'?(entry.place.kind==='hotel'?entry.role==='start'?'住宿出发':'返回住宿':entry.place.kind==='restaurant'?'用餐':'地图自选'):entry.spot.zone),node('h3','',entry.name));const t=day.timings?.[entry.key];copy.append(node('span','wb2-time',t?.start?t.start+'—'+t.end:entry.spot?.estimate?entry.spot.estimate.min+'—'+entry.spot.estimate.max+' 分钟 · 参考':'停留时间待安排'));const done=day.outing?.completed?.[index]===entry.key;
  const sequence=node('span','wb2-index',done?'✓':String(index+1).padStart(2,'0'));
  if(done){n.classList.add('wb2-done');sequence.setAttribute('aria-label','已完成');n.draggable=false;n.title='已完成，在途中调整中可更正进度';}
  copy.querySelector('h3').prepend(sequence);
  heading.append(copy);
  if(entry.type==='attraction')heading.append(root.RoamSpotDetails.button(entry.spot));
  if(desktop()){
   const expand=button('',()=>{
    const expanded=n.classList.toggle('expanded-card');
    expand.setAttribute('aria-expanded',String(expanded));
    if(expanded)revealBoardItem(n,false,day.dayNumber-1);
    else transform();
   },'wb2-expand-card');
   expand.setAttribute('aria-label',entry.name+'的操作与备注');expand.title='展开或收起操作与备注';
   expand.setAttribute('aria-expanded','false');heading.append(expand);
  }
  n.append(heading);
  if(entry.type==='attraction'){
   const ideas=root.RoamExperiences.forSpot(plan.settings,entry.id);
   if(ideas.length)n.append(button(ideas.map(t=>t.title).join(' · '),()=>openLocal(ideas[0].id,day.dayNumber-1),'lx-card'));
  }
  const detail=plan.ai?.dayNotes?.find(d=>d.dayNumber===day.dayNumber)?.stopNotes?.find(x=>x.id===entry.id);if(detail)n.append(node('p','wb2-stop-tip',(detail.period?detail.period+' · ':'')+detail.note));if(t?.note)n.append(node('p','wb2-stop-tip',t.note));
  const actions=node('div','wb2-card-actions');actions.append(button('时间 / 备注',()=>{C().setActiveDay(day.dayNumber-1);root.RoamJourneyUI.openTiming(entry.key);}));
  if(done)actions.append(button('已完成',()=>openOuting(day.dayNumber-1)));
  else if(entry.type==='attraction'){
   const pos=day.stops.indexOf(entry.id);
   for(const [label,step] of [['↑',-1],['↓',1]]){
    const arrow=button(label,()=>commit([{type:'reorder_stop',stopId:entry.id,position:pos+step}],'调整当天顺序'));
    arrow.disabled=pos+step<0||pos+step>=day.stops.length;
    arrow.setAttribute('aria-label',(step<0?'上移':'下移')+entry.name);actions.append(arrow);
   }
   if(desktop()){
    const move=button('移到…',()=>moveSpot(day.dayNumber,entry),'wb2-move');
    move.setAttribute('aria-haspopup','dialog');move.title='移到其他日期或待安排';actions.append(move);
   }else actions.append(button('待安排',()=>commit([{type:'defer_stop',stopId:entry.id}],'移回待安排')));
  }else actions.append(button('编辑',()=>root.RoamPlaceSearch.edit(entry.place)),button('移除',()=>C().actions.removePersonal(entry.place.id)));
  if(entry.type==='attraction'&&!plan.settings.poiBindings?.[entry.id])actions.append(button('确认位置',()=>choosePosition(entry.spot),'wb2-bind'));
  n.setAttribute('aria-label',entry.name+'，按回车在地图查看');
  n.addEventListener('keydown',event=>{
   if(event.target===n&&(event.key==='Enter'||event.key===' ')){
    event.preventDefault();daySelection(day.dayNumber-1,entry.key);
   }
  });
  n.append(actions);n.addEventListener('click',event=>{if(!event.target.closest('button,select'))daySelection(day.dayNumber-1,entry.key);});
  n.addEventListener('dragstart',event=>{if(done||entry.role){event.preventDefault();return;}drag={entry,day:day.dayNumber};event.dataTransfer.setData('text/plain',entry.key);event.dataTransfer.effectAllowed='move';n.classList.add('dragging');});n.addEventListener('dragend',()=>{drag=null;world.querySelectorAll('.drop-before,.drop-after').forEach(x=>x.classList.remove('drop-before','drop-after'));n.classList.remove('dragging');if(redrawAfterDrag){redrawAfterDrag=false;renderBoard();}});
  n.addEventListener('dragover',event=>{if(!drag)return;event.preventDefault();event.stopPropagation();const rect=n.getBoundingClientRect(),after=event.clientY>rect.top+rect.height/2;n.classList.toggle('drop-before',!after);n.classList.toggle('drop-after',after);});n.addEventListener('dragleave',()=>n.classList.remove('drop-before','drop-after'));n.addEventListener('drop',event=>{event.preventDefault();event.stopPropagation();const rect=n.getBoundingClientRect(),after=event.clientY>rect.top+rect.height/2;n.classList.remove('drop-before','drop-after');drop(day,entry.key,after);});return n;
 }
 function drop(day,targetKey,after=false){if(!drag)return;const current=C().context().plan;const latest=current.days.find(d=>d.dayNumber===day.dayNumber);const e=drag.entry;if(!latest||targetKey===e.key){drag=null;return;}const list=F.entries(latest,current.settings).filter(x=>x.key!==e.key);let at=targetKey?list.findIndex(x=>x.key===targetKey):-1;if(at>=0&&after)at++;const beforeKey=at>=0?list[at]?.key:undefined;const before=list.slice(0,at<0?list.length:at);const position=before.filter(x=>x.type==='attraction').length;drag=null;const actions=e.type==='personal'?[{type:'move_personal',placeId:e.place.id,toDay:latest.dayNumber,beforeKey}]:[{type:'move_stop',stopId:e.id,toDay:latest.dayNumber,position,beforeKey}];commit(actions,'拖动调整地点与顺序');if(redrawAfterDrag){redrawAfterDrag=false;renderBoard();}}
 function markRisks(){
  reviewButton.classList.toggle('has-risk',Boolean(world.querySelector('.wb2-summary[data-status="over"],.wb2-summary[data-status="tight"]')));
 }
 // Route results refresh their labels in place. Rebuild only columns whose content changed.
 const weekday=new Intl.DateTimeFormat('zh-CN',{weekday:'long'});
 function columnKey(day){
  const {traffic,assessment,...content}=day;
  return JSON.stringify([tripId,plan.planningMode,plan.settings.startDate,content,day.stops.map(id=>root.RoamExperiences.forSpot(plan.settings,id).map(t=>t.id)),
   root.RoamPersonalPlaces.forDay(plan.settings,day.dayNumber),day.stops.map(id=>!!plan.settings.poiBindings?.[id]),
   plan.lockedDays?.includes(day.dayNumber),plan.ai?.dayNotes?.find(n=>n.dayNumber===day.dayNumber)]);
 }
 function renderBoard(){
  if(drag){redrawAfterDrag=true;return;}
  const keys=plan.days.map(columnKey),previous=[...world.children];
  while(world.children.length>keys.length)world.lastElementChild.remove();
  world.style.width=(plan.days.length*290+(plan.days.length-1)*22)+'px';
  plan.days.forEach((day,i)=>{
   const old=previous[i];
   if(old&&old._key===keys[i]){refreshLegs(i+1);return;}
   const column=node('section','wb2-day');column._trip=tripId;column._key=keys[i];column.style.setProperty('--day',colors[i%4]);const head=node('header','wb2-day-head'),date=M.dayDate(plan.settings.startDate,i);const row=node('div','wb2-day-date');row.append(button(date?date.slice(5).replace('-','.'):'Day '+(i+1),()=>daySelection(i),'wb2-date-badge'),node('span','',date?weekday.format(new Date(date+'T12:00:00')):desktop()?'':'第 '+(i+1)+' 天'),button(plan.lockedDays?.includes(i+1)?'已锁定':'锁定',()=>commit([{type:'lock_day',day:i+1,locked:!plan.lockedDays?.includes(i+1)}],'修改日期锁定'),'wb2-lock'));
   if(day.type!=='transfer')row.lastChild.before(button('查看天气',()=>openWeather(i),'tw-launch'));
   head.append(row,node('h3','',plan.planningMode==='manual'&&entries(day).length?entries(day).slice(0,2).map(e=>e.name).join(' · '):day.theme||day.zone||'自由安排'));const ai=plan.ai?.dayNotes?.find(n=>n.dayNumber===i+1);const explanation=node('details','wb2-day-reason');explanation.append(node('summary','','安排理由与提醒'),node('p','',ai?.reason||day.why||'按自己的节奏安排。'));if(ai?.tips?.length)ai.tips.forEach(t=>explanation.append(node('p','',t)));if(ai?.alternative)explanation.append(node('p','','备选：'+ai.alternative));head.append(daySummary(day));
   if(day.outing){
    const progress=button('',()=>openOuting(i),'wb2-progress');
    head.append(progress);
   }
   head.append(explanation);if(day.startTime)head.append(node('span','wb2-start','计划 '+day.startTime+' 出发'));if(day.routeReview)head.append(node('p','wb2-day-note',day.routeReview));if(day.note)head.append(node('p','wb2-day-note',day.note));column.append(head);refreshSummary(column,day);
   const body=node('div','wb2-day-body');const list=entries(day);list.forEach((e,j)=>{body.append(card(day,e,j));if(j<list.length-1){const leg=button(textLeg(day,e,list[j+1]),()=>daySelection(i,e.key,list[j+1].key),'wb2-leg');body.append(leg);}});if(!list.length)body.append(node('div','wb2-empty-day',day.type==='transfer'?'城际转场，车次与接驳需单独确认':'拖入地点，或搜索想去的地方'));body.addEventListener('dragover',event=>{if(drag)event.preventDefault();});body.addEventListener('drop',event=>{event.preventDefault();drop(day);});column.append(body);const endZone=node('div','wb2-end-drop','拖到这里，放在当天最后');endZone.addEventListener('dragover',event=>{if(!drag)return;event.preventDefault();endZone.classList.add('over');});endZone.addEventListener('dragleave',()=>endZone.classList.remove('over'));endZone.addEventListener('drop',event=>{event.preventDefault();event.stopPropagation();endZone.classList.remove('over');drop(day);});column.append(endZone);const foot=node('footer','wb2-day-foot');foot.append(button('＋ 搜索地点',()=>search(i)),button('当天备注',()=>{C().setActiveDay(i);root.RoamJourneyUI.editDay();}));column.append(foot);
   if(old?._trip===tripId&&old.querySelector('.wb2-day-reason').open)explanation.open=true;
   if(old)old.replaceWith(column);else world.append(column);
  });
  const summary='每日行程 · '+plan.days.reduce((n,d)=>n+entries(d).length,0)+' 站';
  if(canvasLabel.textContent!==summary)canvasLabel.textContent=summary;
  reconcileSelection();if(view.map)markSelection();markRisks();renderPool();updateJump();root.RoamTripWeather.sync(plan,world);
  updateLayout();
 }
 function renderPool(){const current=C().context().plan;if(!current)return;plan=current;pool.replaceChildren();const assigned=new Set(plan.days.flatMap(d=>d.stops)),ids=[...new Set([...plan.settings.selected,...plan.unassigned])].filter(id=>!assigned.has(id));pendingButton.textContent=ids.length?'待安排 · '+ids.length:'待安排';
 pendingButton.title=ids.map(id=>A.get(id)?.name).filter(Boolean).join('、')||'查看待安排地点';
 pool.append(node('strong','','待安排 '+ids.length),button('收起',()=>pool.hidden=true));for(const id of ids){const s=A.get(id);if(!s)continue;const item=node('div','wb2-pending',s.name);item.draggable=true;item.addEventListener('dragstart',event=>{drag={entry:{type:'attraction',id,key:id,spot:s,name:s.name},day:0};event.dataTransfer.setData('text/plain',id);});const select=node('select');select.append(new Option('选择日期',''));plan.days.forEach((d,i)=>select.append(new Option('Day '+(i+1),String(i+1))));select.addEventListener('change',()=>{if(select.value)commit([{type:'add_stop',stopId:id,toDay:Number(select.value)}],'安排待定地点');});item.append(select);pool.append(item);}pool.ondragover=event=>event.preventDefault();pool.ondrop=event=>{event.preventDefault();if(drag?.entry.type==='attraction')commit([{type:'defer_stop',stopId:drag.entry.id}],'移回待安排');drag=null;};}
 function search(dayIndex,keyword=''){if(view.map&&active!==dayIndex)daySelection(dayIndex);active=dayIndex;C().setActiveDay(dayIndex);placement={day:dayIndex+1,beforeKey:''};root.RoamPlaceSearch.open('other',null,null,keyword);setTimeout(()=>{
   const date=$('#personal-from-day');if(!date)return;date.value=String(dayIndex+1);date.dispatchEvent(new Event('change'));let label=$('#wb2-insert-label');if(!label){label=node('label');label.id='wb2-insert-label';label.append(node('span','','插入位置'));const select=node('select');select.id='wb2-insert';label.append(select);$('.place-assignment').insertBefore(label,$('#confirm-personal-place'));}
   function fill(){const select=$('#wb2-insert');select.replaceChildren(new Option('当天最后一站之后',''));const d=plan.days[Number(date.value)-1];if(d)entries(d).filter(e=>!e.role).forEach(e=>select.append(new Option('在 '+e.name+' 之前',e.key)));placement={day:Number(date.value),beforeKey:''};select.onchange=()=>placement={day:Number(date.value),beforeKey:select.value};}date.addEventListener('change',fill,{once:true});fill();
  },0);}
 function personalAdded(value,editingId){if(editingId||!placement)return;const p=C().context().plan;if(!p)return;const place=p.settings.personalPlaces.find(x=>x.poiId===value.poiId&&x.fromDay===Number(value.fromDay));if(!place){placement=null;return;}const before=placement.beforeKey;placement=null;commit([{type:'move_personal',placeId:place.id,toDay:place.fromDay,beforeKey:before}],'添加真实地点并更新相邻交通');}
 function showMapState(){
  const error=map.dataset.state==='error',empty=map.dataset.empty==='true';
  const fallback=error||empty;
  const showList=listMode||fallback;
  listToggle.hidden=fallback;
  listToggle.textContent=listMode?'返回地图':'站点列表';
  listToggle.setAttribute('aria-pressed',String(listMode));
  mapStatus.hidden=!fallback;
  statusText.textContent=error?'地图暂时无法加载，仍可按顺序查看行程。':'暂无已定位站点，可在卡片中确认位置。';
  retryMap.hidden=!error;
  stage.classList.toggle('show-stops',showList);
  if(showList){
   const row=stops.querySelector('[aria-current=step]');
   if(row){
    const rect=row.getBoundingClientRect(),frame=stops.getBoundingClientRect();
    if(rect.top<frame.top||rect.bottom>frame.bottom)stops.scrollTop+=rect.top-frame.top-12;
   }
  }
 }
 function updateStops(days){
  const key=JSON.stringify(days.map(d=>[d.dayNumber,plan.days[d.dayNumber-1].type,d.list.map(e=>[e.key,e.name]),d.points.map(p=>p.key)]));
  if(key!==stopListKey){
   stopListKey=key;
   const fragment=document.createDocumentFragment();
   for(const day of days){
    const group=node('section'),n=day.dayNumber;
    group.style.setProperty('--day',day.color);
    group.append(node('h3','','第 '+n+' 天 · '+day.list.length+' 站'));
    if(!day.list.length)group.append(node('p','',plan.days[n-1].type==='transfer'?'城际转场':'还没有安排地点'));
    day.list.forEach((entry,i)=>{
     const row=button('',()=>daySelection(n-1,entry.key));
     row.dataset.day=n;row.dataset.stop=entry.key;
     const located=day.points.some(p=>p.key===entry.key);
     const suffix=entry.role==='start'?' · 出发':entry.role==='end'?' · 返回':'';
     row.append(node('span','',String(i+1)),node('strong','',entry.name+suffix),
      node('small',located?'':'unbound',located?'已定位':'待定位'));
     group.append(row);
    });
    fragment.append(group);
   }
   stops.replaceChildren(fragment);stops.scrollTop=0;
  }
  for(const row of stops.querySelectorAll('button')){
   const current=Number(row.dataset.day)===active+1;
   row.setAttribute('aria-current',current&&row.dataset.stop===selected?'step':'false');
   row.classList.toggle('leg-end',current&&row.dataset.stop===selectedTo);
  }
 }
 function updateMapPanel(days){
  const single=mode==='single',day=days[active],shown=single?[day]:days;
  if(mapTabs.childElementCount!==days.length+1){
   mapTabs.replaceChildren(button('总览',overview));
   days.forEach((d,i)=>{
    const tab=button('Day '+(i+1),()=>daySelection(i));
    tab.style.setProperty('--day',d.color);
    mapTabs.append(tab);
   });
  }
  for(const [i,tab] of [...mapTabs.children].entries()){
   const on=i===(single?active+1:0);
   if(tab.getAttribute('aria-pressed')!==String(on)){tab.classList.toggle('active',on);tab.setAttribute('aria-pressed',String(on));}
   if(on&&mapTabs.scrollWidth>mapTabs.clientWidth){
    const rect=tab.getBoundingClientRect(),frame=mapTabs.getBoundingClientRect();
    if(rect.left<frame.left||rect.right>frame.right)mapTabs.scrollLeft+=rect.left-frame.left-8;
   }
  }
  updateStops(shown);
  const count=shown.reduce((n,d)=>n+d.list.length,0);
  const located=shown.reduce((n,d)=>n+d.points.length,0);
  map.dataset.empty=String(!located);
  const index=day.list.findIndex(e=>e.key===selected),entry=day.list[index];
  const dest=selectedTo&&day.list[index+1],point=entry&&day.points.find(p=>p.key===selected);
  focusBox.style.setProperty('--day',single?day.color:colors[0]);
  const position=dest?'第 '+(index+1)+' → '+(index+2)+' 站':entry?'第 '+(index+1)+' / '+count+' 站':'共 '+count+' 站';
  focusMeta.textContent=single?'第 '+(active+1)+' 天 · '+position:'全部 '+days.length+' 天 · '+count+' 站';
  const missing=[entry,dest].find(e=>e?.type==='attraction'&&!day.points.some(p=>p.key===e.key));
  focusName.textContent=entry?entry.name+(dest?' → '+dest.name:''):count?'已定位 '+located+' / '+count+' 站':'还没有安排地点';
  if(dest){
   focusNote.textContent=missing?missing.name+'的位置待确认，暂时无法显示该路段。':textLeg(plan.days[active],entry,dest);
   if(focusNote.textContent.endsWith('接驳待核实'))focusNote.textContent+='，路线端点距标记超过 300 米。';
  }else if(entry){
   const current=plan.days[active],time=current.timings?.[selected]?.start,next=day.list[index+1];
   let note=point?'已定位':root.RoamJourneyRouting.issue(entry.id)||'待确认位置，暂未在图上标出';
   if(point&&next){
    const traffic=day.points.some(p=>p.key===next.key)?textLeg(current,entry,next):'下一站待定位';
    note='下一站 '+next.name+' · '+traffic;
   }else if(point)note='当天最后一站';
   const source=point?.poi.match==='user-confirmed'?'手动确认':point?.poi.match==='exact-name'?'自动匹配':'';
   const location=source?source+' · '+point.poi.name:'';
   focusNote.textContent=[location,[time&&'计划 '+time,note].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
  }else focusNote.textContent=count?'点击站点或行程卡片查看详情，点击两站间的交通查看路段。':'添加地点后可在这里查看路线。';
  controlsRow.hidden=!entry;
  back.textContent=dest?'← 上一段':'← 上一站';forward.textContent=dest?'下一段 →':'下一站 →';
  back.disabled=index<=0;forward.disabled=index>=day.list.length-(dest?2:1);
  const editable=missing||(!dest&&entry?.type==='attraction'?entry:null);
  bind.hidden=!editable;bind.dataset.stop=editable?.id||'';
  bind.textContent=missing?'确认位置':'重选位置';
  modeField.hidden=!dest||!!missing;
  if(dest){
   transport.options[0].textContent='跟随行程 · '+({drive:'驾车',public:'公交',undecided:'智能推荐'})[plan.settings.transport];
   transport.value=plan.settings.legModes?.[F.legKey(plan.days[active],entry,dest)]||'';
  }
  showMapState();
 }
 function mapDays(onlyDay=null){
  return plan.days.map((d,i)=>{
   if(onlyDay!==null&&i!==onlyDay)return {dayNumber:i+1,color:colors[i%4],list:[],points:[],legs:[]};
   const r=route(d),list=entries(d);
   const points=r?.points||list.map(e=>({key:e.key,index:e.indexInDay,name:e.name,poi:e.type==='personal'?e.place:plan.settings.poiBindings?.[e.id]})).filter(x=>x.poi?.coordinates);
   return{dayNumber:i+1,color:colors[i%4],list,points,legs:r?.legs||[]};
  });
 }
 function drawMap(){
  if(!plan||!view.map)return;
  const days=mapDays(mode==='single'?active:null);
  updateMapPanel(days);
  const token=++mapDraw;
  if(map.dataset.state==='error')return;
  const activeLeg=selectedTo?{day:active+1,from:selected,to:selectedTo}:null;
  const result=root.RoamWorkbenchMap.render(map,{days,mode,activeDay:active+1,activeKey:selected,activeLeg,focusRequest,
   onMarker:(day,key)=>daySelection(day-1,key),
   onLeg:(day,from,to)=>daySelection(day-1,from,to)});
  Promise.resolve(result).then(()=>{if(token===mapDraw&&view.map)showMapState();});
 }
 const chat=root.createWorkbenchChat({
  node,button,chatList,chatForm,quick,input,send,stop,world,
  search:q=>search(active,q),context:()=>({plan})
 });
 function renderProfile(){profile.replaceChildren(node('summary','','这趟旅行的偏好与提醒'));const pairs=Object.entries(plan.profile||{});if(!pairs.length)profile.append(node('p','','还没有补充偏好，可在聊天中告诉我。'));else pairs.forEach(([k,v])=>profile.append(node('p','',({companions:'同行',mobility:'步行',startTime:'出发',transport:'交通',interests:'兴趣',avoid:'避免',notes:'备注'})[k]+'：'+v)));if(plan.lockedDays?.length)profile.append(node('p','','锁定日期：'+plan.lockedDays.map(n=>'Day '+n).join('、')));for(const warning of [...new Set([...(plan.validation?.violations||[]),...(plan.warnings||[])])])profile.append(node('p','wb2-warning',warning));}
 function render(p){if(!p||$('#result-section').hidden)return;const changedTrip=tripId!==(p.tripId||C().context().trip?.id);plan=p;tripId=p.tripId||C().context().trip?.id||p.settings.area;active=Math.min(active,p.days.length-1);for(const [n,c] of cache)if(!p.days[n-1]||c.fingerprint!==F.fingerprint(p.days[n-1],p.settings))cache.delete(n);
  $('#result-title').title=$('#result-title').textContent=C().context().trip?.title||p.title||'我的旅行';const start=p.settings.startDate,end=M.dayDate(start,p.days.length-1);$('#wb-date').textContent=start?start.replaceAll('-','.')+'—'+end.slice(5).replace('-','.'):'日期待定';$('#wb-duration').textContent=p.days.length+'天'+Math.max(0,p.days.length-1)+'晚';$('#wb-undo').disabled=!root.RoamTripLibrary.hasHistory(tripId);
  root.RoamTravelBudget?.refresh();
  if(finder.open)finder.close();
  if(changedTrip){
   guidePanel?.finish();
   canvas.classList.remove('compact');compact.setAttribute('aria-pressed','false');compact.title='紧凑视图 · 收起卡片操作与备注';
   if(mover.open)mover.close();
   keyword.value='';remaining.setAttribute('aria-pressed','false');targetDay.replaceChildren();
   if(results.childElementCount)requestAnimationFrame(()=>{results.scrollTop=0;});
   browsing=desktop()&&p.planningMode==='manual'&&!plan.days.some(d=>entries(d).length);
   if(browsing){view.assistant=true;view.map=false;if(shell.classList.contains('map-wide'))fullMap(false);}
   pan={x:18,y:18};mode='all';active=0;selected=selectedTo='';listMode=false;stopListKey='';delete map.dataset.state;cache.clear();chat.load(tripId);}
  else chat.check();
  renderProfile();renderBoard();
 }
 function setDayRoutes(p,number,points,legs){if(p!==plan)return;cache.set(number,{points,legs,loadedAt:Date.now(),fingerprint:F.fingerprint(p.days[number-1],p.settings)});refreshLegs(number);
  if(!drag&&world.children[number-1])world.children[number-1]._key=columnKey(p.days[number-1]);
  markRisks();root.RoamTripReview.refresh(number);root.RoamTripWeather.sync(p,world);
  if(finder.open)indexStops(mapDays());
  if(mode==='all'||active===number-1)scheduleMap();}
 let mapFrame=0;
 function scheduleMap(){
  if(!view.map||mapFrame)return;
  mapFrame=requestAnimationFrame(()=>{mapFrame=0;drawMap();});
 }
 function refreshLegs(number){
  if(!plan)return;
  if(!number&&selected)scheduleMap();
  for(const day of plan.days){
   if(number&&number!==day.dayNumber)continue;
   const column=world.children[day.dayNumber-1];if(!column)continue;
   const list=entries(day);
   refreshSummary(column,day,list);
   column.querySelectorAll('.wb2-leg').forEach((el,i)=>{
    if(!list[i+1])return;
    const label=textLeg(day,list[i],list[i+1]);
    if(el.textContent!==label)el.textContent=label;
   });
   column.querySelectorAll('.wb2-card').forEach((el,i)=>{
    if(plan.settings.poiBindings?.[list[i]?.id])el.querySelector('.wb2-bind')?.remove();
   });
  }
 }
 function invalidateRoutes(numbers){for(const n of numbers)cache.delete(n);scheduleMap();}
 function needsPath(p,day){return view.map&&p===plan&&!route(day);}
 $('#wb-undo').onclick=()=>{const t=root.RoamTripLibrary.get(tripId);if(t?.history?.length)C().restore(t.history.length-1);};
 $('#wb-export').onclick=()=>root.RoamTripExport.exportTrip(tripId,C().context().plan);
 new ResizeObserver(()=>{
  if(fitMode)fit(true);else transform();
  if(view.map&&mode==='single'&&viewport.clientWidth)revealDay(active);
  if(view.map)root.RoamWorkbenchMap?.resize();
 }).observe(viewport);
 root.RoamWorkbench={render,setDayRoutes,refreshLegs,invalidateRoutes,needsPath,selectDay:i=>daySelection(i),selectStop:(i,key)=>daySelection(i,key),renderMap:drawMap,renderPool,personalAdded,search,zoom,fit};updateLayout();const p=C().context().plan;if(p){render(p);startGuide(C().sampleGuideDay());if(view.map)C().ensureTraffic();}
})(window);
