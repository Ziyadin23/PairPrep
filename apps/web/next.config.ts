import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The Docker image sets NEXT_OUTPUT=standalone to ship a minimal server.
  output: process.env.NEXT_OUTPUT === 'standalone' ? 'standalone' : undefined,
  reactStrictMode: true,
  poweredByHeader: false,
  // Don't let `next dev` write instruction files into the project.
  agentRules: false,
  experimental: { agentUpgrade: false, agentFeedback: false },
};

export default nextConfig;
