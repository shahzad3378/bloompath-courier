"use client";

import { manualReasons, canonicalReason } from "@/lib/manual-reasons";
import { useState, useRef } from "react";
import { prepareTrackingUpload, saveTrackingBatch, type ManualTrackingBulkState } from "@/app/(portal)/warehouse/manual-tracking/bulk-actions";
import { customerTrackingLabels, manualTrackingStatuses } from "@/lib/customer-tracking";
import { trackingTimeZones } from "@/lib/tracking-timezones";

const initialState: ManualTrackingBulkState = { status: "idle", message: "", rows: [] };

export function ManualTrackingBulkUpload() {
  const [state, setState] = useState(initialState);
  const [pending, setPending] = useState(false);
  type Plan = Extract<Awaited<ReturnType<typeof prepareTrackingUpload>>, { entries: unknown }>;
  const [review, setReview] = useState<Plan | null>(null);
  const busy = useRef(false);

  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !window.confirm(review ? "Save reviewed updates? Duplicate AWBs and invalid rows will be skipped." : "Save valid rows? Files with undelivered rows will go to review first.")) return;
    const form = new FormData(event.currentTarget);
    busy.current = true;
    setPending(true);
    setState({ ...initialState, message: "Checking file…" });
    const rows: ManualTrackingBulkState["rows"] = [];
    let current: ManualTrackingBulkState["rows"] = [];
    let total = 0;
    try {
      const plan = review ?? await prepareTrackingUpload(form);
      if ("error" in plan) {
        setState({ status: "error", message: plan.error, rows });
        return;
      }
      if (!review && plan.entries.some(entry => entry.status === "undelivered")) {
        setReview(plan);
        setState({ ...initialState, message: "Review undelivered rows above. Nothing has been saved yet." });
        return;
      }
      if (review) {
        for (const entry of plan.entries) {
          if (entry.status !== "undelivered") continue;
          entry.reason = String(form.get("reason" + entry.row) ?? "");
          entry.remarks = String(form.get("remarks" + entry.row) ?? "").trim();
          if (!entry.reason || (entry.reason === "Other" && !entry.remarks) || entry.remarks.length > 500) {
            setState({ ...initialState, status: "error", message: "Check reason and remarks on row " + entry.row + ". Other requires remarks (up to 500 characters)." });
            return;
          }
        }
        setReview(null);
      }
      total = plan.entries.length;
      for (let i = 0; i < total; i += 5) {
        const batch = plan.entries.slice(i, i + 5);
        current = batch.map(({ row, trackingNumber, status }) => ({
          row, trackingNumber, status, ok: false, message: "Unconfirmed — check tracking history before retrying.",
        }));
        const result = await saveTrackingBatch(plan.organization, batch);
        if (result.rows.length !== batch.length) {
          setState({ status: "error", message: "Stopped after " + rows.length + " of " + total + " rows. " + result.message, rows: [...rows] });
          return;
        }
        rows.push(...result.rows);
        current = [];
        const saved = rows.filter(item => item.ok).length;
        setState({
          status: rows.length === total && !saved ? "error" : "success",
          message: rows.length + " of " + total + " checked. " + saved + " updated, " + (rows.length - saved) + " skipped." + (rows.length < total ? " Keep this page open." : ""),
          rows: [...rows],
        });
      }
    } catch {
      setState({
        status: "error",
        message: current.length
          ? "Upload interrupted. " + rows.filter(r => r.ok).length + " confirmed saved, " + current.length + " unconfirmed, " + (total - rows.length - current.length) + " not started. Check the marked AWBs before retrying."
          : "Could not read the upload. No updates submitted. Check the file size and your connection.",
        rows: [...rows, ...current],
      });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return <div className="space-y-5">
    <form onSubmit={upload} className="bp-panel max-w-4xl space-y-5 p-5 sm:p-6">
      <div><h2 className="text-lg font-bold text-[#26372f]">Upload tracking updates</h2><p className="mt-1 text-sm leading-6 text-[#74827b]">One AWB per row. Delivered updates do not require a POD photo. The upload saves valid rows and lists any rows it skips.</p></div>
      <a href="/warehouse/manual-tracking/bulk-template" className="inline-flex rounded-lg bg-[#174ea6] px-4 py-2.5 text-xs font-bold text-white">Download Excel template</a>
      <label className="block text-xs font-bold text-[#526159]">Choose Excel or CSV file<input className="bp-input mt-2 w-full" disabled={pending || !!review} type="file" name="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" required /></label>
      <div className="rounded-xl bg-[#f7f9fc] p-4 text-xs leading-5 text-[#65736c]">
        <p><b>Required columns:</b> tracking_number, status, occurred_at. time_zone is optional; when blank, the system detects the shipment’s local zone.</p>
        <p className="mt-2"><b>Date/time:</b> YYYY-MM-DDTHH:mm. Use the local time when the scan happened.</p>
        <p className="mt-2"><b>Status codes:</b> {manualTrackingStatuses.map((status) => <span key={status} className="mr-2 inline-block"><code>{status}</code> = {customerTrackingLabels[status]}</span>)}</p>
        <p className="mt-2"><b>time_zone values:</b> {trackingTimeZones.map((zone) => <code key={zone.value} className="mr-2">{zone.value}</code>)}. Leave blank to auto-detect.</p>
        <p className="mt-2">Maximum 500 rows and 5 MB. Each AWB can appear once per file. POD is not included in this upload.</p>
      </div>
      <p className="text-xs">For undelivered rows, use the reason and remarks columns or fill them in after upload. Only the reason appears on customer tracking.</p>
      {review && <section className="space-y-3">
        <h3 className="font-semibold">Review undelivered shipments</h3>
        {review.entries.filter(e => e.status === "undelivered").map(e => <div key={e.row} className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-3">
          <div>Row {e.row} · {e.trackingNumber}{e.reason && !canonicalReason(e.reason) && <p>Check reason “{e.reason}”</p>}</div>
          <label>Reason *<select className="bp-input w-full" required name={"reason" + e.row} defaultValue={canonicalReason(e.reason) ?? ""}>
            <option value="">Choose reason</option>{manualReasons.map(r => <option key={r}>{r}</option>)}
          </select></label>
          <label>Internal remarks (required for Other)<textarea className="bp-input w-full" maxLength={500} name={"remarks" + e.row} defaultValue={e.remarks}/></label>
        </div>)}
        <button type="button" onClick={() => {setReview(null); setState(initialState);}}>Cancel review</button>
      </section>}
      <button disabled={pending} className="bp-button-primary disabled:opacity-50">{pending ? "Saving updates…" : review ? "Save reviewed updates" : "Upload tracking updates"}</button>
    </form>
    {state.message ? <section className="bp-panel space-y-3 p-5" aria-live="polite">
      <p role={state.status === "error" ? "alert" : "status"} className={`rounded-lg px-3 py-2 text-sm font-semibold ${state.status === "success" ? "bg-blue-50 text-blue-800" : "bg-red-50 text-red-700"}`}>{state.message}</p>
      {state.rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-xs"><thead><tr className="border-b border-[#dce6e1] text-[#526159]"><th className="px-2 py-2">File row</th><th className="px-2 py-2">AWB</th><th className="px-2 py-2">Status</th><th className="px-2 py-2">Result</th></tr></thead><tbody>{state.rows.map((row) => <tr key={row.row} className="border-b border-[#edf1ef]"><td className="px-2 py-2">{row.row}</td><td className="px-2 py-2 font-mono">{row.trackingNumber || "—"}</td><td className="px-2 py-2">{row.status === "undelivered" && row.reason ? "Undelivered – " + row.reason : Object.hasOwn(customerTrackingLabels, row.status) ? customerTrackingLabels[row.status as keyof typeof customerTrackingLabels] ?? row.status : row.status || "—"}</td><td className={`px-2 py-2 font-medium ${row.ok ? "text-[#176a47]" : "text-[#a13f3f]"}`}>{row.message}</td></tr>)}</tbody></table></div> : null}
    </section> : null}
  </div>;
}
