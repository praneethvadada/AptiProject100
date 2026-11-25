/* College email sign-in: the email domains each college uses (for example campus.edu). */
exports.up = (pgm) => {
  pgm.sql(`ALTER TABLE colleges ADD COLUMN email_domains text[] NOT NULL DEFAULT '{}'`);
};
exports.down = (pgm) => {
  pgm.dropColumn('colleges', 'email_domains');
};
