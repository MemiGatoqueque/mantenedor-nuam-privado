import TablaAuditoria from '../components/TablaAuditoria.jsx';
import { useAuditoria } from '../hooks/useAuditoria.js';
import { useAuth } from '../hooks/useAuth.js';
import { EtiquetaCargando } from '../components/Cargando.jsx';

function formatearHoraSync(fecha) {
  if (!(fecha instanceof Date)) {
    return null;
  }
  return fecha.toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function IconoEscudo() {
  return (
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
        d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
      />
    </svg>
  );
}

export default function VistaAuditoria() {
  const { rol } = useAuth();
  const {
    registros,
    totalRegistros,
    estadisticas,
    pagina,
    tamanoPagina,
    totalPaginas,
    filtros,
    hayFiltrosActivos,
    rangoFechasInvalido,
    cargando,
    recargando,
    error,
    ultimaActualizacion,
    actualizarFiltro,
    limpiarFiltros,
    cambiarPagina,
    cambiarTamanoPagina,
    recargar,
  } = useAuditoria();

  const horaSync = formatearHoraSync(ultimaActualizacion);

  return (
    <section className="min-w-0 space-y-5">
      {/* Encabezado limpio coherente con UX-2 / UX-3 / UX-4 */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl">
            Bitácora de Auditoría Inmutable
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {rol === 'auditor'
              ? 'Consulta el historial completo de creaciones, modificaciones y eliminaciones lógicas con comparación antes y después sobre calificaciones oficiales y ajustes de corredoras.'
              : 'Consulta el historial completo de creaciones, modificaciones y eliminaciones lógicas con comparación antes y después sobre las calificaciones del mercado.'}
          </p>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap lg:justify-end">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-badge-bolsa-text/20 bg-badge-bolsa-bg/60 px-3 py-1 text-xs font-semibold text-badge-bolsa-text">
            <IconoEscudo />
            <span>Registro inmutable · Solo lectura</span>
          </span>

          {horaSync && (
            <span className="numeric-tabular whitespace-nowrap rounded-full border border-slate-200 bg-bg-surface px-3 py-1 text-xs font-medium text-slate-600">
              Última consulta: {horaSync}
            </span>
          )}

          <button
            type="button"
            onClick={recargar}
            disabled={cargando || recargando || rangoFechasInvalido}
            className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <EtiquetaCargando cargando={recargando}>{recargando ? 'Actualizando...' : 'Actualizar'}</EtiquetaCargando>
          </button>
        </div>
      </header>

      {/* Nota compacta de garantía de inmutabilidad */}
      <div
        role="note"
        className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-bg-surface px-4 py-2.5 text-xs text-slate-600 shadow-2xs"
      >
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary"
        >
          i
        </span>
        <p className="min-w-0 leading-relaxed">
          <strong className="font-semibold text-primary">
            Registro inmutable (append-only) protegido en PostgreSQL
          </strong>{' '}
          <span>
            — Cada operación guarda automáticamente el estado anterior y el nuevo; ningún usuario
            puede alterar ni borrar el historial.
          </span>
        </p>
      </div>

      {/* Tarjetas de estadísticas rápidas */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Eventos filtrados</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-primary">
            {estadisticas.total}
          </p>
        </article>

        <article className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500"><span title="INSERT">Creaciones</span></p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-success">
            {estadisticas.creaciones}
          </p>
        </article>

        <article className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500"><span title="UPDATE">Modificaciones</span></p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-accent">
            {estadisticas.modificaciones}
          </p>
        </article>

        <article className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Eliminaciones lógicas</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-error">
            {estadisticas.eliminacionesLogicas}
          </p>
        </article>
      </div>

      {/* Tarjeta de filtros responsive con micro-etiquetas claras */}
      <section
        aria-label="Filtros de auditoría"
        className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7 lg:items-end">
          <div className="min-w-0">
            <label
              htmlFor="auditoria-fecha-desde"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Desde
            </label>
            <input
              id="auditoria-fecha-desde"
              type="date"
              value={filtros.fechaDesde}
              onChange={(e) => actualizarFiltro('fechaDesde', e.target.value)}
              className="numeric-tabular mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="auditoria-fecha-hasta"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Hasta
            </label>
            <input
              id="auditoria-fecha-hasta"
              type="date"
              value={filtros.fechaHasta}
              onChange={(e) => actualizarFiltro('fechaHasta', e.target.value)}
              className="numeric-tabular mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="auditoria-tipo-accion"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Acción
            </label>
            <select
              id="auditoria-tipo-accion"
              value={filtros.tipoAccion}
              onChange={(e) => actualizarFiltro('tipoAccion', e.target.value)}
              className="mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="Todos">Todos</option>
              <option value="INSERT" title="INSERT">Creación</option>
              <option value="UPDATE" title="UPDATE">Modificación</option>
              <option value="ELIMINACION_LOGICA">Eliminación lógica</option>
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="auditoria-origen-datos"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Origen
            </label>
            <select
              id="auditoria-origen-datos"
              value={filtros.origenDatos}
              onChange={(e) => actualizarFiltro('origenDatos', e.target.value)}
              className="mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="Todos">Todos</option>
              <option value="Bolsa">Bolsa</option>
              <option value="Corredora">Corredora</option>
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="auditoria-tabla"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Tipo de registro
            </label>
            <select
              id="auditoria-tabla"
              value={filtros.tablaAfectada}
              onChange={(e) => actualizarFiltro('tablaAfectada', e.target.value)}
              className="mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="Todas">Todas</option>
              <option value="calificacion_oficial" title="calificacion_oficial">Publicación oficial</option>
              <option value="calificacion_particular" title="calificacion_particular">Ajuste de corredora</option>
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="auditoria-busqueda"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Usuario o código de registro
            </label>
            <input
              id="auditoria-busqueda"
              type="search"
              value={filtros.busqueda}
              onChange={(e) => actualizarFiltro('busqueda', e.target.value)}
              placeholder="Usuario o código de registro..."
              className="mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div className="min-w-0 md:col-span-2 lg:col-span-1">
            <button
              type="button"
              onClick={limpiarFiltros}
              disabled={!hayFiltrosActivos}
              className="inline-flex w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-primary disabled:cursor-not-allowed disabled:opacity-45"
            >
              Limpiar filtros
            </button>
          </div>
        </div>

        {rangoFechasInvalido && (
          <p role="alert" className="mt-3 text-xs font-medium text-error">
            La fecha "Desde" no puede ser posterior a la fecha "Hasta". Ajusta el rango para
            consultar la bitácora.
          </p>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-error/30 bg-red-50 px-4 py-3 text-sm text-error"
        >
          {error}
        </div>
      )}

      <TablaAuditoria
        registros={registros}
        totalRegistros={totalRegistros}
        pagina={pagina}
        tamanoPagina={tamanoPagina}
        totalPaginas={totalPaginas}
        cargando={cargando}
        hayFiltrosActivos={hayFiltrosActivos}
        onCambiarPagina={cambiarPagina}
        onCambiarTamanoPagina={cambiarTamanoPagina}
        onLimpiarFiltros={limpiarFiltros}
      />
    </section>
  );
}
