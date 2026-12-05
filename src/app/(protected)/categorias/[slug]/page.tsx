import { CategoryProductList } from "@/components/catalog/CategoryProductList";
export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CategoryProductList slug={slug} />;
}
