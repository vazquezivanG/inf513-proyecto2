import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import {
  buscarExpediente,
  descargarEtiqueta,
  getUbicacion,
  getUbicacionesRecientes,
  registrarDevolucion,
  registrarPrestamo,
  registrarUbicacion,
} from '../../services/archivoService';
import { getExpediente } from '../../services/expedienteService';
import { formatearFecha } from '../../utils/fechas';

const ubicacionVacia = { gabinete: '', cajon: '', posicion: '' };

const ESTADOS_EXPEDIENTE_LEGIBLES = {
  PRE_REGISTRADO: 'En revisión',
  OBSERVADO: 'Observado',
  APROBADO: 'Documentos Aprobados',
  LISTO_REGISTRO: 'Listo para Registro',
};

function estadoExpedienteLegible(estado) {
  return ESTADOS_EXPEDIENTE_LEGIBLES[estado] ?? String(estado ?? '—').replaceAll('_', ' ');
}

function classEstadoExpediente(estado) {
  if (estado === 'LISTO_REGISTRO') return 'bg-green-100 text-green-800';
  if (estado === 'APROBADO') return 'bg-emerald-100 text-emerald-800';
  if (estado === 'OBSERVADO') return 'bg-amber-100 text-amber-800';
  return 'bg-blue-100 text-blue-800';
}

function normalizarInicialApellido(expediente) {
  const apellidoPaterno = String(
    expediente?.formulario?.datos_json?.datos_personales?.apellido_paterno ?? ''
  ).trim();
  const apellidos = String(expediente?.postulante?.apellidos ?? '').trim();
  const nombres = String(expediente?.postulante?.nombres ?? '').trim();
  const fuente =
    apellidoPaterno || apellidos.split(/\s+/)[0] || nombres || '';

  if (!fuente) return 'S';

  const primera = fuente.charAt(0).toUpperCase();
  const mapaAcentos = {
    Á: 'A',
    À: 'A',
    Ä: 'A',
    Â: 'A',
    É: 'E',
    È: 'E',
    Ë: 'E',
    Ê: 'E',
    Í: 'I',
    Ì: 'I',
    Ï: 'I',
    Î: 'I',
    Ó: 'O',
    Ò: 'O',
    Ö: 'O',
    Ô: 'O',
    Ú: 'U',
    Ù: 'U',
    Ü: 'U',
    Û: 'U',
  };
  const normalizada = mapaAcentos[primera] ?? primera;
  return /^[A-ZÑ]$/.test(normalizada) ? normalizada : 'S';
}

function calcularSugerenciaArchivo(expediente) {
  if (!expediente) {
    return {
      gabinete_codigo: '',
      gabinete_nombre: '',
      carrera_corta: '',
      codigo_plan: '',
      letra_apellido: '',
      seccion_detalle: '',
      etiqueta_completa: '',
    };
  }

  const carreraNombre = String(expediente.carrera?.nombre ?? '').trim() || 'General';
  const carreraCorta = carreraNombre.replace(/^ingenier[ií]a\s+/iu, 'Ing. ');
  const codigo = String(expediente.carrera?.codigo ?? '').trim();
  const plan = String(expediente.carrera?.plan ?? '').trim();
  const codigoPlan = codigo && plan ? `${codigo}-${plan}` : codigo || 'GEN';
  const gabineteCodigo = codigoPlan.slice(0, 20);
  const gabineteNombre = `${carreraCorta} ${codigoPlan}`.trim();
  const letraApellido = normalizarInicialApellido(expediente);

  const apellidos = String(expediente.postulante?.apellidos ?? '').trim();
  const nombres = String(expediente.postulante?.nombres ?? '').trim();
  const nombreApellido =
    apellidos && nombres ? `${apellidos}, ${nombres}` : apellidos || nombres;

  return {
    gabinete_codigo: gabineteCodigo,
    gabinete_nombre: gabineteNombre,
    carrera_corta: carreraCorta,
    codigo_plan: codigoPlan,
    letra_apellido: letraApellido,
    seccion_detalle: nombreApellido ? `${letraApellido} — ${nombreApellido}` : `Letra ${letraApellido}`,
    etiqueta_completa: `Gabinete ${gabineteNombre} — Letra ${letraApellido}`,
  };
}

