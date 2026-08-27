require('dotenv').config();
const {
  Client, GatewayIntentBits, Partials, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField,
  ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');

const { loadConfig, saveConfig, setPath, getPath } = require('./configManager');
const ticketManager = require('./ticketManager');
const captchaManager = require('./captchaManager');
const { formatTemplate, formatDuration } = require('./format');
const { registerAllGuilds } = require('./deploy-commands');
const { keepAlive } = require('./keepAlive');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.Reaction, Partials.User],
});

// ---------- Helpers ----------

function hexToInt(hex, fallback) {
  if (!hex) return fallback;
  const clean = hex.replace('#', '');
  const val = parseInt(clean, 16);
  return Number.isNaN(val) ? fallback : val;
}

function buildPanelEmbed(cfg) {
  const p = cfg.panel;
  const embed = new EmbedBuilder()
    .setTitle(p.title)
    .setDescription(p.description)
    .setColor(hexToInt(p.color, 0x5865f2));
  if (p.imageUrl) embed.setImage(p.imageUrl);
  return embed;
}

function buildReglementEmbed(cfg) {
  const r = cfg.reglement;
  const embed = new EmbedBuilder()
    .setTitle(r.title)
    .setDescription(r.description)
    .setColor(hexToInt(r.color, 0x5865f2));
  if (r.imageUrl) embed.setImage(r.imageUrl);
  return embed;
}

function buildCaptchaEmbed(cfg) {
  const c = cfg.captchaPanel;
  const embed = new EmbedBuilder()
    .setTitle(c.title)
    .setDescription(c.description)
    .setColor(hexToInt(c.color, 0x5865f2));
  if (c.imageUrl) embed.setImage(c.imageUrl);
  return embed;
}

function buildSupportPanelEmbed(cfg) {
  const p = cfg.supportPanel;
  const embed = new EmbedBuilder()
    .setTitle(p.title)
    .setDescription(p.description)
    .setColor(hexToInt(p.color, 0x5865f2));
  if (p.imageUrl) embed.setImage(p.imageUrl);
  return embed;
}

function isFounder(member, cfg) {
  if (!cfg.roles.fondateur) return false;
  return member.roles.cache.has(cfg.roles.fondateur);
}

function isSupport(member, cfg) {
  if (!cfg.roles.support) return false;
  return member.roles.cache.has(cfg.roles.support);
}

function canManageTicket(member, cfg) {
  return isFounder(member, cfg) || isSupport(member, cfg) || member.permissions.has(PermissionsBitField.Flags.ManageChannels);
}

function needsCaptcha(cfg) {
  return Boolean(cfg.captcha?.enabled);
}

async function applyVerificationLockOnChannel(channel, cfg) {
  if (!cfg.roles.nonVerifie) return;
  if (channel.type === ChannelType.GuildCategory) return;
  const exempt = [cfg.channels.reglement, cfg.channels.explicatif].filter(Boolean);
  const allowed = exempt.includes(channel.id);
  try {
    await channel.permissionOverwrites.edit(cfg.roles.nonVerifie, {
      ViewChannel: allowed,
    });
  } catch (err) {
    console.error(`Impossible de modifier les permissions de #${channel.name}:`, err.message);
  }
}

/**
 * Tente de faire passer un membre de "non vérifié" à "membre".
 * Renvoie { ok: true } ou { ok: false, reason: 'captcha' | 'error' }.
 */
async function grantMemberAccess(member, cfg) {
  if (needsCaptcha(cfg) && !captchaManager.isVerified(member.guild.id, member.id)) {
    return { ok: false, reason: 'captcha' };
  }
  try {
    if (cfg.roles.nonVerifie && member.roles.cache.has(cfg.roles.nonVerifie)) {
      await member.roles.remove(cfg.roles.nonVerifie);
    }
    if (cfg.roles.membre) {
      await member.roles.add(cfg.roles.membre);
    }
    return { ok: true };
  } catch (err) {
    console.error('Erreur attribution rôle membre:', err.message);
    return { ok: false, reason: 'error' };
  }
}

// ---------- Ready ----------

