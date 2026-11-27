import { Fragment, useState } from 'react';
import {
  FACTORES_SUMA_8_16,
  TODOS_LOS_FACTORES,
  esFactorCero,
  formatearDecimalTributario,
} from '../utils/validadorTributario.js';

const FACTORES_COMPLEMENTARIOS = TODOS_LOS_FACTORES.filter(
  (clave) => !FACTORES_SUMA_8_16.includes(clave)
);

function etiquetaCortaFactor(clave) {
  return clave.replace('factor_', 'F');
}

function obtenerClaveFila(registro, indice) {
  if (registro?.calif_particular_id) {
    return `part-${registro.calif_particular_id}`;
  }
  if (registro?.calif_oficial_id) {
    return `of-${registro.calif_oficial_id}`;
  }
  return `row-${registro?.instrumento_id ?? 'inst'}-${registro?.ejercicio_comercial ?? 'anio'}-${
    registro?.secuencia_evento ?? indice
  }`;
}

export default function TablaCalificaciones({
  calificaciones = [],
  cargando = false,
  soloLectura = true,
  mostrarCorredora = false,
  hayFiltrosActivos = false,
  onCrearAjuste,
  onEditarParticular,
  onEliminarParticular,
  onLimpiarFiltros,
}) {
  const [filasExpandidas, setFilasExpandidas] = useState({});

  const totalColumnas = soloLectura ? 8 : 9;

  function alternarFila(claveFila) {
    setFilasExpandidas((prev) => ({
      ...prev,
      [claveFila]: !prev[claveFila],
    }));
  }

  if (cargando && calificaciones.length === 0) {
    return (
      <div
        aria-busy="true"
        className="rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-sm"
      >
        <div className="space-y-3">
          <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
          <div className="h-10 w-full animate-pulse rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (!cargando && calificaciones.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-bg-surface p-8 text-center shadow-sm">
        <p className="text-base font-semibold text-primary">
          {hayFiltrosActivos
            ? 'No hay calificaciones que coincidan con los filtros aplicados'
            : 'Aún no existen calificaciones tributarias vigentes para mostrar'}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {hayFiltrosActivos
            ? 'Ajusta los criterios de búsqueda o limpia los filtros para ver todo el listado.'
            : 'Cuando se publiquen calificaciones oficiales o registres ajustes particulares, aparecerán aquí.'}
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

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-bg-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
        <span>
          Desliza horizontalmente en pantallas pequeñas para revisar montos y factores; la columna{' '}
          <strong className="font-semibold text-primary">Instrumento</strong> permanece fija.
        </span>
        <span className="numeric-tabular font-medium text-primary">
          {calificaciones.length}{' '}
          {calificaciones.length === 1 ? 'registro vigente' : 'registros vigentes'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 min-w-[220px] border-r border-slate-200 bg-slate-50 px-4 py-3 shadow-[2px_0_6px_-2px_rgba(15,41,66,0.08)]"
              >
                Instrumento
              </th>
              <th scope="col" className="min-w-[165px] px-4 py-3">
                Origen
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Ejercicio / Sec.
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Fecha Pago
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                Monto Reajustado
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                Factor 8
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                Factor 9
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                Suma F8–F16
              </th>
              {!soloLectura && (
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                  Acciones
                </th>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 bg-bg-surface">
            {calificaciones.map((registro, indice) => {
              const claveFila = obtenerClaveFila(registro, indice);
              const estaExpandida = Boolean(filasExpandidas[claveFila]);
              const esCorredora = registro.origen_datos === 'Corredora';
              const esAjusteVigente =
                Boolean(registro.es_ajuste_particular) && Boolean(registro.tiene_respaldo_oficial);

              return (
                <Fragment key={claveFila}>
                  <tr className="group transition-colors hover:bg-slate-50">
                    <td className="sticky left-0 z-10 border-r border-slate-200 bg-bg-surface px-4 py-3 align-top shadow-[2px_0_6px_-2px_rgba(15,41,66,0.08)] group-hover:bg-slate-50">
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => alternarFila(claveFila)}
                          aria-expanded={estaExpandida}
                          aria-controls={`detalle-factores-${claveFila}`}
                          aria-label={
                            estaExpandida
                              ? `Ocultar los 30 factores de ${registro.nemonico}`
                              : `Inspeccionar los 30 factores de ${registro.nemonico}`
                          }
                          className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 transition-colors hover:border-accent hover:text-accent"
                        >
                          <svg
                            className={`h-3.5 w-3.5 transition-transform ${
                              estaExpandida ? 'rotate-90' : ''
                            }`}
                            fill="none"
                            viewBox="0 0 24 24"
                            strokeWidth="2.2"
                            stroke="currentColor"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M8.25 4.5l7.5 7.5-7.5 7.5"
                            />
                          </svg>
                        </button>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-primary">
                              {registro.nemonico}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                              {registro.mercado_codigo}
                            </span>
                          </div>
                          {registro.descripcion_instrumento && (
                            <p
                              className="mt-0.5 max-w-[185px] truncate text-xs text-slate-500"
                              title={registro.descripcion_instrumento}
                            >
                              {registro.descripcion_instrumento}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            esCorredora
                              ? 'bg-badge-corredora-bg text-badge-corredora-text'
                              : 'bg-badge-bolsa-bg text-badge-bolsa-text'
                          }`}
                        >
                          {esCorredora ? 'Corredora' : 'Bolsa'}
                        </span>

                        {esAjusteVigente && (
                          <span className="inline-flex items-center rounded-full border border-success/25 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-success">
                            Ajuste vigente
                          </span>
                        )}

                        {mostrarCorredora && registro.corredora_nombre && (
                          <span className="text-xs text-slate-600">
                            {registro.corredora_nombre}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 align-top">
                      <div className="numeric-tabular font-semibold text-primary">
                        {registro.ejercicio_comercial}
                      </div>
                      <div className="numeric-tabular text-xs text-slate-500">
                        Sec. #{registro.secuencia_evento}
                      </div>
                    </td>

                    <td className="numeric-tabular whitespace-nowrap px-4 py-3 align-top text-slate-700">
                      {registro.fecha_pago}
                    </td>

                    <td className="numeric-tabular whitespace-nowrap px-4 py-3 text-right align-top font-medium text-primary">
                      {formatearDecimalTributario(registro.monto_reajustado)}
                    </td>

                    <td className="numeric-tabular whitespace-nowrap px-4 py-3 text-right align-top text-primary">
                      {formatearDecimalTributario(registro.factor_08)}
                    </td>

                    <td className="numeric-tabular whitespace-nowrap px-4 py-3 text-right align-top text-primary">
                      {formatearDecimalTributario(registro.factor_09)}
                    </td>

                    <td className="numeric-tabular whitespace-nowrap px-4 py-3 text-right align-top font-semibold text-success">
                      {formatearDecimalTributario(registro.suma_factores_8_16)}
                    </td>

                    {!soloLectura && (
                      <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                        {esCorredora ? (
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => onEditarParticular?.(registro)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:border-accent hover:text-accent"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => onEliminarParticular?.(registro)}
                              className="rounded-md border border-error/30 bg-red-50 px-2.5 py-1 text-xs font-medium text-error transition-colors hover:bg-red-100"
                            >
                              Eliminar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onCrearAjuste?.(registro)}
                            className="rounded-md border border-accent/30 bg-badge-bolsa-bg/50 px-2.5 py-1 text-xs font-semibold text-badge-bolsa-text transition-colors hover:bg-badge-bolsa-bg"
                          >
                            Crear ajuste
                          </button>
                        )}
                      </td>
                    )}
                  </tr>

                  {estaExpandida && (
                    <tr id={`detalle-factores-${claveFila}`} className="bg-slate-50/90">
                      <td colSpan={totalColumnas} className="px-4 py-4">
                        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                            <div>
                              <h3 className="text-sm font-semibold text-primary">
                                Desglose completo de 30 factores tributarios — {registro.nemonico} (
                                {registro.ejercicio_comercial} · Sec. #{registro.secuencia_evento})
                              </h3>
                              <p className="mt-0.5 text-xs text-slate-600">
                                Mercado: {registro.mercado_nombre}
                                {registro.isin ? ` · ISIN: ${registro.isin}` : ''}
                              </p>
                            </div>

                            {esAjusteVigente && (
                              <span className="rounded-md border border-success/25 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-success">
                                Ajuste particular vigente sobre registro oficial (datos oficiales preservados)
                              </span>
                            )}
                          </div>

                          <div className="space-y-4">
                            <div>
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <h4 className="text-xs font-semibold uppercase tracking-wider text-primary">
                                  Factores 08 al 16 (Sujetos a límite Suma ≤ 1.00000000)
                                </h4>
                                <span className="numeric-tabular text-xs font-semibold text-success">
                                  Suma F8–F16: {formatearDecimalTributario(registro.suma_factores_8_16)}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9">
                                {FACTORES_SUMA_8_16.map((clave) => {
                                  const valorFormateado = formatearDecimalTributario(
                                    registro[clave]
                                  );
                                  const tieneValor = !esFactorCero(valorFormateado);
                                  return (
                                    <div
                                      key={clave}
                                      className={`rounded-md border px-2.5 py-2 ${
                                        tieneValor
                                          ? 'border-accent/30 bg-badge-bolsa-bg/25'
                                          : 'border-slate-200 bg-slate-50/70'
                                      }`}
                                    >
                                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                                        {etiquetaCortaFactor(clave)}
                                      </div>
                                      <div
                                        className={`numeric-tabular mt-0.5 text-xs ${
                                          tieneValor
                                            ? 'font-semibold text-primary'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        {valorFormateado}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            <div>
                              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600">
                                Factores 17 al 37 (Complementarios)
                              </h4>

                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7">
                                {FACTORES_COMPLEMENTARIOS.map((clave) => {
                                  const valorFormateado = formatearDecimalTributario(
                                    registro[clave]
                                  );
                                  const tieneValor = !esFactorCero(valorFormateado);
                                  return (
                                    <div
                                      key={clave}
                                      className={`rounded-md border px-2.5 py-2 ${
                                        tieneValor
                                          ? 'border-primary/25 bg-slate-100'
                                          : 'border-slate-200 bg-slate-50/50'
                                      }`}
                                    >
                                      <div className="text-[11px] font-semibold uppercase text-slate-500">
                                        {etiquetaCortaFactor(clave)}
                                      </div>
                                      <div
                                        className={`numeric-tabular mt-0.5 text-xs ${
                                          tieneValor
                                            ? 'font-semibold text-primary'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        {valorFormateado}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
