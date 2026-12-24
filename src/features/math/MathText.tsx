import katex from 'katex'
import 'katex/dist/katex.min.css'

/** Render dollar-delimited TeX while leaving ordinary text as React text nodes. */
export function MathText({ text }: { text: string }) {
  const parts = text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g)
  return <span className="math-text">{parts.map((part, index) => {
    const displayMode = part.startsWith('$$') && part.endsWith('$$') && part.length > 4
    const inline = !displayMode && part.startsWith('$') && part.endsWith('$') && part.length > 2
    if (!displayMode && !inline) return part
    const source = part.slice(displayMode ? 2 : 1, displayMode ? -2 : -1)
    try {
      const html = katex.renderToString(source, { displayMode, throwOnError: true, trust: false, maxExpand: 1000 })
      return <span key={index} className={displayMode ? 'math-display' : undefined} dangerouslySetInnerHTML={{ __html: html }} />
    } catch {
      return <span key={index} className="math-invalid" title="Invalid mathematical notation">{part}</span>
    }
  })}</span>
}
