import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MAX_FILAS_CARGA_CSV,
  calcularFactoresProporcionales,
  calcularSumaFactores8a16,
  combinarCalificacionesEfectivas,
  construirRutaStorageCSV,
  detectarFormulaMaliciosa,
  esFactorCero,
  esquemaRegistroManual,
  evaluarSumaFactores8a16EnVivo,
  filtrarCalificaciones,
  formatearDecimalTributario,
  generarContenidoPlantillaCSV,
  parsearYValidarCSV,
  sanearCeldaCSV,
  sanearNombreArchivoStorage,
  validarSumaFactores8a16,
  validarYEnriquecerFilasCSV,
} from '../validadorTributario.js';

const ENCABEZADO_CSV_VALIDO =
  'nemonico,ejercicio_comercial,secuencia_evento,fecha_pago,monto_reajustado,factor_08,factor_09,factor_10,factor_11,factor_12,factor_13,factor_14,factor_15,factor_16,observacion';

describe('Motor Tributario y Validador CSV — Matriz QA (CP-01 a CP-06)', () => {
  it('CP-01: calcula factores proporcionales con exactitud de 8 decimales usando Decimal.js (sin error IEEE-754)', () => {
    const factores = calcularFactoresProporcionales(
      {
        factor_08: '100',
        factor_09: '200',
        factor_10: '300',
      },
      '300'
    );

    expect(factores).toEqual({
      factor_08: '0.33333333',
      factor_09: '0.66666667',
      factor_10: '1.00000000',
    });

    // Caso clásico donde IEEE-754 nativo produce 0.30000000000000004
    const factoresIeee = calcularFactoresProporcionales(
      {
        factor_08: '0.1',
        factor_09: '0.2',
      },
      '1'
    );
    expect(factoresIeee.factor_08).toBe('0.10000000');
    expect(factoresIeee.factor_09).toBe('0.20000000');
    expect(calcularSumaFactores8a16(factoresIeee)).toBe('0.30000000');
  });

  it('CP-02: aprueba la suma de factores 8 al 16 cuando es exactamente igual a 1.00000000', () => {
    const factoresLimiteExacto = {
      factor_08: '0.25000000',
      factor_09: '0.25000000',
      factor_10: '0.10000000',
      factor_11: '0.10000000',
      factor_12: '0.10000000',
      factor_13: '0.05000000',
      factor_14: '0.05000000',
      factor_15: '0.05000000',
      factor_16: '0.05000000',
    };

    expect(calcularSumaFactores8a16(factoresLimiteExacto)).toBe('1.00000000');
    expect(validarSumaFactores8a16(factoresLimiteExacto)).toBe(true);
  });

  it('CP-03: rechaza la suma de factores 8 al 16 cuando alcanza 1.00000001', () => {
    const factoresExcedidos = {
      factor_08: '0.25000000',
      factor_09: '0.25000000',
      factor_10: '0.10000000',
      factor_11: '0.10000000',
      factor_12: '0.10000000',
      factor_13: '0.05000000',
      factor_14: '0.05000000',
      factor_15: '0.05000000',
      factor_16: '0.05000001',
    };

    expect(calcularSumaFactores8a16(factoresExcedidos)).toBe('1.00000001');
    expect(validarSumaFactores8a16(factoresExcedidos)).toBe(false);
  });

  it('CP-04: rechaza fórmulas maliciosas o texto no numérico en factores CSV y sanea celdas de texto', () => {
    expect(detectarFormulaMaliciosa('=CMD()')).toBe(true);
    expect(detectarFormulaMaliciosa('+SUM(A1:A2)')).toBe(true);
    expect(detectarFormulaMaliciosa('@hack')).toBe(true);
    expect(detectarFormulaMaliciosa('SQM-B')).toBe(false);

    expect(sanearCeldaCSV('=CMD()')).toBe("'=CMD()");
    expect(sanearCeldaCSV('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
    expect(sanearCeldaCSV('@hack')).toBe("'@hack");
    expect(sanearCeldaCSV('Dividendo ordinario')).toBe('Dividendo ordinario');

    const csvMixto = [
      ENCABEZADO_CSV_VALIDO,
      'SQM-B,2025,1,2025-05-15,1500.00000000,0.50000000,0.50000000,0,0,0,0,0,0,0,=CMD()',
      'CHILE,2025,1,2025-05-15,1000.00000000,=CMD(),0,0,0,0,0,0,0,0,Nota',
      'FALABELLA,2025,1,2025-05-15,1000.00000000,+SUM(1;2),0,0,0,0,0,0,0,0,Nota',
      'COPEC,2025,1,2025-05-15,1000.00000000,@hack,0,0,0,0,0,0,0,0,Nota',
      'ENELCHILE,2025,1,2025-05-15,1000.00000000,texto_invalido,0,0,0,0,0,0,0,0,Nota',
    ].join('\n');

    const resultado = parsearYValidarCSV(csvMixto);

    expect(resultado.errorEstructural).toBeNull();
    expect(resultado.totalFilas).toBe(5);
    expect(resultado.validos).toHaveLength(1);
    expect(resultado.validos[0].nemonico).toBe('SQM-B');
    // Celda de texto con fórmula neutralizada correctamente
    expect(resultado.validos[0].observacion).toBe("'=CMD()");

    // Las 4 filas con fórmulas o texto no numérico en factor_08 deben rechazarse
    expect(resultado.errores).toHaveLength(4);
    expect(resultado.errores.map((e) => e.fila)).toEqual([3, 4, 5, 6]);
    expect(resultado.errores.every((e) => e.columna === 'factor_08')).toBe(true);
  });

  it('CP-05: detecta error estructural ante columnas faltantes o separador inválido en CSV', () => {
    const csvColumnasFaltantes = [
      'nemonico,ejercicio_comercial,fecha_pago,factor_08',
      'SQM-B,2025,2025-05-15,0.50000000',
    ].join('\n');

    const resFaltantes = parsearYValidarCSV(csvColumnasFaltantes);
    expect(resFaltantes.errorEstructural).toBeTruthy();
    expect(resFaltantes.errorEstructural).toContain('Faltan columnas obligatorias');
    expect(resFaltantes.errorEstructural).toContain('secuencia_evento');
    expect(resFaltantes.validos).toHaveLength(0);

    const csvSeparadorInvalido = [
      ENCABEZADO_CSV_VALIDO.replaceAll(',', ';'),
      'SQM-B;2025;1;2025-05-15;1500;0.5;0.5;0;0;0;0;0;0;0;OK',
    ].join('\n');

    const resSeparador = parsearYValidarCSV(csvSeparadorInvalido);
    expect(resSeparador.errorEstructural).toBeTruthy();
    expect(resSeparador.errorEstructural).toContain('Separador inválido');
    expect(resSeparador.validos).toHaveLength(0);
  });

  it('CP-06: aplica prevalencia de ajuste particular vigente sobre registro oficial sin mutar los objetos oficiales', () => {
    const oficialBase = Object.freeze({
      calif_oficial_id: 'of-001',
      instrumento_id: 'inst-sqm',
      ejercicio_comercial: 2025,
      secuencia_evento: 1,
      fecha_pago: '2025-05-15',
      monto_reajustado: '1000.00000000',
      factor_08: '0.40000000',
      activo: true,
    });

    const oficialSinAjuste = Object.freeze({
      calif_oficial_id: 'of-002',
      instrumento_id: 'inst-chile',
      ejercicio_comercial: 2025,
      secuencia_evento: 1,
      fecha_pago: '2025-05-20',
      monto_reajustado: '2000.00000000',
      factor_08: '0.20000000',
      activo: true,
    });

    const oficiales = Object.freeze([oficialBase, oficialSinAjuste]);

    const particularVigente = Object.freeze({
      calif_particular_id: 'part-001',
      corredora_id: 'corr-a',
      instrumento_id: 'inst-sqm',
      ejercicio_comercial: 2025,
      secuencia_evento: 1,
      fecha_pago: '2025-05-15',
      monto_reajustado: '1000.00000000',
      factor_08: '0.75000000',
      activo: true,
    });

    const particularInactivo = Object.freeze({
      calif_particular_id: 'part-002',
      corredora_id: 'corr-a',
      instrumento_id: 'inst-chile',
      ejercicio_comercial: 2025,
      secuencia_evento: 1,
      fecha_pago: '2025-05-20',
      monto_reajustado: '2000.00000000',
      factor_08: '0.99000000',
      activo: false,
    });

    const particulares = Object.freeze([particularVigente, particularInactivo]);

    const efectivas = combinarCalificacionesEfectivas(oficiales, particulares);

    expect(efectivas).toHaveLength(2);

    // Registro con ajuste particular vigente prevalece sobre el oficial
    const regSqm = efectivas.find((r) => r.instrumento_id === 'inst-sqm');
    expect(regSqm.factor_08).toBe('0.75000000');
    expect(regSqm.origen_datos).toBe('Corredora');
    expect(regSqm.prevalece_ajuste).toBe(true);
    expect(regSqm.es_ajuste_particular).toBe(true);
    expect(regSqm.calif_oficial_id).toBe('of-001');

    // Registro cuyo ajuste particular está inactivo mantiene el oficial de Bolsa
    const regChile = efectivas.find((r) => r.instrumento_id === 'inst-chile');
    expect(regChile.factor_08).toBe('0.20000000');
    expect(regChile.origen_datos).toBe('Bolsa');
    expect(regChile.prevalece_ajuste).toBe(false);
    expect(regChile.es_ajuste_particular).toBe(false);

    // Inmutabilidad verificada sobre el registro oficial original
    expect(oficialBase.factor_08).toBe('0.40000000');
    expect(oficialBase).not.toHaveProperty('origen_datos');
    expect(regSqm).not.toBe(oficialBase);
    expect(regSqm).not.toBe(particularVigente);
  });
});

describe('Utilidades Fase 3A — Contador en vivo, filtros, formateo y lectura transversal', () => {
  it('formatea decimales tributarios a 8 decimales exactos y detecta ceros con Decimal.js', () => {
    expect(formatearDecimalTributario('0.12345678')).toBe('0.12345678');
    expect(formatearDecimalTributario(0.5)).toBe('0.50000000');
    expect(formatearDecimalTributario('')).toBe('0.00000000');
    expect(formatearDecimalTributario('=CMD()')).toBe('0.00000000');

    expect(esFactorCero('0.00000000')).toBe(true);
    expect(esFactorCero(0)).toBe(true);
    expect(esFactorCero('')).toBe(true);
    expect(esFactorCero('0.00000001')).toBe(false);
  });

  it('CP-08: evalúa en vivo la suma F8–F16 y detecta exceso sobre 1.00000000 o fórmulas', () => {
    const enEdicion = evaluarSumaFactores8a16EnVivo({
      factor_08: '0.',
      factor_09: '0.25',
    });
    expect(enEdicion.suma).toBe('0.25000000');
    expect(enEdicion.disponible).toBe('0.75000000');
    expect(enEdicion.excedeLimite).toBe(false);
    expect(enEdicion.camposInvalidos).toEqual([]);

    const excedido = evaluarSumaFactores8a16EnVivo({
      factor_08: '0.60000000',
      factor_09: '0.40000001',
    });
    expect(excedido.suma).toBe('1.00000001');
    expect(excedido.excedeLimite).toBe(true);
    expect(excedido.exceso).toBe('0.00000001');
    expect(excedido.disponible).toBe('0.00000000');

    const conFormula = evaluarSumaFactores8a16EnVivo({
      factor_08: '=SUM(A1)',
      factor_09: '0.1',
    });
    expect(conFormula.camposInvalidos).toEqual(['factor_08']);
  });

  it('valida esquemaRegistroManual rechazando suma > 1.0 y fórmulas maliciosas', () => {
    const valido = esquemaRegistroManual.safeParse({
      instrumento_id: 'aaaaaaaa-0001-4000-8000-000000000001',
      ejercicio_comercial: '2025',
      secuencia_evento: '1001',
      fecha_pago: '2025-05-15',
      monto_reajustado: '1500000.5',
      factor_08: '0.5',
      factor_09: '0.5',
    });
    expect(valido.success).toBe(true);
    if (valido.success) {
      expect(valido.data.monto_reajustado).toBe('1500000.50000000');
      expect(valido.data.factor_08).toBe('0.50000000');
      expect(valido.data.factor_37).toBe('0.00000000');
    }

    const excedido = esquemaRegistroManual.safeParse({
      instrumento_id: 'aaaaaaaa-0001-4000-8000-000000000001',
      ejercicio_comercial: '2025',
      secuencia_evento: '1001',
      fecha_pago: '2025-05-15',
      monto_reajustado: '1500000',
      factor_08: '0.60000000',
      factor_09: '0.40000001',
    });
    expect(excedido.success).toBe(false);

    const formula = esquemaRegistroManual.safeParse({
      instrumento_id: 'aaaaaaaa-0001-4000-8000-000000000001',
      ejercicio_comercial: '2025',
      secuencia_evento: '1001',
      fecha_pago: '2025-05-15',
      monto_reajustado: '=CMD()',
      factor_08: '0.1',
    });
    expect(formula.success).toBe(false);
  });

  it('filtra calificaciones por mercado, origen, ejercicio comercial y nemónico', () => {
    const registros = [
      {
        instrumento_id: '1',
        mercado_id: 1,
        origen_datos: 'Bolsa',
        ejercicio_comercial: 2025,
        nemonico: 'CHILE-AC',
        descripcion_instrumento: 'Banco de Chile',
      },
      {
        instrumento_id: '2',
        mercado_id: 2,
        origen_datos: 'Corredora',
        ejercicio_comercial: 2025,
        nemonico: 'CFI-RENTA',
        descripcion_instrumento: 'Fondo Renta',
      },
      {
        instrumento_id: '3',
        mercado_id: 1,
        origen_datos: 'Corredora',
        ejercicio_comercial: 2024,
        nemonico: 'SQM-B',
        descripcion_instrumento: 'Sociedad Química',
      },
    ];

    expect(filtrarCalificaciones(registros, { mercadoId: '1' })).toHaveLength(2);
    expect(filtrarCalificaciones(registros, { origen: 'Corredora' })).toHaveLength(2);
    expect(filtrarCalificaciones(registros, { ejercicioComercial: '2024' })).toHaveLength(1);
    expect(
      filtrarCalificaciones(registros, {
        mercadoId: '1',
        origen: 'Bolsa',
        busqueda: 'chile',
      })
    ).toHaveLength(1);
  });

  it('conserva múltiples ajustes particulares de distintas corredoras en vista transversal de auditor', () => {
    const oficiales = [
      {
        calif_oficial_id: 'of-1',
        instrumento_id: 'inst-1',
        ejercicio_comercial: 2025,
        secuencia_evento: 1001,
        factor_08: '0.10000000',
        activo: true,
      },
    ];

    const particulares = [
      {
        calif_particular_id: 'p-a',
        corredora_id: 'corr-a',
        instrumento_id: 'inst-1',
        ejercicio_comercial: 2025,
        secuencia_evento: 1001,
        factor_08: '0.20000000',
        activo: true,
      },
      {
        calif_particular_id: 'p-b',
        corredora_id: 'corr-b',
        instrumento_id: 'inst-1',
        ejercicio_comercial: 2025,
        secuencia_evento: 1001,
        factor_08: '0.30000000',
        activo: true,
      },
    ];

    const combinadas = combinarCalificacionesEfectivas(oficiales, particulares);
    expect(combinadas).toHaveLength(2);
    expect(combinadas.map((r) => r.corredora_id)).toEqual(['corr-a', 'corr-b']);
  });
});

describe('Utilidades Fase 3B — Carga Masiva CSV (CP-04, CP-10, CP-17, AM-09)', () => {
  const mapaInstrumentosSeed = new Map([
    [
      'CHILE-AC',
      {
        instrumento_id: 'aaaaaaaa-0001-4000-8000-000000000001',
        nemonico: 'CHILE-AC',
        descripcion: 'Banco de Chile — Serie Acciones Ordinarias',
      },
    ],
    [
      'ANDINA-B',
      {
        instrumento_id: 'aaaaaaaa-0002-4000-8000-000000000002',
        nemonico: 'ANDINA-B',
        descripcion: 'Embotelladora Andina S.A. — Serie B',
      },
    ],
    [
      'SQM-B',
      {
        instrumento_id: 'aaaaaaaa-0003-4000-8000-000000000003',
        nemonico: 'SQM-B',
        descripcion: 'Sociedad Química y Minera de Chile S.A. — Serie B',
      },
    ],
    [
      'COPEC',
      {
        instrumento_id: 'aaaaaaaa-0004-4000-8000-000000000004',
        nemonico: 'COPEC',
        descripcion: 'Empresas Copec S.A.',
      },
    ],
    [
      'CFI-RENTA',
      {
        instrumento_id: 'aaaaaaaa-0005-4000-8000-000000000005',
        nemonico: 'CFI-RENTA',
        descripcion: 'Fondo de Inversión Renta Comercial Chile',
      },
    ],
  ]);

  const mapaOficialesSeed = new Map([
    ['aaaaaaaa-0001-4000-8000-000000000001::2025::1001', 'bbbbbbbb-0001-4000-8000-000000000001'],
    ['aaaaaaaa-0002-4000-8000-000000000002::2025::1002', 'bbbbbbbb-0002-4000-8000-000000000002'],
  ]);

  it('CP-10 y CP-04: valida carga_mixta_prueba.csv separando 3 filas válidas y 2 filas con error', () => {
    const rutaCsvPrueba = new URL('../../../ejemplos/carga_mixta_prueba.csv', import.meta.url);
    const contenido = readFileSync(rutaCsvPrueba, 'utf-8');

    const parseo = parsearYValidarCSV(contenido, { maxFilas: MAX_FILAS_CARGA_CSV });
    const resultado = validarYEnriquecerFilasCSV(parseo, mapaInstrumentosSeed, mapaOficialesSeed);

    expect(resultado.errorEstructural).toBeNull();
    expect(resultado.totalFilas).toBe(5);
    expect(resultado.validos).toHaveLength(3);
    expect(resultado.filasRechazadas).toBe(2);
    expect(resultado.errores).toHaveLength(2);

    expect(resultado.validos.map((r) => r.nemonico)).toEqual(['CHILE-AC', 'ANDINA-B', 'SQM-B']);
    expect(resultado.validos[0].calif_oficial_id).toBe('bbbbbbbb-0001-4000-8000-000000000001');
    expect(resultado.validos[0].suma_factores_8_16).toBe('0.25000000');
    expect(resultado.validos[1].calif_oficial_id).toBe('bbbbbbbb-0002-4000-8000-000000000002');
    expect(resultado.validos[2].calif_oficial_id).toBeNull();

    // Fila 5: suma F8..F16 = 1.15000000 > 1.00000000 (CP-10)
    expect(resultado.errores[0].fila).toBe(5);
    expect(resultado.errores[0].columna).toBe('factor_08');
    expect(resultado.errores[0].motivo).toContain('excede el máximo permitido');

    // Fila 6: fórmula maliciosa =CMD() en factor_08 (CP-04)
    expect(resultado.errores[1].fila).toBe(6);
    expect(resultado.errores[1].columna).toBe('factor_08');
    expect(resultado.errores[1].motivo).toContain('Fórmula maliciosa');
  });

  it('rechaza nemónicos inexistentes en catálogo y eventos duplicados dentro del mismo CSV', () => {
    const csvConCatalogoYDuplicado = [
      ENCABEZADO_CSV_VALIDO,
      'CHILE-AC,2025,1001,2025-05-15,1000.00000000,0.10,0,0,0,0,0,0,0,0,Primero',
      'CHILE-AC,2025,1001,2025-05-15,2000.00000000,0.20,0,0,0,0,0,0,0,0,Duplicado en archivo',
      'NO-EXISTE,2025,1001,2025-05-15,1000.00000000,0.10,0,0,0,0,0,0,0,0,Inexistente',
    ].join('\n');

    const parseo = parsearYValidarCSV(csvConCatalogoYDuplicado, { maxFilas: MAX_FILAS_CARGA_CSV });
    const resultado = validarYEnriquecerFilasCSV(parseo, mapaInstrumentosSeed, mapaOficialesSeed);

    expect(resultado.validos).toHaveLength(1);
    expect(resultado.filasRechazadas).toBe(2);
    expect(resultado.errores).toEqual([
      expect.objectContaining({ fila: 3, columna: 'secuencia_evento' }),
      expect.objectContaining({ fila: 4, columna: 'nemonico' }),
    ]);
  });

  it('CP-17: sanea nombres de archivo y construye ruta privada aislada por corredora_id sin ..', () => {
    const nombreSaneado = sanearNombreArchivoStorage('../../Cárga =Mala (2025)!!.CSV');
    expect(nombreSaneado).toBe('Carga_Mala_2025.csv');
    expect(nombreSaneado.includes('..')).toBe(false);

    const ruta = construirRutaStorageCSV(
      '11111111-1111-4111-8111-111111111111',
      2026,
      '99999999-9999-4999-8999-999999999999',
      '../../reporte mensual ñandú.csv'
    );

    expect(ruta).toBe(
      'corredora_11111111-1111-4111-8111-111111111111/2026/99999999-9999-4999-8999-999999999999_reporte_mensual_nandu.csv'
    );
    expect(ruta.length).toBeLessThanOrEqual(255);
    expect(ruta.includes('..')).toBe(false);
  });

  it('AM-09: rechaza archivos que superen 10.000 filas devolviendo errorEstructural', () => {
    const filaValida = 'CHILE-AC,2025,1001,2025-05-15,100,0.1,0,0,0,0,0,0,0,0,OK';
    const lineas = [ENCABEZADO_CSV_VALIDO];
    for (let i = 0; i < MAX_FILAS_CARGA_CSV + 1; i += 1) {
      lineas.push(filaValida);
    }

    const resultado = parsearYValidarCSV(lineas.join('\n'), { maxFilas: MAX_FILAS_CARGA_CSV });
    expect(resultado.errorEstructural).toContain('10000');
    expect(resultado.validos).toHaveLength(0);
  });

  it('genera una plantilla CSV válida de 2 filas de ejemplo que pasa el validador sin errores', () => {
    const plantilla = generarContenidoPlantillaCSV();
    const parseo = parsearYValidarCSV(plantilla, { maxFilas: MAX_FILAS_CARGA_CSV });
    const resultado = validarYEnriquecerFilasCSV(parseo, mapaInstrumentosSeed, mapaOficialesSeed);

    expect(resultado.errorEstructural).toBeNull();
    expect(resultado.totalFilas).toBe(2);
    expect(resultado.validos).toHaveLength(2);
    expect(resultado.errores).toHaveLength(0);
  });
});
