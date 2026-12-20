/* One local catalogue entry shared by selection, library and day cards. */
(function(root){
  'use strict';
  const labels={town:'古镇街巷',culture:'人文',photo:'摄影',food:'美食',nature:'自然',highland:'高海拔',dedicated:'建议留出整天',hike:'徒步'};
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);n.className=cls;
    if(text)n.textContent=text;
    return n;
  };
  const dialog=el('dialog','spot-sheet');
  dialog.setAttribute('aria-labelledby','spot-sheet-title');
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  document.body.append(dialog);
  function link(title,href){
    const a=el('a','',title);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
  }
  function show(s,action){
    const body=el('div','spot-sheet-body'),photo=root.RoamAttractionPhotos?.[s.id];
    const close=el('button','spot-sheet-close','×');
    close.type='button';close.setAttribute('aria-label','关闭景点详情');close.onclick=()=>dialog.close();
    if(photo){
      const figure=el('figure',''),img=el('img','');
      img.src='/'+photo.src;img.alt=photo.subject||s.name;
      img.onerror=()=>figure.remove();
      const credit=el('figcaption',''),by=[photo.author,photo.license].filter(Boolean).join(' · ');
      if(photo.source)credit.append(link(by+' ↗',photo.source));else credit.textContent=by;
      figure.append(img,credit);body.append(figure);
    }
    const copy=el('section','spot-sheet-info'),title=el('h2','',s.name),tags=el('div','spot-tags');
    title.id='spot-sheet-title';
    for(const k of s.kind)if(labels[k])tags.append(el('span','',labels[k]));
    copy.append(el('p','spot-sheet-area',s.zone),title,tags,el('p','spot-intro',s.intro));
    if(s.estimate){
      const {min,max}=s.estimate;
      copy.append(el('p','spot-duration','建议游览 '+min+'–'+max+' 分钟'),el('small','','行程编排参考，不含交通时间。'));
    }
    const note=s.caution||s.stayNote?.split(/[；;]/)[0];
    if(note&&note!==s.zone&&note!==s.intro)copy.append(el('p','spot-advice',note));
    const verify=el('p','spot-verify','出发前请核对开放时间与预约要求。');
    if(/^https?:/.test(s.source))verify.append(' ',link('查看相关资料 ↗',s.source));
    copy.append(verify);
    if(action){
      const apply=el('button','spot-sheet-apply',action.label);
      apply.type='button';apply.onclick=()=>{dialog.close();action.run();};copy.append(apply);
    }
    body.append(copy,close);dialog.replaceChildren(body);
    dialog.showModal();dialog.scrollTop=0;
  }
  function button(s,action){
    const b=el('button','spot-more','详情');
    b.type='button';b.setAttribute('aria-label','查看'+s.name+'详情');
    b.addEventListener('click',e=>{e.stopPropagation();show(s,action?.());});
    return b;
  }
  root.RoamSpotDetails=Object.freeze({button});
})(window);
