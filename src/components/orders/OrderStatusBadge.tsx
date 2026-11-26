import { orderStatusLabel, orderStatusTone } from "@/lib/orders/status";

const ICON = { progress: "…", success: "✓", warning: "!", error: "✕", neutral: "–" } as const;

/** Order status pill. The text label always accompanies the colour and the symbol. */
export function OrderStatusBadge({ status }: { status: string }) {
  const tone = orderStatusTone(status);
  return (
    <span className={`badge badge-${tone}`} data-status={status}>
      <span aria-hidden="true">{ICON[tone]}</span> {orderStatusLabel(status)}
    </span>
  );
}
