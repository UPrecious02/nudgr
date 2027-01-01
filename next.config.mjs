/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: '2mb' },
    // Going back to a screen opened in the last 30 seconds shows it at once instead of asking the server again.
    // Anything you save still refreshes the screens it touches straight away.
    staleTimes: { dynamic: 30, static: 180 },
  },
};
export default nextConfig;
