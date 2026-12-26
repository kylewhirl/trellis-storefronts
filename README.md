# Trellis storefront starters

[Try Butterday](https://kylewhirl.com/trellis-storefronts/butterday/) · [Try Loma](https://kylewhirl.com/trellis-storefronts/loma/) · [Download source](https://github.com/kylewhirl/trellis-storefronts/archive/refs/heads/main.zip) · [Agent guide](AGENTS.md)

Two fictional businesses show how to build a storefront with HTML, CSS and
JavaScript. Both use the same cart, server quotes and pickup checkout.

* **Butterday** is a Portland bakery. Order a box of croissants, choose how
  to slice a sourdough loaf and add an iced latte with oat milk and vanilla.
* **Loma** is a ceramics studio in Ojai. Save pieces, sort the collection by
  price, check dimensions and order a pair of Dune mugs with linen gift wrap.

## Run a store

Clone this repository or download and extract the ZIP above. Each website
uses its theme folder and the shared code. Developers can point an AI coding
agent at [AGENTS.md](AGENTS.md) with a request like this.

> Build a storefront for my flower shop using Loma as a starting point.
> Keep pickup, replace the ceramics with a mock bouquet catalog, add size
> options and a vase add-on, then verify small-screen checkout and totals.
> Leave live orders disabled.

Use Node 22 or newer. From this directory, run one of the following commands.
There are no third-party dependencies or install steps.

| Command | Open | Start editing |
| --- | --- | --- |
| `npm run cafe` | [Butterday](http://127.0.0.1:3174) | [Menu](cafe/store.mjs) · [Theme](cafe/theme.css) |
| `npm run market` | [Loma](http://127.0.0.1:3175) | [Catalog](market/store.mjs) · [Theme](market/theme.css) |

With no environment settings, the examples use [local sample data](shared/demo.mjs).
The browser keeps the cart and saved pieces for the tab session. Review pickup
and select **Place demo order** to see a simulated receipt. The prefilled
customer details stay in the browser. No orders, messages or charges are sent
to external services. Prices, preparation times and taxes are illustrative.

The [MIT license](LICENSE) covers the starter code. The [bakery](cafe/images)
and [ceramics](market/images) photos were generated for the demos using these
[prompts](ART-DIRECTION.md). Bundled [fonts](shared/fonts) have their own SIL
Open Font Licenses. Connected stores supply their own branding and catalog data.

## Verify the websites

Run `npm test` for dependency-free HTTP and offline API contract tests. Both server entry points also run in connected mode against a [mock flower shop API](test/http.test.mjs). This checks that the fictional brand disappears, the published price wins, the catalog is reused and the quote reaches the order endpoint. The mock transport in
[test/storefront.test.mjs](test/storefront.test.mjs) shows the exact request bodies.

To run the full suite including desktop and phone purchases in WebKit:

```sh
npm ci
npx playwright install webkit
npm run verify
```

On Linux use `npx playwright install --with-deps webkit` for system packages.
The browser suite serves the static build under a subpath and fails on any
external request. It checks images, search, filters, choices, cart persistence,
exact totals and simulated receipts. CI runs on pull requests and main. Only
the original repository publishes passing main builds to GitHub Pages.
`npm run build` writes **fictional demos only** to dist, even if credentials
are present. Use the Node servers for real storefronts.

## Connect a published store

Set all three variables to your environment's values. Use an isolated test
environment for development. The example hosts below are placeholders.

```sh
TRELLIS_API_URL=https://api.example.test \
TRELLIS_PAY_ORIGIN=https://pay.example.test \
TRELLIS_SLUG=field-coffee npm run cafe
```

Use the published location slug and the exact origin of its Trellis Pay links.
Keep the API client on the server. No admin token or payment secret is required.
A connected checkout creates a real order in the configured environment.
The local server binds to loopback. For a public installation, put it behind
HTTPS with request limits and avoid logging customer details or payment links.

## Follow a purchase

1. [Resolve the site](shared/trellis.mjs) with
   `GET /storefront/v1/sites/resolve?host=field-coffee`. The server shares one
   catalog read per minute across requests. It does no work when idle.
2. Render categories using their product IDs. Some products exist only as
   modifiers. An item can have different prices and sizes in different menu
   groups. Keep the placement when adding to the cart.
3. [Collect options and quantities](shared/checkout.js). The server rebuilds
   line items from published IDs. It sends
   `POST /storefront/v1/sites/{slug}/express-checkout/preflight` for a total
   including tax. Amounts are in minor units.
4. Submit contact details and the reviewed cart to
   `POST /storefront/v1/sites/{slug}/orders` with an `Idempotency-Key`.
   Retry a lost response with the same key and unchanged payload.
5. Open the returned signed `paymentUrl` on the configured payment origin.
   A changed total requires another click. Trellis Pay collects payment details
   and handles confirmation. Never treat a created order or a browser redirect
   as proof of payment.

## Customize or extend

The bakery uses category filters and multiple prices per item. The studio adds
saved pieces, sorting and availability filtering. Both [render merchant
data](shared/view.mjs) as escaped text and use the same [HTTP adapter](shared/server.mjs).
To create a third design, add its own renderer and stylesheet and call
`serve(render, theme)`. The render callback receives the resolved site and
an offline flag. The shared page function supplies the product controls.

These examples focus on immediate pickup or takeout with online payment.
They allow one of each modifier. Items requiring scheduling or more selections
than available distinct options link to the hosted ordering flow. A hosted link
opens a separate cart. Use the hosted storefront for delivery, gift cards,
scheduling, repeated modifiers or pay-at-location orders. The shop uses retail
items on published Trellis menus and does not calculate parcel shipping.
