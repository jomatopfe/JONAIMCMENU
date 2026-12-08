# JOMATOPFE · accès à distance

Aucun code n'est écrit dans les fichiers.

- Votre clé administrateur : dans Render > votre service > Environment > ADMIN_KEY (vous la choisissez, 6 caractères minimum). Identifiant : admin.
- Clés des agents : créées par vous dans la page Administration (/admin.html). Chaque agent reçoit son identifiant et sa clé.

Ce que voit chaque personne :
- Agent : onglets 1 Patient, 2 Menus, 3 Rapport seulement.
- Administrateur : tout, plus le bouton « Administration des agents » (créer, désactiver, nouvelle clé, supprimer, dernière connexion).

Pour cacher complètement l'application (sans passer par ANIMUK-GESTION), placez son fichier index.html dans le dossier public sous le nom app.html.

Version gratuite de Render : la liste des agents est effacée quand le service redémarre. Gardez la liste des identifiants.

Suivi : chaque clic sur « Générer les recommandations » est enregistré sur le serveur (agent, date, mesures). Visible dans Administration > Patients testés / Voir ses tests.
