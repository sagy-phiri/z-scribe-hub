export type PaperActivity = {
  id: string;
  time: number;
  kind: 'info' | 'pending' | 'success' | 'error';
  message: string;
  requestId?: string;
};
export type ActivityReporter = (event: Omit<PaperActivity, 'id' | 'time'>) => void;

export class PaperServiceError extends Error {
  constructor(message: string, readonly status?: number, readonly requestId?: string) {
    super(message);
    this.name = 'PaperServiceError';
  }
}

export const sortingPercent = (sorted: number, total: number) =>
  total > 0 ? Math.round(Math.min(sorted, total) / total * 100) : 0;

export const shouldPauseSorting = (error: unknown) => error instanceof PaperServiceError
  && (error.status === undefined || [401, 403, 429, 503, 504, 546].includes(error.status));