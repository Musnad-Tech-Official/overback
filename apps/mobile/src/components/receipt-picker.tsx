import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Platform,View} from 'react-native';
import {BottomSheet} from './overlays';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import * as ImagePicker from 'expo-image-picker';
import {prepareNativeReceipt,disposeNativeReceipt,nativeReceiptCompressionAvailable} from '../lib/native-receipt-image';
import {Button,Notice} from './ui';
import {prepareWebReceipt} from '../lib/web-receipt-image';
const maxBytes=2*1024*1024;
function imageMime(bytes:ArrayBuffer){
 const b=new Uint8Array(bytes);
 if(b.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return 'image/png';
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
 if(b.length>=12&&[82,73,70,70].every((n,i)=>b[i]===n)&&[87,69,66,80].every((n,i)=>b[i+8]===n))return 'image/webp';
 return null;
}
export function ReceiptPicker({disabled,onBusy,onFile,purpose='receipt'}:{purpose?:'receipt'|'support'|'avatar';disabled:boolean;onBusy:(busy:boolean)=>void;onFile:(bytes:ArrayBuffer,mime:string)=>Promise<void>}){
 const inFlight=useRef(false),[busy,setBusy]=useState(false),[selected,setSelected]=useState<ImagePicker.ImagePickerAsset|null>(null),[ready,setReady]=useState(false),[error,setError]=useState('');
 const {colors}=useTheme(),[preview,setPreview]=useState(false),[phase,setPhase]=useState<'choose'|'prepare'|'upload'|null>(null),[prepared,setPrepared]=useState<{uri:string;bytes:ArrayBuffer;mime:string;compressed:boolean;temporary:boolean}|null>(null);
 useEffect(()=>()=>{if(!prepared)return;if(Platform.OS==='web'&&prepared.uri.startsWith('blob:'))URL.revokeObjectURL(prepared.uri);else if(prepared.temporary)disposeNativeReceipt(prepared.uri)},[prepared?.uri,prepared?.temporary]);
 const choose=async(camera=false)=>{
  if(disabled||inFlight.current)return;inFlight.current=true;setBusy(true);onBusy(true);setError('');setPhase('choose');
  try{
   if(camera){const permission=await ImagePicker.requestCameraPermissionsAsync();if(!permission.granted){setError('يلزم السماح بالكاميرا لالتقاط الصورة.');return}}
   const options:ImagePicker.ImagePickerOptions={mediaTypes:['images'],allowsEditing:false,allowsMultipleSelection:false,quality:Platform.OS==='web'||nativeReceiptCompressionAvailable?1:0.88,exif:false,base64:false};
   const result=camera?await ImagePicker.launchCameraAsync(options):await ImagePicker.launchImageLibraryAsync(options);
   if(result.canceled)return;const asset=result.assets[0];if(!asset)throw Error('missing image');
   setPhase('prepare');let bytes:ArrayBuffer,uri=asset.uri,compressed=false,temporary=false;
   if(Platform.OS==='web'){const raw=asset.file??await (await fetch(asset.uri)).blob();if(!imageMime(await raw.slice(0,12).arrayBuffer()))throw Error('invalid image format');const result=await prepareWebReceipt(raw);bytes=await result.blob.arrayBuffer();compressed=result.compressed;uri=URL.createObjectURL(result.blob)}else{const result=await prepareNativeReceipt(asset);bytes=result.bytes;uri=result.uri;compressed=result.compressed;temporary=result.temporary}
   const mime=imageMime(bytes);if(!mime||bytes.byteLength>maxBytes){if(Platform.OS==='web'&&uri.startsWith('blob:'))URL.revokeObjectURL(uri);else if(temporary)disposeNativeReceipt(uri);throw Error('invalid prepared image')}
   setReady(false);setPrepared({uri,bytes,mime,compressed,temporary});setSelected({...asset,uri});
  }catch{setError('تعذر تجهيز صورة واضحة ضمن الحد المسموح. اختر صورة PNG أو JPEG أو WebP أصغر.')}
  finally{inFlight.current=false;setPhase(null);setBusy(false);onBusy(false)}
 };
 const upload=async()=>{
  if(disabled||inFlight.current||!selected||!prepared||!ready)return;inFlight.current=true;setBusy(true);onBusy(true);setError('');
  try{setPhase('upload');await onFile(prepared.bytes,prepared.mime);setSelected(null);setPrepared(null);setReady(false)}
  catch{setError('تعذر رفع الصورة. تحقق من الاتصال وحاول مجدداً.')}
  finally{inFlight.current=false;setPhase(null);setBusy(false);onBusy(false)}
 };
 return <><View className="rounded-xl p-3 gap-2" style={{backgroundColor:colors.background,borderWidth:1,borderColor:colors.border}}><AppText className="text-center" style={{color:colors.text,fontWeight:'700'}}>{purpose==='receipt'?'صورة إيصال التحويل':purpose==='avatar'?'الصورة الشخصية':'صورة مرفقة بالمحادثة'}</AppText><AppText className="text-center text-xs" style={{color:colors.muted}}>PNG أو JPEG أو WebP — حتى 2 ميجابايت</AppText><Button label={selected?'اختيار صورة أخرى':purpose==='receipt'?'اختيار لقطة شاشة الإيصال':'اختيار صورة'} icon="upload" variant="secondary" disabled={disabled||busy} onPress={()=>void choose()}/>{Platform.OS!=='web'&&<Button label="التقاط صورة بالكاميرا" variant="outline" disabled={disabled||busy} onPress={()=>void choose(true)}/>}</View>
 {phase&&<View accessibilityRole="progressbar" accessibilityLabel={phase==='upload'?'رفع الإيصال والتحقق منه':'تجهيز الصورة'} className="flex-row-reverse items-center gap-2"><ActivityIndicator color={colors.link}/><AppText className="text-sm" style={{color:colors.text}}>{phase==='upload'?'جارٍ رفع الصورة والتحقق منها…':phase==='prepare'?'جارٍ تجهيز الصورة…':'جارٍ اختيار الصورة…'}</AppText></View>}{selected&&<><Notice>{purpose==='avatar'?'راجع الصورة قبل حفظها في حسابك.':purpose==='support'?'تأكد من وضوح الصورة وعدم احتوائها على بيانات حساسة.':prepared?.compressed?'تم ضغط الصورة. تأكد من وضوح المبلغ والمرجع والتاريخ قبل الرفع.':'تأكد من وضوح المبلغ والمرجع وتاريخ التحويل. لم تُرفع الصورة بعد.'}</Notice><Image key={selected.uri} source={{uri:selected.uri}} accessibilityLabel={purpose==='receipt'?'معاينة لقطة شاشة الإيصال':'معاينة الصورة'} resizeMode="contain" style={{width:'100%',height:320,borderRadius:12}} onLoad={()=>setReady(true)} onError={()=>{setReady(false);setSelected(null);setPrepared(null);setError('تعذر قراءة الصورة.')}}/><Button label="معاينة بحجم أكبر" variant="ghost" disabled={!ready||busy} onPress={()=>setPreview(true)}/><BottomSheet open={preview} title="معاينة الصورة" onClose={()=>setPreview(false)}><Image source={{uri:selected.uri}} resizeMode="contain" style={{width:'100%',height:480}} accessibilityLabel="صورة الإيصال"/></BottomSheet><Button label="رفع هذه الصورة" icon="upload" disabled={disabled||!ready} busy={busy} onPress={()=>void upload()}/><Button label="إزالة الصورة المختارة" icon="trash" variant="ghost" disabled={disabled||busy} onPress={()=>{setSelected(null);setPrepared(null);setReady(false);setError('')}}/></>}
 {!!error&&<Notice>{error}</Notice>}</>
}
