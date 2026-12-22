/* Trip-scoped assistant. Only the explicit apply button commits a proposed edit. */
(function(root){
 'use strict';
 root.createWorkbenchChat=function({node,button,chatList,chatForm,quick,input,send,stop,world,search,context}){
  const E=root.RoamJourneyEdit,F=root.RoamTraffic,A=root.RoamAttractions;
  const controller=()=>root.RoamJourneyController;
  const profileLabels={companions:'同行',mobility:'步行',startTime:'出发',transport:'交通',interests:'兴趣',avoid:'避免',notes:'备注'};
  let id='',chat=[],request=null,pending=null,draftTimer=0,scrollFrame=0;
  const draftKey=()=> 'roam.draft.chat.'+id;
  const historyKey=()=> 'roam.chat.'+id;
  const proposalKey=()=> 'roam.proposal.chat.'+id;
  function forgetProposal(){
   try{sessionStorage.removeItem(proposalKey());}catch{}
  }
  const hint=button('按天提问',openQuestions,'wb2-compose-hint');
  hint.setAttribute('aria-haspopup','dialog');
  input.title='Enter 发送，Shift + Enter 换行';
  chatForm.append(hint);
  input.setAttribute('aria-label','给漫游助手留言');
  chatList.setAttribute('aria-label','本次旅行的对话');
  const latest=button('查看最新回复 ↓',()=>scrollChat(),'wb2-latest');
  latest.hidden=true;quick.before(latest);
  const nearBottom=()=>chatList.scrollHeight-chatList.scrollTop-chatList.clientHeight<42;
  chatList.addEventListener('scroll',()=>{if(nearBottom())latest.hidden=true;});
  function scrollChat(start){
   latest.hidden=true;
   cancelAnimationFrame(scrollFrame);
   scrollFrame=requestAnimationFrame(()=>{
    if(!start?.isConnected){chatList.scrollTop=chatList.scrollHeight;return;}
    const offset=start.getBoundingClientRect().top-chatList.getBoundingClientRect().top;
    chatList.scrollTop+=offset-10;
   });
  }
  function saveDraft(){
   clearTimeout(draftTimer);
   if(!id)return;
   try{
    if(input.value)sessionStorage.setItem(draftKey(),input.value);
    else sessionStorage.removeItem(draftKey());
   }catch{/* Writing a message still works without browser storage. */}
  }
  input.addEventListener('input',()=>{
   clearTimeout(draftTimer);
   draftTimer=setTimeout(saveDraft,220);
  });
  root.addEventListener('pagehide',saveDraft);
  function saveChat(){
   try{localStorage.setItem(historyKey(),JSON.stringify(chat.slice(-80)));}
   catch{controller().notify('聊天记录无法保存，当前对话仍可继续。');}
  }
  function bubble(role,text){
   const el=node('div','wb2-message '+role);
   for(const line of text.split('\n')){
    const value=line.replace(/^#{1,4}\s+/,'').replace(/^[-*]\s+/,'• ');
    if(!value)continue;
    const p=node('p','wb2-chat-line');
    for(const part of value.split(/(\*\*[^*]+\*\*)/g)){
     if(part.startsWith('**')&&part.endsWith('**'))p.append(node('strong','',part.slice(2,-2)));
     else p.append(document.createTextNode(part));
    }
    el.append(p);
   }
   chatList.append(el);return el;
  }
  function message(role,text){
   chat.push({role,content:text});saveChat();
   return bubble(role,text);
  }
  function suggestions(values){
   chatList.querySelectorAll('.wb2-next-questions').forEach(el=>el.remove());
   const clean=q=>q.replace(/[\s，。？！?!]/g,'');
   const asked=new Set(chat.filter(m=>m.role==='user').map(m=>clean(m.content)));
   const group=node('div','wb2-next-questions');
   for(const q of values){
    if(typeof q!=='string'||!q.trim()||q.length>100||asked.has(clean(q)))continue;
    group.append(button(q,()=>ask(q)));asked.add(clean(q));
    if(group.childElementCount===3)break;
   }
   if(group.childElementCount)chatList.append(group);
  }
  function clearMarks(){
   world.querySelectorAll('.proposal-mark').forEach(card=>card.classList.remove('proposal-mark'));
  }
  function invalidate(reason){
   if(!pending)return;
   const {wrap,closeDiff}=pending;pending=null;closeDiff();forgetProposal();
   wrap.classList.add('inactive');
   wrap.querySelector('.wb2-proposal-status').textContent=reason;
   wrap.querySelectorAll('button').forEach(el=>el.disabled=true);
  }
  function check(){
   dayPrompt?.close();
   if(pending&&E.signature(context().plan)!==pending.base)invalidate('行程已变化，请根据最新安排重新讨论。');
  }
  function actionLabel(a){
   const name=A.get(a.stopId)?.name||'景点';
   switch(a.type){
    case 'remove_stop':return '移出'+name;
    case 'defer_stop':return name+'移回待安排';
    case 'add_stop':return '第 '+a.toDay+' 天加入'+name;
    case 'move_stop':return name+'移到第 '+a.toDay+' 天';
    case 'reorder_stop':return '调整'+name+'的顺序';
    case 'must_visit':return name+'设为必去';
    case 'profile':return Object.entries(a.values||{}).filter(([key])=>profileLabels[key])
     .map(([key,value])=>profileLabels[key]+'改为'+value).join('、')||'更新旅行偏好';
    case 'lock_day':return (a.locked===false?'解锁':'锁定')+'第 '+a.day+' 天';
    case 'swap_days':return '交换第 '+a.dayA+' 天与第 '+a.dayB+' 天';
    default:return '调整第 '+a.day+' 天的安排';
   }
  }
  function dayView(plan,d){
   const stops=F.entries(d,plan.settings).map(e=>{
    const t=d.timings?.[e.key];
    const role=e.role==='start'?'（出发）':e.role==='end'?'（返回）':'';
    return {key:e.key,name:e.name+role,time:[t?.start,t?.end].filter(Boolean).join('–')};
   });
   const locked=plan.lockedDays?.includes(d.dayNumber);
   const meta=[d.type==='transfer'&&'城际转场',locked&&'已锁定',d.startTime&&d.startTime+' 出发',d.note].filter(Boolean).join(' · ');
   return {stops,meta};
  }
  function duration(a){
   if(!a.visitMax)return '';
   return '已知游览 '+(a.visitMin===a.visitMax?a.visitMin:a.visitMin+'–'+a.visitMax)+' 分钟';
  }
  function stopList(view,tag){
   const list=node('ol','cr-stops');
   for(const [i,e] of view.stops.entries()){
    const row=node('li'),badge=tag?.(e,i);
    row.append(node('span','',e.name));
    if(e.time)row.append(node('time','',e.time));
    if(badge){row.classList.add('changed');row.append(node('small','',badge));}
    list.append(row);
   }
   if(!view.stops.length)list.append(node('li','','暂无站点'));
   return list;
  }
  function makeDialog(cls,title){
   const dialog=node('dialog','cr-dialog '+cls),wrap=node('div','cr-wrap');
   const head=node('header'),heading=node('h2','',title),close=button('×',()=>dialog.close(),'cr-close');
   close.setAttribute('aria-label','关闭'+title);dialog.setAttribute('aria-label',title);
   const body=node('div','cr-body'),foot=node('footer');
   head.append(heading,close);wrap.append(head,body,foot);dialog.append(wrap);
   dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
   return {dialog,body,foot};
  }
  let dayPrompt=null;
  function openQuestions(){
   if(dayPrompt?.open)return;
   const plan=context().plan;
   if(!plan)return;
   const {dialog,body,foot}=makeDialog('cr-question','按天提问');
   dayPrompt=dialog;
   const nav=node('nav'),detail=node('section'),notice=node('small');
   nav.setAttribute('aria-label','选择要讨论的日期');notice.setAttribute('role','status');
   const rows=plan.days.map(d=>{
    const view=dayView(plan,d),a=F.assess(plan,d);
    const priority=({over:3,tight:2,transfer:0,empty:-1})[a.status]??1;
    return {d,view,a,priority};
   });
   const first=rows.slice().sort((a,b)=>b.priority-a.priority||(b.a.visitMax||0)-(a.a.visitMax||0))[0];
   function show({d,view,a}){
    const n=d.dayNumber;
    for(const item of nav.children)item.setAttribute('aria-pressed',String(Number(item.dataset.day)===n));
    const add=text=>{
     if(context().plan!==plan){dialog.close();return;}
     const value=(input.value?input.value+'\n':'')+text;
     if(value.length>input.maxLength){notice.textContent='草稿太长，请先缩短已有内容。';return;}
     input.value=value;saveDraft();dialog.close();input.focus();input.setSelectionRange(value.length,value.length);
    };
    const locked=plan.lockedDays?.includes(n),transfer=d.type==='transfer',empty=!view.stops.length;
    const line='第 '+n+' 天';
    const intro=node('div','cr-intro');
    intro.append(node('strong','',line),node('span','',a.label));
    const assessment=[duration(a),view.meta].filter(Boolean).join(' · ');
    detail.replaceChildren(intro);
    if(assessment)detail.append(node('p','cr-meta',assessment));
    detail.append(stopList(view));
    const reason=!d.userEdited&&!empty&&(plan.ai?.dayNotes?.find(x=>x.dayNumber===n)?.reason||d.why);
    if(reason)detail.append(node('p','cr-reason',reason));
    const warning=a.notes?.[0];
    if(warning)detail.append(node('p','cr-warning',warning));
    const choices=node('div','cr-choices');
    function choice(label,text){choices.append(button(label,()=>add(text)));}
    if(transfer)choice('核对转场','第 '+n+' 天需要转场，请列出要核对的班次、接驳与预留时间，标明尚未确认的信息。');
    else if(empty&&!locked)choice('安排半天',line+'还空着。请结合前后两天的路线，推荐一个轻松的半日安排。');
    else choice('解释安排',line+'为什么这样安排？请结合停留时长、地点顺序和我的偏好解释，说明还要核实什么。');
    if(!empty&&!locked&&!transfer){
     choice('减少赶路','我想让'+line+'轻松一些。请保留必去景点和固定时间，优先减少折返，并说明调整的取舍。');
    }
    choice('出行提醒','请帮我梳理'+line+'出发前要确认的事项，区分已知信息和待核实信息，保留现有行程。');
    detail.append(choices);detail.scrollTop=0;
   }
   for(const r of rows){
    const b=button('',()=>show(r));b.dataset.day=r.d.dayNumber;
    b.append(node('strong','','第 '+r.d.dayNumber+' 天'),node('span','',r.view.stops.length+' 站'));
    nav.append(b);
   }
   notice.textContent='选择一个问题写入草稿，编辑后再发送。';
   body.append(nav,detail);foot.append(notice);
   document.body.append(dialog);
   dialog.onclose=()=>{if(dayPrompt===dialog)dayPrompt=null;dialog.remove();};
   show(first);dialog.showModal();
   nav.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'});
  }
  function preview(diff,plan,next){
   diff.replaceChildren();
   const views=p=>p.days.map(d=>dayView(p,d)),before=views(plan),after=views(next);
   const locate=days=>new Map(days.flatMap((d,i)=>d.stops.map(e=>[e.key,i+1])));
   const oldDays=locate(before),newDays=locate(after);
   const risks=[],pressure=a=>a.status==='over'||a.status==='tight';
   function column(view,other,a,current){
    const col=node('div',current?'cr-old':'cr-new');
    const common=(x,y)=>x.stops.filter(e=>y.stops.some(o=>o.key===e.key)).map(e=>e.key);
    const here=common(view,other),there=common(other,view);
    const title=node('div','cr-intro');
    title.append(node('strong','',current?'当前':'建议'),node('span','',[view.stops.length+' 站',duration(a)].filter(Boolean).join(' · ')));
    col.append(title,stopList(view,e=>{
     if(!here.includes(e.key)){
      const day=(current?newDays:oldDays).get(e.key);
      if(day)return (current?'移到':'来自')+'第 '+day+' 天';
      if(current)return next.unassigned?.includes(e.key)?'待安排':'移出';
      return plan.unassigned?.includes(e.key)?'从待安排加入':'新增';
     }
     if(here.indexOf(e.key)!==there.indexOf(e.key))return '顺序变化';
    }));
    if(view.meta)col.append(node('p','cr-meta',view.meta));
    if(pressure(a))col.append(node('p','cr-warning',a.label+' · '+a.notes[0]));
    return col;
   }
   let count=0;
   before.forEach((day,i)=>{
    const differs=JSON.stringify(day)!==JSON.stringify(after[i]);
    if(!differs&&plan.settings.pace===next.settings.pace&&plan.settings.transport===next.settings.transport)return;
    const oldEstimate=F.assess(plan,plan.days[i]),newEstimate=F.assess(next,next.days[i]);
    if(pressure(newEstimate))risks.push('第 '+(i+1)+' 天'+newEstimate.label);
    if(!differs)return;
    count++;
    const section=node('section','cr-day');
    section.append(node('h3','','第 '+(i+1)+' 天'),column(day,after[i],oldEstimate,true),column(after[i],day,newEstimate,false));
    diff.append(section);
   });
   const changes=node('section','cr-changes');
   function change(title,oldValue,newValue){
    if(oldValue===newValue)return;
    const row=node('div');
    row.append(node('strong','',title),node('span','',oldValue||'未设置'),node('b','','→'),node('span','',newValue||'未设置'));
    changes.append(row);
   }
   const names=ids=>(ids||[]).map(key=>A.get(key)?.name).filter(Boolean).join('、')||'无';
   change('待安排',names(plan.unassigned),names(next.unassigned));
   change('必去地点',names(plan.settings.mustVisit),names(next.settings.mustVisit));
   const labels={slow:'舒缓慢旅行',standard:'标准节奏',full:'充实探索',public:'公共交通',drive:'自驾',undecided:'暂未决定'};
   for(const [key,label] of [['pace','日程节奏'],['transport','交通方式']])change(label,labels[plan.settings[key]],labels[next.settings[key]]);
   for(const [key,label] of Object.entries(profileLabels))change(label,plan.profile?.[key],next.profile?.[key]);
   if(changes.childElementCount)diff.append(changes);
   if(!diff.childElementCount){diff.append(node('p','','这份建议与当前安排相同。'));return false;}
   const total=[count&&count+' 天安排有变化',changes.childElementCount&&changes.childElementCount+' 项清单或偏好调整'].filter(Boolean).join(' · ');
   if(risks.length)diff.prepend(node('p','cr-alert',risks.join('、')+'，请先核对当天安排。'));
   diff.prepend(node('p','cr-total',total));
   return true;
  }
  function proposalCard(proposal){
   const plan=context().plan;
   if(!Array.isArray(proposal.actions)||!proposal.actions.length)return;
   if(proposal.base!==E.signature(plan)){
    message('assistant','行程已变化，这份建议已失效。请根据最新安排重新讨论。');return;
   }
   const wrap=node('section','wb2-proposal');
   const status=node('small','wb2-proposal-status','待确认 · 尚未修改行程');
   status.setAttribute('role','status');
   const list=node('ul');
   for(const action of proposal.actions)list.append(node('li','',actionLabel(action)));
   const {dialog,body,foot}=makeDialog('wb2-diff','对比行程变化');
   const actions=node('div','wb2-proposal-actions');
   function closeDiff(){
    if(dialog.open)dialog.close();
    clearMarks();
    if(foot.contains(actions))wrap.append(actions);
    toggle.textContent='预览变化';toggle.setAttribute('aria-expanded','false');
   }
   const toggle=button('预览变化',()=>{
    if(dialog.open){closeDiff();toggle.focus();return;}
    check();if(pending?.wrap!==wrap)return;
    try{
     const current=context().plan;
     const changed=preview(body,current,E.apply(current,proposal.actions,{assistant:true}));
     apply.disabled=!changed;
    }catch(err){invalidate(err.message);return;}
    for(const a of proposal.actions)if(a.stopId)world.querySelector('[data-key="'+CSS.escape(a.stopId)+'"]')?.classList.add('proposal-mark');
    toggle.textContent='返回对话';
    toggle.setAttribute('aria-expanded','true');
    foot.append(actions);
    dialog.showModal();body.scrollTop=0;
   });
   dialog.onclose=()=>{
    if(!dialog.open&&foot.contains(actions)){closeDiff();if(!toggle.disabled)toggle.focus();}
   };
   toggle.setAttribute('aria-haspopup','dialog');
   toggle.setAttribute('aria-expanded','false');
   foot.append(node('small','','游览时长仅含已知景点，不含交通。应用后可撤销。'));
   const apply=button('应用修改',()=>{
    check();if(pending?.wrap!==wrap)return;
    try{
     const next=E.apply(context().plan,proposal.actions,{assistant:true});
     if(!dialog.open&&!preview(body,context().plan,next)){
      invalidate('这份建议与当前安排相同，行程未改变。');return;
     }
     if(!controller().update(next,'AI：'+proposal.summary)){
      closeDiff();status.textContent='未应用，请检查已完成的站点和日期。';return;
     }
     pending=null;closeDiff();forgetProposal();wrap.remove();
     message('assistant','已应用“'+proposal.summary+'”，可从“撤销”或“历史”恢复。');scrollChat();
    }catch(err){invalidate(err.message);}
   },'primary');
   actions.append(toggle,apply,button('继续讨论',()=>{invalidate('已撤下，行程未改变。');input.focus();}));
   wrap.append(status,node('strong','',proposal.summary),list,dialog,actions);
   pending={wrap,base:proposal.base,closeDiff};chatList.append(wrap);
   try{sessionStorage.setItem(proposalKey(),JSON.stringify({proposal,reply:chat.at(-1)?.content}));}catch{}
  }
  function setBusy(value){
   send.disabled=value;stop.hidden=!value;hint.hidden=value;
   send.textContent=value?'等待回复':'发送';
   input.placeholder=value?'可以先写下一条，回复后再发送':'例如：带父母出游，第二天少走一点路';
  }
  function finish(job){
   clearTimeout(job.timeout);clearInterval(job.tick);
   job.loading.remove();
   if(request===job){request=null;setBusy(false);}
  }
  function retryButton(text){
   const retry=button('重试这条消息',()=>ask(text,true),'wb2-chat-retry');
   chatList.append(retry);
  }
  function failed(job,reason){
   const follow=nearBottom();
   finish(job);
   const note=bubble('assistant',reason);note.classList.add('wb2-chat-error');
   note.setAttribute('role','status');retryButton(job.text);
   if(follow)scrollChat(note);else latest.hidden=false;
  }
  function cancel(reason){
   const job=request;if(!job)return;
   job.abort.abort();
   if(reason)failed(job,reason);else finish(job);
  }
  stop.addEventListener('click',()=>cancel('已停止回复，行程未改变。'));
  async function ask(value,retry=false){
   const plan=context().plan;
   const text=(value??input.value).trim();
   if(!text||!plan||request)return;
   if(value===undefined){input.value='';saveDraft();}
   suggestions([]);chatList.querySelector('.wb2-chat-retry')?.remove();
   invalidate('已继续讨论，这份建议已撤下。');
   const history=chat.slice(-16);
   if(retry&&history.at(-1)?.role==='user'&&history.at(-1).content===text){
    history.pop();chatList.querySelector('.wb2-chat-error:last-child')?.remove();
   }else message('user',text);
   const loading=node('div','wb2-message assistant loading');
   const elapsed=node('span','','0 秒'),caption=node('small','','正在等待回复，可以继续查看行程。');
   loading.append(node('strong','','正在参考当前行程'),elapsed,caption);chatList.append(loading);
   scrollChat();setBusy(true);
   const job={abort:new AbortController(),loading,text,base:E.signature(plan)};
   request=job;
   const start=Date.now();
   job.tick=setInterval(()=>{
    const seconds=Math.floor((Date.now()-start)/1000);
    elapsed.textContent=seconds+' 秒';
    if(seconds>=15&&caption.dataset.slow!=='true'){caption.dataset.slow='true';caption.textContent='等待时间较长，可以停止后重试。';}
   },1000);
   job.timeout=setTimeout(()=>{if(request===job)cancel('等待回复超时，行程未改变。');},100000);
   try{
    const response=await fetch('/api/ai/chat',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({plan,message:text,history}),signal:job.abort.signal});
    const body=await response.json().catch(()=>null);
    if(request!==job)return;
    if(!response.ok||typeof body?.reply!=='string'||!body.reply.trim())throw Error(body?.error||'回复不完整，请重试。');
    const follow=nearBottom();
    finish(job);
    const answer=message('assistant',body.reply);
    if(job.base!==E.signature(context().plan)){
     message('assistant','等待期间行程已变化。上面的回复基于之前的安排，请结合最新路线重新提问。');
    }else{
     if(body.proposal)proposalCard(body.proposal);
     if(body.searches?.length){
      const row=node('div','wb2-searches');
      body.searches.forEach(q=>row.append(button('搜索 '+q,()=>search(q))));
      chatList.append(row);
     }
     suggestions(body.suggestions||[]);
    }
    if(follow)scrollChat(answer);else latest.hidden=false;
   }catch(err){
    if(request!==job)return;
    failed(job,/Failed to fetch|fetch failed|NetworkError/i.test(err.message)?
     '无法连接聊天服务，行程未改变。请稍后重试。':err.message);
   }
  }
  function load(tripId){
   saveDraft();cancel();dayPrompt?.close();pending?.closeDiff();clearMarks();pending=null;id=tripId;
   const plan=context().plan;
   input.value='';
   try{input.value=sessionStorage.getItem(draftKey())||'';}catch{}
   try{
    const data=JSON.parse(localStorage.getItem(historyKey())||'[]');
    chat=data.filter(m=>['user','assistant'].includes(m?.role)&&typeof m.content==='string').slice(-80);
   }catch{chat=[];}
   chatList.replaceChildren();setBusy(false);
   if(!chat.length)message('assistant',plan.ai?.summary||'告诉我同行的人、喜欢的体验或想调整的地方。确认后才会修改路线。');
   else for(const m of chat)bubble(m.role,m.content);
   if(chat.at(-1)?.role==='user')retryButton(chat.at(-1).content);
   try{
    const saved=JSON.parse(sessionStorage.getItem(proposalKey())||'null');
    if(saved&&chat.at(-1)?.role==='assistant'&&saved.reply===chat.at(-1).content&&saved.proposal.base===E.signature(plan)){
     proposalCard(saved.proposal);
    }else forgetProposal();
   }catch{forgetProposal();}
   if(!chat.some(m=>m.role==='user')){
    suggestions(plan.days.some(d=>F.entries(d,plan.settings).length)?
     ['解释一下这'+plan.days.length+'天为什么这样安排','我带父母，想少走路']:['第一次来，推荐哪些景点？','我想轻松一点，怎么安排？']);
   }
   scrollChat();
  }
  chatForm.addEventListener('submit',event=>{event.preventDefault();ask();});
  input.addEventListener('keydown',event=>{
   if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();chatForm.requestSubmit();}
  });
  return {load,check,invalidate};
 };
})(window);
