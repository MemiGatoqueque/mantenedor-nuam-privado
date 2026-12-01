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

const ICONOS_RUTA = {
  '/dashboard': 'M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z',
  '/calculo-manual': 'M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z',
  '/carga-csv': 'M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M7.5 7.5L12 3m0 0l4.5 4.5M12 3v13.5',
  '/auditoria': 'M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.4 48.4 0 00-1.123-.08M15.75 18.75v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5A3.375 3.375 0 006.375 7.5H5.25m11.9-3.664A2.251 2.251 0 0015 2.25h-1.5a2.25 2.25 0 00-2.15 1.586m5.8 0c.065.21.1.433.1.664v.75h-6V4.5c0-.231.035-.454.1-.664M6.75 7.5H4.875c-.621 0-1.125.504-1.125 1.125v12c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V16.5a9 9 0 00-9-9z',
  '/admin-oficial': 'M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z',
};

function IconoRuta({ to }) {
  return (
    <svg
      className="h-[18px] w-[18px] shrink-0"
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth="1.6"
      stroke="currentColor"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={ICONOS_RUTA[to] ?? ICONOS_RUTA['/dashboard']} />
    </svg>
  );
}

function BadgeRol({ rol, etiqueta }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${rol === 'corredor'
          ? 'bg-badge-corredora-bg text-badge-corredora-text'
          : 'bg-badge-bolsa-bg text-badge-bolsa-text'
        }`}
    >
      {etiqueta}
    </span>
  );
}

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

  const claseEnlaceMovil = ({ isActive }) =>
    `rounded-md px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-accent text-white' : 'text-slate-200 hover:bg-white/10 hover:text-white'
    }`;

  const claseEnlaceEscritorio = ({ isActive }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${isActive
      ? 'bg-white/10 text-white shadow-[inset_3px_0_0_0_var(--color-accent)]'
      : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-primary font-sans text-white shadow-sm lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-white/10 lg:shadow-none">
      <div className="flex h-14 items-center justify-between gap-3 px-4 lg:h-auto lg:flex-none lg:px-5 lg:py-5">
        <Link
          to={autenticado ? '/dashboard' : '/login'}
          className="flex items-center gap-2.5 text-white"
          onClick={() => setMenuMovilAbierto(false)}
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-xs font-bold uppercase tracking-wider text-white lg:h-9 lg:w-9 lg:text-sm">
            NU
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-semibold tracking-tight">nuam Exchange</span>
            <span className="text-[11px] font-normal text-slate-300">Gestión Tributaria</span>
          </span>
        </Link>

        {autenticado && (
          <button
            type="button"
            onClick={() => setMenuMovilAbierto((prev) => !prev)}
            aria-expanded={menuMovilAbierto}
            aria-controls="menu-navegacion-movil"
            aria-label="Abrir menú de navegación"
            className="inline-flex items-center justify-center rounded-md p-2 text-slate-200 hover:bg-white/10 hover:text-white lg:hidden"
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
        )}
      </div>

      {autenticado && (
        <>
          {/* Barra lateral de escritorio (>= lg) */}
          <nav
            aria-label="Navegación principal"
            className="hidden flex-1 flex-col gap-1 overflow-y-auto px-3 py-2 lg:flex"
          >
            {enlaces.map((enlace) => (
              <NavLink key={enlace.to} to={enlace.to} className={claseEnlaceEscritorio}>
                <IconoRuta to={enlace.to} />
                {enlace.label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden flex-none border-t border-white/10 p-3 lg:block">
            <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2.5">
              <p className="truncate text-sm font-medium leading-tight text-white" title={perfil.nombre_completo}>
                {perfil.nombre_completo}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <BadgeRol rol={rol} etiqueta={etiquetaRol} />
                {razonSocial && (
                  <span className="max-w-full truncate text-xs text-slate-300" title={razonSocial}>
                    {razonSocial}
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={manejarCerrarSesion}
              disabled={cerrando}
              className="mt-2 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="1.7"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75"
                />
              </svg>
              {cerrando ? 'Saliendo...' : 'Cerrar sesión'}
            </button>
          </div>
        </>
      )}

      {/* Menú colapsable móvil (< lg) */}
      {autenticado && menuMovilAbierto && (
        <div id="menu-navegacion-movil" className="border-t border-white/10 px-4 py-3 lg:hidden">
          <div className="mb-3 rounded-md bg-white/5 px-3 py-2">
            <p className="text-sm font-medium text-white">{perfil.nombre_completo}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <BadgeRol rol={rol} etiqueta={etiquetaRol} />
              {razonSocial && <span className="text-xs text-slate-300">{razonSocial}</span>}
            </div>
          </div>

          <nav aria-label="Navegación móvil" className="flex flex-col gap-1">
            {enlaces.map((enlace) => (
              <NavLink
                key={enlace.to}
                to={enlace.to}
                className={claseEnlaceMovil}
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
              {cerrando ? 'Saliendo...' : 'Cerrar sesión'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
