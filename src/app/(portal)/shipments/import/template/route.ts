import { NextResponse } from "next/server";
import { requireProfile } from "@/lib/auth";
import { getLocalBulkTemplate } from "@/lib/bulk-shipments";
import { getLocalBulkMarket } from "@/lib/local-bulk-market";
import { internalRoles } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const profile = await requireProfile([...internalRoles, "shipper"]);
  if (!profile.organization_id) return new NextResponse("Organization is not configured.", { status: 403 });
  const supabase = await createClient();
  const market = await getLocalBulkMarket(supabase, profile.organization_id);
  const { filename, csv } = getLocalBulkTemplate(market.defaultCountryCode);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