client.once('clientReady', async () => {
  console.log(`✅ Connecté en tant que ${client.user.tag}`);
  try {
    await registerAllGuilds(client, discordToken);
  } catch (err) {
    console.error('❌ Erreur lors du déploiement automatique des commandes:', err.message);
  }
});

// ---------- Nouveau membre -> rôle non vérifié ----------

client.on('guildMemberAdd', async (member) => {
  const cfg = loadConfig();
  if (cfg.roles.nonVerifie) {
    try {
      await member.roles.add(cfg.roles.nonVerifie);
    } catch (err) {
      console.error('Impossible d\'ajouter le rôle non-vérifié:', err.message);
    }
  }
  if (cfg.messages.welcomeNewMember && cfg.channels.explicatif) {
    try {
      const channel = await member.guild.channels.fetch(cfg.channels.explicatif);
      if (channel) {
        const reglementMention = cfg.channels.reglement ? `<#${cfg.channels.reglement}>` : 'le salon règlement';
        await channel.send(formatTemplate(cfg.messages.welcomeNewMember, {
          user: `<@${member.id}>`,
          reglementChannel: reglementMention,
        }));
      }
    } catch (err) {
      console.error('Message de bienvenue impossible:', err.message);
    }
  }
});

// Verrouille automatiquement tout nouveau salon créé (hors salons de ticket) si la vérification est active
client.on('channelCreate', async (channel) => {
  const cfg = loadConfig();
  if (!cfg.verification?.enabled) return;
  if (cfg.channels.ticketCategory && channel.parentId === cfg.channels.ticketCategory) return;
  if (cfg.channels.supportCategory && channel.parentId === cfg.channels.supportCategory) return;
  await applyVerificationLockOnChannel(channel, cfg);
});

// ---------- Messages : auto-react + tracking tickets ----------

client.on('messageCreate', async (message) => {
  if (message.author.bot) return;
  const cfg = loadConfig();

  // Tracking des messages dans un salon de ticket
  const ticket = ticketManager.get(message.channel.id);
  if (ticket && !ticket.closed) {
    ticketManager.registerMessage(message.channel.id, message.author.tag, message.content);
  }

  // Auto-react
  if (cfg.autoReact?.enabled) {
    const isOwner = cfg.autoReact.reactToOwners && cfg.autoReact.ownerIds.includes(message.author.id);
    let isFounderMsg = false;
    if (cfg.autoReact.reactToFounderRole && message.member) {
      isFounderMsg = isFounder(message.member, cfg);
    }
    if (isOwner || isFounderMsg) {
      try {
        await message.react(cfg.autoReact.emoji || '✅');
      } catch (err) {
        // emoji invalide ou permissions manquantes, on ignore silencieusement
      }
    }
  }
});

// ---------- Réaction sur le message de règlement -> validation d'accès ----------

client.on('messageReactionAdd', async (reaction, user) => {
  if (user.bot) return;
  const cfg = loadConfig();
  if (!cfg.reglement.messageId || reaction.message.id !== cfg.reglement.messageId) return;

  try {
    if (reaction.partial) await reaction.fetch();
  } catch (err) {
    return;
  }

  const emoji = cfg.reglement.buttonEmoji || '✅';
  if (reaction.emoji.name !== emoji) return;

  const guild = reaction.message.guild;
  if (!guild) return;
  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return;

  const result = await grantMemberAccess(member, cfg);

  if (result.ok) {
    try {
      await user.send(`✅ Règlement accepté sur **${guild.name}**, bienvenue sur le serveur !`);
    } catch (err) {
      // DMs fermés
    }
    return;
  }

  // Échec : on retire la réaction et on prévient le membre
  try {
    await reaction.users.remove(user.id);
  } catch (err) {
    // pas la permission de retirer la réaction, on ignore
  }

  if (result.reason === 'captcha') {
    const explicatifMention = cfg.channels.explicatif ? `<#${cfg.channels.explicatif}>` : 'le salon explicatif';
    try {
      await user.send(`⚠️ Avant d'accepter le règlement sur **${guild.name}**, tu dois d'abord valider le captcha dans ${explicatifMention}.`);
    } catch (err) {
      // DMs fermés
    }
  }
});

