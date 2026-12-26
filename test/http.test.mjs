import { createServer } from "node:http"
import { test } from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import { spawn } from "node:child_process"
import { randomUUID } from "node:crypto"

for (const [theme, name, categoryId, sizeName, amount] of [
  ["cafe", "Butterday", "menu:0", "Single", 475],
  ["market", "Loma", "menu:1", "Pair", 8385],
]) {
  test(name + " starts from a clean environment and completes isolated HTTP checkout", { timeout: 15000 }, async t => {
    const server = spawn(process.execPath, [theme + "/server.mjs"], { env: { PORT: "0" }, stdio: ["ignore", "pipe", "inherit"] })
    t.after(() => { server.kill() })
    const [ready] = await once(server.stdout, "data")
    const base = ready.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    const html = await (await fetch(base)).text()
    assert.ok(html.includes("<title>" + name + "</title>"))
    assert.ok(!html.includes("data-demo="))
    const paths = Array.from(html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g), match => match[1])
    assert.equal(paths.filter(path => path.endsWith(".webp")).length, 11)
    for (const path of paths) {
      const response = await fetch(new URL(path, base))
      assert.ok(response.ok, path)
      await response.arrayBuffer()
    }
    const post = (endpoint, body) => fetch(base + endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const cart = [{ productId: "0", categoryId, quantity: 1, sizeName, price: 1 }]
    const quote = await (await post("/quote", { cart })).json()
    assert.equal(quote.amount, amount)
    const key = randomUUID()
    assert.equal((await post("/checkout", { cart, quote: { amount: 1 }, key })).status, 409)
    const result = await (await post("/checkout", { cart, quote, key })).json()
    assert.equal(result.simulated, true)
    assert.equal(result.total, amount)
    assert.equal(result.paymentUrl, undefined)
  })
}

// Exercise the real server entry points and HTTP adapter with a synthetic Trellis API.
// This catches failures that a unit test of the fetch wrapper alone would miss.

for (const theme of ["cafe", "market"]) {
  test(theme + " connected mode resolves a merchant and hands a priced pickup to Trellis Pay", { timeout: 15000 }, async t => {
    const calls = []
    const promisedAt = "2030-02-03T16:30:00Z"
    const feeQuote = "a".repeat(64)
    const slug = "morning-glory"
    const api = createServer(async (req, res) => {
      let json = ""
      for await (const chunk of req) json += chunk
      calls.push({ path: req.url, method: req.method, key: req.headers["idempotency-key"], body: json && JSON.parse(json) })
      const send = body => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body))
      if (req.url.endsWith("resolve?host=" + slug)) return send({
        site: { slug, name: "Morning Glory", currency: "USD", fulfillmentModes: ["takeout"], paymentOptions: ["online"],
          onlineOrdering: { acceptingOrders: true, asapOpen: true, takeoutLeadTimeHours: 0 } },
        brand: { bannerUrl: "https://assets.example.test/header.webp" },
        categories: [{ id: "spring:flowers", title: "Flowers", menuId: "spring", menuGroupId: "flowers",
          productIds: ["bunch"], productPrices: { bunch: 1200 } }],
        products: [{ id: "bunch", title: "Tulips", price: 1500, sizePricing: [], modifierGroupIds: [], soldOut: false }],
        modifierGroups: [],
      })
      if (req.url.endsWith("/preflight")) return send({ amount: 2580, tax: 180, currency: "usd", promisedAt, feeSummary: { quote: feeQuote } })
      if (req.url.endsWith("/orders")) return send({ total: 2580, paymentUrl: "https://pay.example.test/pay/demo.signature" })
      res.writeHead(404).end()
    })
    api.listen(0, "127.0.0.1")
    t.after(() => api.close())
    await once(api, "listening")
    const server = spawn(process.execPath, [theme + "/server.mjs"], {
      env: { PORT: "0", TRELLIS_SLUG: slug, TRELLIS_API_URL: "http://127.0.0.1:" + api.address().port,
        TRELLIS_PAY_ORIGIN: "https://pay.example.test" }, stdio: ["ignore", "pipe", "inherit"],
    })
    t.after(() => server.kill())
    const [ready] = await once(server.stdout, "data")
    const base = ready.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]
    const page = await (await fetch(base)).text()
    assert.match(page, /Morning Glory/)
    assert.match(page, /Tulips/)
    assert.match(page, /\$12</)
    assert.doesNotMatch(page, /Butterday|Loma|Demo store|\/images\/studio/)
    const cart = [{ productId: "bunch", categoryId: "spring:flowers", quantity: 2, price: 0 }]
    const post = async (path, payload) => {
      const response = await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
      assert.equal(response.status, 200)
      return response.json()
    }
    const quote = await post("/quote", { cart })
    const customer = { firstName: "Test", lastName: "Customer", email: "test@example.test", phone: "5035550145" }
    const key = randomUUID()
    const result = await post("/checkout", { cart, customer, quote, key })
    assert.deepEqual(result, { total: 2580, paymentUrl: "https://pay.example.test/pay/demo.signature" })
    const draft = { fulfillmentMode: "takeout", paymentOption: "online",
      lineItems: [{ productId: "bunch", menuId: "spring", menuGroupId: "flowers", quantity: 2, modifiers: [] }] }
    const root = "/storefront/v1/sites/"
    assert.deepEqual(calls, [
      { method: "GET", path: root + "resolve?host=" + slug, key: undefined, body: "" },
      { method: "POST", path: root + slug + "/express-checkout/preflight", key: undefined, body: draft },
      { method: "POST", path: root + slug + "/orders", key, body: { ...draft, customer, pickupEstimateAt: promisedAt, feeQuote } },
    ])
  })
}
