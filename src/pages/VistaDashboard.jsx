import { useEffect, useMemo, useState } from 'react';
import FormularioTributario from '../components/FormularioTributario.jsx';
import TablaCalificaciones from '../components/TablaCalificaciones.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useCalificaciones } from '../hooks/useCalificaciones.js';
import { EtiquetaCargando } from '../components/Cargando.jsx';

const BADGE_REALTIME = {
  conectado: {
    texto: 'Realtime activo',
    punto: 'bg-success',
    contenedor: 'border-success/25 bg-emerald-50 text-success',
  },
  conectando: {
    texto: 'Conectando Realtime...',
    punto: 'bg-warning animate-pulse',
    contenedor: 'border-warning/25 bg-amber-50 text-warning',
  },
  error: {
    texto: 'Realtime con error',
    punto: 'bg-error',
    contenedor: 'border-error/25 bg-red-50 text-error',
  },
  desconectado: {
    texto: 'Realtime desconectado',
    punto: 'bg-slate-400',
    contenedor: 'border-slate-200 bg-slate-100 text-slate-600',
  },
  inactivo: {
    texto: 'Sincronización manual',
    punto: 'bg-slate-400',
    contenedor: 'border-slate-200 bg-slate-100 text-slate-600',
  },
};

function formatearHora(fecha) {
  if (!(fecha instanceof Date)) {
    return null;
  }
  return fecha.toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function VistaDashboard() {
  const { rol, razonSocial } = useAuth();
  const {
    mercados,
    instrumentos,
    ejerciciosDisponibles,
    calificacionesEfectivas,
    calificacionesFiltradas,
    filtros,
    actualizarFiltro,
    limpiarFiltros,
    cargando,
    recargando,
    guardando,
    error,
    estadoRealtime,
    ultimaActualizacion,
    recargar,
    guardarCalificacionParticular,
    eliminarLogicamenteParticular,
  } = useCalificaciones();

  const [registroEnModal, setRegistroEnModal] = useState(null);
  const [registroAEliminar, setRegistroAEliminar] = useState(null);
  const [errorModalEliminar, setErrorModalEliminar] = useState(null);
  const [mensajeExito, setMensajeExito] = useState(null);

  const esCorredor = rol === 'corredor';
  const soloLectura = !esCorredor;
  const hayFiltrosActivos = Boolean(
    filtros.mercadoId ||
      filtros.origen !== 'Todos' ||
      filtros.ejercicioComercial ||
      filtros.busqueda.trim()
  );

  useEffect(() => {
    function manejarEscape(event) {
      if (event.key !== 'Escape') {
        return;
      }
      if (registroAEliminar && !guardando) {
        setRegistroAEliminar(null);
        setErrorModalEliminar(null);
      } else if (registroEnModal && !guardando) {
        setRegistroEnModal(null);
      }
    }

    if (registroEnModal || registroAEliminar) {
      window.addEventListener('keydown', manejarEscape);
      return () => window.removeEventListener('keydown', manejarEscape);
    }
    return undefined;
  }, [registroEnModal, registroAEliminar, guardando]);

  const resumen = useMemo(() => {
    let bolsa = 0;
    let corredora = 0;
    const instrumentosUnicos = new Set();

    for (const reg of calificacionesFiltradas) {
      if (reg.origen_datos === 'Corredora') {
        corredora += 1;
      } else {
        bolsa += 1;
      }
      if (reg.instrumento_id) {
        instrumentosUnicos.add(reg.instrumento_id);
      }
    }

    return {
      totalFiltradas: calificacionesFiltradas.length,
      totalVigentes: calificacionesEfectivas.length,
      bolsa,
      corredora,
      instrumentosCubiertos: instrumentosUnicos.size,
    };
  }, [calificacionesFiltradas, calificacionesEfectivas]);

  async function manejarGuardarDesdeModal(payload) {
    const resultado = await guardarCalificacionParticular(payload);
    if (resultado.ok) {
      const nemonico = registroEnModal?.nemonico ?? 'el instrumento';
      const fueEdicion = Boolean(registroEnModal?.calif_particular_id);
      setRegistroEnModal(null);
      setMensajeExito(
        fueEdicion
          ? `Ajuste particular de ${nemonico} actualizado correctamente.`
          : `Ajuste particular de ${nemonico} registrado y vigente sobre la calificación oficial.`
      );
    }
    return resultado;
  }

  async function manejarConfirmarEliminacion() {
    if (!registroAEliminar?.calif_particular_id) {
      return;
    }
    setErrorModalEliminar(null);
    const resultado = await eliminarLogicamenteParticular(registroAEliminar.calif_particular_id);
    if (resultado.ok) {
      const nemonico = registroAEliminar.nemonico;
      setRegistroAEliminar(null);
      setMensajeExito(
        `Ajuste particular de ${nemonico} desactivado lógicamente. Si existía una calificación oficial de Bolsa, vuelve a quedar vigente.`
      );
    } else {
      setErrorModalEliminar(resultado.error || 'No se pudo desactivar el ajuste particular.');
    }
  }

  const infoRealtime = BADGE_REALTIME[estadoRealtime] ?? BADGE_REALTIME.desconectado;
  const horaSync = formatearHora(ultimaActualizacion);

  return (
    <section className="min-w-0 space-y-5">
      {/* Encabezado limpio */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl">
            Panel de Calificaciones Tributarias
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {esCorredor
              ? `Consulta las publicaciones de Bolsa y administra los ajustes de ${razonSocial ?? 'tu corredora'}.`
              : rol === 'auditor'
                ? 'Consulta de solo lectura: publicaciones de Bolsa y ajustes vigentes de las corredoras.'
                : 'Consulta las calificaciones oficiales vigentes publicadas en nuam Exchange.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
        {rol === 'auditor' && (
          <span
            title="Modo consulta: no puedes crear, editar ni eliminar registros"
            className="inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"
          >
            Solo lectura
          </span>
        )}
        <div
          className={`inline-flex shrink-0 items-center gap-1 self-start rounded-full border py-1 pl-3 pr-1 text-xs font-semibold ${infoRealtime.contenedor}`}
        >
          <span className={`h-2 w-2 rounded-full ${infoRealtime.punto}`} />
          <span className="ml-1">{infoRealtime.texto}</span>
          {horaSync && <span className="numeric-tabular opacity-80">· {horaSync}</span>}
          <button
            type="button"
            onClick={recargar}
            disabled={cargando || recargando}
            aria-label="Actualizar"
            title="Actualizar"
            className="ml-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-current transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <svg
              className={`h-3.5 w-3.5 ${recargando ? 'animate-spin' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.023 9.348h4.992V4.356M2.985 19.644v-4.992h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182"
              />
            </svg>
          </button>
        </div>
        </div>
      </header>

      {/* KPI compactos */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-bg-surface px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Calificaciones vigentes</p>
          <p className="mt-1 flex items-baseline justify-between gap-2">
            <span className="numeric-tabular text-2xl font-semibold text-primary">
              {resumen.totalFiltradas}
            </span>
            <span className="text-xs text-slate-500">de {resumen.totalVigentes}</span>
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Publicaciones de Bolsa</p>
          <p className="mt-1 flex items-baseline justify-between gap-2">
            <span className="numeric-tabular text-2xl font-semibold text-badge-bolsa-text">
              {resumen.bolsa}
            </span>
            <span className="rounded-full bg-badge-bolsa-bg px-2 py-0.5 text-[10px] font-semibold text-badge-bolsa-text">
              Datos oficiales
            </span>
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Ajustes de Corredora</p>
          <p className="mt-1 flex items-baseline justify-between gap-2">
            <span className="numeric-tabular text-2xl font-semibold text-badge-corredora-text">
              {resumen.corredora}
            </span>
            <span className="rounded-full bg-badge-corredora-bg px-2 py-0.5 text-[10px] font-semibold text-badge-corredora-text">
              Ajustes privados
            </span>
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface px-4 py-3 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Instrumentos activos</p>
          <p className="mt-1 flex items-baseline justify-between gap-2">
            <span className="numeric-tabular text-2xl font-semibold text-primary">
              {resumen.instrumentosCubiertos}
            </span>
            <span className="text-xs text-slate-500">Emisores distintos</span>
          </p>
        </article>
      </div>

      {/* Filtros en fila + leyenda */}
      <section
        aria-label="Filtros de calificaciones"
        className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1.5fr_auto] lg:items-end">
          <div className="min-w-0">
            <label
              htmlFor="filtro-mercado"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Mercado
            </label>
            <select
              id="filtro-mercado"
              value={filtros.mercadoId}
              onChange={(e) => actualizarFiltro('mercadoId', e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="">Todos los mercados</option>
              {mercados.map((mercado) => (
                <option key={mercado.mercado_id} value={String(mercado.mercado_id)}>
                  {mercado.codigo} — {mercado.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="filtro-origen"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Origen
            </label>
            <select
              id="filtro-origen"
              value={filtros.origen}
              onChange={(e) => actualizarFiltro('origen', e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="Todos">Todos</option>
              <option value="Bolsa">Bolsa</option>
              <option value="Corredora">Corredora</option>
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="filtro-ejercicio"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Ejercicio
            </label>
            <select
              id="filtro-ejercicio"
              value={filtros.ejercicioComercial}
              onChange={(e) => actualizarFiltro('ejercicioComercial', e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="">Todos los años</option>
              {ejerciciosDisponibles.map((anio) => (
                <option key={anio} value={String(anio)}>
                  {anio}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="filtro-busqueda"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Buscar nemónico
            </label>
            <div className="relative">
              <input
                id="filtro-busqueda"
                type="search"
                value={filtros.busqueda}
                onChange={(e) => actualizarFiltro('busqueda', e.target.value)}
                placeholder="Ej: CHILE-AC, SQM-B..."
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm text-primary placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 [&::-webkit-search-cancel-button]:appearance-none"
              />
              {filtros.busqueda && (
                <button
                  type="button"
                  onClick={() => actualizarFiltro('busqueda', '')}
                  aria-label="Borrar búsqueda"
                  className="absolute right-1.5 top-1/2 mt-0.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-base leading-none text-slate-400 transition-colors hover:bg-slate-100 hover:text-primary"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-2 lg:col-span-1">
            <button
              type="button"
              onClick={limpiarFiltros}
              disabled={!hayFiltrosActivos}
              className="w-full rounded-lg px-3 py-2 text-sm font-medium text-accent transition-colors hover:bg-badge-bolsa-bg/60 disabled:cursor-not-allowed disabled:opacity-50 lg:w-auto"
            >
              Limpiar filtros
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6">
          <span className="flex items-center gap-2">
            <span className="rounded-full bg-badge-bolsa-bg px-2 py-0.5 text-[11px] font-semibold text-badge-bolsa-text">
              Bolsa
            </span>
            Dato oficial publicado por la bolsa.
          </span>
          <span className="flex items-center gap-2">
            <span className="rounded-full bg-badge-corredora-bg px-2 py-0.5 text-[11px] font-semibold text-badge-corredora-text">
              Corredora
            </span>
            Ajuste privado que prevalece sin alterar el oficial.
          </span>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-error/30 bg-red-50 px-4 py-3 text-sm text-error"
        >
          {error}
        </div>
      )}

      {mensajeExito && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-lg border border-success/30 bg-emerald-50 px-4 py-3 text-sm text-success"
        >
          <span>{mensajeExito}</span>
          <button
            type="button"
            onClick={() => setMensajeExito(null)}
            className="shrink-0 text-xs font-semibold underline hover:no-underline"
          >
            Ocultar
          </button>
        </div>
      )}

      <TablaCalificaciones
        calificaciones={calificacionesFiltradas}
        cargando={cargando}
        soloLectura={soloLectura}
        mostrarCorredora={rol === 'auditor'}
        hayFiltrosActivos={hayFiltrosActivos}
        textoBusqueda={filtros.busqueda}
        onCrearAjuste={(registro) => {
          setMensajeExito(null);
          setRegistroEnModal(registro);
        }}
        onEditarParticular={(registro) => {
          setMensajeExito(null);
          setRegistroEnModal(registro);
        }}
        onEliminarParticular={(registro) => {
          setMensajeExito(null);
          setErrorModalEliminar(null);
          setRegistroAEliminar(registro);
        }}
        onLimpiarFiltros={limpiarFiltros}
      />

      {/* Modal para crear o editar ajuste particular sin perder filtros */}
      {registroEnModal && esCorredor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-titulo-ajuste"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-primary/50 p-4 sm:py-8"
        >
          <div className="w-full max-w-4xl rounded-xl border border-slate-200 bg-bg-app p-5 shadow-xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 id="modal-titulo-ajuste" className="text-lg font-semibold text-primary">
                  {registroEnModal.calif_particular_id
                    ? `Editar ajuste — ${registroEnModal.nemonico}`
                    : `Crear ajuste — ${registroEnModal.nemonico}`}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Ejercicio {registroEnModal.ejercicio_comercial} · Secuencia #
                  {registroEnModal.secuencia_evento}
                </p>
              </div>

              <button
                type="button"
                onClick={() => !guardando && setRegistroEnModal(null)}
                disabled={guardando}
                aria-label="Cerrar modal"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xl leading-none text-slate-500 transition-colors hover:bg-slate-100 hover:text-primary disabled:opacity-50"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <FormularioTributario
              key={
                registroEnModal.calif_particular_id ??
                `oficial-${registroEnModal.calif_oficial_id}`
              }
              modo="particular"
              registroInicial={registroEnModal}
              instrumentos={instrumentos}
              onGuardar={manejarGuardarDesdeModal}
              onCancelar={() => setRegistroEnModal(null)}
              textoBotonGuardar={
                registroEnModal.calif_particular_id
                  ? 'Calcular y Guardar Cambios'
                  : 'Calcular y Guardar Ajuste'
              }
            />
          </div>
        </div>
      )}

      {/* Modal de confirmación para desactivar un ajuste */}
      {registroAEliminar && esCorredor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-titulo-eliminar"
          className="fixed inset-0 z-50 flex items-center justify-center bg-primary/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-error"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth="1.8" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                  />
                </svg>
              </span>
              <h2 id="modal-titulo-eliminar" className="text-lg font-semibold text-primary">
                Confirmar eliminación lógica
              </h2>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              ¿Deseas desactivar el ajuste particular de{' '}
              <strong className="font-semibold text-primary">{registroAEliminar.nemonico}</strong>{' '}
              (Ejercicio{' '}
              <span className="numeric-tabular">{registroAEliminar.ejercicio_comercial}</span> ·
              Sec. <span className="numeric-tabular">#{registroAEliminar.secuencia_evento}</span>)?
            </p>
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Este ajuste dejará de aparecer en tu panel, pero su historial se conservará en
              auditoría. Si existe una publicación oficial de Bolsa, volverá a mostrarse
              automáticamente.
            </p>

            {errorModalEliminar && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-xs text-error"
              >
                {errorModalEliminar}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setRegistroAEliminar(null);
                  setErrorModalEliminar(null);
                }}
                disabled={guardando}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-primary hover:bg-slate-50 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={manejarConfirmarEliminacion}
                disabled={guardando}
                className="rounded-lg bg-error px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <EtiquetaCargando cargando={guardando} claro>{guardando ? 'Desactivando...' : 'Confirmar eliminación'}</EtiquetaCargando>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
