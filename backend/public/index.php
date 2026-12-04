<?php

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = __DIR__.'/../storage/framework/maintenance.php')) {
    require $maintenance;
}

// Register the Composer autoloader...
require __DIR__.'/../vendor/autoload.php';

$requestUri = $_SERVER['REQUEST_URI'] ?? '';
$requestPath = parse_url($requestUri, PHP_URL_PATH);
if (is_string($requestPath)) {
    foreach ([
        '/inf513/grupo03cc/proyecto2/backend/public/index.php',
        '/inf513/grupo03cc/proyecto2',
    ] as $publicPrefix) {
        if (str_starts_with($requestPath, $publicPrefix)) {
            $normalizedPath = substr($requestPath, strlen($publicPrefix)) ?: '/';
            $query = parse_url($requestUri, PHP_URL_QUERY);
            $_SERVER['REQUEST_URI'] = $normalizedPath . ($query ? '?' . $query : '');
            break;
        }
    }
}

// Bootstrap Laravel and handle the request...
/** @var Application $app */
$app = require_once __DIR__.'/../bootstrap/app.php';

$app->handleRequest(Request::capture());
