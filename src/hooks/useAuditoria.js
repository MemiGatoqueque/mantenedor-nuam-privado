import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from '../services/supabaseClient.js';
import {
  sanearTextoBusquedaPostgrest,
  truncarUuid,
} from '../utils/auditoriaDiff.js';
import { useAuth } from './useAuth.js';

const FILTROS_INICIALES = {
  fechaDesde: '',
  fechaHasta: '',
  tipoAccion: 'Todos',
  origenDatos: 'Todos',
  tablaAfectada: 'Todas',
  busqueda: '',
};

const ESTADISTICAS_VACIAS = {
  total: 0,
  creaciones: 0,
  modificaciones: 0,
  eliminacionesLogicas: 0,
};

const REGEX_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function traducirErrorAuditoria(err) {
  const code = err?.code ? String(err.code) : '';
  const status = err?.status;
  const mensaje = typeof err?.message === 'string' ? err.message.toLowerCase() : '';
  const detalle = typeof err?.details === 'string' ? err.details.toLowerCase() : '';
  const texto = `${mensaje} ${detalle}`;

  if (
    code === '42501' ||
    status === 403 ||
    texto.includes('row-level security') ||
    texto.includes('permission denied')
  ) {
    return 'No tienes permisos autorizados para consultar la bitácora de auditoría.';
  }

  if (code === '22P02' || status === 400) {
    return 'Uno de los filtros de auditoría tiene un formato no válido. Verifica fechas o criterios.';
  }

  if (texto.includes('network') || texto.includes('fetch')) {
    return 'No fue posible conectar con el servidor para consultar la bitácora de auditoría.';
  }

  return 'No se pudo cargar la bitácora de auditoría. Intenta nuevamente.';
}

