'use strict';
const uiVersion=14;
const $=id=>document.getElementById(id);
const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:2});
const fmt=v=>money.format(v);
const time=v=>v?new Date(v).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'})+' МСК':'';
const choice=name=>document.querySelector('input[name="'+name+'"]:checked')?.value;
const checks=name=>[...document.querySelectorAll('input[name="'+name+'"]:checked')].map(e=>e.value);
const chainList=()=>choice('chain')==='compare'?['pyat','vkus']:[choice('chain')];
const canonical=s=>String(s??'').trim().toLowerCase().replace(/ё/g,'е').replace(/[,.\s]+/g,' ');
const alertBox=(s)=>'<p class="notice">'+h(s)+'</p>';
const link=(url,caption)=>'<a target="_blank" rel="noopener noreferrer" href="'+h(url)+'">'+h(caption)+' ↗</a>';
const osmUrl=(p)=>'https://www.openstreetmap.org/?mlat='+p.lat+'&mlon='+p.lon+'#map=17/'+p.lat+'/'+p.lon;
const mapSearch=(chain,addr)=>'https://yandex.ru/maps/213/moscow/search/'+encodeURIComponent(config.stores[chain].name+' '+(addr||'Москва'))+'/';
let config,places=[],points=[],selected={},catalogs={},observed=[],offersByChain={},lastPlans={};
let center=null, mapOpen=false,mapFocus='';
const mealEdits=new Map();let planChains=[],mealChanged=false,activeChain=null;
const mealKey=(chain,d,meal)=>chain+'-'+d+'-'+meal;
const mealEdit=(key)=>{if(!mealEdits.has(key))mealEdits.set(key,{open:false,meat:false,mild:false,dairy:'any',seen:[],note:''});return mealEdits.get(key);};
const recentMenus=Object.create(null);
let lastRecent=Object.create(null);
let lookupRevision=0,planRevision=0,inPlan=false,lastRequest=null,lastSig='',autoBusy=false,catalogPoll=null,pendingRefresh=false;
try{observed=JSON.parse(localStorage.getItem('menuryadom-observed-v1')??'[]');if(!Array.isArray(observed))observed=[];}catch{}
function persist(){
  observed=observed.filter(x=>x&&typeof x.scope==='string'&&typeof x.key==='string'&&Date.now()-Date.parse(x.time)<12*3600e3).slice(-200);
  try{localStorage.setItem('menuryadom-observed-v1',JSON.stringify(observed));}catch{}
}
async function api(route,body){
  const opts=body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)};
  let res;try{res=await fetch('/api/'+route,{...opts,cache:'no-store',signal:AbortSignal.timeout(route==='nearby'?55000:route==='locate'?36000:12000)});}catch(e){throw Error(e.name==='TimeoutError'?'Запрос занял слишком много времени. Попробуй ещё раз.':'Нет связи с приложением. Проверь окно Start.cmd.');}
  let ans;try{ans=await res.json();}catch{throw Error('Программа ответила в другом формате. Открой адрес из окна Start.cmd.');}
  if(!res.ok)throw Error(ans.error??'Не удалось выполнить запрос.');return ans;
}
function pills(obj,name,checked=[]){return Object.entries(obj).map(([v,l])=>'<label><input type="checkbox" name="'+h(name)+'" value="'+h(v)+'" '+(checked.includes(v)?'checked':'')+'><span>'+h(l)+'</span></label>').join('');}
function options(obj){return Object.entries(obj).map(([v,l])=>'<option value="'+h(v)+'">'+h(l)+'</option>').join('');}
function scope(chain){
  const addr=$('address').value.trim(), id=selected[chain];
  if($('locationMode').value==='exact'&&addr.length>=3)return chain+'|текст:'+canonical(addr);
  return id?chain+'|osm:'+id:'';
}
function placeLabel(chain){
  if($('locationMode').value==='exact'&&scope(chain))return $('address').value.trim()+' (указано вручную)';
  const p=points.find(p=>p.id===selected[chain]&&p.chain===chain);
  return p?(p.address||'Точка OpenStreetMap · '+p.lat.toFixed(5)+', '+p.lon.toFixed(5)):'Точка не выбрана';
}
function linkFor(chain,key){return config.productReferences?.[chain]?.[key]?.url??config.stores[chain].catalog;}
function mapLinks(){
  $('mapLinks').innerHTML=chainList().map(c=>link(mapSearch(c,$('address').value.trim()),config.stores[c].name+' на карте')).join('')+
    ($('locationMode').value==='exact'?link('https://vkusvill.ru/shops/','Официальная карта ВкусВилла'):'');
}
function invalidate(){
  planRevision++;lastRequest=null;
  if(Object.keys(lastPlans).length)$('formNote').textContent='Настройки изменились. Собери меню заново.';
}
function resetPlace(){
  places=[];points=[];selected={};center=null;mapOpen=false;lookupRevision++;
  $('locationResult').replaceChildren();drawMap();renderManual();mapLinks();
}
function renderManual(reset=false){
  const chain=$('manualChain').value||chainList()[0], k=$('manualItem').value||'eggs', key=scope(chain);
  const a=config.ingredient[k];if(!a)return;
  $('manualScope').textContent=key?'Точка: '+placeLabel(chain):'Чтобы сохранить отметку, выбери найденную точку или введи точный адрес магазина.';
  const old=observed.filter(x=>x.scope===key&&x.key===k&&Date.now()-Date.parse(x.time)<12*3600e3).at(-1);
  $('productLink').href=linkFor(chain,k);
  $('productLink').textContent=(config.productReferences?.[chain]?.[k]?.label??'Открыть каталог')+' ↗';
  if(reset){
    $('manualPack').value=old?.pack??catalogs[chain]?.offers?.[k]?.pack??a[chain==='vkus'?4:2];
    $('manualPrice').value=old?.price??'';
    $('manualAvailable').value=old?.available===false?'no':old?.available===null?'unknown':'yes';
  }
  $('manualPack').previousSibling.textContent='Упаковка, '+a[1];
  $('manualSave').disabled=!key;
  $('csvImport').disabled=!key;
}
function saveRows(rows){
  const chain=$('manualChain').value,k=scope(chain);
  if(!k)throw Error('Сначала выбери точку или введи адрес магазина.');
  const now=new Date().toISOString();
  for(const x of rows){
    if(!Object.hasOwn(config.ingredient,x.key))throw Error('Неизвестный код: '+x.key);
    if(!['no','yes','unknown'].includes(x.available))throw Error('Статус должен быть yes, no или unknown.');
    if(x.available!=='no'&&(!Number.isFinite(x.pack)||x.pack<1||x.pack>100000||
      !Number.isFinite(x.price)||x.price<.01||x.price>100000||
      (config.ingredient[x.key][1]==='шт'&&!Number.isInteger(x.pack))))throw Error('Некорректная упаковка или цена: '+config.ingredient[x.key][0]);
  }
  for(const x of rows){
    observed=observed.filter(z=>z.scope!==k||z.key!==x.key);
    observed.push({...x,scope:k,time:now,available:x.available==='no'?false:x.available==='yes'?true:null});
  }
  persist();renderSources();invalidate();$('manualNote').textContent='Сохранено позиций: '+rows.length+'. Пересобери меню.';
}
function drawMap(){
  const elm=$('mapPanel');elm.hidden=!center;
  if(!center){elm.replaceChildren();return;}
  const p=points.find(q=>q.chain===mapFocus&&q.id===selected[q.chain]&&chainList().includes(q.chain))??points.find(q=>q.id===selected[q.chain]&&chainList().includes(q.chain))??center;
  const lat=p.lat,lon=p.lon,r=Number($('radius').value),dx=Math.max(.006,r/62000),dy=Math.max(.004,r/112000);
  const src='https://www.openstreetmap.org/export/embed.html?bbox='+[lon-dx,lat-dy,lon+dx,lat+dy].map(n=>n.toFixed(5)).join('%2C')+'&amp;layer=mapnik&amp;marker='+lat+'%2C'+lon;
  elm.innerHTML='<button class="button bare" type="button" id="toggleMap">'+(mapOpen?'Свернуть карту':'Показать карту с меткой')+'</button>'+(mapOpen?'<iframe class="embedded-map" title="Карта выбранного района или магазина" loading="lazy" src="'+src+'"></iframe><p class="hint">Метка показывает выбранный магазин или центр поиска.</p>':'');
  $('toggleMap').addEventListener('click',()=>{mapOpen=!mapOpen;drawMap();$('toggleMap').focus();});
}
function renderLocation(){
  const placeBlock=places.length>1||(places.length===1&&(!center||places[0].house&&!places[0].match))?'<label>Найденные адреса<select id="chooseGeo">'+
    '<option value="">Выбери адрес</option>'+places.map((x,i)=>'<option value="'+i+'" '+(x===center?'selected':'')+'>'+h(x.label+(x.match&&x.house?' · совпали улица и дом':''))+'</option>').join('')+'</select></label>':'';
  const pointBlock=points.length?chainList().map(chain=>{
    const stores=points.filter(p=>p.chain===chain);
    if(!stores.length)return '<p>Нет точек «'+h(config.stores[chain].name)+'» в этом радиусе по данным карты.</p>';
    const active=stores.find(p=>p.id===selected[chain]);
    return '<label>'+h(config.stores[chain].name)+'<select class="pointChoice" data-chain="'+chain+'"><option value="">Выбери магазин</option>'+
      stores.map((p,i)=>'<option value="'+h(p.id)+'" '+(p.id===selected[chain]?'selected':'')+'>'+
        h((p.address||'Точка '+(i+1)+' · открой карту')+' · '+p.distance+' м'+(!p.address?' · '+p.lat.toFixed(4)+', '+p.lon.toFixed(4):''))+'</option>').join('')+
      '</select></label>'+(active?'<div class="link-row">'+link(active.map,'Карточка OSM')+link('https://yandex.ru/maps/213/moscow/?ll='+active.lon+'%2C'+active.lat+'&z=18&pt='+active.lon+'%2C'+active.lat+',pm2rdm','Метка в Яндекс Картах')+'</div>':'');
  }).join(''):'';
  $('locationResult').innerHTML=(placeBlock||pointBlock)?'<div class="location-card">'+placeBlock+pointBlock+'</div>':'';
  if($('chooseGeo'))$('chooseGeo').addEventListener('change',e=>{if(e.target.value!=='')near(places[Number(e.target.value)],++lookupRevision);});
  for(const el of document.querySelectorAll('.pointChoice'))el.addEventListener('change',()=>{
    mapFocus=el.dataset.chain;selected[el.dataset.chain]=el.value;invalidate();renderLocation();renderManual(true);drawMap();
  });
}
async function near(place,rev){
  if(!place)return;
  center=place;points=[];selected={};drawMap();
  $('locationResult').innerHTML=alertBox('Ищу магазины вокруг '+place.label+'…');
  try{
    const ans=await api('nearby',{lat:place.lat,lon:place.lon,radius:Number($('radius').value)});
    if(rev!==lookupRevision)return;
    points=ans.stores??[];selected={};
    for(const c of chainList()){const p=points.find(p=>p.chain===c);if(p)selected[c]=p.id;}
    invalidate();renderLocation();renderManual(true);drawMap();
    if(!points.length)$('locationResult').insertAdjacentHTML('beforeend',alertBox('Точки в радиусе не найдены. Увеличь радиус или воспользуйся ссылкой на карту.'));
    else $('locationResult').insertAdjacentHTML('beforeend','<p class="hint">Окрестность: '+h(place.label)+'. '+link(osmUrl(place),'На карте')+' · '+h(time(ans.updatedAt))+'</p>');
  }catch(e){if(rev===lookupRevision){renderLocation();$('locationResult').insertAdjacentHTML('beforeend',alertBox(e.message+' Можно открыть карты по ссылкам ниже.'));}}
}
async function locate(){
  const input=$('address').value.trim();if(input.length<3){$('locationResult').innerHTML=alertBox('Введи адрес или ориентир.');return;}
  if($('locationMode').value==='exact'){
    const rev=++lookupRevision;invalidate();renderManual(true);mapLinks();
    const manual='<p class="location-card">Точка для отметок: <strong>'+h(input)+'</strong>. Онлайн-каталог не подтверждает наличие в магазине.</p>';
    const result=$('locationResult');result.innerHTML=manual+alertBox('Проверяю адрес на карте…');$('locate').disabled=true;
    try{
      const found=await api('locate',{address:input});if(rev!==lookupRevision)return;
      const exact=found.filter(p=>p.match);
      if(exact.length===1){center=exact[0];drawMap();result.innerHTML=manual+'<p class="hint">Адрес на карте: '+h(center.label)+'. Метка показывает дом, не подтверждённый магазин.</p>';}
      else{result.innerHTML=manual+alertBox('Точный дом на карте не подтверждён. Адрес сохранён для ручных отметок; проверь его по ссылке ниже.');}
    }catch{if(rev===lookupRevision)result.innerHTML=manual+alertBox('Карта не ответила. Ручной адрес и ссылки по-прежнему доступны.');}
    finally{$('locate').disabled=false;}
    return;
  }
  const id=++lookupRevision;points=[];selected={};places=[];center=null;drawMap();invalidate();
  $('locate').disabled=true;$('locationResult').innerHTML=alertBox('Ищу адрес в Москве…');
  try{
    const found=await api('locate',{address:input});
    if(id!==lookupRevision)return;
    places=found;
    if(!places.length){$('locationResult').innerHTML=alertBox('Адрес в Москве не найден. Попробуй улицу и дом без названия магазина, название метро или координаты. Есть ссылки на карты ниже.');return;}
    const exact=places.filter(p=>p.match);
    if(exact.length===1||(places.length===1&&!places[0].house&&!/\d[а-яa-z]?$/i.test(input))){await near(exact[0]??places[0],id);return;}
    renderLocation();
    if(!exact.length)$('locationResult').insertAdjacentHTML('beforeend',alertBox('Точное совпадение не подтверждено. Выбери подходящий вариант или открой карты ниже.'));
  }catch(e){if(id===lookupRevision)$('locationResult').innerHTML=alertBox(e.message+' Можно открыть карты по ссылкам ниже.');}
  finally{$('locate').disabled=false;renderManual(true);}
}
function renderSources(){
  $('sourceState').innerHTML='<div class="source-status">'+chainList().map(c=>{
    const a=catalogs[c]??{}, relevant=observed.filter(x=>x.scope===scope(c)&&Date.now()-Date.parse(x.time)<12*3600e3);
    return '<div class="source-item"><strong>'+h(config.stores[c].name)+
      (a.expected?' · '+h(a.checked??0)+'/'+h(a.expected)+' проверок':'')+
      (relevant.length?' · локальных отметок: '+relevant.length:'')+'</strong><p>'+
      h(a.note??'Нет данных каталога.')+(a.finishedAt?' · '+h(time(a.finishedAt)):'')+' '+link(config.stores[c].catalog,'Каталог')+'</p></div>';
  }).join('')+'</div>';
  const pyat=chainList().includes('pyat'), refs=Object.entries(catalogs.pyat?.offers??{}).filter(([,o])=>o.type==='snapshot');
  $('pyatInfo').hidden=!pyat;
  const fmtDate=d=>String(d??'').split('-').reverse().join('.');
  $('pyatPreview').innerHTML=pyat&&refs.length?'<p><strong>Базовые продукты · «Пятёрочка»</strong></p><p class="hint">Срез каталога от '+h(fmtDate(refs[0][1].verifiedOn))+'; без привязки к адресу. Эти цены уже учитываются в корзине. Наличие не проверено.</p><details class="fold"><summary>Все цены · '+refs.length+' поз.</summary><ul class="price-preview-list">'+refs.map(([k,o])=>'<li>'+h(config.ingredient[k][0])+': '+link(o.url,o.product)+' · <strong>'+fmt(o.price/100)+'</strong>'+(o.source&&o.source!==o.url?' · '+link(o.source,'Где видна цена'):'')+'</li>').join('')+'</ul></details>':'';
  $('refresh').textContent=chainList().some(c=>catalogs[c]?.state==='loading')?'Обновляется…':'Обновить';
}
function signature(){
  return JSON.stringify(chainList().map(c=>Object.values(catalogs[c]?.offers??{}).map(o=>[o.price,o.state,o.time])));
}
async function catalogUpdate(trigger=false,allowReplan=true){
  if(autoBusy){pendingRefresh||=trigger;return;}autoBusy=true;
  const list=chainList();
  try{
    await Promise.all(list.map(async c=>{catalogs[c]=trigger?await api('refresh',{chain:c}):await api('catalog?chain='+c);}));
    renderSources();
    const sig=signature(),loading=list.some(c=>catalogs[c]?.state==='loading');
    if(loading&&!catalogPoll)catalogPoll=setInterval(()=>catalogUpdate(false),2200);
    if(!loading&&catalogPoll){clearInterval(catalogPoll);catalogPoll=null;}
    if(!loading&&allowReplan&&lastRequest&&sig!==lastSig&&!inPlan){
      lastSig=sig;
      if(!mealChanged&&![...mealEdits.values()].some(e=>e.open))buildPlan(false);
      else $('formNote').textContent='Цены обновились. Блюда не менялись; цены учтутся при следующей замене или сборке меню.';
    }
  }catch(e){$('sourceState').innerHTML=alertBox(e.message);}
  finally{autoBusy=false;if(pendingRefresh){pendingRefresh=false;queueMicrotask(()=>catalogUpdate(true));}else if(list.join()!==chainList().join()){queueMicrotask(()=>catalogUpdate(false));}}
}
let appliedPantry=[],pantryError='';
const currentPantry=()=>checks('pantry').sort();
const pantryPending=()=>JSON.stringify(currentPantry())!==JSON.stringify(appliedPantry);
function pantryCheckbox(key,name,checked,caption='Есть дома'){
  return '<label class="cart-pantry-check"><input type="checkbox" data-cart-pantry="'+h(key)+'" aria-label="Есть дома: '+h(name)+'"'+(checked?' checked':'')+'><span>'+h(caption)+'</span></label>';
}
function pantryItems(p){
  const used=new Map(p.cart.filter(x=>x.type==='pantry').map(x=>[x.key,x]));
  const shopping=new Set(p.cart.filter(x=>x.type!=='pantry').map(x=>x.key));
  const rows=currentPantry().filter(k=>!shopping.has(k)).map(k=>{
    const x=used.get(k), name=config.ingredient[k]?.[0];
    return name?'<li>'+pantryCheckbox(k,name,true,name+(x?' · '+x.qty+' '+x.unit:' · не нужно в этом меню'))+'</li>':'';
  }).join('');
  return rows?'<div class="cart-pantry"><strong>Уже есть дома</strong><ul>'+rows+'</ul></div>':'';
}
function syncCartPantry(){
  const results=$('results'), selected=new Set(currentPantry()), pending=pantryPending();
  results.querySelectorAll('[data-cart-pantry]').forEach(x=>{x.checked=selected.has(x.dataset.cartPantry);});
  results.querySelectorAll('[data-pantry-home]').forEach(el=>{
    const p=lastPlans[el.dataset.pantryHome];if(!p?.ok)return;
    const next=pantryItems(p);if(el.innerHTML!==next)el.innerHTML=next;
  });
  results.querySelectorAll('.cart-rebuild').forEach(b=>{b.disabled=inPlan||!pending;});
  results.querySelectorAll('.cart-panel .export').forEach(b=>{b.disabled=pending;});
  results.querySelectorAll('.cart-pantry-note').forEach(el=>{
    el.textContent=pantryError||(pending?'Отметки изменены. Пересобери меню, чтобы обновить блюда и сумму.':'Отмечай только продукты, которых хватит на весь план.');
  });
}
function changeCartPantry(box){
  const input=[...$('pantry').querySelectorAll('input[name=pantry]')].find(x=>x.value===box.dataset.cartPantry);
  if(!input)return;
  input.checked=box.checked;
  input.dispatchEvent(new Event('change',{bubbles:true}));
  if(!box.isConnected){
    const active=$('plan-'+activeChain);
    const other=[...active?.querySelectorAll('[data-cart-pantry]')??[]].find(x=>x.dataset.cartPantry===input.value);
    (other??active?.querySelector('.cart-rebuild'))?.focus();
  }
}
function inputs(){
  return {budget:Number($('budget').value),budgetUnit:$('budgetUnit').value,
    servings:Number($('servings').value),days:Number($('days').value),mealLimits:Object.fromEntries(Object.entries({breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner'}).map(([k,id])=>[k,Number($('maxMinutes'+id).value)])),dislike:checks('dislike'),pins:window.menuPicker?.pins()??[],
    flex:Number($('flex').value),objective:$('objective').value,allowOver:$('allowOver').checked,
    diet:$('diet').value,profile:$('profile').value,equipment:checks('equipment'),exclude:$('exclude').value,meals:checks('meal'),pantry:checks('pantry'),prefer:checks('prefer'),stock:$('stock').value,externalOnly:$('externalOnly').checked};
}
function sourceBadge(row,chain){
  if(row.type==='pantry')return ['Дома',''];
  if(row.type==='manual'&&row.state==='reported')return ['Отмечено в точке',''];
  if(row.type==='manual')return ['Цена введена вручную, остаток неизвестен','estimate'];
  if(row.type==='snapshot')return ['Срез 5ka · наличие неизвестно','estimate'];
  if(row.type==='public')return [row.publicAvailable?
    'Доступно в публичном каталоге; точка не проверена':'Публичная цена, остаток неизвестен','estimate'];
  return ['Оценка, остаток неизвестен','estimate'];
}
function renderPlan(chain,p){
  const title='<div class="plan-name"><div><p class="eyebrow">План и корзина</p><h2>'+h(config.stores[chain].name)+'</h2><p class="hint">'+h(placeLabel(chain))+'</p></div>'+
    (p.ok?'<span class="badge '+(p.aboveLimit?'warn':'')+'">'+
      (p.aboveLimit?'Выше лимита':p.difference<0?'В пределах запаса':'В пределах бюджета')+'</span>':'')+'</div>';
  if(!p.ok)return '<article class="sheet plan" id="plan-'+h(chain)+'">'+title+alertBox(p.reason)+(p.found!=null?'<p>Найден вариант за <strong>'+fmt(p.found)+'</strong> при бюджете '+fmt(p.target)+'.</p>':'')+'</article>';
  const avg=(key)=>Math.round(p.menu.reduce((total,row)=>total+row[key],0)/new Set(p.menu.map(row=>row.d)).size);
  const notes=[p.unpriced?'Оценочные цены: '+p.unpriced+' поз.':'',p.unchecked?'Без локальной отметки наличия: '+p.unchecked+' поз.':''].filter(Boolean).join(' · ');
  const costKind={pantry:'Дома',estimate:'Оценка',manual:'Отметка',public:'Каталог',snapshot:'Срез 5ka'};
  const sourceName=(url)=>({'food.ru':'Food.ru','vkusvill.ru':'ЩИ · ВкусВилл','www.justonecookbook.com':'Just One Cookbook','www.budgetbytes.com':'Budget Bytes','www.bbcgoodfood.com':'Good Food'})[new URL(url).hostname]??'Открыть рецепт';
  const productInfo=(i)=>[i.specific?link(i.url,i.specific):'',i.maker&&i.maker!==i.url?link(i.maker,'Карточка производителя'):''].filter(Boolean).join(' · ');
  const days=[...new Set(p.menu.map(x=>x.d))].map(d=>'<section class="day"><header class="day-title"><span class="day-index" aria-hidden="true">✳</span><h3>День '+d+'</h3><span class="day-decoration" aria-hidden="true"></span></header><div class="day-spread"><svg class="day-star" viewBox="0 0 1000 340" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="star-ink" d="M491 12 592 132 963 94 678 204 766 324 495 258 174 320 271 202 33 104 405 131Z"/><path class="star-wire" d="M491 12 495 258M33 104 678 204M963 94 271 202M174 320 592 132M766 324 405 131"/><circle cx="495" cy="199" r="13"/><circle cx="495" cy="199" r="23"/><path class="star-wire" d="M28 117h34m-17-17v34M939 70h38m-19-19v38M485 326h26m-13-13v26"/></svg>'+
    p.menu.filter(x=>x.d===d).map(r=>{
      const key=mealKey(chain,r.d,r.meal), e=mealEdit(key), label=config.meals[r.meal]+', день '+d;
      const priceRows=r.ingredients.map(i=>{
        const title=i.priceType==='pantry'?'Продукт отмечен как домашний':(i.pack?fmt(i.packPrice)+' / '+i.pack+' '+i.unit:'');
        return '<tr><th scope="row">'+h(i.name)+(productInfo(i)?'<span class="minor">'+productInfo(i)+'</span>':'')+'</th><td class="qty">'+h(i.qty)+' '+h(i.unit)+'</td><td class="cost" title="'+h(title)+'">'+fmt(i.cost)+'<span class="cost-kind">'+h(costKind[i.priceType]??'')+'</span></td></tr>';
      }).join('');
      const credits=(r.source?'<p class="hint recipe-source">Адаптация: '+link(r.source,sourceName(r.source))+'</p>':'')+
        (r.reading?'<p class="hint recipe-source">По теме: '+link(r.reading[0],r.reading[1])+'</p>':'')+
        (r.photo?'<p class="hint photo-note">Фото для ориентира: '+link(r.photo.source,r.photo.credit)+(r.photo.license&&r.photo.licenseName?' · '+link(r.photo.license,r.photo.licenseName):'')+' · превью кадрировано.</p>':'');
      const recipeId=h(key+'-'+r.id);
      const head='<div class="meal-head"><span class="plate-window"><img src="'+h(r.image)+'" width="480" height="300" loading="lazy" decoding="async" alt="'+h(r.photo?.alt??r.name)+'">'+(r.photo?'':'<small class="photo-kind">Иллюстрация</small>')+'</span><span class="recipe-title"><span class="recipe-chip recipe-meal-tag">'+h(config.meals[r.meal])+'</span><strong>'+h(r.name)+'</strong><span class="recipe-meta"><span class="recipe-chip">'+h(r.min+' мин')+'</span><span class="recipe-chip recipe-price">'+h('≈ '+fmt(r.perPerson)+' / порция')+'</span>'+(r.source?'<span class="recipe-chip">Есть источник</span>':'')+'</span></span></div>';

      const recipe='<div class="recipe-body" id="recipe-'+recipeId+'" hidden><h4>Рецепт</h4>'+(r.sourceSummary&&r.source?'<p class="hint recipe-source">'+link(r.source,'Полная пошаговая инструкция с фото')+'</p>':'')+'<p>'+r.portions+' порц. · ≈ '+r.kcal+' ккал, '+r.protein+' г белка на порцию</p>'+(r.description?'<p>'+h(r.description)+'</p>':'')+'<p class="hint">'+h(r.equipment.length?r.equipment.map(k=>config.equipment[k]).join(', '):'Без нагрева')+'</p>'+
        '<table class="cost-table"><caption>Ингредиенты · стоимость использованного количества</caption><thead><tr><th scope="col">Продукт</th><th scope="col" class="qty">Нужно</th><th scope="col">Стоимость</th></tr></thead><tbody>'+priceRows+'</tbody><tfoot><tr><th scope="row" colspan="2">Итого за '+r.portions+' порц.</th><td>'+fmt(r.mealCost)+'</td></tr></tfoot></table><p class="hint">Это доля упаковки, а не цена покупки; целые упаковки показаны в корзине.</p><ol>'+
        r.steps.map(step=>'<li>'+h(step)+'</li>').join('')+'</ol>'+credits+'</div>';
      const edit='<div class="meal-editor" id="edit-'+key+'" '+(e.open?'':'hidden')+'><h4>Подобрать замену</h4><label class="check"><input type="checkbox" data-opt="meat" '+(e.meat?'checked':'')+'> Хочу с мясом</label><label class="check"><input type="checkbox" data-opt="mild" '+(e.mild?'checked':'')+'> Без острого</label><label class="field">Молочное<select data-opt="dairy">'+
        Object.entries({any:'Без ограничений',milk:'Без жидкого молока',all:'Без молочных продуктов'}).map(([v,n])=>'<option value="'+v+'" '+(e.dairy===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label><div class="link-row"><button type="button" class="button secondary replace-meal">Подобрать другое</button><span class="meal-note" role="status">'+h(e.note)+'</span></div></div>';
      return '<div class="meal-card" data-recipe="'+recipeId+'" data-key="'+key+'" data-chain="'+chain+'" data-day="'+d+'" data-meal="'+r.meal+'">'+head+'<div class="meal-actions"><button type="button" class="meal-action recipe-toggle" aria-controls="recipe-'+recipeId+'" aria-expanded="false" aria-label="Показать рецепт: '+h(label)+'"><span>Показать рецепт</span></button><button type="button" class="meal-action meal-toggle" aria-label="'+(e.open?'Отменить замену':'Заменить блюдо')+': '+h(label)+'" aria-controls="edit-'+key+'" aria-expanded="'+e.open+'"><span>'+(e.open?'Отменить замену':'Заменить блюдо')+'</span></button><button type="button" class="meal-action manual-meal-button">Выбрать блюдо самому</button></div>'+recipe+edit+'</div>';
    }).join('')+'</div></section>').join('');
  const shopping=p.cart.filter(x=>x.type!=='pantry');
  const cartRows=shopping.map(x=>{
    const [badge,cls]=sourceBadge(x,chain);
    const media=x.photo;
    const productLink=media&&media.kind==='reference'?link(media.source,'Карточка на фото'):productInfo(x)||link(x.url,'Каталог');
    const picture=media?'<img src="'+h(media.path)+'" width="54" height="54" loading="lazy" decoding="async" alt="'+h(media.name??x.name)+'">':'<span class="product-no-photo" aria-hidden="true">⊘</span>';
    return '<li class="cart-line" data-cart-key="'+h(x.key)+'"><div class="cart-thumbnail">'+picture+'</div><div class="cart-line-info"><strong>'+h(x.name)+'</strong><span class="minor">'+h(x.packs+' × '+x.pack+' '+x.unit)+(x.left?' · остаток '+h(x.left+' '+x.unit):'')+'</span><span class="minor">'+productLink+(media?.kind==='reference'?' · пример':(!media?' · без фото':''))+'</span><small class="cart-source '+cls+'">'+h(badge)+(x.time?' · '+h(x.verifiedOn?x.verifiedOn.split('-').reverse().join('.'):time(x.time)):'')+'</small>'+pantryCheckbox(x.key,x.name,currentPantry().includes(x.key))+'</div><b class="cart-cost">'+fmt(x.cost)+'</b></li>';
  }).join('');
  const cart='<aside class="cart-panel" id="cart-'+chain+'" aria-labelledby="cart-title-'+chain+'"><header class="cart-head"><p class="eyebrow">'+h(config.stores[chain].name)+'</p><div class="cart-title-row"><h3 id="cart-title-'+chain+'">Корзина</h3><span class="cart-count" aria-label="Товаров: '+shopping.length+'">'+shopping.length+'</span></div><strong class="cart-total">'+fmt(p.total)+'</strong><small>За целые упаковки</small><p class="cart-delta" role="status" hidden></p></header>'+
    (shopping.length?'<div class="cart-scroll" tabindex="0" role="region" aria-label="Товары: '+h(config.stores[chain].name)+'"><ul class="cart-list">'+cartRows+'</ul></div>':'<p class="hint">Покупок не требуется.</p>')+
    '<div data-pantry-home="'+h(chain)+'">'+pantryItems(p)+'</div>'+
    '<button type="button" class="button primary cart-rebuild" disabled>Пересобрать меню</button>'+
    '<p class="cart-pantry-note hint" role="status">Отмечай только продукты, которых хватит на весь план.</p>'+
    '<button type="button" class="button secondary export" data-chain="'+chain+'">Скачать список покупок</button></aside>';
  return '<article class="sheet plan" id="plan-'+chain+'" data-dream-total="'+Number(p.total)+'" data-dream-target="'+Number(p.target)+'"><div class="plan-overview">'+title+'<div class="numbers"><div class="number"><strong>'+
    fmt(p.total)+'</strong><span>К оплате за упаковки</span></div><div class="number"><strong>'+fmt(p.consumed)+
    '</strong><span>Ингредиенты в рецептах</span></div><div class="number"><strong>'+fmt(p.unused)+
    '</strong><span>Останется в упаковках</span></div></div><div class="budget-inline"><div><span>Бюджет</span><strong>'+fmt(p.total)+' из '+fmt(p.target)+'</strong></div><span class="budget-track" role="meter" aria-label="Расход бюджета" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(Math.max(0,Math.min(1,p.total/Math.max(1,p.target)))*100)+'"><span class="budget-fill" data-budget-ratio="'+Math.max(0,Math.min(1,p.total/Math.max(1,p.target)))+'"></span></span></div><p class="hint">≈ '+fmt(p.perPersonDay)+' за день на человека. '+h(notes)+'</p>'+
    (p.packUsage==null?'':'<p class="hint">В блюда уйдёт '+p.packUsage+'% стоимости покупок.</p>')+(p.gaps?.length?alertBox('Из-за лимита или фильтров: '+p.gaps.join('; ')+'.'):'')+
    '<p class="hint">'+h(config.profiles[p.profile])+' · ≈ '+avg('kcal')+' ккал, '+avg('protein')+' г белка на человека в день по выбранным приёмам пищи.</p><div class="plan-jumps"><a href="#menu-'+chain+'">К блюдам ↓</a><a href="#cart-'+chain+'">К покупкам ↓</a></div></div><div class="plan-spread"><div class="menu-panel" id="menu-'+chain+'">'+days+'</div>'+cart+'</div></article>';
}
async function buildPlan(user=true,fromCart=false){
  if(inPlan)return;
  const current=inputs(), rev=++planRevision;
  if(!current.meals.length){$('formNote').textContent='Отметь хотя бы один приём пищи.';return;}
  if(!$('settings').reportValidity())return;
  const list=chainList();
  const recentByChain=Object.fromEntries(list.map(c=>[c,user?[...new Set((recentMenus[c]??[]).flat())]:(lastRecent[c]??[])]));
  inPlan=true;pantryError='';if(fromCart)syncCartPantry();$('plan').disabled=true;$('formNote').textContent=user?'Собираю меню и считаю упаковки…':'Пересчитываю по обновлённым ценам…';
  try{
    const answers=await Promise.all(list.map(async c=>[c,await api('plan',{chain:c,scope:scope(c),manual:observed.filter(x=>x.scope===scope(c)),settings:{...current,recentRecipes:recentByChain[c]}})]));
    if(rev!==planRevision)return;
    const hadFocus=$('results').contains(document.activeElement);
    if(!user&&hadFocus){$('formNote').textContent='Цены обновились. Нажми «Собрать меню», чтобы пересчитать корзину.';return;}
    if(fromCart&&!answers.some(([,a])=>a.result.ok)){
      const problem=answers.find(([chain])=>chain===activeChain)?.[1]?.result??answers[0]?.[1]?.result;
      pantryError=problem?.reason||'Не получилось пересобрать меню. Прежнее меню не изменилось.';
      if(problem?.found!=null)pantryError+=' Ближайшая корзина: '+fmt(problem.found)+'.';
      $('formNote').textContent=pantryError;return;
    }
    if(user){
      mealEdits.clear();mealChanged=false;
      if(current.objective==="varied")for(const [c,a] of answers)if(a.result.ok){
        recentMenus[c]=[a.result.menu.map(r=>r.id),...(recentMenus[c]??[])].slice(0,2);
      }
    }
    lastRecent=recentByChain;
    lastPlans=Object.fromEntries(answers.map(([c,a])=>[c,a.result]));
    offersByChain=Object.fromEntries(answers.map(([c,a])=>[c,a.offers]));
    appliedPantry=[...current.pantry].sort();lastRequest=current;lastSig=signature();planChains=list;
    showPlans({animate:user});
    if(user&&answers.some(([,a])=>a.result.ok))$('results').scrollIntoView({block:'start'});
    $('formNote').textContent=answers.some(([,a])=>a.result.ok)?'Готово. Меню и корзина справа или ниже.':'Измени настройки и попробуй снова.';
  }catch(e){if(rev===planRevision){$('formNote').textContent=e.message;if(fromCart)pantryError=e.message;}}
  finally{inPlan=false;$('plan').disabled=false;syncCartPantry();}
}
function setMealDisclosure(button,open){
  const card=button.closest('.meal-card'), isRecipe=button.classList.contains('recipe-toggle'),
    label=isRecipe?(open?'Скрыть рецепт':'Показать рецепт'):(open?'Отменить замену':'Заменить блюдо');
  button.setAttribute('aria-expanded',String(open));
  button.setAttribute('aria-label',label+': '+config.meals[card.dataset.meal]+', день '+card.dataset.day);
  button.querySelector('span').textContent=label;
  $(button.getAttribute('aria-controls')).hidden=!open;
  if(!isRecipe)mealEdit(card.dataset.key).open=open;
}
function showPlans({animate=false}={}){
  const opened=new Set([...$('results').querySelectorAll('.recipe-toggle[aria-expanded=true]')].map(e=>e.closest('.meal-card').dataset.recipe));
  if(!planChains.includes(activeChain))activeChain=planChains[0]??null;
  const switcher=planChains.length>1?'<div class="comparison-bar"><div><strong>Сравнение магазинов</strong><p>Два независимых меню. Блюда и товары могут отличаться.</p></div><div class="store-switch" role="group" aria-label="Открытый магазин">'+planChains.map(c=>'<button type="button" class="store-tab" data-chain="'+h(c)+'" aria-controls="plan-'+h(c)+'" aria-pressed="'+String(c===activeChain)+'">'+h(config.stores[c].name)+'</button>').join('')+'</div><p class="store-current" role="status">Открыта корзина: '+h(config.stores[activeChain].name)+'</p></div>':'';
  $('results').innerHTML=switcher+planChains.map(c=>renderPlan(c,lastPlans[c])).join('');
  for(const c of planChains){const plan=$('plan-'+c);if(plan)plan.hidden=c!==activeChain;}
  for(const plan of $('results').querySelectorAll('.plan'))setBudget(plan);
  for(const b of $('results').querySelectorAll('.recipe-toggle'))if(opened.has(b.closest('.meal-card').dataset.recipe))setMealDisclosure(b,true);
  if(animate){const plan=$('plan-'+activeChain);if(plan){plan.classList.add('reveal-on-build');setTimeout(()=>plan.classList.remove('reveal-on-build'),1800);}}
}
function setBudget(plan,from=0){
  const fill=plan?.querySelector('.budget-fill');if(!fill)return;
  fill.style.transform='scaleX('+Math.max(0,Math.min(1,from))+')';
  requestAnimationFrame(()=>requestAnimationFrame(()=>{fill.style.transform='scaleX('+fill.dataset.budgetRatio+')';}));
}
function switchStore(chain){
  if(!planChains.includes(chain)||chain===activeChain)return;
  const previousRatio=Number($('plan-'+activeChain)?.querySelector('.budget-fill')?.dataset.budgetRatio??0);
  activeChain=chain;
  for(const c of planChains){const plan=$('plan-'+c);if(plan)plan.hidden=c!==chain;}
  setBudget($('plan-'+chain),previousRatio);
  for(const button of $('results').querySelectorAll('.store-tab'))button.setAttribute('aria-pressed',String(button.dataset.chain===chain));
  const label=$('results').querySelector('.store-current');if(label)label.textContent='Открыта корзина: '+config.stores[chain].name;
  const cart=$('cart-'+chain);if(cart){cart.classList.remove('store-arrival');void cart.offsetWidth;cart.classList.add('store-arrival');setTimeout(()=>cart.classList.remove('store-arrival'),1000);}
}
function refreshChangedPlan(chain,key,previous,next){
  const current=$('plan-'+chain), template=document.createElement('template');
  template.innerHTML=renderPlan(chain,next);
  const updated=template.content.firstElementChild;
  const oldCard=current?.querySelector('[data-key="'+key+'"]'),newCard=updated?.querySelector('[data-key="'+key+'"]');
  if(!current||!updated||!oldCard||!newCard){showPlans();return;}
  const signature=x=>JSON.stringify([x.qty,x.packs,x.cost,x.left,x.price,x.type,x.state,x.url]);
  const oldRows=new Map(previous.cart.filter(x=>x.type!=='pantry').map(x=>[x.key,x]));
  const newRows=new Map(next.cart.filter(x=>x.type!=='pantry').map(x=>[x.key,x]));
  const changed=new Set([...newRows].filter(([id,row])=>!oldRows.has(id)||signature(row)!==signature(oldRows.get(id))).map(([id])=>id));
  const removed=[...oldRows].filter(([id])=>!newRows.has(id)).map(([,row])=>row.name);
  newCard.classList.add('is-replaced');oldCard.replaceWith(newCard);
  const oldScroll=current.querySelector('.cart-scroll')?.scrollTop??0;
  const oldCart=current.querySelector('.cart-panel'),newCart=updated.querySelector('.cart-panel');
  if(oldCart&&newCart){
    for(const row of newCart.querySelectorAll('.cart-line'))if(changed.has(row.dataset.cartKey))row.classList.add('is-changed');
    const delta=Math.round((next.total-previous.total)*100)/100,box=newCart.querySelector('.cart-delta');
    box.textContent=(delta===0?'Стоимость корзины не изменилась':`Изменение корзины: ${delta>0?'+':'−'}${fmt(Math.abs(delta))}`)+(removed.length?' · Убрано: '+removed.join(', '):'');
    box.hidden=false;oldCart.replaceWith(newCart);
    if(newCart.querySelector('.cart-scroll'))newCart.querySelector('.cart-scroll').scrollTop=oldScroll;
    setTimeout(()=>newCart.querySelectorAll('.is-changed').forEach(row=>row.classList.remove('is-changed')),2800);
  }
  current.querySelector('.plan-overview')?.replaceWith(updated.querySelector('.plan-overview'));
  setBudget(current,previous.total/Math.max(1,previous.target));
  current.dataset.dreamTotal=String(next.total);current.dataset.dreamTarget=String(next.target);
  setTimeout(()=>newCard.classList.remove('is-replaced'),1000);
}
async function reroll(card,button){
  const {key,chain,day,meal}=card.dataset, edit=mealEdit(key), notice=card.querySelector('.meal-note'), p=lastPlans[chain];
  const say=text=>{edit.note=text;notice.textContent=text;};
  if(!lastRequest||!p?.ok){say('Общие настройки изменились. Сначала собери меню заново.');return;}
  if(inPlan){say('Дождись завершения текущего расчёта.');return;}
  const rev=++planRevision;inPlan=true;button.disabled=true;$('plan').disabled=true;say('Ищу другое блюдо…');
  try{
    const scopeKey=scope(chain), dayNum=Number(day), previous=p.menu.find(r=>r.d===dayNum&&r.meal===meal);
    const {result,offers}=await api('replace',{chain,scope:scopeKey,manual:observed.filter(x=>x.scope===scopeKey),settings:lastRequest,swap:{day:dayNum,meal,current:p.menu.map(r=>r.id),options:{meat:edit.meat,dairy:edit.dairy,mild:edit.mild},seen:edit.seen}});
    if(rev!==planRevision){say('Общие настройки изменились. Собери меню заново.');return;}
    if(!result.ok){say(result.reason+(result.found!=null?' Ближайшая корзина: '+fmt(result.found)+'.':''));return;}
    edit.seen=[...edit.seen,previous.id].slice(-24);mealChanged=true;lastPlans[chain]=result;offersByChain[chain]=offers;
    const next=result.menu.find(r=>r.d===dayNum&&r.meal===meal);
    edit.note='Теперь: '+next.name+'. Корзина '+fmt(result.total)+'. Остальные блюда не изменились.';
    refreshChangedPlan(chain,key,p,result);const newCard=$('edit-'+key)?.closest('.meal-card');newCard?.querySelector('.replace-meal')?.focus();
    $('formNote').textContent='Одно блюдо заменено, корзина пересчитана.';
  }catch(e){if(rev===planRevision)say(e.message);}
  finally{inPlan=false;button.disabled=false;$('plan').disabled=false;}
}
function download(name,txt){
  const url=URL.createObjectURL(new Blob(['\uFEFF',txt],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function cell(v){return '"'+String(v??'').replace(/"/g,'""')+'"';}
async function init(){
  config=await api('config');
  $('dislikes').innerHTML=pills(config.dislikeLabels,'dislike');
  window.menuPicker=window.createMenuPicker({
    settings:inputs, mealNames:config.meals, invalidate,
    choices:async (meal,card)=>{
      const settings=card?lastRequest:inputs();
      if(!settings)throw Error('Настройки изменились. Сначала собери меню заново.');
      const list=card?[card.dataset.chain]:chainList();
      const all=await Promise.all(list.map(chain=>{const key=scope(chain);
        return api('choices',{chain,scope:key,manual:observed.filter(x=>x.scope===key),meal,
          settings:card?settings:{...settings,budget:settings.budget||2700,servings:settings.servings||2}});
      }));
      const sets=all.slice(1).map(rs=>new Set(rs.map(r=>r.id)));
      return all[0].filter(r=>sets.every(ids=>ids.has(r.id)));
    },
    replace:async (id,card)=>{
      const {key,chain,day,meal}=card.dataset, p=lastPlans[chain];
      if(!lastRequest||!p?.ok)throw Error('Настройки изменились. Сначала собери меню заново.');
      if(inPlan)throw Error('Дождись завершения текущего расчёта.');
      const rev=++planRevision;inPlan=true;$('plan').disabled=true;
      try{
        const scopeKey=scope(chain);
        const {result,offers}=await api('replace',{chain,scope:scopeKey,manual:observed.filter(x=>x.scope===scopeKey),settings:lastRequest,
          swap:{day:Number(day),meal,current:p.menu.map(r=>r.id),recipeId:id}});
        if(rev!==planRevision)throw Error('Настройки изменились. Собери меню заново.');
        if(!result.ok)throw Error(result.reason+(result.found!=null?' Корзина: '+fmt(result.found)+'.':''));
        lastPlans[chain]=result;offersByChain[chain]=offers;mealChanged=true;
        refreshChangedPlan(chain,key,p,result);
        $('formNote').textContent='Блюдо выбрано вручную, корзина пересчитана.';
        return ()=>$('results').querySelector('[data-key="'+key+'"] .manual-meal-button')?.focus();
      }finally{inPlan=false;$('plan').disabled=false;}
    },
  });
  if(config.uiVersion!==uiVersion)throw Error('В этой вкладке работает старая версия. Открой адрес из нового окна Start.cmd.');
  $('approvedCount').textContent='Доступно блюд: '+config.approvedCount+' · с фото: '+config.approvedPhotoCount+' · с иллюстрациями: '+(config.approvedCount-config.approvedPhotoCount)+'.';
  $('diet').innerHTML=options(config.diets);$('profile').innerHTML=options(config.profiles);
  let saved;try{saved=JSON.parse(localStorage.getItem('menuryadom-kitchen')??'null');}catch{}
  $('equipment').innerHTML=pills(config.equipment,'equipment',Array.isArray(saved)?saved:config.baseEquipment??[]);$('manualChain').innerHTML=options(Object.fromEntries(Object.entries(config.stores).map(([k,v])=>[k,v.name])));
  $('manualChain').value=chainList()[0];$('manualItem').innerHTML=options(Object.fromEntries(Object.entries(config.ingredient).map(([k,v])=>[k,v[0]])));
  $('manualItem').value='eggs';$('preferences').innerHTML=pills(config.tags,'prefer');
  $('pantry').innerHTML=pills(Object.fromEntries(Object.entries(config.ingredient).map(([k,v])=>[k,v[0]])),'pantry',[]);
  persist();mapLinks();renderManual(true);catalogUpdate($('auto').checked);
  $('settings').addEventListener('submit',e=>{e.preventDefault();buildPlan();});
  $('settings').addEventListener('change',e=>{
    if(e.target.id==='profile')$('bulkHint').hidden=$('profile').value!=='bulk';
    if(e.target.name==='pantry'){pantryError='';syncCartPantry();}
    if(e.target.name==='equipment')try{localStorage.setItem('menuryadom-kitchen',JSON.stringify(checks('equipment')));}catch{}
    if(e.target.name==='chain'){$('manualChain').value=chainList()[0];renderLocation();renderManual(true);mapLinks();drawMap();catalogUpdate($('auto').checked);}
    if(e.target.id==='radius'){if(center&&$('locationMode').value==='near')near(center,++lookupRevision);else resetPlace();} if(e.target.id==='locationMode'){
      const exact=$('locationMode').value==='exact';
      $('radiusLine').hidden=exact;$('locate').textContent=exact?'Проверить адрес':'Найти точки';resetPlace();
    }
    invalidate();
  });
  $('address').addEventListener('input',()=>{resetPlace();invalidate();});
  $('address').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();locate();}});
  $('locate').addEventListener('click',locate);
  $('stock').addEventListener('change',invalidate);
  $('refresh').addEventListener('click',()=>catalogUpdate(true));
  $('auto').addEventListener('change',()=>{if($('auto').checked)catalogUpdate(true);});
  setInterval(()=>{if($('auto').checked&&!document.hidden)catalogUpdate(true);},15*60*1000);
  for(const id of ['manualChain','manualItem'])$(id).addEventListener('change',()=>renderManual(true));
  $('manualSave').addEventListener('click',()=>{
    try{saveRows([{key:$('manualItem').value,pack:Number($('manualPack').value),price:Number($('manualPrice').value),available:$('manualAvailable').value}]);}catch(e){$('manualNote').textContent=e.message;}
  });
  $('manualClear').addEventListener('click',()=>{
    const k=scope($('manualChain').value); if(!k)return;
    observed=observed.filter(x=>x.scope!==k);persist();renderManual(true);renderSources();invalidate();$('manualNote').textContent='Отметки этой точки удалены.';
  });
  $('csvTemplate').addEventListener('click',()=>download('шаблон-цен.csv','код;упаковка;цена;статус\r\n'+Object.entries(config.ingredient).map(([k,a])=>k+';'+a[$('manualChain').value==='vkus'?4:2]+';;unknown').join('\r\n')));
  $('csvImport').addEventListener('click',()=>{
    try{
      const data=$('csv').value.replace(/^\uFEFF/,'').trim().split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith('код;'));
      if(data.length===0||data.length>75)throw Error('Вставь от 1 до 75 строк с товарами.');
      saveRows(data.map(l=>{const [key,pack,p,available,...rest]=l.split(';').map(s=>s.trim());
        if(!available||rest.length)throw Error('Нужны четыре поля через точку с запятой.');
        return {key,pack:Number(pack),price:Number(p.replace(',','.')),available};}));
      $('csv').value='';
    }catch(e){$('manualNote').textContent=e.message;}
  });
  $('results').addEventListener('change',e=>{
    if(e.target.matches('input[data-cart-pantry]')){changeCartPantry(e.target);return;}
    const opt=e.target.dataset.opt, card=e.target.closest('.meal-card');
    if(opt&&card)mealEdit(card.dataset.key)[opt]=e.target.type==='checkbox'?e.target.checked:e.target.value;
  });
  $('results').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.classList.contains('cart-rebuild')){buildPlan(true,true);return;}
    if(b.classList.contains('store-tab')){switchStore(b.dataset.chain);return;}
    if(b.classList.contains('manual-meal-button')){window.menuPicker.open('replace',b.closest('.meal-card'));return;}
    if(b.matches('.meal-toggle,.recipe-toggle')){
      const card=b.closest('.meal-card'), open=b.getAttribute('aria-expanded')!=='true';
      if(open)setMealDisclosure(card.querySelector(b.classList.contains('meal-toggle')?'.recipe-toggle':'.meal-toggle'),false);
      setMealDisclosure(b,open);return;
    }
    if(b.classList.contains('replace-meal')){reroll(b.closest('.meal-card'),b);return;}
    if(b.classList.contains('export')){
      const q=lastPlans[b.dataset.chain];if(!q?.ok)return;
      download('корзина-'+b.dataset.chain+'.csv','Товар;Нужно;Единица;Упаковок;Размер упаковки;Затраты ₽;Источник;Ссылка\r\n'+
        q.cart.filter(x=>x.type!=='pantry').map(x=>[x.name,x.qty,x.unit,x.packs,x.pack,x.cost,sourceBadge(x,b.dataset.chain)[0],x.url].map(cell).join(';')).join('\r\n'));
    }
  });

  $('workspace').inert=false;$('startup').hidden=true;
}
init().catch(e=>{$('startup').textContent='Не удалось открыть приложение. '+e.message;$('startup').setAttribute('role','alert');});
