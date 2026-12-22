/* Local, curated ideas at existing catalogue stops. Photos depict the place. */
(function(root){
  'use strict';
  const sources={
    dali:['文化和旅游部 · 大理非遗美食线路','https://zhuanti.mct.gov.cn/fymstslvxlzs/xl_detail/9701.html'],
    lake:['国家林草局 · 苍山洱海','https://www.forestry.gov.cn/c/www/kpzrbhd/653524.jhtml'],
    lijiang:['云南日报 · 丽江文化体验','https://www.ynxc.gov.cn/html/2026/whxdfocus_1007/3038052.html'],
    mural:['云南省民族宗教委 · 白沙壁画','https://mzzj.yn.gov.cn/html/2021/difangdongtai_0527/39642.html'],
    snacks:['云南省商务厅 · 云南美食地图','https://swt.yn.gov.cn/gzdt/gzdt/202602/t20260213_3217874.html'],
    string:['迪庆州文旅局 · 藏族弦子舞蹈','https://diqing.gov.cn/zfxxgk_dqzzf_zwhhlyj/fdzdgknr/zdmslyxx/ggwhfw/202411/20241126_220086.html'],
    peaks:['飞来寺观景台（PDF）','https://www.ynxc.gov.cn/uploadfile/s61/2024/0419/20240419095132272.pdf#page=3'],
    food:['迪庆日报 · 吃在迪庆','https://www.ynxc.gov.cn/html/2025/whxdfocus_0402/3022216.html'],
    dance:['云南省委统战部 · 独克宗古城','https://ynswtzb.gov.cn/info/31061'],
    birds:['国家林草局 · 纳帕海越冬候鸟','https://www.forestry.gov.cn/lyj/1/dzwzbh/20261104/695198.html'],
    village:['西双版纳州政府 · 傣族园','https://www.xsbn.gov.cn/zjbn/rmjd/12970290.html'],
    night:['西双版纳星光夜市','https://www.ynxc.gov.cn/html/2025/jjlb_0827/3029326.html'],
    garden:['西双版纳州政府 · 热带植物园','https://www.xsbn.gov.cn/zjbn/rmjd/12970305.html']
  };
  const items=[
    ['tie-dye','dali-old-city','非遗','试做白族扎染',['culture','photo'],'在古城找开放体验的工坊，先看看布料上哪些地方保留了白色。跟老师学一种扎法，再拆开线结，看图案和你想的有何不同。','先问清课程时长、取件时间和费用。','dali'],
    ['rushan','dali-old-city','风味','尝一卷烤乳扇',['food'],'沿街找到烤乳扇摊，看看摊主怎样把薄片烤软、抹馅、卷起。先问问今天有哪些口味，再挑一卷趁热尝。','乳扇是乳制品，点单前可询问配料。','dali'],
    ['xizhou-baba','dali-xizhou','风味','分尝甜咸喜洲粑粑',['food'],'逛古镇时找一家现烤的铺子，看看饼边怎样鼓起。同行的人可以各挑一种馅，分开尝尝酥皮和内里的口感。','可和古镇散步一起安排，留意排队时间。','dali'],
    ['courtyard','dali-yan-courtyard','人文','看白族民居的院落和彩绘',['culture','photo'],'在严家大院先看院落的布局，再挑一扇门、一段屋檐或一处彩绘，找找同样的纹样还出现在哪里。','只在开放区域参观，拍摄前查看馆内说明。','dali'],
    ['three-teas','dali-xizhou','非遗','听白族三道茶的故事',['culture','food'],'在喜洲问问哪里有白族三道茶讲解。若能参加，先记下三杯茶各自的滋味，再听主人讲它们的寓意。','需另行确认场次、接待条件和费用。','dali'],
    ['lake-birds','dali-longkan','自然','沿洱海听鸟看水色',['nature','photo'],'在龙龛湖岸选一段开放的步道，先停下来辨认不同方向的鸟声，再试着把水面、岸树和远山收进同一个画面。','从步道远观，不投喂、不追逐。','lake'],
    ['naxi-song','lijiang-old-city','非遗','在古城听纳西民歌',['culture'],'到四方街附近看看当天公布的展演信息。如果遇到纳西民歌，听听一人起唱时，其他人怎样接续旋律。','演出可能调整，以当天公告为准。','lijiang'],
    ['cold-noodles','lijiang-old-city','风味','尝丽江鸡豆凉粉',['food'],'古城散步时留意小店里的鸡豆凉粉。请店家介绍当地的调味方式，和丽江粑粑搭配成一顿小吃。','可在用餐时段顺路寻找，不指定商家。','snacks'],
    ['baisha','lijiang-mural','人文','读白沙壁画里的多元画风',['culture','photo'],'白沙壁画汇集纳西、藏、白、汉等不同画风。对照现场解说，选一幅画从衣饰、人物姿态和用色看起。','遵守参观和拍照规定，可用文字记录细节。','mural'],
    ['naxi-music','lijiang-black-dragon','非遗','寻访黑龙潭纳西古乐',['culture','nature'],'在黑龙潭散步时查看歌会和古乐传习活动公告。遇到公开展演，试着分辨不同乐器如何轮流带出旋律。','若当天没有展演，可照原计划游园。','lijiang'],
    ['deqin-dance','meili-deqin-town','非遗','了解德钦藏族弦子舞',['culture'],'到县城后，可向当地文化场馆询问德钦藏族弦子舞的公开展览或影像。看一段完整的舞蹈，留心弦声、歌声和脚步怎样呼应。','这是寻访线索。场馆地点和活动需另行确认。','string'],
    ['deqin-meal','meili-deqin-town','风味','在县城找一顿迪庆藏餐',['food'],'在县城用餐时，问问当天有哪些牦牛肉菜肴，听店家讲讲自家的做法，再按同行人数商量分量。','菜单和供应随店家而异。','food'],
    ['meili-light','meili-feilai','自然','记录梅里雪山的晨光',['nature','photo'],'在开放的飞来寺观景区域固定一个构图，间隔几分钟拍一张，比较峰顶与山谷的色温如何变化。','能否看到山峰受天气影响，提前核对当日开放和交通。','peaks'],
    ['guozhuang','shangri-oldtown','人文','在独克宗看锅庄舞',['culture'],'路过四方街时留意当地的公共舞蹈活动。先看看队伍如何起步、转向，若受邀参与，再跟着旁边的人慢慢学。','尊重当地参与者，拍摄前征得同意。','dance'],
    ['butter-tea','shangri-oldtown','风味','慢品一杯酥油茶',['food','culture'],'在独克宗逛累时，找一家供应酥油茶的店，问问茶汤怎样打制，尝尝茶香与奶香的层次。','点单前可询问分量、乳制品和其他配料。','food'],
    ['napa','shangri-napahai','自然','在纳帕海远观候鸟',['nature','photo'],'到访前了解当季鸟讯。若赶上越冬季，在允许观鸟的区域用望远镜观察水鸟的取食与休息，留意黑颈鹤的身影。','是否能看到候鸟随季节而变，请勿靠近栖息地。','birds'],
    ['dai-village','banna-gasa','人文','读傣族村寨的日常空间',['culture','photo'],'傣族园由多个村寨组成。沿开放路线看看民居、院落和村道如何相连，再问讲解员当地人怎样使用这些空间。','不自行进入民宅，拍摄居民前先询问。','village'],
    ['dai-supper','banna-menghai','风味','寻味景洪香茅草烤鱼',['food'],'在景洪寻找傣味夜市，可以从香茅草烤鱼和菠萝饭开始。先看烤鱼时香茅怎样包住鱼身，再闻闻出炉后的香气。','景洪沿岸范围较大，请在地图上确认实际用餐点。','night'],
    ['rainforest','banna-botanical','自然','在热带植物园找三种叶形',['nature','photo'],'选一个感兴趣的专类园，找三种形状相差很大的叶片，拍下叶脉和叶尖，再对照植物铭牌记下名字。','在开放步道观察，不采摘植物。','garden']
  ].map(([id,spot,kind,title,tags,story,tip,source])=>({id,spot,kind,title,tags,story,tip,source}));
  const A=root.RoamAttractions;
  const forSpot=(s,id)=>items.filter(t=>t.spot===id&&s.experiences?.includes(t.id));
  function normalize(input,selected){
    if(!Array.isArray(input))return {};
    const experiences=items.filter(t=>input.includes(t.id)&&selected.includes(t.spot)).map(t=>t.id);
    return experiences.length?{experiences}:{};
  }

  const C=()=>root.RoamJourneyController;
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls;
    if(text!==undefined)n.textContent=text;
    return n;
  };
  function button(cls,text,fn){
    const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  function rank(t,s,plan,day){
    const spot=A.get(t.spot),match=t.tags.filter(k=>s.preferences.includes(k));
    const assigned=plan?.days.find(d=>d.stops.includes(t.spot));
    const same=day&&spot.cluster&&day.stops.some(id=>A.get(id)?.cluster===spot.cluster);
    const chosen=s.experiences?.includes(t.id);
    let score=match.length*4,why=[];
    if(assigned){
      score+=assigned===day?14:9;why.push('第 '+assigned.dayNumber+' 天已有这一站');
    }else if(s.selected.includes(t.spot)){score+=9;why.push('已在地点清单中');}
    else if(same){score+=6;why.push('和第 '+day.dayNumber+' 天的景点同片区');}
    else if(day?.area===spot.area){score+=3;why.push('与当天目的地相同');}
    if(match.length)why.push('符合你喜欢的'+match.map(k=>root.RoamRules.preferenceNames[k]).join('、'));
    if(!why.length)why.push(spot.zone+' · 当地特色');
    return {t,spot,assigned,chosen,score,why:why.join('，')};
  }
  function open({index=0,initial='',commit}={}){
    const edit=!commit,context=()=>C().context(),trip=context().trip?.id;
    const dialog=el('dialog','lx-dialog'),wrap=el('div','lx-wrap');
    const head=el('header','lx-head'),title=el('h2','','云南体验');
    title.id='lx-title';dialog.setAttribute('aria-labelledby',title.id);
    const region=el('select','lx-region');region.setAttribute('aria-label','筛选目的地');
    const areas=context().settings.areas;
    if(areas.length>1)region.add(new Option('全部目的地',''));
    for(const area of areas)region.add(new Option(root.RoamDestinations.get(area).city,area));
    const close=button('lx-close','×',()=>dialog.close());
    close.setAttribute('aria-label','关闭云南体验');
    const filters=el('div','lx-filters'),list=el('nav','lx-list'),detail=el('section','lx-detail');
    list.setAttribute('aria-label','体验列表');
    let category='为你推荐',focus=initial;
    for(const type of ['为你推荐','非遗','风味','人文','自然','已选']){
      const tab=button('lx-tab',type,()=>{category=type;focus='';draw(true);});
      tab.dataset.category=type;filters.append(tab);
    }
    region.onchange=()=>{focus='';draw(true);};
    head.append(title,region,close);
    const body=el('div','lx-body');body.append(list,detail);
    const footer=el('footer','lx-foot'),notice=el('p','lx-message');
    notice.setAttribute('role','status');
    footer.append(notice,button('lx-done','完成',()=>dialog.close()));
    wrap.append(head,filters,body,footer);dialog.append(wrap);document.body.append(dialog);
    dialog.onclose=()=>dialog.remove();
    dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
    function draw(reset=false,message=''){
      const {settings:s,plan:p}=context(),plan=edit?null:p;
      const records=items.filter(t=>s.areas.includes(A.get(t.spot).area)).map(t=>rank(t,s,plan,plan?.days[index]));
      const local=records.filter(r=>!region.value||r.spot.area===region.value);
      const rows=local.filter(r=>category==='为你推荐'||(category==='已选'?r.chosen:r.t.kind===category))
        .sort((a,b)=>b.score-a.score);
      for(const tab of filters.children){
        tab.setAttribute('aria-pressed',String(tab.dataset.category===category));
        if(tab.dataset.category==='已选')tab.textContent='已选 '+local.filter(r=>r.chosen).length;
      }
      notice.textContent=message||'体验与景点共用游览时间，费用需手动记入预算。场次与预约请向当地确认。';
      const scroll=reset?0:list.scrollTop;
      list.replaceChildren();detail.replaceChildren();
      if(!rows.length){
        list.append(el('p','lx-none',category==='已选'?'这里还没有选中的体验。':'当前目的地暂未收录这类体验。'));
        detail.append(button('lx-reset','查看全部推荐',()=>{category='为你推荐';region.selectedIndex=0;draw(true);}));
        return;
      }
      const row=rows.find(r=>r.t.id===focus)||rows[0];
      focus=row.t.id;
      for(const r of rows){
        const b=button('lx-item','',()=>{
          focus=r.t.id;
          for(const option of list.children)option.setAttribute('aria-pressed',String(option===b));
          show(r);
        });
        b.dataset.experience=r.t.id;b.setAttribute('aria-pressed',String(r===row));
        b.append(el('small','',r.t.kind),el('strong','',r.t.title),el('span','',r.spot.name+(r.chosen?' · 已选':'')));
        list.append(b);
      }
      list.scrollTop=scroll;show(row);
      if(dialog.open)list.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    }
    function show({t,spot,assigned,chosen,why}){
      const {plan,settings}=context(),paint=root.RoamAttractionPhotos?.[t.spot];
      const hero=el('div','lx-photo');
      if(paint){
        const img=el('img','');img.alt=spot.name+'配图';img.src='/'+paint.src;
        const credit=el('a','lx-credit',paint.author+' · '+paint.license);
        credit.href=paint.source||paint.record;credit.target='_blank';credit.rel='noopener noreferrer';
        hero.append(img,credit);
      }
      hero.append(el('span','',spot.name));
      const text=el('div','lx-copy'),source=el('a','lx-source',sources[t.source][0]+' ↗');
      source.href=sources[t.source][1];source.target='_blank';source.rel='noopener noreferrer';
      text.append(el('h3','',t.title),el('p','lx-why',why),el('p','',t.story),el('p','lx-tip',t.tip),source);
      const actions=el('div','lx-actions');
      const host=assigned?.dayNumber;
      function change(select,day){
        const ctx=context();
        if(ctx.trip?.id!==trip||(!edit&&ctx.plan!==plan)){draw(false,'行程已变化，请核对后再试。');return;}
        const ids=new Set(ctx.settings.experiences||[]);
        if(select)ids.add(t.id);else ids.delete(t.id);
        if(edit)C().setExperiences(t.spot,[...ids]);
        else{
          try{
            const target=ctx.plan.days[(host||day)-1];
            const add=select&&!host;
            if(target&&(ctx.plan.lockedDays?.includes(target.dayNumber)||target.outing?.completed?.includes(t.spot)))throw Error('已锁定或已完成的安排会保留。');
            if(add&&(!target||target.area!==spot.area||target.type==='transfer'))throw Error('请先为这个地区安排游玩日。');
            const next=add?root.RoamJourneyEdit.apply(ctx.plan,[{type:'add_stop',stopId:t.spot,toDay:day}],{assistant:true}):structuredClone(ctx.plan);
            if(select&&!next.settings.selected.includes(t.spot))next.settings.selected.push(t.spot);
            next.settings.experiences=[...ids];
            if(!commit(next,(select?'添加':'移除')+'体验 · '+t.title,t.spot))throw Error('未能保存体验，请核对行程。');
          }catch(e){notice.textContent=e.message;return;}
        }
        draw(false,select?'已选「'+t.title+'」 · '+spot.name+(edit?'已在地点清单中。':' · 第 '+(host||day)+' 天'):'已移除体验，景点仍保留。');
      }
      const remove=button('lx-remove','移除体验',()=>change(false));
      if(edit){
        actions.append(chosen?remove:button('lx-primary',settings.selected.includes(t.spot)?'选入体验':'选入景点和体验',()=>change(true)));
      }else if(host&&(plan.lockedDays?.includes(host)||assigned.outing?.completed?.includes(t.spot))){
        actions.append(el('span','','第 '+host+' 天已锁定或本站已完成，保留当前安排。'));
      }else if(host){
        actions.append(el('span','','已安排在第 '+host+' 天'),chosen?remove:button('lx-primary','加入本站体验',()=>change(true,host)));
      }else{
        const day=el('select','lx-day');day.setAttribute('aria-label','安排体验日期');
        for(const d of plan.days.filter(d=>d.area===spot.area&&d.type!=='transfer')){
          const locked=plan.lockedDays?.includes(d.dayNumber);
          const opt=new Option('第 '+d.dayNumber+' 天'+(locked?' · 已锁定':''),d.dayNumber);
          opt.disabled=Boolean(locked);day.add(opt);
        }
        const valid=[...day.options].filter(o=>!o.disabled);
        if(valid.length){
          day.value=valid.find(o=>o.value===String(index+1))?.value||valid[0].value;
          day.onchange=()=>{
            index=Number(day.value)-1;
            draw();
            detail.querySelector('.lx-day')?.focus({preventScroll:true});
          };
          const add=button('lx-primary','加入景点和体验',()=>change(true,Number(day.value)));
          actions.append(day,add);
        }else actions.append(el('span','','暂无可用的同地区游玩日'));
        if(chosen)actions.append(remove);
      }
      detail.replaceChildren(hero,text,actions);text.scrollTop=0;
    }
    dialog.showModal();draw(true);
  }
  root.RoamExperiences=Object.freeze({normalize,forSpot,open});
})(window);
