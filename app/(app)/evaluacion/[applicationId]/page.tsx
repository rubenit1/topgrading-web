'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart3, Lock } from 'lucide-react';
import {
  evaluationKeys,
  getAnswers,
  getCulture,
  getInterviews,
  getReferenceChecks,
  getScores,
  getSummary,
  saveAnswers,
  saveCultureAnswers,
} from '@/lib/api/evaluation';
import { applicationKeys, getApplication } from '@/lib/api/application';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import { AnswerSection } from '@/components/evaluation/AnswerSection';
import { DecisionPanel } from '@/components/evaluation/DecisionPanel';
import { InterviewSection } from '@/components/evaluation/InterviewSection';
import { ScoreSheet } from '@/components/evaluation/ScoreSheet';
import { PageHeader, TableSkeleton } from '@/components/ui/Ui';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

/**
 * Where the recruiter spends most of her time: the CIDS findings, the competencies, the culture
 * questions, the exam and the decision, on one page.
 *
 * One page rather than tabs because none of this is done in order — she jumps between a job's
 * findings and a competency score while the person is still talking, and a tab that hides half
 * the work costs a click every time.
 */
export default function EvaluationPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId: raw } = use(params);
  const applicationId = Number(raw);
  const queryClient = useQueryClient();
  const can = useCan();

  const summary = useQuery({
    queryKey: evaluationKeys.summary(applicationId),
    queryFn: () => getSummary(applicationId),
    retry: false,
  });

  const application = useQuery({
    queryKey: applicationKeys.one(applicationId),
    queryFn: () => getApplication(applicationId),
    retry: false,
    // Sólo pone nombre, puesto y empresa en el encabezado: sin APPLICATION_READ queda el título.
    enabled: can(Perm.applicationRead),
  });

  const interviews = useQuery({
    queryKey: evaluationKeys.interviews(applicationId),
    queryFn: () => getInterviews(applicationId),
    enabled: summary.isSuccess,
  });
  const referenceChecks = useQuery({
    queryKey: evaluationKeys.referenceChecks(applicationId),
    queryFn: () => getReferenceChecks(applicationId),
    enabled: summary.isSuccess,
  });
  const scores = useQuery({
    queryKey: evaluationKeys.scores(applicationId),
    queryFn: () => getScores(applicationId),
    enabled: summary.isSuccess,
  });
  const answers = useQuery({
    queryKey: evaluationKeys.answers(applicationId),
    queryFn: () => getAnswers(applicationId),
    enabled: summary.isSuccess,
  });
  const culture = useQuery({
    queryKey: evaluationKeys.culture(applicationId),
    queryFn: () => getCulture(applicationId),
    enabled: summary.isSuccess,
  });

  const refreshSummary = () =>
    queryClient.invalidateQueries({ queryKey: evaluationKeys.summary(applicationId) });

  if (summary.isPending) return <TableSkeleton columns={3} rows={6} />;

  if (summary.isError) return <Unavailable error={summary.error} name={application.data?.candidateName} />;

  const data = summary.data;
  // Todo lo que se guarda acá (entrevistas, referencias, calificaciones, respuestas, examen y
  // decisión) va por un PUT/POST que pide EVALUATION_SAVE. Sin él, la evaluación se lee igual que
  // una cerrada.
  const mayEdit = can(Perm.evaluationSave);
  const editable = data.editable && mayEdit;

  return (
    <div className={styles.page}>
      <PageHeader
        title={application.data?.candidateName ?? 'Evaluación'}
        subtitle={
          application.data && (
            <>
              {application.data.positionName} · {application.data.clientName}
            </>
          )
        }
        actions={
          can(Perm.snapshotRead) && (
            <Link href={`/perfil/${applicationId}`} className={styles.snapshotLink}>
              <BarChart3 size={16} aria-hidden />
              Ver el historial
            </Link>
          )
        }
      />

      <div className={styles.metrics}>
        <Metric
          label="Competencias"
          value={`${data.competencyScored}/${data.competencyTotal}`}
        />
        <Metric
          label="Promedio"
          value={data.competencyAverage?.toFixed(2) ?? '—'}
          hint="Guía, no veredicto"
        />
        <Metric label="Examen" value={data.examScore != null ? `${data.examScore}/100` : '—'} />
      </div>

      <nav className={styles.sectionJumpNav} aria-label="Saltar a sección">
        <a href="#entrevista" className={styles.jumpLink}>
          Entrevistas
        </a>
        <a href="#competencias" className={styles.jumpLink}>
          Competencias
        </a>
        <a href="#preguntas" className={styles.jumpLink}>
          Preguntas
        </a>
        <a href="#cultura" className={styles.jumpLink}>
          Cultura
        </a>
        <a href="#decision" className={styles.jumpLink}>
          Examen y decisión
        </a>
      </nav>

      {!editable && (
        <p className={styles.locked}>
          <Lock size={16} aria-hidden />
          {data.decidedAt
            ? 'El proceso está cerrado. La evaluación quedó en solo lectura.'
            : !data.editable
              ? 'Todavía no se puede evaluar: falta que el candidato envíe su historial.'
              : 'Tu cuenta puede leer esta evaluación, pero no editarla.'}
        </p>
      )}

      {interviews.data && (
        <InterviewSection
          applicationId={applicationId}
          interviews={interviews.data}
          referenceChecks={referenceChecks.data}
          editable={editable}
        />
      )}

      {scores.data && (
        <ScoreSheet
          applicationId={applicationId}
          scores={scores.data}
          editable={editable}
          onSaved={refreshSummary}
        />
      )}

      {answers.data && (
        <AnswerSection
          id="preguntas"
          title="Preguntas por competencia"
          emptyNote="Las competencias de esta vacante todavía no tienen preguntas cargadas en el catálogo."
          answers={answers.data.map((answer) => ({
            questionId: answer.questionId,
            questionText: answer.questionText,
            group: answer.competency,
            answerText: answer.answerText,
          }))}
          editable={editable}
          save={(payload) => saveAnswers(applicationId, payload)}
        />
      )}

      {culture.data && (
        <AnswerSection
          id="cultura"
          title="Ajuste cultural"
          emptyNote="Esta vacante no definió preguntas de cultura."
          answers={culture.data.map((answer) => ({
            questionId: answer.questionId,
            questionText: answer.questionText,
            answerText: answer.answerText,
          }))}
          editable={editable}
          save={(payload) => saveCultureAnswers(applicationId, payload)}
        />
      )}

      <DecisionPanel
        applicationId={applicationId}
        summary={data}
        editable={editable}
        onChanged={refreshSummary}
      />
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={styles.metric}>
      <span className={styles.metricLabel}>{label}</span>
      <span className={styles.metricValue} data-numeric>
        {value}
      </span>
      {hint && <span className={styles.metricHint}>{hint}</span>}
    </div>
  );
}

function Unavailable({ error, name }: { error: unknown; name?: string }) {
  const code = error instanceof ApiError ? error.errorCode : ErrorCode.internal;

  if (code === ErrorCode.notSubmittedYet) {
    return (
      <div className={styles.notice}>
        <h1 className={styles.noticeTitle}>
          {name ? `${name} todavía no envía su historial` : 'Todavía no hay nada que evaluar'}
        </h1>
        <p className={styles.noticeBody}>
          La evaluación se abre cuando el formulario llega. Mientras tanto no hay respuestas sobre
          las cuales conversar.
        </p>
      </div>
    );
  }

  if (code === ErrorCode.notFound) {
    return (
      <div className={styles.notice}>
        <h1 className={styles.noticeTitle}>Esta postulación no existe</h1>
        <p className={styles.noticeBody}>Revisá el enlace.</p>
      </div>
    );
  }

  return (
    <div className={styles.notice}>
      <h1 className={styles.noticeTitle}>No se pudo cargar la evaluación</h1>
      <p className={styles.noticeBody}>Volvé a intentarlo en un momento.</p>
    </div>
  );
}
