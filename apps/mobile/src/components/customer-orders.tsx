import {useState} from 'react';
import {TransferDetails} from './transfer-details';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadOrders,changeOrder,orderKeys,orderStatusLabels} from '@overback/api';
import {getAuthClient} from '../lib/auth-client';
import {formatCatalogPrice} from '../lib/catalog';
import {Surface,SectionHeading} from './store-layout';
import {Button,Notice} from './ui';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
export function CustomerOrders({userId}:{userId:string}){
 const [page,setPage]=useState(0),[cancelId,setCancelId]=useState<string|null>(null),qc=useQueryClient(),{colors}=useTheme();
 const orders=useQuery({queryKey:[...orderKeys.own(userId),page],queryFn:({signal})=>loadOrders(getAuthClient(),{userId,page},signal),gcTime:0,staleTime:0});
 const cancel=useMutation({mutationFn:(id:string)=>changeOrder(getAuthClient(),id,'cancel'),onSuccess:async()=>{setCancelId(null);await Promise.all([qc.invalidateQueries({queryKey:orderKeys.own(userId)}),qc.invalidateQueries({queryKey:['catalog']})]);},gcTime:0});
 const label=(s:string)=><AppText style={{color:colors.text,textAlign:'right'}}>{s}</AppText>;
 return <Surface><SectionHeading title="طلباتي"/>
 {orders.isPending?<Notice>جارٍ تحميل الطلبات…</Notice>:orders.isError?<Notice>تعذر تحميل الطلبات.</Notice>:!orders.data?.rows.length?<Notice>لا توجد طلبات في هذه الصفحة.</Notice>:orders.data.rows.map(o=><Surface key={o.id}>
 {label('طلب '+o.id.slice(0,8)+' · '+orderStatusLabels[o.status])}{label(formatCatalogPrice(o.quote.total_display,o.currency_code)+' — '+(o.payment_method==='cash_on_delivery'?'الدفع عند الاستلام':'تحويل يدوي'))}
 {label(new Date(o.created_at).toLocaleDateString('ar-YE'))}
 {o.customer_order_lines.map(l=><AppText key={l.variant_id} style={{color:colors.muted,textAlign:'right'}}>{l.product_name+' · '+l.variant_name+' × '+l.quantity}</AppText>)}
 {label(o.address_snapshot.area_name+' — '+o.address_snapshot.details)}
 {o.payment_method==='manual_transfer'&&<TransferDetails userId={userId} orderId={o.id}/>}
 {o.payment_method==='cash_on_delivery'&&o.status==='pending_confirmation'&&(cancelId===o.id?<><Notice>هل تريد إلغاء هذا الطلب؟</Notice><Button label="تأكيد الإلغاء" variant="danger" busy={cancel.isPending} onPress={()=>cancel.mutate(o.id)}/><Button label="رجوع" variant="secondary" disabled={cancel.isPending} onPress={()=>setCancelId(null)}/></>:<Button label="إلغاء الطلب" variant="secondary" disabled={cancel.isPending} onPress={()=>setCancelId(o.id)}/>)}
 </Surface>)}
 {cancel.isError&&<Notice>تعذر إلغاء الطلب. حدّث الحالة وحاول مرة أخرى.</Notice>}
 <Button label="تحديث الطلبات" variant="secondary" onPress={()=>void orders.refetch()}/>
 {page>0&&<Button label="السابق" variant="secondary" onPress={()=>setPage(p=>p-1)}/>}
 {orders.data?.more&&<Button label="التالي" variant="secondary" onPress={()=>setPage(p=>p+1)}/>}
 </Surface>;
}
