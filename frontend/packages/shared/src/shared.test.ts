import { describe, expect, it } from 'vitest';
import { joinCodeKey, ageOn, maskMobile, normaliseJoinCode, normaliseMobile, weekStartIST, hoursHint, normaliseEmail, maskEmail } from './index';

describe('mobile numbers', () => {
  it('accepts common ways of typing a number', () => {
    for (const s of ['9848012345', '+91 98480 12345', '098480-12345', '919848012345']) expect(normaliseMobile(s)).toBe('+919848012345');
  });
  it('rejects numbers that cannot be Indian mobiles', () => {
    for (const s of ['12345', '5848012345', '98480123456']) expect(normaliseMobile(s)).toBeNull();
  });
  it('masks as learners see it', () => expect(maskMobile('+919848012345')).toBe('98480 •• 345'));
});

describe('email', () => {
  it('normalises and masks', () => {
    expect(normaliseEmail(' Ananya.Rao@Gmail.com ')).toBe('ananya.rao@gmail.com');
    expect(normaliseEmail('not-an-email')).toBeNull();
    expect(maskEmail('ananya.rao@gmail.com')).toBe('an••••@gmail.com');
  });
});

describe('join codes', () => {
  it('forgives case and missing dashes', () => {
    expect(normaliseJoinCode('neb-vja-27b')).toBe('NEB-VJA-27B');
    expect(normaliseJoinCode(' NEB VJA 27B ')).toBe('NEB-VJA-27B');
    expect(joinCodeKey('neb-apsm-01')).toBe('NEBAPSM01');
  });
});

describe('dates', () => {
  it('works out age on a given day', () => {
    expect(ageOn(new Date('2009-12-08'), new Date('2026-12-07'))).toBe(16);
    expect(ageOn(new Date('2008-12-07'), new Date('2026-12-07'))).toBe(18);
    expect(ageOn(new Date('2008-12-08'), new Date('2026-12-07'))).toBe(17);
  });
  it('finds Monday in India time', () => {
    // Sunday 6 Dec 2026, 23:00 IST is still in the week starting Monday 30 Nov
    expect(weekStartIST(new Date('2026-12-06T17:30:00Z')).toISOString()).toBe('2026-11-29T18:30:00.000Z');
    // Monday 7 Dec 2026 00:30 IST starts a new week
    expect(weekStartIST(new Date('2026-12-06T19:00:00Z')).toISOString()).toBe('2026-12-06T18:30:00.000Z');
  });
  it('explains hours a week in daily minutes', () => expect(hoursHint(5)).toBe('About 60 minutes a day on 5 days. You can change this any time.'));
});
