// Le mois en cours est proposé dans la liste des mois, signalé « en cours » ; le choisir envoie le mois entier.
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { ConsoPeriodPicker } from "../ConsoPeriodPicker";

const m = (debut: string, fin: string, en_cours = false) => ({ debut, fin, libelle: "", sites: 0, calculables: 0, certifiables: 0, en_cours });
vi.mock("@/services/fuelTracking", () => ({
  getConsommationsPeriodes: async () => ({ periodes: [m("2026-12-01", "2026-12-31", true), m("2026-11-01", "2026-11-30")], defaut: { debut: "2026-11-01", fin: "2026-11-30" } }),
}));

it("propose décembre en cours et envoie le mois entier", async () => {
  const onChange = vi.fn();
  render(<QueryClientProvider client={new QueryClient()}><ConsoPeriodPicker value={{ debut: "", fin: "" }} onChange={onChange} /></QueryClientProvider>);
  expect(await screen.findByRole("option", { name: "Décembre 2026 (en cours)" })).toBeTruthy();
  expect(screen.getByRole("option", { name: "Novembre 2026" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Période"), { target: { value: "2026-12-01|2026-12-31" } });
  expect(onChange).toHaveBeenCalledWith({ debut: "2026-12-01", fin: "2026-12-31" });
});
