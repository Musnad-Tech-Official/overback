import {File} from 'expo-file-system';
export const nativeReceiptCompressionAvailable=false;
export type PreparedNativeReceipt={uri:string;bytes:ArrayBuffer;compressed:boolean;temporary:boolean};
export async function prepareNativeReceipt(asset:{uri:string;width:number;height:number}):Promise<PreparedNativeReceipt>{
 const file=new File(asset.uri);
 if(!file.exists||file.size<=0||file.size>2*1024*1024)throw Error('image source size');
 return {uri:asset.uri,bytes:await file.arrayBuffer(),compressed:false,temporary:false};
}
export function disposeNativeReceipt(_uri:string){}
