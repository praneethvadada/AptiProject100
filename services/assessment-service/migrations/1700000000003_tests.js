/* R-17 tests (AS-01, AS-02): the tests staff make, each compiled into slots when published, and the set of questions
 * each student is given. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE tests (
      id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      type          text NOT NULL CHECK (type IN ('topic', 'check', 'full_mock', 'company_mock', 'final')),
      title         text NOT NULL,
      status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
      timing        text NOT NULL CHECK (timing IN ('total', 'sections')),
      minutes       int  NOT NULL CHECK (minutes > 0),
      negative      numeric(4,3) NOT NULL DEFAULT 0 CHECK (negative BETWEEN 0 AND 1),  -- share of a mark lost for a wrong answer
      sections      jsonb NOT NULL,                  -- [{ name, topics: [slug], questions, minutes, levels }]
      slots         jsonb,                           -- [{ section, topic, level, size? }], fixed when published
      meta          jsonb NOT NULL DEFAULT '{}',
      created_by    uuid NOT NULL,
      created_at    timestamptz NOT NULL DEFAULT now(),
      updated_at    timestamptz NOT NULL DEFAULT now(),
      published_at  timestamptz
    );
    CREATE INDEX tests_status ON tests (status, type);

    CREATE TABLE test_forms (
      test_id     uuid NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      user_id     uuid NOT NULL,
      sections    jsonb NOT NULL,                    -- [{ name, minutes, questionIds }] in the order this student sees them
      created_at  timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (test_id, user_id)
    );
    CREATE INDEX test_forms_user ON test_forms (user_id);
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS test_forms, tests;'); };
