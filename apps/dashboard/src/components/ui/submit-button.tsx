'use client';
import {useFormStatus} from 'react-dom';
import type {ComponentProps} from 'react';
import {Button} from './button';
export function SubmitButton({children,disabled,...props}:ComponentProps<typeof Button>){
 const {pending}=useFormStatus();
 return <Button {...props} type="submit" disabled={disabled||pending} aria-busy={pending}>{pending?'جارٍ الحفظ…':children}</Button>;
}
