import { QuotationProgress } from "@/components/quotations/QuotationProgress";

export default async function QuotationProgressPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Keyed by id so that a different quotation never shows the state of the previous one.
  return <QuotationProgress key={id} id={id} />;
}
