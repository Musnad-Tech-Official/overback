import type {z} from 'zod';
import type {shoppingStateSchema} from '@overback/validation';
export type ShoppingState=z.infer<typeof shoppingStateSchema>;
export type ShoppingData=Pick<ShoppingState,'cart'|'favorites'>;
// Migration of guest state is an idempotent union (max quantity, not addition).
// Preserve account rows first; return overflow explicitly rather than silently discard.
export function mergeGuestShopping(account:ShoppingData,guest:ShoppingData){
 const cart=account.cart.map(r=>({...r})),favorites=[...account.favorites],remaining:ShoppingData={cart:[],favorites:[]};
 for(const row of guest.cart){const index=cart.findIndex(r=>r.variantId===row.variantId);if(index>=0){cart[index]={...cart[index]!,quantity:Math.max(cart[index]!.quantity,row.quantity)};}else if(cart.length<30)cart.push({...row});else remaining.cart.push({...row});}
 for(const id of guest.favorites){if(favorites.includes(id))continue;if(favorites.length<100)favorites.push(id);else remaining.favorites.push(id);}
 return {data:{cart,favorites},remaining};
}
// Three-way rebase preserves remote changes to untouched variants. Conflicting
// changes to the same cart row require a user decision, never a silent overwrite.
export function rebaseShopping(base:ShoppingData,local:ShoppingData,remote:ShoppingData){
 const ids=[...new Set([...base.cart,...local.cart,...remote.cart].map(r=>r.variantId))];
 const qty=(state:ShoppingData,id:string)=>state.cart.find(r=>r.variantId===id)?.quantity??0;
 const conflicts:string[]=[],cart:ShoppingData['cart']=[];
 for(const id of ids){const b=qty(base,id),l=qty(local,id),r=qty(remote,id);if(l!==b&&r!==b&&l!==r)conflicts.push(id);const n=l===b?r:r===b||l===r?l:r;if(n)cart.push({variantId:id,quantity:n});}
 const favIds=[...new Set([...remote.favorites,...local.favorites,...base.favorites])];
 const favorites=favIds.filter(id=>{const b=base.favorites.includes(id),l=local.favorites.includes(id),r=remote.favorites.includes(id);return l===b?r:l;});
 return {data:{cart,favorites},conflicts,overflow:cart.length>30||favorites.length>100};
}
