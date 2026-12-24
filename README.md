# rangegrid

A free data grid for the web that works like Excel: select ranges, copy and paste, merge cells and use formulas.

[![MIT license](https://img.shields.io/badge/license-MIT-3178c6)](LICENSE) ![TypeScript](https://img.shields.io/badge/types-included-3178c6)

**[Live demo and docs](https://seoooma.github.io/rangegrid/)** · [Playground](https://seoooma.github.io/rangegrid/#demo) · [Guide and API](API.md) · [Changelog](CHANGELOG.md)

![Copying a range, filling cells, entering a formula, and merging and coloring cells from the toolbar in rangegrid](media/demo.gif)

- **Like Excel**: range selection, copy and paste with Excel and Google Sheets, autofill, undo, keyboard control, with a toolbar and a formula bar
- **Values at a glance**: heatmaps, icons, bars and sparklines in cells, kept in Excel files
- **All free**: merged cells, formulas, `.xlsx` files, grouping and server data are under the MIT license
- **No dependencies**: plain TypeScript, with components for React, Vue and Angular
- **Nine languages**: menus, numbers and calendar follow the language of your page

## Quick start

```sh
npm install rangegrid
```

Give the container a height, and create the grid in it.

```html
<div id="grid" style="height: 400px"></div>
```

```ts
import { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const grid = new Grid(document.getElementById('grid')!, {
  data: [
    { name: 'Hex bolt M8', qty: 120, due: '2027-01-15' },
    { name: 'Steel plate', qty: 15, due: '2027-01-22' },
  ],
  columns: [
    { key: 'name', title: 'Item', width: 160 },
    { key: 'qty', title: 'Qty', type: 'numeric' },
    { key: 'due', title: 'Due', type: 'date' },
  ],
  onChange: (changes) => console.log(changes),
})
```

### React

```tsx
import { DataGrid } from 'rangegrid/react'

<DataGrid data={rows} columns={columns} style={{ height: 400 }} onChange={save} />
```

### Vue

```vue
<script setup>
import { DataGrid } from 'rangegrid/vue'
</script>
<template>
  <DataGrid :data="rows" :columns="columns" style="height: 400px" @change="save" />
</template>
```

### Angular

```ts
import { RangeGrid } from 'rangegrid/angular' // add it to imports of your component
```

```html
<range-grid [data]="rows" [columns]="columns" (gridChange)="save($event.changes)" />
```

Import `rangegrid/style.css` once in your app. In React and Vue, keep `data` and `columns` stable between renders, because a new reference reloads the grid. More in the guides for [React](API.md#react), [Vue](API.md#vue) and [Angular](API.md#angular).

## Features

| Area | What you get |
|---|---|
| [Editing](API.md#selection-and-clipboard) | Ranges, copy and paste, autofill, moving cells, undo and redo, also by touch |
| [Cells](API.md#cell-types) | Text, number, date, time, choices, checkbox and link types, [validation](API.md#validation), [icons, bars and sparklines](API.md#icons-bars-and-sparklines), [heatmaps](API.md#heatmap), [your own renderers and editors](API.md#custom-cells) |
| [Merge and format](API.md#merge-cells) | Merged cells, [number and date formats](API.md#number-and-date-formats), font sizes, colors, borders, [comments](API.md#formatting-and-comments) |
| [Formulas](API.md#formulas) | Over 110 functions, with references that follow moved rows and columns |
| [Rows and columns](API.md#rows-and-columns) | Insert, remove, move, hide, freeze and resize |
| [Sort and filter](API.md#sort-and-filter) | Several columns, conditions, search, totals |
| [Structure](API.md#grouping-and-subtotals) | Groups with subtotals, [trees](API.md#tree-rows), [row detail](API.md#row-detail), [nested JSON](API.md#json), [pages](API.md#pagination) |
| [Large data](API.md#load-from-a-server) | 1,000,000 rows by virtual scrolling, loading while scrolling, [live updates](API.md#live-updates) |
| [Files](API.md#excel-and-csv) | Read and write `.xlsx`, write CSV |
| [Look](API.md#theme) | Light and dark themes, CSS variables, [lines, stripes and spacing](API.md#lines-headers-and-spacing), [toolbar, formula bar, side panel, status bar](API.md#panels-and-menus) |

Pivot tables, full charts and right-to-left layout are not available.

## Language

English is built in. Add others with one import, and switch at any time.

```ts
import { Grid, registerLocales } from 'rangegrid'
import { de, fr } from 'rangegrid/locales'

registerLocales({ de, fr })
new Grid(element, { data, columns, locale: 'de' })
```

Also included: Chinese (simplified and traditional), Japanese, Korean, Spanish and Portuguese. See [Language](API.md#language).

## Browsers

Current versions of Chrome, Edge, Firefox and Safari are the target. Automated tests run in Chrome, and the main operations were also checked in Firefox 162, in WebKit on macOS (the engine of Safari), and by hand on an Android phone. See [Browsers and limits](API.md#browsers-and-limits).

## Development

```sh
npm install
npm run dev        # documentation site with live demos
npm test
npm run test:e2e   # set CHROME=/path/to/chrome to choose the browser
npm run site       # build the site into site-dist, and update API.md
```

To add a setting, see [CONTRIBUTING.md](CONTRIBUTING.md) for when a short form is worth it and how it should behave.

Written from scratch, without source code from other grid libraries.

## License

[MIT](LICENSE)
