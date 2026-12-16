import type {ReactNode} from 'react';
import {Ellipsis, Eye, ArrowLeft, ChevronLeft} from 'lucide-react';
import {Card} from './ui/card';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './ui/table';
import {Button} from './ui/button';
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from './ui/dropdown-menu';
import Link from './ui/pending-link';

type Field = {label: string; value: ReactNode};
export type RecordRow = {
 id: string;
 title: string;
 subtitle?: ReactNode;
 media?: ReactNode;
 actions?: ReactNode;
 detailLabel?: string;
 fields: Field[];
 detailHref?: string;
 footerActions?: ReactNode;
 actionHref?: string;
};

/** One record model; compact mobile list rows and wide-screen table share fields and actions.
 * Guarded row actions can be supplied by the caller. Read-only rows need no fabricated URL. */
export function ResponsiveRecords({label, titleLabel, columns, rows}: {
 label: string; titleLabel: string; columns: string[]; rows: RecordRow[];
}) {
 const title = (row:RecordRow,mobile=false) => {
  const content=<>{row.media&&<div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">{row.media}</div>}<div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold leading-snug [overflow-wrap:anywhere]">{row.title}</h2>{row.subtitle&&<p className="break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{row.subtitle}</p>}</div>{mobile&&row.detailHref&&!row.actions&&!row.actionHref&&<ChevronLeft className="size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>}</>;
  const layout="flex min-w-0 items-center gap-2";
  return row.detailHref?<Link href={row.detailHref} aria-label={row.title} className={layout+" min-h-11 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:text-primary"}>{content}</Link>:<div className={layout}>{content}</div>;
 };
 const menu = (row:RecordRow) => row.actions??(row.detailHref?<DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button type="button" size="icon" variant="ghost" aria-label={'إجراءات '+row.title}><Ellipsis aria-hidden="true"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><Link href={row.detailHref}><Eye aria-hidden="true"/>{row.detailLabel??'عرض التفاصيل'}</Link></DropdownMenuItem>{row.actionHref&&<DropdownMenuItem asChild><Link href={row.actionHref}><ArrowLeft aria-hidden="true"/>إجراءات السجل</Link></DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>:null);
 const hasActions=rows.some(row=>row.detailHref||row.actions||row.footerActions||row.actionHref);
 return <div data-slot="responsive-records" className="min-w-0">
  <div className="ob-records-table"><Table label={label}><TableHeader><TableRow><TableHead scope="col">{titleLabel}</TableHead>{columns.map(column=><TableHead scope="col" key={column}>{column}</TableHead>)}{hasActions&&<TableHead scope="col">الإجراءات</TableHead>}</TableRow></TableHeader><TableBody>{rows.map(row=><TableRow key={row.id}><TableCell>{title(row)}</TableCell>{row.fields.map(field=><TableCell key={field.label} className="whitespace-normal break-words">{field.value}</TableCell>)}{hasActions&&<TableCell><div className="flex flex-wrap items-center gap-1">{menu(row)}{row.footerActions}</div></TableCell>}</TableRow>)}</TableBody></Table></div>
  <div className="ob-records-cards" aria-label={label}>
   {rows.length>0&&<Card className="!gap-0 !p-0 overflow-hidden divide-y divide-border">
    {rows.map(row=><article key={row.id} data-slot="record-card" className="min-w-0 px-3 py-2.5 sm:px-4">
     <div className="flex min-w-0 items-center gap-2">
      <div className="min-w-0 flex-1">{title(row,true)}</div>
      {row.actions??(row.actionHref?menu(row):null)}
     </div>
     <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
      {row.fields.map(field=><div key={field.label} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5"><dt className="text-xs leading-snug text-muted-foreground">{field.label}</dt><dd className="min-w-0 break-words text-xs font-medium leading-snug [overflow-wrap:anywhere]">{field.value}</dd></div>)}
     </dl>
     {row.footerActions&&<div className="mt-1.5 flex flex-wrap items-center justify-end gap-1">{row.footerActions}</div>}
    </article>)}
   </Card>}
  </div>
 </div>;
}
