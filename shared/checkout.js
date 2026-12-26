// Browser state contains choices only. Pricing and checkout live on the server.
const $ = selector => document.querySelector(selector)
const { items, currency, slug, offline, name, location: address, hours, lead } = JSON.parse($("#catalog").textContent)
const money = amount => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount / 100)
const dialog = $("dialog")
const body = $("#body")
const status = $("output")
const storage = "trellis:" + slug + (offline ? ":demo:" : ":")
const retryStorage = storage + "retry"
let pending = false
let timer

function read(key) {
  try { return JSON.parse(sessionStorage.getItem(storage + key)) || [] } catch { return [] }
}
function remember(key, value) {
  try { sessionStorage.setItem(storage + key, JSON.stringify(value)) } catch { /* Keep this visit usable. */ }
}
const saved = new Set(read("saved"))
const findItem = line => items.find(item => item.id === line.productId && item.categoryId === line.categoryId)
const choices = (item, line) => line.modifiers.map(choice => item.groups.find(group => group.id === choice.groupId)
  ?.options.find(option => option.id === choice.productId)).filter(Boolean)
const cart = read("cart").filter(line => {
  const item = findItem(line)
  return item && !item.soldOut && choices(item, line).length === line.modifiers.length
})
function price(item, line) {
  const base = item.sizePricing.find(size => size.sizeName === line.sizeName)?.price ?? item.price
  return (base + choices(item, line).reduce((sum, extra) => sum + extra.price, 0)) * line.quantity
}

function notify(message) {
  clearTimeout(timer)
  status.textContent = message
  if (message) timer = setTimeout(() => { status.textContent = "" }, 5500)
}

function element(tag, text, parent, attrs = {}) {
  const node = document.createElement(tag)
  node.textContent = text
  Object.assign(node, attrs)
  parent.append(node)
  return node
}

function show(title, type = "") {
  $("#title").textContent = title
  dialog.className = type
  body.replaceChildren()
  notify("")
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  $("#close").focus({ preventScroll: true })
}
$("#close").onclick = () => dialog.close()
dialog.oncancel = event => { if (pending) event.preventDefault() }
dialog.onclick = event => {
  if (event.target !== dialog || pending) return
  const r = dialog.getBoundingClientRect()
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close()
}
dialog.onclose = clearItemLink
function clearItemLink() {
  if (location.hash.startsWith("#item-")) history.replaceState(null, "", location.pathname + location.search)
}

function updateCount() {
  remember("cart", cart)
  if (!$("#bag")) return
  const number = cart.reduce((sum, line) => sum + line.quantity, 0)
  $("#count").textContent = number
  $("#bag").ariaLabel = "Cart (" + number + ")"
}
updateCount()

function stepper(parent, title, number, min, onChange) {
  const group = element("div", "", parent, { className: "quantity" })
  const minus = element("button", "−", group, { type: "button", ariaLabel: "Decrease " + title })
  const count = element("span", number, group, { ariaLive: "polite" })
  const plus = element("button", "+", group, { type: "button", ariaLabel: "Increase " + title })
  function change(value) {
    count.textContent = number = value
    minus.disabled = value <= min
    plus.disabled = value >= 99
    onChange(value)
  }
  minus.disabled = number <= min
  plus.disabled = number >= 99
  minus.onclick = () => change(number - 1)
  plus.onclick = () => change(number + 1)
}

