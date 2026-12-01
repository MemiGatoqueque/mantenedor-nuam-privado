import { useState } from 'react';
import { Link } from 'react-router-dom';
import DropzoneCSV, { TablaErroresCSV } from '../components/DropzoneCSV.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useCargaMasiva } from '../hooks/useCargaMasiva.js';
import { PanelCargando, EtiquetaCargando } from '../components/Cargando.jsx';

function formatearFechaHora(isoString) {
  if (!isoString) {
    return '—';
  }
  const fecha = new Date(isoString);
  if (Number.isNaN(fecha.getTime())) {
    return '—';
  }
  return fecha.toLocaleString('es-CL', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function obtenerEstadoCarga(carga) {
  if (carga.filas_rechazadas === 0) {
    return {
      etiqueta: 'Completada',
      clases: 'border-success/20 bg-emerald-50 text-success',
    };
  }
  if (carga.filas_validas > 0) {
    return {
      etiqueta: 'Parcial con observaciones',
      clases: 'border-warning/25 bg-amber-50 text-warning',
    };
  }
  return {
    etiqueta: 'Con errores',
    clases: 'border-error/20 bg-red-50 text-error',
  };
}

function IconoCheckPaso() {
  return (
    <svg
      className="h-3.5 w-3.5"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth="2.5"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  );
}

export default function VistaCargaCSV() {
  const { razonSocial } = useAuth();
  const {
    cargandoCatalogos,
    errorCatalogos,
    vistaPrevia,
    procesando,
    confirmando,
    progresoCarga,
    errorOperacion,
    resultadoCarga,
    historialCargas,
    cargandoHistorial,
    errorHistorial,
    procesarArchivoCSV,
    confirmarCarga,
    limpiarVistaPrevia,
    cargarHistorialCargas,
    generarPlantillaCSV,
  } = useCargaMasiva();

  const [cargaDetalleAbiertaId, setCargaDetalleAbiertaId] = useState(null);

  function alternarDetalleErrores(cargaId) {
    setCargaDetalleAbiertaId((prev) => (prev === cargaId ? null : cargaId));
  }

  const hayVistaPreviaValida = Boolean(vistaPrevia && !vistaPrevia.errorEstructural);
  const pasoActivo = resultadoCarga ? 4 : hayVistaPreviaValida || confirmando ? 3 : 2;

  return (
    <section className="min-w-0 space-y-5">
      {/* Encabezado limpio coherente con UX-2 y UX-3 */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl">
            Carga Masiva CSV
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sube una planilla para validar automáticamente todas las filas de{' '}
            <strong className="font-semibold text-primary">
              {razonSocial ?? 'tu corredora'}
            </strong>{' '}
            antes de guardarlas.
          </p>
        </div>

        <Link
          to="/dashboard"
          className="inline-flex shrink-0 items-center justify-center self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-slate-50 sm:self-auto"
        >
          Volver al Dashboard
        </Link>
      </header>

      {/* Franja de guía progresiva en 3 pasos */}
      <ol
        aria-label="Pasos para realizar una carga masiva CSV"
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {/* Paso 1 */}
        <li
          className={`min-w-0 rounded-xl border bg-bg-surface p-4 shadow-xs transition-colors ${pasoActivo >= 3 ? 'border-success/25 bg-emerald-50/20' : 'border-slate-200'
            }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`numeric-tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${pasoActivo >= 3
                  ? 'bg-emerald-100 text-success'
                  : 'bg-blue-50 text-accent'
                }`}
            >
              {pasoActivo >= 3 ? <IconoCheckPaso /> : '1'}
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold text-primary">Descarga la plantilla</p>
              <p className="text-xs leading-relaxed text-slate-600">
                Usa el formato oficial con columnas ordenadas y valores de ejemplo.
              </p>
              <button
                type="button"
                onClick={generarPlantillaCSV}
                disabled={confirmando}
                className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-accent transition-colors hover:text-primary disabled:cursor-not-allowed disabled:opacity-60"
              >
                <svg
                  className="h-3.5 w-3.5 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="2"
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
          </div>
        </li>

        {/* Paso 2 */}
        <li
          aria-current={pasoActivo === 2 ? 'step' : undefined}
          className={`min-w-0 rounded-xl border bg-bg-surface p-4 shadow-xs transition-colors ${pasoActivo === 2
              ? 'border-accent/45 ring-1 ring-accent/15'
              : pasoActivo >= 3
                ? 'border-success/25 bg-emerald-50/20'
                : 'border-slate-200'
            }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`numeric-tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${pasoActivo >= 3
                  ? 'bg-emerald-100 text-success'
                  : pasoActivo === 2
                    ? 'bg-accent text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
            >
              {pasoActivo >= 3 ? <IconoCheckPaso /> : '2'}
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold text-primary">Sube y revisa el resultado</p>
              <p className="text-xs leading-relaxed text-slate-600">
                Validación automática en tu navegador con precisión exacta a 8 decimales.
              </p>
            </div>
          </div>
        </li>

        {/* Paso 3 */}
        <li
          aria-current={pasoActivo === 3 ? 'step' : undefined}
          className={`min-w-0 rounded-xl border bg-bg-surface p-4 shadow-xs transition-colors ${pasoActivo === 3
              ? 'border-accent/45 ring-1 ring-accent/15'
              : pasoActivo >= 4
                ? 'border-success/25 bg-emerald-50/20'
                : 'border-slate-200'
            }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`numeric-tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${pasoActivo >= 4
                  ? 'bg-emerald-100 text-success'
                  : pasoActivo === 3
                    ? 'bg-accent text-white'
                    : 'bg-slate-100 text-slate-500'
                }`}
            >
              {pasoActivo >= 4 ? <IconoCheckPaso /> : '3'}
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold text-primary">Confirma la carga</p>
              <p className="text-xs leading-relaxed text-slate-600">
                Se guardan únicamente las filas válidas y se respalda el archivo en tu historial.
              </p>
            </div>
          </div>
        </li>
      </ol>

      {errorCatalogos && (
        <div
          role="alert"
          className="rounded-lg border border-error/30 bg-red-50 px-4 py-3 text-sm text-error"
        >
          {errorCatalogos}
        </div>
      )}

      {errorOperacion && (
        <div
          role="alert"
          className="rounded-lg border border-error/30 bg-red-50 px-4 py-3 text-sm text-error"
        >
          {errorOperacion}
        </div>
      )}

      {/* Barra de progreso durante confirmación */}
      {confirmando && progresoCarga && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-accent/30 bg-blue-50/70 p-4 shadow-xs"
        >
          <div className="flex items-center justify-between gap-3 text-xs font-semibold text-primary">
            <span>{progresoCarga.etapa}</span>
            <span className="numeric-tabular">{progresoCarga.porcentaje}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-accent transition-all duration-300"
              style={{ width: `${progresoCarga.porcentaje}%` }}
            />
          </div>
          <p className="numeric-tabular mt-1.5 text-[11px] text-slate-600">
            Registros válidos procesados: {progresoCarga.procesados} / {progresoCarga.total}
          </p>
        </div>
      )}

      {/* Resumen final tras guardar */}
      {resultadoCarga && (
        <div
          role="status"
          className="rounded-xl border border-success/25 bg-emerald-50/80 p-5 shadow-xs"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-1.5">
              <h2 className="text-base font-semibold text-success sm:text-lg">
                Carga masiva confirmada y respaldada correctamente
              </h2>
              <p className="text-sm text-slate-700">
                Se guardaron{' '}
                <strong className="numeric-tabular font-semibold text-primary">
                  {resultadoCarga.filasValidas}
                </strong>{' '}
                {resultadoCarga.filasValidas === 1 ? 'registro válido' : 'registros válidos'} de{' '}
                <span className="numeric-tabular font-medium">{resultadoCarga.totalFilas}</span>{' '}
                {resultadoCarga.totalFilas === 1 ? 'fila leída' : 'filas leídas'} en{' '}
                <code className="break-all font-mono text-xs">{resultadoCarga.nombreArchivo}</code>.
                {resultadoCarga.filasRechazadas > 0 && (
                  <>
                    {' '}
                    {resultadoCarga.filasRechazadas === 1 ? 'La' : 'Las'}{' '}
                    <strong className="numeric-tabular font-semibold text-error">
                      {resultadoCarga.filasRechazadas}
                    </strong>{' '}
                    {resultadoCarga.filasRechazadas === 1
                      ? 'fila con observaciones quedó excluida y disponible'
                      : 'filas con observaciones quedaron excluidas y disponibles'}{' '}
                    en tu historial.
                  </>
                )}
              </p>
              <details className="text-xs text-slate-600">
                <summary className="cursor-pointer select-none font-medium text-slate-600 transition-colors hover:text-primary">
                  Ver referencia técnica de respaldo
                </summary>
                <p className="mt-1.5">
                  Respaldo privado:{' '}
                  <code className="break-all rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-primary">
                    cargas-csv-privado/{resultadoCarga.rutaStorage}
                  </code>
                </p>
              </details>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <Link
                to="/dashboard"
                className="inline-flex items-center rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary"
              >
                Ir al Dashboard
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Selector CSV + Vista previa FB-04 */}
      <DropzoneCSV
        vistaPrevia={vistaPrevia}
        procesando={procesando}
        confirmando={confirmando}
        cargandoCatalogos={cargandoCatalogos}
        onSeleccionarArchivo={procesarArchivoCSV}
        onConfirmarCarga={confirmarCarga}
        onLimpiarVistaPrevia={limpiarVistaPrevia}
        onDescargarPlantilla={generarPlantillaCSV}
      />

      {/* Historial de Cargas Recientes */}
      <section
        aria-label="Historial reciente de cargas CSV"
        className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface shadow-sm"
      >
        <div className="flex flex-col gap-2 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-primary">
              Historial de Cargas Recientes
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Archivos respaldados en almacenamiento privado y observaciones registradas por carga.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void cargarHistorialCargas()}
            disabled={cargandoHistorial || confirmando}
            className="shrink-0 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
          >
            <EtiquetaCargando cargando={cargandoHistorial}>{cargandoHistorial ? 'Actualizando...' : 'Actualizar historial'}</EtiquetaCargando>
          </button>
        </div>

        <div className="min-w-0 p-5 pt-4">
          {errorHistorial && (
            <div
              role="alert"
              className="mb-3 rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-xs text-error"
            >
              {errorHistorial}
            </div>
          )}

          {cargandoHistorial && historialCargas.length === 0 ? (
            <PanelCargando filas={2} titulo={false} etiqueta="Cargando historial..." className="p-4 shadow-none" />
          ) : historialCargas.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-bg-app p-6 text-center text-sm text-slate-600">
              Tu corredora aún no registra cargas masivas CSV.
            </div>
          ) : (
            <div className="min-w-0 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">
                      Fecha y hora
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Archivo
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">
                      Estado
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">
                      Resumen
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                      Detalle
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {historialCargas.map((carga) => {
                    const erroresJson = Array.isArray(carga.errores_validacion)
                      ? carga.errores_validacion
                      : [];
                    const abierta = cargaDetalleAbiertaId === carga.carga_id;

                    return (
                      <FragmentFilaHistorial
                        key={carga.carga_id}
                        carga={carga}
                        erroresJson={erroresJson}
                        abierta={abierta}
                        onAlternar={() => alternarDetalleErrores(carga.carga_id)}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </section>
  );
}

function FragmentFilaHistorial({ carga, erroresJson, abierta, onAlternar }) {
  const estado = obtenerEstadoCarga(carga);

  return (
    <>
      <tr className="transition-colors hover:bg-slate-50/70">
        <td className="numeric-tabular whitespace-nowrap px-4 py-3 text-slate-600">
          {formatearFechaHora(carga.fecha_carga)}
        </td>
        <td className="px-4 py-3">
          <div className="font-mono text-xs font-medium text-primary">{carga.nombre_archivo}</div>
          <div className="mt-0.5 text-[11px] text-slate-500">Respaldo privado guardado</div>
        </td>
        <td className="whitespace-nowrap px-4 py-3">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${estado.clases}`}
          >
            {estado.etiqueta}
          </span>
        </td>
        <td className="numeric-tabular whitespace-nowrap px-4 py-3 text-slate-700">
          <span className="font-medium text-primary">{carga.total_filas} leídas</span>
          <span className="mx-1.5 text-slate-300">·</span>
          <span className="font-semibold text-success">{carga.filas_validas} cargadas</span>
          <span className="mx-1.5 text-slate-300">·</span>
          <span className={carga.filas_rechazadas > 0 ? 'font-semibold text-error' : 'text-slate-500'}>
            {carga.filas_rechazadas} rechazadas
          </span>
        </td>
        <td className="whitespace-nowrap px-4 py-3 text-right">
          {erroresJson.length > 0 ? (
            <button
              type="button"
              onClick={onAlternar}
              aria-expanded={abierta}
              className="rounded-md px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-blue-50 hover:text-primary"
            >
              {abierta ? 'Ocultar detalle' : `Ver errores (${erroresJson.length})`}
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">Sin observaciones</span>
          )}
        </td>
      </tr>

      {abierta && (
        <tr className="bg-slate-50/70">
          <td colSpan={5} className="px-4 py-4">
            <div className="min-w-0 space-y-2.5 rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-primary">
                    Observaciones registradas ({erroresJson.length})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Corrige estas filas en tu archivo CSV y vuelve a subirlas cuando estén listas.
                  </p>
                </div>
              </div>

              <TablaErroresCSV errores={erroresJson} prefijoKey={carga.carga_id} compacto />
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
