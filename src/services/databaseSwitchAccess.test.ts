import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveCloudPublicKey } from '../../config/cloudPublicKey';

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { getUser: mocks.getUser }, rpc: mocks.rpc } }));
import { canSwitchDatabase } from './databaseSwitchAccess';

describe('admin-only database switching', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'account' } }, error: null });
    mocks.rpc.mockResolvedValue({ data: false, error: null });
  });
  it.each(['admin', 'super_admin'])('allows a server-verified %s', async role => {
    mocks.rpc.mockImplementation((_name, args) => Promise.resolve({ data: args._role === role, error: null }));
    expect(await canSwitchDatabase('account')).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith('has_role', { _user_id: 'account', _role: role });
  });
  it('denies students and non-admin editors', async () => {
    expect(await canSwitchDatabase('account')).toBe(false);
  });
  it('denies signed-out accounts', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect(await canSwitchDatabase('account')).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('denies a stale account after account switching', async () => {
    expect(await canSwitchDatabase('previous-account')).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('fails closed when role verification fails', async () => {
    mocks.rpc.mockResolvedValue({ data: true, error: { message: 'Unavailable' } });
    expect(await canSwitchDatabase('account')).toBe(false);
  });
});

describe('Cloud public-key configuration', () => {
  it('provides a nonempty public key when Cloud environment keys are missing', () => {
    expect(resolveCloudPublicKey({})).toMatch(/^eyJ/);
    expect(resolveCloudPublicKey({ VITE_SUPABASE_PUBLISHABLE_KEY: ' ', VITE_SUPABASE_ANON_KEY: '' })).toBe(resolveCloudPublicKey({}));
  });
  it('prefers configured keys over the public fallback', () => {
    expect(resolveCloudPublicKey({ VITE_SUPABASE_PUBLISHABLE_KEY: ' configured ' })).toBe('configured');
    expect(resolveCloudPublicKey({ VITE_SUPABASE_ANON_KEY: 'legacy' })).toBe('legacy');
  });
});