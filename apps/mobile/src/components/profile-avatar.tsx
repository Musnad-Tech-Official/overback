import {useState,useRef} from 'react';
import {Image,View} from 'react-native';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {idSchema} from '@overback/validation';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Icon} from './icons';
import {Button,Notice} from './ui';
import {BottomSheet,ConfirmDialog} from './overlays';
import {ReceiptPicker} from './receipt-picker';
const enabled=process.env.EXPO_PUBLIC_OVERBACK_AVATARS_ENABLED==='true';
export function ProfileAvatar({client,userId,name,editable=false,small=false,deleteOnly=false}:{client:SupabaseClient;userId:string;name?:string|null;editable?:boolean;small?:boolean;deleteOnly?:boolean}){
 const {colors}=useTheme(),qc=useQueryClient(),[open,setOpen]=useState(false),[busy,setBusy]=useState(false),[remove,setRemove]=useState(false),[error,setError]=useState(false),[imageFailed,setImageFailed]=useState<string|null>(null),lock=useRef(false);
 const key=['customer-avatar',userId] as const,path=idSchema.parse(userId)+'/avatar';
 const guard=()=>{if(useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const q=useQuery({queryKey:key,enabled,queryFn:async()=>{guard();const bucket=client.storage.from('customer-avatars');const {data,error}=await bucket.list(userId,{limit:2,search:'avatar'});guard();if(error)throw error;if(!data?.some(v=>v.name==='avatar'))return null;const signed=await bucket.createSignedUrl(path,60);guard();if(signed.error||!signed.data)throw Error('avatar unavailable');return signed.data.signedUrl},gcTime:0,staleTime:30000,refetchInterval:45000,refetchIntervalInBackground:false,retry:false});
 const upload=async(bytes:ArrayBuffer,mime:string)=>{guard();if(!enabled||bytes.byteLength>2097152||!['image/jpeg','image/png','image/webp'].includes(mime))throw Error('invalid image');const {error}=await client.storage.from('customer-avatars').upload(path,bytes,{contentType:mime,upsert:true,cacheControl:'0'});guard();if(error)throw error;await qc.invalidateQueries({queryKey:key});setOpen(false)};
 const deleteAvatar=async()=>{if(lock.current||busy)return;lock.current=true;setBusy(true);setError(false);try{guard();const result=await client.storage.from('customer-avatars').remove([path]);guard();if(result.error)throw result.error;const checked=await client.storage.from('customer-avatars').list(userId,{limit:2,search:'avatar'});guard();if(checked.error||checked.data?.some(v=>v.name==='avatar'))throw Error('avatar removal not confirmed');qc.setQueryData(key,null);await qc.invalidateQueries({queryKey:key});setRemove(false)}catch{setError(true)}finally{lock.current=false;setBusy(false)}};
 return <View className="items-center gap-2"><View className={(small?'size-14':'size-20')+' rounded-full overflow-hidden items-center justify-center'} style={{backgroundColor:colors.background}}>{enabled&&q.data&&imageFailed!==q.data?<Image source={{uri:q.data}} className="w-full h-full" resizeMode="cover" accessibilityLabel="الصورة الشخصية" onError={()=>setImageFailed(q.data??null)}/>:name?.trim()?<AppText className={small?'text-2xl':'text-3xl'} style={{color:colors.link,fontWeight:'700'}}>{Array.from(name.trim())[0]?.toUpperCase()}</AppText>:<Icon name="account" size={small?28:36} color={colors.link}/>}</View>
 {editable&&enabled&&<>{!deleteOnly&&<Button label={q.data?'تغيير الصورة':'إضافة صورة'} icon="pencil" variant="ghost" size="compact" disabled={busy||q.isError} onPress={()=>setOpen(true)}/>} {deleteOnly&&q.isSuccess&&!q.data&&<Notice tone="success">لا توجد صورة شخصية محفوظة.</Notice>}{deleteOnly&&q.isPending&&<Notice>جارٍ التحقق من الصورة الشخصية…</Notice>}{q.data&&<Button label="حذف الصورة" icon="trash" variant="danger" size="compact" disabled={busy} onPress={()=>{setError(false);setRemove(true)}}/>}{q.isError&&<Button label="إعادة تحميل الصورة" variant="ghost" onPress={()=>void q.refetch()}/>}
 <BottomSheet open={open} title="الصورة الشخصية" dismissible={!busy} onClose={()=>{if(!busy)setOpen(false)}}><ReceiptPicker key={userId} purpose="avatar" disabled={false} onBusy={setBusy} onFile={upload}/></BottomSheet>
 <ConfirmDialog open={remove} title="حذف الصورة الشخصية" message="ستظهر الأحرف الأولى من اسمك بدلاً من الصورة." confirmLabel="حذف الصورة" danger busy={busy} onClose={()=>{if(!busy)setRemove(false)}} onConfirm={()=>void deleteAvatar()}/>
 {error&&<Notice>تعذر حذف الصورة. حاول مجدداً.</Notice>}</>}</View>;
}
