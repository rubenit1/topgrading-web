/**
 * Validación del CUI, el número de 13 dígitos impreso en el DPI.
 *
 * Trece dígitos se reparten así:
 *
 *     8 correlativo · 1 verificador · 2 departamento · 2 municipio
 *     └──────────────────────────┘   └────────────────────────────┘
 *      lo cubre el dígito verificador  esto NO lo cubre: va aparte
 *
 * Se valida porque el DPI es la identidad del candidato entre procesos: es lo que reconoce a
 * alguien que ya pasó por otra vacante. Un dígito mal tecleado no da error, da una persona nueva
 * — y su historial anterior deja de existir para la reclutadora.
 *
 * Algoritmo tomado del validador del Ministerio de Finanzas de Guatemala
 * (github.com/minfingt/validators, `CuiValidator.cs`), que es la referencia de facto.
 */

/**
 * Municipios por departamento, del 01 (Guatemala) al 22 (Jutiapa).
 *
 * Esta es la parte frágil del validador y la única que puede envejecer: el país crea municipios
 * cada tantos años y esta lista es una foto. El resto —los 22 departamentos y la aritmética del
 * verificador— no cambia. Si algún día un DPI legítimo se rechaza, empezar por acá: el mensaje de
 * `municipality` está separado justamente para que se note en el reporte.
 */
const MUNICIPALITIES_PER_DEPARTMENT = [
  17, 8, 16, 16, 13, 14, 19, 8, 24, 21, 9, 30, 32, 21, 8, 17, 14, 5, 11, 11, 7, 17,
] as const;

export type NationalIdProblem = 'format' | 'checkDigit' | 'department' | 'municipality';

/**
 * Devuelve `null` si el CUI es válido, o qué falló. Se devuelve la causa y no un booleano porque
 * "el DPI son 13 dígitos" y "revisá el DPI, algún dígito está mal" mandan a la reclutadora a mirar
 * cosas distintas.
 */
export function checkNationalId(value: string): NationalIdProblem | null {
  const digits = value.trim();

  if (!/^\d{13}$/.test(digits)) return 'format';

  const department = Number(digits.slice(9, 11));
  const municipality = Number(digits.slice(11, 13));

  if (department < 1 || department > MUNICIPALITIES_PER_DEPARTMENT.length) return 'department';
  if (municipality < 1 || municipality > MUNICIPALITIES_PER_DEPARTMENT[department - 1]) {
    return 'municipality';
  }

  // Los ocho primeros pesan 2..9; el noveno es el resto de dividir esa suma entre 11. Cuando el
  // resto da 10 no hay dígito que pueda igualarlo, así que ese correlativo simplemente no existe
  // y la comparación lo rechaza sola, sin caso especial.
  let total = 0;
  for (let i = 0; i < 8; i += 1) total += Number(digits[i]) * (i + 2);

  return total % 11 === Number(digits[8]) ? null : 'checkDigit';
}

export const isValidNationalId = (value: string): boolean => checkNationalId(value) === null;

/** Los mensajes en un solo lugar: los usa el formulario de inscripción y cualquiera que venga. */
export const NATIONAL_ID_MESSAGE: Record<NationalIdProblem, string> = {
  format: 'El DPI son 13 dígitos, sin espacios ni guiones.',
  checkDigit: 'Ese DPI no es válido. Revisá los dígitos, alguno quedó mal.',
  department: 'Ese DPI no es válido: los dos dígitos del departamento no existen.',
  municipality: 'Ese DPI no es válido: ese municipio no existe en ese departamento.',
};

/** Para `react-hook-form`: `validate: validateNationalId`. */
export function validateNationalId(value: string): string | true {
  const problem = checkNationalId(value);
  return problem === null ? true : NATIONAL_ID_MESSAGE[problem];
}
