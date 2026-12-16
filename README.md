# TP Redis, MongoDB et Express

## Description

Cette application Express récupère les produits de [DummyJSON](https://dummyjson.com/products), les enregistre dans MongoDB et utilise Redis pour mettre en cache les réponses de l'API.

La route `/seed/products` importe les produits sans créer de doublons : un produit est identifié par son champ `id`. La route `/products` lit les produits dans MongoDB avec les paramètres de pagination `limit` et `skip`. Les réponses de cette route sont mises en cache dans Redis pendant une heure. Chaque réponse indique si elle vient du cache (`HIT`) ou de MongoDB (`MISS`), ainsi que sa durée de traitement.

## Prérequis

- Node.js
- MongoDB en cours d'exécution sur `127.0.0.1:27017`
- Redis en cours d'exécution sur `localhost:6379`

La base MongoDB utilisée par défaut est `tp-redis`, avec une collection `products`.

## Installation et démarrage

Depuis le dossier du projet :

```bash
npm install
node index.js
```

Le serveur écoute sur le port `3000`.

## Routes disponibles

### `GET /seed/products`

Récupère les produits de DummyJSON et insère dans MongoDB uniquement ceux qui n'y sont pas déjà présents.

```text
http://localhost:3000/seed/products
```

La réponse indique le nombre de produits récupérés (`total`) et le nombre nouvellement insérés (`inserted`). Cette route invalide également les entrées de cache `/products`.

### `GET /products`

Récupère les produits depuis MongoDB. Les paramètres sont facultatifs :

| Paramètre | Valeur par défaut | Description |
| --- | ---: | --- |
| `limit` | `10` | Nombre maximal de produits à retourner |
| `skip` | `0` | Nombre de produits à ignorer avant le début des résultats |

Exemple :

```text
http://localhost:3000/products?limit=1&skip=0
```

Chaque réponse contient `products`, `total`, `limit`, `skip`, `cache` et `duration`. La clé Redis dépend de l'URL de la requête : des valeurs différentes de `limit` ou `skip` ont donc des entrées de cache distinctes.

- `cache: "MISS"` : les données ont été lues dans MongoDB puis mises en cache.
- `cache: "HIT"` : les données ont été servies depuis Redis.
- `duration` : durée de traitement de la requête, en millisecondes.

Lors du premier appel à une URL donnée, la réponse devrait être un `MISS`. Un nouvel appel à la même URL avant l'expiration du cache devrait être un `HIT`.

## Captures d'écran

### Produits dans MongoDB Compass

La collection `products` de la base `tp-redis` après l'import des produits.

![Produits dans MongoDB Compass](./captures/mongo-compas.png)

### Cache MISS

Exemple de réponse pour `GET /products?limit=1&skip=0` lorsque les données sont lues dans MongoDB.

![Réponse avec cache MISS](./captures/cache-miss.png)

### Cache HIT

Exemple de réponse pour la même URL lorsque les données sont servies depuis Redis.

![Réponse avec cache HIT](./captures/cache-hit.png)