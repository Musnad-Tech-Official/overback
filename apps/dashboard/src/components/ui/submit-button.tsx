'use client';
import type {ComponentProps} from 'react';
import {Button} from './button';
export function SubmitButton({children,pendingLabel='جارٍ الحفظ…',...props}:ComponentProps<typeof Button>){return <Button {...props} type="submit" pendingLabel={pendingLabel}>{children}</Button>}
