import { NextResponse } from "next/server";
import { randomBytes } from "crypto";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const platform = url.searchParams.get("platform") ?? "ios";
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    `${url.protocol}//${url.host}`;

  if (!clientId) {
    if (platform === "ios") {
      return NextResponse.redirect(
        "languageoflove://auth-callback?error=google_not_configured",
      );
    }
    return NextResponse.json(
      { error: "Google sign-in is not configured yet (missing GOOGLE_CLIENT_ID)." },
      { status: 503 },
    );
  }

  const redirectUri = `${origin}/api/auth/google/callback`;
  const state = Buffer.from(
    JSON.stringify({ platform, nonce: randomBytes(12).toString("hex") }),
    "utf8",
  ).toString("base64url");

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", state);

  return NextResponse.redirect(authUrl.toString());
}
