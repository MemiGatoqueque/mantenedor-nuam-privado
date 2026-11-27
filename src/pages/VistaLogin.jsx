import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../hooks/useAuth.js';

const esquemaLogin = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Ingresa tu correo electrónico.')
    .email('Ingresa un correo electrónico válido.'),
  password: z
    .string()
    .min(1, 'Ingresa tu contraseña.'),
});

export default function VistaLogin() {
  const { session, perfil, loading, error: errorAuth, iniciarSesion } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [erroresCampo, setErroresCampo] = useState({});
  const [errorFormulario, setErrorFormulario] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  if (!loading && session && perfil) {
    const destino = location.state?.from?.pathname || '/dashboard';
    return <Navigate to={destino === '/login' ? '/dashboard' : destino} replace />;
  }

  async function manejarSubmit(event) {
    event.preventDefault();
    setErroresCampo({});
    setErrorFormulario(null);

    const validacion = esquemaLogin.safeParse({ email, password });
    if (!validacion.success) {
      const nuevosErrores = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0];
        if (campo && !nuevosErrores[campo]) {
          nuevosErrores[campo] = issue.message;
        }
      }
      setErroresCampo(nuevosErrores);
      return;
    }

    setEnviando(true);
    const resultado = await iniciarSesion(
      validacion.data.email,
      validacion.data.password
    );
    setEnviando(false);

    if (resultado.ok) {
      const destino = location.state?.from?.pathname || '/dashboard';
      navigate(destino === '/login' ? '/dashboard' : destino, { replace: true });
    } else {
      setErrorFormulario(resultado.error);
    }
  }

  const mensajeAlerta = errorFormulario || errorAuth;
  const cargandoFormulario = enviando || loading;

  return (
    <section className="mx-auto mt-6 max-w-md sm:mt-12">
      <div className="rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-sm sm:p-8">
        <div className="mb-6">
          <span className="inline-flex items-center rounded-full bg-badge-bolsa-bg px-2.5 py-0.5 text-xs font-semibold text-badge-bolsa-text">
            nuam Exchange
          </span>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-primary">
            Iniciar sesión
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Accede al Mantenedor de Calificaciones Tributarias con tus credenciales corporativas.
          </p>
        </div>

        {mensajeAlerta && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-error/25 bg-red-50 px-4 py-3 text-sm text-error"
          >
            {mensajeAlerta}
          </div>
        )}

        <form onSubmit={manejarSubmit} noValidate className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-primary"
            >
              Correo electrónico
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={cargandoFormulario}
              placeholder="usuario@corredora.cl"
              aria-invalid={Boolean(erroresCampo.email)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-primary shadow-xs placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
            />
            {erroresCampo.email && (
              <p className="mt-1 text-xs font-medium text-error">{erroresCampo.email}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-primary"
            >
              Contraseña
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={cargandoFormulario}
              placeholder="••••••••"
              aria-invalid={Boolean(erroresCampo.password)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-primary shadow-xs placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100"
            />
            {erroresCampo.password && (
              <p className="mt-1 text-xs font-medium text-error">{erroresCampo.password}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={cargandoFormulario}
            className="mt-2 flex w-full items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-primary focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {enviando ? 'Ingresando...' : 'Ingresar al Mantenedor'}
          </button>
        </form>
      </div>
    </section>
  );
}
