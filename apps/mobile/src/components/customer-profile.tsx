import {AppText as Text} from '../theme/typography';
import {useRef,useState} from 'react';
import {View,Pressable} from 'react-native';
import {BottomSheet} from './overlays';
import {StatusBadge} from './design-primitives';
import {Surface} from './store-layout';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {useAuthStore} from '../state/app-state';
import {Icon} from './icons';
import {Field,Button,Notice} from './ui';
import type {SupabaseClient} from '@supabase/supabase-js';
import {useTheme} from '../theme/theme-provider';
import {readOwnProfile,saveOwnProfile,normalizeDisplayName} from '../lib/customer-profile';

export function CustomerProfile({client,userId,onContacts,onSecurity}:{client:SupabaseClient;userId:string;onContacts:()=>void;onSecurity:()=>void}){
 const {colors}=useTheme(),qc=useQueryClient(),user=useAuthStore(s=>s.session?.user.id===userId?s.session.user:null);
 const [draft,setDraft]=useState<string|null>(null),[editing,setEditing]=useState(false),lock=useRef(false);
 const key=['customer-profile',userId] as const;
 const own=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const q=useQuery({queryKey:key,queryFn:async({signal})=>{own();const value=await readOwnProfile(client,userId,signal);own();return value},gcTime:0,staleTime:0});
 const save=useMutation({mutationFn:async(value:string)=>{own();const saved=await saveOwnProfile(client,userId,value);own();return saved},onSuccess:async saved=>{if(useAuthStore.getState().session?.user.id!==userId)return;await qc.cancelQueries({queryKey:key,exact:true});if(useAuthStore.getState().session?.user.id!==userId)return;qc.setQueryData(key,saved);setDraft(null);setEditing(false)},onSettled:()=>{lock.current=false},gcTime:0});
 const name=draft??q.data??'',normalized=normalizeDisplayName(name);
 return <><View className="items-center gap-2 py-4"><View className="size-20 rounded-full items-center justify-center" style={{backgroundColor:colors.infoSurface}}>{q.data?<Text className="text-3xl" style={{color:colors.link,fontWeight:'700'}}>{Array.from(q.data.trim())[0]?.toUpperCase()}</Text>:<Icon name="account" size={36} color={colors.link}/>}</View><Text className="text-xl" style={{color:colors.text,fontWeight:'700'}}>{q.data||'الملف الشخصي'}</Text></View>
 <Surface><View className="flex-row-reverse items-center justify-between"><Text style={{color:colors.text,fontWeight:'700'}}>المعلومات الشخصية</Text><Button label="تعديل الاسم" variant="ghost" size="compact" disabled={!q.isSuccess||q.isFetching} onPress={()=>{setDraft(q.data??'');save.reset();setEditing(true)}}/></View>
 {q.isPending?<Notice>جارٍ تحميل الملف…</Notice>:q.isError?<><Notice>تعذر تحميل الاسم.</Notice><Button label="إعادة المحاولة" variant="ghost" onPress={()=>void q.refetch()}/></>:<Text className="text-right" style={{color:colors.text}}>{q.data||'لم تضف اسمك بعد'}</Text>}
 {save.isSuccess&&<Notice tone="success">تم حفظ اسمك.</Notice>}
 <Pressable accessibilityRole="button" accessibilityLabel="بيانات البريد الإلكتروني" className="gap-1 py-3 border-t" style={{borderColor:colors.border}} onPress={onContacts}><View className="flex-row-reverse items-center justify-between gap-2"><Text style={{color:colors.text}}>البريد الإلكتروني</Text>{user?.email&&<StatusBadge label={user.email_confirmed_at?'مؤكد':'غير مؤكد'} tone={user.email_confirmed_at?'success':'warning'}/>}</View><Text className="text-right text-sm" style={{color:colors.muted,writingDirection:'ltr'}}>{user?.email||'لم يضف بعد'}</Text></Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel="بيانات رقم الهاتف" className="gap-1 py-3 border-t" style={{borderColor:colors.border}} onPress={onContacts}><View className="flex-row-reverse items-center justify-between"><Text style={{color:colors.text}}>رقم الهاتف</Text>{user?.phone&&<StatusBadge label={user.phone_confirmed_at?'مؤكد':'غير مؤكد'} tone={user.phone_confirmed_at?'success':'warning'}/>}</View><Text className="text-right text-sm" style={{color:colors.muted,writingDirection:'ltr'}}>{user?.phone||'لم يضف بعد'}</Text></Pressable></Surface>
 <Surface><Button label="الأمان والخصوصية" variant="ghost" onPress={onSecurity}/></Surface>
 <BottomSheet open={editing} title="تعديل الاسم" dismissible={!save.isPending} onClose={()=>{if(!save.isPending){setEditing(false);setDraft(null);save.reset()}}}>
 <Field label="الاسم الظاهر" value={name} onChangeText={value=>{save.reset();setDraft(value)}} maxLength={100} editable={!save.isPending} direction="rtl" error={name.length>0&&!normalized?'أدخل اسماً صالحاً':undefined}/>
 <Button label="حفظ الاسم" busy={save.isPending} disabled={!normalized||normalized===(q.data??'').trim()||q.isFetching} onPress={()=>{if(lock.current||!normalized)return;lock.current=true;save.mutate(normalized)}}/>
 {save.isError&&<Notice tone="danger">تعذر حفظ الاسم. تحقق من الاتصال وأعد المحاولة.</Notice>}</BottomSheet></>;
}
