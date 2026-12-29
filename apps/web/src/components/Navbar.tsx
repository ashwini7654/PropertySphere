'use client';

import { LogOut, Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';

const NAV_LINKS = [
  { href: '/properties?intent=BUY', label: 'Buy' },
  { href: '/properties?intent=RENT', label: 'Rent' },
  { href: '/sell', label: 'Sell' },
  { href: '/properties?propertyType=COMMERCIAL', label: 'Commercial' },
  { href: '/#calculators', label: 'Calculators' },
  { href: '/#advice', label: 'Advice' },
];

export function Navbar() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 font-bold tracking-tight">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png"
            alt="PropertySphere logo"
            className="h-9 w-9 rounded-lg object-contain"
          />
          <span className="text-xl">
            <span className="text-brand-600">property</span>
            <span className="text-rose-600">sphere</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className="text-sm font-medium text-slate-700 transition-colors hover:text-brand-600"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            href="/sell"
            className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            List Privately
          </Link>

          {user ? (
            <>
              <div className="pl-1 text-right">
                <p className="text-xs font-semibold text-slate-900">{user.fullName}</p>
                <p className="text-[11px] text-slate-500">{user.role}</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/auth"
              className="rounded-md border border-rose-500 px-4 py-1.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-50"
            >
              Sign in / Create Account
            </Link>
          )}
        </div>

        <button
          type="button"
          aria-label="Toggle navigation"
          onClick={() => setOpen((prev) => !prev)}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open ? (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-3">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                onClick={() => setOpen(false)}
                className="text-sm font-medium text-slate-700 hover:text-brand-600"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/sell"
              onClick={() => setOpen(false)}
              className="text-sm font-medium text-brand-600"
            >
              List Privately
            </Link>
            <div className="mt-2 flex items-center gap-2.5 border-t border-slate-100 pt-3">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                    setOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout ({user.fullName})
                </button>
              ) : (
                <Link
                  href="/auth"
                  onClick={() => setOpen(false)}
                  className="rounded-md border border-rose-500 px-3.5 py-1.5 text-sm font-medium text-rose-600"
                >
                  Sign in / Create Account
                </Link>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
