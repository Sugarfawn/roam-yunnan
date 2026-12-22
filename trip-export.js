/* Public itinerary data is built from an allow-list, never from the JSON backup. */
(function(root){
  'use strict';
  const F=root.RoamTraffic,M=root.RoamTripModel;
  const city=id=>root.RoamDestinations.get(id)?.city||'云南';
  const pad=n=>String(n).padStart(2,'0');
  const join=parts=>parts.filter(Boolean).join(' · ');
  const date=(s,i)=>M.dayDate(s.startDate,i);
  const caution='停留时长仅供参考，出发前请复核开放时间、预约与交通。';
  function road(d,from,to,legs){
    if(!from)return '';
    if(to.indexInDay!==from.indexInDay+1)return '中间另有安排，交通请分段核对';
    const leg=legs.find(l=>l.key===F.legKey(d,from,to));
    if(!leg)return '交通待核实';
    if(leg.status==='same')return '同一地点';
    const mode={drive:'驾车',public:'公交',walk:'步行'}[leg.mode];
    const distance=leg.distanceMeters>=1000?(leg.distanceMeters/1000).toFixed(1)+' 公里':Math.round(leg.distanceMeters)+' 米';
    return join([mode,distance,'约 '+Math.max(1,Math.ceil(leg.durationSeconds/60))+' 分钟',leg.needsAccess?'另需核对接驳':'']);
  }
  function itinerary(plan,options,index){
    const s=plan.settings;
    const selected=plan.days[index];
    const base=options.title&&plan.title?plan.title:selected?city(selected.area||s.area):city(s.area)+(s.areas.length>1?'出发':'')+' · '+s.days+' 天漫游';
    const title=base+(selected?' · 第 '+selected.dayNumber+' 天':'');
    const end=date(s,s.days-1);
    const period=options.dates&&end?(selected?date(s,index):s.startDate+(s.days>1?' 至 '+end:'')):'';
    const days=(selected?[selected]:plan.days).map(d=>{
      const i=d.dayNumber-1;
      const entries=F.entries(d,s),legs=F.verifiedLegs(d,s,entries),rows=[];
      const done=d.outing?.completed;
      const progress=Array.isArray(done)&&done.every((key,n)=>entries[n]?.key===key)&&M.clock(d.outing.time);
      let previous=null;
      for(const e of entries){
        if(!options.personal&&e.type==='personal')continue;
        const t=d.timings?.[e.key],est=e.spot?.estimate;
        const time=M.clock(t?.start)&&M.clock(t?.end)?t.start+' – '+t.end:
          est?est.min+'–'+est.max+' 分钟':'';
        const kind=e.role?(e.role==='start'?'住宿出发':'返回住宿'):
          e.place?.kind==='restaurant'?(e.place.slot==='lunch'?'午餐':'晚餐'):e.place?'自选地点':'';
        const tags=join([progress&&e.indexInDay<done.length?'已完成':'',s.mustVisit.includes(e.id)?'必去':'',kind,e.spot?.zone]);
        rows.push({name:e.name,tags,time,via:road(d,previous,e,legs),note:options.notes?join([t?.note,...(root.RoamExperiences?.forSpot(s,e.id)||[]).map(item=>item.title)]):''});
        previous=e;
      }
      const sub=progress?(done.length===entries.length?'已完成':progress+' 继续出发'):M.clock(d.startTime)?d.startTime+' 出发':'';
      const when=options.dates?date(s,i):'';
      const dayTitle=join([city(d.area||s.area),d.type==='transfer'?'转场日':'',when&&when.slice(5).replace('-','/'),sub]);
      const hints=[];
      if(!rows.length&&d.type!=='transfer')hints.push(entries.length?'当天仅有未公开的安排':'自由安排');
      if(d.type==='transfer')hints.push('请单独确认城际交通和接驳。');
      if(options.notes&&d.note)hints.push('当日备注　'+d.note);
      return {number:i+1,dayTitle,rows,hints};
    });
    const pending=options.pending?(plan.unassigned||[]).map(id=>root.RoamAttractions.get(id)?.name).filter(Boolean):[];
    const count=days.reduce((n,d)=>n+d.rows.length,0);
    const subtitle=join([period,!selected&&s.days+' 天',count+' 站']);
    const plain=[title,subtitle];
    for(const day of days){
      plain.push('','第 '+day.number+' 天　'+day.dayTitle);
      day.rows.forEach((r,j)=>{
        if(r.via)plain.push('   ↓ '+r.via);
        plain.push((j+1)+'. '+join([r.name,r.tags,r.time]));
        if(r.note)plain.push('   备注　'+r.note);
      });
      plain.push(...day.hints);
    }
    if(pending.length)plain.push('','待安排　'+pending.join('、'));
    plain.push('',caution);
    return {title,subtitle,days,pending,plain:plain.join('\n')};
  }

  // The same SVG pages drive the preview, the PNG and the browser's print layout.
  const ns='http://www.w3.org/2000/svg',width=760;
  const font='"Microsoft YaHei","PingFang SC",sans-serif';
  const measure=document.createElement('canvas').getContext('2d');
  function svg(parent,name,attrs,content){
    const el=document.createElementNS(ns,name);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    if(content!==undefined)el.textContent=content;
    if(parent)parent.append(el);
    return el;
  }
  function wrap(value,max,size,weight=400){
    measure.font=weight+' '+size+'px '+font;
    const result=[];
    for(const part of String(value).split(/\r?\n/)){
      let line='';
      for(const ch of part){
        if(line&&measure.measureText(line+ch).width>max){result.push(line);line='';}
        line+=ch;
      }
      result.push(line);
    }
    return result;
  }
  function landscape(page,height){
    const ink='#214d41';
    const g=svg(page,'g',{transform:'translate(0 '+(height-160)+')'});
    const path=(d,fill)=>svg(g,'path',{d,fill});
    svg(g,'circle',{cx:620,cy:62,r:37,fill:'#eba65e'});
    path('M325 134L456 67L492 80L538 42L595 80L647 66L703 25L760 55V153H325Z','#c9d9bf');
    path('M443 122L537 60L601 96L651 81L709 45L760 77V149H426Z','#95b5a1');
    path('M361 145L435 115L487 118L527 102L576 110L665 87L714 71L760 81V150Z','#648f7e');
    path('M0 150 Q123 133 219 143T440 130 Q536 116 647 128L760 118V160H0Z','#b8d1c4');
    path('M0 138 Q84 161 234 148T466 152L760 155V160H0Z','#83ad9c');
    path('M610 128h36l-10 3h-32Zm-9 9h24l10 2h-44Zm-27 10h38l-10 2h-35Z','#fff0c8');
    path('M614 122Q682 111 701 95L760 79V132L721 121L677 127Z',ink);
    path('M700 70h12v41h-12ZM704 47h3v25h-3Z',ink);
    for(const y of [60,70,80,90]){
      const r=13+(y-60)/4;
      path('M'+(706-r)+' '+y+' q'+r+' 2 '+r+' -9 q'+r+' 11 '+r+' 9 l-4 4 H'+(710-r)+'Z',ink);
    }
    for(const [x,y] of [[484,40],[503,31],[525,39]]){
      svg(g,'path',{d:'M'+x+' '+y+'q5 -1 9 4q4 -5 9 -4',stroke:ink,'stroke-width':1.5,fill:'none'});
    }
    path('M459 139q27 3 50 0l-9 6h-31Zm23 -27 2 26h-21Z',ink);
  }
  function pagesFor(data,style,cover,continuous=false){
    const mono=style==='ink',ink=mono?'#222222':'#173f37',sage=mono?'#4b4b4b':'#526b62',gold=mono?ink:'#9a562a';
    const paper=mono?'#ffffff':'#fffdf8',rule=mono?'#cccccc':'#d6dfd5',limit=continuous?Infinity:981;
    const pages=[],numbers=[];
    let page,y;
    const label=(x,top,text,size=18,color=ink,weight=400,anchor='start')=>
      svg(page,'text',{x,y:top,fill:color,'font-size':size,'font-weight':weight,'text-anchor':anchor},text);
    const line=(x1,y1,x2,y2,color=rule)=>svg(page,'line',{x1,y1,x2,y2,stroke:color,'stroke-width':1.5});
    const rect=(x,y,width,height,fill,rx=0)=>svg(page,'rect',{x,y,width,height,fill,rx});
    function finish(){
      // The PDF uses an A4 canvas. Handwriting space never pushes stops onto a new page.
      const h=continuous?y+55:1072;
      if(!continuous&&h-y>=183){
        label(38,y+34,'随行手记',17,sage,600);
        for(let pos=y+70;pos<=h-90;pos+=37)line(38,pos,722,pos,mono?'#dedede':'#dce4db');
      }
      page.setAttribute('viewBox','0 0 '+width+' '+h);
      page.setAttribute('width',width);page.setAttribute('height',h);
      page.firstChild.setAttribute('height',h);
      line(36,h-53,724,h-53);
      label(38,h-25,caution,15,sage,500);
      numbers.push(label(722,h-25,'',15,sage,600,'end'));
    }
    function photoHeader(lines){
      const h=218+(lines.length-1)*44;
      const defs=svg(page,'defs',{}),gradient=svg(defs,'linearGradient',{id:'tx-shade',x2:'100%',y2:'20%'});
      for(const [offset,opacity] of [[0,.86],[.46,.54],[1,.08]]){
        svg(gradient,'stop',{offset,'stop-color':'#071f25','stop-opacity':opacity});
      }
      rect(0,0,width,h,'#213e41');
      svg(page,'image',{href:cover.src,width,height:h,preserveAspectRatio:'xMidYMid slice'});
      rect(0,0,width,h,'url(#tx-shade)');
      const ivory='#fffef5',sand='#ffe2aa';
      line(38,42,66,42,sand);
      label(78,47,'漫游云南    /    R O A M   Y U N N A N',15,sand,600);
      lines.forEach((s,i)=>label(36,113+44*i,s,36,ivory,700));
      label(38,h-53,data.subtitle,18,ivory,500);
      const credit=cover.place+'  ·  '+cover.author;
      measure.font='14px '+font;
      const w=Math.ceil(measure.measureText(credit).width)+26;
      rect(738-w,h-41,w,27,'#102c34',13).setAttribute('opacity','.75');
      label(725,h-22,credit,14,ivory,400,'end');
      rect(0,h-4,width,4,'#dcac6d');
      return h;
    }
    function start(){
      if(page)finish();
      page=svg(null,'svg',{style:'stroke:none;overflow:hidden','font-family':font,role:'img','aria-label':data.title+' 第 '+(pages.length+1)+' 页'});
      pages.push(page);rect(0,0,width,1,paper);
      if(pages.length===1){
        if(cover)y=photoHeader(wrap(data.title,652,36,700));
        else{
          const lines=wrap(data.title,mono?680:420,32,700);
          y=(mono?134:160)+(lines.length-1)*42;
          if(!mono){rect(0,0,width,y,'#edf1e4');landscape(page,y);}
          label(36,34,'漫游云南    /    R O A M   Y U N N A N',14,ink,600);
          lines.forEach((s,i)=>label(34,81+42*i,s,32,ink,700));
          label(36,y-(mono?18:43),data.subtitle,17,sage,500);
          if(mono)line(36,y,724,y,ink);
        }
        y+=25;
      }else{
        label(36,42,'漫游云南    /    R O A M   Y U N N A N',14,ink,600);
        label(724,42,data.subtitle,16,sage,500,'end');
        line(36,60,724,60);
        y=84;
      }
    }
    function heading(day,continued=false){
      if(!mono)rect(36,y,688,45,'#e9f0e6',8);
      rect(36,y,108,45,mono?paper:ink,7);
      label(90,y+30,'DAY  '+pad(day.number),18,mono?ink:paper,700,'middle');
      const parts=wrap(day.dayTitle+(continued?' · 续':''),465,19,600);
      parts.forEach((s,i)=>label(162,y+30+26*i,s,19,ink,600));
      label(706,y+29,day.rows.length+' 站',16,sage,500,'end');
      if(mono){line(36,y,724,y);line(36,y+45,724,y+45);}
      y+=57+(parts.length-1)*26;
    }
    function para(str,day,station){
      for(const text of wrap(str,622,17)){
        if(y+29>limit){
          start();
          if(day)heading(day,true);
          const context=station?station+' · 备注续页':day?'当日备注续页':'待安排续页';
          for(const s of wrap(context,622,16,600)){label(86,y+19,s,16,gold,600);y+=26;}
        }
        label(86,y+20,text,17,sage);y+=27;
      }
      y+=6;
    }
    start();
    for(const day of data.days){
      const rows=day.rows.map((r,index)=>{
        const names=wrap(r.name,420,21,600);
        const height=48+27*(names.length-1)+(r.via?32:0)+(r.tags?24:0);
        return {...r,index,names,height};
      });
      const estimate=87+rows.reduce((n,r)=>n+r.height+(r.note?wrap('备注　'+r.note,622,17).length*27+6:0),0)
        +day.hints.reduce((n,h)=>n+wrap(h,622,17).length*27+6,0);
      if(y+estimate>limit&&(estimate<=limit-84||y+95+(rows[0]?.height||0)>limit))start();
      heading(day);
      for(const r of rows){
        if(y+r.height+(r.note?29:0)>limit){start();heading(day,true);}
        if(r.via){
          line(57,y-9,57,y+34,mono?rule:'#acc5b4');
          svg(page,'path',{d:'M52 '+(y+12)+'l5 5 5-5',fill:'none',stroke:sage,'stroke-width':1.7});
          label(86,y+19,r.via,16,sage);
          y+=32;
        }
        svg(page,'circle',{cx:57,cy:y+22,r:14,fill:mono?paper:'#f6e9d6',stroke:mono?rule:'none'});
        label(57,y+28,r.index+1,15,gold,700,'middle');
        r.names.forEach((name,i)=>label(86,y+29+i*27,name,21,ink,600));
        if(r.time)label(718,y+28,r.time,18,gold,500,'end');
        y+=48+27*(r.names.length-1);
        if(r.tags){label(86,y+9,r.tags,16,sage,400);y+=24;}
        if(r.note)para('备注　'+r.note,day,r.name);
      }
      for(const hint of day.hints)para(hint,day);
      y+=14;
    }
    if(data.pending.length){
      if(y+74>limit)start();
      line(36,y,724,y);
      label(38,y+30,'待安排',19,gold,600);y+=42;
      para(data.pending.join('、'));
    }
    finish();
    numbers.forEach((el,i)=>{el.textContent=continuous?'ROAM  /  云南':pad(i+1)+'  /  '+pad(pages.length);});
    return pages;
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name.replace(/[\\/:*?"<>|]/g,'_');
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function png(pages){
    const height=pages.reduce((n,p)=>n+Number(p.getAttribute('height')),0);
    const scale=Math.min(2,15000/height,Math.sqrt(18000000/(width*height)));
    if(scale<.9)throw Error('行程较长，请改用打印或保存 PDF。');
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(width*scale);canvas.height=Math.ceil(height*scale);
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    let y=0;
    for(const p of pages){
      const h=Number(p.getAttribute('height'));
      const source=new XMLSerializer().serializeToString(p);
      const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml;charset=utf-8'}));
      try{
        const img=new Image();img.src=url;await img.decode();
        ctx.drawImage(img,0,Math.round(y*scale),canvas.width,Math.round(h*scale));y+=h;
      }finally{URL.revokeObjectURL(url);}
    }
    return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/png'));
  }
  const dialog=document.createElement('dialog');
  dialog.id='trip-export';dialog.setAttribute('aria-labelledby','export-title');
  dialog.innerHTML='<header><h2 id="export-title">导出与分享</h2><button type="button" class="tx-close" aria-label="关闭导出">×</button></header>'+
    '<div class="tx-layout"><section class="tx-preview" aria-label="行程预览" tabindex="0"></section>'+
    '<aside><h3>攻略样式</h3><div class="tx-themes" role="group" aria-label="攻略样式">'+
    '<button type="button" data-style="photo">实景</button><button type="button" data-style="art">山水</button><button type="button" data-style="ink">省墨</button></div>'+
    '<select class="tx-range" aria-label="导出日期范围"></select><p class="tx-info"></p><h3>分享内容</h3>'+
    '<label><input type="checkbox" name="dates" checked>旅行日期</label>'+
    '<label><input type="checkbox" name="pending" checked>待安排的景点</label>'+
    '<label><input type="checkbox" name="title">原行程标题</label>'+
    '<label><input type="checkbox" name="personal">住宿、餐厅与自选地点</label>'+
    '<label><input type="checkbox" name="notes">每日备注、景点备注与云南体验</label>'+
    '<p class="tx-privacy"></p>'+
    '<button type="button" class="tx-save">保存长图</button>'+
    '<div class="tx-actions"><button type="button" class="tx-copy">复制文字</button><button type="button" class="tx-print">打印 / PDF</button></div>'+
    '<p class="tx-status" role="status"></p><textarea class="tx-fallback" aria-label="可手动复制的行程" readonly hidden></textarea>'+
    '<details class="tx-backup"><summary>完整备份 · JSON</summary><p>备份包含私人地点、预算、旅行偏好和历史记录，不受上方勾选限制。请仅供自己保存。</p>'+
    '<button type="button">下载完整备份</button></details></aside></div>';
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector),panel=$('.tx-preview'),fallback=$('.tx-fallback');
  const status=text=>{$('.tx-status').textContent=text;};
  const inputs=[...dialog.querySelectorAll('input')];
  let trip,data,pages,version=0,style='photo',cover=null;
  const range=$('.tx-range'),styles=[...dialog.querySelectorAll('[data-style]')];
  const photos=new Map();
  // Embed only bundled destination photos so SVG rasterization never needs network access.
  function fetchPhoto(photo){
    if(!photos.has(photo.id)){
      const task=(async()=>{
        const response=await fetch('/'+photo.background,{signal:AbortSignal.timeout(5500)});
        if(!response.ok)throw Error();
        const blob=await response.blob();
        if(blob.type!=='image/webp')throw Error();
        const reader=new FileReader();
        const src=await new Promise((resolve,reject)=>{
          reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
        });
        const img=new Image();img.src=src;await img.decode();
        return {...photo,src};
      })();
      photos.set(photo.id,task);
      task.catch(()=>photos.delete(photo.id));
    }
    return photos.get(photo.id);
  }
  function render(){
    const current=++version;
    fallback.hidden=true;fallback.value='';status('');
    const index=Number(range.value)-1;
    const selected=trip.plan.days[index];
    const area=selected?.area||trip.plan.settings.area;
    const local=root.HomePhotos?.find(p=>p.id===area);
    const photo=style==='photo'&&local;
    $('.tx-themes').style.setProperty('--tx-photo',local?'url("/'+local.card+'")':'#526b62');
    for(const b of styles)b.setAttribute('aria-pressed',String(b.dataset.style===style));
    const pending=$('input[name=pending]');
    pending.disabled=Boolean(selected)||!trip.plan.unassigned?.length;
    pending.closest('label').hidden=Boolean(selected);
    const options=Object.fromEntries(inputs.map(i=>[i.name,i.checked&&!i.disabled]));
    data=itinerary(trip.plan,options,selected?index:-1);
    $('.tx-privacy').textContent=options.notes||options.personal||options.title?'已包含自填内容，分享前请核对隐私。':'默认隐藏原始标题、私人地点和备注。';
    function show(image){
      if(current!==version)return;
      cover=image;
      pages=pagesFor(data,style,cover);
      panel.replaceChildren(...pages);
      $('.tx-info').textContent='PDF 共 '+pages.length+' 页 · 长图连续排版';
      $('.tx-save').disabled=$('.tx-print').disabled=false;
      if(style==='photo'&&!cover)status('实景图片暂不可用，已用山水插画替代。');
    }
    if(!photo||photo.id===cover?.id){show(photo?cover:null);return;}
    // Never leave a previous trip or a now-hidden note visible while loading.
    cover=null;
    pages=pagesFor(data,style,null);
    panel.replaceChildren(...pages);
    $('.tx-info').textContent='正在准备目的地实景…';
    $('.tx-save').disabled=$('.tx-print').disabled=true;
    fetchPhoto(photo).then(show,()=>show(null));
  }
  function open(record){
    if(!record?.plan)return;
    trip=structuredClone(record);
    trip.plan.title=trip.title||trip.plan.title;
    const p=trip.plan;
    range.replaceChildren(new Option('全部行程 · '+p.days.length+' 天','0'));
    for(const day of p.days)range.add(new Option('仅第 '+day.dayNumber+' 天 · '+city(day.area||p.settings.area),String(day.dayNumber)));
    for(const i of inputs){
      i.disabled=({dates:!date(p.settings,0),pending:!p.unassigned?.length,title:!p.title,
        personal:!p.settings.personalPlaces?.length,
        notes:!p.days.some(d=>d.stops.some(id=>root.RoamExperiences?.forSpot(p.settings,id).length)||d.note||Object.values(d.timings||{}).some(t=>t.note))})[i.name];
      i.checked=!i.disabled&&i.defaultChecked;
    }
    $('.tx-backup').open=false;
    render();dialog.showModal();panel.scrollTop=0;$('aside').scrollTop=0;
  }
  function exportTrip(id,live){
    const record=root.RoamTripLibrary.get(id);
    const trip=live?{...record,id,title:live.title||record?.title,settings:live.settings,plan:live}:record;
    if(!trip){root.RoamJourneyController.notify('暂无可导出的行程。');return;}
    if(innerWidth<951||!trip.plan){backup(trip);return;}
    open(trip);
  }
  function backup(value){
    download(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),(value.title||'云南行程')+'.json');
  }
  range.onchange=()=>{render();panel.scrollTop=0;};
  for(const b of styles)b.onclick=()=>{style=b.dataset.style;render();panel.scrollTop=0;};
  inputs.forEach(i=>i.addEventListener('change',render));
  $('.tx-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    if(dialog.open)return;
    version++;panel.replaceChildren();trip=data=pages=null;fallback.value='';
  });
  $('.tx-copy').onclick=async()=>{
    const current=version;
    try{
      await navigator.clipboard.writeText(data.plain);
      if(current===version){status('已复制行程，可以粘贴给同行者。');fallback.hidden=true;}
    }catch{
      if(current!==version)return;
      status('浏览器未允许复制，请按 Ctrl+C 手动复制。');
      fallback.hidden=false;fallback.value=data.plain;fallback.focus();fallback.select();
    }
  };
  $('.tx-save').onclick=async()=>{
    const current=version;
    $('.tx-save').disabled=true;status('正在生成长图…');
    try{
      const file=await png(pagesFor(data,style,cover,true));
      if(current===version){download(file,data.title+'.png');status('已开始下载长图。');}
    }catch{if(current===version)status('长图生成失败，请选择单日导出或保存 PDF。');}
    finally{if(current===version)$('.tx-save').disabled=false;}
  };
  $('.tx-backup button').onclick=()=>backup(trip);
  $('.tx-print').onclick=()=>{
    status('在打印窗口选择“另存为 PDF”即可保存。');
    root.print();
  };
  // Print normal-flow copies: modal top-layer sizing would clip multi-page jobs.
  const print=document.createElement('div');print.id='tx-paper';print.hidden=true;
  root.addEventListener('beforeprint',()=>{
    if(!dialog.open)return;
    print.replaceChildren(...pages.map(p=>p.cloneNode(true)));
    const shade=print.querySelector('#tx-shade');
    if(shade){
      shade.id='tx-print-shade';
      print.querySelector('[fill="url(#tx-shade)"]').setAttribute('fill','url(#tx-print-shade)');
    }
    document.body.append(print);
  });
  root.addEventListener('afterprint',()=>{print.remove();print.replaceChildren();});
  root.RoamTripExport=Object.freeze({exportTrip});
})(window);
