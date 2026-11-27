import { Fragment, useState } from 'react';
import {
  calcularDiffAuditoria,
  formatearSnapshotAuditoria,
  truncarUuid,
} from '../utils/auditoriaDiff.js';

const ESTILO_TIPO_ACCION = {
  INSERT: {
    etiqueta: 'INSERT',
    clases: 'border-success/30 bg-emerald-50 text-success',
  },
  UPDATE: {
    etiqueta: 'UPDATE',
    clases: 'border-accent/30 bg-blue-50 text-accent',
  },
  ELIMINACION_LOGICA: {
    etiqueta: 'ELIMINACIÓN LÓGICA',
    clases: 'border-error/30 bg-red-50 text-error',
  },
};

const ESTILO_ESTADO_DIFF = {
  agregado: {
    etiqueta: 'Agregado',
    badge: 'bg-emerald-100 text-success',
    contenedor: 'border-success/30 bg-emerald-50/40',
  },
  modificado: {
    etiqueta: 'Modificado',
    badge: 'bg-amber-100 text-warning',
    contenedor: 'border-warning/40 bg-amber-50/50',
  },
  eliminado: {
    etiqueta: 'Eliminado',
    badge: 'bg-red-100 text-error',
    contenedor: 'border-error/30 bg-red-50/40',
  },
  sin_cambio: {
    etiqueta: 'Sin cambio',
    badge: 'bg-slate-100 text-slate-500',
    contenedor: 'border-slate-200 bg-white',
  },
};

