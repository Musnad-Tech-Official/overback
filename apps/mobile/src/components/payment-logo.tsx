import {useEffect,useState} from 'react';
import {Image,View} from 'react-native';
import {paymentLogoPathSchema} from '@overback/validation';
import {getAuthClient} from '../lib/auth-client';
import {AppText} from '../theme/typography';
export function PaymentLogo({path,provider}:{path?:string|null;provider:string}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[path]);
 const parsed=paymentLogoPathSchema.safeParse(path);
 const uri=parsed.success?getAuthClient().storage.from('catalog-media').getPublicUrl(parsed.data).data.publicUrl:null;
 return <View style={{width:52,height:52,borderRadius:8,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center',overflow:'hidden'}}>
 {uri&&!failed?<Image source={{uri}} resizeMode="contain" style={{width:48,height:48}} onError={()=>setFailed(true)} accessible={false}/>:<AppText style={{color:'#201B32',fontWeight:'700'}}>{provider.trim().slice(0,2)}</AppText>}
 </View>;
}
