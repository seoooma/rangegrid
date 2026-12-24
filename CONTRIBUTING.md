# Contributing

Commands for building and testing are in the [README](README.md#development).

## Adding a setting

Every setting is one more thing to learn, and is hard to take back. Most needs are met by the general settings, `validator`, `cells`, `formatter` and `renderer`. A short form for something they can already do is added only if all of these are true:

1. **Common.** Many tables need it, and one everyday word names it, such as "required".
2. **Clearly shorter.** The general form takes several lines, or has a step that is easy to get wrong, such as checking for every kind of empty value or translating the message.
3. **Nothing new to learn.** It extends a setting that exists, rather than adding a second name for the same thing.
4. **Same result.** It behaves as the general form would, everywhere: on screen, in `validate()`, while pasting and for screen readers.

### A value or a function

A setting takes a function in place of a value only when the answer can differ from row to row, and only if it is a rule about input.

| Setting | Takes | Why |
|---|---|---|
| `required`, `readOnly` | `boolean`, or `(ctx: CellContext) => boolean` | Rules about input that often depend on another cell |
| `validator` | `(value, ctx: CellContext) => boolean \| string` | The general rule for a value |
| `cells` | `(ctx: CellContext) => CellMeta \| undefined` | The general form for locks across columns, and for the look of cells |
| `type`, `format`, `width` and other settings of a whole column | A value | Sorting, filtering, totals and Excel files need one answer for the column |

- The function receives `CellContext`, as `cells` does. Do not invent other arguments.
- It must be fast and have no side effects. It runs every time a cell is drawn, so the result follows other cells without any list of dependencies.
- Code that needs the answer for a cell goes through `errorOf` or `isReadOnly` in `src/grid.ts`, and never reads the setting itself. Code about a whole column, such as removing it or changing its type, treats a function as `true`, which is the safe side.

### Which setting wins

- **Errors:** `required`, then `type`, then `validator`. The first message is shown.
- **Locks add up:** a cell is read-only if the grid, the column, `cells` or its format says so. No setting unlocks what another one locks.
- **Look:** the more specific setting wins: the format of the cell, then `cells`, then the column, then the grid.

### Decided against

| Idea | Use instead |
|---|---|
| `requiredIf: 'name'` | `required: ({ rowData }) => !!rowData.name`. A second name for the same thing |
| `min`, `max`, `pattern` | `validator`, which is already one line and has your own message |
| `unique` | `validator`. It depends on the whole column, so a short form would hide a slow check |
| Own message in `required` | `labels.required` for all columns, or `validator` for one |
| Functions for `placeholder`, `align` and other looks | `cells`, or `renderer` |
| A function for `type` | One column per type, or `editor` and `renderer` |

If one of these turns out to be needed often, change this table together with the code.

### Checklist

- A comment in `src/types.ts` (English) and `site/reference.ja.json` (Japanese). The site does not build without them.
- An example in `examples` of `site/settings.js` if the playground needs more than a switch or a number.
- The guide in `site/pages.js`, in both languages. `npm run site` updates `API.md` from it.
- A test in `test/e2e.mjs` that changes the other cell and checks that the screen follows.
- A line in `CHANGELOG.md`.
