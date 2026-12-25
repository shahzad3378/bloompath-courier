import { CorrectTrackingForm } from "@/components/correct-tracking-form";
import { createClient } from "@/lib/supabase/server";
import type { Shipment } from "@/lib/shipments";
import type { CustomerTrackingEvent } from "@/lib/customer-tracking";
import Link from "next/link";
import { ArrowLeft, ScanLine } from "lucide-react";
import { ManualTrackingUpdateForm } from "@/components/manual-tracking-update-form";
import { requireProfile } from "@/lib/auth";
import { customerTrackingLabels, manualTrackingStatuses } from "@/lib/customer-tracking";

export const metadata = { title: "Manual Tracking Updates" };
const warehouseRoles = ["super_admin", "operations_admin", "warehouse_staff"] as const;

function dubaiDateTimeInput() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

export default async function WarehouseManualTrackingPage({ searchParams }: { searchParams: Promise<{ awb?: string }> }) {
  const profile = await requireProfile(warehouseRoles);
  const params = await searchParams;
  const defaultTrackingNumber = String(params.awb ?? "").trim().toUpperCase().slice(0, 40);
  const canEdit = ["operations_admin","super_admin"].includes(profile.role);
  let editor = null;
  if (canEdit && defaultTrackingNumber && profile.organization_id) {
    const db = await createClient();
    const {data: parcel, error} = await db.from("shipments")
      .select("id,updated_at,consignee_country_code")
      .eq("organization_id",profile.organization_id).eq("tracking_number",defaultTrackingNumber)
      .is("deleted_at",null).maybeSingle();
    if (!parcel) editor = <p role="alert">{error ? "Lookup failed. Please retry." : "No active shipment found for this AWB."}</p>;
    else {
      const scans = await db.from("customer_tracking_events").select("id,status,created_at,manual_reason")
        .eq("organization_id",profile.organization_id).eq("shipment_id",parcel.id);
      editor = scans.error ? <p role="alert">Could not load tracking history.</p> :
        <CorrectTrackingForm key={parcel.id} shipment={parcel as unknown as Shipment} events={scans.data as unknown as CustomerTrackingEvent[]} />;
    }
  }
  return <div className="mx-auto max-w-[1100px] space-y-6">
    <Link href="/warehouse" className="inline-flex items-center gap-2 text-xs font-bold text-[#587068]"><ArrowLeft className="size-4" /> Back to warehouse operations</Link>
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold text-[#188459]">Warehouse operations</p><h1 className="mt-1 text-3xl font-bold tracking-[-0.035em] text-[#17231e]">Manual tracking updates</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#74827b]">Scan an AWB to record airport, customs, or delivery tracking milestones when an automatic scan is unavailable. Backdated updates appear in the timeline in the correct order.</p></div><div className="flex items-center gap-3"><Link href="/warehouse/manual-tracking/bulk" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#174ea6] px-4 py-2.5 text-xs font-bold text-white"><ScanLine className="size-4" /> Bulk upload</Link><span className="grid size-12 place-items-center rounded-2xl bg-[#e8f6ee] text-[#13734b]"><ScanLine className="size-6" /></span></div></header>
    {canEdit && <details open={Boolean(defaultTrackingNumber)} className="rounded-xl border bg-white p-5">
      <summary className="cursor-pointer font-bold text-[#13734b]">Edit Status</summary>
      <form method="get" className="my-4 flex flex-wrap gap-3">
        <input required name="awb" aria-label="AWB to edit" placeholder="Scan or enter AWB" defaultValue={defaultTrackingNumber} maxLength={40} className="min-w-0 rounded-lg border p-2 uppercase"/>
        <button className="rounded-lg bg-[#13734b] px-4 py-2 text-sm font-bold text-white">Load history</button>
      </form>
      {editor && <><p className="mb-3 font-bold">AWB {defaultTrackingNumber}</p>{editor}</>}
    </details>}
    <ManualTrackingUpdateForm defaultDateTime={dubaiDateTimeInput()} defaultTrackingNumber={defaultTrackingNumber} />
    <section className="rounded-xl border border-[#dce6e1] bg-white px-4 py-4 text-xs leading-5 text-[#68766f]"><strong className="text-[#26372f]">All available statuses:</strong><ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{manualTrackingStatuses.map((status) => <li key={status}>{customerTrackingLabels[status]}</li>)}</ul><p className="mt-2">Each update adds a customer-visible event and records the staff member who entered it.</p></section>
  </div>;
}
