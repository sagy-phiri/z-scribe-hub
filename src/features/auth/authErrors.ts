export type OAuthProvider = "google" | "azure";

export function friendlyAuthError(raw: string, provider?: OAuthProvider): string {
  const message = raw.toLowerCase();
  const providerName = provider === "azure" ? "Microsoft" : "Google";

  if (
    provider
    && /(unsupported provider|provider.{0,30}(not enabled|not configured|disabled)|(not enabled|not configured|disabled).{0,30}provider)/.test(message)
  ) {
    return `${providerName} sign-in isn't configured in Supabase yet. Use email and password instead.`;
  }
  if (message.includes("invalid login") || message.includes("invalid credentials") || message.includes("invalid_credentials")) {
    return "That email or password doesn't look right. Try again or reset your password.";
  }
  if (
    message.includes("email not confirmed")
    || message.includes("email_not_confirmed")
    || message.includes("not verified")
    || message.includes("not confirmed")
  ) {
    return "Please verify your email before signing in. Check your inbox, spam, or junk folder.";
  }
  if (message.includes("already registered") || message.includes("user already") || message.includes("already exists")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (message.includes("password should be") || message.includes("weak")) {
    return "Your password is too short. Use at least 6 characters.";
  }
  if (message.includes("rate") || message.includes("too many")) {
    return "Too many attempts. Please wait a minute and try again.";
  }
  if (provider) {
    return `Couldn't start ${providerName} sign-in. Please try again or use email and password.`;
  }
  return "Something went wrong. Please try again.";
}
