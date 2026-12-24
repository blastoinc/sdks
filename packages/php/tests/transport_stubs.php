<?php
declare(strict_types=1);

// Exercise the actual option construction without opening a network connection.
namespace Blasto;

function curl_init($url)
{
    $GLOBALS['url'] = $url;
    return new \stdClass();
}

function curl_setopt_array($handle, $options)
{
    $GLOBALS['options'] = $options;
    return true;
}

function curl_exec($handle)
{
    return true;
}

function curl_getinfo($handle, $option)
{
    return $GLOBALS['status'];
}

function file_get_contents($url, $useIncludePath, $context, $offset, $length)
{
    $GLOBALS['url'] = $url;
    $GLOBALS['options'] = stream_context_get_options($context)['http'];
    return '{}';
}

function http_get_last_response_headers()
{
    return ['HTTP/1.1 ' . $GLOBALS['status']];
}
