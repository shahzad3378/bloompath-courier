import type { createClient } from "@/lib/supabase/server";

export async function getLocalBulkMarket(supabase: Awaited<ReturnType<typeof createClient>>, organizationId: string) {
  const [{ data: settings, error: settingsError }, { data: configured, error: countriesError }] = await Promise.all([
    supabase.from("organization_settings").select("currency").eq("organization_id", organizationId).maybeSingle(),
    supabase.from("organization_countries").select("country_code, is_primary").eq("organization_id", organizationId).eq("is_active", true).order("country_code"),
  ]);
  if (settingsError || countriesError) throw new Error("Could not load your company's local shipment market.");
  // Same legacy fallback used by the single-shipment form.
  const allowedCountryCodes = configured?.length ? configured.map((row) => String(row.country_code).toUpperCase()) : ["AE"];
  const primary = configured?.find((row) => row.is_primary)?.country_code;
  const defaultCountryCode = String(primary ?? allowedCountryCodes[0]).toUpperCase();
  const currency = defaultCountryCode === "AE" ? "AED" : String(settings?.currency ?? (defaultCountryCode === "CA" ? "CAD" : "AED")).toUpperCase();
  return { defaultCountryCode, allowedCountryCodes, currency };
}
