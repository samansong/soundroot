import { NextResponse } from "next/server";
import { route, setSessionCookie } from "@/server/api";
import { requestCode, verifyCode } from "@/server/modules/identity";

/** { email } sends a 6-digit code. { email, code, name? } checks it, then signs in (creating the account if it's new). */
export const POST = route(async ({ actor, ip, json }) => {
  const d = await json();
  if (d?.code === undefined) return requestCode(d, ip);
  const { session, ...who } = verifyCode(actor, d);
  const res = NextResponse.json(who);
  return session ? setSessionCookie(res, session.token, session.expires) : res;
}, { limit: 30 });
