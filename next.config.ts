import type { NextConfig } from 'next';

export default {
  devIndicators: false,
  agentRules: false,
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  turbopack: { root: import.meta.dirname },
} satisfies NextConfig;
