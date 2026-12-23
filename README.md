# rangegrid

An Excel-like editable data grid with zero dependencies, written in TypeScript. Works with plain JavaScript, React, Vue and Angular. MIT licensed, free for commercial use.

[日本語](README.ja.md) / [API reference (Japanese)](API.md) / [Changelog](CHANGELOG.md)

```sh
npm install rangegrid
```

```ts
import { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const grid = new Grid(document.getElementById('grid')!, {   // give the element a height in CSS
  locale: 'en',
  data: [{ name: 'Bolt', qty: 10, due: '2027-01-05' }],
  columns: [
    { key: 'name', title: 'Item', width: 160 },
    { key: 'qty', title: 'Qty', type: 'numeric', validator: (v) => Number(v) > 0 || 'Must be 1 or more' },
    { key: 'due', title: 'Due', type: 'date' },
  ],
  fixedCols: 1,
  onChange: (changes, source) => console.log(source, changes),
})
```

## React

```tsx
import { useState } from 'react'
import { DataGrid } from 'rangegrid/react'
import 'rangegrid/style.css'

export function Orders({ rows }) {
  const [columns] = useState([{ key: 'name', title: 'Item' }])
  return <DataGrid locale="en" data={rows} columns={columns} style={{ height: 400 }} onChange={(changes) => console.log(changes)} />
}
```

The grid reloads when the `data` or `columns` reference changes, so keep them outside the component or in `useMemo` / `useState`. Use a `ref` to call `Grid` methods.

## Vue

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DataGrid } from 'rangegrid/vue'
import 'rangegrid/style.css'

const rows = ref([{ name: 'Bolt' }])
const columns = [{ key: 'name', title: 'Item' }]
</script>
<template>
  <DataGrid locale="en" :data="rows" :columns="columns" style="height: 400px" @change="(changes) => console.log(changes)" />
</template>
```

`Grid` methods are on `ref.value.grid`.

## Angular (20 or later)

```ts
import { Component } from '@angular/core'
import { RangeGrid } from 'rangegrid/angular'

@Component({
  selector: 'app-orders',
  imports: [RangeGrid],
  styles: 'range-grid { height: 400px }',
  template: `<range-grid [data]="rows" [columns]="columns" [options]="options" (ready)="grid = $event" (gridChange)="save($event.changes)" />`,
})
```

Add `node_modules/rangegrid/dist/style.css` to `styles` in `angular.json`.

## Excel files

```ts
import { download, readXlsx, sheetToOptions, writeXlsx } from 'rangegrid/xlsx'

download(await writeXlsx(grid), 'orders.xlsx')

const [sheet] = await readXlsx(file)
new Grid(element, sheetToOptions(sheet, { header: true }))
```

## Features

- **Selection and clipboard**: multiple ranges, whole rows and columns, copy and paste to and from Excel, fill handle, drag to move cells
- **Editing**: IME-friendly input, undo and redo, validation, read-only cells, custom editors and renderers
- **Cell types**: text, numeric, checkbox, select, multiselect, date, datetime, time, link, password
- **Merged cells, formatting, borders, comments**: from the context menu or the API
- **Formulas**: over 110 functions such as `SUM`, `VLOOKUP` and `XLOOKUP`; references follow inserted, removed and moved rows and columns
- **Files**: read and write `.xlsx` (values, formats, merges, widths, frozen panes, formulas), write CSV
- **Rows and columns**: insert, remove, move, hide, freeze on all four sides, resize, auto height, row checkboxes
- **Views**: multi-column sort, filter by condition or value, search, summary row, collapsible column groups, tree rows, pagination
- **Grouping**: multi-level row groups with subtotals, group by month or any text, expandable detail rows
- **Large data**: virtual scrolling up to 1,000,000 rows, rows loaded from a server while scrolling, live updates and streaming
- **Panels**: side panel for columns, grouping and filters; status bar with sum and average of the selection
- **Accessibility**: full keyboard control; the active cell, selection size, errors and results are announced to screen readers
- **Look**: light and dark themes, CSS variables, English and Japanese, replaceable labels

## Browser support

All automated tests run in Chrome. The main operations were also checked in Firefox 162 and in WebKitGTK, which shares its engine with Safari. Safari itself, mobile devices and specific screen readers have not been tested.
Reading and writing `.xlsx` needs `CompressionStream` with `deflate-raw` (Chrome 103, Safari 16.4, Firefox 113 or later).
The modules can be imported on a server, but rendering happens in the browser.

Not available yet: table semantics (rows and cells) for screen readers, pivot tables, right-to-left layout, charts, `.xls` files.

## Development

```sh
npm install
npm run dev        # open the demo
npm run typecheck
npm test
npm run test:e2e   # browser tests; set CHROME=/path/to/chrome to choose the executable
```

Written from scratch, without source code from other grid libraries.

## License

[MIT](LICENSE)
