import { requireAdmin } from "@/lib/auth/session";
import { checkForUpdate } from "@/lib/version";

export async function GET(request: Request) {
  await requireAdmin();
  const forceRefresh = new URL(request.url).searchParams.get("refresh") === "1";
  return Response.json(await checkForUpdate({ forceRefresh }), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
