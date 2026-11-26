/* Practice (PC-02, PC-04): a hint before answering and a worked solution after. `source` says where a question came from. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE questions
      ADD COLUMN hint     text,
      ADD COLUMN solution text,
      ADD COLUMN source   text NOT NULL DEFAULT 'sample';
  `);
};
exports.down = (pgm) => { pgm.sql('ALTER TABLE questions DROP COLUMN IF EXISTS hint, DROP COLUMN IF EXISTS solution, DROP COLUMN IF EXISTS source;'); };
