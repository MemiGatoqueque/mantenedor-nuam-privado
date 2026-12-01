/**
 * Primitivas de loading reutilizables (spinner y skeleton).
 * - Los contenedores de carga exponen aria-busy="true" mientras duran
 *   (las pruebas E2E esperan que desaparezca).
 * - Los elementos decorativos son aria-hidden.
 * - Los skeletons NO usan <tr>/<tbody> para no generar falsos positivos en `tbody tr`.
 */

export function Spinner({ className = 'h-4 w-4', claro = false }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 animate-spin rounded-full border-2 ${
        claro ? 'border-white/40 border-t-white' : 'border-slate-300 border-t-accent'
      } ${className}`}
    />
  );
}

/** Texto + spinner en línea, útil dentro de botones. */
export function EtiquetaCargando({ cargando, children, claro = false }) {
  return (
    <span className="inline-flex items-center justify-center gap-2">
      {cargando && <Spinner claro={claro} className="h-3.5 w-3.5" />}
      <span>{children}</span>
    </span>
  );
}

/** Skeleton de tarjeta/tabla con altura mínima estable para evitar saltos de layout. */
export function PanelCargando({
  filas = 3,
  titulo = true,
  etiqueta = 'Cargando datos...',
  className = '',
}) {
  return (
    <div
      aria-busy="true"
      className={`animate-cargando-entrada min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-sm ${className}`}
    >
      <div className="mb-4 flex items-center gap-2 text-xs font-medium text-slate-500">
        <Spinner />
        <span>{etiqueta}</span>
      </div>
      <div aria-hidden="true" className="space-y-3">
        {titulo && <div className="h-5 w-48 max-w-full animate-pulse rounded bg-slate-200" />}
        {Array.from({ length: filas }, (_, i) => (
          <div key={i} className="h-10 w-full animate-pulse rounded bg-slate-100" />
        ))}
      </div>
    </div>
  );
}

/** Capa sutil sobre contenido existente durante recargas silenciosas. */
export function BarraProgreso({ activa }) {
  return (
    <div
      aria-hidden="true"
      className={`h-0.5 w-full overflow-hidden rounded bg-transparent transition-opacity duration-150 ${
        activa ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div className="h-full w-1/3 animate-barra-progreso rounded bg-accent" />
    </div>
  );
}
