import { performance } from 'node:perf_hooks';
import {
  FACTORES_SUMA_8_16,
  MAX_FILAS_CARGA_CSV,
  TODOS_LOS_FACTORES,
  parsearYValidarCSV,
  validarYEnriquecerFilasCSV,
} from '../src/utils/validadorTributario.js';

const TOTAL_FILAS_OBJETIVO = 10000;
const TAMANO_LOTE_UPSERT = 500;
const UMBRAL_RNF02_MS = 3000;

const CORREDORA_DEMO_ID = '11111111-1111-4111-8111-111111111111';
const CARGA_DEMO_ID = 'cccccccc-0000-4000-8000-000000000019';
const USUARIO_DEMO_ID = 'dddddddd-0000-4000-8000-000000000001';

// Catálogo exacto de los 6 instrumentos definidos en supabase/03_seed_dev.sql
const INSTRUMENTOS_SEED = [
  {
    instrumento_id: 'aaaaaaaa-0001-4000-8000-000000000001',
    nemonico: 'CHILE-AC',
    descripcion: 'Banco de Chile — Serie Acciones Ordinarias',
    fechaPago: '2025-05-15',
    monto: '1542000.50000000',
    factores: [
      '0.12345678',
      '0.05000000',
      '0.02500000',
      '0.00000000',
      '0.01000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
    ],
  },
  {
    instrumento_id: 'aaaaaaaa-0002-4000-8000-000000000002',
    nemonico: 'ANDINA-B',
    descripcion: 'Embotelladora Andina S.A. — Serie B',
    fechaPago: '2025-04-28',
    monto: '890500.00000000',
    factores: [
      '0.21500000',
      '0.08500000',
      '0.00000000',
      '0.04000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
    ],
  },
  {
    instrumento_id: 'aaaaaaaa-0003-4000-8000-000000000003',
    nemonico: 'SQM-B',
    descripcion: 'Sociedad Química y Minera de Chile S.A. — Serie B',
    fechaPago: '2025-05-22',
    monto: '3410000.75000000',
    factores: [
      '0.35000000',
      '0.15000000',
      '0.10000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
    ],
  },
  {
    instrumento_id: 'aaaaaaaa-0004-4000-8000-000000000004',
    nemonico: 'COPEC',
    descripcion: 'Empresas Copec S.A.',
    fechaPago: '2025-05-10',
    monto: '2125000.00000000',
    factores: [
      '0.18000000',
      '0.07000000',
      '0.03000000',
      '0.02000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
    ],
  },
  {
    instrumento_id: 'aaaaaaaa-0005-4000-8000-000000000005',
    nemonico: 'CFI-RENTA',
    descripcion: 'Fondo de Inversión Renta Comercial Chile',
    fechaPago: '2025-06-05',
    monto: '640000.25000000',
    factores: [
      '0.08000000',
      '0.04000000',
      '0.00000000',
      '0.00000000',
      '0.12000000',
      '0.06000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
    ],
  },
  {
    instrumento_id: 'aaaaaaaa-0006-4000-8000-000000000006',
    nemonico: 'FFMM-DEUDA',
    descripcion: 'Fondo Mutuo Deuda Corporativa Largo Plazo',
    fechaPago: '2025-06-18',
    monto: '420100.12500000',
    factores: [
      '0.04500000',
      '0.01500000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.05000000',
      '0.02000000',
      '0.01000000',
    ],
  },
];

const OFICIALES_SEED = [
  ['aaaaaaaa-0001-4000-8000-000000000001::2025::1001', 'bbbbbbbb-0001-4000-8000-000000000001'],
  ['aaaaaaaa-0002-4000-8000-000000000002::2025::1002', 'bbbbbbbb-0002-4000-8000-000000000002'],
  ['aaaaaaaa-0003-4000-8000-000000000003::2025::1003', 'bbbbbbbb-0003-4000-8000-000000000003'],
  ['aaaaaaaa-0004-4000-8000-000000000004::2025::1004', 'bbbbbbbb-0004-4000-8000-000000000004'],
  ['aaaaaaaa-0005-4000-8000-000000000005::2025::2001', 'bbbbbbbb-0005-4000-8000-000000000005'],
  ['aaaaaaaa-0006-4000-8000-000000000006::2025::3001', 'bbbbbbbb-0006-4000-8000-000000000006'],
];

function generarCSVSintetico(cantidadFilas) {
  const encabezado = [
    'nemonico',
    'ejercicio_comercial',
    'secuencia_evento',
    'fecha_pago',
    'monto_reajustado',
    ...FACTORES_SUMA_8_16,
  ].join(',');

  const lineas = new Array(cantidadFilas + 1);
  lineas[0] = encabezado;

  for (let i = 0; i < cantidadFilas; i += 1) {
    const inst = INSTRUMENTOS_SEED[i % INSTRUMENTOS_SEED.length];
    const secuencia = 1001 + i;
    lineas[i + 1] = [
      inst.nemonico,
      '2025',
      String(secuencia),
      inst.fechaPago,
      inst.monto,
      ...inst.factores,
    ].join(',');
  }

  return `${lineas.join('\n')}\n`;
}

