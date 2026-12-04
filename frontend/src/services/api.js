import axios from 'axios';

const API_BASE_PATH = '/inf513/grupo03cc/proyecto2';
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL
  ?? (import.meta.env.DEV ? 'http://127.0.0.1:8001/api' : `${API_BASE_PATH}/api`);
export const PUBLIC_STORAGE_BASE_URL = `${API_BASE_URL.replace(/\/api\/?$/, '')}/storage/`;

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  timeoutErrorMessage: 'El servidor no respondió a tiempo.',
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

const MAX_PETICIONES_ACTIVAS = 6;
const colaPeticiones = [];
let peticionesActivas = 0;

function idSesionVisita() {
  const clave = 'fich:visit-session';
  let id = sessionStorage.getItem(clave);

  if (!id) {
    id = window.crypto?.randomUUID?.()
      ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (caracter) => {
        const aleatorio = Math.floor(Math.random() * 16);
        return (caracter === 'x' ? aleatorio : (aleatorio & 0x3) | 0x8).toString(16);
      });
    sessionStorage.setItem(clave, id);
  }

  return id;
}

function ejecutarSiguientePeticion() {
  while (colaPeticiones.length > 0 && peticionesActivas < MAX_PETICIONES_ACTIVAS) {
    const iniciar = colaPeticiones.shift();
    peticionesActivas += 1;
    iniciar();
  }
}

function liberarPeticion() {
  peticionesActivas = Math.max(0, peticionesActivas - 1);
  ejecutarSiguientePeticion();
}

const tokenInicial = localStorage.getItem('token');
if (tokenInicial) {
  api.defaults.headers.common.Authorization = `Bearer ${tokenInicial}`;
}

api.interceptors.request.use(
  (config) => new Promise((resolve) => {
    colaPeticiones.push(() => {
      const token = localStorage.getItem('token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      } else {
        config.headers['X-Visit-Session'] = idSesionVisita();
      }
      resolve(config);
    });
    ejecutarSiguientePeticion();
  }),
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => {
    liberarPeticion();
    return response;
  },
  (error) => {
    liberarPeticion();
    console.error('[API] Error de respuesta', {
      url: error.config?.url,
      baseURL: error.config?.baseURL,
      code: error.code,
      status: error.response?.status,
      data: error.response?.data,
      message: error.message,
    });
    return Promise.reject(error);
  }
);

export function urlConToken(path) {
  const token = localStorage.getItem('token') ?? '';
  const separador = path.includes('?') ? '&' : '?';
  return `${API_BASE_URL}${path}${separador}token=${encodeURIComponent(token)}`;
}

export default api;