function customize(item, editing = null) {
  show(item.title, "detail")
  if (item.imageUrl) element("img", "", body, { className: "portrait", alt: item.title, src: item.imageUrl })
  if (item.subtitle) element("strong", item.subtitle, body)
  if (item.description) element("p", item.description, body)
  if (item.dimensions) element("small", item.dimensions, body)
  if (item.care) element("small", item.care, body)
  if (item.allergens?.length) element("small", "Contains " + item.allergens.join(", "), body)
  if (item.soldOut || !$("#bag")) {
    element("button", item.soldOut ? "Sold out" : "Pickup unavailable", body, { disabled: true, className: "primary" })
    return
  }
  const line = { productId: item.id, categoryId: item.categoryId, quantity: editing?.quantity ?? 1,
    sizeName: editing?.sizeName ?? item.sizePricing[0]?.sizeName, modifiers: editing?.modifiers.slice() ?? [] }
  const form = element("form", "", body)
  if (item.sizePricing.length) {
    const field = element("fieldset", "", form)
    element("legend", "Choose an option", field)
    for (const size of item.sizePricing) {
      const label = element("label", size.sizeName + " · " + money(size.price), field)
      element("input", "", label, { type: "radio", name: "size", value: size.sizeName,
        checked: line.sizeName === size.sizeName, onchange: () => { line.sizeName = size.sizeName; refresh() } })
    }
  }
  const fields = item.groups.map(group => {
    const field = element("fieldset", "", form)
    element("legend", group.title + (group.minSelections ? " *" : ""), field)
    const options = group.options.map(option => {
      const text = option.soldOut ? " · Sold out" : option.price ? " · +" + money(option.price) : ""
      const label = element("label", option.title + text, field)
      const input = element("input", "", label, { type: "checkbox", value: option.id, disabled: option.soldOut,
        checked: line.modifiers.some(m => m.groupId === group.id && m.productId === option.id) })
      input.onchange = () => {
        if (input.checked && group.maxSelections === 1) {
          for (const other of options) if (other !== input) other.checked = false
        }
        line.modifiers = fields.flatMap(({ group, options }) => options.filter(o => o.checked)
          .map(o => ({ groupId: group.id, productId: o.value })))
        refresh()
      }
      return input
    })
    return { group, options }
  })
  const actions = element("div", "", form, { className: "buy" })
  stepper(actions, item.title, line.quantity, 1, count => { line.quantity = count; refresh() })
  const submit = element("button", "", actions, { className: "primary" })
  function refresh() { submit.textContent = (editing ? "Update" : "Add to cart") + " · " + money(price(item, line)) }
  refresh()
  form.onsubmit = event => {
    event.preventDefault()
    for (const { group, options } of fields) {
      const count = options.filter(input => input.checked).length
      if (count < group.minSelections) return notify(`Choose at least ${group.minSelections} for ${group.title}.`)
      if (group.maxSelections && count > group.maxSelections) return notify(`Choose up to ${group.maxSelections} for ${group.title}.`)
    }
    if (editing) cart.splice(cart.indexOf(editing), 1, line)
    else cart.push(line)
    updateCount()
    showCart()
  }
}

function summary(title, amount, total = false) {
  const row = element("div", "", body, { className: total ? "summary total" : "summary" })
  element("span", title, row)
  element("span", money(amount), row)
}

function showCart() {
  clearItemLink()
  show("Your cart")
  if (!cart.length) {
    element("p", "Your cart is empty.", body)
    element("button", "Keep browsing", body, { className: "primary", onclick: () => dialog.close() })
    return
  }
  cart.forEach((line, index) => {
    const item = findItem(line)
    const row = element("div", "", body, { className: "line" })
    if (item.imageUrl) element("img", "", row, { src: item.imageUrl, alt: "" })
    const detail = element("div", "", row)
    element("strong", item.title, detail)
    const labels = [line.sizeName, ...choices(item, line).map(option => option.title)].filter(Boolean)
    if (labels.length) element("small", labels.join(" · "), detail)
    const controls = element("div", "", detail, { className: "controls" })
    stepper(controls, item.title, line.quantity, 0, quantity => {
      if (!quantity) cart.splice(index, 1)
      else line.quantity = quantity
      updateCount()
      showCart()
    })
    element("button", "Edit", controls, { className: "quiet", onclick: () => customize(item, line) })
    element("span", money(price(item, line)), row)
  })
  summary("Subtotal", cart.reduce((sum, line) => sum + price(findItem(line), line), 0), true)
  if (address) element("small", "Pickup · " + address, body)
  element("button", "Review pickup", body, { className: "primary", onclick: () => run(async () => review(await post("/quote", { cart }))) })
  element("button", "Continue shopping", body, { className: "quiet", onclick: () => dialog.close() })
}

