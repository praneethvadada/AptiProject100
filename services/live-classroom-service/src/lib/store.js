// Reading sessions, and the transaction helper.
const { ApiError } = require('./common');
const L = require('./live');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

module.exports = (pool) => {
  const inTransaction = async (work) => {
    const c = await pool.connect();
    try { await c.query('BEGIN'); const out = await work(c); await c.query('COMMIT'); return out; }
    catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  };
  /** Ends sessions nobody ended. Run before looking one up. */
  const expire = () => pool.query("UPDATE sessions SET status = 'ended', ended_at = created_at + make_interval(secs => $1), version = version + 1 WHERE status = 'open' AND created_at < now() - make_interval(secs => $1)", [L.EXPIRE_MS / 1000]);
  const session = async (id, db = pool, lock = '') => (UUID.test(id) ? (await db.query(`SELECT * FROM sessions WHERE id = $1 ${lock}`, [id])).rows[0] : undefined);
  const questions = async (id, db = pool) => (await db.query('SELECT * FROM session_questions WHERE session_id = $1 ORDER BY no', [id])).rows;
  const question = async (id, no, db = pool) => (await db.query('SELECT * FROM session_questions WHERE session_id = $1 AND no = $2', [id, no])).rows[0];
  const votesFor = async (id, no, round = 1) => (await pool.query('SELECT option_key FROM votes WHERE session_id = $1 AND no = $2 AND round = $3', [id, no, round])).rows.map((r) => r.option_key);
  const notFound = () => new ApiError(404, 'SESSION_NOT_FOUND', 'That session was not found.');
  return { pool, inTransaction, expire, session, questions, question, votesFor, notFound };
};
