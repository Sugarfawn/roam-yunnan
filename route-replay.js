/* Desktop route preview. Keep playback state, map overlays and requests out of the saved trip. */
(function(root){
  'use strict';
  const F=root.RoamTraffic,J=root.RoamJourneyRouting,M=root.RoamTripModel;
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag);node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  };
  function button(cls,label,fn){
    const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  function stay(day,e){
    const t=day.timings?.[e.key],estimate=e.spot?.estimate;
    if(t?.start||t?.end)return '计划时间 · '+[t.start,t.end].filter(Boolean).join(' – ');
    if(e.role)return e.role==='start'?'从住宿出发':'返回住宿';
    if(estimate)return '游览参考 · '+estimate.min+'–'+estimate.max+' 分钟';
    return '停留时间待定';
  }
  const modes={walk:'步行',drive:'驾车',public:'公交'};
  function transport(record){
    if(!record)return '交通待核验';
    if(record.status==='same')return '同一地点';
    return modes[record.mode]+' · '+J.distance(record.distanceMeters)+' · '+J.duration(record.durationSeconds)+(record.needsAccess?' · 接驳待查':'');
  }
  // Each edge belongs to one returned path. Never interpolate between disjoint
  // provider segments, across an unverified connection or between days.
  function measure(paths){
    const edges=[];
    let length=0;
    for(const path of paths){
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i];
        const dx=(b[0]-a[0])*Math.cos((a[1]+b[1])*Math.PI/360),dy=b[1]-a[1];
        const size=Math.hypot(dx,dy);
        if(!size)continue;
        edges.push({a,b,start:length,size});length+=size;
      }
    }
    if(!edges.length)return null;
    return fraction=>{
      const at=length*Math.min(1,Math.max(0,fraction));
      let lo=0,hi=edges.length-1;
      while(lo<hi){
        const mid=(lo+hi+1)>>1;
        if(edges[mid].start<=at)lo=mid;else hi=mid-1;
      }
      const {a,b,start,size}=edges[lo],t=(at-start)/size;
      return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    };
  }
  function routeData(day,settings,list,check){
    const s=check?.bindings?{...settings,poiBindings:check.bindings}:settings;
    const verified=F.verifiedLegs(check?.traffic?{...day,traffic:check.traffic}:day,s,list);
    const points=list.map(e=>{
      const poi=check?.points?.find(p=>p.key===e.key)?.poi||(e.type==='personal'?e.place:s.poiBindings?.[e.id]);
      return poi?.coordinates;
    });
    const legs=list.slice(1).map((to,i)=>{
      const from=list[i];
      const record=verified.find(l=>l.fromKey===from.key&&l.toKey===to.key);
      const r=check?.legs?.find(l=>l.from.key===from.key&&l.to.key===to.key)?.result;
      const matching=record&&r?.status==='ok'&&record.mode===r.mode&&record.queriedAt===r.queriedAt&&
        record.source===r.source&&record.distanceMeters===r.distanceMeters&&record.durationSeconds===r.durationSeconds;
      const paths=matching?(r.paths||[]).filter(path=>Array.isArray(path)&&path.length>1&&
        path.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(Number.isFinite))):[];
      return {record,paths,position:measure(paths)};
    });
    return {points,legs};
  }
  let opened=null;
  function open(plan,cache,startDay=1){
    if(opened?.open)return;
    const days=plan.days.map(day=>({day,list:F.entries(day,plan.settings)}));
    const steps=days.flatMap(({list},d)=>list.map((entry,i)=>({d,i,entry})));
    if(!steps.length){
      root.RoamJourneyController.notify('先在行程中添加一个地点，即可预演路线。');return;
    }
    const signal=new AbortController(),reduced=root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const modal=opened=el('dialog','rp-dialog'),wrap=el('div','rp-wrap');
    const header=el('header','rp-header'),title=el('h2','','路线预演'),trip=el('span','rp-title',plan.title||'云南漫游');
    title.id='rp-heading';modal.setAttribute('aria-labelledby',title.id);
    const tabs=el('nav','rp-days'),close=button('rp-close','×',()=>modal.close());
    close.setAttribute('aria-label','关闭路线预演');tabs.setAttribute('aria-label','选择预演日期');
    header.append(title,trip,tabs,close);
    const body=el('div','rp-body'),stage=el('section','rp-stage'),host=el('div','rp-map');
    const fallback=el('div','rp-fallback'),caption=el('div','rp-caption');
    const switchView=button('rp-switch','查看时间轴',()=>{
      if(mapState==='ready'){
        preferList=!preferList;
        fallback.hidden=!preferList;
        if(preferList)orderList();
        phase='';paint();
      }else if(active().status!=='loading'){
        mapState='loading';
        prepare(currentDay);orderList();
        phase='';paint();
      }
    });
    stage.setAttribute('aria-label','当日路线');stage.append(host,fallback,caption,switchView);
    const card=el('article','rp-card'),photo=el('div','rp-photo'),details=el('div','rp-details'),travel=el('div','rp-travel');
    card.append(photo,details,travel);body.append(stage,card);
    const strip=el('nav','rp-strip'),controls=el('footer','rp-controls');
    strip.setAttribute('aria-label','选择预演站点');
    const prev=button('rp-prev','上一站',()=>jump(at-1));
    const play=button('rp-play','播放',toggle);
    const next=button('rp-next','下一站',()=>jump(at+1));
    const progress=el('input','rp-progress'),counter=el('span','rp-counter');
    progress.type='range';progress.min=0;progress.max=steps.length*1000;progress.value=0;progress.setAttribute('aria-label','全程预演进度');
    const speed=el('select','rp-speed');speed.setAttribute('aria-label','预演速度');
    for(const v of [0.5,1,1.5,2,3])speed.add(new Option(v+'×',v));speed.value='1';
    controls.append(prev,play,next,progress,counter,speed);
    wrap.append(header,body,strip,controls);modal.append(wrap);document.body.append(modal);
    let at=0,currentDay=-1,ratio=0,playing=false,ended=false,frame=0,last=0;
    let preferList=false,shownList=null;
    let map=null,sdk=null,lines=[],pins=[],cursor=null,phase='',mapState='loading';
    const alive=()=>modal.open&&!signal.signal.aborted;
    const step=()=>steps[at],active=()=>days[step().d];
    const currentLeg=()=>active().data?.legs[step().i];
    const stayShare=()=>currentLeg()?0.54:1;
    const duration=()=>currentLeg()?8200:4200;
    const date=d=>M.dayDate(plan.settings.startDate,d);
    const group=d=>'第 '+(d+1)+' 天';
    const dateText=d=>date(d)?date(d).slice(5).replace('-','/'):'';
    days.forEach(({list,day},d)=>{
      const first=steps.findIndex(s=>s.d===d);
      const tab=button('rp-day',group(d),()=>jump(first));
      tab.disabled=!list.length;
      tab.title=[dateText(d),day.type==='transfer'?'城际转场':list.length?list.length+' 站':'暂无地点'].filter(Boolean).join(' · ');
      tabs.append(tab);
    });
    const chips=steps.map(({entry,d,i},j)=>{
      const b=button('rp-stop','',()=>jump(j));
      if(i===0)b.append(el('small','',group(d)));
      b.append(el('b','',i+1),el('span','',entry.name));
      b.title=group(d)+' · '+entry.name;strip.append(b);return b;
    });
    function renderCard(){
      const {entry:e,d,i}=step(),{day,list}=active();
      const data=e.type==='attraction'?root.RoamAttractionPhotos?.[e.id]:null;
      const type=e.role?'住宿':({restaurant:'餐饮',other:'自选地点'})[e.place?.kind]||'景点';
      function placeholder(){
        photo.replaceChildren(el('strong','',type),el('span','',e.place?.address||e.spot?.zone||'暂无实景图片'));
      }
      if(data){
        const img=el('img','');img.alt=data.subject||e.name;img.decoding='async';
        img.onerror=()=>{if(photo.contains(img))placeholder();};img.src='/'+data.src;
        const source=el('a','rp-credit',data.author+' · '+data.license);
        source.href=data.source||data.record;source.target='_blank';source.rel='noopener noreferrer';
        photo.replaceChildren(img,source);
      }else placeholder();
      const meta=[group(d),dateText(d),(i+1)+' / '+list.length+' 站'].filter(Boolean).join('　');
      const desc=day.timings?.[e.key]?.note||e.spot?.intro||e.place?.address||'已确认的自选地点';
      details.replaceChildren(el('div','rp-meta',meta),el('h3','',e.name),el('strong','rp-stay',stay(day,e)),el('p','',desc));
      const ideas=root.RoamExperiences?.forSpot(plan.settings,e.id)||[];
      if(ideas.length)details.lastChild.before(el('p','lx-replay','云南体验 · '+ideas.map(t=>t.title).join('、')));
      details.scrollTop=0;
      chips.forEach((chip,j)=>chip.setAttribute('aria-current',String(j===at)));
      tabs.childNodes.forEach((tab,j)=>tab.setAttribute('aria-pressed',String(j===d)));
      chips[at].scrollIntoView({block:'nearest',inline:'nearest'});
      prev.disabled=at===0;next.disabled=at===steps.length-1;
      counter.textContent=(at+1)+' / '+steps.length+' 站';
    }
    function orderList(){
      const item=active(),{day,list,data}=item,d=step().d;
      // Keep focused buttons and the scroll position stable during playback.
      if(shownList!==item){
        shownList=item;
        const info=el('div','rp-order');
        const heading=el('h3','',[group(d),dateText(d),'共 '+list.length+' 站'].filter(Boolean).join(' · '));
        info.append(heading);
        const first=at-step().i;
        list.forEach((entry,i)=>{
          const row=button('rp-row','',()=>{
            if(item.status==='loading')preferList=true;
            jump(first+i);
          });
          const label=el('span','rp-label',entry.name);
          label.title=entry.name;
          row.append(el('b','',i+1),label,el('small','',stay(day,entry)));
          info.append(row);
          if(i<list.length-1)info.append(el('div','rp-link'));
        });
        fallback.replaceChildren(info);
      }
      const rows=fallback.querySelectorAll('.rp-row');
      rows.forEach((row,i)=>row.setAttribute('aria-current',String(i===step().i)));
      fallback.querySelectorAll('.rp-link').forEach((line,i)=>{
        const record=data?.legs[i]?.record;
        line.textContent=record?transport(record):item.status==='loading'?'正在核验交通…':'交通待核验';
      });
      rows[step().i]?.scrollIntoView({block:'nearest'});
    }
    function destroyMap(){
      if(map){try{map.destroy();}catch{}map=null;}
      lines=[];pins=[];cursor=null;host.replaceChildren();
    }
    function unavailable(){
      destroyMap();mapState='offline';fallback.hidden=false;orderList();
    }
    function draw(){
      if(!alive())return;
      const {data,list}=active(),d=step().d;
      phase='';
      if(active().status==='failed'||!sdk||!data.points.some(Boolean)){
        mapState=!sdk||active().status==='failed'?'offline':'empty';fallback.hidden=false;orderList();paint();return;
      }
      try{
        if(!map)map=new sdk.Map(host,{viewMode:'2D',mapStyle:'amap://styles/whitesmoke',resizeEnable:true,animateEnable:false});
        else map.clearMap();
        const groups=new Map();
        data.points.forEach((pos,i)=>{
          if(!pos)return;
          const id=pos.join(',');
          if(!groups.has(id))groups.set(id,{pos,indices:[]});
          groups.get(id).indices.push(i);
        });
        pins=[...groups.values()].map(({pos,indices})=>{
          const b=button('rp-pin',indices.map(i=>i+1).join(' / '),e=>{
            e.stopPropagation();
            const i=indices.find(n=>n>step().i)??indices[0];
            jump(steps.findIndex(s=>s.d===d&&s.i===i));
          });
          b.title=indices.map(n=>list[n].name).join(' / ');
          const marker=new sdk.Marker({position:pos,content:b,anchor:'center'});
          return {b,marker,indices};
        });
        lines=data.legs.map(leg=>leg.paths.map(path=>new sdk.Polyline({
          path,strokeColor:'#7e978d',strokeOpacity:.64,strokeWeight:5,lineJoin:'round',lineCap:'round',showDir:true
        })));
        const overlays=[...lines.flat(),...pins.map(p=>p.marker)];
        map.add(overlays);
        cursor=null;mapState='ready';fallback.hidden=!preferList;
        if(preferList)orderList();
      }catch{unavailable();}
      paint();
    }
    async function prepare(d){
      const item=days[d],{day,list}=item;
      const existing=cache(day);
      item.data=routeData(day,plan.settings,list,existing);
      if(day.type==='transfer'){item.status='transfer';return;}
      item.status='loading';
      try{
        sdk=await root.RoamAMap.load();
        if(!alive())return;
        if(!existing||!item.data.points.some(Boolean)){
          const check=await root.RoamTrafficService.checkDay(plan,day,{signal:signal.signal});
          if(!alive())return;
          item.data=routeData(day,plan.settings,list,check);
        }
        item.status='complete';
      }catch{item.status='failed';}
      if(alive()&&currentDay===d)draw();
    }
    function select(index){
      const oldDay=currentDay;
      at=index;currentDay=step().d;phase='';ratio=0;
      renderCard();
      if(oldDay!==currentDay){
        mapState='loading';fallback.hidden=false;
        if(!active().data)prepare(currentDay);
        if(active().status==='loading')orderList();
        else draw();
      }else if(!fallback.hidden)orderList();
      paint();
    }
    function highlight(moving){
      const {i}=step();
      if(cursor){map.remove(cursor);cursor=null;}
      for(const pin of pins){
        const on=pin.indices.includes(i);
        pin.b.classList.toggle('is-here',on);
        pin.b.classList.toggle('is-next',moving&&pin.indices.includes(i+1));
        pin.marker.setzIndex?.(on?140:100);
      }
      lines.forEach((group,j)=>{
        const focus=j===i,passed=j<i;
        for(const line of group)line.setOptions({
          strokeColor:focus?'#c0792c':passed?'#33755b':'#79918a',
          strokeOpacity:focus?1:(passed ? .86 : .48),strokeWeight:focus?7:5,zIndex:focus?80:50
        });
      });
      const focusLeg=moving&&currentLeg()?.position&&!reduced;
      const frameItems=focusLeg?[...lines[i],...pins.filter(p=>p.indices.includes(i)||p.indices.includes(i+1)).map(p=>p.marker)]:
        [...lines.flat(),...pins.map(p=>p.marker)];
      map.setFitView(frameItems,true,[62,46,50,46],15);
      if(focusLeg){
        cursor=new sdk.Marker({position:currentLeg().position(0),content:el('div','rp-cursor'),anchor:'center',zIndex:180});
        map.add(cursor);
      }
    }
    function showPhase(moving){
      const {day,data,status}=active(),{i,d}=step(),leg=currentLeg(),following=steps[at+1];
      let heading,info;
      if(leg){
        heading=(moving?'前往':'下一站')+' · '+following.entry.name;
        info=leg.record?transport(leg.record):status==='loading'?'核验交通中…':'交通待核验';
      }else if(following){
        heading=group(following.d)+' · '+following.entry.name;
        const transfer=days.slice(d,following.d+1).some(v=>v.day.type==='transfer');
        info=transfer?'跨天转场 · 班次及接驳需另行确认':'跨天预演 · 仅展示当天的站间路线';
      }else{
        heading=ended?'预演结束':'行程最后一站';
        info='预演按站点顺序播放，实际用时以出行为准。';
      }
      travel.classList.toggle('is-moving',moving);
      travel.replaceChildren(el('strong','',heading),el('span','',info));
      const unlocated=data.points.filter(p=>!p).length;
      const message=day.type==='transfer'?'城际转场 · 请另查班次':
        status==='loading'?'核验中 · 可直接点选站点':
        mapState==='ready'&&preferList?'行程时间轴 · 点击站点跳转':
        mapState==='offline'?'地图暂不可用 · 按到访顺序预演':
        mapState==='empty'?'地点待定位 · 按到访顺序预演':
        leg?.record?.status==='same'?'两站在同一地点':
        leg&&!leg.position?'本段暂无可用轨迹':
        leg?.record?.needsAccess?'高德道路 · 到访点仍需接驳':
        leg?'高德道路 · '+(moving?'行进预演':'下一段已高亮'):'当日终点';
      host.inert=!fallback.hidden;
      switchView.hidden=day.type==='transfer'||mapState==='loading';
      switchView.textContent=mapState==='ready'?(preferList?'查看地图':'查看时间轴'):mapState==='empty'?'重新定位':'重试地图';
      if(!fallback.hidden){
        fallback.querySelectorAll('.rp-link').forEach((line,j)=>line.classList.toggle('is-moving',moving&&j===i));
      }
      caption.textContent=message+(mapState==='ready'&&unlocated?' · '+unlocated+' 站待定位':'');
      progress.setAttribute('aria-valuetext',group(d)+' · '+(moving?heading:step().entry.name));
    }
    function paint(){
      const moving=!!currentLeg()&&ratio>=stayShare();
      const tag=[at,moving,ended,active().status,mapState].join('/');
      if(phase!==tag){
        phase=tag;
        if(mapState==='ready'&&!preferList){
          try{highlight(moving);}catch{unavailable();}
        }
        showPhase(moving);
      }
      if(mapState==='ready'&&!preferList&&cursor&&moving){
        const point=currentLeg().position((ratio-stayShare())/(1-stayShare()));
        cursor.setPosition(point);
      }
      progress.value=at*1000+Math.round(ratio*1000);
    }
    function tick(now){
      if(!playing||!alive())return;
      if(root.RoamJourneyController.context().plan!==plan){modal.close();return;}
      if(!last)last=now;
      const delta=now-last;
      if(delta>=32){
        last=now;
        ratio=Math.min(1,ratio+Math.min(delta,250)*Number(speed.value)/duration());
        if(ratio>=1){
          if(at===steps.length-1){
            ended=true;pause();paint();return;
          }
          select(at+1);
        }else paint();
      }
      frame=requestAnimationFrame(tick);
    }
    function pause(){
      playing=false;last=0;cancelAnimationFrame(frame);
      play.textContent=ended?'重播':ratio>0||at>0?'继续播放':'播放';
    }
    function toggle(){
      if(playing){pause();return;}
      if(ended){ended=false;select(0);}
      playing=true;play.textContent='暂停';last=0;frame=requestAnimationFrame(tick);
    }
    function jump(index){
      if(index<0||index>=steps.length)return;
      ended=false;select(index);pause();
    }
    progress.oninput=()=>{
      const value=Number(progress.value)/1000;
      const index=Math.min(steps.length-1,Math.floor(value));
      ended=value===steps.length;
      if(at!==index)select(index);
      ratio=value-index;pause();paint();
    };
    modal.onkeydown=e=>{
      if(e.target.matches('select,input,a'))return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();jump(at+(e.key==='ArrowLeft'?-1:1));}
      if(e.code==='Space'&&e.target===play){e.preventDefault();if(!e.repeat)toggle();}
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();},{signal:signal.signal});
    modal.onclick=e=>{if(e.target===modal)modal.close();};
    modal.onclose=()=>{pause();signal.abort();destroyMap();modal.remove();};
    modal.showModal();
    select(Math.max(0,steps.findIndex(s=>s.d===startDay-1)));
    tabs.children[currentDay]?.focus({preventScroll:true});
    if(!reduced)toggle();
  }
  root.RoamRouteReplay=Object.freeze({open});
})(window);
