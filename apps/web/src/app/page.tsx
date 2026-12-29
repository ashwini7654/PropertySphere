'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building, CheckCircle2, Search, ShieldCheck, Wrench } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ListingVisual } from '@/components/ListingVisual';
import { LoadingState } from '@/components/LoadingState';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';

interface PublicListing {
  id: string;
  unit_id: string;
  title: string;
  monthly_rent: string;
  deposit_amount: string;
  status: string;
  bedrooms: number;
  bathrooms: string;
  area_sqft: number;
  property_name: string;
  city: string;
  state: string;
}

export default function HomePage() {
  const router = useRouter();
  const [city, setCity] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [maxRent, setMaxRent] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['featured-listings'],
    queryFn: () => apiFetch<PaginatedResponse<PublicListing>>('/listings?limit=3&status=ACTIVE'),
  });

  function handleHeroSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (city.trim()) params.set('city', city.trim());
    if (propertyType) params.set('propertyType', propertyType);
    if (maxRent.trim()) params.set('maxRent', maxRent.trim());
    router.push(`/properties?${params.toString()}`);
  }

  return (
    <div>
      <section className="border-b border-slate-200 bg-gradient-to-br from-slate-900 via-brand-900 to-slate-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-brand-100">
              <ShieldCheck className="h-3.5 w-3.5" />
              Verified Listings &amp; End-to-End Rental Lifecycle
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">
              Find your next home. Manage every lease and maintenance request in one place.
            </h1>
            <p className="mt-4 text-base text-slate-300 sm:text-lg">
              PropertySphere connects prospective tenants, property owners, brokers, and facility
              teams with transparent pricing, structured applications, and auditable lease workflows.
            </p>
          </div>

          <form
            onSubmit={handleHeroSearch}
            className="mt-8 grid gap-3 rounded-2xl bg-white p-3 text-slate-900 shadow-xl sm:grid-cols-4"
          >
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City (e.g. Bengaluru, Mumbai)"
              aria-label="City"
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
            />
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
              aria-label="Property type"
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
            >
              <option value="">All Property Types</option>
              <option value="APARTMENT">Apartment</option>
              <option value="CONDOMINIUM">Condominium</option>
              <option value="TOWNHOUSE">Townhouse</option>
            </select>
            <input
              type="number"
              min="0"
              value={maxRent}
              onChange={(e) => setMaxRent(e.target.value)}
              placeholder="Max Monthly Rent (INR)"
              aria-label="Max Monthly Rent"
              className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            >
              <Search className="h-4 w-4" />
              Search Listings
            </button>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Featured Active Listings</h2>
            <p className="mt-1 text-sm text-slate-600">
              Browse available residential units ready for site visits and applications.
            </p>
          </div>
          <Link
            href="/properties"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
          >
            View all
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6">
          {isLoading ? (
            <LoadingState label="Loading featured listings..." />
          ) : !data || data.data.length === 0 ? (
            <EmptyState
              title="No active listings available right now"
              description="Check back soon or sign in as an Owner or Broker to publish a new listing."
              action={
                <Link
                  href="/properties"
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white"
                >
                  Open Property Search
                </Link>
              }
            />
          ) : (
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
                      <h3 className="font-semibold text-slate-900 group-hover:text-brand-600">
                        {listing.title}
                      </h3>
                      <StatusBadge status={listing.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{listing.property_name}</p>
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
          )}
        </div>
      </section>

      <section className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-slate-900">How PropertySphere Works</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-6">
              <Building className="h-7 w-7 text-brand-600" />
              <h3 className="mt-3 font-semibold text-slate-900">1. Discover &amp; Tour</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Filter verified units by city, rent, and bedrooms, then submit inquiries or schedule
                site visits online.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-6">
              <CheckCircle2 className="h-7 w-7 text-brand-600" />
              <h3 className="mt-3 font-semibold text-slate-900">2. Apply &amp; Activate Lease</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Owners review applications and activate non-overlapping leases backed by PostgreSQL
                exclusion constraints.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-6">
              <Wrench className="h-7 w-7 text-brand-600" />
              <h3 className="mt-3 font-semibold text-slate-900">3. Pay Rent &amp; Maintain</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Track rent schedules, security deposits, and maintenance tickets with role-scoped
                portals.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
