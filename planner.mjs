import {extraRecipes} from './recipes-v6.mjs';
import {productReference} from './product-links.mjs';
import {ingredient,recipes,allergens,stores,meals,sourceURL,equipment,baseEquipment,profiles,productDetails,makerLinks} from './data.mjs';
import {decorate,profilePenalty} from './food.mjs';
import {credits,reading} from './recipe-media.mjs';
const detailedRecipes=recipes.map(decorate);
const bulkRecipes=recipes.map(r=>decorate({...r,items:Object.fromEntries(Object.entries(r.items).map(([k,q])=>[k,['oil','maggi','teriyaki','mustard','paprika','adjika','khmeli','garlic','dill'].includes(k)?q:k==='eggs'?Math.round(q*2.5)/2:Math.round(q*1.25)]))}));
export const norm=(s)=>String(s??'').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
export const price=(v)=>Math.round(v*100);
export const validScope=(s)=>typeof s==='string'&&s.length>0&&s.length<=240;
const rub=(k)=>Math.round(k)/100;
const order=['breakfast','lunch','dinner'];
export const dislikeGroups={
  meat:['Мясо и мясные продукты','mixedmince bacon pork beefmince porkmince dumplings beefsteak beef ham sausage'],
  poultry:['Птица','turkey chicken turkeysteak chickendrum chickenthigh chickenwings chickwhole'],
  fish:['Рыба','fish tuna tuna_can herring mackerel pinksalmon'],
  dairy:['Молочные продукты','cheese smetana yogurt milk curd butter cottage cream creamcheese curdcheese feta kefir mozz parmesan'],
  eggs:['Яйца и продукты с яйцом','eggs lasagna mayo'],
  mushrooms:['Грибы','mushroom'],
  legumes:['Бобовые','chickpea lentils beans splitpeas beansgross peasgross soy teriyaki peanuts'],
  vegetables:['Овощи и зелень','pepper garlic dill driedgarlic driedherbs potatoes carrot onion cabbage frozen tomatoes cucumber eggplant beet picklesdrained iceberg sauerkraut freshtomato basil broccoli cannedtomatoes cauli chili cilantro corn greenonion olives parsley pumpkin spinach tomatopaste tomatosauce zucchini'],
  fruit:['Фрукты','lemon apple banana orange'],
  nuts:['Орехи','walnut peanuts'],
  spicy:['Острые добавки','adjika chili blackpepper mustard'],
};
export const dislikeLabels=Object.fromEntries(Object.entries(dislikeGroups).map(([k,[label]])=>[k,label]));
const hours=12*60*60*1000;
const levels={any:0,pesc:1,veg:2,vegan:3};

