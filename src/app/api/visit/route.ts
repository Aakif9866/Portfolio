import { recordVisit } from "@/lib/visits";

/** One page view, reported by the browser (src/components/visit-beacon.tsx). Never fails. */
export async function POST() {
  await recordVisit().catch(() => {});
  return new Response(null, { status: 204 });
}
