import { statusLabels, type Shipment, type ShipmentStatus } from "@/lib/shipments";

export const internationalTrackingMilestones = [
  "arrived_at_destination_airport_customs_started",
  "customs_clearance_completed_warehouse_scanned",
] as const;
export type InternationalTrackingMilestone = (typeof internationalTrackingMilestones)[number];

export const customerTrackingLabels = {
  ...statusLabels,
  in_transit: "In transit",
  handed_over_to_sorting_hub: "Handed Over to Sorting Hub",
  scanned_at_sort_hub: "Scanned at Sort Hub",
  in_transit_to_destination_sorting_hub: "In Transit to Destination Sorting Hub",
  arrived_at_destination_airport_customs_started: "Arrived at destination airport — customs clearance started",
  customs_clearance_completed_warehouse_scanned: "Customs clearance completed — shipment scanned in warehouse",
} as const;
export type CustomerTrackingStatus = keyof typeof customerTrackingLabels;
export const manualTrackingStatuses = [
  "booked",
  "ready_for_pickup",
  "picked_up",
  "in_transit",
  "handed_over_to_sorting_hub",
  "scanned_at_sort_hub",
  "in_transit_to_destination_sorting_hub",
  "arrived_at_destination_airport_customs_started",
  "customs_clearance_completed_warehouse_scanned",
  "out_for_delivery",
  "delivered",
  "undelivered",
  "return_initiated",
  "returned_to_shipper",
  "cancelled",
] as const satisfies readonly CustomerTrackingStatus[];
export type CustomerTrackingEvent = { id: number; status: ShipmentStatus | CustomerTrackingStatus; created_at: string; manual_reason?: string | null; proof_path?: string | null };

// Only canonical status labels enter customer output. Never display partner payloads or notes.
export function customerStatusLabel(shipment: Pick<Shipment, "status" | "customer_tracking_status" | "manual_reason">) {
  const safe = shipment.customer_tracking_status;
  if (safe === "undelivered" && shipment.manual_reason) return "Undelivered – " + shipment.manual_reason;
  return safe && Object.hasOwn(customerTrackingLabels, safe) ? customerTrackingLabels[safe] : statusLabels[shipment.status];
}
export function customerEventLabel(status: CustomerTrackingEvent["status"], reason?: string | null) {
  if (status === "undelivered" && reason) return "Undelivered – " + reason;
  return Object.hasOwn(customerTrackingLabels, status)
    ? customerTrackingLabels[status as CustomerTrackingStatus]
    : statusLabels[status as ShipmentStatus] || "Shipment status updated";
}