async function post(path, payload) {
  // GitHub Pages has no API server. Only the static demo build uses this branch.
  if (offline && document.documentElement.dataset.demo) {
    const { demo } = await import("./demo.mjs")
    const { pickupDraft } = await import("./trellis.mjs")
    const client = demo(document.documentElement.dataset.demo)
    const draft = pickupDraft(await client.catalog(), payload.cart)
    return path === "/quote" ? client.quote(draft) : client.checkout(draft, undefined, payload.quote, payload.key)
  }
  const response = await fetch(path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.message || "Check your order and try again.")
  return data
}

async function run(action) {
  if (pending) return
  pending = true
  const controls = [...dialog.querySelectorAll("button:enabled, input:enabled")]
  controls.forEach(control => { control.disabled = true })
  try { await action() }
  catch (error) { notify(error.message) }
  finally {
    pending = false
    controls.forEach(control => { control.disabled = false })
  }
}

// Reuse an idempotency key for retries after a lost response, without storing contact data.
async function orderKey(customer) {
  const bytes = new TextEncoder().encode(JSON.stringify([cart, customer]))
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).join(".")
  const previous = JSON.parse(sessionStorage.getItem(retryStorage) || "null")
  if (previous?.hash === hash) return previous.key
  const key = crypto.randomUUID()
  sessionStorage.setItem(retryStorage, JSON.stringify({ hash, key }))
  return key
}

function review(quote) {
  if (quote.currency?.toUpperCase() !== currency.toUpperCase()) throw new Error("The currency changed. Reload the store.")
  show("Pickup")
  if (offline) element("div", "Demo checkout · No real payment", body, { className: "demo-label" })
  element("strong", name, body)
  if (address) element("p", address, body)
  if (hours) element("small", hours, body)
  if (quote.promisedAt) element("p", new Date(quote.promisedAt).toLocaleString(), body)
  else if (offline) element("small", "Preparation time · " + lead + " min", body)
  summary("Tax", quote.tax)
  summary("Total", quote.amount, true)
  const form = element("form", "", body)
  for (const [field, title, type, autocomplete, example] of [
    ["firstName", "First name", "text", "given-name", "Alex"], ["lastName", "Last name", "text", "family-name", "Lee"],
    ["email", "Email", "email", "email", "alex@example.test"], ["phone", "Phone", "tel", "tel", "503-555-0145"],
  ]) {
    const label = element("label", title, form, { className: "field" })
    element("input", "", label, { name: field, type, autocomplete: offline ? "off" : autocomplete, required: true,
      value: offline ? example : "", maxLength: type === "tel" ? 30 : type === "email" ? 254 : 80 })
  }
  element("button", offline ? "Place demo order · " + money(quote.amount) : "Continue to Trellis Pay", form, { className: "primary" })
  element("button", "Edit cart", form, { className: "quiet", type: "button", onclick: showCart })
  form.onsubmit = event => {
    event.preventDefault()
    const customer = Object.fromEntries(new FormData(form))
    run(async () => {
      const key = await orderKey(customer)
      const result = await post("/checkout", { cart, customer: offline ? undefined : customer, quote, key })
      sessionStorage.removeItem(retryStorage)
      if (offline && result.simulated) {
        show("Demo order confirmed")
        element("strong", "Pickup #" + result.orderNumber, body)
        element("p", "Thanks, " + customer.firstName + ". No payment was taken.", body)
        for (const line of cart) summary(line.quantity + " × " + findItem(line).title, price(findItem(line), line))
        summary("Tax", quote.tax)
        summary("Total", result.total, true)
        element("button", "Back to store", body, { className: "primary", onclick: () => dialog.close() })
      } else {
        show("Order total " + money(result.total))
        const pay = element("a", "Open Trellis Pay", body, { className: "primary", href: result.paymentUrl })
        if (quote.amount === result.total) pay.click()
      }
      cart.length = 0
      updateCount()
    })
  }
}

