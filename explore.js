(function(){
  'use strict';
  const {items,get}=window.RoamDestinations,config=window.RoamAtlasConfig,$=selector=>document.querySelector(selector),svg=$('#province-map');
  const NS='http://www.w3.org/2000/svg',reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const regionSettings=new Map(config.regions.map(region=>[region.adcode,region]));
  let selected=get(new URLSearchParams(location.search).get('place'))||items[0],renderVersion=0,geometry=null,regionNames=new Map();
  const element=(tag,attributes={},text)=>{const node=document.createElementNS(NS,tag);Object.entries(attributes).forEach(([key,value])=>node.setAttribute(key,value));if(text!==undefined)node.textContent=text;return node;};
  const labelWidth=text=>Math.max(84,text.length*13+26);
  const regionPlaces=code=>items.filter(place=>place.prefectureAdcode===Number(code));
  function announce(message){$('#atlas-message').textContent=message;}
  const finder=$('.atlas-lookup'),query=$('#atlas-query'),options=$('#atlas-options');
  const shortcuts=$('.atlas-shortcuts');
  const catalogue=place=>window.RoamAttractions?.byRegion[place.id]||[];
  const planUrl=place=>'/explore/yunnan/planner/?place='+place.id+'&view=edit';
  let matches=[],cursor=0;
  for(const id of ['kunming','erhai','yulong','shangri','banna']){
    const place=get(id),b=document.createElement('button');
    b.type='button';b.textContent=place.city;b.dataset.destination=id;
    b.addEventListener('click',()=>select(id));shortcuts.append(b);
  }
  function closeList(){
    options.hidden=true;query.setAttribute('aria-expanded','false');
    query.removeAttribute('aria-activedescendant');
  }
  function mark(index){
    if(!matches.length)return;
    cursor=(index+matches.length)%matches.length;
    for(const [i,row] of [...options.children].entries())row.setAttribute('aria-selected',String(i===cursor));
    const active=options.children[cursor];
    query.setAttribute('aria-activedescendant',active.id);active.scrollIntoView({block:'nearest'});
  }
  function accept(index){
    const result=matches[index];if(!result)return;
    query.value='';closeList();
    const {place,spot}=result;
    select(place.id);
    if(spot)location.assign(place.detailUrl+'&spot='+encodeURIComponent(spot.id));
  }
  function lookup(){
    const term=query.value.toLowerCase().trim().replace(/市$|自治州$/,'');
    matches=items.filter(p=>[p.city,p.shortName,p.region,p.english,regionSettings.get(p.prefectureAdcode)?.shortName,...(p.highlights||[])]
      .some(name=>name&&name.toLowerCase().includes(term))).map(place=>({place}));
    if(term){
      const spots=items.flatMap(place=>catalogue(place)
        .filter(spot=>spot.name.toLowerCase().includes(term))
        .map(spot=>({place,spot})));
      const exactCity=matches.some(({place})=>[place.city,place.shortName].includes(term));
      matches=exactCity?matches.concat(spots):spots.concat(matches);
    }
    options.replaceChildren();
    matches.forEach(({place:p,spot},i)=>{
      const row=document.createElement('div'),detail=document.createElement('small');
      row.setAttribute('role','option');row.id=spot?'spot-'+spot.id:'dest-'+p.id;
      row.textContent=spot?spot.name:p.city;
      detail.textContent=spot?p.city+' · 攻略 ↗':p.city===p.shortName?p.category:p.shortName;
      row.append(detail);
      row.addEventListener('mousedown',e=>e.preventDefault());
      row.addEventListener('click',()=>accept(i));
      options.append(row);
    });
    if(!matches.length){options.textContent='未找到结果，试试“大理”或“喜洲”。';query.removeAttribute('aria-activedescendant');}
    options.hidden=false;query.setAttribute('aria-expanded','true');mark(0);
  }
  query.addEventListener('input',lookup);query.addEventListener('focus',lookup);
  query.addEventListener('click',()=>{if(options.hidden)lookup();});
  query.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();closeList();}
    if(e.key==='Enter'&&!options.hidden){e.preventDefault();accept(cursor);}
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault();if(options.hidden)lookup();else mark(cursor+(e.key==='ArrowDown'?1:-1));
    }
  });
  finder.addEventListener('focusout',e=>{if(!finder.contains(e.relatedTarget))closeList();});
  document.addEventListener('pointerdown',e=>{if(!finder.contains(e.target))closeList();});
  function syncSelection(){
    for(const b of shortcuts.children)b.setAttribute('aria-pressed',String(b.dataset.destination===selected.id));
    svg.querySelectorAll('[data-place]').forEach(node=>{const active=node.dataset.place===selected.id;node.classList.toggle('is-active',active);node.setAttribute('aria-pressed',String(active));});
    svg.querySelectorAll('.atlas-region').forEach(node=>{const active=Number(node.dataset.adcode)===selected.prefectureAdcode;node.classList.toggle('is-selected',active);node.setAttribute('aria-pressed',String(active));});
    svg.querySelectorAll('.prefecture-label').forEach(node=>node.classList.toggle('is-selected',Number(node.dataset.adcode)===selected.prefectureAdcode));
    $('#map-selected-name').textContent=selected.shortName;
    const guide=$('#atlas-guide'),count=catalogue(selected).length;
    guide.hidden=!count;
    guide.href=selected.detailUrl;
    guide.textContent='查看 '+count+' 处景点 ↗';
    $('#explore-place').href=planUrl(selected);
    $('#explore-place').firstChild.textContent='规划这趟旅行 ';
  }
  const comparison=$('#atlas-comparison'),pair=comparison.querySelector('.compare-pair');
  const pickers=['左侧目的地','右侧目的地'].map(label=>{
    const column=document.createElement('section'),picker=document.createElement('select');
    picker.setAttribute('aria-label',label);
    for(const place of items){
      picker.add(new Option(place.city===place.shortName?place.city:place.city+' · '+place.shortName,place.id));
    }
    column.append(picker,document.createElement('div'));pair.append(column);
    picker.addEventListener('change',compare);
    return picker;
  });
  const featuredSpots={
    erhai:['dali-old-city','dali-xizhou','dali-longkan'],
    yulong:['lijiang-old-city','lijiang-baisha','lijiang-yulong-mountain']
  };
  function compare(){
    pickers.forEach((picker,i)=>{
      for(const option of picker.options)option.disabled=option.value===pickers[1-i].value;
      const place=get(picker.value),spots=catalogue(place),body=picker.nextElementSibling;
      body.replaceChildren();
      const add=(tag,text)=>{
        const node=document.createElement(tag);node.textContent=text;body.append(node);return node;
      };
      if(place.hasPhoto){
        const photo=add('img','');photo.alt=place.subject||place.shortName;
        photo.src='/'+place.background;photo.style.objectPosition=place.position||'center';
        const credit=add('a','摄影 / '+place.author+' ↗');
        credit.href=place.source;credit.target='_blank';credit.rel='noopener noreferrer';
      }
      add('h3',place.category);
      add('p',place.introduction);
      add('strong','代表景点');
      const featured=featuredSpots[place.id];
      const examples=featured?spots.filter(spot=>featured.includes(spot.id)):spots.slice(0,3);
      add('p',(examples.length?examples.map(s=>s.name):place.highlights).join(' · '));
      const actions=add('footer','');
      const link=document.createElement('a');
      link.href=spots.length?place.detailUrl:place.mapUrl;
      link.textContent=spots.length?'查看 '+spots.length+' 处景点':'在地图查看';
      if(!spots.length)link.onclick=e=>{e.preventDefault();comparison.close();select(place.id);};
      const plan=document.createElement('a');plan.href=planUrl(place);plan.textContent='去规划 ↗';
      actions.append(link,plan);
    });
  }
  $('#atlas-compare').addEventListener('click',()=>{
    pickers[0].value=selected.id;
    pickers[1].value=selected.id==='erhai'?'yulong':'erhai';
    compare();comparison.showModal();
  });
  function updatePanel(place){
    const image=$('#selected-image'),backdrop=$('.atlas-background'),credit=$('#selected-source');
    backdrop.classList.toggle('is-placeholder',!place.hasPhoto);
    if(place.hasPhoto){image.src='/'+place.background;image.alt='';image.style.objectPosition=place.position||'50% 50%';credit.hidden=false;$('#selected-author').textContent=place.author;credit.href=place.source;}
    else credit.hidden=true;
    $('#selected-category').textContent=place.category;
    const variants=regionPlaces(place.prefectureAdcode);
    let switcher=$('.atlas-switch');
    if(!switcher){switcher=document.createElement('div');switcher.className='atlas-switch';$('#selected-introduction').after(switcher);}
    switcher.replaceChildren();
    if(variants.length>1)for(const other of variants){
      if(other===place)continue;
      const b=document.createElement('button');b.type='button';b.textContent='同在迪庆 · '+other.city+' '+other.shortName+' →';
      b.addEventListener('click',()=>select(other.id));switcher.append(b);
    }
    $('#selected-region').textContent=place.region;
    $('#selected-name').textContent=place.shortName;$('#selected-english').textContent=place.english;$('#selected-introduction').textContent=place.introduction;
    let tags=$('#selected-highlights');if(!tags){tags=document.createElement('div');tags.id='selected-highlights';tags.className='atlas-region-highlights';$('#selected-introduction').after(tags);}
    tags.replaceChildren(...(place.hasCatalogue?[]:place.highlights||[]).map(text=>{const span=document.createElement('span');span.textContent=text;return span;}));
    if(place.hasPhoto)$('#selected-image').alt=place.subject||place.shortName+'实景';
    $('#selection-status').textContent='当前探索：'+place.shortName+'，'+place.region;
    announce((regionNames.get(place.prefectureAdcode)||place.region)+' · 点击地图标记切换风景');
  }
  async function select(id,updateUrl=true){
    const place=get(id);if(!place)return;selected=place;const version=++renderVersion;syncSelection();
    if(updateUrl){const url=new URL(location.href);url.searchParams.set('place',place.id);history.replaceState(null,'',url);}
    const backdrop=$('.atlas-background');
    updatePanel(place);
    backdrop.classList.add('is-changing');
    if(place.hasPhoto){try{await $('#selected-image').decode();}catch{if(version===renderVersion)announce('摄影资源暂时未能加载，请刷新重试。');}}
    if(version!==renderVersion)return;
    backdrop.classList.remove('is-changing');
  }
  function chooseRegion(code){
    const places=regionPlaces(code),name=regionNames.get(Number(code))||'此地区';
    if(!places.length){announce(name+' · 规划入口准备中。');return;}
    const place=places.includes(selected)?selected:places[0];select(place.id);announce(name+' · '+places.length+' 处风景可探索');
  }
  function renderMap(province,regions){
    const {width,height,padding}=config.projection;geometry=window.RoamGeometry.create(province,width,height,padding);
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.querySelectorAll('.map-generated').forEach(node=>node.remove());
    const defs=element('defs',{class:'map-generated'}),clip=element('clipPath',{id:'province-clip'});
    geometry.features.forEach(feature=>clip.append(element('path',{d:geometry.path(feature.geometry)})));defs.append(clip);svg.append(defs);
    const base=element('g',{class:'map-generated','aria-hidden':'true'});
    geometry.features.forEach(feature=>base.append(element('path',{class:'province-shape',d:geometry.path(feature.geometry),'fill-rule':'evenodd'})));svg.append(base);
    regionNames=new Map();
    if(regions){
      const layer=element('g',{class:'map-generated prefecture-layer','clip-path':'url(#province-clip)','aria-label':'云南各州、市行政分区'});
      const labels=element('g',{class:'map-generated prefecture-labels','aria-hidden':'true'});
      for(const feature of regions.features){
        const code=Number(feature.properties.adcode),name=feature.properties.name,setting=regionSettings.get(code)||{shortName:name},places=regionPlaces(code);regionNames.set(code,name);
        const region=element('path',{class:'atlas-region has-destinations','data-adcode':code,d:geometry.path(feature.geometry),'fill-rule':'evenodd',role:'button',tabindex:'0','aria-label':'选择'+name+'作为旅行目的地','aria-pressed':'false'});
        region.append(element('title',{},name));region.addEventListener('click',()=>chooseRegion(code));
        region.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();chooseRegion(code);}});
        const highlight=on=>svg.querySelector('.prefecture-label[data-adcode="'+code+'"]')?.classList.toggle('is-hovered',on);
        const hover=()=>{highlight(true);announce(name+' · 点击选择并继续规划');};
        region.addEventListener('mouseleave',()=>highlight(false));
        region.addEventListener('blur',()=>highlight(false));
        region.addEventListener('mouseenter',hover);region.addEventListener('focus',hover);layer.append(region);
        const coordinate=feature.properties.centroid||feature.properties.center;
        if(Array.isArray(coordinate)){
          const [x,y]=geometry.project(coordinate),[dx,dy]=setting.labelOffset||[0,0];
          labels.append(element('text',{class:'prefecture-label','data-adcode':code,x:(x+dx).toFixed(2),y:(y+dy).toFixed(2),'text-anchor':'middle','dominant-baseline':'central'},setting.shortName));
        }
      }
      svg.append(layer,labels);
    }
    const outline=element('g',{class:'map-generated province-outline-layer','aria-hidden':'true'});
    geometry.features.forEach(feature=>outline.append(element('path',{class:'province-outline',d:geometry.path(feature.geometry),'fill-rule':'evenodd'})));svg.append(outline);
    const markers=element('g',{class:'map-generated map-markers'});
    for(const place of items.filter(item=>Array.isArray(item.coordinates))){
      const [x,y]=geometry.project(place.coordinates),[dx,dy]=place.labelOffset||[40,0];
      const marker=element('g',{class:'map-marker',role:'button',tabindex:'0','data-place':place.id,'data-lng':place.coordinates[0],'data-lat':place.coordinates[1],transform:`translate(${x.toFixed(3)},${y.toFixed(3)})`,'aria-label':place.shortName+'，'+place.region,'aria-pressed':'false'});
      marker.append(element('title',{},place.shortName+' · '+place.region),element('circle',{r:30,class:'marker-target'}),element('circle',{r:28,class:'marker-breath'}),element('circle',{r:17,class:'marker-border'}),element('circle',{r:4,class:'marker-dot'}));
      const textX=dx<0?dx+labelWidth(place.shortName):dx;
      const tooltip=element('g',{class:'marker-tooltip',transform:`translate(${dx},${dy-15})`});tooltip.append(element('rect',{x:-9,y:-8,width:labelWidth(place.shortName),height:29,rx:3}),element('text',{x:3,y:11},place.shortName));
      const connector=element('path',{class:'marker-connector',d:`M${dx<0?-19:19},0 L${dx<0?-30:30},${dy} L${textX},${dy}`});marker.insertBefore(connector,marker.firstChild);marker.append(tooltip);
      marker.addEventListener('click',()=>select(place.id));
      marker.addEventListener('keydown',event=>{
        if(event.key==='Enter'||event.key===' '){event.preventDefault();select(place.id);}
        if(['ArrowDown','ArrowRight','ArrowUp','ArrowLeft'].includes(event.key)){event.preventDefault();const direction=['ArrowDown','ArrowRight'].includes(event.key)?1:-1,next=items[(items.indexOf(place)+direction+items.length)%items.length];svg.querySelector('[data-place="'+next.id+'"]').focus();select(next.id);}
      });markers.append(marker);
    }
    // Administrative regions are the single selectable map layer.
    markers.replaceChildren();svg.append(markers);syncSelection();announce((regionNames.get(selected.prefectureAdcode)||selected.region)+' · 点击州、市板块选择目的地');
  }
  async function loadMap(){
    const status=$('#map-status');status.hidden=false;status.textContent='正在展开云南…';$('#retry-region-boundaries').hidden=true;
    const fetchData=async url=>{const response=await fetch(url);if(!response.ok)throw Error('Boundary unavailable');return response.json();};
    const result=await Promise.allSettled([fetchData(config.provinceURL),fetchData(config.regionsURL)]);
    try{
      if(result[0].status!=='fulfilled')throw Error('Province boundary unavailable');const province=result[0].value;
      if(province.features?.[0]?.properties?.adcode!==530000)throw Error('Unexpected province');
      let regions=result[1].status==='fulfilled'?result[1].value:null;
      if(!Array.isArray(regions?.features)||!regions.features.length||regions.features.some(feature=>!String(feature.properties?.adcode).startsWith('53')))regions=null;
      renderMap(province,regions);status.hidden=true;
      if(!regions){$('#retry-region-boundaries').hidden=false;announce('州、市边界暂未加载，可通过搜索选择目的地。');}
    }catch{status.textContent='地图暂未加载。';const retry=document.createElement('button');retry.type='button';retry.textContent='重试';retry.addEventListener('click',loadMap);status.append(retry);}
  }
  $('#retry-region-boundaries').addEventListener('click',loadMap);$('#map-source-button').addEventListener('click',()=>$('#open-sources').click());
  window.addEventListener('popstate',()=>select(new URLSearchParams(location.search).get('place')||items[0].id,false));
  updatePanel(selected);syncSelection();loadMap();
})();
