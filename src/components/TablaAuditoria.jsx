import { Fragment, useState } from 'react';
import {
  calcularDiffAuditoria,
  formatearSnapshotAuditoria,
  truncarUuid,
} from '../utils/auditoriaDiff.js';

const TIPO_REGISTRO = {
  calificacion_particular: 'Ajuste de corredora',
  calificacion_oficial: 'Publicación oficial',
};

const ROLES_LEGIBLES = {
  corredor: 'Corredor',
  admin_bolsa: 'Admin Bolsa',
  auditor: 'Auditor',
};

function etiquetaTipoRegistro(tabla) {
  return TIPO_REGISTRO[tabla] ?? tabla ?? '—';
}

function etiquetaRol(rol) {
  return ROLES_LEGIBLES[rol] ?? rol;
}

function traducirValorHumano(item, textoFormateado) {
  if (item.campo === 'activo') {
    if (textoFormateado === 'true') return 'Activo';
    if (textoFormateado === 'false') return 'Inactivo';
  }
  if (textoFormateado === 'true') return 'Sí';
  if (textoFormateado === 'false') return 'No';
  return textoFormateado;
}

const ESTILO_TIPO_ACCION = {
  INSERT: {
    etiqueta: 'Creación',
    descripcion: 'INSERT · Creación de nuevo registro',
    clases: 'border-success/25 bg-emerald-50 text-success',
  },
  UPDATE: {
    etiqueta: 'Modificación',
    descripcion: 'UPDATE · Actualización de registro existente',
    clases: 'border-badge-bolsa-text/20 bg-badge-bolsa-bg/70 text-badge-bolsa-text',
  },
  ELIMINACION_LOGICA: {
    etiqueta: 'Eliminación lógica',
    descripcion: 'ELIMINACION_LOGICA · Desactivación lógica (activo = false)',
    clases: 'border-error/25 bg-red-50 text-error',
  },
};

