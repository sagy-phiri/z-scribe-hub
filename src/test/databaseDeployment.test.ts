import { describe, expect, it } from 'vitest';
import { externalDatabaseDefines } from '../../config/databaseDeployment';

describe('external database deployment', () => {
  it('removes both Cloud browser keys so new and previously Cloud-selected users use external', () => {
    expect(externalDatabaseDefines()).toEqual({
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': '""',
      'import.meta.env.VITE_SUPABASE_ANON_KEY': '""',
    });
  });
});