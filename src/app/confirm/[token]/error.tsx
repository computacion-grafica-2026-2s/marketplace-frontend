"use client";

import Link from "next/link";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";

/**
 * Error boundary of the confirmation route. It deliberately ignores the error object: it is not
 * logged or displayed, so nothing derived from this URL (the token) can leak through it.
 */
export default function ConfirmError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="stack">
      <Alert variant="error" title="Something went wrong">
        We could not show this page. Your order has not been placed unless you saw a confirmation.
      </Alert>
      <div>
        <Button variant="secondary" onClick={reset}>
          Try again
        </Button>
      </div>
      <p>
        <Link href="/orders">My orders</Link>
      </p>
    </div>
  );
}
