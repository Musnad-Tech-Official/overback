'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {idSchema} from '@overback/validation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';

const messages:Record<string,string>={
 insufficient_balance:'رصيد الحساب لا يغطي المبلغ. اختر حسابًا آخر أو راجع الرصيد.',
 account_unavailable:'الحساب متوقف أو بعملة أخرى. راجع الحسابات المالية.',
 expense_conflict:'استُخدم مرجع العملية سابقًا. راجع السجل قبل إنشاء سند جديد.',
 expense_reversed:'سبق عكس هذا السند. حدّث السجل.',
 invalid_expense:'تحقق من المبلغ والبيان وحساب الدفع.',
 accounting_required:'يلزم إكمال إعداد المحاسبة أولًا.'
};
export async function saveExpense(_:string, form:FormData):Promise<string>{
 if(!hasAuthConfig()||process.env.OVERBACK_REPORTS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(), access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const action=form.get('action'),request=form.get('request'),reason=String(form.get('reason')??'').trim();
 if(!idSchema.safeParse(request).success||form.get('confirmed')!=='yes'||reason.length<3||reason.length>250||
   (action!=='pay'&&action!=='reverse'))return 'راجع البيانات وتأكيد العملية.';
 const amount=String(form.get('amount')??'').trim();
 const input=action==='pay'?{action,request,reason,amount,account:form.get('account'),category:form.get('category')}:
   {action,request,reason,original:form.get('original')};
 if(action==='pay'&&(!/^[0-9]{1,12}([.][0-9]{1,2})?$/.test(amount)||!/[1-9]/.test(amount)))return messages.invalid_expense!;
 const retry='تعذّر تأكيد الحفظ. أعد المحاولة بنفس البيانات أو راجع سجل السندات.';
 try {
  const {data,error}=await client.rpc('overback_owner_expenses',{p_input:input});
  if(error)return Object.hasOwn(messages,error.message)?messages[error.message]!:retry;
  if(data?.id!==request)return retry;
 } catch {return retry}
 revalidatePath('/reports');
 revalidatePath('/reports/expenses');
 revalidatePath('/payments/accounts/details');
 redirect('/reports/expenses?result='+action);
}
