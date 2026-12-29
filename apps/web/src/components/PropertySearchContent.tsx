'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ListingVisual } from '@/components/ListingVisual';
import { LoadingState } from '@/components/LoadingState';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';

interface ListingItem {
  id: string;
  title: string;
  monthly_rent: string;
  deposit_amount: string;
  status: string;
  unit_number: string;
  bedrooms: number;
  bathrooms: string;
  area_sqft: number;
  property_name: string;
  city: string;
  state: string;
}

export function PropertySearchContent() {
  const searchParams = useSearchParams();
  const [city, setCity] = useState(searchParams.get('city') ?? '');
  const [minRent, setMinRent] = useState(searchParams.get('minRent') ?? '');
  const [maxRent, setMaxRent] = useState(searchParams.get('maxRent') ?? '');
  const [bedrooms, setBedrooms] = useState(searchParams.get('bedrooms') ?? '');
  const [status, setStatus] = useState(searchParams.get('status') ?? 'ACTIVE');
  const [page, setPage] = useState(1);

  const queryString = (() => {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '9');
    params.set('status', status);
    if (city.trim()) params.set('city', city.trim());
    if (minRent.trim()) params.set('minRent', minRent.trim());
    if (maxRent.trim()) params.set('maxRent', maxRent.trim());
    if (bedrooms.trim()) params.set('bedrooms', bedrooms.trim());
    return params.toString();
  })();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['listings-search', queryString],
    queryFn: () => apiFetch<PaginatedResponse<ListingItem>>(`/listings?${queryString}`),
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Search Properties</h1>
        <p className="mt-1 text-sm text-slate-600">
          Filter available units by city, monthly rent, bedrooms, and listing status.
        </p>
      </div>

      <div className="mb-8 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-5">
        <input
          type="text"
          value={city}
          onChange={(e) => {
            setCity(e.target.value);
            setPage(1);
          }}
          placeholder="City"
          aria-label="Filter by city"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
        <input
          type="number"
          min="0"
          value={minRent}
          onChange={(e) => {
            setMinRent(e.target.value);
            setPage(1);
          }}
          placeholder="Min Rent"
          aria-label="Minimum rent"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
        <input
          type="number"
          min="0"
          value={maxRent}
          onChange={(e) => {
            setMaxRent(e.target.value);
            setPage(1);
          }}
          placeholder="Max Rent"
          aria-label="Maximum rent"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
        <select
          value={bedrooms}
          onChange={(e) => {
            setBedrooms(e.target.value);
            setPage(1);
          }}
          aria-label="Bedrooms"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
        >
          <option value="">Any Bedrooms</option>
          <option value="1">1 BHK</option>
          <option value="2">2 BHK</option>
          <option value="3">3 BHK</option>
        </select>
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          aria-label="Listing status"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
        >
          <option value="ACTIVE">Active</option>
          <option value="PAUSED">Paused</option>
          <option value="DRAFT">Draft</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingState label="Searching properties..." />
      ) : isError ? (
        <ErrorBanner message={error instanceof Error ? error.message : 'Failed to load listings'} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState
          title="No matching listings found"
          description="Try broadening your city, rent range, or bedroom filters."
          action={
            <button
              type="button"
              onClick={() => {
                setCity('');
                setMinRent('');
                setMaxRent('');
                setBedrooms('');
                setStatus('ACTIVE');
                setPage(1);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white"
            >
              <Search className="h-4 w-4" />
              Reset Filters
            </button>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.data.map((listing) => (
              <Link
                key={listing.id}
                href={`/properties/${listing.id}`}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
              >
                <ListingVisual city={`${listing.city}, ${listing.state}`} />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-slate-900 group-hover:text-brand-600">
                      {listing.title}
                    </h2>
                    <StatusBadge status={listing.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {listing.property_name} &middot; Unit {listing.unit_number}
                  </p>
                  <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                    <span className="text-lg font-bold text-slate-900">
                      INR {Number(listing.monthly_rent).toLocaleString()}
                      <span className="text-xs font-normal text-slate-500">/mo</span>
                    </span>
                    <span className="text-xs text-slate-600">
                      {listing.bedrooms} BHK &middot; {listing.area_sqft} sqft
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-slate-200 pt-4 text-sm text-slate-600">
            <span>
              Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total}{' '}
              results)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
