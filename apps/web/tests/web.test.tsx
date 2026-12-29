import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '../src/app/login/page';
import { PropertySearchContent } from '../src/components/PropertySearchContent';
import SignupPage from '../src/app/signup/page';
import { RoleGuard } from '../src/components/RoleGuard';
import { StatusBadge } from '../src/components/StatusBadge';
import { useAuth } from '../src/lib/auth';

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('../src/lib/auth', () => ({
  useAuth: vi.fn(),
}));

function renderWithQuery(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('PropertySphere Web Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates login form with Zod and shows invalid-credential errors', async () => {
    const loginMock = vi.fn().mockRejectedValue(new Error('Invalid email or password'));
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      loading: false,
      refreshUser: vi.fn(),
      login: loginMock,
      signup: vi.fn(),
      logout: vi.fn(),
      hasRole: () => false,
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invalid-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please enter a valid email address',
    );
    expect(loginMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'owner1@propertysphere.example' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('supports role selection and validation on signup form', async () => {
    const signupMock = vi.fn().mockResolvedValue({
      id: '1',
      email: 'broker@propertysphere.example',
      fullName: 'Rohan Kapoor',
      role: 'BROKER',
    });
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      loading: false,
      refreshUser: vi.fn(),
      login: vi.fn(),
      signup: signupMock,
      logout: vi.fn(),
      hasRole: () => false,
    });

    render(<SignupPage />);

    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Full name must be at least 2 characters',
    );

    fireEvent.change(screen.getByLabelText('Full Name'), { target: { value: 'Rohan Kapoor' } });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'broker@propertysphere.example' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123!' } });
    fireEvent.change(screen.getByLabelText('Account Purpose'), { target: { value: 'BROKER' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

    await waitFor(() => {
      expect(signupMock).toHaveBeenCalledWith({
        fullName: 'Rohan Kapoor',
        email: 'broker@propertysphere.example',
        password: 'Password123!',
        role: 'BROKER',
      });
    });
  });

  it('renders property search filters and empty/error states', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      loading: false,
      refreshUser: vi.fn(),
      login: vi.fn(),
      signup: vi.fn(),
      logout: vi.fn(),
      hasRole: () => false,
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [],
          pagination: { page: 1, limit: 9, total: 0, totalPages: 1 },
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ error: { code: 'INTERNAL_ERROR', message: 'Backend unavailable' } }),
      });

    vi.stubGlobal('fetch', fetchMock);

    renderWithQuery(<PropertySearchContent />);
    expect(screen.getByLabelText('Filter by city')).toBeInTheDocument();
    expect(await screen.findByText('No matching listings found')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by city'), { target: { value: 'Mumbai' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Backend unavailable');

    vi.unstubAllGlobals();
  });

  it('renders StatusBadge and RoleGuard 403 Access Denied for unauthorized role', () => {
    vi.mocked(useAuth).mockReturnValue({
      user: {
        id: '100',
        email: 'tenant@propertysphere.example',
        fullName: 'Siddharth Nair',
        role: 'ACTIVE_TENANT',
      },
      loading: false,
      refreshUser: vi.fn(),
      login: vi.fn(),
      signup: vi.fn(),
      logout: vi.fn(),
      hasRole: () => false,
    });

    render(
      <div>
        <StatusBadge status="ACTIVE" />
        <RoleGuard allowedRoles={['OWNER']}>
          <div>Protected Owner Content</div>
        </RoleGuard>
      </div>,
    );

    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('403 Access Denied')).toBeInTheDocument();
    expect(screen.queryByText('Protected Owner Content')).not.toBeInTheDocument();
  });
});
