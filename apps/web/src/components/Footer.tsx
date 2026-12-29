import Link from 'next/link';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
        <div>
          <h3 className="text-sm font-bold text-slate-900">PropertySphere</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            Unified Property Listings, Rental Lifecycle &amp; Facility Management Platform.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Platform
          </h4>
          <ul className="mt-3 space-y-2 text-xs text-slate-600">
            <li>
              <Link href="/properties" className="hover:text-brand-600">
                Browse Listings
              </Link>
            </li>
            <li>
              <Link href="/owner" className="hover:text-brand-600">
                Owner Portal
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

        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Environment Notice
          </h4>
          <p className="mt-3 text-xs leading-relaxed text-slate-500">
            Sandbox adapters are active for payments, e-signatures, maps, and notifications. All
            seed listings and accounts are synthetic.
          </p>
        </div>
      </div>
    </footer>
  );
}
