<?php

namespace App\Support;

use App\Models\Carrera;
use App\Models\Gestion;
use Illuminate\Support\Collection;

class GestionVigente
{
    public static function esAnual(Gestion $gestion): bool
    {
        $tipo = strtoupper(trim((string) ($gestion->tipo ?? '')));
        if ($tipo === 'ANUAL') {
            return true;
        }
        if ($tipo === 'SEMESTRAL') {
            return false;
        }

        $nombre = trim((string) ($gestion->nombre ?? ''));

        if ($nombre !== '') {
            if (preg_match('/anual/i', $nombre)) {
                return true;
            }
            if (! str_contains($nombre, '/')) {
                return true;
            }
        }

        if ($gestion->fecha_inicio && $gestion->fecha_fin) {
            return $gestion->fecha_inicio->diffInDays($gestion->fecha_fin) >= 300;
        }

        return false;
    }

    public static function esSemestral(Gestion $gestion): bool
    {
        return ! self::esAnual($gestion);
    }

    /**
     * Filtra una colección de gestiones dando prioridad a las que cubren la fecha actual
     * según sus columnas `fecha_inicio` y `fecha_fin`.
     *
     * @param  Collection<int, Gestion>  $gestiones
     * @return Collection<int, Gestion>
     */
    private static function filtrarVigentesHoy(Collection $gestiones): Collection
    {
        if ($gestiones->isEmpty()) {
            return $gestiones;
        }

        $hoy = now()->startOfDay();
        $vigentesHoy = $gestiones->filter(function (Gestion $gestion) use ($hoy): bool {
            $inicioOk = $gestion->fecha_inicio === null || $gestion->fecha_inicio->lte($hoy);
            $finOk = $gestion->fecha_fin === null || $gestion->fecha_fin->gte($hoy);

            return $inicioOk && $finOk;
        })->values();

        return $vigentesHoy->isNotEmpty() ? $vigentesHoy : $gestiones;
    }

    /**
     * Filtra las gestiones activas dando prioridad a las que cubren la fecha actual
     * según sus columnas `fecha_inicio` y `fecha_fin`.
     *
     * @return Collection<int, Gestion>
     */
    public static function activasVigentes(): Collection
    {
        $activas = Gestion::where('activa', true)
            ->orderByDesc('fecha_inicio')
            ->orderByDesc('created_at')
            ->get();

        return self::filtrarVigentesHoy($activas);
    }

    public static function paraCarrera(?Carrera $carrera = null, ?string $idGestionSolicitada = null): ?Gestion
    {
        $activas = Gestion::where('activa', true)
            ->orderByDesc('fecha_inicio')
            ->orderByDesc('created_at')
            ->get();

        if ($activas->isEmpty()) {
            return null;
        }

        $tipo = strtoupper(trim((string) ($carrera?->tipo ?? 'SEMESTRAL')));
        $requiereAnual = $tipo === 'ANUAL';

        $delMismoTipo = $activas
            ->filter(fn (Gestion $g): bool => self::esAnual($g) === $requiereAnual)
            ->values();

        if ($idGestionSolicitada !== null && $idGestionSolicitada !== '') {
            $solicitada = $activas->firstWhere('id_gestion', $idGestionSolicitada);

            if ($solicitada) {
                if (self::esAnual($solicitada) === $requiereAnual) {
                    return $solicitada;
                }
                if ($delMismoTipo->isEmpty()) {
                    return $solicitada;
                }
            }
        }

        if ($delMismoTipo->isNotEmpty()) {
            return self::filtrarVigentesHoy($delMismoTipo)->first();
        }

        $candidatas = self::filtrarVigentesHoy($activas);

        if ($requiereAnual) {
            return $candidatas->first(fn (Gestion $g): bool => (bool) preg_match('/^(1|I)\s*\//i', trim((string) $g->nombre)))
                ?? $candidatas->first();
        }

        return $candidatas->first();
    }

    /**
     * @return array{semestre: ?int, anio: ?int}
     */
    public static function parsearPeriodo(?Gestion $gestion): array
    {
        if (! $gestion) {
            return ['semestre' => null, 'anio' => null];
        }

        $nombre = trim((string) ($gestion->nombre ?? ''));

        if ($nombre !== '' && str_contains($nombre, '/')) {
            [$sem, $anio] = array_pad(explode('/', $nombre, 2), 2, null);
            $semestreTexto = strtoupper(trim((string) $sem));
            $semestre = match ($semestreTexto) {
                'I', '1' => 1,
                'II', '2' => 2,
                default => ctype_digit($semestreTexto) ? (int) $semestreTexto : null,
            };

            return [
                'semestre' => $semestre,
                'anio' => ctype_digit(trim((string) $anio)) ? (int) trim((string) $anio) : null,
            ];
        }

        if ($nombre !== '' && preg_match('/\b(20\d{2})\b/', $nombre, $coincidencia)) {
            return [
                'semestre' => 1,
                'anio' => (int) $coincidencia[1],
            ];
        }

        if ($gestion->fecha_inicio) {
            return [
                'semestre' => 1,
                'anio' => (int) $gestion->fecha_inicio->format('Y'),
            ];
        }

        return ['semestre' => null, 'anio' => null];
    }
}
