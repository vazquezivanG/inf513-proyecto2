import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LogoInstitucional from './LogoInstitucional';
import { PUBLIC_STORAGE_BASE_URL } from '../../services/api';

const STORAGE_BASE_URL = PUBLIC_STORAGE_BASE_URL;
const SidebarContext = createContext(null);

export function useSidebar() {
  const contexto = useContext(SidebarContext);
  if (!contexto) {
    throw new Error('useSidebar debe usarse dentro de AdminLayout');
  }
  return contexto;
}

export function SidebarProvider({ children }) {
  const [abierto, setAbierto] = useState(false);
  const { pathname } = useLocation();

  const abrir = useCallback(() => setAbierto(true), []);
  const cerrar = useCallback(() => setAbierto(false), []);

  useEffect(() => {
    if (window.matchMedia('(min-width: 1024px)').matches) return undefined;
    const temporizador = setTimeout(cerrar, 0);
    return () => clearTimeout(temporizador);
  }, [pathname, cerrar]);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const manejarCambio = (evento) => {
      if (evento.matches) cerrar();
    };
    media.addEventListener('change', manejarCambio);
    return () => media.removeEventListener('change', manejarCambio);
  }, [cerrar]);

  return (
    <SidebarContext.Provider value={{ abierto, abrir, cerrar }}>
      {children}
    </SidebarContext.Provider>
  );
}

function Icono({ nombre, className = 'h-5 w-5' }) {
  const trazos = {
    cap: (
      <>
        <path d="M22 9 12 4 2 9l10 5 10-5Z" />
        <path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" />
        <path d="M22 9v5" />
      </>
    ),
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    ventanilla: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M19 8v6M22 11h-6" />
      </>
    ),
    expedientes: (
      <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z" />
    ),
    pagos: (
      <>
        <rect x="2" y="6" width="20" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M6 12h.01M18 12h.01" />
      </>
    ),
    catalogo: (
      <>
        <path d="M12 7v14" />
        <path d="M3 18a2 2 0 0 1 2-2h7V5H5a2 2 0 0 0-2 2v11Z" />
        <path d="M21 18a2 2 0 0 0-2-2h-7V5h7a2 2 0 0 1 2 2v11Z" />
      </>
    ),
    usuarios: (
      <>
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    auditoria: (
      <>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4V2h6v2" />
        <path d="m9 14 2 2 4-4" />
      </>
    ),
    perfil: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="8" r="3" />
        <path d="M6.5 19a6 6 0 0 1 11 0" />
      </>
    ),
    reportes: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
    archivo: (
      <>
        <rect x="3" y="4" width="18" height="4" rx="1" />
        <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
      </>
    ),
    seguimiento: (
      <>
        <circle cx="6" cy="19" r="2" />
        <circle cx="18" cy="5" r="2" />
        <path d="M8 19h5a4 4 0 0 0 0-8h-2a4 4 0 0 1 0-8h5" />
      </>
    ),
    revision: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M9 3v2h6V3M9 11l2 2 4-4M9 17h6" />
      </>
    ),
    conceptos: (
      <>
        <path d="M5 3v18l2-1.5L9 21l2-1.5L13 21l2-1.5L17 21l2-1.5V3l-2 1.5L15 3l-2 1.5L11 3 9 4.5 7 3 5 4.5Z" />
        <path d="M9 8h6M9 12h6" />
      </>
    ),
    chevron: <path d="m6 9 6 6 6-6" />,
    cerrar: <path d="M6 6l12 12M18 6 6 18" />,
    logout: (
      <>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <path d="m16 17 5-5-5-5" />
        <path d="M21 12H9" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {trazos[nombre]}
    </svg>
  );
}

const enlaceBase = 'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition';

const linkClass = ({ isActive }) =>
  `${enlaceBase} ${
    isActive
      ? 'theme-primary shadow-xs'
      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
  }`;

const subLinkClass = ({ isActive }) =>
  `flex items-center gap-2 rounded-md py-1.5 pl-11 pr-3 text-xs font-medium transition ${
    isActive
      ? 'theme-primary shadow-xs'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
  }`;

