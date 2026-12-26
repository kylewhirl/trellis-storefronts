import { createServer } from "node:http"
import { readFile } from "node:fs/promises"
import { pickupDraft, StoreError, storefront } from "./trellis.mjs"
import { demo } from "./demo.mjs"

export function serve(render, theme) {
  const { TRELLIS_SLUG: slug, TRELLIS_API_URL: api, TRELLIS_PAY_ORIGIN: paymentOrigin } = process.env
  if ((slug || api || paymentOrigin) && !(slug && api && paymentOrigin)) {
    throw new Error("Set TRELLIS_SLUG, TRELLIS_API_URL and TRELLIS_PAY_ORIGIN together.")
  }
  const client = slug ? storefront({ api, slug, paymentOrigin }) : demo(theme)
  const assets = new Map([
    ["/store.css", ["text/css", "./store.css"]],
    ["/checkout.js", ["text/javascript", "./checkout.js"]],
    ["/theme.css", ["text/css", "../" + theme + "/theme.css"]],
  ])
  for (const font of ["dm-sans", "instrument-normal", "instrument-italic", "fraunces"]) {
    assets.set("/" + font + ".woff2", ["font/woff2", "./fonts/" + font + ".woff2"])
  }
  if (!slug) {
    for (const name of ["cover", "studio", ...Array.from({ length: 9 }, (_, i) => i)]) {
      assets.set("/images/" + name + ".webp", ["image/webp", "../" + theme + "/images/" + name + ".webp"])
    }
  }
  let cached, expires = 0
  function catalog() {
    if (Date.now() >= expires) {
      expires = Date.now() + 60_000
      cached = client.catalog().catch(error => { expires = 0; throw error })
    }
    return cached
  }

  const server = createServer(async (req, res) => {
    function send(status, type, body) {
      res.writeHead(status, {
        "content-type": type.startsWith("text/") ? type + "; charset=utf-8" : type,
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
        "content-security-policy": "default-src 'self'; img-src 'self' https:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      })
      res.end(body)
    }
    try {
      if (req.method === "GET") {
        const asset = assets.get(req.url)
        if (asset) return send(200, asset[0], await readFile(new URL(asset[1], import.meta.url)))
        if (req.url.split("?")[0] === "/") return send(200, "text/html", render(await catalog(), !slug))
      }
      if (req.method !== "POST" || !["/quote", "/checkout"].includes(req.url)) return send(404, "text/plain", "Not found")
      if (req.headers["content-type"] !== "application/json" ||
          (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")) {
        return send(403, "text/plain", "Invalid request")
      }
      let text = ""
      req.setEncoding("utf8")
      for await (const chunk of req) {
        text += chunk
        if (text.length > 64000) throw new StoreError(413, "Your cart is too large.")
      }
      const { cart, customer, quote, key } = JSON.parse(text)
      const draft = pickupDraft(await catalog(), cart)
      const result = req.url === "/quote" ? await client.quote(draft)
        : await client.checkout(draft, customer, quote, key)
      send(200, "application/json", JSON.stringify(result))
    } catch (error) {
      const known = error instanceof StoreError
      const message = known ? error.message : "Unable to connect to the store. Please try again."
      send(known ? error.status : 502, req.method === "GET" ? "text/plain" : "application/json",
        req.method === "GET" ? message : JSON.stringify({ message }))
    }
  })
  server.listen(Number(process.env.PORT ?? (theme === "market" ? 3175 : 3174)), "127.0.0.1", () => {
    console.log(`${theme} · ${slug || "offline demo"} · http://127.0.0.1:${server.address().port}`)
  })
  return server
}
