'use client';
import {useEffect,useRef} from 'react';
import {useFormStatus} from 'react-dom';
// A same-URL server action can finish without remounting the caller.
export function RecordActionStatus({onPending,onSettled}:{onPending?:(pending:boolean)=>void;onSettled:()=>void}){
 const {pending}=useFormStatus(),previous=useRef(false);
 useEffect(()=>{onPending?.(pending);if(previous.current&&!pending)onSettled();previous.current=pending},[pending,onPending,onSettled]);
 return null;
}
