// How the playground lists the settings. Names, types, defaults and descriptions come from the types (reference.js),
// so a new option shows up by itself, under "Other" until it is added to a group here
import { reference } from './reference.js'

/** [title, names]. Options that are not listed go to the last group */
export const optionGroups = [
  [['Parts of the screen', '画面の部品'], ['toolbar', 'formulaBar', 'statusBar', 'sidePanel', 'contextMenu', 'columnMenu', 'search', 'touchBar', 'colHeaders', 'rowHeaders', 'rowCheck', 'pagination']],
  [['Look and language', '見た目と言語'], ['theme', 'gridLines', 'stripes', 'headerStyle', 'cellPadding', 'locale', 'currency', 'labels', 'ariaLabel', 'loading', 'emptyText', 'flashChanges']],
  [['Sizes and frozen parts', '大きさと固定'], ['colWidth', 'rowHeight', 'autoRowHeight', 'headerHeight', 'rowHeaderWidth', 'stretchCols', 'fixedRows', 'fixedCols', 'fixedRowsBottom', 'fixedColsEnd']],
  [['Input rules and permissions', '入力の制限と許可'], ['readOnly', 'allowInvalid', 'cells', 'allowFormat', 'allowComment', 'allowMerge', 'allowInsertRow', 'allowRemoveRow', 'allowRowLayout', 'allowInsertColumn', 'allowRemoveColumn', 'allowRenameColumn', 'allowColumnType', 'allowColumnLayout', 'allowMoveCells', 'allowGrouping', 'minRows', 'maxRows', 'minSpareRows', 'maxCols']],
  [['Selecting and typing', '選択と入力'], ['selectionMode', 'enterKey', 'fillHandle', 'outsideClickDeselects', 'formulas']],
  [['Groups, trees and details', 'グループ、親子、詳細'], ['groupBy', 'groupFooter', 'groupCollapsed', 'foldGroups', 'tree', 'detail']],
  [['Data', 'データ'], ['data', 'columns', 'merges', 'formats', 'rowId', 'initialState', 'initialRows', 'createRow', 'createColumn', 'dataSource', 'remoteData']],
  [['Other', 'その他'], []],
]
export const columnGroups = [
  [['Input rules', '入力の規則'], ['type', 'required', 'validator', 'options', 'strict', 'maxLength', 'readOnly', 'placeholder', 'parser', 'defaultValue', 'editor']],
  [['How values are shown', '値の見せ方'], ['format', 'formatter', 'renderer', 'checkedValue', 'uncheckedValue', 'align', 'wrap', 'icons', 'bar', 'heatmap', 'sparkline']],
  [['Header and width', '見出しと幅'], ['key', 'title', 'group', 'headerStyle', 'width', 'minWidth', 'maxWidth', 'hidden']],
  [['Totals and calculation', '集計と計算'], ['summary', 'groupText', 'compute']],
  [['Other', 'その他'], []],
]

/** Used while the name is not in the code, where the types give no default */
const DEFAULTS = { type: `'text'`, strict: 'true', gridLines: 'true' }

/** Code that reads another column of a row, such as .name. The first one is often a number that is always there, so the second is used. undefined if there is none */
const other = ({ keys, column }) => {
  const others = keys.filter((k) => k.replace(/^'|'$/g, '') !== String(column) && !k.includes('.'))
  const key = others[1] ?? others[0]
  return key && (/^'[A-Za-z_$][\w$]*'$/.test(key) ? `.${key.slice(1, -1)}` : `[${key}]`)
}

/**
 * Values to try, for settings that need more than a switch or a number: [title, code].
 * The code can be a function of { t, keys, column, type }: keys has the keys of all columns as code, column is the chosen column, and type is the type of the setting.
 * Returning undefined leaves it out
 */
