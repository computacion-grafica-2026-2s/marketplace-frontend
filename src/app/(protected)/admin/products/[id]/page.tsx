import { ProductDetailAdmin } from "@/components/admin/ProductDetailAdmin";

export default async function AdminProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProductDetailAdmin productId={id} />;
}
