import type { NextRequest } from "next/server";
import { schoolDocument } from "@/lib/server/school-document";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: RouteContext<"/[...slug]">) {
  return schoolDocument(request, (await context.params).slug, true);
}
