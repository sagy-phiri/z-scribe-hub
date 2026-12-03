import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({})),
}));

import { getActiveDatabase } from './client';

const STORAGE_KEY = 'zscribe_active_database';

describe('active Supabase database selection', () => {
  afterEach(() => {
    localStorage.removeItem(STORAGE_KEY);
  });

  it('defaults to Lovable Cloud when no selection is saved', () => {
    expect(getActiveDatabase()).toBe('lovable');
  });

  it('uses the saved external target and treats unknown values as Lovable Cloud', () => {
    localStorage.setItem(STORAGE_KEY, 'external');
    expect(getActiveDatabase()).toBe('external');

    localStorage.setItem(STORAGE_KEY, 'unexpected');
    expect(getActiveDatabase()).toBe('lovable');
  });
});
