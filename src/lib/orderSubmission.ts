export type PaymentProof = { uri: string; name: string; type: string };
type OrderSelection =
  | { cart_item_ids: number[]; direct_purchase_key?: never }
  | { direct_purchase_key: string; cart_item_ids?: never };
export type OrderInput = OrderSelection & { recipient_name: string; contact_number: string; fulfillment_method: string; payment_method: string; hosted_payment_method?: string; payment_channel?: string; checkout_submission_key?: string; delivery_destination?: string; delivery_region_code?: string; delivery_province_code?: string | null; delivery_city_code?: string; delivery_barangay_code?: string; delivery_address_details?: string; delivery_address?: string; payment_proof?: PaymentProof };
type Request = <T>(path: string, options?: RequestInit) => Promise<T>;
type NativeProofFile = { bytes: () => Promise<Uint8Array> };
type Placed<T> = { data: T; payment?: { redirect_url?: string; status?: string } };

export function createOrderSubmission<T>(request: Request, platform: "web" | "native", readNativeProof?: (proof: PaymentProof) => NativeProofFile | Promise<NativeProofFile>) {
  async function appendProof(body: FormData, proof: PaymentProof): Promise<void> {
    if (platform === "web") {
      const image = await fetch(proof.uri);
      if (!image.ok) throw new Error("Cannot read payment proof. Choose the image again.");
      const blob = await image.blob();
      body.append("payment_proof", blob.type ? blob : new Blob([blob], { type: proof.type }), proof.name);
    } else {
      if (!readNativeProof) throw new Error("Payment proof cannot be read. Reload the app and select the image again.");
      const file = await readNativeProof(proof);
      // Expo fetch encodes bytes-capable files; preserve the image picker's metadata.
      body.append("payment_proof", { name: proof.name, type: proof.type, bytes: () => file.bytes() } as unknown as Blob);
    }
  }
  let pendingPlacement: Promise<Placed<T>> | null = null;
  const pendingProofs = new Set<string>();
  async function submitOrder(input: OrderInput): Promise<Placed<T>> {
    let body: string | FormData;
    if (!input.payment_proof) {
      body = JSON.stringify(input);
    } else {
      const formData = new FormData();
      for (const [key, value] of Object.entries(input)) {
        if (value === undefined || value === null || key === "payment_proof") continue;
        if (Array.isArray(value)) value.forEach((entry) => formData.append(`${key}[]`, String(entry)));
        else formData.append(key, String(value));
      }
      await appendProof(formData, input.payment_proof);
      body = formData;
    }
    const result = await request<Placed<T>>("orders", { method: "POST", body });
    return result;
  }
  return {
    placeOrder(input: OrderInput): Promise<Placed<T>> {
      if (pendingPlacement) return Promise.reject(new Error("An order is still being submitted. Wait for its result before trying again."));
      const placement = submitOrder(input).finally(() => { if (pendingPlacement === placement) pendingPlacement = null; });
      pendingPlacement = placement;
      return placement;
    },
    async resubmitPaymentProof(id: string, proof: PaymentProof): Promise<T> {
      if (pendingProofs.has(id)) throw new Error("Payment proof is still being uploaded. Wait for its result before trying again.");
      pendingProofs.add(id);
      try {
        const body = new FormData();
        await appendProof(body, proof);
        return (await request<{ data: T }>(`orders/${encodeURIComponent(id)}/payment-proof`, { method: "POST", body })).data;
      } finally { pendingProofs.delete(id); }
    },
  };
}
