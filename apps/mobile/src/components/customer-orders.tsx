import {ledgerMicros,ledgerDisplay} from '@overback/validation';
import {useState,useRef} from 'react';
import {View} from 'react-native';
import {StatusBadge,Skeleton} from './design-primitives';
import {AmountRow} from './commerce-primitives';
import {useAuthStore} from '../state/app-state';
import {loadMyReturnSummaries,requestMyReturn,loadMyFailedRefunds,loadMyPartialOptions,requestMyPartialReturn} from '@overback/api';
import {OrderReviews} from './order-reviews';
import {TransferDetails} from './transfer-details';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadOrders,changeOrder,orderKeys,orderStatusLabels} from '@overback/api';
import {getAuthClient} from '../lib/auth-client';
import {formatCatalogPrice} from '../lib/catalog';
import {Surface,SectionHeading} from './store-layout';
import {Button,Notice,Field} from './ui';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function CustomerOrders({userId,orderId}:{userId:string;orderId?:string}){
 const [page,setPage]=useState(0),[cancelId,setCancelId]=useState<string|null>(null),qc=useQueryClient(),{colors}=useTheme();
 const orders=useQuery({queryKey:[...orderKeys.own(userId),page,orderId??null],queryFn:({signal})=>loadOrders(getAuthClient(),{userId,page:orderId?0:page,orderId},signal),gcTime:0,staleTime:0});
 const cancel=useMutation({mutationFn:(id:string)=>changeOrder(getAuthClient(),id,'cancel'),onSuccess:async()=>{setCancelId(null);await Promise.all([qc.invalidateQueries({queryKey:orderKeys.own(userId)}),qc.invalidateQueries({queryKey:['catalog']})]);},gcTime:0});
 const enabled=process.env.EXPO_PUBLIC_OVERBACK_RETURNS_ENABLED==='true';
 const delivered=orders.data?.rows.filter(o=>o.status==='delivered').map(o=>o.id)??[];
 const returns=useQuery({queryKey:['own-returns',userId,delivered],enabled:enabled&&delivered.length>0,queryFn:({signal})=>loadMyReturnSummaries(getAuthClient(),delivered,signal),gcTime:0,staleTime:0});
 const failedEnabled=process.env.EXPO_PUBLIC_OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED==='true';
 const failedIds=orders.data?.rows.filter(o=>(o.status==='returned_to_warehouse'||o.status==='cancelled')&&o.payment_method==='manual_transfer').map(o=>o.id)??[];
 const failedRefunds=useQuery({queryKey:['own-failed-refunds',userId,failedIds],enabled:failedEnabled&&failedIds.length>0,queryFn:({signal})=>loadMyFailedRefunds(getAuthClient(),failedIds,signal),gcTime:0,staleTime:0});
 const [returnOrder,setReturnOrder]=useState<string|null>(null),[reason,setReason]=useState(''),[uncertain,setUncertain]=useState(false),returnLock=useRef(false);
 const partialEnabled=enabled&&process.env.EXPO_PUBLIC_OVERBACK_PARTIAL_RETURNS_ENABLED==='true';
 const [mode,setMode]=useState<'full'|'partial'>('full'),[quantities,setQuantities]=useState<Record<string,string>>({});
 const partialOptions=useQuery({queryKey:['own-partial-options',userId,returnOrder],enabled:partialEnabled&&mode==='partial'&&!!returnOrder,queryFn:({signal})=>loadMyPartialOptions(getAuthClient(),returnOrder!,signal),gcTime:0,staleTime:0});
 const submitReturn=useMutation({mutationFn:async(input:{id:string;reason:string;lines?:{variant_id:string;quantity:number}[]})=>{if(!enabled||useAuthStore.getState().session?.user.id!==userId)throw Error('return unavailable');return input.lines?(partialEnabled?requestMyPartialReturn(getAuthClient(),input.id,input.reason,input.lines):Promise.reject(Error('partial unavailable'))):requestMyReturn(getAuthClient(),input.id,input.reason)},onSuccess:async()=>{setReturnOrder(null);setReason('');setQuantities({});setUncertain(false);await qc.invalidateQueries({queryKey:['own-returns',userId]})},onError:async()=>{setUncertain(true);await returns.refetch()},onSettled:()=>{returnLock.current=false},gcTime:0});
 const returnLabels={requested:'بانتظار المراجعة',approved:'بانتظار استلام المنتجات',rejected:'مرفوض',received:'بانتظار استرداد المبلغ',refunded:'تم استرداد المبلغ'};
 const label=(s:string)=><AppText style={{color:colors.text,textAlign:'right'}}>{s}</AppText>;
 return <Surface><SectionHeading title="طلباتي"/>
 {orders.isPending?<><Skeleton style={{height:92}}/><Skeleton style={{height:92}}/></>:orders.isError?<><Notice>تعذر تحميل الطلبات.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void orders.refetch()}/></>:!orders.data?.rows.length?<Notice>لا توجد طلبات في هذه الصفحة.</Notice>:orders.data.rows.map(o=><Surface key={o.id}>
 <View style={{flexDirection:'row-reverse',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}><AppText style={{color:colors.text,fontWeight:'700',fontSize:16}}>طلب {o.id.slice(0,8)}</AppText><StatusBadge label={orderStatusLabels[o.status]} tone={o.status==='delivered'?'success':o.status==='cancelled'||o.status==='delivery_failed'?'danger':'info'}/></View><AmountRow label={o.payment_method==='cash_on_delivery'?'الدفع عند الاستلام':'تحويل يدوي'} value={formatCatalogPrice(o.quote.total_display,o.currency_code)} total/>
 {label(new Date(o.created_at).toLocaleDateString('ar-YE'))}
 {o.customer_order_lines.map(l=><AppText key={l.variant_id} style={{color:colors.muted,textAlign:'right'}}>{l.product_name+' · '+l.variant_name+' × '+l.quantity}</AppText>)}
 {label(o.address_snapshot.area_name+' — '+o.address_snapshot.details)}
 {process.env.EXPO_PUBLIC_OVERBACK_REVIEWS_ENABLED==='true'&&o.status==='delivered'&&<OrderReviews key={userId+':'+o.id} order={o.id} userId={userId}/>}
 {o.payment_method==='manual_transfer'&&<TransferDetails userId={userId} orderId={o.id}/>}
 {failedEnabled&&(o.status==='returned_to_warehouse'||o.status==='cancelled')&&o.payment_method==='manual_transfer'&&<Surface>{failedRefunds.isPending?<Notice>جارٍ تحميل حالة استرداد الحوالة…</Notice>:failedRefunds.isError?<Button label="إعادة تحميل حالة الاسترداد" variant="secondary" onPress={()=>void failedRefunds.refetch()}/>:<Notice>{(()=>{const r=failedRefunds.data?.find(x=>x.order_id===o.id);return r?(r.status==='refunded'?'تم استرداد كامل الحوالة: ':'بانتظار استرداد كامل الحوالة: ')+formatCatalogPrice(r.amount,r.currency_code):'لا توجد حالة استرداد مؤكدة لهذا الطلب.'})()}</Notice>}</Surface>}
 {enabled&&o.status==='delivered'&&<Surface>{returns.isPending?<Notice>جارٍ التحقق من سياسة الإرجاع…</Notice>:returns.isError?<Button label="إعادة تحميل حالة الإرجاع" variant="secondary" onPress={()=>void returns.refetch()}/>:<>{(()=>{const r=returns.data?.find(x=>x.order_id===o.id);if(!r)return <Notice>تعذر التحقق من أهلية الإرجاع.</Notice>;if(r.status)return <><Notice>{'المرتجع: '+returnLabels[r.status]+' — '+formatCatalogPrice(r.refund_amount!,r.currency_code)}</Notice>{r.review_note&&<Notice>{r.review_note}</Notice>}{returnOrder===o.id&&<Button label="تم" variant="secondary" disabled={submitReturn.isPending} onPress={()=>{setReturnOrder(null);setReason('');setUncertain(false)}}/>}</>;if(returnOrder!==o.id)return <>{r.eligible&&<Button label="طلب إرجاع كامل" variant="secondary" disabled={!!returnOrder||submitReturn.isPending||returns.isFetching} onPress={()=>{setMode('full');setReturnOrder(o.id);setReason('');setQuantities({});setUncertain(false)}}/>}{partialEnabled&&<Button label="طلب إرجاع جزئي" variant="secondary" disabled={!!returnOrder||submitReturn.isPending||returns.isFetching} onPress={()=>{setMode('partial');setReturnOrder(o.id);setReason('');setQuantities({});setUncertain(false)}}/>}{!r.eligible&&!partialEnabled&&<Notice>هذا الطلب غير مؤهل للإرجاع الكامل وفق السياسة الحالية.</Notice>}</>;
 const options=partialOptions.data??[],isPartial=mode==='partial';
 const lines=options.flatMap(l=>{const q=Number(quantities[l.variant_id]??'0');return q>0?[{variant_id:l.variant_id,quantity:q}]:[]});
 const validQuantities=options.every(l=>/^\d{1,2}$/.test(quantities[l.variant_id]??'0')&&Number(quantities[l.variant_id]??'0')<=l.quantity);
 const amount=options.reduce((sum,l)=>sum+ledgerMicros(l.unit_display)*BigInt(/^\d{1,2}$/.test(quantities[l.variant_id]??'0')?Number(quantities[l.variant_id]??'0'):0),0n);
 const validPartial=partialOptions.isSuccess&&validQuantities&&lines.length>0&&amount>0n&&amount<ledgerMicros(o.quote.products_display);
 const canSubmit=isPartial?validPartial:r.eligible;
 return <>{isPartial?<>{partialOptions.isPending?<Notice>جارٍ تحميل المنتجات المؤهلة…</Notice>:partialOptions.isError?<Button label="إعادة تحميل المنتجات" variant="secondary" onPress={()=>void partialOptions.refetch()}/>:!options.length?<Notice>لا توجد منتجات مؤهلة للإرجاع الجزئي وفق السياسة الحالية.</Notice>:<>{options.map(l=><Field key={l.variant_id} label={l.product_name+' · '+l.variant_name+' (حتى '+l.quantity+')'} value={quantities[l.variant_id]??'0'} keyboardType="number-pad" maxLength={2} editable={!submitReturn.isPending&&!uncertain} onChangeText={v=>setQuantities(prev=>({...prev,[l.variant_id]:v}))}/>)}<Notice>{'المبلغ المتوقع: '+formatCatalogPrice(ledgerDisplay(amount),o.currency_code)+' — دون رسوم التوصيل. طلب مرتجع واحد لكل طلب.'}</Notice>{!validPartial&&<Notice>اختر كمية صحيحة أقل من كامل الطلب.</Notice>}</>}</>:<Notice>{'المبلغ المتوقع: '+formatCatalogPrice(r.refund_amount!,r.currency_code)+' — يخضع للفحص واعتماد الإدارة.'}</Notice>}
 <Field label="سبب الإرجاع" value={reason} onChangeText={setReason} maxLength={500} multiline editable={!submitReturn.isPending&&!uncertain}/>{uncertain&&<Notice>لم نتأكد من التسجيل. أعد إرسال الطلب نفسه أو حدّث الحالة قبل المحاولة.</Notice>}
 <Button label={uncertain?'إعادة إرسال الطلب نفسه':isPartial?'تأكيد الإرجاع الجزئي':'تأكيد الإرجاع الكامل'} disabled={!canSubmit||reason.trim().length<3||returns.isFetching} busy={submitReturn.isPending} onPress={()=>{if(returnLock.current||!canSubmit)return;returnLock.current=true;submitReturn.mutate({id:o.id,reason:reason.trim(),...(isPartial?{lines}:{})})}}/>
 <Button label="رجوع" variant="secondary" disabled={submitReturn.isPending||uncertain} onPress={()=>{setReturnOrder(null);setReason('');setQuantities({})}}/>{uncertain&&<Button label="تحديث حالة الإرجاع" variant="secondary" busy={returns.isFetching} onPress={()=>void returns.refetch()}/>}</>})()}</>}</Surface>}
 {o.payment_method==='cash_on_delivery'&&o.status==='pending_confirmation'&&(cancelId===o.id?<><Notice>هل تريد إلغاء هذا الطلب؟</Notice><Button label="تأكيد الإلغاء" variant="danger" busy={cancel.isPending} onPress={()=>cancel.mutate(o.id)}/><Button label="رجوع" variant="secondary" disabled={cancel.isPending} onPress={()=>setCancelId(null)}/></>:<Button label="إلغاء الطلب" variant="secondary" disabled={cancel.isPending} onPress={()=>setCancelId(o.id)}/>)}
 </Surface>)}
 {cancel.isError&&<Notice>تعذر إلغاء الطلب. حدّث الحالة وحاول مرة أخرى.</Notice>}
 <Button label="تحديث الطلبات" variant="secondary" disabled={submitReturn.isPending} onPress={()=>{void orders.refetch();if(enabled&&delivered.length)void returns.refetch();if(failedEnabled&&failedIds.length)void failedRefunds.refetch()}}/>
 {page>0&&<Button label="السابق" variant="secondary" disabled={submitReturn.isPending||!!returnOrder} onPress={()=>setPage(p=>p-1)}/>}
 {orders.data?.more&&<Button label="التالي" variant="secondary" disabled={submitReturn.isPending||!!returnOrder} onPress={()=>setPage(p=>p+1)}/>}
 </Surface>;
}
