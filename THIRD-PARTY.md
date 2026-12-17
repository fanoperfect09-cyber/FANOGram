# Composants tiers

## ntgcalls (moteur d'appels) — LGPL-3.0
- Projet : <https://github.com/pytgcalls/ntgcalls> — paquet Maven `io.github.pytgcalls:ntgcalls:3.0.7`.
- Licence : GNU Lesser General Public License v3.0 (<https://www.gnu.org/licenses/lgpl-3.0.html>).
- FANOGram utilise la bibliothèque **telle que publiée, sans modification**, liée dynamiquement (bibliothèque `libntgcalls.so` dans l'APK). Le code source de la bibliothèque est disponible sur le dépôt ci-dessus. Vous pouvez la remplacer par une autre version en changeant la ligne `implementation 'io.github.pytgcalls:ntgcalls:…'` dans `android/app/build.gradle` et en recompilant.
- La bibliothèque embarque WebRTC (licence BSD) et d'autres composants dont les licences sont listées dans l'archive de la bibliothèque (`META-INF`).
- À mentionner aussi dans la fiche du store et dans « À propos ».

## GramJS (`telegram`) — MIT
Client MTProto pour JavaScript. <https://github.com/gram-js/gramjs>

## Capacitor — MIT
<https://capacitorjs.com>
