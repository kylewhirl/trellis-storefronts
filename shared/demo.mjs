// Fictional storefront data. Every request stays in this process in demo mode.
import { catalogItems, StoreError } from "./trellis.mjs"

const sizes = (...rows) => rows.map(([sizeName, price]) => ({ sizeName, price }))
const milk = ["milk", "espresso"]
const bakery = {
  name: "Butterday", address: "24 Linden Lane, Portland, OR",
  hours: "Wednesday – Sunday, 7 am – 3 pm", lead: 20,
  categories: ["Pastries", "Bread & savory", "Drinks"],
  products: [
    ["Butter croissant", 475, "Cultured butter, 27 layers", "We fold cultured butter into a slow-fermented dough over three days. The result is a crisp shell and an open, tender center.", {
      sizePricing: sizes(["Single", 475], ["Box of four", 1750], ["Box of eight", 3400]), allergens: ["Wheat", "Milk", "Egg"] }],
    ["Pain au chocolat", 550, "Two batons of dark chocolate", "Bittersweet chocolate in the center, caramelized layers on the outside. Best warmed for a few minutes in a low oven.", {
      sizePricing: sizes(["Single", 550], ["Box of four", 2000]), allergens: ["Wheat", "Milk", "Egg", "Soy"] }],
    ["Strawberry Danish", 675, "Fresh berries, vanilla custard", "Flaky pastry filled with vanilla bean custard and topped with fresh strawberries and a light apricot glaze.", {
      badge: "Seasonal", allergens: ["Wheat", "Milk", "Egg"] }],
    ["Country sourdough", 1050, "Stoneground wheat, sea salt", "Our everyday loaf gets a long cold proof, a deep chestnut crust and a gently tangy crumb. Each loaf weighs about 900 g.", {
      modifierGroupIds: ["bread"], allergens: ["Wheat"] }],
    ["Rosemary focaccia", 525, "Olive oil, flaky salt", "A thick slice of our sheet-pan focaccia, dimpled by hand with extra virgin olive oil and fresh rosemary.", { allergens: ["Wheat"], soldOut: true }],
    ["Ham & Gruyère", 950, "Smoked ham, Dijon, croissant", "Our butter croissant split and toasted with house mustard, carved smoked ham and nutty melted Gruyère.", { allergens: ["Wheat", "Milk", "Egg", "Mustard"] }],
    ["Cappuccino", 475, "House espresso, steamed milk", "Two shots of our chocolate-forward espresso with a deep cap of silky foam.", {
      sizePricing: sizes(["8 oz", 475], ["12 oz", 525]), modifierGroupIds: milk, allergens: ["Milk"] }],
    ["Iced latte", 575, "Double shot over ice", "Chilled milk and espresso poured over ice. Add vanilla syrup for a little sweetness.", {
      sizePricing: sizes(["12 oz", 575], ["16 oz", 625]), modifierGroupIds: [...milk, "syrup"], allergens: ["Milk"] }],
    ["Iced matcha", 650, "Stone-milled matcha, milk", "Whisked to order with cold filtered water, poured over your choice of milk and ice.", {
      sizePricing: sizes(["12 oz", 650], ["16 oz", 725]), modifierGroupIds: ["milk", "syrup"], allergens: ["Milk"] }],
  ],
  options: [
    ["milk", "Milk", ["oat", "Substitute oat milk", 75], ["almond", "Substitute almond milk", 75]],
    ["espresso", "Espresso", ["extra", "Extra shot", 125], ["decaf", "Make it decaf", 0]],
    ["syrup", "Sweetener", ["vanilla", "House vanilla syrup", 75], ["honey", "Wildflower honey", 75]],
    ["bread", "Slicing", ["sliced", "Slice my loaf", 0]],
  ],
}
const studio = {
  name: "Loma", address: "118 Olive Court, Ojai, CA",
  hours: "Thursday – Monday, 10 am – 5 pm", lead: 60,
  categories: ["Tableware", "Drinkware", "Objects"],
  products: [
    ["Dune mug", 4200, "Speckled oat", "A generous loop handle and a softly rolled lip. Thrown in buff clay, then dipped in a satin glaze that lets the iron flecks show through.", {
      category: 1, dimensions: "12 fl oz · 3½ in tall", sizePricing: sizes(["Single", 4200], ["Pair", 7800]), badge: "Bestseller" }],
    ["Mesa bowls", 10800, "Sand · Set of three", "Low, wide bowls with gently rippled rims. Stack them on an open shelf or bring them straight to the table for pasta and salads.", {
      category: 0, dimensions: "8 in across · 2 in deep" }],
    ["Alba pitcher", 9800, "Chalk", "Our tall pouring jug has a generous pulled handle and a pinched spout. The warm white glaze breaks softly over the rim.", {
      category: 0, dimensions: "40 fl oz · 9 in tall", badge: "New" }],
    ["Corto cup & saucer", 4800, "Espresso", "A small, rounded espresso cup with a matching saucer. The deep brown glaze pools to near-black at the foot.", {
      category: 1, dimensions: "3 fl oz · 5 in saucer" }],
    ["Rim dinner plate", 4600, "Bone with umber rim", "Each plate gets a single brushstroke of iron oxide around its edge. Small variations in the line make each setting unique.", {
      category: 0, dimensions: "10½ in across", sizePricing: sizes(["Single", 4600], ["Set of four", 16800]) }],
    ["Sol bud vase", 6800, "Raw terracotta", "A rounded body meets a narrow neck. Left unglazed on the outside to show the red clay, with a glazed interior for fresh stems.", {
      category: 2, dimensions: "5 in across · 6 in tall", care: "Rinse by hand and dry on a soft cloth." }],
    ["Reed tumblers", 6200, "Sage · Pair", "Two handleless cups with soft throwing rings and a translucent green glaze. Just the right size for tea or a short pour of wine.", {
      category: 1, dimensions: "7 fl oz each · 3 in tall" }],
    ["Maris pedestal bowl", 13200, "Honey", "A broad basin on a hollow wheel-thrown foot. Made for a mound of citrus or a single branch of garden tomatoes.", {
      category: 0, dimensions: "11 in across · 4½ in tall", soldOut: true }],
    ["Loop taper holder", 3800, "Warm white", "A small chamberstick with a hand-pulled loop and a shallow well for drips. Fits a standard dinner taper.", {
      category: 2, dimensions: "4¼ in across · 2 in tall", care: "Wipe with a damp cloth. Candle sold separately." }],
  ],
  options: [["wrap", "Packaging", ["gift", "Linen gift wrap", 600]]],
}

