/** @type {import('next').NextConfig} */
const config = {
  poweredByHeader: false,
  async headers() {
    return [
      {source: '/:path*', headers: [
        {key: 'X-Content-Type-Options', value: 'nosniff'},
        {key: 'Referrer-Policy', value: 'no-referrer'},
        {key: 'X-Frame-Options', value: 'DENY'},
        {key: 'Cross-Origin-Opener-Policy', value: 'same-origin'},
        {key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()'},
      ]},
      {source: '/sw.js', headers: [{key: 'Cache-Control', value: 'no-cache, max-age=0, must-revalidate'}]},
    ];
  },
};
export default config;
