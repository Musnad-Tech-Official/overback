/** Allowlisted navigation only, never a payment or automatic checkout instruction. */
export function authDestination(value:unknown):'/'|'/cart'|'/my-shop'|'/delete-account'{return value==='home'?'/':value==='cart'?'/cart':value==='delete-account'?'/delete-account':'/my-shop';}
export function checkoutPhase(hasHold:boolean,hasQuote:boolean):1|2|3{return hasHold?3:hasQuote?2:1;}

/** A preview may quote real prices without permitting a real purchase. */
export function checkoutAvailability(enabled:boolean,hasQuote:boolean){
 return enabled?{showReserve:hasQuote,message:null}: {showReserve:false,message:hasQuote?'تم حساب الإجمالي. إرسال الطلب غير متاح في هذه النسخة التجريبية، ولم يُحجز المخزون.':'يمكنك حساب السعر ورسوم التوصيل. إرسال الطلب غير متاح في هذه النسخة التجريبية.'};
}

/** The deployment flag and confirmed server state are both required. Unknown fails closed. */
export function checkoutGate(flag:boolean,state:'pending'|'failed'|'ready'|'blocked'){
 return {enabled:flag&&state==='ready',message:!flag?null:state==='pending'?'جارٍ التحقق من توفر الشراء…':state==='failed'?'تعذر التحقق من توفر الشراء. أعد المحاولة.':state==='blocked'?'الشراء غير متاح حالياً لأن إعداد المتجر المالي لم يكتمل. يمكنك مراجعة السعر والتوصيل، ولم يُحجز المخزون.':null};
}
