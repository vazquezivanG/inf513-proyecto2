import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import { useAuth } from '../../context/AuthContext';
import { urlConToken } from '../../services/api';
import { getExpediente, getExpedientes } from '../../services/expedienteService';
import {
  buscarExpediente,
  cerrarExpediente,
  getAlertas,
  getSeguimiento,
  reabrirExpediente,
  resolverAlerta,
} from '../../services/seguimientoService';

const tarjetas = [
  { clave: 'formulario', titulo: 'Formulario', detalle: 'Formulario aprobado' },
  { clave: 'documentos', titulo: 'Requisitos', detalle: 'Todos los requisitos obligatorios validados' },
  { clave: 'documentos_sin_observaciones', titulo: 'Observaciones', detalle: 'Ningún documento observado' },
  { clave: 'pagos', titulo: 'Pagos', detalle: 'Orden pagada, recibo validado y sin pagos pendientes u observados' },
  { clave: 'archivo', titulo: 'Archivo', detalle: 'Ubicación registrada y expediente disponible en archivo' },
  { clave: 'alertas', titulo: 'Alertas', detalle: 'Ninguna alerta administrativa abierta' },
];

const ESTADOS_LEGIBLES = {
  PRE_REGISTRADO: 'En revisión',
  OBSERVADO: 'Observado',
  APROBADO: 'Documentos Aprobados',
  LISTO_REGISTRO: 'Listo para Registro',
};

const ACCIONES_HISTORIAL = {
  CAMBIO_ESTADO_EXPEDIENTE: 'Cambio de estado',
  APROBAR_FORMULARIO: 'Formulario aprobado',
  VALIDAR_DOCUMENTO: 'Documento validado',
  OBSERVAR_DOCUMENTO: 'Documento observado',
  MARCAR_DOCUMENTO_RECIBIDO: 'Documento recibido',
  MARCAR_DOCUMENTO_NO_RECIBIDO: 'Documento marcado como no recibido',
  ADJUNTAR_DOCUMENTO: 'Archivo de documento actualizado',
  CREAR_DOCUMENTO_ADICIONAL: 'Documento adicional creado',
  REGISTRAR_UBICACION_EXPEDIENTE: 'Ubicación física registrada',
  ACTUALIZAR_UBICACION_EXPEDIENTE: 'Ubicación física actualizada',
  REGISTRAR_PRESTAMO_EXPEDIENTE: 'Expediente prestado',
  REGISTRAR_DEVOLUCION_EXPEDIENTE: 'Expediente devuelto',
  CREAR_ORDEN_PAGO: 'Orden de pago generada',
  REGISTRAR_RECIBO: 'Recibo registrado',
  VALIDAR_RECIBO: 'Recibo validado',
  OBSERVAR_RECIBO: 'Recibo observado',
  CORREGIR_RECIBO: 'Recibo corregido',
  ANULAR_ORDEN_PAGO: 'Orden de pago anulada',
  CONSULTAR_SEGUIMIENTO: 'Seguimiento consultado',
  CONSULTAR_ESTADO_PUBLICO: 'Estado consultado por el postulante',
  CONSULTAR_EXPEDIENTE: 'Detalle del expediente consultado',
  BUSCAR_EXPEDIENTE_ADMIN: 'Expediente buscado por el personal',
  BUSCAR_GLOBAL: 'Búsqueda global realizada',
  DESCARGAR_RESUMEN_EXPEDIENTE_PDF: 'Resumen PDF descargado',
  DESCARGAR_ETIQUETA_EXPEDIENTE: 'Etiqueta física descargada',
  DESCARGAR_ORDEN_PAGO_PDF: 'Orden de pago PDF descargada',
};

function estadoLegible(estado) {
  return ESTADOS_LEGIBLES[estado] ?? String(estado ?? '—').replaceAll('_', ' ');
}

