import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // On localhost its badge covers the phone menu. Errors still show.
  devIndicators: false,
  serverExternalPackages: [
    '@react-pdf/renderer',
    '@anthropic-ai/sdk',
    'exceljs',
    'canvas',
  ],
};

export default nextConfig;
