import { describe, test, expect } from 'vitest';
import { checkNationalId, isValidNationalId, validateNationalId } from './nationalId';

/**
 * Los verificadores de estos CUI están calculados a mano, no con la función que se prueba:
 *
 *   16090100 → 1·2 + 6·3 + 0·4 + 9·5 + 0·6 + 1·7 + 0·8 + 0·9 = 72;  72 mod 11 = 6
 *   20031412 → 2·2 + 0·3 + 0·4 + 3·5 + 1·6 + 4·7 + 1·8 + 2·9 = 79;  79 mod 11 = 2
 *
 * Verificar con la propia función deja pasar cualquier error que afecte por igual al cálculo y a
 * la comprobación.
 */
const VALID_GUATEMALA = '1609010060101'; // dep. 01 Guatemala, mun. 01
const VALID_HUEHUE = '2003141221332'; // dep. 13 Huehuetenango, mun. 32 (el último que tiene)

describe('checkNationalId', () => {
  test('acepta un CUI bien formado', () => {
    expect(checkNationalId(VALID_GUATEMALA)).toBeNull();
    expect(checkNationalId(VALID_HUEHUE)).toBeNull();
    expect(isValidNationalId(VALID_GUATEMALA)).toBe(true);
  });

  test('ignora espacios alrededor', () => {
    expect(checkNationalId(`  ${VALID_GUATEMALA}  `)).toBeNull();
  });

  test('rechaza lo que no son 13 dígitos', () => {
    for (const value of ['', '123', '12345678901234', '160901006010a', '1609-0100-60101']) {
      expect(checkNationalId(value)).toBe('format');
    }
  });

  test('rechaza un dígito verificador que no corresponde', () => {
    // El mismo CUI válido con el verificador movido en uno.
    expect(checkNationalId('1609010070101')).toBe('checkDigit');
  });

  test('un correlativo cuyo resto es 10 no puede existir', () => {
    // 00000006 → 6·9 = 54; 54 mod 11 = 10, y ningún dígito vale 10. RENAP no emite estos.
    for (let digit = 0; digit <= 9; digit += 1) {
      expect(checkNationalId(`00000006${digit}0101`)).toBe('checkDigit');
    }
  });

  test('rechaza departamentos fuera de 1..22', () => {
    expect(checkNationalId('1609010060001')).toBe('department');
    expect(checkNationalId('1609010062301')).toBe('department');
  });

  test('rechaza un municipio que ese departamento no tiene', () => {
    // Izabal (18) tiene 5 municipios.
    expect(checkNationalId('1609010061806')).toBe('municipality');
    expect(checkNationalId('1609010060100')).toBe('municipality');
  });

  /**
   * La matriz de municipios es la única parte del validador que puede envejecer, y sin esto no
   * tenía una sola aserción: se le podía cambiar un número y los diez tests seguían verdes
   * (comprobado rompiéndola a propósito). Las cuentas salen del validador del Ministerio de
   * Finanzas, no de nuestro propio archivo, así que un error de transcripción se ve acá.
   *
   * El verificador no depende de estos cuatro dígitos, así que todos reusan el correlativo
   * `160901006` y sólo cambian departamento y municipio.
   */
  test('fija el último municipio de los departamentos de referencia', () => {
    const boundaries: [name: string, department: string, last: string, past: string][] = [
      ['Guatemala', '01', '17', '18'],
      ['Escuintla', '05', '13', '14'],
      ['Izabal', '18', '05', '06'],
      ['Jutiapa', '22', '17', '18'],
    ];

    for (const [name, department, last, past] of boundaries) {
      expect(checkNationalId(`160901006${department}${last}`), `${name}: ${last}`).toBeNull();
      expect(checkNationalId(`160901006${department}${past}`), `${name}: ${past}`).toBe(
        'municipality',
      );
    }
  });

  test('el departamento se revisa antes que el municipio', () => {
    // Con ambos mal, la causa que se reporta es la de más afuera.
    expect(checkNationalId('1609010069999')).toBe('department');
  });
});

describe('validateNationalId', () => {
  test('devuelve true cuando el CUI sirve', () => {
    expect(validateNationalId(VALID_GUATEMALA)).toBe(true);
  });

  test('devuelve un mensaje distinto según la causa', () => {
    const format = validateNationalId('123');
    const check = validateNationalId('1609010070101');

    expect(format).not.toBe(true);
    expect(check).not.toBe(true);
    expect(format).not.toBe(check);
  });
});
