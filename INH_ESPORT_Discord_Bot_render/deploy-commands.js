require('dotenv').config();
const { REST, Routes } = require('discord.js');
const { commands } = require('./commands');

async function registerGuildCommands(token, applicationId, guildId) {
  const rest = new REST({ version: '10' }).setToken(token);
  await rest.put(Routes.applicationGuildCommands(applicationId, guildId), { body: commands });
}

async function registerAllGuilds(client, token) {
  const guilds = [...client.guilds.cache.values()];
  for (const guild of guilds) {
    try {
      await registerGuildCommands(token, client.user.id, guild.id);
      console.log(`✅ ${commands.length} commandes déployées sur ${guild.name}`);
    } catch (err) {
      console.error(`❌ Impossible de déployer les commandes sur ${guild.name}:`, err.message);
    }
  }
}

if (require.main === module) {
  const token = process.env.DISCORD_TOKEN || process.env.BOT_TOKEN || process.env.TOKEN_DU_BOT || process.env.TOKEN;
  const applicationId = process.env.CLIENT_ID;
  const guildId = process.env.GUILD_ID;
  if (!token || !applicationId || !guildId) {
    console.error('Token, CLIENT_ID ou GUILD_ID manquant.');
    process.exit(1);
  }
  registerGuildCommands(token, applicationId, guildId)
    .then(() => console.log('✅ Commandes déployées avec succès.'))
    .catch(err => { console.error(err); process.exit(1); });
}

module.exports = { commands, registerGuildCommands, registerAllGuilds };
