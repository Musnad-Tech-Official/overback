/** Align specification values by their actual label, preserving missing values and embedded colons. */
export function comparisonSpecs(columns:readonly (readonly string[])[]){
 const maps=columns.map(specs=>{const map=new Map<string,string>();for(const spec of specs){const split=spec.indexOf(':');if(split<1)continue;const label=spec.slice(0,split).trim(),value=spec.slice(split+1).trim();if(!label||!value)continue;map.set(label,map.has(label)?map.get(label)+' / '+value:value)}return map});
 const labels=[...new Set(maps.flatMap(map=>[...map.keys()]))];
 return labels.map(label=>({label,values:maps.map(map=>map.get(label)??'—')}));
}
