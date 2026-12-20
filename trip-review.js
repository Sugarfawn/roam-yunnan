/* Compare candidate edits on copies. Never apply model text or use unknown travel as a saving. */
(function(root){
  'use strict';
  const F=root.RoamTraffic,E=root.RoamJourneyEdit,A=root.RoamAttractions;
  const current=()=>root.RoamJourneyController.context().plan;
  const copy=x=>JSON.parse(JSON.stringify(x));
  const assess=(p,n)=>F.assess(p,p.days[n-1]);
  const path=(p,n)=>F.entries(p.days[n-1],p.settings).map(s=>s.name).join(' → ')||'留白休息';
  const risk=a=>['over','tight'].includes(a.status);
  const priority={over:5,tight:4,pending:3,partial:2,transfer:1,empty:0,within:0};
  const time=n=>!Number.isFinite(n)?'待核实':n<60?n+' 分钟':Math.floor(n/60)+' 小时'+(n%60?' '+n%60+' 分':'');
  function range(a){
    if(a.status==='empty'||a.status==='transfer')return a.label;
    const interval=a.minimumMinutes===a.maximumMinutes?'':' – '+time(a.maximumMinutes);
    return (a.complete?'预计 ':'已知 ')+time(a.minimumMinutes)+interval;
  }
  function road(a){
    if(!a.totalLegs)return '无相邻路段';
    if(!a.knownLegs)return a.totalLegs+' 段待核实';
    return time(a.roadMinutes)+(a.missingLegs?'，另有 '+a.missingLegs+' 段待核实':'');
  }
  function reason(a){
    if(a.status==='over')return '已知安排至少超出 '+time(a.minimumMinutes-a.usableMinutes)+'。';
    if(a.status==='tight')return '按较长游览时间估算，可能超出 '+time(a.maximumMinutes-a.usableMinutes)+'。';
    if(a.status==='empty')return '当天还没有地点，可以在景点库中选择。';
    if(a.status==='within')return '按目前估算可安排，出发前仍需核对实际交通。';
    return a.notes.slice(0,2).join('');
  }
  function build(plan,from,ids,to){
    const source=plan.days[from-1],target=to?plan.days[to-1]:null;
    if(!source||source.type==='transfer'||!ids.length)return;
    if((plan.lockedDays||[]).some(n=>n===from||n===to))return;
    const spots=ids.map(id=>A.get(id));
    for(const spot of spots){
      if(!spot||!source.stops.includes(spot.id)||plan.settings.mustVisit.includes(spot.id))return;
      if(source.timings?.[spot.id]||target?.timings?.[spot.id]||source.outing?.completed?.includes(spot.id)||target?.outing)return;
      if(to&&(!target||to===from||target.type==='transfer'||target.area!==spot.area||
        spots[0].cluster!==spot.cluster||target.stops.some(k=>A.get(k)?.cluster!==spot.cluster)))return;
    }
    const actions=ids.map(stopId=>to?{type:'move_stop',stopId,toDay:to}:{type:'defer_stop',stopId});
    let next;
    try{next=E.apply(plan,actions,{assistant:true});}catch{return;}
    const changed=to?[from,to]:[from];
    for(const n of changed){
      const d=next.days[n-1];
      d.timings=copy(plan.days[n-1].timings||{});
      if(next.planningMode==='ai'){
        d.theme=d.stops.map(k=>A.get(k).name).slice(0,2).join(' · ')||'自由安排';
        d.why='已按体检建议调整，请复核当天交通与停留。';
        if(next.ai?.dayNotes)next.ai.dayNotes=next.ai.dayNotes.filter(x=>x.dayNumber!==n);
      }
    }
    if(!root.RoamRules.recheck(next).valid||to&&risk(assess(next,to)))return;
    const names=spots.map(s=>s.name).join('、');
    return {from,ids,to,next,changed,title:to?'将'+names+'改到第 '+to+' 天':'将'+names+'移回待安排'};
  }
  function options(plan,n){
    const source=plan.days[n-1];
    if(!risk(assess(plan,n)))return [];
    const choices=[];
    function collect(ids){
      for(const to of [...plan.days.map(d=>d.dayNumber),0]){
        const candidate=build(plan,n,ids,to);
        if(!candidate)continue;
        const {next}=candidate;
        const after=assess(next,n);
        candidate.score=(risk(after)?10000:0)+(to?0:3000)+(after.status==='empty'?1500:0)
          +Math.abs((after.maximumMinutes||0)-(after.usableMinutes||0))+(to?Math.abs(n-to):0);
        choices.push(candidate);
      }
    }
    const movable=source.stops.filter(id=>!source.timings?.[id]&&!plan.settings.mustVisit.includes(id));
    for(const id of movable)collect([id]);
    // If one change cannot resolve an overload, try a bounded set of pairs.
    if(!choices.length&&movable.length<=8){
      for(let i=0;i<movable.length;i++)for(const other of movable.slice(i+1))collect([movable[i],other]);
    }
    choices.sort((a,b)=>a.score-b.score);
    const moves=choices.filter(c=>c.to).slice(0,2);
    return moves.concat(choices.filter(c=>!c.to).slice(0,3-moves.length));
  }
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag);if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;return node;
  };
  const button=(text,cls,fn)=>{
    const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
  };
  const dialog=el('dialog','review-dialog');
  dialog.setAttribute('aria-labelledby','review-title');
  document.body.append(dialog);
  let pending,aiJob,session,dayNumber,selected,applyEdit;
  function cancel(){
    pending?.abort();aiJob?.abort();pending=aiJob=null;
  }
  dialog.addEventListener('close',cancel);
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  const fresh=()=>dialog.open&&current()&&E.signature(current())===session;
  function compareCard(p,n,label){
    const a=assess(p,n),card=el('article','review-card');
    card.append(el('small','',label),el('p','review-path',path(p,n)),el('strong','',range(a)));
    if(a.status==='empty')card.querySelector('.review-path').textContent='当天没有安排地点';
    if(a.status!=='empty')card.append(el('p','review-road','交通 · '+road(a)));
    if(risk(a))card.append(el('p','review-danger',reason(a)));
    return card;
  }
  function render(number){
    cancel();selected=null;dayNumber=number;
    const p=current(),a=assess(p,number),d=p.days[number-1];
    const box=el('div','review-body'),head=el('header','review-head');
    const title=el('h2','','行程体检');title.id='review-title';
    const close=button('×','review-close',()=>dialog.close());close.setAttribute('aria-label','关闭行程体检');
    head.append(title,el('span','','共 '+p.days.length+' 天'),close);
    const tabs=el('nav','review-tabs');
    for(const day of p.days){
      const n=day.dayNumber,state=assess(p,n);
      const b=button('第 '+n+' 天','',()=>render(n));
      b.dataset.day=n;b.setAttribute('aria-pressed',String(number===n));
      b.append(el('span',risk(state)?'review-danger':'',state.label));tabs.append(b);
    }
    const lead=el('section','review-lead');
    lead.append(el('h3','',path(p,number)),el('p','',reason(a)));
    if(a.usableMinutes)lead.append(el('p','','可用 '+time(a.usableMinutes)+'　·　'+range(a)));
    const actions=el('div','review-choices'),panel=el('div','review-preview');
    panel.setAttribute('aria-live','polite');
    const ai=el('div','review-ai'),footer=el('footer','review-footer');
    const ask=button('请 AI 分析','review-ask',()=>explain(ask,ai));
    const apply=button('确认应用调整','review-apply',()=>accept(panel));apply.disabled=true;
    footer.append(ask,button('保持原行程','review-keep',()=>dialog.close()),apply);
    const candidates=options(p,number);
    if(candidates.length){
      actions.append(el('h3','','选择方案，预览影响'));
      for(const c of candidates){
        const pick=button(c.title,'review-option',()=>{
          for(const b of actions.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===pick));
          ai.replaceChildren();ask.disabled=false;ask.textContent='请 AI 比较';
          preview(c,panel,apply,ask);
        });
        actions.append(pick);
      }
    }else{
      apply.hidden=true;
      const locked=p.lockedDays?.includes(number);
      if(locked||risk(a))actions.append(el('p','review-note',locked?'当天已锁定，未提出改动。':'暂时没有能通过检查的调整。已避开必去景点、锁定日期和手填时段，可以先手动调整游览时间。'));
      if(!F.entries(d,p.settings).length)ask.hidden=true;
    }
    box.append(head,tabs,lead,actions,panel,ai,footer);dialog.replaceChildren(box);dialog.scrollTop=0;
  }
  async function preview(c,panel,apply,ask){
    cancel();apply.disabled=true;ask.disabled=true;selected=null;
    const job=pending=new AbortController();
    let before=copy(current());
    const option=build(before,c.from,c.ids,c.to);
    if(!option||!fresh()){pending=null;panel.textContent='行程已变化，请重新打开体检。';return;}
    const {next,changed}=option;
    panel.textContent='正在查询调整后的道路，原行程保持不变…';
    const timer=setTimeout(()=>job.abort(),18000);
    try{
      await Promise.allSettled(changed.map(async n=>{
        const day=next.days[n-1];
        if(!F.entries(day,next.settings).length)return;
        const result=await root.RoamTrafficService.checkDay(next,day,{signal:job.signal});
        if(job.signal.aborted)return;
        next.settings.poiBindings={...next.settings.poiBindings,...result.bindings};
        day.traffic=result.traffic;
      }));
    }finally{clearTimeout(timer);}
    if(job!==pending||!fresh())return;
    pending=null;ask.disabled=false;
    before=copy(current());
    selected={...option,before};
    showCompare(panel,apply);
  }
  function showCompare(panel,apply){
    const {before,next,changed}=selected,option=selected;
    const blocked=option.to&&risk(assess(next,option.to));
    panel.replaceChildren();
    for(const n of changed){
      const row=el('div','review-pair');
      row.append(compareCard(before,n,'第 '+n+' 天 · 当前'),compareCard(next,n,'调整后'));
      panel.append(row);
    }
    const incomplete=changed.some(n=>[before,next].some(p=>{
      const a=assess(p,n);return a.status!=='empty'&&!a.complete;
    }));
    const notices=[];
    if(incomplete)notices.push('仅合计已知时间，缺失的路段、住宿接驳或停留时间未计入。');
    if(!option.to)notices.push('景点仍保留在待安排清单。');
    if(risk(assess(next,option.from)))notices.push('调整后当天仍有超时风险。');
    if(blocked)notices.push('改期会让另一天时间偏紧，请换个方案。');
    const note=el('p','review-note',notices.join('')||'以上为游览与道路估算，出发前请复核。');
    panel.append(note);
    const needed=risk(assess(before,option.from));
    if(!needed)note.textContent='最新核验已解除当天的超时风险，无需应用。';
    if(needed&&!blocked&&root.RoamRules.recheck(next).valid){
      apply.disabled=false;
    }else{
      apply.disabled=true;
      if(needed&&!blocked)note.textContent+=' 仍有行程冲突，不能直接应用。';
    }
  }
  function accept(panel){
    if(!fresh()||!selected){panel.textContent='行程已变化，请重新体检。';return;}
    const {from,ids,to}=selected;
    const latest=build(current(),from,ids,to);
    if(!latest||!risk(assess(current(),from))||(to&&risk(assess(selected.next,to)))||
        !root.RoamRules.recheck(selected.next).valid){panel.textContent='当前行程无法应用该调整，请重新体检。';return;}
    for(const n of latest.changed){
      const prev=selected.next.days[n-1],day=latest.next.days[n-1];
      for(const id of day.stops){
        const binding=selected.next.settings.poiBindings?.[id];
        if(binding&&!latest.next.settings.poiBindings?.[id]){
          latest.next.settings.poiBindings={...latest.next.settings.poiBindings,[id]:binding};
        }
      }
      if(F.fresh(prev,selected.next.settings)){
        if(F.fingerprint(day,latest.next.settings)!==prev.traffic.fingerprint){
          panel.textContent='地点位置已变化，请重新预览。';return;
        }
        day.traffic=prev.traffic;
      }
    }
    if(!root.RoamRules.recheck(latest.next).valid){
      panel.textContent='交通核验发现冲突，请换一个方案。';return;
    }
    if(applyEdit(latest.next))dialog.close();
  }
  async function explain(b,area){
    if(!fresh())return;
    const job=aiJob=new AbortController(),p=current(),n=dayNumber;
    const timer=setTimeout(()=>job.abort(),45000);
    b.disabled=true;area.textContent='DeepSeek 正在分析，原行程不会改变…';
    const compare=selected?selected.changed.map(i=>({
      day:i,after:path(selected.next,i),estimate:range(assess(selected.next,i)),traffic:road(assess(selected.next,i))
    })):null;
    const message='请用不超过140字解释第'+n+'天是否安排得下，并给一条实际建议。只解释，不要执行或提出其他操作，不编造时间。当前：'+range(assess(p,n))+'，'+reason(assess(p,n))+
      (compare?'。比较以下备选方案的利弊，注意未核实时间不能当作节省：'+selected.title+JSON.stringify(compare):'');
    try{
      const response=await fetch('/api/ai/chat',{method:'POST',headers:{'Content-Type':'application/json'},signal:job.signal,body:JSON.stringify({plan:p,message,history:[]})});
      const data=await response.json();
      if(!response.ok||!data.reply)throw Error();
      if(job===aiJob&&fresh()){
        area.textContent='DeepSeek · '+data.reply;
        area.scrollIntoView({block:'nearest'});
      }
    }catch{if(job===aiJob)area.textContent='AI 分析暂时不可用。仍可查看时间明细和本地方案。';}
    finally{clearTimeout(timer);if(aiJob===job){aiJob=null;b.disabled=false;}}
  }
  function open(number,apply){
    const p=current();applyEdit=apply;session=E.signature(p);
    const ranked=p.days.map(d=>d.dayNumber).sort((i,j)=>priority[assess(p,j).status]-priority[assess(p,i).status]);
    render(number||ranked[0]);dialog.showModal();
  }
  function refresh(n){
    if(!fresh())return;
    const a=assess(current(),n);
    const tab=dialog.querySelector('[data-day="'+n+'"] span');
    if(tab){tab.textContent=a.label;tab.classList.toggle('review-danger',risk(a));}
    if(n===dayNumber){
      if(!selected&&!pending&&!aiJob){render(n);return;}
      const lines=dialog.querySelectorAll('.review-lead p');
      if(lines[0])lines[0].textContent=reason(a);
      if(lines[1])lines[1].textContent='可用 '+time(a.usableMinutes)+'　·　'+range(a);
    }
    if(selected&&selected.changed.includes(n)){
      selected.before=copy(current());
      const panel=dialog.querySelector('.review-preview'),apply=dialog.querySelector('.review-apply');
      showCompare(panel,apply);

    }
  }
  root.RoamTripReview={open,refresh};
})(window);
