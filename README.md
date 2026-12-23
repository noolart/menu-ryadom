# Menu Ryadom / Меню рядом

Local Russian-language meal planner: generate a multi-day meal plan, estimate whole-package shopping costs, compare stores, replace dishes, and mark ingredients already at home.

## Run locally

Requires Node.js 20+ (no npm dependencies). Run npm start or node server.mjs, then open the localhost URL printed in the terminal. On Windows, Start.cmd is available. The HTTP server binds to loopback only.

## Features

- 500 structured planning entries, responsive recipe cards, browser-local favorites and product reference catalogue.
- Budget and serving settings, diet/equipment and ingredient filters, manual meal replacement.
- Whole-package costs and leftover accounting; estimate prices and availability are not guaranteed. Add fresh prices manually, or explicitly request supported live store/map lookups (curl required). Searches can send the supplied location to external map services.
- Recipes with an external source link to the original instructions; external photos, copied text, private preference records, real catalogue snapshot, spreadsheet and development backups are omitted. Dish illustrations are generated from application data.

## Verify

npm test exercises the local HTTP API, catalogue and shopping plan. No live merchant data is fetched by tests.

## Assets and rights

Bundled fonts carry their adjacent SIL Open Font License texts. Original recipe and merchant links are provided for reference, not endorsements. This release does not redistribute externally sourced recipe photographs or full instructions. No general source-code license has been selected; contact the repository owner before redistribution.


## Recipe card design (v14)

The uniform media layout, metadata tags and favorites were inspired by [Mealie's recipe cards](https://github.com/mealie-recipes/mealie/blob/mealie-next/frontend/app/components/Domain/Recipe/RecipeCard.vue). The implementation here is independent HTML, CSS and JavaScript; no Mealie code, images or recipe data were imported. Favorites stay in the current browser's local storage. Recipe cards use locally generated illustrations in this public release.
