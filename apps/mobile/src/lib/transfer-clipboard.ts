import {Platform} from 'react-native';
// Web adapter and pre-bootstrap native fallback; native bootstrap supplies .native.ts.
export async function copyTransferText(value:string):Promise<boolean>{
 if(!value||Platform.OS!=='web'||typeof navigator==='undefined'||!navigator.clipboard)return false;
 try{await navigator.clipboard.writeText(value);return true}catch{return false}
}
export const transferClipboardAvailable=Platform.OS==='web';
