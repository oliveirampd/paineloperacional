import assert from "node:assert/strict";
import test from "node:test";
import { rejectUnauthorizedCron } from "../src/lib/cronAuthorization.server.ts";
import { protectDynamicResponse } from "../src/lib/responseHeaders.server.ts";

const url = "https://painel.example/tv";
test("cron accepts the two current credentials on GET and POST and fails closed", () => {
  const secret = "synthetic-scheduler";
  for (const method of ["GET", "POST"]) {
    for (const headers of [{ "X-Cron-Secret": secret }, { Authorization: "Bearer " + secret }]) {
      assert.equal(rejectUnauthorizedCron(new Request(url, { method, headers }), secret), null);
    }
    for (const headers of [{}, { "X-Scheduler": "trusted" }, { "X-Cron-Secret": "wrong" }]) {
      assert.equal(rejectUnauthorizedCron(new Request(url, { method, headers }), secret).status, 401);
    }
  }
  assert.equal(rejectUnauthorizedCron(new Request(url), undefined).status, 503);
});

test("HTML carries report-only CSP and preserves body, cookie and status", async () => {
  const result = protectDynamicResponse(new Response("fixture", {
    status: 503, headers: { "content-type": "text/html", "set-cookie": "fixture=1" },
  }), new Request(url));
  assert.equal(result.status, 503);
  assert.equal(await result.text(), "fixture");
  assert.equal(result.headers.get("set-cookie"), "fixture=1");
  assert.equal(result.headers.get("cache-control"), "private, no-store");
  assert.equal(result.headers.get("x-content-type-options"), "nosniff");
  assert.match(result.headers.get("content-security-policy-report-only"), /frame-ancestors/);
  assert.equal(result.headers.get("content-security-policy"), null);
});

test("versioned assets preserve caching and operational responses forbid shared storage", () => {
  for (const [path, init, expected] of [
    ["/assets/sample.js", {}, "immutable"],
    ["/assets/sample.js", { headers: { authorization: "Bearer synthetic" } }, "private, no-store"],
    ["/api/public/sync-health", {}, "private, no-store"],
    ["/_serverFn/test", { method: "POST" }, "private, no-store"],
  ]) {
    const result = protectDynamicResponse(new Response(null, { headers: { "cache-control": "immutable" } }),
      new Request(new URL(path, url), init));
    assert.equal(result.headers.get("cache-control"), expected);
  }
});
