import {bulkNutrition,bulkGroups} from './recipe-roll-02.mjs';
export const dairyKeys=[...bulkGroups.dairy,'milk','curd','yogurt','smetana','cheese','butter'];
export const meatKeys=[...bulkGroups.meat,'chicken','turkey','pork','porkmince','beefmince','mixedmince','bacon'];
const vegKeys=[...bulkGroups.vegetable,'potatoes','carrot','cabbage','onion','frozen','tomatoes','cucumber','pepper','mushroom','eggplant','beet','iceberg','sauerkraut','picklesdrained'];
const nutrient={oats:[370,13],milk:[52,3],eggs:[72,6.3],apple:[52,.3],curd:[121,17],rice:[350,7],buck:[343,13],pasta:[350,12],chicken:[120,23],turkey:[115,23],fish:[90,18],potatoes:[77,2],carrot:[41,.9],onion:[40,1.1],cabbage:[25,1.3],frozen:[60,3],tomatoes:[32,1.5],lentils:[350,24],beans:[105,7],bread:[240,8],oil:[825,0],banana:[89,1.1],flour:[350,10],cucumber:[15,.7],yogurt:[70,8],maggi:[24,.3],teriyaki:[130,3],mustard:[130,6],paprika:[282,14],adjika:[105,3],khmeli:[280,11],smetana:[183,2.7],garlic:[149,6.4],dill:[43,3.5],walnut:[654,15],lavash:[265,8],soy:[55,5],honey:[304,.3],lemon:[29,1],sesame:[573,18],roundrice:[350,7],tuna:[115,25],greentea:[0,0],coconut:[160,1.5],chickpea:[132,7],curry:[325,12],cheese:[352,24],mushroom:[22,3],pepper:[27,1],cinnamon:[247,4]};
// Approximate values per 100 g/ml, except tuna_can (per can).
Object.assign(nutrient,{sugar:[400,0],mixedmince:[250,16],butter:[748,.5],salt:[0,0],blackpepper:[251,10],spaghetti:[350,12],bacon:[350,13],pork:[220,18],eggplant:[24,1],vinegar:[20,0],splitpeas:[300,20],beefmince:[220,18],beet:[45,1.5],picklesdrained:[15,.5],beansgross:[80,5],ginger:[80,1.8],porkmince:[260,17],orange:[47,.9],peanuts:[590,25],iceberg:[14,.9],peasgross:[60,4],tuna_can:[150,30],lasagna:[350,12],sauerkraut:[20,1.5]});
Object.assign(nutrient,bulkNutrition);
const cook={curdapple:[],yogurtbowl:[],noheatbeans:[],curdsalad:[],crunchbeans:[],smoothie:['blender'],microwoats:['microwave'],microwpot:['microwave'],veganmicrow:['microwave'],ovenapple:['oven'],chickoven:['oven'],fishoven:['oven'],airtenders:['air'],multichick:['multi'],eggtoast:['stove','pan'],pancake:['stove','pan'],syrniki:['stove','pan'],potegg:['stove','pan'],tomatoegg:['stove','pan'],beantoast:['stove','pan'],beancabbage:['stove','pan'],chickstew:['stove','pot'],chicksoup:['stove','pot'],potlentil:['stove','pan'],cabbageegg:['stove','pan'],curdpasta:['stove','pot'],buckyegg:['stove','pot'],beanpot:['stove','pot'],maggichick:['stove','pan'],turkeysalad:['stove','pan'],appleoats:['stove','pot'],bananaoats:['stove','pot'],milletfree:['stove','pot'],risemilk:['stove','pot'],buckbanana:['stove','pot'],lentilsoup:['stove','pot'],pastsoup:['stove','pot']};
export function decorate(recipe){
 const x=recipe.items, sum=keys=>keys.reduce((a,k)=>a+(x[k]??0),0);
 let kcal=0,protein=0; for(const [k,q] of Object.entries(x)){const v=nutrient[k]; if(!v)continue;const f=q/(['eggs','maggi','tuna_can'].includes(k)?1:100);kcal+=v[0]*f;protein+=v[1]*f;}
 const vegetable=sum(vegKeys), fruit=sum(['apple','banana']);
 const family=recipe.family??(x.bread?'toast':recipe.id==='smoothie'?'drink':recipe.id==='syrniki'||recipe.id==='pancake'?'griddle':recipe.id.includes('soup')?'soup':recipe.id.includes('salad')||['noheatbeans','crunchbeans'].includes(recipe.id)?'salad':x.pasta?'pasta':x.rice?'rice':x.buck?'buck':x.oats?'oats':recipe.id==='maggichick'?'fillet':x.potatoes?'potato':x.eggs?'egg':x.yogurt||x.curd?'dairy':x.fish?'fillet':'stew');
 return {...recipe,equipment:recipe.equipment??cook[recipe.id]??['stove','pot','pan'],family,kcal:Math.round(kcal/5)*5,protein:Math.round(protein),vegetable,fruit,meat:sum(meatKeys)>0,dairy:sum(dairyKeys)>=40,hasDairy:sum(dairyKeys)>0};
}
export function profilePenalty(r,profile){
 const main=!r.meal.includes('breakfast');
 const v=main?r.vegetable:r.fruit;
 switch(profile){
  case 'balanced': return Math.max(0,(main?120:75)-v)*12+Math.max(0,(main?23:14)-r.protein)*135;
  case 'bulk': return Math.max(0,(main?640:540)-r.kcal)*12+Math.max(0,(main?33:23)-r.protein)*135;
  case 'sport': return Math.max(0,(main?33:23)-r.protein)*245+Math.max(0,320-r.kcal)*3;
  case 'light': return Math.max(0,r.kcal-(main?440:370))*14+Math.max(0,(main?115:70)-v)*15+Math.max(0,(main?24:15)-r.protein)*100;
  case 'hearty': return Math.max(0,(main?520:430)-r.kcal)*10+Math.max(0,(main?25:16)-r.protein)*100;
  case 'quick': return r.min*160;
  default:return 0;
 }
}
