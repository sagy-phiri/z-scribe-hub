import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: { user: { id: 'admin-account' } as { id: string } | null, loading: false },
  allowed: vi.fn(), switch: vi.fn(), error: vi.fn(),
  activeTarget: 'external' as 'external' | 'lovable',
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/services/databaseSwitchAccess', () => ({ canSwitchDatabase: mocks.allowed }));
vi.mock('sonner', () => ({ toast: { error: mocks.error } }));
vi.mock('@/integrations/supabase/client', () => ({
  getActiveDatabase: () => mocks.activeTarget, setActiveDatabase: mocks.switch,
  DATABASE_CONFIGS: { lovable: { name: 'Lovable Cloud', anonKey: 'cloud-key' }, external: { name: 'Personal database', anonKey: 'external-key' } },
}));
import DatabaseSwitcher from './DatabaseSwitcher';

describe('switch control authorization', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.auth = { user: { id: 'admin-account' }, loading: false };
    mocks.activeTarget = 'external';
    mocks.allowed.mockResolvedValue(true);
  });
  afterEach(cleanup);
  it('does not expose switching to a non-admin account', async () => {
    mocks.allowed.mockResolvedValue(false);
    render(<DatabaseSwitcher />);
    await waitFor(() => expect(mocks.allowed).toHaveBeenCalled());
    expect(screen.queryByRole('button')).toBeNull();
    expect(mocks.switch).not.toHaveBeenCalled();
  });
  it.each([['external', 'lovable'], ['lovable', 'external']] as const)('switches an authorized admin from %s to %s after fresh verification', async (from, to) => {
    mocks.activeTarget = from;
    render(<DatabaseSwitcher />);
    fireEvent.click(await screen.findByRole('button'));
    await waitFor(() => expect(mocks.switch).toHaveBeenCalledWith(to));
    expect(mocks.allowed).toHaveBeenCalledTimes(2);
  });
  it('blocks a click when the admin role was revoked', async () => {
    mocks.allowed.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    render(<DatabaseSwitcher />);
    fireEvent.click(await screen.findByRole('button'));
    await waitFor(() => expect(mocks.error).toHaveBeenCalled());
    expect(mocks.switch).not.toHaveBeenCalled();
  });
  it('does not expose switching while authentication is loading', () => {
    mocks.auth.loading = true;
    render(<DatabaseSwitcher />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(mocks.allowed).not.toHaveBeenCalled();
  });
});