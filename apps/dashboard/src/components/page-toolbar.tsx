import type { ReactNode } from 'react';
import { cn } from '../lib/utils';

/** Shared page-level toolbar. The shell owns the page h1; actions stay below it. */
export function PageToolbar({ title, description, children, className }: {
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header data-slot="page-toolbar" className={cn('ob-page-toolbar', className)}>
      <div className="ob-page-toolbar-title min-w-0">
        <h2 className="font-bold">{title}</h2>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="ob-page-toolbar-actions">{children}</div>}
    </header>
  );
}
