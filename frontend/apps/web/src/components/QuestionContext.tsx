import type { TestQuestion } from '@nebriqo/shared';
import { Card } from './ui';

/** The passage or data table a question is about. */
export function QuestionContext({ context }: { context: NonNullable<TestQuestion['context']> }) {
  return (
    <Card className="flex flex-col gap-2">
      {context.title && <h2 className="m-0 text-[15px] font-semibold">{context.title}</h2>}
      {context.text && <p className="m-0 whitespace-pre-line text-[15px]">{context.text}</p>}
      {context.table && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[15px]">
            <thead><tr>{context.table.head.map((h) => <th key={h} scope="col" className="border border-line bg-[#F8FAFC] px-2 py-1.5 text-left">{h}</th>)}</tr></thead>
            <tbody>{context.table.rows.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j} className="border border-line px-2 py-1.5 tabular-nums">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
