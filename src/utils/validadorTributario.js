import Decimal from 'decimal.js';
import Papa from 'papaparse';
import { z } from 'zod';

const DecimalTributario = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export const DECIMALES_TRIBUTARIOS = 8;
export const LIMITE_SUMA_FACTORES_8_16 = '1.00000000';
export const MAX_TAMANO_CSV_BYTES = 10 * 1024 * 1024; // 10 MB (alineado a bucket privado)
export const MAX_FILAS_CSV = 5000;

export const FACTORES_SUMA_8_16 = [
  'factor_08',
  'factor_09',
  'factor_10',
  'factor_11',
  'factor_12',
  'factor_13',
  'factor_14',
  'factor_15',
  'factor_16',
];

export const TODOS_LOS_FACTORES = Array.from({ length: 30 }, (_, idx) => {
  const num = idx + 8;
  return `factor_${String(num).padStart(2, '0')}`;
});

export const COLUMNAS_REQUERIDAS_CSV = [
  'nemonico',
  'ejercicio_comercial',
  'secuencia_evento',
  'fecha_pago',
  'monto_reajustado',
  ...FACTORES_SUMA_8_16,
];

const PREFIJOS_FORMULA = ['=', '+', '-', '@', '\t', '\r'];
const REGEX_DECIMAL_NO_NEGATIVO = /^\d+(\.\d+)?$/;
const REGEX_FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Detecta si un valor de texto comienza con prefijos peligrosos de CSV/Formula Injection.
 */
export function detectarFormulaMaliciosa(valor) {
  if (typeof valor !== 'string' || valor.length === 0) {
    return false;
  }

  if (PREFIJOS_FORMULA.includes(valor[0])) {
    return true;
  }

  const sinEspaciosInicio = valor.trimStart();
  if (sinEspaciosInicio.length > 0 && ['=', '+', '-', '@'].includes(sinEspaciosInicio[0])) {
    return true;
  }

  return false;
}

/**
 * Sanea una celda de texto para exportación o visualización CSV neutralizando fórmulas peligrosas.
 */
export function sanearCeldaCSV(valor) {
  if (valor === null || valor === undefined) {
    return '';
  }

  const texto = String(valor);
  if (texto.length === 0) {
    return '';
  }

  if (detectarFormulaMaliciosa(texto)) {
    return `'${texto}`;
  }

  return texto;
}

/**
 * Convierte un valor numérico/cadena a DecimalTributario no negativo sin usar aritmética nativa JS.
 */
function parsearDecimalNoNegativo(valor, nombreCampo = 'valor') {
  if (Decimal.isDecimal(valor)) {
    if (!valor.isFinite() || valor.isNegative()) {
      throw new Error(`El campo ${nombreCampo} debe ser un número decimal no negativo.`);
    }
    return new DecimalTributario(valor.toString());
  }

  if (typeof valor === 'string') {
    if (detectarFormulaMaliciosa(valor)) {
      throw new Error(
        `El campo ${nombreCampo} contiene una fórmula o prefijo no permitido.`
      );
    }

    const limpio = valor.trim();
    if (limpio.length === 0 || !REGEX_DECIMAL_NO_NEGATIVO.test(limpio)) {
      throw new Error(`El campo ${nombreCampo} debe ser un valor numérico válido.`);
    }

    const dec = new DecimalTributario(limpio);
    if (!dec.isFinite() || dec.isNegative()) {
      throw new Error(`El campo ${nombreCampo} debe ser mayor o igual a 0.`);
    }
    return dec;
  }

  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || valor < 0) {
      throw new Error(`El campo ${nombreCampo} debe ser un número finito no negativo.`);
    }
    return new DecimalTributario(valor.toString());
  }

  throw new Error(`El campo ${nombreCampo} tiene un tipo de dato no válido.`);
}

function esFechaIsoValida(valor) {
  if (typeof valor !== 'string' || !REGEX_FECHA_ISO.test(valor.trim())) {
    return false;
  }

  const [anioStr, mesStr, diaStr] = valor.trim().split('-');
  const anio = Number.parseInt(anioStr, 10);
  const mes = Number.parseInt(mesStr, 10);
  const dia = Number.parseInt(diaStr, 10);

  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return false;
  }

  const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fechaUtc.getUTCFullYear() === anio &&
    fechaUtc.getUTCMonth() === mes - 1 &&
    fechaUtc.getUTCDate() === dia
  );
}

