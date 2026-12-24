export const manualReasons = [
  "No response",
  "Phone switched off",
  "Phone unreachable",
  "Wrong number",
  "Invalid phone number",
  "Customer unavailable",
  "Customer out of town",
  "Customer refused",
  "Customer cancelled order",
  "Customer requested hold",
  "Rescheduled",
  "Location changed",
  "Wrong address",
  "Incomplete address",
  "Location not found",
  "Outside service area",
  "Office closed",
  "Restricted access",
  "No authorized recipient",
  "Cash not ready",
  "COD amount disputed",
  "Payment failed",
  "Customer requested inspection",
  "Customer requested pickup",
  "Parcel damaged",
  "Incorrect item",
  "Vehicle breakdown",
  "Weather delay",
  "Road closed",
  "Delivery time exceeded",
  "Other"
] as const;

export function canonicalReason(input: string) {
  const key = input.trim().toLowerCase().replace(/[_-]+/g, " ");
  const aliases: Record<string,string> = {
    "phone switch off": "phone switched off", "not available": "customer unavailable",
    "location change": "location changed", "reschedule requested": "rescheduled",
    "customer not available": "customer unavailable", "no answer": "no response",
  };
  return manualReasons.find(reason => reason.toLowerCase() === (aliases[key] ?? key));
}
