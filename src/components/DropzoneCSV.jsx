import { useEffect, useId, useRef, useState } from 'react';
import { FACTORES_SUMA_8_16 } from '../utils/validadorTributario.js';

const FILAS_POR_PAGINA = 25;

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

export default function DropzoneCSV({
  vistaPrevia = null,
  procesando = false,
  confirmando = false,
  cargandoCatalogos = false,
  onSeleccionarArchivo,
  onConfirmarCarga,
  onLimpiarVistaPrevia,
  onDescargarPlantilla,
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
    <div className="space-y-5">
      {/* Zona Drag & Drop + descarga de plantilla */}
      <div className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-primary">
              1. Seleccionar archivo CSV tributario
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Delimitador coma (<code className="font-mono">,</code>), codificación UTF-8, máximo 5 MB y hasta 10.000 filas por carga.
            </p>
          </div>

          <button
            type="button"
            onClick={onDescargarPlantilla}
            disabled={confirmando}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg
              className="h-4 w-4 text-accent"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.8"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"
              />
            </svg>
            Descargar plantilla CSV
          </button>
        </div>

        <input
          id={inputId}
          ref={inputArchivoRef}
          type="file"
          accept=".csv,text/csv"
          onChange={manejarCambioInput}
          disabled={procesando || confirmando}
          className="sr-only"
        />

        <div
          role="button"
          tabIndex={0}
          aria-label="Zona para arrastrar y soltar archivo CSV o presionar Enter para seleccionar archivo"
          onClick={abrirSelectorManual}
          onKeyDown={manejarTecladoDropzone}
          onDragOver={manejarDragOver}
          onDragLeave={manejarDragLeave}
          onDrop={manejarDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-accent/40 ${
            arrastrando
              ? 'border-accent bg-blue-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-accent/60 hover:bg-slate-50'
          } ${procesando || confirmando ? 'cursor-wait opacity-75' : ''}`}
        >
          <svg
            className="h-10 w-10 text-accent"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="1.5"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 16.5V9.75m0 0l3 3m-3-3l-3 3M6.75 19.5a4.5 4.5 0 01-1.41-8.775 5.25 5.25 0 0110.233-2.33 3 3 0 013.758 3.848A3.752 3.752 0 0118 19.5H6.75z"
            />
          </svg>

          <p className="mt-3 text-sm font-semibold text-primary">
            {procesando
              ? 'Analizando estructura, fórmulas y factores con Decimal.js...'
              : arrastrando
                ? 'Suelta el archivo CSV aquí para previsualizarlo'
                : 'Arrastra y suelta tu archivo .csv aquí, o haz clic para seleccionarlo'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Columnas obligatorias: <code className="font-mono">nemonico</code>,{' '}
            <code className="font-mono">ejercicio_comercial</code>,{' '}
            <code className="font-mono">secuencia_evento</code>,{' '}
            <code className="font-mono">fecha_pago</code>,{' '}
            <code className="font-mono">monto_reajustado</code> y{' '}
            <code className="font-mono">factor_08</code>..
            <code className="font-mono">factor_16</code>.
          </p>

          {archivo && (
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-primary shadow-2xs">
              <span className="font-semibold">{archivo.name}</span>
              <span className="text-slate-400">·</span>
              <span className="numeric-tabular text-slate-600">
                {formatearTamanoArchivo(archivo.size)}
              </span>
              {typeof vistaPrevia?.tiempoParseoMs === 'number' && vistaPrevia.tiempoParseoMs > 0 && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="numeric-tabular text-slate-500">
                    Analizado en {vistaPrevia.tiempoParseoMs} ms
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Error estructural */}
      {errorEstructural && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-error/30 bg-red-50 p-4 text-sm text-error sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-semibold">No se pudo procesar el archivo CSV</p>
            <p className="mt-0.5 text-xs text-red-800">{errorEstructural}</p>
          </div>
          <button
            type="button"
            onClick={manejarLimpiar}
            className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-error hover:bg-red-50"
          >
            Limpiar selección
          </button>
        </div>
      )}

      {/* Vista previa obligatoria FB-04 */}
      {vistaPrevia && !errorEstructural && (
        <section
          aria-label="Vista previa de validación CSV"
          className="space-y-4 rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-primary">
              2. Vista Previa Obligatoria antes de Confirmar
            </h2>
            <span className="text-xs text-slate-500">
              Validación local ejecutada sin escritura previa en base de datos
            </span>
          </div>

          {/* Tarjetas resumen */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <article className="rounded-lg border border-slate-200 bg-bg-app p-4">
              <p className="text-xs font-medium text-slate-500">Total filas leídas</p>
              <p className="numeric-tabular mt-1 text-2xl font-semibold text-primary">
                {totalFilas}
              </p>
            </article>

            <article className="rounded-lg border border-success/25 bg-emerald-50/70 p-4">
              <p className="text-xs font-medium text-success">Válidas listas para guardar</p>
              <p className="numeric-tabular mt-1 text-2xl font-semibold text-success">
                {validos.length}
              </p>
            </article>

            <article
              className={`rounded-lg border p-4 ${
                filasRechazadas > 0
                  ? 'border-error/25 bg-red-50/70'
                  : 'border-slate-200 bg-bg-app'
              }`}
            >
              <p
                className={`text-xs font-medium ${
                  filasRechazadas > 0 ? 'text-error' : 'text-slate-500'
                }`}
              >
                Filas con error excluidas
              </p>
              <p
                className={`numeric-tabular mt-1 text-2xl font-semibold ${
                  filasRechazadas > 0 ? 'text-error' : 'text-slate-600'
                }`}
              >
                {filasRechazadas}
              </p>
            </article>
          </div>

          {/* Banner informativo explícito FB-04 */}
          <div
            role="note"
            className="rounded-lg border border-accent/25 bg-blue-50/70 px-4 py-3 text-xs leading-relaxed text-primary"
          >
            <strong className="font-semibold">Carga selectiva controlada:</strong> Al confirmar, el
            archivo original se respaldará en el bucket privado{' '}
            <code className="font-mono">cargas-csv-privado</code>, se persistirán{' '}
            <strong className="font-semibold">únicamente las filas válidas</strong> en{' '}
            <code className="font-mono">calificacion_particular</code> y todas las filas con error
            quedarán excluidas y documentadas en el registro de control{' '}
            <code className="font-mono">errores_validacion</code>.
          </div>

          {/* Pestañas independientes: Registros válidos vs Filas con error */}
          <div
            role="tablist"
            aria-label="Resultados del análisis CSV"
            className="flex flex-wrap gap-2 border-b border-slate-200 pb-2"
          >
            <button
              id={tabValidosId}
              type="button"
              role="tab"
              aria-selected={pestanaActiva === 'validos'}
              aria-controls={panelValidosId}
              onClick={() => setPestanaActiva('validos')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                pestanaActiva === 'validos'
                  ? 'bg-primary text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>Registros válidos</span>
              <span
                className={`numeric-tabular rounded-full px-2 py-0.5 text-[11px] ${
                  pestanaActiva === 'validos'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-100 text-success'
                }`}
              >
                {validos.length}
              </span>
            </button>

            <button
              id={tabErroresId}
              type="button"
              role="tab"
              aria-selected={pestanaActiva === 'errores'}
              aria-controls={panelErroresId}
              onClick={() => setPestanaActiva('errores')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                pestanaActiva === 'errores'
                  ? 'bg-error text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>Filas con error</span>
              <span
                className={`numeric-tabular rounded-full px-2 py-0.5 text-[11px] ${
                  pestanaActiva === 'errores'
                    ? 'bg-white/20 text-white'
                    : errores.length > 0
                      ? 'bg-red-100 text-error'
                      : 'bg-slate-200 text-slate-600'
                }`}
              >
                {errores.length}
              </span>
            </button>
          </div>

          {/* Panel 1: Registros válidos */}
          {pestanaActiva === 'validos' && (
            <div
              id={panelValidosId}
              role="tabpanel"
              aria-labelledby={tabValidosId}
              className="space-y-3"
            >
              {validos.length === 0 ? (
                <div className="rounded-lg border border-slate-200 bg-bg-app p-6 text-center text-sm text-slate-600">
                  Ninguna fila superó las validaciones tributarias. Revisa la pestaña{' '}
                  <strong className="font-semibold text-primary">Filas con error</strong> para
                  corregir el archivo.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="min-w-full border-collapse text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-600">
                        <tr>
                          <th
                            scope="col"
                            className="sticky left-0 z-10 min-w-[180px] border-r border-slate-200 bg-slate-50 px-3 py-2.5"
                          >
                            Instrumento
                          </th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                            Fila
                          </th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                            Ejercicio / Sec.
                          </th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                            Fecha Pago
                          </th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">
                            Monto Reajustado
                          </th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">
                            Suma F8–F16
                          </th>
                          {FACTORES_SUMA_8_16.map((clave) => (
                            <th
                              key={clave}
                              scope="col"
                              className="whitespace-nowrap px-2.5 py-2.5 text-right"
                            >
                              {etiquetaCortaFactor(clave)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {validosPaginados.map((fila) => (
                          <tr
                            key={`${fila._fila}-${fila.instrumento_id}-${fila.secuencia_evento}`}
                            className="hover:bg-slate-50/70"
                          >
                            <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2.5">
                              <div className="flex flex-col gap-0.5">
                                <span className="font-semibold text-primary">{fila.nemonico}</span>
                                <span className="max-w-[160px] truncate text-[11px] text-slate-500">
                                  {fila.descripcion_instrumento}
                                </span>
                                {fila.calif_oficial_id && (
                                  <span className="inline-flex w-fit items-center rounded-full bg-badge-bolsa-bg px-2 py-0.5 text-[10px] font-semibold text-badge-bolsa-text">
                                    Enlaza oficial
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="numeric-tabular whitespace-nowrap px-3 py-2.5 text-slate-600">
                              #{fila._fila}
                            </td>
                            <td className="numeric-tabular whitespace-nowrap px-3 py-2.5 text-primary">
                              {fila.ejercicio_comercial} · #{fila.secuencia_evento}
                            </td>
                            <td className="numeric-tabular whitespace-nowrap px-3 py-2.5 text-slate-700">
                              {fila.fecha_pago}
                            </td>
                            <td className="numeric-tabular whitespace-nowrap px-3 py-2.5 text-right font-medium text-primary">
                              {fila.monto_reajustado}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right">
                              <span className="numeric-tabular inline-flex rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-success">
                                {fila.suma_factores_8_16}
                              </span>
                            </td>
                            {FACTORES_SUMA_8_16.map((clave) => (
                              <td
                                key={clave}
                                className="numeric-tabular whitespace-nowrap px-2.5 py-2.5 text-right text-slate-700"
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
              className="space-y-3"
            >
              {errores.length === 0 ? (
                <div className="rounded-lg border border-success/25 bg-emerald-50/70 p-6 text-center text-sm text-success">
                  No se detectaron errores en el archivo. Todas las filas están listas para guardar.
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-lg border border-red-200">
                    <table className="min-w-full border-collapse text-left text-xs">
                      <thead className="border-b border-red-200 bg-red-50 font-semibold uppercase tracking-wider text-error">
                        <tr>
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                            Fila CSV
                          </th>
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                            Columna afectada
                          </th>
                          <th scope="col" className="px-3 py-2.5">
                            Motivo del rechazo
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-red-100 bg-white">
                        {erroresPaginados.map((err, idx) => (
                          <tr key={`${err.fila}-${err.columna}-${inicioErrores + idx}`}>
                            <td className="numeric-tabular whitespace-nowrap px-3 py-2.5 font-semibold text-error">
                              Fila {err.fila}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5">
                              <span className="inline-flex rounded bg-red-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-error">
                                {err.columna}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-slate-700">{err.motivo}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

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

          {/* Barra inferior de confirmación */}
          <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={manejarLimpiar}
              disabled={confirmando || procesando}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              Cancelar / Limpiar
            </button>

            <button
              type="button"
              onClick={onConfirmarCarga}
              disabled={deshabilitarConfirmar}
              className="inline-flex items-center justify-center rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              {confirmando
                ? 'Confirmando carga...'
                : `Confirmar Carga (${validos.length} ${validos.length === 1 ? 'válida' : 'válidas'})`}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
