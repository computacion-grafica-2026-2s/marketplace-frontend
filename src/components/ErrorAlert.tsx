import { isApiError } from "@/lib/api/errors";
import { Alert } from "@/components/ui/Alert";

/** Renders an API error: the safe message, field details and the correlation id for support. */
export function ErrorAlert({ error }: { error: unknown }) {
  if (!isApiError(error)) {
    return <Alert variant="error">Something went wrong. Please try again.</Alert>;
  }
  const details = error.details.filter((d) => d.issue);
  return (
    <Alert variant="error">
      <p>{error.message}</p>
      {error.retryAfterSeconds ? <p>Try again in {error.retryAfterSeconds} seconds.</p> : null}
      {details.length > 0 ? (
        <ul className="alert-list">
          {details.map((d, index) => (
            <li key={`${d.field ?? "general"}-${index}`}>
              {d.field ? <strong>{d.field}: </strong> : null}
              {d.issue}
            </li>
          ))}
        </ul>
      ) : null}
      {error.correlationId ? (
        <p className="alert-ref">
          Reference: <code>{error.correlationId}</code>
        </p>
      ) : null}
    </Alert>
  );
}
