-- Esquema PostgreSQL actual de INF513 FICH/UAGRM.
-- Generado a partir de backend/database/migrations vigentes.
-- No incluye datos de prueba ni credenciales.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE roles (
    id_rol uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(50) NOT NULL UNIQUE,
    descripcion text,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE permisos (
    id_permiso uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(100) NOT NULL UNIQUE,
    descripcion varchar(255) NOT NULL
);

CREATE TABLE rol_permiso (
    id_rol uuid NOT NULL REFERENCES roles(id_rol) ON DELETE CASCADE,
    id_permiso uuid NOT NULL REFERENCES permisos(id_permiso) ON DELETE CASCADE,
    PRIMARY KEY (id_rol, id_permiso)
);

CREATE TABLE usuarios (
    id_usuario uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_rol uuid NOT NULL REFERENCES roles(id_rol) ON DELETE RESTRICT,
    nombres varchar(100) NOT NULL,
    apellidos varchar(100) NOT NULL,
    ci varchar(20) NOT NULL UNIQUE,
    email varchar(150) NOT NULL UNIQUE,
    telefono varchar(20),
    password_hash varchar(255) NOT NULL,
    foto_perfil varchar(255),
    activo boolean NOT NULL DEFAULT true,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp
);

CREATE TABLE auditoria (
    id_auditoria uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_usuario uuid REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    accion varchar(100) NOT NULL,
    recurso varchar(150),
    resultado varchar(20) NOT NULL CHECK (resultado IN ('EXITO', 'FALLO')),
    ip varchar(45) NOT NULL,
    user_agent varchar(512),
    detalle text,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE preferencias_usuario (
    id_preferencia uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_usuario uuid NOT NULL UNIQUE REFERENCES usuarios(id_usuario) ON DELETE CASCADE,
    tema varchar(30) NOT NULL DEFAULT 'Institucional' CHECK (tema IN ('Aspirante', 'Administrativo', 'Institucional')),
    modo varchar(10) NOT NULL DEFAULT 'DIA' CHECK (modo IN ('DIA', 'NOCHE')),
    tamano_fuente varchar(10) NOT NULL DEFAULT 'MEDIO' CHECK (tamano_fuente IN ('PEQUEÑO', 'MEDIO', 'GRANDE')),
    alto_contraste boolean NOT NULL DEFAULT false,
    updated_at timestamp
);

CREATE TABLE visitas (
    id_visita uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    pagina varchar(255) NOT NULL,
    ip varchar(45),
    fecha date NOT NULL DEFAULT CURRENT_DATE,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE carreras (
    id_carrera uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(150) NOT NULL UNIQUE,
    codigo varchar(20) NOT NULL,
    plan varchar(20) NOT NULL DEFAULT '',
    descripcion text,
    tipo varchar(15) NOT NULL DEFAULT 'SEMESTRAL' CHECK (tipo IN ('ANUAL', 'SEMESTRAL')),
    activo boolean NOT NULL DEFAULT true,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (codigo, plan)
);

CREATE TABLE gestiones (
    id_gestion uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(50) NOT NULL,
    tipo varchar(20) NOT NULL DEFAULT 'SEMESTRAL' CHECK (tipo IN ('SEMESTRAL', 'ANUAL')),
    fecha_inicio date,
    fecha_fin date,
    activa boolean NOT NULL DEFAULT true,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT gestiones_nombre_tipo_unique UNIQUE (nombre, tipo)
);

CREATE TABLE requisitos (
    id_requisito uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(150) NOT NULL UNIQUE,
    descripcion text,
    obligatorio boolean NOT NULL DEFAULT true,
    activo boolean NOT NULL DEFAULT true,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE carrera_requisito (
    carrera_id uuid NOT NULL REFERENCES carreras(id_carrera) ON DELETE CASCADE,
    requisito_id uuid NOT NULL REFERENCES requisitos(id_requisito) ON DELETE CASCADE,
    obligatorio boolean NOT NULL DEFAULT true,
    orden integer NOT NULL DEFAULT 1,
    created_at timestamp,
    updated_at timestamp,
    PRIMARY KEY (carrera_id, requisito_id)
);

CREATE TABLE postulantes (
    id_postulante uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ci varchar(20) NOT NULL UNIQUE,
    nombres varchar(100) NOT NULL,
    apellidos varchar(100) NOT NULL,
    email varchar(150),
    telefono varchar(20),
    colegio_procedencia varchar(150),
    apellido_paterno varchar(80),
    apellido_materno varchar(80),
    tipo_documento varchar(20) CHECK (tipo_documento IS NULL OR tipo_documento IN ('NACIONAL', 'EXTRANJERO')),
    expedicion_ci varchar(10),
    pais_emision varchar(80),
    codigo_pais varchar(15),
    pais_nacimiento varchar(80),
    fecha_nacimiento date,
    sexo varchar(20) CHECK (sexo IS NULL OR sexo IN ('MASCULINO', 'FEMENINO')),
    estado_civil varchar(20) CHECK (estado_civil IS NULL OR estado_civil IN ('SOLTERO', 'CASADO', 'VIUDO', 'DIVORCIADO')),
    nacionalidad varchar(60),
    dpto_nacimiento varchar(80),
    cod_dpto_nacimiento varchar(15),
    provincia_nacimiento varchar(80),
    cod_prov_nacimiento varchar(15),
    grupo_sanguineo varchar(10) CHECK (grupo_sanguineo IS NULL OR grupo_sanguineo IN ('A', 'B', 'O', 'AB')),
    factor_sanguineo varchar(10) CHECK (factor_sanguineo IS NULL OR factor_sanguineo IN ('POS', 'NEG')),
    zona varchar(100), avenida varchar(100), barrio varchar(100), calle varchar(100),
    numero_domicilio varchar(30), direccion_actual varchar(255),
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE expedientes (
    id_expediente uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_postulante uuid NOT NULL REFERENCES postulantes(id_postulante) ON DELETE RESTRICT,
    id_carrera uuid NOT NULL REFERENCES carreras(id_carrera) ON DELETE RESTRICT,
    id_gestion uuid NOT NULL REFERENCES gestiones(id_gestion) ON DELETE RESTRICT,
    requisitos_snapshot json,
    codigo_expediente varchar(30) NOT NULL UNIQUE,
    codigo_preregistro varchar(30) UNIQUE,
    origen varchar(15) NOT NULL CHECK (origen IN ('WEB', 'VENTANILLA')),
    estado varchar(30) NOT NULL CHECK (estado IN ('PRE_REGISTRADO', 'OBSERVADO', 'APROBADO', 'LISTO_REGISTRO')),
    fecha_registro timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    id_usuario_cierre uuid REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    fecha_cierre timestamp
);

CREATE TABLE formularios (
    id_formulario uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_expediente uuid NOT NULL UNIQUE REFERENCES expedientes(id_expediente) ON DELETE CASCADE,
    datos_json jsonb,
    estado varchar(20) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'APROBADO', 'OBSERVADO')),
    observacion text,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE documentos_recibidos (
    id_documento uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_expediente uuid NOT NULL REFERENCES expedientes(id_expediente) ON DELETE CASCADE,
    id_requisito uuid REFERENCES requisitos(id_requisito) ON DELETE RESTRICT,
    nombre_requisito_snapshot varchar(150),
    obligatorio_snapshot boolean,
    archivo_digital varchar(255),
    recibido_fisico boolean NOT NULL DEFAULT false,
    es_adicional boolean NOT NULL DEFAULT false,
    estado varchar(20) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'RECIBIDO', 'VALIDADO', 'OBSERVADO')),
    observacion text,
    id_usuario_valida uuid REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    fecha_validacion timestamp,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE conceptos_pago (
    id_concepto uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre varchar(100) NOT NULL,
    monto numeric(10,2) NOT NULL,
    activo boolean NOT NULL DEFAULT true
);

CREATE TABLE ordenes_pago (
    id_orden_pago uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_expediente uuid NOT NULL REFERENCES expedientes(id_expediente) ON DELETE RESTRICT,
    numero_orden varchar(30) NOT NULL UNIQUE,
    monto_total numeric(10,2) NOT NULL,
    estado varchar(20) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'PAGADA', 'ANULADA')),
    motivo_anulacion varchar(500),
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE secuencias_ordenes_pago (
    id_secuencia uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    anio varchar(4) NOT NULL UNIQUE,
    ultimo_numero integer NOT NULL DEFAULT 0,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE detalle_orden_pago (
    id_orden_pago uuid NOT NULL REFERENCES ordenes_pago(id_orden_pago) ON DELETE CASCADE,
    id_concepto uuid NOT NULL REFERENCES conceptos_pago(id_concepto) ON DELETE RESTRICT,
    monto numeric(10,2) NOT NULL,
    PRIMARY KEY (id_orden_pago, id_concepto)
);

CREATE TABLE recibos (
    id_recibo uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_orden_pago uuid NOT NULL UNIQUE REFERENCES ordenes_pago(id_orden_pago) ON DELETE RESTRICT,
    numero_recibo varchar(30) NOT NULL UNIQUE,
    fecha_recibo date NOT NULL,
    monto numeric(10,2) NOT NULL,
    estado varchar(20) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'VALIDADO', 'OBSERVADO')),
    motivo_observacion varchar(500),
    id_usuario_registra uuid REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    id_usuario_valida uuid REFERENCES usuarios(id_usuario) ON DELETE SET NULL,
    fecha_validacion timestamp
);

CREATE TABLE ubicaciones_archivo (
    id_ubicacion uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_expediente uuid NOT NULL UNIQUE REFERENCES expedientes(id_expediente) ON DELETE CASCADE,
    gabinete varchar(20) NOT NULL,
    cajon varchar(20) NOT NULL,
    posicion varchar(20) NOT NULL,
    estado varchar(20) NOT NULL DEFAULT 'EN_ARCHIVO' CHECK (estado IN ('EN_ARCHIVO', 'PRESTADO')),
    updated_at timestamp,
    UNIQUE (gabinete, cajon, posicion)
);

CREATE TABLE prestamos_expediente (
    id_prestamo uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_expediente uuid NOT NULL REFERENCES expedientes(id_expediente) ON DELETE CASCADE,
    prestado_a varchar(150) NOT NULL,
    motivo text,
    fecha_prestamo timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_devolucion timestamp,
    estado varchar(20) NOT NULL DEFAULT 'PRESTADO' CHECK (estado IN ('PRESTADO', 'DEVUELTO'))
);

CREATE TABLE alertas (
    id_alerta uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    id_expediente uuid NOT NULL REFERENCES expedientes(id_expediente) ON DELETE CASCADE,
    tipo varchar(50) NOT NULL,
    mensaje text NOT NULL,
    resuelta boolean NOT NULL DEFAULT false,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cache (key varchar(255) PRIMARY KEY, value text NOT NULL, expiration integer NOT NULL);
CREATE TABLE cache_locks (key varchar(255) PRIMARY KEY, owner varchar(255) NOT NULL, expiration integer NOT NULL);
CREATE TABLE jobs (id bigserial PRIMARY KEY, queue varchar(255) NOT NULL, payload text NOT NULL, attempts smallint NOT NULL, reserved_at integer, available_at integer NOT NULL, created_at integer NOT NULL);
CREATE INDEX jobs_queue_index ON jobs(queue);
CREATE TABLE job_batches (id varchar(255) PRIMARY KEY, name varchar(255) NOT NULL, total_jobs integer NOT NULL, pending_jobs integer NOT NULL, failed_jobs integer NOT NULL, failed_job_ids text NOT NULL, options text, cancelled_at integer, created_at integer NOT NULL, finished_at integer);
CREATE TABLE failed_jobs (id bigserial PRIMARY KEY, uuid varchar(255) NOT NULL UNIQUE, connection text NOT NULL, queue text NOT NULL, payload text NOT NULL, exception text NOT NULL, failed_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE migrations (id serial PRIMARY KEY, migration varchar(255) NOT NULL, batch integer NOT NULL);
CREATE TABLE personal_access_tokens (id bigserial PRIMARY KEY, tokenable_type varchar(255) NOT NULL, tokenable_id uuid NOT NULL, name text NOT NULL, token varchar(64) NOT NULL UNIQUE, abilities text, last_used_at timestamp, expires_at timestamp, created_at timestamp, updated_at timestamp);
CREATE INDEX personal_access_tokens_tokenable_index ON personal_access_tokens(tokenable_type, tokenable_id);
CREATE INDEX personal_access_tokens_expires_at_index ON personal_access_tokens(expires_at);
