#!/usr/bin/env node
/**
 * Silent screen recording of the REAL local NEBRIQO apps (ports 13000 / 13001).
 * Not an AI-generated video — Playwright records Chromium rendering the live UI.
 *
 *   node scripts/record-client-demo.mjs
 *
 * Output: Desktop/NEBRIQO-local-demo-YYYY-MM-DD.webm (also copied to .mp4 if ffmpeg works)
 */
import { chromium } from 'playwright';
import { mkdirSync, renameSync, existsSync, copyFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { execFileSync } from 'child_process';

const STUDENT = 'http://127.0.0.1:13000';
const STAFF = 'http://127.0.0.1:13001';
const HEALTH = 'http://127.0.0.1:18080/health/services';
const ADMIN = { email: 'admin@apti.local', password: 'change-me-Admin1' };
const STAFF_PW = 'Trainer123@';
const MOBILE = '9000000001';
const pause = (ms = 2500) => new Promise((r) => setTimeout(r, ms));

async function clickText(page, text, timeout = 8000) {
  const loc = page.getByRole('button', { name: text }).or(page.getByRole('link', { name: text })).or(page.getByText(text, { exact: true }));
  await loc.first().click({ timeout }).catch(() => {});
}

async function safeGoto(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pause(2000);
}

async function staffLogin(page, email, password) {
  await safeGoto(page, `${STAFF}/staff-login`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await pause(800);
  await page.getByRole('button', { name: /sign in/i }).click();
  await page.waitForURL(/\/app/, { timeout: 20000 }).catch(() => {});
  await pause(2500);
}

async function staffSignOut(page) {
  const menu = page.getByRole('button', { name: /account menu|account|A\b/i }).first();
  if (await menu.isVisible().catch(() => false)) {
    await menu.click().catch(() => {});
    await pause(600);
    await clickText(page, 'Sign out');
    await pause(1500);
  }
  await safeGoto(page, `${STAFF}/staff-login`);
}

async function visitStaffPaths(page, paths) {
  for (const p of paths) {
    await safeGoto(page, `${STAFF}${p}`);
    await page.mouse.wheel(0, 300);
    await pause(2200);
  }
}

async function studentOtpLogin(page) {
  await safeGoto(page, `${STUDENT}/signin`);
  // Prefer tel / mobile field
  const tel = page.locator('input[type="tel"], input[name*="mobile" i], input[placeholder*="mobile" i], input[placeholder*="phone" i]').first();
  if (await tel.count()) await tel.fill(MOBILE);
  else {
    // Some UIs use a general destination field
    const dest = page.locator('input').first();
    await dest.fill(MOBILE);
  }
  await pause(800);
  await clickText(page, 'Send code');
  await clickText(page, 'Get code');
  await clickText(page, 'Continue');
  await pause(2000);

  let code = null;
  for (let i = 0; i < 8; i++) {
    const r = await fetch(`${STUDENT}/v1/dev/last-otp?destination=${MOBILE}`);
    if (r.ok) {
      const j = await r.json();
      code = j.code || j.otp || j.devOtp;
      if (code) break;
    }
    // also try +91 form
    const r2 = await fetch(`${STUDENT}/v1/dev/last-otp?destination=%2B91${MOBILE}`);
    if (r2.ok) {
      const j = await r2.json();
      code = j.code || j.otp || j.devOtp;
      if (code) break;
    }
    await pause(1000);
  }
  if (!code) throw new Error('Could not read OTP from /v1/dev/last-otp — is OTP_DEV_MODE on?');

  // Fill OTP boxes (single or multi)
  const otpInputs = page.locator('input[autocomplete="one-time-code"], input[inputmode="numeric"], input[maxlength="1"]');
  const n = await otpInputs.count();
  if (n >= 6) {
    const digits = String(code).replace(/\D/g, '').slice(0, 6);
    for (let i = 0; i < 6; i++) await otpInputs.nth(i).fill(digits[i] || '');
  } else {
    const box = page.locator('input').filter({ hasNot: page.locator('[type=tel]') }).last();
    await box.fill(String(code));
  }
  await pause(800);
  await clickText(page, 'Verify');
  await clickText(page, 'Continue');
  await clickText(page, 'Sign in');
  await pause(3500);
}

const day = new Date().toISOString().slice(0, 10);
const outDir = join(homedir(), 'Desktop', `NEBRIQO-demo-${day}`);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  headless: false,
  args: ['--window-size=1440,900'],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: outDir, size: { width: 1440, height: 900 } },
});
const page = await context.newPage();
const notes = [];

