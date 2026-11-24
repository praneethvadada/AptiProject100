/** Decorative star map for the public hero: topics as stars, prerequisites as lines. Hidden from screen readers. */
const STARS: [number, number, number, 'done' | 'here' | 'next'][] = [
  [60, 250, 7, 'done'], [130, 190, 6, 'done'], [205, 230, 7, 'done'], [250, 150, 8, 'here'], [330, 200, 6, 'next'],
  [300, 90, 5, 'next'], [390, 120, 6, 'next'], [420, 230, 5, 'next'], [170, 110, 5, 'done'], [460, 60, 4, 'next'],
];
const LINES: [number, number][] = [[0, 1], [1, 2], [1, 8], [2, 3], [8, 3], [3, 4], [3, 5], [5, 6], [4, 7], [6, 9], [6, 7]];
export function Constellation() {
  const color = { done: '#2DD4BF', here: '#A78BFA', next: '#94A3B8' };
  return (
    <svg viewBox="0 0 500 300" className="h-auto w-full max-w-[520px]" aria-hidden="true" focusable="false">
      {LINES.map(([a, b]) => <line key={`${a}-${b}`} x1={STARS[a]![0]} y1={STARS[a]![1]} x2={STARS[b]![0]} y2={STARS[b]![1]} stroke="#3B4A7A" strokeWidth="1.5" />)}
      {STARS.map(([x, y, r, s], i) => (
        <g key={i}>
          {s === 'here' && <circle cx={x} cy={y} r={r + 9} fill="#5B36D1" opacity="0.35" />}
          <circle cx={x} cy={y} r={r} fill={color[s]} />
        </g>
      ))}
    </svg>
  );
}
