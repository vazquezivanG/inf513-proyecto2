<?php

use App\Http\Controllers\ArchivoController;
use App\Http\Controllers\AuditoriaController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BusquedaController;
use App\Http\Controllers\CarreraController;
use App\Http\Controllers\ConceptoPagoController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DocumentoController;
use App\Http\Controllers\ExpedienteController;
use App\Http\Controllers\FormularioController;
use App\Http\Controllers\GestionController;
use App\Http\Controllers\PagoController;
use App\Http\Controllers\PerfilController;
use App\Http\Controllers\PermisoController;
use App\Http\Controllers\PostulanteController;
use App\Http\Controllers\PreregistroController;
use App\Http\Controllers\ReporteController;
use App\Http\Controllers\RequisitoController;
use App\Http\Controllers\RolController;
use App\Http\Controllers\SeguimientoController;
use App\Http\Controllers\UsuarioController;
use App\Http\Controllers\VisitaController;
use Illuminate\Support\Facades\Route;

Route::get('/visitas/total', [VisitaController::class, 'total'])->middleware('throttle:60,1');
Route::post('/visitas/registrar', [VisitaController::class, 'registrar'])->middleware('throttle:30,1');

Route::prefix('catalogo')->middleware('throttle:60,1')->group(function () {
    Route::get('/carreras', [CarreraController::class, 'indexPublic']);
    Route::get('/gestiones', [GestionController::class, 'indexPublic']);
    Route::get('/requisitos', [RequisitoController::class, 'indexPublic']);
});

Route::get('/carreras/{carrera}/requisitos', [CarreraController::class, 'requisitosPublic'])
    ->middleware('throttle:60,1');

