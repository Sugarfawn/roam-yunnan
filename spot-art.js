/* Original, non-geographic travel illustrations. Never reuse a neighbouring POI's photograph. */
(function(root){
  'use strict';
  const scenes={
    'dali-longkan':'pier','dali-panxi':'bend','dali-wase':'shore',
    'dali-ideal':'terraces','dali-fengyangyi':'village','dali-jizhao':'garden',
    'dali-canger':'road','lijiang-yunshanping':'spruce','banna-mengyuan':'forest'
  };
  const cache=new Map();
  function illustration(spot){
    const scene=scenes[spot.id]||({banna:'forest',meili:'spruce',yulong:'spruce',shangri:'spruce'})[spot.area]||'shore';
    if(cache.has(scene))return cache.get(scene);
    const mountain=scene==='spruce',forest=scene==='forest',sunset=['pier','garden','village'].includes(scene);
    const sky=sunset?'#e99b78':forest?'#85bba0':'#68aec2',light=sunset?'#ffe09c':'#fff1c3';
    const path=(fill,d)=>'<path fill="'+fill+'" d="'+d+'"/>';
    const disc=(x,y,r,fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
    const at=(x,y,k,art)=>'<g transform="translate('+x+' '+y+') scale('+k+')">'+art+'</g>';
    const ink='#164849',pine=path(ink,'M-3 0V-20H-26L-12-42H-22L-9-61H-17L0-98L17-61H9L22-42H12L26-20H3V0Z');
    const green=path('#2c6962','M-4 0L-2-69H4L3 0Z')+disc(-10,-53,22,'#326d59')+disc(11,-57,20,'#377867')+disc(1,-77,21,'#548353')+disc(-10,-81,10,'#9dad5e');
    const home=path('#fff2cf','M-32 0V-40H32V0Z')+path('#c48556','M8-39H32V0H8Z')+
      path('#204754','M-48-56Q-28-45-19-64H19Q28-45 48-56L31-35H-31Z')+
      path('#38616a','M-21-24H-7V0H-21ZM16-27H25V-15H16Z');
    let svg='<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320">'+
      '<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="'+sky+'"/><stop offset="1" stop-color="'+light+'"/></linearGradient>'+
      '<linearGradient id="lake" x2="0" y2="1"><stop stop-color="#a2d7cb"/><stop offset="1" stop-color="#297784"/></linearGradient></defs>'+
      path('url(#sky)','M0 0H480V205H0Z')+disc(mountain?312:267,91,39,'#fff4c4')+
      path('#fff6dc','M50 88Q89 83 108 83Q121 68 145 82L202 88ZM335 59L378 54Q390 42 403 54L459 59Z')+
      path(sunset?'#aa8880':'#6896a5','M0 125L72 79L107 96L142 72L175 95L213 52L256 116L301 101L360 130L414 88L480 116V198H0Z');
    if(mountain)svg+=path('#fefbe9','M119 89L142 72L175 95L213 52L256 116L226 93L218 102L207 81L175 110L140 85Z');
    svg+=path('#487d80','M0 110Q69 109 121 144L159 123L220 145L286 129L329 145L381 127L480 90V190H0Z')+
      path('#266064','M0 140Q75 137 157 166T370 162L480 118V204H0Z')+
      path('url(#lake)','M0 181H480V320H0Z');
    for(let i=0;i<36;i++)svg+=path(i%3?'#c4e1cb':'#ffebbc','M'+((i*83)%473)+' '+(186+i*13%123)+'l'+(8+i*7%50)+' 1-12 1Z');
    if(scene==='pier'){
      svg+=path('#774e3d','M210 211H270L377 320H103Z')+path('#c08055','M213 211H267L353 320H127Z');
      for(let i=0;i<8;i++)svg+=path('#83563b','M'+(211-i*i*1.53)+' '+(214+i*i*2)+'h'+(58+i*i*3.06)+'v2h-'+(58+i*i*3.06)+'Z');
      for(const x of [170,305])svg+=at(x,269,1,path(ink,'M-5 0V-59H5V0Z')+disc(0,-59,5,'#e3ba83'));
      svg+=at(102,247,1.93,green)+at(388,231,1.18,green);
    }else if(scene==='bend'||scene==='road'){
      svg+=path('#8fa851','M0 184Q110 207 253 207Q212 256 480 278V320H0Z')+
        path('#f7deac',scene==='bend'?'M0 320C35 231 332 260 206 198C416 256 152 261 195 320Z':'M119 320L230 179H246L370 320Z');
      if(scene==='road')svg+=path('#ba8659','M235 320L238 191L246 320Z');
      for(let i=0;i<6;i++)svg+=at(177-i*28,200+i*16,.48+i*.27,green);
      svg+=at(373,274,1.6,green);
    }else if(scene==='terraces'){
      svg+=path('#d19b66','M20 320L188 222L480 153V320Z');
      for(let i=0;i<5;i++)svg+=at(80+i*63,270-i*27,1,path('#fff5d7','M-54 60V-72H54V60Z')+path('#e3aa75','M31 60V-72H54V60Z')+path('#376676','M-30 0V-30A18 18 0 0 1 6-30V0Z'));
      svg+=path('#f1cf96','M0 320L205 271L312 240L480 217V320Z')+at(94,285,1.42,green)+at(388,275,1.62,green);
    }else if(mountain||forest){
      svg+=path('#9eaf61','M0 167Q111 181 233 220T480 168V320H0Z')+path('#548454','M0 210Q210 271 480 198V320H0Z')+
        path('#efd298','M194 320Q166 272 252 262T244 213Q366 255 275 271T264 320Z');
      if(forest)svg+=path('#164849','M0 0H480V90Q300 30 252 130Q132 65 0 176Z')+path('#316959','M0 0H480V55Q338 12 263 84Q119 24 0 121Z');
      for(let i=0;i<8;i++)svg+=at(181-i*27,226+i*13,.52+i*.32,forest?green:pine)+at(327+i*24,215+i*14,.61+i*.32,forest?green:pine);
    }else{
      svg+=path('#648862','M0 190Q179 164 355 185L438 213H0Z');
      for(let i=0;i<5;i++)svg+=at(62+i*70,191+(i%2)*6,.75+i*.1,i===2?green:home);
      if(scene!=='shore')svg+=path('#b7ac67','M0 210H480V320H0Z')+path('#ffe0a6','M212 210H234L356 320H115Z')+
        at(99,264,1.52,green)+at(364,262,1.53,scene==='garden'?green:home);
      if(scene==='garden')for(let i=0;i<20;i++)svg+=disc(i*57%480,280+i*17%40,5+i%7,i%2?'#e57957':'#eec869');
    }
    svg+=path(ink,'M193 102q9-4 17 3q6-11 17-10q-12 4-16 16q-8-7-18-9M231 83q6-3 11 2q6-8 13-7q-9 4-12 12q-5-5-12-7')+'</svg>';
    const uri='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    cache.set(scene,uri);return uri;
  }
  function image(spot,{lazy=false,onArt}={}){
    const img=document.createElement('img'),photo=root.RoamAttractionPhotos?.[spot.id];
    img.decoding='async';img.draggable=false;
    if(lazy)img.loading='lazy';
    function draw(){
      img.onerror=null;img.dataset.art='illustration';
      img.alt=spot.name+' · 主题插画';img.title=img.alt;
      img.src=illustration(spot);onArt?.();
    }
    if(!photo)draw();
    else{
      img.alt=photo.subject||spot.name;
      img.title=img.alt+' · '+photo.author+' · '+photo.license;
      img.onerror=draw;img.src='/'+photo.src;
    }
    return img;
  }
  function credit(photo,cls=''){
    const tag=document.createElement('small');tag.className=cls;
    if(!photo){tag.textContent='主题插画';return tag;}
    for(const [label,url] of [[photo.author,photo.source],[photo.license,photo.licenseUrl]]){
      const a=document.createElement('a');a.textContent=label;a.href=url.replace(/^http:/,'https:');
      a.target='_blank';a.rel='noopener noreferrer';a.style.color='inherit';
      if(tag.childNodes.length)tag.append(' · ');
      a.title=label===photo.author?'查看摄影原作':'查看图片许可';
      tag.append(a);
    }
    return tag;
  }
  root.RoamSpotArt=Object.freeze({image,credit});
})(window);
