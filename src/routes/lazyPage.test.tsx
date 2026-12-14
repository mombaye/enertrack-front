import { Suspense } from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lazyPage } from "./lazyPage";
import { AppErrorBoundary } from "@/components/ErrorBoundary";

const reload = vi.fn();
Object.defineProperty(window, "location", { value: { ...window.location, reload }, writable: true });

afterEach(() => { sessionStorage.clear(); reload.mockReset(); });

const Ecran = () => <p>écran chargé</p>;

describe("lazyPage", () => {
  it("charge l'écran demandé", async () => {
    const Page = lazyPage(async () => ({ default: Ecran }));
    render(<Suspense fallback="…"><Page /></Suspense>);
    expect(await screen.findByText("écran chargé")).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
  });

  it("fichier disparu après un déploiement : recharge la page une seule fois", async () => {
    const Page = lazyPage(() => Promise.reject(new Error("Failed to fetch dynamically imported module")));
    render(<Suspense fallback="…"><Page /></Suspense>);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(sessionStorage.getItem("enertrack:rechargement-ecran")).toBe("1");
  });

  it("déjà rechargé une fois : l'erreur est affichée, pas de boucle de rechargement", async () => {
    sessionStorage.setItem("enertrack:rechargement-ecran", "1");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const Page = lazyPage(() => Promise.reject(new Error("introuvable")));
    render(<AppErrorBoundary><Suspense fallback="…"><Page /></Suspense></AppErrorBoundary>);
    await vi.waitFor(() => expect(screen.queryByText("…")).toBeNull());
    expect(reload).not.toHaveBeenCalled();
  });
});
