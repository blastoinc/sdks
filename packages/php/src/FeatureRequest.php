<?php
declare(strict_types=1);

namespace Blasto;

final class FeatureRequest
{
    public function __construct(
        public readonly string $title,
        public readonly ?string $description = null,
        public readonly array $context = [],
    ) {}
}
