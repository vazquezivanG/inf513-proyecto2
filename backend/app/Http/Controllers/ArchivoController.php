<?php

namespace App\Http\Controllers;

use App\Models\Auditoria;
use App\Models\Expediente;
use App\Models\PrestamoExpediente;
use App\Models\UbicacionArchivo;
use App\Support\ArchivoFisicoSugerencia;
use Barryvdh\DomPDF\Facade\Pdf as PDF;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ArchivoController extends Controller
{
    public function ubicacionesRecientes(): JsonResponse
    {
        $ubicaciones = UbicacionArchivo::query()
            ->with([
                'expediente:id_expediente,id_postulante,id_carrera,codigo_expediente,codigo_preregistro,estado,fecha_registro',
                'expediente.postulante:id_postulante,nombres,apellidos,ci',
                'expediente.carrera:id_carrera,codigo,plan,nombre',
            ])
            ->whereHas('expediente')
            ->orderByDesc('updated_at')
            ->orderByDesc('id_ubicacion')
            ->limit(10)
            ->get();

        return response()->json(['ubicaciones' => $ubicaciones]);
    }

    public function registrarUbicacion(Request $request): JsonResponse
    {
        $base = $request->validate([
            'id_expediente' => ['required', 'uuid', 'exists:expedientes,id_expediente'],
        ], [
            'id_expediente.required' => 'El expediente es obligatorio.',
            'id_expediente.uuid' => 'El expediente debe ser un UUID válido.',
            'id_expediente.exists' => 'El expediente seleccionado no existe.',
        ]);

        $request->merge([
            'gabinete' => is_string($request->input('gabinete')) ? trim($request->input('gabinete')) : $request->input('gabinete'),
            'cajon' => is_string($request->input('cajon')) ? trim($request->input('cajon')) : $request->input('cajon'),
            'letra_seccion' => is_string($request->input('letra_seccion')) ? trim($request->input('letra_seccion')) : $request->input('letra_seccion'),
            'posicion' => is_string($request->input('posicion')) ? trim($request->input('posicion')) : $request->input('posicion'),
            'gaveta' => is_string($request->input('gaveta')) ? trim($request->input('gaveta')) : $request->input('gaveta'),
        ]);

        $validated = $request->validate([
            'gabinete' => ['nullable', 'string', 'max:100'],
            'cajon' => ['nullable', 'string', 'max:20'],
            'letra_seccion' => ['nullable', 'string', 'max:20'],
            'posicion' => ['nullable', 'string', 'max:20'],
            'gaveta' => ['nullable', 'string', 'max:20'],
        ], [
            'gabinete.max' => 'El gabinete no puede superar los 100 caracteres.',
            'cajon.max' => 'La sección / letra no puede superar los 20 caracteres.',
            'letra_seccion.max' => 'La sección / letra no puede superar los 20 caracteres.',
            'posicion.max' => 'La gaveta / carpeta no puede superar los 20 caracteres.',
            'gaveta.max' => 'La gaveta / carpeta no puede superar los 20 caracteres.',
        ]);

        $idExpediente = $base['id_expediente'];
        $idUsuario = $request->user()?->id_usuario;

        [$ubicacion, $creada, $sugerencia, $ubicacionDetalle] = DB::transaction(function () use (
            $idExpediente,
            $validated,
            $idUsuario
        ): array {
            $expediente = Expediente::with(['carrera', 'postulante', 'formulario'])
                ->whereKey($idExpediente)
                ->lockForUpdate()
                ->firstOrFail();

            return ArchivoFisicoSugerencia::guardarUbicacion($expediente, $validated, $idUsuario);
        });

        return response()->json([
            'mensaje' => $creada
                ? 'Expediente guardado en gabinete correctamente.'
                : 'Ubicación en gabinete actualizada correctamente.',
            'ubicacion' => $ubicacion->load('expediente.postulante'),
            'ubicacion_detalle' => $ubicacionDetalle,
            'sugerencia' => $sugerencia,
        ], $creada ? 201 : 200);
    }

    public function registrarPrestamo(Request $request): JsonResponse
    {
        $base = $request->validate([
            'id_expediente' => ['required', 'uuid', 'exists:expedientes,id_expediente'],
        ], [
            'id_expediente.required' => 'El expediente es obligatorio.',
            'id_expediente.uuid' => 'El expediente debe ser un UUID válido.',
            'id_expediente.exists' => 'El expediente seleccionado no existe.',
        ]);

        $request->merge([
            'prestado_a' => is_string($request->input('prestado_a')) ? trim($request->input('prestado_a')) : $request->input('prestado_a'),
            'motivo' => is_string($request->input('motivo')) ? trim($request->input('motivo')) : $request->input('motivo'),
        ]);

        $validated = $request->validate([
            'prestado_a' => ['required', 'string', 'max:150'],
            'motivo' => ['required', 'string', 'max:500'],
        ], [
            'prestado_a.required' => 'El responsable del préstamo es obligatorio.',
            'prestado_a.max' => 'El responsable no puede superar los 150 caracteres.',
            'motivo.required' => 'El motivo del préstamo es obligatorio.',
            'motivo.max' => 'El motivo del préstamo no puede superar los 500 caracteres.',
        ]);

        $idExpediente = $base['id_expediente'];

        $prestamo = DB::transaction(function () use ($idExpediente, $validated): PrestamoExpediente {
            $expediente = Expediente::whereKey($idExpediente)->lockForUpdate()->firstOrFail();

            $ubicacion = UbicacionArchivo::where('id_expediente', $expediente->id_expediente)
                ->lockForUpdate()
                ->first();

            if (! $ubicacion) {
                throw new HttpResponseException(response()->json([
                    'mensaje' => 'Debe registrar primero la ubicación física del expediente antes de prestarlo.',
                ], 422));
            }

            if ($ubicacion->estado === 'PRESTADO') {
                throw new HttpResponseException(response()->json([
                    'mensaje' => 'El expediente ya se encuentra prestado.',
                ], 422));
            }

            $prestamo = PrestamoExpediente::create([
                'id_expediente' => $expediente->id_expediente,
                'prestado_a' => trim($validated['prestado_a']),
                'motivo' => trim($validated['motivo']),
                'fecha_prestamo' => now(),
                'estado' => 'PRESTADO',
            ]);

            $ubicacion->update([
                'estado' => 'PRESTADO',
                'updated_at' => now(),
            ]);

            return $prestamo->load('expediente');
        });

        Auditoria::registrar(
            'registrar_prestamo_expediente',
            'expedientes',
            $prestamo->id_expediente,
            "Expediente prestado a {$prestamo->prestado_a}. Motivo: {$prestamo->motivo}.",
            $request->user()?->id_usuario
        );

        return response()->json([
            'mensaje' => 'Préstamo registrado correctamente.',
            'prestamo' => $prestamo,
        ], 201);
    }

    public function registrarDevolucion(Request $request, string $id_prestamo): JsonResponse
    {
        $prestamo = DB::transaction(function () use ($id_prestamo): PrestamoExpediente {
            $prestamo = PrestamoExpediente::whereKey($id_prestamo)->firstOrFail();
            Expediente::whereKey($prestamo->id_expediente)->lockForUpdate()->firstOrFail();

            $prestamo = PrestamoExpediente::whereKey($id_prestamo)
                ->lockForUpdate()
                ->firstOrFail();

            if ($prestamo->estado === 'DEVUELTO') {
                throw new HttpResponseException(response()->json([
                    'mensaje' => 'Este préstamo ya fue devuelto anteriormente.',
                ], 422));
            }

            $prestamo->update([
                'estado' => 'DEVUELTO',
                'fecha_devolucion' => now(),
            ]);

            UbicacionArchivo::where('id_expediente', $prestamo->id_expediente)->update([
                'estado' => 'EN_ARCHIVO',
                'updated_at' => now(),
            ]);

            return $prestamo->load('expediente');
        });

        Auditoria::registrar(
            'registrar_devolucion_expediente',
            'expedientes',
            $prestamo->id_expediente,
            'Expediente devuelto al archivo físico.',
            $request->user()?->id_usuario
        );

        return response()->json([
            'mensaje' => 'Devolución registrada correctamente.',
            'prestamo' => $prestamo,
        ]);
    }

    public function descargarEtiqueta(Request $request, string $id_expediente)
    {
        $expediente = Expediente::with(['postulante', 'carrera'])->findOrFail($id_expediente);
        $ubicacion = UbicacionArchivo::where('id_expediente', $id_expediente)->first();

        if (! $ubicacion) {
            Auditoria::registrar(
                'descargar_etiqueta_expediente',
                'expedientes',
                $id_expediente,
                'Descarga de etiqueta rechazada: el expediente no tiene ubicación registrada.',
                $request->user()?->id_usuario,
                'FALLO'
            );

            abort(response()->json([
                'mensaje' => 'El expediente no tiene una ubicación registrada.',
            ], 404));
        }

        $detalle = ArchivoFisicoSugerencia::formatearUbicacion($ubicacion, $expediente);

        $pdf = PDF::loadView('pdf.etiqueta_expediente', [
            'expediente' => $expediente,
            'ubicacion' => $ubicacion,
            'detalle' => $detalle,
        ])->setPaper('a6', 'portrait');

        Auditoria::registrar(
            'descargar_etiqueta_expediente',
            'expedientes',
            $expediente->id_expediente,
            'Etiqueta física del expediente descargada.',
            $request->user()?->id_usuario
        );

        return $pdf->download('etiqueta.pdf');
    }

    public function showUbicacion(Request $request, string $id_expediente): JsonResponse
    {
        $expediente = Expediente::with(['postulante', 'carrera', 'formulario'])->find($id_expediente);
        $sugerencia = $expediente ? ArchivoFisicoSugerencia::paraExpediente($expediente) : null;

        $ubicacion = UbicacionArchivo::with([
            'expediente.postulante',
            'prestamos' => fn ($query) => $query->orderByDesc('fecha_prestamo'),
        ])
            ->where('id_expediente', $id_expediente)
            ->first();

        Auditoria::registrar(
            'consultar_ubicacion_archivo',
            'ubicaciones_archivo',
            $id_expediente,
            'Consulta de ubicación e historial físico.',
            $request->user()?->id_usuario,
            $ubicacion ? 'EXITO' : 'FALLO'
        );

        if (! $ubicacion) {
            return response()->json([
                'mensaje' => 'El expediente no tiene una ubicación registrada.',
                'sugerencia' => $sugerencia,
            ], 404);
        }

        return response()->json([
            'ubicacion' => $ubicacion,
            'ubicacion_detalle' => ArchivoFisicoSugerencia::formatearUbicacion($ubicacion, $expediente),
            'sugerencia' => $sugerencia,
            'historial_prestamos' => $ubicacion->prestamos,
        ]);
    }
}
