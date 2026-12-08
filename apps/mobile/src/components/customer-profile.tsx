import {AppText as Text} from '../theme/typography';
import {useEffect,useRef,useState} from 'react';
import {View} from 'react-native';
import {useAuthStore} from '../state/app-state';
import {Icon} from './icons';
import {Field,Button,Notice} from './ui';
import type {SupabaseClient} from '@supabase/supabase-js';
import {useTheme} from '../theme/theme-provider';
import {readOwnProfile,saveOwnProfile,normalizeDisplayName} from '../lib/customer-profile';
import {AccountDeletion} from './account-deletion';

export function CustomerProfile({client,userId}:{client:SupabaseClient;userId:string}) {
  const {colors} = useTheme(),email=useAuthStore(s=>s.session?.user.id===userId?s.session.user.email:undefined);
  const [name,setName]=useState(''),[savedName,setSavedName]=useState(''),[status,setStatus]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const alive=useRef(false),locked=useRef(false);
  useEffect(()=>{
    alive.current=true;
    let cancelled=false;
    setReady(false);setName('');setStatus('');
    void readOwnProfile(client,userId).then(value=>{if(!cancelled){setName(value??'');setSavedName(value??'');setReady(true);}})
      .catch(()=>{if(!cancelled)setStatus('تعذر تحميل ملفك. تحقق من اتصالك وحاول مجدداً.');});
    return()=>{cancelled=true;alive.current=false;};
  },[client,userId,reload]);
  async function save(){
    if(!ready||locked.current)return;
    if(!normalizeDisplayName(name)){setStatus('أدخل اسماً من حرف واحد إلى 100 حرف.');return;}
    locked.current=true;setBusy(true);setStatus('');
    try{const saved=await saveOwnProfile(client,userId,name);if(alive.current){setName(saved);setSavedName(saved);setStatus('تم حفظ اسمك.');}}
    catch{if(alive.current)setStatus('تعذر حفظ الاسم. حاول مجدداً.');}
    finally{locked.current=false;if(alive.current)setBusy(false);}
  }
  return <>
    <View className="items-center gap-2 py-4"><View className="h-16 w-16 items-center justify-center rounded-full" style={{backgroundColor:colors.infoSurface}}><Icon name="account" size={32} color={colors.link}/></View><Text style={{fontWeight:'700',fontSize:19,color:colors.text}}>{savedName||'الملف الشخصي'}</Text>{!!email&&<Text selectable style={{color:colors.muted,writingDirection:'ltr'}}>{email}</Text>}</View>
    {ready?<><Field label="الاسم الظاهر" value={name} onChangeText={setName} maxLength={100} editable={!busy} style={{textAlign:'right'}}/>
      <Button label={busy?'جارٍ الحفظ…':'حفظ الاسم'} busy={busy} disabled={name.trim()===savedName.trim()||!normalizeDisplayName(name)} onPress={()=>void save()}/></>
      :status?<Button label="إعادة المحاولة" variant="secondary" onPress={()=>setReload(v=>v+1)}/>:<Text style={{color:colors.muted,textAlign:'right'}}>جارٍ تحميل الملف…</Text>}
    {!!status&&<Notice>{status}</Notice>}
    {process.env.EXPO_PUBLIC_OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED==='true'&&<AccountDeletion client={client} userId={userId}/>}
  </>;
}
