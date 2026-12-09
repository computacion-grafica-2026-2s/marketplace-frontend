import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { LogoSymbol } from "@/components/ui/Logo";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Nexora", template: "%s" },
  description: "Nexora: productos personalizables, configurados y cotizados en línea.",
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
      <head>
        {/* Static constant, no user input. It must be a plain inline script in the HTML so it runs
            before the first paint (next/script `beforeInteractive` runs after it). */}
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AuthProvider>
          <a href="#main" className="skip-link">
            Saltar al contenido
          </a>
          <Header />
          <main id="main" className="container main">
            {children}
          </main>
          <footer className="site-footer">
            <div className="container footer-inner">
              <LogoSymbol className="footer-mark" size={20} />
              <span>Nexora · Productos personalizables, configurados y cotizados en línea.</span>
              <span className="footer-status">Espacio de trabajo seguro</span>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
