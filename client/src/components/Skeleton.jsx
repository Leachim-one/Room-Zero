import React from 'react';

/**
 * Accessible skeleton loader component with shimmer animation.
 */
export const Skeleton = ({ className = '' }) => {
  return (
    <div
      className={`skeleton-shimmer rounded-xl ${className}`}
      aria-hidden="true"
    />
  );
};

export const DashboardSkeleton = () => {
  return (
    <div className="space-y-8 animate-fade-in font-sans min-w-0 max-w-full overflow-x-hidden">
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
        <div className="space-y-2 max-w-full">
          <Skeleton className="h-4 w-32 max-w-full" />
          <Skeleton className="h-8 w-48 sm:w-64 max-w-full" />
          <Skeleton className="h-4 w-40 sm:w-48 max-w-full" />
        </div>
        <Skeleton className="h-11 w-36 rounded-[10px]" />
      </div>

      {/* Main Grid Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Skeleton className="h-44 w-full rounded-[14px]" />
          <Skeleton className="h-48 w-full rounded-[14px]" />
        </div>
        <div className="space-y-6">
          <Skeleton className="h-64 w-full rounded-[14px]" />
          <Skeleton className="h-36 w-full rounded-[14px]" />
        </div>
      </div>
    </div>
  );
};

export const CSSkeleton = () => {
  return (
    <div className="space-y-8 animate-fade-in font-sans min-w-0 max-w-full overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
        <div className="space-y-2 max-w-full">
          <Skeleton className="h-4 w-44 max-w-full" />
          <Skeleton className="h-8 w-56 sm:w-72 max-w-full" />
          <Skeleton className="h-4 w-48 sm:w-56 max-w-full" />
        </div>
        <Skeleton className="h-14 w-44 sm:w-52 max-w-full rounded-[14px]" />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-11 w-28 rounded-[10px]" />
        ))}
      </div>

      {/* Level Card */}
      <div className="p-6 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-4 w-2/3" />
        <div className="space-y-2 pt-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-[10px]" />
          ))}
        </div>
      </div>
    </div>
  );
};

export const DrillSkeleton = () => {
  return (
    <div className="space-y-8 animate-fade-in font-sans max-w-4xl w-full min-w-0 mx-auto overflow-x-hidden">
      <div className="flex flex-wrap justify-between items-center gap-3 pb-6 border-b border-[var(--border-subtle)]">
        <div className="space-y-2 max-w-full">
          <Skeleton className="h-4 w-36 max-w-full" />
          <Skeleton className="h-8 w-44 sm:w-56 max-w-full" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-11 w-24 rounded-[10px]" />
          <Skeleton className="h-11 w-24 rounded-[10px]" />
        </div>
      </div>
      <Skeleton className="h-72 w-full rounded-[14px]" />
    </div>
  );
};

export const StatsSkeleton = () => {
  return (
    <div className="space-y-8 animate-fade-in font-sans min-w-0 max-w-full overflow-x-hidden">
      <div className="flex flex-wrap justify-between items-center gap-3 pb-6 border-b border-[var(--border-subtle)]">
        <div className="space-y-2 max-w-full">
          <Skeleton className="h-4 w-40 max-w-full" />
          <Skeleton className="h-8 w-52 sm:w-80 max-w-full" />
        </div>
        <Skeleton className="h-11 w-28 rounded-[10px]" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-28 rounded-[14px]" />
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Skeleton className="h-64 rounded-[14px]" />
        <Skeleton className="h-64 rounded-[14px]" />
      </div>
    </div>
  );
};

export default Skeleton;
