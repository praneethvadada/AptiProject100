// The dummy staff accounts of a development stack, in one place for the seed scripts and the tests.
// Development only: change or remove them before the app is shared or goes live. The administrator is created from
// ADMIN_EMAIL and ADMIN_PASSWORD in .env.
module.exports = {
  PASSWORD: 'Trainer123@',
  STAFF: {
    trainer: 'trainer1@gmail.com',
    author: 'author1@gmail.com',
    reviewer: 'reviewer1@gmail.com',
    coordinator: 'coordinator1@gmail.com',
  },
};
