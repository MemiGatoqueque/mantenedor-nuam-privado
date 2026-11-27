import { useState } from 'react';
import { Link } from 'react-router-dom';
import DropzoneCSV from '../components/DropzoneCSV.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useCargaMasiva } from '../hooks/useCargaMasiva.js';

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

  return (
    <section className="space-y-5">
      {/* Encabezado */}
      <header className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl">
              Carga Masiva CSV
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Importa calificaciones tributarias particulares para{' '}
              <strong className="font-semibold text-primary">
                {razonSocial ?? 'tu corredora'}
              </strong>{' '}
              con vista previa obligatoria, validación Decimal.js y respaldo privado en Storage.
            </p>
          </div>

          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-slate-50"
          >
            Volver al Dashboard
          </Link>
        </div>
      </header>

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
          className="rounded-xl border border-accent/30 bg-blue-50/70 p-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-3 text-xs font-semibold text-primary">
            <span>{progresoCarga.etapa}</span>
            <span className="numeric-tabular">{progresoCarga.porcentaje}%</span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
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
          className="rounded-xl border border-success/30 bg-emerald-50 p-5 shadow-sm"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-success">
                Carga masiva confirmada y respaldada correctamente
              </h2>
              <p className="text-sm text-slate-700">
                Se persistieron{' '}
                <strong className="numeric-tabular font-semibold text-primary">
                  {resultadoCarga.filasValidas}
                </strong>{' '}
                {resultadoCarga.filasValidas === 1 ? 'registro válido' : 'registros válidos'} de un
                total de{' '}
                <span className="numeric-tabular font-medium">{resultadoCarga.totalFilas}</span>{' '}
                filas leídas en{' '}
                <code className="font-mono text-xs">{resultadoCarga.nombreArchivo}</code>.
                {resultadoCarga.filasRechazadas > 0 && (
                  <>
                    {' '}
                    Las{' '}
                    <strong className="numeric-tabular font-semibold text-error">
                      {resultadoCarga.filasRechazadas}
                    </strong>{' '}
                    filas con error fueron excluidas y registradas en{' '}
                    <code className="font-mono text-xs">errores_validacion</code>.
                  </>
                )}
              </p>
              <p className="text-xs text-slate-600">
                Respaldo privado:{' '}
                <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-primary">
                  cargas-csv-privado/{resultadoCarga.rutaStorage}
                </code>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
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

      {/* Historial reciente de cargas de la corredora */}
      <section
        aria-label="Historial reciente de cargas CSV"
        className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm"
      >
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-primary">
              Historial reciente de cargas CSV
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Trazabilidad de archivos respaldados en Storage privado y detalle JSONB de rechazos por carga.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void cargarHistorialCargas()}
            disabled={cargandoHistorial || confirmando}
            className="self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
          >
            {cargandoHistorial ? 'Actualizando...' : 'Actualizar historial'}
          </button>
        </div>

        {errorHistorial && (
          <div
            role="alert"
            className="mb-3 rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-xs text-error"
          >
            {errorHistorial}
          </div>
        )}

        {cargandoHistorial && historialCargas.length === 0 ? (
          <div aria-busy="true" className="space-y-2">
            <div className="h-9 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-9 w-full animate-pulse rounded bg-slate-100" />
          </div>
        ) : historialCargas.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-bg-app p-6 text-center text-sm text-slate-600">
            Tu corredora aún no registra cargas masivas CSV.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                    Fecha
                  </th>
                  <th scope="col" className="px-3 py-2.5">
                    Archivo / Ruta Storage
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">
                    Total
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">
                    Válidas
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">
                    Rechazadas
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right">
                    Errores JSONB
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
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
      </section>
    </section>
  );
}

function FragmentFilaHistorial({ carga, erroresJson, abierta, onAlternar }) {
  return (
    <>
      <tr className="hover:bg-slate-50/70">
        <td className="numeric-tabular whitespace-nowrap px-3 py-2.5 text-slate-600">
          {formatearFechaHora(carga.fecha_carga)}
        </td>
        <td className="px-3 py-2.5">
          <div className="font-semibold text-primary">{carga.nombre_archivo}</div>
          <div className="max-w-xs truncate font-mono text-[11px] text-slate-500" title={carga.ruta_storage}>
            {carga.ruta_storage}
          </div>
        </td>
        <td className="numeric-tabular whitespace-nowrap px-3 py-2.5 text-right text-primary">
          {carga.total_filas}
        </td>
        <td className="numeric-tabular whitespace-nowrap px-3 py-2.5 text-right font-semibold text-success">
          {carga.filas_validas}
        </td>
        <td
          className={`numeric-tabular whitespace-nowrap px-3 py-2.5 text-right font-semibold ${
            carga.filas_rechazadas > 0 ? 'text-error' : 'text-slate-500'
          }`}
        >
          {carga.filas_rechazadas}
        </td>
        <td className="whitespace-nowrap px-3 py-2.5 text-right">
          {erroresJson.length > 0 ? (
            <button
              type="button"
              onClick={onAlternar}
              aria-expanded={abierta}
              className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-slate-50"
            >
              {abierta ? 'Ocultar detalle' : `Ver errores (${erroresJson.length})`}
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">Sin errores</span>
          )}
        </td>
      </tr>

      {abierta && (
        <tr className="bg-slate-50/80">
          <td colSpan={6} className="px-4 py-3">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-primary">
                Detalle de <code className="font-mono">errores_validacion</code> (JSONB)
              </p>
              <div className="overflow-x-auto rounded border border-slate-200 bg-white">
                <table className="min-w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th scope="col" className="px-3 py-1.5">
                        Fila
                      </th>
                      <th scope="col" className="px-3 py-1.5">
                        Columna
                      </th>
                      <th scope="col" className="px-3 py-1.5">
                        Motivo
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {erroresJson.map((err, idx) => (
                      <tr key={`${carga.carga_id}-err-${idx}`}>
                        <td className="numeric-tabular whitespace-nowrap px-3 py-1.5 font-medium text-error">
                          {err.fila ?? '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 font-mono text-[11px] text-primary">
                          {err.columna ?? '—'}
                        </td>
                        <td className="px-3 py-1.5 text-slate-700">{err.motivo ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
