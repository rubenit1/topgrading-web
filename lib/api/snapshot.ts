import { api } from './client';

/** Mirrors `Topgrading.Api/DTOs/Snapshot`. Dates arrive as `yyyy-MM-dd`. */
export type SnapshotHeader = {
  applicationId: number;
  vacancyId: number;
  clientId: number;
  candidateName: string;
  clientName: string;
  positionName: string;
  statusCode: string;
  statusName: string;
  submittedAt: string | null;
  competencyAverage: number | null;
  examScore: number | null;
  decisionReason: string | null;
  decidedAt: string | null;
};

export type TimelineAxis = { from: string; to: string; years: number[] };

export type SalaryAxis = { min: number; max: number; step: number; ticks: number[] };

export type Company = { letter: string; name: string };

export type SnapshotBlock = {
  jobId: number;
  positionNumber: number;
  companyLetter: string;
  companyName: string;
  positionName: string;
  startDate: string;
  /** Already resolved: the real end, or the generation date if still employed. */
  endDate: string;
  isCurrent: boolean;
  monthlySalary: number;
  months: number;
  leavingReasonCode: string;
  leavingReasonLabel: string;
  supervisorRatingCode: string;
  supervisorRatingLabel: string;
  ratingColorHex: string;
};

export type EmploymentGap = { from: string; to: string; months: number };

export type SnapshotFlag = { code: string; name: string; detail: string | null };

export type Snapshot = {
  header: SnapshotHeader;
  generatedOn: string;
  timeline: TimelineAxis;
  salary: SalaryAxis;
  companies: Company[];
  blocks: SnapshotBlock[];
  gaps: EmploymentGap[];
  flags: SnapshotFlag[];
};

export type SnapshotComparison = {
  generatedOn: string;
  timeline: TimelineAxis;
  salary: SalaryAxis;
  snapshots: Snapshot[];
};

/** One entry of a reference list: `extra` carries the colour for SUPERVISOR_RATING. */
export type CatalogItem = { code: string; name: string; extra: string | null; sortOrder: number | null };

export const snapshotKeys = {
  one: (applicationId: number) => ['snapshot', applicationId] as const,
  comparison: (ids: number[]) => ['snapshot', 'compare', ids.join(',')] as const,
  catalog: (name: string) => ['catalog', name] as const,
};

export const getSnapshot = (applicationId: number) =>
  api.get<Snapshot>(`/snapshot/${applicationId}`);

export const getComparison = (ids: number[]) =>
  api.get<SnapshotComparison>(`/snapshot/compare?ids=${ids.join(',')}`);

export const getCatalog = (name: string) => api.get<CatalogItem[]>(`/catalog/${name}`);
