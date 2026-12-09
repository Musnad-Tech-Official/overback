import {AppText as Text} from '../theme/typography';
import {useRef,useState} from 'react';
import {View,Pressable} from 'react-native';
import {BottomSheet} from './overlays';
import {StatusBadge} from './design-primitives';
import {Surface} from './store-layout';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {useAuthStore} from '../state/app-state';
import {ProfileAvatar} from './profile-avatar';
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
 return <><View className="items-center gap-1 py-2"><ProfileAvatar client={client} userId={userId} name={q.data} editable/></View>
 <Surface><View className="flex-row-reverse items-center justify-between"><Text style={{color:colors.text,fontWeight:'700'}}>المعلومات الشخصية</Text><Button label="تعديل الاسم" icon="pencil" variant="ghost" size="compact" disabled={!q.isSuccess||q.isFetching} onPress={()=>{setDraft(q.data??'');save.reset();setEditing(true)}}/></View>
 {q.isPending?<Notice>جارٍ تحميل الملف…</Notice>:q.isError?<><Notice>تعذر تحميل الاسم.</Notice><Button label="إعادة المحاولة" variant="ghost" onPress={()=>void q.refetch()}/></>:<View className="gap-1"><Text className="text-right text-xs" style={{color:colors.muted}}>الاسم الكامل</Text><Text className="text-right" style={{color:colors.text}}>{q.data||'لم تضف اسمك بعد'}</Text></View>}
 {save.isSuccess&&<Notice tone="success">تم حفظ اسمك.</Notice>}
 <Pressable accessibilityRole="button" accessibilityLabel="بيانات البريد الإلكتروني" className="gap-1 py-2 border-t" style={{borderColor:colors.border}} onPress={onContacts}><View className="flex-row-reverse items-center justify-between gap-2"><View className="flex-row-reverse items-center gap-2"><Icon name="mail" color={colors.link} size={17}/><Text style={{color:colors.text}}>البريد الإلكتروني</Text></View>{user?.email&&<StatusBadge label={user.email_confirmed_at?'مؤكد':'غير مؤكد'} tone={user.email_confirmed_at?'success':'warning'}/>}</View><Text className="text-right text-sm" style={{color:colors.muted,writingDirection:'ltr'}}>{user?.email||'لم يضف بعد'}</Text></Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel="بيانات رقم الهاتف" className="gap-1 py-2 border-t" style={{borderColor:colors.border}} onPress={onContacts}><View className="flex-row-reverse items-center justify-between"><View className="flex-row-reverse items-center gap-2"><Icon name="smartphone" color={colors.link} size={17}/><Text style={{color:colors.text}}>رقم الهاتف</Text></View>{user?.phone&&<StatusBadge label={user.phone_confirmed_at?'مؤكد':'غير مؤكد'} tone={user.phone_confirmed_at?'success':'warning'}/>}</View><Text className="text-right text-sm" style={{color:colors.muted,writingDirection:'ltr'}}>{user?.phone||'لم يضف بعد'}</Text></Pressable></Surface>
 <Pressable accessibilityRole="button" accessibilityLabel="الأمان والخصوصية" onPress={onSecurity} className="flex-row-reverse items-center gap-2 min-h-11 px-3 rounded-xl" style={{backgroundColor:colors.surface}}><Icon name="shield" color={colors.link} size={20}/><Text className="flex-1 text-right" style={{color:colors.text}}>الأمان والخصوصية</Text><Icon name="chevron" color={colors.muted} size={18}/></Pressable>
 <BottomSheet open={editing} title="تعديل الاسم" dismissible={!save.isPending} onClose={()=>{if(!save.isPending){setEditing(false);setDraft(null);save.reset()}}}>
 <Field label="الاسم الظاهر" value={name} onChangeText={value=>{save.reset();setDraft(value)}} maxLength={100} editable={!save.isPending} direction="rtl" error={name.length>0&&!normalized?'أدخل اسماً صالحاً':undefined}/>
 <Button label="حفظ الاسم" icon="check" busy={save.isPending} disabled={!normalized||normalized===(q.data??'').trim()||q.isFetching} onPress={()=>{if(lock.current||!normalized)return;lock.current=true;save.mutate(normalized)}}/>
 {save.isError&&<Notice tone="danger">تعذر حفظ الاسم. تحقق من الاتصال وأعد المحاولة.</Notice>}</BottomSheet></>;
}
