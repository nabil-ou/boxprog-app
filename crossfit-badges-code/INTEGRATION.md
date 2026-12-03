# Badges CrossFit 3D : intégration dans l'app Expo

Ce kit ajoute à l'app des badges 3D qu'on peut retourner : 19 mouvements × 4 niveaux = 76 badges.
Au tap, le badge fait un demi-tour ; on peut aussi le faire tourner en glissant, et il se recale sur la face la plus proche.

> **Pour Claude Code** : suis les étapes dans l'ordre, adapte les chemins aux conventions du projet
> (dossier `components/`, alias `@/`, expo-router…), puis fais les vérifications de l'étape 7.
> Ne committe ni le dossier `badges-supabase/` ni une clé secrète Supabase.

## Contenu

```
crossfit-badges-code.zip
├── INTEGRATION.md                 ← ce fichier
├── src/components/badges/
│   ├── index.ts                   exports publics
│   ├── Badge3D.tsx                badge 3D interactif (gestes, chargement, repli 2D)
│   ├── BadgeThumb.tsx             vignette 2D détourée (+ version verrouillée grisée)
│   ├── BadgeGallery.tsx           écran d'exemple : collection + vue 3D au tap
│   ├── catalog.ts                 19 mouvements, 4 niveaux, ids typés, noms anglais
│   ├── BadgeScene.tsx             scène three.js : matières, lumière, ressorts, ombre
│   ├── geometry.ts                extrusion du contour, UV recto/verso
│   ├── assets.ts                  chargement + préchargement (contour, textures)
│   ├── config.ts                  URL des fichiers (Supabase Storage)
│   ├── fiber.ts / fiber.web.ts    react-three-fiber natif (expo-gl) / web
└── scripts/upload-badges.mjs      envoi des fichiers vers Supabase Storage

crossfit-badges-assets.zip         (≈ 57 Mo, à téléverser, pas à mettre dans le repo)
└── badges-supabase/               76 × (shape.json, color.jpg, normal.jpg, mr.jpg, thumb.png, thumb_locked.png) + badges.json
```

Ids : `<mouvement>-<niveau>`, par ex. `strict-pull-up-bronze`, `ring-dip-gold`, `handstand-walk-diamond`.
Niveaux : `bronze`, `silver`, `gold`, `diamond`. La liste complète est dans `catalog.ts`.

## Prérequis

- Expo SDK 53 ou plus récent (React 19). Le code utilise `React.use()` et `@react-three/fiber` v9.
  Si le projet est encore en React 18, il faut d'abord monter de SDK (ou passer à `@react-three/fiber@8`
  et remplacer `use(loadBadgeShape(id))` dans `BadgeScene.tsx` par un chargement via Suspense).
- Fonctionne dans Expo Go et dans un development build : `expo-gl` est inclus.

## 1. Copier le code

Copier `src/components/badges/` dans le dossier de composants du projet. Le dossier n'importe rien d'autre du projet.

## 2. Installer les dépendances

```bash
npx expo install expo-gl expo-asset expo-file-system
npm install three@0.187.0 @react-three/fiber@^9.8.2
npm install -D @types/three@0.187.0
```

`three` est figé en 0.187 car les matières utilisent l'API d'irisation de cette version (`iridescenceThicknessMinimum/Maximum`).

## 3. Metro : une seule copie de three.js (important)

`@react-three/fiber/native` charge `three` en CommonJS, alors que le reste du code l'importe en module ES.
Sans réglage, Metro peut embarquer deux copies. La correction des textures que fait react-three-fiber
(nécessaire sur iOS et Android) ne s'appliquerait alors qu'à une seule copie, et les badges resteraient vides.
Ajouter dans `metro.config.js` (ou fusionner avec la config existante) :

```js
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Toujours résoudre "three" vers le même fichier
const THREE_ENTRY = require.resolve('three'); // …/node_modules/three/build/three.cjs
const previousResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') return { type: 'sourceFile', filePath: THREE_ENTRY };
  return (previousResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
```

Puis relancer avec le cache vidé : `npx expo start -c`.

## 4. URL des fichiers

Par défaut, les fichiers sont lus dans le bucket public `badges` du projet Supabase, à partir de `EXPO_PUBLIC_SUPABASE_URL`
(probablement déjà dans `.env`) :

```
https://<ref>.supabase.co/storage/v1/object/public/badges/<id>_<fichier>
```

Pour un autre emplacement, appeler une fois au démarrage : `setBadgesBaseUrl('https://…/badges')`.

## 5. Envoyer les 76 badges dans Supabase Storage

Décompresser `crossfit-badges-assets.zip` hors du repo (par ex. dans `~/Downloads`), puis lancer depuis la racine du projet :

```bash
npm install -D @supabase/supabase-js        # si le projet ne l'a pas déjà
SUPABASE_URL=https://<ref>.supabase.co \
SUPABASE_SECRET_KEY=<clé secrète : Dashboard → Project Settings → API Keys> \
node scripts/upload-badges.mjs ~/Downloads/badges-supabase
```

