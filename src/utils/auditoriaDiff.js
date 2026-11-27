import Decimal from 'decimal.js';
import { DECIMALES_TRIBUTARIOS, TODOS_LOS_FACTORES } from './validadorTributario.js';

const DecimalAuditoria = Decimal.clone({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export const CAMPOS_NUMERICOS_TRIBUTARIOS = new Set([
  'monto_reajustado',
  ...TODOS_LOS_FACTORES,
]);

const ORDEN_PRIORITARIO_CAMPOS = [
  'activo',
  'estado_publicacion',
  'instrumento_id',
  'ejercicio_comercial',
  'secuencia_evento',
  'fecha_pago',
  'monto_reajustado',
  'corredora_id',
  'calif_oficial_id',
  'calif_particular_id',
  'carga_id',
  'creado_por',
  'modificado_por',
  ...TODOS_LOS_FACTORES,
];

const ETIQUETAS_CAMPOS = {
  activo: 'Estado activo',
  estado_publicacion: 'Estado publicación',
  instrumento_id: 'Instrumento ID',
  ejercicio_comercial: 'Ejercicio comercial',
  secuencia_evento: 'Secuencia evento',
  fecha_pago: 'Fecha de pago',
  monto_reajustado: 'Monto reajustado',
  corredora_id: 'Corredora ID',
  calif_oficial_id: 'Calificación oficial ID',
  calif_particular_id: 'Calificación particular ID',
  carga_id: 'Carga CSV ID',
  creado_por: 'Creado por',
  modificado_por: 'Modificado por',
};

function esObjetoPlano(valor) {
  return Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor);
}

function obtenerEtiquetaCampo(campo) {
  if (ETIQUETAS_CAMPOS[campo]) {
    return ETIQUETAS_CAMPOS[campo];
  }
  if (campo.startsWith('factor_')) {
    return `Factor ${campo.replace('factor_', '')}`;
  }
  return campo;
}

function intentarParsearDecimal(valor) {
  if (valor === undefined || valor === null || valor === '') {
    return null;
  }

  if (Decimal.isDecimal(valor)) {
    return valor.isFinite() ? new DecimalAuditoria(valor.toString()) : null;
  }

  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) {
      return null;
    }
    return new DecimalAuditoria(valor.toString());
  }

  if (typeof valor === 'string') {
    const limpio = valor.trim();
    if (!limpio) {
      return null;
    }
    try {
      const dec = new DecimalAuditoria(limpio);
      return dec.isFinite() ? dec : null;
    } catch {
      return null;
    }
  }

  return null;
}

function formatearValorCampo(campo, valor, existe) {
  if (!existe) {
    return '—';
  }
  if (valor === null) {
    return 'null';
  }
  if (valor === undefined) {
    return '—';
  }
  if (CAMPOS_NUMERICOS_TRIBUTARIOS.has(campo)) {
    const dec = intentarParsearDecimal(valor);
    if (dec) {
      return dec.toFixed(DECIMALES_TRIBUTARIOS);
    }
  }
  if (typeof valor === 'boolean') {
    return valor ? 'true' : 'false';
  }
  if (typeof valor === 'object') {
    try {
      return JSON.stringify(valor);
    } catch {
      return String(valor);
    }
  }
  return String(valor);
}

function sonValoresIguales(campo, valorAnterior, valorPosterior) {
  if (CAMPOS_NUMERICOS_TRIBUTARIOS.has(campo)) {
    const decAnterior = intentarParsearDecimal(valorAnterior);
    const decPosterior = intentarParsearDecimal(valorPosterior);
    if (decAnterior && decPosterior) {
      return decAnterior.eq(decPosterior);
    }
  }

  if (valorAnterior === valorPosterior) {
    return true;
  }

  if (
    valorAnterior !== null &&
    valorPosterior !== null &&
    typeof valorAnterior === 'object' &&
    typeof valorPosterior === 'object'
  ) {
    try {
      return JSON.stringify(valorAnterior) === JSON.stringify(valorPosterior);
    } catch {
      return false;
    }
  }

  return false;
}

function ordenarClavesCampos(claves) {
  const indicePrioridad = new Map(
    ORDEN_PRIORITARIO_CAMPOS.map((campo, idx) => [campo, idx])
  );

  return [...claves].sort((a, b) => {
    const prioA = indicePrioridad.get(a);
    const prioB = indicePrioridad.get(b);
    if (prioA !== undefined && prioB !== undefined) {
      return prioA - prioB;
    }
    if (prioA !== undefined) {
      return -1;
    }
    if (prioB !== undefined) {
      return 1;
    }
    return a.localeCompare(b);
  });
}

/**
 * Compara dos snapshots JSONB de auditoría y clasifica cada campo en
 * agregado, modificado, eliminado o sin_cambio usando Decimal.js a 8 decimales.
 */
