export type QContext = { title?: string; text?: string; table?: { head: string[]; rows: string[][] } };

/** The passage or data table a question is asked about. */
export const ContextBox = ({ context }: { context: QContext | null }) => !context ? null : (
  <div className="databox">{context.title && <b>{context.title}</b>}{context.text && <p>{context.text}</p>}
    {context.table && <table className="tbl" style={{ minWidth: 0 }}><thead><tr>{context.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{context.table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>}</div>
);
