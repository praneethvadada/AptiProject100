/* A-09 Roadmap: the six tracks, the four phases, and spec codes (F1, Q1, ...) on topics. Existing sample topics keep working. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE tracks (
      code     text PRIMARY KEY CHECK (code ~ '^[A-Z]$'),
      name     text NOT NULL UNIQUE,
      position int  NOT NULL
    );
    INSERT INTO tracks (code, name, position) VALUES
      ('F', 'Foundations', 1),
      ('Q', 'Quantitative aptitude', 2),
      ('L', 'Logical reasoning', 3),
      ('N', 'Non-verbal reasoning', 4),
      ('V', 'Verbal ability', 5),
      ('D', 'Data interpretation', 6);

    CREATE TABLE roadmap_phases (
      position  int PRIMARY KEY,
      name      text NOT NULL,
      from_week int NOT NULL CHECK (from_week >= 1),
      to_week   int NOT NULL CHECK (to_week >= from_week)
    );
    INSERT INTO roadmap_phases (position, name, from_week, to_week) VALUES
      (1, 'Foundations', 1, 2),
      (2, 'Core', 3, 6),
      (3, 'Applied', 7, 10),
      (4, 'Speed and mocks', 11, 12);

    ALTER TABLE topics
      ADD COLUMN code       text UNIQUE CHECK (code ~ '^[A-Z][0-9]{1,3}$'),
      ADD COLUMN track_code text REFERENCES tracks(code),
      ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();

    UPDATE topics SET track_code = CASE subject
      WHEN 'Quantitative aptitude' THEN 'Q'
      WHEN 'Logical reasoning'     THEN 'L'
      WHEN 'Verbal ability'        THEN 'V'
    END;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE topics DROP COLUMN IF EXISTS code, DROP COLUMN IF EXISTS track_code, DROP COLUMN IF EXISTS updated_at;
    DROP TABLE IF EXISTS roadmap_phases, tracks;
  `);
};
