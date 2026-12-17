import { useMemo, useState } from "react";
import { Check, Search } from "lucide-react";

export type Option = { value: string; label: string; icon?: string };

/** Inline searchable single-select list. */
export function SearchableList({
  options,
  value,
  onChange,
  placeholder,
  emptyText,
  footer,
}: {
  options: Option[];
  value: string | null;
  onChange: (v: string) => void;
  placeholder: string;
  emptyText: string;
  footer?: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? options.filter((o) => o.label.toLowerCase().includes(s) || o.value.toLowerCase().includes(s)) : options;
  }, [q, options]);
  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-background/30">
      <div className="relative border-b border-border/60">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          className="h-11 w-full bg-transparent px-10 text-sm outline-none placeholder:text-muted-foreground"
          dir="auto"
        />
      </div>
      <ul role="listbox" className="max-h-64 overflow-y-auto p-1.5">
        {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</li>}
        {list.map((o) => {
          const on = o.value === value;
          return (
            <li key={o.value}>
              <button
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => onChange(o.value)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm transition ${on ? "bg-primary/15 font-bold text-foreground" : "hover:bg-accent"}`}
              >
                {o.icon && <span className="text-lg leading-none">{o.icon}</span>}
                <span className="min-w-0 flex-1 truncate" dir="auto">{o.label}</span>
                {on && <Check className="h-4 w-4 shrink-0 text-primary" />}
              </button>
            </li>
          );
        })}
      </ul>
      {footer}
    </div>
  );
}
