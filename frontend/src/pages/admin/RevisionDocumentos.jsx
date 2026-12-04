import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import FichaPostulanteForm, { crearFichaInicial } from '../../components/formularios/FichaPostulanteForm';
import SelectorArchivoDoble from '../../components/formularios/SelectorArchivoDoble';
import { useAuth } from '../../context/AuthContext';
import { PUBLIC_STORAGE_BASE_URL, urlConToken } from '../../services/api';
import { prepararArchivoSubida } from '../../utils/archivoSubida';
import {
  aprobarFormulario,
  actualizarFormulario,
  getDocumentos,
  getExpedientes,
  marcarDocumentoRecibido,
  observarFormulario,
  validarDocumento,
  observarDocumento,
  adjuntarDocumento,
  crearDocumentoAdicional,
} from '../../services/expedienteService';

const STORAGE_BASE_URL = PUBLIC_STORAGE_BASE_URL;
const TAMANO_MAXIMO_ARCHIVO = 5 * 1024 * 1024;
const RESUMEN_VACIO = { total: 0, pendientes: 0, recibidos: 0, validados: 0, observados: 0 };
const ETIQUETAS_RESUMEN = {
  total: 'Total documentos',
  pendientes: 'Pendientes',
  recibidos: 'Recibidos',
  validados: 'Aprobados',
  observados: 'Observados',
};
const TABS_FICHA = [
  { id: 'ingreso_carrera', label: '1. Ingreso y Carrera', sections: [1, 2] },
  { id: 'personal_seguro', label: '2. Datos Personales y Seguro', sections: [3] },
  { id: 'identidad_nacimiento', label: '3. Identidad y Nacimiento', sections: [4] },
  { id: 'direccion', label: '4. Dirección Actual', sections: [5] },
  { id: 'unidad_educativa', label: '5. Unidad Educativa', sections: [6] },
];
const OBSERVACIONES_RAPIDAS_DOCUMENTO = [
  'Falta documento en carpeta física (entregar en ventanilla)',
  'Documento físico incompleto o sin legalizar',
  'Archivo digital borroso o ilegible',
];
const estadoFormularioConfig = {
  APROBADO: { texto: 'Formulario Aprobado', clase: 'bg-emerald-100 text-emerald-800' },
  OBSERVADO: { texto: 'Formulario Observado', clase: 'bg-amber-100 text-amber-900' },
  PENDIENTE: { texto: 'Formulario Pendiente', clase: 'bg-slate-100 text-slate-700' },
};
const etiquetaEstadoDoc = {
  PENDIENTE: 'Pendiente',
  RECIBIDO: 'Recibido',
  VALIDADO: 'Aprobado',
  OBSERVADO: 'Observado',
};
const estadoClase = {
  PENDIENTE: 'bg-amber-100 text-amber-800',
  RECIBIDO: 'bg-blue-100 text-blue-800',
  VALIDADO: 'bg-emerald-100 text-emerald-800',
  OBSERVADO: 'bg-rose-100 text-rose-800',
};
const estadoExpedienteClase = {
  PRE_REGISTRADO: 'bg-blue-100 text-blue-800',
  OBSERVADO: 'bg-rose-100 text-rose-800',
  APROBADO: 'bg-emerald-100 text-emerald-800',
  LISTO_REGISTRO: 'bg-slate-800 text-white',
};
const estadoExpedienteLegible = {
  PRE_REGISTRADO: 'En revisión',
  OBSERVADO: 'Observado',
  APROBADO: 'Documentos Aprobados',
  LISTO_REGISTRO: 'Listo para Registro',
};

function extraerMensaje(error) {
  const datos = error?.response?.data;
  if (typeof datos === 'string') return datos;
  if (datos?.errors && typeof datos.errors === 'object') {
    const lista = Object.values(datos.errors).flat().filter(Boolean);
    if (lista.length > 0) return lista.join(' ');
  }
  return datos?.mensaje || datos?.message || 'No se pudo completar la operación.';
}

function nombreValidador(documento) {
  const nombres = documento?.validador?.nombres ?? '';
  const apellidos = documento?.validador?.apellidos ?? '';
  return `${nombres} ${apellidos}`.trim() || '—';
}

function formatearFecha(valor) {
  if (!valor) return '—';
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? String(valor) : fecha.toLocaleString('es-BO');
}

function nombreArchivo(ruta) {
  return String(ruta).split('/').pop();
}

