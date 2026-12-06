import {useState,useRef} from 'react';
import {useAuthStore} from '../state/app-state';
import {loadMyReturnSummaries,requestMyReturn,loadMyFailedRefunds} from '@overback/api';
import {TransferDetails} from './transfer-details';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadOrders,changeOrder,orderKeys,orderStatusLabels} from '@overback/api';
import {getAuthClient} from '../lib/auth-client';
import {formatCatalogPrice} from '../lib/catalog';
import {Surface,SectionHeading} from './store-layout';
import {Button,Notice,Field} from './ui';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function CustomerOrders({userId}:{userId:string}){
 const [page,setPage]=useState(0),[cancelId,setCancelId]=useState<string|null>(null),qc=useQueryClient(),{colors}=useTheme();
 const orders=useQuery({queryKey:[...orderKeys.own(userId),page],queryFn:({signal})=>loadOrders(getAuthClient(),{userId,page},signal),gcTime:0,staleTime:0});
 const cancel=useMutation({mutationFn:(id:string)=>changeOrder(getAuthClient(),id,'cancel'),onSuccess:async()=>{setCancelId(null);await Promise.all([qc.invalidateQueries({queryKey:orderKeys.own(userId)}),qc.invalidateQueries({queryKey:['catalog']})]);},gcTime:0});
 const enabled=process.env.EXPO_PUBLIC_OVERBACK_RETURNS_ENABLED==='true';
 const delivered=orders.data?.rows.filter(o=>o.status==='delivered').map(o=>o.id)??[];
 const returns=useQuery({queryKey:['own-returns',userId,delivered],enabled:enabled&&delivered.length>0,queryFn:({signal})=>loadMyReturnSummaries(getAuthClient(),delivered,signal),gcTime:0,staleTime:0});
 const failedEnabled=process.env.EXPO_PUBLIC_OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED==='true';
 const failedIds=orders.data?.rows.filter(o=>(o.status==='returned_to_warehouse'||o.status==='cancelled')&&o.payment_method==='manual_transfer').map(o=>o.id)??[];
 const failedRefunds=useQuery({queryKey:['own-failed-refunds',userId,failedIds],enabled:failedEnabled&&failedIds.length>0,queryFn:({signal})=>loadMyFailedRefunds(getAuthClient(),failedIds,signal),gcTime:0,staleTime:0});
 const [returnOrder,setReturnOrder]=useState<string|null>(null),[reason,setReason]=useState(''),[uncertain,setUncertain]=useState(false),returnLock=useRef(false);
 const submitReturn=useMutation({mutationFn:async(input:{id:string;reason:string})=>{if(!enabled||useAuthStore.getState().session?.user.id!==userId)throw Error('return unavailable');return requestMyReturn(getAuthClient(),input.id,input.reason)},onSuccess:async()=>{setReturnOrder(null);setReason('');setUncertain(false);await qc.invalidateQueries({queryKey:['own-returns',userId]})},onError:async()=>{setUncertain(true);await returns.refetch()},onSettled:()=>{returnLock.current=false},gcTime:0});
 const returnLabels={requested:'بانتظار المراجعة',approved:'بانتظار استلام المنتجات',rejected:'مرفوض',received:'بانتظار استرداد المبلغ',refunded:'تم استرداد المبلغ'};
 const label=(s:string)=><AppText style={{color:colors.text,textAlign:'right'}}>{s}</AppText>;
 return <Surface><SectionHeading title="طلباتي"/>
 {orders.isPending?<Notice>جارٍ تحميل الطلبات…</Notice>:orders.isError?<Notice>تعذر تحميل الطلبات.</Notice>:!orders.data?.rows.length?<Notice>لا توجد طلبات في هذه الصفحة.</Notice>:orders.data.rows.map(o=><Surface key={o.id}>
 {label('طلب '+o.id.slice(0,8)+' · '+orderStatusLabels[o.status])}{label(formatCatalogPrice(o.quote.total_display,o.currency_code)+' — '+(o.payment_method==='cash_on_delivery'?'الدفع عند الاستلام':'تحويل يدوي'))}
 {label(new Date(o.created_at).toLocaleDateString('ar-YE'))}
 {o.customer_order_lines.map(l=><AppText key={l.variant_id} style={{color:colors.muted,textAlign:'right'}}>{l.product_name+' · '+l.variant_name+' × '+l.quantity}</AppText>)}
 {label(o.address_snapshot.area_name+' — '+o.address_snapshot.details)}
 {o.payment_method==='manual_transfer'&&<TransferDetails userId={userId} orderId={o.id}/>}
 {failedEnabled&&(o.status==='returned_to_warehouse'||o.status==='cancelled')&&o.payment_method==='manual_transfer'&&<Surface>{failedRefunds.isPending?<Notice>جارٍ تحميل حالة استرداد الحوالة…</Notice>:failedRefunds.isError?<Button label="إعادة تحميل حالة الاسترداد" variant="secondary" onPress={()=>void failedRefunds.refetch()}/>:<Notice>{(()=>{const r=failedRefunds.data?.find(x=>x.order_id===o.id);return r?(r.status==='refunded'?'تم استرداد كامل الحوالة: ':'بانتظار استرداد كامل الحوالة: ')+formatCatalogPrice(r.amount,r.currency_code):'لا توجد حالة استرداد مؤكدة لهذا الطلب.'})()}</Notice>}</Surface>}
 {enabled&&o.status==='delivered'&&<Surface>{returns.isPending?<Notice>جارٍ التحقق من سياسة الإرجاع…</Notice>:returns.isError?<Button label="إعادة تحميل حالة الإرجاع" variant="secondary" onPress={()=>void returns.refetch()}/>:<>{(()=>{const r=returns.data?.find(x=>x.order_id===o.id);if(!r)return <Notice>تعذر التحقق من أهلية الإرجاع.</Notice>;if(r.status)return <><Notice>{'المرتجع: '+returnLabels[r.status]+' — '+formatCatalogPrice(r.refund_amount!,r.currency_code)}</Notice>{r.review_note&&<Notice>{r.review_note}</Notice>}{returnOrder===o.id&&<Button label="تم" variant="secondary" disabled={submitReturn.isPending} onPress={()=>{setReturnOrder(null);setReason('');setUncertain(false)}}/>}</>;if(!r.eligible)return <Notice>هذا الطلب غير مؤهل للإرجاع الكامل وفق السياسة الحالية.</Notice>;return returnOrder===o.id?<><Notice>{'المبلغ المتوقع: '+formatCatalogPrice(r.refund_amount!,r.currency_code)+' — يخضع للفحص واعتماد الإدارة.'}</Notice><Field label="سبب إرجاع جميع المنتجات" value={reason} onChangeText={setReason} maxLength={500} multiline editable={!submitReturn.isPending&&!uncertain}/>{uncertain&&<Notice>لم نتأكد من التسجيل. أعد إرسال السبب نفسه أو حدّث حالة الطلب قبل المحاولة.</Notice>}<Button label={uncertain?'إعادة إرسال الطلب نفسه':'تأكيد طلب الإرجاع الكامل'} disabled={reason.trim().length<3||returns.isFetching} busy={submitReturn.isPending} onPress={()=>{if(returnLock.current)return;returnLock.current=true;submitReturn.mutate({id:o.id,reason:reason.trim()})}}/><Button label="رجوع" variant="secondary" disabled={submitReturn.isPending||uncertain} onPress={()=>{setReturnOrder(null);setReason('')}}/>{uncertain&&<Button label="تحديث حالة الإرجاع" variant="secondary" busy={returns.isFetching} onPress={()=>void returns.refetch()}/>}</>:<Button label="طلب إرجاع المنتجات" variant="secondary" disabled={!!returnOrder||submitReturn.isPending||returns.isFetching} onPress={()=>{setReturnOrder(o.id);setReason('');setUncertain(false)}}/>})()}</>}</Surface>}
 {o.payment_method==='cash_on_delivery'&&o.status==='pending_confirmation'&&(cancelId===o.id?<><Notice>هل تريد إلغاء هذا الطلب؟</Notice><Button label="تأكيد الإلغاء" variant="danger" busy={cancel.isPending} onPress={()=>cancel.mutate(o.id)}/><Button label="رجوع" variant="secondary" disabled={cancel.isPending} onPress={()=>setCancelId(null)}/></>:<Button label="إلغاء الطلب" variant="secondary" disabled={cancel.isPending} onPress={()=>setCancelId(o.id)}/>)}
 </Surface>)}
 {cancel.isError&&<Notice>تعذر إلغاء الطلب. حدّث الحالة وحاول مرة أخرى.</Notice>}
 <Button label="تحديث الطلبات" variant="secondary" disabled={submitReturn.isPending} onPress={()=>{void orders.refetch();if(enabled&&delivered.length)void returns.refetch();if(failedEnabled&&failedIds.length)void failedRefunds.refetch()}}/>
 {page>0&&<Button label="السابق" variant="secondary" disabled={submitReturn.isPending||!!returnOrder} onPress={()=>setPage(p=>p-1)}/>}
 {orders.data?.more&&<Button label="التالي" variant="secondary" disabled={submitReturn.isPending||!!returnOrder} onPress={()=>setPage(p=>p+1)}/>}
 </Surface>;
}
