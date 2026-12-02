import { useId } from 'react';

export const FORMAS_INGRESO = [
  ['CUP_PSA', 'CUP / PSA'],
  ['BACHILLER_DESTACADO', 'Bachiller destacado'],
  ['BACHILLER_PROVINCIA', 'Bachiller de provincia'],
  ['CONVENIO', 'Convenio'],
  ['DISCAPACIDAD', 'Discapacidad'],
  ['PUEBLOS_ORIGINARIOS', 'Pueblos originarios'],
  ['RESOLUCION', 'Resolución'],
  ['EXENCION', 'Exención'],
  ['OTRAS', 'Otras'],
];

export const SECCIONES_FICHA = [
  'Formas de Ingreso a la Universidad Autónoma "Gabriel René Moreno"',
  'Carrera Elegida por el Estudiante',
  'Datos Personales del Estudiante y Seguro de Salud',
  'Documento de Identidad, Nacimiento, Sexo, Estado Civil y Tipo de Sangre',
  'Dirección Actual del Estudiante',
  'Datos de la Unidad Educativa',
];

export function crearFichaInicial(postulante = {}, formulario = {}) {
  postulante = postulante ?? {};
  formulario = formulario ?? {};
  const apellidos = String(postulante.apellidos ?? '').trim().split(/\s+/).filter(Boolean);
  const apellidoPaterno = postulante.apellido_paterno || apellidos[0] || '';
  const inicial = {
    forma_ingreso: null,
    otra_forma_ingreso: '',
    carrera: {
      codigo_carrera: '',
      plan_carrera: '',
      nombre_carrera: '',
      lugar_provincia_estudiar: 'Camiri',
    },
    datos_personales: {
      apellido_paterno: apellidoPaterno,
      apellido_materno: postulante.apellido_materno || apellidos.slice(apellidoPaterno ? 1 : 0).join(' '),
      nombres: postulante.nombres ?? '',
      celular: postulante.telefono ?? '',
      email: postulante.email ?? '',
      registro: '',
      sem_ingreso: '',
      anio_ingreso: '',
    },
    seguro_salud: {
      tiene_seguro: null,
      nombre_seguro: '',
      codigo_seguro: '',
      codigo_asegurado: '',
    },
    documento_identidad: {
      tipo_documento: postulante.tipo_documento ?? 'NACIONAL',
      ci: postulante.ci ?? '',
      expedicion_ci: postulante.expedicion_ci ?? '',
      pais_emision: postulante.pais_emision ?? '',
      codigo_pais: postulante.codigo_pais ?? '',
      pais_nacimiento: postulante.pais_nacimiento ?? 'Bolivia',
      fecha_nacimiento: postulante.fecha_nacimiento?.slice?.(0, 10) ?? '',
      sexo: postulante.sexo ?? null,
      estado_civil: postulante.estado_civil ?? null,
      nacionalidad: postulante.nacionalidad ?? '',
      dpto_nacimiento: postulante.dpto_nacimiento ?? '',
      cod_dpto_nacimiento: postulante.cod_dpto_nacimiento ?? '',
      provincia_nacimiento: postulante.provincia_nacimiento ?? '',
      cod_prov_nacimiento: postulante.cod_prov_nacimiento ?? '',
      grupo_sanguineo: postulante.grupo_sanguineo ?? null,
      factor_sanguineo: postulante.factor_sanguineo ?? null,
    },
    direccion_actual: {
      zona: postulante.zona ?? '',
      avenida: postulante.avenida ?? '',
      barrio: postulante.barrio ?? '',
      calle: postulante.calle ?? '',
      numero_domicilio: postulante.numero_domicilio ?? '',
    },
    unidad_educativa: {
      nombre_unidad_educativa: postulante.colegio_procedencia ?? '',
      departamento_ue: '',
      provincia_ue: '',
      direccion_ue: '',
      tipo_unidad_educativa: null,
      turno_unidad_educativa: null,
      anio_egreso: '',
      numero_titulo: '',
      fecha_emision_titulo: '',
      universidad_seduca: '',
      cod_universidad_seduca: '',
    },
  };

  return {
    ...inicial,
    ...formulario,
    carrera: { ...inicial.carrera, ...(formulario.carrera ?? {}) },
    datos_personales: { ...inicial.datos_personales, ...(formulario.datos_personales ?? {}) },
    seguro_salud: { ...inicial.seguro_salud, ...(formulario.seguro_salud ?? {}) },
    documento_identidad: { ...inicial.documento_identidad, ...(formulario.documento_identidad ?? {}) },
    direccion_actual: { ...inicial.direccion_actual, ...(formulario.direccion_actual ?? {}) },
    unidad_educativa: { ...inicial.unidad_educativa, ...(formulario.unidad_educativa ?? {}) },
  };
}