Route::post('/preregistro', [PreregistroController::class, 'store'])->middleware('throttle:10,1');
Route::get('/preregistro/consultar', [PreregistroController::class, 'consultarEstadoPorRequest'])->middleware('throttle:10,1');
Route::post('/preregistro/subsanar', [PreregistroController::class, 'subsanarPublico'])->middleware('throttle:5,1');
Route::get('/consulta/estado', [PreregistroController::class, 'consultarEstadoPorRequest'])->middleware('throttle:10,1');
Route::get('/consulta/estado-publico', [PreregistroController::class, 'consultarEstadoPublicoPorCodigo'])->middleware('throttle:10,1');
Route::get('/preregistro/{codigo}/ficha-pdf', [PreregistroController::class, 'descargarFichaPdf'])->middleware('throttle:5,1');
Route::get('/consulta/{codigo}/pdf', [PreregistroController::class, 'descargarComprobantePdf'])->middleware('throttle:5,1');
Route::post('/consulta/simular-pago', [PreregistroController::class, 'simularPagoPublico'])->middleware('throttle:5,1');

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/dashboard', [DashboardController::class, 'index'])
        ->middleware('permiso:ver_dashboard,ver_reportes_financieros');

    Route::prefix('perfil')->group(function () {
        Route::get('/', [PerfilController::class, 'show']);
        Route::put('/', [PerfilController::class, 'update']);
        Route::put('/password', [PerfilController::class, 'updatePassword']);
        Route::post('/foto', [PerfilController::class, 'updateFoto']);
    });

    Route::middleware('permiso:gestionar_usuarios')->group(function () {
        Route::get('/permisos', [PermisoController::class, 'index']);

        Route::get('/roles', [RolController::class, 'index']);
        Route::post('/roles', [RolController::class, 'store']);
        Route::put('/roles/{id}', [RolController::class, 'update']);
        Route::delete('/roles/{id}', [RolController::class, 'destroy']);

        Route::get('/usuarios', [UsuarioController::class, 'index']);
        Route::post('/usuarios', [UsuarioController::class, 'store']);
        Route::put('/usuarios/{id}', [UsuarioController::class, 'update']);
        Route::post('/usuarios/{id}', [UsuarioController::class, 'update']);
        Route::delete('/usuarios/{id}', [UsuarioController::class, 'destroy']);
    });

    Route::middleware('permiso:ver_auditoria')->group(function () {
        Route::get('/auditoria/pdf', [AuditoriaController::class, 'exportarPdf']);
        Route::get('/auditoria', [AuditoriaController::class, 'index']);
        Route::get('/admin/auditoria', [AuditoriaController::class, 'index']);
    });

    Route::middleware('permiso:ver_ventanilla')->group(function () {
        Route::get('/buscar', [BusquedaController::class, 'search']);
        Route::get('/alertas', [SeguimientoController::class, 'alertas']);

        Route::get('/expedientes', [ExpedienteController::class, 'index']);
        Route::get('/expedientes/buscar/{ci}', [ExpedienteController::class, 'buscarPorCi']);
        Route::get('/ventanilla/preregistros', [ExpedienteController::class, 'listarPreregistrosVentanilla']);
        Route::get('/ventanilla/catalogo', [ExpedienteController::class, 'opcionesVentanilla']);
        Route::post('/expedientes/confirmar', [ExpedienteController::class, 'confirmar']);
        Route::get('/expedientes/{id}/ficha-pdf', [ExpedienteController::class, 'descargarFichaPdf']);
        Route::get('/expedientes/{id}', [ExpedienteController::class, 'show']);

        Route::get('/postulantes', [PostulanteController::class, 'index']);
        Route::post('/postulantes', [PostulanteController::class, 'store']);
        Route::put('/postulantes/{id}', [PostulanteController::class, 'update']);

        Route::get('/ordenes-pago', [PagoController::class, 'index']);
        Route::get('/ordenes-pago/{id}', [PagoController::class, 'show']);

        Route::get('/expedientes/{id}/documentos', [DocumentoController::class, 'indexPorExpediente']);
        Route::put('/expedientes/{id_expediente}/formulario', [FormularioController::class, 'actualizar']);
        Route::put('/documentos/{id}/recibido', [DocumentoController::class, 'marcarRecibido']);
        Route::put('/documentos/{id}/observar', [DocumentoController::class, 'observar']);
        Route::post('/documentos/{id}/adjuntar', [DocumentoController::class, 'adjuntar']);
        Route::post('/expedientes/{id}/documentos-adicionales', [DocumentoController::class, 'crearAdicional']);

        Route::get('/archivo/ubicaciones/recientes', [ArchivoController::class, 'ubicacionesRecientes']);
        Route::post('/archivo/ubicacion', [ArchivoController::class, 'registrarUbicacion']);
        Route::get('/archivo/ubicacion/{id}', [ArchivoController::class, 'showUbicacion']);
        Route::post('/archivo/prestamo', [ArchivoController::class, 'registrarPrestamo']);
        Route::put('/archivo/devolucion/{id}', [ArchivoController::class, 'registrarDevolucion']);
        Route::get('/expedientes/{id}/seguimiento', [SeguimientoController::class, 'estadoExpediente']);

        Route::middleware('token.query')->group(function () {
            Route::get('/archivo/etiqueta/{id}', [ArchivoController::class, 'descargarEtiqueta']);
            Route::get('/expedientes/{id}/pdf', [ExpedienteController::class, 'descargarPdf']);
        });
    });

    Route::middleware('permiso:validar_documentos')->group(function () {
        Route::put('/documentos/{id}/validar', [DocumentoController::class, 'validar']);
        Route::put('/expedientes/{id}/formulario/aprobar', [FormularioController::class, 'aprobar']);
        Route::post('/expedientes/{id}/formulario/observar', [FormularioController::class, 'observar']);
    });

    Route::middleware('permiso:ver_catalogo')->group(function () {
        Route::get('/carreras', [CarreraController::class, 'index']);
        Route::get('/carreras/{carrera}', [CarreraController::class, 'show']);
        Route::get('/gestiones', [GestionController::class, 'index']);
        Route::get('/gestiones/{gestion}', [GestionController::class, 'show']);
        Route::get('/requisitos', [RequisitoController::class, 'index']);
        Route::get('/requisitos/{requisito}', [RequisitoController::class, 'show']);
        Route::get('/admin/requisitos', [RequisitoController::class, 'index']);
        Route::get('/admin/carreras/{carrera}/requisitos', [CarreraController::class, 'requisitosAdmin']);

        Route::get('/conceptos-pago/admin', [ConceptoPagoController::class, 'adminIndex']);
    });

    Route::middleware('permiso:gestionar_catalogo')->group(function () {
        Route::apiResource('carreras', CarreraController::class)->except(['index', 'show']);
        Route::apiResource('gestiones', GestionController::class)->except(['index', 'show']);
        Route::apiResource('requisitos', RequisitoController::class)->except(['index', 'show']);
        Route::post('/admin/requisitos', [RequisitoController::class, 'store']);
        Route::put('/admin/requisitos/{requisito}', [RequisitoController::class, 'update']);
        Route::delete('/admin/requisitos/{requisito}', [RequisitoController::class, 'destroy']);
        Route::put('/admin/carreras/{carrera}/requisitos', [CarreraController::class, 'sincronizarRequisitos']);

        Route::post('/conceptos-pago', [ConceptoPagoController::class, 'store']);
        Route::put('/conceptos-pago/{id}', [ConceptoPagoController::class, 'update']);
        Route::delete('/conceptos-pago/{id}', [ConceptoPagoController::class, 'destroy']);
    });

    Route::middleware('permiso:gestionar_pagos')->group(function () {
        Route::get('/conceptos-pago', [ConceptoPagoController::class, 'index']);
        Route::post('/ordenes-pago', [PagoController::class, 'generarOrden']);

        Route::middleware('token.query')->group(function () {
            Route::get('/ordenes-pago/{id}/pdf', [PagoController::class, 'descargarPdf']);
        });
    });

    Route::middleware('permiso:registrar_recibos')->group(function () {
        Route::post('/ordenes-pago/{id}/recibo', [PagoController::class, 'registrarRecibo']);
        Route::post('/ordenes-pago/{id}/confirmar-pago', [PagoController::class, 'confirmarPago']);
    });

    Route::middleware('permiso:validar_recibos')->group(function () {
        Route::put('/recibos/{id}/validar', [PagoController::class, 'validarRecibo']);
        Route::put('/recibos/{id}/observar', [PagoController::class, 'observarRecibo']);
    });

    Route::middleware('permiso:anular_ordenes')->group(function () {
        Route::put('/ordenes-pago/{id}/anular', [PagoController::class, 'anularOrden']);
    });

    Route::middleware('permiso:corregir_recibos')->group(function () {
        Route::put('/recibos/{id}/corregir', [PagoController::class, 'corregirRecibo']);
    });

    Route::middleware('permiso:cerrar_expedientes')->group(function () {
        Route::post('/expedientes/{id}/cerrar', [SeguimientoController::class, 'cerrarExpediente']);
        Route::put('/alertas/{id}/resolver', [SeguimientoController::class, 'resolverAlerta']);
    });

    Route::middleware('permiso:reabrir_expedientes')->group(function () {
        Route::post('/expedientes/{id}/reabrir', [SeguimientoController::class, 'reabrirExpediente']);
    });

    Route::middleware('permiso:ver_reportes_operativos')->group(function () {
        Route::get('/reportes/operativos', [ReporteController::class, 'operativos']);
        Route::get('/reportes/operativos/excel', [ReporteController::class, 'exportarOperativosExcel']);
        Route::get('/reportes/operativos/pdf', [ReporteController::class, 'exportarOperativosPdf']);
        Route::get('/reportes/expedientes/excel', [ReporteController::class, 'exportarExcel']);
        Route::get('/reportes/expedientes/pdf', [ReporteController::class, 'exportarPdf']);
    });

    Route::middleware('permiso:ver_reportes_financieros')->group(function () {
        Route::get('/reportes/financieros', [ReporteController::class, 'financieros']);
        Route::get('/reportes/financieros/excel', [ReporteController::class, 'exportarFinancierosExcel']);
        Route::get('/reportes/financieros/pdf', [ReporteController::class, 'exportarFinancierosPdf']);
    });

    Route::middleware('permiso:ver_reportes_accesos')->group(function () {
        Route::get('/reportes/accesos', [ReporteController::class, 'accesos']);
    });
});
