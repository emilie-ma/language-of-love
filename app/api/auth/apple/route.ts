import { NextResponse } from "next/server";
import {
  findOrCreateAccount,
  saveAccount,
  signSessionToken,
  verifyAppleIdentityToken,
} from "@/lib/auth";
import { getCouple, getEmailAccountIndex } from "@/lib/server-store";

export async function POST(request: Request) {
  let body: { identityToken?: string; fullName?: string; email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const identityToken = body.identityToken?.trim() ?? "";
  if (!identityToken) {
    return NextResponse.json(
      { error: "Apple identity token is required." },
      { status: 400 },
    );
  }

  let claims: { sub: string; email?: string };
  try {
    claims = await verifyAppleIdentityToken(identityToken);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not verify Sign in with Apple.",
      },
      { status: 401 },
    );
  }

  const resolvedEmail =
    claims.email?.trim().toLowerCase() ||
    body.email?.trim().toLowerCase() ||
    `${claims.sub}@privaterelay.appleid.com`;

  let account = await findOrCreateAccount({
    email: resolvedEmail,
    name: body.fullName?.trim(),
    provider: "apple",
    appleSub: claims.sub,
  });

  let coupleState: { memberId: string; session: Awaited<ReturnType<typeof getCouple>> } | null = null;
  if (account.coupleId && account.memberId) {
    const existingSession = await getCouple(account.coupleId);
    if (existingSession) {
      coupleState = { memberId: account.memberId, session: existingSession };
    }
  } else if (claims.email) {
    const emailEntry = await getEmailAccountIndex(claims.email);
    if (emailEntry?.coupleId && emailEntry.memberId) {
      const existingSession = await getCouple(emailEntry.coupleId);
      if (existingSession) {
        account = await saveAccount({
          ...account,
          coupleId: emailEntry.coupleId,
          memberId: emailEntry.memberId,
        });
        coupleState = { memberId: emailEntry.memberId, session: existingSession };
      }
    }
  }

  const sessionToken = signSessionToken(account);
  return NextResponse.json({
    sessionToken,
    account,
    coupleState: coupleState?.session ? coupleState : null,
  });
}
