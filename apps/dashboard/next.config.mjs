/** @type {import('next').NextConfig} */
const nextConfig = {
  // 2 MiB image + bounded multipart overhead; no cross-origin relaxation.
  experimental: { serverActions: { bodySizeLimit: '3mb' } },
};
export default nextConfig;
