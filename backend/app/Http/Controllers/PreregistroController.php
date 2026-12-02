<?php

namespace App\Http\Controllers;

use App\Models\Alerta;
use App\Models\Auditoria;
use App\Models\Carrera;
use App\Models\DocumentoRecibido;
use App\Models\Expediente;
use App\Models\Formulario;
use App\Models\OrdenPago;
use App\Models\Postulante;
use App\Models\Recibo;
use App\Models\Requisito;
use App\Support\CodigoGenerador;
use App\Support\EstadoExpediente;
use App\Support\FichaUagrmData;
use App\Support\FichaUagrmEnums;
use App\Support\GestionVigente;
use App\Support\PagosSecuenciales;
use App\Support\QrCodePng;
use App\Support\RequisitosSnapshot;
use Barryvdh\DomPDF\Facade\Pdf as PDF;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PreregistroController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $reglas = [
            'ci' => ['required', 'string', 'max:20'],
            'nombres' => ['required', 'string', 'max:100'],
            'apellidos' => ['required', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:150', 'ends_with:@gmail.com'],
            'telefono' => ['nullable', 'string', 'max:20'],
            'colegio_procedencia' => ['nullable', 'string', 'max:150'],
            'id_carrera' => ['required', 'uuid', 'exists:carreras,id_carrera'],
            'id_gestion' => ['nullable', 'uuid', 'exists:gestiones,id_gestion'],
            'datos_formulario' => ['required', 'array'],
            'documentos' => ['nullable', 'array'],
            'documentos.*.id_requisito' => ['required', 'uuid', 'exists:requisitos,id_requisito'],
            'documentos.*.archivo' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:2048'],
        ];
        $reglas = array_merge(
            $reglas,
            FichaUagrmEnums::validationRules(),
            FichaUagrmData::validationRules()
        );
        $reglas['datos_formulario.forma_ingreso'] = ['required', Rule::in(FichaUagrmEnums::FORMA_INGRESO)];
        $reglas['datos_formulario.otra_forma_ingreso'] = [
            'nullable',
            'required_if:datos_formulario.forma_ingreso,OTRAS',
            'string',
            'max:150',
        ];
        $reglas['datos_formulario.datos_personales.apellido_paterno'] = ['required', 'string', 'max:80'];
        $reglas['datos_formulario.datos_personales.nombres'] = ['required', 'string', 'max:100'];
        $reglas['datos_formulario.datos_personales.email'] = ['nullable', 'email', 'max:150', 'ends_with:@gmail.com'];
        $reglas['datos_formulario.seguro_salud.tiene_seguro'] = ['required', Rule::in(FichaUagrmEnums::TIENE_SEGURO)];
        $reglas['datos_formulario.documento_identidad.tipo_documento'] = ['required', Rule::in(FichaUagrmEnums::TIPO_DOCUMENTO)];
        $reglas['datos_formulario.documento_identidad.ci'] = ['required', 'string', 'max:20'];
        $reglas['datos_formulario.datos_personales.sem_ingreso'] = ['required', 'integer', 'between:1,2'];
        $reglas['datos_formulario.datos_personales.anio_ingreso'] = ['required', 'integer', 'between:2000,2100'];
        $validated = $request->validate($reglas, [
            'datos_formulario.required' => 'Debe completar la ficha del postulante.',
            'datos_formulario.forma_ingreso.required' => 'Debe seleccionar una forma de ingreso.',
            'datos_formulario.otra_forma_ingreso.required_if' => 'Especifique la modalidad o resolución de ingreso.',
            'datos_formulario.datos_personales.apellido_paterno.required' => 'El apellido paterno es obligatorio.',
            'datos_formulario.datos_personales.nombres.required' => 'Los nombres son obligatorios.',
            'datos_formulario.datos_personales.email.email' => 'El correo de la ficha no tiene un formato válido.',
            'datos_formulario.datos_personales.email.ends_with' => 'El correo de la ficha debe ser de Gmail.',
            'datos_formulario.seguro_salud.tiene_seguro.required' => 'Indique si tiene seguro de salud.',
            'datos_formulario.documento_identidad.tipo_documento.required' => 'Seleccione el tipo de documento de identidad.',
            'datos_formulario.documento_identidad.ci.required' => 'El número de cédula o pasaporte es obligatorio.',
            'datos_formulario.forma_ingreso.in' => 'La forma de ingreso seleccionada no es válida.',
            'datos_formulario.seguro_salud.tiene_seguro.in' => 'La opción de seguro de salud no es válida.',
            'datos_formulario.documento_identidad.tipo_documento.in' => 'El tipo de documento seleccionado no es válido.',
            'datos_formulario.documento_identidad.sexo.in' => 'La opción de sexo seleccionada no es válida.',
            'datos_formulario.documento_identidad.estado_civil.in' => 'La opción de estado civil seleccionada no es válida.',
            'datos_formulario.documento_identidad.grupo_sanguineo.in' => 'El grupo sanguíneo seleccionado no es válido.',
            'datos_formulario.documento_identidad.factor_sanguineo.in' => 'El factor sanguíneo seleccionado no es válido.',
            'datos_formulario.unidad_educativa.tipo_unidad_educativa.in' => 'El tipo de unidad educativa seleccionado no es válido.',
            'datos_formulario.unidad_educativa.turno_unidad_educativa.in' => 'El turno de la unidad educativa seleccionado no es válido.',
            'ci.required' => 'El CI es obligatorio.',
            'nombres.required' => 'Los nombres son obligatorios.',
            'apellidos.required' => 'Los apellidos son obligatorios.',
            'email.email' => 'El correo electrónico no tiene un formato válido.',
            'email.ends_with' => 'El correo debe ser de Gmail',
            'id_carrera.required' => 'La carrera es obligatoria.',
            'id_carrera.exists' => 'La carrera seleccionada no existe.',
            'id_gestion.required' => 'La gestión es obligatoria.',
            'id_gestion.exists' => 'La gestión seleccionada no existe.',
            'documentos.*.archivo.required' => 'Debe adjuntar el archivo del documento.',
            'documentos.*.archivo.mimes' => 'Solo se permiten archivos PDF, JPG, JPEG, PNG o WEBP.',
            'documentos.*.archivo.max' => 'El archivo supera los 2 MB permitidos.',
        ]);

        $carrera = Carrera::where('id_carrera', $validated['id_carrera'])->where('activo', true)->first();
        if (! $carrera) {
            throw ValidationException::withMessages(['id_carrera' => 'La carrera seleccionada no está activa.']);
        }

        $gestion = GestionVigente::paraCarrera($carrera, $validated['id_gestion'] ?? null);
        if (! $gestion) {
            throw ValidationException::withMessages(['id_gestion' => 'No hay una gestión académica activa configurada para esta carrera.']);
        }

        $requisitosTramite = RequisitosSnapshot::paraCarrera($carrera);
        $idsRequisitosPermitidos = array_column($requisitosTramite, 'id_requisito');
        $idsAdjuntos = array_values(array_filter(array_map(
            fn ($documento) => $documento['id_requisito'] ?? null,
            $validated['documentos'] ?? []
        )));
        $idsAdjuntosUnicos = array_values(array_unique($idsAdjuntos));
        if (count($idsAdjuntos) !== count($idsAdjuntosUnicos)) {
            throw ValidationException::withMessages(['documentos' => 'Cada requisito puede tener un solo archivo adjunto.']);
        }
        if (array_diff($idsAdjuntosUnicos, $idsRequisitosPermitidos)) {
            throw ValidationException::withMessages(['documentos' => 'Hay archivos que no pertenecen a los requisitos del trámite seleccionado.']);
        }
        $idsObligatorios = array_column(
            array_filter($requisitosTramite, fn ($requisito) => $requisito['obligatorio']),
            'id_requisito'
        );
        $idsFaltantes = array_diff($idsObligatorios, $idsAdjuntosUnicos);
        if ($idsFaltantes) {
            $nombresFaltantes = array_column(
                array_filter($requisitosTramite, fn ($requisito) => in_array($requisito['id_requisito'], $idsFaltantes, true)),
                'nombre'
            );
            throw ValidationException::withMessages([
                'documentos' => 'Debe adjuntar los requisitos obligatorios: '.implode(', ', $nombresFaltantes).'.',
            ]);
        }

        if ($validated['ci'] !== $validated['datos_formulario']['documento_identidad']['ci']) {
            throw ValidationException::withMessages([
                'datos_formulario.documento_identidad.ci' => 'El número de documento debe coincidir con el C.I. ingresado.',
            ]);
        }

        $resultado = DB::transaction(function () use ($validated, $request, $carrera, $gestion) {
            $anio = now()->format('Y');
            $codigoPreregistro = CodigoGenerador::siguiente('PRE', $anio);
            $codigoExpediente = CodigoGenerador::siguiente('EXP', $anio);

            $existeExpediente = Expediente::whereHas('postulante', fn ($q) => $q->where('ci', $validated['ci']))
                ->where('id_gestion', $gestion->id_gestion)
                ->exists();

            if ($existeExpediente) {
                throw ValidationException::withMessages([
                    'ci' => 'Ya existe un pre-registro o expediente activo para este C.I. en la gestión académica vigente.',
                ]);
            }

            $postulante = Postulante::where('ci', $validated['ci'])->first();
            $datosFormulario = FichaUagrmData::paraExpediente(
                $validated['datos_formulario'] ?? [],
                $carrera
            );
            $datosPersonales = $datosFormulario['datos_personales'];
            $apellidosFicha = trim(
                ($datosPersonales['apellido_paterno'] ?? '').' '.($datosPersonales['apellido_materno'] ?? '')
            );
            $datosFormulario['documento_identidad']['ci'] = $validated['ci'];
            $datosFormulario['unidad_educativa']['nombre_unidad_educativa'] = $datosFormulario['unidad_educativa']['nombre_unidad_educativa'] ?? null;
            $datosFormulario['carrera']['codigo_carrera'] = $carrera->codigo;
            $datosFormulario['carrera']['plan_carrera'] = $carrera->plan;
            $datosFormulario['carrera']['nombre_carrera'] = $carrera->nombre;
            $datosFormulario['carrera']['lugar_provincia_estudiar'] = trim((string) ($datosFormulario['carrera']['lugar_provincia_estudiar'] ?? '')) ?: 'Camiri';
            $periodo = GestionVigente::parsearPeriodo($gestion);
            $datosFormulario['datos_personales']['sem_ingreso'] = $periodo['semestre'];
            $datosFormulario['datos_personales']['anio_ingreso'] = $periodo['anio'];

            $datosPostulante = array_merge([
                'ci' => $validated['ci'],
                'nombres' => $datosPersonales['nombres'],
                'apellidos' => $apellidosFicha,
                'email' => $datosPersonales['email'] ?? null,
                'telefono' => $datosPersonales['celular'] ?? null,
                'colegio_procedencia' => $datosFormulario['unidad_educativa']['nombre_unidad_educativa'],
            ], FichaUagrmData::atributosPostulante($datosFormulario));
            if (! $postulante) {
                $datosPostulante['created_at'] = now();
                $postulante = Postulante::create($datosPostulante);
            } else {
                $postulante->fill($datosPostulante)->save();
            }

            $expediente = Expediente::create([
                'id_postulante' => $postulante->id_postulante,
                'id_carrera' => $validated['id_carrera'],
                'id_gestion' => $gestion->id_gestion,
                'codigo_expediente' => $codigoExpediente,
                'codigo_preregistro' => $codigoPreregistro,
                'origen' => 'WEB',
                'estado' => 'PRE_REGISTRADO',
                'fecha_registro' => now(),
            ]);

            RequisitosSnapshot::congelar($expediente);

            $formulario = Formulario::create([
                'id_expediente' => $expediente->id_expediente,
                'datos_json' => $datosFormulario,
                'estado' => 'PENDIENTE',
                'created_at' => now(),
            ]);

            foreach ($request->file('documentos', []) as $indice => $archivoItem) {
                $archivo = is_array($archivoItem) ? ($archivoItem['archivo'] ?? null) : $archivoItem;
                $idRequisito = $request->input("documentos.{$indice}.id_requisito");
                if (! $archivo || ! $idRequisito) {
                    continue;
                }

                $ruta = $archivo->store('documentos/'.$expediente->id_expediente, 'public');
                $snapshotRequisito = $this->requisitoSnapshot($expediente, $idRequisito);
                DocumentoRecibido::updateOrCreate(
                    ['id_expediente' => $expediente->id_expediente, 'id_requisito' => $idRequisito],
                    [
                        'archivo_digital' => $ruta,
                        'nombre_requisito_snapshot' => $snapshotRequisito['nombre'],
                        'obligatorio_snapshot' => $snapshotRequisito['obligatorio'],
                        'estado' => 'PENDIENTE',
                        'recibido_fisico' => false,
                    ]
                );
            }

            Auditoria::registrar(
                'PREREGISTRO_WEB',
                'expedientes',
                $expediente->id_expediente,
                "Pre-registro web creado con código {$expediente->codigo_preregistro}.",
                null
            );

            return [$expediente, $postulante, $formulario];
        });

        [$expediente, $postulante, $formulario] = $resultado;

        return response()->json([
            'mensaje' => 'Pre-registro realizado correctamente.',
            'codigo_preregistro' => $expediente->codigo_preregistro,
            'expediente' => $expediente->load(['carrera', 'gestion']),
            'postulante' => $postulante,
            'formulario' => $formulario,
        ], 201);
    }

    public function consultarEstadoPorRequest(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'ci' => ['required', 'string', 'max:20'],
            'codigo' => ['required', 'string', 'max:30'],
        ], [
            'ci.required' => 'Debe ingresar el C.I. del postulante.',
            'codigo.required' => 'Debe ingresar el código de expediente o pre-registro.',
        ]);

        if ($validator->fails()) {
            Auditoria::registrar(
                'consultar_estado_publico',
                'consulta/estado',
                'parametros-incompletos',
                'Consulta pública rechazada: se requiere obligatoriamente C.I. y código.',
                null,
                'FALLO'
            );

            return response()->json([
                'mensaje' => 'Debe ingresar obligatoriamente el C.I. y el código del trámite.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $datos = $validator->validated();

        return $this->consultarEstado($datos['ci'], $datos['codigo']);
    }

    public function consultarEstado(?string $ci = null, ?string $codigo = null): JsonResponse
    {
        $ci = trim((string) $ci);
        $codigo = trim((string) $codigo);

        if ($ci === '' || $codigo === '') {
            Auditoria::registrar(
                'consultar_estado_publico',
                'consulta/estado',
                'sin-criterio-completo',
                'Consulta pública rechazada: faltó C.I. o código.',
                null,
                'FALLO'
            );

            return response()->json([
                'mensaje' => 'Debe ingresar obligatoriamente el C.I. y el código de expediente/pre-registro.',
            ], 422);
        }

        return $this->consultarEstadoPublico($ci, $codigo);
    }

    public function consultarEstadoPublicoPorCodigo(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'ci' => ['required', 'string', 'max:20'],
            'codigo' => ['required', 'string', 'max:30'],
        ], [
            'ci.required' => 'Debe ingresar el C.I. del postulante.',
            'codigo.required' => 'Debe ingresar el código de expediente o pre-registro.',
        ]);

        if ($validator->fails()) {
            Auditoria::registrar(
                'consulta_publica_por_codigo',
                'consulta/estado-publico',
                'parametros-incompletos',
                'Consulta pública simplificada rechazada: falta C.I. o código.',
                null,
                'FALLO'
            );

            return response()->json([
                'mensaje' => 'Debe ingresar obligatoriamente el C.I. y el código del trámite.',
                'errors' => $validator->errors(),
            ], 422);
        }

        $datos = $validator->validated();
        $ci = trim($datos['ci']);
        $codigo = trim($datos['codigo']);
        $expediente = $this->buscarPorCiYCodigoPublico($ci, $codigo);

        if (! $expediente) {
            Auditoria::registrar(
                'consulta_publica_por_codigo',
                'consulta/estado-publico',
                "{$ci}_{$codigo}",
                "Consulta pública sin coincidencia para CI {$ci} y código {$codigo}.",
                null,
                'FALLO'
            );

            return response()->json(['mensaje' => 'No se encontró un expediente que coincida con el C.I. y código proporcionados.'], 404);
        }

        Auditoria::registrar(
            'consulta_publica_por_codigo',
            'consulta/estado-publico',
            $expediente->id_expediente,
            "Consulta pública realizada con CI {$ci} y código {$codigo}.",
            null
        );

        return response()->json([
            'codigo' => $expediente->codigo_preregistro ?? $expediente->codigo_expediente,
            'estado_actual' => $expediente->estado,
            'estado_label' => EstadoExpediente::etiqueta($expediente->estado),
            'timeline_simplificado' => $this->timelineSimplificado($expediente),
        ]);
    }

    public function descargarComprobantePdf(Request $request, string $codigo)
    {
        $codigo = trim($codigo);
        $ci = trim((string) $request->query('ci', ''));

        if ($ci === '' || $codigo === '') {
            Auditoria::registrar(
                'descarga_comprobante_publico',
                'consulta/pdf',
                $codigo !== '' ? $codigo : 'sin-codigo',
                'Descarga de comprobante rechazada: falta C.I. o código.',
                null,
                'FALLO'
            );

            return response()->json([
                'mensaje' => 'Debe proporcionar obligatoriamente el C.I. y el código del trámite para descargar el comprobante.',
            ], 422);
        }

        $expediente = $this->buscarPorCiYCodigoPublico($ci, $codigo);

        if (! $expediente) {
            Auditoria::registrar(
                'descarga_comprobante_publico',
                'consulta/pdf',
                "{$ci}_{$codigo}",
                "Descarga de comprobante público sin coincidencia para CI {$ci} y código {$codigo}.",
                null,
                'FALLO'
            );

            return response()->json(['mensaje' => 'No se encontró un expediente que coincida con el C.I. y código proporcionados.'], 404);
        }

        $url = rtrim((string) config('app.url'), '/').'/consulta?codigo='.urlencode($codigo);
        $nombre = trim(($expediente->postulante?->nombres ?? '').' '.($expediente->postulante?->apellidos ?? '')) ?: '—';

        $pdf = PDF::loadView('pdf.comprobante_publico', [
            'expediente' => $expediente,
            'nombre' => $nombre,
            'ciParcial' => $this->ciParcial($expediente->postulante?->ci),
            'codigo' => $codigo,
            'estadoLabel' => EstadoExpediente::etiqueta($expediente->estado),
            'timeline' => $this->timelineSimplificado($expediente),
            'qr' => QrCodePng::base64($url),
            'generado' => now()->format('d/m/Y H:i'),
        ])->setPaper('a4', 'portrait');

        Auditoria::registrar(
            'descarga_comprobante_publico',
            'expedientes',
            $expediente->id_expediente,
            "Comprobante público descargado mediante CI {$ci} y código {$codigo}.",
            null
        );

        $archivo = preg_replace('/[^A-Za-z0-9_-]/', '_', $codigo);

        return $pdf->download('comprobante-'.$archivo.'.pdf');
    }

    public function descargarFichaPdf(Request $request, string $codigo)
    {
        $ci = trim((string) $request->query('ci', ''));
        $codigo = trim($codigo);
        if ($ci === '' || $codigo === '') {
            return response()->json(['mensaje' => 'Debe proporcionar el C.I. y el código del trámite.'], 422);
        }

        $expediente = $this->buscarPorCiYCodigoPublico($ci, $codigo);
        if (! $expediente) {
            return response()->json(['mensaje' => 'No se encontró un expediente que coincida con el C.I. y código proporcionados.'], 404);
        }

        $expediente->loadMissing(['formulario', 'carrera', 'gestion', 'postulante']);
        $datos = FichaUagrmData::paraExpediente(
            $expediente->formulario?->datos_json ?? [],
            $expediente->carrera,
            $expediente
        );
        $pdf = PDF::loadView('pdf.ficha_uagrm', [
            'expediente' => $expediente,
            'datos' => $datos,
            'generado' => now()->format('d/m/Y'),
        ])->setPaper('a4', 'portrait');

        Auditoria::registrar(
            'DESCARGAR_FICHA_UAGRM',
            'expedientes',
            $expediente->id_expediente,
            'Ficha oficial UAGRM descargada mediante C.I. y código.',
            null
        );

        $nombreArchivo = preg_replace('/[^A-Za-z0-9_-]/', '_', $codigo);

        return $pdf->download("ficha-uagrm-{$nombreArchivo}.pdf");
    }

    public function simularPagoPublico(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ci' => ['required', 'string', 'max:20'],
            'codigo' => ['required', 'string', 'max:30'],
            'id_orden_pago' => ['nullable', 'uuid', 'required_without:numero_orden'],
            'numero_orden' => ['nullable', 'string', 'max:30', 'required_without:id_orden_pago'],
        ], [
            'ci.required' => 'El C.I. del postulante es obligatorio.',
            'codigo.required' => 'El código de trámite (PRE- o EXP-) es obligatorio.',
            'id_orden_pago.uuid' => 'El identificador de la orden de pago no es válido.',
            'id_orden_pago.required_without' => 'Debe indicar la orden de pago que desea simular.',
            'numero_orden.required_without' => 'Debe indicar la orden de pago que desea simular.',
        ]);

        $ci = trim($validated['ci']);
        $codigo = trim($validated['codigo']);
        $idOrden = isset($validated['id_orden_pago']) ? trim((string) $validated['id_orden_pago']) : '';
        $numeroOrden = isset($validated['numero_orden']) ? trim((string) $validated['numero_orden']) : '';

        $expediente = $this->buscarPorCiYCodigoPublico($ci, $codigo);

        if (! $expediente) {
            Auditoria::registrar(
                'SIMULAR_PAGO',
                'consulta/simular-pago',
                "{$ci}_{$codigo}",
                "Intento de simulación de pago sin coincidencia para CI {$ci} y código {$codigo}.",
                null,
                'FALLO'
            );

            return response()->json([
                'mensaje' => 'No se encontró un expediente que coincida con el C.I. y código proporcionados.',
            ], 404);
        }

        $expediente->verificarNoCerrado();

        $resultado = DB::transaction(function () use ($expediente, $idOrden, $numeroOrden, $ci, $request): array {
            $query = OrdenPago::where('id_expediente', $expediente->id_expediente);

            if ($idOrden !== '') {
                $query->where('id_orden_pago', $idOrden);
            }

            if ($numeroOrden !== '') {
                $query->where('numero_orden', $numeroOrden);
            }

            $orden = $query->lockForUpdate()->first();

            if (! $orden) {
                throw new HttpResponseException(response()->json([
                    'mensaje' => 'La orden de pago indicada no pertenece al expediente consultado.',
                ], 404));
            }

            $orden->load('recibo');

            if ($orden->recibo?->estado === 'VALIDADO') {
                throw new HttpResponseException(response()->json([
                    'mensaje' => 'La orden de pago ya cuenta con un recibo validado.',
                ], 422));
            }

            if ($orden->estado !== 'PENDIENTE') {
                $mensajeEstado = $orden->estado === 'ANULADA'
                    ? 'No se puede simular el pago de una orden que fue anulada.'
                    : 'La orden de pago ya se encuentra pagada.';

                throw new HttpResponseException(response()->json([
                    'mensaje' => $mensajeEstado,
                ], 422));
            }

            if ($orden->recibo !== null) {
                throw new HttpResponseException(response()->json([
                    'mensaje' => 'La orden ya tiene un recibo registrado en ventanilla pendiente de revisión.',
                ], 422));
            }

            do {
                $numeroRecibo = 'SIM-'.now()->format('YmdHis').'-'.strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
            } while (Recibo::where('numero_recibo', $numeroRecibo)->exists());

            $recibo = Recibo::create([
                'id_orden_pago' => $orden->id_orden_pago,
                'numero_recibo' => $numeroRecibo,
                'fecha_recibo' => now()->toDateString(),
                'monto' => $orden->monto_total,
                'estado' => 'VALIDADO',
                'motivo_observacion' => 'PAGO SIMULADO ELECTRÓNICO - SIN VALOR REAL',
                'id_usuario_registra' => null,
                'id_usuario_valida' => null,
                'fecha_validacion' => now(),
            ]);

            $orden->update(['estado' => 'PAGADA']);
            $expediente->recalcularEstadoSegunCotejo(null, $request->ip());

            Auditoria::registrar(
                'SIMULAR_PAGO',
                'ordenes_pago',
                $orden->id_orden_pago,
                "Simulación de pago electrónico sin valor real completada para orden {$orden->numero_orden} (Recibo {$recibo->numero_recibo}, Monto {$orden->monto_total} Bs, CI {$ci}).",
                null
            );

            return [
                'orden' => $orden,
                'recibo' => $recibo,
            ];
        });

        return response()->json([
            'mensaje' => 'Pago electrónico simulado correctamente. Recuerde que esta operación es académica y no tiene valor financiero real.',
            'aviso_simulacion' => 'Simulación académica: esta transacción es ficticia y no tiene valor financiero real.',
            'orden_pago' => [
                'id_orden_pago' => $resultado['orden']->id_orden_pago,
                'numero_orden' => $resultado['orden']->numero_orden,
                'estado' => $resultado['orden']->estado,
                'monto_total' => number_format((float) $resultado['orden']->monto_total, 2, '.', ''),
            ],
            'recibo' => [
                'numero_recibo' => $resultado['recibo']->numero_recibo,
                'estado' => $resultado['recibo']->estado,
                'monto' => number_format((float) $resultado['recibo']->monto, 2, '.', ''),
                'fecha_recibo' => optional($resultado['recibo']->fecha_recibo)->format('d/m/Y'),
                'es_simulado' => true,
            ],
        ]);
    }

    public function subsanarPublico(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ci' => ['required', 'string', 'max:20'],
            'codigo' => ['required', 'string', 'max:30'],
            'id_documento' => ['nullable', 'uuid'],
            'archivo' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:2048'],
            'aclaracion' => ['nullable', 'string', 'max:1000'],
        ], [
            'ci.required' => 'Debe ingresar el C.I. del postulante.',
            'codigo.required' => 'Debe ingresar el código de expediente o pre-registro.',
            'id_documento.uuid' => 'El identificador del documento no es válido.',
            'archivo.file' => 'El archivo adjunto no es válido.',
            'archivo.mimes' => 'Solo se permiten archivos PDF, JPG, JPEG, PNG o WEBP.',
            'archivo.max' => 'El archivo supera los 2 MB permitidos.',
            'aclaracion.max' => 'La nota aclaratoria no puede superar los 1000 caracteres.',
        ]);

        $ci = trim($validated['ci']);
        $codigo = trim($validated['codigo']);
        $aclaracion = trim((string) ($validated['aclaracion'] ?? ''));

        if (! $request->hasFile('archivo') && $aclaracion === '') {
            return response()->json([
                'mensaje' => 'Debe adjuntar un archivo corregido o escribir una nota aclaratoria.',
            ], 422);
        }

        $expediente = $this->buscarPorCiYCodigoPublico($ci, $codigo);
        if (! $expediente) {
            return response()->json([
                'mensaje' => 'No se encontró un expediente que coincida con el C.I. y código proporcionados.',
            ], 404);
        }

        $expediente->verificarNoCerrado();

        $idDocumento = $validated['id_documento'] ?? null;
        $ip = $request->ip();

        if ($idDocumento) {
            $documento = DocumentoRecibido::where('id_documento', $idDocumento)
                ->where('id_expediente', $expediente->id_expediente)
                ->first();

            if (! $documento) {
                return response()->json(['mensaje' => 'El documento indicado no pertenece a este expediente.'], 404);
            }

            if ($documento->estado !== 'OBSERVADO') {
                return response()->json(['mensaje' => 'Este documento no tiene observaciones pendientes de corrección.'], 422);
            }

            DB::transaction(function () use ($request, $documento, $expediente, $aclaracion, $ip): void {
                $actualizacion = [
                    'estado' => 'PENDIENTE',
                    'observacion' => $aclaracion !== '' ? 'Aclaración del postulante: '.$aclaracion : null,
                ];

                if ($request->hasFile('archivo')) {
                    $actualizacion['archivo_digital'] = $request->file('archivo')
                        ->store('documentos/'.$expediente->id_expediente, 'public');
                }

                $documento->update($actualizacion);

                $nombreRequisito = $documento->nombre_requisito_historico;
                Alerta::where('id_expediente', $expediente->id_expediente)
                    ->where('tipo', 'DOCUMENTO_OBSERVADO')
                    ->where('resuelta', false)
                    ->where('mensaje', 'like', "El documento '{$nombreRequisito}' fue observado.%")
                    ->update(['resuelta' => true]);

                $expediente->recalcularEstadoSegunCotejo(null, $ip);
            });

            Auditoria::registrar(
                'corregir_observacion_publica',
                'expedientes',
                $expediente->id_expediente,
                "Corrección enviada por el postulante para el documento '{$documento->nombre_requisito_historico}'.",
                null
            );

            return response()->json([
                'mensaje' => 'Corrección enviada correctamente. El documento pasó a revisión en ventanilla.',
                'estado_expediente' => $expediente->fresh()->estado,
            ]);
        }

        if ($aclaracion === '') {
            return response()->json([
                'mensaje' => 'Debe escribir una nota aclaratoria para corregir la observación de su ficha.',
            ], 422);
        }

        $formulario = Formulario::where('id_expediente', $expediente->id_expediente)->first();
        if (! $formulario || $formulario->estado !== 'OBSERVADO') {
            return response()->json([
                'mensaje' => 'La ficha del expediente no tiene observaciones pendientes de corrección.',
            ], 422);
        }

        DB::transaction(function () use ($formulario, $expediente, $aclaracion, $ip): void {
            $datos = is_array($formulario->datos_json) ? $formulario->datos_json : [];
            $datos['aclaracion_postulante'] = $aclaracion;

            $formulario->update([
                'datos_json' => $datos,
                'estado' => 'PENDIENTE',
                'observacion' => 'Aclaración del postulante: '.$aclaracion,
            ]);

            Alerta::where('id_expediente', $expediente->id_expediente)
                ->where('tipo', 'FORMULARIO_OBSERVADO')
                ->where('resuelta', false)
                ->update(['resuelta' => true]);

            $expediente->recalcularEstadoSegunCotejo(null, $ip);
        });

        Auditoria::registrar(
            'corregir_observacion_publica',
            'expedientes',
            $expediente->id_expediente,
            "Aclaración de ficha enviada por el postulante (CI {$ci}).",
            null
        );

        return response()->json([
            'mensaje' => 'Nota aclaratoria enviada correctamente. Tu ficha pasó a revisión en ventanilla.',
            'estado_expediente' => $expediente->fresh()->estado,
        ]);
    }

    private function buscarPorCiYCodigoPublico(string $ci, string $codigo): ?Expediente
    {
        if ($ci === '' || $codigo === '') {
            return null;
        }

        return Expediente::with(['postulante', 'carrera', 'gestion'])
            ->whereHas('postulante', fn ($q) => $q->where('ci', $ci))
            ->where(function ($q) use ($codigo): void {
                $q->where('codigo_preregistro', $codigo)
                    ->orWhere('codigo_expediente', $codigo);
            })
            ->orderByDesc('fecha_registro')
            ->first();
    }

    private function timelineSimplificado(Expediente $expediente): array
    {
        $timeline = [
            [
                'accion' => 'Pre-registro recibido',
                'fecha' => optional($expediente->fecha_registro)->format('d/m/Y H:i'),
            ],
        ];

        if ($expediente->fecha_cierre) {
            $timeline[] = [
                'accion' => 'Expediente cerrado',
                'fecha' => optional($expediente->fecha_cierre)->format('d/m/Y H:i'),
            ];
        }

        return $timeline;
    }

    private function ciParcial(?string $ci): string
    {
        $ci = trim((string) $ci);

        if ($ci === '') {
            return '—';
        }

        return substr($ci, 0, 4).'****';
    }

    private function consultarEstadoPublico(string $ci, string $codigo): JsonResponse
    {
        $expediente = Expediente::with([
            'postulante:id_postulante,ci,nombres,apellidos',
            'carrera:id_carrera,codigo,plan,nombre,tipo',
            'gestion:id_gestion,nombre,tipo',
            'formulario:id_formulario,id_expediente,datos_json,estado,observacion',
            'documentos.requisito:id_requisito,nombre,obligatorio',
            'ordenesPago.conceptos',
            'ordenesPago.recibo',
            'ubicacion:id_ubicacion,id_expediente,estado',
        ])
            ->whereHas('postulante', fn ($q) => $q->where('ci', $ci))
            ->where(function ($q) use ($codigo): void {
                $q->where('codigo_preregistro', $codigo)
                    ->orWhere('codigo_expediente', $codigo);
            })
            ->orderByDesc('fecha_registro')
            ->first();

        $criterio = "CI {$ci} y código {$codigo}";

        if (! $expediente) {
            Auditoria::registrar(
                'consultar_estado_publico',
                'consulta/estado',
                "{$ci}_{$codigo}",
                "Consulta pública sin resultados mediante {$criterio}.",
                null,
                'FALLO'
            );

            return response()->json(['mensaje' => 'No se encontró un expediente que coincida con el C.I. y código proporcionados.'], 404);
        }

        Auditoria::registrar(
            'consultar_estado_publico',
            'expedientes',
            $expediente->id_expediente,
            "Consulta pública de estado mediante {$criterio}.",
            null
        );

        $documentosModelo = $expediente->documentos;
        $documentos = $documentosModelo->map(fn ($documento) => [
            'id_documento' => $documento->id_documento,
            'nombre' => $documento->nombre_requisito_historico,
            'estado' => $documento->estado,
            'observacion' => $documento->observacion,
            'recibido_fisico' => (bool) $documento->recibido_fisico,
            'presentado_fisico' => (bool) $documento->recibido_fisico,
            'archivo_digital' => $documento->archivo_digital,
            'obligatorio' => $documento->obligatorio_requisito_historico,
            'fecha_validacion' => optional($documento->fecha_validacion)->format('d/m/Y H:i'),
        ])->values();

        $validados = $documentos->where('estado', 'VALIDADO')->values()->all();
        $observados = $documentos->where('estado', 'OBSERVADO')->values()->all();
        $pendientes = $documentos->whereIn('estado', ['PENDIENTE', 'RECIBIDO'])->values()->all();

        $idsDocumentados = $documentosModelo->pluck('id_requisito')->all();

        foreach (RequisitosSnapshot::requisitos($expediente) as $requisito) {
            if (! $requisito['obligatorio'] || ! $requisito['activo'] || in_array($requisito['id_requisito'], $idsDocumentados, true)) {
                continue;
            }

            $pendientes[] = [
                'id_documento' => null,
                'nombre' => $requisito['nombre'],
                'estado' => 'PENDIENTE',
                'observacion' => null,
                'recibido_fisico' => false,
                'presentado_fisico' => false,
                'archivo_digital' => null,
                'obligatorio' => true,
                'fecha_validacion' => null,
            ];
        }

        $resumenPagos = PagosSecuenciales::resumenExpediente($expediente);

        $ordenesPago = $expediente->ordenesPago->map(function ($orden) use ($expediente) {
            $recibo = $orden->recibo;
            $meta = PagosSecuenciales::metadatosDeOrden($orden);
            $permiteSimular = ! $expediente->estaCerrado()
                && $orden->estado === 'PENDIENTE'
                && $recibo === null;

            return [
                'id_orden_pago' => $orden->id_orden_pago,
                'numero_orden' => $orden->numero_orden,
                'etapa_orden' => $meta['etapa_orden'],
                'modalidad_pago' => $meta['modalidad_pago'],
                'modalidad_label' => $meta['modalidad_label'],
                'numero_registro' => $meta['numero_registro'],
                'estado' => $orden->estado,
                'monto_total' => number_format((float) $orden->monto_total, 2, '.', ''),
                'permite_simular' => $permiteSimular,
                'conceptos' => $orden->conceptos
                    ->pluck('nombre')
                    ->filter()
                    ->values()
                    ->all(),
                'recibo' => $recibo ? [
                    'numero_recibo' => $recibo->numero_recibo,
                    'estado' => $recibo->estado,
                    'monto' => number_format((float) $recibo->monto, 2, '.', ''),
                    'fecha_recibo' => optional($recibo->fecha_recibo)->format('d/m/Y'),
                    'motivo_observacion' => $recibo->motivo_observacion,
                    'es_simulado' => str_starts_with((string) $recibo->numero_recibo, 'SIM-'),
                ] : null,
            ];
        })->values();

        $pagosValidados = $resumenPagos['ambos_validados'];

        $tieneUbicacion = $expediente->ubicacion !== null;
        $documentosOk = count($observados) === 0 && count($pendientes) === 0 && count($validados) > 0;
        $listo = $expediente->estado === 'LISTO_REGISTRO';

        $timeline = [
            [
                'clave' => 'pre_registro',
                'etiqueta' => 'Pre-Registro recibido',
                'completado' => true,
                'detalle' => optional($expediente->fecha_registro)->format('d/m/Y H:i'),
            ],
            [
                'clave' => 'documentos',
                'etiqueta' => 'Documentos',
                'completado' => $documentosOk,
                'detalle' => count($validados).' aprobado(s), '.count($observados).' observado(s), '.count($pendientes).' pendiente(s).',
            ],
            [
                'clave' => 'pagos',
                'etiqueta' => 'Pagos',
                'completado' => $pagosValidados,
                'detalle' => $resumenPagos['mensaje_postulante'],
            ],
            [
                'clave' => 'archivo',
                'etiqueta' => 'Archivo Físico',
                'completado' => $tieneUbicacion,
                'detalle' => $tieneUbicacion
                    ? 'Expediente resguardado en archivo institucional.'
                    : 'Pendiente de resguardo en archivo físico.',
            ],
            [
                'clave' => 'listo',
                'etiqueta' => 'Listo para Registro',
                'completado' => $listo,
                'detalle' => $listo ? 'Expediente cerrado por el Encargado.' : 'El expediente aún no ha sido cerrado.',
            ],
        ];

        $observacionFormulario = $expediente->formulario?->observacion
            ?? data_get($expediente->formulario?->datos_json, 'observacion_formulario');

        return response()->json([
            'expediente' => [
                'codigo_preregistro' => $expediente->codigo_preregistro,
                'codigo_expediente' => $expediente->codigo_expediente,
                'estado' => $expediente->estado,
                'estado_legible' => EstadoExpediente::etiqueta($expediente->estado),
                'origen' => $expediente->origen,
                'fecha_registro' => optional($expediente->fecha_registro)->format('d/m/Y H:i'),
                'postulante' => [
                    'nombres' => $expediente->postulante?->nombres,
                    'apellidos' => $expediente->postulante?->apellidos,
                ],
                'carrera' => [
                    'nombre' => $expediente->carrera?->nombre,
                    'codigo' => $expediente->carrera?->codigo,
                ],
                'gestion' => [
                    'nombre' => $expediente->gestion?->nombre,
                ],
                'tipo_tramite' => [
                    'nombre' => 'Trámite Oficial de Ingreso Libre',
                ],
            ],
            'formulario' => [
                'estado' => $expediente->formulario?->estado ?? 'PENDIENTE',
                'observacion' => $observacionFormulario,
            ],
            'observacion_formulario' => $observacionFormulario,
            'documentos' => [
                'validados' => $validados,
                'observados' => $observados,
                'pendientes' => $pendientes,
                'detalle' => $documentos->all(),
            ],
            'pagos' => [
                'validado' => $pagosValidados,
                'orden1_aceptada' => $resumenPagos['orden1_aceptada'],
                'orden2_aceptada' => $resumenPagos['orden2_aceptada'],
                'ambos_validados' => $resumenPagos['ambos_validados'],
                'estado_secuencial' => $resumenPagos['estado_secuencial'],
                'mensaje_postulante' => $resumenPagos['mensaje_postulante'],
                'ordenes' => $ordenesPago,
            ],
            'timeline' => $timeline,
            'estado_legible' => EstadoExpediente::etiqueta($expediente->estado),
        ]);
    }

    private function requisitoSnapshot(Expediente $expediente, string $idRequisito): array
    {
        $snapshot = collect($expediente->requisitos_snapshot ?? [])->firstWhere('id_requisito', $idRequisito);

        if ($snapshot) {
            return [
                'nombre' => (string) ($snapshot['nombre'] ?? 'Documento'),
                'obligatorio' => (bool) ($snapshot['obligatorio'] ?? false),
            ];
        }

        $requisito = RequisitosSnapshot::requisitos($expediente)->firstWhere('id_requisito', $idRequisito)
            ?? Requisito::find($idRequisito);

        return [
            'nombre' => (string) (is_array($requisito) ? ($requisito['nombre'] ?? 'Documento') : ($requisito?->nombre ?? 'Documento')),
            'obligatorio' => (bool) (is_array($requisito) ? ($requisito['obligatorio'] ?? false) : ($requisito?->obligatorio ?? false)),
        ];
    }
}
