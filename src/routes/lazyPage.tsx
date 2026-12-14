// src/routes/lazyPage.tsx
// Chargement d'un écran à la demande : le navigateur ne télécharge que le code de l'écran ouvert.
//
// Après un déploiement, les fichiers de l'ancienne version n'existent plus sur le serveur : si un onglet
// resté ouvert réclame l'un d'eux, l'import échoue. On recharge alors la page une seule fois pour prendre
// la nouvelle version (garde en sessionStorage : jamais de rechargement en boucle).
import { lazy, type ComponentType } from "react";

const CLE_RECHARGEMENT = "enertrack:rechargement-ecran";

export function lazyPage<T extends ComponentType<any>>(importer: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const module = await importer();
      sessionStorage.removeItem(CLE_RECHARGEMENT);
      return module;
    } catch (erreur) {
      if (!sessionStorage.getItem(CLE_RECHARGEMENT)) {
        sessionStorage.setItem(CLE_RECHARGEMENT, "1");
        window.location.reload();
        return new Promise<{ default: T }>(() => {});   // la page se recharge : on n'affiche rien d'ici là
      }
      throw erreur;                                      // déjà rechargé une fois : l'erreur va à l'ErrorBoundary
    }
  });
}

/** Affiché pendant le téléchargement du code d'un écran. */
export function PageLoading() {
  return (
    <div role="status" aria-live="polite" style={{ padding: 48, textAlign: "center", color: "#94a3b8", fontSize: 13 }}>
      Chargement de l'écran…
    </div>
  );
}
