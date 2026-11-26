/* A-12 Company-style patterns (spec section 17, CP-01). Starting points for the classroom version of each recruiter's test;
   the administrator edits them each placement season. Sections: name, number of questions, and the roadmap tracks they draw from. */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE company_patterns (
      code                text PRIMARY KEY CHECK (code ~ '^[A-Z][A-Z0-9]{1,11}$'),
      name                text NOT NULL UNIQUE,
      seconds_per_question int NOT NULL CHECK (seconds_per_question BETWEEN 10 AND 300),
      active              boolean NOT NULL DEFAULT true,
      notes               text,
      position            int NOT NULL,
      updated_at          timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE company_pattern_sections (
      company_code text NOT NULL REFERENCES company_patterns(code) ON DELETE CASCADE,
      position     int  NOT NULL,
      name         text NOT NULL,
      questions    int  NOT NULL CHECK (questions BETWEEN 1 AND 100),
      track_codes  text[] NOT NULL CHECK (cardinality(track_codes) >= 1),
      PRIMARY KEY (company_code, position)
    );

    INSERT INTO company_patterns (code, name, seconds_per_question, position) VALUES
      ('TCS', 'TCS', 75, 1), ('INFOSYS', 'Infosys', 90, 2), ('WIPRO', 'Wipro', 60, 3),
      ('ACCENTURE', 'Accenture', 60, 4), ('COGNIZANT', 'Cognizant', 75, 5), ('CAPGEMINI', 'Capgemini', 70, 6);

    -- Q Quantitative, D Data interpretation, V Verbal, L Logical, N Non-verbal
    INSERT INTO company_pattern_sections (company_code, position, name, questions, track_codes) VALUES
      ('TCS', 1, 'Numerical Ability', 8, '{Q,D}'), ('TCS', 2, 'Verbal Ability', 6, '{V}'), ('TCS', 3, 'Reasoning Ability', 6, '{L}'),
      ('INFOSYS', 1, 'Logical Reasoning', 7, '{L}'), ('INFOSYS', 2, 'Mathematical Ability', 7, '{Q}'), ('INFOSYS', 3, 'Verbal Ability', 6, '{V}'),
      ('WIPRO', 1, 'Quantitative', 6, '{Q}'), ('WIPRO', 2, 'Logical', 6, '{L}'), ('WIPRO', 3, 'Verbal', 6, '{V}'),
      ('ACCENTURE', 1, 'Verbal Ability', 6, '{V}'), ('ACCENTURE', 2, 'Reasoning and Analytical Ability', 7, '{L,N}'), ('ACCENTURE', 3, 'Problem Solving', 5, '{Q}'),
      ('COGNIZANT', 1, 'Quantitative Aptitude', 7, '{Q}'), ('COGNIZANT', 2, 'Logical Reasoning', 7, '{L}'), ('COGNIZANT', 3, 'Verbal Ability', 6, '{V}'),
      ('CAPGEMINI', 1, 'Quantitative', 6, '{Q}'), ('CAPGEMINI', 2, 'Logical', 6, '{L,N}'), ('CAPGEMINI', 3, 'English', 4, '{V}'), ('CAPGEMINI', 4, 'Data Interpretation', 4, '{D}');
  `);
};

exports.down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS company_pattern_sections, company_patterns;');
};
