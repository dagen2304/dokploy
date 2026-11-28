export const DEPLOYER_UNE_IMAGE_UPDATED_AT = "28 novembre 2026";

export const DEPLOYER_UNE_IMAGE = `
Par défaut, Olympe construit votre application à chaque déploiement : il récupère votre code, installe les dépendances et construit l'image. Si votre projet est déjà construit ailleurs, par exemple par GitHub Actions, Olympe peut se contenter de **télécharger l'image et redémarrer l'application**. Un déploiement prend alors quelques secondes au lieu de plusieurs minutes, et il n'attend plus dans la file de build.

## 1. Publier l'image sur GitHub Container Registry

Dans votre dépôt GitHub, ajoutez un workflow qui construit et publie l'image à chaque push sur votre branche principale, par exemple \`.github/workflows/image.yml\` :

\`\`\`yaml
name: Image
on:
  push:
    branches: [main]
permissions:
  contents: read
  packages: write
jobs:
  image:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          push: true
          tags: ghcr.io/\${{ github.repository }}:latest
      - name: Déployer sur Olympe
        run: >-
          curl -fsS -X POST -H "Content-Type: application/json" -d "{}"
          "\${{ secrets.OLYMPE_DEPLOY_WEBHOOK }}"
\`\`\`

Le nom de l'image doit être en minuscules : si votre compte ou votre dépôt contient des majuscules, écrivez le nom en minuscules à la place de \`\${{ github.repository }}\`.

## 2. Créer l'application dans Olympe

1. Créez une **Application**, puis dans **Général**, choisissez la source **Docker**.
2. **Docker Image** : \`ghcr.io/votre-compte/votre-depot:latest\`.
3. Si l'image est **privée** :
   - **Registry URL** : \`ghcr.io\`
   - **Username** : votre identifiant GitHub
   - **Password** : un jeton GitHub (*Personal access token*) avec la seule permission \`read:packages\`. N'utilisez pas votre mot de passe GitHub.
4. Enregistrez, ajoutez un domaine, puis cliquez sur **Deploy**.

## 3. Déployer automatiquement à chaque nouvelle image

1. Dans l'onglet **Deployments** de l'application, copiez l'**URL du webhook**.
2. Dans votre dépôt GitHub : **Settings → Secrets and variables → Actions → New repository secret**, nommé \`OLYMPE_DEPLOY_WEBHOOK\`, avec cette URL pour valeur.

La dernière étape du workflow appelle ce webhook : dès que l'image est publiée, Olympe la télécharge et redémarre l'application.

Gardez cette URL secrète : quiconque la connaît peut relancer votre déploiement. Si elle a fuité, régénérez-la dans l'onglet Deployments.

## Bon à savoir

- **Variables d'environnement** : elles restent définies dans Olympe (onglet **Environment**), pas dans l'image.
- **Retour arrière** : publiez aussi un tag par version (par exemple \`ghcr.io/votre-compte/votre-depot:\${{ github.sha }}\`) pour pouvoir revenir à une image précise en changeant le tag dans **Docker Image**.
- **Compose** : pour une stack Compose, mettez \`image: ghcr.io/...\` dans le fichier à la place de \`build:\`. Le redéploiement ne fait alors que télécharger les images.
`;
