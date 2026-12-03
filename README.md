# Sistema Web de Admision y Registro FICH - UAGRM

Aplicacion web para gestionar el proceso de Ingreso Libre de la Facultad Integral del Chaco (FICH-UAGRM). El sistema comparte PostgreSQL con el daemon de correo del [Proyecto 1](https://github.com/vazquezivanG/inf513-proyecto1).

## Tecnologias actuales

- Backend: Laravel 12, PHP 8.2 o superior, API REST y Laravel Sanctum.
- Frontend: React 19, Vite 8 y Tailwind CSS 4.
- Persistencia: PostgreSQL con UUID, JSON/JSONB y restricciones relacionales.
- Reportes: PDF y Excel.

## Modulos

- Portal publico: oferta academica, pre-registro, carga de requisitos y consulta de estado.
- Ventanilla: postulantes, expedientes, ficha UAGRM y formalizacion.
- Revision documental: recepcion, validacion, observaciones y subsanaciones.
- Pagos: ordenes secuenciales, recibos, validacion y anulacion.
- Archivo fisico: ubicaciones por gabinete, prestamos y devoluciones.
- Seguridad: usuarios, roles, permisos, Sanctum y auditoria.
- Seguimiento y reportes: alertas, cierre, reportes operativos, financieros y de acceso.

## Estructura

```text
backend/                 API Laravel, modelos, controladores y migraciones
frontend/                SPA React/Vite
database-schema.sql      Esquema PostgreSQL actual, basado en las migraciones
backend/database/migrations/  Fuente principal de evolucion de la BD
```

El archivo `.env` no se versiona. Usa `.env.example` como referencia y configura los valores reales en cada servidor.

## Configuracion de produccion

URL publica prevista para el grupo 03CC:

```text
https://www.tecnoweb.org.bo/inf513/grupo03cc/proyecto2/
```

Para publicarla, el contenido de `frontend/dist/` debe quedar servido bajo esa ruta. El servidor tambien debe dirigir `/inf513/grupo03cc/proyecto2/api` hacia `backend/public/index.php`; si no se configura esa regla, el frontend cargara pero no podra consultar la API.

En `backend/.env` configura la misma base usada por el daemon:

```dotenv
APP_URL=https://www.tecnoweb.org.bo/inf513/grupo03cc
DB_CONNECTION=pgsql
DB_HOST=db.tecnoweb.org.bo
DB_PORT=5432
DB_DATABASE=db_grupo03cc
DB_USERNAME=grupo03cc
DB_PASSWORD=CONTRASENA_REAL
MAIL_MAILER=smtp
MAIL_HOST=mail.tecnoweb.org.bo
MAIL_PORT=25
MAIL_USERNAME=null
MAIL_PASSWORD=null
MAIL_FROM_ADDRESS=grupo03cc@tecnoweb.org.bo
```

No publiques `.env` ni contrasenas en GitHub.

## Instalacion local

Requisitos: PHP 8.2+, Composer, Node.js y PostgreSQL.

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate
php artisan storage:link

cd ../frontend
npm install
npm run dev
```

Para produccion:

```bash
cd backend
composer install --no-dev --optimize-autoloader
php artisan migrate --force
php artisan config:clear
php artisan config:cache
php artisan route:cache

cd ../frontend
npm install
npm run build
```

Sube el contenido generado de `frontend/dist/` a la carpeta publica `proyecto2/`, conservando `assets/` y `index.html`.

No ejecutes `migrate --force` sobre una base existente sin revisar primero el estado de las migraciones y respaldar la informacion.

## Base de datos

Las migraciones de `backend/database/migrations` son la fuente oficial para cambios incrementales. `database-schema.sql` es una referencia estructural actual para crear una base nueva; no contiene datos de prueba ni credenciales.

## Repositorio

https://github.com/vazquezivanG/inf513-proyecto2
