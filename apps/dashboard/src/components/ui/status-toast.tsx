'use client';
import {useEffect} from 'react';
import {useToast} from './toast';
export function StatusToast({message,error=false}:{message:string;error?:boolean}){
 const toast=useToast();
 useEffect(()=>{toast({message,tone:error?'danger':'success'})},[message,error,toast]);
 return null;
}
