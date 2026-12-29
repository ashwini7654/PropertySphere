'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calculator, Lightbulb, Map as MapIcon, PlusCircle, Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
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

const HERO_TABS = [
  { id: 'BUY', label: 'Buy' },
  { id: 'RENT', label: 'Rent' },
  { id: 'SELL', label: 'Sell' },
  { id: 'DEVELOPMENTS', label: 'Developments' },
  { id: 'AGENTS', label: 'Agents' },
] as const;

export default function HomePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<(typeof HERO_TABS)[number]['id']>('BUY');
  const [city, setCity] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [minRent, setMinRent] = useState('');
  const [maxRent, setMaxRent] = useState('');
  const [bedrooms, setBedrooms] = useState('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['featured-listings'],
    queryFn: () => apiFetch<PaginatedResponse<PublicListing>>('/listings?limit=8&status=ACTIVE'),
  });

  const intelQuery = useQuery({
    queryKey: ['portfolio-intel-summary'],
    queryFn: async () => {
      const res = await fetch('/intel/api/v1/analytics/portfolio');
      if (!res.ok) throw new Error('Market analytics unavailable');
      return (await res.json()) as {
        occupancy_rate_pct: string;
        gross_rental_yield_pct: string;
        net_rental_yield_pct: string;
        valuation: { estimated_value: string };
      };
    },
    retry: false,
  });

  function handleHeroSearch(e: React.FormEvent) {
    e.preventDefault();
    if (activeTab === 'SELL') {
      router.push('/sell');
      return;
    }
    const params = new URLSearchParams();
    if (activeTab === 'BUY' || activeTab === 'RENT') params.set('intent', activeTab);
    if (city.trim()) params.set('city', city.trim());
    if (propertyType) params.set('propertyType', propertyType);
    if (minRent.trim()) params.set('minRent', minRent.trim());
    if (maxRent.trim()) params.set('maxRent', maxRent.trim());
    if (bedrooms.trim()) params.set('bedrooms', bedrooms.trim());
    router.push(`/properties?${params.toString()}`);
  }

  const listings = data?.data ?? [];

  return (
    <div>
      <section className="relative overflow-hidden bg-slate-900 text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80')",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-4 pb-8 pt-14 text-center sm:px-6 lg:pt-20">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
            {activeTab === 'RENT'
              ? 'Find Property to Rent'
              : activeTab === 'SELL'
                ? 'List & Sell Your Property'
                : 'Find Property for Sale'}
          </h1>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-6 text-sm font-semibold">
            {HERO_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'SELL') {
                      router.push('/sell');
                      return;
                    }
                    setActiveTab(tab.id);
                  }}
                  className={`border-b-2 pb-1.5 transition-colors ${
                    selected
                      ? 'border-rose-500 text-white'
                      : 'border-transparent text-slate-200 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative bg-brand-700/95 pb-8 pt-4">
          <form onSubmit={handleHeroSearch} className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="flex flex-col gap-2 rounded-xl bg-white p-2 text-slate-900 shadow-lg sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center gap-2 px-3">
                <Search className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Search for a City, Suburb or Property Name"
                  aria-label="City or location"
                  className="w-full py-2 text-sm outline-none"
                />
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/properties"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Map</span>
                  <MapIcon className="h-3.5 w-3.5 text-brand-600" />
                </Link>
                <button
                  type="submit"
                  className="rounded-lg bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
                >
                  Search
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <select
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                aria-label="Property Type"
                className="rounded-lg border border-white/30 bg-brand-600/80 px-3 py-2 text-xs font-medium text-white outline-none"
              >
                <option value="">Property Type</option>
                <option value="APARTMENT">Apartment</option>
                <option value="CONDOMINIUM">Condominium</option>
                <option value="TOWNHOUSE">Townhouse</option>
                <option value="COMMERCIAL">Commercial</option>
              </select>
              <input
                type="number"
                min="0"
                value={minRent}
                onChange={(e) => setMinRent(e.target.value)}
                placeholder="Min Price"
                aria-label="Min Price"
                className="rounded-lg border border-white/30 bg-brand-600/80 px-3 py-2 text-xs font-medium text-white placeholder:text-white/80 outline-none"
              />
              <input
                type="number"
                min="0"
                value={maxRent}
                onChange={(e) => setMaxRent(e.target.value)}
                placeholder="Max Price"
                aria-label="Max Price"
                className="rounded-lg border border-white/30 bg-brand-600/80 px-3 py-2 text-xs font-medium text-white placeholder:text-white/80 outline-none"
              />
              <select
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                aria-label="Min Bedrooms"
                className="rounded-lg border border-white/30 bg-brand-600/80 px-3 py-2 text-xs font-medium text-white outline-none"
              >
                <option value="">Min Bedrooms</option>
                <option value="1">1+ BHK</option>
                <option value="2">2+ BHK</option>
                <option value="3">3+ BHK</option>
              </select>
            </div>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Featured Properties</h2>
            <p className="mt-1 text-sm text-slate-600">
              Verified residences and commercial spaces available for tour, lease, or purchase.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/sell"
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-600 px-3.5 py-2 text-sm font-semibold text-brand-600 hover:bg-brand-50"
            >
              <PlusCircle className="h-4 w-4" />
              List a Property
            </Link>
            <Link
              href="/properties"
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <div className="mt-6">
          {isLoading ? (
            <LoadingState label="Loading featured properties..." />
          ) : isError ? (
            <ErrorBanner
              message={error instanceof Error ? error.message : 'Unable to load properties'}
            />
          ) : listings.length === 0 ? (
            <EmptyState
              title="No active listings available right now"
              description="List a property or check back shortly for new verified units."
              action={
                <Link
                  href="/sell"
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white"
                >
                  List Your Property
                </Link>
              }
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {listings.map((listing) => (
                <Link
                  key={listing.id}
                  href={`/properties/${listing.id}`}
                  className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md"
                >
                  <ListingVisual city={`${listing.city}, ${listing.state}`} title={listing.title} />
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-1 font-semibold text-slate-900 group-hover:text-brand-600">
                        {listing.title}
                      </h3>
                      <StatusBadge status={listing.status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{listing.property_name}</p>
                    <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                      <span className="text-base font-bold text-slate-900">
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

      <section id="calculators" className="border-t border-slate-200 bg-white py-14">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:grid-cols-2 sm:px-6">
          <div className="rounded-xl border border-slate-200 p-6">
            <Calculator className="h-7 w-7 text-brand-600" />
            <h2 className="mt-3 text-lg font-bold text-slate-900">Market Yield &amp; Valuation</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Live occupancy, gross rental yield, and income-capitalization valuation across
              active portfolio properties.
            </p>
            {intelQuery.data ? (
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
                <div>
                  <p className="text-slate-500">Occupancy</p>
                  <p className="font-bold text-slate-900">{intelQuery.data.occupancy_rate_pct}%</p>
                </div>
                <div>
                  <p className="text-slate-500">Gross Yield</p>
                  <p className="font-bold text-slate-900">
                    {intelQuery.data.gross_rental_yield_pct}%
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Est. Value</p>
                  <p className="font-bold text-slate-900">
                    INR {Number(intelQuery.data.valuation.estimated_value).toLocaleString()}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
          <div id="advice" className="rounded-xl border border-slate-200 p-6">
            <Lightbulb className="h-7 w-7 text-rose-600" />
            <h2 className="mt-3 text-lg font-bold text-slate-900">Buying, Renting &amp; Selling Guides</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Create an account tailored to your goal—Buy, Rent, or Sell—and manage site visits,
              applications, leases, and maintenance requests in one place.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
