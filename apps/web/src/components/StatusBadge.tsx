const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  AVAILABLE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  PAID: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  SUCCEEDED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  RESOLVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  RENEWED: 'bg-blue-100 text-blue-800 border-blue-200',
  OCCUPIED: 'bg-blue-100 text-blue-800 border-blue-200',
  IN_PROGRESS: 'bg-blue-100 text-blue-800 border-blue-200',
  SCHEDULED: 'bg-blue-100 text-blue-800 border-blue-200',
  HELD: 'bg-blue-100 text-blue-800 border-blue-200',
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  PAUSED: 'bg-amber-100 text-amber-800 border-amber-200',
  RESERVED: 'bg-amber-100 text-amber-800 border-amber-200',
  SUBMITTED: 'bg-amber-100 text-amber-800 border-amber-200',
  UNDER_REVIEW: 'bg-amber-100 text-amber-800 border-amber-200',
  DUE: 'bg-amber-100 text-amber-800 border-amber-200',
  OPEN: 'bg-amber-100 text-amber-800 border-amber-200',
  ASSIGNED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  OVERDUE: 'bg-rose-100 text-rose-800 border-rose-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
  FAILED: 'bg-rose-100 text-rose-800 border-rose-200',
  EMERGENCY: 'bg-rose-100 text-rose-800 border-rose-200',
  HIGH: 'bg-orange-100 text-orange-800 border-orange-200',
  MEDIUM: 'bg-amber-100 text-amber-800 border-amber-200',
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
  EXPIRED: 'bg-slate-100 text-slate-600 border-slate-200',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${style}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
