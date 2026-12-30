import "@testing-library/jest-dom/vitest";
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as service from "@/services/fuelTracking";
import { TargetsFuelGridCard } from "./TargetsFuelGridCard";

it("un fichier renvoyé pour remettre sa copie n'est pas montré comme un import rejeté", async () => {
  vi.spyOn(service, "getTargetsCalc").mockResolvedValue({ fichier: null, regle: "", data: [], pagination: { page: 1, limit: 50, total: 0, pages: 0 } } as never);
  const envoi = vi.spyOn(service, "uploadStockImport").mockResolvedValue({ status: "REJECTED", rows_total: 0, status_message: "Fichier déjà importé : sa copie a été remise en place.", summary: { archive_remise: true } } as never);
  render(<QueryClientProvider client={new QueryClient()}><TargetsFuelGridCard /></QueryClientProvider>);
  const envoyer = () => {
    fireEvent.change(screen.getByLabelText("Fichier Fuel & Grid Targets à importer"), { target: { files: [new File(["x"], "t.xlsx")] } });
    fireEvent.click(screen.getByRole("button", { name: "Importer le fichier de targets" }));
  };
  envoyer();
  expect(await screen.findByText("Fichier déjà importé : sa copie a été remise en place.")).toBeInTheDocument();
  expect(screen.queryByText(/Rejeté/)).toBeNull();
  envoi.mockResolvedValue({ status: "REJECTED", rows_total: 0, status_message: "Doublon technique.", summary: {} } as never);
  envoyer();
  expect(await screen.findByText(/Rejeté : 0 site/)).toBeInTheDocument();
});
