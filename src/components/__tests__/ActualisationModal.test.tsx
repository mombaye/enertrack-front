import { describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient, type QueryClient as QC } from "@tanstack/react-query";
import { useActualisation } from "../ActualisationModal";

// Deux lectures dont on contrôle la fin : le pourcentage suit les lectures revenues.
const fins: Array<() => void> = [];
function Lecture({ cle, echoue = false }: { cle: string; echoue?: boolean }) {
  useQuery({ queryKey: [cle], retry: false, queryFn: () => new Promise((ok, ko) => fins.push(() => (echoue ? ko(new Error("x")) : ok(1))) ), enabled: false });
  return null;
}
function Ecran({ echoue = false }: { echoue?: boolean }) {
  const actu = useActualisation();
  return (
    <QueryProbe>
      {(qc) => (
        <>
          <Lecture cle="a" /><Lecture cle="b" echoue={echoue} />
          <button type="button" onClick={() => actu.lancer(() => { void qc.fetchQuery({ queryKey: ["a"] }).catch(() => {}); void qc.fetchQuery({ queryKey: ["b"] }).catch(() => {}); })}>Actualiser</button>
          {actu.modal}
        </>
      )}
    </QueryProbe>
  );
}
function QueryProbe({ children }: { children: (qc: QC) => ReactNode }) {
  return <>{children(useQueryClient())}</>;
}
const monter = (echoue = false) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Ecran echoue={echoue} /></QueryClientProvider>);
const attendre = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));

describe("ActualisationModal", () => {
  it("affiche l'avancement réel puis se ferme seule à 100 %", async () => {
    fins.length = 0;
    monter();
    fireEvent.click(screen.getByRole("button", { name: "Actualiser" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await attendre(0);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
    expect(screen.getByText("0 bloc(s) chargé(s) sur 2")).toBeTruthy();
    await act(async () => { fins[0](); });
    await attendre(0);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
    await act(async () => { fins[1](); });
    await attendre(350);
    expect(screen.getByText("Données à jour.")).toBeTruthy();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
    await attendre(750);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("reste ouverte et signale les lectures en échec", async () => {
    fins.length = 0;
    monter(true);
    fireEvent.click(screen.getByRole("button", { name: "Actualiser" }));
    await attendre(0);
    await act(async () => { fins.forEach((f) => f()); });
    await attendre(1200);
    expect(screen.getByText(/1 lecture\(s\) en échec/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("rien à charger (période déjà en mémoire) : aucune fenêtre affichée", async () => {
    function Vide() {
      const actu = useActualisation();
      return <><button type="button" onClick={() => actu.lancer(() => {})}>Choisir</button>{actu.modal}</>;
    }
    render(<QueryClientProvider client={new QueryClient()}><Vide /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Choisir" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await attendre(400);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