/**
 * Calcula factores proporcionales (monto / montoTotalDistribucion) con exactitud de 8 decimales.
 */
export function calcularFactoresProporcionales(montosPorFactor, montoTotalDistribucion) {
  if (!montosPorFactor || typeof montosPorFactor !== 'object') {
    throw new Error('montosPorFactor debe ser un objeto con montos por factor.');
  }

  const total = parsearDecimalNoNegativo(montoTotalDistribucion, 'montoTotalDistribucion');
  if (total.lte(0)) {
    throw new Error('El monto total de distribución debe ser estrictamente mayor a 0.');
  }

  const resultado = {};
  for (const [clave, montoRaw] of Object.entries(montosPorFactor)) {
    const monto = parsearDecimalNoNegativo(montoRaw, clave);
    resultado[clave] = monto.div(total).toFixed(DECIMALES_TRIBUTARIOS);
  }

  return resultado;
}

/**
 * Suma factor_08 hasta factor_16 utilizando Decimal.js con 8 decimales exactos.
 */
export function calcularSumaFactores8a16(factores = {}) {
  if (!factores || typeof factores !== 'object') {
    throw new Error('Se esperaba un objeto de factores tributarios.');
  }

  let acumulado = new DecimalTributario('0');

  for (const clave of FACTORES_SUMA_8_16) {
    const valor = factores[clave];
    if (valor === undefined || valor === null || valor === '') {
      continue;
    }
    const dec = parsearDecimalNoNegativo(valor, clave);
    acumulado = acumulado.plus(dec);
  }

  return acumulado.toFixed(DECIMALES_TRIBUTARIOS);
}

/**
 * Valida la regla tributaria Suma(Factor 8..Factor 16) <= 1.00000000.
 */
export function validarSumaFactores8a16(factores = {}) {
  const suma = calcularSumaFactores8a16(factores);
  return new DecimalTributario(suma).lte(LIMITE_SUMA_FACTORES_8_16);
}

/**
 * Alias de compatibilidad que retorna { valido, suma }.
 */
export function validarSumaFactores(factores = {}) {
  const suma = calcularSumaFactores8a16(factores);
  return {
    valido: new DecimalTributario(suma).lte(LIMITE_SUMA_FACTORES_8_16),
    suma,
  };
}

