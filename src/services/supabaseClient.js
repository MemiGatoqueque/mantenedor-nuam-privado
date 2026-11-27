import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

function validarConfiguracionSupabase(url, anonKey) {
  if (typeof url !== 'string' || url.trim().length === 0) {
    return {
      valida: false,
      error: 'Falta configurar la variable de entorno VITE_SUPABASE_URL.',
    };
  }

  if (typeof anonKey !== 'string' || anonKey.trim().length === 0) {
    return {
      valida: false,
      error: 'Falta configurar la variable de entorno VITE_SUPABASE_ANON_KEY.',
    };
  }

  const urlLimpia = url.trim();
  const keyLimpia = anonKey.trim();

  let esUrlHttpValida = false;
  try {
    const parsed = new URL(urlLimpia);
    esUrlHttpValida = parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    esUrlHttpValida = false;
  }

  if (!esUrlHttpValida) {
    return {
      valida: false,
      error: 'La variable VITE_SUPABASE_URL no tiene un formato de URL válido.',
    };
  }

  if (
    urlLimpia.includes('tu-proyecto.supabase.co') ||
    keyLimpia.includes('tu-clave-anon-publica-aqui')
  ) {
    return {
      valida: false,
      error: 'Las credenciales de Supabase aún contienen valores de plantilla.',
    };
  }

  return {
    valida: true,
    error: null,
  };
}

const resultadoConfig = validarConfiguracionSupabase(supabaseUrl, supabaseAnonKey);

export const isSupabaseConfigured = resultadoConfig.valida;
export const supabaseConfigError = resultadoConfig.error;

let supabaseInstance = null;

if (isSupabaseConfigured) {
  supabaseInstance = createClient(supabaseUrl.trim(), supabaseAnonKey.trim(), {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export const supabase = supabaseInstance;