export function settings(x={}) {
  const num=(v,d,min,max)=>v==null?d:finite(Number(v),min,max)?Number(v):NaN;
  const n={
    servings:num(x.servings,2,1,8),days:num(x.days,3,1,7),
    budget:num(x.budget,2700,1,1e6),flex:num(x.flex,0,0,30),
    maxMinutes:num(x.maxMinutes,45,5,120),diet:x.diet??'any',
    limits:Object.fromEntries(order.map(m=>[m,num(x.mealLimits?.[m],num(x.maxMinutes,45,5,120),5,120)])),
    disliked:new Set((Array.isArray(x.dislike)?x.dislike:[]).filter(k=>Object.hasOwn(dislikeGroups,k)).flatMap(k=>dislikeGroups[k][1].split(' '))),
    pins:new Map((Array.isArray(x.pins)?x.pins:[]).slice(0,21).filter(z=>z&&Number.isInteger(z.day)&&z.day>0&&z.day<=7&&order.includes(z.meal)&&typeof z.id==='string'&&z.id.length<=100).map(z=>[z.day+'-'+z.meal,z.id])),
    profile:Object.hasOwn(profiles,x.profile)?x.profile:'balanced',
    equipment:Array.isArray(x.equipment)?[...new Set(x.equipment.filter(k=>Object.hasOwn(equipment,k)))]:baseEquipment,
    meals:order.filter(k=>(Array.isArray(x.meals)?x.meals:order).includes(k)),
    prefer:Array.isArray(x.prefer)?x.prefer.filter(s=>typeof s==='string').slice(0,20):[],
    exclude:String(x.exclude??'').slice(0,500).split(/[,;\n]/).map(norm).filter(Boolean),
    pantry:Array.isArray(x.pantry)?[...new Set(x.pantry.filter(k=>Object.hasOwn(ingredient,k)))]:[],
    stock:['any','priced','checked'].includes(x.stock)?x.stock:'any',
    budgetUnit:['day','person','total'].includes(x.budgetUnit)?x.budgetUnit:'total',
    objective:['cheap','packs'].includes(x.objective)?x.objective:'varied',
    allowOver:x.allowOver===true,

    externalOnly:x.externalOnly===true,
    recentRecipes:new Set(Array.isArray(x.recentRecipes)?x.recentRecipes.slice(0,63).filter(id=>typeof id==="string"&&/^[a-z0-9-]{1,80}$/.test(id)):[]),
  };
  if(![n.servings,n.days,n.budget,n.flex,n.maxMinutes,...Object.values(n.limits)].every(Number.isFinite) ||
     !Number.isInteger(n.days)||!Number.isInteger(n.servings)||!Object.hasOwn(levels,n.diet)||!n.meals.length)
    throw Error('Проверь бюджет, число дней, порции и приёмы пищи.');
  n.target=price(n.budget)*(n.budgetUnit==='day'?n.days:n.budgetUnit==='person'?n.days*n.servings:1);
  n.limit=Math.floor(n.target*(100+n.flex)/100);
  return n;
}
export function normalizeManual(rows,ctx,now=Date.now()) {
  const result={};
  if(!Array.isArray(rows)||!validScope(ctx))return result;
  for(const row of rows.slice(-100)) {
    if(!row||row.scope!==ctx||!Object.hasOwn(ingredient,row.key))continue;
    const time=Date.parse(row.time);
    if(!finite(time,now-hours,now+60000))continue;
    const sold=row.available===false, pack=Number(row.pack), p=Number(row.price);
    if(!sold&&(!finite(pack,1,100000)||!finite(p,.01,100000)||
      (ingredient[row.key][1]==='шт'&&!Number.isInteger(pack))))continue;
    const prev=result[row.key]; if(prev&&Date.parse(prev.time)>time)continue;
    result[row.key]={pack,price:sold?null:price(p),state:sold?'no':row.available===true?'reported':'unknown',
      type:'manual',time:row.time};
  }
  return result;
}
export function buildOffers(chain,{manual=[],scope='',live={},now=Date.now()}={}) {
  if(!Object.hasOwn(stores,chain))throw Error('Выбери магазин.');
  const used=normalizeManual(manual,scope,now);
  return Object.fromEntries(Object.entries(ingredient).map(([k,a])=>{
    const v=chain==='vkus', online=Object.hasOwn(live,k)?live[k]:null;
    const seed={pack:a[v?4:2],price:price(a[v?5:3]),state:'unknown',type:'estimate',time:null};
    const o=used[k]??(
      online&&(online.type==='snapshot'?chain==='pyat'&&finite(Date.parse(online.time),0,now+60000):finite(Date.parse(online.time),now-hours,now+60000))&&
      ((finite(online.price,1,1e7)&&finite(online.pack,1,100000))||online.state==='no')?online:seed);
    const ref=productReference(chain,k);
    return [k,{...o,key:k,name:a[0],unit:a[1],url:o.url??ref.url,specific:o.product??ref.label,linkKind:ref.kind,maker:makerLinks[k]??null}];
  }));
}
const matchExclude=(key,parts)=>{
  const values=[key,ingredient[key][0],...(allergens[key]??[])].map(norm);
  return parts.some(s=>values.some(v=>v.includes(s)));
};
export function cartFor(items,offers,{pantry=[],stock='any'}={}) {
  let total=0,consumed=0,unpriced=0,unchecked=0; const lines=[];
  for(const [key,qty] of Object.entries(items)) {
    if(!qty)continue;
    const o=offers[key];
    if(pantry.includes(key)){lines.push({...o,qty,packs:0,cost:0,consume:0,type:'pantry',state:'pantry'});continue;}
    if(!o||o.state==='no'||(stock==='priced'&&o.type==='estimate')||
      (stock==='checked'&&(o.type!=='manual'||o.state!=='reported'))){
      return null;
    }
    const packs=Math.ceil(qty/o.pack),cost=o.price*packs,consume=Math.round(o.price*qty/o.pack);
    total+=cost;consumed+=consume;unpriced+=Number(o.type==='estimate');unchecked+=Number(o.state!=='reported');
    lines.push({...o,qty,packs,cost,consume,left:packs*o.pack-qty});
  }
  return {total,consumed,unpriced,unchecked,lines:lines.sort((a,b)=>b.cost-a.cost)};
}
const staplePenalty=(r,s,meal)=>meal==='breakfast'||s.diet!=='any'?0:(r.meat?0:(r.items.fish||r.items.tuna||r.items.tuna_can)?2400:12000)+(s.profile==='light'?0:Math.max(0,420-r.kcal)*35);
const newRecipes=new Set(extraRecipes.map(r=>r.id));
const discoveryBonus=(r,s)=>s.objective==='cheap'?0:(s.externalOnly&&r.id.startsWith('web-roll-')?(s.profile==='quick'?650:6200):newRecipes.has(r.id)?(s.profile==='quick'?650:4300):0);
const library=s=>{
  const all=s.profile==='bulk'?bulkRecipes:detailedRecipes;
  return all.filter(r=>(!s.externalOnly||!!r.source));
};
const allowed=(r,s,meal)=>levels[r.style]>=levels[s.diet]&&r.min<=s.limits[meal]&&r.equipment.every(k=>s.equipment.includes(k))&&Object.keys(r.items).every(k=>!s.disliked.has(k)&&!matchExclude(k,s.exclude));
export function manualChoices(settingsInput,offers,meal) {
  const s=settings(settingsInput);
  if(!s.meals.includes(meal))return [];
  return library(s).filter(r=>r.meal.includes(meal)&&allowed(r,s,meal)&&cartFor(r.items,offers,s))
    .map(r=>({id:r.id,name:r.name,min:r.min})).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
}
const needs=s=>({needMeat:s.diet==='any'&&s.meals.some(m=>m!=='breakfast'),needDairy:s.diet!=='vegan'});
const slotsFor=s=>Array.from({length:s.days},(_,d)=>s.meals.map(meal=>({d:d+1,meal}))).flat();
const addRecipe=(items,r,servings)=>{for(const [k,q] of Object.entries(r.items))items[k]=(items[k]??0)+q*servings;return items;};
const flavorBonus=(r,s)=>r.flavored?(s.profile==='quick'?650:7500):0;
const sourceBonus=(r,s)=>s.objective==='varied'&&r.source&&r.photo?11500:0;
const recentPenalty=(r,s)=>s.objective==='varied'&&s.recentRecipes.has(r.id)?9500:0;
// Compare unused value across the combined basket.
const unusedValue=cart=>cart.total-cart.consumed;
const packScore=cart=>cart.total*.53+unusedValue(cart)*1.8;
export function plan(settingsInput,offers) {
  const s=settings(settingsInput);
  const all=library(s);
  const options=Object.fromEntries(s.meals.map(m=>[m,all.filter(r=>r.meal.includes(m)&&allowed(r,s,m)&&!!cartFor(r.items,offers,s))]));
  const empty=s.meals.filter(m=>!options[m].length);
  if(empty.length)return {ok:false,reason:'Не нашлось подходящих рецептов: '+empty.map(m=>meals[m].toLowerCase()).join(', ')+'. '+(s.externalOnly?'Проверь время и другие ограничения или сними галочку «Только рецепты других пользователей».':'Проверь время, технику, исключения и режим наличия.'),target:rub(s.target)};
  const slots=slotsFor(s).map(slot=>{
    const pin=s.pins.get(slot.d+'-'+slot.meal);
    return {...slot,pin,choices:pin?options[slot.meal].filter(r=>r.id===pin):options[slot.meal]};
  });
  const blocked=slots.find(slot=>slot.pin&&!slot.choices.length);
  if(blocked)return {ok:false,reason:'Ручной выбор на день '+blocked.d+' ('+meals[blocked.meal].toLowerCase()+') не подходит под новые ограничения или наличие. Измени его в «Выбрать блюдо самому».',target:rub(s.target)};
  let cheapest=null;
  const {needMeat,needDairy}=needs(s);
  const dayEnd=s.meals.at(-1);
  const diversity=s.objective!=='cheap';
  function beam(strict,cheap,requireFood) {
    let states=[{items:{},chosen:[],counts:{},total:0,unpriced:0,penalty:0}];
    const packs=s.objective==='packs'&&!cheap;
    const score=(c)=>(packs?packScore(c):c.total*(cheap?1:.38))+c.penalty+c.unpriced*140;
    for(const slot of slots) {
      const next=new Map();
      const reserved=slots.filter(z=>z.d===slot.d&&z.meal!==slot.meal&&z.pin).flatMap(z=>z.choices);
      for(const x of states) for(const r of slot.choices) {
        const prev=x.chosen.filter(d=>d.d===slot.d);
        if(!slot.pin&&(prev.some(d=>d.recipe.id===r.id)||reserved.some(z=>z.id===r.id)))continue;
        if(!slot.pin&&r.family==='toast'&&(prev.some(d=>d.recipe.family==='toast')||reserved.some(z=>z.family==='toast')))continue;
        const meat=r.meat||prev.some(d=>d.recipe.meat), dairy=r.dairy||prev.some(d=>d.recipe.dairy);
        const missing=(needMeat&&!meat?1:0)+(needDairy&&!dairy?1:0);
        if(requireFood&&slot.meal===dayEnd&&missing)continue;
        if(requireFood&&slot.meal!==dayEnd){
          const later=s.meals.slice(s.meals.indexOf(slot.meal)+1).flatMap(m=>options[m]);
          if((needMeat&&!meat&&!later.some(z=>z.meat))||(needDairy&&!dairy&&!later.some(z=>z.dairy)))continue;
        }
        const items=addRecipe({...x.items},r,s.servings);
        const cart=cartFor(items,offers,s);
        if(!cart||(strict&&cart.total>s.limit))continue;
        const repeats=x.counts[r.id]??0;
        const likes=r.theme.filter(t=>s.prefer.includes(t)).length;
        const counts={...x.counts,[r.id]:repeats+1};
        const sameFamily=prev.some(z=>z.recipe.family===r.family);
        const prevSlot=x.chosen.filter(z=>z.meal===slot.meal).at(-1);
        const consecutive=prevSlot?.recipe.id===r.id;
        const c={items,counts,total:cart.total,consumed:cart.consumed,unpriced:cart.unpriced,
          penalty:x.penalty+staplePenalty(r,s,slot.meal)*(cheap?.7:1)+(!requireFood&&slot.meal===dayEnd?(needMeat&&!meat?27000:0)+(needDairy&&!dairy?19000:0):0)+
            (cheap?repeats*80+Number(sameFamily)*610+profilePenalty(r,s.profile)*.22:
            repeats*6600+Number(sameFamily)*5600+Number(consecutive)*6000-likes*1100+r.min*3+profilePenalty(r,s.profile)-(flavorBonus(r,s)+discoveryBonus(r,s))*(packs?.35:1)-(repeats?0:sourceBonus(r,s))+recentPenalty(r,s)),
          chosen:[...x.chosen,{...slot,recipe:r}]};
        const key=Object.keys(items).sort().map(k=>k+':'+items[k]).join('|')+
          '#'+Object.keys(counts).sort().map(k=>k+counts[k]).join('|')+'#'+prev.map(z=>z.recipe.id).join(',')+','+r.id;
        const old=next.get(key);
        if(!old||score(c)<score(old))next.set(key,c);
      }
      states=[...next.values()].sort((a,b)=>score(a)-score(b)).slice(0,80);
      if(!states.length)return null;
    }
    return states[0];
  }
  let best=beam(true,!diversity,true)??(diversity?beam(true,true,true):null)??beam(true,!diversity,false)??(diversity?beam(true,true,false):null);
  if(!best){
    cheapest=beam(false,true,false);
    if(!cheapest)return {ok:false,reason:'Не получилось собрать полное меню с этими настройками.',target:rub(s.target)};
    if(!s.allowOver)return {ok:false,reason:'В рамках лимита вариант не найден. Увеличь бюджет, отметь продукты дома или разреши показать вариант выше лимита.',target:rub(s.target),found:rub(cheapest.total)};
    best=beam(false,!diversity,true)??cheapest;
  }
  return finish(s,best.chosen,cartFor(best.items,offers,s));
}
function finish(s,chosen,cart){
  const offers=Object.fromEntries(cart.lines.map(l=>[l.key,l]));
  const {needMeat,needDairy}=needs(s);
  // Split each ingredient’s exact planned-use amount, in kopecks, among meals.
  const portions=chosen.map(()=>({}));
  for(const [key,line] of Object.entries(offers)){
    if(line.type==='pantry')continue;
    const shares=chosen.flatMap(({recipe},i)=>{const q=(recipe.items[key]??0)*s.servings;return q?[{i,raw:line.consume*q/line.qty}]:[]});
    for(const z of shares)z.cost=Math.floor(z.raw);
    const extra=line.consume-shares.reduce((sum,z)=>sum+z.cost,0);
    shares.sort((a,b)=>(b.raw-b.cost)-(a.raw-a.cost)||a.i-b.i);
    shares.forEach((z,i)=>portions[z.i][key]=z.cost+Number(i<extra));
  }
  const menu=chosen.map(({d,meal,recipe},i)=>{
    const priceParts=portions[i], total=Object.values(priceParts).reduce((a,b)=>a+b,0),photo=credits[recipe.id]??recipe.photo??null;
    return {d,meal,id:recipe.id,name:recipe.name,min:recipe.min,description:recipe.description??'',sourceSummary:recipe.sourceSummary===true,steps:recipe.steps,portions:s.servings,equipment:recipe.equipment,kcal:recipe.kcal,protein:recipe.protein,
    family:recipe.family,meat:recipe.meat,dairy:recipe.dairy,hasDairy:recipe.hasDairy,source:recipe.source??null,reading:reading[recipe.id]??null,photo,
    image:photo?.url??'/dish/'+recipe.id+'.svg',mealCost:rub(total),perPerson:rub(total/s.servings),
    ingredients:Object.entries(recipe.items).map(([k,q])=>({key:k,name:ingredient[k][0],unit:ingredient[k][1],qty:q*s.servings,
      cost:rub(priceParts[k]??0),priceType:offers[k]?.type,pack:offers[k]?.pack,packPrice:rub(offers[k]?.price??0),specific:offers[k]?.specific,url:offers[k]?.url,maker:offers[k]?.maker}))};
  });
  const gaps=[]; for(let d=1;d<=s.days;d++){const today=menu.filter(r=>r.d===d);const missing=[needMeat&&!today.some(r=>r.meat)?'мяса':'',needDairy&&!today.some(r=>r.dairy)?'молочного':''].filter(Boolean);if(missing.length)gaps.push('день '+d+' — без '+missing.join(' и '));}
  return {ok:true,profile:s.profile,gaps,target:rub(s.target),limit:rub(s.limit),total:rub(cart.total),consumed:rub(cart.consumed),
    unused:rub(unusedValue(cart)),packUsage:cart.total>0?Math.round(cart.consumed/cart.total*100):null,
    perPersonDay:Math.round(cart.total/(s.servings*s.days))/100,
    difference:rub(s.target-cart.total),aboveLimit:cart.total>s.limit,
    unpriced:cart.unpriced,unchecked:cart.unchecked,menu,
    cart:cart.lines.map(l=>({...l,price:rub(l.price),cost:rub(l.cost),consume:rub(l.consume)}))};
}

