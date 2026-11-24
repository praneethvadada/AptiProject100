/** Lesson text: blank lines start a new paragraph; lines starting "- " become a list. Plain text only, never HTML. */
export function LessonText({ body }: { body: string }) {
  const blocks = body.split(/\n\s*\n/);
  return (
    <div className="prose-lesson text-[17px] leading-relaxed">
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => l.trim().startsWith('- '))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{l.trim().slice(2)}</li>)}</ul>;
        return <p key={i}>{lines.map((l, j) => <span key={j}>{l}{j < lines.length - 1 && <br />}</span>)}</p>;
      })}
    </div>
  );
}
