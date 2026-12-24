import { createElement as h, StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DataGrid } from '../src/react'

const data = [{ a: 'x' }, { a: 'y' }]
/** #inline writes the columns inside the component, so they are new on every render */
const inline = location.hash === '#inline'
function App() {
  const [n, setN] = useState(0)
  window.setN = setN
  return h('div', null,
    h('b', { id: 'n' }, n),
    h(DataGrid, { ref: (g) => { if (g) window.api = g }, data, style: { height: 300 }, onChange: () => setN((v) => v + 1), ...(inline && { columns: [{ key: 'a', title: n < 10 ? 'A' : 'B', formatter: (v) => `${v}${n}` }], cellPadding: { x: 9 } }) }))
}
createRoot(document.getElementById('app')).render(h(StrictMode, null, h(App)))
