import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

/** Shared page-level toolbar. The shell owns the page h1; actions stay below it. */
export function PageToolbar({ title, description, children, className, compact = false, pageHeading = false }: {
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
  compact?: boolean;
  /** When the shell already provides the identical page heading, show only the toolbar content. */
  pageHeading?: boolean;
}) {
  if(pageHeading && !description && !children) return null;
  return (
    <header data-slot="page-toolbar" aria-label={pageHeading?title:undefined} className={cn('ob-page-toolbar', !compact && 'ob-page-toolbar-wrap', pageHeading && 'ob-page-toolbar-page-heading', className)}>
      {(!pageHeading||description) && <div className="ob-page-toolbar-title min-w-0">
        {!pageHeading && <h2 className="font-bold">{title}</h2>}
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>}
      {children && <div className="ob-page-toolbar-actions">{children}</div>}
    </header>
  );
}
