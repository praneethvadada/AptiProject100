/* One student role. The mobile-code "learner" and the roll-number "student" were the same kind of person. */
exports.up = (pgm) => {
  pgm.sql(`
    UPDATE users SET role = 'student' WHERE role = 'learner';
    DELETE FROM roles WHERE key = 'learner';
    UPDATE roles SET label = 'Student', self_signup = false WHERE key = 'student';   -- no public sign-up in release 1
  `);
};
exports.down = (pgm) => {
  pgm.sql(`INSERT INTO roles (key, label, self_signup, admin_creatable) VALUES ('learner', 'Learner', true, false) ON CONFLICT DO NOTHING;`);
};
