const path = require('path');

const shouldExport =
  process.env.NEXT_EXPORT === 'true' ||
  process.env.CF_PAGES === '1' ||
  process.env.WORKERS_CI === '1';

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {
    root: path.resolve(__dirname, '..'),
  },
  ...(shouldExport ? { output: 'export' } : {}),
  images: {
    unoptimized: true,
  },
};

module.exports = nextConfig;
