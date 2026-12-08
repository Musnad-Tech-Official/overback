import {useRef,useState} from 'react';
import {View} from 'react-native';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {loadSupportTickets,loadSupportThread,openSupportTicket,replySupportTicket,closeSupportTicket,loadArchivedSupport,archiveOwnSupport} from '@overback/api';
import {supportOpenSchema,supportReplySchema} from '@overback/validation';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Surface,SectionHeading} from './store-layout';
import {Button,Field,Notice} from './ui';
import {ConfirmDialog} from './overlays';
const archiveEnabled=process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ARCHIVE_ENABLED==='true';
const uuid=()=>globalThis.crypto?.randomUUID?.()??'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const n=Math.floor(Math.random()*16);return(c==='x'?n:(n&3)|8).toString(16)});
export function CustomerSupport({userId,ticketId,orderId,onOrder}:{userId:string;ticketId?:string;orderId?:string;onOrder?:(id:string)=>void}){
 const {colors}=useTheme(),qc=useQueryClient(),[page,setPage]=useState(0),[selected,setSelected]=useState<string|null>(ticketId??null),[creating,setCreating]=useState(!!orderId&&!ticketId),[subject,setSubject]=useState(orderId?'استفسار عن الطلب '+orderId.slice(0,8):''),[body,setBody]=useState(''),[reply,setReply]=useState(''),[confirm,setConfirm]=useState(false),[filter,setFilter]=useState<'open'|'closed'|'archived'|null>(null),[archiveTarget,setArchiveTarget]=useState<{id:string;archive:boolean}|null>(null),[linkedOrder,setLinkedOrder]=useState(orderId??null);
 const attempt=useRef<{key:string;id:string}|null>(null),lock=useRef(false);
 const prefix=['support',userId],assertUser=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const list=useQuery({queryKey:[...prefix,'list',page,filter],queryFn:async()=>{assertUser();const rows=filter==='archived'?await loadArchivedSupport(getAuthClient(),userId,page):await loadSupportTickets(getAuthClient(),false,filter,page);assertUser();return rows},gcTime:0,staleTime:0});
 const thread=useQuery({queryKey:[...prefix,'thread',selected],enabled:!!selected,refetchInterval:15000,refetchIntervalInBackground:false,queryFn:async()=>{assertUser();return loadSupportThread(getAuthClient(),selected!,false)},gcTime:0,staleTime:0});
 const mutation=useMutation({mutationFn:async(action:'open'|'reply'|'close')=>{
  assertUser();const key=JSON.stringify([action,selected,subject,body,reply,linkedOrder]);if(attempt.current?.key!==key)attempt.current={key,id:uuid()};
  const id=attempt.current.id,client=getAuthClient();
  if(action==='open')return openSupportTicket(client,{id,subject,body,orderId:linkedOrder});
  if(!selected)throw Error('missing ticket');
  if(action==='reply')return replySupportTicket(client,{ticket:selected,id,body:reply},false);
  return closeSupportTicket(client,selected,false);
 },onSuccess:(data,action)=>{if(useAuthStore.getState().session?.user.id!==userId)return;attempt.current=null;if(action==='open'){setSelected(data);setCreating(false);setSubject('');setBody('');setLinkedOrder(null)}if(action==='reply')setReply('');setConfirm(false);},onSettled:async()=>{await qc.invalidateQueries({queryKey:prefix});lock.current=false;},gcTime:0});
 function send(action:'open'|'reply'|'close'){if(lock.current||mutation.isPending)return;lock.current=true;mutation.mutate(action)}
 const archive=useMutation({mutationFn:async(input:{id:string;archive:boolean})=>{assertUser();if(!archiveEnabled)throw Error('archive disabled');return archiveOwnSupport(getAuthClient(),userId,input.id,input.archive)},onSuccess:async()=>{assertUser();setArchiveTarget(null);setPage(0);await qc.invalidateQueries({queryKey:prefix})},gcTime:0});
 const validOpen=supportOpenSchema.safeParse({id:'00000000-0000-4000-8000-000000000000',subject,body,orderId:linkedOrder}).success;
 const validReply=selected&&supportReplySchema.safeParse({ticket:selected,id:'00000000-0000-4000-8000-000000000000',body:reply}).success;
 const text=(s:string)=><AppText style={{color:colors.text,textAlign:'right',writingDirection:'rtl',lineHeight:24}}>{s}</AppText>;
 const back=()=>{setSelected(null);setCreating(false);setLinkedOrder(null);setSubject('');setBody('');setReply('');setConfirm(false);mutation.reset();};
 if(process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ENABLED!=='true')return <Notice>خدمة الدعم غير متاحة حالياً.</Notice>;
 return <Surface><SectionHeading title="خدمة العملاء" action={{label:'تحديث',onPress:()=>{void list.refetch();if(selected)void thread.refetch()}}}/>
 <Notice>لا ترسل كلمات المرور أو بيانات بطاقتك أو رموز التحقق. للاستفسارات فقط، لا يتم تنفيذ الدفع من هذه المحادثة.</Notice>
 {archive.isError&&<Notice tone="warning">تعذر تأكيد الأرشفة. حدّث القائمة وأعد المحاولة.</Notice>}
 {mutation.isError&&<Notice>تعذر تنفيذ العملية. تحقق من الاتصال أو حالة التذكرة وحدود الاستخدام، ثم أعد المحاولة.</Notice>}
 {selected?<><Button label="العودة إلى التذاكر" variant="secondary" disabled={mutation.isPending} onPress={back}/>
 {thread.isPending?<Notice>جارٍ تحميل المحادثة…</Notice>:thread.isError?<><Notice>تعذر تحميل المحادثة.</Notice><Button label="إعادة المحاولة" onPress={()=>void thread.refetch()}/></>:thread.data&&<><SectionHeading title={thread.data.subject}/>{thread.data.order_id&&onOrder&&<Button label={'الطلب '+thread.data.order_id.slice(0,8)} variant="outline" onPress={()=>onOrder(thread.data!.order_id!)}/>}{text(thread.data.state==='open'?'مفتوحة':'مغلقة')}{thread.data.messages.map(m=><View key={m.id} className="gap-1 rounded-2xl p-3" style={{maxWidth:'88%',alignSelf:m.sender==='staff'?'flex-start':'flex-end',backgroundColor:m.sender==='staff'?colors.background:colors.infoSurface}}>{text(m.sender==='staff'?'فريق الدعم':'أنت')}{text(m.body)}{text(new Date(m.created_at).toLocaleString('ar-YE'))}</View>)}
 {thread.data.state==='open'&&<><Field label="رسالتك" value={reply} onChangeText={setReply} multiline maxLength={2000} editable={!mutation.isPending} style={{textAlign:'right',minHeight:90}}/><Button label="إرسال الرد" disabled={!validReply} busy={mutation.isPending} onPress={()=>send('reply')}/>{confirm?<><Notice>إغلاق التذكرة يمنع إضافة ردود أخرى.</Notice><Button label="تأكيد الإغلاق" variant="danger" busy={mutation.isPending} onPress={()=>send('close')}/><Button label="تراجع" variant="secondary" onPress={()=>setConfirm(false)}/></>:<Button label="إغلاق التذكرة" variant="secondary" disabled={mutation.isPending} onPress={()=>setConfirm(true)}/>}</>}</>}
 </>:creating?<>{linkedOrder&&<View className="gap-2"><Notice>{'التذكرة مرتبطة بالطلب '+linkedOrder.slice(0,8)}</Notice><Button label="إزالة ربط الطلب" variant="ghost" disabled={mutation.isPending} onPress={()=>setLinkedOrder(null)}/></View>}<Field label="عنوان المشكلة" value={subject} onChangeText={setSubject} maxLength={120} editable={!mutation.isPending} style={{textAlign:'right'}}/><Field label="تفاصيل المشكلة" value={body} onChangeText={setBody} maxLength={2000} multiline editable={!mutation.isPending} style={{textAlign:'right',minHeight:100}}/><Button label="إرسال التذكرة" busy={mutation.isPending} disabled={!validOpen} onPress={()=>send('open')}/><Button label="تراجع" variant="secondary" disabled={mutation.isPending} onPress={back}/></>:<><Button label="فتح تذكرة جديدة" onPress={()=>{setLinkedOrder(null);setCreating(true);mutation.reset()}}/><View className="flex-row-reverse flex-wrap gap-2">{([['الكل',null],['مفتوحة','open'],['مغلقة','closed'],...(archiveEnabled?[['الأرشيف','archived'] as const]:[])] as const).map(([label,value])=><Button key={label} label={label} size="compact" variant={filter===value?'primary':'outline'} onPress={()=>{setPage(0);setFilter(value)}}/>)}</View>{list.isPending?<Notice>جارٍ تحميل التذاكر…</Notice>:list.isError?<><Notice>تعذر تحميل تذاكر الدعم.</Notice><Button label="إعادة المحاولة" onPress={()=>void list.refetch()}/></>:<>{!list.data?.rows.length&&<Notice>لا توجد تذاكر في هذه الصفحة.</Notice>}{list.data?.rows.map(t=><View key={t.id} className="gap-1"><Button variant="secondary" label={t.subject+' · '+(t.state==='open'?'مفتوحة':'مغلقة')} disabled={archive.isPending} onPress={()=>{setSelected(t.id);mutation.reset()}}/>{archiveEnabled&&t.state==='closed'&&<Button label={filter==='archived'?'استعادة من الأرشيف':'أرشفة التذكرة'} variant="ghost" disabled={archive.isPending} onPress={()=>setArchiveTarget({id:t.id,archive:filter!=='archived'})}/>}</View>)}{page>0&&<Button label="السابق" variant="secondary" onPress={()=>setPage(p=>p-1)}/>} {list.data?.more&&<Button label="التالي" variant="secondary" onPress={()=>setPage(p=>p+1)}/>}</>}</>}
 <ConfirmDialog open={!!archiveTarget} title={archiveTarget?.archive?'أرشفة التذكرة':'استعادة التذكرة'} message={archiveTarget?.archive?'ستنتقل التذكرة المغلقة إلى الأرشيف دون حذف المحادثة أو سجل الإدارة.':'ستعود التذكرة إلى قائمة التذاكر المغلقة.'} confirmLabel="تأكيد" busy={archive.isPending} onClose={()=>setArchiveTarget(null)} onConfirm={()=>{if(archiveTarget&&!archive.isPending)archive.mutate(archiveTarget)}}/>
 </Surface>;
}
