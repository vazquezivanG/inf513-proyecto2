<?php

namespace App\Support;

use App\Models\Carrera;
use App\Models\Expediente;

class FichaUagrmData
{
    public static function paraExpediente(
        array $datos,
        ?Carrera $carrera = null,
        ?Expediente $expediente = null
    ): array {
        $postulante = $expediente?->postulante;
        $gestion = $expediente?->gestion;
        $periodo = GestionVigente::parsearPeriodo($gestion);
        $semestre = $periodo['semestre'];
        $anio = $periodo['anio'];

        $base = [
            'forma_ingreso' => null,
            'otra_forma_ingreso' => null,
            'carrera' => [
                'codigo_carrera' => $carrera?->codigo ?? $expediente?->carrera?->codigo,
                'plan_carrera' => $carrera?->plan ?? $expediente?->carrera?->plan,
                'nombre_carrera' => $carrera?->nombre ?? $expediente?->carrera?->nombre,
                'lugar_provincia_estudiar' => 'Camiri',
            ],
            'datos_personales' => [
                'apellido_paterno' => $postulante?->apellido_paterno,
                'apellido_materno' => $postulante?->apellido_materno,
                'nombres' => $postulante?->nombres,
                'celular' => $postulante?->telefono,
                'email' => $postulante?->email,
                'registro' => null,
                'sem_ingreso' => $semestre,
                'anio_ingreso' => $anio,
            ],
            'seguro_salud' => [
                'tiene_seguro' => null,
                'nombre_seguro' => null,
                'codigo_seguro' => null,
                'codigo_asegurado' => null,
            ],
            'documento_identidad' => [
                'tipo_documento' => $postulante?->tipo_documento ?? 'NACIONAL',
                'ci' => $postulante?->ci,
                'expedicion_ci' => $postulante?->expedicion_ci,
                'pais_emision' => $postulante?->pais_emision,
                'codigo_pais' => $postulante?->codigo_pais,
                'pais_nacimiento' => $postulante?->pais_nacimiento ?? 'Bolivia',
                'fecha_nacimiento' => optional($postulante?->fecha_nacimiento)->format('Y-m-d'),
                'sexo' => $postulante?->sexo,
                'estado_civil' => $postulante?->estado_civil,
                'nacionalidad' => $postulante?->nacionalidad,
                'dpto_nacimiento' => $postulante?->dpto_nacimiento,
                'cod_dpto_nacimiento' => $postulante?->cod_dpto_nacimiento,
                'provincia_nacimiento' => $postulante?->provincia_nacimiento,
                'cod_prov_nacimiento' => $postulante?->cod_prov_nacimiento,
                'grupo_sanguineo' => $postulante?->grupo_sanguineo,
                'factor_sanguineo' => $postulante?->factor_sanguineo,
            ],
            'direccion_actual' => [
                'zona' => $postulante?->zona,
                'avenida' => $postulante?->avenida,
                'barrio' => $postulante?->barrio,
                'calle' => $postulante?->calle,
                'numero_domicilio' => $postulante?->numero_domicilio,
            ],
            'unidad_educativa' => [
                'nombre_unidad_educativa' => $postulante?->colegio_procedencia,
                'departamento_ue' => null,
                'provincia_ue' => null,
                'direccion_ue' => null,
                'tipo_unidad_educativa' => null,
                'turno_unidad_educativa' => null,
                'anio_egreso' => null,
                'numero_titulo' => null,
                'fecha_emision_titulo' => null,
                'universidad_seduca' => null,
                'cod_universidad_seduca' => null,
            ],
        ];

        return array_replace_recursive($base, $datos);
    }

