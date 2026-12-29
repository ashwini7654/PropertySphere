'use client';

import { CheckCircle2, ImagePlus, Lock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ListingVisual } from '@/components/ListingVisual';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function SellPropertyPage() {
  const { user, loading } = useAuth();
  const [title, setTitle] = useState('');
  const [propertyName, setPropertyName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [state, setState] = useState('KA');
  const [postalCode, setPostalCode] = useState('560001');
  const [propertyType, setPropertyType] = useState('APARTMENT');
  const [intent, setIntent] = useState<'BUY' | 'RENT'>('RENT');
  const [price, setPrice] = useState('42000');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('2.0');
  const [areaSqft, setAreaSqft] = useState('1250');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdListingId, setCreatedListingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canPublish = Boolean(user && (user.role === 'OWNER' || user.role === 'ADMIN'));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedListingId(null);

    if (!canPublish) {
      setError('Please sign in with an Owner account to publish a property.');
      return;
    }

    setSubmitting(true);
    try {
      const propRes = await apiFetch<{ data: { id: string } }>('/properties', {
        method: 'POST',
        body: JSON.stringify({
          name: propertyName.trim(),
          addressLine1: addressLine1.trim() || `${propertyName.trim()}, ${city.trim()}`,
          city: city.trim(),
          state: state.trim() || 'KA',
          postalCode: postalCode.trim() || '560001',
          propertyType,
          totalUnits: 1,
          description: description.trim() || undefined,
        }),
      });

      const unitRes = await apiFetch<{ data: { id: string } }>('/units', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: propRes.data.id,
          unitNumber: '101',
          floor: 1,
          bedrooms: Number(bedrooms) || 1,
          bathrooms: Number(bathrooms) || 1,
          areaSqft: Number(areaSqft) || 1000,
          baseRent: Number(price) || 25000,
          securityDeposit: (Number(price) || 25000) * 3,
          status: 'AVAILABLE',
        }),
      });

      const listingRes = await apiFetch<{ data: { id: string } }>('/listings', {
        method: 'POST',
        body: JSON.stringify({
          unitId: unitRes.data.id,
          title: title.trim(),
          description: description.trim() || undefined,
          monthlyRent: Number(price) || 25000,
          depositAmount: (Number(price) || 25000) * 3,
          availableFrom: new Date().toISOString().slice(0, 10),
          status: 'ACTIVE',
        }),
      });

      setCreatedListingId(listingRes.data.id);
      setTitle('');
      setPropertyName('');
      setAddressLine1('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish property');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">List &amp; Sell Your Property</h1>
        <p className="mt-1 text-sm text-slate-600">
          Publish your property, unit details, and photo directly to PropertySphere.
        </p>
      </div>

      {!loading && !canPublish ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Sign in or create an account as <strong>Sell / List Property</strong> to publish
              verified listings.
            </span>
          </div>
          <Link
            href="/auth"
            className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            Sign in / Create Account
          </Link>
        </div>
      ) : null}

      {createdListingId ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Your property listing is now live!</span>
          </div>
          <Link href={`/properties/${createdListingId}`} className="font-semibold underline">
            View Published Listing &rarr;
          </Link>
        </div>
      ) : null}

      {error ? (
        <div className="mb-6">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="title" className="block text-xs font-medium text-slate-700">
                Listing Title
              </label>
              <input
                id="title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sunlit 3BHK Garden Residence"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="propertyName" className="block text-xs font-medium text-slate-700">
                Building / Society Name
              </label>
              <input
                id="propertyName"
                required
                value={propertyName}
                onChange={(e) => setPropertyName(e.target.value)}
                placeholder="e.g. Emerald Heights"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="addressLine1" className="block text-xs font-medium text-slate-700">
                Street Address
              </label>
              <input
                id="addressLine1"
                required
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                placeholder="14 Residency Road"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="city" className="block text-xs font-medium text-slate-700">
                City
              </label>
              <input
                id="city"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="state" className="block text-xs font-medium text-slate-700">
                State &amp; PIN
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  id="state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-16 rounded-lg border border-slate-300 px-2 py-2 text-sm outline-none focus:border-brand-500"
                />
                <input
                  aria-label="Postal Code"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm outline-none focus:border-brand-500"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-5">
            <div>
              <label htmlFor="intent" className="block text-xs font-medium text-slate-700">
                Listing For
              </label>
              <select
                id="intent"
                value={intent}
                onChange={(e) => setIntent(e.target.value as 'BUY' | 'RENT')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              >
                <option value="RENT">For Rent</option>
                <option value="BUY">For Sale</option>
              </select>
            </div>
            <div>
              <label htmlFor="propertyType" className="block text-xs font-medium text-slate-700">
                Property Type
              </label>
              <select
                id="propertyType"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              >
                <option value="APARTMENT">Apartment</option>
                <option value="CONDOMINIUM">Condominium</option>
                <option value="TOWNHOUSE">Townhouse</option>
                <option value="COMMERCIAL">Commercial</option>
              </select>
            </div>
            <div>
              <label htmlFor="price" className="block text-xs font-medium text-slate-700">
                {intent === 'BUY' ? 'Price (INR)' : 'Monthly Rent'}
              </label>
              <input
                id="price"
                type="number"
                min="1"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="bedrooms" className="block text-xs font-medium text-slate-700">
                Bedrooms
              </label>
              <input
                id="bedrooms"
                type="number"
                min="0"
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="areaSqft" className="block text-xs font-medium text-slate-700">
                Area (sqft)
              </label>
              <input
                id="areaSqft"
                type="number"
                min="100"
                value={areaSqft}
                onChange={(e) => setAreaSqft(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="imageUrl" className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <ImagePlus className="h-3.5 w-3.5 text-brand-600" />
              Property Image URL (optional)
            </label>
            <input
              id="imageUrl"
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
            />
          </div>

          <div>
            <label htmlFor="description" className="block text-xs font-medium text-slate-700">
              Property Description
            </label>
            <textarea
              id="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Highlight amenities, nearby transit, parking, or renovation details..."
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-brand-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !canPublish}
            className="w-full rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
          >
            {submitting ? 'Publishing...' : 'Publish Listing'}
          </button>
        </form>

        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Listing Preview
          </h2>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <ListingVisual
              city={`${city || 'City'}, ${state || 'IN'}`}
              imageUrl={imageUrl || undefined}
              title={title || 'Property Preview'}
              intent={intent}
            />
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-slate-900">
                  {title || 'Sunlit 3BHK Garden Residence'}
                </h3>
                <StatusBadge status="ACTIVE" />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {propertyName || 'Emerald Heights'} &middot; {propertyType}
              </p>
              <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                <span className="text-base font-bold text-slate-900">
                  INR {Number(price || 0).toLocaleString()}
                  {intent === 'RENT' ? (
                    <span className="text-xs font-normal text-slate-500">/mo</span>
                  ) : null}
                </span>
                <span className="text-xs text-slate-600">
                  {bedrooms} BHK &middot; {areaSqft} sqft
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
