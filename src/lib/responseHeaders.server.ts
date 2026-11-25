export function protectDynamicResponse(response: Response, request: Request) {
  if (response.status === 101 || request.headers.has("upgrade")) return response;

  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  const html = headers.get("content-type")?.includes("text/html");
  if (html || request.headers.has("authorization") || request.headers.has("cookie") ||
      headers.has("set-cookie") || request.method !== "GET" ||
      !new URL(request.url).pathname.startsWith("/assets/")) {
    headers.set("Cache-Control", "private, no-store");
  }
  if (html) {
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    // Evaluate framing and inline hydration in staging before enforcing these directives.
    headers.append("Content-Security-Policy-Report-Only",
      "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; script-src 'self'");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
