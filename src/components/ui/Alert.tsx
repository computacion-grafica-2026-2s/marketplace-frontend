import type { ReactNode } from "react";

export interface AlertProps {
  variant?: "error" | "success" | "info";
  title?: string;
  children: ReactNode;
}

/** Errors use role="alert" (assertive). Other variants use role="status" (polite). */
export function Alert({ variant = "info", title, children }: AlertProps) {
  return (
    <div className={`alert alert-${variant}`} role={variant === "error" ? "alert" : "status"}>
      {title ? <p className="alert-title">{title}</p> : null}
      <div className="alert-body">{children}</div>
    </div>
  );
}
