const base = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }
];
module.exports = {
  async headers() {
    return [
      { source: '/:path*', headers: base },
      // survey pages under /s/ may be embedded; nothing else may
      { source: '/((?!s/).*)', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }] }
    ];
  }
};
