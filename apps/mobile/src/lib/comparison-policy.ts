export type ComparisonSelection={categoryId:string|null;items:string[]};
export const emptyComparison=():ComparisonSelection=>({categoryId:null,items:[]});
export function toggleComparison(s:ComparisonSelection,id:string,categoryId:string,replace=false):ComparisonSelection{
 if(!id||!categoryId)return s;
 if(s.categoryId!==categoryId){if(s.items.length&&!replace)return s;return {categoryId,items:[id]}}
 if(s.items.includes(id)){const items=s.items.filter(i=>i!==id);return items.length?{categoryId,items}:emptyComparison()}
 return s.items.length<3?{categoryId,items:[...s.items,id]}:s;
}
export function removeComparison(s:ComparisonSelection,id:string):ComparisonSelection{
 const items=s.items.filter(i=>i!==id);return items.length?{categoryId:s.categoryId,items}:emptyComparison();
}
export const comparisonAllowed=(categories:readonly string[]|undefined,categoryId:string|null|undefined)=>!!categoryId&&categories?.includes(categoryId)===true;
