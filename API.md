<!-- scripts/site.mjs -->
# rangegrid guide and API

[README](README.md) / [Changelog](CHANGELOG.md)

- Getting started: [Quick start](#quick-start), [React](#react), [Vue](#vue), [Angular](#angular)
- Data and columns: [Data](#data), [JSON](#json), [Columns](#columns), [Cell types](#cell-types), [Number and date formats](#number-and-date-formats), [Icons, bars and sparklines](#icons-bars-and-sparklines), [Heatmap](#heatmap), [Validation](#validation), [Custom cells](#custom-cells), [Events](#events)
- Editing: [Selection and clipboard](#selection-and-clipboard), [Merge cells](#merge-cells), [Formatting and comments](#formatting-and-comments), [Formulas](#formulas), [Rows and columns](#rows-and-columns)
- Viewing: [Sort and filter](#sort-and-filter), [Grouping and subtotals](#grouping-and-subtotals), [Tree rows](#tree-rows), [Row detail](#row-detail), [Panels and menus](#panels-and-menus), [Pagination](#pagination)
- Large data and files: [Load from a server](#load-from-a-server), [Live updates](#live-updates), [Excel and CSV](#excel-and-csv)
- Look and language: [Theme](#theme), [Lines, headers and spacing](#lines-headers-and-spacing), [Language](#language), [Keyboard and accessibility](#keyboard-and-accessibility), [Browsers and limits](#browsers-and-limits)
- API reference: [Options](#options), [Column options](#column-options), [Methods](#methods), [Event list](#event-list), [Types](#types)

## Quick start

Put an editable grid on the page in three steps.

### 1. Install

```sh
npm install rangegrid
```

### 2. Provide a container

The grid fills its container, so give the container a height.

```html
<div id="grid" style="height: 400px"></div>
```

### 3. Create the grid

Pass your rows as `data` and describe the `columns`.

```ts
import { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const grid = new Grid(element, {
  data: [
    { name: 'Hex bolt M8', qty: 120, price: 0.4, due: '2027-01-15' },
    { name: 'Steel plate', qty: 15, price: 32.5, due: '2027-01-22' },
    { name: 'Bearing 6204', qty: 40, price: 6.8, due: '2027-02-03' },
  ],
  columns: [
    { key: 'name', title: 'Item', width: 160 },
    { key: 'qty', title: 'Qty', type: 'numeric' },
    { key: 'price', title: 'Price', type: 'numeric', format: { style: 'currency', currency: 'USD' } },
    { key: 'due', title: 'Due', type: 'date' },
  ],
})
```

### Next steps

- [Columns](#columns): widths, header groups, totals and calculated columns
- [Selection and clipboard](#selection-and-clipboard): what users can do with a range
- [Data](#data): reading the content back and saving only what changed

## React

Use `DataGrid` from `rangegrid/react`. Every option is a prop, and a `ref` gives you the `Grid` to call [methods](#methods) on. Needs React 18 or later.

```tsx
import { useRef, useState } from 'react'
import { DataGrid } from 'rangegrid/react'
import type { Grid } from 'rangegrid'
import 'rangegrid/style.css'

const columns = [{ key: 'name', title: 'Item' }, { key: 'qty', title: 'Qty', type: 'numeric' as const }]

export function Orders() {
  const grid = useRef<Grid>(null)
  const [rows] = useState([{ name: 'Bolt', qty: 10 }])
  return (
    <>
      <button onClick={() => grid.current?.undo()}>Undo</button>
      <DataGrid ref={grid} data={rows} columns={columns} style={{ height: 400 }}
        onChange={(changes) => console.log(changes)} />
    </>
  )
}
```

### Keep data stable

The grid reloads when the reference of `data` changes, which clears the selection and undo history. Define it outside the component, or with `useState` or `useMemo`. Do not put every edit back into `data`: read the content with `getData()` or `getChanges()` when you save.

Other props are compared by content, so `columns` and event handlers can be written inside the component. Columns whose content did change are loaded again, which clears the selection, sorting and undo history.

### Next.js

The component is marked `'use client'`. It can be imported on the server, and draws in the browser.

## Vue

Use `DataGrid` from `rangegrid/vue`. Pass options as props, listen to events with `@`, and call [methods](#methods) on `ref.value.grid`. Needs Vue 3.3 or later.

```vue
<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import type { Column } from 'rangegrid'
import { DataGrid } from 'rangegrid/vue'
import 'rangegrid/style.css'

const table = ref()
const rows = shallowRef([{ name: 'Bolt', qty: 10 }])
const columns: Column[] = [{ key: 'name', title: 'Item' }, { key: 'qty', title: 'Qty', type: 'numeric' }]
</script>

<template>
  <button @click="table.grid.undo()">Undo</button>
  <DataGrid ref="table" :data="rows" :columns="columns" :fixed-cols="1" style="height: 400px"
    @change="(changes) => console.log(changes)" />
</template>
```

The grid reloads when `data` is replaced with a new array, or when the content of `columns` changes. Changing an item inside the array has no effect: use `setValue` or `syncRows` for that.

## Angular

Use the standalone component `RangeGrid` from `rangegrid/angular`. Needs Angular 20 or later.

```ts
import { Component } from '@angular/core'
import type { Grid } from 'rangegrid'
import { RangeGrid } from 'rangegrid/angular'

@Component({
  selector: 'app-orders',
  imports: [RangeGrid],
  styles: 'range-grid { height: 400px }',
  template: `
    <button (click)="grid?.undo()">Undo</button>
    <range-grid [data]="rows" [columns]="columns" [options]="options"
      (ready)="grid = $event" (gridChange)="save($event.changes)" />`,
})
export class Orders {
  grid?: Grid
  rows = [{ name: 'Bolt', qty: 10 }]
  columns = [{ key: 'name', title: 'Item' }, { key: 'qty', title: 'Qty', type: 'numeric' as const }]
  options = { fixedCols: 1 }
  save(changes: unknown[]) { console.log(changes) }
}
```

Add the stylesheet to `styles` in `angular.json`: `"node_modules/rangegrid/dist/style.css"`.

| Output | Value |
|---|---|
| `ready` | The `Grid`, for calling methods |
| `gridChange` | `{ changes, source }` |
| `gridSelect` | Selected ranges |
| `gridSort` / `gridFilter` | Current sorting / filters |

For other events, put `onXxx` in `options`. Inputs are applied when their reference changes.

## Data

Rows can be objects or arrays. The array you pass is never modified: the grid keeps its own copy, and you read the content back with methods. A key such as `'address.city'` reaches into nested objects.

```ts
const grid = new Grid(element, {
  data: [
    { id: 1, name: 'Mori Cafe', address: { city: 'Kyoto' } },
    { id: 2, name: 'Harbor Books', address: { city: 'Kobe' } },
  ],
  columns: [
    { key: 'id', title: 'ID', width: 60, readOnly: true },
    { key: 'name', title: 'Name', width: 160 },
    { key: 'address.city', title: 'City' },
  ],
  onChange: () => console.log('unsaved changes'),
})

// Get changes
const { added, updated, removed } = grid.getChanges()
console.log({ added, updated, removed })

// Mark as saved
grid.markSaved()
```

### Save only what changed

```ts
const { added, updated, removed } = grid.getChanges()
await fetch('/api/orders', { method: 'POST', body: JSON.stringify({ added, updated, removed }) })
grid.markSaved() // the next difference starts here
```

### Row numbers

There are two kinds. `row` is the position on screen after sorting and filtering, and `sourceRow` is the position in your data. Both start at 0. Convert them with `toSourceRow` and `toVisualRow`.

### Common methods

| Method | What it does |
|---|---|
| `getData()` / `setData(rows)` | Read or replace everything |
| `getValue(row, key)` / `setValue(row, key, value)` | One cell |
| `getRange(range)` / `setRange(row, col, values)` | A range as a 2D array |
| `batch(() => { … })` | Several changes as one undo step |
| `undo()` / `redo()` | History |

## JSON

Pass JSON as it is, and leave out `columns`. The grid makes them from the data.

```ts
const grid = new Grid(element, {
  data: [
    { order: 'A001', customer: { name: 'Aoi', city: 'Boston' }, tags: ['web'], lines: [{ item: 'Bolt', qty: 20 }, { item: 'Nut', qty: 50 }] },
    { order: 'A002', customer: { name: 'Ben', city: 'Denver' }, tags: [], lines: [{ item: 'Case', qty: 1 }] },
  ],
  detail: { rows: 'lines' },
})
```

| In the data | On screen |
|---|---|
| Object | One column for each property, below a shared header |
| List named in `detail.rows` | Rows in the [detail](#row-detail), opened with the arrow |
| Other lists, and values of mixed shapes | In the cell (`type: 'json'`). Lists of plain values are separated by commas, and the rest is JSON |
| Number, true / false | A column of that type |

The first 1,000 rows decide the columns, so properties may be missing in some of them. Text that holds JSON, such as a column of a database, is opened in the same way. Edits go back into the same shape: an object stays an object, and text stays text. Text with a number of more digits than JavaScript can hold, such as a long id, is not opened, so that the number does not change.

### Choose what goes where

`detail.rows` chooses the lists to open below a row. The rest stay in cells. With your own `columns`, a key with dots takes one value out.

```ts
const grid = new Grid(element, {
  data,
  columns: [
    { key: 'order', title: 'Order' },
    { key: 'customer.city', title: 'City' }, // a value inside an object
    { key: 'lines.0.item', title: 'First item' }, // the first of a list
    { key: 'tags', title: 'Tags', type: 'json' }, // JSON in the cell
  ],
  detail: { rows: 'lines' }, // a list as rows
})
```

To start from the columns made by the grid, read them with `getColumns()`, change them, and pass them to `updateOptions`. For lists inside lists, such as folders, see [Tree rows](#tree-rows).

## Columns

Each column has a `key` and usually a `title`. Columns with the same `group` share a header above them. `summary` adds a total to the bottom row, and `compute` calculates a value from the rest of the row.

```ts
const grid = new Grid(element, {
  data: [
    { name: 'Aoi', math: 82, english: 91 },
    { name: 'Ben', math: 74, english: 68 },
    { name: 'Chloe', math: 95, english: 88 },
  ],
  fixedCols: 1,
  columns: [
    { key: 'name', title: 'Name', width: 130 },
    { key: 'math', group: 'Scores', title: 'Math', type: 'numeric', summary: 'avg' },
    { key: 'english', group: 'Scores', title: 'English', type: 'numeric', summary: 'avg' },
    { key: 'total', title: 'Total', type: 'numeric', compute: (row) => row.math + row.english, summary: 'max' },
  ],
})

// Move the total first
grid.moveColumns(3, 1, 0)

// Hide Math
grid.hideColumns(['math'])

// Show all
grid.showColumns()
```

Users can drag headers to move columns, drag borders to resize them, and hide or freeze them from the header menu. Set `allowColumnLayout: false` to stop that.

### Widths

Columns fit their header and values, up to `maxWidth`, and widen when a longer value is entered. Large grids measure a sample of the rows, so that they open fast. Set `width` to a number for a fixed width, or `colWidth` to give all columns the same.

```ts
{ key: 'note', title: 'Note', width: 200 } // fixed
{ key: 'name', title: 'Name', minWidth: 80, maxWidth: 240 } // automatic within limits
```

A width dragged by the user stays until they double-click the border, or choose the automatic width from the header menu.

### Remember the layout

`getState()` returns the sorting, filters, column order, widths set by hand, and the types, formats and colors users chose for columns. Save it and pass it back as `initialState`.

```ts
const saved = localStorage.getItem('orders-view')
const grid = new Grid(element, { data, columns, initialState: saved ? JSON.parse(saved) : undefined })

const save = () => localStorage.setItem('orders-view', JSON.stringify(grid.getState()))
grid.on('columnsChange', save)
grid.on('sort', save)
grid.on('filter', save)
```

See [Column options](#column-options) for everything a column accepts.

## Cell types

`type` decides how a value is edited, checked and shown.

```ts
const grid = new Grid(element, {
  data: [
    { text: 'Chair', num: 12800, check: true, one: 'm', many: ['a', 'b'], date: '2027-04-01', time: '09:30', link: 'https://example.com' },
    { text: 'Desk', num: 34500, check: false, one: 's', many: ['c'], date: '2027-04-08', time: '14:00', link: null },
    { text: null, num: null, check: false, one: null, many: null, date: null, time: null, link: null },
  ],
  columns: [
    { key: 'text', title: 'text', placeholder: 'Type here' },
    { key: 'num', title: 'numeric', type: 'numeric', format: { useGrouping: true } },
    { key: 'check', title: 'checkbox', type: 'checkbox', width: 90 },
    { key: 'one', title: 'select', type: 'select', options: [{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }] },
    { key: 'many', title: 'multiselect', type: 'multiselect', options: [{ value: 'a', label: 'Red' }, { value: 'b', label: 'Blue' }, { value: 'c', label: 'Green' }] },
    { key: 'date', title: 'date', type: 'date' },
    { key: 'time', title: 'time', type: 'time', width: 80 },
    { key: 'link', title: 'link', type: 'link', width: 160 },
  ],
})
```

| Type | Stored value | Notes |
|---|---|---|
| `text` | string | Default |
| `numeric` | number | Shown with [`format`](#number-and-date-formats) |
| `checkbox` | true / false | Change the stored values with `checkedValue` and `uncheckedValue` |
| `select` | string or number | `strict: false` also accepts free text. `options` can be a function that searches a server |
| `multiselect` | array | |
| `sparkline` | array of numbers | Drawn as a line. See [Icons, bars and sparklines](#icons-bars-and-sparklines) |
| `json` | object or array, or text with JSON | Edited as JSON. See [JSON](#json) |
| `date` | `'2027-01-05'` | Accepts `2027/1/5` and `1/5` (month/day). Opens a calendar. Also takes `format` |
| `time` / `datetime` | `'09:30'` / `'2027-01-05 09:30'` | Accepts `9:30 PM` and similar |
| `link` | string | Only http, https, mailto and tel become links |
| `password` | string | Shown as dots and never copied |

Text that cannot be read as the type is kept and marked as an error, so users can see and fix it. Set `allowInvalid: false` to reject it instead.

### Let users change the type

Users change the type of a column from the toolbar, or from the menu of its header. The values are converted, and one undo brings back both the type and the values.

- Values that do not fit the new type, such as `abc` as a number, stay as they are and are marked. Numbers that would lose digits, such as `007`, stay too. With `allowInvalid: false`, the type does not change if any value does not fit
- Dropdowns and multiple choice ask for the choices. The list starts with the values of the column
- `change` reports the converted values, and `beforeChange` can stop them. `columnsChange` reports the type

`allowColumnType` limits this. Read-only, calculated and password columns never change, nor do columns with their own `renderer` or `editor`.

```ts
allowColumnType: false // nobody changes types
allowColumnType: ['text', 'numeric', 'date'] // only these
allowColumnType: (key) => String(key).startsWith('custom') // only some columns
```

`setColumnType` does the same from code. `getState()` includes the types and choices. Save the data together with it, since restoring a state does not convert values.

```ts
grid.setColumnType('size', 'select', ['S', 'M', 'L'])
grid.setColumnType('size', null) // back to the settings of the column
```

## Number and date formats

`format` of a column decides how numbers and dates are shown. The stored value does not change, and Excel files keep the format.

```ts
const grid = new Grid(element, {
  data: [
    { item: 'Rent', amount: 1200, share: 0.72, change: 0, due: '2027-01-05' },
    { item: 'Travel', amount: 316.5, share: 0.19, change: -48.2, due: '2027-01-18' },
    { item: 'Supplies', amount: 150, share: 0.09, change: 12.75, due: '2027-02-01' },
  ],
  columns: [
    { key: 'item', title: 'Item' },
    { key: 'amount', title: 'Amount', type: 'numeric', format: '"$"#,##0.00' },
    { key: 'share', title: 'Share', type: 'numeric', format: '0%' },
    { key: 'change', title: 'Change', type: 'numeric', format: '+0.0;[Red]-0.0;0' },
    { key: 'due', title: 'Due', type: 'date', format: 'ddd, mmm d' },
  ],
})

// Amount in euros
grid.setColumnLook('amount', { format: '[$€]#,##0.00' })

// Undo
grid.undo()
```

Write a format as in Excel, or pass the options of `Intl.NumberFormat` or `Intl.DateTimeFormat`, which follow the language of the grid.

| Format | Shown as |
|---|---|
| `'#,##0'` | 1,235 |
| `'0.00'` | 1234.50 |
| `'"$"#,##0.00'` | $1,234.50 |
| `'0.0%'` | 12.5% for 0.125 |
| `'#,##0;[Red]-#,##0'` | Negative numbers in red |
| `'yyyy/m/d'` | 2027/1/5 |
| `'d mmm yyyy'` | 5 Jan 2027 |
| `'h:mm AM/PM'` | 9:30 AM |
| `{ style: 'currency', currency: 'EUR' }` | €1,234.50, or 1.234,50 € in German |
| `{ dateStyle: 'medium' }` | Jan 5, 2027 |

Names of months and weekdays follow the language of the grid. A mark as in Excel fixes the language, such as `[$-409]` for English.

### From the toolbar

Users pick a format from the list, and change percent, thousands separators and decimals with buttons. With whole columns selected, the column gets the format, and otherwise only the selected cells. `currency` sets the currency that is offered first.

### With methods

```ts
grid.setColumnLook('price', { format: '"$"#,##0.00' }) // the whole column. null returns to the settings
grid.setFormat({ numberFormat: '0.0%' }) // only the selected cells
```

[Remember the layout](#columns) covers formats of columns, and `getFormats()` those of cells.

### Percentages

A percentage is stored as a fraction, as in Excel. In a cell with a percent format, typing `7` stores 0.07 and shows 7%.

## Icons, bars and sparklines

Show the meaning of numbers at a glance with column settings alone.

```ts
const grid = new Grid(element, {
  data: [
    { shop: 'Shibuya', diff: 0.12, sales: 4200, profit: 380, done: 0.95, trend: [12, 14, 13, 18, 21, 24] },
    { shop: 'Ueno', diff: -0.08, sales: 2600, profit: -150, done: 0.4, trend: [20, 19, 15, 16, 12, 11] },
    { shop: 'Umeda', diff: 0, sales: 3900, profit: 210, done: 0.7, trend: [15, 17, 14, 16, 15, 16] },
    { shop: 'Namba', diff: 0.03, sales: 1300, profit: -40, done: 0.82, trend: [6, 9, 8, null, 10, 13] },
  ],
  columns: [
    { key: 'shop', title: 'Store', width: 100 },
    { key: 'diff', title: 'Change', type: 'numeric', format: { style: 'percent' }, width: 100, icons: 'arrows' },
    { key: 'done', title: 'Target', type: 'numeric', format: { style: 'percent' }, width: 100, icons: { set: 'lights', limits: [0.5, 0.8] } },
    { key: 'sales', title: 'Sales', type: 'numeric', format: { useGrouping: true }, width: 130, bar: true },
    { key: 'profit', title: 'Profit', type: 'numeric', width: 130, bar: true },
    { key: 'trend', title: '6 months', type: 'sparkline', width: 150 },
  ],
})
```

| Setting | Column | What it draws |
|---|---|---|
| `icons` | `type: 'numeric'` | One of three icons, chosen by the value |
| `bar` | `type: 'numeric'` | A bar behind the value. Negative values grow to the left |
| `type: 'sparkline'` | an array of numbers | A line. `null` leaves a gap |

`icons` and `bar` can be used together. A `renderer` replaces all of them.

### Icons

`icons` takes `'arrows'`, `'triangles'`, `'lights'` or `'marks'`. A name alone splits at 0: above, exactly 0, and below. To split elsewhere, give the smallest values for the middle and the high icon.

```ts
{ key: 'done', type: 'numeric', icons: { set: 'marks', limits: [0.5, 0.8] } } // 0.8 and above, 0.5 and above, below 0.5
{ key: 'delay', type: 'numeric', icons: { set: 'lights', limits: [1, 7], reverse: true } } // less is better
```

`'lights'` differ only by color, so choose another set when color alone is not enough.

### Bars

With `bar: true`, the ends fit 0 and the values of the whole column, including rows hidden by a filter. Set `min` and `max` to fix them, for example `bar: { min: 0, max: 1 }` for percentages. Do this with `dataSource` too, since only loaded rows are known.

### Sparklines

Each line fits its own smallest and largest value. To compare rows, set the same range with `sparkline: { min: 0, max: 100 }`. To draw from other columns, combine it with `compute`.

```ts
{ key: 'trend', type: 'sparkline', compute: (row) => [row.jan, row.feb, row.mar] }
```

Users edit and paste the numbers as text, such as `3, 5, 4`.

### In Excel files

`writeXlsx` keeps them as features of Excel: icon sets, data bars and sparklines. Icons and bars change with the value there too. The numbers of the lines go to a hidden sheet, so edit that sheet to change a line. `readXlsx` reads the values, but not the icon, bar and line settings.

## Heatmap

Color the background of numbers by their size, with column settings alone.

```ts
const grid = new Grid(element, {
  data: [
    { shop: 'Shibuya', visitors: 1840, profit: 380, wait: 4 },
    { shop: 'Ueno', visitors: 960, profit: -150, wait: 12 },
    { shop: 'Umeda', visitors: 1520, profit: 210, wait: 7 },
    { shop: 'Namba', visitors: 610, profit: -40, wait: 2 },
    { shop: 'Sakae', visitors: 1180, profit: 90, wait: 9 },
  ],
  columns: [
    { key: 'shop', title: 'Store', width: 100 },
    { key: 'visitors', title: 'Visitors', type: 'numeric', format: { useGrouping: true }, heatmap: true },
    { key: 'profit', title: 'Profit', type: 'numeric', heatmap: { mid: 0, colors: ['#f8696b', '#ffffff', '#5a8ac6'] } },
    { key: 'wait', title: 'Wait (min)', type: 'numeric', width: 160, heatmap: { colors: ['#63be7b', '#ffeb84', '#f8696b'] } },
  ],
})
```

With `heatmap: true`, the smallest value of the column has no color, and the largest has the strongest. Rows hidden by a filter count too. The colors follow every edit. With `dataSource`, set `min` and `max`, since only loaded rows are known.

### Choose the colors

Pass two or three colors, from low to high. The text turns dark or light so that it stays readable.

```ts
{ key: 'delay', type: 'numeric', heatmap: { colors: ['#63be7b', '#ffeb84', '#f8696b'] } } // less is better
{ key: 'profit', type: 'numeric', heatmap: { mid: 0, colors: ['#f8696b', '#ffffff', '#5a8ac6'] } } // losses and gains
```

`mid` is the value of the middle color. Without `colors`, the color is the CSS variable `--rg-heat`, which also has a value for the dark theme.

### From the toolbar

Users add, change and remove heatmaps, bars and icons with one toolbar button. The choice applies to the whole column and can be undone. `setColumnLook` does the same, and `getState()` includes the choices so that you can save them.

```ts
grid.setColumnLook('profit', { heatmap: true, bar: false }) // null returns to the settings of the column
```

### Compare columns

Each column has its own scale. To compare columns, such as the hours of a day, give them the same `min` and `max`.

```ts
const hours = ['9:00', '10:00', '11:00'].map((key) => ({ key, title: key, type: 'numeric', heatmap: { min: 0, max: 50 } }))
```

### With other settings

`heatmap` can be used together with [`icons` and `bar`](#icons-bars-and-sparklines). It covers the background color of the cell itself, as in Excel, but errors, search hits and a `className` from `cells` show over it. A `renderer` replaces it.

### In Excel files

`writeXlsx` keeps it as a color scale of Excel, so the colors change with the values there too. Excel keeps the text black, so choose light colors for files. If you export only some rows, the scale fits those rows. `readXlsx` reads the values, but not the heatmap setting.

## Validation

Return `false` or a message from `validator` to mark a cell. The message shows when the pointer is on the cell, and is read out by screen readers. `required` marks empty cells.

```ts
const grid = new Grid(element, {
  data: [
    { email: 'aoi@example.com', age: 34 },
    { email: 'ben.example.com', age: 210 },
    { email: null, age: 27 },
  ],
  columns: [
    { key: 'email', title: 'Email', width: 200, required: true, validator: (v) => /@/.test(String(v)) || 'Enter an email address' },
    { key: 'age', title: 'Age', type: 'numeric', validator: (v) => v === null || (v >= 0 && v <= 130) || 'Enter 0 to 130' },
  ],
})

// Check all
console.log(grid.validate())
```

`grid.validate()` checks every row, including those hidden by a filter, and returns the invalid cells. Call it before saving. The `invalid` event fires when an edit leaves an error in the edited cells.

### Rules that depend on the row

`required` and `readOnly` also take a function, which decides for each row. It receives the same object as `cells`, with the row in `rowData`. Clear an item below, or tick Shipped, and the quantity follows at once.

```ts
const grid = new Grid(element, {
  data: [
    { item: 'Paper', qty: 10, shipped: true },
    { item: 'Ink', qty: null, shipped: false },
    { item: null, qty: null, shipped: false },
  ],
  columns: [
    { key: 'item', title: 'Item', width: 140 },
    { key: 'qty', title: 'Qty', type: 'numeric', width: 100,
      required: ({ rowData }) => !!rowData.item, // Only when the row has an item
      readOnly: ({ rowData }) => rowData.shipped }, // No changes after shipping
    { key: 'shipped', title: 'Shipped', type: 'checkbox', width: 100 },
  ],
})
```

Which setting to use:

| Setting | Use it for |
|---|---|
| `required` | A cell that must not be empty |
| `readOnly` | A cell that users must not change |
| `validator` | Any other rule for the value, or your own message |
| `cells` | Rules across several columns, and the look of cells |

- Errors are checked in the order `required`, `type`, `validator`, and the first one is shown.
- A cell is read-only if any setting says so: `readOnly` of the grid, the column, `cells` or the format. Returning `false` in one does not unlock the others.
- Users cannot remove, rename or change the type of a column that has a `readOnly` function, as with `readOnly: true`.
- Filling in an item can make an empty quantity in the same row an error. The `invalid` event does not report it, because the quantity was not edited, but `grid.validate()` does.

## Custom cells

Start with `formatter`, which only changes the text, and use the others when that is not enough.

| Option | Use it for |
|---|---|
| `formatter` | Showing other text. Filtering and search use it too |
| `parser` | Turning typed or pasted text into your value |
| `renderer` | Drawing anything inside the cell |
| `editor` | Your own input control |

```ts
const grid = new Grid(element, {
  data: [
    { task: 'Design', done: 100 },
    { task: 'Build', done: 45 },
    { task: 'Test', done: 10 },
  ],
  columns: [
    { key: 'task', title: 'Task', width: 140 },
    { key: 'done', title: 'Progress (double-click)', type: 'numeric', width: 230,
      renderer: (el, value) => {
        const bar = document.createElement('div')
        bar.style.cssText = `width:${value}%;height:12px;margin-top:4px;background:#1a5fd0`
        el.replaceChildren(bar)
      },
      editor: (host, { value, commit }) => {
        const input = document.createElement('input')
        input.type = 'range'
        input.value = value
        input.addEventListener('change', () => commit(Number(input.value)))
        host.append(input)
        input.focus()
      } },
  ],
})
```

When a renderer shows text that users typed, set it with `textContent`, not `innerHTML`. If you return a string, the grid shows it safely for you.

## Events

Write `onXxx` in the options, or call `grid.on('xxx', …)` later. `on` returns a function that stops listening. Options that start with `before` run first, and returning `false` cancels the action.

```ts
const grid = new Grid(element, {
  data: [['Apple', 3], ['Pear', 5], ['Plum', 8]],
  columns: [{ title: 'Fruit', width: 140 }, { title: 'Count', type: 'numeric' }],
  onChange: (changes, source) => console.log('change', source, changes),
  onSelect: (ranges) => console.log('select', ranges),
  // Return false to cancel
  beforeRowsRemove: (rows) => rows.length < 3,
})
```

`source` tells where a change came from: `edit`, `paste`, `cut`, `clear`, `fill`, `merge`, `move`, `undo`, `redo`, `api` for your own method calls, or `auto` for spare rows added by the grid.

All names are in the [event list](#event-list).

## Selection and clipboard

Drag to select a range, and hold Ctrl to add more. Copy and paste work with Excel and Google Sheets in both directions.

```ts
const grid = new Grid(element, {
  data: [
    ['Mon', 10, 100], ['Tue', 20, 200], ['Wed', 30, 300],
    [null, null, null], [null, null, null], [null, null, null],
  ],
  columns: [{ title: 'Day' }, { title: 'A', type: 'numeric' }, { title: 'B', type: 'numeric' }],
})
```

Things to try:

- Copy the selected range and paste it on the empty rows
- Select a larger area before pasting: the values repeat to fill it
- Drag the small square at the corner: `10, 20, 30` and `Mon, Tue, Wed` continue
- Drag the edge of the selection to move the cells

### On a phone

- Tap a cell to select it, and tap again to edit
- Drag the round handles at the corners to select a range. Swiping anywhere else scrolls
- Copy, paste and autofill with the buttons next to the selection. After `Autofill`, the next drag of the handle fills cells instead of selecting

Set `touchBar: false` to hide the buttons.

### Limit what users can do

| Option | Effect |
|---|---|
| `selectionMode: 'single'` | Only one cell at a time |
| `fillHandle: false` | No autofill. `'vertical'` keeps one direction |
| `allowMoveCells: false` | No moving by the edge |
| `beforeCopy` / `beforePaste` | Change or stop the data |

## Merge cells

Users merge from the toolbar, the context menu or with Ctrl+M. Set `merges` to start with merged cells. Merges are kept when copying, also to and from Excel.

```ts
const grid = new Grid(element, {
  data: [
    ['Tokyo', 'Shibuya', 420], [null, 'Ueno', 380],
    ['Osaka', 'Umeda', 510], [null, 'Namba', 470],
  ],
  columns: [{ title: 'City' }, { title: 'Store' }, { title: 'Sales', type: 'numeric' }],
  merges: [
    { top: 0, left: 0, bottom: 1, right: 0 },
    { top: 2, left: 0, bottom: 3, right: 0 },
  ],
})

// Merge / unmerge the selection
grid.toggleMerge()
```

Merging keeps the first value that is not empty. While the grid is sorted, filtered, grouped or split into pages, cells look unmerged, and the merges come back afterwards. Read them with `getMerges()`.

## Formatting and comments

There are two ways to format cells. Formats set by users, from the toolbar or the context menu, or with `setFormat` belong to a cell and can be saved. `cells` calculates the look from the current values, so it suits conditional formatting.

```ts
const grid = new Grid(element, {
  data: [
    { item: 'Rent', plan: 1200, actual: 1200 },
    { item: 'Travel', plan: 300, actual: 460 },
    { item: 'Supplies', plan: 150, actual: 90 },
  ],
  columns: [
    { key: 'item', title: 'Item', width: 140 },
    { key: 'plan', title: 'Plan', type: 'numeric' },
    { key: 'actual', title: 'Actual', type: 'numeric' },
  ],
  formats: [{ sourceRow: 1, key: 'actual', format: { comment: 'Includes the trade show' } }],
  cells: ({ column, rowData }) => (column.key === 'actual' && rowData.actual > rowData.plan ? { format: { color: '#a32014', bold: true } } : undefined),
})

// Highlight the selection
grid.setFormat({ background: '#fff1a8' })

// Outline
grid.setBorder('outer', '2px solid #333')
```

```ts
const saved = JSON.stringify(grid.getFormats())
new Grid(element, { data, columns, formats: JSON.parse(saved) })
```

A format can set `bold`, `italic`, `underline`, `fontSize`, `color`, `background`, `align`, `valign`, `border`, [`numberFormat`](#number-and-date-formats), `comment`, `readOnly` and `className`. Use `allowFormat: false` and `allowComment: false` to remove these from the toolbar and the menu.

`fontSize` is in points, as in Excel. 11 is the normal size of the table, so 22 is twice as large. Rows grow to fit larger text, unless their height was set by hand or `autoRowHeight` is off.

```ts
grid.setFormat({ fontSize: 16, bold: true })
```

## Formulas

Set `formulas: true` to calculate text that starts with `=`. References are A1 style and follow rows and columns when they are inserted, removed or moved.

```ts
const grid = new Grid(element, {
  formulas: true,
  data: [
    { name: 'Design', qty: 1, price: 1800, total: '=B1*C1' },
    { name: 'Assembly', qty: 3, price: 450, total: '=B2*C2' },
    { name: 'Total', qty: null, price: null, total: '=SUM(D1:D2)' },
  ],
  columns: [
    { key: 'name', title: 'Item', width: 140 },
    { key: 'qty', title: 'Qty', type: 'numeric' },
    { key: 'price', title: 'Price', type: 'numeric' },
    { key: 'total', title: 'Amount', type: 'numeric', format: { useGrouping: true } },
  ],
})
```

The formula bar above the grid shows the formula of the selected cell. `getValue` returns the result, and `getRawValue` returns the formula.

- More than 110 functions work, including `SUMIFS`, `VLOOKUP`, `XLOOKUP`, `IF` and `TEXT`. `formulaFunctions` lists them all
- Write function names in English, separate arguments with commas and use a decimal point, in every language
- References to other sheets, results that spill over several cells and named ranges are not supported

If a value only depends on its own row, `compute` in [Columns](#columns) is simpler.

## Rows and columns

Users add, remove, move, hide and freeze rows and columns from the context menu or by dragging the headers. Each has a method too, and all of them can be undone.

```ts
const grid = new Grid(element, {
  data: Array.from({ length: 12 }, (_, i) => ({ no: i + 1, task: 'Task ' + (i + 1) })),
  columns: [{ key: 'no', title: 'No.', type: 'numeric', width: 70 }, { key: 'task', title: 'Task', width: 180 }],
  fixedRows: 1,
  rowCheck: true,
})

// Insert a row at 2
grid.insertRows(1, [{ no: 0, task: 'New' }])

// Remove row 2
grid.removeRows(1)

// Undo
grid.undo()
```

| Rows | Columns |
|---|---|
| `insertRows` / `removeRows` | `insertColumns` / `removeColumns` |
| `moveRows` | `moveColumns` |
| `hideRows` / `showRows` | `hideColumns` / `showColumns` |
| `freezeRows` | `freezeColumns` |
| `setRowHeight` | `setColumnWidth` / `fitColumns` |

Rows grow to fit wrapped text, line breaks and larger text. Double-click the border of a row header to return a height set by hand to automatic. `autoRowHeight: false` gives all rows the height of `rowHeight`.

New rows get the `defaultValue` of each column. Use `minSpareRows` to keep empty rows at the end, and `allowInsertRow`, `allowRemoveRow` and similar options to take actions away from users.

## Sort and filter

Open the menu in a column header to sort, choose values, or set a condition. Rows can be sorted by several columns.

```ts
const grid = new Grid(element, {
  data: rows,
  columns: [
    { key: 'customer', title: 'Customer', width: 170 },
    { key: 'area', title: 'Area' },
    { key: 'qty', title: 'Qty', type: 'numeric', summary: 'sum' },
    { key: 'due', title: 'Due', type: 'date' },
  ],
  initialState: { sort: [{ key: 'area', order: 'asc' }, { key: 'qty', order: 'desc' }] },
})

// Qty 150 or more
grid.setFilter('qty', { conditions: [{ op: 'gte', value: 150 }] })

// Clear
grid.setFilter('qty', null)
grid.setSort(null)
```

A filter can have `values` (a list of shown texts), `contains`, or `conditions`. Conditions use `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `between`, `contains`, `notContains`, `startsWith`, `endsWith`, `empty` and `notEmpty`. Totals in the bottom row only count the rows that are left.

### Search

Ctrl+F opens a search box that also finds rows outside the screen. From code, use `search(text)` and `findNext()`.

## Grouping and subtotals

`groupBy` gathers rows with the same value under a heading. Columns with `summary` show a subtotal in each heading. `groupText` changes what counts as the same, such as dates in the same month.

```ts
const grid = new Grid(element, {
  data: rows,
  groupBy: ['area', 'due'],
  columns: [
    { key: 'customer', title: 'Customer', width: 200 },
    { key: 'area', title: 'Area' },
    { key: 'due', title: 'Due', type: 'date', groupText: (date) => date.slice(0, 7) },
    { key: 'qty', title: 'Qty', type: 'numeric', summary: 'sum' },
  ],
})

// Collapse all
grid.collapseAll()

// Group by area only
grid.setGroupBy(['area'])

// Ungroup
grid.setGroupBy([])
```

Users can change the groups from the header menu or the [side panel](#panels-and-menus). Add `groupFooter: true` for a subtotal row at the end of each group, and `groupCollapsed: true` to start closed. Heading rows exist only on screen: they are not in `getData()`, CSV or Excel files.

## Tree rows

Keep rows in a flat list and give each one the id of its parent.

```ts
const grid = new Grid(element, {
  tree: { id: 'id', parent: 'parentId' },
  data: [
    { id: 1, parentId: null, name: 'Design', days: 8 },
    { id: 2, parentId: 1, name: 'Requirements', days: 3 },
    { id: 3, parentId: 1, name: 'Screens', days: 5 },
    { id: 4, parentId: null, name: 'Build', days: 20 },
    { id: 5, parentId: 4, name: 'List view', days: 20 },
  ],
  columns: [{ key: 'name', title: 'Task', width: 220 }, { key: 'days', title: 'Days', type: 'numeric' }],
})

// Expand all
grid.expandAll()

// Collapse all
grid.collapseAll()
```

Alt+Right and Alt+Left open and close a row. Removing a parent also removes its children. If your data is nested, `flattenTree(data, 'children')` turns it into this form. It names the properties `id` and `parent`.

## Row detail

Open a row to show more below it. `rows` names a property with a list, and shows the list as a grid. An array, such as `rows: ['lines', { key: 'payments', title: 'Payments' }]`, shows several lists one below the other. Edits go back into the row, so undo, `change` and `getChanges()` work as for a cell. The search, `toCsv` and `writeXlsx` only cover columns. To include a list there, add a column for it too.

```ts
const grid = new Grid(element, {
  data: [
    { order: 'A001', total: 3200, lines: [{ item: 'Bolt', amount: 2000 }, { item: 'Shipping', amount: 1200 }] },
    { order: 'A002', total: 800, lines: [{ item: 'Case', amount: 800 }] },
    { order: 'A003', total: 0, lines: [] },
  ],
  columns: [{ key: 'order', title: 'Order', width: 160 }, { key: 'total', title: 'Total', type: 'numeric' }],
  detail: {
    rows: {
      key: 'lines',
      columns: [{ key: 'item', title: 'Item', width: 160 }, { key: 'amount', title: 'Amount', type: 'numeric' }],
    },
  },
})
```

To show anything else, use `render`. It receives an element to fill, and can return a function that cleans up when the detail closes.

```ts
const grid = new Grid(element, {
  data: [
    { name: 'Bolt', stock: 120, note: 'Keep dry.' },
    { name: 'Case', stock: 8, note: 'Fragile. Do not stack.' },
  ],
  columns: [{ key: 'name', title: 'Name', width: 160 }, { key: 'stock', title: 'Stock', type: 'numeric' }],
  detail: {
    height: 60,
    canOpen: (row) => !!row.note,
    render: (host, { rowData }) => {
      const p = document.createElement('p')
      p.textContent = rowData.note
      host.append(p)
    },
  },
})
```

## Panels and menus

The toolbar and the formula bar are shown above the grid from the start. On narrow screens the toolbar stays in one row and scrolls sideways. Turn them off, or choose the buttons, with options.

```ts
const grid = new Grid(element, {
  formulas: true,
  // true, false, or the buttons to show. null is a divider
  toolbar: ['undo', 'redo', null, 'bold', 'color', 'background', null, 'merge'],
  formulaBar: true,
  columns: [
    { key: 'item', title: 'Item', width: 150 },
    { key: 'qty', title: 'Qty', type: 'numeric', width: 90 },
    { key: 'price', title: 'Price', type: 'numeric', width: 90 },
    { key: 'sum', title: 'Amount', type: 'numeric' },
  ],
  data: [
    { item: 'Hex bolt M8', qty: 120, price: 40, sum: '=B1*C1' },
    { item: 'Bearing 6204', qty: 40, price: 680, sum: '=B2*C2' },
    { item: 'Total', sum: '=SUM(D1:D2)' },
  ],
})
```

Both are left out while the grid is lower than 240 pixels, so that the rows stay visible. The toolbar is also left out with `readOnly`, and buttons follow options such as `allowFormat` and `allowMerge`.

`sidePanel` adds a panel for showing, ordering, grouping and filtering columns. `statusBar` shows the row count and the totals of the selection.

```ts
const grid = new Grid(element, {
  data: rows,
  sidePanel: 'columns',
  statusBar: true,
  columns: [
    { key: 'customer', title: 'Customer', width: 170 },
    { key: 'area', title: 'Area' },
    { key: 'qty', title: 'Qty', type: 'numeric' },
    { key: 'price', title: 'Price', type: 'numeric' },
  ],
  // Add your own item to the context menu
  contextMenu: (items) => [...items, null, { label: 'My action', run: () => {} }],
})
```

`contextMenu` and `columnMenu` receive the built-in items and return the ones to show, so you can add, remove or reorder them. Built-in items have an `id`. Set either to `false` to remove the menu.

## Pagination

Scrolling handles large data well, so pages are optional.

```ts
const grid = new Grid(element, {
  data: rows,
  pagination: { pageSize: 20, pageSizes: [10, 20, 50] },
  columns: [
    { key: 'id', title: 'ID' },
    { key: 'customer', title: 'Customer', width: 180 },
    { key: 'status', title: 'Status' },
  ],
})
```

To page on a server, add `remoteData: true` and tell the grid the total. It then only reports what the user asked for.

```ts
const load = async () => {
  grid.setLoading(true)
  const { rows, total } = await fetchOrders({ sort: grid.getSort(), filters: grid.getFilters(), page: grid.getPage().page })
  grid.updateOptions({ data: rows, pagination: { pageSize: 50, total } })
  grid.setLoading(false)
}
const grid = new Grid(element, { columns, remoteData: true, pagination: { pageSize: 50 }, onSort: load, onFilter: load, onPage: load })
load()
```

## Load from a server

Only the rows on screen are drawn, so up to 1,000,000 rows can be passed as `data`. When the data should stay on a server, use `dataSource`: rows are requested as the user scrolls.

```ts
const grid = new Grid(element, {
  columns: [
    { key: 'id', title: 'ID', type: 'numeric', readOnly: true },
    { key: 'name', title: 'Store', width: 200 },
  ],
  dataSource: {
    blockSize: 100,
    getRows: async ({ start, end, sort, signal }) => {
      // In a real app: await fetch('/api/stores', { method: 'POST', body: JSON.stringify({ start, end, sort }), signal })
      await new Promise((done) => setTimeout(done, 300))
      signal.throwIfAborted()
      const total = 1_000_000
      const down = sort[0]?.order === 'desc'
      const rows = Array.from({ length: Math.min(end, total) - start }, (_, i) => {
        const id = down ? total - start - i : start + i + 1
        return { id, name: 'Store ' + id }
      })
      return { rows, total }
    },
  },
  statusBar: true,
})
```

- `getRows` receives `start`, `end`, `sort`, `filters` and a `signal` to pass to `fetch`
- Leave out `total` if you do not know it, and the grid grows while there is more
- Return `summary` to show totals of all rows
- Sorting or filtering loads the rows again, so save edits in `onChange`
- Add and remove rows on the server, then call `reloadRows()`
- A failed request is retried up to 3 times. `loadError` tells you about it

## Live updates

`syncRows` applies rows that changed elsewhere. It needs `rowId` to find them. Only the properties you pass are updated, and the selection, scroll position and unsaved edits stay.

```ts
const grid = new Grid(element, {
  rowId: 'code',
  flashChanges: true,
  data: Array.from({ length: 30 }, (_, i) => ({ code: 'S' + (100 + i), price: 1000 + i * 10 })),
  columns: [
    { key: 'code', title: 'Code' },
    { key: 'price', title: 'Price', type: 'numeric', format: { useGrouping: true } },
    { key: 'memo', title: 'Memo (editable)', width: 200 },
  ],
})

// Receive an update
const code = 'S' + (100 + Math.floor(Math.random() * 7))
grid.syncRows({ upsert: [{ code, price: Math.round(900 + Math.random() * 400) }] })
```

```ts
socket.onmessage = (e) => grid.syncRows({ upsert: JSON.parse(e.data) })
grid.syncRows({ remove: ['S101'] })
```

You can call it as often as updates arrive: calls close together are drawn once.

### Streaming

`stream` appends rows as they arrive, so the first ones show before the response ends.

```ts
import { readNdjson } from 'rangegrid'

await grid.stream(readNdjson(await fetch('/api/logs'))) // one JSON row per line
```

## Excel and CSV

Reading and writing `.xlsx` is in a separate entry, `rangegrid/xlsx`, so it is only loaded when you use it. No other library is needed.

```ts
const grid = new Grid(element, {
  data: [
    { item: 'Chair', qty: 4, price: 128 },
    { item: 'Desk', qty: 2, price: 345 },
  ],
  columns: [
    { key: 'item', title: 'Item', width: 140 },
    { key: 'qty', title: 'Qty', type: 'numeric' },
    { key: 'price', title: 'Price', type: 'numeric' },
  ],
})

// Download .xlsx
download(await writeXlsx(grid, { sheetName: 'Orders' }), 'orders.xlsx')

// Show CSV
console.log(grid.toCsv())
```

Values, types, [number and date formats](#number-and-date-formats), formats, [lines, stripes and headers](#lines-headers-and-spacing), merged cells, widths, frozen panes, formulas, [icons, bars and sparklines](#icons-bars-and-sparklines), and [heatmaps](#heatmap) are written. Pass an array of `{ grid, options }` to make several sheets.

### Open a file

```ts
import { readXlsx, sheetToOptions } from 'rangegrid/xlsx'

const [sheet] = await readXlsx(file, { formulas: true }) // file: a Blob, such as from <input type="file">
grid.updateOptions(sheetToOptions(sheet, { header: true })) // the first row becomes the titles
```

To load into columns you already have, pass `columns` to `sheetToOptions`: values go to the column with the same title.

### CSV

`toCsv()` returns the rows as they are on screen. For a file that opens in Excel, put `'\uFEFF'` at the start, and use `sanitize: true` when the data comes from users, so that text such as `=cmd` is not run as a formula.

## Theme

Set `theme` to `'light'`, `'dark'` or `'auto'`, which follows the device.

```ts
const grid = new Grid(element, {
  theme: 'dark',
  data: [{ name: 'Aoi', score: 82 }, { name: 'Ben', score: 74 }],
  columns: [{ key: 'name', title: 'Name' }, { key: 'score', title: 'Score', type: 'numeric' }],
})

// Light
grid.updateOptions({ theme: 'light' })

// Dark
grid.updateOptions({ theme: 'dark' })

// Match the device
grid.updateOptions({ theme: 'auto' })
```

Colors and the font are CSS variables. Set them on the container or any element around it.

```css
.my-grid {
  --rg-accent: #2e7d32;
  --rg-head: #eef3ee;
  --rg-font: 14px/1.4 system-ui, sans-serif;
}
```

| Variable | Used for |
|---|---|
| `--rg-bg` / `--rg-ink` | Background and text |
| `--rg-line` | Lines between cells |
| `--rg-head` / `--rg-head-ink` | Headers |
| `--rg-accent` / `--rg-accent-ink` | Selection border and buttons |
| `--rg-area` / `--rg-hit` | Selected area, highlighted headers |
| `--rg-invalid` / `--rg-invalid-ink` | Errors |
| `--rg-readonly` | Read-only text |
| `--rg-good` / `--rg-fair` / `--rg-poor` | High, middle and low icons |
| `--rg-bar` / `--rg-bar-negative` | Bars |
| `--rg-heat` | Heatmap color of the largest value |
| `--rg-stripe` | Every other row with `stripes: true` |

[Lines, headers and spacing](#lines-headers-and-spacing) are options.

## Lines, headers and spacing

Change the look of the whole grid with options. All of them can be changed later with `updateOptions`.

```ts
const grid = new Grid(element, {
  gridLines: { vertical: false, horizontal: { color: '#c9d3df' } },
  stripes: true,
  headerStyle: { background: '#1f3a5f', color: '#ffffff' },
  cellPadding: { x: 14, y: 4 },
  data: [
    { name: 'Hex bolt M8', qty: 120, price: 40 },
    { name: 'Bearing 6204', qty: 40, price: 680 },
    { name: 'Aluminum plate', qty: 8, price: 3200 },
    { name: 'Control panel', qty: 1, price: 96000 },
  ],
  columns: [
    { key: 'name', title: 'Item' },
    { key: 'qty', title: 'Qty', type: 'numeric' },
    { key: 'price', title: 'Price', type: 'numeric', format: '#,##0' },
  ],
})

// Dotted lines
grid.updateOptions({ gridLines: { style: 'dotted', color: '#8a97a8' } })

// No lines
grid.updateOptions({ gridLines: false })

// Stripes off
grid.updateOptions({ stripes: false })
```

| Option | Examples |
|---|---|
| `gridLines` | `false`, `'horizontal'`, `{ style: 'dotted', color: '#bbb' }`, `{ vertical: false, horizontal: { width: 2 } }` |
| `stripes` | `true`, `'#f4f8ff'` |
| `headerStyle` | `{ background: '#1f3a5f', color: '#fff', bold: false, align: 'center' }` |
| `cellPadding` | `12`, `{ x: 12, y: 6 }` |

`headerStyle` of a column takes priority over that of the grid. The variable `--rg-stripe` sets the color of `stripes: true`, also for the dark theme.

### Borders of cells

Users draw borders from the toolbar: all sides, the outside, the inside or one side, with a line style and a color. `setBorder` does the same.

```ts
grid.setBorder('outer', '2px solid #333')
grid.setBorder('inside', '1px dashed #999', { top: 0, left: 0, bottom: 4, right: 2 })
```

### In Excel files

`writeXlsx` keeps lines, stripes, headers and borders. Excel has only a few thicknesses, so widths become the closest one. It has no setting for the space inside cells, so `cellPadding` is not kept.

## Language

The grid uses the `lang` of your page, or the language of the browser. Set `locale` to choose one. It changes menus and messages, how numbers are written, the calendar, and the sort order of text.

```ts
const grid = new Grid(element, {
  locale: 'de',
  statusBar: true,
  data: [{ date: '2027-01-05', amount: 1234.5 }, { date: '2027-01-12', amount: 980 }],
  columns: [
    { key: 'date', title: 'Date', type: 'date' },
    { key: 'amount', title: 'Amount', type: 'numeric', width: 150, format: { style: 'currency', currency: 'EUR' } },
  ],
})
```

English is built in. Import the others you need:

```ts
import { Grid, registerLocales } from 'rangegrid'
import { de, fr } from 'rangegrid/locales'

registerLocales({ de, fr })
const grid = new Grid(element, { data, columns, locale: 'de' })

grid.updateOptions({ locale: 'fr' }) // switch at any time
```

| Tag | Language | Import |
|---|---|---|
| `en` | English | built in |
| `zh-CN` | Chinese, simplified | `zhCN` |
| `zh-TW` | Chinese, traditional | `zhTW` |
| `ja` | Japanese | `ja` |
| `ko` | Korean | `ko` |
| `de` | German | `de` |
| `fr` | French | `fr` |
| `es` | Spanish | `es` |
| `pt-BR` | Portuguese, Brazil | `ptBR` |

To enable all of them, use `registerLocales(locales)`. A regional tag such as `de-AT` uses the closest text, and unknown languages use English.

### Numbers

In German, 1234.5 is shown and typed as `1234,5`, and copied that way so that a German Excel reads it. `getValue`, `getData` and `toCsv` always use plain numbers with a decimal point.

### Change the text or add a language

`labels` replaces single texts. For a new language, start from English.

```ts
new Grid(element, { data, labels: { empty: 'Nothing here yet' } })

import { en } from 'rangegrid/locales'
registerLocales({ it: { ...en, copy: 'Copia', cut: 'Taglia' } })
```

Dates are always shown as `2027-01-05`. Use `formatter` for another style. Right-to-left layout is not supported.

## Keyboard and accessibility

Everything can be done from the keyboard. On a Mac, use Cmd in place of Ctrl.

| Key | Action |
|---|---|
| Arrows, Tab, Enter | Move |
| Shift + arrows | Extend the selection |
| Ctrl + arrows | Jump to the edge of the data |
| Home / End, Ctrl + Home / End | Start / end of the row, or of the grid |
| Enter, F2, or just type | Edit |
| Esc | Cancel editing |
| Alt + Enter | New line in a cell |
| Ctrl + Enter while editing | Fill the whole selection |
| Ctrl + C / X / V | Copy, cut, paste |
| Ctrl + Z / Y | Undo, redo |
| Ctrl + D / R | Fill down / right |
| Ctrl + M | Merge or unmerge |
| Ctrl + B / I / U | Bold, italic, underline |
| Ctrl + F | Search |
| Ctrl + A | Select all |
| Shift + Space / Ctrl + Space | Select rows / columns |
| Ctrl + + / Ctrl + - | Insert / remove the selected rows or columns |
| Shift + F10 | Context menu |
| Alt + Shift + Down | Column menu |
| Alt + Down | Open the choices or calendar |
| Alt + Right / Left | Expand / collapse a row |

Set `enterKey: 'move'` to go down with Enter as in Excel, and use `beforeKeyDown` to stop or replace a key.

### Screen readers

The active cell, the size of the selection, errors and results of sorting are announced. Give the grid a name with `ariaLabel`. The structure of rows and cells is not exposed to screen readers yet.

## Browsers and limits

All automated tests run in Chrome. The main operations were also checked in Firefox 162, in WebKit on macOS (the engine of Safari) and in WebKitGTK, and the demo was operated by hand on an Android phone.

Reading and writing `.xlsx` needs Chrome 103, Safari 16.4, Firefox 113 or later.

### Good to know

- Merged cells look unmerged, and rows cannot be moved, while the grid is sorted, filtered, grouped, split into pages, or used as a tree
- With `dataSource`, adding and removing rows, merging, grouping, trees, pages and formulas are not available
- `getChanges()` does not include the order of rows. Use `rowsMove` or `getData()` if you store it

### Not available yet

Pivot tables, full charts, right-to-left layout, table structure for screen readers, and `.xls` files.

## Options

Pass these to `new Grid(element, options)` or as props. Change them later with `updateOptions`. For `onXxx`, see the [event list](#event-list).

| Name | Type | Description |
|---|---|---|
| `data` | `Row[]` | Rows, as objects or arrays. The array you pass is not modified |
| `columns` | `Column[]` | Column settings. Made from the data if left out: nested objects are spread over several columns |
| `colHeaders` | `boolean` | Column headers (default: `true`) |
| `rowHeaders` | `boolean \| ((row: { row: number; sourceRow: number; rowData: any }) => string)` | Row numbers. A function can return other text (default: `true`) |
| `rowHeaderWidth` | `number` | Width of the row numbers |
| `rowCheck` | `boolean` | Checkboxes for choosing rows, next to the row numbers (default: `false`) |
| `autoRowHeight` | `boolean` | Grows rows to fit wrapped text and line breaks. On by default. Heights set by hand take priority (default: `true`) |
| `rowHeight` | `number` | Row height in pixels. With autoRowHeight, the smallest height. Defaults to 28 (default: `28`) |
| `colWidth` | `number \| 'auto'` | Width of columns without their own. 'auto', the default, fits each column to its header and values (default: `'auto'`) |
| `headerHeight` | `number` | Height of one header line. Defaults to 30, or more if headerStyle has larger text (default: `30`) |
| `gridLines` | `boolean \| 'horizontal' \| 'vertical' \| GridLines` | Lines between cells. false hides them, and 'horizontal' or 'vertical' keeps only one direction |
| `stripes` | `boolean \| string` | Background color for every other row. true uses --rg-stripe (default: `false`) |
| `headerStyle` | `HeaderStyle` | Look of the column headers |
| `cellPadding` | `number \| { x?: number; y?: number }` | Space in pixels between the text and the edges of cells. A number sets the left and right. y adds to the height of rows |
| `currency` | `string` | Currency offered first in the toolbar, such as 'EUR'. Defaults to the one that fits the language |
| `stretchCols` | `'last' \| 'all'` | Fills spare width with the last column or with all columns |
| `fixedRows` | `number` | Number of rows frozen at the top (default: `0`) |
| `fixedCols` | `number` | Number of columns frozen at the left (default: `0`) |
| `fixedRowsBottom` | `number` | Number of rows frozen at the bottom (default: `0`) |
| `fixedColsEnd` | `number` | Number of columns frozen at the right (default: `0`) |
| `readOnly` | `boolean` | Blocks all editing by the user (default: `false`) |
| `contextMenu` | `boolean \| ((items: (MenuItem \| null)[], cell: CellEvent \| null) => (MenuItem \| null)[])` | Context menu. A function receives the built-in items, and returns the ones to show (default: `true`) |
| `columnMenu` | `boolean \| ((items: (MenuItem \| null)[], key: Key) => (MenuItem \| null)[])` | Sort and filter menu in the column headers. A function works as in contextMenu (default: `true`) |
| `allowFormat` | `boolean` | Formatting by the user, from the toolbar, the context menu and with Ctrl+B / I / U (default: `true`) |
| `allowComment` | `boolean` | Comments by the user, from the context menu and with Ctrl+Alt+M (default: `true`) |
| `formats` | `FormattedCell[]` | Formats and comments to start with. Applied again on every setData |
| `allowInsertRow` | `boolean` | Adding rows, including the ones added by a paste (default: `true`) |
| `allowRemoveRow` | `boolean` | Removing rows (default: `true`) |
| `allowInsertColumn` | `boolean` | Adding columns (default: `true`) |
| `allowRemoveColumn` | `boolean` | Removing columns. Users can never remove read-only columns (default: `true`) |
| `allowRenameColumn` | `boolean` | Renaming columns. Users can never rename read-only columns (default: `true`) |
| `allowColumnType` | `boolean \| ColumnType[] \| ((key: Key) => boolean \| ColumnType[])` | Changing the type of columns by the user, from the toolbar and the menus. An array chooses the types to offer, and a function decides for each column. Users can never change read-only, calculated and password columns, or ones with their own renderer or editor. Off with remoteData and dataSource (default: `true`) |
| `merges` | `Range[]` | Merged cells to start with, as source row numbers and column positions. Applied again on every setData |
| `allowMerge` | `boolean` | Merging by the user, from the toolbar, the context menu and with Ctrl+M (default: `true`) |
| `enterKey` | `'edit' \| 'move'` | What Enter does on a selected cell. 'move' goes down, as in Excel (default: `'edit'`) |
| `allowColumnLayout` | `boolean` | Moving, hiding and freezing columns by the user (default: `true`) |
| `search` | `boolean` | Opens the search box with Ctrl+F. The browser's own search cannot find rows that are off screen (default: `true`) |
| `theme` | `'light' \| 'dark' \| 'auto'` | Colors. 'auto' follows the device (default: `'light'`) |
| `locale` | `'auto' \| 'en' \| (string & {})` | Language of the interface and numbers. 'auto' uses the lang of the page, then the browser's language. English is built in, and registerLocales adds the others (default: `'auto'`) |
| `labels` | `Partial<Labels>` | Replaces parts of the interface text |
| `createRow` | `() => Row` | Makes the object for a new row |
| `createColumn` | `() => Column` | Makes the settings for a new column. A unique key is added if left out |
| `cells` | `(ctx: CellContext) => CellMeta \| undefined` | Settings for each cell |
| `allowRowLayout` | `boolean` | Moving, hiding and freezing rows by the user (default: `true`) |
| `allowMoveCells` | `boolean` | Moving cells by dragging the edge of the selection. Ctrl copies instead (default: `true`) |
| `fillHandle` | `boolean \| 'vertical' \| 'horizontal'` | Autofill handle. 'vertical' or 'horizontal' limits the direction (default: `true`) |
| `touchBar` | `boolean` | Shows copy, paste and autofill buttons next to a selection made by touch (default: `true`) |
| `selectionMode` | `'single' \| 'range' \| 'multiple'` | What can be selected: one cell, one range, or several ranges with Ctrl (default: `'multiple'`) |
| `outsideClickDeselects` | `boolean` | Clears the selection on a click outside the grid (default: `false`) |
| `minSpareRows` | `number` | Number of empty rows always kept at the end (default: `0`) |
| `minRows` | `number` | Smallest number of rows (default: `0`) |
| `maxRows` | `number` | Largest number of rows |
| `maxCols` | `number` | Largest number of columns (default: `16383`) |
| `loading` | `boolean \| string` | Covers the grid with a loading message. A string replaces the message (default: `false`) |
| `emptyText` | `string \| false` | Message for an empty grid. false hides it |
| `tree` | `TreeOptions` | Shows rows as an expandable tree. Merging and moving rows are off while it is used |
| `groupBy` | `Key[]` | Groups rows by these columns, with a count and subtotals (for columns with summary). Each key adds a level (default: `[]`) |
| `groupFooter` | `boolean` | Adds a subtotal row at the end of each group (default: `false`) |
| `groupCollapsed` | `boolean` | Starts with groups closed (default: `false`) |
| `dataSource` | `DataSource` | Loads rows from a server while scrolling, in place of data. Sorting and filtering are done by the server. Adding and removing rows, merging, grouping, trees, pages and formulas are off |
| `rowId` | `Key` | Property that identifies a row, used by syncRows |
| `flashChanges` | `boolean` | Briefly highlights cells changed by syncRows (default: `false`) |
| `allowGrouping` | `boolean` | Changing groups and totals by the user, from the column menu and side panel (default: `true`) |
| `detail` | `DetailOptions` | Opens a detail area below a row. Merged cells look unmerged while one is open. Cannot be combined with tree |
| `sidePanel` | `boolean \| 'columns' \| 'filters'` | Panel on the right for columns, grouping and filters. A name opens it from the start (default: `false`) |
| `statusBar` | `boolean \| StatusItem[]` | Bar at the bottom with the row count and totals of the selection. An array chooses the items and their order (default: `false`) |
| `toolbar` | `boolean \| (ToolbarItem \| null)[]` | Row of buttons for undo, formatting and merging, above the grid. An array chooses the buttons and their order, with null as a divider. Not shown with readOnly, or in a grid lower than 240 pixels (default: `true`) |
| `formulaBar` | `boolean` | Box above the grid that shows the whole content or formula of the selected cell, and edits it. Not shown in a grid lower than 240 pixels (default: `true`) |
| `ariaLabel` | `string` | Name of the grid for screen readers |
| `foldGroups` | `boolean` | Lets users fold header groups down to their first column (default: `false`) |
| `formulas` | `boolean` | Calculates text starting with =. References are A1 style, with source row numbers and columns from the left (default: `false`) |
| `pagination` | `boolean \| PaginationOptions` | Splits rows into pages. Merging and moving rows are off while it is used (default: `false`) |
| `remoteData` | `boolean` | Leaves sorting, filtering and paging to the server. Listen to onSort, onFilter and onPage, and call setData (default: `false`) |
| `initialRows` | `number` | Number of empty rows to start with when there is no data |
| `initialState` | `GridState` | Sorting, filters, column layout and selection to start with. Later changes have no effect (use setState) |
| `allowInvalid` | `boolean` | false rejects values that fail validation. By default they are accepted and marked (default: `true`) |

## Column options

Settings for each item of `columns`.

| Name | Type | Description |
|---|---|---|
| `key` | `Key` | Property name in a row object, or the index in a row array. 'address.city' reads a nested value, also inside text with JSON. Defaults to the column number |
| `title` | `string` | Header text. Defaults to A, B, C… |
| `type` | `'text' \| 'numeric' \| 'checkbox' \| 'select' \| 'multiselect' \| 'date' \| 'time' \| 'datetime' \| 'password' \| 'link' \| 'sparkline' \| 'json'` | How the value is edited, checked and shown. time holds HH:MM, datetime holds YYYY-MM-DD HH:MM, multiselect holds an array, sparkline holds an array of numbers, and json holds an object or array, or text with JSON |
| `width` | `number \| 'auto'` | Width in pixels, or 'auto' to fit the content. Defaults to colWidth of the grid |
| `minWidth` | `number` | Smallest width, for 'auto', dragging and stretchCols |
| `maxWidth` | `number` | Largest width, for 'auto' and dragging. 'auto' stops at 400 by default, or 300 with wrap |
| `readOnly` | `boolean \| ((ctx: CellContext) => boolean)` | Blocks editing by the user. A function decides for each row |
| `align` | `'left' \| 'center' \| 'right'` | Horizontal alignment. Numbers are right-aligned by default |
| `format` | `string \| Intl.NumberFormatOptions \| Intl.DateTimeFormatOptions` | How numbers and dates are shown. Either a format as in Excel, such as '#,##0.00', '0%', '"$"#,##0' or 'yyyy/m/d', or the options of Intl.NumberFormat (for type 'numeric') or Intl.DateTimeFormat (for type 'date', 'time' and 'datetime'), such as { style: 'currency', currency: 'USD' } or { dateStyle: 'medium' }. The stored value does not change |
| `headerStyle` | `HeaderStyle` | Look of the header of this column. Takes priority over headerStyle of the grid |
| `icons` | `IconSet \| IconOptions \| false` | Icon chosen by the value, for type 'numeric'. A name alone splits at 0: above, exactly 0, and below |
| `bar` | `boolean \| BarOptions` | Bar behind the value, for type 'numeric'. true fits the ends to 0 and the values of the column |
| `heatmap` | `boolean \| HeatmapOptions` | Background color that follows the value, for type 'numeric'. true fits the colors to the smallest and largest value of the column |
| `sparkline` | `SparklineOptions` | Color and range of the line, for type 'sparkline' |
| `options` | `(string \| Option)[] \| ((query: string, ctx: CellContext) => (string \| Option)[] \| Promise<(string \| Option)[]>)` | Choices for 'select' and 'multiselect'. With { value, label }, the label is shown and the value is stored. For 'select', a function receives the typed text and returns the choices, or a promise of them |
| `checkedValue` | `unknown` | Value stored for a checked box, in place of true |
| `uncheckedValue` | `unknown` | Value stored for an unchecked box, in place of false |
| `placeholder` | `string` | Faint text shown while the cell is empty |
| `maxLength` | `number` | Longest text a user can type |
| `required` | `boolean \| ((ctx: CellContext) => boolean)` | Treats an empty cell as an error. A function decides for each row, for example from another cell |
| `wrap` | `boolean` | Wraps long text |
| `strict` | `boolean` | For 'select': false also accepts values that are not in the options |
| `group` | `string \| string[]` | Group name above the header. Neighbours with the same name are joined. An array makes several levels |
| `summary` | `'sum' \| 'avg' \| 'min' \| 'max' \| 'count' \| ((values: unknown[]) => string \| number)` | Total shown in the bottom row. Only counts the rows left by the filter |
| `groupText` | `(value: any) => string` | Group heading for a value when used with groupBy. Rows with the same text go together, for example dates by month |
| `hidden` | `boolean` | Starts hidden. Users can show it from the menu |
| `validator` | `(value: any, ctx: CellContext) => boolean \| string` | Return false or a message to mark the cell as an error |
| `defaultValue` | `unknown` | Value for this column in new rows. A function is called for each row |
| `compute` | `(row: any) => unknown` | Calculates the value from the rest of the row. It is not stored and cannot be edited, but can be sorted and totalled |
| `formatter` | `(value: any) => string` | Makes the text to show. Filtering and searching also use this text |
| `parser` | `(text: string) => unknown` | Turns typed or pasted text into a value |
| `editor` | `(host: HTMLElement, ctx: EditorContext) => (() => void) \| void` | Custom editor. Put your control in host and return a cleanup function. Opens with Enter, F2 or a double-click |
| `renderer` | `(el: HTMLElement, value: any, ctx: CellContext) => string \| void` | Draws the cell yourself. A returned string is shown as text, never as HTML |

## Methods

Methods and properties of `Grid`. `row` is the row number on screen, starting at 0. See [React](#react), [Vue](#vue) and [Angular](#angular) for how to get the `Grid` there.

| Name | Type | Description |
|---|---|---|
| `on()` | `(name: K, listener: (...args: GridEvents[K]) => void): () => void` | Listens to an event. Call the returned function to stop |
| `once()` | `(name: K, listener: (...args: GridEvents[K]) => void): () => void` | Listens to an event once |
| `off()` | `(name: K, listener: (...args: GridEvents[K]) => void): void` | Stops a listener |
| `rowCount` | `number` | Number of rows after sorting and filtering |
| `colCount` | `number` | Number of columns, including hidden ones |
| `canUndo` | `boolean` | Whether there is something to undo |
| `canRedo` | `boolean` | Whether there is something to redo |
| `isDirty` | `boolean` | Whether anything changed since loading or markSaved |
| `isEditing` | `boolean` | Whether a cell is being edited |
| `getChanges()` | `(): DataChanges` | Returns only the rows that were added, updated or removed, for saving to a server |
| `markSaved()` |  | Marks the current content as saved, and starts the next difference here |
| `getRow()` | `(row: number): Row` | Copy of one row |
| `getColumnValues()` | `(key: Key): unknown[]` | Values of one column, in screen order |
| `getRange()` | `(range?: Range): unknown[][]` | Values in a range. Defaults to the last selected range |
| `setRange()` | `(row: number, col: number, values: unknown[][]): void` | Writes a 2D array with its top left at (row, col). Values outside the grid are dropped |
| `getSelectedRows()` | `(): { row: number; sourceRow: number; data: Row; }[]` | Rows in the selection, without duplicates, in screen order |
| `getActiveCell()` | `(): CellEvent \| null` | The cell that receives typing, or null |
| `getText()` | `(row: number, key: Key): string` | Text shown on screen, after number formats and formatter |
| `toSourceRow()` | `(row: number): number` | Converts a screen row number to a source row number. -1 for rows that are not in the data, such as group headings |
| `toVisualRow()` | `(sourceRow: number): number` | Converts a source row number to a screen row number. -1 if hidden by a filter |
| `getSort()` | `(): Sort[]` | Current sorting |
| `getFilters()` | `(): [Key, Filter][]` | Current filters |
| `getState()` | `(): GridState` | Sorting, filters, column layout and selection in one object that can be saved as JSON |
| `setState()` | `(state: GridState): void` | Restores the result of getState. Missing parts are left as they are |
| `batch()` | `(fn: () => void): void` | Makes the changes inside fn a single undo step |
| `clearHistory()` |  | Clears undo and redo |
| `getFormat()` | `(row: number, key: Key): CellFormat` | Format of one cell |
| `getFormats()` | `(): FormattedCell[]` | Every cell with a format or comment. Can be passed to the formats option |
| `setFormat()` | `(format: CellFormat, ranges?: Range \| Range[], source?: ChangeSource): void` | Changes the format of ranges, or of the selection. Only the given properties change, and undefined removes one |
| `clearFormat()` | `(ranges?: Range \| Range[]): void` | Removes formats but keeps comments |
| `setBorder()` | `(kind: 'outer' \| 'all' \| 'inside' \| 'top' \| 'bottom' \| 'left' \| 'right' \| 'none', css?: string, ranges?: Range \| Range[]): void` | Draws borders on ranges. css is a CSS border, such as '1px dashed #d32f2f'. 'inside' draws only between the cells of a range, and 'none' removes all borders |
| `openComment()` |  | Opens the comment box for the active cell |
| `startEdit()` | `(row?: number, key?: Key): boolean` | Starts editing a cell, or the selected one. Returns false if it cannot be edited |
| `stopEdit()` | `(commit?: boolean): void` | Ends editing. false cancels it |
| `refresh()` |  | Draws again, for when outside values used by cells or renderer change |
| `getData()` | `(): Row[]` | Copy of all rows in source order |
| `setData()` | `(data: Row[]): void` | Replaces the data. Selection and undo history are cleared, sorting and filters stay |
| `updateOptions()` | `(options: GridOptions): void` | Changes options after creation |
| `getColumns()` | `(): Column[]` | Current column settings in screen order, including hidden columns |
| `insertColumns()` | `(at?: number, count?: number): void` | Adds columns at a position, or at the end. For array rows, the data grows too |
| `removeColumns()` | `(at: number, count?: number): boolean` | Removes columns with their data. Returns false if no visible column would be left |
| `getColumnTitle()` | `(key: Key): string` | Title shown on screen. A, B, C… for columns without one |
| `renameColumn()` | `(key: Key, title: string): void` | Changes a column title |
| `moveColumns()` | `(from: number, count: number, to: number): boolean` | Moves columns to just before to, in the numbering before the move. Returns false if it would split a merged cell |
| `hideColumns()` | `(keys: Key[]): void` | Hides columns |
| `showColumns()` | `(keys?: Key[]): void` | Shows hidden columns, or all of them |
| `freezeColumns()` | `(count: number): void` | Freezes columns at the left |
| `getColumnState()` | `(): ColumnState` | Order, visibility, widths and freezing of columns |
| `setColumnState()` | `(state: Partial<ColumnState>): void` | Restores the result of getColumnState. New columns go to the end, and missing ones are ignored. Types are restored without converting values |
| `setColumnLook()` | `(key: Key, look: ColumnLook): void` | Changes the number format, heatmap, bars or icons of a column. Only the given ones change, and null returns to the settings of the column. A format also replaces those set on single cells of the column. Can be undone, and is part of getColumnState |
| `setColumnType()` | `(key: Key, type: ColumnType \| null, options?: (string \| Option)[]): boolean` | Changes the type of a column and converts its values, as one undo step. Values that cannot be read as the new type stay as they are and are marked as errors. null returns to the type in the settings. Without options, 'select' and 'multiselect' use those of the column, or else its values. Returns false if nothing changed. Is part of getColumnState |
| `search()` | `(query: string): void` | Finds text in the grid and marks the cells. An empty string clears it |
| `findNext()` | `(dir?: 1 \| -1): boolean` | Goes to the next match, or the previous one with -1 |
| `openSearch()` |  | Opens the search box |
| `getValue()` | `(row: number, key: Key): unknown` | Value of a cell. Formulas and computed columns return the result |
| `getRawValue()` | `(row: number, key: Key): unknown` | Value before calculation, such as '=A1*2' |
| `setValue()` | `(row: number, key: Key, value: unknown): void` | Changes one cell. Also works on read-only cells |
| `setValues()` | `(cells: { row: number; key: Key; value: unknown; }[]): void` | Changes several cells as one undo step |
| `insertRows()` | `(row?: number, rows?: Row[]): void` | Inserts rows at a position, or at the end |
| `removeRows()` | `(row: number, count?: number): void` | Removes rows |
| `moveRows()` | `(from: number, count: number, to: number): boolean` | Moves rows to just before to, in the numbering before the move, and reorders the data. Returns false while sorted or filtered, or if it would split a merged cell |
| `hideRows()` | `(rows: number[]): void` | Hides rows |
| `showRows()` | `(sourceRows?: number[]): void` | Shows hidden rows given as source row numbers, or all of them |
| `getHiddenRows()` | `(): number[]` | Source row numbers of hidden rows |
| `fixedRows` | `number` | Number of rows frozen at the top |
| `freezeRows()` | `(count: number): void` | Freezes rows at the top |
| `setRowHeight()` | `(row: number, height: number \| null): void` | Sets a row height. null returns to the automatic or default height |
| `setColumnWidth()` | `(key: Key, width: number \| null): void` | Sets a column width. null returns to the width in the settings, measuring the content again if it is automatic |
| `getColumnWidth()` | `(key: Key): number` | Width of a column in pixels, without what stretchCols adds. Hidden columns also have one |
| `getCheckedRows()` | `(): { sourceRow: number; data: Row; }[]` | Checked rows (rowCheck), including those hidden by a filter |
| `setCheckedRows()` | `(sourceRows: number[]): void` | Sets the checked rows |
| `moveCells()` | `(from: Range, row: number, col: number, copy?: boolean): boolean` | Moves values, formats and merges of a range to (row, col). copy keeps the original. Returns false if it does not fit, or touches read-only or partly merged cells |
| `getMerges()` | `(): Range[]` | Current merged cells, with source row numbers |
| `merge()` | `(range: Range): boolean` | Merges cells. Only the first value that is not empty is kept. Returns false while sorted or filtered, or if a read-only value would be lost |
| `unmerge()` | `(range: Range): boolean` | Unmerges every merged cell that touches the range |
| `toggleMerge()` | `(): boolean` | Unmerges if the selection is exactly one merged cell, otherwise merges |
| `undo()` |  | Undoes the last change |
| `redo()` |  | Redoes the last undone change |
| `setSort()` | `(sort: Sort \| Sort[] \| null): void` | Sorts by one or more columns. Later ones break ties. null clears it |
| `setFilter()` | `(key: Key, filter: Filter \| null): void` | Filters by a column. Rows must pass the filters of all columns. null clears it |
| `select()` | `(range: Partial<Range> & { top: number; left: number; }): void` | Selects a cell or range |
| `selectRows()` | `(from: number, to?: number): void` | Selects whole rows |
| `selectColumns()` | `(from: number, to?: number): void` | Selects whole columns |
| `deselect()` |  | Clears the selection |
| `getSelection()` | `(): Range[]` | Selected ranges |
| `focus()` |  | Gives the grid focus |
| `scrollTo()` | `(row: number, col: number): void` | Scrolls just enough to show a cell |
| `getError()` | `(row: number, key: Key): string` | Error message of a cell, or an empty string |
| `getCellRect()` | `(row: number, key: Key): { x: number; y: number; width: number; height: number; } \| null` | Position and size of a cell from the top left of the window, for placing your own popups |
| `fitColumns()` | `(keys?: Key[]): void` | Sets column widths to fit the visible rows, as if set by hand. Defaults to all columns |
| `appendData()` | `(rows: Row[]): void` | Appends rows while scrolling. Not part of undo or the difference |
| `reloadRows()` |  | Loads all dataSource rows again. Unsaved edits are lost |
| `isRowLoaded()` | `(row: number): boolean` | Whether a row has arrived. Always true without dataSource |
| `loadRows()` | `(first: number, last: number): Promise<void>` | Loads rows from first to last even if they are not visible |
| `syncRows()` | `({ upsert, remove }: RowsSync): void` | Applies rows changed elsewhere. Needs rowId. Calls close together are drawn once. Selection, scrolling and unsaved edits stay, and it is not part of undo or the difference |
| `flushSync()` |  | Applies waiting syncRows calls now |
| `stream()` | `(source: AsyncIterable<Row \| Row[]>, { signal }?: { signal?: AbortSignal; }): Promise<number>` | Appends rows as they arrive. Takes readNdjson, or any async iterable of rows. Returns the number of rows added |
| `validate()` | `(): InvalidCell[]` | Finds invalid values in all rows. Rows hidden by a filter have row -1 |
| `getRowOrder()` | `(): number[]` | Source row numbers after sorting and filtering, across all pages |
| `getSourceRowCount()` | `(): number` | Number of rows, including those hidden by a filter |
| `getSourceCell()` | `(sourceRow: number, key: Key): { value: unknown; text: string; format: CellFormat; formula?: string; }` | Reads one cell by source row number, even if it is not on screen |
| `assertLoaded()` |  | Throws if some dataSource rows have not arrived, to avoid exporting blanks |
| `toCsv()` | `({ separator, headers, sanitize }?: CsvOptions): string` | CSV in screen order, without hidden columns. For a file opened in Excel, put \uFEFF at the start |
| `destroy()` |  | Removes the grid from the page |
| `getPage()` | `(): PageState` | Current page, page size and totals |
| `setPage()` | `(page: number): void` | Goes to a page, counted from 1 |
| `setPageSize()` | `(size: number): void` | Changes the number of rows per page |
| `openPanel()` | `(name: PanelName \| null): void` | Opens the side panel. null closes it |
| `getSelectionStats()` | `(): SelectionStats` | Count, sum, average, minimum and maximum of the selection |
| `toggleRow()` | `(row: number, open?: boolean): void` | Opens or closes a tree row, group or detail. Leave out open to switch |
| `expandAll()` |  | Opens every row and group |
| `collapseAll()` |  | Closes every row and group |
| `getGroupBy()` | `(): Key[]` | Columns used for grouping |
| `setGroupBy()` | `(keys: Key[]): void` | Groups rows by columns. An empty array clears it |
| `getGroup()` | `(row: number): GroupInfo` | Information about a group heading row |
| `setSummary()` | `(key: Key, summary: Column['summary'] \| null): void` | Changes how a column is totalled. null removes it |
| `toggleDetail()` | `(row: number, open?: boolean): void` | Opens or closes the detail of a row. Leave out open to switch |
| `setLoading()` | `(loading: boolean \| string): void` | Shows or hides the loading message |
| `getLook()` | `(): { rowLine: LineStyle \| null; colLine: LineStyle \| null; stripes: boolean \| string; headerStyle: HeaderStyle; locale: string; decimal: string; }` | Settings that writeXlsx needs to keep the look. Lines are null where they are the default |
| `toggleGroup()` | `(path: string[], fold?: boolean): void` | Folds or unfolds a header group (foldGroups). path lists the names from the top level. Leave out fold to switch |
| `getVisibleRows()` | `(): { first: number; last: number; }` | Rows visible on screen, without frozen rows |
| `pasteText()` | `(text: string, html?: string): void` | Pastes tab-separated text at the top left of the selection. A table in html also restores merged cells |

## Event list

Use `grid.on('change', …)` or the option `onChange`. Nothing fires while the grid is being created.

| Name | Type | Description |
|---|---|---|
| `change` | `changes: Change[], source: ChangeSource` | Values changed |
| `invalid` | `cells: InvalidCell[], source: ChangeSource` | Values failed validation after a change |
| `rowsChange` | `change: RowsChange` | Rows were added or removed |
| `rowsMove` | `move: RowsMove` | Rows were moved |
| `hiddenRowsChange` | `sourceRows: number[]` | Hidden rows changed. Receives all of them as source row numbers |
| `checkedRowsChange` | `sourceRows: number[]` | Checked rows changed. Receives all of them as source row numbers |
| `rowResize` | `sourceRow: number, height: number \| null` | A row height changed. null means back to the default |
| `fieldsChange` | `change: FieldChange` | Columns were added or removed. Use getColumns for the current ones |
| `columnsChange` | `state: ColumnState` | Order, visibility, width, freezing, look, type or title of columns changed |
| `mergesChange` | `merges: Range[], source: ChangeSource` | Merged cells changed. Receives all of them |
| `formatChange` | `cells: FormattedCell[], source: ChangeSource` | Formats or comments changed |
| `select` | `ranges: Range[]` | The selection changed |
| `sort` | `sort: Sort[]` | Sorting changed |
| `filter` | `filters: [Key, Filter][]` | Filters changed |
| `history` | `state: { canUndo: boolean; canRedo: boolean }` | Undo or redo may have become available or unavailable |
| `editStart` | `cell: CellEvent` | Editing started |
| `editEnd` | `cell: CellEvent, committed: boolean` | Editing ended. value is the value after editing |
| `cellClick` | `cell: CellEvent, event: MouseEvent` | A cell was clicked |
| `cellDoubleClick` | `cell: CellEvent, event: MouseEvent` | A cell was double-clicked |
| `headerClick` | `key: Key, event: MouseEvent` | A column header was clicked |
| `copy` | `data: string[][], range: Range, cut: boolean` | Cells were copied or cut |
| `paste` | `data: string[][], range: Range` | Cells were pasted |
| `visibleRowsChange` | `rows: VisibleRows` | The visible rows changed. Useful for loading more |
| `collapse` | `ids: unknown[]` | Rows were expanded or collapsed. Receives the ids of all closed rows |
| `loadError` | `error: unknown, range: { start: number; end: number }` | dataSource failed to load. The grid retries up to 3 times |
| `group` | `keys: Key[]` | The grouping columns changed |
| `detail` | `sourceRows: number[]` | Details were opened or closed. Receives all open rows as source row numbers |
| `page` | `state: PageState` | The page or page size changed |
| `focus` |  | The grid received focus |
| `blur` |  | The grid lost focus |

### Before an action

These are options only. Return `false` to cancel.

| Name | Type | Description |
|---|---|---|
| `beforeChange` | `(changes: Change[], source: ChangeSource) => boolean \| void` | Before values change. newValue can also be replaced |
| `beforeSort` | `(sort: Sort[]) => boolean \| void` | Before the user sorts |
| `beforeFilter` | `(key: Key, filter: Filter \| null) => boolean \| void` | Before the user filters |
| `beforeKeyDown` | `(event: KeyboardEvent) => boolean \| void` | Before the grid handles a key |
| `beforeEdit` | `(ctx: CellContext) => boolean \| void` | Before editing starts |
| `beforeCopy` | `(data: string[][], range: Range) => string[][] \| false \| void` | Before copying. Return another table to copy that instead |
| `beforePaste` | `(data: string[][], range: Range) => string[][] \| false \| void` | Before pasting. Return another table to paste that instead |
| `beforeRowsRemove` | `(sourceRows: number[], source: ChangeSource) => boolean \| void` | Before rows are removed |
| `beforeRowsMove` | `(from: number, count: number, to: number) => boolean \| void` | Before rows are moved. to is the first position afterwards |
| `beforeColumnsRemove` | `(keys: Key[], source: ChangeSource) => boolean \| void` | Before columns are removed |

## Types

Objects used by options, methods and events. All of them can be imported from `rangegrid`.

### Key

```ts
type Key = string | number
```

### Row

```ts
type Row = Record<Key, unknown> | unknown[]
```

### ChangeSource

```ts
type ChangeSource = 'edit' | 'paste' | 'cut' | 'clear' | 'fill' | 'merge' | 'move' | 'auto' | 'undo' | 'redo' | 'api'
```

### CellContext

| Name | Type | Description |
|---|---|---|
| `row` | `number` | Row number on screen, after sorting and filtering |
| `sourceRow` | `number` | Row number in the source data |
| `col` | `number` |  |
| `column` | `Column` |  |
| `rowData` | `any` |  |

### ColumnType

Names of the column types

```ts
type ColumnType = NonNullable<Column['type']>
```

### IconSet

Three icons each, listed from high to low: up, side and down for arrows and triangles, green, yellow and red for lights, and check, exclamation and cross for marks

```ts
type IconSet = 'arrows' | 'triangles' | 'lights' | 'marks'
```

### IconOptions

| Name | Type | Description |
|---|---|---|
| `set` | `IconSet` |  |
| `limits` | `[number, number] \| 'auto'` | Smallest values for the middle icon and the high icon, for example [0.5, 0.8]. 'auto' splits the range from the smallest to the largest value of the column into three equal parts |
| `reverse` | `boolean` | Swaps the high and low icons, for values where less is better |
| `showValue` | `boolean` | false shows only the icon |

### BarOptions

| Name | Type | Description |
|---|---|---|
| `min` | `number` | Value at the left end. Defaults to 0, or the smallest value if that is negative |
| `max` | `number` | Value at the right end. Defaults to the largest value of the column |
| `color` | `string` | Any CSS color. Excel files keep #rrggbb and rgb() |
| `negativeColor` | `string` | Color of bars below 0, which grow to the left |
| `showValue` | `boolean` | false shows only the bar |

### HeatmapOptions

| Name | Type | Description |
|---|---|---|
| `min` | `number` | Value of the first color. Defaults to the smallest value of the column |
| `mid` | `number` | Value of the middle color, for example 0 to separate gains from losses. Defaults to halfway between min and max |
| `max` | `number` | Value of the last color. Defaults to the largest value of the column |
| `colors` | `[string, string] \| [string, string, string]` | Two or three CSS colors, from low to high. CSS variables cannot be used. Defaults to the background color and --rg-heat |

### SparklineOptions

| Name | Type | Description |
|---|---|---|
| `color` | `string` | Any CSS color. Excel files keep #rrggbb and rgb() |
| `min` | `number` | Value at the bottom. Defaults to the smallest value of each cell, so set it to compare rows |
| `max` | `number` | Value at the top. Defaults to the largest value of each cell |

### Option

| Name | Type | Description |
|---|---|---|
| `value` | `string \| number` |  |
| `label` | `string` |  |

### LineStyle

A line between cells

| Name | Type | Description |
|---|---|---|
| `style` | `'solid' \| 'dashed' \| 'dotted' \| 'double'` | Defaults to 'solid' |
| `width` | `number` | Thickness in pixels. Defaults to 1, or 3 for 'double' |
| `color` | `string` | Any CSS color. Defaults to --rg-line |

### GridLines

Lines between all cells. The settings apply to both directions, and horizontal and vertical change or hide only one

| Name | Type | Description |
|---|---|---|
| `horizontal` | `boolean \| LineStyle` | Lines between rows |
| `vertical` | `boolean \| LineStyle` | Lines between columns |

### HeaderStyle

Look of column headers

| Name | Type | Description |
|---|---|---|
| `background` | `string` | Any CSS color |
| `color` | `string` | Any CSS color |
| `bold` | `boolean` | Headers are bold by default |
| `italic` | `boolean` |  |
| `align` | `'left' \| 'center' \| 'right'` |  |
| `fontSize` | `number` | Text size in points, as in Excel. 11 is the normal size of the table |

### CellFormat

Format and comment of one cell. It belongs to the row, so it follows sorting and moving

| Name | Type | Description |
|---|---|---|
| `align` | `'left' \| 'center' \| 'right'` |  |
| `valign` | `'top' \| 'middle' \| 'bottom'` |  |
| `bold` | `boolean` |  |
| `italic` | `boolean` |  |
| `underline` | `boolean` |  |
| `fontSize` | `number` | Text size in points, as in Excel. 11 is the normal size of the table, and 22 is twice as large |
| `color` | `string` |  |
| `background` | `string` |  |
| `border` | `{ top?: string; right?: string; bottom?: string; left?: string }` | CSS for each side, for example '2px solid #333' |
| `numberFormat` | `string` | How a number or date is shown, written as in Excel, such as '#,##0.00', '0%' or 'yyyy/m/d'. Takes priority over format and formatter of the column. 'General' shows the value as it is |
| `comment` | `string` |  |
| `readOnly` | `boolean` |  |
| `className` | `string` |  |

### FormattedCell

| Name | Type | Description |
|---|---|---|
| `sourceRow` | `number` |  |
| `key` | `Key` |  |
| `format` | `CellFormat` |  |

### MenuItem

An item in the context menu or column menu. null is a divider

| Name | Type | Description |
|---|---|---|
| `id` | `string` | Name that identifies a built-in item |
| `label` | `string` |  |
| `hint` | `string` |  |
| `disabled` | `boolean` |  |
| `checked` | `boolean` |  |
| `items` | `(MenuItem \| null)[]` | Items that open below this one |
| `colors` | `{ value: string \| undefined; label: string }[]` | Shows color swatches instead of a label |
| `run` | `(value?: string) => void` |  |

### Condition

| Name | Type | Description |
|---|---|---|
| `op` | `'empty' \| 'notEmpty' \| 'eq' \| 'neq' \| 'contains' \| 'notContains' \| 'startsWith' \| 'endsWith' \| 'gt' \| 'gte' \| 'lt' \| 'lte' \| 'between'` |  |
| `value` | `unknown` |  |
| `value2` | `unknown` | Upper limit for between |

### CellMeta

| Name | Type | Description |
|---|---|---|
| `readOnly` | `boolean` |  |
| `className` | `string` |  |
| `format` | `CellFormat` | Format. A format set by the user takes priority |

### Change

| Name | Type | Description |
|---|---|---|
| `row` | `number` |  |
| `sourceRow` | `number` |  |
| `key` | `Key` |  |
| `oldValue` | `unknown` |  |
| `newValue` | `unknown` |  |

### FieldChange

| Name | Type | Description |
|---|---|---|
| `type` | `'insert' \| 'remove'` |  |
| `key` | `Key` | The position when rows are arrays. Keys of the columns after it shift by one |
| `source` | `ChangeSource` |  |

### RowsChange

| Name | Type | Description |
|---|---|---|
| `type` | `'insert' \| 'remove'` |  |
| `sourceRows` | `number[]` | Row numbers in the source data |
| `source` | `ChangeSource` |  |

### RowsMove

| Name | Type | Description |
|---|---|---|
| `from` | `number` | First row that moved, and how many. to is the first position afterwards. All are source row numbers |
| `count` | `number` |  |
| `to` | `number` |  |
| `source` | `ChangeSource` |  |

### CsvOptions

| Name | Type | Description |
|---|---|---|
| `separator` | `string` | Defaults to a comma |
| `headers` | `boolean` | false leaves out the header line |
| `sanitize` | `boolean` | Puts ' before text starting with =, @ and similar, so that Excel does not run it as a formula |

### Range

| Name | Type | Description |
|---|---|---|
| `top` | `number` |  |
| `left` | `number` |  |
| `bottom` | `number` |  |
| `right` | `number` |  |

### Sort

| Name | Type | Description |
|---|---|---|
| `key` | `Key` |  |
| `order` | `'asc' \| 'desc'` |  |

### Filter

| Name | Type | Description |
|---|---|---|
| `values` | `string[]` | Keeps rows whose shown text is in this list |
| `contains` | `string` | Keeps rows whose shown text contains this |
| `conditions` | `Condition[]` | Keeps rows that meet every condition, or any of them with match: 'any' |
| `match` | `'all' \| 'any'` |  |

### ColumnLook

Settings of a column that users can change from the toolbar. null returns to what the columns option says

| Name | Type | Description |
|---|---|---|
| `format` | `string \| null` | Number or date format as in Excel |
| `heatmap` | `boolean \| HeatmapOptions \| null` |  |
| `bar` | `boolean \| BarOptions \| null` |  |
| `icons` | `IconSet \| IconOptions \| false \| null` | false removes the icons |

### ColumnTypeState

A column type that setColumnType or the user chose

| Name | Type | Description |
|---|---|---|
| `type` | `ColumnType` |  |
| `options` | `(string \| Option)[]` | Choices for 'select' and 'multiselect', if they are not the ones of the columns option |

### ColumnState

Column layout changed by the user. Save it as JSON and restore it with setColumnState

| Name | Type | Description |
|---|---|---|
| `order` | `Key[]` |  |
| `hidden` | `Key[]` |  |
| `widths` | `[Key, number][]` | Widths set by hand. Other columns follow their settings |
| `fixedCols` | `number` |  |
| `looks` | `[Key, ColumnLook][]` | What setColumnLook or the user changed in the look of columns |
| `types` | `[Key, ColumnTypeState][]` | Types that setColumnType or the user chose. Values are saved in the data, so save both |
| `folded` | `string[][]` | Folded header groups, as names from the top level down |

### InvalidCell

| Name | Type | Description |
|---|---|---|
| `row` | `number` |  |
| `sourceRow` | `number` |  |
| `key` | `Key` |  |
| `value` | `unknown` |  |
| `message` | `string` |  |

### EditorContext

What a custom editor receives

| Name | Type | Description |
|---|---|---|
| `value` | `any` |  |
| `setValue` | `(value: unknown) => void` | Sets a value to be saved when the editor is closed by clicking outside |
| `commit` | `(value: unknown) => void` | Saves the value and closes the editor |
| `cancel` | `() => void` |  |

### GridState

View state that can be saved and restored

| Name | Type | Description |
|---|---|---|
| `columns` | `Partial<ColumnState>` |  |
| `sort` | `Sort[]` |  |
| `filters` | `[Key, Filter][]` |  |
| `selection` | `Range` |  |
| `hiddenRows` | `number[]` | Source row numbers |
| `checkedRows` | `number[]` |  |
| `rowHeights` | `[number, number][]` |  |
| `collapsedRows` | `unknown[]` | Ids of closed rows. For groupBy headings, the headings joined from the top level down |
| `groupBy` | `Key[]` |  |
| `page` | `number` |  |

### DataChanges

Difference since loading or since markSaved

| Name | Type | Description |
|---|---|---|
| `added` | `Row[]` |  |
| `updated` | `{ sourceRow: number; row: Row; changes: { key: Key; oldValue: unknown; newValue: unknown }[] }[]` |  |
| `removed` | `Row[]` |  |

### TreeOptions

Parent and child rows. Rows stay in a flat list and each holds the id of its parent

| Name | Type | Description |
|---|---|---|
| `id` | `Key` | Property that identifies a row |
| `parent` | `Key` | Property with the parent id. Empty or unknown ids become top-level rows |
| `column` | `Key` | Column that shows the expand arrow. Defaults to the first column |
| `collapsed` | `boolean` | Starts closed |

### GroupInfo

A heading row made by groupBy

| Name | Type | Description |
|---|---|---|
| `key` | `Key` |  |
| `path` | `string[]` | Headings from the top level down. The last one is this row |
| `level` | `number` |  |
| `open` | `boolean` |  |
| `sourceRows` | `number[]` | Rows in the group, as source row numbers |

### StatusItem

An item in the status bar

```ts
type StatusItem = 'rows' | 'checked' | 'count' | 'sum' | 'avg' | 'min' | 'max'
```

### ToolbarItem

A button in the toolbar

```ts
type ToolbarItem = 'undo' | 'redo' | 'columnType' | 'numberFormat' | 'percent' | 'comma' | 'decimalLess' | 'decimalMore' | 'visuals' | 'fontSize' | 'bold' | 'italic' | 'underline' | 'color' | 'background' | 'border' | 'align' | 'merge' | 'clearFormat'
```

### SelectionStats

Totals of the selection. Group headings and subtotals are not counted

| Name | Type | Description |
|---|---|---|
| `cells` | `number` |  |
| `count` | `number` | Cells that are not empty |
| `numbers` | `number` | Cells with a number |
| `sum` | `number` |  |
| `avg` | `number \| null` |  |
| `min` | `number \| null` |  |
| `max` | `number \| null` |  |

### RowsRequest

| Name | Type | Description |
|---|---|---|
| `start` | `number` | Rows from start up to, but not including, end are needed |
| `end` | `number` |  |
| `sort` | `Sort[]` |  |
| `filters` | `[Key, Filter][]` |  |
| `signal` | `AbortSignal` | Aborted when the rows are no longer needed. Can be passed straight to fetch |

### RowsResult

| Name | Type | Description |
|---|---|---|
| `rows` | `Row[]` |  |
| `total` | `number` | Number of rows that match. Leave it out if unknown, and the grid grows while there is more |
| `summary` | `Record<Key, unknown>` | Totals for the bottom row. Calculate them on the server, since the grid does not have every row |

### DataSource

Loads only the rows needed for the current scroll position

| Name | Type | Description |
|---|---|---|
| `getRows` | `(request: RowsRequest) => Promise<RowsResult>` |  |
| `blockSize` | `number` | Rows per request. Defaults to 100 |
| `maxBlocks` | `number` | Blocks to keep. Far ones are released first, edited rows never. Defaults to 100 |

### RowsSync

| Name | Type | Description |
|---|---|---|
| `upsert` | `Row[]` | Updates the given properties of rows with the same rowId, and appends the rest |
| `remove` | `unknown[]` | rowId of the rows to remove |

### DetailContext

| Name | Type | Description |
|---|---|---|
| `sourceRow` | `number` |  |
| `rowData` | `any` |  |
| `close` | `() => void` | Closes the detail |

### DetailRows

A list shown as a grid in the detail

| Name | Type | Description |
|---|---|---|
| `key` | `Key` | Property with the list, such as 'lines' or 'order.lines'. Takes objects, arrays, plain values, or text with JSON |
| `title` | `string` | Heading, shown when there are several lists. Defaults to the key |
| `columns` | `Column[]` | Columns of the list. Made from its content if left out |

### DetailOptions

Detail shown right below an opened row

| Name | Type | Description |
|---|---|---|
| `rows` | `Key \| DetailRows \| (Key \| DetailRows)[]` | Lists in the row to show as grids, one below the other. Either keys, such as 'lines', or objects with a title and columns. Edits go back into the row. toCsv and writeXlsx leave out properties that are only in the detail |
| `render` | `(host: HTMLElement, ctx: DetailContext) => (() => void) \| void` | Puts content in host, instead of rows. The returned function runs when it closes |
| `height` | `number \| ((rowData: any) => number)` | Defaults to 200, or with rows to the height of the lists |
| `canOpen` | `(rowData: any) => boolean` | Return false to leave out the arrow for a row. With rows, empty lists have no arrow by default |

### PageState

| Name | Type | Description |
|---|---|---|
| `page` | `number` | Counted from 1 |
| `pageCount` | `number` |  |
| `pageSize` | `number` |  |
| `total` | `number` | Rows after filtering |

### PaginationOptions

| Name | Type | Description |
|---|---|---|
| `pageSize` | `number` | Defaults to 100 |
| `pageSizes` | `number[]` | Page sizes users can choose from. Shown when there are two or more |
| `total` | `number` | Total number of rows when remoteData is on |

### VisibleRows

Rows visible on screen, without frozen rows

| Name | Type | Description |
|---|---|---|
| `first` | `number` |  |
| `last` | `number` |  |

### CellEvent

| Name | Type | Description |
|---|---|---|
| `value` | `any` |  |
