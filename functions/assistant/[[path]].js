const UPSTREAM = "https://rpi4-server.tail881a3d.ts.net";

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const p = url.pathname;

  // Serve Flutter Web static assets directly from Cloudflare Pages CDN!
  // Proxy ONLY dynamic backend API, WebSocket relay, and Raspberry Pi Imager repo JSON to rpi4-server.
  const isBackendRoute =
    p.startsWith("/assistant/api/") ||
    p.startsWith("/assistant/ws/") ||
    p.startsWith("/assistant/repo/");

  if (!isBackendRoute) {
    // The app is only shown on the main address.
    if (url.hostname === "mechalight.net" || url.hostname === "www.mechalight.net") {
      return Response.redirect("https://mechalight.co.kr" + url.pathname + url.search, 302);
    }
    return context.next();
  }

  const target = UPSTREAM + url.pathname + url.search;

  if ((request.headers.get("Upgrade") || "").toLowerCase() === "websocket") {
    return fetch(target, request);
  }

  const reqHeaders = new Headers(request.headers);
  reqHeaders.delete("host");
  reqHeaders.delete("x-mecha-client-ip");
  const cfIp = (request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "")
    .split(",")[0]
    .trim();
  if (cfIp) {
    reqHeaders.set("X-Mecha-Client-IP", cfIp);
  }
  reqHeaders.set("X-Forwarded-Host", url.host);
  reqHeaders.set("X-Mecha-Host", url.host);
  reqHeaders.set("X-Forwarded-Proto", "https");

  const init = {
    method: request.method,
    headers: reqHeaders,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  const resp = await fetch(target, init);
  const resHeaders = new Headers(resp.headers);
  const loc = resHeaders.get("Location");
  if (loc && loc.startsWith(UPSTREAM)) {
    resHeaders.set("Location", url.origin + loc.slice(UPSTREAM.length));
  }
  return new Response(resp.body, {
    status: resp.status,
    statusText: resp.statusText,
    headers: resHeaders,
  });
}
