import { useEffect, useRef, useState } from 'react';
import {
  FACTORES_SUMA_8_16,
  LIMITE_SUMA_FACTORES_8_16,
  TODOS_LOS_FACTORES,
  esFactorCero,
  formatearDecimalTributario,
  validarSumaFactores8a16,
} from '../utils/validadorTributario.js';

function etiquetaFactor(clave) {
  return `Factor ${clave.replace('factor_', '')}`;
}

function obtenerClaveFila(registro, indice) {
  if (registro?.calif_particular_id) {
    return `part-${registro.calif_particular_id}`;
  }
  if (registro?.calif_oficial_id) {
    return `of-${registro.calif_oficial_id}`;
  }
  return `row-${registro?.instrumento_id ?? 'inst'}-${registro?.ejercicio_comercial ?? 'anio'}-${registro?.secuencia_evento ?? indice
    }`;
}

function BadgeOrigen({ esCorredora }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${esCorredora
        ? 'bg-badge-corredora-bg text-badge-corredora-text'
        : 'bg-badge-bolsa-bg text-badge-bolsa-text'
        }`}
    >
      {esCorredora ? 'Corredora' : 'Bolsa'}
    </span>
  );
}

function sumaCumpleLimite(registro) {
  try {
    return validarSumaFactores8a16(registro);
  } catch {
    return false;
  }
}

function InspectorFactores({ registro, esAjusteVigente, onCerrar }) {
  const [pestana, setPestana] = useState('principales');
  const botonCerrarRef = useRef(null);
  const esCorredora = registro.origen_datos === 'Corredora';
  const cumple = sumaCumpleLimite(registro);
  const claves = pestana === 'principales' ? FACTORES_SUMA_8_16 : TODOS_LOS_FACTORES;
  const cantidadConValor = TODOS_LOS_FACTORES.filter(
    (clave) => !esFactorCero(formatearDecimalTributario(registro[clave]))
  ).length;

  useEffect(() => {
    const elementoPrevio = document.activeElement;
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    botonCerrarRef.current?.focus();

    function manejarTecla(event) {
      if (event.key === 'Escape') {
        onCerrar();
      }
    }
    window.addEventListener('keydown', manejarTecla);

    return () => {
      window.removeEventListener('keydown', manejarTecla);
      document.body.style.overflow = overflowPrevio;
      if (elementoPrevio instanceof HTMLElement && document.contains(elementoPrevio)) {
        elementoPrevio.focus();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="absolute inset-0 bg-primary/40"
        onClick={onCerrar}
        aria-hidden="true"
      />

      <aside
        role="complementary"
        aria-label="Inspector de factores"
        className="absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col border-l border-slate-200 bg-bg-surface shadow-xl transition-transform duration-200 starting:translate-x-full"
      >
        <div className="flex-none border-b border-slate-200 px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Inspector de factores
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-primary">{registro.nemonico}</h2>
                <BadgeOrigen esCorredora={esCorredora} />
              </div>
              {registro.descripcion_instrumento && (
                <p className="mt-0.5 text-sm text-slate-600">
                  {registro.descripcion_instrumento}
                  {registro.mercado_codigo ? ` · ${registro.mercado_codigo}` : ''}
                </p>
              )}
            </div>
            <button
              ref={botonCerrarRef}
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar inspector"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-lg bg-slate-50 px-3 py-2.5 text-xs">
            <div className="min-w-0">
              <dt className="text-slate-500">Ejercicio / Sec.</dt>
              <dd className="numeric-tabular mt-0.5 whitespace-nowrap font-semibold text-primary">
                {registro.ejercicio_comercial} / {registro.secuencia_evento}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-slate-500">Fecha de pago</dt>
              <dd className="numeric-tabular mt-0.5 whitespace-nowrap font-semibold text-primary">
                {registro.fecha_pago}
              </dd>
            </div>
            <div className="col-span-2 min-w-0">
              <dt className="text-slate-500">Monto reajustado</dt>
              <dd className="numeric-tabular mt-0.5 whitespace-nowrap font-semibold text-primary">
                {formatearDecimalTributario(registro.monto_reajustado)}
              </dd>
            </div>
          </dl>

          {esCorredora && registro.corredora_nombre && (
            <p className="mt-2 text-xs font-medium text-badge-corredora-text">
              Ajuste privado de {registro.corredora_nombre}
            </p>
          )}

          {!esCorredora && (
            <p className="mt-2 text-xs text-slate-500">
              Dato oficial publicado por Bolsa: es de solo lectura.
            </p>
          )}

          {esAjusteVigente && (
            <p className="mt-2 text-xs text-success">
              Ajuste vigente sobre el registro oficial (datos oficiales preservados).
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <div className="rounded-xl border border-slate-200 bg-bg-app px-3 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Suma F8–F16</span>
              <span
                className={`numeric-tabular rounded-full px-2 py-0.5 text-[11px] font-semibold ${cumple ? 'bg-emerald-50 text-success' : 'bg-red-50 text-error'
                  }`}
              >
                {cumple ? '≤' : '>'} {LIMITE_SUMA_FACTORES_8_16}
              </span>
            </div>
            <p
              className={`numeric-tabular mt-1 text-2xl font-semibold ${cumple ? 'text-primary' : 'text-error'
                }`}
            >
              {formatearDecimalTributario(registro.suma_factores_8_16)}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Conjunto de factores"
            className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
          >
            {[
              { id: 'principales', texto: 'Principales (F08–F16)' },
              { id: 'todos', texto: `Todos (30) · ${cantidadConValor} con valor` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-factores-${tab.id}`}
                aria-selected={pestana === tab.id}
                aria-controls="panel-factores"
                onClick={() => setPestana(tab.id)}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${pestana === tab.id
                  ? 'bg-white text-primary shadow-xs'
                  : 'text-slate-600 hover:text-primary'
                  }`}
              >
                {tab.texto}
              </button>
            ))}
          </div>

          <ul
            id="panel-factores"
            role="tabpanel"
            aria-labelledby={`tab-factores-${pestana}`}
            className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200"
          >
            {claves.map((clave) => {
              const valor = formatearDecimalTributario(registro[clave]);
              const esCero = esFactorCero(valor);
              return (
                <li key={clave} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className={esCero ? 'text-slate-400' : 'font-medium text-primary'}>
                    {etiquetaFactor(clave)}
                  </span>
                  <span
                    className={`numeric-tabular text-xs ${esCero ? 'text-slate-400' : 'font-semibold text-primary'
                      }`}
                  >
                    {valor}
                  </span>
                </li>
              );
            })}
          </ul>

          <p className="mt-3 text-xs text-slate-500">
            La suma de F08 a F16 no puede superar {LIMITE_SUMA_FACTORES_8_16}.
          </p>
        </div>
      </aside>
    </div>
  );
}

export default function TablaCalificaciones({
  calificaciones = [],
  cargando = false,
  soloLectura = true,
  mostrarCorredora = false,
  hayFiltrosActivos = false,
  textoBusqueda = '',
  onCrearAjuste,
  onEditarParticular,
  onEliminarParticular,
  onLimpiarFiltros,
}) {
  const [claveSeleccionada, setClaveSeleccionada] = useState(null);

  const indiceSeleccionado = claveSeleccionada
    ? calificaciones.findIndex((reg, idx) => obtenerClaveFila(reg, idx) === claveSeleccionada)
    : -1;
  const registroSeleccionado = indiceSeleccionado >= 0 ? calificaciones[indiceSeleccionado] : null;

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
    const tituloVacio = textoBusqueda.trim()
      ? `No encontramos resultados para «${textoBusqueda.trim()}»`
      : 'No hay calificaciones que coincidan con los filtros aplicados';
    return (
      <div className="rounded-xl border border-slate-200 bg-bg-surface p-8 text-center shadow-sm">
        <p className="text-base font-semibold text-primary">
          {hayFiltrosActivos
            ? tituloVacio
            : 'Aún no existen calificaciones tributarias vigentes para mostrar'}
        </p>
        <p className="mt-1 text-sm text-slate-600">
          {hayFiltrosActivos
            ? 'Prueba con otra búsqueda o vuelve a ver todo el listado.'
            : 'Cuando se publiquen calificaciones oficiales o registres ajustes particulares, aparecerán aquí.'}
        </p>
        {hayFiltrosActivos && typeof onLimpiarFiltros === 'function' && (
          <button
            type="button"
            onClick={onLimpiarFiltros}
            className="mt-4 inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-slate-50"
          >
            Ver todas las calificaciones
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-bg-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
        <span>Selecciona una fila para ver el detalle de sus factores tributarios.</span>
        <span className="numeric-tabular font-medium text-primary">
          {calificaciones.length}{' '}
          {calificaciones.length === 1 ? 'registro vigente' : 'registros vigentes'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 min-w-[170px] border-r border-slate-200 bg-slate-50 px-3 py-3 shadow-[2px_0_6px_-2px_rgba(15,41,66,0.08)]"
              >
                Instrumento
              </th>
              <th scope="col" className="min-w-[120px] px-3 py-3">
                Origen
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3">
                Ejercicio / Sec.
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3">
                Fecha Pago
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">
                Monto Reajustado
              </th>
              <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">
                Suma F8–F16
              </th>
              {!soloLectura && (
                <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">
                  Acciones
                </th>
              )}
              <th scope="col" className="relative w-16 pl-6 pr-4 py-3">
                <span className="sr-only">Detalle</span>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200 bg-bg-surface">
            {calificaciones.map((registro, indice) => {
              const claveFila = obtenerClaveFila(registro, indice);
              const seleccionada = claveFila === claveSeleccionada && registroSeleccionado;
              const esCorredora = registro.origen_datos === 'Corredora';
              const esAjusteVigente =
                Boolean(registro.es_ajuste_particular) && Boolean(registro.tiene_respaldo_oficial);
              const fondoCelda = seleccionada ? 'bg-sky-50' : 'bg-bg-surface group-hover:bg-slate-50';

              return (
                <tr
                  key={claveFila}
                  onClick={() => setClaveSeleccionada(claveFila)}
                  data-seleccionada={seleccionada ? 'true' : undefined}
                  className={`group cursor-pointer transition-colors ${seleccionada ? 'bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                >
                  <td
                    className={`sticky left-0 z-10 border-r border-slate-200 px-3 py-4 align-middle shadow-[2px_0_6px_-2px_rgba(15,41,66,0.08)] ${fondoCelda} ${seleccionada ? 'shadow-[inset_3px_0_0_0_var(--color-accent),2px_0_6px_-2px_rgba(15,41,66,0.08)]' : ''
                      }`}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-primary">{registro.nemonico}</span>
                      {(registro.descripcion_instrumento || registro.mercado_codigo) && (
                        <p
                          className="mt-0.5 max-w-[160px] truncate text-xs text-slate-500"
                          title={registro.descripcion_instrumento}
                        >
                          {registro.descripcion_instrumento}
                          {registro.descripcion_instrumento && registro.mercado_codigo ? ' · ' : ''}
                          {registro.mercado_codigo}
                        </p>
                      )}
                    </div>
                  </td>

                  <td className="px-3 py-4 align-middle">
                    <div className="flex flex-col items-start gap-1">
                      <BadgeOrigen esCorredora={esCorredora} />
                      {esAjusteVigente && (
                        <span className="text-[11px] font-medium text-success">Ajuste sobre oficial</span>
                      )}
                      {mostrarCorredora && registro.corredora_nombre && (
                        <span className="text-xs text-slate-600">{registro.corredora_nombre}</span>
                      )}
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-3 py-4 align-middle">
                    <div className="numeric-tabular font-semibold text-primary">
                      {registro.ejercicio_comercial}
                    </div>
                    <div className="numeric-tabular text-xs text-slate-500">
                      Sec. #{registro.secuencia_evento}
                    </div>
                  </td>

                  <td className="numeric-tabular whitespace-nowrap px-3 py-4 align-middle text-slate-700">
                    {registro.fecha_pago}
                  </td>

                  <td className="numeric-tabular whitespace-nowrap px-3 py-4 text-right align-middle font-medium text-primary">
                    {formatearDecimalTributario(registro.monto_reajustado)}
                  </td>

                  <td className="numeric-tabular whitespace-nowrap px-3 py-4 text-right align-middle font-semibold text-primary">
                    {formatearDecimalTributario(registro.suma_factores_8_16)}
                  </td>

                  {!soloLectura && (
                    <td
                      className="whitespace-nowrap px-3 py-4 text-right align-middle"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {esCorredora ? (
                        <div className="inline-flex items-center justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => onEditarParticular?.(registro)}
                            className="rounded-md px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-badge-bolsa-bg/70"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => onEliminarParticular?.(registro)}
                            className="rounded-md px-3 py-1.5 text-xs font-medium text-error transition-colors hover:bg-red-50"
                          >
                            Eliminar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onCrearAjuste?.(registro)}
                          className="rounded-md px-3 py-1.5 text-xs font-medium text-accent transition-colors hover:bg-badge-bolsa-bg/70"
                        >
                          Crear ajuste
                        </button>
                      )}
                    </td>
                  )}

                  <td className="pl-6 pr-4 py-4 text-right align-middle">
                    <span className="group/ver relative inline-flex">
                      <button
                        type="button"
                        onClick={() => setClaveSeleccionada(claveFila)}
                        aria-label={`Ver factores de ${registro.nemonico}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-accent focus-visible:text-accent"
                      >
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth="1.8"
                          stroke="currentColor"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                        </svg>
                      </button>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-full right-0 z-30 mb-1.5 whitespace-nowrap rounded bg-primary px-2 py-1 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover/ver:opacity-100 group-focus-within/ver:opacity-100"
                      >
                        Ver factores
                      </span>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {registroSeleccionado && (
        <InspectorFactores
          key={claveSeleccionada}
          registro={registroSeleccionado}
          esAjusteVigente={
            Boolean(registroSeleccionado.es_ajuste_particular) &&
            Boolean(registroSeleccionado.tiene_respaldo_oficial)
          }
          onCerrar={() => setClaveSeleccionada(null)}
        />
      )}
    </div>
  );
}
