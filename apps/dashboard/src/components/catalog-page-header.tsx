import type {ReactNode} from 'react';
import {Card} from './ui/card';
import {Button} from './ui/button';
import Link from './ui/pending-link';
/** Page-sized editor, composed from the shared shadcn-derived primitives. */
export function ProductEditorPanel({title,closeHref,children}:{title:string;closeHref:string;children:ReactNode}){
 return <section className="grid min-w-0 gap-4 max-w-5xl mx-auto w-full">
 <header className="flex flex-wrap items-center justify-between gap-3"><div className="grid gap-1"><h2 className="text-xl font-bold">{title}</h2><p className="text-sm text-[var(--muted)]">المعلومات والصور والمواصفات، ثم إعداد الخيارات والأسعار قبل النشر.</p></div><Button asChild variant="outline"><Link href={closeHref}>العودة</Link></Button></header>
 <Card className="catalog-product-editor min-w-0">{children}</Card>
 </section>;
}
export function CatalogPageHeader({title,description,children}:{title:string;description:string;children?:ReactNode}){
 return <header className="catalog-page-header ob-page-toolbar"><div className="min-w-0"><h2 className="text-base font-bold">{title}</h2><p className="text-xs text-[var(--muted)]">{description}</p></div><div className="ob-page-toolbar-actions flex gap-1 items-center">{children}</div></header>;
}
