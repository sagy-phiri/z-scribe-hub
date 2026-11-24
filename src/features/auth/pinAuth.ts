import { supabase } from "@/integrations/supabase/client";

export type AuthPinAction =
  | { action: "status" }
  | { action: "set-pin"; pin: string }
  | { action: "remove-pin" }
  | { action: "request-code"; email: string; pin: string }
  | { action: "verify-code"; challengeId: string; code: string };

export async function callAuthPin<T>(body: AuthPinAction): Promise<T> {
  const { data, error } = await supabase.functions.invoke("auth-pin", { body });
  if (error) {
    let message = "PIN sign-in failed. Please try again.";
    let code: string | undefined;
    try {
      const context = (error as Error & { context?: Response }).context;
      const payload = await context?.json();
      if (typeof payload?.error === "string") message = payload.error;
      if (typeof payload?.code === "string") code = payload.code;
    } catch {
      // Keep the generic message when the edge function has no JSON error body.
    }
    const requestError = new Error(message) as Error & { code?: string };
    requestError.code = code;
    throw requestError;
  }
  if (!data) throw new Error("PIN sign-in returned no response.");
  return data as T;
}
