const { SlashCommandBuilder, ChannelType } = require('discord.js');

const commands = [
  // ---------- RECRUTEMENT ----------
  new SlashCommandBuilder()
    .setName('config-recrutement')
    .setDescription('Configure le panel de recrutement SANS l\'envoyer (titre, description, image, bouton, couleur)')
    .addStringOption(o => o.setName('titre').setDescription('Titre du panel'))
    .addStringOption(o => o.setName('description').setDescription('Description du panel'))
    .addStringOption(o => o.setName('image').setDescription("URL de l'image"))
    .addStringOption(o => o.setName('bouton').setDescription('Texte du bouton'))
    .addStringOption(o => o.setName('couleur').setDescription('Couleur hex, ex: #5865F2'))
    .setDefaultMemberPermissions('0'),
  new SlashCommandBuilder()
    .setName('panel-recrutement')
    .setDescription('Envoie (ou met à jour) le panel de recrutement dans ce salon')
    .addStringOption(o => o.setName('titre').setDescription('Titre du panel'))
    .addStringOption(o => o.setName('description').setDescription('Description du panel'))
    .addStringOption(o => o.setName('image').setDescription("URL de l'image"))
    .addStringOption(o => o.setName('bouton').setDescription('Texte du bouton'))
    .addStringOption(o => o.setName('couleur').setDescription('Couleur hex, ex: #5865F2'))
    .setDefaultMemberPermissions('0'),

  // ---------- SUPPORT (ticket séparé, indépendant du recrutement) ----------
  new SlashCommandBuilder()
    .setName('config-support')
    .setDescription('Configure le panel de support SANS l\'envoyer (titre, description, image, bouton, couleur)')
    .addStringOption(o => o.setName('titre').setDescription('Titre du panel'))
    .addStringOption(o => o.setName('description').setDescription('Description du panel'))
    .addStringOption(o => o.setName('image').setDescription("URL de l'image"))
    .addStringOption(o => o.setName('bouton').setDescription('Texte du bouton'))
    .addStringOption(o => o.setName('couleur').setDescription('Couleur hex, ex: #5865F2'))
    .setDefaultMemberPermissions('0'),
  new SlashCommandBuilder()
    .setName('panel-support')
    .setDescription('Envoie (ou met à jour) le panel de support dans ce salon')
    .addStringOption(o => o.setName('titre').setDescription('Titre du panel'))
    .addStringOption(o => o.setName('description').setDescription('Description du panel'))
    .addStringOption(o => o.setName('image').setDescription("URL de l'image"))
    .addStringOption(o => o.setName('bouton').setDescription('Texte du bouton'))
    .addStringOption(o => o.setName('couleur').setDescription('Couleur hex, ex: #5865F2'))
    .setDefaultMemberPermissions('0'),

  // ---------- REGLEMENT ----------
  new SlashCommandBuilder()
    .setName('config-reglement')
    .setDescription('Configure le panel de règlement SANS l\'envoyer (titre, texte, image, bouton, couleur)')
    .addStringOption(o => o.setName('titre').setDescription('Titre'))
    .addStringOption(o => o.setName('description').setDescription('Texte du règlement'))
    .addStringOption(o => o.setName('image').setDescription("URL de l'image"))
    .addStringOption(o => o.setName('bouton').setDescription('Texte du bouton'))
    .addStringOption(o => o.setName('couleur').setDescription('Couleur hex'))
    .setDefaultMemberPermissions('0'),
  new SlashCommandBuilder()
    .setName('panel-reglement')
    .setDescription('Envoie le panel de règlement dans ce salon (bouton + réaction ✅ pour accepter)')
    .addStringOption(o => o.setName('titre').setDescription('Titre'))
    .addStringOption(o => o.setName('description').setDescription('Texte du règlement'))
    .addStringOption(o => o.setName('image').setDescription("URL de l'image"))
    .addStringOption(o => o.setName('bouton').setDescription('Texte du bouton'))
    .addStringOption(o => o.setName('couleur').setDescription('Couleur hex'))
    .setDefaultMemberPermissions('0'),

  // ---------- VERIFICATION / CAPTCHA ----------
  new SlashCommandBuilder()
    .setName('config-verification')
    .setDescription('Configure les rôles, salons et le captcha du système de vérification')
    .addRoleOption(o => o.setName('role_membre').setDescription('Rôle donné une fois vérifié'))
    .addRoleOption(o => o.setName('role_non_verifie').setDescription('Rôle donné à l\'arrivée (avant vérification)'))
    .addChannelOption(o => o.setName('salon_reglement').setDescription('Salon règlement').addChannelTypes(ChannelType.GuildText))
    .addChannelOption(o => o.setName('salon_explicatif').setDescription('Salon explicatif / captcha').addChannelTypes(ChannelType.GuildText))
    .addBooleanOption(o => o.setName('captcha').setDescription('Activer le captcha avant le règlement'))
    .setDefaultMemberPermissions('0'),
  new SlashCommandBuilder()
    .setName('panel-verification')
    .setDescription('Verrouille le serveur pour les non-vérifiés et envoie le panel de captcha dans le salon explicatif')
    .setDefaultMemberPermissions('0'),

  // ---------- INFO (public) ----------
  new SlashCommandBuilder()
    .setName('info')
    .setDescription('Affiche ce qui est configuré/activé sur ce serveur (protections, vérification, etc.)'),

  // ---------- CONFIG BRUTE ----------
  new SlashCommandBuilder()
    .setName('config')
    .setDescription('Voir ou modifier la configuration brute du bot')
    .addSubcommand(sub => sub.setName('show').setDescription('Affiche la configuration actuelle'))
    .addSubcommand(sub => sub.setName('set').setDescription('Modifie une valeur de config')
      .addStringOption(o => o.setName('chemin').setDescription('ex: panel.title').setRequired(true))
      .addStringOption(o => o.setName('valeur').setDescription('Nouvelle valeur').setRequired(true)))
    .setDefaultMemberPermissions('0'),

  // ---------- UTILITAIRES ----------
  new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription("Affiche les informations d'un membre")
    .addUserOption(o => o.setName('utilisateur').setDescription('Membre à inspecter')),
  new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Supprime des messages dans un salon')
    .addIntegerOption(o => o.setName('nombre').setDescription('Nombre de messages (1-100)').setRequired(true))
    .addChannelOption(o => o.setName('salon').setDescription('Salon cible'))
    .setDefaultMemberPermissions('8192'),
  new SlashCommandBuilder()
    .setName('say')
    .setDescription('Fait dire un message au bot')
    .addStringOption(o => o.setName('message').setDescription('Texte à envoyer').setRequired(true))
    .addChannelOption(o => o.setName('salon').setDescription('Salon cible'))
    .setDefaultMemberPermissions('0'),
  new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Fait envoyer un embed personnalisé au bot')
    .addStringOption(o => o.setName('description').setDescription('Texte').setRequired(true))
    .addStringOption(o => o.setName('titre').setDescription('Titre'))
    .addStringOption(o => o.setName('image').setDescription("URL de l'image"))
    .addStringOption(o => o.setName('couleur').setDescription('Couleur hex'))
    .addChannelOption(o => o.setName('salon').setDescription('Salon cible'))
    .setDefaultMemberPermissions('0'),
  new SlashCommandBuilder()
    .setName('close')
    .setDescription('Ferme le ticket de recrutement en cours')
    .setDefaultMemberPermissions('0'),
].map(c => c.toJSON());

module.exports = { commands };
