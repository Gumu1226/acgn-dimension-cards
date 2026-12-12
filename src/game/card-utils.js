const owns=(object,key)=>Object.prototype.hasOwnProperty.call(object,key);
const last=items=>items[items.length-1];
function lastIndexWhere(items,test){
  for(let i=items.length-1;i>=0;i--)if(test(items[i]))return i;
  return -1;
}
const lastWhere=(items,test)=>items?items[lastIndexWhere(items,test)]:undefined;
const TOTAL = 100_000_000_000;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const tokens = value => value.split('/');
const randomFor = (id, salt = 0) => {
  const mix = seed => {
    let x = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad);
    x = Math.imul(x ^ (x >>> 15), 0x735a2d97);
    return x ^ (x >>> 15);
  };
  const high = Math.floor(id / 4294967296);
  let a=mix((id|0)^salt), b=mix(high^salt^0x85ebca6b);
  let c=mix((id|0)^0x9e3779b9), d=mix(high^0x6d2b79f5);
  return () => {
    const value=(a+b+d)|0;
    d=(d+1)|0;
    a=b^(b>>>9);
    b=(c+(c<<3))|0;
    c=(((c<<21)|(c>>>11))+value)|0;
    return (value>>>0)/4294967296;
  };
};
const pick = (items, rng) => items[Math.floor(rng()*items.length)];
const RARITIES = [
  {key:'N', threshold:TOTAL, label:'常见', rank:'常见分布', short:'普通'},
  {key:'R', threshold:1_000_000_000, label:'稀有', rank:'前100分之一', short:'前百分之一'},
  {key:'SR', threshold:10_000_000, label:'超稀有', rank:'前10000分之一', short:'前万分之一'},
  {key:'SSR', threshold:100_000, label:'极稀有', rank:'前1000000分之一', short:'前百万分之一'},
  {key:'UR', threshold:1_000, label:'至臻', rank:'前100000000分之一', short:'前亿分之一'},
];

export { owns, last, lastIndexWhere, lastWhere, TOTAL, clamp, tokens, randomFor, pick, RARITIES };
