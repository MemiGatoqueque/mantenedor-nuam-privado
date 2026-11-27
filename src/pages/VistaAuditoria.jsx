import TablaAuditoria from '../components/TablaAuditoria.jsx';
import { useAuditoria } from '../hooks/useAuditoria.js';
import { useAuth } from '../hooks/useAuth.js';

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
    <section className="space-y-5">
      {/* Encabezado principal */}
      <header className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl">
              Bitácora de Auditoría Inmutable
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {rol === 'auditor'
                ? 'Trazabilidad transversal de solo lectura sobre calificaciones oficiales de Bolsa y ajustes de corredoras.'
                : 'Supervisión de solo lectura de eventos registrados automáticamente sobre calificaciones del mercado.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {horaSync && (
              <span className="numeric-tabular rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
                Última consulta: {horaSync}
              </span>
            )}

            <button
              type="button"
              onClick={recargar}
              disabled={cargando || recargando || rangoFechasInvalido}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {recargando ? 'Actualizando...' : 'Actualizar'}
            </button>
          </div>
        </div>
      </header>

      {/* Banner discreto de inmutabilidad */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-primary/20 bg-slate-50 px-4 py-3 text-xs text-slate-700"
      >
        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
          i
        </span>
        <div>
          <p className="font-semibold text-primary">
            Registro inmutable (append-only) protegido en PostgreSQL
          </p>
          <p className="mt-0.5 text-slate-600">
            Esta bitácora es alimentada exclusivamente por triggers automáticos en base de datos (
            <code className="font-mono">fn_registrar_auditoria</code>) con snapshots JSONB antes y
            después de cada operación. Ningún usuario o rol puede insertar, modificar o eliminar
            entradas de auditoría (<code className="font-mono">RLS-06</code> +{' '}
            <code className="font-mono">REVOKE</code>).
          </p>
        </div>
      </div>

      {/* Tarjetas de estadísticas rápidas */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Eventos filtrados</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-primary">
            {estadisticas.total}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Creaciones (INSERT)</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-success">
            {estadisticas.creaciones}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Modificaciones (UPDATE)</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-accent">
            {estadisticas.modificaciones}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Eliminaciones lógicas</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-error">
            {estadisticas.eliminacionesLogicas}
          </p>
        </article>
      </div>

      {/* Barra de filtros responsive (1 col móvil, 2 cols tablet, horizontal escritorio) */}
      <section
        aria-label="Filtros de auditoría"
        className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7 lg:items-end">
          <div>
            <label
              htmlFor="auditoria-fecha-desde"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Desde
            </label>
            <input
              id="auditoria-fecha-desde"
              type="date"
              value={filtros.fechaDesde}
              onChange={(e) => actualizarFiltro('fechaDesde', e.target.value)}
              className="numeric-tabular mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div>
            <label
              htmlFor="auditoria-fecha-hasta"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Hasta
            </label>
            <input
              id="auditoria-fecha-hasta"
              type="date"
              value={filtros.fechaHasta}
              onChange={(e) => actualizarFiltro('fechaHasta', e.target.value)}
              className="numeric-tabular mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div>
            <label
              htmlFor="auditoria-tipo-accion"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Acción
            </label>
            <select
              id="auditoria-tipo-accion"
              value={filtros.tipoAccion}
              onChange={(e) => actualizarFiltro('tipoAccion', e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="Todos">Todos</option>
              <option value="INSERT">INSERT</option>
              <option value="UPDATE">UPDATE</option>
              <option value="ELIMINACION_LOGICA">ELIMINACION_LOGICA</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="auditoria-origen-datos"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Origen
            </label>
            <select
              id="auditoria-origen-datos"
              value={filtros.origenDatos}
              onChange={(e) => actualizarFiltro('origenDatos', e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="Todos">Todos</option>
              <option value="Bolsa">Bolsa</option>
              <option value="Corredora">Corredora</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="auditoria-tabla"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Tabla afectada
            </label>
            <select
              id="auditoria-tabla"
              value={filtros.tablaAfectada}
              onChange={(e) => actualizarFiltro('tablaAfectada', e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="Todas">Todas</option>
              <option value="calificacion_oficial">calificacion_oficial</option>
              <option value="calificacion_particular">calificacion_particular</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="auditoria-busqueda"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Usuario o Registro ID
            </label>
            <input
              id="auditoria-busqueda"
              type="search"
              value={filtros.busqueda}
              onChange={(e) => actualizarFiltro('busqueda', e.target.value)}
              placeholder="Nombre o UUID..."
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            />
          </div>

          <div className="md:col-span-2 lg:col-span-1">
            <button
              type="button"
              onClick={limpiarFiltros}
              disabled={!hayFiltrosActivos}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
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
