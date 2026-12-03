import type { EmailOtpType } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Landing point for the password-reset email link. Verifies the one-time token
// (works in any browser or device) and, if valid, sends the player to the
// "choose a new password" page.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  if (tokenHash && type === "recovery") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) redirect("/reset-password");
  }
  redirect("/forgot-password?error=expired");
}
