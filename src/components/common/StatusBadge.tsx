import React from 'react';
import {
  FirestoreEventStatus,
  PhotoProcessingStatus,
  PublicEventBucket,
} from '../../types';

interface EventStatusBadgeProps {
  status: FirestoreEventStatus | PublicEventBucket;
}

const EVENT_STATUS_STYLES: Record<
  FirestoreEventStatus | PublicEventBucket,
  { label: string; classes: string; dot: string }
> = {
  published: {
    label: 'Published',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  completed: {
    label: 'Completed',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-500',
  },
  draft: {
    label: 'Draft',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-500',
  },
  current: {
    label: 'Live / Current',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500 animate-pulse',
  },
  upcoming: {
    label: 'Upcoming',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
  },
  past: {
    label: 'Past Archive',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
  },
};

export const EventStatusBadge: React.FC<EventStatusBadgeProps> = ({ status }) => {
  const style = EVENT_STATUS_STYLES[status] || EVENT_STATUS_STYLES.draft;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.classes}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
};

const PROCESSING_STYLES: Record<
  PhotoProcessingStatus,
  { label: string; classes: string }
> = {
  completed: {
    label: 'Completed',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  processing: {
    label: 'Processing',
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  pending: {
    label: 'Pending',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  failed: {
    label: 'Failed',
    classes: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const ProcessingBadge: React.FC<{ status: PhotoProcessingStatus }> = ({
  status,
}) => {
  const style = PROCESSING_STYLES[status] || PROCESSING_STYLES.pending;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.classes}`}
    >
      {style.label}
    </span>
  );
};
