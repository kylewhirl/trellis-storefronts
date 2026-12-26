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
