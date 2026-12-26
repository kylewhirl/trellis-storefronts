// Server-only client for one published site. No merchant or processor keys.
export function storefront({ api, slug, paymentOrigin, request = fetch }) {
  if (typeof slug !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error("Invalid storefront slug")
  const base = new URL("/storefront/v1/sites/", api)
  const payments = new URL(paymentOrigin)
  for (const url of [base, payments]) {
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) {
      throw new Error("Use HTTPS outside local development")
    }
  }

  async function call(path, body, key) {
    const response = await request(new URL(path, base), {
      method: body ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        "content-type": "application/json",
        ...(key && { "idempotency-key": key }),
      },
      body: body && JSON.stringify(body),
    })
    if (!response.ok) {
      const error = await response.json().catch(() => null)
      throw new StoreError(response.status, response.status === 409
        ? error?.message || "The order changed. Review your cart."
        : "The store could not complete your request. Please try again.")
    }
    return response.json()
  }

  return {
    async catalog() {
      const data = await call("resolve?host=" + encodeURIComponent(slug))
      if (data.site.slug !== slug) throw new Error("Unexpected storefront")
      return data
    },
    async quote(draft) {
      const { amount, tax, currency, promisedAt, feeSummary } = await call(slug + "/express-checkout/preflight", draft)
      return { amount, tax, currency, promisedAt, feeQuote: feeSummary?.quote }
    },
    async checkout(draft, customer, quote, key) {
      if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(key)) throw new StoreError(400, "Missing checkout key")
      const { firstName, lastName, email, phone } = customer
      const order = await call(slug + "/orders", {
        ...draft, customer: { firstName, lastName, email, phone },
        pickupEstimateAt: quote.promisedAt, feeQuote: quote.feeQuote,
      }, key)
      // Order creation is not payment confirmation. The signed URL opens Trellis Pay.
      const url = new URL(order.paymentUrl)
      if (url.origin !== payments.origin || url.username || url.password || !/^\/pay\/[\w.-]+$/.test(url.pathname)) {
        throw new Error("Unexpected payment destination")
      }
      return { paymentUrl: url.href, total: order.total }
    },
  }
}

export class StoreError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Only category placements are sellable. The products array also holds modifiers.
export function catalogItems({ products, categories, modifierGroups }) {
  const byId = new Map(products.map(product => [product.id, product]))
  const groups = new Map(modifierGroups.map(group => [group.id, group]))
  return categories.flatMap(category => category.productIds.flatMap(id => {
    const product = byId.get(id)
    if (!product) return []
    const sizes = category.groupPricedProductIds?.includes(id)
      ? category.groupSizePricing ?? product.sizePricing : product.sizePricing
    return [{
      ...product,
      category: category.title, categoryId: category.id,
      menuId: category.menuId, menuGroupId: category.menuGroupId,
      price: category.productPrices?.[id] ?? product.price,
      sizePricing: sizes,
      groups: product.modifierGroupIds.map(groupId => {
        const group = groups.get(groupId)
        return { ...group, options: group.modifierProductIds.map(option => byId.get(option)).filter(Boolean) }
      }),
    }]
  }))
}

export function pickupMode(site) {
  const ordering = site.onlineOrdering
  if (!ordering?.acceptingOrders || !ordering.asapOpen || ordering.takeoutLeadTimeHours > 0 ||
      !site.paymentOptions.includes("online")) return
  return site.fulfillmentModes.find(mode => mode === "pickup" || mode === "takeout")
}

export function scheduledItem(item) {
  return Boolean(item.orderingRules?.minimumLeadHours || item.orderingRules?.preorder)
}

// Build requests from current public IDs, never client prices, totals or payment options.
export function pickupDraft(data, cart) {
  const fulfillmentMode = pickupMode(data.site)
  if (!fulfillmentMode) throw new StoreError(409, "Online pickup is unavailable.")
  if (!Array.isArray(cart) || !cart.length || cart.length > 100) throw new StoreError(400, "Check your cart.")
  const items = catalogItems(data)
  const lineItems = cart.map(({ categoryId, productId, sizeName, quantity, modifiers = [] }) => {
    const item = items.find(entry => entry.categoryId === categoryId && entry.id === productId)
    if (!item || item.soldOut || scheduledItem(item) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99 ||
        (item.sizePricing.length ? !item.sizePricing.some(size => size.sizeName === sizeName) : sizeName != null)) {
      throw new StoreError(409, "An item changed. Review your cart.")
    }
    if (!Array.isArray(modifiers) || modifiers.length > 100) throw new StoreError(400, "Check your options.")
    const choices = item.groups.flatMap(group => {
      const selected = group.options.filter(option => !option.soldOut &&
        modifiers.some(choice => choice.groupId === group.id && choice.productId === option.id))
      if (selected.length < group.minSelections || (group.maxSelections && selected.length > group.maxSelections)) {
        throw new StoreError(409, "Check your choices for " + group.title)
      }
      return selected.map(option => ({ groupId: group.id, productId: option.id, quantity: 1 }))
    })
    if (choices.length !== modifiers.length) throw new StoreError(409, "An option is unavailable.")
    return { productId, menuId: item.menuId, menuGroupId: item.menuGroupId, sizeName, quantity, modifiers: choices }
  })
  return { fulfillmentMode, paymentOption: "online", lineItems }
}
