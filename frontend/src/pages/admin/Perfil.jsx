import { useEffect, useMemo, useRef, useState } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { getPerfil, updateFoto, updatePassword, updatePerfil } from '../../services/perfilService';
import { PUBLIC_STORAGE_BASE_URL } from '../../services/api';

const TEMAS_INSTITUCIONALES = [
  {
    value: 'adultos',
    label: 'Tema Adultos (FICH)',
    descripcion: 'Azul marino institucional sobrio',
    color: '#1e3a8a',
  },
  {
    value: 'jovenes',
    label: 'Tema Jóvenes',
    descripcion: 'Azul/cian universitario vibrante',
    color: '#2563eb',
  },
  {
    value: 'ninos',
    label: 'Tema Niños',
    descripcion: 'Turquesa alegre y cálido',
    color: '#0d9488',
  },
];

const STORAGE_BASE_URL = PUBLIC_STORAGE_BASE_URL;

function resolverUrlFoto(fotoPerfil) {
  if (!fotoPerfil) return '';
  if (/^https?:\/\//i.test(fotoPerfil)) return fotoPerfil;
  return STORAGE_BASE_URL + String(fotoPerfil).replace(/^\/+/, '');
}

function extraerMensajeError(error, porDefecto) {
  const data = error?.response?.data;
  if (data?.errors && typeof data.errors === 'object') {
    const mensajes = Object.values(data.errors).flat().filter(Boolean);
    if (mensajes.length > 0) return mensajes.join(' ');
  }
  if (data?.mensaje) return data.mensaje;
  if (data?.message && /[áéíóúñ¿¡]/i.test(data.message)) return data.message;
  return porDefecto;
}

const passwordInicial = {
  current_password: '',
  password: '',
  password_confirmation: '',
};

const perfilInicial = {
  nombres: '',
  apellidos: '',
  telefono: '',
};

export default function Perfil() {
  const { user, role, roles: rolesSesion, actualizarUsuario, actualizarUsuarioSesion } = useAuth();
  const {
    tema,
    setTema,
    modo,
    modoPreferencia,
    setModoPreferencia,
    tamanoFuente,
    aumentarFuente,
    disminuirFuente,
    restablecerFuente,
    altoContraste,
    setAltoContraste,
    restablecer,
  } = useTheme();
  const inputArchivoRef = useRef(null);

  const [perfil, setPerfil] = useState(user);
  const [rolPerfil, setRolPerfil] = useState(role);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);
  const [formPerfil, setFormPerfil] = useState(perfilInicial);
  const [guardandoPerfil, setGuardandoPerfil] = useState(false);
  const [mensajePerfil, setMensajePerfil] = useState('');
  const [errorPerfil, setErrorPerfil] = useState('');
  const [erroresCampoPerfil, setErroresCampoPerfil] = useState({});

  // Estado formulario de foto
  const [fotoArchivo, setFotoArchivo] = useState(null);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [mensajeFoto, setMensajeFoto] = useState('');
  const [errorFoto, setErrorFoto] = useState('');

  const vistaPreviaNueva = useMemo(
    () => (fotoArchivo ? URL.createObjectURL(fotoArchivo) : ''),
    [fotoArchivo]
  );

  // Estado formulario de contraseña
  const [formPassword, setFormPassword] = useState(passwordInicial);
  const [guardandoPassword, setGuardandoPassword] = useState(false);
  const [mensajePassword, setMensajePassword] = useState('');
  const [errorPassword, setErrorPassword] = useState('');
  const [erroresCampoPassword, setErroresCampoPassword] = useState({});

  useEffect(() => {
    let activo = true;

    getPerfil()
      .then((data) => {
        if (!activo) return;
        const usuarioPerfil = data?.user ?? data?.usuario;
        if (usuarioPerfil) {
          setPerfil(usuarioPerfil);
          setFormPerfil({
            nombres: usuarioPerfil.nombres ?? '',
            apellidos: usuarioPerfil.apellidos ?? '',
            telefono: usuarioPerfil.telefono ?? '',
          });
          actualizarUsuarioSesion(data);
        }
        if (data?.rol) {
          setRolPerfil(data.rol);
        }
      })
      .catch((error) => {
        setErrorPerfil(extraerMensajeError(error, 'No se pudieron cargar los datos del perfil.'));
      })
      .finally(() => {
        if (activo) setCargandoPerfil(false);
      });

    return () => {
      activo = false;
    };
  }, [actualizarUsuarioSesion]);

  useEffect(() => {
    if (!vistaPreviaNueva) return undefined;
    return () => {
      URL.revokeObjectURL(vistaPreviaNueva);
    };
  }, [vistaPreviaNueva]);

  const usuarioActual = perfil ?? user;
  const rolActual = rolPerfil ?? usuarioActual?.rol ?? role;
  const rolesActuales = rolesSesion.length ? rolesSesion : usuarioActual?.roles ?? [rolActual].filter(Boolean);
  const nombresRoles = [...new Set(rolesActuales
    .map((item) => (typeof item === 'string' ? item : item?.nombre))
    .filter(Boolean))];
  const nombreCompleto = [usuarioActual?.nombres, usuarioActual?.apellidos]
    .filter(Boolean)
    .join(' ') || 'Usuario';
  const fotoActualUrl = resolverUrlFoto(usuarioActual?.foto_perfil);

  const manejarSeleccionFoto = (evento) => {
    const archivo = evento.target.files?.[0] ?? null;
    setMensajeFoto('');
    setErrorFoto('');
    setFotoArchivo(archivo);
  };

  const cambiarCampoPerfil = (campo, valor) => {
    setFormPerfil((actual) => ({ ...actual, [campo]: valor }));
    setErroresCampoPerfil((actual) => {
      if (!actual[campo]) return actual;
      const copia = { ...actual };
      delete copia[campo];
      return copia;
    });
  };

  const enviarPerfil = async (evento) => {
    evento.preventDefault();
    setMensajePerfil('');
    setErrorPerfil('');
    setErroresCampoPerfil({});
    setGuardandoPerfil(true);

    try {
      const respuesta = await updatePerfil({
        nombres: formPerfil.nombres.trim(),
        apellidos: formPerfil.apellidos.trim(),
        telefono: formPerfil.telefono.trim() || null,
      });
      const usuarioActualizado = respuesta?.user ?? respuesta?.usuario;
      if (usuarioActualizado) {
        setPerfil(usuarioActualizado);
        setFormPerfil({
          nombres: usuarioActualizado.nombres ?? '',
          apellidos: usuarioActualizado.apellidos ?? '',
          telefono: usuarioActualizado.telefono ?? '',
        });
        setRolPerfil(respuesta?.rol ?? usuarioActualizado.rol ?? rolPerfil);
        actualizarUsuarioSesion(respuesta);
      }
      setMensajePerfil(respuesta?.mensaje ?? 'Perfil actualizado correctamente.');
    } catch (error) {
      const erroresBackend = error?.response?.data?.errors;
      if (erroresBackend && typeof erroresBackend === 'object') {
        setErroresCampoPerfil(erroresBackend);
      }
      setErrorPerfil(extraerMensajeError(error, 'No se pudo actualizar el perfil.'));
    } finally {
      setGuardandoPerfil(false);
    }
  };

  const enviarFoto = async (evento) => {
    evento.preventDefault();
    setMensajeFoto('');
    setErrorFoto('');

    if (!fotoArchivo) {
      setErrorFoto('Por favor, seleccione una imagen antes de subir.');
      return;
    }

    const formData = new FormData();
    formData.append('foto', fotoArchivo);

    setSubiendoFoto(true);
    try {
      const respuesta = await updateFoto(formData);
      const nuevaRuta = respuesta?.url ?? respuesta?.foto_perfil ?? '';

      setPerfil((actual) => (actual ? { ...actual, foto_perfil: nuevaRuta } : actual));
      actualizarUsuario({ foto_perfil: nuevaRuta });

      setFotoArchivo(null);
      if (inputArchivoRef.current) {
        inputArchivoRef.current.value = '';
      }
      setMensajeFoto(respuesta?.mensaje ?? 'Foto actualizada correctamente.');
    } catch (err) {
      setErrorFoto(extraerMensajeError(err, 'No se pudo actualizar la foto de perfil.'));
    } finally {
      setSubiendoFoto(false);
    }
  };

  const cambiarCampoPassword = (campo, valor) => {
    setFormPassword((actual) => ({ ...actual, [campo]: valor }));
    setErroresCampoPassword((actual) => {
      if (!actual[campo]) return actual;
      const copia = { ...actual };
      delete copia[campo];
      return copia;
    });
  };

  const enviarPassword = async (evento) => {
    evento.preventDefault();
    setMensajePassword('');
    setErrorPassword('');
    setErroresCampoPassword({});

    if (formPassword.password.length < 8) {
      setErrorPassword('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (formPassword.password !== formPassword.password_confirmation) {
      setErrorPassword('La nueva contraseña y su confirmación no coinciden.');
      return;
    }

    setGuardandoPassword(true);
    try {
      const respuesta = await updatePassword(formPassword);
      setFormPassword(passwordInicial);
      setMensajePassword(respuesta?.mensaje ?? 'Contraseña actualizada correctamente.');
    } catch (err) {
      const erroresBackend = err?.response?.data?.errors;
      if (erroresBackend && typeof erroresBackend === 'object') {
        setErroresCampoPassword(erroresBackend);
      }
      setErrorPassword(extraerMensajeError(err, 'No se pudo actualizar la contraseña.'));
    } finally {
      setGuardandoPassword(false);
    }
  };

  return (
    <div className="flex flex-1 bg-slate-100">
      <Sidebar />
      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        {/* Encabezado */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-6 shadow-sm">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Mi Perfil</h1>
            <p className="mt-1 text-sm text-slate-600">
              {nombreCompleto}
              {rolActual?.nombre ? (
                <>
                  {' '}
                  · <span className="font-semibold text-blue-600">{rolActual.nombre}</span>
                </>
              ) : null}
            </p>
          </div>
          {!cargandoPerfil && usuarioActual && (
            <div className="flex flex-wrap gap-4 text-xs text-slate-600">
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <span className="block text-slate-400">C.I.</span>
                <span className="font-semibold text-slate-800">{usuarioActual.ci || '—'}</span>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <span className="block text-slate-400">Correo</span>
                <span className="font-semibold text-slate-800">{usuarioActual.email || '—'}</span>
              </div>
            </div>
          )}
        </div>

        <section className="rounded-xl bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-800">Datos personales</h2>
            <p className="mt-1 text-sm text-slate-600">
              Actualice su información de contacto. Los datos institucionales son de solo lectura.
            </p>
          </div>

          {errorPerfil && (
            <div className="mb-4 rounded-lg bg-red-100 p-3 text-sm text-red-700" role="alert">
              {errorPerfil}
            </div>
          )}
          {mensajePerfil && (
            <div className="mb-4 rounded-lg bg-green-100 p-3 text-sm text-green-700" role="status">
              {mensajePerfil}
            </div>
          )}

          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <span className="block text-slate-500">C.I.</span>
              <span className="font-semibold text-slate-800">{usuarioActual?.ci || '—'}</span>
            </div>
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
              <span className="block text-slate-500">Correo</span>
              <span className="break-all font-semibold text-slate-800">{usuarioActual?.email || '—'}</span>
            </div>
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm sm:col-span-2 lg:col-span-1">
              <span className="block text-slate-500">Roles asignados</span>
              <span className="mt-1 flex flex-wrap gap-1">
                {nombresRoles.length ? nombresRoles.map((nombreRol) => (
                  <span key={nombreRol} className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">
                    {nombreRol}
                  </span>
                )) : <span className="font-semibold text-slate-800">—</span>}
              </span>
            </div>
          </div>

          <form onSubmit={enviarPerfil} className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block text-sm">
              <span className="block font-medium text-slate-700">Nombres *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={formPerfil.nombres}
                onChange={(evento) => cambiarCampoPerfil('nombres', evento.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
              />
              {erroresCampoPerfil.nombres && (
                <span className="mt-1 block text-xs text-red-600">{erroresCampoPerfil.nombres[0]}</span>
              )}
            </label>

            <label className="block text-sm">
              <span className="block font-medium text-slate-700">Apellidos *</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={formPerfil.apellidos}
                onChange={(evento) => cambiarCampoPerfil('apellidos', evento.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
              />
              {erroresCampoPerfil.apellidos && (
                <span className="mt-1 block text-xs text-red-600">{erroresCampoPerfil.apellidos[0]}</span>
              )}
            </label>

            <label className="block text-sm md:col-span-2">
              <span className="block font-medium text-slate-700">Número de celular / teléfono</span>
              <input
                type="tel"
                maxLength={20}
                value={formPerfil.telefono}
                onChange={(evento) => cambiarCampoPerfil('telefono', evento.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
              />
              {erroresCampoPerfil.telefono && (
                <span className="mt-1 block text-xs text-red-600">{erroresCampoPerfil.telefono[0]}</span>
              )}
            </label>

            <div className="flex justify-end md:col-span-2">
              <button
                type="submit"
                disabled={guardandoPerfil || cargandoPerfil}
                className="min-h-11 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {guardandoPerfil ? 'Guardando…' : 'Guardar datos personales'}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-xl bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-800">Apariencia, Tema de Color y Modo Nocturno</h2>
              <p className="mt-1 text-sm text-slate-600">
                Personalice el color institucional principal, el modo claro/nocturno y el tamaño del texto.
              </p>
            </div>
            <button
              type="button"
              onClick={restablecer}
              className="rounded-md border-2 border-slate-400 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              Restablecer valores
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-slate-700">Tema de color institucional</p>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {TEMAS_INSTITUCIONALES.map((opcion) => {
                  const activo = tema === opcion.value;
                  return (
                    <button
                      key={opcion.value}
                      type="button"
                      onClick={() => setTema(opcion.value)}
                      className={`flex items-center gap-3 rounded-lg border-2 p-3 text-left transition ${
                        activo
                          ? 'border-[var(--color-primary)] bg-slate-50 ring-2 ring-[var(--color-primary)]/20'
                          : 'border-slate-300 hover:bg-slate-50 dark:border-slate-600'
                      }`}
                    >
                      <span
                        className="h-6 w-6 shrink-0 rounded-full border border-white/50 shadow-xs"
                        style={{ backgroundColor: opcion.color }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-slate-800">{opcion.label}</span>
                        <span className="block text-[11px] text-slate-500">{opcion.descripcion}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-700">Modo de pantalla</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setModoPreferencia('light')}
                    className={`min-h-10 rounded-md border-2 px-4 py-2 text-xs font-semibold transition ${
                      modoPreferencia === 'light'
                        ? 'theme-primary border-transparent'
                        : 'border-slate-400 text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Modo Día
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoPreferencia('dark')}
                    className={`min-h-10 rounded-md border-2 px-4 py-2 text-xs font-semibold transition ${
                      modoPreferencia === 'dark'
                        ? 'theme-primary border-transparent'
                        : 'border-slate-400 text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Modo Noche
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoPreferencia('auto')}
                    className={`min-h-10 rounded-md border-2 px-4 py-2 text-xs font-semibold transition ${
                      modoPreferencia === 'auto'
                        ? 'theme-primary border-transparent'
                        : 'border-slate-400 text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Automático (18:30–06:30 · actual: {modo === 'dark' ? 'Noche' : 'Día'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAltoContraste((actual) => !actual)}
                    className={`min-h-10 rounded-md border-2 px-4 py-2 text-xs font-semibold transition ${
                      altoContraste
                        ? 'theme-primary border-transparent'
                        : 'border-slate-400 text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {altoContraste ? 'Alto contraste: Activo' : 'Alto contraste'}
                  </button>
                </div>
              </div>

              <div>
                <p className="text-sm font-semibold text-slate-700">
                  Tamaño de fuente ({tamanoFuente}%)
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={disminuirFuente}
                    className="min-h-9 rounded-md border-2 border-slate-400 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={restablecerFuente}
                    className="min-h-9 rounded-md border-2 border-slate-400 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100"
                  >
                    100%
                  </button>
                  <button
                    type="button"
                    onClick={aumentarFuente}
                    className="min-h-9 rounded-md border-2 border-slate-400 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100"
                  >
                    A+
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Tarjeta 1: Foto de Perfil */}
          <section className="rounded-xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-800">Foto de Perfil</h2>
            <p className="mt-1 text-sm text-slate-600">
              Suba una imagen en formato JPG, JPEG, PNG o WEBP (máximo 2 MB).
            </p>

            {errorFoto && (
              <div className="mt-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
                {errorFoto}
              </div>
            )}

            {mensajeFoto && (
              <div className="mt-4 rounded-lg bg-green-100 p-3 text-sm text-green-700">
                {mensajeFoto}
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-6">
              <div className="text-center">
                <span className="mb-2 block text-xs font-medium text-slate-500">Imagen actual</span>
                {fotoActualUrl ? (
                  <img
                    src={fotoActualUrl}
                    alt={`Foto actual de ${nombreCompleto}`}
                    className="h-24 w-24 rounded-full border border-slate-200 object-cover shadow-xs"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-400">
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-12 w-12" aria-hidden="true">
                      <path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0 2c-4.42 0-8 2.24-8 5v1h16v-1c0-2.76-3.58-5-8-5Z" />
                    </svg>
                  </div>
                )}
              </div>

              {vistaPreviaNueva && (
                <div className="text-center">
                  <span className="mb-2 block text-xs font-medium text-blue-600">Nueva imagen</span>
                  <img
                    src={vistaPreviaNueva}
                    alt="Vista previa de la nueva foto"
                    className="h-24 w-24 rounded-full border-2 border-blue-500 object-cover shadow-xs"
                  />
                </div>
              )}
            </div>

            <form onSubmit={enviarFoto} className="mt-5 space-y-4">
              <label className="block text-sm">
                <span className="block font-medium text-slate-700">Seleccionar imagen</span>
                <input
                  ref={inputArchivoRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  onChange={manejarSeleccionFoto}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={subiendoFoto || !fotoArchivo}
                  className="min-h-11 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
                >
                  {subiendoFoto ? 'Subiendo…' : 'Subir Foto'}
                </button>
                {fotoArchivo && (
                  <button
                    type="button"
                    onClick={() => {
                      setFotoArchivo(null);
                      setErrorFoto('');
                      if (inputArchivoRef.current) inputArchivoRef.current.value = '';
                    }}
                    className="min-h-11 rounded-md border-2 border-slate-400 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-500 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    Cancelar selección
                  </button>
                )}
              </div>
            </form>
          </section>

          {/* Tarjeta 2: Cambio de Contraseña */}
          <section className="rounded-xl bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-800">Seguridad y Contraseña</h2>
            <p className="mt-1 text-sm text-slate-600">
              Actualice su contraseña de acceso. Debe contener al menos 8 caracteres.
            </p>

            {errorPassword && (
              <div className="mt-4 rounded-lg bg-red-100 p-3 text-sm text-red-700">
                {errorPassword}
              </div>
            )}

            {mensajePassword && (
              <div className="mt-4 rounded-lg bg-green-100 p-3 text-sm text-green-700">
                {mensajePassword}
              </div>
            )}

            <form onSubmit={enviarPassword} className="mt-5 space-y-4">
              <label className="block text-sm">
                <span className="block font-medium text-slate-700">Contraseña Actual *</span>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={formPassword.current_password}
                  onChange={(e) => cambiarCampoPassword('current_password', e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {erroresCampoPassword.current_password && (
                  <span className="mt-1 block text-xs text-red-600">
                    {erroresCampoPassword.current_password[0]}
                  </span>
                )}
              </label>

              <label className="block text-sm">
                <span className="block font-medium text-slate-700">Nueva Contraseña *</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={formPassword.password}
                  onChange={(e) => cambiarCampoPassword('password', e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                {erroresCampoPassword.password && (
                  <span className="mt-1 block text-xs text-red-600">
                    {erroresCampoPassword.password[0]}
                  </span>
                )}
              </label>

              <label className="block text-sm">
                <span className="block font-medium text-slate-700">Confirmar Nueva Contraseña *</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={formPassword.password_confirmation}
                  onChange={(e) => cambiarCampoPassword('password_confirmation', e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </label>

              <button
                type="submit"
                disabled={guardandoPassword}
                className="min-h-11 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
              >
                {guardandoPassword ? 'Guardando…' : 'Cambiar Contraseña'}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
