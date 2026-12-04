import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import FichaPostulanteForm, { crearFichaInicial } from '../../components/formularios/FichaPostulanteForm';
import { PUBLIC_STORAGE_BASE_URL, urlConToken } from '../../services/api';
import {
  buscarPorCi,
  confirmarExpediente,
  getOpcionesVentanilla,
  getPreregistrosVentanilla,
} from '../../services/expedienteService';
import { getRequisitosPorCarrera } from '../../services/catalogoService';
import { urlComprobantePublico } from '../../services/preregistroService';

const STORAGE_BASE_URL = PUBLIC_STORAGE_BASE_URL;

const ESTADO_DOC_CLASE = {
  PENDIENTE: 'bg-amber-100 text-amber-800',
  RECIBIDO: 'bg-blue-100 text-blue-800',
  VALIDADO: 'bg-emerald-100 text-emerald-800',
  OBSERVADO: 'bg-rose-100 text-rose-800',
};

const directoInicial = {
  ci: '',
  nombres: '',
  apellidos: '',
  email: '',
  telefono: '',
  colegio_procedencia: '',
  id_carrera: '',
  id_gestion: '',
};

const ARCHIVO_INICIAL = {
  asignar_gabinete: true,
  gabinete: '',
  letra_seccion: '',
  gaveta: '',
  editadoManual: false,
};

function normalizarInicialApellido(texto = '') {
  const limpio = String(texto ?? '').trim();
  if (!limpio) return '';
  const primera = limpio.charAt(0).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /^[A-ZÑ]$/.test(primera) ? primera : '';
}

function sugerirGabineteLocal(carrera, apellidos = '', apellidoPaterno = '') {
  const nombre = String(carrera?.nombre ?? '').trim();
  const nombreCorto = nombre ? nombre.replace(/^ingenier[ií]a\s+/iu, 'Ing. ') : '';
  const codigo = String(carrera?.codigo ?? '').trim();
  const plan = String(carrera?.plan ?? '').trim();
  const codigoPlan = codigo && plan ? `${codigo}-${plan}` : codigo;
  const gabinete = [nombreCorto, codigoPlan].filter(Boolean).join(' ').trim();
  const baseApellido = String(apellidoPaterno || '').trim() || String(apellidos || '').trim().split(/\s+/)[0] || '';
  return {
    gabinete,
    letra_seccion: normalizarInicialApellido(baseApellido),
  };
}

