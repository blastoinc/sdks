import type { BlastoClient } from '../index.js'

export function createErrorBoundary<T extends new (...args: any[]) => any>(
  React: { Component: T }, client: BlastoClient
): new (props: { children?: any, fallback?: any }) => InstanceType<T>
