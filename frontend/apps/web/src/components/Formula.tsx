'use client';
import { useEffect, useState } from 'react';

type Katex = typeof import('katex');
let loader: Promise<Katex> | null = null;

/**
 * Maths with KaTeX, rendered with MathML too so screen readers can read it.
 * KaTeX loads only when a lesson part has a formula, keeping the first load small on low-end phones.
 */
export function Formula({ tex, display = true }: { tex: string; display?: boolean }) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loader ??= import('katex').then((m) => (m as unknown as { default: Katex }).default ?? m);
    loader.then((k) => { if (live) setHtml(k.renderToString(tex, { displayMode: display, throwOnError: false, output: 'htmlAndMathml' })); }).catch(() => undefined);
    return () => { live = false; };
  }, [tex, display]);
  return html
    ? <div className="overflow-x-auto py-1 text-[17px]" dangerouslySetInnerHTML={{ __html: html }} />
    : <div className="min-h-10 py-1 font-mono text-[15px] text-slate" role="status" aria-label="Formula loading">{tex.replace(/\\[a-z]+/g, ' ').replace(/[{}]/g, '')}</div>;
}
