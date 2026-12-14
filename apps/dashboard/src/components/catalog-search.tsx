'use client';
import {useEffect,useRef,useState} from 'react';
import {Search,X} from 'lucide-react';
import {InputGroup,InputGroupInput,InputGroupAddon,InputGroupButton} from './ui/input-group';
export function CatalogSearch({initial,placeholder}:{initial:string;placeholder:string}){
 const [term,setTerm]=useState(initial),root=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(term===initial)return;const timer=setTimeout(()=>root.current?.closest('form')?.requestSubmit(),450);return()=>clearTimeout(timer)},[term,initial]);
 return <div ref={root} className="min-w-0 flex-1"><InputGroup><InputGroupAddon><Search size={16}/></InputGroupAddon><InputGroupInput name="q" aria-label="بحث في السجلات" placeholder={placeholder} value={term} onChange={e=>setTerm(e.target.value)}/>{term&&<InputGroupAddon align="inline-end"><InputGroupButton type="button" size="icon-xs" aria-label="مسح البحث" onClick={()=>setTerm('')}><X/></InputGroupButton></InputGroupAddon>}<InputGroupAddon align="inline-end"><InputGroupButton type="submit" aria-label="بحث" size="icon-xs"><Search/></InputGroupButton></InputGroupAddon></InputGroup></div>
}