const ESTILO_ESTADO_DIFF = {
  agregado: {
    etiqueta: 'Agregado',
    badge: 'bg-emerald-50 text-success border border-success/20',
  },
  modificado: {
    etiqueta: 'Modificado',
    badge: 'bg-badge-corredora-bg text-badge-corredora-text border border-warning/20',
  },
  eliminado: {
    etiqueta: 'Eliminado',
    badge: 'bg-red-50 text-error border border-error/20',
  },
  sin_cambio: {
    etiqueta: 'Sin cambio',
    badge: 'bg-slate-100 text-slate-500 border border-slate-200',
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
    <div className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
      {/* Cabecera del Visor de Cambios */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-primary">
              Visor Diff JSONB — Evento{' '}
              <span className="numeric-tabular">#{registro.auditoria_id}</span>
            </h3>
            <span className="numeric-tabular inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              {diff.resumen.totalCambios}{' '}
              {diff.resumen.totalCambios === 1 ? 'campo modificado' : 'campos modificados'}
            </span>
          </div>
          <p className="mt-1 break-all text-xs text-slate-500">
            <span className="font-medium text-primary" title={registro.tabla_afectada}>
              {etiquetaTipoRegistro(registro.tabla_afectada)}
            </span>{' '}
            · Código{' '}
            <span className="numeric-tabular text-primary">{registro.registro_id}</span>
          </p>
        </div>

        <div
          role="group"
          aria-label="Modo de visualización del diff"
          className="inline-flex shrink-0 self-start rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 lg:self-auto"
        >
          <button
            type="button"
            onClick={() => setModoVista('cambios')}
            aria-pressed={modoVista === 'cambios'}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              modoVista === 'cambios'
                ? 'bg-bg-surface text-primary shadow-2xs'
                : 'text-slate-600 hover:text-primary'
            }`}
          >
            Solo cambios
          </button>
          <button
            type="button"
            onClick={() => setModoVista('snapshot')}
            aria-pressed={modoVista === 'snapshot'}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              modoVista === 'snapshot'
                ? 'bg-bg-surface text-primary shadow-2xs'
                : 'text-slate-600 hover:text-primary'
            }`}
          >
            Snapshot JSON completo
          </button>
        </div>
      </div>

      {modoVista === 'cambios' ? (
        <div className="mt-3.5 min-w-0">
          {camposMostrados.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              No se detectaron diferencias entre el estado anterior y el posterior para este evento.
            </div>
          ) : (
            <div className="min-w-0 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th scope="col" className="min-w-[180px] px-4 py-2.5">
                      Campo
                    </th>
                    <th scope="col" className="min-w-[160px] px-4 py-2.5">
                      Valor anterior
                    </th>
                    <th scope="col" className="min-w-[160px] px-4 py-2.5">
                      Valor nuevo
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-bg-surface">
                  {camposMostrados.map((item) => {
                    const estilo =
                      ESTILO_ESTADO_DIFF[item.estado] ?? ESTILO_ESTADO_DIFF.sin_cambio;
                    const esInsert = item.estado === 'agregado';
                    const esEliminado = item.estado === 'eliminado';
                    const esCeroInsertado =
                      esInsert &&
                      item.esNumericoTributario &&
                      item.valorPosteriorFormateado === '0.00000000';

                    const claseFuenteValor = item.esNumericoTributario
                      ? 'numeric-tabular'
                      : 'font-sans';
                    const alineacion = item.esNumericoTributario ? 'text-right' : 'text-left';
                    const alineacionFlex = item.esNumericoTributario ? 'items-end' : 'items-start';
                    const textoAnterior = traducirValorHumano(item, item.valorAnteriorFormateado);
                    const textoPosterior = traducirValorHumano(item, item.valorPosteriorFormateado);

                    return (
                      <tr key={item.campo} className="align-middle">
                        {/* Campo (solo etiqueta real de auditoriaDiff.js) */}
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-primary">{item.etiqueta}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${estilo.badge}`}
                            >
                              {estilo.etiqueta}
                            </span>
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                            {item.campo}
                          </p>
                        </td>

                        {/* Valor anterior */}
                        <td
                          className={`px-4 py-3 ${alineacion} ${
                            esInsert
                              ? 'bg-slate-50/40 text-slate-400'
                              : 'bg-red-50/70 text-error'
                          }`}
                        >
                          {esInsert ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span
                              className={`break-all ${claseFuenteValor} ${
                                item.estado === 'modificado' || esEliminado
                                  ? 'font-medium line-through decoration-error/50'
                                  : ''
                              }`}
                            >
                              {textoAnterior}
                            </span>
                          )}
                        </td>

                        {/* Valor nuevo */}
                        <td
                          className={`px-4 py-3 ${alineacion} ${
                            esEliminado || esCeroInsertado
                              ? 'bg-slate-50/40 text-slate-500'
                              : 'bg-emerald-50/70 text-success'
                          }`}
                        >
                          <div className={`flex flex-col gap-1 ${alineacionFlex}`}>
                            <span
                              className={`break-all ${claseFuenteValor} ${
                                esEliminado || esCeroInsertado
                                  ? 'text-slate-500'
                                  : 'font-semibold text-success'
                              }`}
                            >
                              {esEliminado ? '—' : textoPosterior}
                            </span>

                            {item.diferencia && (
                              <span
                                className={`numeric-tabular inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  item.diferencia.startsWith('+')
                                    ? 'bg-emerald-100/90 text-success'
                                    : 'bg-red-100/90 text-error'
                                }`}
                              >
                                {item.diferencia}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3.5 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              valores_anteriores (JSONB)
            </p>
            <div className="min-w-0 overflow-x-auto">
              <pre className="numeric-tabular max-h-96 overflow-auto rounded-md border border-slate-200 bg-white p-3 text-xs leading-relaxed text-primary">
                {snapshotAnterior}
              </pre>
            </div>
          </div>

          <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
              valores_posteriores (JSONB)
            </p>
            <div className="min-w-0 overflow-x-auto">
              <pre className="numeric-tabular max-h-96 overflow-auto rounded-md border border-slate-200 bg-white p-3 text-xs leading-relaxed text-primary">
                {snapshotPosterior}
              </pre>
            </div>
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
    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-bg-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
        <span>
          Vista estrictamente de <strong className="font-semibold text-primary">solo lectura</strong>.
          Expande cualquier fila para inspeccionar el detalle de cambios.
        </span>
        <span className="numeric-tabular font-semibold text-primary">
          Mostrando {inicioRango}–{finRango} de {totalRegistros}{' '}
          {totalRegistros === 1 ? 'evento' : 'eventos'}
        </span>
      </div>

      <div className="min-w-0 overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Fecha / Hora
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Acción
              </th>
              <th scope="col" className="min-w-[180px] px-4 py-3">
                Usuario Responsable
              </th>
              <th scope="col" className="min-w-[140px] px-4 py-3">
                Corredora
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Origen
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Tipo de registro
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Código de registro
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                Detalle
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 bg-bg-surface">
            {registros.map((registro) => {
              const estaExpandida = Boolean(filasExpandidas[registro.auditoria_id]);
              const estiloAccion = ESTILO_TIPO_ACCION[registro.tipo_accion] ?? {
                etiqueta: registro.tipo_accion,
                descripcion: `Operación ${registro.tipo_accion}`,
                clases: 'border-slate-300 bg-slate-100 text-slate-700',
              };
              const esCorredora = registro.origen_datos === 'Corredora';

              return (
                <Fragment key={registro.auditoria_id}>
                  <tr
                    className={`transition-colors ${
                      estaExpandida ? 'bg-slate-50/90' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <td className="numeric-tabular whitespace-nowrap px-4 py-3.5 align-top text-xs text-slate-700">
                      <div className="font-medium text-primary">
                        {formatearFechaHora(registro.fecha_evento)}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        Evento #{registro.auditoria_id}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 align-top">
                      <span
                        title={estiloAccion.descripcion}
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${estiloAccion.clases}`}
                      >
                        {estiloAccion.etiqueta}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-primary">
                        {registro.usuario_nombre}
                      </div>
                      <div className="numeric-tabular mt-0.5 text-[11px] text-slate-500">
                        {registro.usuario_id
                          ? `UID: ${truncarUuid(registro.usuario_id)}`
                          : 'Origen automático'}
                        {registro.usuario_rol ? ` · ${etiquetaRol(registro.usuario_rol)}` : ''}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top text-xs text-slate-700">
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

                    <td className="whitespace-nowrap px-4 py-3.5 align-top">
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

                    <td
                      className="whitespace-nowrap px-4 py-3.5 align-top text-xs font-medium text-primary"
                      title={registro.tabla_afectada}
                    >
                      {etiquetaTipoRegistro(registro.tabla_afectada)}
                    </td>

                    <td
                      className="numeric-tabular whitespace-nowrap px-4 py-3.5 align-top text-xs text-slate-600"
                      title={registro.registro_id}
                    >
                      {truncarUuid(registro.registro_id, 12)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                      <button
                        type="button"
                        onClick={() => alternarFila(registro.auditoria_id)}
                        aria-expanded={estaExpandida}
                        aria-controls={`diff-auditoria-${registro.auditoria_id}`}
                        className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                          estaExpandida
                            ? 'border-primary bg-primary text-white'
                            : 'border-accent/25 bg-badge-bolsa-bg/40 text-badge-bolsa-text hover:bg-badge-bolsa-bg'
                        }`}
                      >
                        <span>{estaExpandida ? 'Ocultar diff' : 'Ver diff'}</span>
                      </button>
                    </td>
                  </tr>

                  {estaExpandida && (
                    <tr
                      id={`diff-auditoria-${registro.auditoria_id}`}
                      className="bg-slate-50/90"
                    >
                      <td colSpan={8} className="min-w-0 px-4 py-4">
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
