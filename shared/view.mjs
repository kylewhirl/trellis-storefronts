import { catalogItems, pickupMode, scheduledItem } from "./trellis.mjs"

export const html = value => String(value ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c])

export function photo(url) {
  if (typeof url === "string" && (/^https:\/\//i.test(url) || /^\/images\/(cover|studio|[0-8])\.webp$/.test(url))) return url
}

const paths = {
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  bag: '<path d="M4 7h16l1 14H3L4 7ZM8 9V6a4 4 0 1 1 8 0v3"/>',
  heart: '<path d="M20.5 5.5A5.5 5.5 0 0 0 12 6a5.5 5.5 0 0 0-8.5-.5C.3 9 3 13 5 15l7 6 7-6c2-2 4.7-6 1.5-9.5Z"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  down: '<path d="M12 3v17m-7-7 7 7 7-7"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
}
export const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`

export function page(data, offline, render) {
  const { site, brand } = data
  const items = catalogItems(data).map(item => ({ ...item, imageUrl: offline ? "." + photo(item.imageUrl) : photo(item.imageUrl) }))
  const mode = pickupMode(site)
  const name = html(site.name)
  const money = cents => new Intl.NumberFormat("en-US", { style: "currency", currency: site.currency,
    minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)
  const orderUrl = "https://order.trellispos.com/" + encodeURIComponent(site.slug)
  const address = site.location?.address
  const location = address && [address.line1, address.line2, address.city, address.region, address.postalCode].filter(Boolean).join(", ")
  const groups = data.categories.filter(group => items.some(item => item.categoryId === group.id))
  const search = `<button id="search" aria-label="Search">${icon("search")}</button>`
  const bag = mode ? `<button id="bag" aria-label="Cart" aria-haspopup="dialog">${icon("bag")}<span>Cart</span><b id="count">0</b></button>`
    : `<a href="${orderUrl}">Ordering options</a>`
  const logo = photo(brand.logoUrl) ? `<img src="${html(brand.logoUrl)}" alt="${name}">` : name
  const banner = photo(brand.bannerUrl) ? `<img class="cover" src="${offline ? "." : ""}${html(brand.bannerUrl)}" fetchpriority="high" alt="">` : ""
  const tabs = all => `<div class="tabs" role="group" aria-label="Categories">
    <button data-filter="" aria-pressed="true">${all}</button>
    ${groups.map(group => `<button data-filter="${html(group.id)}" aria-pressed="false">${html(group.title)}</button>`).join("")}
  </div>`

  function product(item, save = false) {
    const index = items.indexOf(item)
    const link = orderUrl + "?" + new URLSearchParams({ item: item.id, category: item.categoryId })
    const repeats = item.groups.some(group => group.minSelections > group.options.filter(o => !o.soldOut).length)
    const external = !offline && !item.soldOut && (!mode || scheduledItem(item) || repeats)
    const price = item.sizePricing.length ? Math.min(...item.sizePricing.map(size => size.price)) : item.price
    const badge = item.soldOut ? "Sold out" : item.badge
    const content = `
      ${item.imageUrl ? `<span class="visual"><img src="${html(item.imageUrl)}" alt="" loading="lazy">
        ${badge ? `<span class="badge">${html(badge)}</span>` : ""}</span>` : ""}
      <span class="caption"><strong>${html(item.title)}</strong>
        <span class="price">${!item.imageUrl && item.soldOut ? "Sold out" : money(price)}</span>
        <small>${html(item.subtitle ?? item.description)}</small>
      </span>`
    return `<article data-index="${index}">
      ${external ? `<a class="product" href="${html(link)}">${content}</a>`
        : `<button class="product" data-item="${index}" aria-haspopup="dialog">${content}</button>`}
      ${save ? `<button class="save" data-save="${index}" aria-label="Save ${html(item.title)}" aria-pressed="false">${icon("heart")}</button>` : ""}
    </article>`
  }

  const grid = (pieces, save = false) => `<div class="grid">${pieces.map(item => product(item, save)).join("")}</div>
    <div id="empty" hidden><p>No matches</p><button id="reset">Show all</button></div>`
  const brandInfo = [site.name, location, site.pickupHours].filter(Boolean)
  return `<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${name}</title><link rel="stylesheet" href="./store.css"><link rel="stylesheet" href="./theme.css">
    <script type="module" src="./checkout.js"></script></head>
    <body>
    ${site.announcement ? `<div class="notice">${html(site.announcement)}</div>` : ""}
    ${render({ grid, tabs, items, name, logo, search, bag, banner, location: html(location) })}
    <footer><a href="./" class="brand">${logo}</a><div>${brandInfo.slice(1).map(html).join("<br>")}</div>
    <small>${offline ? "Demo store · " : ""}Powered by Trellis</small></footer>
    <dialog aria-labelledby="title"><div class="panel">
    <button id="close" aria-label="Close">${icon("close")}</button>
    <h2 id="title"></h2><div id="body"></div><output role="status"></output></div></dialog>
    <script type="application/json" id="catalog">${JSON.stringify({ items, currency: site.currency, slug: site.slug,
      offline, location, hours: site.pickupHours, lead: site.onlineOrdering?.takeoutQuoteMinutes, name: site.name }).replaceAll("<", "\\u003c")}</script>
    </body></html>`
}
