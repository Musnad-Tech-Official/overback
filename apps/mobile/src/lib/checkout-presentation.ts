/** Allowlisted navigation only, never a payment or automatic checkout instruction. */
export function authDestination(value:unknown):'/cart'|'/my-shop'{return value==='cart'?'/cart':'/my-shop';}
export function checkoutPhase(hasHold:boolean,hasQuote:boolean):1|2|3{return hasHold?3:hasQuote?2:1;}

/** A preview may quote real prices without permitting a real purchase. */
export function checkoutAvailability(enabled:boolean,hasQuote:boolean){
 return enabled?{showReserve:hasQuote,message:null}: {showReserve:false,message:hasQuote?'تم حساب الإجمالي. إرسال الطلب غير متاح في هذه النسخة التجريبية، ولم يُحجز المخزون.':'يمكنك حساب السعر ورسوم التوصيل. إرسال الطلب غير متاح في هذه النسخة التجريبية.'};
}
