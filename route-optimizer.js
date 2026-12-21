/* Compare directed roads within each uninterrupted run of flexible attractions. */
(function(root){
  'use strict';
  const F=root.RoamTraffic,J=root.RoamJourneyRouting;
  const current=()=>root.RoamJourneyController.context().plan;
  const key=(a,b)=>JSON.stringify([a.key,b.key]);
  const pairs=list=>list.slice(1).map((b,i)=>[list[i],b]);
  const clone=value=>JSON.parse(JSON.stringify(value));
  function inspect(plan,index,keepEnd=false){
    const d=plan.days[index],s=plan.settings,list=F.entries(d,s),done=d.outing?.completed||[];
    const fixed=list.map((e,i)=>{
      if(i<done.length)return '已完成';
      if(e.type==='personal')return e.role?'住宿':'自选';
      if(d.timings?.[e.key])return '已指定';
      if(s.mustVisit.includes(e.id))return '必去';
      if(!i)return '起点';
      if(keepEnd&&i===list.length-1)return '终点';
      return '';
    });
    pairs(list).forEach(([a,b],i)=>{
      if(s.legModes?.[F.legKey(d,a,b)]){
        fixed[i]||='指定交通';fixed[i+1]||='指定交通';
      }
    });
    const groups=[];
    for(let i=0;i<list.length;){
      if(fixed[i]){i++;continue;}
      const start=i;
      while(i<list.length&&!fixed[i])i++;
      if(i-start>=2)groups.push([start,i]);
    }
    let reason='';
    if(plan.lockedDays?.includes(d.dayNumber))reason='当天已锁定。如需优化，请先在行程卡片上解锁。';
    else if(d.type==='transfer')reason='当天是城际转场日，请单独确认车次和接驳。';
    else if(done.some((k,i)=>list[i]?.key!==k))reason='已完成记录与当前顺序不一致，请先核对途中进度。';
    else if(!groups.length)reason='保留起点和固定安排后，还需要至少两个连续、可调序的景点。';
    return {list,fixed,groups,reason};
  }
  // Approximate separation only ranks trials for the request budget. It is never
  // displayed, used to calculate savings or accepted as a road result.
  function alternatives(list,start,end,pois){
    const items=list.slice(start,end),choices=new Map();
    function add(order){
      if(order.every((e,i)=>e===items[i]))return;
      const route=[list[start-1],...order,...list.slice(end,end+1)];
      const rank=pairs(route).reduce((sum,[a,b])=>{
        const [x,y]=pois.get(a.key).coordinates,[u,v]=pois.get(b.key).coordinates;
        return sum+Math.hypot((x-u)*Math.cos(y*Math.PI/180),y-v);
      },0);
      choices.set(JSON.stringify(order.map(e=>e.key)),{order,route,rank});
    }
    if(items.length<=4){
      function visit(prefix,rest){
        if(!rest.length)add(prefix);
        else rest.forEach(e=>visit([...prefix,e],rest.filter(x=>x!==e)));
      }
      visit([],items);
    }else{
      for(let i=0;i<items.length-1;i++)for(let j=i+1;j<items.length;j++){
        add([...items.slice(0,i),...items.slice(i,j+1).reverse(),...items.slice(j+1)]);
      }
    }
    return [...choices.values()].sort((a,b)=>a.rank-b.rank);
  }
  function reorder(day,order){
    return {...day,stops:order.filter(e=>e.type==='attraction').map(e=>e.id),
      entryOrder:order.filter(e=>!e.role).map(e=>e.key),userEdited:true};
  }
  function measure(day,settings,list,roads){
    const legs=pairs(list).map(([from,to])=>({from,to,result:roads.get(key(from,to))}));
    const traffic=F.evidence(day,settings,legs);
    const verified=F.verifiedLegs({...day,traffic},settings,list);
    if(verified.length!==legs.length||verified.some(l=>l.needsAccess))return null;
    return {list,legs,traffic,seconds:verified.reduce((n,l)=>n+l.durationSeconds,0),
      meters:verified.reduce((n,l)=>n+l.distanceMeters,0)};
  }
  async function compare(plan,index,signal,progress,keepEnd=false){
    const day=plan.days[index],{list,groups,reason}=inspect(plan,index,keepEnd);
    if(reason)return {message:reason};
    progress('正在核对原路线的地点和交通…');
    try{await root.RoamAMap.load();}
    catch{return {message:'高德地图暂时无法连接，已保留原路线。请检查网络或地图配置后重试。'};}
    signal.throwIfAborted();
    const check=await root.RoamTrafficService.checkDay(plan,day,{signal});
    signal.throwIfAborted();
    const settings={...plan.settings,poiBindings:check.bindings};
    const pois=new Map(check.points.map(p=>[p.key,p.poi]));
    const missing=list.filter(e=>!pois.has(e.key));
    if(missing.length)return {missing:missing[0].key,message:'请先在路线地图确认位置：'+missing.map(e=>e.name).join('、')+'。'};
    const roads=new Map(check.legs.map(l=>[key(l.from,l.to),l.result]));
    const before=measure(day,settings,list,roads);
    if(!before){
      const leg=check.legs.find(l=>l.result?.needsAccess||!['ok','same'].includes(l.result?.status));
      return {message:leg?leg.from.name+' → '+leg.to.name+(leg.result?.needsAccess?' 仍需接驳，请先核实实际出入口。':' 未查到完整交通，请检查网络或更换交通方式。'):'原路线的交通数据不完整，请重查交通后再试。'};
    }
    const batches=groups.map(([a,b])=>alternatives(list,a,b,pois));
    const queue=new Map();
    // Round-robin among flexible groups so long days cannot trigger unbounded SDK requests.
    for(let i=0;batches.some(batch=>i<batch.length);i++)for(const batch of batches){
      if(!batch[i])continue;
      const needed=pairs(batch[i].route).filter(([a,b])=>!roads.has(key(a,b)));
      if(new Set([...queue.keys(),...needed.map(pair=>key(...pair))]).size>18)continue;
      for(const pair of needed)queue.set(key(...pair),pair);
    }
    const tasks=Array.from(queue.values());
    let cursor=0,count=0;
    const report=()=>progress('正在比较不同顺序的交通用时 · '+count+' / '+tasks.length+' 段');
    report();
    async function worker(){
      while(cursor<tasks.length){
        signal.throwIfAborted();
        const [a,b]=tasks[cursor++],from=pois.get(a.key),to=pois.get(b.key);
        const mode=settings.legModes?.[F.legKey(day,a,b)];
        const result=await (mode?J.route(from,to,mode):J.recommend(from,to,settings.transport,settings.aiProfile?.mobility==='easy'));
        signal.throwIfAborted();
        roads.set(key(a,b),result);count++;report();
      }
    }
    await Promise.all([worker(),worker()]);
    let best=before,compared=0;
    // Groups are separated by fixed anchors. Improving each group independently
    // prevents a faster final arrival from hiding a slower trip to a booked stop.
    groups.forEach(([a,b],i)=>{
      const base=best.list;
      for(const {order,route} of batches[i]){
        if(!pairs(route).every(pair=>roads.has(key(...pair))))continue;
        const next=[...base.slice(0,a),...order,...base.slice(b)];
        const candidate=measure(reorder(day,next),settings,next,roads);
        if(!candidate)continue;
        compared++;
        if(candidate.seconds<best.seconds||
           (candidate.seconds===best.seconds&&candidate.meters<best.meters))best=candidate;
      }
    });
    if(!compared)return {before,message:'其他顺序缺少完整路段或需要额外接驳，暂时保留原路线。'};
    if(before.seconds-best.seconds<60)return {before,message:'已核验 '+compared+' 种调整，未找到能节省至少 1 分钟的顺序。建议保留原路线。'};
    return {before,after:best,compared,bindings:check.bindings};
  }
  function prepare(latest,index,snapshot,result){
    if(!latest||root.RoamJourneyEdit.signature(latest)!==root.RoamJourneyEdit.signature(snapshot))return null;
    const plan=clone(latest),d=plan.days[index],{after,before,bindings}=result;
    const old=plan.settings.poiBindings||{};
    for(const id of d.stops){
      if((old[id]||snapshot.settings.poiBindings?.[id])&&JSON.stringify(old[id])!==JSON.stringify(bindings[id]))return null;
    }
    plan.settings.poiBindings={...old};
    for(const id of d.stops)plan.settings.poiBindings[id]=bindings[id];
    if(before.traffic.fingerprint!==F.fingerprint(d,plan.settings))return null;
    const next=reorder(d,after.list);next.traffic=after.traffic;
    for(const day of [{...d,traffic:before.traffic},next]){
      if(F.verifiedLegs(day,plan.settings).length!==day.traffic.legs.length)return null;
    }
    plan.days[index]=next;plan.userEdited=true;plan.activeDay=index;
    const checked=root.RoamRules.validatePlan(plan);
    if(!checked||!root.RoamOuting.permits(latest,checked)||checked.validation.violations.some(v=>!latest.validation.violations.includes(v)))return null;
    return checked;
  }

  function el(tag,cls,text){
    const n=document.createElement(tag);n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
  }
  function button(cls,label,fn){
    const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  const rounded=s=>Math.ceil(s/60);
  const minutes=s=>rounded(s)+' 分钟';
  const distance=m=>m>=1000?(m/1000).toFixed(1)+' 公里':Math.round(m)+' 米';
  const mode={walk:'步行',drive:'驾车',public:'公交'};
  function open(index,apply){
    const initial=current();
    if(!initial)return;
    if(inspect(initial,index).reason){
      const available=initial.days.findIndex((_,i)=>!inspect(initial,i).reason);
      if(available>=0)index=available;
    }
    const dialog=el('dialog','ro-dialog'),wrap=el('div','ro-wrap');
    const head=el('header','ro-head'),title=el('h2','','优化路线'),day=el('select','ro-day');
    title.id='ro-title';dialog.setAttribute('aria-labelledby',title.id);
    day.setAttribute('aria-label','选择优化日期');
    initial.days.forEach((d,i)=>day.add(new Option('第 '+(i+1)+' 天 · '+F.entries(d,initial.settings).length+' 站',i)));
    day.value=String(index);day.onchange=()=>{index=Number(day.value);run();};
    const close=button('ro-close','×',()=>dialog.close());
    close.setAttribute('aria-label','关闭路线优化');
    const pin=el('label','ro-lock'),end=el('input','');
    end.type='checkbox';end.onchange=run;
    pin.append(end,'固定终点');
    head.append(title,day,pin,close);
    const summary=el('div','ro-summary'),body=el('div','ro-body'),foot=el('footer','ro-foot');
    summary.setAttribute('role','status');
    const hint=el('span','','只调整当天顺序，保留起点与固定安排。');
    const back=button('ro-back','保留原路线',()=>dialog.close());
    const accept=button('ro-apply','应用新顺序',confirm);
    const retry=button('ro-again','重新比较',run);
    const locate=button('ro-locate','去确认位置',()=>{
      dialog.close();root.RoamWorkbench.selectStop(index,result.missing);
    });
    foot.append(hint,back,retry,locate,accept);
    wrap.append(head,summary,body,foot);dialog.append(wrap);
    document.body.append(dialog);
    let job,map,snapshot,result,info,frame=0;
    function clear(){
      frame++;job?.abort();job=null;
      if(map){map.destroy();map=null;}
    }
    dialog.onclose=()=>{clear();dialog.remove();};
    dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
    function itinerary(route,other){
      const list=el('ol','ro-list');
      route.list.forEach((entry,i)=>{
        const move=other?.list.findIndex(e=>e.key===entry.key);
        const item=el('li',''),line=el('div','ro-line');
        line.append(el('b','ro-number',i+1),el('span','',entry.name));
        if(info.fixed[i])line.append(el('small','',info.fixed[i]));
        else if(move>=0&&move!==i)line.append(el('small','ro-move','原第 '+(move+1)+' 站'));
        item.append(line);
        const r=route.legs?.[i]?.result;
        if(r)item.append(el('div','ro-leg',r.status==='same'?'同一地点':
          mode[r.mode]+' · '+J.duration(r.durationSeconds)+' · '+distance(r.distanceMeters)));
        list.append(item);
      });
      return list;
    }
    async function draw(panel,route,original){
      const token=++frame;
      let container=panel.querySelector('.ro-map');
      if(!container){container=el('div','ro-map');panel.replaceChildren(container);}
      panel.querySelector('.ro-caption')?.remove();
      try{
        const AMap=await root.RoamAMap.load();
        if(token!==frame||!dialog.open)return;
        if(map)map.clearMap();
        const color=original?'#a66b34':'#21694d';
        map??=new AMap.Map(container,{zoom:10,viewMode:'2D',mapStyle:'amap://styles/whitesmoke',resizeEnable:true,animateEnable:false});
        const markers=new Map(),overlays=[];
        route.list.forEach((entry,i)=>{
          const poi=entry.type==='personal'?entry.place:result.bindings[entry.id];
          const id=poi.coordinates.join(',');
          if(!markers.has(id))markers.set(id,{position:poi.coordinates,nums:[]});
          markers.get(id).nums.push(i+1);
        });
        for(const {position,nums} of markers.values()){
          const content=el('span','ro-pin',nums.join(' / '));content.style.background=color;
          overlays.push(new AMap.Marker({position,content,anchor:'center'}));
        }
        for(const {result:r} of route.legs)for(const path of r.paths||[]){
          overlays.push(new AMap.Polyline({path,strokeColor:color,strokeWeight:5,strokeOpacity:.88,showDir:true}));
        }
        map.add(overlays);map.setFitView(overlays,true,[44,40,44,40],15);
        const partial=route.legs.some(l=>l.result.status==='ok'&&!l.result.paths?.length);
        panel.append(el('span','ro-caption',(original?'原路线':'建议路线')+(partial?' · 仅显示已返回的轨迹':' · 点位按到访顺序编号')));
      }catch{
        if(token===frame){
          if(map){map.destroy();map=null;}
          panel.replaceChildren(el('p','ro-message','地图预览暂不可用，可在左侧查看分段交通。'));
        }
      }
    }
    function display(){
      const {before,after,compared,message}=result;
      summary.classList.remove('ro-busy');
      if(!after){
        summary.textContent=message;
        retry.hidden=!!info.reason;
        locate.hidden=!result.missing;
        body.replaceChildren(itinerary(before||info),el('p','ro-message',before?
          '原路线 · '+minutes(before.seconds)+' / '+distance(before.meters):
          '仅调整连续的可移动景点。酒店、自选地点、必去点、已指定时间或备注的地点、已完成的站点和指定交通路段均保留原位。'));
        return;
      }
      body.classList.remove('ro-compact');
      const diff=before.meters-after.meters;
      summary.replaceChildren(el('strong','','预计节省 '+(rounded(before.seconds)-rounded(after.seconds))+' 分钟'),
        el('span','',(!diff?'里程相同':(diff>0?'少走 ':'多走 ')+distance(Math.abs(diff)))+' · 已核验 '+compared+' 种调整'));
      if(before.list.at(-1).key!==after.list.at(-1).key)
        summary.append(el('span','ro-end','建议终点 · '+after.list.at(-1).name));
      const left=el('section','ro-left'),tabs=el('div','ro-tabs'),panel=el('div','ro-panel');
      function toggle(original){
        const route=original?before:after;
        tabs.children[0].setAttribute('aria-pressed',String(original));
        tabs.children[1].setAttribute('aria-pressed',String(!original));
        left.replaceChildren(tabs,itinerary(route,original?null:before));draw(panel,route,original);
      }
      for(const route of [before,after]){
        const original=route===before;
        const tab=button('ro-tab',original?'原路线':'建议路线',()=>toggle(original));
        tab.append(el('strong','',minutes(route.seconds)),el('span','',distance(route.meters)));tabs.append(tab);
      }
      body.replaceChildren(left,panel);toggle(false);
      hint.textContent='高德估算，仅含站间交通。点击两条路线可切换地图，应用后可撤销。';
      accept.hidden=false;
    }
    async function run(){
      clear();result=null;accept.hidden=true;retry.hidden=true;locate.hidden=true;
      snapshot=clone(current());info=inspect(snapshot,index,end.checked);
      pin.hidden=info.list.length<3||!!inspect(snapshot,index).fixed.at(-1);
      body.classList.add('ro-compact');
      hint.textContent='只调整当天顺序，保留起点与固定安排。';
      summary.classList.add('ro-busy');
      body.replaceChildren(itinerary(info),el('p','ro-message','正在核验实际道路用时。关闭窗口可停止比较，行程会保持原样。'));
      const request=job=new AbortController();
      const timer=setTimeout(()=>request.abort('timeout'),45000);
      try{
        const data=await compare(snapshot,index,request.signal,msg=>{if(job===request)summary.textContent=msg;},end.checked);
        if(job!==request||!dialog.open)return;
        result=data;display();
      }catch{
        if(job!==request||!dialog.open)return;
        result={message:'交通查询未完成，已保留原路线。请检查地图服务后重试。'};display();
      }finally{clearTimeout(timer);}
    }
    function confirm(){
      if(!result?.after||accept.hidden)return;
      const next=prepare(current(),index,snapshot,result);
      if(next&&apply(next,index+1)){dialog.close();return;}
      summary.textContent='行程或交通数据已变化，请重新比较。';
      accept.hidden=true;retry.hidden=false;
    }
    dialog.showModal();run();
  }
  root.RoamRouteOptimizer=Object.freeze({open,inspect,compare});
})(window);
