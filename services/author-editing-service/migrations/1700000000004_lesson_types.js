/* Lesson item kinds (spec section 18): concept notes, formula cards and solved examples. */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE content_items DROP CONSTRAINT content_items_type_check;
    ALTER TABLE content_items ADD CONSTRAINT content_items_type_check CHECK (type IN ('question', 'misconception', 'concept_note', 'formula_card', 'solved_example'));
  `);
};
exports.down = (pgm) => {
  pgm.sql(`
    DELETE FROM content_items WHERE type IN ('concept_note', 'formula_card', 'solved_example');
    ALTER TABLE content_items DROP CONSTRAINT content_items_type_check;
    ALTER TABLE content_items ADD CONSTRAINT content_items_type_check CHECK (type IN ('question', 'misconception'));
  `);
};
