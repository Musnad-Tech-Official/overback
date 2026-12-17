// Explicit allowlist: never expose database error text or private details to staff.
const groups:Record<string,readonly string[]>={
 'cancellation-unavailable':['prepaid_cancellation_not_allowed','allocation_unavailable','order_unavailable'],
 'check-input':['invalid_prepaid_cancellation','invalid_return_refund'],
 'policy-ineligible':['return_policy_ineligible','return_requires_delivery'],
 'quantity-conflict':['return_quantity_exceeded','partial_must_be_less_than_full','invalid_partial_line','invalid_partial_inspection'],
 'state-changed':['return_not_approved','return_not_received','return_unavailable','partial_return_unavailable','partial_inspection_required','failed_prepaid_return_required','return_payment_not_verified','exchange_refund_required'],
 'operation-conflict':['prepaid_cancellation_conflict','return_request_conflict','return_review_conflict','return_inspection_conflict','return_refund_conflict','exchange_conflict','exchange_return_exists'],
 'stock-conflict':['return_stock_already_reversed','stock_unavailable','return_expired_stock','lot_unavailable','return_stock_issue_missing'],
 'account-unavailable':['return_original_account_required','return_account_unavailable'],
 'insufficient-funds':['return_insufficient_account_balance'],
 'reference-used':['refund_reference_already_used'],
 'accounting-required':['return_accounting_missing','return_rounding_requires_review'],
 'replacement-ineligible':['exchange_replacement_ineligible','exchange_unavailable'],
};
export function returnFailure(error:unknown):string{
 const code=typeof error==='object'&&error!==null&&'message' in error?error.message:null;
 if(typeof code!=='string')return 'failed';
 for(const [result,values] of Object.entries(groups))if(values.includes(code))return result;
 return 'failed';
}
const messages:Record<string,string>={
 'check-input':'راجع الحقول المطلوبة وأكّد العملية قبل الإرسال.',
 'cancellation-unavailable':'تعذر إلغاء الطلب. راجع حالة الشحنة وحجز البضاعة قبل المتابعة.',
 'policy-ineligible':'الطلب غير مؤهل للإرجاع حسب حالة التسليم أو السياسة المعتمدة.',
 'quantity-conflict':'الكميات غير مطابقة للكميات المؤهلة للإرجاع. راجع البنود والمرتجعات السابقة.',
 'state-changed':'حالة الطلب أو المرتجع لا تسمح بهذه العملية. حدّث السجل قبل المتابعة.',
 'operation-conflict':'سبق تسجيل عملية ببيانات مختلفة. راجع السجل قبل إعادة المحاولة.',
 'stock-conflict':'تعارضت بيانات المخزون أو صلاحية الدفعة. راجع الفحص والحركات قبل الترحيل.',
 'account-unavailable':'الحساب الأصلي غير متاح أو غير مطابق. راجع الحسابات المالية.',
 'insufficient-funds':'رصيد الحساب الأصلي غير كافٍ لتسجيل الاسترداد.',
 'reference-used':'مرجع رد الأموال مستخدم سابقاً. راجع كشف الحساب قبل المتابعة.',
 'accounting-required':'لم تكتمل البيانات المحاسبية المطلوبة. راجع المحاسب قبل المتابعة.',
 'replacement-ineligible':'الطلب البديل غير مؤهل للربط. اختر طلباً مسلّماً صالحاً لنفس العميل.',
};
export function returnFailureMessage(result:string){
 return Object.hasOwn(messages,result)?messages[result]:'تعذر تأكيد العملية. راجع السجل قبل إعادة المحاولة.';
}
