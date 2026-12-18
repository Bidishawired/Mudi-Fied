export type OrderDisplayStatus = "cancelled" | "delivered" | "confirmed" | "draft";

/**
 * Resolves the UI display status for an order, giving cancellation highest priority.
 */
export function resolveOrderDisplayStatus(order: {
  status: string;
  cancelled_at?: string | null;
}): OrderDisplayStatus {
  if (Boolean(order.cancelled_at) || order.status === "cancelled") {
    return "cancelled";
  }
  if (order.status === "delivered") {
    return "delivered";
  }
  if (order.status === "confirmed") {
    return "confirmed";
  }
  return "draft";
}

/**
 * Builds shop-isolated chat header text without hardcoded shop IDs or internal memory identifiers.
 */
export function formatChatHeaderIdentity(params: {
  shop?: { id: number; name: string } | null;
  customer?: { name: string; phone: string; shop_id?: number } | null;
}): { title: string; subtitle: string } {
  const shopName = params.shop?.name?.trim() || "";
  const title = shopName || "Mudi-Fied";

  if (!params.customer) {
    return {
      title,
      subtitle: shopName ? `${shopName} · WhatsApp Order Simulator` : "WhatsApp Order Simulator",
    };
  }

  const shopContext =
    shopName || (params.customer.shop_id ? `Shop #${params.customer.shop_id}` : "Shop");

  return {
    title,
    subtitle: `Chatting as ${params.customer.name} (${params.customer.phone}) · ${shopContext}`,
  };
}
