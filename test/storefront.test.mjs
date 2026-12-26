import { test } from "node:test"
import assert from "node:assert/strict"
import { access } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { catalogItems, pickupDraft, storefront } from "../shared/trellis.mjs"
import { demo } from "../shared/demo.mjs"
import { html, page } from "../shared/view.mjs"

const line = { categoryId: "menu:2", productId: "6", quantity: 2, sizeName: "8 oz",
  modifiers: [{ groupId: "milk", productId: "oat" }] }

test("catalog honors menu placements and keeps modifier products off the shelf", async () => {
  const data = await demo("cafe").catalog()
  data.categories.push({ id: "other", menuId: "other", title: "Takeaway", productIds: ["6"],
    productPrices: { 6: 620 }, groupPricedProductIds: ["6"], groupSizePricing: [{ sizeName: "Cup", price: 610 }] })
  const items = catalogItems(data)
  assert.equal(items.length, 10)
  assert.equal(items.at(-1).price, 620)
  assert.equal(items.at(-1).sizePricing[0].price, 610)
  assert.throws(() => pickupDraft(data, [{ ...line, categoryId: "other" }]))
  assert.equal(items[6].sizePricing[0].price, 475)
  assert.ok(!items.some(item => item.id === "oat"))
})

test("invalid carts and unavailable storefronts fail before checkout", async () => {
  const data = await demo("cafe").catalog()
  for (const change of [{ quantity: 0 }, { quantity: 100 }, { productId: "oat" }, { sizeName: "free" },
    { categoryId: "unknown" }, { modifiers: [...line.modifiers, ...line.modifiers] }]) {
    assert.throws(() => pickupDraft(data, [{ ...line, ...change }]))
  }
  data.products[6].soldOut = true
  assert.throws(() => pickupDraft(data, [line]))
  data.products[6].soldOut = false
  data.site.onlineOrdering.acceptingOrders = false
  assert.throws(() => pickupDraft(data, [line]))
  data.site.onlineOrdering.acceptingOrders = true
  data.site.paymentOptions = ["pay_at_restaurant"]
  assert.throws(() => pickupDraft(data, [line]))
})

test("preflight, retry and hosted payment use the server's menu, payment origin and amounts", async () => {
  const data = await demo("cafe").catalog()
  const calls = []
  let paymentUrl = "https://pay.example.test/pay/test.signature"
  const client = storefront({ api: "https://api.example.test", paymentOrigin: "https://pay.example.test", slug: data.site.slug,
    request: async (url, init) => {
      calls.push({ url: url.href, headers: init.headers, body: init.body && JSON.parse(init.body) })
      if (url.pathname.endsWith("/resolve")) return Response.json(data)
      if (url.pathname.endsWith("/preflight")) return Response.json({ amount: 1100, currency: "usd", tax: 0 })
      return Response.json({ total: 1100, paymentUrl })
    } })
  const draft = pickupDraft(await client.catalog(), [{ ...line, price: 0, menuId: "spoofed" }])
  const quote = await client.quote(draft)
  const key = randomUUID()
  const checkout = () => client.checkout(draft, { firstName: "Test", other: "omit" }, quote, key)
  assert.deepEqual(await checkout(), { total: 1100, paymentUrl })
  await checkout()
  assert.deepEqual(calls[2], calls[3])
  assert.equal(calls[0].url, "https://api.example.test/storefront/v1/sites/resolve?host=demo-cafe")
  assert.match(calls[1].url, /demo-cafe\/express-checkout\/preflight$/)
  assert.match(calls[2].url, /demo-cafe\/orders$/)
  assert.equal(calls[2].headers["idempotency-key"], key)
  assert.deepEqual(calls[2].body, { customer: { firstName: "Test" }, fulfillmentMode: "pickup", paymentOption: "online",
    lineItems: [{ productId: "6", quantity: 2, sizeName: "8 oz", menuId: "menu", menuGroupId: "2",
      modifiers: [{ productId: "oat", groupId: "milk", quantity: 1 }] }] })
  paymentUrl = "https://elsewhere.example.test/pay/test.signature"
  await assert.rejects(checkout, /destination/)
})

test("catalog text cannot break out of the page or its JSON block", async () => {
  const data = await demo("market").catalog()
  data.site.name = data.products[0].title = "</script><script>alert(1)</script>"
  assert.doesNotMatch(page(data, true, () => html(data.products[0].title)), /<script>alert/)
})

for (const theme of ["cafe", "market"]) {
  test(theme + " has a complete local photo catalog and enforces availability", async () => {
    const data = await demo(theme).catalog()
    const items = catalogItems(data)
    assert.equal(items.length, 9)
    assert.equal(new Set(items.map(item => item.imageUrl)).size, items.length)
    for (const path of [data.brand.bannerUrl, "/images/studio.webp", ...items.map(item => item.imageUrl)]) {
      await access(new URL("../" + theme + path, import.meta.url))
    }
    const unavailable = items.find(item => item.soldOut)
    assert.throws(() => pickupDraft(data, [{ productId: unavailable.id, categoryId: unavailable.categoryId, quantity: 1, modifiers: [] }]))
  })
}

test("Butterday totals two oat cappuccinos and a box of four croissants", async () => {
  const store = demo("cafe")
  const cart = [line, { categoryId: "menu:0", productId: "0", quantity: 1, sizeName: "Box of four", modifiers: [] }]
  const draft = pickupDraft(await store.catalog(), cart)
  assert.deepEqual(await store.quote(draft), { amount: 2850, tax: 0, currency: "usd" })
})

test("Loma quotes a wrapped pair, rejects stale totals and simulates checkout locally", async () => {
  const store = demo("market")
  const draft = pickupDraft(await store.catalog(), [{ categoryId: "menu:1", productId: "0", quantity: 1,
    sizeName: "Pair", modifiers: [{ groupId: "wrap", productId: "gift" }] }])
  const quote = await store.quote(draft)
  assert.deepEqual(quote, { amount: 9030, tax: 630, currency: "usd" })
  const key = randomUUID()
  await assert.rejects(store.checkout(draft, undefined, { ...quote, amount: 4200 }, key), /updated total/)
  assert.deepEqual(await store.checkout(draft, undefined, quote, key),
    { orderNumber: key.slice(0, 6).toUpperCase(), total: 9030, simulated: true })
})
