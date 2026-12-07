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
      <Alert variant="error" title="Algo salió mal">
        No pudimos mostrar esta página. Tu pedido no se ha realizado a menos que hayas visto una
        confirmación.
      </Alert>
      <div>
        <Button variant="secondary" onClick={reset}>
          Reintentar
        </Button>
      </div>
      <p>
        <Link href="/orders">Mis pedidos</Link>
      </p>
    </div>
  );
}
