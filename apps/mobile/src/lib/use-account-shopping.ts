import {useEffect,useRef} from 'react';
import {Platform} from 'react-native';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {loadShoppingState,saveShoppingState,shoppingKeys} from '@overback/api';
import {shoppingOutboxSchema} from '@overback/validation';
import {getAuthClient} from './auth-client';
import {useAuthStore} from '../state/app-state';
import {readShoppingOutbox,persistShoppingOutbox,clearShoppingOutbox,shoppingOutboxKey,withShoppingWriteLock,type ShoppingOutbox} from './shopping-outbox';
import {rebaseShopping,type ShoppingData,type ShoppingState} from './shopping-reconcile';
const operationId=()=>globalThis.crypto?.randomUUID?.()??'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const n=Math.floor(Math.random()*16);return(c==='x'?n:(n&3)|8).toString(16)});
// Mount exactly once, above all account shopping consumers. Not a Zustand cache.
// A pending write is durable before sending. Never retry a different operation ID
// after a lost response. No automatic overwrite on conflict.
export function useAccountShopping(userId:string,onApplied:(pending:ShoppingOutbox)=>Promise<void>){
 const qc=useQueryClient(),key=shoppingKeys.own(userId),outboxKey=['shopping-outbox',userId] as const,lock=useRef(false);
 const own=()=>{if(!userId||useAuthStore.getState().session?.user.id!==userId)throw Error('session changed')};
 const server=useQuery({queryKey:key,enabled:!!userId,queryFn:async({signal})=>{own();const state=await loadShoppingState(getAuthClient(),userId,signal);own();return state},staleTime:0,gcTime:0});
 const outbox=useQuery({queryKey:outboxKey,enabled:!!userId,queryFn:async()=>{own();const pending=await readShoppingOutbox(userId);own();return pending},staleTime:Infinity,gcTime:0});
 useEffect(()=>{if(!userId||Platform.OS!=='web'||typeof window==='undefined')return;const listener=(event:StorageEvent)=>{if(event.key!==shoppingOutboxKey(userId))return;void qc.invalidateQueries({queryKey:outboxKey,exact:true});void qc.invalidateQueries({queryKey:key,exact:true});};window.addEventListener('storage',listener);return()=>window.removeEventListener('storage',listener);},[userId,qc]);
 const mutation=useMutation({mutationKey:['shopping-write',userId],networkMode:'always',retry:false,gcTime:0,mutationFn:async(pending:ShoppingOutbox)=>{
  own();return saveShoppingState(getAuthClient(),userId,pending.write);
 }});
 async function send(pending:ShoppingOutbox){
  own();const result=await mutation.mutateAsync(pending);own();
  await qc.cancelQueries({queryKey:key,exact:true});own();qc.setQueryData(key,result.state);
  if(result.status==='applied'){await onApplied(pending);own();await clearShoppingOutbox(userId,pending.write.operation);own();qc.setQueryData(outboxKey,null)}
  return result;
 }
 async function commit(next:ShoppingData,expected:ShoppingState['revision'],guestImport?:ShoppingOutbox['guestImport']){
  if(lock.current)throw Error('shopping busy');lock.current=true;
  try{return await withShoppingWriteLock(userId,async()=>{own();const base=qc.getQueryData<ShoppingState>(key);if(!base||base.revision!==expected||!outbox.isSuccess||qc.getQueryData(outboxKey)!==null)throw Error('shopping not ready');
   const pending=shoppingOutboxSchema.parse({userId,base,write:{expected,operation:operationId(),...next},...(guestImport?{guestImport}:{})});
   await persistShoppingOutbox(userId,pending);own();qc.setQueryData(outboxKey,pending);
   return await send(pending);});
  }finally{lock.current=false}
 }
 async function retry(){
  if(lock.current)throw Error('shopping busy');lock.current=true;
  try{return await withShoppingWriteLock(userId,async()=>{own();const pending=await readShoppingOutbox(userId);if(!pending)throw Error('no pending operation');return await send(pending)})}finally{lock.current=false}
 }
 async function discardPending(){
  if(lock.current)throw Error('shopping busy');lock.current=true;
  try{await withShoppingWriteLock(userId,async()=>{own();const pending=await readShoppingOutbox(userId);if(!pending)return;
   // Re-read authoritative data before discarding; an earlier reply may have been lost.
   const state=await loadShoppingState(getAuthClient(),userId,new AbortController().signal);own();
   if(state.revision===pending.write.operation)await onApplied(pending);own();await clearShoppingOutbox(userId,pending.write.operation);own();await qc.cancelQueries({queryKey:key,exact:true});own();qc.setQueryData(key,state);qc.setQueryData(outboxKey,null);mutation.reset();});
  }finally{lock.current=false}
 }
 const pending=outbox.data??null;
 const reconciliation=pending&&server.data&&server.data.revision!==pending.base.revision&&server.data.revision!==pending.write.operation?rebaseShopping(pending.base,pending.write,server.data):null;
 return {server,outbox,mutation,pending,reconciliation,commit,retry,discardPending};
}
