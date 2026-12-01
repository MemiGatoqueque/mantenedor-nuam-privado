import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from '../services/supabaseClient.js';

const AuthContext = createContext(null);

function traducirErrorAuth(err) {
  const mensajeRaw = typeof err?.message === 'string' ? err.message.toLowerCase() : '';

  if (
    mensajeRaw.includes('invalid login credentials') ||
    mensajeRaw.includes('invalid_credentials')
  ) {
    return 'Correo o contraseña incorrectos. Verifica tus credenciales e intenta nuevamente.';
  }

  if (mensajeRaw.includes('email not confirmed')) {
    return 'Tu cuenta aún no ha sido confirmada. Contacta al administrador.';
  }

  if (mensajeRaw.includes('too many requests') || mensajeRaw.includes('rate limit')) {
    return 'Demasiados intentos de inicio de sesión. Espera unos minutos antes de reintentar.';
  }

  if (mensajeRaw.includes('network') || mensajeRaw.includes('fetch')) {
    return 'No fue posible conectar con el servicio de autenticación. Revisa tu conexión.';
  }

  return 'Ocurrió un error al procesar la autenticación. Intenta nuevamente.';
}

async function consultarPerfilUsuario(userId) {
  if (!supabase || !userId) {
    return { perfil: null, error: null };
  }

  try {
    const { data, error } = await supabase
      .from('usuario_perfil')
      .select(
        'usuario_id, corredora_id, rol, nombre_completo, activo, corredora:corredora_id ( razon_social )'
      )
      .eq('usuario_id', userId)
      .eq('activo', true)
      .maybeSingle();

    if (error) {
      return {
        perfil: null,
        error: 'No se pudo cargar el perfil de usuario autorizado.',
      };
    }

    if (!data) {
      return {
        perfil: null,
        error: 'Tu cuenta no tiene un perfil activo asignado en el sistema.',
      };
    }

    const corredoraRel = Array.isArray(data.corredora)
      ? data.corredora[0] ?? null
      : data.corredora ?? null;

    const perfilNormalizado = {
      usuario_id: data.usuario_id,
      corredora_id: data.corredora_id ?? null,
      rol: data.rol,
      nombre_completo: data.nombre_completo,
      activo: data.activo,
      razon_social: corredoraRel?.razon_social ?? null,
    };

    return { perfil: perfilNormalizado, error: null };
  } catch {
    return {
      perfil: null,
      error: 'Error inesperado al obtener los permisos del usuario.',
    };
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const usuarioActualRef = useRef(null);

  useEffect(() => {
    usuarioActualRef.current = perfil?.usuario_id ?? null;
  }, [perfil]);

  const sincronizarSesion = useCallback(async (nuevaSesion, estaActivo) => {
    if (!nuevaSesion?.user) {
      if (estaActivo()) {
        setSession(null);
        setPerfil(null);
        setLoading(false);
      }
      return;
    }

    const { perfil: perfilCargado, error: errorPerfil } = await consultarPerfilUsuario(
      nuevaSesion.user.id
    );

    if (!estaActivo()) {
      return;
    }

    if (errorPerfil || !perfilCargado) {
      setSession(null);
      setPerfil(null);
      setError(errorPerfil || 'No fue posible validar el perfil del usuario.');
      setLoading(false);
      return;
    }

    setSession(nuevaSesion);
    setPerfil(perfilCargado);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    let montado = true;
    const estaActivo = () => montado;

    if (!isSupabaseConfigured || !supabase) {
      setSession(null);
      setPerfil(null);
      setError(
        supabaseConfigError ||
        'El servicio de autenticación no está configurado correctamente.'
      );
      setLoading(false);
      return () => {
        montado = false;
      };
    }

    async function inicializarSesion() {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();

        if (!estaActivo()) {
          return;
        }

        if (sessionError) {
          setSession(null);
          setPerfil(null);
          setError('No se pudo verificar la sesión actual.');
          setLoading(false);
          return;
        }

        await sincronizarSesion(data?.session ?? null, estaActivo);
      } catch {
        if (estaActivo()) {
          setSession(null);
          setPerfil(null);
          setError('No se pudo inicializar el estado de autenticación.');
          setLoading(false);
        }
      }
    }

    inicializarSesion();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (evento, nuevaSesion) => {
        // Refrescos de token o re-sincronizaciones de la misma sesión no deben
        // mostrar el estado "verificando" ni desmontar la vista actual.
        const mismoUsuario =
          Boolean(nuevaSesion?.user?.id) &&
          nuevaSesion.user.id === usuarioActualRef.current;
        // El cliente de Supabase gestiona el token internamente; mantener la
        // misma referencia de sesión evita re-fetch de datos en las vistas.
        if (
          mismoUsuario &&
          (evento === 'TOKEN_REFRESHED' ||
            evento === 'SIGNED_IN' ||
            evento === 'INITIAL_SESSION')
        ) {
          return;
        }

        setLoading(true);
        void sincronizarSesion(nuevaSesion, estaActivo);
      }
    );

    return () => {
      montado = false;
      authListener?.subscription?.unsubscribe();
    };
  }, [sincronizarSesion]);

  const iniciarSesion = useCallback(async (email, password) => {
    if (!isSupabaseConfigured || !supabase) {
      const msg =
        supabaseConfigError ||
        'El servicio de autenticación no está disponible en este entorno.';
      setError(msg);
      return { ok: false, error: msg };
    }

    setError(null);
    setLoading(true);

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: String(email).trim(),
        password: String(password),
      });

      if (signInError || !data?.session?.user) {
        const msg = traducirErrorAuth(signInError);
        setError(msg);
        setLoading(false);
        return { ok: false, error: msg };
      }

      const { perfil: perfilCargado, error: errorPerfil } = await consultarPerfilUsuario(
        data.session.user.id
      );

      if (errorPerfil || !perfilCargado) {
        try {
          await supabase.auth.signOut();
        } catch {
          // Ignorar fallo secundario al limpiar sesión inválida
        }
        const msg = errorPerfil || 'Tu cuenta no cuenta con un perfil autorizado.';
        setSession(null);
        setPerfil(null);
        setError(msg);
        setLoading(false);
        return { ok: false, error: msg };
      }

      setSession(data.session);
      setPerfil(perfilCargado);
      setError(null);
      setLoading(false);
      return { ok: true, error: null };
    } catch (err) {
      const msg = traducirErrorAuth(err);
      setError(msg);
      setLoading(false);
      return { ok: false, error: msg };
    }
  }, []);

  const cerrarSesion = useCallback(async () => {
    setError(null);
    if (!supabase) {
      setSession(null);
      setPerfil(null);
      return { ok: true, error: null };
    }

    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        const msg = 'No se pudo cerrar la sesión correctamente. Intenta nuevamente.';
        setError(msg);
        return { ok: false, error: msg };
      }

      setSession(null);
      setPerfil(null);
      return { ok: true, error: null };
    } catch {
      const msg = 'Ocurrió un error al cerrar la sesión.';
      setError(msg);
      return { ok: false, error: msg };
    }
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      perfil,
      rol: perfil?.rol ?? null,
      corredoraId: perfil?.corredora_id ?? null,
      razonSocial: perfil?.razon_social ?? null,
      loading,
      error,
      iniciarSesion,
      cerrarSesion,
    }),
    [session, perfil, loading, error, iniciarSesion, cerrarSesion]
  );

  return createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un AuthProvider.');
  }
  return context;
}
