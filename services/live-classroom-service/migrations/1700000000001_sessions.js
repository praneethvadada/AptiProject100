/* R-22 live classroom (LC-01, LC-02): a trainer's session with its questions, the students who joined, and their votes. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE sessions (
      id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      code            text NOT NULL,                       -- the 6 digits shown to the class
      batch_id        uuid NOT NULL,
      batch_name      text NOT NULL,
      trainer_id      uuid NOT NULL,
      trainer_name    text NOT NULL,
      title           text NOT NULL,
      status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'ended')),
      stage           text NOT NULL DEFAULT 'lobby' CHECK (stage IN ('lobby', 'voting', 'closed', 'revealed')),
      current_no      int,
      closes_at       timestamptz,                         -- when the running question's timer ends
      version         int NOT NULL DEFAULT 1,              -- goes up with every change phones must see
      trainer_seen_at timestamptz NOT NULL DEFAULT now(),
      created_at      timestamptz NOT NULL DEFAULT now(),
      ended_at        timestamptz
    );
    CREATE UNIQUE INDEX sessions_open_code ON sessions (code) WHERE status = 'open';
    CREATE INDEX sessions_trainer ON sessions (trainer_id, created_at DESC);
    CREATE INDEX sessions_code ON sessions (code, ended_at DESC);

    -- A copy of each question as it was when the session was made, so a later edit changes nothing here.
    CREATE TABLE session_questions (
      session_id  uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      no          int  NOT NULL,
      question_id uuid NOT NULL,
      topic_slug  text NOT NULL,
      level       int  NOT NULL,
      stem        text NOT NULL,
      options     jsonb NOT NULL,                          -- [{ key, text, mistake, why }]
      correct_key text NOT NULL,
      shown_at    timestamptz,
      revealed_at timestamptz,
      PRIMARY KEY (session_id, no)
    );

    CREATE TABLE participants (
      session_id    uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      user_id       uuid NOT NULL,
      name          text,
      roll_number   text,
      joined_at     timestamptz NOT NULL DEFAULT now(),
      missed        int NOT NULL DEFAULT 0,                -- questions already over when they joined
      joined_during int,                                   -- the question that was running then
      seen_at       timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (session_id, user_id)
    );

    CREATE TABLE votes (
      session_id  uuid NOT NULL,
      no          int  NOT NULL,
      round       int  NOT NULL DEFAULT 1,                 -- 2 is the second vote of peer instruction (R-24)
      user_id     uuid NOT NULL,
      option_key  text NOT NULL,
      answered_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (session_id, no, round, user_id),
      FOREIGN KEY (session_id, no) REFERENCES session_questions ON DELETE CASCADE,
      FOREIGN KEY (session_id, user_id) REFERENCES participants ON DELETE CASCADE
    );
  `);
};
exports.down = (pgm) => { pgm.sql('DROP TABLE IF EXISTS votes, participants, session_questions, sessions;'); };
