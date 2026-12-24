// The code editor of the playground. Bundled into lib/editor.js by scripts/site.mjs, and loaded only when it is needed
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import { bracketMatching, foldGutter, foldKeymap, indentOnInput, syntaxHighlighting } from '@codemirror/language'
import { lintGutter, setDiagnostics } from '@codemirror/lint'
import { EditorState, StateEffect, StateField, Transaction } from '@codemirror/state'
import { Decoration, drawSelection, EditorView, highlightActiveLine, hoverTooltip, keymap, lineNumbers } from '@codemirror/view'
import { tagHighlighter, tags } from '@lezer/highlight'
import { pathAt, pathWhileTyping } from './code.js'

export * from './code.js'

/** The same classes as the other code on the site */
const colors = tagHighlighter([
  { tag: [tags.keyword, tags.bool, tags.null, tags.self], class: 'k' },
  { tag: [tags.string, tags.special(tags.string), tags.regexp], class: 's' },
  { tag: tags.number, class: 'n' },
  { tag: tags.comment, class: 'c' },
])

const flash = StateEffect.define()
const flashed = StateField.define({
  create: () => Decoration.none,
  update: (marks, tr) => {
    let next = tr.docChanged ? Decoration.none : marks
    for (const e of tr.effects) if (e.is(flash)) next = e.value ? Decoration.set(Decoration.mark({ class: 'flash' }).range(e.value.from, e.value.to)) : Decoration.none
    return next
  },
  provide: (f) => EditorView.decorations.from(f),
})

/**
 * suggest receives { path, inValue } and returns completions. describe receives a path and returns the text for a setting, or undefined.
 * onChange is called for every change, also the ones made with edit
 */
export function createEditor({ parent, doc, label, onChange, suggest, describe }) {
  const complete = (ctx) => {
    const word = ctx.matchBefore(/'?[\w$-]*/)
    if (!ctx.explicit && word.from === word.to) return null
    const at = pathWhileTyping(ctx.state.doc.toString(), word.from, ctx.pos)
    if (!at) return null
    const options = suggest(at)
    return options.length ? { from: word.from, options, validFor: /^'?[\w-]*$/ } : null
  }
  const help = hoverTooltip((view, pos) => {
    const word = view.state.wordAt(pos)
    if (!word) return null
    const at = pathAt(view.state.doc.toString(), word.to)
    const text = at && !at.inValue && describe([...at.path, view.state.sliceDoc(word.from, word.to)])
    return text ? { pos: word.from, end: word.to, above: true, create: () => ({ dom: Object.assign(document.createElement('div'), { className: 'cm-help', textContent: text }) }) } : null
  })
  const extensions = [
    lineNumbers(), foldGutter(), lintGutter(), history(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(), highlightActiveLine(),
    javascript(), syntaxHighlighting(colors), EditorView.lineWrapping, flashed,
    EditorView.contentAttributes.of({ 'aria-label': label, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap]),
    EditorView.updateListener.of((u) => { if (u.docChanged) onChange(u.state.doc.toString()) }),
    suggest ? [autocompletion({ override: [complete], icons: false }), help] : [],
  ]
  const view = new EditorView({ parent, state: EditorState.create({ doc, extensions }) })
  return {
    get text() { return view.state.doc.toString() },
    /** Small change that can be undone */
    edit: (change) => { if (change) view.dispatch({ changes: change, annotations: Transaction.userEvent.of('input') }) },
    /** Replaces everything, and still can be undone */
    replace: (text) => view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, annotations: Transaction.userEvent.of('input') }),
    /** Scrolls to a range and lights it up for a moment */
    show: ({ from, to }) => {
      view.dispatch({ selection: { anchor: from }, effects: [EditorView.scrollIntoView(from, { y: 'center' }), flash.of(to > from ? { from, to } : null)] })
      setTimeout(() => view.dispatch({ effects: flash.of(null) }), 1600)
    },
    /** Distance of a position from the top of the window */
    top: (at) => view.coordsAtPos(at)?.top ?? view.documentTop + view.lineBlockAt(at).top,
    /** problems: [{ from, to, severity, message }] */
    mark: (problems) => {
      const max = view.state.doc.length
      view.dispatch(setDiagnostics(view.state, problems.map((p) => ({ ...p, from: Math.min(p.from, max), to: Math.min(Math.max(p.to, p.from), max) }))))
    },
    refresh: () => view.requestMeasure(),
    destroy: () => view.destroy(),
  }
}
