import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from '../services/supabaseClient.js';
import {
  TODOS_LOS_FACTORES,
  calcularSumaFactores8a16,
  combinarCalificacionesEfectivas,
  esquemaRegistroManual,
  filtrarCalificaciones,
  formatearDecimalTributario,
} from '../utils/validadorTributario.js';
import { useAuth } from './useAuth.js';

const FILTROS_INICIALES = {
  mercadoId: '',
  origen: 'Todos',
  ejercicioComercial: '',
  busqueda: '',
};

function traducirErrorSupabase(err, contexto = 'operación') {
  const code = err?.code ? String(err.code) : '';
  const status = err?.status;
  const mensaje = typeof err?.message === 'string' ? err.message.toLowerCase() : '';
  const detalle = typeof err?.details === 'string' ? err.details.toLowerCase() : '';
  const textoCompleto = `${mensaje} ${detalle}`;

  if (code === '23514') {
    if (textoCompleto.includes('suma_f8_f16')) {
      return 'La suma de los factores 8 al 16 no puede superar 1.00000000.';
    }
    if (textoCompleto.includes('no_negativos')) {
      return 'El monto reajustado y los factores tributarios deben ser mayores o iguales a cero.';
    }
    return 'Los datos ingresados no cumplen las restricciones de integridad tributaria.';
  }

  if (
    code === '42501' ||
    status === 403 ||
    textoCompleto.includes('row-level security') ||
    textoCompleto.includes('permission denied')
  ) {
    return 'No tienes permisos autorizados para realizar esta operación sobre este registro.';
  }

  if (code === '23505') {
    return 'Ya existe una calificación registrada para este instrumento, ejercicio comercial y secuencia de evento.';
  }

  if (code === '23503') {
    return 'El instrumento financiero o referencia tributaria seleccionada no es válida.';
  }

  if (code === '22P02' || code === '22003' || status === 400) {
    return 'Uno o más campos numéricos o de fecha tienen un formato inválido.';
  }

  if (code === 'PGRST116') {
    return 'No se encontró el registro solicitado o ya no está disponible.';
  }

  if (textoCompleto.includes('network') || textoCompleto.includes('fetch')) {
    return 'No fue posible conectar con el servidor de datos. Verifica tu conexión e intenta nuevamente.';
  }

  return `No se pudo completar la ${contexto}. Intenta nuevamente.`;
}

function normalizarFactoresRegistro(registro) {
  const factores = {};
  for (const clave of TODOS_LOS_FACTORES) {
    factores[clave] = formatearDecimalTributario(registro?.[clave]);
  }
  return factores;
}

function enriquecerRegistro(registro, mapaInstrumentos, mapaMercados) {
  const instrumento = mapaInstrumentos.get(registro.instrumento_id) ?? null;
  const mercado = instrumento ? mapaMercados.get(instrumento.mercado_id) ?? null : null;
  const factoresNormalizados = normalizarFactoresRegistro(registro);
  const corredoraRel = Array.isArray(registro.corredora)
    ? registro.corredora[0] ?? null
    : registro.corredora ?? null;

  return {
    ...registro,
    ...factoresNormalizados,
    monto_reajustado: formatearDecimalTributario(registro.monto_reajustado),
    suma_factores_8_16: calcularSumaFactores8a16(factoresNormalizados),
    nemonico: instrumento?.nemonico ?? 'N/D',
    isin: instrumento?.isin ?? null,
    descripcion_instrumento: instrumento?.descripcion ?? '',
    mercado_id: instrumento?.mercado_id ?? null,
    mercado_codigo: mercado?.codigo ?? 'N/D',
    mercado_nombre: mercado?.nombre ?? 'Sin mercado',
    corredora_nombre: corredoraRel?.razon_social ?? null,
  };
}

function extraerErroresZod(zodError) {
  const erroresCampo = {};
  for (const issue of zodError.issues) {
    const campo = issue.path?.[0];
    if (campo && !erroresCampo[campo]) {
      erroresCampo[campo] = issue.message;
    }
  }
  const primerMensaje =
    zodError.issues?.[0]?.message || 'Revisa los campos marcados en el formulario.';
  return { erroresCampo, primerMensaje };
}

