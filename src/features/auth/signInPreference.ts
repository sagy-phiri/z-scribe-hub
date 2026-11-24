export type PreferredSignInMethod = "password" | "pin" | "passkey";

const LAST_EMAIL_KEY = "zscribe_last_auth_email";
const PREFERENCE_PREFIX = "zscribe_preferred_auth:";
const METHODS: PreferredSignInMethod[] = ["password", "pin", "passkey"];

const normalizeEmail = (email: string) => email.trim().toLowerCase();

export function getLastSignInEmail(): string {
  return localStorage.getItem(LAST_EMAIL_KEY) || "";
}

export function rememberSignInEmail(email: string): void {
  const normalized = normalizeEmail(email);
  if (normalized) localStorage.setItem(LAST_EMAIL_KEY, normalized);
}

export function getPreferredSignInMethod(email = getLastSignInEmail()): PreferredSignInMethod {
  const normalized = normalizeEmail(email);
  const method = normalized ? localStorage.getItem(`${PREFERENCE_PREFIX}${normalized}`) : null;
  return METHODS.includes(method as PreferredSignInMethod) ? method as PreferredSignInMethod : "password";
}

export function savePreferredSignInMethod(email: string, method: PreferredSignInMethod): void {
  const normalized = normalizeEmail(email);
  if (!normalized || !METHODS.includes(method)) throw new Error("A valid email and sign-in method are required.");
  rememberSignInEmail(normalized);
  localStorage.setItem(`${PREFERENCE_PREFIX}${normalized}`, method);
}

export function clearLastSignInEmail(): void {
  localStorage.removeItem(LAST_EMAIL_KEY);
}