try {
  // PART 0 — health
  await safeGoto(page, HEALTH);
  await pause(3000);

  // PART A/B — student
  await safeGoto(page, STUDENT);
  await page.mouse.wheel(0, 400);
  await pause(2500);

  try {
    await studentOtpLogin(page);
  } catch (e) {
    notes.push(`Student OTP login: ${e.message}`);
    await safeGoto(page, `${STUDENT}/signin`);
    await pause(2500);
  }

  const studentPaths = [
    '/home',
    '/roadmap',
    '/learn',
    '/learn/percentages',
    '/learn/squares-cubes',
    '/learn/fractions',
    '/practice/percentages',
    '/review',
    '/drills',
    '/baseline',
    '/tests',
    '/progress',
    '/live',
    '/account',
  ];
  for (const p of studentPaths) {
    await safeGoto(page, `${STUDENT}${p}`);
    await page.mouse.wheel(0, 250);
    await pause(2000);
    if (p.startsWith('/practice/') || p === '/drills') {
      const start = page.getByRole('button', { name: /start|practise|practice|begin|go|continue/i }).first();
      if (await start.isVisible().catch(() => false)) {
        await start.click().catch(() => {});
        await pause(3000);
        const opt = page.getByRole('button').filter({ hasText: /^[A-D]\b|^Sure$|^Not sure$/ }).first();
        if (await opt.isVisible().catch(() => false)) {
          await opt.click().catch(() => {});
          await pause(2000);
        }
      }
    }
  }

  // PART C — Admin
  await staffLogin(page, ADMIN.email, ADMIN.password);
  await visitStaffPaths(page, [
    '/app',
    '/app/colleges',
    '/app/batches',
    '/app/join-codes',
    '/app/people',
    '/app/enquiries',
    '/app/audit',
    '/app/roadmap',
    '/app/settings',
    '/app/patterns',
    '/app/tests',
    '/app/results',
  ]);
  await staffSignOut(page);

  // PART D — Trainer
  await staffLogin(page, 'trainer1@gmail.com', STAFF_PW);
  await visitStaffPaths(page, [
    '/app',
    '/app/open-topics',
    '/app/live',
    '/app/tests',
    '/app/results',
  ]);
  await staffSignOut(page);

  // PART E — Author + Reviewer
  await staffLogin(page, 'author1@gmail.com', STAFF_PW);
  await visitStaffPaths(page, ['/app', '/app/items', '/app/library', '/app/import']);
  await staffSignOut(page);

  await staffLogin(page, 'reviewer1@gmail.com', STAFF_PW);
  await visitStaffPaths(page, ['/app', '/app/review', '/app/reports']);
  await staffSignOut(page);

  // PART F — Coordinator
  await staffLogin(page, 'coordinator1@gmail.com', STAFF_PW);
  await visitStaffPaths(page, ['/app']);
  await staffSignOut(page);

  // PART G — close on student home
  await safeGoto(page, STUDENT);
  await pause(3000);
} catch (e) {
  notes.push(`Fatal: ${e.stack || e.message}`);
  console.error(e);
} finally {
  const video = page.video();
  await context.close();
  await browser.close();
  if (video) {
    const raw = await video.path();
    const webm = join(outDir, `NEBRIQO-local-demo-${day}.webm`);
    try { renameSync(raw, webm); } catch { copyFileSync(raw, webm); }
    console.log('WEBМ:', webm);
    const mp4 = join(outDir, `NEBRIQO-local-demo-${day}.mp4`);
    try {
      execFileSync('ffmpeg', ['-y', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', mp4], { stdio: 'ignore' });
      console.log('MP4:', mp4);
    } catch {
      console.log('ffmpeg mp4 convert failed; use the .webm file');
    }
  }
  if (notes.length) {
    console.log('\nNOTES:');
    for (const n of notes) console.log('-', n);
  }
  console.log('\nFolder:', outDir);
}
