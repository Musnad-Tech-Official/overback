import {useState,useRef} from 'react';
import {Platform,View} from 'react-native';
import {Icon} from './icons';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {AmountRow} from './commerce-primitives';
import {StatusBadge} from './design-primitives';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadTransfer,submitTransfer,receiptPresent,transferKeys,orderKeys} from '@overback/api';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {formatCatalogPrice} from '../lib/catalog';
import {checkoutTestEnabled,nativeTransferTestEnabled} from '../lib/checkout-config';
import {Surface} from './store-layout';
import {Button,Field,Notice} from './ui';
import {ReceiptPicker} from './receipt-picker';
import {PaymentLogo} from './payment-logo';
const labels={awaiting_proof:'بانتظار الإيصال',submitted:'بانتظار مراجعة التحويل',verified:'تم التحقق من وصول المبلغ',rejected:'مرفوض — راجع الإدارة'} as const;
export function TransferDetails({userId,orderId}:{userId:string;orderId:string}){
 const {colors}=useTheme(),qc=useQueryClient(),[reference,setReference]=useState(''),[uploaded,setUploaded]=useState(false),[uploading,setUploading]=useState(false);
 const submitting=useRef(false);
 const q=useQuery({queryKey:transferKeys.own(userId,orderId),queryFn:({signal})=>loadTransfer(getAuthClient(),orderId,signal),gcTime:0,staleTime:0});
 const allowed=checkoutTestEnabled&&(Platform.OS==='web'||nativeTransferTestEnabled);
 const proofKey=[...transferKeys.own(userId,orderId),'receipt-present'] as const;
 const proof=useQuery({queryKey:proofKey,enabled:allowed&&q.data?.status==='awaiting_proof',queryFn:({signal})=>receiptPresent(getAuthClient(),orderId,signal),gcTime:0,staleTime:0});
 const present=uploaded||proof.data===true;
 const assertOwner=()=>{if(!allowed||useAuthStore.getState().session?.user.id!==userId)throw Error('transfer unavailable')};
 const upload=useMutation({mutationKey:['receipt-upload',userId,orderId],gcTime:0,retry:false,mutationFn:async({bytes,mime}:{bytes:ArrayBuffer;mime:string})=>{assertOwner();const {error}=await getAuthClient().storage.from('payment-receipts').upload(orderId+'/receipt',bytes,{contentType:mime,upsert:false});assertOwner();if(error&&!await receiptPresent(getAuthClient(),orderId))throw error;assertOwner();return true},onSuccess:()=>{assertOwner();setUploaded(true);qc.setQueryData(proofKey,true)}});
 const submit=useMutation({mutationFn:()=>{assertOwner();return submitTransfer(getAuthClient(),orderId,reference)},onSuccess:async()=>{setReference('');await Promise.all([qc.invalidateQueries({queryKey:transferKeys.own(userId,orderId)}),qc.invalidateQueries({queryKey:orderKeys.own(userId)})])},onSettled:()=>{submitting.current=false},gcTime:0});
 if(q.isPending)return <Notice>جارٍ تحميل تفاصيل التحويل…</Notice>;
 if(q.isError||!q.data)return <Button label="إعادة تحميل التحويل" variant="secondary" onPress={()=>void q.refetch()}/>;
 const t=q.data,deadline=Date.parse(t.proof_due_at);
 return <View className="gap-4"><View className="rounded-2xl p-4 gap-3" style={{backgroundColor:colors.surface}}><View className="flex-row-reverse items-center gap-3"><PaymentLogo path={t.destination_snapshot.logo_path} provider={t.destination_snapshot.provider}/><View style={{flex:1,gap:6}}><AppText style={{color:colors.text,fontSize:16,fontWeight:'700',textAlign:'right'}}>{t.destination_snapshot.provider}</AppText><StatusBadge label={labels[t.status]} tone={t.status==='verified'?'success':t.status==='rejected'?'danger':'warning'}/></View></View>{t.status==='awaiting_proof'&&<>
 <View className="gap-3 p-3 rounded-xl" style={{backgroundColor:colors.background}}><AmountRow label="المستفيد" value={t.destination_snapshot.beneficiary}/><AppText style={{textAlign:'right',color:colors.muted}}>رقم الحساب</AppText><View className="rounded-lg p-3" style={{backgroundColor:colors.surface}}><AppText selectable style={{color:colors.text,fontSize:20,fontWeight:'700',textAlign:'left',writingDirection:'ltr'}}>{t.destination_snapshot.account_number}</AppText></View><AmountRow label="المبلغ المطلوب" value={formatCatalogPrice(t.expected_amount,t.currency_code)} total/>{!!t.destination_snapshot.instructions&&<AppText style={{color:colors.muted,textAlign:'right'}}>{t.destination_snapshot.instructions}</AppText>}<AppText style={{color:colors.muted,textAlign:'right',fontSize:13}}>مهلة الإيصال: {new Date(deadline).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</AppText></View>
 <Notice>هذه نسخة اختبارية؛ لا تحول أموالاً حقيقية. يجب مطابقة المبلغ والعملة مع الطلب.</Notice>
 {allowed?<><View className="flex-row-reverse items-center gap-2"><Icon name="receipt" size={22} color={colors.link}/><AppText style={{fontSize:16,fontWeight:'700',color:colors.text,textAlign:'right'}}>إرفاق إيصال التحويل</AppText></View>{!present&&proof.isPending&&<Notice>جارٍ التحقق من وجود إيصال سابق…</Notice>}
 {!present&&proof.isError&&<Button label="إعادة التحقق من الإيصال" variant="secondary" disabled={uploading||submit.isPending} onPress={()=>void proof.refetch()}/>}
 {deadline>Date.now()&&!present&&proof.isSuccess&&<ReceiptPicker disabled={submit.isPending||proof.isFetching} onBusy={setUploading} onFile={async(bytes,mime)=>{try{await upload.mutateAsync({bytes,mime})}finally{upload.reset()}}}/>}
 {!present&&proof.isSuccess&&deadline<=Date.now()&&<Notice>انتهت مهلة رفع الإيصال. تواصل مع الإدارة إذا كنت قد حولت المبلغ.</Notice>}
 {present&&<Notice>تم رفع الصورة. أدخل مرجع التحويل وأرسل الإيصال للمراجعة.</Notice>}
 <Field label="مرجع التحويل (مطلوب)" value={reference} onChangeText={setReference} maxLength={120} editable={!submit.isPending&&!uploading}/>
 <Button label="إرسال الإيصال للمراجعة" icon="check" disabled={!reference.trim()||uploading||!present} busy={submit.isPending} onPress={()=>{if(submitting.current||submit.isPending||upload.isPending||uploading||!present||!reference.trim())return;submitting.current=true;submit.mutate()}}/>
 {submit.isError&&<Notice>تعذر تقديم الإيصال. تحقق من رفع الصورة ومرجع التحويل. إذا رُفعت الصورة سابقاً فلا يلزم رفعها مجدداً.</Notice>}</>:<Notice>إرسال الإيصال غير مفعّل على هذه النسخة.</Notice>}
 </>}{t.status==='submitted'&&<Notice>تم إرسال الإيصال بنجاح. سيُراجع فريق المدفوعات التحويل قبل تأكيد الطلب.</Notice>}{t.customer_reference&&<Notice>{'مرجع التحويل: '+t.customer_reference}</Notice>}{t.review_note&&<Notice>{t.review_note}</Notice>}
 <Button label="تحديث حالة التحويل" variant="ghost" disabled={submit.isPending||uploading} onPress={()=>{void q.refetch();if(allowed&&t.status==='awaiting_proof')void proof.refetch()}}/></View></View>;
}
