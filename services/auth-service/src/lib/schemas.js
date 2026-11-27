const { z } = require('zod');

// '' is treated as "not provided"
const blankToUndef = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
const blankToNull = (v) => (v === undefined ? undefined : typeof v === 'string' && v.trim() === '' ? null : v);

const email = z.string().trim().toLowerCase().email('Invalid email').max(254);
const phone = z.string().trim().regex(/^\+?[0-9\s-]{7,15}$/, 'Invalid phone number');
const name = z.string().trim().min(1).max(200);
const roll = z.string().trim().min(1, 'Roll number is required').max(50).transform((s) => s.toUpperCase());
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const optional = (s) => z.preprocess(blankToUndef, s.optional());
const clearable = (s) => z.preprocess(blankToNull, s.nullable().optional()); // undefined = keep, ''/null = clear

// Indian mobile: accepts 98480 12345, +91 98480 12345, 098480... ; stored as +91XXXXXXXXXX
const mobile = z.string().trim().transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, '')).pipe(
  z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number')).transform((v) => `+91${v}`);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date').refine((v) => !Number.isNaN(Date.parse(v)), 'Use a valid date');
const otpCode = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code');
const segment = z.enum(['school', 'college', 'graduate', 'competitive']);

// Email domains a college uses, e.g. "campus.edu" (a leading @ is fine). Stored lowercase, without duplicates.
const domains = z.array(z.string().trim().toLowerCase().transform((d) => d.replace(/^@/, '')).pipe(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, 'Enter a domain like campus.edu'))).max(10).transform((a) => [...new Set(a)]);

const page = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

module.exports = {
  password, mobile,

  otpSend: z.object({ channel: z.enum(['mobile', 'email']), target: z.string().trim().min(3) }),
  otpVerify: z.object({ channel: z.enum(['mobile', 'email']), target: z.string().trim().min(3), code: otpCode }),
  joinCheck: z.object({ code: z.string().trim().min(3).max(40).transform((v) => v.toUpperCase()), registrationNumber: optional(roll) }),
  learnerRegister: z.object({
    signupToken: z.string().min(10),
    fullName: name,
    dob: isoDate,
    segment,
    goal: z.string().trim().min(1).max(100),
    examDate: optional(isoDate),
    hoursPerWeek: z.coerce.number().int().min(1).max(60),
    email: optional(email),
    joinCode: optional(z.string().trim().max(40).transform((v) => v.toUpperCase())),
    registrationNumber: optional(roll),
    guardianMobile: optional(mobile),
  }),
  addJoinCode: z.object({
    joinCode: z.string().trim().min(3).max(40).transform((v) => v.toUpperCase()),
    registrationNumber: optional(roll),
  }),
  guardianNumber: z.object({ guardianMobile: optional(mobile) }),
  guardianRespond: z.object({ agree: z.boolean(), confirmAdult: z.boolean().optional(), code: optional(otpCode) }),
  guardianWithdraw: z.object({ code: otpCode }),
  enquiry: z.object({
    name, organisation: z.string().trim().min(2).max(200), mobile,
    learners: optional(z.string().trim().max(100)), message: optional(z.string().trim().max(2000)),
  }),
  batch: z.object({
    name, code: optional(z.string().trim().max(30)),
    programmeWeeks: z.coerce.number().int().refine((n) => [6, 8, 12, 16].includes(n), 'Choose 6, 8, 12 or 16 weeks').default(12),
    hoursPerWeek: z.coerce.number().min(1).max(40).default(6),
    startsOn: optional(isoDate), endsOn: optional(isoDate), active: z.boolean().default(true),
  }),
  batchPatch: z.object({
    name: name.optional(), code: clearable(z.string().trim().max(30)),
    programmeWeeks: z.coerce.number().int().refine((n) => [6, 8, 12, 16].includes(n), 'Choose 6, 8, 12 or 16 weeks').optional(),
    hoursPerWeek: z.coerce.number().min(1).max(40).optional(),
    startsOn: clearable(isoDate), endsOn: clearable(isoDate), active: z.boolean().optional(),
  }),
  batchTrainer: z.object({ userId: z.string().uuid() }),
  batchStudents: z.object({ studentIds: z.array(z.string().uuid()).min(1).max(500) }),
  joinCodeAdmin: z.object({
    batchId: optional(z.string().uuid()),
    code: optional(z.string().trim().min(3).max(40).transform((v) => v.toUpperCase())),
    label: name, programme: optional(z.string().trim().max(200)),
    collegeId: optional(z.string().uuid()), branchId: optional(z.string().uuid()),
    validUntil: optional(isoDate), capacity: optional(z.coerce.number().int().min(1)),
    requiresRegistration: z.boolean().default(false),
    goalSegment: optional(segment), goalName: optional(z.string().trim().max(100)),
    active: z.boolean().default(true),
  }),
  joinCodePatch: z.object({
    label: name.optional(), programme: clearable(z.string().trim().max(200)),
    validUntil: clearable(isoDate), capacity: clearable(z.coerce.number().int().min(1)),
    requiresRegistration: z.boolean().optional(), active: z.boolean().optional(),
  }),

  login: z
    .object({
      email: optional(email),
      collegeId: optional(z.string().uuid()),
      rollNumber: optional(roll),
      password: z.string().min(1, 'Password is required'),
    })
    .refine((v) => v.email || (v.collegeId && v.rollNumber), {
      message: 'Provide email, or collegeId + rollNumber (students)',
      path: ['email'],
    }),

  signup: z.object({
    collegeId: z.string().uuid('Select a college'),
    branchId: z.string().uuid('Select a branch'),
    rollNumber: roll,
    fullName: name,
    email: optional(email),
    phone: optional(phone),
    password,
  }),

  refresh: z.object({ refreshToken: z.string().min(10) }),
  changePassword: z.object({ currentPassword: z.string().min(1), newPassword: password }),

  college: z.object({ name: name, code: optional(z.string().trim().max(30)), emailDomains: domains.optional() }),
  collegePatch: z.object({ name: name.optional(), code: clearable(z.string().trim().max(30)), emailDomains: domains.optional() }),
  branch: z.object({ name: name, code: optional(z.string().trim().max(30)) }),
  branchPatch: z.object({ name: name.optional(), code: clearable(z.string().trim().max(30)) }),

  student: z.object({
    rollNumber: roll,
    fullName: optional(name),
    email: optional(email),
    phone: optional(phone),
  }),
  studentPatch: z.object({
    rollNumber: roll.optional(),
    branchId: z.string().uuid().optional(),
    fullName: clearable(name),
    email: clearable(email),
    phone: clearable(phone),
  }),
  studentList: z.object({
    ...page,
    search: optional(z.string().trim().max(100)),
    registered: optional(z.enum(['true', 'false'])),
  }),

  staff: z.object({
    role: z.string().trim().min(1),
    fullName: name,
    email,
    phone: optional(phone),
    password: optional(password),
  }),
  userPatch: z.object({
    fullName: name.optional(),
    email: email.optional(),
    phone: clearable(phone),
    status: z.enum(['active', 'disabled']).optional(),
    role: z.string().trim().min(1).optional(),
  }),
  userList: z.object({
    ...page,
    role: optional(z.string().trim()),
    status: optional(z.enum(['active', 'disabled'])),
    search: optional(z.string().trim().max(100)),
  }),
  resetPassword: z.object({ password: optional(password) }),
};

// Normalises the target of an OTP: mobile -> +91XXXXXXXXXX, email -> lowercase.
module.exports.normalizeTarget = (channel, target) => (channel === 'mobile' ? mobile : email).parse(target);
