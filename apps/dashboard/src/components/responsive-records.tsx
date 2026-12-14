import type {ReactNode} from 'react';
import {Ellipsis, Eye, ArrowLeft} from 'lucide-react';
import {Card, CardContent, CardFooter, CardHeader} from './ui/card';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from './ui/table';
import {Button} from './ui/button';
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from './ui/dropdown-menu';
import Link from './ui/pending-link';

type Field = {label: string; value: ReactNode};
export type RecordRow = {
 id: string;
 title: string;
 subtitle?: ReactNode;
 fields: Field[];
 detailHref: string;
 actionHref?: string;
};

/** One record model; mobile cards and wide-screen table share the same fields and actions.
 * No mutation forms are mounted in the list. */
export function ResponsiveRecords({label, titleLabel, columns, rows}: {
 label: string; titleLabel: string; columns: string[]; rows: RecordRow[];
}) {
 const title = (row:RecordRow) => <><h2 className="text-sm font-semibold leading-snug"><Link href={row.detailHref} className="hover:underline underline-offset-4">{row.title}</Link></h2>{row.subtitle && <p className="text-xs text-muted-foreground">{row.subtitle}</p>}</>;
 const menu = (row:RecordRow) => <DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button type="button" size="icon" variant="ghost" aria-label={'إجراءات '+row.title}><Ellipsis aria-hidden="true"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><Link href={row.detailHref}><Eye aria-hidden="true"/>عرض التفاصيل</Link></DropdownMenuItem>{row.actionHref&&<DropdownMenuItem asChild><Link href={row.actionHref}><ArrowLeft aria-hidden="true"/>إجراءات السجل</Link></DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>;
 return <div data-slot="responsive-records" className="min-w-0">
  <div className="ob-records-table"><Table label={label}><TableHeader><TableRow><TableHead scope="col">{titleLabel}</TableHead>{columns.map(column=><TableHead scope="col" key={column}>{column}</TableHead>)}<TableHead scope="col">الإجراءات</TableHead></TableRow></TableHeader><TableBody>{rows.map(row=><TableRow key={row.id}><TableCell>{title(row)}</TableCell>{row.fields.map(field=><TableCell key={field.label}>{field.value}</TableCell>)}<TableCell>{menu(row)}</TableCell></TableRow>)}</TableBody></Table></div>
  <div className="ob-records-cards" aria-label={label}>{rows.map(row=><Card key={row.id} className="ob-record-card" data-slot="record-card"><CardHeader className="flex flex-row items-start justify-between gap-2"><div className="min-w-0">{title(row)}</div>{menu(row)}</CardHeader><CardContent><dl className="grid gap-2">{row.fields.map(field=><div key={field.label} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1"><dt className="text-xs text-muted-foreground">{field.label}</dt><dd className="text-sm font-medium">{field.value}</dd></div>)}</dl></CardContent><CardFooter className="justify-between gap-2 border-t pt-2"><Button asChild variant="ghost" size="sm"><Link href={row.detailHref}>التفاصيل</Link></Button>{row.actionHref&&<Button asChild variant="outline" size="sm"><Link href={row.actionHref}>الإجراء<ArrowLeft aria-hidden="true"/></Link></Button>}</CardFooter></Card>)}</div>
 </div>;
}