function mensajeError(error, porDefecto) {
  const data = error?.response?.data;
  if (data?.mensaje) return data.mensaje;
  if (data?.errors && typeof data.errors === 'object') return Object.values(data.errors).flat().join(' ');
  if (data?.message && /[áéíóúñ¿¡]/i.test(data.message)) return data.message;
  return porDefecto;
}

function classEstadoArchivo(estado) {
  if (estado === 'EN_ARCHIVO') return 'bg-green-100 text-green-700';
  if (estado === 'DEVUELTO') return 'bg-slate-200 text-slate-700';
  return 'bg-amber-100 text-amber-700';
}

function etiquetaEstadoArchivo(estado) {
  if (estado === 'EN_ARCHIVO') return 'En archivo';
  if (estado === 'PRESTADO') return 'Prestado';
  if (estado === 'DEVUELTO') return 'Devuelto';
  return estado ?? '—';
}

export default function ArchivoFisico() {
  const [searchParams] = useSearchParams();
  const expedienteInicialId = searchParams.get('expediente') ?? '';

  const [termino, setTermino] = useState('');
  const [expediente, setExpediente] = useState(null);
  const [ubicacion, setUbicacion] = useState(null);
  const [ubicacionDetalle, setUbicacionDetalle] = useState(null);
  const [sugerenciaBackend, setSugerenciaBackend] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [ubicacionesRecientes, setUbicacionesRecientes] = useState([]);
  const [formUbicacion, setFormUbicacion] = useState(ubicacionVacia);

  const [buscando, setBuscando] = useState(false);
  const [cargandoUbicacion, setCargandoUbicacion] = useState(false);
  const [cargandoRecientes, setCargandoRecientes] = useState(true);
  const [guardandoUbicacion, setGuardandoUbicacion] = useState(false);
  const [descargandoEtiqueta, setDescargandoEtiqueta] = useState(false);
  const [registrandoPrestamo, setRegistrandoPrestamo] = useState(false);
  const [devolviendo, setDevolviendo] = useState(null);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [formPrestamo, setFormPrestamo] = useState({ prestado_a: '', motivo: '' });

  const [errorBusqueda, setErrorBusqueda] = useState('');
  const [errorRecientes, setErrorRecientes] = useState('');
  const [sinUbicacion, setSinUbicacion] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [errorModal, setErrorModal] = useState('');

  const sugerenciaActual = sugerenciaBackend ?? calcularSugerenciaArchivo(expediente);

  const cargarUbicacionesRecientes = useCallback(async () => {
    setCargandoRecientes(true);
    setErrorRecientes('');
    try {
      const datos = await getUbicacionesRecientes();
      setUbicacionesRecientes(datos?.ubicaciones ?? []);
    } catch (err) {
      setErrorRecientes(mensajeError(err, 'No se pudieron cargar los expedientes guardados recientemente.'));
    } finally {
      setCargandoRecientes(false);
    }
  }, []);

  useEffect(() => {
    void cargarUbicacionesRecientes();
  }, [cargarUbicacionesRecientes]);

  const cargarUbicacion = useCallback(async (idExpediente, expReferencia = null) => {
    setCargandoUbicacion(true);
    setError('');
    setSinUbicacion(false);

    try {
      const datos = await getUbicacion(idExpediente);

      setUbicacion(datos.ubicacion);
      setUbicacionDetalle(datos.ubicacion_detalle ?? null);
      if (datos.sugerencia) setSugerenciaBackend(datos.sugerencia);
      setHistorial(datos.historial_prestamos ?? []);
      setFormUbicacion({
        gabinete: datos.ubicacion?.gabinete ?? '',
        cajon: datos.ubicacion?.cajon ?? '',
        posicion: datos.ubicacion?.posicion ?? '',
      });
    } catch (err) {
      if (err?.response?.status === 404) {
        const sugRespuesta = err?.response?.data?.sugerencia ?? calcularSugerenciaArchivo(expReferencia);
        setSugerenciaBackend(err?.response?.data?.sugerencia ?? null);
        setUbicacion(null);
        setUbicacionDetalle(null);
        setHistorial([]);
        setSinUbicacion(true);
        setFormUbicacion({
          gabinete: sugRespuesta?.gabinete_codigo ?? '',
          cajon: sugRespuesta?.letra_apellido ?? '',
          posicion: '',
        });
      } else {
        setError(mensajeError(err, 'No se pudo cargar la ubicación del expediente.'));
      }
    } finally {
      setCargandoUbicacion(false);
    }
  }, []);

  const abrirExpedienteReciente = async (item) => {
    if (!item?.expediente) return;
    const encontrado = item.expediente;
    setExpediente(encontrado);
    setTermino(encontrado.codigo_expediente || encontrado.postulante?.ci || '');
    setErrorBusqueda('');
    setMensaje('');
    await cargarUbicacion(encontrado.id_expediente, encontrado);
  };

  useEffect(() => {
    if (!expedienteInicialId.trim()) return undefined;

    let activo = true;
    setBuscando(true);
    setErrorBusqueda('');
    setMensaje('');
    setError('');
    setExpediente(null);
    setUbicacion(null);
    setUbicacionDetalle(null);
    setSugerenciaBackend(null);
    setHistorial([]);
    setSinUbicacion(false);

    getExpediente(expedienteInicialId.trim())
      .then(async (encontrado) => {
        if (!activo) return;
        if (!encontrado) {
          setErrorBusqueda('No se encontró el expediente seleccionado.');
          return;
        }
        setExpediente(encontrado);
        setTermino(encontrado.codigo_expediente || encontrado.postulante?.ci || '');
        await cargarUbicacion(encontrado.id_expediente, encontrado);
      })
      .catch((err) => {
        if (activo) {
          if (err?.response?.status === 404) {
            setErrorBusqueda('No se encontró el expediente seleccionado.');
          } else {
            setErrorBusqueda(mensajeError(err, 'No se pudo cargar el expediente seleccionado.'));
          }
        }
      })
      .finally(() => {
        if (activo) setBuscando(false);
      });

    return () => {
      activo = false;
    };
  }, [expedienteInicialId, cargarUbicacion]);

  const handleBuscar = async (evento) => {
    evento.preventDefault();

    if (!termino.trim()) return;

    setBuscando(true);
    setErrorBusqueda('');
    setMensaje('');
    setError('');
    setExpediente(null);
    setUbicacion(null);
    setUbicacionDetalle(null);
    setSugerenciaBackend(null);
    setHistorial([]);
    setSinUbicacion(false);

    try {
      const encontrado = await buscarExpediente(termino);

      if (!encontrado) {
        setErrorBusqueda('No se encontró un expediente para el valor ingresado.');
        return;
      }

      setExpediente(encontrado);
      await cargarUbicacion(encontrado.id_expediente, encontrado);
    } catch (err) {
      if (err?.response?.status === 404) {
        setErrorBusqueda('No se encontró un expediente para el valor ingresado.');
      } else {
        setErrorBusqueda(mensajeError(err, 'No se pudo realizar la búsqueda.'));
      }
    } finally {
      setBuscando(false);
    }
  };

  const aplicarSugerencia = () => {
    if (!expediente) return;
    setFormUbicacion((actual) => ({
      ...actual,
      gabinete: sugerenciaActual.gabinete_codigo,
      cajon: sugerenciaActual.letra_apellido,
    }));
  };

  const handleGuardarUbicacion = async (evento) => {
    evento.preventDefault();

    if (!expediente) return;

    setGuardandoUbicacion(true);
    setMensaje('');
    setError('');

    try {
      const respuesta = await registrarUbicacion({
        id_expediente: expediente.id_expediente,
        gabinete: formUbicacion.gabinete,
        cajon: formUbicacion.cajon,
        posicion: formUbicacion.posicion,
      });

      setMensaje(respuesta?.mensaje ?? 'Expediente guardado en gabinete correctamente.');
      await Promise.all([
        cargarUbicacion(expediente.id_expediente, expediente),
        cargarUbicacionesRecientes(),
      ]);
    } catch (err) {
      setError(mensajeError(err, 'No se pudo guardar la ubicación en gabinete.'));
    } finally {
      setGuardandoUbicacion(false);
    }
  };

  const handleRegistrarPrestamo = async (evento) => {
    evento.preventDefault();

    if (!expediente) return;

    const prestadoA = formPrestamo.prestado_a.trim();
    const motivo = formPrestamo.motivo.trim();

    if (!prestadoA) {
      setErrorModal('El responsable del préstamo es obligatorio.');
      return;
    }

    if (!motivo) {
      setErrorModal('El motivo del préstamo es obligatorio.');
      return;
    }

    setRegistrandoPrestamo(true);
    setMensaje('');
    setError('');
    setErrorModal('');

    try {
      await registrarPrestamo({
        id_expediente: expediente.id_expediente,
        prestado_a: prestadoA,
        motivo,
      });

      setModalAbierto(false);
      setFormPrestamo({ prestado_a: '', motivo: '' });
      setMensaje('Préstamo de carpeta física registrado correctamente.');
      await cargarUbicacion(expediente.id_expediente, expediente);
    } catch (err) {
      setErrorModal(mensajeError(err, 'No se pudo registrar el préstamo.'));
    } finally {
      setRegistrandoPrestamo(false);
    }
  };

  const handleRegistrarDevolucion = async (idPrestamo) => {
    setDevolviendo(idPrestamo);
    setMensaje('');
    setError('');

    try {
      await registrarDevolucion(idPrestamo);
      setMensaje('Devolución de carpeta física registrada correctamente.');
      await cargarUbicacion(expediente.id_expediente, expediente);
    } catch (err) {
      setError(mensajeError(err, 'No se pudo registrar la devolución.'));
    } finally {
      setDevolviendo(null);
    }
  };

  const handleDescargarEtiqueta = async () => {
    if (!expediente) return;

    setDescargandoEtiqueta(true);
    setError('');

    try {
      const blob = await descargarEtiqueta(expediente.id_expediente);
      const url = window.URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'etiqueta.pdf';
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(mensajeError(err, 'No se pudo descargar la etiqueta.'));
    } finally {
      setDescargandoEtiqueta(false);
    }
  };

  const apellidosNombres = (() => {
    const ap = String(expediente?.postulante?.apellidos ?? '').trim();
    const nom = String(expediente?.postulante?.nombres ?? '').trim();
    if (ap && nom) return `${ap}, ${nom}`;
    return ap || nom || '—';
  })();

  const seccionActualTexto = (() => {
    if (!ubicacion) return '';
    const cajon = String(ubicacion.cajon ?? '').trim();
    if (/^[A-ZÑ]$/i.test(cajon)) {
      return `${cajon.toUpperCase()} — ${apellidosNombres}`;
    }
    return cajon;
  })();

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar />

      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        <header>
          <h1 className="text-2xl font-bold text-slate-800">Archivo Físico</h1>
          <p className="mt-1 text-sm text-slate-600">
            Organización en gabinetes por Carrera (Código-Plan) y Letra de Apellido, con préstamos y devoluciones sin restricción de estado.
          </p>
        </header>

        {mensaje && (
          <div className="rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {mensaje}
          </div>
        )}

        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className="rounded-xl bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-slate-800">Buscar expediente</h2>
          <form onSubmit={handleBuscar} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={termino}
              onChange={(evento) => setTermino(evento.target.value)}
              placeholder="C.I. o código EXP-..."
              className="min-h-11 w-full min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={buscando}
              className="min-h-11 w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
            >
              {buscando ? 'Buscando…' : 'Buscar'}
            </button>
          </form>

          {errorBusqueda && <p className="mt-3 text-sm text-red-600">{errorBusqueda}</p>}

          {expediente && (
            <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm">
              <div className="space-y-1">
                <p>
                  <span translate="no" className="notranslate font-mono font-bold text-slate-800">
                    {expediente.codigo_expediente ?? expediente.codigo_preregistro ?? '—'}
                  </span>
                  {expediente.codigo_preregistro && expediente.codigo_expediente && (
                    <span translate="no" className="notranslate ml-2 font-mono text-xs text-slate-500">
                      ({expediente.codigo_preregistro})
                    </span>
                  )}
                </p>
                <p className="font-medium text-slate-800">
                  {expediente.postulante?.nombres} {expediente.postulante?.apellidos} · C.I.{' '}
                  <span translate="no" className="notranslate font-mono">
                    {expediente.postulante?.ci ?? '—'}
                  </span>
                </p>
                <p className="text-slate-600">
                  Carrera:{' '}
                  <span translate="no" className="notranslate font-mono font-semibold text-slate-700">
                    {sugerenciaActual.codigo_plan}
                  </span>{' '}
                  · {expediente.carrera?.nombre ?? 'Sin carrera'}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${classEstadoExpediente(expediente.estado)}`}
              >
                {estadoExpedienteLegible(expediente.estado)}
              </span>
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-xl bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-800">Guardados recientemente</h2>
              <p className="mt-1 text-sm text-slate-500">
                Los últimos expedientes ubicados o actualizados en el archivo físico.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void cargarUbicacionesRecientes()}
              disabled={cargandoRecientes}
              className="min-h-10 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {cargandoRecientes ? 'Actualizando…' : 'Actualizar lista'}
            </button>
          </div>

          {errorRecientes && (
            <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {errorRecientes}
            </p>
          )}

          {cargandoRecientes ? (
            <p className="py-5 text-center text-sm text-slate-500">Cargando expedientes recientes…</p>
          ) : ubicacionesRecientes.length === 0 ? (
            <p className="py-5 text-center text-sm text-slate-500">
              Todavía no hay expedientes guardados en el archivo físico.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {ubicacionesRecientes.map((item) => {
                const reciente = item.expediente;
                const nombre = [
                  reciente?.postulante?.nombres,
                  reciente?.postulante?.apellidos,
                ].filter(Boolean).join(' ') || 'Postulante sin nombre';

                return (
                  <li key={item.id_ubicacion} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-slate-800">{nombre}</p>
                        <p translate="no" className="notranslate mt-1 break-all font-mono text-xs text-slate-600">
                          {reciente?.codigo_expediente ?? reciente?.codigo_preregistro ?? '—'}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${classEstadoArchivo(item.estado)}`}>
                        {etiquetaEstadoArchivo(item.estado)}
                      </span>
                    </div>
                    <dl className="mt-3 space-y-1 text-xs text-slate-600">
                      <div className="flex flex-wrap gap-1">
                        <dt className="font-medium">Carrera:</dt>
                        <dd className="break-words">{reciente?.carrera?.nombre ?? 'Sin carrera'}</dd>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <dt className="font-medium">Ubicación:</dt>
                        <dd className="break-words font-mono">
                          {item.gabinete} · {item.cajon} · {item.posicion || 'Automática'}
                        </dd>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <dt className="font-medium">Guardado:</dt>
                        <dd translate="no" className="notranslate">{formatearFecha(item.updated_at)}</dd>
                      </div>
                    </dl>
                    <button
                      type="button"
                      onClick={() => void abrirExpedienteReciente(item)}
                      className="mt-3 min-h-10 w-full rounded-md border border-blue-200 bg-white px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
                    >
                      Abrir expediente
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {expediente && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="min-w-0 rounded-xl bg-white p-4 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-800">
                  Guardar en Gabinete
                </h2>
                <button
                  type="button"
                  onClick={aplicarSugerencia}
                  className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                >
                  Usar sugerencia FICH
                </button>
              </div>

              <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-950">
                <p className="font-semibold uppercase tracking-wide text-blue-700">
                  Ubicación estándar sugerida
                </p>
                <p className="mt-1 font-medium">
                  Gabinete {sugerenciaActual.carrera_corta}{' '}
                  <span translate="no" className="notranslate font-mono font-bold">
                    {sugerenciaActual.codigo_plan}
                  </span>{' '}
                  — Letra{' '}
                  <span translate="no" className="notranslate font-bold">
                    {sugerenciaActual.letra_apellido}
                  </span>
                </p>
              </div>

              {cargandoUbicacion ? (
                <p className="mt-4 text-sm text-slate-500">Cargando ubicación…</p>
              ) : (
                <form onSubmit={handleGuardarUbicacion} className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="text-sm">
                      <span className="block font-medium text-slate-700">
                        Gabinete (Código-Plan)
                      </span>
                      <input
                        type="text"
                        maxLength="20"
                        value={formUbicacion.gabinete}
                        onChange={(evento) =>
                          setFormUbicacion((actual) => ({
                            ...actual,
                            gabinete: evento.target.value,
                          }))
                        }
                        placeholder={sugerenciaActual.gabinete_codigo || 'Ej. 187-4'}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                        required
                      />
                      <span className="mt-1 block text-xs text-slate-500">
                        {sugerenciaActual.gabinete_nombre}
                      </span>
                    </label>

                    <label className="text-sm">
                      <span className="block font-medium text-slate-700">
                        Sección / Letra (Apellido)
                      </span>
                      <input
                        type="text"
                        maxLength="20"
                        value={formUbicacion.cajon}
                        onChange={(evento) =>
                          setFormUbicacion((actual) => ({
                            ...actual,
                            cajon: evento.target.value,
                          }))
                        }
                        placeholder={sugerenciaActual.letra_apellido || 'Ej. M'}
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold uppercase"
                        required
                      />
                      <span className="mt-1 block text-xs text-slate-500">
                        {sugerenciaActual.seccion_detalle}
                      </span>
                    </label>
                  </div>

                  <label className="block text-sm">
                    <span className="block font-medium text-slate-700">
                      Gaveta / Carpeta (Opcional)
                    </span>
                    <input
                      type="text"
                      maxLength="20"
                      value={formUbicacion.posicion}
                      onChange={(evento) =>
                        setFormUbicacion((actual) => ({
                          ...actual,
                          posicion: evento.target.value,
                        }))
                      }
                      placeholder="Opcional (si se deja vacío se asigna correlativo automático)"
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={guardandoUbicacion}
                    className="w-full min-h-11 rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
                  >
                    {guardandoUbicacion
                      ? 'Guardando…'
                      : ubicacion
                        ? 'Actualizar en Gabinete'
                        : 'Guardar en Gabinete'}
                  </button>
                </form>
              )}
            </section>

            <section className="min-w-0 rounded-xl bg-white p-4 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold text-slate-800">Ubicación en Gabinete</h2>

              {cargandoUbicacion && <p className="mt-4 text-sm text-slate-500">Cargando…</p>}

              {!cargandoUbicacion && sinUbicacion && (
                <div className="mt-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-medium">
                    Este expediente aún no fue guardado en un gabinete.
                  </p>
                  <p className="text-xs text-amber-800">
                    Ya precargamos la ubicación recomendada{' '}
                    <strong>
                      Gabinete {sugerenciaActual.carrera_corta}{' '}
                      <span translate="no" className="notranslate font-mono">
                        {sugerenciaActual.codigo_plan}
                      </span>{' '}
                      — Letra {sugerenciaActual.letra_apellido}
                    </strong>
                    . Presione «Guardar en Gabinete» para confirmar.
                  </p>
                </div>
              )}

              {!cargandoUbicacion && ubicacion && (
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-emerald-950">
                        Gabinete{' '}
                        {ubicacionDetalle?.gabinete_nombre ?? sugerenciaActual.gabinete_nombre}{' '}
                        —{' '}
                        {ubicacionDetalle?.seccion_etiqueta ?? `Letra ${ubicacion.cajon}`}
                      </p>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${classEstadoArchivo(
                          ubicacion.estado
                        )}`}
                      >
                        {etiquetaEstadoArchivo(ubicacion.estado)}
                      </span>
                    </div>

                    <dl className="mt-3 space-y-1.5 text-sm">
                      <div className="flex flex-wrap gap-1.5">
                        <dt className="font-medium text-slate-600">Gabinete:</dt>
                        <dd className="font-semibold text-slate-900">
                          {ubicacionDetalle?.gabinete_nombre ?? ubicacion.gabinete}
                          {ubicacion.gabinete && (
                            <span
                              translate="no"
                              className="notranslate ml-2 rounded bg-white px-1.5 py-0.5 font-mono text-xs text-slate-700 border border-slate-200"
                            >
                              {ubicacion.gabinete}
                            </span>
                          )}
                        </dd>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <dt className="font-medium text-slate-600">
                          Sección Abecedario (Apellido):
                        </dt>
                        <dd className="font-semibold text-slate-900">{seccionActualTexto}</dd>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <dt className="font-medium text-slate-600">Gaveta / Carpeta:</dt>
                        <dd className="font-semibold text-slate-900">
                          <span translate="no" className="notranslate font-mono">
                            {ubicacion.posicion || 'Automática'}
                          </span>
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={descargandoEtiqueta}
                      onClick={handleDescargarEtiqueta}
                      className="w-full rounded-md bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-50 sm:w-auto"
                    >
                      {descargandoEtiqueta ? 'Descargando…' : 'Imprimir Etiqueta'}
                    </button>
                    <button
                      type="button"
                      disabled={ubicacion.estado === 'PRESTADO'}
                      onClick={() => {
                        setErrorModal('');
                        setModalAbierto(true);
                      }}
                      className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
                    >
                      Prestar Carpeta Física
                    </button>
                  </div>

                  {ubicacion.estado === 'PRESTADO' && (
                    <p className="text-xs font-medium text-amber-700">
                      La carpeta física está prestada actualmente; registre la devolución en el historial de movimientos.
                    </p>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {expediente && (
          <section className="rounded-xl bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 md:px-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">
                  Préstamo de Carpeta Física e Historial de Movimientos
                </h2>
                <p className="text-xs text-slate-500">
                  Registro de entregas temporales y devoluciones al gabinete asignado.
                </p>
              </div>
              <button
                type="button"
                disabled={!ubicacion || ubicacion.estado === 'PRESTADO'}
                onClick={() => {
                  setErrorModal('');
                  setModalAbierto(true);
                }}
                className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
              >
                Prestar Carpeta Física
              </button>
            </div>

            <div className="space-y-3 p-4 md:hidden">
              {cargandoUbicacion ? (
                <p className="py-6 text-center text-sm text-slate-500">Cargando historial…</p>
              ) : historial.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  No hay movimientos de préstamo registrados.
                </p>
              ) : (
                historial.map((prestamo) => (
                  <article
                    key={prestamo.id_prestamo}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <span className="break-words font-semibold text-slate-800">
                        {prestamo.prestado_a}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${classEstadoArchivo(
                          prestamo.estado
                        )}`}
                      >
                        {etiquetaEstadoArchivo(prestamo.estado)}
                      </span>
                    </div>
                    <dl className="mt-2.5 space-y-1.5 text-xs">
                      <div>
                        <dt className="font-semibold uppercase tracking-wide text-slate-500">Motivo</dt>
                        <dd className="break-words text-slate-700">{prestamo.motivo || '—'}</dd>
                      </div>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <div>
                          <dt className="font-semibold uppercase tracking-wide text-slate-500">Fecha préstamo</dt>
                          <dd translate="no" className="notranslate text-slate-700">
                            {formatearFecha(prestamo.fecha_prestamo)}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-semibold uppercase tracking-wide text-slate-500">Fecha devolución</dt>
                          <dd translate="no" className="notranslate text-slate-700">
                            {formatearFecha(prestamo.fecha_devolucion)}
                          </dd>
                        </div>
                      </div>
                    </dl>
                    {prestamo.estado === 'PRESTADO' && (
                      <div className="mt-3 border-t border-slate-200 pt-2.5">
                        <button
                          type="button"
                          disabled={devolviendo === prestamo.id_prestamo}
                          onClick={() => handleRegistrarDevolucion(prestamo.id_prestamo)}
                          className="min-h-10 w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {devolviendo === prestamo.id_prestamo
                            ? 'Registrando…'
                            : 'Registrar Devolución'}
                        </button>
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>

            <div className="hidden w-full overflow-x-auto rounded-xl md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Responsable</th>
                    <th className="px-4 py-3">Motivo</th>
                    <th className="whitespace-nowrap px-4 py-3">Fecha préstamo</th>
                    <th className="whitespace-nowrap px-4 py-3">Fecha devolución</th>
                    <th className="whitespace-nowrap px-4 py-3">Estado</th>
                    <th className="whitespace-nowrap px-4 py-3">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cargandoUbicacion && (
                    <tr>
                      <td colSpan="6" className="px-4 py-6 text-center text-slate-500">
                        Cargando historial…
                      </td>
                    </tr>
                  )}

                  {!cargandoUbicacion && historial.length === 0 && (
                    <tr>
                      <td colSpan="6" className="px-4 py-6 text-center text-slate-500">
                        No hay movimientos de préstamo registrados.
                      </td>
                    </tr>
                  )}

                  {!cargandoUbicacion &&
                    historial.map((prestamo) => (
                      <tr key={prestamo.id_prestamo}>
                        <td className="break-words px-4 py-3 font-medium text-slate-800">{prestamo.prestado_a}</td>
                        <td className="max-w-xs break-words px-4 py-3 text-slate-600">{prestamo.motivo || '—'}</td>
                        <td translate="no" className="notranslate whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatearFecha(prestamo.fecha_prestamo)}
                        </td>
                        <td translate="no" className="notranslate whitespace-nowrap px-4 py-3 text-slate-600">
                          {formatearFecha(prestamo.fecha_devolucion)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${classEstadoArchivo(
                              prestamo.estado
                            )}`}
                          >
                            {etiquetaEstadoArchivo(prestamo.estado)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {prestamo.estado === 'PRESTADO' ? (
                            <button
                              type="button"
                              disabled={devolviendo === prestamo.id_prestamo}
                              onClick={() => handleRegistrarDevolucion(prestamo.id_prestamo)}
                              className="min-h-10 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              {devolviendo === prestamo.id_prestamo
                                ? 'Registrando…'
                                : 'Registrar Devolución'}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {modalAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-black/40 p-3 sm:p-4">
          <div className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-4 shadow-xl sm:p-6">
            <h2 className="text-xl font-bold text-slate-800">Prestar Carpeta Física</h2>
            <p className="mt-1 text-sm text-slate-600">
              Expediente:{' '}
              <span translate="no" className="notranslate font-mono font-semibold">
                {expediente?.codigo_expediente ?? expediente?.codigo_preregistro ?? '—'}
              </span>
            </p>

            {errorModal && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                {errorModal}
              </div>
            )}

            <form onSubmit={handleRegistrarPrestamo} className="mt-4 space-y-4">
              <label className="block text-sm">
                <span className="block text-slate-600">Responsable *</span>
                <input
                  type="text"
                  maxLength="150"
                  value={formPrestamo.prestado_a}
                  onChange={(evento) => {
                    setErrorModal('');
                    setFormPrestamo((actual) => ({
                      ...actual,
                      prestado_a: evento.target.value,
                    }));
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </label>

              <label className="block text-sm">
                <span className="block text-slate-600">Motivo *</span>
                <textarea
                  rows="3"
                  maxLength="500"
                  value={formPrestamo.motivo}
                  onChange={(evento) => {
                    setErrorModal('');
                    setFormPrestamo((actual) => ({
                      ...actual,
                      motivo: evento.target.value,
                    }));
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </label>

              <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalAbierto(false)}
                  className="w-full min-h-11 rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={registrandoPrestamo}
                  className="w-full min-h-11 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
                >
                  {registrandoPrestamo ? 'Guardando…' : 'Confirmar Préstamo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
