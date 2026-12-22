
import {ingredient,stores,productDetails,sourceURL,makerLinks} from './data.mjs';
import * as p from './pyat-prices.mjs';
export function productReference(chain,key){
  const row=ingredient[key];
  const direct=chain==='pyat'?p.pyatProductLinks[key]:null;
  if(direct)return {url:direct,label:p.pyatSnapshot[key]?.product??productDetails[chain]?.[key]?.name??'Карточка товара',kind:direct.includes('/catalog/')?'category':'product'};
  if(row?.[chain==='vkus'?6:7])return {url:sourceURL(chain,key),label:productDetails[chain]?.[key]?.name??'Карточка товара',kind:'product'};
  const category=chain==='pyat'?p.pyatCategoryLinks?.[key]:null;
  if(category)return {url:category,label:'Категория в каталоге',kind:'category'};
  if(makerLinks[key])return {url:makerLinks[key],label:'Карточка производителя',kind:'maker'};
  return {url:'https://yandex.ru/search/?text='+encodeURIComponent('site:'+(chain==='vkus'?'vkusvill.ru':'5ka.ru')+' '+(row?.[0]??'')),label:'Поиск по названию',kind:'search'};
}
export const productReferences=Object.fromEntries(Object.keys(stores).map(c=>[c,Object.fromEntries(Object.keys(ingredient).map(k=>[k,productReference(c,k)]))]));
