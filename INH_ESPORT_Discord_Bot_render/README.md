# Bot de recrutement Discord — 100% configurable

## ⚠️ IMPORTANT — sécurité du token

Le token que tu as collé dans le chat est **grillé**. Va tout de suite sur
https://discord.com/developers/applications → ton app → **Bot** → **Reset Token**,
copie le nouveau, et mets-le **uniquement** dans le fichier `.env` (jamais dans le code,
jamais dans un message, jamais sur GitHub public).

## Déploiement sur Render (gratuit, sans carte)

1. Pousse ce dossier sur un repo GitHub (public ou privé).
2. Sur [render.com](https://render.com) → **New** → **Web Service** → connecte ton repo.
3. Configure :
   - **Build Command** : `npm install`
   - **Start Command** : `npm start`
4. Dans l'onglet **Environment**, ajoute les variables : `DISCORD_TOKEN`, `CLIENT_ID`, `GUILD_ID`
   (mêmes valeurs que dans ton `.env` local — Render n'utilise pas le fichier `.env`).
5. Déploie. Le bot écoute maintenant aussi sur un port HTTP (`keepAlive.js`) pour que Render
   le considère "en vie" — c'est nécessaire, ce n'est pas lié aux commandes Discord.
6. Le plan gratuit met le service en veille après 15 min d'inactivité HTTP. Va sur
   [UptimeRobot](https://uptimerobot.com) (gratuit, sans carte), crée un monitor HTTP(s) qui ping
   l'URL Render (ex. `https://ton-bot.onrender.com/ping`) toutes les 5 minutes pour empêcher la veille.
7. Les commandes slash ne se redéploient pas toutes seules : lance `npm run deploy` en local une fois
   (ou ajoute-le au build) après chaque changement dans `commands.js`.

## Installation

1. Installe [Node.js](https://nodejs.org) (version 18+).
2. Dans le dossier du projet :
   ```bash
   npm install
   ```
3. Copie `.env.example` en `.env` et remplis :
   ```
   DISCORD_TOKEN=ton_nouveau_token
   CLIENT_ID=1539271628549128232
   GUILD_ID=1539204106374352937
   ```
4. Sur le [Developer Portal](https://discord.com/developers/applications) → ton app → **Bot** :
   active **Server Members Intent** et **Message Content Intent** (obligatoires pour ce bot).
5. Invite le bot avec ce lien (remplace CLIENT_ID) — permissions : Gérer les rôles, Gérer les salons,
   Gérer les messages, Envoyer des messages, Intégrer des liens, Ajouter des réactions :
   ```
   https://discord.com/api/oauth2/authorize?client_id=CLIENT_ID&permissions=268503120&scope=bot%20applications.commands
   ```
   ⚠️ Le rôle du bot doit être **au-dessus** des rôles "membre" et "non-vérifié" dans la hiérarchie
   des rôles (Paramètres du serveur → Rôles), sinon il ne pourra pas les attribuer/retirer.
6. Déploie les commandes slash :
   ```bash
   npm run deploy
   ```
7. Lance le bot :
   ```bash
   npm start
   ```

## Liste des commandes

### Recrutement
- `/config-recrutement titre: description: image: bouton: couleur:` → règle le panel de recrutement
  **sans l'envoyer**.
- `/panel-recrutement titre: description: image: bouton: couleur:` → envoie (ou renvoie) le panel de
  recrutement dans le salon courant. Les options sont facultatives : si tu ne mets rien, il réutilise
  la config déjà enregistrée (via `/config-recrutement` ou un envoi précédent).

### Support (ticket indépendant du recrutement)
- `/config-support titre: description: image: bouton: couleur:` → règle le panel de support
  **sans l'envoyer**.
- `/panel-support titre: description: image: bouton: couleur:` → envoie (ou renvoie) le panel de
  support dans le salon courant. Bouton "🎫 Ouvrir un ticket" séparé du bouton de recrutement :
  ça crée un salon `support-pseudo` distinct des salons `ticket-pseudo` de recrutement, avec ses
  propres messages de bienvenue/DM/fermeture.
- `/config set chemin:roles.support valeur:ID_DU_ROLE` → rôle qui voit et peut fermer les tickets
  support (en plus du rôle fondateur, qui garde accès à tout).
- `/config set chemin:channels.supportCategory valeur:ID_DE_LA_CATEGORIE` → catégorie où sont créés
  les salons de support (crée d'abord une catégorie dédiée, ex. "Tickets Support").
- `/config set chemin:channels.supportLogs valeur:ID_DU_SALON` → salon de logs dédié aux tickets
  support. Si tu ne le configures pas, le bot réutilise `channels.logs`.

### Règlement
- `/config-reglement titre: description: image: bouton: couleur:` → règle le panel de règlement
  **sans l'envoyer**.
- `/panel-reglement titre: description: image: couleur:` → envoie le règlement dans le salon
  courant. Ce salon devient automatiquement le "salon règlement". Le bot ajoute lui-même une réaction
  ✅ sur le message : **le membre doit réagir avec ✅ sur ce message** pour obtenir accès au serveur
  (il n'y a plus de bouton, uniquement la réaction).

### Vérification / Captcha
- `/config-verification role_membre: role_non_verifie: salon_reglement: salon_explicatif: captcha:`
  → configure les rôles, les salons et active/désactive le captcha (true/false), **sans rien envoyer**.
- `/panel-verification` → verrouille tous les salons du serveur pour le rôle "non-vérifié" (sauf les
  salons règlement/explicatif) et envoie le panel captcha (bouton "🔐 Se vérifier") dans le salon
  explicatif. Les nouveaux salons créés ensuite sont automatiquement verrouillés aussi.

### Info (visible par tout le monde)
- `/info` → affiche un embed public listant tout ce qui est activé/configuré sur le serveur :
  vérification, captcha, règlement, recrutement, auto-react, rôle fondateur, etc.

### Config brute
- `/config show` → affiche toute la config actuelle (JSON).
- `/config set chemin:panel.title valeur:"Rejoins-nous !"` → modifie n'importe quel champ, par exemple :
  - `panel.title`, `panel.description`, `panel.imageUrl`, `panel.buttonLabel`, `panel.color`
  - `reglement.title`, `reglement.description`, `reglement.buttonLabel`, `reglement.buttonEmoji`
  - `captchaPanel.title`, `captchaPanel.description`, `captcha.enabled`
  - `roles.fondateur` (⚠️ à définir toi-même, l'ID du rôle fondateurs)
  - `roles.membre`, `roles.nonVerifie` (déjà pré-remplis avec tes IDs)
  - `channels.logs`, `channels.ticketCategory`, `channels.explicatif`, `channels.reglement`
  - `messages.ticketWelcome`, `messages.ticketDM`, `messages.ticketClosedDM`, `messages.welcomeNewMember`
    (utilisent les variables `{user}`, `{guild}`, `{channel}`, `{reglementChannel}`)
  - `autoReact.enabled`, `autoReact.emoji`, `autoReact.ownerIds` (liste d'IDs : édite `config.json`
    directement pour ce champ précis)
  - `closeButtonLabel`, `closeDelaySeconds`

### Utilitaires
- `/userinfo` : embed avec avatar, ID, date de création du compte, date d'arrivée, rôles.
- `/clear` : supprime jusqu'à 100 messages dans n'importe quel salon.
- `/say` et `/embed` : fait parler le bot où tu veux, en texte brut ou en embed.
- `/close` : rappelle comment fermer un ticket proprement (via le bouton dans le salon).

## Étapes recommandées pour tout configurer

1. `/config set chemin:roles.fondateur valeur:ID_DU_ROLE_FONDATEURS`
2. `/config set chemin:channels.ticketCategory valeur:ID_DE_LA_CATEGORIE` (crée d'abord une catégorie
   "Tickets" sur le serveur)
3. `/config set chemin:channels.logs valeur:ID_DU_SALON_LOGS` (crée un salon logs, réservé aux fondateurs)
4. `/config-verification role_membre:@Membre role_non_verifie:@NonVérifié salon_reglement:#règlement salon_explicatif:#bienvenue captcha:true`
5. Envoie `/panel-reglement` dans ton salon règlement.
6. Envoie `/panel-recrutement` dans ton salon recrutement.
7. Envoie `/panel-verification` (n'importe où) pour verrouiller le serveur ET envoyer le panel captcha
   dans le salon explicatif.
8. Vérifie que tout est bien pris en compte avec `/info`.

### Pour le système de support (séparé du recrutement)

9. Crée une catégorie dédiée, ex. "Tickets Support", puis :
   `/config set chemin:channels.supportCategory valeur:ID_DE_LA_CATEGORIE`
10. (Optionnel) Crée/choisis un rôle "Support" puis :
    `/config set chemin:roles.support valeur:ID_DU_ROLE_SUPPORT`
11. (Optionnel) Salon de logs dédié : `/config set chemin:channels.supportLogs valeur:ID_DU_SALON`
    (sinon les logs support partent dans le même salon que les logs recrutement).
12. Va dans le salon où tu veux le panel de support (ex. `#support`) et tape simplement
    `/panel-support` — le panel est envoyé dans le salon où tu tapes la commande.

## Parcours d'un nouveau membre

1. Il rejoint → reçoit automatiquement le rôle "non-vérifié" → ne voit que les salons
   explicatif + règlement (+ ses propres tickets) → reçoit un message de bienvenue dans le
   salon explicatif.
2. S'il clique sur **"🔐 Se vérifier"** dans le salon explicatif → un formulaire (modal) s'ouvre avec
   un code à recopier → s'il tape le bon code, il est marqué "vérifié" côté bot.
   *(Le captcha peut être désactivé avec `/config-verification captcha:false`.)*
3. Il va ensuite dans le salon règlement, lit les règles, puis **réagit avec ✅ sur le message** →
   si le captcha est passé (ou désactivé), le bot retire le rôle "non-vérifié" et donne le rôle
   "membre" → accès au reste du serveur. S'il n'a pas encore fait le captcha, sa réaction est retirée
   et il reçoit un DM lui expliquant l'étape manquante.

## Fonctionnalités

- **Panel de recrutement** : titre / description / image / texte du bouton 100% configurables, avec
  commande de configuration séparée de l'envoi.
- **Ticket automatique** : clic sur le bouton → crée un salon privé visible uniquement par
  l'utilisateur, les fondateurs et le bot → message de bienvenue dans le salon → DM automatique
  à la personne qui a créé le salon.
- **Fermeture** : bouton "Accepter / Fermer" dans le ticket → envoie un log complet (durée, nombre de
  messages, derniers messages, qui a fermé) dans le salon de logs, DM à l'utilisateur, puis suppression
  du salon après quelques secondes.
- **Vérification par captcha** : formulaire anti-robot (code à recopier) avant de pouvoir accepter le
  règlement — protection basique contre les bots/raids.
- **Acceptation du règlement par réaction** : le membre réagit avec ✅ sur le message de règlement
  pour obtenir accès au serveur.
- **Verrouillage automatique** : les nouveaux salons créés après `/panel-verification` sont
  automatiquement verrouillés pour les non-vérifiés.
- **`/info` public** : n'importe qui peut voir en un coup d'œil ce qui est activé sur le serveur.
- **Auto-réaction** : le bot réagit automatiquement (emoji configurable) à tes messages et à ceux des
  fondateurs (à condition d'avoir ajouté ton ID dans `autoReact.ownerIds` et défini `roles.fondateur`).
- **`/userinfo`**, **`/clear`**, **`/say`**, **`/embed`** : utilitaires de modération/communication.

## Notes

- Les données des tickets sont stockées dans `data/tickets.json` (historique des 50 derniers messages
  par ticket, pour les logs).
- Les vérifications de captcha sont stockées dans `data/captcha.json` (persistant, survit à un
  redémarrage du bot).
- `roles.membre` = `1539214628842905690`, `roles.nonVerifie` = `1539276467207274526` sont déjà
  pré-remplis dans `config.json` avec les IDs que tu as donnés.
- Anciennes commandes renommées : `/setup-verification` → remplacée par
  `/config-verification` (réglages) + `/panel-verification` (verrouillage + envoi du panel captcha).
