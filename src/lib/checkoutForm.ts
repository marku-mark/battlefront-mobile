type PaymentMethod = { value: string; available_for: string[] };

export function checkoutRecipient(customer: { name: string; default_delivery_address?: string | null; default_delivery_contact_number?: string | null }, addresses: { recipient: string; phone: string; address: string }[]) {
  const saved = addresses.find((entry) => entry.address === customer.default_delivery_address) ?? addresses[0];
  return {
    name: saved?.recipient || customer.name,
    phone: customer.default_delivery_contact_number || saved?.phone || "",
    address: saved?.address || customer.default_delivery_address || "",
  };
}

function chooseAvailablePayment(available: PaymentMethod[], current: string): string {
  if (available.some((method) => method.value === current)) return current;
  return available.find((method) => method.value === "online")?.value ?? available[0]?.value ?? "";
}

export function paymentForFulfillment(methods: PaymentMethod[], fulfillment: string, current: string): string {
  const available = methods.filter((method) => method.available_for.includes(fulfillment));
  return chooseAvailablePayment(available, current);
}

export function paymentForAvailableMethods(methods: PaymentMethod[], fulfillment: string, allowedValues: string[] | null, current: string): string {
  const available = methods.filter((method) => method.available_for.includes(fulfillment) && isPaymentAllowedByQuote(method.value, allowedValues));
  return chooseAvailablePayment(available, current);
}

export function isPaymentAllowedByQuote(paymentMethod: string, quoteMethods: string[] | null): boolean {
  if (quoteMethods === null) return true;
  if (paymentMethod === "online") return quoteMethods.some((method) => method === "online" || method === "gcash" || method === "maya");
  return quoteMethods.includes(paymentMethod);
}

export function defaultHostedPayment(methods: string[], current: string): string {
  return methods.includes(current) ? current : methods.includes("qrph") ? "qrph" : methods[0] ?? "";
}

export function quoteForFulfillment<T extends { destination: string }, P>(fulfillment: string, destination: string, deliveryQuotes: T[], pickupQuote: P): T | P | undefined {
  return fulfillment === "pickup" ? pickupQuote : deliveryQuotes.find((quote) => quote.destination === destination);
}

export function paymentProofError(proof: { mimeType?: string | null; fileSize?: number } | null): string | null {
  if (!proof) return "Choose payment proof before placing your order.";
  if (proof.mimeType && !["image/jpeg", "image/png", "image/webp"].includes(proof.mimeType)) return "Choose a JPEG, PNG, or WebP image.";
  if (proof.fileSize !== undefined && proof.fileSize > 5 * 1024 * 1024) return "Payment proof must be 5 MB or smaller.";
  return null;
}

export function formatCheckoutAmount(value: string): string {
  return `₱${Number(value).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function checkoutDetailsError(details: { name: string; phone: string; fulfillment: string; destination: string; address: string; editingAddress: boolean; requiresProof: boolean; hasProof: boolean }): string | null {
  if (!details.name.trim()) return "Enter the recipient name.";
  if (!details.phone.trim()) return "Enter a contact number.";
  if (details.fulfillment === "delivery" && !details.destination) return "Select a delivery destination.";
  if (details.fulfillment === "delivery" && (details.editingAddress || !details.address.trim())) return "Save a complete delivery address before placing your order.";
  if (details.requiresProof && !details.hasProof) return "Choose payment proof before placing your order.";
  return null;
}
