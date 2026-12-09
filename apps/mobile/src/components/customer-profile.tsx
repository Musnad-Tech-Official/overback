import {AppText as Text} from '../theme/typography';
import {useRef,useState} from 'react';
import {View} from 'react-native';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {useAuthStore} from '../state/app-state';
import {Icon} from './icons';
import {Field,Button,Notice} from './ui';
import type {SupabaseClient} from '@supabase/supabase-js';
import {useTheme} from '../theme/theme-provider';
import {readOwnProfile,saveOwnProfile,normalizeDisplayName} from '../lib/customer-profile';
import {AccountDeletion} from './account-deletion';
import {AccountSecurity} from './account-security';
import {AccountContacts} from './account-contacts';
import {CustomerReferrals} from './customer-referrals';

export function CustomerProfile({client,userId}:{client:SupabaseClient;userId:string}){
 const {colors}=useTheme(),qc=useQueryClient(),email=useAuthStore(s=>s.session?.user.id===userId?(s.session.user.email||s.session.user.phone):undefined);
 const [draft,setDraft]=useState<string|null>(null),lock=useRef(false);
 const key=['customer-profile',userId] as const;
 const own=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const q=useQuery({queryKey:key,queryFn:async({signal})=>{own();const value=await readOwnProfile(client,userId,signal);own();return value},gcTime:0,staleTime:0});
 const save=useMutation({mutationFn:async(value:string)=>{own();const saved=await saveOwnProfile(client,userId,value);own();return saved},onSuccess:async saved=>{if(useAuthStore.getState().session?.user.id!==userId)return;await qc.cancelQueries({queryKey:key,exact:true});if(useAuthStore.getState().session?.user.id!==userId)return;qc.setQueryData(key,saved);setDraft(null)},onSettled:()=>{lock.current=false},gcTime:0});
 const name=draft??q.data??'',normalized=normalizeDisplayName(name);
 return <><View className="items-center gap-2 py-4"><View className="h-16 w-16 items-center justify-center rounded-full" style={{backgroundColor:colors.infoSurface}}><Icon name="account" size={32} color={colors.link}/></View><Text className="text-[19px]" style={{fontWeight:'700',color:colors.text}}>{q.data||'الملف الشخصي'}</Text>{!!email&&<Text selectable style={{color:colors.muted,writingDirection:'ltr'}}>{email}</Text>}</View>
 {q.isPending?<Notice>جارٍ تحميل الملف…</Notice>:q.isError?<><Notice tone="danger">تعذر تحميل الملف الشخصي.</Notice><Button label="إعادة المحاولة" variant="outline" onPress={()=>void q.refetch()}/></>:<>
 <Field label="الاسم الظاهر" value={name} onChangeText={value=>{save.reset();setDraft(value)}} maxLength={100} editable={!save.isPending} direction="rtl"/>
 <Button label="حفظ الاسم" busy={save.isPending} disabled={!normalized||normalized===(q.data??'').trim()||q.isFetching} onPress={()=>{if(lock.current||!normalized)return;lock.current=true;save.mutate(normalized)}}/>
 {draft!==null&&<Button label="إلغاء التغييرات" variant="outline" disabled={save.isPending} onPress={()=>{setDraft(null);save.reset()}}/>}
 {save.isError&&<Notice tone="danger">تعذر حفظ الاسم. تحقق من الاتصال وأعد المحاولة.</Notice>}{save.isSuccess&&<Notice tone="success">تم حفظ اسمك.</Notice>}
 </>}
 {process.env.EXPO_PUBLIC_OVERBACK_REFERRALS_ENABLED==='true'&&<CustomerReferrals key={'referral:'+userId} client={client} userId={userId}/>}
 <AccountContacts key={'contact:'+userId} client={client} userId={userId}/>
 <AccountSecurity key={userId} client={client} userId={userId}/>
 {process.env.EXPO_PUBLIC_OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED==='true'&&<AccountDeletion client={client} userId={userId}/>}
 </>;
}
