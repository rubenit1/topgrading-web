'use client';

import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { formKeys, type FormReview } from '@/lib/api/form';
import { ConsentStep } from './ConsentStep';
import { PhotoStep } from './PhotoStep';
import { EducationStep } from './EducationStep';
import { JobStep } from './JobStep';
import { ReviewStep } from './ReviewStep';
import styles from './Wizard.module.css';

const MAX_JOBS = 5;

type Step =
  | { kind: 'consent' }
  | { kind: 'photo' }
  | { kind: 'education' }
  | { kind: 'job'; sortOrder: number }
  | { kind: 'review' };

/**
 * Order matters more than it looks. Consent comes first because the jobs pages ask for a former
 * supervisor's name and phone number, and asking a person for someone else's contact details
 * before saying what will be done with them is the wrong way round.
 */
function buildSteps(jobCount: number): Step[] {
  const jobs = Array.from({ length: Math.max(jobCount, 1) }, (_, index) => ({
    kind: 'job' as const,
    sortOrder: index + 1,
  }));

  return [{ kind: 'consent' }, { kind: 'photo' }, { kind: 'education' }, ...jobs, { kind: 'review' }];
}

export function WizardShell({
  applicationId,
  review,
  positionName,
  clientName,
}: {
  applicationId: number;
  review: FormReview;
  positionName?: string;
  clientName?: string;
}) {
  const queryClient = useQueryClient();
  const [jobSlots, setJobSlots] = useState(() => Math.max(review.jobs.length, 1));
  const [index, setIndex] = useState(() => (review.consentGiven && review.termsAccepted ? 1 : 0));

  const steps = useMemo(() => buildSteps(jobSlots), [jobSlots]);
  const step = steps[Math.min(index, steps.length - 1)];

  const refresh = () => queryClient.invalidateQueries({ queryKey: formKeys.review(applicationId) });

  const goNext = () => setIndex((current) => Math.min(current + 1, steps.length - 1));
  const goBack = () => setIndex((current) => Math.max(current - 1, 0));

  function addJob() {
    if (jobSlots >= MAX_JOBS) return;

    setJobSlots((current) => current + 1);
    // The new slot lands right before the review, which is where the next step already points.
    setIndex(steps.length - 1);
  }

  return (
    <div className={styles.wizard}>
      <header className={styles.header}>
        <p className={styles.brand}>Assertive Selection</p>
        {positionName && (
          <p className={styles.process}>
            {positionName}
            {clientName && <span className={styles.company}> · {clientName}</span>}
          </p>
        )}
      </header>

      <Progress steps={steps} index={index} />

      <main className={styles.main}>
        {step.kind === 'consent' && (
          <ConsentStep
            applicationId={applicationId}
            accepted={review.consentGiven}
            termsAccepted={review.termsAccepted}
            termsVersion={review.termsVersion}
            onDone={() => {
              refresh();
              goNext();
            }}
          />
        )}

        {step.kind === 'photo' && (
          <PhotoStep
            applicationId={applicationId}
            hasPhoto={review.hasPhoto}
            photoUrl={review.photoUrl}
            onSaved={refresh}
            onBack={goBack}
            onNext={goNext}
          />
        )}

        {step.kind === 'education' && (
          <EducationStep
            applicationId={applicationId}
            education={review.education}
            onSaved={refresh}
            onBack={goBack}
            onNext={goNext}
          />
        )}

        {step.kind === 'job' && (
          <JobStep
            key={step.sortOrder}
            applicationId={applicationId}
            sortOrder={step.sortOrder}
            total={jobSlots}
            job={review.jobs.find((job) => job.sortOrder === step.sortOrder)}
            history={review.jobs}
            onSaved={refresh}
            onBack={goBack}
            onNext={goNext}
          />
        )}

        {step.kind === 'review' && (
          <ReviewStep
            applicationId={applicationId}
            review={review}
            canAddJob={jobSlots < MAX_JOBS}
            onSaved={refresh}
            onAddJob={addJob}
            onEditStep={(target) => {
              const position = steps.findIndex((candidate) =>
                target.kind === 'job'
                  ? candidate.kind === 'job' && candidate.sortOrder === target.sortOrder
                  : candidate.kind === target.kind,
              );
              if (position >= 0) setIndex(position);
            }}
            onBack={goBack}
          />
        )}
      </main>
    </div>
  );
}

/**
 * Where they are and how much is left. A long form with no visible end is the one people abandon,
 * and this one is filled standing up on a phone.
 */
function Progress({ steps, index }: { steps: Step[]; index: number }) {
  const percent = Math.round(((index + 1) / steps.length) * 100);

  return (
    <div className={styles.progress}>
      <div
        className={styles.progressTrack}
        role="progressbar"
        aria-valuenow={index + 1}
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-label={`Paso ${index + 1} de ${steps.length}`}
      >
        <div className={styles.progressFill} style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
      <p className={styles.progressLabel}>
        Paso {index + 1} de {steps.length}
      </p>
    </div>
  );
}

export type { Step };
