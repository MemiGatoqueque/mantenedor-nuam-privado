import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../hooks/useAuth.js';
import { EtiquetaCargando } from '../components/Cargando.jsx';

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

const CLASE_ICONO = 'h-5 w-5';

function IconoSvg({ children, className = CLASE_ICONO }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const BENEFICIOS = [
  {
    titulo: 'Información oficial y particular separada',
    descripcion: 'Consulta publicaciones de Bolsa sin alterar los datos oficiales.',
    icono: (
      <IconoSvg>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </IconoSvg>
    ),
  },
  {
    titulo: 'Precisión automática',
    descripcion: 'Validación instantánea de factores tributarios y control de límites.',
    icono: (
      <IconoSvg>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2" />
      </IconoSvg>
    ),
  },
  {
    titulo: 'Trazabilidad y respaldo seguro',
    descripcion: 'Registro inmutable de cambios y resguardo privado de archivos CSV.',
    icono: (
      <IconoSvg>
        <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" />
        <path d="m9 12 2 2 4-4" />
      </IconoSvg>
    ),
  },
];

const CLASE_INPUT =
  'block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 text-sm text-primary placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:bg-slate-100';

export default function VistaLogin() {
  const { session, perfil, loading, error: errorAuth, iniciarSesion } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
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
    <div className="flex min-h-screen flex-col bg-bg-app font-sans text-primary lg:flex-row">
      {/* Panel institucional */}
      <aside className="flex flex-col bg-primary px-6 py-6 text-white sm:px-10 lg:min-h-screen lg:w-1/2 lg:px-12 lg:py-10">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent text-sm font-bold">
            NU
          </span>
          <div>
            <p className="text-sm font-semibold leading-tight">nuam Exchange</p>
            <p className="text-xs text-slate-300">Mantenedor de Calificaciones Tributarias</p>
          </div>
        </div>

        <div className="hidden flex-1 flex-col justify-center lg:flex">
          <h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">
            Bienvenido al portal de gestión tributaria
          </h2>
          <p className="mt-4 max-w-md text-base text-slate-300">
            Centraliza, valida y consulta factores tributarios con precisión y respaldo en un solo lugar.
          </p>

          <ul className="mt-10 max-w-md space-y-6">
            {BENEFICIOS.map((b) => (
              <li key={b.titulo} className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-badge-bolsa-bg">
                  {b.icono}
                </span>
                <div>
                  <p className="text-sm font-semibold">{b.titulo}</p>
                  <p className="mt-0.5 text-sm text-slate-300">{b.descripcion}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="hidden border-t border-white/10 pt-4 text-center text-xs text-slate-400 lg:block">
          Acceso seguro por perfiles
        </p>
      </aside>

      {/* Panel de formulario */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:w-1/2 lg:py-12">
        <section className="w-full max-w-md rounded-xl border border-slate-200 bg-bg-surface p-6 shadow-sm sm:p-8">
          <span className="inline-flex items-center rounded-full bg-badge-bolsa-bg px-2.5 py-0.5 text-xs font-semibold text-badge-bolsa-text">
            Portal Corporativo
          </span>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-primary">
            Te damos la bienvenida
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Por favor, ingresa tu correo corporativo y contraseña para acceder a tu espacio de trabajo.
          </p>

          {mensajeAlerta && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-error/25 bg-red-50 px-4 py-3 text-sm text-error"
            >
              {mensajeAlerta}
            </div>
          )}

          <form onSubmit={manejarSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-primary">
                Correo electrónico
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <IconoSvg className="h-4 w-4">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                  </IconoSvg>
                </span>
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
                  className={`${CLASE_INPUT} pr-3.5`}
                />
              </div>
              {erroresCampo.email && (
                <p className="mt-1 text-xs font-medium text-error">{erroresCampo.email}</p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-primary">
                Contraseña
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-400">
                  <IconoSvg className="h-4 w-4">
                    <rect x="4" y="11" width="16" height="10" rx="2" />
                    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                  </IconoSvg>
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={mostrarPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={cargandoFormulario}
                  placeholder="Ingresa tu contraseña"
                  aria-invalid={Boolean(erroresCampo.password)}
                  className={`${CLASE_INPUT} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setMostrarPassword((v) => !v)}
                  aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={mostrarPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-primary focus:outline-none focus-visible:text-accent"
                >
                  <IconoSvg className="h-4 w-4">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                    {mostrarPassword && <path d="M4 4l16 16" />}
                  </IconoSvg>
                </button>
              </div>
              {erroresCampo.password && (
                <p className="mt-1 text-xs font-medium text-error">{erroresCampo.password}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={cargandoFormulario}
              className="mt-2 flex w-full items-center justify-center rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-primary focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <EtiquetaCargando cargando={enviando} claro>{enviando ? 'Ingresando...' : 'Ingresar'}</EtiquetaCargando>
            </button>
          </form>

          <p className="mt-6 border-t border-slate-200 pt-5 text-center text-xs text-slate-600">
            ¿Necesitas acceso o restablecer tu clave? Contacta al administrador de tu entidad.
          </p>
        </section>
      </main>
    </div>
  );
}
