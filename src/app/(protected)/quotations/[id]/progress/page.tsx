import Link from "next/link";
import { Card } from "@/components/ui/Card";
/** Placeholder. The real progress page (polling and status) is task F3. */
export default function QuotationProgressPage() {
  return (
    <Card title="Quotation received">
      <p className="muted">We received your quotation request.</p>
      <p>
        <Link href="/">Back to products</Link>
      </p>
    </Card>
  );
}
