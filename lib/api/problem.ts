/**
 * Every error from the API arrives as RFC 9457 `application/problem+json` carrying an
 * `errorCode` extension member. The UI decides on that number and never on the message text:
 * the text is written for a human and will be reworded; the code is the contract.
 *
 * Mirrors `Topgrading.Api/Helpers/ErrorCode.cs`. A code that is not there does not exist.
 */
export const ErrorCode = {
  invalidPayload: 40001,
  invalidDates: 40002,
  invalidResetToken: 40003,
  weakPassword: 40004,

  invalidCredentials: 40101,
  invalidRefreshToken: 40102,

  passwordChangeRequired: 40301,
  targetNotCandidate: 40302,

  notFound: 40401,

  duplicate: 40901,
  applicationFrozen: 40902,
  notSubmittedYet: 40903,
  decisionClosed: 40904,

  /**
   * Partidos de `duplicate`: el registro toma DPI y correo, y con un solo código la pantalla sólo
   * podía decir "el DPI o el correo ya existe" y dejar a la reclutadora adivinar cuál corregir.
   */
  duplicateNationalId: 40905,
  duplicateEmail: 40906,

  /**
   * Un cajón: cubre más de diez reglas distintas, así que **no se puede derivar de él una causa
   * concreta**. Un mensaje que afirme una la está inventando; o se nombran todas las posibles, o
   * la regla se parte en su propio código, como se hizo con los dos de abajo.
   */
  businessRule: 42201,
  vacancyClosed: 42202,
  targetAccountDeactivated: 42203,
  /**
   * Partido de `businessRule`: el wizard pone este junto a las fechas del empleo que choca, cosa
   * que no podía hacer con el mismo código que un jefe sin teléfono.
   */
  jobDatesOverlap: 42204,

  resendRateLimited: 42901,

  internal: 50001,
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

export class ApiError extends Error {
  readonly status: number;
  readonly errorCode: number;
  readonly title: string;
  readonly detail?: string;

  constructor(status: number, errorCode: number, title: string, detail?: string) {
    super(detail || title);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
    this.title = title;
    this.detail = detail;
  }

  is(code: number): boolean {
    return this.errorCode === code;
  }
}

type ProblemBody = {
  status?: number;
  title?: string;
  detail?: string;
  errorCode?: number;
};

/**
 * Builds the error even when the body is not problem+json — a proxy timeout or a crash before
 * the handler runs answers HTML, and a UI that assumed JSON would throw a parse error on top of
 * the real failure and hide it.
 */
export async function toApiError(response: Response): Promise<ApiError> {
  let body: ProblemBody | null = null;

  try {
    const text = await response.text();
    body = text ? (JSON.parse(text) as ProblemBody) : null;
  } catch {
    body = null;
  }

  return new ApiError(
    response.status,
    body?.errorCode ?? response.status * 100 + 1,
    body?.title ?? response.statusText ?? 'Error',
    body?.detail,
  );
}
