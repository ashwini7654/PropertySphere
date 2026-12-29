import { Suspense } from 'react';
import { LoadingState } from '@/components/LoadingState';
import { PropertySearchContent } from '@/components/PropertySearchContent';

export default function PropertiesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10">
          <LoadingState />
        </div>
      }
    >
      <PropertySearchContent />
    </Suspense>
  );
}
