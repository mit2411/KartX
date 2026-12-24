import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  path?: string;
}

export function Breadcrumbs({
  items,
  onNavigate,
}: {
  items: BreadcrumbItem[];
  onNavigate: (path: string) => void;
}) {
  return (
    <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-xs text-gray-500 dark:text-slate-400">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="hover:text-[#1E3A8A] dark:hover:text-blue-400 transition-colors cursor-pointer"
      >
        Home
      </button>
      {items.map((item, idx) => (
        <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
          <ChevronRight className="w-3.5 h-3.5 shrink-0 text-gray-400" />
          {item.path && idx < items.length - 1 ? (
            <button
              type="button"
              onClick={() => onNavigate(item.path!)}
              className="hover:text-[#1E3A8A] dark:hover:text-blue-400 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ) : (
            <span className="text-[#1F2937] dark:text-slate-200 font-medium">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
