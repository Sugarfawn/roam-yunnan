/* Desktop canvas and conversational assistant share the persisted journey model. */
(function(root){
 'use strict';
 const $=s=>document.querySelector(s),C=()=>root.RoamJourneyController,A=root.RoamAttractions,E=root.RoamJourneyEdit,M=root.RoamTripModel,F=root.RoamTraffic;
 const colors=['#3f6b51','#b4884f','#668a89','#9b6f5b'];
 const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const button=(label,fn,cls='')=>{const b=node('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
 const clone=x=>JSON.parse(JSON.stringify(x));
 let plan=null,cache=new Map(),tripId='',selected='',mode='all',active=0,scale=1,pan={x:18,y:18},fitMode=true,pending=null,chat=[],chatBusy=false,chatAbort=null,drag=null,placement=null;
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
 const ah=node('header','wb2-pane-head');ah.append(node('strong','','✦ 漫游助手'),button('收起',()=>collapse('assistant')));
 const chatList=node('div','wb2-chat-list'),profile=node('details','wb2-profile'),quick=node('div','wb2-quick'),chatForm=node('form','wb2-chat-form'),input=node('textarea');input.placeholder='告诉我你的想法，例如：带父母出游，第二天少走一点路';input.rows=3;input.maxLength=2000;
 const send=node('button','wb2-send','发送');send.type='submit';const stop=button('停止',()=>chatAbort?.abort(),'wb2-stop');stop.hidden=true;chatForm.append(input,stop,send);assistant.append(ah,profile,chatList,quick,chatForm);
 const ch=node('header','wb2-canvas-head'),tools=node('div','wb2-zoom-tools'),zoomLabel=node('span','','100%');tools.append(button('−',()=>zoom(scale-.1)),zoomLabel,button('＋',()=>zoom(scale+.1)),button('适合窗口',fit));
 const pendingButton=button('待安排',()=>{pool.hidden=!pool.hidden;},'wb2-pending-button');
 const outingButton=button('途中调整',()=>openOuting(),'wb2-outing');
 const reviewButton=button('行程体检',()=>openReview(),'wb2-review');
 const controls=node('div','wb2-canvas-controls');controls.append(reviewButton,outingButton,button('＋ 添加地点',()=>search(active)),pendingButton,button('重查交通',()=>$('#traffic-recheck').click()),tools);ch.append(node('span','','滚轮上下浏览 · 触控板捏合缩放 · 拖动卡片排序'),controls);
 const viewport=node('div','wb2-viewport'),world=node('div','wb2-world'),pool=node('div','wb2-pool');pool.hidden=true;viewport.append(world);canvas.append(ch,viewport,pool);
 const timeline=node('div','wb2-timeline'),track=node('div','wb2-track'),rail=node('div');
 track.append(rail);track.tabIndex=0;track.setAttribute('aria-label','横向浏览行程');
 const prev=button('← 前一天',()=>slide(1)),nextDay=button('后一天 →',()=>slide(-1));
 const position=node('span','wb2-position');
 const jump=node('select','wb2-jump');
 jump.setAttribute('aria-label','跳到指定日期');
 jump.addEventListener('change',()=>{
  if(!jump.value)return;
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
  jump.replaceChildren(new Option('跳转日期',''),...labels.map((label,i)=>new Option(label,String(i+1))));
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
  shell.classList.toggle('map-wide',value);expand.textContent=value?'返回分栏':'展开地图';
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
 const mapTabs=node('div','wb2-map-tabs'),map=node('div','wb2-map');map.id='workbench-map';const legend=node('div','wb2-legend'),mapNote=node('p','wb2-map-note');mapPanel.append(mh,mapTabs,map,legend,mapNote);
 // Keep legacy hooks for save, history and generation; only this module renders the result.
 const top=$('.wb-actions');const assistantToggle=button('AI 助手',()=>togglePane(false)),mapToggle=button('路线地图',()=>collapse('map'));
 let browsing=false;
 const browseToggle=button('景点库',()=>togglePane(true),'wb2-browse');
 const catalogue=node('section','wb2-catalogue'),catalogueHead=node('header','wb2-pane-head');
 const keyword=node('input'),targetDay=node('select'),results=node('div','wb2-results'),total=node('span');
 keyword.type='search';keyword.placeholder='搜索景点或片区';keyword.setAttribute('aria-label',keyword.placeholder);
 targetDay.setAttribute('aria-label','添加到哪一天');
 catalogueHead.append(node('strong','','景点库'),total,button('收起',()=>togglePane(true)));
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
 top.prepend(browseToggle,assistantToggle,mapToggle,button('旅行信息',()=>root.RoamJourneyUI.editMeta()),button('历史',()=>root.RoamJourneyUI.revisions()));
 function collapse(which){
  if(shell.classList.contains('map-wide'))fullMap(false);
  view[which]=!view[which];
  if(which==='map'&&desktop()){
   if(view.map){restoreAssistant=view.assistant;view.assistant=false;}
   else{view.assistant=restoreAssistant;restoreAssistant=false;}
  }else if(which==='assistant'&&view.assistant)view.map=false;
  else if(which==='map'&&view.map)view.assistant=false;
  updateLayout();if(view.map)C().ensureTraffic();
  try{localStorage.setItem('roam.workbench.view',JSON.stringify(view));}catch{}
 }
 let layoutFrame=0;
 function updateLayout(){shell.classList.toggle('no-assistant',!view.assistant);shell.classList.toggle('no-map',!view.map);assistant.classList.toggle('is-browsing',browsing);assistant.setAttribute('aria-label',browsing?'景点库':'漫游助手对话');
  assistantToggle.setAttribute('aria-pressed',String(view.assistant&&!browsing));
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
  const minY=Math.min(18,viewport.clientHeight-world.offsetHeight*scale-24);pan.y=Math.max(minY,Math.min(18,pan.y));world.style.transform=`translate(${pan.x}px,${pan.y}px) scale(${scale})`;const zoomText=Math.round(scale*100)+'%';
  if(zoomLabel.textContent!==zoomText)zoomLabel.textContent=zoomText;
 }
 function fit(keepPosition=false){if(!plan||!viewport.clientWidth)return;fitMode=true;const width=plan.days.length*290+(plan.days.length-1)*22;scale=Math.min(1,(viewport.clientWidth-36)/width);scale=Math.max(desktop() ? .95 : .35,scale);if(keepPosition!==true)pan={x:Math.max(18,(viewport.clientWidth-width*scale)/2),y:18};transform();}
 function zoom(next,anchor,batched=false){fitMode=false;const old=scale;scale=Math.max(.35,Math.min(1.65,next));const point=anchor||{x:viewport.clientWidth/2,y:viewport.clientHeight/2};pan={x:point.x-(point.x-pan.x)*scale/old,y:point.y-(point.y-pan.y)*scale/old};if(batched)schedulePan();else transform();}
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
 document.addEventListener('dragend',()=>{stopDragPan();drag=null;},true);document.addEventListener('drop',stopDragPan,true);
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
 function openOuting(index){
  root.RoamOuting.open(index,active,(next,n)=>{
   if(!C().update(next,'途中调整 · 第 '+n+' 天'))return false;
   pending=null;invalidateProposals('路线已变更，请重新讨论最新安排。');
   active=n-1;revealDay(active);
   C().notify('第 '+n+' 天已更新，可通过「撤销」恢复。');return true;
  });
 }
 function openReview(day){
  if(budget.open)budget.close();
  root.RoamTripReview.open(day,next=>{
   if(!C().update(next,'行程体检 · 应用调整'))return false;
   pending=null;invalidateProposals('行程已调整，旧建议已失效。');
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
 function refreshSummary(column,day){
  const progress=column.querySelector('.wb2-progress');
  if(progress)progress.textContent=root.RoamOuting.summary(plan,day);
  const badge=column.querySelector('.wb2-summary');
  if(!badge)return;
  const list=entries(day),a=F.assess(plan,day);
  const road=a.totalLegs?(a.missingLegs?a.missingLegs+' 段待核实':'路上 '+minutes(a.roadMinutes)):'';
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
 function route(day){const c=cache.get(day.dayNumber);return c?.fingerprint===F.fingerprint(day,plan.settings)?c:null;}
 function textLeg(day,from,to){const cached=route(day)?.legs.find(l=>l.from.key===from.key&&l.to.key===to.key)?.result;const fresh=F.fresh(day,plan.settings);const l=cached||(fresh?day.traffic?.legs?.find(l=>l.fromKey===from.key&&l.toKey===to.key):null);if(!l)return /暂不可用|暂时无法|超时/.test($('#traffic-verification-text')?.textContent||'')?'道路待核实 · 请重查交通':'交通距离重新查询中…';if(l.status==='same')return'同一地点';if(l.status!=='ok')return l.message||'道路待核实 · 可重新查询';return ({drive:'驾车',walk:'步行',public:'公交'})[l.mode]+' '+root.RoamJourneyRouting.distance(l.distanceMeters)+' · '+root.RoamJourneyRouting.duration(l.durationSeconds);}
 function commit(actions,label,onError=msg=>C().notify(msg)){try{const next=E.apply(C().context().plan,actions);const ok=C().update(next,label);if(ok){pending=null;invalidateProposals('路线已手动调整，旧建议已失效。');}return ok;}catch(e){onError('未能移动地点：'+e.message);return false;}}
 function daySelection(index,key){active=index;C().setActiveDay(index);selected=key||'';mode='single';if(!view.map)collapse('map');else drawMap();requestAnimationFrame(()=>revealDay(index));for(const c of world.querySelectorAll('.wb2-card'))c.classList.toggle('selected',c.dataset.key===selected);}
 function card(day,entry,index){const n=node('article','wb2-card'+(selected===entry.key?' selected':''));n.tabIndex=0;n.dataset.key=entry.key;n.dataset.day=day.dayNumber;n.draggable=!entry.role;n.title=entry.role?'住宿起终点随入住日期固定，请用“编辑”修改住宿日期':'拖动此卡片调整当天顺序或移动到其他日期';n.style.setProperty('--day',colors[(day.dayNumber-1)%4]);
  const heading=node('div','wb2-card-heading'),photo=entry.spot&&root.RoamAttractionPhotos?.[entry.id];if(photo){const img=node('img');img.src='/'+photo.src;img.alt=photo.subject||entry.name;img.draggable=false;img.loading='lazy';heading.append(img);}const copy=node('div','wb2-card-copy');copy.append(node('small','',entry.type==='personal'?(entry.place.kind==='hotel'?entry.role==='start'?'住宿出发':'返回住宿':entry.place.kind==='restaurant'?'用餐':'地图自选'):entry.spot.zone),node('h3','',entry.name));const t=day.timings?.[entry.key];copy.append(node('span','wb2-time',t?.start?t.start+'—'+t.end:entry.spot?.estimate?entry.spot.estimate.min+'—'+entry.spot.estimate.max+' 分钟 · 游览参考':'停留时间待安排'));const done=day.outing?.completed?.[index]===entry.key;
  const sequence=node('span','wb2-index',done?'✓':String(index+1).padStart(2,'0'));
  if(done){n.classList.add('wb2-done');sequence.setAttribute('aria-label','已完成');n.draggable=false;n.title='已完成，在途中调整中可更正进度';}
  copy.querySelector('h3').prepend(sequence);
  heading.append(copy);
  if(entry.type==='attraction')heading.append(root.RoamSpotDetails.button(entry.spot));
  n.append(heading);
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
  if(entry.type==='attraction'&&!plan.settings.poiBindings?.[entry.id])actions.append(button('确认位置',()=>root.RoamPlaceSearch.bind(entry.spot,poi=>{const next=clone(plan);next.settings.poiBindings=root.RoamPersonalPlaces.normalizeBindings({...next.settings.poiBindings,[entry.id]:poi});delete next.days[day.dayNumber-1].traffic;C().update(next,'确认地图位置：'+entry.name);}), 'wb2-bind'));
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
  return JSON.stringify([tripId,plan.planningMode,plan.settings.startDate,content,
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
   const column=node('section','wb2-day');column._trip=tripId;column._key=keys[i];column.style.setProperty('--day',colors[i%4]);const head=node('header','wb2-day-head'),date=M.dayDate(plan.settings.startDate,i);const row=node('div','wb2-day-date');row.append(button(date?date.slice(5).replace('-','.'):'Day '+(i+1),()=>daySelection(i),'wb2-date-badge'),node('span','',date?weekday.format(new Date(date+'T12:00:00')):'第 '+(i+1)+' 天'),button(plan.lockedDays?.includes(i+1)?'已锁定':'锁定',()=>commit([{type:'lock_day',day:i+1,locked:!plan.lockedDays?.includes(i+1)}],'修改日期锁定'),'wb2-lock'));
   head.append(row,node('h3','',plan.planningMode==='manual'&&entries(day).length?entries(day).slice(0,2).map(e=>e.name).join(' · '):day.theme||day.zone||'自由安排'));const ai=plan.ai?.dayNotes?.find(n=>n.dayNumber===i+1);const explanation=node('details','wb2-day-reason');explanation.append(node('summary','','安排理由与提醒'),node('p','',ai?.reason||day.why||'按自己的节奏安排。'));if(ai?.tips?.length)ai.tips.forEach(t=>explanation.append(node('p','',t)));if(ai?.alternative)explanation.append(node('p','','备选：'+ai.alternative));head.append(daySummary(day));
   if(day.outing){
    const progress=button('',()=>openOuting(i),'wb2-progress');
    head.append(progress);
   }
   head.append(explanation);if(day.startTime)head.append(node('span','wb2-start','计划 '+day.startTime+' 出发'));if(day.routeReview)head.append(node('p','wb2-day-note',day.routeReview));if(day.note)head.append(node('p','wb2-day-note',day.note));column.append(head);refreshSummary(column,day);
   const body=node('div','wb2-day-body');const list=entries(day);list.forEach((e,j)=>{body.append(card(day,e,j));if(j<list.length-1){const leg=button(textLeg(day,e,list[j+1]),()=>{daySelection(i,e.key);root.RoamWorkbenchMap?.focusLeg?.(day.dayNumber,e.key,list[j+1].key);},'wb2-leg');body.append(leg);}});if(!list.length)body.append(node('div','wb2-empty-day',day.type==='transfer'?'城际转场，车次与接驳需单独确认':'拖入地点，或搜索想去的地方'));body.addEventListener('dragover',event=>{if(drag)event.preventDefault();});body.addEventListener('drop',event=>{event.preventDefault();drop(day);});column.append(body);const endZone=node('div','wb2-end-drop','拖到这里，放在当天最后');endZone.addEventListener('dragover',event=>{if(!drag)return;event.preventDefault();endZone.classList.add('over');});endZone.addEventListener('dragleave',()=>endZone.classList.remove('over'));endZone.addEventListener('drop',event=>{event.preventDefault();event.stopPropagation();endZone.classList.remove('over');drop(day);});column.append(endZone);const foot=node('footer','wb2-day-foot');foot.append(button('＋ 搜索地点',()=>search(i)),button('当天备注',()=>{C().setActiveDay(i);root.RoamJourneyUI.editDay();}));column.append(foot);
   if(old?._trip===tripId&&old.querySelector('.wb2-day-reason').open)explanation.open=true;
   if(old)old.replaceWith(column);else world.append(column);
  });
  markRisks();renderPool();updateJump();
  updateLayout();
 }
 function renderPool(){const current=C().context().plan;if(!current)return;plan=current;pool.replaceChildren();const assigned=new Set(plan.days.flatMap(d=>d.stops)),ids=[...new Set([...plan.settings.selected,...plan.unassigned])].filter(id=>!assigned.has(id));pendingButton.textContent=ids.length?'待安排 · '+ids.length:'待安排';
 pendingButton.title=ids.map(id=>A.get(id)?.name).filter(Boolean).join('、')||'查看待安排地点';
 pool.append(node('strong','','待安排 '+ids.length),button('收起',()=>pool.hidden=true));for(const id of ids){const s=A.get(id);if(!s)continue;const item=node('div','wb2-pending',s.name);item.draggable=true;item.addEventListener('dragstart',event=>{drag={entry:{type:'attraction',id,key:id,spot:s,name:s.name},day:0};event.dataTransfer.setData('text/plain',id);});const select=node('select');select.append(new Option('选择日期',''));plan.days.forEach((d,i)=>select.append(new Option('Day '+(i+1),String(i+1))));select.addEventListener('change',()=>{if(select.value)commit([{type:'add_stop',stopId:id,toDay:Number(select.value)}],'安排待定地点');});item.append(select);pool.append(item);}pool.ondragover=event=>event.preventDefault();pool.ondrop=event=>{event.preventDefault();if(drag?.entry.type==='attraction')commit([{type:'defer_stop',stopId:drag.entry.id}],'移回待安排');drag=null;};}
 function search(dayIndex,keyword=''){active=dayIndex;C().setActiveDay(dayIndex);placement={day:dayIndex+1,beforeKey:''};root.RoamPlaceSearch.open('other',null,null,keyword);setTimeout(()=>{
   const date=$('#personal-from-day');if(!date)return;date.value=String(dayIndex+1);date.dispatchEvent(new Event('change'));let label=$('#wb2-insert-label');if(!label){label=node('label');label.id='wb2-insert-label';label.append(node('span','','插入位置'));const select=node('select');select.id='wb2-insert';label.append(select);$('.place-assignment').insertBefore(label,$('#confirm-personal-place'));}
   function fill(){const select=$('#wb2-insert');select.replaceChildren(new Option('当天最后一站之后',''));const d=plan.days[Number(date.value)-1];if(d)entries(d).filter(e=>!e.role).forEach(e=>select.append(new Option('在 '+e.name+' 之前',e.key)));placement={day:Number(date.value),beforeKey:''};select.onchange=()=>placement={day:Number(date.value),beforeKey:select.value};}date.addEventListener('change',fill,{once:true});fill();
  },0);}
 function personalAdded(value,editingId){if(editingId||!placement)return;const p=C().context().plan;if(!p)return;const place=p.settings.personalPlaces.find(x=>x.poiId===value.poiId&&x.fromDay===Number(value.fromDay));if(!place){placement=null;return;}const before=placement.beforeKey;placement=null;commit([{type:'move_personal',placeId:place.id,toDay:place.fromDay,beforeKey:before}],'添加真实地点并更新相邻交通');}
 function drawMap(){if(!plan||!view.map)return;const days=plan.days.map((d,i)=>{const r=route(d);const points=r?.points||entries(d).map(e=>({key:e.key,index:e.indexInDay,name:e.name,poi:e.type==='personal'?e.place:plan.settings.poiBindings?.[e.id]})).filter(x=>x.poi?.coordinates);return{dayNumber:i+1,color:colors[i%4],points,legs:r?.legs||[]};});mapTabs.replaceChildren();mapTabs.append(button('总览',()=>{mode='all';selected='';drawMap();},mode==='all'?'active':''));plan.days.forEach((d,i)=>mapTabs.append(button('Day '+(i+1),()=>{daySelection(i);},mode==='single'&&i===active?'active':'')));legend.replaceChildren();days.forEach(d=>{const b=button('● Day '+d.dayNumber,()=>{active=d.dayNumber-1;mode='single';selected='';drawMap();});b.style.color=d.color;legend.append(b);});mapNote.textContent='道路距离与耗时来自高德查询；缺失路段保留待核实。';root.RoamWorkbenchMap.render(map,{days,mode,activeDay:active+1,activeKey:selected,onMarker(day,key){active=day-1;selected=key;revealDay(active);const card=world.children[active]?.querySelector('[data-key="'+CSS.escape(key)+'"]');if(card){const list=card.parentElement;list.scrollTop=card.offsetTop-list.offsetTop;pan.y=Math.min(18,viewport.clientHeight-((card.getBoundingClientRect().bottom-viewport.getBoundingClientRect().top)-pan.y)-12);transform();}for(const c of world.querySelectorAll('.wb2-card'))c.classList.toggle('selected',c===card);}});}

 function invalidateProposals(reason){pending=null;for(const item of chatList.querySelectorAll('.wb2-proposal:not(.inactive)')){item.classList.add('inactive');for(const b of item.querySelectorAll('button'))b.disabled=true;const status=item.querySelector('.wb2-proposal-status');if(status)status.textContent=reason;}}
 function renderSuggestions(values){quick.replaceChildren();chatList.querySelectorAll('.wb2-next-questions').forEach(el=>el.remove());const asked=new Set(chat.filter(m=>m.role==='user').map(m=>m.content.replace(/[\s，。？！?!]/g,'')));const suggestions=values||(!chat.some(m=>m.role==='user')?(plan.days.some(d=>entries(d).length)?['解释一下这'+plan.days.length+'天为什么这样安排','我带父母，想少走路']:['第一次来，推荐哪些景点？','我想轻松一点，怎么安排？']):[]);const shown=suggestions.filter(q=>typeof q==='string'&&q.length<100&&!asked.has(q.replace(/[\s，。？！?!]/g,''))).slice(0,3);if(!shown.length)return;const group=node('div','wb2-next-questions');for(const q of shown)group.append(button(q,()=>{group.remove();input.value=q;chatForm.requestSubmit();}));chatList.append(group);scrollChat();}

 function saveChat(){try{localStorage.setItem('roam.chat.'+tripId,JSON.stringify(chat.slice(-80)));}catch{C().notify('聊天记录无法保存，当前对话仍可继续。');}}
 let chatFrame=0;
 function scrollChat(){
  if(!chatFrame)chatFrame=requestAnimationFrame(()=>{chatFrame=0;chatList.scrollTop=chatList.scrollHeight;});
 }
 function message(role,text){if(role==='user'){quick.replaceChildren();invalidateProposals('你已继续讨论，这份建议已撤下。');}chat.push({role,content:text});saveChat();const bubble=node('div','wb2-message '+role);formatMessage(bubble,text);chatList.append(bubble);scrollChat();return bubble;}
 function formatMessage(bubble,text){for(const line of text.split('\n')){const p=node('p','wb2-chat-line');let value=line.replace(/^#{1,4}\s+/,'').replace(/^[-*]\s+/,'• ');for(const part of value.split(/(\*\*[^*]+\*\*)/g)){if(part.startsWith('**')&&part.endsWith('**'))p.append(node('strong','',part.slice(2,-2)));else p.append(document.createTextNode(part));}if(!value)continue;bubble.append(p);}}
 function loadChat(){chatAbort?.abort();chatBusy=false;pending=null;try{chat=JSON.parse(localStorage.getItem('roam.chat.'+tripId)||'[]');if(!Array.isArray(chat))chat=[];}catch{chat=[];}chatList.replaceChildren();if(!chat.length){const intro=plan.ai?.summary||'告诉我同行的人、喜欢的体验或想调整的地方。我们可以先讨论，确认后再修改路线。';message('assistant',intro);}else for(const m of chat){const bubble=node('div','wb2-message '+m.role);formatMessage(bubble,String(m.content||''));chatList.append(bubble);}scrollChat();}
 function actionLabel(a){const name=A.get(a.stopId)?.name||a.stopId;return a.type==='defer_stop'?'移回待安排：'+name:a.type==='add_stop'?'Day '+a.toDay+' 加入：'+name:a.type==='move_stop'?'移动 '+name+' → Day '+a.toDay:a.type==='reorder_stop'?'调整顺序：'+name:a.type==='profile'?'保存偏好：'+Object.values(a.values).join('、'):a.type==='lock_day'?(a.locked===false?'解锁':'锁定')+' Day '+a.day:a.type==='swap_days'?'交换 Day '+a.dayA+' 与 Day '+a.dayB:'调整 Day '+a.day+'：'+(a.note||a.startTime||'安排');}
 function proposalCard(proposal){invalidateProposals('已被新的建议替代。');pending=proposal;const wrap=node('section','wb2-proposal');wrap.append(node('small','wb2-proposal-status','待确认 · 尚未修改行程'),node('strong','',proposal.summary));const list=node('ul');proposal.actions.forEach(a=>list.append(node('li','',actionLabel(a))));wrap.append(list);const actions=node('div');actions.append(button('预览变化',()=>{world.querySelectorAll('.proposal-mark').forEach(x=>x.classList.remove('proposal-mark'));proposal.actions.forEach(a=>{if(a.stopId)world.querySelector('[data-key="'+CSS.escape(a.stopId)+'"]')?.classList.add('proposal-mark');});}),button('应用修改',()=>{if(pending!==proposal)return;if(E.signature(plan)!==proposal.base){pending=null;wrap.remove();message('assistant','你刚才已编辑路线，这份建议已过期。请让我结合最新路线重新分析。');return;}try{const next=E.apply(plan,proposal.actions,{assistant:true});pending=null;if(C().update(next,'AI：'+proposal.summary)){wrap.remove();message('assistant','已应用这份修改，修改前版本可以从“撤销”或“历史”恢复。');}}catch(e){message('assistant',e.message);}},'primary'),button('继续讨论',()=>{pending=null;wrap.remove();input.focus();}));wrap.append(actions);chatList.append(wrap);scrollChat();}
 async function ask(){const text=input.value.trim();if(!text||chatBusy||!plan)return;input.value='';chatBusy=true;send.disabled=true;stop.hidden=false;const history=chat.slice(-16),base=E.signature(plan),requestTrip=tripId;message('user',text);const loading=node('div','wb2-message assistant loading','正在结合当前路线思考…');chatList.append(loading);scrollChat();chatAbort=new AbortController();const timer=setTimeout(()=>chatAbort.abort(),100000);try{const response=await fetch('/api/ai/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan,message:text,history}),signal:chatAbort.signal});let body;try{body=JSON.parse(await response.text());}catch{throw Error('本地聊天服务返回不完整，请稍后重试，当前路线未改变。');}if(!response.ok)throw Error(body.error||'回复失败，请重试。');if(tripId!==requestTrip)return;loading.remove();message('assistant',body.reply);if(body.proposal){if(E.signature(plan)===base)proposalCard(body.proposal);else message('assistant','路线已发生变化，本次建议不再自动应用。请继续讨论最新安排。');}if(body.searches?.length){const row=node('div','wb2-searches');body.searches.forEach(q=>row.append(button('搜索 '+q,()=>search(active,q))));chatList.append(row);}renderSuggestions(body.suggestions||[]);}catch(e){if(tripId===requestTrip){loading.remove();const reason=e.name==='AbortError'?'回复已停止或超时，当前路线没有改变。':/Failed to fetch|fetch failed|NetworkError/i.test(e.message)?'无法连接本地聊天服务，请确认4177页面仍能打开，当前路线未改变。':e.message;message('assistant',reason);const retry=button('重试这条消息',()=>{retry.remove();input.value=text;chatForm.requestSubmit();},'wb2-chat-retry');chatList.append(retry);}}finally{clearTimeout(timer);chatBusy=false;send.disabled=false;stop.hidden=true;}}
 chatForm.addEventListener('submit',event=>{event.preventDefault();ask();});input.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();chatForm.requestSubmit();}});
 function renderProfile(){profile.replaceChildren(node('summary','','这趟旅行的偏好与提醒'));const pairs=Object.entries(plan.profile||{});if(!pairs.length)profile.append(node('p','','还没有补充偏好，可在聊天中告诉我。'));else pairs.forEach(([k,v])=>profile.append(node('p','',({companions:'同行',mobility:'步行',startTime:'出发',transport:'交通',interests:'兴趣',avoid:'避免',notes:'备注'})[k]+'：'+v)));if(plan.lockedDays?.length)profile.append(node('p','','锁定日期：'+plan.lockedDays.map(n=>'Day '+n).join('、')));for(const warning of [...new Set([...(plan.validation?.violations||[]),...(plan.warnings||[])])])profile.append(node('p','wb2-warning',warning));}
 function render(p){if(!p||$('#result-section').hidden)return;const changedTrip=tripId!==(p.tripId||C().context().trip?.id);plan=p;tripId=p.tripId||C().context().trip?.id||p.settings.area;active=Math.min(active,p.days.length-1);for(const [n,c] of cache)if(!p.days[n-1]||c.fingerprint!==F.fingerprint(p.days[n-1],p.settings))cache.delete(n);
  $('#result-title').textContent=C().context().trip?.title||p.title||'我的旅行';const start=p.settings.startDate,end=M.dayDate(start,p.days.length-1);$('#wb-date').textContent=start?start.replaceAll('-','.')+'—'+end.slice(5).replace('-','.'):'日期待定';$('#wb-duration').textContent=p.days.length+'天'+Math.max(0,p.days.length-1)+'晚';$('#wb-undo').disabled=!root.RoamTripLibrary.hasHistory(tripId);
  if(changedTrip){
   if(mover.open)mover.close();
   keyword.value='';remaining.setAttribute('aria-pressed','false');targetDay.replaceChildren();
   if(results.childElementCount)requestAnimationFrame(()=>{results.scrollTop=0;});
   browsing=desktop()&&p.planningMode==='manual'&&!plan.days.some(d=>entries(d).length);
   if(browsing){view.assistant=true;view.map=false;if(shell.classList.contains('map-wide'))fullMap(false);}
   pan={x:18,y:18};mode='all';active=0;selected='';cache.clear();loadChat();}
  if(changedTrip||!chat.length)renderSuggestions();
  renderProfile();renderBoard();
 }
 function setDayRoutes(p,number,points,legs){if(p!==plan)return;cache.set(number,{points,legs,fingerprint:F.fingerprint(p.days[number-1],p.settings)});refreshLegs(number);
  if(!drag&&world.children[number-1])world.children[number-1]._key=columnKey(p.days[number-1]);
  markRisks();root.RoamTripReview.refresh(number);
  if(mode==='all'||active===number-1)scheduleMap();}
 let mapFrame=0;
 function scheduleMap(){
  if(!view.map||mapFrame)return;
  mapFrame=requestAnimationFrame(()=>{mapFrame=0;drawMap();});
 }
 function refreshLegs(number){
  if(!plan)return;
  for(const day of plan.days){
   if(number&&number!==day.dayNumber)continue;
   const column=world.children[day.dayNumber-1];if(!column)continue;
   refreshSummary(column,day);
   const list=entries(day);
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
 function invalidateRoutes(numbers){for(const n of numbers)cache.delete(n);}
 function needsPath(p,day){return view.map&&p===plan&&!route(day);}
 $('#wb-undo').onclick=()=>{const t=root.RoamTripLibrary.get(tripId);if(t?.history?.length)C().restore(t.history.length-1);};
 $('#wb-export').onclick=()=>root.RoamTripExport.exportTrip(tripId,C().context().plan);
 new ResizeObserver(()=>{
  if(fitMode)fit(true);else transform();
  if(view.map&&mode==='single'&&viewport.clientWidth)revealDay(active);
  if(view.map)root.RoamWorkbenchMap?.resize();
 }).observe(viewport);
 root.RoamWorkbench={render,setDayRoutes,refreshLegs,invalidateRoutes,needsPath,selectDay:i=>daySelection(i),selectStop:(i,key)=>daySelection(i,key),renderMap:drawMap,renderPool,personalAdded,search,zoom,fit};updateLayout();const p=C().context().plan;if(p){render(p);if(view.map)C().ensureTraffic();}
})(window);
