// Where each topic sits on the roadmap map. A pure function, so it is the same on every screen and easy to test.
// Columns are tracks (a track gets as many sub-columns as its busiest week), rows are weeks. Time runs down the page.

export type MapInput = { id: string; trackCode: string; week: number; position: number };
export type MapOptions = { nodeW: number; nodeH: number; gapX: number; gapY: number; laneGap: number; left: number; top: number };
export const MAP_DEFAULTS: MapOptions = { nodeW: 62, nodeH: 46, gapX: 8, gapY: 18, laneGap: 22, left: 38, top: 44 };

export type MapLayout = {
  pos: Record<string, { x: number; y: number }>;
  lanes: { code: string; x: number; width: number }[];
  rows: { week: number; y: number }[];
  width: number;
  height: number;
  opts: MapOptions;
};

export function layoutRoadmap(topics: MapInput[], trackOrder: string[], options: Partial<MapOptions> = {}): MapLayout {
  const o: MapOptions = { ...MAP_DEFAULTS, ...options };
  const weeks = [...new Set(topics.map((t) => t.week))].sort((a, b) => a - b);
  const rowOf = new Map(weeks.map((w, i) => [w, i]));
  const rows = weeks.map((week, i) => ({ week, y: o.top + i * (o.nodeH + o.gapY) }));

  const codes = trackOrder.filter((c) => topics.some((t) => t.trackCode === c));
  const lanes: MapLayout['lanes'] = [];
  const pos: MapLayout['pos'] = {};
  let x = o.left;
  for (const code of codes) {
    const mine = topics.filter((t) => t.trackCode === code);
    const perWeek = new Map<number, MapInput[]>();
    for (const t of mine) perWeek.set(t.week, [...(perWeek.get(t.week) ?? []), t]);
    const cols = Math.max(1, ...[...perWeek.values()].map((l) => l.length));
    const width = cols * o.nodeW + (cols - 1) * o.gapX;
    lanes.push({ code, x, width });
    for (const list of perWeek.values()) {
      list.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
      list.forEach((t, i) => { pos[t.id] = { x: x + i * (o.nodeW + o.gapX), y: o.top + rowOf.get(t.week)! * (o.nodeH + o.gapY) }; });
    }
    x += width + o.laneGap;
  }
  return { pos, lanes, rows, width: Math.max(o.left, x - o.laneGap) + 12, height: o.top + weeks.length * (o.nodeH + o.gapY), opts: o };
}

/** A line from a topic to one it opens. Down the page for a later week; sideways for the same week. */
export function edgePath(a: { x: number; y: number }, b: { x: number; y: number }, o: Pick<MapOptions, 'nodeW' | 'nodeH'>): string {
  if (b.y > a.y) {
    const x1 = a.x + o.nodeW / 2, y1 = a.y + o.nodeH, x2 = b.x + o.nodeW / 2, y2 = b.y;
    const dy = Math.max(10, (y2 - y1) / 2);
    return `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
  }
  const right = b.x > a.x;
  const x1 = right ? a.x + o.nodeW : a.x, x2 = right ? b.x : b.x + o.nodeW, y = a.y + o.nodeH / 2;
  return `M ${x1} ${y} L ${x2} ${b.y + o.nodeH / 2}`;
}
