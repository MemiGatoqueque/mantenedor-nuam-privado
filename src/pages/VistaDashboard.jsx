import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import FormularioTributario from '../components/FormularioTributario.jsx';
import TablaCalificaciones from '../components/TablaCalificaciones.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useCalificaciones } from '../hooks/useCalificaciones.js';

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
    <section className="space-y-5">
      {/* Encabezado principal */}
      <header className="rounded-xl border border-slate-200 bg-bg-surface p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-primary sm:text-2xl">
              Calificaciones Tributarias
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {esCorredor
                ? `Vista operativa para ${razonSocial ?? 'tu corredora'}: tus ajustes particulares prevalecen sobre el registro oficial sin modificarlo.`
                : rol === 'auditor'
                  ? 'Consulta transversal de solo lectura sobre calificaciones oficiales de Bolsa y ajustes vigentes de corredoras.'
                  : 'Vista de consulta de calificaciones oficiales vigentes publicadas en nuam Exchange.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold ${infoRealtime.contenedor}`}
            >
              <span className={`h-2 w-2 rounded-full ${infoRealtime.punto}`} />
              <span>{infoRealtime.texto}</span>
              {horaSync && (
                <span className="numeric-tabular opacity-80">· {horaSync}</span>
              )}
            </div>

            <button
              type="button"
              onClick={recargar}
              disabled={cargando || recargando}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {recargando ? 'Sincronizando...' : 'Actualizar'}
            </button>

            {esCorredor && (
              <Link
                to="/calculo-manual"
                className="inline-flex items-center rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary"
              >
                + Nuevo Ingreso Manual
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Tarjetas resumen compactas */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Vigentes mostradas</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-primary">
            {resumen.totalFiltradas}
            <span className="ml-1.5 text-xs font-normal text-slate-500">
              / {resumen.totalVigentes}
            </span>
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Origen Bolsa</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-badge-bolsa-text">
            {resumen.bolsa}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Ajustes Corredora</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-badge-corredora-text">
            {resumen.corredora}
          </p>
        </article>

        <article className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Instrumentos</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-primary">
            {resumen.instrumentosCubiertos}
          </p>
        </article>
      </div>

      {/* Barra de filtros responsive (1 col móvil, 2 cols tablet, horizontal >= 1024px) */}
      <section
        aria-label="Filtros de calificaciones"
        className="rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <div>
            <label
              htmlFor="filtro-mercado"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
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

          <div>
            <label
              htmlFor="filtro-origen"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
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

          <div>
            <label
              htmlFor="filtro-ejercicio"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Ejercicio Comercial
            </label>
            <select
              id="filtro-ejercicio"
              value={filtros.ejercicioComercial}
              onChange={(e) => actualizarFiltro('ejercicioComercial', e.target.value)}
              className="numeric-tabular mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
            >
              <option value="">Todos los años</option>
              {ejerciciosDisponibles.map((anio) => (
                <option key={anio} value={String(anio)}>
                  {anio}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filtro-busqueda"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Buscar por nemónico
            </label>
            <input
              id="filtro-busqueda"
              type="search"
              value={filtros.busqueda}
              onChange={(e) => actualizarFiltro('busqueda', e.target.value)}
              placeholder="Ej: CHILE-AC, SQM-B..."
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
                    ? `Editar ajuste particular — ${registroEnModal.nemonico}`
                    : `Crear ajuste particular sobre ${registroEnModal.nemonico}`}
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
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cerrar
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

      {/* Modal de confirmación para eliminación lógica (activo = false) */}
      {registroAEliminar && esCorredor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-titulo-eliminar"
          className="fixed inset-0 z-50 flex items-center justify-center bg-primary/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-xl">
            <h2 id="modal-titulo-eliminar" className="text-lg font-semibold text-primary">
              Confirmar eliminación lógica
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              ¿Deseas desactivar el ajuste particular de{' '}
              <strong className="font-semibold text-primary">{registroAEliminar.nemonico}</strong>{' '}
              (Ejercicio{' '}
              <span className="numeric-tabular">{registroAEliminar.ejercicio_comercial}</span> ·
              Sec. <span className="numeric-tabular">#{registroAEliminar.secuencia_evento}</span>)?
            </p>
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              El registro quedará marcado como inactivo (<code className="font-mono">activo = false</code>)
              preservando la trazabilidad en auditoría. Si existe una calificación oficial de Bolsa,
              esta volverá a mostrarse como vigente.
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
                {guardando ? 'Desactivando...' : 'Confirmar eliminación'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
