'use client';
import { useState } from 'react';
import { CATEGORY_LABEL, LEARNER_CATEGORIES, type LearnerCategory } from '@nebriqo/shared';
import { Journey } from './Journey';
import { ButtonLink, cls } from './ui';

const AS: Record<LearnerCategory, string> = { school: 'a school learner', college: 'a college learner', graduate: 'a graduate or job seeker', competitive: 'a competitive exam learner' };

/** "I am" choice on the public home. The choice is carried into joining so the learner is not asked twice. */
export function HeroPath() {
  const [cat, setCat] = useState<LearnerCategory>('college');
  return (
    <div className="flex flex-col gap-5">
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 p-0 text-sm font-semibold text-[#E2E8F0]">I am</legend>
        <div className="flex flex-wrap gap-2">
          {LEARNER_CATEGORIES.map((c) => (
            <label key={c} className={cls('inline-flex min-h-11 cursor-pointer items-center rounded-full border-[1.5px] px-4 text-[15px] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-violet-soft', cat === c ? 'border-white bg-white font-semibold text-violet' : 'border-[#64748B] text-white')}>
              <input type="radio" name="category" value={c} checked={cat === c} onChange={() => setCat(c)} className="sr-only" />
              {CATEGORY_LABEL[c]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="rounded-2xl border border-[#2A3460] bg-cosmos-2 p-4">
        <p className="m-0 mb-3 text-sm text-[#CBD5E1]">Your path on NEBRIQO, as {AS[cat]}</p>
        <Journey at={0} dark />
      </div>
      <div className="flex flex-col gap-2">
        <ButtonLink href={`/join?category=${cat}`} variant="on-dark" className="w-full sm:w-fit">Start step 1: choose your goal</ButtonLink>
        <p className="m-0 text-sm text-[#CBD5E1]">Free. About 2 minutes to set up, then a 58-minute baseline when you are ready.</p>
      </div>
    </div>
  );
}