const examples = {
  options: {
    toolbar: [[['A few buttons', 'ボタンを選ぶ'], `['undo', 'redo', null, 'bold', 'color', 'background', null, 'merge']`]],
    statusBar: [[['Rows and sum', '行数と合計だけ'], `['rows', 'sum']`]],
    contextMenu: [[['Add an item', '項目を足す'], ({ t }) => `(items) => [\n  { label: '${t('Say hello', 'あいさつする')}', run: () => console.log('hello') },\n  null,\n  ...items,\n]`]],
    columnMenu: [[['Add an item', '項目を足す'], ({ t }) => `(items, key) => [...items, null, { label: '${t('Log the key', '列名をログに出す')}', run: () => console.log(key) }]`]],
    rowHeaders: [[['Own text', '文字を変える'], `({ row }) => \`#\${row + 1}\``]],
    pagination: [[['20 rows a page', '20行ずつ'], `{ pageSize: 20, pageSizes: [10, 20, 50] }`]],
    gridLines: [[['Blue dashes', '青い破線'], `{ style: 'dashed', color: '#7aa9ff' }`], [['Bold horizontal lines', '太い横線だけ'], `{ width: 2, vertical: false }`]],
    stripes: [[['Blue', '青'], `'#1a5fd01a'`]],
    headerStyle: [[['Dark header', '濃い見出し'], `{ background: '#1f3a5f', color: '#ffffff', bold: true }`]],
    cellPadding: [[['Roomy', '広め'], `{ x: 14, y: 8 }`]],
    locale: ['ja', 'zh-CN', 'zh-TW', 'ko', 'de', 'fr', 'es', 'pt-BR'].map((x, i) => [[['日本語', '简体中文', '繁體中文', '한국어', 'Deutsch', 'Français', 'Español', 'Português'][i]], `'${x}'`]),
    currency: ['USD', 'JPY', 'EUR'].map((x) => [[x], `'${x}'`]),
    labels: [[['Rename a menu item', 'メニューの文字を変える'], ({ t }) => `{ copy: '${t('Copy these cells', 'このセルをコピー')}' }`]],
    ariaLabel: [[['Example', '例'], ({ t }) => `'${t('Orders', '受注一覧')}'`]],
    loading: [[['Own message', '文字を変える'], ({ t }) => `'${t('Please wait', 'お待ちください')}'`]],
    emptyText: [[['Own message', '文字を変える'], ({ t }) => `'${t('Nothing here yet', 'まだ何もありません')}'`]],
    rowHeaderWidth: [], colWidth: [],
    cells: [[['Lock the first row', '1行目を編集不可に'], `({ sourceRow }) => (sourceRow === 0 ? { readOnly: true, format: { background: '#8884' } } : undefined)`]],
    groupBy: [[['Second column', '2番目の列'], ({ keys }) => keys[1] && `[${keys[1]}]`], [['Two levels', '2段'], ({ keys }) => keys[2] && `[${keys[1]}, ${keys[2]}]`]],
    tree: [[['By id and parent', 'id と parent で'], `{ id: 'id', parent: 'parent' }`]],
    detail: [[['A list in the data', 'データの中の配列'], ({ keys }) => `{ rows: ${keys.at(-1)} }`], [['Show the row as JSON', '行を JSON で出す'], `{\n  height: 80,\n  render: (host, { rowData }) => {\n    host.textContent = JSON.stringify(rowData)\n  },\n}`]],
    merges: [[['2 rows of the first column', '最初の列の2行'], `[{ top: 0, left: 0, bottom: 1, right: 0 }]`]],
    formats: [[['Color one cell', 'セルを1つ塗る'], ({ keys }) => `[{ sourceRow: 0, key: ${keys[0]}, format: { bold: true, background: '#ffe08a', color: '#141414' } }]`]],
    initialState: [[['Sorted', '並べ替えた状態'], ({ keys }) => `{ sort: [{ key: ${keys[1] ?? keys[0]}, order: 'desc' }] }`]],
    rowId: [[['First column', '最初の列'], ({ keys }) => keys[0]]],
    allowColumnType: [[['Text and numbers only', '文字と数値だけ'], `['text', 'numeric']`]],
    createRow: [[['With a value', '値を入れておく'], ({ keys }) => `() => ({ ${keys[1] ?? keys[0]}: 'New' })`]],
    createColumn: [[['Number column', '数値の列'], `() => ({ title: 'New', type: 'numeric' })`]],
    dataSource: [[['1,000 rows in blocks', '1,000行を分けて読む'], ({ keys }) => `{\n  getRows: async ({ start, end }) => {\n    const rows = Array.from({ length: Math.min(end, 1000) - start }, (_, i) => ({ ${keys[0]}: start + i + 1 }))\n    return { rows, total: 1000 }\n  },\n}`]],
  },
  columns: {
    required: [[['When another cell has a value', 'ほかのセルに値があるとき'], (context) => other(context) && `({ rowData }) => !!rowData${other(context)}`]],
    readOnly: [[['While another cell is empty', 'ほかのセルが空のあいだ'], (context) => other(context) && `({ rowData }) => !rowData${other(context)}`]],
    validator: [
      [['1 or more', '1以上'], ({ t }) => `(v) => v === null || v > 0 || '${t('Enter 1 or more', '1以上にしてください')}'`],
      [['0 to 100', '0から100'], ({ t }) => `(v) => v === null || (v >= 0 && v <= 100) || '${t('Enter 0 to 100', '0から100で入力してください')}'`],
      [['5 letters or fewer', '5文字まで'], ({ t }) => `(v) => String(v ?? '').length <= 5 || '${t('Enter 5 letters or fewer', '5文字までにしてください')}'`],
    ],
    options: [
      [['Two choices', '選択肢2つ'], ({ t }) => `['${t('Yes', 'はい')}', '${t('No', 'いいえ')}']`],
      [['Label and value', '表示と値を分ける'], ({ t }) => `[{ value: 's', label: '${t('Small', '小')}' }, { value: 'm', label: '${t('Medium', '中')}' }]`],
    ],
    parser: [[['Capital letters', '大文字にする'], `(text) => text.toUpperCase()`]],
    defaultValue: [[['0'], '0'], [['Today', '今日'], `() => new Date().toISOString().slice(0, 10)`]],
    editor: [[['Slider', 'スライダー'], `(host, { value, commit }) => {\n  const input = Object.assign(document.createElement('input'), { type: 'range', value })\n  input.addEventListener('change', () => commit(Number(input.value)))\n  host.append(input)\n  input.focus()\n}`]],
    format: [
      [['1,234'], '{ useGrouping: true }'], [['$1,234.00'], `{ style: 'currency', currency: 'USD' }`], [['¥1,234', '￥1,234'], `{ style: 'currency', currency: 'JPY' }`],
      [['12%'], `{ style: 'percent' }`], [['2 decimals', '小数2桁'], `{ minimumFractionDigits: 2, maximumFractionDigits: 2 }`],
      // Text formats, as in Excel, for versions that have them
      ...[`'#,##0.00'`, `'yyyy/m/d'`].map((x) => [[x.slice(1, -1)], ({ type }) => (/\bstring\b/.test(type) ? x : undefined)]),
    ],
    formatter: [[['Add a unit', '単位を付ける'], ({ t }) => `(v) => (v === null ? '' : \`\${v} ${t('pcs', '個')}\`)`]],
    renderer: [
      [['Words for true and false', 'true / false を言葉に'], ({ t }) => `(el, value) => (value ? '${t('Yes', '済')}' : '${t('No', '未')}')`],
      [['Bold text', '太字にする'], `(el, value) => {\n  el.style.fontWeight = '700'\n  return String(value ?? '')\n}`],
    ],
    checkedValue: [[[`'Y'`], `'Y'`], [['1'], '1']],
    uncheckedValue: [[[`'N'`], `'N'`], [['0'], '0']],
    icons: [[['Lights with limits', '信号、境目を指定'], `{ set: 'lights', limits: [0, 0.1] }`]],
    bar: [[['Green', '緑'], `{ color: '#2e9e6b' }`], [['Bar only', '棒だけ'], `{ showValue: false }`]],
    heatmap: [[['Green to red', '緑から赤'], `{ colors: ['#63be7b', '#ffeb84', '#f8696b'] }`], [['Split at 0', '0 で分ける'], `{ mid: 0, colors: ['#f8696b', '#ffffff', '#5a8ac6'] }`]],
    sparkline: [[['Red line', '赤い線'], `{ color: '#d0451b' }`]],
    headerStyle: [[['Dark header', '濃い見出し'], `{ background: '#1f3a5f', color: '#ffffff' }`]],
    group: [[['Example', '例'], ({ t }) => `'${t('Group', 'グループ')}'`]],
    placeholder: [[['Example', '例'], ({ t }) => `'${t('Type here', '入力')}'`]],
    groupText: [[['First letter', '先頭の1文字'], `(v) => String(v ?? '').slice(0, 1)`]],
    compute: [[['Row as text', '行の中身'], `(row) => Object.values(row).join(' ')`]],
  },
  /** Settings inside bar, heatmap and so on */
  nested: {
    colors: [
      [['White to blue', '白から青'], `['#ffffff', '#5a8ac6']`], [['Green, yellow, red', '緑、黄、赤'], `['#63be7b', '#ffeb84', '#f8696b']`],
      [['Red, yellow, green', '赤、黄、緑'], `['#f8696b', '#ffeb84', '#63be7b']`], [['Red, white, blue', '赤、白、青'], `['#f8696b', '#ffffff', '#5a8ac6']`],
    ],
    limits: [[['50% and 80%', '50% と 80%'], '[0.5, 0.8]'], [['0 and 10%', '0 と 10%'], '[0, 0.1]']],
    pageSizes: [[['10, 20, 50'], '[10, 20, 50]']],
    horizontal: [], vertical: [],
  },
}
/** Settings whose own parts are listed below them */
const NESTED = ['heatmap', 'bar', 'sparkline', 'icons', 'pagination', 'headerStyle', 'gridLines']
export const partsOf = (item) => (NESTED.includes(item.name) ? itemsOf(item.type) : [])

