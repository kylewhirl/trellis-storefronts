# Building a storefront with an AI agent

Use this repository as a working reference for a merchant-owned website. The
hosted Trellis template picker is a separate product. Start with a fork or
download of this repository. Keep the chosen theme and the shared modules
together. No private Trellis checkout or platform repository is needed.

1. Ask for the business name, catalog, visual direction and fulfillment needs
   if missing. Run the closest demo with Node 22+ and no environment variables.
   Use `npm run cafe` for a bakery or `npm run market` for a retail shop.
2. Read `cafe/store.mjs` or `market/store.mjs`, its theme.css and
   `shared/view.mjs`. Change copy, imagery, typography and layout. The render
   function receives resolved catalog data. Keep fictional content behind the
   demo flag. Treat merchant text as untrusted and escape it with html().
3. Keep category and menu group IDs when rendering a product. Preserve sizes,
   modifiers, sold-out states, minimums and ordering rules. An option is not
   necessarily a sellable product. Read shared/trellis.mjs before changing
   pricing, preflight, customer fields, retries or payment handling.
4. Keep connected checkout server-side. Never accept a browser total as the
   price, collect card data, log contact details or payment URLs, or mark a
   created order as paid. Continue to the signed Trellis Pay URL only after
   checking its origin. Preserve the idempotency key for identical retries.
   Ask the merchant before making any live order or payment.
5. Run `npm ci`, `npx playwright install webkit`, then `npm run verify`.
   Linux hosts may need `npx playwright install --with-deps webkit`. Maintain
   the HTTP, mocked API and mobile/desktop browser tests as the design changes.
   Set expected totals independently of the implementation. Keep all tests
   isolated from live accounts. Add tests for every new checkout branch.
6. For a connected site, test only against an isolated environment provided
   by the merchant. Run the Node server behind HTTPS with the three README
   settings. The static dist directory is for fictional demos only. Verify
   the intended menu, pickup availability and payment origin before launch.
   Report the tests run, what was mocked and any unsupported ordering modes.
