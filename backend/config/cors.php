<?php

$defaultOrigins = [
    'https://sokomtaa.vercel.app',
    'https://sokomtaa.co.ke',
    'https://www.sokomtaa.co.ke',
];

$envOrigins = array_filter(array_map('trim', explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))));
$localOrigins = env('APP_ENV', 'production') !== 'production'
    ? ['http://localhost:3000', 'http://localhost:3001']
    : [];

return [
    'paths'                    => ['api/*'],
    'allowed_methods'          => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    'allowed_origins'          => array_values(array_unique(array_merge($defaultOrigins, $localOrigins, $envOrigins))),
    'allowed_origins_patterns' => [],
    'allowed_headers'          => ['Content-Type', 'Accept', 'Authorization', 'X-Requested-With', 'X-Locale', 'X-Mpesa-Callback-Token'],
    'exposed_headers'          => ['Content-Disposition'],
    'max_age'                  => 600,
    'supports_credentials'     => true,
];
