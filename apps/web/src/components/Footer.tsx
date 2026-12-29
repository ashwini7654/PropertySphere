import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-4 sm:px-6">
        <div className="sm:col-span-2">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="PropertySphere" className="h-7 w-7 rounded-md object-contain" />
            <h3 className="text-base font-bold tracking-tight">
              <span className="text-brand-600">property</span>
              <span className="text-rose-600">sphere</span>
            </h3>
          </div>
          <p className="mt-3 max-w-md text-xs leading-relaxed text-slate-600">
            Verified residential and commercial listings, transparent lease management, and
            end-to-end facility operations across major Indian cities.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Explore
          </h4>
          <ul className="mt-3 space-y-2 text-xs text-slate-600">
            <li>
              <Link href="/properties?intent=BUY" className="hover:text-brand-600">
                Properties for Sale
              </Link>
            </li>
            <li>
              <Link href="/properties?intent=RENT" className="hover:text-brand-600">
                Properties for Rent
              </Link>
            </li>
            <li>
              <Link href="/sell" className="hover:text-brand-600">
                List Your Property
              </Link>
            </li>
            <li>
              <Link href="/auth" className="hover:text-brand-600">
                Sign in / Create Account
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Portals
          </h4>
          <ul className="mt-3 space-y-2 text-xs text-slate-600">
            <li>
              <Link href="/owner" className="hover:text-brand-600">
                Owner Portal
              </Link>
            </li>
            <li>
              <Link href="/broker" className="hover:text-brand-600">
                Broker CRM
              </Link>
            </li>
            <li>
              <Link href="/tenant" className="hover:text-brand-600">
                Tenant Portal
              </Link>
            </li>
            <li>
              <Link href="/facility" className="hover:text-brand-600">
                Facility Operations
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-100 bg-slate-50 py-4 text-center text-xs text-slate-500">
        &copy; {new Date().getFullYear()} PropertySphere. All rights reserved.
      </div>
    </footer>
  );
}
