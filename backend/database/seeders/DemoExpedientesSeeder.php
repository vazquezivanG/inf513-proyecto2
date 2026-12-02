<?php

namespace Database\Seeders;

use App\Models\Alerta;
use App\Models\Carrera;
use App\Models\ConceptoPago;
use App\Models\DocumentoRecibido;
use App\Models\Expediente;
use App\Models\Formulario;
use App\Models\Gestion;
use App\Models\OrdenPago;
use App\Models\Postulante;
use App\Models\Recibo;
use App\Models\UbicacionArchivo;
use App\Models\Usuario;
use App\Support\FichaUagrmData;
use App\Support\RequisitosSnapshot;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DemoExpedientesSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $gestion = Gestion::where('nombre', 'I/2027')->firstOrFail();
            $carrera = Carrera::where('codigo', '187')->where('plan', '4')->firstOrFail();
            $requisitos = RequisitosSnapshot::paraCarrera($carrera);
            $encargado = Usuario::where('ci', '12345678')->firstOrFail();
            $conceptos = ConceptoPago::where('activo', true)->orderBy('nombre')->get();

            if ($conceptos->count() < 2) {
                throw new RuntimeException('Se requieren al menos dos conceptos de pago activos para sembrar los expedientes demostrativos.');
            }

            $casos = [
                [
                    'ci' => '99990071',
                    'nombres' => 'Ana Demo',
                    'apellidos' => 'Pre Registro',
                    'email' => 'ana.demo@fich.example',
                    'codigo_pre' => 'PRE-2027-9001',
                    'codigo_exp' => 'EXP-2027-9001',
                    'estado' => 'PRE_REGISTRADO',
                    'formulario' => 'PENDIENTE',
                    'observado' => false,
                    'completo' => false,
                    'cerrado' => false,
                    'extranjero' => false,
                ],
                [
                    'ci' => '99990072',
                    'nombres' => 'Bruno Demo',
                    'apellidos' => 'Documento Observado',
                    'email' => 'bruno.demo@fich.example',
                    'codigo_pre' => 'PRE-2027-9002',
                    'codigo_exp' => 'EXP-2027-9002',
                    'estado' => 'OBSERVADO',
                    'formulario' => 'OBSERVADO',
                    'observado' => true,
                    'completo' => false,
                    'cerrado' => false,
                    'extranjero' => true,
                ],
                [
                    'ci' => '99990073',
                    'nombres' => 'Camila Demo',
                    'apellidos' => 'Expediente Aprobado',
                    'email' => 'camila.demo@fich.example',
                    'codigo_pre' => 'PRE-2027-9003',
                    'codigo_exp' => 'EXP-2027-9003',
                    'estado' => 'APROBADO',
                    'formulario' => 'APROBADO',
                    'observado' => false,
                    'completo' => true,
                    'cerrado' => false,
                    'extranjero' => false,
                ],
                [
                    'ci' => '99990074',
                    'nombres' => 'Diego Demo',
                    'apellidos' => 'Expediente Cerrado',
                    'email' => 'diego.demo@fich.example',
                    'codigo_pre' => 'PRE-2027-9004',
                    'codigo_exp' => 'EXP-2027-9004',
                    'estado' => 'LISTO_REGISTRO',
                    'formulario' => 'APROBADO',
                    'observado' => false,
                    'completo' => true,
                    'cerrado' => true,
                    'extranjero' => false,
                ],
            ];

            foreach ($casos as $indice => $caso) {
                $this->sincronizarCaso(
                    $caso,
                    $indice,
                    $gestion->id_gestion,
                    $carrera->id_carrera,
                    $requisitos,
                    $encargado,
                    $conceptos
                );
            }
        });

        $this->command?->info('Cuatro expedientes demo sincronizados: PRE-2027-9001 a PRE-2027-9004; CI 99990071 a 99990074.');
    }

    private function sincronizarCaso(
        array $caso,
        int $indice,
        string $idGestion,
        string $idCarrera,
        array $requisitos,
        Usuario $encargado,
        Collection $conceptos
    ): void {
        $postulante = Postulante::firstOrNew(['ci' => $caso['ci']]);
        if ($postulante->exists && $postulante->email !== $caso['email']) {
            throw new RuntimeException("El C.I. {$caso['ci']} ya pertenece a un registro que no es de demostración.");
        }

        $postulante->fill([
            'nombres' => $caso['nombres'],
            'apellidos' => $caso['apellidos'],
            'email' => $caso['email'],
            'telefono' => '7000007'.($indice + 1),
            'colegio_procedencia' => 'Unidad Educativa Demo',
            'created_at' => now()->subDays(10 - $indice),
        ]);
        $postulante->save();
        $ficha = $this->fichaDemo($caso, $indice);
        $postulante->fill(FichaUagrmData::atributosPostulante($ficha))->save();

        $expediente = Expediente::firstOrNew(['codigo_preregistro' => $caso['codigo_pre']]);
        if ($expediente->exists && $expediente->id_postulante !== $postulante->id_postulante) {
            throw new RuntimeException("El código {$caso['codigo_pre']} ya pertenece a otro expediente.");
        }
        $expedienteConCodigo = Expediente::where('codigo_expediente', $caso['codigo_exp'])->first();
        if ($expedienteConCodigo && $expedienteConCodigo->id_postulante !== $postulante->id_postulante) {
            throw new RuntimeException("El código {$caso['codigo_exp']} ya pertenece a otro expediente.");
        }

        $expediente->fill([
            'id_postulante' => $postulante->id_postulante,
            'id_carrera' => $idCarrera,
            'id_gestion' => $idGestion,
            'requisitos_snapshot' => $requisitos,
            'codigo_expediente' => $caso['codigo_exp'],
            'codigo_preregistro' => $caso['codigo_pre'],
            'origen' => 'WEB',
            'estado' => $caso['estado'],
            'fecha_registro' => now()->subDays(8 - $indice),
            'id_usuario_cierre' => $caso['cerrado'] ? $encargado->id_usuario : null,
            'fecha_cierre' => $caso['cerrado'] ? now()->subDay() : null,
        ]);
        $expediente->save();

        Formulario::updateOrCreate(
            ['id_expediente' => $expediente->id_expediente],
            [
                'datos_json' => $ficha,
                'estado' => $caso['formulario'],
                'observacion' => $caso['observado'] ? 'Verificar la legibilidad del documento presentado.' : null,
                'created_at' => now()->subDays(7 - $indice),
            ]
        );

        foreach ($requisitos as $numero => $requisito) {
            $estadoDocumento = $caso['completo']
                ? 'VALIDADO'
                : ($caso['observado'] && $numero === 0 ? 'OBSERVADO' : 'PENDIENTE');

            DocumentoRecibido::updateOrCreate(
                [
                    'id_expediente' => $expediente->id_expediente,
                    'id_requisito' => $requisito['id_requisito'],
                ],
                [
                    'nombre_requisito_snapshot' => $requisito['nombre'],
                    'obligatorio_snapshot' => $requisito['obligatorio'],
                    'recibido_fisico' => $caso['completo'],
                    'estado' => $estadoDocumento,
                    'observacion' => $estadoDocumento === 'OBSERVADO' ? 'Documento ilegible; presentar una copia clara.' : null,
                    'id_usuario_valida' => $caso['completo'] ? $encargado->id_usuario : null,
                    'fecha_validacion' => $caso['completo'] ? now()->subDays(2) : null,
                    'created_at' => now()->subDays(6 - $indice),
                ]
            );
        }

        if ($caso['observado']) {
            Alerta::updateOrCreate(
                ['id_expediente' => $expediente->id_expediente, 'tipo' => 'DEMO_DOCUMENTO_OBSERVADO'],
                [
                    'mensaje' => 'Demo: documento observado, se requiere una copia legible.',
                    'resuelta' => false,
                    'created_at' => now()->subDays(3),
                ]
            );
        }

        if (! $caso['completo']) {
            return;
        }

        $montoTotal = (float) $conceptos[0]->monto + (float) $conceptos[1]->monto;
        $numeroOrden = 'ORD-DEMO-2027-900'.($indice + 1);
        $orden = OrdenPago::firstOrNew(['numero_orden' => $numeroOrden]);
        if ($orden->exists && $orden->id_expediente !== $expediente->id_expediente) {
            throw new RuntimeException("La orden {$numeroOrden} ya pertenece a otro expediente.");
        }
        $orden->fill([
            'id_expediente' => $expediente->id_expediente,
            'monto_total' => $montoTotal,
            'estado' => 'PAGADA',
            'created_at' => now()->subDays(4),
        ]);
        $orden->save();

        $pivotConceptos = [];
        foreach ([$conceptos[0], $conceptos[1]] as $concepto) {
            $pivotConceptos[$concepto->id_concepto] = [
                'monto' => $concepto->monto,
            ];
        }
        $orden->conceptos()->sync($pivotConceptos);

        $numeroRecibo = 'REC-DEMO-2027-900'.($indice + 1);
        $recibo = Recibo::firstOrNew(['numero_recibo' => $numeroRecibo]);
        if ($recibo->exists && $recibo->id_orden_pago !== $orden->id_orden_pago) {
            throw new RuntimeException("El recibo {$numeroRecibo} ya pertenece a otra orden.");
        }
        $recibo->fill([
            'id_orden_pago' => $orden->id_orden_pago,
            'fecha_recibo' => now()->subDays(3)->toDateString(),
            'monto' => $montoTotal,
            'estado' => 'VALIDADO',
            'id_usuario_registra' => $encargado->id_usuario,
            'id_usuario_valida' => $encargado->id_usuario,
            'fecha_validacion' => now()->subDays(2),
        ]);
        $recibo->save();

        $gabinete = 'DEMO';
        $cajon = '2027';
        $posicion = 'EXP-'.($indice + 1);
        $ubicacionOcupada = UbicacionArchivo::where('gabinete', $gabinete)
            ->where('cajon', $cajon)
            ->where('posicion', $posicion)
            ->where('id_expediente', '!=', $expediente->id_expediente)
            ->exists();
        if ($ubicacionOcupada) {
            throw new RuntimeException("La ubicación {$gabinete}/{$cajon}/{$posicion} ya está ocupada.");
        }

        UbicacionArchivo::updateOrCreate(
            ['id_expediente' => $expediente->id_expediente],
            [
                'gabinete' => $gabinete,
                'cajon' => $cajon,
                'posicion' => $posicion,
                'estado' => 'EN_ARCHIVO',
                'updated_at' => now()->subDay(),
            ]
        );
    }

    private function fichaDemo(array $caso, int $indice): array
    {
        $apellidos = preg_split('/\s+/', trim($caso['apellidos'])) ?: [];
        $extranjero = $caso['extranjero'];

        return [
            'forma_ingreso' => ['CUP_PSA', 'BACHILLER_PROVINCIA', 'CONVENIO', 'OTRAS'][$indice],
            'carrera' => [
                'codigo_carrera' => '187',
                'plan_carrera' => '4',
                'nombre_carrera' => 'Ingeniería de Sistemas',
                'lugar_provincia_estudiar' => 'Camiri',
            ],
            'datos_personales' => [
                'apellido_paterno' => $apellidos[0] ?? '',
                'apellido_materno' => implode(' ', array_slice($apellidos, 1)),
                'nombres' => $caso['nombres'],
                'celular' => '7000007'.($indice + 1),
                'email' => $caso['email'],
                'registro' => 'DEMO-2027-'.str_pad((string) ($indice + 1), 4, '0', STR_PAD_LEFT),
                'sem_ingreso' => 1,
                'anio_ingreso' => 2027,
            ],
            'seguro_salud' => [
                'tiene_seguro' => $indice % 2 === 0 ? 'SI' : 'NO',
                'nombre_seguro' => $indice % 2 === 0 ? 'Caja Nacional de Salud' : null,
                'codigo_seguro' => $indice % 2 === 0 ? 'CNS-001' : null,
                'codigo_asegurado' => $indice % 2 === 0 ? 'ASEG-001' : null,
            ],
            'documento_identidad' => [
                'tipo_documento' => $extranjero ? 'EXTRANJERO' : 'NACIONAL',
                'ci' => $caso['ci'],
                'expedicion_ci' => $extranjero ? null : 'SC',
                'pais_emision' => $extranjero ? 'Argentina' : null,
                'codigo_pais' => $extranjero ? 'ARG' : null,
                'pais_nacimiento' => $extranjero ? 'Argentina' : 'Bolivia',
                'fecha_nacimiento' => '2007-04-15',
                'sexo' => $indice % 2 === 0 ? 'FEMENINO' : 'MASCULINO',
                'estado_civil' => 'SOLTERO',
                'nacionalidad' => $extranjero ? 'Argentina' : 'Boliviana',
                'dpto_nacimiento' => $extranjero ? null : 'Santa Cruz',
                'cod_dpto_nacimiento' => $extranjero ? null : '07',
                'provincia_nacimiento' => $extranjero ? null : 'Andrés Ibáñez',
                'cod_prov_nacimiento' => $extranjero ? null : '0701',
                'grupo_sanguineo' => 'O',
                'factor_sanguineo' => 'POS',
            ],
            'direccion_actual' => [
                'zona' => 'Centro',
                'avenida' => 'Av. Principal',
                'barrio' => 'Universitario',
                'calle' => 'Calle 1',
                'numero_domicilio' => (string) (100 + $indice),
            ],
            'unidad_educativa' => [
                'nombre_unidad_educativa' => 'Unidad Educativa Demo',
                'departamento_ue' => $extranjero ? 'Santa Cruz' : 'Santa Cruz',
                'provincia_ue' => $extranjero ? 'Andrés Ibáñez' : 'Andrés Ibáñez',
                'direccion_ue' => 'Zona Central',
                'tipo_unidad_educativa' => 'FISCAL',
                'turno_unidad_educativa' => 'MANANA',
                'anio_egreso' => '2024',
                'numero_titulo' => 'TIT-DEMO-2024',
                'fecha_emision_titulo' => '2024-12-10',
                'universidad_seduca' => 'Seduca Demo',
                'cod_universidad_seduca' => 'SD-001',
            ],
            'es_demo' => true,
        ];
    }
}
