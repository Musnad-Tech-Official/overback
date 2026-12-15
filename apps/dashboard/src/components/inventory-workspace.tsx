import type {ReactNode} from 'react';
import {Download,Info,CheckCircle2} from 'lucide-react';
import {Button} from './ui/button';
import {Empty,EmptyHeader,EmptyMedia,EmptyTitle,EmptyDescription} from './ui/empty';
export function CompactInfo({children}:{children:ReactNode}){return <p role="note" className="ob-compact-info"><Info aria-hidden="true" className="size-4 shrink-0"/><span>{children}</span></p>}
export function PageExport({page,href}:{page:number;href:string}){return <div className="ob-inventory-toolbar"><span className="text-xs text-muted-foreground">الصفحة {page+1} · حتى 30 سجلًا</span><Button asChild variant="outline" size="sm"><a download href={href}><Download aria-hidden="true"/>تصدير الصفحة الحالية CSV</a></Button></div>}
export function ReconciliationEmpty(){return <Empty className="border border-border bg-card"><EmptyHeader><EmptyMedia variant="icon"><CheckCircle2 className="text-[var(--success)]" aria-hidden="true"/></EmptyMedia><EmptyTitle>لا توجد اختلافات كمية مسجلة.</EmptyTitle><EmptyDescription>الأرصدة المسجلة متطابقة في التقرير الحالي. لا يغني ذلك عن الجرد الفعلي.</EmptyDescription></EmptyHeader></Empty>}
