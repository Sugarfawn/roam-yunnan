/* Confirmed local attraction photographs, shared by guides and itinerary results.
   Only actual photographs belong here. The interface labels illustrations separately. */
(function () {
  'use strict';
  window.RoamAttractionPhotos = Object.freeze({
    // Original guide screenshots remain in assets/dali-references with their
    // provenance notes. Only publish photographs with a documented licence.
    'dali-xiaoputuo':Object.freeze({
      id:'dali-xiaoputuo',name:'小普陀',subject:'洱海小普陀岛与楼阁',src:'assets/attractions/dali-xiaoputuo.jpg',
      author:'Kcx36',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
      source:'https://commons.wikimedia.org/wiki/File:小普陀_3.jpg',processedDimensions:[1440,1080],
      cropNote:'原图未修改，卡片按窗口取景。',record:'/assets/attractions/CREDITS.md'
    }),
    'dali-wenbi':Object.freeze({
      id:'dali-wenbi',name:'文笔村',subject:'文笔村入口牌楼',src:'assets/attractions/dali-wenbi.jpg',
      author:'Kcx36',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
      source:'https://commons.wikimedia.org/wiki/File:云南省大理海东镇文笔村.jpg',processedDimensions:[1280,720],
      cropNote:'采用 Wikimedia Commons 的 1280 像素版本，卡片按窗口取景。',record:'/assets/attractions/CREDITS.md'
    }),
    'dali-wuhua':Object.freeze({id:'dali-wuhua',name:'五华楼',subject:'大理五华楼',src:'assets/dali-references/dali-wuhua.webp',author:'David Stanley',license:'CC BY 2.0',licenseUrl:'https://creativecommons.org/licenses/by/2.0/',source:'https://commons.wikimedia.org/wiki/File:Wuhua_Tower_(48570460141).jpg',record:'/assets/dali-references/CREDITS.md',cropNote:'裁切为3:2并转换WebP，未调色。'}),
    ...window.DaliAttractionPhotos,
    ...window.AdditionalAttractionPhotos,
    'lijiang-old-city': Object.freeze({
      id:'lijiang-old-city', name:'丽江古城', src:'assets/oldtown.webp',
      author:'chensiyuan', license:'CC BY-SA 4.0',
      licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/',
      source:'https://commons.wikimedia.org/wiki/File:1_lijiang_old_town_2012.jpg',
      processedDimensions:[1920,630],
      cropNote:'复用项目已有宽幅版本；卡片以 cover 取景，放大可查看整幅照片。',
      record:'/PHOTO-CREDITS.md'
    })
  });
})();