function BloqueGabineteArchivo({ titulo = 'Ubicación en Archivo Físico (Gabinete)', value, onChange, disabled = false }) {
  return (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-4 text-sm dark:border-indigo-800 dark:bg-indigo-950/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-slate-800 dark:text-slate-100">{titulo}</p>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            disabled={disabled}
            checked={Boolean(value.asignar_gabinete)}
            onChange={(e) => onChange({ ...value, asignar_gabinete: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300"
          />
          Guardar ubicación en gabinete ahora
        </label>
      </div>

      {value.asignar_gabinete ? (
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="text-xs">
            <span className="block font-medium text-slate-700 dark:text-slate-200">
              Gabinete sugerido (editable)
            </span>
            <input
              type="text"
              maxLength={100}
              disabled={disabled}
              value={value.gabinete}
              onChange={(e) => onChange({ ...value, gabinete: e.target.value, editadoManual: true })}
              placeholder="Ej. Ing. de Sistemas 187-4"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </label>
          <label className="text-xs">
            <span className="block font-medium text-slate-700 dark:text-slate-200">
              Sección / Letra (Apellido Paterno)
            </span>
            <input
              type="text"
              maxLength={20}
              disabled={disabled}
              value={value.letra_seccion}
              onChange={(e) =>
                onChange({ ...value, letra_seccion: e.target.value.toUpperCase(), editadoManual: true })
              }
              placeholder="Ej. M"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold uppercase"
            />
          </label>
          <label className="text-xs">
            <span className="block font-medium text-slate-700 dark:text-slate-200">
              Gaveta / Carpeta (Opcional)
            </span>
            <input
              type="text"
              maxLength={20}
              disabled={disabled}
              value={value.gaveta}
              onChange={(e) => onChange({ ...value, gaveta: e.target.value, editadoManual: true })}
              placeholder="Automático (ej. C-01)"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs"
            />
          </label>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
          El expediente se creará como <strong>Sin ubicar</strong> para asignarlo después desde Archivo Físico.
        </p>
      )}
    </div>
  );
}

function extraerErrorBackend(error, porDefecto) {
  const data = error?.response?.data;
  if (data?.errors && typeof data.errors === 'object') {
    const lista = Object.values(data.errors).flat().filter(Boolean);
    if (lista.length > 0) return lista.join(' ');
  }
  if (data?.mensaje) return data.mensaje;
  if (data?.message && /[áéíóúñ¿¡]/i.test(data.message)) return data.message;
  return porDefecto;
}

function datosEditables(expediente) {
  const postulante = expediente?.postulante ?? {};

  return {
    nombres: postulante.nombres ?? '',
    apellidos: postulante.apellidos ?? '',
    email: postulante.email ?? '',
    telefono: postulante.telefono ?? '',
    colegio_procedencia: postulante.colegio_procedencia ?? '',
  };
}

function prepararFicha(ficha, datos, expediente = {}) {
  const apellidos = String(datos.apellidos ?? '').trim().split(/\s+/).filter(Boolean);
  const datosPersonales = ficha.datos_personales ?? {};
  const unidadEducativa = ficha.unidad_educativa ?? {};

  return {
    ...ficha,
    carrera: {
      ...ficha.carrera,
      codigo_carrera: ficha.carrera?.codigo_carrera || expediente.carrera?.codigo || '',
      plan_carrera: ficha.carrera?.plan_carrera || expediente.carrera?.plan || '',
      nombre_carrera: ficha.carrera?.nombre_carrera || expediente.carrera?.nombre || '',
    },
    datos_personales: {
      ...datosPersonales,
      nombres: datos.nombres ?? datosPersonales.nombres ?? '',
      apellido_paterno: apellidos[0] ?? '',
      apellido_materno: apellidos.slice(1).join(' '),
      celular: datos.telefono ?? datosPersonales.celular ?? '',
      email: datos.email ?? datosPersonales.email ?? '',
    },
    documento_identidad: {
      ...ficha.documento_identidad,
      ci: datos.ci || expediente.postulante?.ci || ficha.documento_identidad?.ci || '',
    },
    unidad_educativa: {
      ...unidadEducativa,
      nombre_unidad_educativa: datos.colegio_procedencia ?? unidadEducativa.nombre_unidad_educativa ?? '',
    },
  };
}

function urlArchivoDigital(ruta) {
  if (!ruta) return '';
  if (/^https?:\/\//i.test(ruta)) return ruta;
  return STORAGE_BASE_URL + String(ruta).replace(/^\/+/, '');
}

export default function VentanillaRapida() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const ciParam = params.get('ci') ?? '';
  const [ci, setCi] = useState(ciParam);
  const [expediente, setExpediente] = useState(null);
  const [formData, setFormData] = useState(datosEditables(null));
  const [fichaActual, setFichaActual] = useState(() => crearFichaInicial());
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [confirmado, setConfirmado] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const [preregistrosRecientes, setPreregistrosRecientes] = useState([]);
  const [cargandoRecientes, setCargandoRecientes] = useState(true);
  const [busquedaActiva, setBusquedaActiva] = useState(false);
  const [resultadosBusqueda, setResultadosBusqueda] = useState([]);
  const [atendiendoId, setAtendiendoId] = useState('');

  // Registro directo en ventanilla cuando 404
  const [noEncontrado, setNoEncontrado] = useState(false);
  const [mostrarRegistroDirecto, setMostrarRegistroDirecto] = useState(false);
  const [cargandoCatalogo, setCargandoCatalogo] = useState(false);
  const [catalogo, setCatalogo] = useState({ carreras: [], gestiones: [] });
  const [formDirecto, setFormDirecto] = useState(directoInicial);
  const [fichaDirecta, setFichaDirecta] = useState(() => crearFichaInicial());
  const [archivoConfirmar, setArchivoConfirmar] = useState(ARCHIVO_INICIAL);
  const [archivoDirecto, setArchivoDirecto] = useState(ARCHIVO_INICIAL);
  const [guardandoDirecto, setGuardandoDirecto] = useState(false);

  const inicializarArchivoDesdeExpediente = useCallback((exp) => {
    if (!exp) {
      setArchivoConfirmar(ARCHIVO_INICIAL);
      return;
    }
    const u = exp.ubicacion_archivo;
    if (u) {
      setArchivoConfirmar({
        asignar_gabinete: true,
        gabinete: u.gabinete_nombre || u.gabinete || '',
        letra_seccion: u.cajon || '',
        gaveta: u.posicion || '',
        editadoManual: false,
      });
      return;
    }
    const sug = exp.ubicacion_sugerida;
    const local = sugerirGabineteLocal(
      exp.carrera,
      exp.postulante?.apellidos ?? '',
      exp.formulario?.datos_json?.datos_personales?.apellido_paterno ?? ''
    );
    setArchivoConfirmar({
      asignar_gabinete: true,
      gabinete: sug?.gabinete_nombre || local.gabinete,
      letra_seccion: sug?.letra_apellido || local.letra_seccion,
      gaveta: '',
      editadoManual: false,
    });
  }, []);
  const [requisitosDirecto, setRequisitosDirecto] = useState([]);
  const [avisoFisicoDirecto, setAvisoFisicoDirecto] = useState(
    'Todos los requisitos físicos deben entregarse dentro de un folder amarillo en Ventanilla de la FICH.'
  );
  const [cargandoRequisitosDirecto, setCargandoRequisitosDirecto] = useState(false);

  useEffect(() => {
    if (!mostrarRegistroDirecto || !formDirecto.id_carrera) {
      setRequisitosDirecto([]);
      return undefined;
    }

    let activo = true;
    setCargandoRequisitosDirecto(true);
    getRequisitosPorCarrera(formDirecto.id_carrera)
      .then((res) => {
        if (!activo) return;
        setRequisitosDirecto(Array.isArray(res?.requisitos) ? res.requisitos : []);
        if (res?.aviso_fisico) {
          setAvisoFisicoDirecto(res.aviso_fisico);
        }
      })
      .catch(() => {
        if (activo) setRequisitosDirecto([]);
      })
      .finally(() => {
        if (activo) setCargandoRequisitosDirecto(false);
      });

    return () => {
      activo = false;
    };
  }, [mostrarRegistroDirecto, formDirecto.id_carrera]);

  const cargarRecientes = useCallback(async () => {
    setCargandoRecientes(true);
    try {
      const data = await getPreregistrosVentanilla('');
      setPreregistrosRecientes(data.preregistros ?? []);
    } catch (err) {
      console.error('[VentanillaRapida] Error al cargar pre-registros recientes', err);
    } finally {
      setCargandoRecientes(false);
    }
  }, []);

  const atenderPreregistro = useCallback(async (item) => {
    const clave = item?.codigo_expediente || item?.codigo_preregistro || item?.ci;
    if (!clave) return;

    setError('');
    setMensaje('');
    setConfirmado(false);
    setNoEncontrado(false);
    setMostrarRegistroDirecto(false);
    setAtendiendoId(item.id_expediente);
    setCargando(true);
    try {
      const data = await buscarPorCi(clave);
      setExpediente(data);
      setFormData(datosEditables(data));
      setFichaActual(crearFichaInicial(data.postulante, data.formulario?.datos_json));
      inicializarArchivoDesdeExpediente(data);
      setBusquedaActiva(true);
      setResultadosBusqueda([]);
    } catch (err) {
      if (err?.response?.status === 404) {
        setNoEncontrado(true);
      }
      setError(extraerErrorBackend(err, 'No se pudo cargar el expediente seleccionado.'));
    } finally {
      setAtendiendoId('');
      setCargando(false);
    }
  }, [inicializarArchivoDesdeExpediente]);

  useEffect(() => {
    void cargarRecientes();
  }, [cargarRecientes]);

  useEffect(() => {
    const inicial = ciParam.trim();
    if (!inicial) return undefined;

    let activo = true;
    setCargando(true);
    setBusquedaActiva(true);
    buscarPorCi(inicial)
      .then((data) => {
        if (!activo) return;
        setExpediente(data);
        setFormData(datosEditables(data));
        setFichaActual(crearFichaInicial(data.postulante, data.formulario?.datos_json));
        inicializarArchivoDesdeExpediente(data);
      })
      .catch((err) => {
        if (!activo) return;
        if (err?.response?.status === 404) {
          setNoEncontrado(true);
          setError('No se encontró ningún pre-registro con ese dato.');
        } else {
          setError(extraerErrorBackend(err, 'No se pudo buscar el expediente.'));
        }
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [ciParam, inicializarArchivoDesdeExpediente]);

  const limpiarBusqueda = () => {
    setCi('');
    setError('');
    setMensaje('');
    setConfirmado(false);
    setNoEncontrado(false);
    setMostrarRegistroDirecto(false);
    setExpediente(null);
    setFormData(datosEditables(null));
    setArchivoConfirmar(ARCHIVO_INICIAL);
    setArchivoDirecto(ARCHIVO_INICIAL);
    setBusquedaActiva(false);
    setResultadosBusqueda([]);
    void cargarRecientes();
  };

  const cargarOpcionesDirectas = async (terminoCi = '') => {
    const posibleCi = /^(PRE|EXP)-/i.test(terminoCi) ? '' : terminoCi;
    setFormDirecto((actual) => ({
      ...directoInicial,
      ci: posibleCi || actual.ci,
    }));
    setArchivoDirecto(ARCHIVO_INICIAL);
    setFichaDirecta(crearFichaInicial(
      { ci: posibleCi },
      { documento_identidad: { ci: posibleCi } }
    ));
    setMostrarRegistroDirecto(true);

    if (catalogo.carreras.length > 0 && catalogo.gestiones.length > 0) {
      return;
    }

    setCargandoCatalogo(true);
    try {
      const opciones = await getOpcionesVentanilla();
      const carreras = opciones.carreras ?? [];
      const gestiones = opciones.gestiones ?? [];
      setCatalogo({
        carreras,
        gestiones,
      });
      setFormDirecto((actual) => ({
        ...actual,
        id_gestion: actual.id_gestion || gestiones[0]?.id_gestion || '',
      }));
    } catch (err) {
      setError(extraerErrorBackend(err, 'No se pudo cargar el catálogo para registro en ventanilla.'));
    } finally {
      setCargandoCatalogo(false);
    }
  };

  const buscar = async (e) => {
    e?.preventDefault();
    const termino = ci.trim();
    if (!termino) {
      limpiarBusqueda();
      return;
    }

    setError('');
    setMensaje('');
    setConfirmado(false);
    setNoEncontrado(false);
    setMostrarRegistroDirecto(false);
    setExpediente(null);
    setFormData(datosEditables(null));
    setResultadosBusqueda([]);
    setBusquedaActiva(true);

    setCargando(true);
    try {
      const data = await getPreregistrosVentanilla(termino);
      const lista = data.preregistros ?? [];

      if (lista.length === 0) {
        setNoEncontrado(true);
        setError('No se encontró ningún pre-registro con ese dato.');
      } else if (lista.length === 1) {
        await atenderPreregistro(lista[0]);
      } else {
        setResultadosBusqueda(lista);
      }
    } catch (err) {
      setError(extraerErrorBackend(err, 'No se pudo buscar el pre-registro.'));
    } finally {
      setCargando(false);
    }
  };

  const confirmar = async () => {
    if (!expediente?.id_expediente) return;

    setConfirmando(true);
    setError('');
    setMensaje('');
    try {
      const res = await confirmarExpediente({
        id_expediente: expediente.id_expediente,
        ...formData,
        datos_formulario: prepararFicha(fichaActual, formData, expediente),
        asignar_gabinete: Boolean(archivoConfirmar.asignar_gabinete),
        gabinete: archivoConfirmar.gabinete.trim() || null,
        letra_seccion: archivoConfirmar.letra_seccion.trim() || null,
        gaveta: archivoConfirmar.gaveta.trim() || null,
      });
      setExpediente(res.expediente);
      setFormData(datosEditables(res.expediente));
      setFichaActual(crearFichaInicial(res.expediente.postulante, res.expediente.formulario?.datos_json));
      inicializarArchivoDesdeExpediente(res.expediente);
      setConfirmado(true);
      const etiquetaUbicacion = res.ubicacion_archivo?.etiqueta
        ? ` · Ubicado en ${res.ubicacion_archivo.etiqueta} (${res.ubicacion_archivo.posicion})`
        : '';
      setMensaje(`Expediente registrado correctamente. Código: ${res.expediente.codigo_expediente}${etiquetaUbicacion}`);
      void cargarRecientes();
    } catch (err) {
      setError(extraerErrorBackend(err, 'No se pudo confirmar el expediente.'));
    } finally {
      setConfirmando(false);
    }
  };

  const registrarDirectoEnVentanilla = async (evento) => {
    evento.preventDefault();
    setError('');
    setMensaje('');

    const correo = formDirecto.email.trim();
    if (correo && !correo.toLowerCase().endsWith('@gmail.com')) {
      setError('El correo electrónico debe pertenecer a @gmail.com.');
      return;
    }

    setGuardandoDirecto(true);
    try {
      const datosFormulario = prepararFicha(fichaDirecta, formDirecto, {
        carrera: catalogo.carreras.find((item) => item.id_carrera === formDirecto.id_carrera),
      });
      const res = await confirmarExpediente({
        ci: formDirecto.ci.trim(),
        nombres: datosFormulario.datos_personales.nombres || formDirecto.nombres.trim(),
        apellidos: [
          datosFormulario.datos_personales.apellido_paterno,
          datosFormulario.datos_personales.apellido_materno,
        ].filter(Boolean).join(' ').trim() || formDirecto.apellidos.trim(),
        email: correo || null,
        telefono: formDirecto.telefono.trim() || null,
        colegio_procedencia: formDirecto.colegio_procedencia.trim() || null,
        id_carrera: formDirecto.id_carrera,
        id_gestion: formDirecto.id_gestion,
        datos_formulario: datosFormulario,
        asignar_gabinete: Boolean(archivoDirecto.asignar_gabinete),
        gabinete: archivoDirecto.gabinete.trim() || null,
        letra_seccion: archivoDirecto.letra_seccion.trim() || null,
        gaveta: archivoDirecto.gaveta.trim() || null,
      });

      setExpediente(res.expediente);
      setFormData(datosEditables(res.expediente));
      setFichaActual(crearFichaInicial(res.expediente.postulante, res.expediente.formulario?.datos_json));
      inicializarArchivoDesdeExpediente(res.expediente);
      setConfirmado(true);
      setNoEncontrado(false);
      setMostrarRegistroDirecto(false);
      setBusquedaActiva(true);
      setResultadosBusqueda([]);
      setFormDirecto(directoInicial);
      setArchivoDirecto(ARCHIVO_INICIAL);
      const etiquetaUbicacion = res.ubicacion_archivo?.etiqueta
        ? ` · Ubicado en ${res.ubicacion_archivo.etiqueta} (${res.ubicacion_archivo.posicion})`
        : '';
      setMensaje(
        `Postulante y expediente registrados directamente en ventanilla. Código: ${res.expediente.codigo_expediente}${etiquetaUbicacion}`
      );
      void cargarRecientes();
    } catch (err) {
      setError(extraerErrorBackend(err, 'No se pudo registrar el expediente en ventanilla.'));
    } finally {
      setGuardandoDirecto(false);
    }
  };

  const irARevisionDocumentos = () => {
    navigate(`/admin/revision-documentos?expediente=${encodeURIComponent(expediente.id_expediente)}`, {
      state: { id_expediente: expediente.id_expediente },
    });
  };

  const actualizarCampo = (campo, valor) => {
    setFormData((actual) => {
      const siguiente = { ...actual, [campo]: valor };
      if (campo === 'apellidos') {
        const sug = sugerirGabineteLocal(expediente?.carrera, valor, fichaActual?.datos_personales?.apellido_paterno);
        setArchivoConfirmar((prev) =>
          prev.editadoManual ? prev : { ...prev, letra_seccion: sug.letra_seccion || prev.letra_seccion }
        );
      }
      return siguiente;
    });
  };

  const actualizarFichaActual = (ficha) => {
    setFichaActual(ficha);
    const apellidosTexto = [
      ficha.datos_personales.apellido_paterno,
      ficha.datos_personales.apellido_materno,
    ].filter(Boolean).join(' ').trim();
    setFormData((actual) => ({
      ...actual,
      nombres: ficha.datos_personales.nombres ?? '',
      apellidos: apellidosTexto,
      email: ficha.datos_personales.email ?? '',
      telefono: ficha.datos_personales.celular ?? '',
      colegio_procedencia: ficha.unidad_educativa.nombre_unidad_educativa ?? '',
    }));
    const sug = sugerirGabineteLocal(expediente?.carrera, apellidosTexto, ficha.datos_personales.apellido_paterno);
    setArchivoConfirmar((prev) =>
      prev.editadoManual ? prev : { ...prev, letra_seccion: sug.letra_seccion || prev.letra_seccion }
    );
  };

  const actualizarFichaDirecta = (ficha) => {
    setFichaDirecta(ficha);
    const apellidosTexto = [
      ficha.datos_personales.apellido_paterno,
      ficha.datos_personales.apellido_materno,
    ].filter(Boolean).join(' ').trim();
    setFormDirecto((actual) => ({
      ...actual,
      ci: ficha.documento_identidad.ci ?? '',
      nombres: ficha.datos_personales.nombres ?? '',
      apellidos: apellidosTexto,
      email: ficha.datos_personales.email ?? '',
      telefono: ficha.datos_personales.celular ?? '',
      colegio_procedencia: ficha.unidad_educativa.nombre_unidad_educativa ?? '',
    }));
    const carreraSel = catalogo.carreras.find((c) => c.id_carrera === formDirecto.id_carrera);
    const sug = sugerirGabineteLocal(carreraSel, apellidosTexto, ficha.datos_personales.apellido_paterno);
    setArchivoDirecto((prev) =>
      prev.editadoManual ? prev : { ...prev, letra_seccion: sug.letra_seccion || prev.letra_seccion }
    );
  };

  const campoClass = 'mt-1 w-full min-w-0 rounded-md border border-slate-300 px-3 py-2 text-sm';
  const documentos = Array.isArray(expediente?.documentos) ? expediente.documentos : [];
  const totalDigitales = documentos.filter((doc) => Boolean(doc.archivo_digital)).length;
  const cerrado = expediente?.estado === 'LISTO_REGISTRO';

  const urlComprobanteQr = expediente
    ? expediente.codigo_preregistro && expediente.postulante?.ci
      ? urlComprobantePublico(expediente.codigo_preregistro, expediente.postulante.ci)
      : urlConToken(`/expedientes/${expediente.id_expediente}/pdf`)
    : '';

  return (
    <div className="flex-1 bg-slate-100 flex">
      <Sidebar />
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <div className="max-w-5xl rounded-xl bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Ventanilla Rápida</h1>
              <p className="mt-1 text-sm text-slate-500">
                Busque un pre-registro por C.I. o código, o registre directamente en ventanilla.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError('');
                setMensaje('');
                setExpediente(null);
                cargarOpcionesDirectas(ci.trim());
              }}
              className="min-h-11 w-full rounded-md border border-blue-600 px-4 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50 sm:w-auto"
            >
              Registro Directo en Ventanilla
            </button>
          </div>

          <form onSubmit={buscar} className="mb-6 flex flex-col gap-3 sm:flex-row">
            <input
              className="w-full min-w-0 flex-1 border border-slate-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Buscar por C.I., código PRE-/EXP- o nombre del postulante"
              value={ci}
              onChange={(e) => {
                const valor = e.target.value;
                setCi(valor);
                if (valor.trim() === '' && busquedaActiva && !expediente && !mostrarRegistroDirecto) {
                  limpiarBusqueda();
                }
              }}
            />
            <button
              type="submit"
              disabled={cargando}
              className="w-full min-h-11 rounded-md bg-blue-600 px-5 py-2 text-white hover:bg-blue-700 disabled:opacity-60 sm:w-auto"
            >
              {cargando ? 'Buscando...' : 'Buscar'}
            </button>
            {(busquedaActiva || expediente || mostrarRegistroDirecto) && (
              <button
                type="button"
                onClick={limpiarBusqueda}
                className="w-full min-h-11 rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 sm:w-auto"
              >
                Limpiar búsqueda / Ver últimos 10
              </button>
            )}
          </form>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              <p>{error}</p>
              {noEncontrado && !mostrarRegistroDirecto && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => cargarOpcionesDirectas(ci.trim())}
                    className="inline-flex min-h-10 items-center rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Registrar Postulante y Expediente Directo en Ventanilla
                  </button>
                </div>
              )}
            </div>
          )}

          {mensaje && (
            <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
              {mensaje}
            </div>
          )}

          {!expediente && !mostrarRegistroDirecto && (!busquedaActiva || resultadosBusqueda.length > 0) && (() => {
            const listaTabla = busquedaActiva ? resultadosBusqueda : preregistrosRecientes;
            const tituloTabla = busquedaActiva
              ? `Resultados de búsqueda (${resultadosBusqueda.length})`
              : 'Últimos 10 Pre-Registros (Web y Ventanilla)';

            return (
              <section className="mb-6 rounded-xl border border-slate-200 bg-white shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                  <h2 className="text-base font-bold text-slate-800">{tituloTabla}</h2>
                  {!busquedaActiva && (
                    <span className="text-xs text-slate-500">
                      Ordenados del más reciente al más antiguo
                    </span>
                  )}
                </div>

                {!busquedaActiva && cargandoRecientes ? (
                  <p className="p-5 text-sm text-slate-500">Cargando últimos pre-registros…</p>
                ) : listaTabla.length === 0 ? (
                  <p className="p-5 text-sm text-slate-500">
                    No hay pre-registros registrados todavía.
                  </p>
                ) : (
                  <>
                    <div className="space-y-3 p-3.5 md:hidden">
                      {listaTabla.map((item) => {
                        const esVentanilla = item.origen === 'VENTANILLA' || item.canal === 'VENTANILLA';
                        return (
                          <article
                            key={item.id_expediente}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm shadow-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                              <span translate="no" className="notranslate font-mono text-xs font-bold text-blue-700">
                                {item.codigo_visible || '—'}
                              </span>
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  esVentanilla
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {esVentanilla ? 'Ventanilla' : 'Web'}
                              </span>
                            </div>

                            <dl className="mt-2.5 space-y-1.5 text-xs">
                              <div>
                                <dt className="font-semibold uppercase tracking-wide text-slate-500">Postulante</dt>
                                <dd className="break-words text-sm font-semibold text-slate-800">
                                  {item.nombre_completo}
                                </dd>
                              </div>
                              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                                <div>
                                  <dt className="font-semibold uppercase tracking-wide text-slate-500">C.I.</dt>
                                  <dd translate="no" className="notranslate font-mono text-slate-700">{item.ci}</dd>
                                </div>
                                <div>
                                  <dt className="font-semibold uppercase tracking-wide text-slate-500">Fecha / Hora</dt>
                                  <dd translate="no" className="notranslate text-slate-600">{item.fecha_registro}</dd>
                                </div>
                              </div>
                              <div>
                                <dt className="font-semibold uppercase tracking-wide text-slate-500">Carrera</dt>
                                <dd className="break-words text-slate-600">
                                  {item.carrera?.etiqueta || item.carrera?.nombre || '—'}
                                </dd>
                              </div>
                            </dl>

                            <div className="mt-3 border-t border-slate-200 pt-2.5">
                              <button
                                type="button"
                                disabled={cargando || atendiendoId === item.id_expediente}
                                onClick={() => atenderPreregistro(item)}
                                className="min-h-10 w-full rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                {atendiendoId === item.id_expediente
                                  ? 'Abriendo…'
                                  : 'Atender / Recibir Carpeta'}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    <div className="hidden w-full overflow-x-auto rounded-xl md:block">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="whitespace-nowrap px-4 py-3">Código</th>
                            <th className="whitespace-nowrap px-4 py-3">C.I.</th>
                            <th className="px-4 py-3">Postulante</th>
                            <th className="px-4 py-3">Carrera</th>
                            <th className="whitespace-nowrap px-4 py-3">Origen</th>
                            <th className="whitespace-nowrap px-4 py-3">Fecha / Hora</th>
                            <th className="whitespace-nowrap px-4 py-3">Acción</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {listaTabla.map((item) => {
                            const esVentanilla = item.origen === 'VENTANILLA' || item.canal === 'VENTANILLA';
                            return (
                              <tr key={item.id_expediente} className="hover:bg-slate-50">
                                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                                  <span translate="no" className="notranslate">
                                    {item.codigo_visible || '—'}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                                  <span translate="no" className="notranslate">{item.ci}</span>
                                </td>
                                <td className="break-words px-4 py-3 font-medium text-slate-800">
                                  {item.nombre_completo}
                                </td>
                                <td className="break-words px-4 py-3 text-xs text-slate-600">
                                  {item.carrera?.etiqueta || item.carrera?.nombre || '—'}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <span
                                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                      esVentanilla
                                        ? 'bg-indigo-100 text-indigo-800'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                  >
                                    {esVentanilla ? 'Ventanilla' : 'Web'}
                                  </span>
                                </td>
                                <td translate="no" className="notranslate whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                                  {item.fecha_registro}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3">
                                  <button
                                    type="button"
                                    disabled={cargando || atendiendoId === item.id_expediente}
                                    onClick={() => atenderPreregistro(item)}
                                    className="min-h-10 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                  >
                                    {atendiendoId === item.id_expediente
                                      ? 'Abriendo…'
                                      : 'Atender / Recibir Carpeta'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>
            );
          })()}

          {mostrarRegistroDirecto && (
            <section className="mb-6 rounded-xl border border-blue-200 bg-slate-50 p-3.5 sm:p-5">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    Registrar Postulante y Expediente Directo en Ventanilla
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Se creará el expediente con origen <strong>VENTANILLA</strong> y estado inicial{' '}
                    <strong>PRE_REGISTRADO</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMostrarRegistroDirecto(false)}
                  className="rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-slate-200"
                  aria-label="Cerrar formulario directo"
                >
                  ✕
                </button>
              </div>

              {cargandoCatalogo ? (
                <p className="text-sm text-slate-500">Cargando catálogo académico…</p>
              ) : (
                <form onSubmit={registrarDirectoEnVentanilla} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <label className="text-sm">
                    <span className="block text-slate-700">C.I. *</span>
                    <input
                      required
                      className={campoClass}
                      value={formDirecto.ci}
                      onChange={(e) => setFormDirecto((a) => ({ ...a, ci: e.target.value }))}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="block text-slate-700">Nombres *</span>
                    <input
                      required
                      className={campoClass}
                      value={formDirecto.nombres}
                      onChange={(e) => setFormDirecto((a) => ({ ...a, nombres: e.target.value }))}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="block text-slate-700">Apellidos *</span>
                    <input
                      required
                      className={campoClass}
                      value={formDirecto.apellidos}
                      onChange={(e) => setFormDirecto((a) => ({ ...a, apellidos: e.target.value }))}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="block text-slate-700">Correo electrónico (@gmail.com)</span>
                    <input
                      type="email"
                      className={campoClass}
                      value={formDirecto.email}
                      onChange={(e) => setFormDirecto((a) => ({ ...a, email: e.target.value }))}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="block text-slate-700">Teléfono</span>
                    <input
                      className={campoClass}
                      value={formDirecto.telefono}
                      onChange={(e) => setFormDirecto((a) => ({ ...a, telefono: e.target.value }))}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="block text-slate-700">Colegio de procedencia</span>
                    <input
                      className={campoClass}
                      value={formDirecto.colegio_procedencia}
                      onChange={(e) =>
                        setFormDirecto((a) => ({ ...a, colegio_procedencia: e.target.value }))
                      }
                    />
                  </label>
                  <label className="text-sm">
                    <span className="block text-slate-700">Carrera *</span>
                    <select
                      required
                      className={campoClass}
                      value={formDirecto.id_carrera}
                      onChange={(e) => {
                        const idCarrera = e.target.value;
                        const carreraSel = catalogo.carreras.find((c) => c.id_carrera === idCarrera);
                        const requiereAnual = String(carreraSel?.tipo ?? 'SEMESTRAL').toUpperCase() === 'ANUAL';
                        const gestionSugerida =
                          catalogo.gestiones.find(
                            (g) =>
                              String(g.tipo ?? 'SEMESTRAL').toUpperCase() ===
                              (requiereAnual ? 'ANUAL' : 'SEMESTRAL')
                          ) || catalogo.gestiones[0];
                        setFormDirecto((a) => ({
                          ...a,
                          id_carrera: idCarrera,
                          id_gestion: gestionSugerida?.id_gestion ?? a.id_gestion,
                        }));
                        const sug = sugerirGabineteLocal(
                          carreraSel,
                          formDirecto.apellidos,
                          fichaDirecta?.datos_personales?.apellido_paterno
                        );
                        setArchivoDirecto((prev) =>
                          prev.editadoManual
                            ? prev
                            : {
                                ...prev,
                                gabinete: sug.gabinete,
                                letra_seccion: sug.letra_seccion || prev.letra_seccion,
                              }
                        );
                        setFichaDirecta((actual) => ({
                          ...actual,
                          carrera: {
                            ...actual.carrera,
                            codigo_carrera: carreraSel?.codigo ?? '',
                            plan_carrera: carreraSel?.plan ?? '',
                            nombre_carrera: carreraSel?.nombre ?? '',
                            lugar_provincia_estudiar: actual.carrera?.lugar_provincia_estudiar || 'Camiri',
                          },
                        }));
                      }}
                    >
                      <option value="">Seleccione una carrera</option>
                      {catalogo.carreras.map((c) => (
                        <option key={c.id_carrera} value={c.id_carrera}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm">
                    <span className="block text-slate-700">Gestión *</span>
                    <select
                      required
                      className={campoClass}
                      value={formDirecto.id_gestion}
                      onChange={(e) => setFormDirecto((a) => ({ ...a, id_gestion: e.target.value }))}
                    >
                      <option value="">Seleccione una gestión</option>
                      {catalogo.gestiones.map((g) => (
                        <option key={g.id_gestion} value={g.id_gestion}>
                          {g.nombre}{g.tipo ? ` (${g.tipo === 'ANUAL' ? 'Anual' : 'Semestral'})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="md:col-span-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-900">
                    <span className="font-semibold">Trámite oficial:</span> Trámite Oficial de Ingreso Libre
                  </div>

                  {formDirecto.id_carrera && (
                    <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm">
                      <p className="font-semibold text-slate-800">
                        Requisitos documentales exigidos para esta carrera
                      </p>
                      <p className="mt-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-950">
                        {avisoFisicoDirecto}
                      </p>
                      {cargandoRequisitosDirecto ? (
                        <p className="mt-2 text-xs text-slate-500">Cargando requisitos de la carrera…</p>
                      ) : requisitosDirecto.length === 0 ? (
                        <p className="mt-2 text-xs text-slate-500">No hay requisitos configurados para esta carrera.</p>
                      ) : (
                        <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {requisitosDirecto.map((req) => (
                            <li
                              key={req.id_requisito}
                              className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <span className="font-medium text-slate-800">{req.nombre}</span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  req.obligatorio
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {req.obligatorio ? 'Obligatorio' : 'Opcional'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="md:col-span-2">
                    <FichaPostulanteForm value={fichaDirecta} onChange={actualizarFichaDirecta} />
                  </div>

                  <div className="md:col-span-2">
                    <BloqueGabineteArchivo
                      value={archivoDirecto}
                      onChange={setArchivoDirecto}
                      disabled={guardandoDirecto}
                    />
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:justify-end md:col-span-2">
                    <button
                      type="button"
                      onClick={() => setMostrarRegistroDirecto(false)}
                      className="min-h-11 rounded-md border-2 border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoDirecto}
                      className="min-h-11 rounded-md bg-green-600 px-5 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                    >
                      {guardandoDirecto ? 'Registrando…' : 'Confirmar Entrega de Carpeta y Crear Expediente'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {expediente && (
            <div className="space-y-5 rounded-lg border bg-slate-50 p-3.5 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-slate-800">Datos del postulante y expediente</h2>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
                  <a
                    href={urlConToken(`/expedientes/${expediente.id_expediente}/pdf`)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-10 w-full items-center justify-center rounded-md bg-emerald-600 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-emerald-700 sm:w-auto"
                  >
                    Imprimir / Descargar Resumen QR (PDF)
                  </a>
                  {expediente.codigo_preregistro && expediente.postulante?.ci && (
                    <a
                      href={urlComprobanteQr}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-10 w-full items-center justify-center rounded-md border border-emerald-600 bg-white px-3 py-2 text-center text-xs font-semibold text-emerald-700 hover:bg-emerald-50 sm:w-auto"
                    >
                      Comprobante Pre-Registro QR
                    </a>
                  )}
                  <a
                    href={urlConToken(`/expedientes/${expediente.id_expediente}/ficha-pdf`)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-10 w-full items-center justify-center rounded-md border border-blue-600 bg-white px-3 py-2 text-center text-xs font-semibold text-blue-700 hover:bg-blue-50 sm:w-auto"
                  >
                    Descargar Ficha Oficial UAGRM (PDF para Folder)
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <p className="text-sm">
                  <span className="font-medium">C.I.:</span>{' '}
                  <span translate="no" className="notranslate">{expediente.postulante?.ci}</span>
                </p>
                <p className="text-sm">
                  <span className="font-medium">Origen:</span>{' '}
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    {expediente.origen || '—'}
                  </span>
                </p>
                <label className="text-sm">
                  <span className="block text-slate-600">Nombres *</span>
                  <input
                    required
                    disabled={cerrado}
                    className={campoClass}
                    value={formData.nombres}
                    onChange={(evento) => actualizarCampo('nombres', evento.target.value)}
                  />
                </label>
                <label className="text-sm">
                  <span className="block text-slate-600">Apellidos *</span>
                  <input
                    required
                    disabled={cerrado}
                    className={campoClass}
                    value={formData.apellidos}
                    onChange={(evento) => actualizarCampo('apellidos', evento.target.value)}
                  />
                </label>
                <label className="text-sm">
                  <span className="block text-slate-600">Correo electrónico</span>
                  <input
                    type="email"
                    disabled={cerrado}
                    className={campoClass}
                    value={formData.email}
                    onChange={(evento) => actualizarCampo('email', evento.target.value)}
                  />
                </label>
                <label className="text-sm">
                  <span className="block text-slate-600">Teléfono</span>
                  <input
                    disabled={cerrado}
                    className={campoClass}
                    value={formData.telefono}
                    onChange={(evento) => actualizarCampo('telefono', evento.target.value)}
                  />
                </label>
                <label className="text-sm md:col-span-2">
                  <span className="block text-slate-600">Colegio de procedencia</span>
                  <input
                    disabled={cerrado}
                    className={campoClass}
                    value={formData.colegio_procedencia}
                    onChange={(evento) => actualizarCampo('colegio_procedencia', evento.target.value)}
                  />
                </label>
                <div className="md:col-span-2">
                  <FichaPostulanteForm
                    value={fichaActual}
                    onChange={actualizarFichaActual}
                    disabled={cerrado}
                  />
                </div>
                <p className="text-sm">
                  <span className="font-medium">Carrera:</span> {expediente.carrera?.nombre}
                </p>
                <p className="text-sm">
                  <span className="font-medium">Gestión:</span> {expediente.gestion?.nombre}
                </p>
                <p className="text-sm">
                  <span className="font-medium">Tipo trámite:</span> Trámite Oficial de Ingreso Libre
                </p>
                <p className="text-sm">
                  <span className="font-medium">Estado:</span>{' '}
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">
                    {expediente.estado}
                  </span>
                </p>
                <p className="text-sm">
                  <span className="font-medium">Formulario:</span>{' '}
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {expediente.formulario?.estado || 'PENDIENTE'}
                  </span>
                </p>
                <p className="text-sm">
                  <span className="font-medium">Código pre-registro:</span>{' '}
                  <span translate="no" className="notranslate">{expediente.codigo_preregistro || '—'}</span>
                </p>
              </div>

              {expediente.codigo_expediente && (
                <div className="rounded-md border border-green-200 bg-green-50 p-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-green-700">
                    Código de expediente
                  </span>
                  <p translate="no" className="notranslate mt-1 break-all font-mono text-xl font-bold text-green-800">
                    {expediente.codigo_expediente}
                  </p>
                  {expediente.ubicacion_archivo && (
                    <p className="mt-1.5 inline-flex flex-wrap items-center gap-1.5 break-words rounded bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">
                      <span>Archivo Físico asignado:</span>
                      <span translate="no" className="notranslate break-words">
                        {expediente.ubicacion_archivo.etiqueta} ({expediente.ubicacion_archivo.posicion})
                      </span>
                    </p>
                  )}
                </div>
              )}

              {/* Lista de requisitos y archivos digitales subidos */}
              <div className="rounded-lg border border-slate-200 bg-white p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-800">
                    Requisitos del expediente y carga digital
                  </h3>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
                    {totalDigitales} de {documentos.length} con archivo digital
                  </span>
                </div>

                <div
                  role="note"
                  className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-950"
                >
                  <strong>Importante:</strong> Todos estos requisitos físicos deben entregarse ordenados dentro de un <strong>folder amarillo</strong> en Ventanilla de la FICH junto con tu código de Pre-Registro.
                </div>

                {documentos.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No hay requisitos asociados a este expediente.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {documentos.map((doc) => {
                      const nombreReq =
                        doc.nombre_requisito_historico ||
                        doc.nombre_requisito_snapshot ||
                        doc.requisito?.nombre ||
                        'Documento';
                      const obligatorio =
                        doc.obligatorio_requisito_historico ??
                        doc.obligatorio_snapshot ??
                        doc.requisito?.obligatorio ??
                        false;
                      const tieneDigital = Boolean(doc.archivo_digital);

                      return (
                        <li
                          key={doc.id_documento}
                          className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="break-words font-medium text-slate-800">{nombreReq}</span>
                            <span
                              className={`ml-2 rounded px-1.5 py-0.5 text-[11px] ${
                                obligatorio
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {obligatorio ? 'Obligatorio' : 'Opcional'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {tieneDigital ? (
                              <>
                                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
                                  Digital subido
                                </span>
                                <a
                                  href={urlArchivoDigital(doc.archivo_digital)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                                >
                                  Ver / Descargar
                                </a>
                              </>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
                                Sin archivo digital
                              </span>
                            )}

                            <span
                              className={`rounded px-2 py-0.5 text-xs font-semibold ${
                                ESTADO_DOC_CLASE[doc.estado] ?? 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {doc.estado}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {!cerrado && (
                <BloqueGabineteArchivo
                  value={archivoConfirmar}
                  onChange={setArchivoConfirmar}
                  disabled={confirmando}
                />
              )}

              <div className="flex flex-wrap gap-3 pt-1">
                {!cerrado && !confirmado && (
                  <button
                    type="button"
                    onClick={confirmar}
                    disabled={confirmando}
                    className="w-full min-h-11 rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60 sm:w-auto"
                  >
                    {confirmando ? 'Guardando...' : 'Confirmar Entrega de Carpeta y Crear Expediente'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={irARevisionDocumentos}
                  className="w-full min-h-11 rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 sm:w-auto"
                >
                  Ir a Revisión de Documentos
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
