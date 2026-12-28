import { cn } from '@/lib/utils';

const DAYS = [
  { value: 0, label: 'Dom' },
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
];

interface Props {
  value: number[];
  onChange: (next: number[]) => void;
  className?: string;
}

export function WeekdaysPicker({ value, onChange, className }: Props) {
  const toggle = (d: number) => {
    if (value.includes(d)) onChange(value.filter((v) => v !== d).sort());
    else onChange([...value, d].sort());
  };

  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {DAYS.map((d) => {
        const active = value.includes(d.value);
        return (
          <button
            key={d.value}
            type="button"
            onClick={() => toggle(d.value)}
            className={cn(
              'px-3 py-1.5 rounded-md text-xs font-medium border transition-colors',
              active
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-background hover:bg-muted border-border'
            )}
          >
            {d.label}
          </button>
        );
      })}
    </div>
  );
}

export function formatWeekdays(weekdays: number[] | null | undefined): string {
  if (!weekdays || weekdays.length === 0) return '';
  return weekdays
    .slice()
    .sort()
    .map((d) => DAYS.find((x) => x.value === d)?.label)
    .filter(Boolean)
    .join(', ');
}
