"use client";

import { ProductGrid } from "@/components/catalog/ProductGrid";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function HomePage() {
  const { user } = useAuth();
  return (
    <div className="stack dashboard-page">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="dashboard-intro">
          <p className="eyebrow">
            <Icon name="grid" size={16} /> Product workspace
          </p>
          <h1 id="dashboard-title">Welcome, {user?.name}</h1>
          <p className="hero-copy">
            Choose a product, define its parameters and request a detailed quotation from one
            workspace.
          </p>
        </div>
        <ol className="process-list" aria-label="Quotation process">
          <li>
            <span className="process-number">01</span>
            <span>Choose</span>
          </li>
          <li>
            <span className="process-number">02</span>
            <span>Configure</span>
          </li>
          <li>
            <span className="process-number">03</span>
            <span>Request quote</span>
          </li>
        </ol>
      </section>
      <div className="section-heading">
        <div>
          <p className="eyebrow">Catalog</p>
          <h2>Available products</h2>
        </div>
        <span className="section-rule" aria-hidden="true" />
      </div>
      <ProductGrid />
    </div>
  );
}
