import katex from 'katex';
import React from 'react';

type Piece = { kind: 'text' | 'inline' | 'display'; value: string };

/** Split text on $$...$$ and $...$ . An unmatched $ stays as plain text. */
export function splitMath(src: string): Piece[] {
  const out: Piece[] = [];
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ kind: 'text', value: src.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: 'display', value: m[1] });
    else out.push({ kind: 'inline', value: m[2] });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ kind: 'text', value: src.slice(last) });
  return out;
}

function render(tex: string, display: boolean): string {
  return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: 'ignore', trust: false });
}

export function MathText({ text }: { text: string }) {
  const pieces = React.useMemo(() => splitMath(text), [text]);
  return (
    <div className="mathtext">
      {pieces.map((p, i) =>
        p.kind === 'text' ? (
          <span key={i}>{p.value}</span>
        ) : (
          <span key={i} className={p.kind === 'display' ? 'math-display' : 'math-inline'} dangerouslySetInnerHTML={{ __html: render(p.value, p.kind === 'display') }} />
        ),
      )}
    </div>
  );
}
