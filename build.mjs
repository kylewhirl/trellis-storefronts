// Build only the two fictional sites. Never read the server environment.
import { mkdir, copyFile, writeFile, readFile } from "node:fs/promises"
import { demo } from "./shared/demo.mjs"
import { render as butterday } from "./cafe/store.mjs"
import { render as loma } from "./market/store.mjs"

for (const [theme, name, render] of [["cafe", "butterday", butterday], ["market", "loma", loma]]) {
  const out = "dist/" + name + "/"
  await mkdir(out + "images", { recursive: true })
  const data = await demo(theme).catalog()
  const html = render(data, true).replace('<html lang="en"', '<html lang="en" data-demo="' + theme + '"')
  await writeFile(out + "index.html", html)
  for (const file of ["store.css", "checkout.js", "demo.mjs", "trellis.mjs"]) await copyFile("shared/" + file, out + file)
  for (const image of [data.brand.bannerUrl, "/images/studio.webp", ...data.products.map(p => p.imageUrl).filter(Boolean)]) {
    await copyFile(theme + image, out + image.slice(1))
  }
  await copyFile(theme + "/theme.css", out + "theme.css")
  for (const font of ["dm-sans", "fraunces", "instrument-normal", "instrument-italic"]) {
    await copyFile("shared/fonts/" + font + ".woff2", out + font + ".woff2")
  }
}
const licenses = await Promise.all(["dm-sans", "fraunces", "instrument-serif"].map(font => readFile("shared/fonts/" + font + "-LICENSE.txt", "utf8")))
await writeFile("dist/fonts.txt", licenses.join("\n"))
await copyFile("LICENSE", "dist/LICENSE.txt")
await copyFile("index.html", "dist/index.html")