export function replaceMeal(settingsInput,offers,{current,day,meal,options={},seen,recipeId}={}){
  const s=settings(settingsInput), slots=slotsFor(s), all=library(s);
  const target=slots.findIndex(slot=>slot.d===day&&slot.meal===meal);
  const fail=(reason,found)=>({ok:false,reason,...(found==null?{}:{found:rub(found)})});
  if(target<0||!Array.isArray(current)||current.length!==slots.length)return fail('Меню изменилось. Собери его заново.');
  const chosen=slots.map((slot,i)=>({...slot,recipe:all.find(r=>r.id===current[i]&&r.meal.includes(slot.meal)&&allowed(r,s,slot.meal))}));
  if(chosen.some(x=>!x.recipe))return fail('Меню не соответствует настройкам. Собери его заново.');
  if(recipeId!=null){
    const r=all.find(r=>r.id===recipeId&&r.meal.includes(meal)&&allowed(r,s,meal));
    if(!r)return fail('Этот рецепт не подходит под время, технику или другие ограничения.');
    chosen[target]={...slots[target],recipe:r};
    const cart=cartFor(chosen.reduce((acc,x)=>addRecipe(acc,x.recipe,s.servings),{}),offers,s);
    if(!cart)return fail('Для этого меню не хватает товаров с выбранными условиями наличия.');
    if(cart.total>s.limit&&!s.allowOver)return fail('Этот рецепт выводит корзину за бюджет. Меню не изменено.',cart.total);
    return finish(s,chosen,cart);
  }
  if(options?.meat===true&&s.diet!=='any')return fail('Мясо недоступно при выбранном типе рациона. Измени тип рациона и собери меню заново.');
  const avoidMilk=options?.dairy==='milk', avoidDairy=options?.dairy==='all', mild=options?.mild===true;
  const prior=chosen[target].recipe;
  const fixed=chosen.filter((_,i)=>i!==target), dayFixed=fixed.filter(x=>x.d===day);
  const items=fixed.reduce((acc,x)=>addRecipe(acc,x.recipe,s.servings),{});
  if(!cartFor(items,offers,s))return fail('Для остальных блюд изменились цены или наличие. Старое меню оставлено без изменений.');
  const {needMeat,needDairy}=needs(s), used=new Set(Array.isArray(seen)?seen.slice(-24):[]);
  const candidates=[];
  for(const r of all){
    if(r.id===prior.id||!r.meal.includes(meal)||!allowed(r,s,meal)||dayFixed.some(x=>x.recipe.id===r.id))continue;
    if((options?.meat===true&&!r.meat)||(avoidMilk&&r.items.milk)||(avoidDairy&&r.hasDairy)||(mild&&r.items.adjika))continue;
    const cart=cartFor(addRecipe({...items},r,s.servings),offers,s);if(!cart)continue;
    const noMeat=needMeat&&!r.meat&&!dayFixed.some(x=>x.recipe.meat), noDairy=needDairy&&!r.dairy&&!dayFixed.some(x=>x.recipe.dairy);
    const repeats=fixed.filter(x=>x.recipe.id===r.id).length, sameFamily=dayFixed.some(x=>x.recipe.family===r.family);
    const likes=r.theme.filter(t=>s.prefer.includes(t)).length;
    const weight=s.objective==='cheap'?1:.27;
    const score=(s.objective==='packs'?packScore(cart):cart.total*weight)+staplePenalty(r,s,meal)+profilePenalty(r,s.profile)-flavorBonus(r,s)-discoveryBonus(r,s)-sourceBonus(r,s)+repeats*3100+Number(sameFamily)*2600-likes*1100+Number(noMeat)*22000+Number(noDairy&&!avoidDairy)*11500;
    candidates.push({r,cart,score,seen:used.has(r.id)});
  }
  if(!candidates.length)return fail('Другого блюда с такими условиями нет. Попробуй убрать один фильтр; текущее блюдо не изменено.');
  const within=candidates.filter(x=>x.cart.total<=s.limit), cheapest=candidates.reduce((a,b)=>a.cart.total<=b.cart.total?a:b);
  if(!within.length&&!s.allowOver)return fail('Подходящие замены выходят за бюджет. Текущее блюдо не изменено.',cheapest.cart.total);
  const best=(within.length?within:candidates).sort((a,b)=>Number(a.seen)-Number(b.seen)||a.score-b.score||a.r.id.localeCompare(b.r.id))[0];
  chosen[target]={...slots[target],recipe:best.r};
  return finish(s,chosen,best.cart);
}
