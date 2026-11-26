"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "./AuthProvider";
import { loginUrlFor } from "./redirect";

/** Client-side route guard: protected content is never rendered without a session. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, loggedOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "anonymous") router.replace(loggedOut ? "/login" : loginUrlFor(pathname));
  }, [status, loggedOut, router, pathname]);

  if (status !== "authenticated") {
    return (
      <div className="page-center">
        <Spinner label={status === "loading" ? "Checking your session" : "Redirecting to login"} />
      </div>
    );
  }
  return <>{children}</>;
}
