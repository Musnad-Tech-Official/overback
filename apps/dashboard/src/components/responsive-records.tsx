import type {ReactNode} from 'react';
import {Ellipsis, Eye, ArrowLeft, ChevronLeft} from 'lucide-react';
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

/** A single semantic table and record/action tree. CSS changes the layout, not the data or forms. */
export function ResponsiveRecords({label,titleLabel,columns,rows}:{
 label:string;titleLabel:string;columns:string[];rows:RecordRow[];
}){
 const title=(row:RecordRow)=>{
  const content=<>{row.media&&<div className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">{row.media}</div>}<div className="min-w-0 flex-1"><h2 className="break-words text-sm font-semibold leading-snug [overflow-wrap:anywhere]">{row.title}</h2>{row.subtitle&&<p className="break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{row.subtitle}</p>}</div>{row.detailHref&&!row.actions&&!row.actionHref&&<ChevronLeft className="ob-record-chevron size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>}</>;
  const layout="flex min-w-0 items-center gap-2";
  return row.detailHref?<Link href={row.detailHref} aria-label={row.title} className={layout+" min-h-11 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring hover:text-primary"}>{content}</Link>:<div className={layout}>{content}</div>;
 };
 const menu=(row:RecordRow)=>row.actions??(row.detailHref||row.actionHref?<DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button type="button" size="icon" variant="ghost" aria-label={'إجراءات '+row.title}><Ellipsis aria-hidden="true"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{row.detailHref&&<DropdownMenuItem asChild><Link href={row.detailHref}><Eye aria-hidden="true"/>{row.detailLabel??'عرض التفاصيل'}</Link></DropdownMenuItem>}{row.actionHref&&<DropdownMenuItem asChild><Link href={row.actionHref}><ArrowLeft aria-hidden="true"/>إجراءات السجل</Link></DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>:null);
 const hasActions=rows.some(row=>row.detailHref||row.actions||row.footerActions||row.actionHref);
 return <div data-slot="responsive-records" className="ob-records-list min-w-0">
  <Table label={label} aria-label={label} role="table" className="ob-responsive-table">
   <TableHeader role="rowgroup"><TableRow role="row"><TableHead scope="col" role="columnheader">{titleLabel}</TableHead>{columns.map(column=><TableHead scope="col" role="columnheader" key={column}>{column}</TableHead>)}{hasActions&&<TableHead scope="col" role="columnheader">الإجراءات</TableHead>}</TableRow></TableHeader>
   <TableBody role="rowgroup">{rows.map(row=>{
    const actionable=!!(row.actions||row.detailHref||row.actionHref||row.footerActions);
    const detailOnly=!!row.detailHref&&!row.actions&&!row.actionHref&&!row.footerActions;
    return <TableRow key={row.id} role="row" data-record-id={row.id} className="ob-responsive-record">
     <TableCell role="cell" className="ob-record-title">{title(row)}</TableCell>
     {row.fields.map((field,i)=><TableCell key={field.label+':'+i} role="cell" className="ob-record-field whitespace-normal break-words"><span className="ob-record-field-label" aria-hidden="true">{field.label}</span><span className="ob-record-field-value">{field.value}</span></TableCell>)}
     {hasActions&&<TableCell role="cell" className="ob-record-actions" data-mobile-empty={!actionable||detailOnly?true:undefined}><div className="flex flex-wrap items-center gap-1">{menu(row)}{row.footerActions}</div></TableCell>}
    </TableRow>;
   })}</TableBody>
  </Table>
 </div>;
}
