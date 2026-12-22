/* LE OSINT Framework: optional container tracking connection (Cloudflare Worker, free plan is enough).
   Why: shipping lines only give tracking data to programs that hold a key, and a key must never be put in a public web page.
   This worker keeps the keys, asks the shipping line, and passes the movements to the "Track a container" page.
   It stores and logs nothing. See README.md in this folder for the steps.

   Settings > Variables and Secrets (type "Secret"):
     ACCESS_CODE                 required: a long code of your own. Officers enter it once in the tool.
     HLAG_CLIENT_ID, HLAG_CLIENT_SECRET   Hapag-Lloyd API portal (Track & Trace)
     CMA_KEY                     CMA CGM API portal (Track and Trace, public connection)
   Optional variables, if a shipping line changes its address: HLAG_URL, CMA_URL
   Optional variable ALLOWED_ORIGIN, e.g. https://glretief-ux.github.io (the offline file then no longer works with it) */
const CARRIERS = {
  hlag: {
    ready: (e) => e.HLAG_CLIENT_ID && e.HLAG_CLIENT_SECRET,
    url: (e) => e.HLAG_URL || "https://api.hlag.com/hlag/external/v2/events/",
    headers: (e) => ({ "X-IBM-Client-Id": e.HLAG_CLIENT_ID, "X-IBM-Client-Secret": e.HLAG_CLIENT_SECRET })
  },
  cma: {
    ready: (e) => e.CMA_KEY,
    url: (e) => e.CMA_URL || "https://apis.cma-cgm.net/operation/trackandtrace/v1/events",
    headers: (e) => ({ KeyId: e.CMA_KEY })
  }
};

async function same(a, b) { // compares without revealing how much of the code was right
  const h = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = [await h(a), await h(b)];
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

export default {
  async fetch(request, env) {
    const cors = { "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "X-Access-Code", "Access-Control-Max-Age": "86400", "Vary": "Origin" };
    const say = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return say(405, { error: "method not allowed" });
    if (!env.ACCESS_CODE) return say(500, { error: "ACCESS_CODE is not set in the worker" });
    if (!(await same(request.headers.get("X-Access-Code") || "", env.ACCESS_CODE))) return say(401, { error: "access code refused" });

    const u = new URL(request.url);
    if (u.pathname !== "/events") return say(404, { error: "not found" });
    const id = u.searchParams.get("carrier") || "", c = Object.hasOwn(CARRIERS, id) ? CARRIERS[id] : null, num = (u.searchParams.get("number") || "").toUpperCase();
    if (!c) return say(400, { error: "unknown shipping line" });
    if (!/^[A-Z0-9]{6,20}$/.test(num)) return say(400, { error: "not a container or bill of lading number" });
    if (!c.ready(env)) return say(501, { error: "no key for this shipping line in the worker" });

    const q = new URL(c.url(env));
    q.searchParams.set(/^[A-Z]{3}[UJZ]\d{7}$/.test(num) ? "equipmentReference" : "transportDocumentReference", num);
    try {
      const r = await fetch(q, { headers: { Accept: "application/json", ...c.headers(env) }, signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return say(404, { error: "no movements found" });
      if (!r.ok) return say(502, { error: "shipping line answered " + r.status });
      return new Response(r.body, { status: 200, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
    } catch (e) { return say(502, { error: "shipping line not reachable" }); }
  }
};
