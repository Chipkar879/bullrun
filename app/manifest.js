export default function manifest() {
  return {
    name: 'Bull Run',
    short_name: 'Bull Run',
    description: 'Stock market learning and trading simulator for students.',
    id: '/',
    start_url: '/',
    display: 'standalone',
    background_color: '#0A1226',
    theme_color: '#0A1226',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