/** Names of the column types in plain words. Displayed before the name used in code */
const typeNames = {
  text: ['Text', '文字'], numeric: ['Number', '数値'], checkbox: ['Checkbox', 'チェックボックス'], select: ['Dropdown', '選択リスト'], multiselect: ['Multiple choice', '複数選択'],
  date: ['Date', '日付'], time: ['Time', '時刻'], datetime: ['Date and time', '日時'], password: ['Password', 'パスワード'], link: ['Link', 'リンク'], sparkline: ['Sparkline', '折れ線'], json: ['JSON', 'JSON'],
}

/** What each column type accepts and shows. Displayed under type */
export const typeNotes = {
  text: ['Accepts any text.', 'どんな文字も受け付けます。'],
  numeric: ['Accepts numbers only, also typed as 1,200 or 15%. Anything else is marked as an error.', '数値だけを受け付けます。1,200 や 15% のような書き方も読み取り、それ以外はエラーになります。'],
  checkbox: ['Stores true or false, and shows it as a checkbox. Use checkedValue and uncheckedValue to store other values, or renderer to show words.', 'データは true か false で、表示はチェックボックスになります。別の値で保存するには checkedValue と uncheckedValue、言葉で見せるには renderer を使います。'],
  select: ['Accepts only what is in options.', 'options に書いた選択肢だけを受け付けます。'],
  multiselect: ['Accepts several of the options, stored as an array.', 'options から複数を選べます。データは配列です。'],
  date: ['Accepts dates, also typed as 1/5, stored as YYYY-MM-DD.', '日付だけを受け付けます。1/5 のような書き方も読み取り、YYYY-MM-DD で保存します。'],
  time: ['Accepts times, stored as HH:MM.', '時刻だけを受け付け、HH:MM で保存します。'],
  datetime: ['Accepts a date and time, stored as YYYY-MM-DD HH:MM.', '日時だけを受け付け、YYYY-MM-DD HH:MM で保存します。'],
  password: ['Accepts any text, and shows dots.', 'どんな文字も受け付け、●で隠して表示します。'],
  link: ['Accepts web and mail addresses, and opens them on click.', 'Web やメールのアドレスを受け付け、押すと開きます。'],
  sparkline: ['Holds an array of numbers, and draws it as a line.', '数の配列を持ち、折れ線で表示します。'],
  json: ['Holds an object or array, or text with JSON. Shown and edited as JSON, and marked as an error if it is cut short.', 'オブジェクトか配列、または JSON の文字列を持ちます。JSON のまま表示、編集し、途中で切れているとエラーになります。'],
}

