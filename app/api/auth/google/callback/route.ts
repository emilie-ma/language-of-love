import { NextResponse } from "next/server";
import {
  findOrCreateAccount,
  saveAccount,
  signSessionToken,
} from "@/lib/auth";
import { getCouple, getEmailAccountIndex } from "@/lib/server-store";

function redirectBack(platform: string, origin: string, params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  if (platform === "ios") {
    return NextResponse.redirect(`languageoflove://auth-callback?${qs}`);
  }
  return NextResponse.redirect(`${origin}/auth?${qs}`);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const errorParam = url.searchParams.get("error");
  const stateRaw = url.searchParams.get("state") ?? "";
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    `${url.protocol}//${url.host}`;

  let platform = "ios";
  try {
    const parsed = JSON.parse(
      Buffer.from(stateRaw, "base64url").toString("utf8"),
    ) as { platform?: string };
    if (parsed.platform) platform = parsed.platform;
  } catch {
    // default ios
  }

  if (errorParam || !code) {
    return redirectBack(platform, origin, {
      error: errorParam ?? "google_cancelled",
    });
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return redirectBack(platform, origin, { error: "google_not_configured" });
  }

  const redirectUri = `${origin}/api/auth/google/callback`;

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) {
      return redirectBack(platform, origin, { error: "google_token_failed" });
    }

    const tokenJson = (await tokenRes.json()) as {
      id_token?: string;
      access_token?: string;
    };

    // Verify and read user profile from Google userinfo using the fresh access token
    const profileRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token ?? ""}` },
      },
    );
    if (!profileRes.ok) {
      return redirectBack(platform, origin, { error: "google_profile_failed" });
    }
    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
    };
    if (!profile.sub || !profile.email) {
      return redirectBack(platform, origin, { error: "google_missing_email" });
    }

    let account = await findOrCreateAccount({
      email: profile.email,
      name: profile.name,
      provider: "google",
      googleSub: profile.sub,
    });

    if (!account.coupleId) {
      const emailEntry = await getEmailAccountIndex(profile.email);
      if (emailEntry?.coupleId && emailEntry.memberId) {
        const existingSession = await getCouple(emailEntry.coupleId);
        if (existingSession) {
          account = await saveAccount({
            ...account,
            coupleId: emailEntry.coupleId,
            memberId: emailEntry.memberId,
          });
        }
      }
    }

    const sessionToken = signSessionToken(account);
    return redirectBack(platform, origin, { token: sessionToken });
  } catch {
    return redirectBack(platform, origin, { error: "google_exchange_error" });
  }
}
