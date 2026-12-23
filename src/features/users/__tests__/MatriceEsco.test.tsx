import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import MatriceEsco from "../MatriceEsco";

const data = {
  modules: [{ cle: "FACTURATION", libelle: "Facturation" }, { cle: "FINANCIER", libelle: "Financier" }],
  roles: [{ cle: "CERTIFICATION", libelle: "Certification", droits: { FACTURATION: "VALIDATION", FINANCIER: null }, nb_utilisateurs: 2 }],
  nb_actifs: 5, nb_sans_role: 3, applique_aux_ecrans: false, note: "Sert à attribuer les tickets.",
};
vi.mock("@/services/api", () => ({ api: { get: () => Promise.resolve({ data }) } }));

describe("Matrice des droits ESCO", () => {
  it("affiche les niveaux, les cases vides et le nombre de comptes", async () => {
    render(<QueryClientProvider client={new QueryClient()}><MatriceEsco /></QueryClientProvider>);
    expect(await screen.findByText("Validation")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText(/3 compte\(s\) actif\(s\) sans rôle ESCO sur 5/)).toBeTruthy();
  });
});
