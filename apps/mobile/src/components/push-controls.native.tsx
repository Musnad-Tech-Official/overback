import {useEffect,useRef,useState} from 'react';
import {AppState,Platform,View} from 'react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import {useQueryClient} from '@tanstack/react-query';
import {useRouter} from 'expo-router';
import {getAuthClient} from '../lib/auth-client';
import {useAuthStore,useIntroStore} from '../state/app-state';
import {registrationIds, replaceRegistration} from '../lib/push-registration';
import {Button,Notice} from './ui';

const enabled = process.env.EXPO_PUBLIC_OVERBACK_PUSH_ENABLED === 'true'
 && process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED === 'true'
 && Constants.executionEnvironment !== 'storeClient';
const projectId=Constants.easConfig?.projectId??Constants.expoConfig?.extra?.eas?.projectId;
const key=(u:string)=>'overback.push.device.'+u;
const own=(u:string)=>useAuthStore.getState().session?.user.id===u;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function readDevices(u:string) {
 return registrationIds(await SecureStore.getItemAsync(key(u)));
}
function deviceStore(u:string) {
 return {
  save: (ids:string[]) => ids.length
   ? SecureStore.setItemAsync(key(u),ids.join(','))
   : SecureStore.deleteItemAsync(key(u)),
  async remove(id:string) {
   if(!own(u))throw Error('session changed');
   const {data,error}=await getAuthClient().rpc('overback_unregister_push_device',{p_user:u,p_device:id});
   if(error||data!==true)throw Error('unregister not confirmed');
  }
 };
}
let active:Promise<unknown>|null=null;
async function exclusive<T>(fn:()=>Promise<T>):Promise<T>{
 if(active)await active.catch(()=>{});
 // Recheck after await: another caller may have acquired the lock.
 if(active)return exclusive(fn);
 const p=Promise.resolve().then(fn);active=p;try{return await p}finally{if(active===p)active=null}
}
async function unregister(u:string){
 await replaceRegistration(deviceStore(u),await readDevices(u),null);
}
async function register(u:string,interactive:boolean){
 if(!enabled||!projectId||!uuid.test(projectId)||!own(u))throw Error('push unavailable');
 if(Platform.OS!=='android'&&Platform.OS!=='ios')throw Error('platform unavailable');
 if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('overback-updates',{name:'تحديثات أوفر باك',importance:Notifications.AndroidImportance.DEFAULT});
 let permission=await Notifications.getPermissionsAsync();
 if(!permission.granted&&interactive)permission=await Notifications.requestPermissionsAsync();
 if(!permission.granted){await unregister(u);return false}
 const previous=await readDevices(u);
 if(!interactive&&!previous.length)return false; // No silent opt-in.
 const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
 if(!own(u))throw Error('session changed');
 const {data,error}=await getAuthClient().rpc('overback_register_push_device',{p_user:u,p_token:token,p_platform:Platform.OS});
 if(error||typeof data!=='string'||!uuid.test(data))throw Error('registration failed');
 if(!own(u))throw Error('session changed');
 await replaceRegistration(deviceStore(u),previous,data);
 return true;
}
export async function disablePushBeforeSignOut(u:string){
 // Clean up a prior opt-in even when a later build disables registration.
 // Sign-out must remain available without a network. Server checks live Auth
 // session before sending, and payload contains no account/order details.
 try{await exclusive(()=>unregister(u))}catch{await SecureStore.deleteItemAsync(key(u)).catch(()=>{})}
}
export function PushRuntime(){
 const user=useAuthStore(s=>s.session?.user.id),ready=useAuthStore(s=>s.ready),intro=useIntroStore(s=>s.hydrated&&s.completed),router=useRouter(),qc=useQueryClient();
 const handled=useRef<string|null>(null);
 useEffect(()=>{
  if(!enabled||!projectId||!uuid.test(projectId)||!user||!ready||!intro)return;
  let alive=true;
  const refresh=()=>{
   void exclusive(async()=>{
    if(alive&&own(user)&&(await readDevices(user)).length)await register(user,false);
   }).catch(()=>{ /* Preserve the last opt-in and retry on foreground. */ });
  };
  refresh();
  const sub=AppState.addEventListener('change',s=>{if(s==='active')refresh()});
  const token=Notifications.addPushTokenListener(()=>refresh());
  const foreground=Notifications.addNotificationReceivedListener(()=>{if(own(user))void qc.invalidateQueries({queryKey:['notifications',user]})});
  const open=(response:Notifications.NotificationResponse|null)=>{
   if(!alive||!response||!own(user)||response.notification.request.content.data?.kind!=='inbox')return;
   const id=response.notification.request.identifier;if(handled.current===id)return;handled.current=id;
   void qc.invalidateQueries({queryKey:['notifications',user]});router.push({pathname:'/my-shop',params:{section:'notifications'}});
   Notifications.clearLastNotificationResponse();
  };
  const click=Notifications.addNotificationResponseReceivedListener(open);
  open(Notifications.getLastNotificationResponse());
  return()=>{alive=false;sub.remove();token.remove();foreground.remove();click.remove()};
 },[user,ready,intro,router,qc]);
 return null;
}
export function PushControls({userId}:{userId:string}){
 const [registered,setRegistered]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false);
 useEffect(()=>{
  if(!enabled)return;
  let alive=true;
  const sync=()=>void exclusive(()=>readDevices(userId)).then(devices=>{
   if(alive&&!lock.current){setRegistered(devices.length>0);setMessage('')}
  }).catch(()=>{if(alive)setMessage('تعذر قراءة إعداد الإشعارات على الجهاز.')});
  sync();
  const listener=AppState.addEventListener('change',state=>{if(state==='active')sync()});
  return()=>{alive=false;listener.remove()};
 },[userId]);
 if(!enabled)return null;
 if(!projectId||!uuid.test(projectId))return <Notice>إشعارات الجهاز غير مهيأة على هذه النسخة.</Notice>;
 if(registered===null)return message?<Notice>{message}</Notice>:null;
 const run=async()=>{
  if(lock.current||!own(userId))return;lock.current=true;setBusy(true);setMessage('');
  try{if(registered){await exclusive(()=>unregister(userId));setRegistered(false);setMessage('تم إيقاف إشعارات هذا الجهاز.')}
  else{const ok=await exclusive(()=>register(userId,true));setRegistered(ok);setMessage(ok?'تم تسجيل الجهاز للإشعارات.':'لم يتم منح إذن الإشعارات. يمكنك تفعيله من إعدادات النظام.')}}catch{setMessage('تعذر تأكيد إعداد الإشعارات. أعد المحاولة.');setRegistered(await readDevices(userId).then(ids=>ids.length>0).catch(()=>null))}finally{setBusy(false);lock.current=false}
 };
 return <View className="gap-2"><Button label={registered?'إيقاف إشعارات الجهاز':'تفعيل إشعارات الجهاز'} variant="outline" busy={busy} onPress={()=>void run()}/>{!!message&&<Notice>{message}</Notice>}</View>;
}
