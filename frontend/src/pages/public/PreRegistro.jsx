import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  getCarreras,
  getGestiones,
  getRequisitosPorCarrera,
} from '../../services/catalogoService';
import FichaPostulanteForm, {
  crearFichaInicial,
  SECCIONES_FICHA,
} from '../../components/formularios/FichaPostulanteForm';
import {
  registrarPreregistro,
  urlComprobantePublico,
  urlFichaPublica,
} from '../../services/preregistroService';
import SelectorArchivoDoble from '../../components/formularios/SelectorArchivoDoble';
import { prepararArchivoSubida } from '../../utils/archivoSubida';

const TAMANO_MAXIMO = 2 * 1024 * 1024;
const TITULO_REQUISITOS = 'Subida de Requisitos Digitales y Confirmación Final';

function extraerError(error, porDefecto) {
  const data = error?.response?.data;
  if (data?.errors && typeof data.errors === 'object') {
    const errores = Object.values(data.errors).flat().filter(Boolean);
    if (errores.length > 0) return errores.join(' ');
  }
  return data?.mensaje || porDefecto;
}

function esGestionAnual(gestion) {
  const tipo = String(gestion?.tipo ?? '').trim().toUpperCase();
  if (tipo === 'ANUAL') return true;
  if (tipo === 'SEMESTRAL') return false;

  const nombre = String(gestion?.nombre ?? '').trim();
  if (nombre) {
    if (/anual/i.test(nombre)) return true;
    if (!nombre.includes('/')) return true;
  }
  if (gestion?.fecha_inicio && gestion?.fecha_fin) {
    const inicio = new Date(gestion.fecha_inicio);
    const fin = new Date(gestion.fecha_fin);
    if (!Number.isNaN(inicio.getTime()) && !Number.isNaN(fin.getTime())) {
      return (fin - inicio) / 86400000 >= 300;
    }
  }
  return false;
}

