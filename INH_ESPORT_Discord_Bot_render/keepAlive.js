const express = require('express');

/**
 * Démarre un mini serveur HTTP pour satisfaire Render (Web Service).
 * Render exige qu'un port HTTP réponde, sinon il considère le service mort.
 * C'est aussi ce endpoint qu'un ping externe (UptimeRobot, cron-job.org...)
 * doit appeler toutes les 5-10 minutes pour empêcher la mise en veille.
 */
function keepAlive(client) {
  const app = express();
  const PORT = process.env.PORT || 3000;

  const startedAt = Date.now();

  app.get('/', (req, res) => {
    const uptimeSeconds = Math.floor((Date.now() - startedAt) / 1000);
    res.status(200).json({
      status: 'online',
      bot: client.user ? client.user.tag : 'connecting...',
      guilds: client.guilds.cache.size,
      uptimeSeconds,
    });
  });

  // Endpoint dédié pour les pings de monitoring, ne fait rien d'autre
  // que confirmer que le process est vivant.
  app.get('/ping', (req, res) => res.status(200).send('pong'));

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🌐 Serveur keep-alive en écoute sur le port ${PORT}`);
  });
}

module.exports = { keepAlive };
