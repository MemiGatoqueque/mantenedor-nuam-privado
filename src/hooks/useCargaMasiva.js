import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from '../services/supabaseClient.js';
import {
  MAX_FILAS_CARGA_CSV,
  MAX_TAMANO_CARGA_CSV_BYTES,
  TODOS_LOS_FACTORES,
  construirRutaStorageCSV,
  generarContenidoPlantillaCSV,
  parsearYValidarCSV,
  sanearNombreArchivoStorage,
  validarYEnriquecerFilasCSV,
} from '../utils/validadorTributario.js';
import { useAuth } from './useAuth.js';

const TAMANO_LOTE_UPSERT = 500; // CP-19: inserción/actualización por lotes de 500 registros
const LIMITE_HISTORIAL_CARGAS = 20;

function traducirErrorCarga(err, etapa = 'carga masiva') {
  const code = err?.code ? String(err.code) : '';
  const status = err?.status ?? err?.statusCode;
  const mensaje = typeof err?.message === 'string' ? err.message.toLowerCase() : '';
  const detalle = typeof err?.details === 'string' ? err.details.toLowerCase() : '';
  const texto = `${mensaje} ${detalle}`;

  if (code === '23514') {
    if (texto.includes('suma_f8_f16')) {
      return 'Uno o más registros exceden el límite permitido de Suma(F8..F16) <= 1.00000000.';
    }
    return 'Uno o más registros incumplen las validaciones de integridad tributaria.';
  }

  if (
    code === '42501' ||
    status === 403 ||
    status === '403' ||
    texto.includes('row-level security') ||
    texto.includes('permission denied') ||
    texto.includes('unauthorized')
  ) {
    return 'No tienes permisos autorizados para ejecutar esta carga masiva para la corredora.';
  }

  if (code === '23503') {
    return 'Uno o más instrumentos o referencias de la carga no son válidos.';
  }

  if (code === '21000') {
    return 'Se detectaron filas duplicadas para un mismo instrumento, ejercicio y secuencia en un lote.';
  }

  if (texto.includes('payload too large') || status === 413 || status === '413') {
    return 'El archivo CSV supera el tamaño máximo permitido por el almacenamiento privado.';
  }

  if (texto.includes('mime') || texto.includes('content-type') || texto.includes('not allowed')) {
    return 'El tipo de archivo no fue aceptado por el bucket privado. Verifica que sea un .csv válido.';
  }

  if (texto.includes('already exists') || texto.includes('duplicate')) {
    return 'Ya existe un archivo con ese identificador de carga en el almacenamiento privado.';
  }

  if (texto.includes('network') || texto.includes('fetch')) {
    return `No fue posible conectar con el servidor durante la ${etapa}. Revisa tu conexión.`;
  }

  return `Ocurrió un error al completar la ${etapa}. Intenta nuevamente.`;
}

function construirMapaInstrumentos(instrumentos = []) {
  const mapa = new Map();
  for (const inst of instrumentos) {
    if (inst?.nemonico) {
      mapa.set(String(inst.nemonico).trim().toUpperCase(), inst);
    }
  }
  return mapa;
}

function construirMapaOficiales(oficiales = []) {
  const mapa = new Map();
  for (const oficial of oficiales) {
    if (oficial?.instrumento_id && oficial?.ejercicio_comercial && oficial?.secuencia_evento) {
      const clave = `${oficial.instrumento_id}::${oficial.ejercicio_comercial}::${oficial.secuencia_evento}`;
      mapa.set(clave, oficial.calif_oficial_id);
    }
  }
  return mapa;
}

function construirPayloadCalificacionParticular(fila, { corredoraId, cargaId, usuarioId }) {
  const factores = {};
  for (const clave of TODOS_LOS_FACTORES) {
    factores[clave] = fila[clave] ?? '0.00000000';
  }

  return {
    corredora_id: corredoraId,
    instrumento_id: fila.instrumento_id,
    calif_oficial_id: fila.calif_oficial_id ?? null,
    carga_id: cargaId,
    ejercicio_comercial: fila.ejercicio_comercial,
    secuencia_evento: fila.secuencia_evento,
    fecha_pago: fila.fecha_pago,
    monto_reajustado: fila.monto_reajustado,
    ...factores,
    activo: true,
    modificado_por: usuarioId,
  };
}

