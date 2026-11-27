import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

const ENLACES_POR_ROL = {
  corredor: [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/calculo-manual', label: 'Ingreso Manual' },
    { to: '/carga-csv', label: 'Carga CSV' },
  ],
  auditor: [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/auditoria', label: 'Auditoría' },
  ],
  admin_bolsa: [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/admin-oficial', label: 'Publicación Oficial' },
    { to: '/auditoria', label: 'Auditoría' },
  ],
};

const ETIQUETA_ROL = {
  corredor: 'Corredor',
  auditor: 'Auditor',
  admin_bolsa: 'Admin Bolsa',
};

export default function BarraNavegacion() {
  const { session, perfil, rol, razonSocial, cerrarSesion } = useAuth();
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const navigate = useNavigate();

  const autenticado = Boolean(session && perfil);
  const enlaces = autenticado ? ENLACES_POR_ROL[rol] ?? [] : [];
  const etiquetaRol = ETIQUETA_ROL[rol] ?? rol ?? '';

  async function manejarCerrarSesion() {
    setCerrando(true);
    setMenuMovilAbierto(false);
    await cerrarSesion();
    setCerrando(false);
    navigate('/login', { replace: true });
  }

  const claseEnlace = ({ isActive }) =>
    `rounded-md px-3 py-2 text-sm font-medium transition-colors ${isActive
      ? 'bg-accent text-white'
      : 'text-slate-200 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <header className="bg-primary font-sans text-white shadow-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link
            to={autenticado ? '/dashboard' : '/login'}
            className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-white"
            onClick={() => setMenuMovilAbierto(false)}
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-accent text-xs font-bold uppercase tracking-wider text-white">
              nu
            </span>
            <span className="leading-tight">
              nuam Exchange
              <span className="hidden text-xs font-normal text-slate-300 sm:block">
                Mantenedor de Calificaciones Tributarias
              </span>
            </span>
          </Link>

          {autenticado && (
            <>
              <nav
                aria-label="Navegación principal"
                className="hidden items-center gap-1 md:flex"
              >
                {enlaces.map((enlace) => (
                  <NavLink key={enlace.to} to={enlace.to} className={claseEnlace}>
                    {enlace.label}
                  </NavLink>
                ))}
              </nav>

              <div className="hidden items-center gap-3 md:flex">
                <div className="text-right">
                  <p className="text-sm font-medium leading-tight text-white">
                    {perfil.nombre_completo}
                  </p>
                  <div className="mt-0.5 flex items-center justify-end gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${rol === 'corredor'
                          ? 'bg-badge-corredora-bg text-badge-corredora-text'
                          : 'bg-badge-bolsa-bg text-badge-bolsa-text'
                        }`}
                    >
                      {etiquetaRol}
                    </span>
                    {razonSocial && (
                      <span className="max-w-[180px] truncate text-xs text-slate-300" title={razonSocial}>
                        {razonSocial}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={manejarCerrarSesion}
                  disabled={cerrando}
                  className="rounded-md border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {cerrando ? 'Saliendo...' : 'Cerrar Sesión'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMenuMovilAbierto((prev) => !prev)}
                aria-expanded={menuMovilAbierto}
                aria-controls="menu-navegacion-movil"
                aria-label="Abrir menú de navegación"
                className="inline-flex items-center justify-center rounded-md p-2 text-slate-200 hover:bg-white/10 hover:text-white md:hidden"
              >
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="1.8"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  {menuMovilAbierto ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                  )}
                </svg>
              </button>
            </>
          )}
        </div>

        {autenticado && menuMovilAbierto && (
          <div
            id="menu-navegacion-movil"
            className="border-t border-white/10 py-3 md:hidden"
          >
            <div className="mb-3 rounded-md bg-white/5 px-3 py-2">
              <p className="text-sm font-medium text-white">{perfil.nombre_completo}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${rol === 'corredor'
                      ? 'bg-badge-corredora-bg text-badge-corredora-text'
                      : 'bg-badge-bolsa-bg text-badge-bolsa-text'
                    }`}
                >
                  {etiquetaRol}
                </span>
                {razonSocial && (
                  <span className="text-xs text-slate-300">{razonSocial}</span>
                )}
              </div>
            </div>

            <nav aria-label="Navegación móvil" className="flex flex-col gap-1">
              {enlaces.map((enlace) => (
                <NavLink
                  key={enlace.to}
                  to={enlace.to}
                  className={claseEnlace}
                  onClick={() => setMenuMovilAbierto(false)}
                >
                  {enlace.label}
                </NavLink>
              ))}
            </nav>

            <div className="mt-3 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={manejarCerrarSesion}
                disabled={cerrando}
                className="w-full rounded-md border border-white/20 bg-white/10 px-3 py-2 text-center text-sm font-medium text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {cerrando ? 'Saliendo...' : 'Cerrar Sesión'}
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