function accionLegible(accion) {
  return ACCIONES_HISTORIAL[accion] ?? String(accion ?? 'Evento').replaceAll('_', ' ');
}

function fechaLegible(valor) {
  if (!valor) return '—';
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? String(valor) : fecha.toLocaleString('es-BO');
}

function mensajeError(error, porDefecto) {
  const data = error?.response?.data;
  if (data?.mensaje) return data.mensaje;
  if (data?.errors && typeof data.errors === 'object') return Object.values(data.errors).flat().join(' ');
  if (data?.message && /[áéíóúñ¿¡]/i.test(data.message)) return data.message;
  return porDefecto;
}

export default function Seguimiento() {
  const [searchParams] = useSearchParams();
  const expedienteInicial = searchParams.get('codigo') ?? '';
  const expedienteInicialId = searchParams.get('expediente') ?? '';
  const { hasPermiso } = useAuth();
  const puedeCerrar = hasPermiso('cerrar_expedientes');
  const puedeReabrir = hasPermiso('reabrir_expedientes');

  const [termino, setTermino] = useState('');
  const [expediente, setExpediente] = useState(null);
  const [seguimiento, setSeguimiento] = useState(null);
  const [alertas, setAlertas] = useState([]);
  const [expedientesRecientes, setExpedientesRecientes] = useState([]);

  const [buscando, setBuscando] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [cargandoRecientes, setCargandoRecientes] = useState(true);
  const [cargandoAlertas, setCargandoAlertas] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const [reabriendo, setReabriendo] = useState(false);
  const [alertaResolviendo, setAlertaResolviendo] = useState(null);
  const [cerrado, setCerrado] = useState(false);
  const [modalReapertura, setModalReapertura] = useState(false);
  const [motivoReapertura, setMotivoReapertura] = useState('');

  const [errorBusqueda, setErrorBusqueda] = useState('');
  const [errorRecientes, setErrorRecientes] = useState('');
  const [error, setError] = useState('');
  const [errorAlertas, setErrorAlertas] = useState('');
  const [mensaje, setMensaje] = useState('');

  const cargarExpedientesRecientes = useCallback(async () => {
    setCargandoRecientes(true);
    setErrorRecientes('');
    try {
      const datos = await getExpedientes();
      setExpedientesRecientes(datos?.expedientes ?? []);
    } catch (err) {
      setErrorRecientes(mensajeError(err, 'No se pudieron cargar los expedientes recientes.'));
    } finally {
      setCargandoRecientes(false);
    }
  }, []);

  useEffect(() => {
    void cargarExpedientesRecientes();
  }, [cargarExpedientesRecientes]);

  const cargarSeguimiento = async (idExpediente) => {
    setCargando(true);
    setError('');
    setMensaje('');
    setSeguimiento(null);
    setCerrado(false);

    try {
      const datos = await getSeguimiento(idExpediente);
      setSeguimiento(datos);
      setCerrado(datos.estado_expediente === 'LISTO_REGISTRO');
    } catch (err) {
      setError(mensajeError(err, 'No se pudo cargar el seguimiento del expediente.'));
    } finally {
      setCargando(false);
    }
  };

  const cargarAlertas = async (idExpediente) => {
    setCargandoAlertas(true);
    setErrorAlertas('');

    try {
      const datos = await getAlertas();
      setAlertas(
        (datos.alertas ?? []).filter(
          (alerta) => alerta.id_expediente === idExpediente
        )
      );
    } catch (err) {
      setErrorAlertas(mensajeError(err, 'No se pudieron cargar las alertas administrativas.'));
    } finally {
      setCargandoAlertas(false);
    }
  };

  const handleBuscar = async (evento) => {
    evento.preventDefault();

    if (!termino.trim()) return;

    setBuscando(true);
    setErrorBusqueda('');
    setError('');
    setMensaje('');
    setExpediente(null);
    setSeguimiento(null);
    setAlertas([]);
    setCerrado(false);
    setErrorAlertas('');

    try {
      const encontrado = await buscarExpediente(termino);

      if (!encontrado) {
        setErrorBusqueda('No se encontró un expediente para el valor ingresado.');
        return;
      }

      setExpediente(encontrado);
      await cargarSeguimiento(encontrado.id_expediente);
      await cargarAlertas(encontrado.id_expediente);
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

  const abrirExpedienteReciente = async (item) => {
    if (!item?.id_expediente) return;
    setBuscando(true);
    setErrorBusqueda('');
    setError('');
    setMensaje('');
    setAlertas([]);
    try {
      const encontrado = await getExpediente(item.id_expediente);
      setExpediente(encontrado);
      setTermino(encontrado.codigo_expediente || encontrado.postulante?.ci || '');
      await cargarSeguimiento(encontrado.id_expediente);
      await cargarAlertas(encontrado.id_expediente);
    } catch (err) {
      setErrorBusqueda(mensajeError(err, 'No se pudo abrir el expediente seleccionado.'));
    } finally {
      setBuscando(false);
    }
  };

  useEffect(() => {
    const idObjetivo = expedienteInicialId.trim();
    const codigoObjetivo = expedienteInicial.trim();
    if (!idObjetivo && !codigoObjetivo) return undefined;

    let activo = true;
    if (codigoObjetivo) {
      setTermino(codigoObjetivo);
    }
    setBuscando(true);
    setErrorBusqueda('');

    const promesa = idObjetivo ? getExpediente(idObjetivo) : buscarExpediente(codigoObjetivo);

    promesa
      .then(async (encontrado) => {
        if (!activo) return;
        if (!encontrado) {
          setErrorBusqueda('No se encontró un expediente para el valor ingresado.');
          return;
        }
        setExpediente(encontrado);
        setTermino(encontrado.codigo_expediente || encontrado.postulante?.ci || codigoObjetivo);
        await cargarSeguimiento(encontrado.id_expediente);
        if (activo) await cargarAlertas(encontrado.id_expediente);
      })
      .catch((err) => {
        if (activo) {
          setErrorBusqueda(mensajeError(err, 'No se pudo realizar la búsqueda.'));
        }
      })
      .finally(() => {
        if (activo) setBuscando(false);
      });

    return () => {
      activo = false;
    };
  }, [expedienteInicial, expedienteInicialId]);

  const handleCerrar = async () => {
    if (!expediente) return;

    setCerrando(true);
    setError('');
    setMensaje('');

    try {
      const datos = await cerrarExpediente(expediente.id_expediente);

      await Promise.all([
        cargarSeguimiento(expediente.id_expediente),
        cargarExpedientesRecientes(),
      ]);
      setMensaje(datos.mensaje);
    } catch (err) {
      setError(mensajeError(err, 'No se pudo cerrar el expediente.'));

      const faltantes = err?.response?.data?.faltantes;
      if (Array.isArray(faltantes)) {
        setSeguimiento((actual) => (actual ? { ...actual, faltantes } : actual));
      }
    } finally {
      setCerrando(false);
    }
  };

  const handleResolverAlerta = async (idAlerta) => {
    if (!expediente) return;

    setAlertaResolviendo(idAlerta);
    setErrorAlertas('');
    setMensaje('');

    try {
      const datos = await resolverAlerta(idAlerta);
      await cargarAlertas(expediente.id_expediente);
      await cargarSeguimiento(expediente.id_expediente);
      await cargarExpedientesRecientes();
      setMensaje(datos.mensaje);
    } catch (err) {
      setErrorAlertas(mensajeError(err, 'No se pudo resolver la alerta.'));
    } finally {
      setAlertaResolviendo(null);
    }
  };

  const handleReabrir = async (evento) => {
    evento.preventDefault();
    if (!expediente) return;

    setReabriendo(true);
    setError('');
    setMensaje('');

    try {
      const datos = await reabrirExpediente(expediente.id_expediente, motivoReapertura);
      await Promise.all([
        cargarSeguimiento(expediente.id_expediente),
        cargarExpedientesRecientes(),
      ]);
      setModalReapertura(false);
      setMotivoReapertura('');
      setMensaje(datos.mensaje);
    } catch (err) {
      setError(mensajeError(err, 'No se pudo reabrir el expediente.'));
    } finally {
      setReabriendo(false);
    }
  };

  const todoEnVerde = Boolean(
    seguimiento && tarjetas.every((tarjeta) => seguimiento[tarjeta.clave] === true)
  );

  const faltantes = seguimiento?.faltantes?.length
    ? seguimiento.faltantes
    : tarjetas
        .filter((tarjeta) => seguimiento && seguimiento[tarjeta.clave] !== true)
        .map((tarjeta) => tarjeta.detalle);

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar />

      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        <header>
          <h1 className="text-2xl font-bold text-slate-800">Seguimiento y Cierre</h1>
          <p className="mt-1 text-sm text-slate-600">
            Verificación de requisitos antes del registro institucional.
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

        {errorAlertas && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {errorAlertas}
          </div>
        )}

        <section className="rounded-xl bg-white p-4 shadow-sm sm:p-6">
          <h2 className="text-lg font-semibold text-slate-800">Buscar expediente</h2>
          <form onSubmit={handleBuscar} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={termino}
              onChange={(evento) => setTermino(evento.target.value)}
              placeholder="C.I., código EXP- o PRE-"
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
            <div className="mt-4 rounded-lg border border-slate-200 p-4 text-sm">
              <p translate="no" className="notranslate font-semibold text-slate-800">
                {expediente.codigo_expediente ?? expediente.codigo_preregistro ?? '—'}
              </p>
              {expediente.codigo_preregistro && (
                <p className="text-slate-600">
                  Pre-registro: <span translate="no" className="notranslate">{expediente.codigo_preregistro}</span>
                </p>
              )}
              <p className="text-slate-600">
                {expediente.postulante?.nombres} {expediente.postulante?.apellidos} · C.I.{' '}
                <span translate="no" className="notranslate">{expediente.postulante?.ci ?? '—'}</span>
              </p>
              <p className="text-slate-600">
                Estado actual:{' '}
                <span className="font-medium text-slate-800">
                  {seguimiento?.estado_expediente_legible ?? estadoLegible(expediente.estado)}
                </span>
              </p>
              <button
                type="button"
                onClick={() =>
                  window.open(
                    urlConToken(`/expedientes/${expediente.id_expediente}/pdf`),
                    '_blank',
                    'noopener,noreferrer'
                  )
                }
                className="mt-3 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Descargar resumen PDF
              </button>
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-xl bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-800">Expedientes recientes</h2>
              <p className="mt-1 text-sm text-slate-500">
                Los últimos expedientes registrados. Seleccione uno para consultar su seguimiento.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void cargarExpedientesRecientes()}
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
          ) : expedientesRecientes.length === 0 ? (
            <p className="py-5 text-center text-sm text-slate-500">
              Todavía no hay expedientes registrados.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {expedientesRecientes.map((item) => {
                const colorEstado = item.estado === 'LISTO_REGISTRO'
                  ? 'bg-green-100 text-green-800'
                  : item.estado === 'APROBADO'
                    ? 'bg-emerald-100 text-emerald-800'
                    : item.estado === 'OBSERVADO'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-blue-100 text-blue-800';

                return (
                  <li key={item.id_expediente} className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="flex min-w-0 items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-slate-800">
                          {item.nombre_completo ?? 'Postulante sin nombre'}
                        </p>
                        <p translate="no" className="notranslate mt-1 break-all font-mono text-xs text-slate-600">
                          {item.codigo_expediente ?? item.codigo_preregistro ?? '—'}
                        </p>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-semibold ${colorEstado}`}>
                        {item.estado_legible ?? estadoLegible(item.estado)}
                      </span>
                    </div>
                    <dl className="mt-3 space-y-1 text-xs text-slate-600">
                      <div className="flex flex-wrap gap-1">
                        <dt className="font-medium">C.I.:</dt>
                        <dd translate="no" className="notranslate break-all font-mono">{item.ci ?? '—'}</dd>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <dt className="font-medium">Carrera:</dt>
                        <dd className="break-words">{item.carrera?.nombre ?? 'Sin carrera'}</dd>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <dt className="font-medium">Registrado:</dt>
                        <dd translate="no" className="notranslate">{item.fecha_registro ?? '—'}</dd>
                      </div>
                    </dl>
                    <button
                      type="button"
                      onClick={() => void abrirExpedienteReciente(item)}
                      disabled={buscando}
                      className="mt-3 min-h-10 w-full rounded-md border border-blue-200 bg-white px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                    >
                      {buscando ? 'Abriendo…' : 'Ver seguimiento'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {expediente && cargando && (
          <section className="rounded-xl bg-white p-6 shadow-sm">
            <p className="text-sm text-slate-500">Cargando semáforo de seguimiento…</p>
          </section>
        )}

        {expediente && !cargando && seguimiento && (
          <>
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {tarjetas.map((tarjeta) => {
                const cumple = seguimiento[tarjeta.clave] === true;

                return (
                  <article
                    key={tarjeta.clave}
                    className={`rounded-xl border p-5 shadow-sm ${
                      cumple
                        ? 'border-green-200 bg-green-50'
                        : 'border-red-200 bg-red-50'
                    }`}
                  >
                    <div className="text-3xl" aria-hidden="true">
                      {cumple ? '✅' : '❌'}
                    </div>
                    <h3 className="mt-3 font-semibold text-slate-800">{tarjeta.titulo}</h3>
                    <p className="mt-1 break-words text-sm text-slate-600">{tarjeta.detalle}</p>
                    <p
                      className={`mt-3 text-xs font-medium ${
                        cumple ? 'text-green-700' : 'text-red-700'
                      }`}
                    >
                      {cumple ? 'Completado' : 'Pendiente'}
                    </p>
                  </article>
                );
              })}
            </section>

            <section className="rounded-xl bg-white p-4 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold text-slate-800">Alertas administrativas</h2>
              <p className="mt-1 text-sm text-slate-600">
                Alertas abiertas y resueltas asociadas a este expediente, incluidas las órdenes
                de pago pendientes.
              </p>

              {cargandoAlertas ? (
                <p className="mt-4 text-sm text-slate-500">Cargando alertas…</p>
              ) : alertas.length ? (
                <ul className="mt-4 space-y-3">
                  {alertas.map((alerta) => (
                    <li
                      key={alerta.id_alerta}
                      className={`rounded-lg border p-4 ${
                        alerta.resuelta
                          ? 'border-slate-200 bg-slate-50'
                          : 'border-amber-200 bg-amber-50'
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="font-semibold text-slate-800">{alerta.tipo}</p>
                          <p className="mt-1 text-sm text-slate-700">{alerta.mensaje}</p>
                          <p className="mt-1 text-xs text-slate-500">
                            {fechaLegible(alerta.created_at)} · {alerta.resuelta ? 'Resuelta' : 'Activa'}
                          </p>
                        </div>
                        {!alerta.resuelta && puedeCerrar && (
                          <button
                            type="button"
                            disabled={alertaResolviendo === alerta.id_alerta}
                            onClick={() => handleResolverAlerta(alerta.id_alerta)}
                            className="min-h-10 rounded-md border border-amber-400 px-3 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                          >
                            {alertaResolviendo === alerta.id_alerta
                              ? 'Resolviendo…'
                              : 'Marcar como resuelta'}
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  No hay alertas administrativas para este expediente.
                </p>
              )}
            </section>

            <section className="rounded-xl bg-white p-4 shadow-sm sm:p-6">
              <h2 className="text-lg font-semibold text-slate-800">Historial real del expediente</h2>
              <p className="mt-1 text-sm text-slate-600">
                Eventos registrados en la bitácora: quién realizó cada acción y cuándo.
              </p>

              {seguimiento.historial?.length ? (
                <ol className="mt-4 space-y-4 border-l-2 border-blue-100 pl-5">
                  {seguimiento.historial.map((evento) => (
                    <li key={evento.id_auditoria} className="relative">
                      <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-blue-500" />
                      <p className="text-sm font-semibold text-slate-800">
                        {accionLegible(evento.accion)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {fechaLegible(evento.fecha)} · {evento.usuario} · {evento.resultado}
                      </p>
                      <p className="mt-1 break-words text-sm text-slate-600">{evento.detalle}</p>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  Todavía no hay eventos registrados para este expediente.
                </p>
              )}
            </section>

            {cerrado && (
              <div className="flex flex-col gap-3 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 sm:flex-row sm:items-center sm:justify-between">
                <span>Este expediente ya está listo para registro institucional. La vista quedó bloqueada.</span>
                {puedeReabrir && (
                  <button
                    type="button"
                    onClick={() => setModalReapertura(true)}
                    className="min-h-10 rounded-md bg-amber-700 px-4 py-2 font-medium text-white hover:bg-amber-800"
                  >
                    Reabrir Expediente
                  </button>
                )}
              </div>
            )}

            {!cerrado && !todoEnVerde && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                <p className="font-semibold">Faltan requisitos para el cierre:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {faltantes.map((faltante) => (
                    <li key={faltante}>{faltante}</li>
                  ))}
                </ul>
              </div>
            )}

            {!cerrado && (
              <div className="rounded-xl bg-white p-4 shadow-sm sm:p-6">
                {puedeCerrar ? (
                  <button
                    type="button"
                    disabled={cerrando || !todoEnVerde}
                    onClick={handleCerrar}
                    className="min-h-11 w-full rounded-md bg-blue-600 px-4 py-2 text-center text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto"
                  >
                    {cerrando
                      ? 'Cerrando…'
                      : 'Cerrar Expediente (Listo para Registro)'}
                  </button>
                ) : todoEnVerde ? (
                  <p className="text-sm text-slate-600">
                    Todos los requisitos están completos. Solo Encargado y Apoyo Técnico 1 pueden cerrar
                    el expediente.
                  </p>
                ) : null}
              </div>
            )}
          </>
        )}

        {modalReapertura && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto overscroll-contain bg-slate-950/50 p-3 sm:p-4"
            role="presentation"
            onMouseDown={(evento) => {
              if (evento.target === evento.currentTarget && !reabriendo) setModalReapertura(false);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-reapertura-titulo"
              className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-4 shadow-xl sm:p-6"
            >
              <h2 id="modal-reapertura-titulo" className="text-lg font-semibold text-slate-800">
                Reabrir expediente
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Indique el motivo administrativo de la reapertura.
              </p>
              <form onSubmit={handleReabrir} className="mt-4 space-y-4">
                <label className="block text-sm font-medium text-slate-700">
                  Motivo
                  <textarea
                    required
                    minLength={5}
                    maxLength={500}
                    value={motivoReapertura}
                    onChange={(evento) => setMotivoReapertura(evento.target.value)}
                    className="mt-1 min-h-28 w-full rounded-md border border-slate-300 px-3 py-2"
                    placeholder="Explique el motivo de la reapertura"
                  />
                </label>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={reabriendo}
                    onClick={() => setModalReapertura(false)}
                    className="min-h-10 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={reabriendo || motivoReapertura.trim().length < 5}
                    className="min-h-10 rounded-md bg-amber-700 px-4 py-2 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-50"
                  >
                    {reabriendo ? 'Reabriendo…' : 'Confirmar reapertura'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
