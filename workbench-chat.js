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
  const hint=node('span','wb2-compose-hint','Shift + Enter 换行');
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
   const {wrap}=pending;pending=null;clearMarks();forgetProposal();
   wrap.classList.add('inactive');
   wrap.querySelector('.wb2-proposal-status').textContent=reason;
   wrap.querySelector('.wb2-diff').hidden=true;
   wrap.querySelectorAll('button').forEach(el=>el.disabled=true);
  }
  function check(){
   if(pending&&E.signature(context().plan)!==pending.base)invalidate('行程已变化，请根据最新安排重新讨论。');
  }
  function actionLabel(a){
   const name=A.get(a.stopId)?.name||'景点';
   switch(a.type){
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
  function describeDay(plan,index){
   const day=plan.days[index];
   const route=F.entries(day,plan.settings).map(e=>{
    const time=day.timings?.[e.key]?.start;
    const role=e.role==='start'?'（出发）':e.role==='end'?'（返回）':'';
    return (time?time+' ':'')+e.name+role;
   }).join(' → ');
   return [day.startTime&&day.startTime+' 出发',route||'暂无站点',day.note,plan.lockedDays?.includes(index+1)&&'已锁定'].filter(Boolean).join('\n');
  }
  function preview(diff,plan,next){
   diff.replaceChildren();
   function change(title,before,after){
    if(before===after)return;
    const section=node('section');
    section.append(node('strong','',title));
    for(const [label,value] of [['当前',before],['建议',after]]){
     const row=node('p');row.append(node('span','',label),node('span','',value||'未设置'));section.append(row);
    }
    diff.append(section);
   }
   plan.days.forEach((day,i)=>change('第 '+day.dayNumber+' 天',describeDay(plan,i),describeDay(next,i)));
   const names=ids=>(ids||[]).map(key=>A.get(key)?.name).filter(Boolean).join('、')||'无';
   change('待安排',names(plan.unassigned),names(next.unassigned));
   change('必去地点',names(plan.settings.mustVisit),names(next.settings.mustVisit));
   for(const [key,label] of Object.entries(profileLabels))change(label,plan.profile?.[key],next.profile?.[key]);
   if(!diff.childElementCount)diff.append(node('p','','这份建议与当前安排相同。'));
  }
  function proposalCard(proposal){
   const plan=context().plan;
   if(!Array.isArray(proposal.actions)||!proposal.actions.length)return;
   if(proposal.base!==E.signature(plan)){
    message('assistant','行程已变化，这份建议已失效。请根据最新安排重新讨论。');return;
   }
   const wrap=node('section','wb2-proposal'),diff=node('aside','wb2-diff');
   const status=node('small','wb2-proposal-status','待确认 · 尚未修改行程');
   status.setAttribute('role','status');
   const list=node('ul');
   for(const action of proposal.actions)list.append(node('li','',actionLabel(action)));
   diff.hidden=true;
   const toggle=button('预览变化',()=>{
    check();if(pending?.wrap!==wrap)return;
    if(diff.hidden){
     try{
      const current=context().plan;
      preview(diff,current,E.apply(current,proposal.actions,{assistant:true}));
     }catch(err){invalidate(err.message);return;}
     for(const a of proposal.actions)if(a.stopId)world.querySelector('[data-key="'+CSS.escape(a.stopId)+'"]')?.classList.add('proposal-mark');
    }else clearMarks();
    diff.hidden=!diff.hidden;
    toggle.textContent=diff.hidden?'预览变化':'收起对比';
    toggle.setAttribute('aria-expanded',String(!diff.hidden));
    scrollChat(diff.hidden?wrap:diff);
   });
   toggle.setAttribute('aria-expanded','false');
   const apply=button('应用修改',()=>{
    check();if(pending?.wrap!==wrap)return;
    try{
     const next=E.apply(context().plan,proposal.actions,{assistant:true});
     if(!controller().update(next,'AI：'+proposal.summary)){
      status.textContent='未应用，请检查已完成的站点和日期。';return;
     }
     pending=null;clearMarks();forgetProposal();wrap.remove();
     message('assistant','已应用“'+proposal.summary+'”，可从“撤销”或“历史”恢复。');scrollChat();
    }catch(err){invalidate(err.message);}
   },'primary');
   const actions=node('div','wb2-proposal-actions');
   actions.append(toggle,apply,button('继续讨论',()=>{invalidate('已撤下，行程未改变。');input.focus();}));
   wrap.append(status,node('strong','',proposal.summary),list,diff,actions);
   pending={wrap,base:proposal.base};chatList.append(wrap);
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
   saveDraft();cancel();clearMarks();pending=null;id=tripId;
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