    public static function atributosPostulante(array $datos): array
    {
        $grupos = [
            'datos_personales' => [
                'apellido_paterno' => 'apellido_paterno',
                'apellido_materno' => 'apellido_materno',
                'nombres' => 'nombres',
                'celular' => 'telefono',
                'email' => 'email',
            ],
            'documento_identidad' => [
                'tipo_documento' => 'tipo_documento',
                'expedicion_ci' => 'expedicion_ci',
                'pais_emision' => 'pais_emision',
                'codigo_pais' => 'codigo_pais',
                'pais_nacimiento' => 'pais_nacimiento',
                'fecha_nacimiento' => 'fecha_nacimiento',
                'sexo' => 'sexo',
                'estado_civil' => 'estado_civil',
                'nacionalidad' => 'nacionalidad',
                'dpto_nacimiento' => 'dpto_nacimiento',
                'cod_dpto_nacimiento' => 'cod_dpto_nacimiento',
                'provincia_nacimiento' => 'provincia_nacimiento',
                'cod_prov_nacimiento' => 'cod_prov_nacimiento',
                'grupo_sanguineo' => 'grupo_sanguineo',
                'factor_sanguineo' => 'factor_sanguineo',
            ],
            'direccion_actual' => [
                'zona' => 'zona',
                'avenida' => 'avenida',
                'barrio' => 'barrio',
                'calle' => 'calle',
                'numero_domicilio' => 'numero_domicilio',
            ],
            'unidad_educativa' => [
                'nombre_unidad_educativa' => 'colegio_procedencia',
            ],
        ];

        $atributos = [];
        foreach ($grupos as $grupo => $campos) {
            $valores = $datos[$grupo] ?? [];
            foreach ($campos as $origen => $destino) {
                if (array_key_exists($origen, $valores)) {
                    $atributos[$destino] = $valores[$origen];
                }
            }
        }

        return $atributos;
    }

    public static function validationRules(string $root = 'datos_formulario'): array
    {
        $rules = [];
        $camposTexto = [
            'otra_forma_ingreso' => 150,
            'carrera.codigo_carrera' => 20,
            'carrera.plan_carrera' => 80,
            'carrera.nombre_carrera' => 150,
            'carrera.lugar_provincia_estudiar' => 150,
            'datos_personales.apellido_paterno' => 80,
            'datos_personales.apellido_materno' => 80,
            'datos_personales.nombres' => 100,
            'datos_personales.celular' => 20,
            'datos_personales.email' => 150,
            'datos_personales.registro' => 30,
            'seguro_salud.nombre_seguro' => 100,
            'seguro_salud.codigo_seguro' => 30,
            'seguro_salud.codigo_asegurado' => 30,
            'documento_identidad.ci' => 20,
            'documento_identidad.expedicion_ci' => 10,
            'documento_identidad.pais_emision' => 80,
            'documento_identidad.codigo_pais' => 15,
            'documento_identidad.pais_nacimiento' => 80,
            'documento_identidad.fecha_nacimiento' => null,
            'documento_identidad.nacionalidad' => 60,
            'documento_identidad.dpto_nacimiento' => 80,
            'documento_identidad.cod_dpto_nacimiento' => 15,
            'documento_identidad.provincia_nacimiento' => 80,
            'documento_identidad.cod_prov_nacimiento' => 15,
            'direccion_actual.zona' => 100,
            'direccion_actual.avenida' => 100,
            'direccion_actual.barrio' => 100,
            'direccion_actual.calle' => 100,
            'direccion_actual.numero_domicilio' => 30,
            'unidad_educativa.nombre_unidad_educativa' => 150,
            'unidad_educativa.departamento_ue' => 80,
            'unidad_educativa.provincia_ue' => 80,
            'unidad_educativa.direccion_ue' => 150,
            'unidad_educativa.anio_egreso' => 4,
            'unidad_educativa.numero_titulo' => 50,
            'unidad_educativa.fecha_emision_titulo' => null,
            'unidad_educativa.universidad_seduca' => 120,
            'unidad_educativa.cod_universidad_seduca' => 30,
        ];

        foreach ($camposTexto as $campo => $maximo) {
            $rules["{$root}.{$campo}"] = $maximo === null
                ? ['nullable', 'date']
                : ['nullable', 'string', 'max:'.$maximo];
        }

        $rules["{$root}.datos_personales.sem_ingreso"] = ['nullable', 'integer', 'between:1,2'];
        $rules["{$root}.datos_personales.anio_ingreso"] = ['nullable', 'integer', 'between:2000,2100'];

        $rules["{$root}.datos_personales"] = ['nullable', 'array'];
        $rules["{$root}.seguro_salud"] = ['nullable', 'array'];
        $rules["{$root}.documento_identidad"] = ['nullable', 'array'];
        $rules["{$root}.direccion_actual"] = ['nullable', 'array'];
        $rules["{$root}.unidad_educativa"] = ['nullable', 'array'];
        $rules["{$root}.carrera"] = ['nullable', 'array'];

        return $rules;
    }
}