function construirPayloadCalificacionParticular(fila) {
  const factores = {};
  for (const clave of TODOS_LOS_FACTORES) {
    factores[clave] = fila[clave] ?? '0.00000000';
  }

  return {
    corredora_id: CORREDORA_DEMO_ID,
    instrumento_id: fila.instrumento_id,
    calif_oficial_id: fila.calif_oficial_id ?? null,
    carga_id: CARGA_DEMO_ID,
    ejercicio_comercial: fila.ejercicio_comercial,
    secuencia_evento: fila.secuencia_evento,
    fecha_pago: fila.fecha_pago,
    monto_reajustado: fila.monto_reajustado,
    ...factores,
    activo: true,
    modificado_por: USUARIO_DEMO_ID,
  };
}

function armarLotes(filasValidas, tamanoLote) {
  const lotes = [];
  for (let inicio = 0; inicio < filasValidas.length; inicio += tamanoLote) {
    const segmento = filasValidas.slice(inicio, inicio + tamanoLote);
    lotes.push(segmento.map(construirPayloadCalificacionParticular));
  }
  return lotes;
}

function ejecutarBenchmark() {
  const mapaInstrumentos = new Map(
    INSTRUMENTOS_SEED.map((inst) => [inst.nemonico, inst])
  );
  const mapaOficiales = new Map(OFICIALES_SEED);

  const contenidoCSV = generarCSVSintetico(TOTAL_FILAS_OBJETIVO);
  const tamanoKB = (Buffer.byteLength(contenidoCSV, 'utf8') / 1024).toFixed(2);

  // Etapa A: Parseo + validación estructural/Zod/Decimal.js
  const inicioEtapaA = performance.now();
  const resultadoParseo = parsearYValidarCSV(contenidoCSV, {
    maxFilas: MAX_FILAS_CARGA_CSV,
    maxBytes: 10 * 1024 * 1024,
  });
  const tiempoEtapaAMs = performance.now() - inicioEtapaA;

  if (resultadoParseo.errorEstructural) {
    console.error('Error estructural en etapa A:', resultadoParseo.errorEstructural);
    process.exit(1);
  }

  // Etapa B: Validación de catálogo, detección de duplicados y armado de lotes de 500
  const inicioEtapaB = performance.now();
  const resultadoEnriquecido = validarYEnriquecerFilasCSV(
    resultadoParseo,
    mapaInstrumentos,
    mapaOficiales
  );
  const lotes = armarLotes(resultadoEnriquecido.validos, TAMANO_LOTE_UPSERT);
  const tiempoEtapaBMs = performance.now() - inicioEtapaB;

  const tiempoTotalMs = tiempoEtapaAMs + tiempoEtapaBMs;
  const cumpleRNF02 = tiempoTotalMs < UMBRAL_RNF02_MS;

  console.log('====================================================================');
  console.log('  BENCHMARK CP-19 / RNF-02 — PROCESAMIENTO CSV 10.000 REGISTROS');
  console.log('====================================================================');
  console.log(`Archivo sintético en memoria : ${TOTAL_FILAS_OBJETIVO.toLocaleString('es-CL')} filas (${tamanoKB} kB)`);
  console.log(`Filas válidas enriquecidas   : ${resultadoEnriquecido.validos.length.toLocaleString('es-CL')}`);
  console.log(`Errores detectados           : ${resultadoEnriquecido.errores.length}`);
  console.log(`Lotes generados (de ${TAMANO_LOTE_UPSERT})     : ${lotes.length} lotes`);
  console.log('--------------------------------------------------------------------');
  console.log(`a) Parseo + validación (PapaParse + Zod + Decimal.js) : ${tiempoEtapaAMs.toFixed(2)} ms`);
  console.log(`b) Catálogo + duplicados + armado de lotes (500/lote) : ${tiempoEtapaBMs.toFixed(2)} ms`);
  console.log(`c) Tiempo total procesamiento cliente                 : ${tiempoTotalMs.toFixed(2)} ms`);
  console.log(`   Umbral objetivo RNF-02                             : < ${UMBRAL_RNF02_MS} ms`);
  console.log(`   Resultado frente a RNF-02                          : ${cumpleRNF02 ? 'CUMPLE (< 3000 ms)' : 'SUPERA UMBRAL (>= 3000 ms)'}`);
  console.log('--------------------------------------------------------------------');
  console.log('Nota: Este benchmark mide el procesamiento cliente determinístico');
  console.log('(parseo, validación Zod/Decimal.js, catálogo, duplicados y batching).');
  console.log('El tiempo de envío por red (Storage + upsert por lotes en Supabase)');
  console.log('se mide adicionalmente en pruebas en vivo sobre el entorno desplegado.');
  console.log('====================================================================');

  if (
    resultadoEnriquecido.errorEstructural ||
    resultadoEnriquecido.validos.length !== TOTAL_FILAS_OBJETIVO ||
    resultadoEnriquecido.errores.length !== 0
  ) {
    console.error('Integridad del benchmark fallida: se esperaban 10.000 filas válidas y 0 errores.');
    process.exit(1);
  }
}

ejecutarBenchmark();
