/** Allowlisted navigation only, never a payment or automatic checkout instruction. */
export function authDestination(value:unknown):'/cart'|'/my-shop'{return value==='cart'?'/cart':'/my-shop';}
export function checkoutPhase(hasHold:boolean,hasQuote:boolean):1|2|3{return hasHold?3:hasQuote?2:1;}
