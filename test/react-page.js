import { createElement as h, StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DataGrid } from '../src/react'

const data = [{ a: 'x' }, { a: 'y' }]
function App() {
  const [n, setN] = useState(0)
  return h('div', null,
    h('b', { id: 'n' }, n),
    h(DataGrid, { ref: (g) => { if (g) window.api = g }, data, style: { height: 300 }, onChange: () => setN((v) => v + 1) }))
}
createRoot(document.getElementById('app')).render(h(StrictMode, null, h(App)))