// ---------- Interactions (slash commands + boutons + modals) ----------

client.on('interactionCreate', async (interaction) => {
  const cfg = loadConfig();

  // ----- MODAL SUBMIT (captcha) -----
  if (interaction.isModalSubmit()) {
    if (interaction.customId.startsWith('captcha_modal_')) {
      const expectedCode = interaction.customId.replace('captcha_modal_', '');
      const submitted = (interaction.fields.getTextInputValue('captcha_input') || '').trim().toUpperCase();

      if (submitted === expectedCode) {
        captchaManager.setVerified(interaction.guild.id, interaction.user.id);
        const reglementMention = cfg.channels.reglement ? `<#${cfg.channels.reglement}>` : 'le salon règlement';
        await interaction.reply({
          content: `✅ Captcha validé ! Rends-toi maintenant dans ${reglementMention} et accepte le règlement (bouton ou réaction) pour débloquer le serveur.`,
          ephemeral: true,
        });
      } else {
        await interaction.reply({
          content: '❌ Code incorrect. Reclique sur le bouton pour générer un nouveau code et réessaie.',
          ephemeral: true,
        });
      }
      return;
    }
  }

  // ----- BOUTONS -----
  if (interaction.isButton()) {
    // Bouton captcha : ouvre le formulaire de vérification
    if (interaction.customId === 'start_captcha') {
      const code = captchaManager.generateCode();
      const modal = new ModalBuilder()
        .setCustomId(`captcha_modal_${code}`)
        .setTitle('Vérification anti-robot');

      const input = new TextInputBuilder()
        .setCustomId('captcha_input')
        .setLabel(`Tape ce code : ${code}`)
        .setStyle(TextInputStyle.Short)
        .setMinLength(5)
        .setMaxLength(5)
        .setPlaceholder(code)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(input));
      await interaction.showModal(modal);
      return;
    }

    // Ouverture d'un ticket de recrutement
    if (interaction.customId === 'open_ticket') {
      await interaction.deferReply({ ephemeral: true });
      const guild = interaction.guild;
      const existing = guild.channels.cache.find(
        c => c.topic === `ticket-owner:${interaction.user.id}` && !ticketManager.get(c.id)?.closed
      );
      if (existing) {
        return interaction.editReply({ content: `Tu as déjà un salon ouvert : ${existing}` });
      }

      const overwrites = [
        { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
        {
          id: interaction.user.id,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
        {
          id: client.user.id,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ManageChannels,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
      ];
      if (cfg.roles.fondateur) {
        overwrites.push({
          id: cfg.roles.fondateur,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        });
      }

      const channel = await guild.channels.create({
        name: `ticket-${interaction.user.username}`.slice(0, 90),
        type: ChannelType.GuildText,
        parent: cfg.channels.ticketCategory || undefined,
        topic: `ticket-owner:${interaction.user.id}`,
        permissionOverwrites: overwrites,
      });

      ticketManager.createTicket(channel.id, interaction.user.id);

      const welcomeEmbed = new EmbedBuilder()
        .setTitle('🎫 Nouveau ticket de recrutement')
        .setDescription(formatTemplate(cfg.messages.ticketWelcome, { user: `<@${interaction.user.id}>` }))
        .setColor(hexToInt(cfg.panel.color, 0x5865f2));

      const closeRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('close_ticket')
          .setLabel(cfg.closeButtonLabel || 'Accepter / Fermer')
          .setStyle(ButtonStyle.Success)
      );

      await channel.send({ embeds: [welcomeEmbed], components: [closeRow] });

      try {
        await interaction.user.send(formatTemplate(cfg.messages.ticketDM, {
          user: interaction.user.username,
          guild: guild.name,
          channel: `<#${channel.id}>`,
        }));
      } catch (err) {
        // DMs fermés, on ignore
      }

      return interaction.editReply({ content: `Ton salon a été créé : ${channel}` });
    }

    // Ouverture d'un ticket de support (indépendant du recrutement)
    if (interaction.customId === 'open_support_ticket') {
      await interaction.deferReply({ ephemeral: true });
      const guild = interaction.guild;
      const existing = guild.channels.cache.find(
        c => c.topic === `support-ticket-owner:${interaction.user.id}` && !ticketManager.get(c.id)?.closed
      );
      if (existing) {
        return interaction.editReply({ content: `Tu as déjà un ticket de support ouvert : ${existing}` });
      }

      const overwrites = [
        { id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
        {
          id: interaction.user.id,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
        {
          id: client.user.id,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ManageChannels,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        },
      ];
      if (cfg.roles.support) {
        overwrites.push({
          id: cfg.roles.support,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        });
      }
      if (cfg.roles.fondateur) {
        overwrites.push({
          id: cfg.roles.fondateur,
          allow: [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.ReadMessageHistory,
          ],
        });
      }

      const channel = await guild.channels.create({
        name: `support-${interaction.user.username}`.slice(0, 90),
        type: ChannelType.GuildText,
        parent: cfg.channels.supportCategory || undefined,
        topic: `support-ticket-owner:${interaction.user.id}`,
        permissionOverwrites: overwrites,
      });

      ticketManager.createTicket(channel.id, interaction.user.id, 'support');

      const welcomeEmbed = new EmbedBuilder()
        .setTitle('🎫 Nouveau ticket de support')
        .setDescription(formatTemplate(cfg.messages.supportTicketWelcome, { user: `<@${interaction.user.id}>` }))
        .setColor(hexToInt(cfg.supportPanel.color, 0x5865f2));

      const closeRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('close_ticket')
          .setLabel(cfg.closeButtonLabel || 'Accepter / Fermer')
          .setStyle(ButtonStyle.Success)
      );

      await channel.send({ embeds: [welcomeEmbed], components: [closeRow] });

      try {
        await interaction.user.send(formatTemplate(cfg.messages.supportTicketDM, {
          user: interaction.user.username,
          guild: guild.name,
          channel: `<#${channel.id}>`,
        }));
      } catch (err) {
        // DMs fermés, on ignore
      }

      return interaction.editReply({ content: `Ton ticket de support a été créé : ${channel}` });
    }

    // Fermeture d'un ticket (recrutement OU support, selon ticket.type)
    if (interaction.customId === 'close_ticket') {
      const ticket = ticketManager.get(interaction.channel.id);
      if (!ticket) {
        return interaction.reply({ content: "Ce salon n'est pas un ticket suivi.", ephemeral: true });
      }
      // Fondateur, support (si ticket support), ou admin peuvent fermer
      const member = interaction.member;
      const canClose = canManageTicket(member, cfg);
      if (!canClose) {
        return interaction.reply({ content: "Tu n'as pas la permission de fermer ce ticket.", ephemeral: true });
      }

      await interaction.reply({ content: '🔒 Fermeture du ticket en cours...' });

      const closed = ticketManager.closeTicket(interaction.channel.id, interaction.user.tag);
      const durationMs = closed.closedAt - closed.createdAt;

      // Log dans le salon de logs (salon dédié support si configuré, sinon salon de logs commun)
      const logChannelId = (closed.type === 'support' && cfg.channels.supportLogs) ? cfg.channels.supportLogs : cfg.channels.logs;
      if (logChannelId) {
        try {
          const logChannel = await interaction.guild.channels.fetch(logChannelId);
          const owner = await client.users.fetch(closed.userId).catch(() => null);
          const transcript = closed.messages
            .slice(-15)
            .map(m => `**${m.author}:** ${m.content}`)
            .join('\n') || '*Aucun message enregistré*';

          const logEmbed = new EmbedBuilder()
            .setTitle(closed.type === 'support' ? '🎫 Ticket support fermé' : '🎫 Ticket fermé')
            .setColor(0x2ecc71)
            .addFields(
              { name: 'Utilisateur', value: owner ? `${owner.tag} (${owner.id})` : closed.userId, inline: true },
              { name: 'Fermé par', value: closed.closedBy, inline: true },
              { name: 'Durée', value: formatDuration(durationMs), inline: true },
              { name: 'Messages envoyés', value: `${closed.messageCount}`, inline: true },
              { name: 'Ouvert le', value: `<t:${Math.floor(closed.createdAt / 1000)}:f>`, inline: false },
              { name: 'Fermé le', value: `<t:${Math.floor(closed.closedAt / 1000)}:f>`, inline: false },
              { name: 'Derniers messages', value: transcript.slice(0, 1000) }
            )
            .setTimestamp();

          await logChannel.send({ embeds: [logEmbed] });
        } catch (err) {
          console.error('Erreur envoi log:', err.message);
        }
      }

      // DM à l'utilisateur
      try {
        const owner = await client.users.fetch(closed.userId);
        const dmTemplate = closed.type === 'support' ? cfg.messages.supportTicketClosedDM : cfg.messages.ticketClosedDM;
        await owner.send(formatTemplate(dmTemplate, { guild: interaction.guild.name }));
      } catch (err) {
        // DMs fermés
      }

      const delay = (cfg.closeDelaySeconds ?? 5) * 1000;
      setTimeout(() => {
        interaction.channel.delete().catch(() => {});
      }, delay);

      return;
    }
  }

  // ----- SLASH COMMANDS -----
  if (!interaction.isChatInputCommand()) return;

  switch (interaction.commandName) {
    case 'config-recrutement': {
      const titre = interaction.options.getString('titre');
      const description = interaction.options.getString('description');
      const image = interaction.options.getString('image');
      const bouton = interaction.options.getString('bouton');
      const couleur = interaction.options.getString('couleur');

      if (titre) cfg.panel.title = titre;
      if (description) cfg.panel.description = description;
      if (image) cfg.panel.imageUrl = image;
      if (bouton) cfg.panel.buttonLabel = bouton;
      if (couleur) cfg.panel.color = couleur;
      saveConfig(cfg);

      return interaction.reply({ content: "✅ Configuration du panel de recrutement enregistrée. Utilise `/panel-recrutement` pour l'envoyer.", ephemeral: true });
    }

    case 'panel-recrutement': {
      const titre = interaction.options.getString('titre');
      const description = interaction.options.getString('description');
      const image = interaction.options.getString('image');
      const bouton = interaction.options.getString('bouton');
      const couleur = interaction.options.getString('couleur');

      if (titre) cfg.panel.title = titre;
      if (description) cfg.panel.description = description;
      if (image) cfg.panel.imageUrl = image;
      if (bouton) cfg.panel.buttonLabel = bouton;
      if (couleur) cfg.panel.color = couleur;
      saveConfig(cfg);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('open_ticket')
          .setLabel(cfg.panel.buttonLabel)
          .setEmoji(cfg.panel.buttonEmoji || '📋')
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.channel.send({ embeds: [buildPanelEmbed(cfg)], components: [row] });
      return interaction.reply({ content: '✅ Panel de recrutement envoyé.', ephemeral: true });
    }

    case 'config-support': {
      const titre = interaction.options.getString('titre');
      const description = interaction.options.getString('description');
      const image = interaction.options.getString('image');
      const bouton = interaction.options.getString('bouton');
      const couleur = interaction.options.getString('couleur');

      if (titre) cfg.supportPanel.title = titre;
      if (description) cfg.supportPanel.description = description;
      if (image) cfg.supportPanel.imageUrl = image;
      if (bouton) cfg.supportPanel.buttonLabel = bouton;
      if (couleur) cfg.supportPanel.color = couleur;
      saveConfig(cfg);

      return interaction.reply({ content: "✅ Configuration du panel de support enregistrée. Utilise `/panel-support` pour l'envoyer.", ephemeral: true });
    }

    case 'panel-support': {
      const titre = interaction.options.getString('titre');
      const description = interaction.options.getString('description');
      const image = interaction.options.getString('image');
      const bouton = interaction.options.getString('bouton');
      const couleur = interaction.options.getString('couleur');

      if (titre) cfg.supportPanel.title = titre;
      if (description) cfg.supportPanel.description = description;
      if (image) cfg.supportPanel.imageUrl = image;
      if (bouton) cfg.supportPanel.buttonLabel = bouton;
      if (couleur) cfg.supportPanel.color = couleur;
      saveConfig(cfg);

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('open_support_ticket')
          .setLabel(cfg.supportPanel.buttonLabel)
          .setEmoji(cfg.supportPanel.buttonEmoji || '🎫')
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.channel.send({ embeds: [buildSupportPanelEmbed(cfg)], components: [row] });
      return interaction.reply({ content: '✅ Panel de support envoyé dans ce salon.', ephemeral: true });
    }

    case 'config-reglement': {
      const titre = interaction.options.getString('titre');
      const description = interaction.options.getString('description');
      const image = interaction.options.getString('image');
      const bouton = interaction.options.getString('bouton');
      const couleur = interaction.options.getString('couleur');

      if (titre) cfg.reglement.title = titre;
      if (description) cfg.reglement.description = description;
      if (image) cfg.reglement.imageUrl = image;
      if (bouton) cfg.reglement.buttonLabel = bouton;
      if (couleur) cfg.reglement.color = couleur;
      saveConfig(cfg);

      return interaction.reply({ content: "✅ Configuration du règlement enregistrée. Utilise `/panel-reglement` pour l'envoyer.", ephemeral: true });
    }

    case 'panel-reglement': {
      const titre = interaction.options.getString('titre');
      const description = interaction.options.getString('description');
      const image = interaction.options.getString('image');
      const bouton = interaction.options.getString('bouton');
      const couleur = interaction.options.getString('couleur');

      if (titre) cfg.reglement.title = titre;
      if (description) cfg.reglement.description = description;
      if (image) cfg.reglement.imageUrl = image;
      if (bouton) cfg.reglement.buttonLabel = bouton;
      if (couleur) cfg.reglement.color = couleur;
      cfg.channels.reglement = interaction.channel.id;

      const sent = await interaction.channel.send({ embeds: [buildReglementEmbed(cfg)] });

      try {
        await sent.react(cfg.reglement.buttonEmoji || '✅');
      } catch (err) {
        console.error('Impossible de réagir au message de règlement:', err.message);
      }

      cfg.reglement.messageId = sent.id;
      saveConfig(cfg);

      return interaction.reply({ content: `✅ Panel de règlement envoyé. Les membres doivent réagir avec ${cfg.reglement.buttonEmoji || '✅'} sur ce message pour valider leur accès.`, ephemeral: true });
    }

    case 'config-verification': {
      const roleMembre = interaction.options.getRole('role_membre');
      const roleNonVerifie = interaction.options.getRole('role_non_verifie');
      const salonReglement = interaction.options.getChannel('salon_reglement');
      const salonExplicatif = interaction.options.getChannel('salon_explicatif');
      const captchaOpt = interaction.options.getBoolean('captcha');

      if (roleMembre) cfg.roles.membre = roleMembre.id;
      if (roleNonVerifie) cfg.roles.nonVerifie = roleNonVerifie.id;
      if (salonReglement) cfg.channels.reglement = salonReglement.id;
      if (salonExplicatif) cfg.channels.explicatif = salonExplicatif.id;
      if (captchaOpt !== null) cfg.captcha.enabled = captchaOpt;
      saveConfig(cfg);

      return interaction.reply({ content: "✅ Configuration de vérification enregistrée. Utilise `/panel-verification` pour verrouiller le serveur et envoyer le panel captcha.", ephemeral: true });
    }

    case 'panel-verification': {
      if (!cfg.channels.explicatif) {
        return interaction.reply({ content: "❌ Configure d'abord un salon explicatif avec `/config-verification`.", ephemeral: true });
      }
      cfg.verification = { enabled: true };
      saveConfig(cfg);

      await interaction.reply({ content: '🔒 Verrouillage du serveur en cours pour les non-vérifiés...', ephemeral: true });

      const channels = await interaction.guild.channels.fetch();
      for (const [, channel] of channels) {
        if (!channel) continue;
        await applyVerificationLockOnChannel(channel, cfg);
      }

      try {
        const explicatifChannel = await interaction.guild.channels.fetch(cfg.channels.explicatif);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('start_captcha')
            .setLabel(cfg.captchaPanel.buttonLabel)
            .setEmoji('🔐')
            .setStyle(ButtonStyle.Primary)
        );
        await explicatifChannel.send({ embeds: [buildCaptchaEmbed(cfg)], components: needsCaptcha(cfg) ? [row] : [] });
      } catch (err) {
        console.error('Impossible d\'envoyer le panel captcha:', err.message);
      }

      return interaction.followUp({ content: '✅ Serveur verrouillé et panel de vérification envoyé dans le salon explicatif.', ephemeral: true });
    }

    case 'info': {
      const check = (bool) => (bool ? '✅' : '❌');

      const embed = new EmbedBuilder()
        .setTitle(`🛡️ État de la configuration — ${interaction.guild.name}`)
        .setColor(0x5865f2)
        .setThumbnail(interaction.guild.iconURL({ size: 256 }) || null)
        .addFields(
          {
            name: '🔒 Vérification à l\'arrivée',
            value: `${check(cfg.verification?.enabled)} Verrouillage serveur\n${check(Boolean(cfg.roles.nonVerifie))} Rôle non-vérifié configuré\n${check(Boolean(cfg.roles.membre))} Rôle membre configuré`,
            inline: true,
          },
          {
            name: '🔐 Captcha anti-robot',
            value: `${check(needsCaptcha(cfg))} Captcha ${needsCaptcha(cfg) ? 'activé' : 'désactivé'}\n${check(Boolean(cfg.channels.explicatif))} Salon explicatif configuré`,
            inline: true,
          },
          {
            name: '📜 Règlement',
            value: `${check(Boolean(cfg.channels.reglement))} Salon règlement configuré\n${check(Boolean(cfg.reglement.messageId))} Panel envoyé\nÉmoji de validation : ${cfg.reglement.buttonEmoji || '✅'}`,
            inline: true,
          },
          {
            name: '📋 Recrutement',
            value: `${check(Boolean(cfg.channels.ticketCategory))} Catégorie de tickets configurée\n${check(Boolean(cfg.channels.logs))} Salon de logs configuré`,
            inline: true,
          },
          {
            name: '🎫 Support',
            value: `${check(Boolean(cfg.channels.supportCategory))} Catégorie de tickets support\n${check(Boolean(cfg.channels.supportLogs || cfg.channels.logs))} Salon de logs\n${check(Boolean(cfg.roles.support))} Rôle support configuré`,
            inline: true,
          },
          {
            name: '⭐ Auto-react fondateurs',
            value: `${check(Boolean(cfg.autoReact?.enabled))} ${cfg.autoReact?.enabled ? `Activé (${cfg.autoReact.emoji || '✅'})` : 'Désactivé'}`,
            inline: true,
          },
          {
            name: '👤 Rôle fondateur',
            value: `${check(Boolean(cfg.roles.fondateur))} ${cfg.roles.fondateur ? `<@&${cfg.roles.fondateur}>` : 'Non configuré'}`,
            inline: true,
          },
        )
        .setFooter({ text: 'Utilise /config-verification, /config-recrutement, /config-support ou /config-reglement pour modifier ces réglages.' });

      return interaction.reply({ embeds: [embed] }); // public, visible par tout le monde
    }

    case 'config': {
      const sub = interaction.options.getSubcommand();
      if (sub === 'show') {
        const embed = new EmbedBuilder()
          .setTitle('⚙️ Configuration actuelle')
          .setDescription('```json\n' + JSON.stringify(cfg, null, 2).slice(0, 3900) + '\n```')
          .setColor(0x5865f2);
        return interaction.reply({ embeds: [embed], ephemeral: true });
      }
      if (sub === 'set') {
        const chemin = interaction.options.getString('chemin');
        let valeur = interaction.options.getString('valeur');
        if (valeur === 'true') valeur = true;
        else if (valeur === 'false') valeur = false;
        setPath(cfg, chemin, valeur);
        saveConfig(cfg);
        return interaction.reply({ content: `✅ \`${chemin}\` mis à jour : \`${valeur}\``, ephemeral: true });
      }
      return;
    }

    case 'userinfo': {
      const target = interaction.options.getUser('utilisateur') || interaction.user;
      const member = await interaction.guild.members.fetch(target.id).catch(() => null);

      const embed = new EmbedBuilder()
        .setTitle(`Informations sur ${target.tag}`)
        .setThumbnail(target.displayAvatarURL({ size: 256 }))
        .setColor(0x5865f2)
        .addFields(
          { name: 'ID', value: target.id, inline: true },
          { name: 'Compte créé le', value: `<t:${Math.floor(target.createdTimestamp / 1000)}:f>`, inline: true }
        );

      if (member) {
        embed.addFields(
          { name: 'A rejoint le', value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:f>` : 'Inconnu', inline: true },
          { name: `Rôles (${member.roles.cache.size - 1})`, value: member.roles.cache.filter(r => r.id !== interaction.guild.id).map(r => `<@&${r.id}>`).join(' ').slice(0, 1000) || 'Aucun' }
        );
      }

      return interaction.reply({ embeds: [embed] });
    }

    case 'clear': {
      const nombre = interaction.options.getInteger('nombre');
      const salon = interaction.options.getChannel('salon') || interaction.channel;
      if (nombre < 1 || nombre > 100) {
        return interaction.reply({ content: 'Le nombre doit être entre 1 et 100.', ephemeral: true });
      }
      await interaction.deferReply({ ephemeral: true });
      try {
        const deleted = await salon.bulkDelete(nombre, true);
        return interaction.editReply({ content: `🧹 ${deleted.size} message(s) supprimé(s) dans ${salon}.` });
      } catch (err) {
        return interaction.editReply({ content: "Erreur : je ne peux supprimer que des messages de moins de 14 jours." });
      }
    }

    case 'say': {
      const message = interaction.options.getString('message');
      const salon = interaction.options.getChannel('salon') || interaction.channel;
      await salon.send(message);
      return interaction.reply({ content: '✅ Message envoyé.', ephemeral: true });
    }

    case 'embed': {
      const titre = interaction.options.getString('titre');
      const description = interaction.options.getString('description');
      const image = interaction.options.getString('image');
      const couleur = interaction.options.getString('couleur');
      const salon = interaction.options.getChannel('salon') || interaction.channel;

      const embed = new EmbedBuilder()
        .setDescription(description)
        .setColor(hexToInt(couleur, 0x5865f2));
      if (titre) embed.setTitle(titre);
      if (image) embed.setImage(image);

      await salon.send({ embeds: [embed] });
      return interaction.reply({ content: '✅ Embed envoyé.', ephemeral: true });
    }

    case 'close': {
      const ticket = ticketManager.get(interaction.channel.id);
      if (!ticket) {
        return interaction.reply({ content: "Ce salon n'est pas un ticket suivi.", ephemeral: true });
      }
      return interaction.reply({ content: "Utilise le bouton **" + (cfg.closeButtonLabel || 'Accepter / Fermer') + "** présent dans ce salon pour fermer le ticket proprement (logs + DM inclus)." });
    }
  }
});

// Récupération du token : compatible avec .env et les variables Pterodactyl/DisHost.
const TOKEN_ENV_NAMES = [
  'DISCORD_TOKEN',
  'BOT_TOKEN',
  'DISCORD_BOT_TOKEN',
  'TOKEN_DU_BOT',
  'TOKEN'
];

let discordToken = TOKEN_ENV_NAMES
  .map((name) => process.env[name])
  .find((value) => typeof value === 'string' && value.trim().length > 0 && value.trim() !== 'CHANGE_ME');

// Certains panels donnent un nom différent à la variable. On tente alors
// les variables d'environnement dont le nom contient TOKEN.
if (!discordToken) {
  const tokenCandidate = Object.entries(process.env).find(([name, value]) =>
    /TOKEN/i.test(name) &&
    typeof value === 'string' &&
    value.trim().length > 20 &&
    value.trim() !== 'CHANGE_ME' &&
    !/^(npm_|NODE_|DOCKER_)/i.test(name)
  );
  discordToken = tokenCandidate?.[1];
}

if (!discordToken) {
  console.error('❌ Aucun token Discord valide n\'a été trouvé dans les variables d\'environnement.');
  console.error('➡️ Dans DisHost, remplis la variable « TOKEN DU BOT » avec le token du bot, puis redémarre le serveur.');
  process.exit(1);
}

keepAlive(client);
client.login(discordToken.trim());
