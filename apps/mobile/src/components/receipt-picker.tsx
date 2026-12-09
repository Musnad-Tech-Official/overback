import {useRef,useState} from 'react';
import {Image,Platform,View} from 'react-native';
import {BottomSheet} from './overlays';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import * as ImagePicker from 'expo-image-picker';
import {File} from 'expo-file-system';
import {Button,Notice} from './ui';
const maxBytes=2*1024*1024;
function imageMime(bytes:ArrayBuffer){
 const b=new Uint8Array(bytes);
 if(b.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return 'image/png';
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.length>=12&&[82,73,70,70].every((n,i)=>b[i]===n)&&[87,69,66,80].every((n,i)=>b[i+8]===n))return 'image/webp';
 return null;
}
export function ReceiptPicker({disabled,onBusy,onFile}:{disabled:boolean;onBusy:(busy:boolean)=>void;onFile:(bytes:ArrayBuffer,mime:string)=>Promise<void>}){
 const inFlight=useRef(false),[busy,setBusy]=useState(false),[selected,setSelected]=useState<ImagePicker.ImagePickerAsset|null>(null),[ready,setReady]=useState(false),[error,setError]=useState('');
 const {colors}=useTheme(),[preview,setPreview]=useState(false);
 const choose=async(camera=false)=>{
  if(disabled||inFlight.current)return;inFlight.current=true;setBusy(true);onBusy(true);setError('');
  try{
   if(camera){const permission=await ImagePicker.requestCameraPermissionsAsync();if(!permission.granted){setError('يلزم السماح بالكاميرا لالتقاط الإيصال.');return}}
   const options:ImagePicker.ImagePickerOptions={mediaTypes:['images'],allowsEditing:false,allowsMultipleSelection:false,quality:1,exif:false,base64:false};
   const result=camera?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);
   if(result.canceled)return;const asset=result.assets[0];if(!asset)throw Error('missing image');
   const file=new File(asset.uri);if(!file.exists||file.size<=0||file.size>maxBytes){setError('اختر صورة لا تتجاوز 2 ميجابايت.');return}
   setReady(false);setSelected(asset);
  }catch{setError('تعذر اختيار الصورة. حاول مجدداً.')}
  finally{inFlight.current=false;setBusy(false);onBusy(false)}
 };
 const upload=async()=>{
  if(disabled||inFlight.current||!selected||!ready)return;inFlight.current=true;setBusy(true);onBusy(true);setError('');
  try{const file=new File(selected.uri);if(!file.exists||file.size<=0||file.size>maxBytes)throw Error('invalid size');const bytes=await file.arrayBuffer(),mime=imageMime(bytes);if(bytes.byteLength>maxBytes||!mime){setError('اختر لقطة شاشة PNG أو JPEG أو WebP صالحة.');return}await onFile(bytes,mime);setSelected(null);setReady(false)}
  catch{setError('تعذر رفع الصورة. حاول مجدداً أو تحقق من الإيصال السابق.')}
  finally{inFlight.current=false;setBusy(false);onBusy(false)}
 };
 return <><View className="rounded-xl p-3 gap-2" style={{backgroundColor:colors.background,borderWidth:1,borderColor:colors.border}}><AppText className="text-center" style={{color:colors.text,fontWeight:'700'}}>صورة إيصال التحويل</AppText><AppText className="text-center text-xs" style={{color:colors.muted}}>PNG أو JPEG أو WebP — حتى 2 ميجابايت</AppText><Button label={selected?'اختيار لقطة شاشة أخرى':'اختيار لقطة شاشة الإيصال'} icon="upload" variant="secondary" disabled={disabled||busy} onPress={()=>void choose()}/>{Platform.OS!=='web'&&<Button label="التقاط صورة بالكاميرا" variant="outline" disabled={disabled||busy} onPress={()=>void choose(true)}/>}</View>
 {selected&&<><Notice>تأكد من وضوح المبلغ والمرجع وتاريخ التحويل. لم تُرفع الصورة بعد.</Notice><Image key={selected.uri} source={{uri:selected.uri}} accessibilityLabel="معاينة لقطة شاشة الإيصال" resizeMode="contain" style={{width:'100%',height:320,borderRadius:12}} onLoad={()=>setReady(true)} onError={()=>{setReady(false);setSelected(null);setError('تعذر قراءة الصورة.')}}/><Button label="معاينة بحجم أكبر" variant="ghost" disabled={!ready||busy} onPress={()=>setPreview(true)}/><BottomSheet open={preview} title="معاينة الإيصال" onClose={()=>setPreview(false)}><Image source={{uri:selected.uri}} resizeMode="contain" style={{width:'100%',height:480}} accessibilityLabel="صورة الإيصال"/></BottomSheet><Button label="رفع هذه الصورة" icon="upload" disabled={disabled||!ready} busy={busy} onPress={()=>void upload()}/><Button label="إزالة الصورة المختارة" icon="trash" variant="ghost" disabled={disabled||busy} onPress={()=>{setSelected(null);setReady(false);setError('')}}/></>}
 {!!error&&<Notice>{error}</Notice>}</>
}
