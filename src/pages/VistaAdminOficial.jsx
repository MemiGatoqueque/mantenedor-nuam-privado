import { useEffect, useMemo, useState } from 'react';
import FormularioTributario from '../components/FormularioTributario.jsx';
import { useCalificaciones } from '../hooks/useCalificaciones.js';
import { formatearDecimalTributario } from '../utils/validadorTributario.js';
import { PanelCargando } from '../components/Cargando.jsx';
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

const ESTILO_ESTADO_PUBLICACION = {
  VIGENTE: 'border-success/25 bg-emerald-50 text-success',
  PUBLICADO: 'border-badge-bolsa-text/25 bg-badge-bolsa-bg text-badge-bolsa-text',
  BORRADOR: 'border-slate-300 bg-slate-100 text-slate-700',
  RECTIFICADA: 'border-accent/25 bg-blue-50 text-accent',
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

function IconoSelloBolsa() {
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
        d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
      />
    </svg>
  );
}

function IconoSync() {
  return (
    <svg
      className="h-4 w-4 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth="2"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
      />
    </svg>
  );
}

export default function VistaAdminOficial() {
  const {
    instrumentos,
    calificacionesOficiales,
    cargando,
    recargando,
    guardando,
    error,
    estadoRealtime,
    ultimaActualizacion,
    recargar,
    guardarCalificacionOficial,
    eliminarLogicamenteOficial,
  } = useCalificaciones();

  const [registroEnEdicion, setRegistroEnEdicion] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const [registroADesactivar, setRegistroADesactivar] = useState(null);
  const [errorModalDesactivar, setErrorModalDesactivar] = useState(null);
  const [mensajeExito, setMensajeExito] = useState(null);

  const [filtroBusqueda, setFiltroBusqueda] = useState('');
  const [filtroEjercicio, setFiltroEjercicio] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');

  const [pestana, setPestana] = useState('formulario');

  useEffect(() => {
    function manejarEscape(event) {
      if (event.key === 'Escape' && registroADesactivar && !guardando) {
        setRegistroADesactivar(null);
        setErrorModalDesactivar(null);
      }
    }

    if (registroADesactivar) {
      window.addEventListener('keydown', manejarEscape);
      return () => window.removeEventListener('keydown', manejarEscape);
    }
    return undefined;
  }, [registroADesactivar, guardando]);

  const ejerciciosDisponibles = useMemo(() => {
    const anios = new Set();
    for (const reg of calificacionesOficiales) {
      if (reg.ejercicio_comercial) {
        anios.add(reg.ejercicio_comercial);
      }
    }
    return Array.from(anios).sort((a, b) => b - a);
  }, [calificacionesOficiales]);

  const resumenEstados = useMemo(() => {
    let publicadas = 0;
    let borrador = 0;
    let rectificadas = 0;

    for (const reg of calificacionesOficiales) {
      const estado = String(reg.estado_publicacion || 'VIGENTE').toUpperCase();
      if (estado === 'BORRADOR') {
        borrador += 1;
      } else if (estado === 'RECTIFICADA') {
        rectificadas += 1;
      } else {
        publicadas += 1;
      }
    }

    return {
      total: calificacionesOficiales.length,
      publicadas,
      borrador,
      rectificadas,
    };
  }, [calificacionesOficiales]);

  const oficialesFiltradas = useMemo(() => {
    const termino = filtroBusqueda.trim().toLowerCase();
    return calificacionesOficiales.filter((reg) => {
      if (
        filtroEjercicio !== '' &&
        String(reg.ejercicio_comercial ?? '') !== filtroEjercicio
      ) {
        return false;
      }

      if (
        filtroEstado !== 'Todos' &&
        String(reg.estado_publicacion ?? 'VIGENTE').toUpperCase() !== filtroEstado
      ) {
        return false;
      }

      if (termino !== '') {
        const nemonico = String(reg.nemonico ?? '').toLowerCase();
        const descripcion = String(reg.descripcion_instrumento ?? '').toLowerCase();
        if (!nemonico.includes(termino) && !descripcion.includes(termino)) {
          return false;
        }
      }

      return true;
    });
  }, [calificacionesOficiales, filtroBusqueda, filtroEjercicio, filtroEstado]);

  const hayFiltrosActivos = Boolean(
    filtroBusqueda.trim() || filtroEjercicio !== '' || filtroEstado !== 'Todos'
  );

  function limpiarFiltrosLocales() {
    setFiltroBusqueda('');
    setFiltroEjercicio('');
    setFiltroEstado('Todos');
  }

  function iniciarNuevaCalificacion() {
    setRegistroEnEdicion(null);
    setFormKey((prev) => prev + 1);
    setMensajeExito(null);
    setPestana('formulario');
  }

  function volverAlCatalogo() {
    setPestana('catalogo');
  }

  function seleccionarParaEditar(registro) {
    setRegistroEnEdicion(registro);
    setMensajeExito(null);
    setPestana('formulario');
  }

  async function manejarGuardarOficial(payload) {
    const resultado = await guardarCalificacionOficial(payload);
    if (resultado.ok) {
      const instrumento = instrumentos.find(
        (inst) => inst.instrumento_id === payload.instrumento_id
      );
      const nemonico =
        instrumento?.nemonico ?? registroEnEdicion?.nemonico ?? 'el instrumento';
      const fueEdicion = Boolean(payload?.calif_oficial_id);

      setRegistroEnEdicion(null);
      setFormKey((prev) => prev + 1);
      setPestana('catalogo');
      setMensajeExito(
        fueEdicion
          ? `Calificación oficial de ${nemonico} (${payload.estado_publicacion}) actualizada en calificacion_oficial sin alterar ajustes particulares de corredoras.`
          : `Calificación oficial de ${nemonico} (${payload.estado_publicacion}) publicada en calificacion_oficial.`
      );
    }
    return resultado;
  }

  async function manejarConfirmarDesactivacion() {
    if (!registroADesactivar?.calif_oficial_id) {
      return;
    }
    setErrorModalDesactivar(null);

    const resultado = await eliminarLogicamenteOficial(
      registroADesactivar.calif_oficial_id
    );
    if (resultado.ok) {
      const nemonico = registroADesactivar.nemonico;
      if (
        registroEnEdicion?.calif_oficial_id ===
        registroADesactivar.calif_oficial_id
      ) {
        setRegistroEnEdicion(null);
        setFormKey((prev) => prev + 1);
      }
      setRegistroADesactivar(null);
      setMensajeExito(
        `Calificación oficial de ${nemonico} desactivada lógicamente (activo = false) y registrada en la bitácora de auditoría.`
      );
    } else {
      setErrorModalDesactivar(
        resultado.error || 'No fue posible desactivar la calificación oficial.'
      );
    }
  }

  const infoRealtime = BADGE_REALTIME[estadoRealtime] ?? BADGE_REALTIME.desconectado;
  const horaSync = formatearHora(ultimaActualizacion);

  return (
    <section className="min-w-0 space-y-5">
      {/* Encabezado institucional limpio */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-badge-bolsa-text/20 bg-badge-bolsa-bg px-3 py-0.5 text-xs font-semibold text-badge-bolsa-text">
            <IconoSelloBolsa />
            <span>Zona Oficial de Bolsa</span>
          </span>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-primary sm:text-2xl">
            Administración y Publicación Oficial (Bolsa)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Publica o actualiza los valores oficiales del mercado con precisión de 8 decimales. Los
            cambios aquí nunca sobrescriben los ajustes privados de las corredoras.
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:items-end lg:w-auto">
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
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
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <EtiquetaCargando cargando={recargando}>{recargando ? 'Sincronizando...' : 'Actualizar'}</EtiquetaCargando>
            </button>
          </div>

          {pestana === 'catalogo' && (
            <button
              type="button"
              onClick={iniciarNuevaCalificacion}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary"
            >
              + Nueva Calificación Oficial
            </button>
          )}
        </div>
      </header>

      {/* Aviso informativo de sincronización en tiempo real */}
      <div
        role="note"
        className="flex items-center gap-2.5 rounded-xl border border-badge-bolsa-text/20 bg-badge-bolsa-bg/45 px-4 py-2.5 text-xs font-medium text-badge-bolsa-text"
      >
        <IconoSync />
        <span>
          Las publicaciones vigentes se sincronizan automáticamente en tiempo real con todas las
          corredoras.
        </span>
      </div>

      {/* Tarjetas resumen */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <article className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Oficiales activas</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-primary">
            {resumenEstados.total}
          </p>
        </article>

        <article className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Vigentes / Publicadas</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-success">
            {resumenEstados.publicadas}
          </p>
        </article>

        <article className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">En Borrador</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-warning">
            {resumenEstados.borrador}
          </p>
        </article>

        <article className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Rectificadas</p>
          <p className="numeric-tabular mt-1 text-2xl font-semibold text-accent">
            {resumenEstados.rectificadas}
          </p>
        </article>
      </div>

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

      {/* Pestañas de la vista */}
      <div
        role="tablist"
        aria-label="Secciones de administración oficial"
        className="inline-flex max-w-full rounded-lg border border-slate-200 bg-slate-100 p-1"
      >
        {[
          { id: 'formulario', texto: 'Publicar / Editar' },
          { id: 'catalogo', texto: 'Catálogo' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={pestana === tab.id}
            onClick={() => setPestana(tab.id)}
            className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
              pestana === tab.id
                ? 'bg-white text-primary shadow-xs'
                : 'text-slate-600 hover:text-primary'
            }`}
          >
            {tab.texto}
          </button>
        ))}
      </div>

      {/* Listado de calificaciones oficiales existentes */}
      {pestana === 'catalogo' && (
      <section aria-labelledby="titulo-listado-oficiales" className="min-w-0 space-y-3">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-bg-surface p-4 shadow-sm">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2
                id="titulo-listado-oficiales"
                className="text-base font-semibold text-primary"
              >
                Catálogo de Calificaciones Oficiales Vigentes
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Revisa las publicaciones oficiales. Edita una para corregir sus valores o
                desactívala si ya no debe mostrarse; el cambio queda registrado.
              </p>
            </div>
            <span className="numeric-tabular rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-primary">
              {oficialesFiltradas.length} / {calificacionesOficiales.length} registros
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div className="min-w-0">
              <label
                htmlFor="oficial-filtro-busqueda"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Buscar por nemónico
              </label>
              <input
                id="oficial-filtro-busqueda"
                type="search"
                value={filtroBusqueda}
                onChange={(e) => setFiltroBusqueda(e.target.value)}
                placeholder="Ej: CHILE-AC, SQM-B..."
                className="mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="oficial-filtro-ejercicio"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Ejercicio Comercial
              </label>
              <select
                id="oficial-filtro-ejercicio"
                value={filtroEjercicio}
                onChange={(e) => setFiltroEjercicio(e.target.value)}
                className="numeric-tabular mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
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
                htmlFor="oficial-filtro-estado"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Estado Publicación
              </label>
              <select
                id="oficial-filtro-estado"
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value)}
                className="mt-1.5 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-primary focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              >
                <option value="Todos">Todos</option>
                <option value="VIGENTE">VIGENTE</option>
                <option value="PUBLICADO">PUBLICADO</option>
                <option value="BORRADOR">BORRADOR</option>
                <option value="RECTIFICADA">RECTIFICADA</option>
              </select>
            </div>

            <div className="min-w-0">
              <button
                type="button"
                onClick={limpiarFiltrosLocales}
                disabled={!hayFiltrosActivos}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-primary disabled:cursor-not-allowed disabled:opacity-45"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        </div>

        {oficialesFiltradas.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-bg-surface p-8 text-center shadow-sm">
            <p className="text-base font-semibold text-primary">
              {hayFiltrosActivos
                ? 'No hay calificaciones oficiales que coincidan con el filtro'
                : 'Aún no existen calificaciones oficiales activas'}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {hayFiltrosActivos
                ? 'Limpia los filtros para visualizar todo el catálogo oficial.'
                : 'Usa el botón "+ Nueva Calificación Oficial" para publicar la primera.'}
            </p>
          </div>
        ) : (
          <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-bg-surface shadow-sm">
            <div className="min-w-0 overflow-x-auto">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 z-20 min-w-[210px] border-r border-slate-200 bg-slate-50 px-4 py-3 shadow-[2px_0_6px_-2px_rgba(15,41,66,0.08)]"
                    >
                      Instrumento
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">
                      Ejercicio / Sec.
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">
                      Fecha Pago
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3">
                      Estado
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                      Monto Reajustado
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                      Factor 8
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                      Suma F8–F16
                    </th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                      Acciones
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 bg-bg-surface">
                  {oficialesFiltradas.map((registro) => {
                    const estado = String(
                      registro.estado_publicacion || 'VIGENTE'
                    ).toUpperCase();
                    const claseEstado =
                      ESTILO_ESTADO_PUBLICACION[estado] ??
                      'border-slate-300 bg-slate-100 text-slate-700';
                    const estaSeleccionado =
                      registroEnEdicion?.calif_oficial_id ===
                      registro.calif_oficial_id;

                    return (
                      <tr
                        key={registro.calif_oficial_id}
                        aria-current={estaSeleccionado ? 'true' : undefined}
                        className={`group transition-colors ${
                          estaSeleccionado
                            ? 'bg-badge-bolsa-bg/40'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td
                          className={`sticky left-0 z-10 border-r border-slate-200 px-4 py-3.5 align-top shadow-[2px_0_6px_-2px_rgba(15,41,66,0.08)] transition-colors ${
                            estaSeleccionado
                              ? 'border-l-4 border-l-accent bg-[#EFF6FF]'
                              : 'bg-bg-surface group-hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-primary">
                              {registro.nemonico}
                            </span>
                            <span className="rounded bg-badge-bolsa-bg px-1.5 py-0.5 text-[10px] font-semibold text-badge-bolsa-text">
                              Bolsa
                            </span>
                            {estaSeleccionado && (
                              <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-white">
                                Editando
                              </span>
                            )}
                          </div>
                          {registro.descripcion_instrumento && (
                            <p
                              className="mt-0.5 max-w-[190px] truncate text-xs text-slate-500"
                              title={registro.descripcion_instrumento}
                            >
                              {registro.descripcion_instrumento}
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 align-top">
                          <div className="numeric-tabular font-semibold text-primary">
                            {registro.ejercicio_comercial}
                          </div>
                          <div className="numeric-tabular text-xs text-slate-500">
                            Sec. #{registro.secuencia_evento}
                          </div>
                        </td>

                        <td className="numeric-tabular whitespace-nowrap px-4 py-3.5 align-top text-slate-700">
                          {registro.fecha_pago}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 align-top">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${claseEstado}`}
                          >
                            {estado}
                          </span>
                        </td>

                        <td className="numeric-tabular whitespace-nowrap px-4 py-3.5 text-right align-top font-medium text-primary">
                          {formatearDecimalTributario(registro.monto_reajustado)}
                        </td>

                        <td className="numeric-tabular whitespace-nowrap px-4 py-3.5 text-right align-top text-primary">
                          {formatearDecimalTributario(registro.factor_08)}
                        </td>

                        <td className="numeric-tabular whitespace-nowrap px-4 py-3.5 text-right align-top font-semibold text-success">
                          {formatearDecimalTributario(registro.suma_factores_8_16)}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-right align-top">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => seleccionarParaEditar(registro)}
                              disabled={guardando}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                                estaSeleccionado
                                  ? 'border-accent bg-accent text-white shadow-2xs'
                                  : 'border-accent/25 bg-badge-bolsa-bg/50 text-badge-bolsa-text hover:bg-badge-bolsa-bg'
                              }`}
                            >
                              {estaSeleccionado ? 'En edición' : 'Editar / Publicar'}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setErrorModalDesactivar(null);
                                setRegistroADesactivar(registro);
                              }}
                              disabled={guardando}
                              className="rounded-lg border border-error/25 bg-red-50 px-2.5 py-1 text-xs font-medium text-error transition-colors hover:bg-red-100 disabled:opacity-50"
                            >
                              Desactivar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
      )}

      {/* Contenedor del formulario oficial */}
      {pestana === 'formulario' && (
      <section
        aria-labelledby="titulo-formulario-oficial"
        className="min-w-0 rounded-xl border border-slate-200 border-t-4 border-t-accent bg-bg-surface p-5 shadow-sm"
      >
        <div className="mb-5 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {registroEnEdicion && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-badge-bolsa-bg px-2.5 py-0.5 text-[11px] font-semibold text-badge-bolsa-text">
                  Editando publicación oficial
                </span>
                <span className="numeric-tabular rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                  {registroEnEdicion.nemonico} · {registroEnEdicion.ejercicio_comercial} · Sec. #
                  {registroEnEdicion.secuencia_evento}
                </span>
              </div>
            )}

            <h2
              id="titulo-formulario-oficial"
              className={`${registroEnEdicion ? 'mt-2' : ''} text-lg font-semibold text-primary`}
            >
              {registroEnEdicion
                ? `Editar / Publicar Oficial — ${registroEnEdicion.nemonico}`
                : 'Registrar y Publicar Nueva Calificación Oficial'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {registroEnEdicion
                ? 'Actualiza factores, monto reajustado o estado de publicación del registro oficial seleccionado.'
                : 'Completa los datos tributarios del evento para registrarlo en el catálogo oficial de Bolsa.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={volverAlCatalogo}
              disabled={guardando}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              ← Volver al catálogo
            </button>
            {registroEnEdicion && (
              <button
                type="button"
                onClick={iniciarNuevaCalificacion}
                disabled={guardando}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                Cambiar a nueva calificación
              </button>
            )}
          </div>
        </div>

        {cargando && instrumentos.length === 0 ? (
          <PanelCargando filas={3} etiqueta="Cargando formulario..." />
        ) : (
          <FormularioTributario
            key={
              registroEnEdicion
                ? `oficial-edit-${registroEnEdicion.calif_oficial_id}`
                : `oficial-new-${formKey}`
            }
            modo="oficial"
            layout="pagina"
            registroInicial={registroEnEdicion}
            instrumentos={instrumentos}
            onGuardar={manejarGuardarOficial}
            onCancelar={registroEnEdicion ? iniciarNuevaCalificacion : null}
            textoBotonGuardar={
              registroEnEdicion
                ? 'Guardar Cambios Oficiales'
                : 'Publicar Calificación Oficial'
            }
          />
        )}
      </section>
      )}

      {/* Modal confirmación desactivación lógica oficial */}
      {registroADesactivar && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-titulo-desactivar-oficial"
          className="fixed inset-0 z-50 flex items-center justify-center bg-primary/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-xl">
            <h2
              id="modal-titulo-desactivar-oficial"
              className="text-lg font-semibold text-primary"
            >
              Confirmar desactivación lógica oficial
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              ¿Deseas desactivar la calificación oficial de{' '}
              <strong className="font-semibold text-primary">
                {registroADesactivar.nemonico}
              </strong>{' '}
              (Ejercicio{' '}
              <span className="numeric-tabular">
                {registroADesactivar.ejercicio_comercial}
              </span>{' '}
              · Sec.{' '}
              <span className="numeric-tabular">
                #{registroADesactivar.secuencia_evento}
              </span>
              )?
            </p>
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              El registro quedará con <code className="font-mono">activo = false</code> y se
              generará un evento <code className="font-mono">ELIMINACION_LOGICA</code> en la
              bitácora inmutable de auditoría. Los registros privados existentes en{' '}
              <code className="font-mono">calificacion_particular</code> no se verán alterados.
            </p>

            {errorModalDesactivar && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-error/30 bg-red-50 px-3 py-2 text-xs text-error"
              >
                {errorModalDesactivar}
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setRegistroADesactivar(null);
                  setErrorModalDesactivar(null);
                }}
                disabled={guardando}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-primary hover:bg-slate-50 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={manejarConfirmarDesactivacion}
                disabled={guardando}
                className="rounded-lg bg-error px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <EtiquetaCargando cargando={guardando} claro>{guardando ? 'Desactivando...' : 'Confirmar desactivación'}</EtiquetaCargando>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
