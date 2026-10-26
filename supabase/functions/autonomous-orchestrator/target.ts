export function generationScope(requested: string, configured: string | null | undefined): string {
  const value = requested && requested !== '__ALL__' ? requested : configured;
  return value?.trim() ?? '';
}