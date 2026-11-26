/* An option without its own explanation shows the mistake's description to the student, so the sample descriptions
   should speak about the work, not "the student". */
exports.up = (pgm) => {
  pgm.sql(`
    UPDATE content_items SET
      data = jsonb_set(data, '{description}', to_jsonb('This comes from ' || lower(left(data->>'title', 1)) || substr(data->>'title', 2) || '.')),
      published_data = jsonb_set(published_data, '{description}', to_jsonb('This comes from ' || lower(left(published_data->>'title', 1)) || substr(published_data->>'title', 2) || '.'))
    WHERE origin = 'sample' AND type = 'misconception' AND data->>'description' LIKE 'The student is %';
  `);
};
exports.down = () => {};
