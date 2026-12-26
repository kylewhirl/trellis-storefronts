import { page, icon } from "../shared/view.mjs"

export const render = (data, demo) => page(data, demo, ({ items, grid, tabs, name, logo, search, bag, banner, location }) => {
  // Lead the collection with a mix of forms, independent of the category order.
  const collection = demo ? [...items].sort((a, b) => Number(a.id) - Number(b.id)) : items
  return `
    <header>
      <nav><a href="#collection">Shop ${icon("down")}</a>${demo ? '<a class="story-link" href="#studio">Our studio</a>' : ""}</nav>
      <a href="./" class="brand">${logo}</a>
      <div class="actions">${search}<button id="saved" aria-label="Saved pieces" aria-pressed="false">${icon("heart")}</button>${bag}</div>
    </header>
    <main>
      <section class="hero">
        ${banner}
        <div class="intro">
          ${demo ? '<p>Handmade in Ojai, California</p><h1>The Dune<br><em>Collection</em></h1>' : `<h1>${name}</h1>`}
          <a class="cta" href="#collection">Shop collection ${icon("arrow")}</a>
        </div>
      </section>
      <section id="collection">
        <div class="toolbar">
          <h2>${demo ? "Shop ceramics" : "Shop"}</h2>${tabs("All pieces")}
          <label class="sort"><span>Sort by</span>${icon("chevron")}
            <select aria-label="Sort pieces"><option value="">Featured</option><option value="low">Price ↑</option><option value="high">Price ↓</option><option value="stock">In stock</option></select>
          </label>
        </div>
        ${grid(collection, true)}
      </section>
      ${demo ? `<section class="story" id="studio">
        <img src="./images/studio.webp" alt="Throwing stoneware on the wheel at Loma" loading="lazy">
        <div><p class="eyebrow">The studio</p><h2>From our hands<br><em>to your table.</em></h2>
          <p>We’re a small pottery studio in Ojai’s East End. Each piece starts on one of our three wheels and spends a few weeks drying, firing and cooling before it reaches the shelf.</p>
          <address>${location}<br>${data.site.pickupHours}</address>
        </div>
      </section>` : ""}
    </main>`
})
