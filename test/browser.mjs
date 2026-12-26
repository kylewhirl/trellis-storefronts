// Check the exact static artifact deployed by CI, mounted below a subpath.
import { webkit } from "playwright"
import { test } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { readFile } from "node:fs/promises"
import { once } from "node:events"

test("public demos", async t => {
  const types = { html: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", webp: "image/webp", woff2: "font/woff2" }
  const server = createServer(async (req, res) => {
    const path = req.url.match(/^\/preview\/([\w./-]*)$/)?.[1]
    if (path == null || path.includes("..")) return res.writeHead(404).end()
    const file = !path || path.endsWith("/") ? path + "index.html" : path
    try {
      const body = await readFile("dist/" + file)
      res.writeHead(200, { "Content-Type": types[file.split(".").at(-1)] }).end(body)
    } catch { res.writeHead(404).end() }
  })
  server.listen(0, "127.0.0.1")
  t.after(() => server.close())
  await once(server, "listening")
  const base = "http://127.0.0.1:" + server.address().port + "/preview/"
  const browser = await webkit.launch()
  t.after(() => browser.close())
  for (const name of ["Butterday", "Loma"]) for (const width of [390, 1280]) {
    await t.test(name + " at " + width, { timeout: 30000 }, async sub => {
      const page = await browser.newPage({ viewport: { width, height: 860 }, hasTouch: true, reducedMotion: "reduce" })
      sub.after(() => page.close())
      page.setDefaultTimeout(5000)
      const errors = []
      page.on("pageerror", error => errors.push(error.message))
      page.on("response", r => { if (!r.ok()) errors.push(r.url()) })
      await page.route("**/*", route => {
        if (route.request().url().startsWith(base) && route.request().method() === "GET") return route.continue()
        errors.push("Unexpected request " + route.request().url())
        return route.abort()
      })
      await page.goto(base)
      await page.getByRole("link", { name: new RegExp(name) }).click()
      await page.waitForURL(base + name.toLowerCase() + "/")
      assert.equal(await page.title(), name)
      await page.evaluate(() => Promise.all(Array.from(document.images, image => {
        image.loading = "eager"
        return image.decode()
      })))
      assert.equal(await page.locator("article").count(), 9)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      const tap = selector => page.locator(selector).first().tap({ position: { x: 7, y: 9 } })
      await tap(".cta")
      await tap(".tabs button:nth-child(2)")
      assert.equal(await page.locator("article:visible").count(), name === "Loma" ? 4 : 3)
      await tap(".tabs button")
      if (name === "Loma") {
        await tap(".save")
        await tap("#saved")
        assert.equal(await page.locator("article:visible").count(), 1)
        await tap("#saved")
      }
      await tap("#search")
      await page.locator("input[type=search]").fill(name === "Loma" ? "Dune mug" : "Cappuccino")
      await tap(".result")
      await tap("fieldset:first-of-type label:last-of-type")
      await tap("fieldset:nth-of-type(2) label")
      await tap("dialog .primary")
      await tap(".quantity button:last-child")
      await tap(".controls .quiet")
      await tap("dialog .primary")
      await tap("#close")
      await page.reload()
      await page.getByRole("button", { name: "Cart (2)" }).click()
      await tap("dialog .primary")
      await page.getByText("Demo checkout · No real payment").waitFor()
      const total = name === "Loma" ? "$180.60" : "$12.00"
      assert.ok((await page.locator("form .primary").innerText()).includes(total))
      await tap("form .primary")
      await page.getByText("Demo order confirmed").waitFor()
      assert.ok((await page.locator(".total").innerText()).includes(total))
      await tap("#close")
      assert.equal(await page.locator("#count").innerText(), "0")
      assert.deepEqual(errors, [])
    })
  }
})
