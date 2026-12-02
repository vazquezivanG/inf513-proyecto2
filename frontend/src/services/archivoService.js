import api from './api';

export async function buscarExpediente(termino) {
  const texto = String(termino ?? '').trim();

  if (!texto) return null;

  const { data: global } = await api.get('/buscar', { params: { q: texto } });
  const resultados = global.resultados ?? [];

  const coincidencia = resultados.find(
    (resultado) => resultado.tipo === 'EXPEDIENTE'
  );

  if (coincidencia) {
    const { data } = await api.get(`/expedientes/${coincidencia.id}`);
    return data.expediente;
  }

  const postulante = resultados.find(
    (resultado) => resultado.tipo === 'POSTULANTE'
  );

  if (postulante) {
    const ci = String(postulante.ci ?? postulante.detalle ?? '')
      .replace(/^CI:\s*/i, '')
      .trim();

    if (ci) {
      const { data } = await api.get(`/expedientes/buscar/${encodeURIComponent(ci)}`);
      return data.expediente ?? null;
    }
  }

  const { data } = await api.get(`/expedientes/buscar/${encodeURIComponent(texto)}`);
  return data.expediente;
}

export async function registrarUbicacion(payload) {
  const { data } = await api.post('/archivo/ubicacion', payload);
  return data;
}

export async function getUbicacionesRecientes() {
  const { data } = await api.get('/archivo/ubicaciones/recientes');
  return data;
}

export async function getUbicacion(idExpediente) {
  const { data } = await api.get(`/archivo/ubicacion/${idExpediente}`);
  return data;
}

export async function descargarEtiqueta(idExpediente) {
  const { data } = await api.get(`/archivo/etiqueta/${idExpediente}`, {
    responseType: 'blob',
  });
  return data;
}

export async function registrarPrestamo(payload) {
  const { data } = await api.post('/archivo/prestamo', payload);
  return data;
}

export async function registrarDevolucion(idPrestamo) {
  const { data } = await api.put(`/archivo/devolucion/${idPrestamo}`);
  return data;
}