export function useCargaMasiva() {
  const { session, user, perfil, rol, corredoraId } = useAuth();

  const [instrumentos, setInstrumentos] = useState([]);
  const [calificacionesOficiales, setCalificacionesOficiales] = useState([]);
  const [cargandoCatalogos, setCargandoCatalogos] = useState(true);
  const [errorCatalogos, setErrorCatalogos] = useState(null);

  const [vistaPrevia, setVistaPrevia] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [progresoCarga, setProgresoCarga] = useState(null);
  const [errorOperacion, setErrorOperacion] = useState(null);
  const [resultadoCarga, setResultadoCarga] = useState(null);

  const [historialCargas, setHistorialCargas] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [errorHistorial, setErrorHistorial] = useState(null);

  const montadoRef = useRef(true);
  const instrumentosRef = useRef([]);
  const oficialesRef = useRef([]);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  const cargarCatalogos = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      if (montadoRef.current) {
        setErrorCatalogos(supabaseConfigError || 'Supabase no está configurado.');
        setCargandoCatalogos(false);
      }
      return { ok: false, instrumentos: [], oficiales: [] };
    }

    if (!session || !perfil) {
      if (montadoRef.current) {
        setInstrumentos([]);
        setCalificacionesOficiales([]);
        instrumentosRef.current = [];
        oficialesRef.current = [];
        setCargandoCatalogos(false);
      }
      return { ok: false, instrumentos: [], oficiales: [] };
    }

    if (montadoRef.current) {
      setCargandoCatalogos(true);
      setErrorCatalogos(null);
    }

    try {
      const [resInstrumentos, resOficiales] = await Promise.all([
        supabase
          .from('instrumento_financiero')
          .select('instrumento_id, mercado_id, nemonico, descripcion')
          .order('nemonico', { ascending: true }),
        supabase
          .from('calificacion_oficial')
          .select('calif_oficial_id, instrumento_id, ejercicio_comercial, secuencia_evento')
          .eq('activo', true),
      ]);

      const err = resInstrumentos.error || resOficiales.error;
      if (err) {
        if (montadoRef.current) {
          setErrorCatalogos(traducirErrorCarga(err, 'carga de catálogos'));
          setCargandoCatalogos(false);
        }
        return { ok: false, instrumentos: [], oficiales: [] };
      }

      const listaInstrumentos = Array.isArray(resInstrumentos.data) ? resInstrumentos.data : [];
      const listaOficiales = Array.isArray(resOficiales.data) ? resOficiales.data : [];

      instrumentosRef.current = listaInstrumentos;
      oficialesRef.current = listaOficiales;

      if (montadoRef.current) {
        setInstrumentos(listaInstrumentos);
        setCalificacionesOficiales(listaOficiales);
        setErrorCatalogos(null);
        setCargandoCatalogos(false);
      }

      return {
        ok: true,
        instrumentos: listaInstrumentos,
        oficiales: listaOficiales,
      };
    } catch (err) {
      if (montadoRef.current) {
        setErrorCatalogos(traducirErrorCarga(err, 'carga de catálogos'));
        setCargandoCatalogos(false);
      }
      return { ok: false, instrumentos: [], oficiales: [] };
    }
  }, [session, perfil]);

  const cargarHistorialCargas = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !session || !perfil) {
      if (montadoRef.current) {
        setHistorialCargas([]);
        setCargandoHistorial(false);
      }
      return [];
    }

    if (montadoRef.current) {
      setCargandoHistorial(true);
      setErrorHistorial(null);
    }

    try {
      let query = supabase
        .from('carga_masiva_csv')
        .select(
          'carga_id, corredora_id, usuario_id, ruta_storage, nombre_archivo, total_filas, filas_validas, filas_rechazadas, errores_validacion, fecha_carga'
        )
        .order('fecha_carga', { ascending: false })
        .limit(LIMITE_HISTORIAL_CARGAS);

      if (corredoraId) {
        query = query.eq('corredora_id', corredoraId);
      }

      const { data, error: fetchError } = await query;

      if (fetchError) {
        if (montadoRef.current) {
          setErrorHistorial(traducirErrorCarga(fetchError, 'consulta de historial de cargas'));
          setCargandoHistorial(false);
        }
        return [];
      }

      const lista = Array.isArray(data) ? data : [];
      if (montadoRef.current) {
        setHistorialCargas(lista);
        setErrorHistorial(null);
        setCargandoHistorial(false);
      }
      return lista;
    } catch (err) {
      if (montadoRef.current) {
        setErrorHistorial(traducirErrorCarga(err, 'consulta de historial de cargas'));
        setCargandoHistorial(false);
      }
      return [];
    }
  }, [session, perfil, corredoraId]);

  useEffect(() => {
    void cargarCatalogos();
    void cargarHistorialCargas();
  }, [cargarCatalogos, cargarHistorialCargas]);

  const limpiarVistaPrevia = useCallback(() => {
    setVistaPrevia(null);
    setErrorOperacion(null);
    setProgresoCarga(null);
  }, []);

  /**
   * Analiza y valida el CSV únicamente en memoria para construir la vista previa obligatoria (FB-04).
   * No realiza escrituras en Storage ni en base de datos.
   */
  const procesarArchivoCSV = useCallback(
    async (archivo) => {
      if (!archivo) {
        return null;
      }

      setErrorOperacion(null);
      setResultadoCarga(null);
      setProgresoCarga(null);

      const nombre = String(archivo.name ?? '');
      if (!nombre.toLowerCase().endsWith('.csv')) {
        const falloExtension = {
          validos: [],
          errores: [],
          totalFilas: 0,
          filasRechazadas: 0,
          errorEstructural:
            'Formato no soportado. Selecciona un archivo con extensión .csv separado por comas.',
          archivo,
          tiempoParseoMs: 0,
        };
        setVistaPrevia(falloExtension);
        return falloExtension;
      }

      if (typeof archivo.size === 'number' && archivo.size === 0) {
        const falloVacio = {
          validos: [],
          errores: [],
          totalFilas: 0,
          filasRechazadas: 0,
          errorEstructural: 'El archivo CSV seleccionado está vacío.',
          archivo,
          tiempoParseoMs: 0,
        };
        setVistaPrevia(falloVacio);
        return falloVacio;
      }

      if (typeof archivo.size === 'number' && archivo.size > MAX_TAMANO_CARGA_CSV_BYTES) {
        const falloTamano = {
          validos: [],
          errores: [],
          totalFilas: 0,
          filasRechazadas: 0,
          errorEstructural: 'El archivo CSV supera el tamaño máximo permitido (5 MB).',
          archivo,
          tiempoParseoMs: 0,
        };
        setVistaPrevia(falloTamano);
        return falloTamano;
      }

      setProcesando(true);
      const inicio = performance.now();

      try {
        let listaInstrumentos = instrumentosRef.current;
        let listaOficiales = oficialesRef.current;

        if (listaInstrumentos.length === 0) {
          const recarga = await cargarCatalogos();
          if (!recarga.ok) {
            const falloCatalogo = {
              validos: [],
              errores: [],
              totalFilas: 0,
              filasRechazadas: 0,
              errorEstructural:
                'No fue posible cargar el catálogo de instrumentos para validar los nemónicos del archivo.',
              archivo,
              tiempoParseoMs: Math.round(performance.now() - inicio),
            };
            if (montadoRef.current) {
              setVistaPrevia(falloCatalogo);
              setProcesando(false);
            }
            return falloCatalogo;
          }
          listaInstrumentos = recarga.instrumentos;
          listaOficiales = recarga.oficiales;
        }

        const resultadoParseo = await parsearYValidarCSV(archivo, {
          maxBytes: MAX_TAMANO_CARGA_CSV_BYTES,
          maxFilas: MAX_FILAS_CARGA_CSV,
        });

        const mapaInstrumentos = construirMapaInstrumentos(listaInstrumentos);
        const mapaOficiales = construirMapaOficiales(listaOficiales);

        const resultadoEnriquecido = validarYEnriquecerFilasCSV(
          resultadoParseo,
          mapaInstrumentos,
          mapaOficiales
        );

        const tiempoParseoMs = Math.max(1, Math.round(performance.now() - inicio));
        const estadoVistaPrevia = {
          ...resultadoEnriquecido,
          archivo,
          tiempoParseoMs,
        };

        if (montadoRef.current) {
          setVistaPrevia(estadoVistaPrevia);
          setProcesando(false);
        }
        return estadoVistaPrevia;
      } catch {
        const falloInesperado = {
          validos: [],
          errores: [],
          totalFilas: 0,
          filasRechazadas: 0,
          errorEstructural: 'Ocurrió un error al leer o analizar el archivo CSV.',
          archivo,
          tiempoParseoMs: Math.max(1, Math.round(performance.now() - inicio)),
        };
        if (montadoRef.current) {
          setVistaPrevia(falloInesperado);
          setProcesando(false);
        }
        return falloInesperado;
      }
    },
    [cargarCatalogos]
  );

  /**
   * Confirma la carga selectiva (CP-10, CP-17, CP-19):
   * 1) Respalda el CSV original en Storage privado (bucket append-only `cargas-csv-privado`)
   * 2) Registra control y errores_validacion JSONB en `carga_masiva_csv`
   * 3) Upsert en lotes de 500 sobre `calificacion_particular` solo con las filas válidas
   */
  const confirmarCarga = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      const msg = supabaseConfigError || 'Supabase no está configurado.';
      setErrorOperacion(msg);
      return { ok: false, error: msg };
    }

    if (rol !== 'corredor' || !corredoraId || !user?.id) {
      const msg =
        'Solo un usuario con rol Corredor y corredora asignada puede confirmar cargas masivas CSV.';
      setErrorOperacion(msg);
      return { ok: false, error: msg };
    }

    if (
      !vistaPrevia ||
      !vistaPrevia.archivo ||
      vistaPrevia.errorEstructural ||
      vistaPrevia.validos.length === 0
    ) {
      const msg = 'No hay registros válidos disponibles para confirmar la carga.';
      setErrorOperacion(msg);
      return { ok: false, error: msg };
    }

    const totalValidos = vistaPrevia.validos.length;
    const cargaId = crypto.randomUUID();
    const anioActual = new Date().getFullYear();
    const nombreArchivoSaneado = sanearNombreArchivoStorage(vistaPrevia.archivo.name);
    const rutaStorage = construirRutaStorageCSV(
      corredoraId,
      anioActual,
      cargaId,
      vistaPrevia.archivo.name
    );

    setConfirmando(true);
    setErrorOperacion(null);
    setResultadoCarga(null);
    setProgresoCarga({
      etapa: 'Subiendo respaldo CSV a Storage privado...',
      procesados: 0,
      total: totalValidos,
      porcentaje: 10,
    });

    let archivoSubido = false;

    try {
      // Paso 1 (CP-17): Subida al bucket privado cargas-csv-privado bajo corredora_{id}/{anio}/...
      const { error: uploadError } = await supabase.storage
        .from('cargas-csv-privado')
        .upload(rutaStorage, vistaPrevia.archivo, {
          contentType: 'text/csv',
          upsert: false,
        });

      if (uploadError) {
        const msg = traducirErrorCarga(uploadError, 'subida al almacenamiento privado');
        if (montadoRef.current) {
          setErrorOperacion(msg);
          setProgresoCarga(null);
        }
        return { ok: false, error: msg };
      }

      archivoSubido = true;

      if (montadoRef.current) {
        setProgresoCarga({
          etapa: 'Registrando control de carga y bitácora de errores...',
          procesados: 0,
          total: totalValidos,
          porcentaje: 25,
        });
      }

      // Paso 2 (CP-10 / CP-17): Registro de control en carga_masiva_csv con errores_validacion JSONB
      const { error: controlError } = await supabase.from('carga_masiva_csv').insert({
        carga_id: cargaId,
        corredora_id: corredoraId,
        usuario_id: user.id,
        ruta_storage: rutaStorage,
        nombre_archivo: nombreArchivoSaneado,
        total_filas: vistaPrevia.totalFilas,
        filas_validas: totalValidos,
        filas_rechazadas: vistaPrevia.filasRechazadas,
        errores_validacion: vistaPrevia.errores,
      });

      if (controlError) {
        // Intento best-effort sin enmascarar el error principal (bucket configurado como append-only)
        try {
          if (archivoSubido) {
            await supabase.storage.from('cargas-csv-privado').remove([rutaStorage]);
          }
        } catch {
          // Ignorar fallo secundario en rollback best-effort
        }

        const msg = traducirErrorCarga(controlError, 'registro de control de carga');
        if (montadoRef.current) {
          setErrorOperacion(msg);
          setProgresoCarga(null);
        }
        return { ok: false, error: msg };
      }

      // Paso 3 (CP-10 / CP-19): Upsert en chunks de 500 únicamente de registros válidos
      const payloads = vistaPrevia.validos.map((fila) =>
        construirPayloadCalificacionParticular(fila, {
          corredoraId,
          cargaId,
          usuarioId: user.id,
        })
      );

      for (let inicioLote = 0; inicioLote < payloads.length; inicioLote += TAMANO_LOTE_UPSERT) {
        const lote = payloads.slice(inicioLote, inicioLote + TAMANO_LOTE_UPSERT);
        const { error: upsertError } = await supabase
          .from('calificacion_particular')
          .upsert(lote, {
            onConflict: 'corredora_id,instrumento_id,ejercicio_comercial,secuencia_evento',
          });

        if (upsertError) {
          const msg = traducirErrorCarga(upsertError, 'persistencia de calificaciones particulares');
          if (montadoRef.current) {
            setErrorOperacion(msg);
            setProgresoCarga(null);
          }
          return { ok: false, error: msg };
        }

        const procesados = Math.min(inicioLote + lote.length, totalValidos);
        const porcentaje = 25 + Math.round((procesados / totalValidos) * 70);

        if (montadoRef.current) {
          setProgresoCarga({
            etapa: `Guardando calificaciones válidas (${procesados} de ${totalValidos})...`,
            procesados,
            total: totalValidos,
            porcentaje,
          });
        }
      }

      const resumenFinal = {
        cargaId,
        nombreArchivo: nombreArchivoSaneado,
        rutaStorage,
        totalFilas: vistaPrevia.totalFilas,
        filasValidas: totalValidos,
        filasRechazadas: vistaPrevia.filasRechazadas,
        erroresRegistrados: vistaPrevia.errores.length,
        fechaConfirmacion: new Date(),
      };

      await cargarHistorialCargas();

      if (montadoRef.current) {
        setProgresoCarga({
          etapa: 'Carga masiva completada',
          procesados: totalValidos,
          total: totalValidos,
          porcentaje: 100,
        });
        setResultadoCarga(resumenFinal);
        setVistaPrevia(null);
      }

      return { ok: true, resultado: resumenFinal, error: null };
    } catch (err) {
      try {
        if (archivoSubido) {
          await supabase.storage.from('cargas-csv-privado').remove([rutaStorage]);
        }
      } catch {
        // Ignorar fallo secundario en rollback best-effort
      }

      const msg = traducirErrorCarga(err, 'carga masiva CSV');
      if (montadoRef.current) {
        setErrorOperacion(msg);
        setProgresoCarga(null);
      }
      return { ok: false, error: msg };
    } finally {
      if (montadoRef.current) {
        setConfirmando(false);
      }
    }
  }, [rol, corredoraId, user?.id, vistaPrevia, cargarHistorialCargas]);

  const generarPlantillaCSV = useCallback(() => {
    const contenido = generarContenidoPlantillaCSV();
    const blob = new Blob([`\uFEFF${contenido}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'plantilla_calificaciones_nuam.csv';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
  }, []);

  return {
    instrumentos,
    calificacionesOficiales,
    cargandoCatalogos,
    errorCatalogos,
    vistaPrevia,
    filasValidas: vistaPrevia?.validos ?? [],
    filasConError: vistaPrevia?.errores ?? [],
    procesando,
    confirmando,
    progresoCarga,
    errorOperacion,
    resultadoCarga,
    historialCargas,
    cargandoHistorial,
    errorHistorial,
    procesarArchivoCSV,
    confirmarCarga,
    limpiarVistaPrevia,
    cargarHistorialCargas,
    generarPlantillaCSV,
    recargarCatalogos: cargarCatalogos,
  };
}
