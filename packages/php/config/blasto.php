<?php

return [
    'coreUrl' => env('BLASTO_CORE_URL'),
    'intakeKey' => env('BLASTO_INTAKE_KEY'),
    'denylist' => [],
    'maxQueueSize' => 100,
    'dropPolicy' => 'drop-oldest',
];
