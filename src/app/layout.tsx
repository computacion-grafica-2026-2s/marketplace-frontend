import type { Metadata } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Productos paramétricos", template: "%s" },
  description: "Productos paramétricos, configurados y cotizados en línea.",
};

/**
 * Runs before the first paint so the saved theme (or the system preference) is applied without a
 * flash. Keep the storage key in sync with `THEME_STORAGE_KEY` in `src/lib/theme.ts`.
 */
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";}document.documentElement.dataset.theme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: the init script may change data-theme before React hydrates.
    <html lang="es" data-theme="dark" suppressHydrationWarning>
      <body>
        <Script id="theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <AuthProvider>
          <a href="#main" className="skip-link">
            Skip to content
          </a>
          <Header />
          <main id="main" className="container main">
            {children}
          </main>
          <footer className="site-footer">
            <div className="container footer-inner">
              <span className="footer-mark" aria-hidden="true" />
              <span>Productos paramétricos, configurados y cotizados en línea.</span>
              <span className="footer-status">Espacio de trabajo seguro</span>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
