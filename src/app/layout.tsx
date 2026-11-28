import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Parametric products", template: "%s" },
  description: "Parametric products, configured and quoted online.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <a href="#main" className="skip-link">
            Skip to content
          </a>
          <Header />
          <main id="main" className="container main">
            {children}
          </main>
          <footer className="site-footer">
            <div className="container">Parametric products, configured and quoted online.</div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