export function calcularDiffAuditoria(valoresAnteriores, valoresPosteriores) {
  const objAnterior = esObjetoPlano(valoresAnteriores) ? valoresAnteriores : null;
  const objPosterior = esObjetoPlano(valoresPosteriores) ? valoresPosteriores : null;

  const conjuntoClaves = new Set([
    ...(objAnterior ? Object.keys(objAnterior) : []),
    ...(objPosterior ? Object.keys(objPosterior) : []),
  ]);

  const clavesOrdenadas = ordenarClavesCampos(conjuntoClaves);

  const campos = [];
  const soloCambios = [];
  const agregados = [];
  const modificados = [];
  const eliminados = [];
  const sinCambio = [];

  for (const campo of clavesOrdenadas) {
    const existeEnAnterior = Boolean(
      objAnterior && Object.prototype.hasOwnProperty.call(objAnterior, campo)
    );
    const existeEnPosterior = Boolean(
      objPosterior && Object.prototype.hasOwnProperty.call(objPosterior, campo)
    );

    const valorAnteriorRaw = existeEnAnterior ? objAnterior[campo] : undefined;
    const valorPosteriorRaw = existeEnPosterior ? objPosterior[campo] : undefined;
    const esNumericoTributario = CAMPOS_NUMERICOS_TRIBUTARIOS.has(campo);

    let estado = 'sin_cambio';
    if (!existeEnAnterior && existeEnPosterior) {
      estado = 'agregado';
    } else if (existeEnAnterior && !existeEnPosterior) {
      estado = 'eliminado';
    } else if (!sonValoresIguales(campo, valorAnteriorRaw, valorPosteriorRaw)) {
      estado = 'modificado';
    }

    const valorAnteriorFormateado = formatearValorCampo(
      campo,
      valorAnteriorRaw,
      existeEnAnterior
    );
    const valorPosteriorFormateado = formatearValorCampo(
      campo,
      valorPosteriorRaw,
      existeEnPosterior
    );

    let diferencia = null;
    if (esNumericoTributario && estado === 'modificado') {
      const decAnt = intentarParsearDecimal(valorAnteriorRaw);
      const decPost = intentarParsearDecimal(valorPosteriorRaw);
      if (decAnt && decPost) {
        const diff = decPost.minus(decAnt);
        const textoDiff = diff.toFixed(DECIMALES_TRIBUTARIOS);
        diferencia = diff.gt(0) ? `+${textoDiff}` : textoDiff;
      }
    }

    const entrada = {
      campo,
      etiqueta: obtenerEtiquetaCampo(campo),
      estado,
      esNumericoTributario,
      valorAnteriorRaw,
      valorPosteriorRaw,
      valorAnteriorFormateado,
      valorPosteriorFormateado,
      diferencia,
    };

    campos.push(entrada);

    if (estado === 'agregado') {
      agregados.push(entrada);
      soloCambios.push(entrada);
    } else if (estado === 'modificado') {
      modificados.push(entrada);
      soloCambios.push(entrada);
    } else if (estado === 'eliminado') {
      eliminados.push(entrada);
      soloCambios.push(entrada);
    } else {
      sinCambio.push(entrada);
    }
  }

  return {
    campos,
    soloCambios,
    agregados,
    modificados,
    eliminados,
    sinCambio,
    resumen: {
      totalCampos: campos.length,
      totalCambios: soloCambios.length,
      agregados: agregados.length,
      modificados: modificados.length,
      eliminados: eliminados.length,
      sinCambio: sinCambio.length,
    },
  };
}

/**
 * Serializa de forma determinista y en texto plano un snapshot JSONB normalizando
 * los campos numéricos tributarios a 8 decimales exactos.
 */
export function formatearSnapshotAuditoria(objetoJsonb) {
  if (!esObjetoPlano(objetoJsonb)) {
    return 'null';
  }

  const clavesOrdenadas = ordenarClavesCampos(Object.keys(objetoJsonb));
  const normalizado = {};

  for (const campo of clavesOrdenadas) {
    const valor = objetoJsonb[campo];
    if (CAMPOS_NUMERICOS_TRIBUTARIOS.has(campo)) {
      const dec = intentarParsearDecimal(valor);
      normalizado[campo] = dec ? dec.toFixed(DECIMALES_TRIBUTARIOS) : valor;
    } else {
      normalizado[campo] = valor;
    }
  }

  return JSON.stringify(normalizado, null, 2);
}

/**
 * Trunca un identificador UUID para visualización compacta en tablas.
 */
export function truncarUuid(valor, longitud = 8) {
  if (valor === null || valor === undefined) {
    return '—';
  }
  const texto = String(valor).trim();
  if (!texto) {
    return '—';
  }
  if (texto.length <= longitud) {
    return texto;
  }
  return `${texto.slice(0, longitud)}…`;
}

/**
 * Sanea texto libre de búsqueda antes de enviarlo a operadores PostgREST (.or / .ilike).
 */
export function sanearTextoBusquedaPostgrest(texto) {
  if (typeof texto !== 'string') {
    return '';
  }

  return texto
    .replace(/[(),*%\\"'\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}
