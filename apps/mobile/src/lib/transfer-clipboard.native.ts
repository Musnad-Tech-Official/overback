import * as Clipboard from 'expo-clipboard';
export const transferClipboardAvailable=true;
export async function copyTransferText(value:string):Promise<boolean>{
 if(!value)return false;
 try{return await Clipboard.setStringAsync(value)}catch{return false}
}
