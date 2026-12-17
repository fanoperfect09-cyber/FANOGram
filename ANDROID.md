# FANOGram pour Android (APK)

L'application Android est une **WebView** (Capacitor) qui contient le site FANOGram. Le dossier `android/`
est un vrai projet Android Studio.

## IMPORTANT avant de compiler : vos clés Telegram

Le site a besoin de `VITE_TG_API_ID` et `VITE_TG_API_HASH` (https://my.telegram.org → API development tools).
Elles sont lues **au moment de la compilation**. Créez un fichier `.env` à la racine du projet (il n'est jamais
envoyé sur GitHub) :

```
VITE_TG_API_ID=123456
VITE_TG_API_HASH=0123456789abcdef0123456789abcdef
```

Sans ce fichier, l'application s'ouvre mais affiche « Configuration manquante ».

## Méthode 1 — la plus simple : Android Studio

1. Installez Node.js (version 20 ou 22) et Android Studio.
2. Dans le dossier du projet : `npm install`, puis `npm run android:sync`
   (compile le site et le copie dans l'application).
3. Android Studio → **Open** → choisissez le dossier `android/`.
4. Attendez la fin de « Gradle sync », puis menu **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. L'APK est dans `android/app/build/outputs/apk/debug/app-debug.apk`. Copiez-le sur le téléphone et installez-le
   (autorisez « sources inconnues »).

## Méthode 2 — script PowerShell

`./build-apk.ps1` fait tout (nécessite un **JDK 21** dans `JAVA_HOME` et le SDK Android. Si Windows refuse d'exécuter le script (« l'exécution de scripts est désactivée »), utilisez la méthode 1 ou lancez : `powershell -ExecutionPolicy Bypass -File .\build-apk.ps1`).

## Publier sur le Play Store

Le projet est **déjà prêt à être signé**. Une clé de signature (`fanogram-release.jks`) a été fabriquée avec l'APK livré ;
gardez-la précieusement (clé USB + gestionnaire de mots de passe) : **sans elle vous ne pourrez plus mettre l'application à jour**.
Ne la mettez jamais sur GitHub.

1. Copiez `fanogram-release.jks` dans un dossier de votre PC, puis créez `android/keystore.properties` (ce fichier est ignoré par Git) :
   ```
   storeFile=C:/chemin/vers/fanogram-release.jks
   storePassword=VOTRE_MOT_DE_PASSE
   keyAlias=fanogram
   keyPassword=VOTRE_MOT_DE_PASSE
   ```
2. Dans `android/` : `./gradlew assembleRelease bundleRelease`
   - APK signé (installable partout) : `app/build/outputs/apk/release/app-release.apk`
   - Fichier pour le Play Store : `app/build/outputs/bundle/release/app-release.aab`
3. Fiche, textes, questionnaires : voir `docs/PLAY-STORE.md`. Règles Telegram : `docs/CONFORMITE-TELEGRAM.md`.
4. Avant chaque nouvelle version publiée : augmentez `versionCode` (et `versionName`) dans `android/app/build.gradle`.

Identifiant de l'application : `com.fanogram.app` (à ne plus changer après la première publication).

## Ce qui change dans l'application par rapport au site

- Pas de service worker ni de bannière « Installer » (inutiles dans l'application).
- Bouton retour d'Android : ferme la fenêtre ouverte, sinon réduit l'application.
- Autorisations : micro (vocaux), appareil photo (photos, messages vidéo), notifications, position (sur action), service de premier plan (option).
- **Notifications** : notifications Android (code natif de FANOGram, `KeepAlivePlugin.java`). Elles arrivent tant que l'application est ouverte ou réduite.
  Option « Rester connecté en arrière-plan » (Paramètres → Notifications, désactivée par défaut) : un service de premier plan garde la
  connexion active, avec une notification permanente imposée par Android. **Non testé sur téléphone** ; certains fabricants
  (Xiaomi, Huawei, Samsung…) tuent quand même les applications : l'utilisateur doit alors retirer FANOGram de l'« optimisation de la batterie ».
  Application complètement fermée, aucune notification : Telegram n'envoie ses notifications « push » qu'à ses propres applications ;
  un client tiers a besoin de son propre serveur de connexion permanente, que FANOGram n'a pas (pas de serveur).
- Pages légales : `/privacy.html` et `/terms.html` (à compléter avec votre e-mail de contact).

## Identité visuelle

Logo A « Aurore » et fond 2 « Nuit dorée » (dossier `design/`). Les icônes PNG et les écrans de démarrage sont déjà générés
dans `public/` et `android/app/src/main/res/`. Pour les régénérer : `design/` contient les SVG sources.