export default function Sidebar() {
  const navigate = useNavigate();
  const { user, role, roles, hasPermiso, logout } = useAuth();
  const puedeVerPerfil = Boolean(user);
  const etiquetaRoles = Array.isArray(roles) && roles.length > 1
    ? roles.map((item) => (typeof item === 'string' ? item : item?.nombre)).filter(Boolean).join(' · ')
    : role?.nombre;
  const { abierto, cerrar } = useSidebar();
  const [esEscritorio, setEsEscritorio] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
  );
  const botonCerrarRef = useRef(null);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const manejarCambio = (evento) => setEsEscritorio(evento.matches);
    media.addEventListener('change', manejarCambio);
    return () => media.removeEventListener('change', manejarCambio);
  }, []);

  useEffect(() => {
    if (!abierto) return undefined;

    const manejarTecla = (evento) => {
      if (evento.key === 'Escape') cerrar();
    };
    const desbordamientoOriginal = document.body.style.overflow;

    document.addEventListener('keydown', manejarTecla);
    document.body.style.overflow = 'hidden';
    botonCerrarRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', manejarTecla);
      document.body.style.overflow = desbordamientoOriginal;
    };
  }, [abierto, cerrar]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {abierto && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={cerrar}
          aria-hidden="true"
        />
      )}

      <aside
        role={abierto ? 'dialog' : undefined}
        aria-modal={abierto ? true : undefined}
        aria-hidden={!esEscritorio && !abierto ? true : undefined}
        inert={!esEscritorio && !abierto}
        aria-label="Menú principal"
        className={`theme-surface fixed inset-y-0 left-0 z-50 flex w-[85vw] max-w-72 flex-col overflow-y-auto border-r p-4 shadow-xl transition-transform duration-200 lg:w-72 ${
          abierto ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <button
          ref={botonCerrarRef}
          type="button"
          onClick={cerrar}
          aria-label="Cerrar menú"
          className="mb-4 ml-auto min-h-11 min-w-11 rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Icono nombre="cerrar" />
        </button>

        <div className="mb-6">
          <Link
            to="/"
            onClick={cerrar}
            aria-label="FICH UAGRM, ir a inicio"
            className="flex items-center gap-2 rounded-lg p-1 -m-1 transition hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogoInstitucional className="h-10 w-10" />
            <div>
              <h2 className="text-base font-bold text-slate-800">FICH · UAGRM</h2>
              <p className="text-xs text-slate-500">Admisión y Registro</p>
            </div>
          </Link>
          <div className="mt-3 flex items-center gap-3">
            {user?.foto_perfil ? (
              <img
                src={
                  /^https?:\/\//i.test(user.foto_perfil)
                    ? user.foto_perfil
                    : STORAGE_BASE_URL + String(user.foto_perfil).replace(/^\/+/, '')
                }
                alt="Foto de perfil"
                className="h-10 w-10 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-6 w-6" aria-hidden="true">
                  <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5Z" />
                </svg>
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-xs text-slate-500">
                {user?.nombres} {user?.apellidos}
              </p>
              <p className="text-xs font-medium text-blue-600">{etiquetaRoles}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1" onClick={cerrar} aria-label="Navegación principal">
          {/* 1. Dashboard */}
          {hasPermiso(['ver_dashboard', 'ver_reportes_financieros']) && (
            <NavLink to="/admin" end className={linkClass}>
              <Icono nombre="dashboard" />
              <span>Dashboard</span>
            </NavLink>
          )}

          {/* 2. Pre-Registro / Ventanilla */}
          {hasPermiso('ver_ventanilla') && (
            <NavLink to="/admin/ventanilla" className={linkClass}>
              <Icono nombre="ventanilla" />
              <span>Pre-Registro / Ventanilla</span>
            </NavLink>
          )}

          {/* 3. Revisión de Documentos */}
          {hasPermiso('ver_ventanilla') && (
            <NavLink to="/admin/revision-documentos" className={linkClass}>
              <Icono nombre="revision" />
              <span>Revisión de Documentos</span>
            </NavLink>
          )}

          {/* 4. Expedientes / Postulantes */}
          {hasPermiso('ver_ventanilla') && (
            <NavLink to="/admin/expedientes" className={linkClass}>
              <Icono nombre="expedientes" />
              <span>Expedientes / Postulantes</span>
            </NavLink>
          )}

          {/* 5. Órdenes de Pago y Recibos */}
          {hasPermiso(['gestionar_pagos', 'registrar_recibos']) && (
            <NavLink to="/admin/ordenes-pago" className={linkClass}>
              <Icono nombre="pagos" />
              <span>Órdenes de Pago y Recibos</span>
            </NavLink>
          )}

          {/* 6. Archivo Físico */}
          {hasPermiso('ver_ventanilla') && (
            <NavLink to="/admin/archivo-fisico" className={linkClass}>
              <Icono nombre="archivo" />
              <span>Archivo Físico</span>
            </NavLink>
          )}

          {/* 7. Seguimiento */}
          {hasPermiso('ver_ventanilla') && (
            <NavLink to="/admin/seguimiento" className={linkClass}>
              <Icono nombre="seguimiento" />
              <span>Seguimiento</span>
            </NavLink>
          )}

          {/* 8. Gestiones y Carreras (+ Conceptos de Pago) */}
          {hasPermiso('ver_catalogo') && (
            <NavLink to="/admin/catalogo" className={linkClass}>
              <Icono nombre="catalogo" />
              <span>Gestiones y Carreras</span>
            </NavLink>
          )}

          {hasPermiso('ver_catalogo') && (
            <NavLink to="/admin/conceptos" className={subLinkClass}>
              Conceptos de Pago
            </NavLink>
          )}

          {/* 9. Usuarios y Roles (+ Auditoría / Reportes) */}
          {hasPermiso('gestionar_usuarios') && (
            <NavLink to="/admin/usuarios" className={linkClass}>
              <Icono nombre="usuarios" />
              <span>Usuarios y Roles</span>
            </NavLink>
          )}

          {hasPermiso('ver_auditoria') && (
            <NavLink to="/admin/auditoria" className={subLinkClass}>
              Auditoría
            </NavLink>
          )}

          {hasPermiso([
            'ver_reportes_operativos',
            'ver_reportes_financieros',
            'ver_reportes_accesos',
          ]) && (
            <NavLink to="/admin/reportes" className={subLinkClass}>
              Reportes
            </NavLink>
          )}

          {/* 10. Mi Perfil */}
          {puedeVerPerfil && (
            <NavLink to="/admin/perfil" className={linkClass}>
              <Icono nombre="perfil" />
              <span>Mi Perfil</span>
            </NavLink>
          )}
        </nav>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-slate-800 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-900"
        >
          <Icono nombre="logout" />
          Cerrar sesión
        </button>
      </aside>
    </>
  );
}
