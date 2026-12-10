import { useScreenActive } from "@/hooks/useActiveScreen";
import { useToast } from "@/hooks/useToast";
import { getLocalUserId, getSessionRevision, startDirectPurchase } from "@/lib/api";
import type { Product } from "@/lib/data";
import { useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";

type PurchaseSelection = { productId: string; quantity: number };

export function useDirectPurchase(expectedProductId?: string) {
  const router = useRouter();
  const isScreenActive = useScreenActive();
  const { showToast } = useToast();
  const currentProductId = useRef(expectedProductId);
  currentProductId.current = expectedProductId;
  const [pendingSignIn, setPendingSignIn] = useState<PurchaseSelection | null>(null);
  const starting = useRef(false);
  const [buyingProductId, setBuyingProductId] = useState<string | null>(null);

  const openCheckout = useCallback(async (selection: PurchaseSelection) => {
    const canContinue = () => isScreenActive() &&
      (currentProductId.current === undefined || selection.productId === currentProductId.current);
    if (starting.current || getLocalUserId() === "guest" || !canContinue()) return;
    const sessionRevision = getSessionRevision();
    starting.current = true;
    setBuyingProductId(selection.productId);

    try {
      const directPurchaseKey = await startDirectPurchase(selection.productId, selection.quantity);
      if (sessionRevision === getSessionRevision() && canContinue()) {
        router.push({ pathname: "/checkout", params: { directPurchaseKey } });
      }
    } catch (error) {
      if (sessionRevision === getSessionRevision() && canContinue()) {
        showToast(error instanceof Error ? error.message : "Could not start checkout.", "error");
      }
    } finally {
      starting.current = false;
      setBuyingProductId(null);
    }
  }, [isScreenActive, router, showToast]);

  const buyNow = useCallback((product: Product, quantity: number) => {
    if (!isScreenActive() || quantity < 1) return;
    const selection = { productId: product.id, quantity };
    if (getLocalUserId() === "guest") {
      setPendingSignIn(selection);
      return;
    }
    return openCheckout(selection);
  }, [isScreenActive, openCheckout]);

  return {
    buyNow,
    buyingProductId,
    signInProps: {
      visible: pendingSignIn !== null,
      message: "Sign in to continue with your selected product.",
      onClose: () => setPendingSignIn(null),
      onAuthenticated: () => {
        setPendingSignIn(null);
        if (pendingSignIn) void openCheckout(pendingSignIn);
      },
    },
  };
}