function seleccionarGestionParaCarrera(listaGestiones, carrera) {
  if (!Array.isArray(listaGestiones) || listaGestiones.length === 0) return null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const filtrarVigentesHoy = (lista) => {
    const vigentes = lista.filter((g) => {
      const ini = g.fecha_inicio ? new Date(g.fecha_inicio) : null;
      const fin = g.fecha_fin ? new Date(g.fecha_fin) : null;
      const iniOk = !ini || Number.isNaN(ini.getTime()) || ini <= hoy;
      const finOk = !fin || Number.isNaN(fin.getTime()) || fin >= hoy;
      return iniOk && finOk;
    });
    return vigentes.length > 0 ? vigentes : lista;
  };

  const requiereAnual = String(carrera?.tipo ?? 'SEMESTRAL').toUpperCase() === 'ANUAL';
  const delMismoTipo = listaGestiones.filter((g) => esGestionAnual(g) === requiereAnual);

  if (delMismoTipo.length > 0) {
    return filtrarVigentesHoy(delMismoTipo)[0];
  }

  const candidatas = filtrarVigentesHoy(listaGestiones);

  if (requiereAnual) {
    return (
      candidatas.find((g) => /^(1|I)\s*\//i.test(String(g.nombre ?? '').trim())) ??
      candidatas[0]
    );
  }

  return candidatas[0];
}

function parsearPeriodoGestion(gestion) {
  if (!gestion) return { semestre: '', anio: '' };
  const nombre = String(gestion.nombre ?? '').trim();
  if (nombre.includes('/')) {
    const [sem, anio] = nombre.split('/', 2);
    const semestreTexto = (sem ?? '').trim().toUpperCase();
    const semestre = /^[IVX]+$/i.test(semestreTexto)
      ? (semestreTexto === 'I' ? 1 : semestreTexto === 'II' ? 2 : 0)
      : Number.parseInt(semestreTexto, 10);
    const anioNumero = Number.parseInt((anio ?? '').trim(), 10);
    return {
      semestre: Number.isInteger(semestre) && semestre > 0 ? semestre : '',
      anio: Number.isInteger(anioNumero) ? anioNumero : '',
    };
  }
  const matchAnio = nombre.match(/\b(20\d{2})\b/);
  if (matchAnio) {
    return {
      semestre: 1,
      anio: Number.parseInt(matchAnio[1], 10),
    };
  }
  if (gestion.fecha_inicio) {
    const fecha = new Date(gestion.fecha_inicio);
    if (!Number.isNaN(fecha.getTime())) {
      return {
        semestre: 1,
        anio: fecha.getFullYear(),
      };
    }
  }
  return { semestre: '', anio: '' };
}

export default function PreRegistro() {
  const [searchParams] = useSearchParams();
  const carreraSeleccionada = searchParams.get('carrera') || '';
  const [paso, setPaso] = useState(1);
  const [carreras, setCarreras] = useState([]);
  const [gestiones, setGestiones] = useState([]);
  const [requisitosCarrera, setRequisitosCarrera] = useState([]);
  const [avisoFisico, setAvisoFisico] = useState(
    'Todos los requisitos físicos deben entregarse dentro de un folder amarillo en Ventanilla de la FICH.'
  );
  const [cargandoRequisitos, setCargandoRequisitos] = useState(false);
  const [error, setError] = useState('');
  const [cargandoCatalogo, setCargandoCatalogo] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [optimizando, setOptimizando] = useState('');
  const [resultado, setResultado] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const [archivos, setArchivos] = useState({});
  const [datosFormulario, setDatosFormulario] = useState(() => crearFichaInicial());
  const [form, setForm] = useState({
    ci: '',
    nombres: '',
    apellidos: '',
    email: '',
    telefono: '',
    colegio_procedencia: '',
    id_carrera: carreraSeleccionada,
    id_gestion: '',
  });

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const [carrerasData, gestionesData] = await Promise.all([
          getCarreras(),
          getGestiones(),
        ]);
        if (!activo) return;
        const listaCarreras = carrerasData ?? [];
        const listaGestiones = (gestionesData ?? []).filter((gestion) => gestion.activa);
        const carrera = listaCarreras.find((item) => item.id_carrera === carreraSeleccionada);
        const gestionActiva = seleccionarGestionParaCarrera(listaGestiones, carrera);
        setCarreras(listaCarreras);
        setGestiones(listaGestiones);
        setForm((actual) => ({
          ...actual,
          id_carrera: carrera?.id_carrera ?? '',
          id_gestion: gestionActiva?.id_gestion ?? '',
        }));
        if (carrera) {
          setDatosFormulario((actual) => ({
            ...actual,
            carrera: {
              ...actual.carrera,
              codigo_carrera: carrera.codigo ?? '',
              plan_carrera: carrera.plan ?? '',
              nombre_carrera: carrera.nombre ?? '',
              lugar_provincia_estudiar: 'Camiri',
            },
          }));
        }
      } catch (errorCarga) {
        if (activo) setError(extraerError(errorCarga, 'No se pudieron cargar los catálogos académicos.'));
      } finally {
        if (activo) setCargandoCatalogo(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, [carreraSeleccionada]);

  useEffect(() => {
    if (!form.id_carrera) {
      setRequisitosCarrera([]);
      return undefined;
    }

    let activo = true;
    setCargandoRequisitos(true);
    getRequisitosPorCarrera(form.id_carrera)
      .then((res) => {
        if (!activo) return;
        setRequisitosCarrera(Array.isArray(res?.requisitos) ? res.requisitos : []);
        if (res?.aviso_fisico) {
          setAvisoFisico(res.aviso_fisico);
        }
      })
      .catch(() => {
        if (!activo) return;
        setRequisitosCarrera([]);
      })
      .finally(() => {
        if (activo) setCargandoRequisitos(false);
      });

    return () => {
      activo = false;
    };
  }, [form.id_carrera]);

  const carreraActual = carreras.find((carrera) => carrera.id_carrera === form.id_carrera);
  const gestionActual = gestiones.find((gestion) => gestion.id_gestion === form.id_gestion);
  const esMedicina = Boolean(
    carreraActual &&
      (String(carreraActual.codigo ?? '').trim() === '129' ||
        /medicina/i.test(carreraActual.nombre ?? ''))
  );
  const requisitos = useMemo(() => {
    if (Array.isArray(requisitosCarrera) && requisitosCarrera.length > 0) {
      return requisitosCarrera.filter((requisito) => requisito.activo !== false);
    }
    const listaCarrera = carreraActual?.requisitos;
    if (Array.isArray(listaCarrera) && listaCarrera.length > 0) {
      return listaCarrera.filter((requisito) => requisito.activo !== false);
    }
    return [];
  }, [requisitosCarrera, carreraActual]);
  const requisitosObligatoriosFaltantes = requisitos
    .filter((requisito) => requisito.obligatorio && !archivos[requisito.id_requisito])
    .map((requisito) => requisito.nombre);
  const titulospasos = [...SECCIONES_FICHA, TITULO_REQUISITOS];
  const carreraPreseleccionada = Boolean(
    carreraSeleccionada && carreras.some((carrera) => carrera.id_carrera === carreraSeleccionada)
  );
  const nombreSeccion = paso === 7 ? TITULO_REQUISITOS : SECCIONES_FICHA[paso - 1];

  const cambiarFicha = (siguiente) => {
    setDatosFormulario(siguiente);
    const persona = siguiente.datos_personales;
    const identidad = siguiente.documento_identidad;
    const apellidos = [persona.apellido_paterno, persona.apellido_materno].filter(Boolean).join(' ').trim();
    setForm((actual) => ({
      ...actual,
      ci: identidad.ci ?? actual.ci,
      nombres: persona.nombres ?? actual.nombres,
      apellidos: apellidos || actual.apellidos,
      email: persona.email ?? actual.email,
      telefono: persona.celular ?? actual.telefono,
      colegio_procedencia: siguiente.unidad_educativa.nombre_unidad_educativa ?? actual.colegio_procedencia,
    }));
  };

  const cambiarCarrera = (idCarrera) => {
    const carrera = carreras.find((item) => item.id_carrera === idCarrera);
    const gestionRecomendada = seleccionarGestionParaCarrera(gestiones, carrera);
    setArchivos({});
    setForm((actual) => ({
      ...actual,
      id_carrera: idCarrera,
      id_gestion: gestionRecomendada?.id_gestion ?? actual.id_gestion,
    }));
    setDatosFormulario((actual) => ({
      ...actual,
      carrera: {
        ...actual.carrera,
        codigo_carrera: carrera?.codigo ?? '',
        plan_carrera: carrera?.plan ?? '',
        nombre_carrera: carrera?.nombre ?? '',
        lugar_provincia_estudiar: actual.carrera?.lugar_provincia_estudiar || 'Camiri',
      },
    }));
  };

  const validarSeccion = (numero) => {
    if (numero === 1) {
      if (!datosFormulario.forma_ingreso) return 'Seleccione una forma de ingreso para continuar.';
      if (
        datosFormulario.forma_ingreso === 'OTRAS'
        && !datosFormulario.otra_forma_ingreso?.trim()
      ) {
        return 'Especifique la modalidad o resolución de ingreso seleccionada.';
      }
    }

    if (numero === 2) {
      if (!form.id_carrera) {
        return 'Seleccione una carrera para continuar.';
      }
      if (!form.id_gestion) {
        return 'No hay un periodo académico activo disponible para completar el pre-registro.';
      }
    }

    if (numero === 3) {
      if (!datosFormulario.datos_personales.apellido_paterno?.trim()) {
        return 'El apellido paterno es obligatorio.';
      }
      if (!datosFormulario.datos_personales.nombres?.trim()) return 'Los nombres son obligatorios.';
      if (!datosFormulario.seguro_salud.tiene_seguro) {
        return 'Indique si tiene seguro de salud.';
      }
      if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
        return 'Ingrese un correo electrónico válido.';
      }
      if (form.email && !form.email.toLowerCase().endsWith('@gmail.com')) {
        return 'El correo electrónico debe pertenecer a @gmail.com.';
      }
    }

    if (numero === 4) {
      if (!datosFormulario.documento_identidad.tipo_documento) {
        return 'Seleccione Nacional o Extranjero.';
      }
      if (!datosFormulario.documento_identidad.ci?.trim()) {
        return 'El número de cédula o pasaporte es obligatorio.';
      }
    }

    return '';
  };

  const siguiente = () => {
    const mensaje = validarSeccion(paso);
    if (mensaje) {
      setError(mensaje);
      return;
    }
    setError('');
    setPaso((actual) => Math.min(7, actual + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const anterior = () => {
    setError('');
    setPaso((actual) => Math.max(1, actual - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const seleccionarArchivo = async (requisito, archivo) => {
    setError('');
    if (!archivo) {
      setArchivos((actuales) => ({ ...actuales, [requisito.id_requisito]: null }));
      return;
    }

    setOptimizando(requisito.id_requisito);
    try {
      const optimizado = await prepararArchivoSubida(archivo, { maxBytes: TAMANO_MAXIMO });
      setArchivos((actuales) => ({ ...actuales, [requisito.id_requisito]: optimizado }));
    } catch (errorArchivoOptimizar) {
      setArchivos((actuales) => ({ ...actuales, [requisito.id_requisito]: null }));
      setError(errorArchivoOptimizar.message || 'No se pudo preparar el archivo seleccionado.');
    } finally {
      setOptimizando('');
    }
  };

  const enviar = async () => {
    setError('');
    if (requisitosObligatoriosFaltantes.length > 0) {
      setError(`Adjunte los requisitos obligatorios: ${requisitosObligatoriosFaltantes.join(', ')}.`);
      return;
    }
    if (optimizando) {
      setError('Espere a que termine la optimización del archivo.');
      return;
    }

    setCargando(true);
    try {
      const { semestre, anio } = parsearPeriodoGestion(gestionActual);
      const apellidoCompleto = [
        datosFormulario.datos_personales.apellido_paterno,
        datosFormulario.datos_personales.apellido_materno,
      ].filter(Boolean).join(' ').trim();
      const ficha = {
        ...datosFormulario,
        carrera: {
          ...datosFormulario.carrera,
          codigo_carrera: carreraActual?.codigo ?? '',
          plan_carrera: carreraActual?.plan ?? '',
          nombre_carrera: carreraActual?.nombre ?? '',
          lugar_provincia_estudiar: datosFormulario.carrera.lugar_provincia_estudiar || 'Camiri',
        },
        datos_personales: {
          ...datosFormulario.datos_personales,
          nombres: datosFormulario.datos_personales.nombres.trim(),
          apellido_paterno: datosFormulario.datos_personales.apellido_paterno.trim(),
          sem_ingreso: datosFormulario.datos_personales.sem_ingreso || semestre || '',
          anio_ingreso: datosFormulario.datos_personales.anio_ingreso || anio || '',
        },
        documento_identidad: {
          ...datosFormulario.documento_identidad,
          ci: datosFormulario.documento_identidad.ci.trim(),
        },
        unidad_educativa: {
          ...datosFormulario.unidad_educativa,
          nombre_unidad_educativa:
            datosFormulario.unidad_educativa.nombre_unidad_educativa || null,
        },
      };
      const documentos = requisitos
        .filter((requisito) => archivos[requisito.id_requisito])
        .map((requisito) => ({
          id_requisito: requisito.id_requisito,
          archivo: archivos[requisito.id_requisito],
        }));
      const data = await registrarPreregistro({
        ...form,
        ci: ficha.documento_identidad.ci,
        nombres: ficha.datos_personales.nombres,
        apellidos: apellidoCompleto,
        email: ficha.datos_personales.email || null,
        telefono: ficha.datos_personales.celular || null,
        colegio_procedencia: ficha.unidad_educativa.nombre_unidad_educativa,
        datos_formulario: ficha,
        documentos,
      });
      setResultado(data);
    } catch (errorRegistro) {
      setError(extraerError(errorRegistro, 'No se pudo registrar el pre-registro.'));
    } finally {
      setCargando(false);
    }
  };

  const copiarCodigo = async () => {
    if (!resultado?.codigo_preregistro) return;
    try {
      await navigator.clipboard.writeText(resultado.codigo_preregistro);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  };

  if (resultado) {
    const codigoPre = resultado.codigo_preregistro;
    const ciConsulta = resultado.postulante?.ci ?? form.ci.trim();
    return (
      <div className="theme-page flex-1 flex flex-col">
        <BannerIngreso gestion={gestionActual?.nombre} />
        <div className="flex flex-1 items-center justify-center p-4">
          <div className="theme-surface w-full max-w-lg rounded-xl p-5 text-center shadow-lg sm:p-8">
            <div className="mb-3 text-4xl text-green-600 sm:text-5xl">✓</div>
            <h1 className="text-2xl font-bold">Pre-registro exitoso</h1>
            <p className="mt-2">Su código de pre-registro es:</p>

            <div className="mt-4 flex flex-col items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-4 sm:flex-row sm:justify-between">
              <span
                translate="no"
                className="notranslate select-all break-all font-mono text-2xl font-bold text-blue-700 sm:text-3xl"
              >
                {codigoPre}
              </span>
              <button
                type="button"
                onClick={copiarCodigo}
                className="min-h-10 shrink-0 rounded-md border border-blue-300 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                {copiado ? '¡Código copiado!' : 'Copiar código'}
              </button>
            </div>

            <p className="mt-4 text-sm leading-snug opacity-80">
              Guarde este código junto con su C.I. para consultar el estado de su trámite y preséntelo en Ventanilla Rápida.
            </p>

            <div
              role="note"
              className="mt-4 rounded-lg border-2 border-amber-300 bg-amber-50 p-3.5 text-left text-xs font-medium text-amber-950"
            >
              <strong>Importante:</strong> Todos estos requisitos físicos deben entregarse ordenados dentro de un <strong>folder amarillo</strong> en Ventanilla de la FICH junto con tu código de Pre-Registro.
            </div>

            <div className="mt-6 flex flex-col gap-3">
              <a
                href={urlComprobantePublico(codigoPre, ciConsulta)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700"
              >
                Descargar Comprobante con QR (PDF)
              </a>
              <a
                href={urlFichaPublica(codigoPre, ciConsulta)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-md border border-blue-600 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50"
              >
                Descargar Ficha Oficial UAGRM con X (PDF)
              </a>

              <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
                <Link
                  to={`/consulta?codigo=${encodeURIComponent(codigoPre)}`}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 sm:w-auto"
                >
                  Consultar estado
                </Link>
                <Link
                  to="/login"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-md border px-4 py-2 text-sm font-medium sm:w-auto"
                >
                  Iniciar sesión
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="theme-page min-h-screen">
      <BannerIngreso gestion={gestionActual?.nombre} />
      <div className="px-4 py-8 sm:py-10">
        <div className="theme-surface mx-auto w-full max-w-4xl rounded-xl p-4 shadow-lg sm:p-6 md:p-8">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-slate-800 sm:text-2xl">Pre-Registro Web</h1>
              <p className="mt-1 text-sm text-slate-500">Complete las siete secciones para iniciar su trámite.</p>
            </div>
            <div className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800">
              Paso {paso} de 7
            </div>
          </div>

          <div
            className="mb-3 flex gap-1.5"
            role="progressbar"
            aria-label="Progreso del pre-registro"
            aria-valuemin={1}
            aria-valuemax={7}
            aria-valuenow={paso}
          >
            {titulospasos.map((titulo, indice) => (
              <div
                key={titulo}
                className={`h-2 flex-1 rounded-full ${indice + 1 <= paso ? 'bg-blue-600' : 'bg-slate-200'}`}
              />
            ))}
          </div>
          <p className="mb-6 text-sm font-medium text-slate-600">{nombreSeccion}</p>

          {error && (
            <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {cargandoCatalogo ? (
            <div className="rounded-lg border border-slate-200 p-6 text-sm text-slate-600">
              Cargando carreras, gestiones y trámites disponibles…
            </div>
          ) : (
            <>
              {paso <= 6 && (
                <FichaPostulanteForm
                  value={datosFormulario}
                  onChange={cambiarFicha}
                  section={paso}
                  carreras={carreras}
                  idCarrera={form.id_carrera}
                  onCareerChange={cambiarCarrera}
                  carreraPreseleccionada={carreraPreseleccionada}
                />
              )}

              {paso === 7 && (
                <div className="space-y-5">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                    <h2 className="mb-3 font-semibold text-slate-800">Resumen de inscripción</h2>
                    <div className="grid grid-cols-1 gap-2 break-words md:grid-cols-2">
                      <p><span className="font-medium">Postulante:</span> {form.nombres} {form.apellidos}</p>
                      <p><span className="font-medium">C.I. / Pasaporte:</span> <span translate="no" className="notranslate">{form.ci}</span></p>
                      <p><span className="font-medium">Carrera:</span> {carreraActual?.nombre ?? '—'}</p>
                      <p><span className="font-medium">Gestión:</span> {gestionActual?.nombre ?? '—'}</p>
                      <p className="md:col-span-2"><span className="font-medium">Trámite oficial:</span> Trámite Oficial de Ingreso Libre</p>
                    </div>
                  </div>

                  <section className="rounded-xl border border-slate-200 p-4 sm:p-5">
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-lg font-bold text-slate-800">Requisitos del trámite</h2>
                      {esMedicina && (
                        <span className="rounded-lg bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800 sm:rounded-full sm:py-0.5">
                          Requisitos exclusivos para Medicina (<span translate="no" className="notranslate">129-1</span>)
                        </span>
                      )}
                    </div>
                    <p className="mb-3 text-sm text-slate-600">
                      Los archivos de imagen se optimizan antes de enviarse. Los PDF no pueden superar 2 MB.
                    </p>
                    <div
                      role="note"
                      className="mb-4 rounded-lg border-2 border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-950"
                    >
                      <strong>Importante:</strong> {avisoFisico}
                    </div>
                    {cargandoRequisitos ? (
                      <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">
                        Cargando requisitos configurados para la carrera seleccionada…
                      </p>
                    ) : requisitos.length === 0 ? (
                      <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                        El trámite seleccionado no tiene requisitos digitales configurados.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {requisitos.map((requisito) => {
                          const archivo = archivos[requisito.id_requisito];
                          return (
                            <div
                              key={requisito.id_requisito}
                              className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-3 md:grid-cols-2 md:items-center"
                            >
                              <div className="min-w-0 text-sm font-medium text-slate-800">
                                {requisito.nombre}
                                <span className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  requisito.obligatorio
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}>
                                  {requisito.obligatorio ? 'Obligatorio' : 'Opcional'}
                                </span>
                                {requisito.descripcion && (
                                  <span className="mt-1 block text-xs font-normal text-slate-500">{requisito.descripcion}</span>
                                )}
                              </div>
                              <SelectorArchivoDoble
                                archivo={archivo}
                                optimizando={optimizando === requisito.id_requisito}
                                disabled={Boolean(optimizando) || cargando}
                                textoAyuda="PDF máx. 2 MB · imágenes hasta 1400 px"
                                onSeleccionarArchivo={(file) => {
                                  void seleccionarArchivo(requisito, file);
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {requisitosObligatoriosFaltantes.length > 0 && (
                      <p role="status" className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950">
                        Para finalizar, adjunte: {requisitosObligatoriosFaltantes.join(', ')}.
                      </p>
                    )}
                  </section>
                </div>
              )}

              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                {paso === 1 ? (
                  <Link
                    to="/"
                    className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-500 bg-white px-4 py-2 text-center text-sm font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    Volver
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={anterior}
                    className="inline-flex min-h-11 items-center justify-center rounded-md border border-slate-500 bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100"
                  >
                    Anterior
                  </button>
                )}
                {paso < 7 ? (
                  <button
                    type="button"
                    onClick={siguiente}
                    disabled={cargando}
                    className="inline-flex min-h-11 items-center justify-center rounded-md bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                  >
                    Siguiente
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={enviar}
                    className="inline-flex min-h-11 items-center justify-center rounded-md bg-green-700 px-5 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-slate-500 disabled:text-white"
                    disabled={cargando || Boolean(optimizando) || requisitosObligatoriosFaltantes.length > 0}
                  >
                    {cargando ? 'Registrando…' : 'Finalizar y Registrar Pre-Registro'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function BannerIngreso({ gestion }) {
  return (
    <div className="theme-banner w-full px-4 py-3 text-center text-sm font-semibold shadow">
      Bienvenido al Ingreso Libre Planificado{gestion ? ` - Gestión ${gestion}` : ''}
    </div>
  );
}
