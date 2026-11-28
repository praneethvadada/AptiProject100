// Choosing warm-up questions (R-08, FD-02): mostly from the skills that need it, without repeating a question.
// skills: [{ slug, weight }]; pools: Map slug -> question ids, best first (not answered today before the rest).
function pickWarmup(skills, pools, count, random = Math.random) {
  const left = new Map(skills.filter((s) => pools.get(s.slug)?.length && s.weight > 0).map((s) => [s.slug, [...pools.get(s.slug)]]));
  const weight = new Map(skills.map((s) => [s.slug, s.weight]));
  const picked = [];
  const take = (slug) => { picked.push({ id: left.get(slug).shift(), topicSlug: slug }); if (!left.get(slug).length) left.delete(slug); };
  // Every skill gets one question first, weakest first, so strong ones stay sharp too.
  for (const slug of [...left.keys()].sort((a, b) => weight.get(b) - weight.get(a))) if (picked.length < count) take(slug);
  while (picked.length < count && left.size) {
    let at = random() * [...left.keys()].reduce((n, s) => n + weight.get(s), 0);
    const slug = [...left.keys()].find((s) => (at -= weight.get(s)) < 0) ?? [...left.keys()].at(-1);
    take(slug);
  }
  return picked;
}
module.exports = { pickWarmup };