export function demo(theme) {
  const cafe = theme === "cafe"
  const shop = cafe ? bakery : studio
  const products = shop.products.map(([title, price, subtitle, description, meta], index) => ({
    id: String(index), title, subtitle, price, description, imageUrl: "/images/" + index + ".webp",
    soldOut: false, modifierGroupIds: cafe ? [] : ["wrap"], sizePricing: [],
    care: cafe ? undefined : "Dishwasher safe. Avoid sudden changes in temperature.",
    ...meta, category: shop.categories[meta.category ?? Math.floor(index / 3)],
  }))
  const catalog = {
    site: { slug: "demo-" + theme, name: shop.name, currency: "USD", fulfillmentModes: ["pickup"],
      location: { name: shop.name, address: { line1: shop.address } }, pickupHours: shop.hours,
      paymentOptions: ["online"], onlineOrdering: { acceptingOrders: true, asapOpen: true, takeoutQuoteMinutes: shop.lead } },
    brand: { bannerUrl: "/images/cover.webp" },
    products: [...products, ...shop.options.flatMap(([, , ...options]) =>
      options.map(([id, title, price]) => ({ id, title, price })))],
    modifierGroups: shop.options.map(([id, title, ...options]) => ({
      id, title, minSelections: 0, maxSelections: 1, modifierProductIds: options.map(([key]) => key),
    })),
    categories: shop.categories.map((title, i) => ({
      title, id: "menu:" + i, menuId: "menu", menuGroupId: String(i),
      productIds: products.filter(item => item.category === title).map(item => item.id),
    })),
  }
  const placements = catalogItems(catalog)
  async function quote({ lineItems }) {
    const subtotal = lineItems.reduce((sum, line) => {
      const product = placements.find(p => p.id === line.productId && p.menuGroupId === line.menuGroupId)
      const price = product.sizePricing.find(size => size.sizeName === line.sizeName)?.price ?? product.price
      const extras = line.modifiers.reduce((total, choice) => total + catalog.products.find(p => p.id === choice.productId).price, 0)
      return sum + line.quantity * (price + extras)
    }, 0)
    // Synthetic demo tax only. Connected orders always use the platform's quote.
    const tax = cafe ? 0 : Math.round(subtotal * 0.075)
    return { amount: subtotal + tax, tax, currency: "usd" }
  }
  return {
    catalog: async () => structuredClone(catalog), quote,
    checkout: async (draft, _customer, reviewed, key) => {
      const { amount } = await quote(draft)
      if (reviewed?.amount !== amount) throw new StoreError(409, "Review the updated total.")
      return { orderNumber: key.slice(0, 6).toUpperCase(), total: amount, simulated: true }
    },
  }
}