function convertirFechaInicioDiaIso(fechaStr) {
  if (!fechaStr || !/^\d{4}-\d{2}-\d{2}$/.test(fechaStr)) {
    return null;
  }
  const [anio, mes, dia] = fechaStr.split('-').map((p) => Number.parseInt(p, 10));
  const fecha = new Date(anio, mes - 1, dia, 0, 0, 0, 0);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

function convertirFechaFinDiaIso(fechaStr) {
  if (!fechaStr || !/^\d{4}-\d{2}-\d{2}$/.test(fechaStr)) {
    return null;
  }
  const [anio, mes, dia] = fechaStr.split('-').map((p) => Number.parseInt(p, 10));
  const fecha = new Date(anio, mes - 1, dia, 23, 59, 59, 999);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
}

function normalizarRegistroAuditoria(fila) {
  const usuarioRel = Array.isArray(fila?.usuario)
    ? fila.usuario[0] ?? null
    : fila?.usuario ?? null;
  const corredoraRel = Array.isArray(fila?.corredora)
    ? fila.corredora[0] ?? null
    : fila?.corredora ?? null;

  const usuarioNombre =
    usuarioRel?.nombre_completo ??
    (fila?.usuario_id
      ? `Usuario ${truncarUuid(fila.usuario_id)}`
      : 'Sistema / Carga inicial');

  return {
    auditoria_id: fila.auditoria_id,
    usuario_id: fila.usuario_id ?? null,
    usuario_nombre: usuarioNombre,
    usuario_rol: usuarioRel?.rol ?? null,
    corredora_id: fila.corredora_id ?? null,
    corredora_nombre: corredoraRel?.razon_social ?? null,
    tipo_accion: fila.tipo_accion,
    origen_datos: fila.origen_datos,
    tabla_afectada: fila.tabla_afectada,
    registro_id: fila.registro_id,
    valores_anteriores: fila.valores_anteriores ?? null,
    valores_posteriores: fila.valores_posteriores ?? null,
    fecha_evento: fila.fecha_evento,
  };
}

function aplicarFiltrosBaseQuery(
  query,
  {
    fechaDesdeIso,
    fechaHastaIso,
    origenDatos,
    tablaAfectada,
    busquedaSaneada,
    matchingUserIds,
    tipoAccionEspecifico,
  }
) {
  let q = query;

  if (fechaDesdeIso) {
    q = q.gte('fecha_evento', fechaDesdeIso);
  }
  if (fechaHastaIso) {
    q = q.lte('fecha_evento', fechaHastaIso);
  }
  if (tipoAccionEspecifico && tipoAccionEspecifico !== 'Todos') {
    q = q.eq('tipo_accion', tipoAccionEspecifico);
  }
  if (origenDatos === 'Bolsa' || origenDatos === 'Corredora') {
    q = q.eq('origen_datos', origenDatos);
  }
  if (
    tablaAfectada === 'calificacion_oficial' ||
    tablaAfectada === 'calificacion_particular'
  ) {
    q = q.eq('tabla_afectada', tablaAfectada);
  }

  if (busquedaSaneada) {
    if (matchingUserIds.length > 0) {
      q = q.or(
        `registro_id.ilike.*${busquedaSaneada}*,usuario_id.in.(${matchingUserIds.join(',')})`
      );
    } else {
      q = q.ilike('registro_id', `%${busquedaSaneada}%`);
    }
  }

  return q;
}

export function useAuditoria({ tamanoPaginaInicial = 20 } = {}) {
  const { session, perfil, rol } = useAuth();

  const [registros, setRegistros] = useState([]);
  const [totalRegistros, setTotalRegistros] = useState(0);
  const [estadisticas, setEstadisticas] = useState(ESTADISTICAS_VACIAS);
  const [pagina, setPagina] = useState(1);
  const [tamanoPagina, setTamanoPagina] = useState(tamanoPaginaInicial);
  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [busquedaDebounced, setBusquedaDebounced] = useState('');

  const [cargando, setCargando] = useState(true);
  const [recargando, setRecargando] = useState(false);
  const [error, setError] = useState(null);
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null);

  const montadoRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setBusquedaDebounced(filtros.busqueda);
    }, 300);

    return () => clearTimeout(timer);
  }, [filtros.busqueda]);

  const rangoFechasInvalido = Boolean(
    filtros.fechaDesde &&
      filtros.fechaHasta &&
      filtros.fechaDesde > filtros.fechaHasta
  );

  const accesoPermitido = rol === 'auditor' || rol === 'admin_bolsa';

  const cargarAuditoria = useCallback(
    async ({ silencioso = false } = {}) => {
      const solicitudId = ++requestIdRef.current;

      if (!isSupabaseConfigured || !supabase) {
        if (montadoRef.current) {
          setError(
            supabaseConfigError ||
              'La conexión con Supabase no está configurada en este entorno.'
          );
          setRegistros([]);
          setTotalRegistros(0);
          setEstadisticas(ESTADISTICAS_VACIAS);
          setCargando(false);
          setRecargando(false);
        }
        return;
      }

      if (!session || !perfil) {
        if (montadoRef.current) {
          setRegistros([]);
          setTotalRegistros(0);
          setEstadisticas(ESTADISTICAS_VACIAS);
          setError(null);
          setCargando(false);
          setRecargando(false);
        }
        return;
      }

      if (!accesoPermitido) {
        if (montadoRef.current) {
          setRegistros([]);
          setTotalRegistros(0);
          setEstadisticas(ESTADISTICAS_VACIAS);
          setError(
            'Tu rol actual no tiene acceso a la bitácora inmutable de auditoría.'
          );
          setCargando(false);
          setRecargando(false);
        }
        return;
      }

      if (rangoFechasInvalido) {
        if (montadoRef.current) {
          setError(null);
          setCargando(false);
          setRecargando(false);
        }
        return;
      }

      if (montadoRef.current) {
        if (silencioso) {
          setRecargando(true);
        } else {
          setCargando(true);
        }
        setError(null);
      }

      try {
        const busquedaSaneada = sanearTextoBusquedaPostgrest(busquedaDebounced);
        let matchingUserIds = [];

        if (busquedaSaneada) {
          try {
            const { data: perfilesCoincidentes, error: errorPerfiles } =
              await supabase
                .from('usuario_perfil')
                .select('usuario_id, nombre_completo');

            if (!errorPerfiles && Array.isArray(perfilesCoincidentes)) {
              const terminoLower = busquedaSaneada.toLowerCase();
              matchingUserIds = perfilesCoincidentes
                .filter((p) => {
                  const nombre = String(p?.nombre_completo ?? '').toLowerCase();
                  const uid = String(p?.usuario_id ?? '').toLowerCase();
                  return (
                    nombre.includes(terminoLower) || uid.includes(terminoLower)
                  );
                })
                .map((p) => p.usuario_id)
                .filter((uid) => REGEX_UUID.test(String(uid)));
            }
          } catch {
            matchingUserIds = [];
          }

          if (
            REGEX_UUID.test(busquedaSaneada) &&
            !matchingUserIds.includes(busquedaSaneada)
          ) {
            matchingUserIds.push(busquedaSaneada);
          }

          matchingUserIds = matchingUserIds.slice(0, 50);
        }

        const fechaDesdeIso = convertirFechaInicioDiaIso(filtros.fechaDesde);
        const fechaHastaIso = convertirFechaFinDiaIso(filtros.fechaHasta);

        const filtrosQuery = {
          fechaDesdeIso,
          fechaHastaIso,
          origenDatos: filtros.origenDatos,
          tablaAfectada: filtros.tablaAfectada,
          busquedaSaneada,
          matchingUserIds,
        };

        const desde = Math.max(0, (pagina - 1) * tamanoPagina);
        const hasta = desde + tamanoPagina - 1;

        const consultaPrincipal = aplicarFiltrosBaseQuery(
          supabase
            .from('auditoria_operacion')
            .select(
              'auditoria_id, usuario_id, corredora_id, tipo_accion, origen_datos, tabla_afectada, registro_id, valores_anteriores, valores_posteriores, fecha_evento, usuario:usuario_id ( nombre_completo, rol ), corredora:corredora_id ( razon_social )',
              { count: 'exact' }
            ),
          {
            ...filtrosQuery,
            tipoAccionEspecifico: filtros.tipoAccion,
          }
        )
          .order('fecha_evento', { ascending: false })
          .order('auditoria_id', { ascending: false })
          .range(desde, hasta);

        const debeConsultarDesglose = filtros.tipoAccion === 'Todos';

        const crearConsultaConteo = (tipo) =>
          aplicarFiltrosBaseQuery(
            supabase
              .from('auditoria_operacion')
              .select('auditoria_id', { count: 'exact', head: true }),
            {
              ...filtrosQuery,
              tipoAccionEspecifico: tipo,
            }
          );

        const [resPrincipal, resInsert, resUpdate, resEliminacion] =
          await Promise.all([
            consultaPrincipal,
            debeConsultarDesglose
              ? crearConsultaConteo('INSERT')
              : Promise.resolve(null),
            debeConsultarDesglose
              ? crearConsultaConteo('UPDATE')
              : Promise.resolve(null),
            debeConsultarDesglose
              ? crearConsultaConteo('ELIMINACION_LOGICA')
              : Promise.resolve(null),
          ]);

        if (!montadoRef.current || solicitudId !== requestIdRef.current) {
          return;
        }

        if (resPrincipal.error) {
          setError(traducirErrorAuditoria(resPrincipal.error));
          setCargando(false);
          setRecargando(false);
          return;
        }

        const filasNormalizadas = (
          Array.isArray(resPrincipal.data) ? resPrincipal.data : []
        ).map(normalizarRegistroAuditoria);

        const total = Number.isInteger(resPrincipal.count)
          ? resPrincipal.count
          : filasNormalizadas.length;

        const nuevasEstadisticas = debeConsultarDesglose
          ? {
              total,
              creaciones: resInsert?.error ? 0 : resInsert?.count ?? 0,
              modificaciones: resUpdate?.error ? 0 : resUpdate?.count ?? 0,
              eliminacionesLogicas: resEliminacion?.error
                ? 0
                : resEliminacion?.count ?? 0,
            }
          : {
              total,
              creaciones: filtros.tipoAccion === 'INSERT' ? total : 0,
              modificaciones: filtros.tipoAccion === 'UPDATE' ? total : 0,
              eliminacionesLogicas:
                filtros.tipoAccion === 'ELIMINACION_LOGICA' ? total : 0,
            };

        setRegistros(filasNormalizadas);
        setTotalRegistros(total);
        setEstadisticas(nuevasEstadisticas);
        setUltimaActualizacion(new Date());
        setError(null);
        setCargando(false);
        setRecargando(false);
      } catch (err) {
        if (!montadoRef.current || solicitudId !== requestIdRef.current) {
          return;
        }
        setError(traducirErrorAuditoria(err));
        setCargando(false);
        setRecargando(false);
      }
    },
    [
      session,
      perfil,
      accesoPermitido,
      rangoFechasInvalido,
      filtros.fechaDesde,
      filtros.fechaHasta,
      filtros.tipoAccion,
      filtros.origenDatos,
      filtros.tablaAfectada,
      busquedaDebounced,
      pagina,
      tamanoPagina,
    ]
  );

  useEffect(() => {
    void cargarAuditoria({ silencioso: false });
  }, [cargarAuditoria]);

  const totalPaginas = useMemo(
    () => Math.max(1, Math.ceil(totalRegistros / tamanoPagina)),
    [totalRegistros, tamanoPagina]
  );

  useEffect(() => {
    if (pagina > totalPaginas && totalRegistros > 0) {
      setPagina(totalPaginas);
    }
  }, [pagina, totalPaginas, totalRegistros]);

  const actualizarFiltro = useCallback((campo, valor) => {
    setFiltros((prev) => ({
      ...prev,
      [campo]: valor,
    }));
    setPagina(1);
  }, []);

  const limpiarFiltros = useCallback(() => {
    setFiltros(FILTROS_INICIALES);
    setBusquedaDebounced('');
    setPagina(1);
  }, []);

  const cambiarPagina = useCallback(
    (nuevaPagina) => {
      const acotada = Math.min(Math.max(1, nuevaPagina), totalPaginas);
      setPagina(acotada);
    },
    [totalPaginas]
  );

  const cambiarTamanoPagina = useCallback((nuevoTamano) => {
    const tamano = [15, 20, 50].includes(nuevoTamano) ? nuevoTamano : 20;
    setTamanoPagina(tamano);
    setPagina(1);
  }, []);

  const hayFiltrosActivos = Boolean(
    filtros.fechaDesde ||
      filtros.fechaHasta ||
      filtros.tipoAccion !== 'Todos' ||
      filtros.origenDatos !== 'Todos' ||
      filtros.tablaAfectada !== 'Todas' ||
      filtros.busqueda.trim()
  );

  return {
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
    recargar: () => cargarAuditoria({ silencioso: true }),
  };
}
