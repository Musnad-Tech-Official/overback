import { Button } from './ui/button';
import Link from './ui/pending-link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Bounded server-side pagination: filters remain in the supplied URLs. */
export function PagePagination({ page, previousHref, nextHref, label = 'صفحات النتائج' }: {
  page: number;
  previousHref?: string;
  nextHref?: string;
  label?: string;
}) {
  return (
    <nav data-slot="page-pagination" aria-label={label} className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs text-muted-foreground">الصفحة <bdi>{page + 1}</bdi></span>
      <div className="flex flex-wrap items-center gap-2">
        {previousHref && <Button asChild size="sm" variant="outline"><Link href={previousHref} rel="prev"><ChevronRight aria-hidden="true"/>السابق</Link></Button>}
        {nextHref && <Button asChild size="sm" variant="outline"><Link href={nextHref} rel="next">التالي<ChevronLeft aria-hidden="true"/></Link></Button>}
      </div>
    </nav>
  );
}