function crearEsquemaDecimal(nombreCampo, { opcional = false } = {}) {
  return z.unknown().transform((val, ctx) => {
    if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
      if (opcional) {
        return '0.00000000';
      }
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `El campo ${nombreCampo} es obligatorio.`,
      });
      return z.NEVER;
    }

    if (typeof val === 'string' && detectarFormulaMaliciosa(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Fórmula maliciosa o prefijo no permitido en ${nombreCampo}.`,
      });
      return z.NEVER;
    }

    try {
      const dec = parsearDecimalNoNegativo(val, nombreCampo);
      if (dec.decimalPlaces() > DECIMALES_TRIBUTARIOS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `El campo ${nombreCampo} admite máximo ${DECIMALES_TRIBUTARIOS} decimales.`,
        });
        return z.NEVER;
      }
      return dec.toFixed(DECIMALES_TRIBUTARIOS);
    } catch (err) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: err.message,
      });
      return z.NEVER;
    }
  });
}

function crearEsquemaEntero(nombreCampo, min, max) {
  return z.unknown().transform((val, ctx) => {
    if (val === undefined || val === null || String(val).trim() === '') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `El campo ${nombreCampo} es obligatorio.`,
      });
      return z.NEVER;
    }

    const texto = String(val).trim();
    if (detectarFormulaMaliciosa(texto) || !/^\d+$/.test(texto)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `El campo ${nombreCampo} debe ser un entero válido.`,
      });
      return z.NEVER;
    }

    const entero = Number.parseInt(texto, 10);
    if (entero < min || (max !== undefined && entero > max)) {
      const rango = max !== undefined ? `entre ${min} y ${max}` : `mayor o igual a ${min}`;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `El campo ${nombreCampo} debe estar ${rango}.`,
      });
      return z.NEVER;
    }

    return entero;
  });
}

const camposFactoresSchema = Object.fromEntries(
  TODOS_LOS_FACTORES.map((clave) => [
    clave,
    crearEsquemaDecimal(clave, { opcional: !FACTORES_SUMA_8_16.includes(clave) }),
  ])
);

const camposFactoresManualSchema = Object.fromEntries(
  TODOS_LOS_FACTORES.map((clave) => [clave, crearEsquemaDecimal(clave, { opcional: true })])
);

export const esquemaRegistroManual = z
  .object({
    instrumento_id: z
      .string({ required_error: 'Debes seleccionar un instrumento financiero.' })
      .trim()
      .min(1, 'Debes seleccionar un instrumento financiero.'),
    ejercicio_comercial: crearEsquemaEntero('ejercicio_comercial', 1990, 2100),
    secuencia_evento: crearEsquemaEntero('secuencia_evento', 1),
    fecha_pago: z
      .string({ required_error: 'La fecha de pago es obligatoria.' })
      .trim()
      .refine(esFechaIsoValida, 'La fecha de pago debe tener formato válido YYYY-MM-DD.'),
    monto_reajustado: crearEsquemaDecimal('monto_reajustado', { opcional: false }),
    ...camposFactoresManualSchema,
  })
  .superRefine((data, ctx) => {
    const todosValidos = FACTORES_SUMA_8_16.every(
      (clave) => typeof data[clave] === 'string' && REGEX_DECIMAL_NO_NEGATIVO.test(data[clave])
    );
    if (!todosValidos) {
      return;
    }

    const suma = calcularSumaFactores8a16(data);
    if (!new DecimalTributario(suma).lte(LIMITE_SUMA_FACTORES_8_16)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['factor_08'],
        message: `La suma de factores 8 al 16 (${suma}) excede el máximo permitido de ${LIMITE_SUMA_FACTORES_8_16}.`,
      });
    }
  });

export const esquemaFilaCSV = z
  .object({
    nemonico: z
      .string({ required_error: 'El nemónico es obligatorio.' })
      .trim()
      .min(1, 'El nemónico es obligatorio.')
      .refine(
        (val) => !detectarFormulaMaliciosa(val),
        'El nemónico contiene un prefijo de fórmula no permitido.'
      ),
    ejercicio_comercial: crearEsquemaEntero('ejercicio_comercial', 1990, 2100),
    secuencia_evento: crearEsquemaEntero('secuencia_evento', 1),
    fecha_pago: z
      .string({ required_error: 'La fecha de pago es obligatoria.' })
      .trim()
      .refine(esFechaIsoValida, 'La fecha de pago debe tener formato válido YYYY-MM-DD.'),
    monto_reajustado: crearEsquemaDecimal('monto_reajustado', { opcional: false }),
    observacion: z
      .string()
      .optional()
      .transform((val) => (val === undefined ? undefined : sanearCeldaCSV(val))),
    ...camposFactoresSchema,
  })
  .superRefine((data, ctx) => {
    const todosValidos = FACTORES_SUMA_8_16.every(
      (clave) => typeof data[clave] === 'string' && REGEX_DECIMAL_NO_NEGATIVO.test(data[clave])
    );
    if (!todosValidos) {
      return;
    }

    const suma = calcularSumaFactores8a16(data);
    if (!new DecimalTributario(suma).lte(LIMITE_SUMA_FACTORES_8_16)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['factor_08'],
        message: `La suma de factores 8 al 16 (${suma}) excede el máximo permitido de ${LIMITE_SUMA_FACTORES_8_16}.`,
      });
    }
  });

function detectarSeparadorInvalido(primeraLinea, delimitadorEsperado) {
  if (!primeraLinea || primeraLinea.includes(delimitadorEsperado)) {
    return null;
  }

  const candidatos = [';', '\t', '|'];
  for (const sep of candidatos) {
    if (sep !== delimitadorEsperado && primeraLinea.includes(sep)) {
      const etiqueta = sep === '\t' ? 'tabulación' : `"${sep}"`;
      return `Separador inválido detectado (${etiqueta}). El archivo CSV debe usar "${delimitadorEsperado}" como delimitador.`;
    }
  }

  return null;
}

function procesarTextoCSV(contenidoTexto, opciones = {}) {
  const {
    maxBytes = MAX_TAMANO_CSV_BYTES,
    maxFilas = MAX_FILAS_CSV,
    delimitadorEsperado = ',',
  } = opciones;

  if (typeof contenidoTexto !== 'string' || contenidoTexto.trim().length === 0) {
    return {
      validos: [],
      errores: [],
      totalFilas: 0,
      errorEstructural: 'El archivo CSV está vacío.',
    };
  }

  const tamanoBytes = new TextEncoder().encode(contenidoTexto).length;
  if (tamanoBytes > maxBytes) {
    return {
      validos: [],
      errores: [],
      totalFilas: 0,
      errorEstructural: `El archivo CSV supera el tamaño máximo permitido (${Math.round(
        maxBytes / (1024 * 1024)
      )} MB).`,
    };
  }

  const primeraLinea = contenidoTexto.split(/\r?\n/, 1)[0] ?? '';
  const errorSeparador = detectarSeparadorInvalido(primeraLinea, delimitadorEsperado);
  if (errorSeparador) {
    return {
      validos: [],
      errores: [],
      totalFilas: 0,
      errorEstructural: errorSeparador,
    };
  }

  const parseado = Papa.parse(contenidoTexto, {
    header: true,
    delimiter: delimitadorEsperado,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim().toLowerCase(),
  });

  const columnasPresentes = Array.isArray(parseado.meta?.fields)
    ? parseado.meta.fields.filter((f) => f.length > 0)
    : [];

  if (columnasPresentes.length <= 1) {
    return {
      validos: [],
      errores: [],
      totalFilas: 0,
      errorEstructural:
        'No se detectaron columnas válidas en el encabezado CSV. Verifica el separador de columnas.',
    };
  }

  const columnasFaltantes = COLUMNAS_REQUERIDAS_CSV.filter(
    (col) => !columnasPresentes.includes(col)
  );

  if (columnasFaltantes.length > 0) {
    return {
      validos: [],
      errores: [],
      totalFilas: 0,
      errorEstructural: `Faltan columnas obligatorias en el CSV: ${columnasFaltantes.join(', ')}.`,
    };
  }

  const filas = Array.isArray(parseado.data) ? parseado.data : [];
  if (filas.length === 0) {
    return {
      validos: [],
      errores: [],
      totalFilas: 0,
      errorEstructural: 'El archivo CSV contiene encabezados pero no incluye filas de datos.',
    };
  }

  if (filas.length > maxFilas) {
    return {
      validos: [],
      errores: [],
      totalFilas: filas.length,
      errorEstructural: `El archivo CSV supera el límite máximo permitido de ${maxFilas} filas.`,
    };
  }

  const validos = [];
  const errores = [];

  filas.forEach((filaRaw, indice) => {
    const numeroFila = indice + 2; // Fila 1 corresponde al encabezado
    const resultado = esquemaFilaCSV.safeParse(filaRaw);

    if (resultado.success) {
      validos.push({
        ...resultado.data,
        _fila: numeroFila,
      });
    } else {
      for (const issue of resultado.error.issues) {
        errores.push({
          fila: numeroFila,
          columna: issue.path.length > 0 ? String(issue.path[0]) : 'fila',
          motivo: issue.message,
        });
      }
    }
  });

  return {
    validos,
    errores,
    totalFilas: filas.length,
    errorEstructural: null,
  };
}

/**
 * Parsea y valida un archivo CSV (string sincrónicamente o File/Blob asincrónicamente).
 */
export function parsearYValidarCSV(contenidoOArchivo, opciones = {}) {
  const maxBytes = opciones.maxBytes ?? MAX_TAMANO_CSV_BYTES;

  if (typeof contenidoOArchivo === 'string') {
    return procesarTextoCSV(contenidoOArchivo, opciones);
  }

  if (
    contenidoOArchivo &&
    typeof contenidoOArchivo === 'object' &&
    typeof contenidoOArchivo.text === 'function'
  ) {
    if (typeof contenidoOArchivo.size === 'number' && contenidoOArchivo.size > maxBytes) {
      return Promise.resolve({
        validos: [],
        errores: [],
        totalFilas: 0,
        errorEstructural: `El archivo CSV supera el tamaño máximo permitido (${Math.round(
          maxBytes / (1024 * 1024)
        )} MB).`,
      });
    }

    return contenidoOArchivo.text().then((texto) => procesarTextoCSV(texto, opciones));
  }

  return {
    validos: [],
    errores: [],
    totalFilas: 0,
    errorEstructural: 'Entrada CSV no válida. Proporciona texto o un archivo CSV.',
  };
}

function construirClaveEvento(registro) {
  return `${registro.instrumento_id}::${registro.ejercicio_comercial}::${registro.secuencia_evento}`;
}

/**
 * Normaliza un valor numérico o cadena a string decimal exacto de 8 decimales sin aritmética nativa.
 */
export function formatearDecimalTributario(valor, valorPorDefecto = '0.00000000') {
  if (valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === '')) {
    return valorPorDefecto;
  }

  if (Decimal.isDecimal(valor)) {
    if (!valor.isFinite() || valor.isNegative()) {
      return valorPorDefecto;
    }
    return new DecimalTributario(valor.toString()).toFixed(DECIMALES_TRIBUTARIOS);
  }

  if (typeof valor === 'string') {
    if (detectarFormulaMaliciosa(valor)) {
      return valorPorDefecto;
    }
    const limpio = valor.trim();
    if (!REGEX_DECIMAL_NO_NEGATIVO.test(limpio)) {
      return valorPorDefecto;
    }
    const dec = new DecimalTributario(limpio);
    if (!dec.isFinite() || dec.isNegative()) {
      return valorPorDefecto;
    }
    return dec.toFixed(DECIMALES_TRIBUTARIOS);
  }

  if (typeof valor === 'number') {
    if (!Number.isFinite(valor) || valor < 0) {
      return valorPorDefecto;
    }
    return new DecimalTributario(valor.toString()).toFixed(DECIMALES_TRIBUTARIOS);
  }

  return valorPorDefecto;
}

/**
 * Determina usando Decimal.js si un factor o monto es equivalente a cero.
 */
export function esFactorCero(valor) {
  if (valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === '')) {
    return true;
  }

  try {
    const dec = parsearDecimalNoNegativo(valor, 'factor');
    return dec.isZero();
  } catch {
    return false;
  }
}

/**
 * Evalúa en tiempo real la suma de los factores 8 al 16 para el contador del formulario.
 * No lanza excepciones ante valores intermedios mientras el usuario escribe.
 */
export function evaluarSumaFactores8a16EnVivo(factores = {}) {
  let acumulado = new DecimalTributario('0');
  const camposInvalidos = [];

  for (const clave of FACTORES_SUMA_8_16) {
    const raw = factores?.[clave];
    if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
      continue;
    }

    if (Decimal.isDecimal(raw)) {
      if (!raw.isFinite() || raw.isNegative() || raw.decimalPlaces() > DECIMALES_TRIBUTARIOS) {
        camposInvalidos.push(clave);
        continue;
      }
      acumulado = acumulado.plus(raw);
      continue;
    }

    if (typeof raw === 'number') {
      if (!Number.isFinite(raw) || raw < 0) {
        camposInvalidos.push(clave);
        continue;
      }
      const dec = new DecimalTributario(raw.toString());
      if (dec.decimalPlaces() > DECIMALES_TRIBUTARIOS) {
        camposInvalidos.push(clave);
      }
      acumulado = acumulado.plus(dec);
      continue;
    }

    if (typeof raw === 'string') {
      if (detectarFormulaMaliciosa(raw)) {
        camposInvalidos.push(clave);
        continue;
      }

      const limpio = raw.trim();
      if (/^\d+\.$/.test(limpio)) {
        const entero = limpio.slice(0, -1);
        acumulado = acumulado.plus(new DecimalTributario(entero));
        continue;
      }

      if (!REGEX_DECIMAL_NO_NEGATIVO.test(limpio)) {
        camposInvalidos.push(clave);
        continue;
      }

      const dec = new DecimalTributario(limpio);
      if (dec.decimalPlaces() > DECIMALES_TRIBUTARIOS) {
        camposInvalidos.push(clave);
      }
      acumulado = acumulado.plus(dec);
      continue;
    }

    camposInvalidos.push(clave);
  }

  const limite = new DecimalTributario(LIMITE_SUMA_FACTORES_8_16);
  const excedeLimite = acumulado.gt(limite);
  const disponible = excedeLimite
    ? '0.00000000'
    : limite.minus(acumulado).toFixed(DECIMALES_TRIBUTARIOS);
  const exceso = excedeLimite
    ? acumulado.minus(limite).toFixed(DECIMALES_TRIBUTARIOS)
    : '0.00000000';
  const cien = new DecimalTributario('100');
  const porcentajeBruto = acumulado.times(cien);
  const porcentajeBarra = (porcentajeBruto.gt(cien) ? cien : porcentajeBruto).toFixed(2);

  return {
    suma: acumulado.toFixed(DECIMALES_TRIBUTARIOS),
    disponible,
    exceso,
    porcentajeBarra,
    excedeLimite,
    camposInvalidos,
  };
}

/**
 * Filtra un listado de calificaciones por mercado, origen, ejercicio comercial y búsqueda por nemónico.
 */
export function filtrarCalificaciones(calificaciones = [], filtros = {}) {
  const lista = Array.isArray(calificaciones) ? calificaciones : [];
  const {
    mercadoId = '',
    origen = 'Todos',
    ejercicioComercial = '',
    busqueda = '',
  } = filtros || {};

  const termino = typeof busqueda === 'string' ? busqueda.trim().toLowerCase() : '';
  const mercadoFiltro = mercadoId !== undefined && mercadoId !== null ? String(mercadoId).trim() : '';
  const anioFiltro =
    ejercicioComercial !== undefined && ejercicioComercial !== null
      ? String(ejercicioComercial).trim()
      : '';

  return lista.filter((registro) => {
    if (!registro) {
      return false;
    }

    if (mercadoFiltro !== '' && String(registro.mercado_id ?? '') !== mercadoFiltro) {
      return false;
    }

    if (origen === 'Bolsa' || origen === 'Corredora') {
      if (registro.origen_datos !== origen) {
        return false;
      }
    }

    if (anioFiltro !== '' && String(registro.ejercicio_comercial ?? '') !== anioFiltro) {
      return false;
    }

    if (termino !== '') {
      const nemonico = String(registro.nemonico ?? '').toLowerCase();
      const descripcion = String(registro.descripcion_instrumento ?? '').toLowerCase();
      const isin = String(registro.isin ?? '').toLowerCase();

      if (
        !nemonico.includes(termino) &&
        !descripcion.includes(termino) &&
        !isin.includes(termino)
      ) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Combina calificaciones oficiales (Bolsa) y ajustes particulares (Corredora) aplicando
 * prevalencia del ajuste particular vigente (activo === true) sin mutar los arreglos originales.
 * En lectura transversal (auditor), conserva múltiples ajustes si pertenecen a distintas corredoras.
 */
export function combinarCalificacionesEfectivas(oficiales = [], particulares = []) {
  const listaOficiales = Array.isArray(oficiales) ? oficiales : [];
  const listaParticulares = Array.isArray(particulares) ? particulares : [];

  const particularesVigentesPorClave = new Map();
  for (const particular of listaParticulares) {
    if (!particular || particular.activo !== true) {
      continue;
    }
    const clave = construirClaveEvento(particular);
    const porCorredora = particularesVigentesPorClave.get(clave) ?? new Map();
    const claveCorredora = particular.corredora_id ?? particular.calif_particular_id ?? '__unica__';
    porCorredora.set(claveCorredora, particular);
    particularesVigentesPorClave.set(clave, porCorredora);
  }

  const clavesConsumidas = new Set();
  const efectivas = [];

  for (const oficial of listaOficiales) {
    if (!oficial || oficial.activo === false) {
      continue;
    }

    const clave = construirClaveEvento(oficial);
    const mapaAjustes = particularesVigentesPorClave.get(clave);

    if (mapaAjustes && mapaAjustes.size > 0) {
      clavesConsumidas.add(clave);
      for (const ajusteVigente of mapaAjustes.values()) {
        efectivas.push({
          ...ajusteVigente,
          calif_oficial_id: ajusteVigente.calif_oficial_id ?? oficial.calif_oficial_id ?? null,
          origen_datos: 'Corredora',
          es_ajuste_particular: true,
          prevalece_ajuste: true,
          tiene_respaldo_oficial: true,
        });
      }
    } else {
      efectivas.push({
        ...oficial,
        origen_datos: 'Bolsa',
        es_ajuste_particular: false,
        prevalece_ajuste: false,
        tiene_respaldo_oficial: true,
      });
    }
  }

  for (const [clave, mapaAjustes] of particularesVigentesPorClave.entries()) {
    if (clavesConsumidas.has(clave)) {
      continue;
    }

    for (const particular of mapaAjustes.values()) {
      efectivas.push({
        ...particular,
        origen_datos: 'Corredora',
        es_ajuste_particular: true,
        prevalece_ajuste: true,
        tiene_respaldo_oficial: false,
      });
    }
  }

  return efectivas;
}

export const MAX_TAMANO_CARGA_CSV_BYTES = 5 * 1024 * 1024; // 5 MB para carga masiva UI
export const MAX_FILAS_CARGA_CSV = 10000; // Límite AM-09

/**
 * Sanea el nombre de un archivo CSV para almacenamiento seguro en Supabase Storage privado.
 * Elimina rutas, secuencias '..', caracteres no permitidos y limita longitud para respetar VARCHAR(180/255).
 */
export function sanearNombreArchivoStorage(nombreArchivo, maxLongitud = 120) {
  const nombreBaseRaw = String(nombreArchivo ?? '').split(/[\\/]/).pop() ?? '';
  const sinAcentos = nombreBaseRaw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const sinExtension = sinAcentos.replace(/\.csv$/i, '');

  let limpio = sinExtension;
  while (limpio.includes('..')) {
    limpio = limpio.replace(/\.\./g, '_');
  }

  limpio = limpio
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '');

  while (limpio.includes('..')) {
    limpio = limpio.replace(/\.\./g, '_');
  }

  if (!limpio) {
    limpio = 'archivo_carga';
  }

  const longitudMaxBase = Math.max(8, maxLongitud - 4);
  const baseTruncada = limpio.slice(0, longitudMaxBase).replace(/[._-]+$/g, '') || 'archivo_carga';

  return `${baseTruncada}.csv`;
}

/**
 * Construye la ruta aislada por corredora en el bucket privado cargas-csv-privado (CP-17).
 */
export function construirRutaStorageCSV(corredoraId, anioActual, cargaId, nombreArchivo) {
  const idCorredora = String(corredoraId ?? '').trim();
  const idCarga = String(cargaId ?? '').trim();
  const anio = String(anioActual ?? '').trim();

  if (!idCorredora || idCorredora.includes('/') || idCorredora.includes('\\') || idCorredora.includes('..')) {
    throw new Error('Identificador de corredora inválido para construir la ruta de almacenamiento.');
  }

  if (!idCarga || idCarga.includes('/') || idCarga.includes('\\') || idCarga.includes('..')) {
    throw new Error('Identificador de carga inválido para construir la ruta de almacenamiento.');
  }

  if (!/^\d{4}$/.test(anio)) {
    throw new Error('Año inválido para construir la ruta de almacenamiento.');
  }

  const nombreSaneado = sanearNombreArchivoStorage(nombreArchivo);
  return `corredora_${idCorredora}/${anio}/${idCarga}_${nombreSaneado}`;
}

/**
 * Genera el contenido CSV de plantilla oficial con encabezados exactos y 2 filas de ejemplo saneadas.
 */
export function generarContenidoPlantillaCSV() {
  const encabezado = [
    'nemonico',
    'ejercicio_comercial',
    'secuencia_evento',
    'fecha_pago',
    'monto_reajustado',
    ...FACTORES_SUMA_8_16,
    'observacion',
  ];

  const filasEjemplo = [
    [
      'CHILE-AC',
      '2025',
      '1001',
      '2025-05-15',
      '1542000.50000000',
      '0.15000000',
      '0.05000000',
      '0.02500000',
      '0.00000000',
      '0.01000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      'Ejemplo ajuste particular Banco de Chile',
    ],
    [
      'ANDINA-B',
      '2025',
      '1002',
      '2025-04-28',
      '890500.00000000',
      '0.21500000',
      '0.08500000',
      '0.00000000',
      '0.04000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      '0.00000000',
      'Ejemplo ajuste particular Embotelladora Andina B',
    ],
  ];

  const lineas = [encabezado, ...filasEjemplo].map((celdas) =>
    celdas.map((celda) => sanearCeldaCSV(celda)).join(',')
  );

  return `${lineas.join('\n')}\n`;
}

/**
 * Cruza filas parseadas contra catálogo instrumento_financiero y calificaciones oficiales activas,
 * detecta nemónicos inexistentes o eventos duplicados y calcula Suma F8–F16 con Decimal.js.
 */
export function validarYEnriquecerFilasCSV(
  resultadoParseo,
  mapaInstrumentosPorNemonico = new Map(),
  mapaOficialesPorClave = new Map()
) {
  if (!resultadoParseo || resultadoParseo.errorEstructural) {
    return {
      validos: [],
      errores: [],
      totalFilas: resultadoParseo?.totalFilas ?? 0,
      filasRechazadas: 0,
      errorEstructural:
        resultadoParseo?.errorEstructural ?? 'No fue posible analizar el archivo CSV.',
    };
  }

  const validosBase = Array.isArray(resultadoParseo.validos) ? resultadoParseo.validos : [];
  const erroresBase = Array.isArray(resultadoParseo.errores) ? resultadoParseo.errores : [];

  const validosEnriquecidos = [];
  const erroresConsolidados = [...erroresBase];
  const eventosVistos = new Map();

  for (const fila of validosBase) {
    const claveNemonico = String(fila.nemonico ?? '').trim().toUpperCase();
    const instrumento = mapaInstrumentosPorNemonico.get(claveNemonico) ?? null;

    if (!instrumento) {
      erroresConsolidados.push({
        fila: fila._fila,
        columna: 'nemonico',
        motivo: `El nemónico "${fila.nemonico}" no existe en el catálogo de instrumentos financieros.`,
      });
      continue;
    }

    const claveEvento = `${instrumento.instrumento_id}::${fila.ejercicio_comercial}::${fila.secuencia_evento}`;
    if (eventosVistos.has(claveEvento)) {
      const filaOriginal = eventosVistos.get(claveEvento);
      erroresConsolidados.push({
        fila: fila._fila,
        columna: 'secuencia_evento',
        motivo: `Evento duplicado dentro del mismo archivo CSV (${instrumento.nemonico}, ejercicio ${fila.ejercicio_comercial}, secuencia #${fila.secuencia_evento}; ya declarado en la fila ${filaOriginal}).`,
      });
      continue;
    }

    eventosVistos.set(claveEvento, fila._fila);

    const califOficialId = mapaOficialesPorClave.get(claveEvento) ?? null;
    validosEnriquecidos.push({
      ...fila,
      instrumento_id: instrumento.instrumento_id,
      nemonico: instrumento.nemonico,
      descripcion_instrumento: instrumento.descripcion ?? '',
      calif_oficial_id: califOficialId,
      suma_factores_8_16: calcularSumaFactores8a16(fila),
    });
  }

  erroresConsolidados.sort((a, b) => (a.fila ?? 0) - (b.fila ?? 0));
  const filasRechazadas = new Set(erroresConsolidados.map((item) => item.fila)).size;

  return {
    validos: validosEnriquecidos,
    errores: erroresConsolidados,
    totalFilas: resultadoParseo.totalFilas ?? 0,
    filasRechazadas,
    errorEstructural: null,
  };
}