function SelectorExpedienteRevision() {
  const navigate = useNavigate();
  const [busqueda, setBusqueda] = useState('');
  const [terminoAplicado, setTerminoAplicado] = useState('');
  const [expedientes, setExpedientes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async (q = '') => {
    setCargando(true);
    setError('');
    try {
      const data = await getExpedientes(q);
      setExpedientes(data.expedientes ?? []);
    } catch (err) {
      setError(extraerMensaje(err));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargar('');
  }, [cargar]);

  const buscar = (evento) => {
    evento.preventDefault();
    const valor = busqueda.trim();
    setTerminoAplicado(valor);
    cargar(valor);
  };

  const limpiar = () => {
    setBusqueda('');
    setTerminoAplicado('');
    cargar('');
  };

  return (
    <div className="flex-1 bg-slate-100 flex">
      <Sidebar />
      <main className="min-w-0 flex-1 space-y-6 overflow-y-auto p-4 md:p-8">
        <div className="rounded-xl bg-white p-4 shadow-sm sm:p-6">
          <h1 className="text-2xl font-bold text-slate-900">Revisión de Documentos</h1>
          <p className="mt-1 text-sm text-slate-600">
            Seleccione uno de los últimos expedientes registrados o busque por C.I., código <span translate="no" className="notranslate">EXP-...</span>, código <span translate="no" className="notranslate">PRE-...</span> o nombre para revisar su ficha y requisitos.
          </p>
        </div>

        <section className="rounded-xl bg-white p-4 shadow-sm sm:p-6">
          <form onSubmit={buscar} className="flex flex-col gap-3 sm:flex-row">
            <input
              type="search"
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Buscar por C.I., código EXP-..., PRE-... o nombre..."
              className="min-h-11 w-full min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="min-h-11 w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 sm:w-auto"
            >
              Buscar
            </button>
            {terminoAplicado && (
              <button
                type="button"
                onClick={limpiar}
                className="min-h-11 w-full rounded-md border-2 border-slate-400 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 sm:w-auto"
              >
                Limpiar / Ver últimos 10
              </button>
            )}
          </form>
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
          </div>
        )}

        <section className="overflow-hidden rounded-xl bg-white shadow-sm">
          <div className="border-b border-slate-100 px-4 py-4 sm:px-6">
            <h2 className="text-base font-semibold text-slate-800">
              {terminoAplicado ? 'Resultados de búsqueda' : 'Últimos 10 Expedientes Registrados'}
            </h2>
          </div>

          <div className="space-y-3 p-4 md:hidden">
            {cargando ? (
              <p className="py-6 text-center text-sm text-slate-500">Cargando expedientes…</p>
            ) : !expedientes.length ? (
              <p className="py-6 text-center text-sm text-slate-500">No se encontraron expedientes.</p>
            ) : (
              expedientes.map((exp) => (
                <article
                  key={exp.id_expediente}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                    <span translate="no" className="notranslate rounded bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                      {exp.codigo_expediente || exp.codigo_preregistro || '—'}
                    </span>
                    <span className="inline-block rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                      {exp.estado_legible || exp.estado}
                    </span>
                  </div>
                  <dl className="mt-2.5 space-y-1.5 text-xs">
                    <div>
                      <dt className="font-semibold uppercase tracking-wide text-slate-500">Postulante</dt>
                      <dd className="break-words text-sm font-semibold text-slate-800">{exp.nombre_completo}</dd>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <div>
                        <dt className="font-semibold uppercase tracking-wide text-slate-500">C.I.</dt>
                        <dd translate="no" className="notranslate font-mono text-slate-700">{exp.ci}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold uppercase tracking-wide text-slate-500">Carrera</dt>
                        <dd className="break-words text-slate-600">{exp.carrera?.etiqueta}</dd>
                      </div>
                    </div>
                  </dl>
                  <div className="mt-3 border-t border-slate-200 pt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/admin/revision-documentos?expediente=${encodeURIComponent(exp.id_expediente)}`)
                      }
                      className="min-h-10 w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Revisar Documentos
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          <div className="hidden w-full overflow-x-auto rounded-xl md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="whitespace-nowrap px-4 py-3">Código de Expediente</th>
                  <th className="whitespace-nowrap px-4 py-3">C.I.</th>
                  <th className="px-4 py-3">Postulante</th>
                  <th className="px-4 py-3">Carrera</th>
                  <th className="whitespace-nowrap px-4 py-3">Estado del Trámite</th>
                  <th className="whitespace-nowrap px-4 py-3">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cargando && (
                  <tr>
                    <td colSpan="6" className="px-4 py-6 text-center text-slate-500">
                      Cargando expedientes…
                    </td>
                  </tr>
                )}
                {!cargando && !expedientes.length && (
                  <tr>
                    <td colSpan="6" className="px-4 py-6 text-center text-slate-500">
                      No se encontraron expedientes.
                    </td>
                  </tr>
                )}
                {!cargando &&
                  expedientes.map((exp) => (
                    <tr key={exp.id_expediente} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3">
                        <span translate="no" className="notranslate inline-block rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                          {exp.codigo_expediente || exp.codigo_preregistro || '—'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span translate="no" className="notranslate font-mono text-xs font-medium">
                          {exp.ci}
                        </span>
                      </td>
                      <td className="break-words px-4 py-3 font-medium text-slate-800">{exp.nombre_completo}</td>
                      <td className="break-words px-4 py-3 text-slate-600">{exp.carrera?.etiqueta}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className="inline-block rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                          {exp.estado_legible || exp.estado}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/admin/revision-documentos?expediente=${encodeURIComponent(exp.id_expediente)}`)
                          }
                          className="min-h-10 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                        >
                          Revisar Documentos
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function RevisionDocumentos() {
  const { id: idParam } = useParams();
  const [searchParams] = useSearchParams();
  const id = idParam || searchParams.get('expediente') || '';
  const location = useLocation();
  const { hasPermiso, hasRole } = useAuth();
  const puedeValidar = hasPermiso('validar_documentos') || hasRole(['Encargado', 'Apoyo Técnico 1']);
  const [expediente, setExpediente] = useState(location.state?.expediente ?? null);
  const [ficha, setFicha] = useState(() => crearFichaInicial(
    location.state?.expediente?.postulante,
    location.state?.expediente?.formulario?.datos_json
  ));
  const [documentos, setDocumentos] = useState([]);
  const [resumen, setResumen] = useState(RESUMEN_VACIO);
  const [cargando, setCargando] = useState(Boolean(id));
  const [error, setError] = useState('');
  const [errorModal, setErrorModal] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [procesando, setProcesando] = useState('');
  const [modalObservacion, setModalObservacion] = useState({ abierto: false, documento: null, motivo: '' });
  const [modalObservarFicha, setModalObservarFicha] = useState({ abierto: false, motivo: '' });
  const [modalArchivo, setModalArchivo] = useState({ abierto: false, documento: null, archivo: null });
  const [modalExtra, setModalExtra] = useState({ abierto: false, nombre: '', archivo: null });
  const [optimizandoArchivo, setOptimizandoArchivo] = useState(false);
  const [pestanaFicha, setPestanaFicha] = useState(0);
  const [editandoFicha, setEditandoFicha] = useState(false);
  const [fichaSnapshot, setFichaSnapshot] = useState(null);

  const cargar = useCallback(async () => {
    if (!id) return;
    setError('');
    try {
      const data = await getDocumentos(id);
      const fichaCargada = crearFichaInicial(data.expediente?.postulante, data.expediente?.formulario?.datos_json);
      setExpediente(data.expediente);
      setFicha(fichaCargada);
      setFichaSnapshot(fichaCargada);
      setEditandoFicha(false);
      setDocumentos(data.documentos ?? []);
      setResumen(data.resumen ?? RESUMEN_VACIO);
    } catch (errorCarga) {
      setError(extraerMensaje(errorCarga));
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const aplicarCambio = (actualizado) => {
    if (!actualizado) return;
    setDocumentos((actuales) =>
      actuales.map((documento) =>
        documento.id_documento === actualizado.id_documento ? actualizado : documento
      )
    );
  };

  const marcarRecibido = async (documento) => {
    setError('');
    setMensaje('');
    setProcesando(documento.id_documento);
    try {
      const respuesta = await marcarDocumentoRecibido(documento.id_documento, !documento.recibido_fisico);
      aplicarCambio(respuesta.documento);
      await cargar();
    } catch (errorOperacion) {
      setError(extraerMensaje(errorOperacion));
    } finally {
      setProcesando('');
    }
  };

  const validar = async (documento, opciones = {}) => {
    setError('');
    setMensaje('');
    setProcesando(documento.id_documento);
    try {
      const respuesta = await validarDocumento(documento.id_documento, opciones);
      aplicarCambio(respuesta.documento);
      setMensaje(respuesta.mensaje ?? 'Documento aprobado correctamente.');
      await cargar();
    } catch (errorOperacion) {
      setError(extraerMensaje(errorOperacion));
    } finally {
      setProcesando('');
    }
  };

  const abrirObservacion = (documento) => {
    setError('');
    setErrorModal('');
    setMensaje('');
    setModalObservacion({ abierto: true, documento, motivo: '' });
  };

  const cerrarObservacion = () => {
    setErrorModal('');
    setModalObservacion({ abierto: false, documento: null, motivo: '' });
  };

  const confirmarObservacion = async () => {
    const motivo = modalObservacion.motivo.trim();
    if (!motivo) {
      setErrorModal('Debe indicar el motivo de la observación.');
      return;
    }

    setErrorModal('');
    setProcesando(modalObservacion.documento.id_documento);
    try {
      const respuesta = await observarDocumento(modalObservacion.documento.id_documento, motivo);
      aplicarCambio(respuesta.documento);
      setMensaje(respuesta.mensaje ?? 'Documento observado correctamente.');
      cerrarObservacion();
      await cargar();
    } catch (errorOperacion) {
      setErrorModal(extraerMensaje(errorOperacion));
    } finally {
      setProcesando('');
    }
  };

  const abrirArchivo = (documento) => {
    setError('');
    setErrorModal('');
    setMensaje('');
    setModalArchivo({ abierto: true, documento, archivo: null });
  };

  const cerrarArchivo = () => {
    setErrorModal('');
    setModalArchivo({ abierto: false, documento: null, archivo: null });
  };

  const seleccionarArchivoModal = async (archivo) => {
    setErrorModal('');
    if (!archivo) {
      setModalArchivo((actual) => ({ ...actual, archivo: null }));
      return;
    }

    setOptimizandoArchivo(true);
    try {
      const optimizado = await prepararArchivoSubida(archivo, { maxBytes: TAMANO_MAXIMO_ARCHIVO });
      setModalArchivo((actual) => ({ ...actual, archivo: optimizado }));
    } catch (errorArchivo) {
      setModalArchivo((actual) => ({ ...actual, archivo: null }));
      setErrorModal(errorArchivo.message || 'No se pudo preparar el archivo seleccionado.');
    } finally {
      setOptimizandoArchivo(false);
    }
  };

  const seleccionarArchivoExtra = async (archivo) => {
    setErrorModal('');
    if (!archivo) {
      setModalExtra((actual) => ({ ...actual, archivo: null }));
      return;
    }

    setOptimizandoArchivo(true);
    try {
      const optimizado = await prepararArchivoSubida(archivo, { maxBytes: TAMANO_MAXIMO_ARCHIVO });
      setModalExtra((actual) => ({ ...actual, archivo: optimizado }));
    } catch (errorArchivo) {
      setModalExtra((actual) => ({ ...actual, archivo: null }));
      setErrorModal(errorArchivo.message || 'No se pudo preparar el archivo seleccionado.');
    } finally {
      setOptimizandoArchivo(false);
    }
  };

  const confirmarArchivo = async () => {
    if (!modalArchivo.archivo) {
      setErrorModal('Debe seleccionar un archivo PDF, JPG o PNG.');
      return;
    }

    setErrorModal('');
    setProcesando(modalArchivo.documento.id_documento);
    try {
      const respuesta = await adjuntarDocumento(modalArchivo.documento.id_documento, modalArchivo.archivo);
      aplicarCambio(respuesta.documento);
      setMensaje(respuesta.mensaje ?? 'Archivo adjuntado correctamente.');
      cerrarArchivo();
      await cargar();
    } catch (errorOperacion) {
      setErrorModal(extraerMensaje(errorOperacion));
    } finally {
      setProcesando('');
    }
  };

  const abrirExtra = () => {
    setError('');
    setErrorModal('');
    setMensaje('');
    setModalExtra({ abierto: true, nombre: '', archivo: null });
  };

  const cerrarExtra = () => {
    setErrorModal('');
    setModalExtra({ abierto: false, nombre: '', archivo: null });
  };

  const confirmarExtra = async () => {
    const nombre = modalExtra.nombre.trim();
    if (!nombre) {
      setErrorModal('Debe indicar el nombre del documento adicional.');
      return;
    }

    setErrorModal('');
    setProcesando('extra');
    try {
      const respuesta = await crearDocumentoAdicional(id, { nombre, archivo: modalExtra.archivo });
      cerrarExtra();
      setMensaje(respuesta.mensaje ?? 'Documento adicional agregado correctamente.');
      await cargar();
    } catch (errorOperacion) {
      setErrorModal(extraerMensaje(errorOperacion));
    } finally {
      setProcesando('');
    }
  };

  const aprobar = async () => {
    setError('');
    setMensaje('');
    setProcesando('formulario');
    try {
      const respuesta = await aprobarFormulario(id);
      setMensaje(respuesta.mensaje ?? 'Formulario aprobado correctamente.');
      await cargar();
    } catch (errorOperacion) {
      setError(extraerMensaje(errorOperacion));
    } finally {
      setProcesando('');
    }
  };

  const iniciarEdicionFicha = () => {
    setError('');
    setMensaje('');
    setFichaSnapshot(ficha);
    setEditandoFicha(true);
  };

  const cancelarEdicionFicha = () => {
    setError('');
    if (fichaSnapshot) {
      setFicha(fichaSnapshot);
    }
    setEditandoFicha(false);
  };

  const guardarFicha = async () => {
    setError('');
    setMensaje('');
    setProcesando('ficha');
    try {
      const respuesta = await actualizarFormulario(id, ficha);
      setEditandoFicha(false);
      setMensaje(respuesta.mensaje ?? 'Datos actualizados correctamente. Debe aprobar el formulario nuevamente.');
      await cargar();
    } catch (errorOperacion) {
      setError(extraerMensaje(errorOperacion));
    } finally {
      setProcesando('');
    }
  };

  const abrirObservarFicha = () => {
    setError('');
    setErrorModal('');
    setMensaje('');
    setModalObservarFicha({
      abierto: true,
      motivo: expediente?.formulario?.observacion ?? expediente?.formulario?.datos_json?.observacion_formulario ?? '',
    });
  };

  const cerrarObservarFicha = () => {
    setErrorModal('');
    setModalObservarFicha({ abierto: false, motivo: '' });
  };

  const confirmarObservarFicha = async () => {
    const motivo = modalObservarFicha.motivo.trim();
    if (!motivo) {
      setErrorModal('Debe anotar qué dato de la ficha debe corregirse.');
      return;
    }

    setErrorModal('');
    setProcesando('observar_ficha');
    try {
      const respuesta = await observarFormulario(id, motivo);
      cerrarObservarFicha();
      setMensaje(respuesta.mensaje ?? 'Formulario observado correctamente.');
      await cargar();
    } catch (errorOperacion) {
      setErrorModal(extraerMensaje(errorOperacion));
    } finally {
      setProcesando('');
    }
  };

  const cerrado = expediente?.estado === 'LISTO_REGISTRO';
  const estadoFormularioActual = expediente?.formulario?.estado ?? 'PENDIENTE';
  const badgeFormulario = estadoFormularioConfig[estadoFormularioActual] ?? estadoFormularioConfig.PENDIENTE;
  const observacionFormulario = expediente?.formulario?.observacion
    ?? expediente?.formulario?.datos_json?.observacion_formulario
    ?? '';
  const tabFichaActual = TABS_FICHA[pestanaFicha] ?? TABS_FICHA[0];

  if (!id) {
    return <SelectorExpedienteRevision />;
  }

  return (
    <div className="flex-1 bg-slate-100 flex">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto p-4 md:p-8">
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl bg-white p-4 shadow-sm sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Revisión de Documentos</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <span>
                  Expediente <span translate="no" className="notranslate font-mono font-semibold">{expediente?.codigo_expediente ?? id}</span>
                </span>
                {expediente?.carrera?.nombre && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {expediente.carrera.codigo && expediente.carrera.plan ? (
                      <>
                        <span translate="no" className="notranslate font-mono font-semibold">
                          {expediente.carrera.codigo}-{expediente.carrera.plan}
                        </span>{' '}
                        · {expediente.carrera.nombre}
                      </>
                    ) : (
                      expediente.carrera.nombre
                    )}
                  </span>
                )}
                {expediente?.gestion?.nombre && (
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
                    Gestión:{' '}
                    <span translate="no" className="notranslate font-mono">
                      {expediente.gestion.nombre}
                    </span>
                  </span>
                )}
                {expediente?.estado && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      estadoExpedienteClase[expediente.estado] ?? 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {estadoExpedienteLegible[expediente.estado] ?? expediente.estado}
                  </span>
                )}
              </div>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
              {expediente?.id_expediente && (
                <a
                  href={urlConToken(`/expedientes/${expediente.id_expediente}/ficha-pdf`)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-blue-600 bg-white px-4 py-2 text-center text-sm font-semibold text-blue-700 hover:bg-blue-50 sm:w-auto"
                >
                  Descargar Ficha Oficial UAGRM (PDF)
                </a>
              )}
              {!cerrado && (
                <button
                  type="button"
                  onClick={abrirExtra}
                  className="min-h-10 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 sm:w-auto"
                >
                  + Agregar Documento Extra
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              {error}
            </div>
          )}
          {mensaje && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              {mensaje}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {Object.entries(resumen).map(([clave, valor]) => (
              <div key={clave} className="rounded-lg border border-slate-200 bg-white p-3 shadow-xs">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {ETIQUETAS_RESUMEN[clave] ?? clave}
                </p>
                <p className="mt-1 text-lg font-semibold text-slate-900">{valor}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">Ficha Oficial UAGRM</h2>
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeFormulario.clase}`}>
                    {badgeFormulario.texto}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {editandoFicha
                    ? 'Modo edición activo. Al guardar los datos, la ficha deberá aprobarse nuevamente.'
                    : 'Campos protegidos en modo lectura. Use "Editar datos" si necesita corregir información.'}
                </p>
              </div>

              {!cerrado && (
                <div className="flex flex-wrap gap-2">
                  {!editandoFicha ? (
                    <>
                      <button
                        type="button"
                        onClick={iniciarEdicionFicha}
                        disabled={cargando || Boolean(procesando)}
                        className="min-h-10 rounded-lg border-2 border-slate-400 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-500 dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        Editar datos
                      </button>
                      {puedeValidar && (
                        <>
                          <button
                            type="button"
                            onClick={aprobar}
                            disabled={cargando || procesando === 'formulario'}
                            className="min-h-10 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {procesando === 'formulario' ? 'Aprobando…' : 'Aprobar formulario'}
                          </button>
                          <button
                            type="button"
                            onClick={abrirObservarFicha}
                            disabled={cargando || Boolean(procesando)}
                            className="min-h-10 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                          >
                            Observar formulario
                          </button>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={cancelarEdicionFicha}
                        disabled={procesando === 'ficha'}
                        className="min-h-10 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={guardarFicha}
                        disabled={cargando || procesando === 'ficha'}
                        className="min-h-10 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {procesando === 'ficha' ? 'Guardando datos…' : 'Guardar datos'}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {estadoFormularioActual === 'OBSERVADO' && observacionFormulario && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                <span className="font-semibold">Observación en ficha:</span> {observacionFormulario}
              </div>
            )}

            <div
              role="tablist"
              aria-label="Secciones de la Ficha UAGRM"
              className="mt-4 flex flex-wrap gap-1.5 border-b border-slate-200 pb-3"
            >
              {TABS_FICHA.map((tabItem, indice) => (
                <button
                  key={tabItem.id}
                  type="button"
                  role="tab"
                  aria-selected={pestanaFicha === indice}
                  onClick={() => setPestanaFicha(indice)}
                  className={`min-h-10 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    pestanaFicha === indice
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tabItem.label}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-4">
              {tabFichaActual.sections.map((numeroSeccion) => (
                <FichaPostulanteForm
                  key={numeroSeccion}
                  section={numeroSeccion}
                  value={ficha}
                  onChange={setFicha}
                  disabled={cerrado || cargando || !editandoFicha}
                />
              ))}
            </div>
          </section>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Documentos y requisitos del trámite</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Los requisitos físicos se reciben ordenados en folder amarillo en Ventanilla de la FICH.
                </p>
              </div>
              <span className="text-xs text-slate-500">{resumen.total} en total</span>
            </div>

            {cargando ? (
              <p className="p-6 text-sm text-slate-500">Cargando documentos…</p>
            ) : (
              <>
                <div className="space-y-3 p-4 md:hidden">
                  {documentos.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">
                      No hay documentos registrados para este expediente.
                    </p>
                  ) : (
                    documentos.map((documento) => (
                      <article
                        key={documento.id_documento}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm shadow-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-2">
                          <div className="min-w-0 flex-1">
                            <p className="break-words font-semibold text-slate-900">
                              {documento.nombre_requisito ?? 'Documento'}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {documento.es_adicional
                                ? 'Adicional'
                                : documento.obligatorio_requisito
                                  ? 'Obligatorio'
                                  : 'Opcional'}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${estadoClase[documento.estado] ?? 'bg-slate-100 text-slate-700'}`}
                          >
                            {etiquetaEstadoDoc[documento.estado] ?? documento.estado}
                          </span>
                        </div>

                        <dl className="mt-2.5 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <dt className="font-semibold uppercase tracking-wide text-slate-500">Carpeta física</dt>
                            <dd>
                              <label className="inline-flex min-h-8 items-center gap-2 text-xs font-medium text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={documento.recibido_fisico}
                                  onChange={() => marcarRecibido(documento)}
                                  disabled={cerrado || procesando === documento.id_documento}
                                  className="h-4 w-4 rounded border-slate-300"
                                />
                                {documento.recibido_fisico ? 'Recibido' : 'Pendiente'}
                              </label>
                            </dd>
                          </div>
                          <div>
                            <dt className="font-semibold uppercase tracking-wide text-slate-500">Archivo digital</dt>
                            <dd className="mt-0.5">
                              {documento.archivo_digital ? (
                                <a
                                  href={`${STORAGE_BASE_URL}${documento.archivo_digital}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="break-all font-medium text-blue-700 underline decoration-blue-300"
                                >
                                  {nombreArchivo(documento.archivo_digital)}
                                </a>
                              ) : (
                                <span className="text-slate-400">Sin archivo</span>
                              )}
                            </dd>
                          </div>
                          {documento.observacion && (
                            <div>
                              <dt className="font-semibold uppercase tracking-wide text-slate-500">Observación</dt>
                              <dd className="break-words text-slate-700">{documento.observacion}</dd>
                            </div>
                          )}
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            <div>
                              <dt className="font-semibold uppercase tracking-wide text-slate-500">Revisado por</dt>
                              <dd className="break-words text-slate-700">{nombreValidador(documento)}</dd>
                            </div>
                            <div>
                              <dt className="font-semibold uppercase tracking-wide text-slate-500">Fecha</dt>
                              <dd translate="no" className="notranslate text-slate-700">
                                {formatearFecha(documento.fecha_validacion)}
                              </dd>
                            </div>
                          </div>
                        </dl>

                        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-2.5">
                          <button
                            type="button"
                            onClick={() => abrirArchivo(documento)}
                            disabled={cerrado || procesando === documento.id_documento}
                            className="min-h-10 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Adjuntar
                          </button>
                          {puedeValidar && documento.estado === 'OBSERVADO' && (
                            <button
                              type="button"
                              onClick={() => validar(documento, { recibir_fisico: true })}
                              disabled={cerrado || procesando === documento.id_documento}
                              className="col-span-2 min-h-10 w-full rounded-md bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              Recibir documento físico y Aprobar
                            </button>
                          )}
                          {puedeValidar && documento.estado !== 'OBSERVADO' && documento.estado !== 'VALIDADO' && (
                            <button
                              type="button"
                              onClick={() => validar(documento)}
                              disabled={cerrado || procesando === documento.id_documento}
                              className="min-h-10 w-full rounded-md bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              Aprobar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => abrirObservacion(documento)}
                            disabled={cerrado || procesando === documento.id_documento}
                            className="min-h-10 w-full rounded-md bg-rose-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                          >
                            Observar
                          </button>
                        </div>
                      </article>
                    ))
                  )}
                </div>

                <div className="hidden w-full overflow-x-auto rounded-xl md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Requisito</th>
                        <th className="whitespace-nowrap px-4 py-3">Carpeta física</th>
                        <th className="px-4 py-3">Archivo digital</th>
                        <th className="whitespace-nowrap px-4 py-3">Estado</th>
                        <th className="px-4 py-3">Observación</th>
                        <th className="px-4 py-3">Revisado por</th>
                        <th className="whitespace-nowrap px-4 py-3">Fecha</th>
                        <th className="px-4 py-3">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {documentos.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                            No hay documentos registrados para este expediente.
                          </td>
                        </tr>
                      ) : (
                        documentos.map((documento) => (
                          <tr key={documento.id_documento} className="align-top">
                            <td className="break-words px-4 py-3">
                              <p className="font-medium text-slate-900">
                                {documento.nombre_requisito ?? 'Documento'}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {documento.es_adicional
                                  ? 'Adicional'
                                  : documento.obligatorio_requisito
                                    ? 'Obligatorio'
                                    : 'Opcional'}
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={documento.recibido_fisico}
                                  onChange={() => marcarRecibido(documento)}
                                  disabled={cerrado || procesando === documento.id_documento}
                                  className="h-4 w-4 rounded border-slate-300"
                                />
                                {documento.recibido_fisico ? 'Recibido' : 'Pendiente'}
                              </label>
                            </td>
                            <td className="max-w-xs px-4 py-3">
                              {documento.archivo_digital ? (
                                <a
                                  href={`${STORAGE_BASE_URL}${documento.archivo_digital}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="break-all text-blue-700 underline decoration-blue-300"
                                >
                                  {nombreArchivo(documento.archivo_digital)}
                                </a>
                              ) : (
                                <span className="text-xs text-slate-400">Sin archivo</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-1 text-[11px] font-semibold ${estadoClase[documento.estado] ?? 'bg-slate-100 text-slate-700'}`}
                              >
                                {etiquetaEstadoDoc[documento.estado] ?? documento.estado}
                              </span>
                            </td>
                            <td className="max-w-xs break-words px-4 py-3 text-xs text-slate-700">
                              {documento.observacion ?? '—'}
                            </td>
                            <td className="break-words px-4 py-3 text-xs text-slate-700">
                              {nombreValidador(documento)}
                            </td>
                            <td translate="no" className="notranslate whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                              {formatearFecha(documento.fecha_validacion)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => abrirArchivo(documento)}
                                  disabled={cerrado || procesando === documento.id_documento}
                                  className="min-h-9 whitespace-nowrap rounded-md border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  Adjuntar
                                </button>
                                {puedeValidar && documento.estado === 'OBSERVADO' && (
                                  <button
                                    type="button"
                                    onClick={() => validar(documento, { recibir_fisico: true })}
                                    disabled={cerrado || procesando === documento.id_documento}
                                    className="min-h-9 whitespace-nowrap rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                                  >
                                    Recibir documento físico y Aprobar
                                  </button>
                                )}
                                {puedeValidar && documento.estado !== 'OBSERVADO' && documento.estado !== 'VALIDADO' && (
                                  <button
                                    type="button"
                                    onClick={() => validar(documento)}
                                    disabled={cerrado || procesando === documento.id_documento}
                                    className="min-h-9 whitespace-nowrap rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                                  >
                                    Aprobar
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => abrirObservacion(documento)}
                                  disabled={cerrado || procesando === documento.id_documento}
                                  className="min-h-9 whitespace-nowrap rounded-md bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                                >
                                  Observar
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        {modalObservarFicha.abierto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-900/50 p-3 sm:p-4">
            <div className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6">
              <h3 className="text-lg font-semibold text-slate-900">Observar formulario</h3>
              <p className="mt-1 text-xs text-slate-500">
                Anota qué dato de la ficha debe corregirse o confirmarse.
              </p>
              {errorModal && (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                  {errorModal}
                </div>
              )}
              <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="motivo-observacion-ficha">
                Detalle de la observación
              </label>
              <textarea
                id="motivo-observacion-ficha"
                rows={4}
                value={modalObservarFicha.motivo}
                onChange={(evento) => {
                  setErrorModal('');
                  setModalObservarFicha((actual) => ({ ...actual, motivo: evento.target.value }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Ej. Verificar fecha de nacimiento o corregir número de celular"
              />
              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={cerrarObservarFicha}
                  className="min-h-10 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmarObservarFicha}
                  disabled={procesando === 'observar_ficha'}
                  className="min-h-10 w-full rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50 sm:w-auto"
                >
                  {procesando === 'observar_ficha' ? 'Guardando…' : 'Guardar observación'}
                </button>
              </div>
            </div>
          </div>
        )}

        {modalObservacion.abierto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-900/50 p-3 sm:p-4">
            <div className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6">
              <h3 className="text-lg font-semibold text-slate-900">Observar documento</h3>
              <p className="mt-1 break-words text-xs text-slate-500">
                {modalObservacion.documento?.nombre_requisito ?? 'Documento'}
              </p>
              {errorModal && (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                  {errorModal}
                </div>
              )}
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Opciones rápidas
                </p>
                <div className="flex flex-wrap gap-2">
                  {OBSERVACIONES_RAPIDAS_DOCUMENTO.map((opcion) => (
                    <button
                      key={opcion}
                      type="button"
                      onClick={() => {
                        setErrorModal('');
                        setModalObservacion((actual) => ({ ...actual, motivo: opcion }));
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                        modalObservacion.motivo === opcion
                          ? 'border-rose-500 bg-rose-50 text-rose-800'
                          : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opcion}
                    </button>
                  ))}
                </div>
              </div>
              <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="motivo-observacion">
                Motivo de la observación
              </label>
              <textarea
                id="motivo-observacion"
                rows={4}
                value={modalObservacion.motivo}
                onChange={(evento) => {
                  setErrorModal('');
                  setModalObservacion((actual) => ({ ...actual, motivo: evento.target.value }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Indique qué falta o qué debe corregirse"
              />
              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={cerrarObservacion}
                  className="min-h-10 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmarObservacion}
                  disabled={procesando === modalObservacion.documento?.id_documento}
                  className="min-h-10 w-full rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
                >
                  Guardar observación
                </button>
              </div>
            </div>
          </div>
        )}

        {modalArchivo.abierto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-900/50 p-3 sm:p-4">
            <div className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6">
              <h3 className="text-lg font-semibold text-slate-900">Adjuntar archivo</h3>
              <p className="mt-1 break-words text-xs text-slate-500">
                {modalArchivo.documento?.nombre_requisito ?? 'Documento'}
              </p>
              {errorModal && (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                  {errorModal}
                </div>
              )}
              <p className="mt-4 mb-2 block text-sm font-medium text-slate-700">
                Archivo PDF o foto del documento (máximo 5 MB)
              </p>
              <SelectorArchivoDoble
                archivo={modalArchivo.archivo}
                optimizando={optimizandoArchivo}
                disabled={procesando === modalArchivo.documento?.id_documento}
                textoAyuda="PDF máx. 5 MB · imágenes optimizadas hasta 1400 px"
                onSeleccionarArchivo={(file) => {
                  void seleccionarArchivoModal(file);
                }}
              />
              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={cerrarArchivo}
                  className="min-h-10 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmarArchivo}
                  disabled={optimizandoArchivo || procesando === modalArchivo.documento?.id_documento}
                  className="min-h-10 w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
                >
                  Adjuntar
                </button>
              </div>
            </div>
          </div>
        )}

        {modalExtra.abierto && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-900/50 p-3 sm:p-4">
            <div className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6">
              <h3 className="text-lg font-semibold text-slate-900">Agregar documento extra</h3>
              {errorModal && (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
                  {errorModal}
                </div>
              )}
              <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="nombre-extra">
                Nombre del documento
              </label>
              <input
                id="nombre-extra"
                type="text"
                value={modalExtra.nombre}
                onChange={(evento) => {
                  setErrorModal('');
                  setModalExtra((actual) => ({ ...actual, nombre: evento.target.value }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Ej. Certificado de nacimiento"
              />
              <p className="mt-3 mb-2 block text-sm font-medium text-slate-700">
                Archivo PDF o foto del documento (opcional, máximo 5 MB)
              </p>
              <SelectorArchivoDoble
                archivo={modalExtra.archivo}
                optimizando={optimizandoArchivo}
                disabled={procesando === 'extra'}
                textoAyuda="PDF máx. 5 MB · imágenes optimizadas hasta 1400 px"
                onSeleccionarArchivo={(file) => {
                  void seleccionarArchivoExtra(file);
                }}
              />
              <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={cerrarExtra}
                  className="min-h-10 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmarExtra}
                  disabled={optimizandoArchivo || procesando === 'extra'}
                  className="min-h-10 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:w-auto"
                >
                  Agregar
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
