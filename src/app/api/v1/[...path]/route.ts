import { proxyToBackend } from "@/lib/proxy/api-proxy";

// Read BACKEND_INTERNAL_URL and PROXY_SHARED_SECRET at request time, never at build time.
export const dynamic = "force-dynamic";

export const GET = proxyToBackend;
export const POST = proxyToBackend;
export const PUT = proxyToBackend;
export const PATCH = proxyToBackend;
export const DELETE = proxyToBackend;
export const HEAD = proxyToBackend;
export const OPTIONS = proxyToBackend;
