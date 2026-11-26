/* A-19 Publishing: questions approved in the content studio arrive with the studio item's id and version.
   Earlier versions are switched off rather than changed, so finished practice sessions still show what the student saw. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE questions ADD COLUMN external_id text, ADD COLUMN external_version int;
    CREATE UNIQUE INDEX questions_external ON questions (external_id, external_version) WHERE external_id IS NOT NULL;
  `);
};
exports.down = (pgm) => { pgm.sql('DROP INDEX IF EXISTS questions_external; ALTER TABLE questions DROP COLUMN IF EXISTS external_id, DROP COLUMN IF EXISTS external_version;'); };