const articles = [...document.querySelectorAll("article[data-index]")]
const product = article => items[article.dataset.index]
function openItem(article) {
  const item = product(article)
  history.replaceState(null, "", "#item-" + encodeURIComponent(JSON.stringify([item.categoryId, item.id])))
  customize(item)
}
for (const article of articles) {
  const button = article.querySelector("[data-item]")
  if (button) button.onclick = () => openItem(article)
  const item = product(article)
  if (button && location.hash === "#item-" + encodeURIComponent(JSON.stringify([item.categoryId, item.id]))) openItem(article)
}
if ($("#bag")) $("#bag").onclick = showCart

const filters = [...document.querySelectorAll("[data-filter]")]
let category = ""
let favorites = false
const sort = $(".sort select")
const minPrice = item => item.sizePricing.length ? Math.min(...item.sizePricing.map(size => size.price)) : item.price
function refreshGrid() {
  filters.forEach(tab => { tab.ariaPressed = String(!favorites && tab.dataset.filter === category) })
  if ($("#saved")) $("#saved").ariaPressed = String(favorites)
  const order = [...articles]
  if (sort && ["high", "low"].includes(sort.value)) {
    order.sort((a, b) => (minPrice(product(a)) - minPrice(product(b))) * (sort.value === "low" ? 1 : -1))
  }
  for (const node of order) {
    const item = product(node)
    node.hidden = (favorites ? !saved.has(item.id) : category && item.categoryId !== category) || (sort?.value === "stock" && item.soldOut)
    $(".grid").append(node)
  }
  $("#empty").hidden = order.some(node => !node.hidden)
  $("#empty p").textContent = favorites ? "No saved pieces yet." : "No matches"
}
for (const tab of filters) tab.onclick = () => { favorites = false; category = tab.dataset.filter; refreshGrid() }
if (sort) sort.onchange = () => {
  $(".sort span").textContent = sort.value ? sort.selectedOptions[0].textContent : "Sort by"
  refreshGrid()
}
$("#reset").onclick = () => { if (sort) { sort.value = ""; sort.onchange() } filters[0].click() }
if ($("#saved")) $("#saved").onclick = () => {
  favorites = !favorites
  category = ""
  refreshGrid()
  $("#collection").scrollIntoView()
}
for (const button of document.querySelectorAll("[data-save]")) {
  const item = items[button.dataset.save]
  button.ariaPressed = String(saved.has(item.id))
  button.onclick = () => {
    if (saved.has(item.id)) saved.delete(item.id)
    else saved.add(item.id)
    button.ariaPressed = String(saved.has(item.id))
    remember("saved", [...saved])
    if (favorites) refreshGrid()
  }
}

$("#search").onclick = () => {
  show("Search")
  const input = element("input", "", body, { type: "search", placeholder: "Search products", ariaLabel: "Search products" })
  const results = element("div", "", body)
  input.oninput = () => {
    results.replaceChildren()
    for (const article of articles) {
      const item = product(article)
      if (![item.title, item.subtitle, item.description, item.category].join(" ").toLowerCase().includes(input.value.trim().toLowerCase())) continue
      const row = element("button", "", results, { className: "result", onclick: () => article.querySelector(".product").click() })
      if (item.imageUrl) element("img", "", row, { src: item.imageUrl, alt: "" })
      element("span", item.title, row)
      element("b", item.soldOut ? "Sold out" : money(minPrice(item)), row)
    }
    if (!results.children.length) element("p", "No matching products", results)
  }
  input.oninput()
  input.focus()
}
