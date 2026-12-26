import { page, icon } from "../shared/view.mjs"

const sun = `<svg class="sun" aria-hidden="true" viewBox="0 0 80 80">
  <path fill="currentColor" d="${Array.from({length:32},(_,i) => {
    const r = i%2 ? 30 : 40
    return (i ? "L" : "M") + (40+r*Math.cos(i*Math.PI/16)) + " " + (40+r*Math.sin(i*Math.PI/16))
  }).join("")}Z"/>
  <g fill="var(--butter)"><ellipse cx="32" cy="35" rx="2.6" ry="6"/><ellipse cx="48" cy="35" rx="2.6" ry="6"/></g>
  <path d="M26 45Q40 64 54 45" fill="none" stroke="var(--butter)" stroke-width="3" stroke-linecap="round"/>
</svg>`

export const render = (data, demo) => page(data, demo, ({ items, grid, tabs, name, logo, search, bag, banner, location }) => `
  <header>
    <a href="./" class="brand">${demo ? sun : ""}${logo}</a>
    <nav><a href="#collection">Menu</a>${demo ? '<a href="#bakery">Visit us</a>' : ""}</nav>
    <div class="actions">${search}${bag}</div>
  </header>
  <main>
    <section class="hero">
      <div class="intro">
        ${demo ? `<p>${icon("pin")} Portland, OR</p><h1>Good things<br>rise early.</h1>` : `<h1>${name}</h1>`}
        <a class="cta" href="#collection">${demo ? "Order pickup" : "See menu"} ${icon("down")}</a>
      </div>
      ${banner}
      ${demo ? `<div class="seal">
        <svg viewBox="0 0 100 100" aria-hidden="true"><defs><path id="ring" d="M50 50m-36 0a36 36 0 1 1 72 0a36 36 0 1 1-72 0"/></defs>
        <text><textPath href="#ring" textLength="225">BAKED FRESH • BAKED DAILY • </textPath></text></svg>${sun}</div>` : ""}
    </section>
    <section id="collection">
      <div class="toolbar"><h2>${demo ? "Today’s menu" : "Menu"}</h2>${tabs("All")}</div>
      ${grid(items)}
    </section>
    ${demo ? `<section class="story" id="bakery">
      <img src="./images/studio.webp" alt="Butterday’s blue striped awning and sidewalk tables" loading="lazy">
      <div><h2>Come say hi.</h2>
        <p>We’re the little blue bakery on Linden Lane. Our first trays come out at seven, the focaccia follows at nine, and we pull espresso until three.</p>
        <address>${location}<br>${data.site.pickupHours}</address>
        <a class="cta" href="#collection">Order pickup ${icon("arrow")}</a>
      </div>
    </section>` : ""}
  </main>
`)
