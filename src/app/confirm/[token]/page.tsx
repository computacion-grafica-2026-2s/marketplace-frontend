import type { Metadata } from "next";
import { ConfirmOrder } from "@/components/confirmation/ConfirmOrder";

// The URL holds the confirmation token: it must not leak through the Referer header, be indexed,
// or end up in the document title (the title is fixed and never contains the token).
export const metadata: Metadata = {
  title: "Confirm your order",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

/** Public route (no RequireAuth): the preview needs no session. Confirming needs the owner's login. */
export default async function ConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ConfirmOrder token={token} />;
}
