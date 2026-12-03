import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({})),
}));

import { createClient } from '@supabase/supabase-js';
import { DATABASE_CONFIGS, getActiveDatabase } from './client';

const STORAGE_KEY = 'zscribe_active_database';
const originalCloudKey = DATABASE_CONFIGS.lovable.anonKey;

describe('active Supabase database selection', () => {
  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    DATABASE_CONFIGS.lovable.anonKey = originalCloudKey;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('defaults to Lovable Cloud when no selection is saved', () => {
    DATABASE_CONFIGS.lovable.anonKey = 'test-cloud-key';
    expect(getActiveDatabase()).toBe('lovable');
  });

  it('uses the saved external target and treats unknown values as Lovable Cloud', () => {
    DATABASE_CONFIGS.lovable.anonKey = 'test-cloud-key';
    localStorage.setItem(STORAGE_KEY, 'external');
    expect(getActiveDatabase()).toBe('external');

    localStorage.setItem(STORAGE_KEY, 'unexpected');
    expect(getActiveDatabase()).toBe('lovable');
  });

  it.each([null, 'lovable', 'unexpected'])('falls back to external without a Cloud key for saved selection %s', (selection) => {
    DATABASE_CONFIGS.lovable.anonKey = '';
    if (selection !== null) localStorage.setItem(STORAGE_KEY, selection);
    expect(getActiveDatabase()).toBe('external');
  });

  it('treats a whitespace-only Cloud key as missing', () => {
    DATABASE_CONFIGS.lovable.anonKey = '   ';
    expect(getActiveDatabase()).toBe('external');
  });

  it('falls back to external when storage is unavailable and the Cloud key is missing', () => {
    DATABASE_CONFIGS.lovable.anonKey = '';
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
    expect(getActiveDatabase()).toBe('external');
  });

  it('falls back to external outside the browser when the Cloud key is missing', () => {
    DATABASE_CONFIGS.lovable.anonKey = '';
    vi.stubGlobal('window', undefined);
    expect(getActiveDatabase()).toBe('external');
  });

  it('initializes the client with the external key and matching configuration when Cloud keys are unset', async () => {
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    localStorage.setItem(STORAGE_KEY, 'lovable');
    vi.resetModules();
    vi.mocked(createClient).mockClear();
    const client = await import('./client');
    const external = client.DATABASE_CONFIGS.external;

    expect(client.SUPABASE_PUBLISHABLE_KEY).toBe(external.anonKey);
    expect(client.SUPABASE_PUBLISHABLE_KEY.length).toBeGreaterThan(0);
    expect(client.SUPABASE_URL).toBe(external.url);
    expect(client.SUPABASE_PROJECT_REF).toBe(external.projectRef);
    expect(createClient).toHaveBeenCalledWith(external.url, external.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: `sb-${external.projectRef}-auth-token`,
      },
    });
  });
});
