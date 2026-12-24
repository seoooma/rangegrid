# Changelog

## Unreleased

- **Changed default:** column widths fit the header and the values, instead of 110 pixels. To keep the previous look, set `colWidth: 110`. A `width` of a column still wins
- **Changed default:** rows grow to fit wrapped text and line breaks. To keep one height, set `autoRowHeight: false`
- **Changed:** typing `7` into a cell with a percent format stores 0.07 instead of 7, as in Excel
- **Changed:** dates without a format are written to `.xlsx` files as `yyyy-mm-dd`, as on screen, instead of `yyyy/mm/dd`
- **Changed:** without `columns`, nested objects become one column for each property, lists of objects open below their row, and numbers and true / false get columns of their type. The first 1,000 rows are looked at, not only the first one. To keep lists in cells, set `detail: false`
- JSON: `type: 'json'` shows and edits objects and arrays. Keys such as `'address.city'` also reach into text that holds JSON, and edits keep it as text
- `rows` of `detail` shows one or more lists as grids below their row. Edits go back into the row, with undo
- Formats for dates, times, currencies, percent, thousands separators and decimals, written as in Excel: `format: '#,##0.00'`. The toolbar has a list and buttons for them. `numberFormat` of a format sets them for single cells, and `currency` the currency offered first. `.xlsx` files keep them in both directions
- Heatmaps, bars and icons can be added, changed and removed from the toolbar. `setColumnLook` does the same, and `getState` includes the choices
- **Shown by default:** users can change the type of a column from the toolbar and the header menu. Values are converted, and undo brings back both. To keep types fixed, set `allowColumnType: false`, or list the types to offer. `setColumnType` does the same from code, and `getState` includes the choices
- Lines between cells (`gridLines`), stripes (`stripes`), look of headers (`headerStyle`) and space inside cells (`cellPadding`). `writeXlsx` keeps all but the space, which Excel has no setting for
- Borders have a style and a color in the toolbar, and can be drawn on the inside or one side
- `maxWidth` of a column, `getColumnWidth`, and `setColumnWidth(key, null)` to return to the settings
- Items of the context menu are lower with a mouse, and stay 44 pixels high on touch screens
- `required` and `readOnly` of a column also take a function, which decides for each row: `required: ({ rowData }) => !!rowData.name`
- With `allowInvalid: false`, rules that look at other cells see the row as it will be after the change. Clearing or pasting several cells of a row at once no longer checks them against the old values
- Fixed `updateOptions` ignoring changes of `minSpareRows`, `minRows` and `sidePanel`
- React and Vue: settings other than `data` are compared by content. `columns` written inside a component no longer clear the selection, sorting, widths and typing on every render
- Fixed "ResizeObserver loop completed with undelivered notifications", and the horizontal scroll bar that appeared for a moment, when columns fill the width (`stretchCols`) and a vertical scroll bar comes or goes
- Resizing the grid draws only the cells that come into view, unless the columns fill the width
- Rows in view stay in place when a new width wraps their text differently, and the cell being edited stays in view when the grid gets lower
- Hiding and showing the grid, as in tabs and dialogs, keeps the toolbar. Automatic widths of a grid created while hidden are right once it is shown
- Lists, calendars and menus follow the grid when the page scrolls or the window changes size

## 0.9.0

- **Shown by default:** a toolbar and a formula bar now appear above the grid, and take 68 pixels from the rows. To keep the previous look, set `toolbar: false` and `formulaBar: false`. Grids lower than 240 pixels leave them out
- Toolbar (`toolbar`) for undo, formatting and merging, in one row. An array chooses the buttons
- Formula bar (`formulaBar`) that shows and edits the content or formula of the selected cell
- Font size of cells: `fontSize` of a format, also in the context menu. Rows grow to fit larger text, and `.xlsx` files keep the size in both directions
- Heatmaps: `heatmap` of a column colors the background by the value. `writeXlsx` keeps them as color scales of Excel
- Error messages are in English

## 0.8.0

- Icons (`icons`), bars (`bar`) and lines (`type: 'sparkline'`) in cells, with column settings alone. `writeXlsx` keeps them as icon sets, data bars and sparklines of Excel

## 0.7.0

- Range selection by touch: round handles at the corners, with buttons for copy, paste and autofill (`touchBar`)
- A long press on Android opens the menu for the pressed cell
- Japanese is now imported from `rangegrid/locales` like the other languages, and only English is built in. To keep Japanese menus, call `registerLocales({ ja })`
- Currency symbols in exported `.xlsx` files no longer use Japanese full-width forms
- The API guide and this changelog are in English. The documentation site can still be switched to Japanese

## 0.6.0

- Nine interface languages (`rangegrid/locales`, `registerLocales`)
- `locale` defaults to `'auto'`, which follows the `lang` of the page or the browser's language. It was Japanese before
- Numbers, the first day of the week and the sort order of text follow the language. Where the decimal separator is `,`, typing and copying use it too
- Autofill continues English names of weekdays and months
- Type descriptions in English
- New README, API guide and [documentation site](https://seoooma.github.io/rangegrid/) with live demos
- Fixed overlapping text in the status bar on narrow screens

## 0.5.1

- Fixed the on-screen keyboard of phones covering the calendar and choice lists. It now opens only for typing text
- Fixed the choice list staying closed after tapping the input

## 0.5.0

- Row grouping with subtotals (`groupBy`, `groupFooter`, `groupText` of a column) and row detail (`detail`)
- Loading from a server while scrolling (`dataSource`)
- Applying incoming data (`syncRows`, `stream`, `readNdjson`, `flashChanges`)
- Components for Vue (`rangegrid/vue`) and Angular (`rangegrid/angular`)
- Side panel (`sidePanel`) and status bar (`statusBar`)
- Announcements for screen readers (`ariaLabel`)

## 0.4.0

- Formatting, borders and comments
- Formulas (`formulas`), computed columns (`compute`) and nested fields (`'address.city'`)
- Reading and writing Excel files (`rangegrid/xlsx`)
- Moving, hiding, checking and auto-sizing rows. Frozen rows at the bottom and columns at the right
- Moving cells by dragging the border, `minSpareRows`, `maxRows`, `selectionMode`
- Tree rows (`tree`), collapsible header groups (`foldGroups`) and pages (`pagination`)
- Sorting and filtering on the server (`remoteData`), loading and empty states
- New types: multiselect, time, datetime, link and password. Filtering by condition
- Named rangegrid. The CSS prefix is now `rg-`, and variables are `--rg-*`
- Distribution files renamed to `index.js` and `style.css`

## 0.3.0

- Adding and removing rows and columns, renaming columns, events, initial values, and an API for reading values

## 0.2.0

- Moving, hiding and freezing columns, header groups, summary row, search, and sorting by several columns

## 0.1.0

- Range selection, copy and paste, merged cells, autofill and virtual scrolling