// ---------------------------------------------------------------- Reading the types

/** Splits at a character, except inside brackets and quotes */
export function split(text, mark) {
  const out = ['']
  let depth = 0, quote = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quote) { if (c === quote) quote = '' } else if (c === "'" || c === '"') quote = c
    else if ('([{<'.includes(c)) depth++
    else if (')]}'.includes(c) || (c === '>' && text[i - 1] !== '=')) depth--
    if (c === mark && !depth && !quote) out.push('')
    else out[out.length - 1] += c
  }
  return out.map((s) => s.trim()).filter(Boolean)
}
const typeNamed = (name) => reference.types.find((x) => x.name === name)
/** The parts of a union, with names such as IconSet replaced by what they stand for */
export function union(type) {
  // A function type at the end takes the rest of the line, as in (a: X) => Y | undefined
  if (/^\(.*\) => /.test(type) && split(type, '|')[0].includes('=>')) return [type]
  return split(type, '|').flatMap((part) => {
    const named = /^\w+$/.test(part) && typeNamed(part)
    if (named && !named.items.length && named.code) return union(named.code.replace(/^type \w+ = /, ''))
    return part === 'boolean' ? ['true', 'false'] : [part]
  })
}

const isLiteral = (s) => /^'[^']*'$|^(true|false)$/.test(s)
/** kind: 'switch', 'number', 'text', 'choice' or 'code'. choices: [[title], code] */
export function control(kind, item, context) {
  const parts = union(item.type)
  const literals = parts.filter(isLiteral)
  const tries = (examples[kind][item.name] ?? []).map(([title, code]) => [title, typeof code === 'function' ? code({ ...context, type: item.type }) : code]).filter(([, code]) => code !== undefined)
  const def = item.def ?? DEFAULTS[item.name] ?? (literals.includes('false') ? 'false' : undefined)
  if (parts.length === 2 && literals.length === 2 && literals.includes('true')) return { kind: 'switch', def }
  if (parts.length === 1 && parts[0] === 'number') return { kind: 'number', def }
  if (literals.length || tries.length) {
    const named = (x) => (kind === 'columns' && item.name === 'type' && typeNames[x] ? typeNames[x].map((w) => `${x}: ${w}`) : [x])
    const words = { true: ['On', 'オン'], false: ['Off', 'オフ'] }
    return { kind: 'choice', def, number: parts.includes('number'), choices: [...literals.map((x) => [words[x] ?? named(x.slice(1, -1)), x]), ...tries.filter(([, code]) => !literals.includes(code))] }
  }
  if (/color|background/i.test(item.name) && parts.includes('string')) return { kind: 'color', def }
  return parts.length === 1 && parts[0] === 'string' ? { kind: 'text', def } : { kind: 'code', def, stub: stub(item.name, item.type) }
}

