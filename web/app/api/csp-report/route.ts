// CSP violation report sink. Browsers POST here when the Content-Security-Policy
// is violated (wired up via the `report-to`/`report-uri` directives and the
// `Reporting-Endpoints` header in next.config.ts). On Vercel these logs show up
// in the function logs, surfacing real-world CSP problems without weakening the
// policy. The page itself stays static; only this endpoint is dynamic.

import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.text();
    if (body) {
      // Keep it to a single line; reports can be noisy.
      console.warn("[csp-report]", body.slice(0, 2000));
    }
  } catch {
    // ignore malformed reports
  }
  // 204: accepted, nothing to return.
  return new NextResponse(null, { status: 204 });
}

// Reject other methods quietly.
export function GET() {
  return new NextResponse(null, { status: 405 });
}