- Le script crée le bucket `badges` (public, en lecture seule pour l'app) s'il n'existe pas. On peut le relancer sans risque : les fichiers existants sont remplacés.
- La clé secrète (ou l'ancienne clé `service_role`) ne sert **qu'à ce script**. Elle ne doit aller ni dans l'app, ni dans une variable `EXPO_PUBLIC_*`, ni dans un fichier commité.
- Pour vérifier, ouvrir l'URL affichée à la fin (`…/badges/badges.json`) : elle doit renvoyer le catalogue.

## 6. Afficher les badges

```tsx
import { Badge3D, BadgeThumb, BadgeGallery } from '@/components/badges';

// Vue 3D (un seul badge à l'écran à la fois)
<Badge3D id="ring-dip-gold" height={380} onFlip={face => console.log(face)} />

// Vignette légère pour les listes et les grilles
<BadgeThumb id="ring-dip-gold" size={56} />
<BadgeThumb id="ring-dip-diamond" size={56} locked />

// Écran d'exemple complet (ex. avec expo-router : app/badges.tsx)
export default function BadgesScreen() {
  return <BadgeGallery isUnlocked={id => myUnlockedIds.has(id)} />;
}
```

### `<Badge3D />`

| Prop | Type | Défaut | Rôle |
| --- | --- | --- | --- |
| `id` | `string` | — | id du badge (`catalog.ts`) |
| `height` | `number` | `340` | hauteur de la vue ; la largeur suit `style` (pleine largeur par défaut) |
| `style` | `ViewStyle` | — | style du conteneur |
| `interactive` | `boolean` | `true` | active le tap pour retourner et le glisser pour tourner |
| `intro` | `boolean` | `true` | petit tour d'entrée à l'apparition et à chaque changement d'`id` |
| `onFlip` | `(face: 'front' \| 'back') => void` | — | appelé quand la face visible change |
| `onError` | `(e: Error) => void` | — | échec de chargement : la vignette 2D s'affiche à la place |
| `loader` | `ReactNode` | indicateur discret | affiché pendant le téléchargement |

Une `ref` donne aussi accès à `flip(direction?: 1 | -1)` et à `showFront()`.
L'option « Réduire les animations » du téléphone est respectée : pas de tour d'entrée ni de flottement.

### Autres exports

- `preloadBadge(id)` : télécharge un badge à l'avance (l'exemple précharge les 4 niveaux du mouvement ouvert).
- `TIERS`, `MOVEMENTS`, `MOVEMENT_GROUPS`, `BADGES`, `getBadge(id)`, `badgeId(movement, tier)` : catalogue typé.
- `setBadgesBaseUrl(url)`, `badgeFileUrl(id, fichier)`, `BADGES_ASSETS_VERSION`.

## 7. Vérifications sur un vrai téléphone (iOS et Android)

1. Le badge apparaît avec un tour d'entrée, le recto est à l'endroit et la gravure du verso se lit normalement.
2. Tap à droite ou à gauche : demi-tour du côté touché. Glisser : rotation libre. Relâcher : recalage sur la face la plus proche. Dans un `ScrollView`, un geste vertical fait défiler la page.
3. Le métal brille et ses reflets bougent quand le badge tourne. Si le métal paraît noir ou terne sur un appareil, l'environnement de reflets (`StudioEnvironment` dans `BadgeScene.tsx`, généré par `PMREMGenerator`) n'est pas pris en charge par son GPU : le signaler avant de modifier les matières.
4. La console ne doit pas afficher `Multiple instances of Three.js being imported` ; sinon, revoir l'étape 3.
5. Si une image apparaissait à l'envers, ne pas toucher aux fichiers : inverser le `v` des UV dans `geometry.ts` (`1 - …`). Normalement inutile : react-three-fiber gère déjà l'orientation d'`expo-gl` (`flipY`).

## Performance

- N'affiche qu'un `Badge3D` à la fois (écran de détail, modale de déblocage). Dans les listes, utilise `BadgeThumb`.
- Un badge 3D pèse environ 550 Ko (3 textures de 1 816 × 900 et un contour). Pendant une session, il n'est téléchargé qu'une fois (cache mémoire de `useLoader`). Pour un usage hors ligne, il faudra un cache disque, par ex. avec `expo-file-system`.
- Si tu remplaces des fichiers déjà en ligne, incrémente `BADGES_ASSETS_VERSION` dans `config.ts` pour contourner les caches.

## Bon à savoir

- Le verso gravé (étoiles, nom du mouvement, niveau) est pré-calculé dans les textures. La date d'obtention n'y figure pas : affiche-la dans l'interface, sous le badge.
- L'enregistrement des badges gagnés n'est pas inclus. Une piste : une table `user_badges (user_id, badge_id, earned_at)` avec RLS activé et une politique `to authenticated using ((select auth.uid()) = user_id)`.
- Pour de nouveaux mouvements : de nouvelles planches donnent de nouveaux fichiers (mêmes noms de fichiers, même script d'envoi) et de nouvelles entrées dans `catalog.ts`.
