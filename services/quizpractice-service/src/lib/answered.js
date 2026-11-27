// R-16: an answer given without a connection is sent later and says when it was given. The claim is only believed between
// the start of the session and now, so it can neither be dated ahead nor before the question was ever asked. Pure function.
function answeredWhen(claimed, startedAt, now = new Date()) {
  if (!claimed) return now;
  const t = new Date(claimed).getTime();
  if (Number.isNaN(t)) return now;
  return new Date(Math.min(now.getTime(), Math.max(new Date(startedAt).getTime(), t)));
}
module.exports = { answeredWhen };
