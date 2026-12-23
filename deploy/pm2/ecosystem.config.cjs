// Un seul process : les limites de connexion sont en mémoire (instances: 2 les contournerait).
// eslint-disable-next-line no-undef
module.exports = {
  apps: [
    {
      name: 'sport-suivi-api',
      cwd: '/var/www/sport-suivi/app/back',
      script: 'dist/index.js',
      node_args: '--env-file=/etc/sport-suivi/api.env',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '300M',
    },
  ],
};