export function useCalificaciones({ suscribirRealtime = true } = {}) {
  const { session, user, perfil, rol, corredoraId } = useAuth();

  const [mercados, setMercados] = useState([]);
  const [instrumentos, setInstrumentos] = useState([]);
  const [calificacionesOficiales, setCalificacionesOficiales] = useState([]);
  const [calificacionesParticulares, setCalificacionesParticulares] = useState([]);

  const [cargando, setCargando] = useState(true);
  const [recargando, setRecargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);

  const [filtros, setFiltros] = useState(FILTROS_INICIALES);
  const [estadoRealtime, setEstadoRealtime] = useState(
    suscribirRealtime ? 'conectando' : 'inactivo'
  );
  const [ultimaActualizacion, setUltimaActualizacion] = useState(null);

  const montadoRef = useRef(true);
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  const cargarDatos = useCallback(
    async ({ silencioso = false } = {}) => {
      if (!isSupabaseConfigured || !supabase) {
        if (montadoRef.current) {
          setError(
            supabaseConfigError ||
              'La conexión con Supabase no está configurada en este entorno.'
          );
          setCargando(false);
          setRecargando(false);
        }
        return;
      }

      if (!session || !perfil) {
        if (montadoRef.current) {
          setMercados([]);
          setInstrumentos([]);
          setCalificacionesOficiales([]);
          setCalificacionesParticulares([]);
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

      const debeConsultarParticulares = rol === 'corredor' || rol === 'auditor';

      try {
        const promesaMercados = supabase
          .from('tipo_mercado')
          .select('mercado_id, codigo, nombre')
          .order('mercado_id', { ascending: true });

        const promesaInstrumentos = supabase
          .from('instrumento_financiero')
          .select('instrumento_id, mercado_id, nemonico, isin, descripcion')
          .order('nemonico', { ascending: true });

        const promesaOficiales = supabase
          .from('calificacion_oficial')
          .select('*')
          .eq('activo', true)
          .order('ejercicio_comercial', { ascending: false })
          .order('fecha_pago', { ascending: false });

        const promesaParticulares = debeConsultarParticulares
          ? supabase
              .from('calificacion_particular')
              .select('*, corredora:corredora_id ( razon_social )')
              .eq('activo', true)
              .order('ejercicio_comercial', { ascending: false })
              .order('fecha_pago', { ascending: false })
          : Promise.resolve({ data: [], error: null });

        const [resMercados, resInstrumentos, resOficiales, resParticulares] =
          await Promise.all([
            promesaMercados,
            promesaInstrumentos,
            promesaOficiales,
            promesaParticulares,
          ]);

        const primerError =
          resMercados.error ||
          resInstrumentos.error ||
          resOficiales.error ||
          resParticulares.error;

        if (primerError) {
          if (montadoRef.current) {
            setError(traducirErrorSupabase(primerError, 'carga de calificaciones'));
            setCargando(false);
            setRecargando(false);
          }
          return;
        }

        const listaMercados = Array.isArray(resMercados.data) ? resMercados.data : [];
        const mapaMercados = new Map(listaMercados.map((m) => [m.mercado_id, m]));

        const listaInstrumentosRaw = Array.isArray(resInstrumentos.data)
          ? resInstrumentos.data
          : [];
        const listaInstrumentos = listaInstrumentosRaw.map((inst) => {
          const mercado = mapaMercados.get(inst.mercado_id);
          return {
            ...inst,
            mercado_codigo: mercado?.codigo ?? 'N/D',
            mercado_nombre: mercado?.nombre ?? 'Sin mercado',
          };
        });
        const mapaInstrumentos = new Map(
          listaInstrumentos.map((inst) => [inst.instrumento_id, inst])
        );

        const listaOficiales = (Array.isArray(resOficiales.data) ? resOficiales.data : []).map(
          (reg) => enriquecerRegistro(reg, mapaInstrumentos, mapaMercados)
        );

        const listaParticulares = debeConsultarParticulares
          ? (Array.isArray(resParticulares.data) ? resParticulares.data : []).map((reg) =>
              enriquecerRegistro(reg, mapaInstrumentos, mapaMercados)
            )
          : [];

        if (montadoRef.current) {
          setMercados(listaMercados);
          setInstrumentos(listaInstrumentos);
          setCalificacionesOficiales(listaOficiales);
          setCalificacionesParticulares(listaParticulares);
          setUltimaActualizacion(new Date());
          setError(null);
          setCargando(false);
          setRecargando(false);
        }
      } catch (err) {
        if (montadoRef.current) {
          setError(traducirErrorSupabase(err, 'carga de calificaciones'));
          setCargando(false);
          setRecargando(false);
        }
      }
    },
    [session, perfil, rol]
  );

  useEffect(() => {
    void cargarDatos({ silencioso: false });
  }, [cargarDatos]);

  useEffect(() => {
    if (!suscribirRealtime) {
      setEstadoRealtime('inactivo');
      return undefined;
    }

    if (!isSupabaseConfigured || !supabase || !session || !perfil || !user?.id) {
      setEstadoRealtime('desconectado');
      return undefined;
    }

    let timerRecarga = null;
    const programarRecarga = () => {
      if (timerRecarga) {
        clearTimeout(timerRecarga);
      }
      timerRecarga = setTimeout(() => {
        void cargarDatos({ silencioso: true });
      }, 250);
    };

    setEstadoRealtime('conectando');
    const nombreCanal = `calificaciones-rt-${user.id}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;

    let canal = supabase
      .channel(nombreCanal)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calificacion_oficial' },
        programarRecarga
      );

    if (rol === 'corredor' || rol === 'auditor') {
      canal = canal.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calificacion_particular' },
        programarRecarga
      );
    }

    canal.subscribe((status) => {
      if (!montadoRef.current) {
        return;
      }
      if (status === 'SUBSCRIBED') {
        setEstadoRealtime('conectado');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        setEstadoRealtime('error');
      } else if (status === 'CLOSED') {
        setEstadoRealtime('desconectado');
      }
    });

    return () => {
      if (timerRecarga) {
        clearTimeout(timerRecarga);
      }
      void supabase.removeChannel(canal);
    };
  }, [suscribirRealtime, session, perfil, user?.id, rol, cargarDatos]);

  const calificacionesEfectivas = useMemo(() => {
    const combinadas = combinarCalificacionesEfectivas(
      calificacionesOficiales,
      calificacionesParticulares
    );

    return [...combinadas].sort((a, b) => {
      const difAnio = (b.ejercicio_comercial ?? 0) - (a.ejercicio_comercial ?? 0);
      if (difAnio !== 0) {
        return difAnio;
      }
      const compNemonico = String(a.nemonico ?? '').localeCompare(String(b.nemonico ?? ''));
      if (compNemonico !== 0) {
        return compNemonico;
      }
      return (a.secuencia_evento ?? 0) - (b.secuencia_evento ?? 0);
    });
  }, [calificacionesOficiales, calificacionesParticulares]);

  const ejerciciosDisponibles = useMemo(() => {
    const anios = new Set();
    for (const reg of calificacionesEfectivas) {
      if (reg.ejercicio_comercial) {
        anios.add(reg.ejercicio_comercial);
      }
    }
    return Array.from(anios).sort((a, b) => b - a);
  }, [calificacionesEfectivas]);

  const calificacionesFiltradas = useMemo(
    () => filtrarCalificaciones(calificacionesEfectivas, filtros),
    [calificacionesEfectivas, filtros]
  );

  const actualizarFiltro = useCallback((campo, valor) => {
    setFiltros((prev) => ({
      ...prev,
      [campo]: valor,
    }));
  }, []);

  const limpiarFiltros = useCallback(() => {
    setFiltros(FILTROS_INICIALES);
  }, []);

  const guardarCalificacionParticular = useCallback(
    async (datos) => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          error: supabaseConfigError || 'Supabase no está configurado.',
          erroresCampo: {},
        };
      }

      if (rol !== 'corredor' || !corredoraId || !user?.id) {
        return {
          ok: false,
          error: 'Solo un usuario con rol Corredor y corredora asignada puede guardar ajustes particulares.',
          erroresCampo: {},
        };
      }

      const validacion = esquemaRegistroManual.safeParse(datos);
      if (!validacion.success) {
        const { erroresCampo, primerMensaje } = extraerErroresZod(validacion.error);
        return {
          ok: false,
          error: primerMensaje,
          erroresCampo,
        };
      }

      const datosValidados = validacion.data;
      const oficialCoincidente = calificacionesOficiales.find(
        (of) =>
          of.instrumento_id === datosValidados.instrumento_id &&
          of.ejercicio_comercial === datosValidados.ejercicio_comercial &&
          of.secuencia_evento === datosValidados.secuencia_evento
      );

      const payload = {
        ...datosValidados,
        corredora_id: corredoraId,
        calif_oficial_id:
          datos?.calif_oficial_id ?? oficialCoincidente?.calif_oficial_id ?? null,
        modificado_por: user.id,
        activo: true,
      };

      setGuardando(true);
      try {
        let respuesta;

        if (datos?.calif_particular_id) {
          respuesta = await supabase
            .from('calificacion_particular')
            .update(payload)
            .eq('calif_particular_id', datos.calif_particular_id)
            .eq('corredora_id', corredoraId)
            .select('*')
            .single();
        } else {
          respuesta = await supabase
            .from('calificacion_particular')
            .upsert(payload, {
              onConflict: 'corredora_id,instrumento_id,ejercicio_comercial,secuencia_evento',
            })
            .select('*')
            .single();
        }

        if (respuesta.error) {
          return {
            ok: false,
            error: traducirErrorSupabase(respuesta.error, 'operación de guardado'),
            erroresCampo: {},
          };
        }

        await cargarDatos({ silencioso: true });
        return {
          ok: true,
          data: respuesta.data,
          error: null,
          erroresCampo: {},
        };
      } catch (err) {
        return {
          ok: false,
          error: traducirErrorSupabase(err, 'operación de guardado'),
          erroresCampo: {},
        };
      } finally {
        if (montadoRef.current) {
          setGuardando(false);
        }
      }
    },
    [rol, corredoraId, user?.id, calificacionesOficiales, cargarDatos]
  );

  const eliminarLogicamenteParticular = useCallback(
    async (califParticularId) => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          error: supabaseConfigError || 'Supabase no está configurado.',
        };
      }

      if (rol !== 'corredor' || !corredoraId || !user?.id) {
        return {
          ok: false,
          error: 'No tienes permisos autorizados para eliminar ajustes particulares.',
        };
      }

      if (!califParticularId) {
        return {
          ok: false,
          error: 'No se identificó el registro particular a eliminar.',
        };
      }

      setGuardando(true);
      try {
        const { data, error: updateError } = await supabase
          .from('calificacion_particular')
          .update({
            activo: false,
            modificado_por: user.id,
          })
          .eq('calif_particular_id', califParticularId)
          .eq('corredora_id', corredoraId)
          .select('calif_particular_id')
          .single();

        if (updateError) {
          return {
            ok: false,
            error: traducirErrorSupabase(updateError, 'eliminación lógica'),
          };
        }

        await cargarDatos({ silencioso: true });
        return {
          ok: true,
          data,
          error: null,
        };
      } catch (err) {
        return {
          ok: false,
          error: traducirErrorSupabase(err, 'eliminación lógica'),
        };
      } finally {
        if (montadoRef.current) {
          setGuardando(false);
        }
      }
    },
    [rol, corredoraId, user?.id, cargarDatos]
  );

  const guardarCalificacionOficial = useCallback(
    async (datos) => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          error: supabaseConfigError || 'Supabase no está configurado.',
          erroresCampo: {},
        };
      }

      if (rol !== 'admin_bolsa' || !user?.id) {
        return {
          ok: false,
          error: 'Solo un Administrador de Bolsa puede publicar o editar calificaciones oficiales.',
          erroresCampo: {},
        };
      }

      const validacion = esquemaRegistroManual.safeParse(datos);
      if (!validacion.success) {
        const { erroresCampo, primerMensaje } = extraerErroresZod(validacion.error);
        return {
          ok: false,
          error: primerMensaje,
          erroresCampo,
        };
      }

      const estadoRaw =
        typeof datos?.estado_publicacion === 'string'
          ? datos.estado_publicacion.trim().toUpperCase()
          : '';
      const estadoPublicacion = estadoRaw || 'VIGENTE';

      if (estadoPublicacion.length > 20) {
        return {
          ok: false,
          error: 'El estado de publicación no puede superar los 20 caracteres.',
          erroresCampo: { estado_publicacion: 'Estado de publicación inválido.' },
        };
      }

      const esActualizacion = Boolean(datos?.calif_oficial_id);
      const payloadBase = {
        ...validacion.data,
        estado_publicacion: estadoPublicacion,
        activo: true,
      };

      setGuardando(true);
      try {
        let respuesta;

        if (esActualizacion) {
          respuesta = await supabase
            .from('calificacion_oficial')
            .update(payloadBase)
            .eq('calif_oficial_id', datos.calif_oficial_id)
            .select('*')
            .single();
        } else {
          respuesta = await supabase
            .from('calificacion_oficial')
            .upsert(
              {
                ...payloadBase,
                creado_por: user.id,
              },
              {
                onConflict: 'instrumento_id,ejercicio_comercial,secuencia_evento',
              }
            )
            .select('*')
            .single();
        }

        if (respuesta.error) {
          return {
            ok: false,
            error: traducirErrorSupabase(respuesta.error, 'publicación oficial'),
            erroresCampo: {},
          };
        }

        await cargarDatos({ silencioso: true });
        return {
          ok: true,
          data: respuesta.data,
          error: null,
          erroresCampo: {},
        };
      } catch (err) {
        return {
          ok: false,
          error: traducirErrorSupabase(err, 'publicación oficial'),
          erroresCampo: {},
        };
      } finally {
        if (montadoRef.current) {
          setGuardando(false);
        }
      }
    },
    [rol, user?.id, cargarDatos]
  );

  const eliminarLogicamenteOficial = useCallback(
    async (califOficialId) => {
      if (!isSupabaseConfigured || !supabase) {
        return {
          ok: false,
          error: supabaseConfigError || 'Supabase no está configurado.',
        };
      }

      if (rol !== 'admin_bolsa' || !user?.id) {
        return {
          ok: false,
          error: 'Solo un Administrador de Bolsa puede desactivar calificaciones oficiales.',
        };
      }

      if (!califOficialId) {
        return {
          ok: false,
          error: 'No se identificó la calificación oficial a desactivar.',
        };
      }

      setGuardando(true);
      try {
        // Sin .select() para respetar RLS-01 (SELECT exige activo = TRUE) al marcar activo = FALSE.
        const { error: updateError } = await supabase
          .from('calificacion_oficial')
          .update({
            activo: false,
          })
          .eq('calif_oficial_id', califOficialId)
          .eq('activo', true);

        if (updateError) {
          return {
            ok: false,
            error: traducirErrorSupabase(updateError, 'desactivación lógica oficial'),
          };
        }

        await cargarDatos({ silencioso: true });
        return {
          ok: true,
          error: null,
        };
      } catch (err) {
        return {
          ok: false,
          error: traducirErrorSupabase(err, 'desactivación lógica oficial'),
        };
      } finally {
        if (montadoRef.current) {
          setGuardando(false);
        }
      }
    },
    [rol, user?.id, cargarDatos]
  );

  return {
    mercados,
    instrumentos,
    ejerciciosDisponibles,
    calificacionesOficiales,
    calificacionesParticulares,
    calificacionesEfectivas,
    calificaciones: calificacionesEfectivas,
    calificacionesFiltradas,
    filtros,
    setFiltros,
    actualizarFiltro,
    limpiarFiltros,
    cargando,
    recargando,
    guardando,
    error,
    estadoRealtime,
    ultimaActualizacion,
    recargar: () => cargarDatos({ silencioso: true }),
    guardarCalificacionParticular,
    eliminarLogicamenteParticular,
    guardarCalificacionOficial,
    eliminarLogicamenteOficial,
  };
}