const argNames = (args) => split(args, ',').map((a) => /^\w+/.exec(a)?.[0]).filter(Boolean)
/** Something to start from, for a setting without examples */
export function stub(name, type) {
  const fn = /^\((.*?)\) => /.exec(type)
  if (fn) return logCall(name, fn[1])
  return type.endsWith('[]') ? '[]' : type === 'number' ? '0' : /^(string|Key)$/.test(type) ? `''` : type === 'unknown' ? 'null' : '{}'
}
/** A function that logs what it receives, for events and before… hooks */
export const logCall = (name, args) => {
  const names = argNames(args)
  return `(${names.join(', ')}) => {\n  console.log(${[`'${name}'`, ...names.filter((n) => n !== 'event')].join(', ')})\n}`
}
const capital = (s) => s[0].toUpperCase() + s.slice(1)
export const events = reference.events.map((e) => ({ ...e, name: `on${capital(e.name)}`, code: logCall(e.name, e.type) }))
export const hooks = reference.hooks.map((h) => ({ ...h, code: logCall(h.name, /^\((.*?)\) => /.exec(h.type)[1]) }))

/** Items of each group, with the ones that no group mentions in the last */
export function grouped(kind) {
  const groups = kind === 'options' ? optionGroups : columnGroups
  const items = new Map(reference[kind].map((x) => [x.name, x]))
  const known = new Set(groups.flatMap(([, names]) => names))
  return groups.map(([title, names], i) => {
    const all = names.map((n) => items.get(n)).filter(Boolean)
    if (i === groups.length - 1) all.push(...[...items.values()].filter((x) => !known.has(x.name)))
    return { title, items: all }
  }).filter((g) => g.items.length)
}

// ---------------------------------------------------------------- Completion

const NUMBER_FORMAT = [['style', `'decimal' | 'currency' | 'percent' | 'unit'`], ['currency', 'string'], ['useGrouping', 'boolean'], ['minimumFractionDigits', 'number'], ['maximumFractionDigits', 'number'], ['notation', `'standard' | 'compact' | 'scientific' | 'engineering'`], ['signDisplay', `'auto' | 'always' | 'exceptZero' | 'negative' | 'never'`], ['unit', 'string']].map(([name, type]) => ({ name, type }))
const itemsOf = (type) => {
  for (const [name] of type.matchAll(/[A-Z]\w*/g)) {
    if (name === 'Column') return reference.columns
    if (name === 'NumberFormatOptions') return NUMBER_FORMAT
    const found = typeNamed(name)
    if (found?.items.length) return found.items
  }
  return []
}
const top = [...reference.options, ...events, ...hooks]
/** The setting at a path such as ['columns', 'format'], or undefined */
export function settingAt(path) {
  let items = top, found
  for (const name of path) {
    found = items.find((x) => x.name === name)
    items = found ? itemsOf(found.type) : []
  }
  return found
}
export function suggest({ path, inValue }, t) {
  if (inValue) {
    const found = settingAt(path)
    return found ? union(found.type).filter(isLiteral).map((label) => ({ label })) : []
  }
  const items = path.length ? itemsOf(settingAt(path)?.type ?? '') : top
  return items.map((x) => ({ label: x.name, detail: x.type.length > 34 ? `${x.type.slice(0, 33)}…` : x.type, info: x.en ? t(x.en, x.ja) : undefined, apply: `${x.name}: ` }))
}
/** Names in the code that the grid does not know, most often typing mistakes */
export const unknownNames = (object, kind) => {
  const names = new Set((kind === 'options' ? top : reference.columns).map((x) => x.name))
  return object.props.filter((p) => p.name !== null && !names.has(p.name))
}
