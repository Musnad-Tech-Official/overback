import type { ReactNode } from 'react';

export function PageSummary({
  items,
  label = 'ملخص الصفحة الحالية',
}: {
  items: { label: string; value: ReactNode }[];
  label?: string;
}) {
  return (
    <dl aria-label={label} className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map(item => (
        <div key={item.label} className="flex items-baseline gap-1.5">
          <dt>{item.label}</dt>
          <dd className="font-semibold tabular-nums text-foreground">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
