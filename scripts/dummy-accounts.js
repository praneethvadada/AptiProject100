// The dummy accounts of a development or demo stack, in one place for the seed scripts and the tests.
// Development and demo only: change or remove them before real use. The administrator is created from ADMIN_EMAIL and
// ADMIN_PASSWORD in .env (the values below are what the demo .env uses).
module.exports = {
  STAFF: {
    trainer: 'trainer1@gmail.com',
    author: 'author1@gmail.com',
    reviewer: 'reviewer1@gmail.com',
    coordinator: 'coordinator1@gmail.com',
  },
  ADMIN_EMAIL: 'admin1@gmail.com',
  // One password per account: the role's name with a capital letter, then 1123@ (admin1@gmail.com has Admin1123@).
  PASSWORDS: {
    admin: 'Admin1123@',
    trainer: 'Trainer1123@',
    author: 'Author1123@',
    reviewer: 'Reviewer1123@',
    coordinator: 'Coordinator1123@',
  },
};