function formatearFechaHora(fechaIso) {
  if (!fechaIso) {
    return '—';
  }
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) {
    return String(fechaIso);
  }
  return fecha.toLocaleString('es-CL', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function VisorDiffAuditoria({ registro }) {
  const [modoVista, setModoVista] = useState('cambios');

  const diff = calcularDiffAuditoria(
    registro.valores_anteriores,
    registro.valores_posteriores
  );

  const camposMostrados = diff.soloCambios;
  const snapshotAnterior = formatearSnapshotAuditoria(registro.valores_anteriores);
  const snapshotPosterior = formatearSnapshotAuditoria(registro.valores_posteriores);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-primary">
            Visor Diff JSONB — Evento{' '}
            <span className="numeric-tabular">#{registro.auditoria_id}</span>
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Tabla: <span className="font-mono text-primary">{registro.tabla_afectada}</span> ·
            Registro:{' '}
            <span className="numeric-tabular text-primary">{registro.registro_id}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="numeric-tabular rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
            {diff.resumen.totalCambios}{' '}
            {diff.resumen.totalCambios === 1 ? 'campo cambiado' : 'campos cambiados'}
          </span>

          <div
            role="group"
            aria-label="Modo de visualización del diff"
            className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5"
          >
            <button
              type="button"
              onClick={() => setModoVista('cambios')}
              aria-pressed={modoVista === 'cambios'}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                modoVista === 'cambios'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-slate-600 hover:text-primary'
              }`}
            >
              Solo cambios
            </button>
            <button
              type="button"
              onClick={() => setModoVista('snapshot')}
              aria-pressed={modoVista === 'snapshot'}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                modoVista === 'snapshot'
                  ? 'bg-primary text-white shadow-xs'
                  : 'text-slate-600 hover:text-primary'
              }`}
            >
              Snapshot JSON completo
            </button>
          </div>
        </div>
      </div>

      {modoVista === 'cambios' ? (
        <div className="mt-3 space-y-2.5">
          {camposMostrados.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              No se detectaron diferencias entre el estado anterior y el posterior para este evento.
            </div>
          ) : (
            <>
              <div className="hidden grid-cols-12 gap-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:grid">
                <div className="col-span-3">Campo</div>
                <div className="col-span-4">Valores Anteriores</div>
                <div className="col-span-4">Valores Posteriores</div>
                <div className="col-span-1 text-right">Delta</div>
              </div>

              <div className="space-y-2">
                {camposMostrados.map((item) => {
                  const estilo = ESTILO_ESTADO_DIFF[item.estado] ?? ESTILO_ESTADO_DIFF.sin_cambio;
                  const esCeroInsertado =
                    item.estado === 'agregado' &&
                    item.esNumericoTributario &&
                    item.valorPosteriorFormateado === '0.00000000';

                  return (
                    <div
                      key={item.campo}
                      className={`rounded-lg border p-3 ${
                        esCeroInsertado ? 'border-slate-200 bg-slate-50/60' : estilo.contenedor
                      }`}
                    >
                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12 md:items-center">
                        <div className="md:col-span-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-primary">
                              {item.etiqueta}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${estilo.badge}`}
                            >
                              {estilo.etiqueta}
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {item.campo}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2 md:col-span-8 md:grid-cols-2 md:gap-3">
                          <div className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 md:hidden">
                              Valores Anteriores
                            </p>
                            <p
                              className={`break-all text-xs ${
                                item.esNumericoTributario ? 'numeric-tabular' : 'font-mono'
                              } ${
                                item.estado === 'modificado' || item.estado === 'eliminado'
                                  ? 'font-medium text-error'
                                  : 'text-slate-400'
                              }`}
                            >
                              {item.valorAnteriorFormateado}
                            </p>
                          </div>

                          <div className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 md:hidden">
                              Valores Posteriores
                            </p>
                            <p
                              className={`break-all text-xs ${
                                item.esNumericoTributario ? 'numeric-tabular' : 'font-mono'
                              } ${
                                esCeroInsertado
                                  ? 'text-slate-500'
                                  : item.estado === 'agregado' || item.estado === 'modificado'
                                    ? 'font-semibold text-success'
                                    : 'text-slate-600'
                              }`}
                            >
                              {item.valorPosteriorFormateado}
                            </p>
                          </div>
                        </div>

                        <div className="md:col-span-1 md:text-right">
                          {item.diferencia ? (
                            <span
                              className={`numeric-tabular inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                                item.diferencia.startsWith('+')
                                  ? 'bg-emerald-100 text-success'
                                  : 'bg-red-100 text-error'
                              }`}
                            >
                              {item.diferencia}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              valores_anteriores (JSONB)
            </p>
            <pre className="numeric-tabular max-h-96 overflow-auto rounded-md border border-slate-200 bg-white p-3 text-xs leading-relaxed text-primary">
              {snapshotAnterior}
            </pre>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              valores_posteriores (JSONB)
            </p>
            <pre className="numeric-tabular max-h-96 overflow-auto rounded-md border border-slate-200 bg-white p-3 text-xs leading-relaxed text-primary">
              {snapshotPosterior}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default function TablaAuditoria({
  registros = [],
  totalRegistros = 0,
  pagina = 1,
  tamanoPagina = 20,
  totalPaginas = 1,
  cargando = false,
  hayFiltrosActivos = false,
  onCambiarPagina,
  onCambiarTamanoPagina,
  onLimpiarFiltros,
}) {
  const [filasExpandidas, setFilasExpandidas] = useState({});

  function alternarFila(auditoriaId) {
    setFilasExpandidas((prev) => ({
      ...prev,
      [auditoriaId]: !prev[auditoriaId],
    }));
  }

  if (cargando && registros.length === 0) {
    return (
      <div
        aria-busy="true"
        className="rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-sm"
      >
        <div className="space-y-3">
          <div className="h-5 w-52 animate-pulse rounded bg-slate-200" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!cargando && registros.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-bg-surface p-8 text-center shadow-sm">
        <p className="text-base font-semibold text-primary">
          {hayFiltrosActivos
            ? 'No hay eventos de auditoría que coincidan con los filtros aplicados'
            : 'Aún no existen eventos registrados en la bitácora de auditoría'}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {hayFiltrosActivos
            ? 'Ajusta el rango de fechas, tipo de acción o búsqueda para ampliar el resultado.'
            : 'Los triggers PostgreSQL registrarán automáticamente cada alta, modificación o eliminación lógica.'}
        </p>
        {hayFiltrosActivos && typeof onLimpiarFiltros === 'function' && (
          <button
            type="button"
            onClick={onLimpiarFiltros}
            className="mt-4 inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-slate-50"
          >
            Limpiar filtros
          </button>
        )}
      </div>
    );
  }

  const inicioRango = totalRegistros === 0 ? 0 : (pagina - 1) * tamanoPagina + 1;
  const finRango = Math.min(totalRegistros, pagina * tamanoPagina);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-bg-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
        <span>
          Vista estrictamente de <strong className="font-semibold text-primary">solo lectura</strong>.
          Despliega cualquier evento para inspeccionar su diff JSONB.
        </span>
        <span className="numeric-tabular font-medium text-primary">
          Mostrando {inicioRango}–{finRango} de {totalRegistros}{' '}
          {totalRegistros === 1 ? 'evento' : 'eventos'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Fecha / Hora
              </th>
              <th scope="col" className="min-w-[180px] px-4 py-3">
                Usuario Responsable
              </th>
              <th scope="col" className="min-w-[140px] px-4 py-3">
                Corredora
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Acción
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Origen
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Tabla Afectada
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Registro ID
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                Diff JSONB
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 bg-bg-surface">
            {registros.map((registro) => {
              const estaExpandida = Boolean(filasExpandidas[registro.auditoria_id]);
              const estiloAccion = ESTILO_TIPO_ACCION[registro.tipo_accion] ?? {
                etiqueta: registro.tipo_accion,
                clases: 'border-slate-300 bg-slate-100 text-slate-700',
              };
              const esCorredora = registro.origen_datos === 'Corredora';

              return (
                <Fragment key={registro.auditoria_id}>
                  <tr className="transition-colors hover:bg-slate-50">
                    <td className="numeric-tabular whitespace-nowrap px-4 py-3 align-top text-xs text-slate-700">
                      <div className="font-medium text-primary">
                        {formatearFechaHora(registro.fecha_evento)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Evento #{registro.auditoria_id}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="font-medium text-primary">
                        {registro.usuario_nombre}
                      </div>
                      <div className="numeric-tabular mt-0.5 text-[11px] text-slate-500">
                        {registro.usuario_id
                          ? `UID: ${truncarUuid(registro.usuario_id)}`
                          : 'Origen automático'}
                        {registro.usuario_rol ? ` · ${registro.usuario_rol}` : ''}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top text-xs text-slate-700">
                      {registro.corredora_nombre ? (
                        <span className="font-medium text-primary">
                          {registro.corredora_nombre}
                        </span>
                      ) : registro.corredora_id ? (
                        <span className="numeric-tabular text-slate-600">
                          {truncarUuid(registro.corredora_id)}
                        </span>
                      ) : (
                        <span className="text-slate-400">Bolsa (Global)</span>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 align-top">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${estiloAccion.clases}`}
                      >
                        {estiloAccion.etiqueta}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 align-top">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          esCorredora
                            ? 'bg-badge-corredora-bg text-badge-corredora-text'
                            : 'bg-badge-bolsa-bg text-badge-bolsa-text'
                        }`}
                      >
                        {esCorredora ? 'Corredora' : 'Bolsa'}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-xs text-primary">
                      {registro.tabla_afectada}
                    </td>

                    <td
                      className="numeric-tabular whitespace-nowrap px-4 py-3 align-top text-xs text-slate-600"
                      title={registro.registro_id}
                    >
                      {truncarUuid(registro.registro_id, 12)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                      <button
                        type="button"
                        onClick={() => alternarFila(registro.auditoria_id)}
                        aria-expanded={estaExpandida}
                        aria-controls={`diff-auditoria-${registro.auditoria_id}`}
                        className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          estaExpandida
                            ? 'border-primary bg-primary text-white'
                            : 'border-accent/30 bg-badge-bolsa-bg/40 text-badge-bolsa-text hover:bg-badge-bolsa-bg'
                        }`}
                      >
                        {estaExpandida ? 'Ocultar diff' : 'Ver diff'}
                      </button>
                    </td>
                  </tr>

                  {estaExpandida && (
                    <tr
                      id={`diff-auditoria-${registro.auditoria_id}`}
                      className="bg-slate-50/90"
                    >
                      <td colSpan={8} className="px-4 py-4">
                        <VisorDiffAuditoria registro={registro} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Paginación controlada */}
      <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <label htmlFor="auditoria-tamano-pagina" className="font-medium">
            Eventos por página:
          </label>
          <select
            id="auditoria-tamano-pagina"
            value={tamanoPagina}
            onChange={(e) =>
              onCambiarTamanoPagina?.(Number.parseInt(e.target.value, 10))
            }
            className="numeric-tabular rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          >
            <option value={15}>15</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="numeric-tabular text-xs font-medium text-slate-600">
            Página {pagina} de {totalPaginas}
          </span>

          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCambiarPagina?.(pagina - 1)}
              disabled={pagina <= 1 || cargando}
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Anterior
            </button>
            <button
              type="button"
              onClick={() => onCambiarPagina?.(pagina + 1)}
              disabled={pagina >= totalPaginas || cargando}
              className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Siguiente
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
