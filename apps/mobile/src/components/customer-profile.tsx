import {AppText as Text,AppTextInput as TextInput} from '../theme/typography';
import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet} from 'react-native';
import type {SupabaseClient} from '@supabase/supabase-js';
import {theme} from '@overback/theme';
import {useTheme} from '../theme/theme-provider';
import {readOwnProfile,saveOwnProfile,normalizeDisplayName} from '../lib/customer-profile';

export function CustomerProfile({client,userId}:{client:SupabaseClient;userId:string}) {
  const {colors} = useTheme();
  const [name,setName]=useState(''),[status,setStatus]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
  const [reload,setReload]=useState(0);
  const alive=useRef(false),locked=useRef(false);
  useEffect(()=>{
    alive.current=true;
    let cancelled=false;
    setReady(false);setName('');setStatus('');
    void readOwnProfile(client,userId).then(value=>{if(!cancelled){setName(value??'');setReady(true);}})
      .catch(()=>{if(!cancelled)setStatus('تعذر تحميل ملفك. تحقق من اتصالك وحاول مجدداً.');});
    return()=>{cancelled=true;alive.current=false;};
  },[client,userId,reload]);
  async function save(){
    if(!ready||locked.current)return;
    if(!normalizeDisplayName(name)){setStatus('أدخل اسماً من حرف واحد إلى 100 حرف.');return;}
    locked.current=true;setBusy(true);setStatus('');
    try{const saved=await saveOwnProfile(client,userId,name);if(alive.current){setName(saved);setStatus('تم حفظ اسمك.');}}
    catch{if(alive.current)setStatus('تعذر حفظ الاسم. حاول مجدداً.');}
    finally{locked.current=false;if(alive.current)setBusy(false);}
  }
  return <>
    <Text style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>ملفي الشخصي</Text>
    {ready?<><Text style={{color:colors.text,textAlign:'right'}}>الاسم الظاهر</Text>
      <TextInput accessibilityLabel="الاسم الظاهر" value={name} onChangeText={setName} maxLength={100} editable={!busy} style={[styles.input,{borderColor:colors.border,color:colors.text,backgroundColor:colors.background}]}/>
      <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void save()} style={[styles.button,{opacity:busy?0.5:1}]}><Text style={styles.label}>{busy?'جارٍ الحفظ…':'حفظ الاسم'}</Text></Pressable></>
      :status?<Pressable accessibilityRole="button" onPress={()=>setReload(v=>v+1)}><Text style={{color:colors.text,textAlign:'right'}}>إعادة المحاولة</Text></Pressable>:<Text style={{color:colors.muted,textAlign:'right'}}>جارٍ تحميل الملف…</Text>}
    {!!status&&<Text accessibilityLiveRegion="polite" style={{color:colors.text,textAlign:'right'}}>{status}</Text>}
  </>;
}
const styles=StyleSheet.create({input:{padding:12,borderWidth:1,borderRadius:10,minHeight:theme.control.minHeight,textAlign:'right'},button:{backgroundColor:theme.brand.primary,padding:14,borderRadius:theme.radius.medium},label:{color:theme.brand.onPrimary,textAlign:'center',fontWeight:'700'}});
