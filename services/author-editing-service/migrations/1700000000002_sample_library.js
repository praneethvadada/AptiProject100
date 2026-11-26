/* The sample questions' mistake names, added to the library as approved SAMPLE misconceptions (see src/seed/sample-library.js). */
const LIBRARY = require('../src/seed/sample-library');

exports.up = async (pgm) => {
  for (const [code, topic, name] of LIBRARY) {
    const title = name[0].toUpperCase() + name.slice(1);
    const data = { code, title, description: `The student is ${name}.`, example: '', remedialLesson: '' };
    await pgm.db.query(
      `INSERT INTO content_items (type, topic_slug, status, data, origin, created_by, created_by_role, published_version, published_data, published_at)
       VALUES ('misconception', $1, 'approved', $2::jsonb, 'sample', 'system', 'admin', 1, $2::jsonb, now())`, [topic, JSON.stringify(data)]);
  }
};
exports.down = async (pgm) => { await pgm.db.query("DELETE FROM content_items WHERE origin = 'sample' AND created_by = 'system'"); };
