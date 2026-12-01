import Decimal from 'decimal.js';
import { useEffect, useId, useRef, useState } from 'react';
import { FACTORES_SUMA_8_16 } from '../utils/validadorTributario.js';

const FILAS_POR_PAGINA = 25;

const ETIQUETAS_COLUMNAS_CSV = {
  nemonico: 'Nemónico',
  ejercicio_comercial: 'Ejercicio comercial',
  secuencia_evento: 'Secuencia de evento',
  fecha_pago: 'Fecha de pago',
  monto_reajustado: 'Monto reajustado',
  observacion: 'Observación',
  fila: 'Fila completa',
};

function formatearTamanoArchivo(bytes) {
  if (typeof bytes !== 'number' || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function etiquetaCortaFactor(clave) {
  return clave.replace('factor_', 'F');
}

function renderizarMotivoConCifras(motivo) {
  if (typeof motivo !== 'string' || motivo.length === 0) {
    return '—';
  }

  const partes = motivo.split(/(\b\d+\.\d{8}\b)/g);
  if (partes.length === 1) {
    return motivo;
  }

  return partes.map((parte, idx) => {
    if (/^\d+\.\d{8}$/.test(parte)) {
      const esLimiteOficial = parte === '1.00000000';
      return (
        <span
          key={`${parte}-${idx}`}
          className={
            esLimiteOficial
              ? 'numeric-tabular font-medium text-primary'
              : 'numeric-tabular font-semibold text-error'
          }
        >
          {parte}
        </span>
      );
    }
    return parte;
  });
}

function extraerNemonicoDesdeError(err, motivo) {
  if (typeof err?.nemonico === 'string' && err.nemonico.trim().length > 0) {
    return err.nemonico.trim();
  }
  const matchCatalogo = motivo.match(/nem[oó]nico\s+"([^"]+)"/i);
  if (matchCatalogo?.[1]) {
    return matchCatalogo[1].trim();
  }
  const matchDuplicado = motivo.match(/archivo CSV \(([^,)]+),/i);
  if (matchDuplicado?.[1]) {
    return matchDuplicado[1].trim();
  }
  return null;
}

function obtenerEtiquetaColumnaCSV(columnaRaw, motivo) {
  if (/suma de factores 8 al 16/i.test(motivo)) {
    return {
      titulo: 'Factores 08 al 16',
      subtitulo: 'columnas factor_08 a factor_16',
    };
  }

  const columna = typeof columnaRaw === 'string' ? columnaRaw.trim() : '';
  if (!columna) {
    return {
      titulo: 'Columna no especificada',
      subtitulo: null,
    };
  }

  const claveNormalizada = columna.toLowerCase();
  if (ETIQUETAS_COLUMNAS_CSV[claveNormalizada]) {
    return {
      titulo: ETIQUETAS_COLUMNAS_CSV[claveNormalizada],
      subtitulo: claveNormalizada === 'fila' ? 'toda la fila' : `col. ${columna}`,
    };
  }

  const matchFactor = claveNormalizada.match(/^factor_(\d{1,2})$/);
  if (matchFactor) {
    return {
      titulo: `Factor ${matchFactor[1].padStart(2, '0')}`,
      subtitulo: `col. ${columna}`,
    };
  }

  return {
    titulo: columna,
    subtitulo: `col. ${columna}`,
  };
}

function calcularExcesoSumaFactores(motivo) {
  const matchSuma = motivo.match(/\((\d+\.\d{8})\)/);
  if (!matchSuma?.[1]) {
    return null;
  }
  try {
    const suma = new Decimal(matchSuma[1]);
    const limite = new Decimal('1.00000000');
    if (suma.gt(limite)) {
      return suma.minus(limite).toFixed(8);
    }
  } catch {
    return null;
  }
  return null;
}

function construirGuiaCorreccion(columnaRaw, motivo) {
  const columna = typeof columnaRaw === 'string' ? columnaRaw.trim().toLowerCase() : '';

  if (/suma de factores 8 al 16/i.test(motivo)) {
    const exceso = calcularExcesoSumaFactores(motivo);
    if (exceso) {
      return `Se pasó en ${exceso}. Reduce los valores entre factor_08 y factor_16 en esta fila para que la suma sea menor o igual a 1.00000000.`;
    }
    return 'Reduce los valores entre factor_08 y factor_16 en esta fila para que su suma sea menor o igual a 1.00000000.';
  }

  if (/f[oó]rmula maliciosa|prefijo de f[oó]rmula|prefijo no permitido/i.test(motivo)) {
    if (columna === 'nemonico') {
      return 'La celda parece una fórmula de Excel (empieza por =, +, - o @). Borra ese símbolo inicial y deja solo el código del instrumento.';
    }
    return 'La celda parece una fórmula de Excel (empieza por =, +, - o @). Borra ese símbolo inicial y deja solo el número decimal.';
  }

  if (columna === 'fecha_pago' || /fecha de pago|YYYY-MM-DD/i.test(motivo)) {
    return 'Escribe una fecha válida con formato AAAA-MM-DD (ejemplo: 2025-05-15), sin barras ni texto.';
  }

  if (/no existe en el cat[aá]logo/i.test(motivo)) {
    return 'Verifica que el nemónico coincida exactamente con un instrumento vigente del catálogo (por ejemplo CHILE-AC, ANDINA-B o SQM-B).';
  }

  if (/duplicado/i.test(motivo)) {
    return 'Elimina la fila repetida o corrige el valor en secuencia_evento para que cada evento aparezca una sola vez en el archivo.';
  }

  if (/m[aá]ximo\s+8\s+decimales/i.test(motivo)) {
    return 'Ajusta el valor para que tenga como máximo 8 decimales después del punto (ejemplo: 0.12500000).';
  }

  if (/entero v[aá]lido|debe estar entre|mayor o igual a 1/i.test(motivo)) {
    if (columna === 'ejercicio_comercial') {
      return 'Ingresa un año de 4 dígitos entre 1990 y 2100 sin puntos ni texto (ejemplo: 2025).';
    }
    if (columna === 'secuencia_evento') {
      return 'Ingresa un número entero mayor o igual a 1 sin decimales ni texto (ejemplo: 1001).';
    }
    return 'Ingresa un número entero válido sin decimales ni texto.';
  }

  if (/es obligatorio/i.test(motivo)) {
    if (columna === 'monto_reajustado') {
      return 'Completa esta celda con un monto decimal usando punto como separador (ejemplo: 1542000.50000000).';
    }
    if (/^factor_\d{1,2}$/.test(columna)) {
      return 'Si este factor no aplica, escribe 0.00000000 en lugar de dejar la celda vacía.';
    }
    return 'Completa esta celda en tu archivo CSV; no puede quedar vacía.';
  }

  if (/valor num[eé]rico v[aá]lido|decimal no negativo|mayor o igual a 0/i.test(motivo)) {
    if (columna === 'monto_reajustado') {
      return 'Escribe solo el monto numérico sin signo $, puntos de miles ni texto, usando punto para decimales (ejemplo: 1542000.50000000).';
    }
    return 'Escribe un número decimal positivo o cero usando punto como separador (ejemplo: 0.15000000), sin texto ni símbolos.';
  }

  return 'Revisa y corrige esta celda en tu archivo CSV antes de volver a subirlo.';
}

function traducirErrorCSVParaUI(err) {
  const motivo = typeof err?.motivo === 'string' && err.motivo.trim().length > 0 ? err.motivo.trim() : '—';
  const fila = err?.fila ?? '—';
  const nemonico = extraerNemonicoDesdeError(err, motivo);
  const columnaInfo = obtenerEtiquetaColumnaCSV(err?.columna, motivo);
  const guiaCorreccion = motivo === '—' ? null : construirGuiaCorreccion(err?.columna, motivo);

  return {
    fila,
    nemonico,
    columnaTitulo: columnaInfo.titulo,
    columnaSubtitulo: columnaInfo.subtitulo,
    motivo,
    guiaCorreccion,
  };
}

export function TablaErroresCSV({ errores = [], prefijoKey = 'error', compacto = false }) {
  const paddingCelda = compacto ? 'px-3 py-2.5' : 'px-4 py-3';

  return (
    <div className="min-w-0 overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full border-collapse text-left text-xs">
        <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <tr>
            <th scope="col" className={`whitespace-nowrap ${paddingCelda}`}>
              Dónde revisar
            </th>
            <th scope="col" className={`whitespace-nowrap ${paddingCelda}`}>
              Columna afectada
            </th>
            <th scope="col" className={paddingCelda}>
              Qué pasó y cómo corregirlo
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {errores.map((err, idx) => {
            const detalle = traducirErrorCSVParaUI(err);
            return (
              <tr
                key={`${prefijoKey}-${detalle.fila}-${err?.columna ?? 'col'}-${idx}`}
                className="align-top transition-colors hover:bg-slate-50/70"
              >
                <td className={`whitespace-nowrap ${paddingCelda}`}>
                  <div className="numeric-tabular font-semibold text-primary">
                    Fila {detalle.fila} del CSV
                  </div>
                  {detalle.nemonico && (
                    <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {detalle.nemonico}
                    </div>
                  )}
                </td>
                <td className={`whitespace-nowrap ${paddingCelda}`}>
                  <div className="inline-flex flex-col">
                    <span className="inline-flex w-fit rounded-md border border-error/20 bg-red-50/80 px-2 py-0.5 text-[11px] font-semibold text-error">
                      {detalle.columnaTitulo}
                    </span>
                    {detalle.columnaSubtitulo && (
                      <span className="mt-1 font-mono text-[10px] text-slate-500">
                        {detalle.columnaSubtitulo}
                      </span>
                    )}
                  </div>
                </td>
                <td className={`min-w-[240px] ${paddingCelda} leading-relaxed text-slate-700`}>
                  <p className="text-slate-800">{renderizarMotivoConCifras(detalle.motivo)}</p>
                  {detalle.guiaCorreccion && (
                    <p className="mt-1.5 rounded-md border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600">
                      <span className="font-semibold text-primary">Cómo corregirlo:</span>{' '}
                      {renderizarMotivoConCifras(detalle.guiaCorreccion)}
                    </p>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function DropzoneCSV({
  vistaPrevia = null,
  procesando = false,
  confirmando = false,
  cargandoCatalogos = false,
  onSeleccionarArchivo,
  onConfirmarCarga,
  onLimpiarVistaPrevia,
}) {
  const [arrastrando, setArrastrando] = useState(false);
  const [pestanaActiva, setPestanaActiva] = useState('validos');
  const [paginaValidos, setPaginaValidos] = useState(1);
  const [paginaErrores, setPaginaErrores] = useState(1);

  const inputArchivoRef = useRef(null);
  const inputId = useId();
  const tabValidosId = useId();
  const tabErroresId = useId();
  const panelValidosId = useId();
  const panelErroresId = useId();

  const archivo = vistaPrevia?.archivo ?? null;
  const validos = vistaPrevia?.validos ?? [];
  const errores = vistaPrevia?.errores ?? [];
  const totalFilas = vistaPrevia?.totalFilas ?? 0;
  const filasRechazadas = vistaPrevia?.filasRechazadas ?? 0;
  const errorEstructural = vistaPrevia?.errorEstructural ?? null;
  const hayArchivoCargado = Boolean(vistaPrevia);

  useEffect(() => {
    setPaginaValidos(1);
    setPaginaErrores(1);
    if (vistaPrevia && !vistaPrevia.errorEstructural) {
      if (vistaPrevia.validos.length === 0 && vistaPrevia.errores.length > 0) {
        setPestanaActiva('errores');
      } else {
        setPestanaActiva('validos');
      }
    }
  }, [vistaPrevia]);

  function manejarArchivoElegido(file) {
    if (!file || typeof onSeleccionarArchivo !== 'function') {
      return;
    }
    void onSeleccionarArchivo(file);
  }

  function manejarCambioInput(event) {
    const file = event.target.files?.[0] ?? null;
    manejarArchivoElegido(file);
  }

  function manejarDragOver(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!procesando && !confirmando) {
      setArrastrando(true);
    }
  }

  function manejarDragLeave(event) {
    event.preventDefault();
    event.stopPropagation();
    setArrastrando(false);
  }

  function manejarDrop(event) {
    event.preventDefault();
    event.stopPropagation();
    setArrastrando(false);
    if (procesando || confirmando) {
      return;
    }
    const file = event.dataTransfer?.files?.[0] ?? null;
    manejarArchivoElegido(file);
  }

  function abrirSelectorManual() {
    if (procesando || confirmando) {
      return;
    }
    inputArchivoRef.current?.click();
  }

  function manejarTecladoDropzone(event) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      abrirSelectorManual();
    }
  }

  function manejarLimpiar() {
    if (inputArchivoRef.current) {
      inputArchivoRef.current.value = '';
    }
    if (typeof onLimpiarVistaPrevia === 'function') {
      onLimpiarVistaPrevia();
    }
  }

  const totalPaginasValidos = Math.max(1, Math.ceil(validos.length / FILAS_POR_PAGINA));
  const paginaValidosSegura = Math.min(paginaValidos, totalPaginasValidos);
  const inicioValidos = (paginaValidosSegura - 1) * FILAS_POR_PAGINA;
  const validosPaginados = validos.slice(inicioValidos, inicioValidos + FILAS_POR_PAGINA);

  const totalPaginasErrores = Math.max(1, Math.ceil(errores.length / FILAS_POR_PAGINA));
  const paginaErroresSegura = Math.min(paginaErrores, totalPaginasErrores);
  const inicioErrores = (paginaErroresSegura - 1) * FILAS_POR_PAGINA;
  const erroresPaginados = errores.slice(inicioErrores, inicioErrores + FILAS_POR_PAGINA);

  const deshabilitarConfirmar =
    validos.length === 0 ||
    Boolean(errorEstructural) ||
    procesando ||
    confirmando ||
    cargandoCatalogos;

  return (
    <div className="min-w-0 space-y-5">
      {/* Zona Drag & Drop (expandida en estado inicial, compacta con archivo cargado) */}
      <div className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-sm sm:p-5">
        <input
          id={inputId}
          ref={inputArchivoRef}
          type="file"
          accept=".csv,text/csv"
          onChange={manejarCambioInput}
          disabled={procesando || confirmando}
          className="sr-only"
        />

        {hayArchivoCargado ? (
          <div
            role="button"
            tabIndex={0}
            aria-label="Zona para arrastrar y soltar otro archivo CSV o presionar Enter para reemplazar el archivo actual"
            onClick={abrirSelectorManual}
            onKeyDown={manejarTecladoDropzone}
            onDragOver={manejarDragOver}
            onDragLeave={manejarDragLeave}
            onDrop={manejarDrop}
            className={`flex cursor-pointer flex-col gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 sm:flex-row sm:items-center sm:justify-between ${arrastrando
                ? 'border-accent bg-blue-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:border-accent/60 hover:bg-slate-50'
              } ${procesando || confirmando ? 'cursor-wait opacity-75' : ''}`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-accent">
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="1.7"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                  />
                </svg>
              </span>

              <div className="min-w-0">
                <p className="truncate font-mono text-xs font-semibold text-primary sm:text-sm">
                  {archivo?.name ?? 'Archivo CSV seleccionado'}
                </p>
                <p className="numeric-tabular text-[11px] text-slate-500">
                  {archivo ? formatearTamanoArchivo(archivo.size) : '—'}
                  {typeof vistaPrevia?.tiempoParseoMs === 'number' && vistaPrevia.tiempoParseoMs > 0
                    ? ` · Analizado en ${vistaPrevia.tiempoParseoMs} ms`
                    : ''}
                  {' · '}
                  <span className="font-sans">Arrastra otro .csv aquí para reemplazar</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                abrirSelectorManual();
              }}
              disabled={procesando || confirmando}
              className="shrink-0 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
            >
              Cambiar archivo
            </button>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            aria-label="Zona para arrastrar y soltar archivo CSV o presionar Enter para seleccionar archivo"
            onClick={abrirSelectorManual}
            onKeyDown={manejarTecladoDropzone}
            onDragOver={manejarDragOver}
            onDragLeave={manejarDragLeave}
            onDrop={manejarDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-9 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 ${arrastrando
                ? 'border-accent bg-blue-50/70'
                : 'border-slate-300 bg-slate-50/50 hover:border-accent/60 hover:bg-slate-50'
              } ${procesando || confirmando ? 'cursor-wait opacity-75' : ''}`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-accent">
              <svg
                className="h-6 w-6"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.7"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z"
                />
              </svg>
            </span>

            <p className="mt-3.5 text-sm font-semibold text-primary sm:text-base">
              {procesando
                ? 'Analizando estructura, fórmulas y factores con Decimal.js...'
                : arrastrando
                  ? 'Suelta el archivo CSV aquí para previsualizarlo'
                  : 'Arrastra tu archivo CSV aquí o haz clic para seleccionarlo'}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Formato <code className="font-mono">.csv</code> separado por coma (<code className="font-mono">,</code>), UTF-8 · Máximo 5 MB y 10.000 filas · Validación automática a 8 decimales
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              Columnas requeridas: <code className="font-mono">nemonico</code>,{' '}
              <code className="font-mono">ejercicio_comercial</code>,{' '}
              <code className="font-mono">secuencia_evento</code>,{' '}
              <code className="font-mono">fecha_pago</code>,{' '}
              <code className="font-mono">monto_reajustado</code> y{' '}
              <code className="font-mono">factor_08</code>..<code className="font-mono">factor_16</code>.
            </p>
          </div>
        )}
      </div>

      {/* Error estructural */}
      {errorEstructural && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-error/30 bg-red-50 p-4 text-sm text-error sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0">
            <p className="font-semibold">No se pudo procesar el archivo CSV</p>
            <p className="mt-0.5 text-xs text-red-800">{errorEstructural}</p>
          </div>
          <button
            type="button"
            onClick={manejarLimpiar}
            className="shrink-0 self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-error transition-colors hover:bg-red-50 sm:self-auto"
          >
            Limpiar selección
          </button>
        </div>
      )}

      {/* Tarjeta Resultado de Validación Previa (FB-04) */}
      {vistaPrevia && !errorEstructural && (
        <section
          aria-label="Vista previa de validación CSV"
          className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface shadow-sm"
        >
          {/* Cabecera con nombre de archivo, chips pastel y acciones */}
          <div className="flex flex-col gap-4 border-b border-slate-100 p-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <svg
                  className="h-4 w-4 shrink-0 text-accent"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="1.8"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                  />
                </svg>
                <h2 className="text-base font-semibold text-primary">
                  Resultado de Validación Previa
                </h2>
                {archivo?.name && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="max-w-full truncate font-mono text-xs font-medium text-slate-600 sm:text-sm">
                      {archivo.name}
                    </span>
                  </>
                )}
              </div>

              {/* Chips resumen en estilo pastel coherente con UX-2 */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-1 text-xs text-slate-700">
                  <strong className="numeric-tabular font-semibold text-primary">{totalFilas}</strong>
                  <span>Total filas leídas</span>
                </span>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-success/20 bg-emerald-50 px-2.5 py-1 text-xs text-success">
                  <strong className="numeric-tabular font-semibold">{validos.length}</strong>
                  <span>Válidas listas para guardar</span>
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${filasRechazadas > 0
                      ? 'border-error/20 bg-red-50 text-error'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                >
                  <strong className="numeric-tabular font-semibold">{filasRechazadas}</strong>
                  <span>Filas con error excluidas</span>
                </span>
              </div>
            </div>

            {/* Acciones principales */}
            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={manejarLimpiar}
                disabled={confirmando || procesando}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                Descartar
              </button>

              <button
                type="button"
                onClick={onConfirmarCarga}
                disabled={deshabilitarConfirmar}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
              >
                {confirmando && (
                  <svg
                    className="h-4 w-4 animate-spin"
                    fill="none"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="3.5"
                    />
                    <path
                      className="opacity-90"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z"
                    />
                  </svg>
                )}
                {confirmando
                  ? 'Confirmando carga...'
                  : `Confirmar Carga (${validos.length} ${validos.length === 1 ? 'válida' : 'válidas'})`}
              </button>
            </div>
          </div>

          {/* Nota contextual de tranquilidad (carga mixta) o indicación de 0 filas válidas */}
          {validos.length > 0 && filasRechazadas > 0 && (
            <div
              role="note"
              className="mx-5 mt-4 flex items-start gap-2.5 rounded-lg border border-accent/20 bg-blue-50/60 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700"
            >
              <svg
                className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.8"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"
                />
              </svg>
              <p>
                Solo se guardarán las{' '}
                <strong className="numeric-tabular font-semibold text-primary">
                  {validos.length}
                </strong>{' '}
                {validos.length === 1 ? 'fila válida' : 'filas válidas'}. El archivo original y el
                detalle de las filas rechazadas quedarán respaldados en tu historial.
              </p>
            </div>
          )}

          {validos.length === 0 && (
            <div
              role="note"
              className="mx-5 mt-4 flex items-start gap-2.5 rounded-lg border border-warning/25 bg-amber-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-warning"
            >
              <svg
                className="mt-0.5 h-4 w-4 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.8"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
                />
              </svg>
              <p>
                No hay filas válidas para guardar en este archivo. La confirmación está deshabilitada
                hasta que corrijas las observaciones y vuelvas a subir el CSV.
              </p>
            </div>
          )}

          {/* Pestañas limpias (Registros válidos vs Filas con error) */}
          <div
            role="tablist"
            aria-label="Resultados del análisis CSV"
            className="mt-4 flex flex-wrap gap-6 border-b border-slate-200 px-5"
          >
            <button
              id={tabValidosId}
              type="button"
              role="tab"
              aria-selected={pestanaActiva === 'validos'}
              aria-controls={panelValidosId}
              onClick={() => setPestanaActiva('validos')}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition-colors sm:text-sm ${pestanaActiva === 'validos'
                  ? 'border-accent text-accent'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-primary'
                }`}
            >
              <span>Registros válidos</span>
              <span className="numeric-tabular text-xs">({validos.length})</span>
            </button>

            <button
              id={tabErroresId}
              type="button"
              role="tab"
              aria-selected={pestanaActiva === 'errores'}
              aria-controls={panelErroresId}
              onClick={() => setPestanaActiva('errores')}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 text-xs font-semibold transition-colors sm:text-sm ${pestanaActiva === 'errores'
                  ? 'border-error text-error'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-primary'
                }`}
            >
              <span>Filas con error</span>
              <span className="numeric-tabular text-xs">({errores.length})</span>
            </button>
          </div>

          <div className="min-w-0 p-5">
            {/* Panel 1: Registros válidos */}
            {pestanaActiva === 'validos' && (
              <div
                id={panelValidosId}
                role="tabpanel"
                aria-labelledby={tabValidosId}
                className="min-w-0 space-y-3"
              >
                {validos.length === 0 ? (
                  <div className="rounded-lg border border-slate-200 bg-bg-app p-6 text-center text-sm text-slate-600">
                    Ninguna fila superó las validaciones tributarias. Revisa la pestaña{' '}
                    <strong className="font-semibold text-primary">Filas con error</strong> para
                    corregir el archivo.
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 overflow-x-auto rounded-lg border border-slate-200">
                      <table className="min-w-full border-collapse text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th
                              scope="col"
                              className="sticky left-0 z-10 min-w-[170px] border-r border-slate-200 bg-slate-50 px-3.5 py-3"
                            >
                              Instrumento
                            </th>
                            <th scope="col" className="whitespace-nowrap px-3.5 py-3">
                              Fila
                            </th>
                            <th scope="col" className="whitespace-nowrap px-3.5 py-3">
                              Ejercicio / Sec.
                            </th>
                            <th scope="col" className="whitespace-nowrap px-3.5 py-3">
                              Fecha Pago
                            </th>
                            <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-right">
                              Monto Reajustado
                            </th>
                            <th scope="col" className="whitespace-nowrap px-3.5 py-3 text-right">
                              Suma F8–F16
                            </th>
                            {FACTORES_SUMA_8_16.map((clave) => (
                              <th
                                key={clave}
                                scope="col"
                                className="whitespace-nowrap px-2.5 py-3 text-right"
                              >
                                {etiquetaCortaFactor(clave)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {validosPaginados.map((fila) => (
                            <tr
                              key={`${fila._fila}-${fila.instrumento_id}-${fila.secuencia_evento}`}
                              className="transition-colors hover:bg-slate-50/70"
                            >
                              <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3.5 py-3">
                                <div className="flex flex-col gap-0.5">
                                  <span className="font-semibold text-primary">
                                    {fila.nemonico}
                                  </span>
                                  <span className="max-w-[155px] truncate text-[11px] text-slate-500">
                                    {fila.descripcion_instrumento}
                                  </span>
                                  {fila.calif_oficial_id && (
                                    <span
                                      title="Sobrescribe el dato oficial de Bolsa solo para tu corredora"
                                      className="inline-flex w-fit cursor-help items-center rounded-full bg-badge-bolsa-bg px-2 py-0.5 text-[10px] font-semibold text-badge-bolsa-text"
                                    >
                                      Ajuste sobre oficial
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="numeric-tabular whitespace-nowrap px-3.5 py-3 text-slate-600">
                                #{fila._fila}
                              </td>
                              <td className="numeric-tabular whitespace-nowrap px-3.5 py-3 text-primary">
                                {fila.ejercicio_comercial} · #{fila.secuencia_evento}
                              </td>
                              <td className="numeric-tabular whitespace-nowrap px-3.5 py-3 text-slate-700">
                                {fila.fecha_pago}
                              </td>
                              <td className="numeric-tabular whitespace-nowrap px-3.5 py-3 text-right font-medium text-primary">
                                {fila.monto_reajustado}
                              </td>
                              <td className="whitespace-nowrap px-3.5 py-3 text-right">
                                <span className="numeric-tabular inline-flex rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-success">
                                  {fila.suma_factores_8_16}
                                </span>
                              </td>
                              {FACTORES_SUMA_8_16.map((clave) => (
                                <td
                                  key={clave}
                                  className="numeric-tabular whitespace-nowrap px-2.5 py-3 text-right text-slate-700"
                                >
                                  {fila[clave]}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {totalPaginasValidos > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <span className="numeric-tabular">
                          Mostrando {inicioValidos + 1}–
                          {Math.min(inicioValidos + FILAS_POR_PAGINA, validos.length)} de{' '}
                          {validos.length} registros válidos
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPaginaValidos((p) => Math.max(1, p - 1))}
                            disabled={paginaValidosSegura <= 1}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-primary hover:bg-slate-50 disabled:opacity-50"
                          >
                            Anterior
                          </button>
                          <span className="numeric-tabular">
                            Página {paginaValidosSegura} de {totalPaginasValidos}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPaginaValidos((p) => Math.min(totalPaginasValidos, p + 1))
                            }
                            disabled={paginaValidosSegura >= totalPaginasValidos}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-primary hover:bg-slate-50 disabled:opacity-50"
                          >
                            Siguiente
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Panel 2: Filas con error */}
            {pestanaActiva === 'errores' && (
              <div
                id={panelErroresId}
                role="tabpanel"
                aria-labelledby={tabErroresId}
                className="min-w-0 space-y-3"
              >
                {errores.length === 0 ? (
                  <div className="rounded-lg border border-success/25 bg-emerald-50/70 p-6 text-center text-sm text-success">
                    No se detectaron errores en el archivo. Todas las filas están listas para guardar.
                  </div>
                ) : (
                  <>
                    <TablaErroresCSV
                      errores={erroresPaginados}
                      prefijoKey={`previa-${inicioErrores}`}
                    />

                    {totalPaginasErrores > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <span className="numeric-tabular">
                          Mostrando {inicioErrores + 1}–
                          {Math.min(inicioErrores + FILAS_POR_PAGINA, errores.length)} de{' '}
                          {errores.length} incidencias
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPaginaErrores((p) => Math.max(1, p - 1))}
                            disabled={paginaErroresSegura <= 1}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-primary hover:bg-slate-50 disabled:opacity-50"
                          >
                            Anterior
                          </button>
                          <span className="numeric-tabular">
                            Página {paginaErroresSegura} de {totalPaginasErrores}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPaginaErrores((p) => Math.min(totalPaginasErrores, p + 1))
                            }
                            disabled={paginaErroresSegura >= totalPaginasErrores}
                            className="rounded border border-slate-300 bg-white px-2.5 py-1 font-medium text-primary hover:bg-slate-50 disabled:opacity-50"
                          >
                            Siguiente
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