function Campo({ label, children, className = '' }) {
  return (
    <label className={`block min-w-0 text-sm ${className}`}>
      <span className="mb-1 block font-medium text-current opacity-80">{label}</span>
      {children}
    </label>
  );
}

function Opciones({ name, value, options, onChange, disabled, columns = 'md:grid-cols-2' }) {
  return (
    <div className={`grid grid-cols-1 gap-2 ${columns}`}>
      {options.map(([codigo, etiqueta]) => (
        <label
          key={codigo}
          className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
            value === codigo
              ? 'border-blue-600 bg-blue-50 text-blue-900'
              : 'border-slate-300 bg-transparent'
          } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-slate-50'} focus-within:ring-2 focus-within:ring-blue-700 focus-within:ring-offset-2`}
        >
          <input
            type="radio"
            name={name}
            value={codigo}
            checked={value === codigo}
            onChange={() => onChange(codigo)}
            disabled={disabled}
          />
          <span>{etiqueta}</span>
        </label>
      ))}
    </div>
  );
}

export default function FichaPostulanteForm({
  value,
  onChange,
  disabled = false,
  section = null,
  carreras = [],
  idCarrera = '',
  onCareerChange,
  carreraPreseleccionada = false,
}) {
  const id = useId();
  const ficha = crearFichaInicial({}, value ?? {});
  const inputClass = 'min-h-11 w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-current placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60';
  const seccion = (numero, titulo, children) => (
    <section className="theme-surface rounded-xl border border-[var(--color-border)] p-4 shadow-sm sm:p-5">
      <h2 className="mb-4 text-base font-bold text-current sm:text-lg">
        <span className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-100 text-sm text-blue-800">
          {numero}
        </span>
        {titulo}
      </h2>
      {children}
    </section>
  );
  const texto = (grupo, campo, etiqueta, opciones = {}) => (
    <Campo
      key={`${grupo}-${campo}`}
      label={`${etiqueta}${opciones.required ? ' *' : ''}`}
      className={opciones.className}
    >
      <input
        id={`${id}-${grupo}-${campo}`}
        type={opciones.type ?? 'text'}
        maxLength={opciones.maxLength}
        min={opciones.min}
        max={opciones.max}
        step={opciones.step ?? (opciones.type === 'number' ? 1 : undefined)}
        value={ficha[grupo]?.[campo] ?? ''}
        onChange={(evento) => setGrupo(
          grupo,
          campo,
          opciones.type === 'number'
            ? (evento.target.value === '' ? '' : Number(evento.target.value))
            : evento.target.value
        )}
        className={`${inputClass}${opciones.readOnly ? ' cursor-not-allowed bg-slate-100 text-slate-700' : ''}`}
        disabled={disabled || opciones.disabled}
        required={opciones.required}
        readOnly={opciones.readOnly}
        aria-readonly={opciones.readOnly ? 'true' : undefined}
        placeholder={opciones.placeholder}
      />
    </Campo>
  );

  const setRaiz = (campo, valor) => onChange?.({ ...ficha, [campo]: valor });
  const setGrupo = (grupo, campo, valor) => onChange?.({
    ...ficha,
    [grupo]: { ...ficha[grupo], [campo]: valor },
  });
  const guardarSeguro = (valor) => onChange?.({
    ...ficha,
    seguro_salud: {
      ...ficha.seguro_salud,
      tiene_seguro: valor,
      ...(valor === 'NO' ? { nombre_seguro: '', codigo_seguro: '', codigo_asegurado: '' } : {}),
    },
  });
  const guardarTipoDocumento = (valor) => onChange?.({
    ...ficha,
    documento_identidad: {
      ...ficha.documento_identidad,
      tipo_documento: valor,
      ...(valor === 'NACIONAL'
        ? {
            pais_emision: '',
            codigo_pais: '',
            nacionalidad: '',
            pais_nacimiento: ficha.documento_identidad.pais_nacimiento || 'Bolivia',
          }
        : {
            expedicion_ci: '',
            dpto_nacimiento: '',
            cod_dpto_nacimiento: '',
            provincia_nacimiento: '',
            cod_prov_nacimiento: '',
            pais_nacimiento: '',
          }),
    },
  });

  const secciones = [
    seccion(1, SECCIONES_FICHA[0], (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">Seleccione una sola forma de ingreso.</p>
        <Opciones
          name={`${id}-forma-ingreso`}
          value={ficha.forma_ingreso}
          options={FORMAS_INGRESO}
          onChange={(valor) => {
            onChange?.({
              ...ficha,
              forma_ingreso: valor,
              ...(valor !== 'OTRAS' ? { otra_forma_ingreso: '' } : {}),
            });
          }}
          disabled={disabled}
          columns="md:grid-cols-2"
        />
        {ficha.forma_ingreso === 'OTRAS' && (
          <Campo label="Especifique la modalidad o resolución de ingreso *">
            <input
              value={ficha.otra_forma_ingreso ?? ''}
              onChange={(evento) => setRaiz('otra_forma_ingreso', evento.target.value)}
              className={inputClass}
              maxLength={150}
              required
              disabled={disabled}
            />
          </Campo>
        )}
      </div>
    )),
    seccion(2, SECCIONES_FICHA[1], (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {carreras.length > 0 && (
          <Campo label="Carrera *" className="md:col-span-2">
            <select
              className={inputClass}
              value={idCarrera}
              onChange={(evento) => onCareerChange?.(evento.target.value)}
              disabled={disabled || carreraPreseleccionada}
              required
            >
              <option value="">Seleccione una carrera</option>
              {carreras.map((carrera) => (
                <option key={carrera.id_carrera} value={carrera.id_carrera}>
                  {carrera.plan ? `${carrera.nombre} (${carrera.codigo}-${carrera.plan})` : carrera.nombre}
                </option>
              ))}
            </select>
          </Campo>
        )}
        {texto('carrera', 'codigo_carrera', 'Código', { readOnly: true })}
        {texto('carrera', 'plan_carrera', 'Plan', { readOnly: true })}
        {texto('carrera', 'nombre_carrera', 'Nombre de la carrera', { readOnly: true, required: carreras.length === 0 })}
        {texto('carrera', 'lugar_provincia_estudiar', 'Lugar o provincia a estudiar', { required: true })}
        <div className="md:col-span-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100">
          <span className="font-semibold">Trámite oficial:</span> Trámite Oficial de Ingreso Libre
        </div>
      </div>
    )),
    seccion(3, SECCIONES_FICHA[2], (
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {texto('datos_personales', 'apellido_paterno', 'Apellido Paterno', { required: true })}
          {texto('datos_personales', 'apellido_materno', 'Apellido Materno')}
          {texto('datos_personales', 'nombres', 'Nombres', { required: true, maxLength: 100 })}
          {texto('datos_personales', 'celular', 'N° Celular', { type: 'tel', maxLength: 20 })}
          {texto('datos_personales', 'email', 'Correo', { type: 'email', maxLength: 150 })}
          {texto('datos_personales', 'registro', 'Registro')}
          {texto('datos_personales', 'sem_ingreso', 'Sem. ingreso', { type: 'number', min: 1, max: 2, step: 1 })}
          {texto('datos_personales', 'anio_ingreso', 'Año de ingreso', { type: 'number', min: 2000, max: 2100, step: 1 })}
        </div>
        <div className="space-y-3 border-t border-slate-200 pt-4">
          <p className="text-sm font-medium text-current opacity-80">¿Tiene seguro de salud? *</p>
          <Opciones
            name={`${id}-seguro`}
            value={ficha.seguro_salud.tiene_seguro}
            options={[['SI', 'Sí'], ['NO', 'No']]}
            onChange={guardarSeguro}
            disabled={disabled}
            columns="md:grid-cols-2"
          />
          {ficha.seguro_salud.tiene_seguro === 'SI' && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {texto('seguro_salud', 'nombre_seguro', 'Nombre Seguro')}
              {texto('seguro_salud', 'codigo_seguro', 'Cód. Seguro')}
              {texto('seguro_salud', 'codigo_asegurado', 'Cód. Asegurado')}
            </div>
          )}
        </div>
      </div>
    )),
    seccion(4, SECCIONES_FICHA[3], (
      <div className="space-y-5">
        <Opciones
          name={`${id}-tipo-documento`}
          value={ficha.documento_identidad.tipo_documento}
          options={[['NACIONAL', 'Nacional'], ['EXTRANJERO', 'Extranjero']]}
          onChange={guardarTipoDocumento}
          disabled={disabled}
          columns="md:grid-cols-2"
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {texto(
            'documento_identidad',
            'ci',
            ficha.documento_identidad.tipo_documento === 'EXTRANJERO' ? 'N° Cédula o Pasaporte' : 'N° Cédula',
            { required: true, maxLength: 20 }
          )}
          {ficha.documento_identidad.tipo_documento === 'NACIONAL' ? (
            <Campo label="Exp.">
              <select
                value={ficha.documento_identidad.expedicion_ci ?? ''}
                onChange={(evento) => setGrupo('documento_identidad', 'expedicion_ci', evento.target.value)}
                className={inputClass}
                disabled={disabled}
              >
                <option value="">Seleccione</option>
                {['SC', 'LP', 'CB', 'OR', 'PT', 'TJ', 'CH', 'BE', 'PD'].map((opcion) => (
                  <option key={opcion} value={opcion}>{opcion}</option>
                ))}
              </select>
            </Campo>
          ) : (
            <>
              {texto('documento_identidad', 'pais_emision', 'País de Emisión')}
              {texto('documento_identidad', 'codigo_pais', 'Cód. País')}
              {texto('documento_identidad', 'nacionalidad', 'Nacionalidad')}
            </>
          )}
          {ficha.documento_identidad.tipo_documento === 'NACIONAL' && (
            <>
              {texto('documento_identidad', 'pais_nacimiento', 'País de nacimiento')}
              {texto('documento_identidad', 'dpto_nacimiento', 'Departamento de nacimiento')}
              {texto('documento_identidad', 'cod_dpto_nacimiento', 'Código de departamento de nacimiento')}
              {texto('documento_identidad', 'provincia_nacimiento', 'Provincia de nacimiento')}
              {texto('documento_identidad', 'cod_prov_nacimiento', 'Código de provincia de nacimiento')}
            </>
          )}
          {ficha.documento_identidad.tipo_documento === 'EXTRANJERO'
            && texto('documento_identidad', 'pais_nacimiento', 'País de nacimiento')}
          {texto('documento_identidad', 'fecha_nacimiento', 'Fecha de Nacimiento', { type: 'date' })}
        </div>
        {[
          ['sexo', 'Sexo', [['MASCULINO', 'Masculino'], ['FEMENINO', 'Femenino']]],
          ['estado_civil', 'Estado Civil', [['SOLTERO', 'Soltero'], ['CASADO', 'Casado'], ['VIUDO', 'Viudo'], ['DIVORCIADO', 'Divorciado']]],
          ['grupo_sanguineo', 'Grupo Sanguíneo — Tipo', [['A', 'A'], ['O', 'O'], ['B', 'B'], ['AB', 'AB']]],
          ['factor_sanguineo', 'Grupo Sanguíneo — Factor', [['POS', 'Pos.+'], ['NEG', 'Neg.-']]],
        ].map(([campo, etiqueta, opciones]) => (
          <div key={campo}>
            <p className="mb-2 text-sm font-medium text-current opacity-80">{etiqueta}</p>
            <Opciones
              name={`${id}-${campo}`}
              value={ficha.documento_identidad[campo]}
              options={opciones}
              onChange={(valor) => setGrupo('documento_identidad', campo, valor)}
              disabled={disabled}
              columns="md:grid-cols-2"
            />
          </div>
        ))}
      </div>
    )),
    seccion(5, SECCIONES_FICHA[4], (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {texto('direccion_actual', 'zona', 'Zona')}
        {texto('direccion_actual', 'avenida', 'Avenida')}
        {texto('direccion_actual', 'barrio', 'Barrio')}
        {texto('direccion_actual', 'calle', 'Calle')}
        {texto('direccion_actual', 'numero_domicilio', 'Nro')}
      </div>
    )),
    seccion(6, SECCIONES_FICHA[5], (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {texto('unidad_educativa', 'nombre_unidad_educativa', 'Nombre de la Unidad Educativa')}
          {texto('unidad_educativa', 'departamento_ue', 'Departamento')}
          {texto('unidad_educativa', 'provincia_ue', 'Provincia')}
          {texto('unidad_educativa', 'direccion_ue', 'Dirección Unidad Educativa')}
          {texto('unidad_educativa', 'anio_egreso', 'Año egreso', { maxLength: 4 })}
          {texto('unidad_educativa', 'numero_titulo', 'Número de título')}
          {texto('unidad_educativa', 'fecha_emision_titulo', 'Fecha emisión', { type: 'date' })}
          {texto('unidad_educativa', 'universidad_seduca', 'Universidad / Seduca')}
          {texto('unidad_educativa', 'cod_universidad_seduca', 'Código Universidad')}
        </div>
        {[
          ['tipo_unidad_educativa', 'Tipo de Unidad Educativa', [
            ['PARTICULAR', 'Particular'], ['FISCAL', 'Fiscal'], ['CONVENIO', 'Convenio'], ['CEMA', 'Cema'], ['COL_ED_ALT', 'Col. Ed. Alt.'],
          ]],
          ['turno_unidad_educativa', 'Turno', [
            ['MANANA', 'Mañana'], ['TARDE', 'Tarde'], ['NOCHE', 'Noche'], ['INTERNADO', 'Internado'],
          ]],
        ].map(([campo, etiqueta, opciones]) => (
          <div key={campo}>
            <p className="mb-2 text-sm font-medium text-current opacity-80">{etiqueta}</p>
            <Opciones
              name={`${id}-${campo}`}
              value={ficha.unidad_educativa[campo]}
              options={opciones}
              onChange={(valor) => setGrupo('unidad_educativa', campo, valor)}
              disabled={disabled}
              columns="md:grid-cols-2"
            />
          </div>
        ))}
      </div>
    )),
  ];

  return section === null
    ? <div className="space-y-5">{secciones}</div>
    : secciones[section - 1] ?? null;
}
