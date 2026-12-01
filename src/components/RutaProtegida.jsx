import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export default function RutaProtegida({ allowedRoles, children }) {
  const { session, perfil, rol, loading } = useAuth();
  const location = useLocation();

  // Solo bloquea la vista en la verificación inicial; con perfil ya cargado
  // se conserva el contenido para evitar parpadeos al re-sincronizar.
  if (loading && !(session && perfil)) {
    return (
      <section
        aria-busy="true"
        className="mx-auto flex max-w-md flex-col items-center justify-center rounded-lg border border-slate-200 bg-bg-surface p-8 text-center shadow-sm"
      >
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-accent" />
        <p className="mt-4 text-sm font-medium text-primary">
          Verificando sesión y permisos...
        </p>
      </section>
    );
  }

  if (!session || !perfil) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(rol)) {
    return (
      <section
        role="alert"
        className="mx-auto max-w-lg rounded-lg border border-error/25 bg-bg-surface p-6 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-error">
            <span className="text-lg font-bold" aria-hidden="true">
              !
            </span>
          </div>
          <div>
            <h1 className="text-lg font-semibold text-primary">Acceso denegado</h1>
            <p className="mt-1 text-sm text-slate-600">
              Tu perfil actual (<span className="font-medium text-primary">{rol}</span>) no cuenta
              con permisos para acceder a esta sección del mantenedor.
            </p>
            <div className="mt-4">
              <Link
                to="/dashboard"
                className="inline-flex items-center rounded-md bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary"
              >
                Volver al Dashboard
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return children;
}
