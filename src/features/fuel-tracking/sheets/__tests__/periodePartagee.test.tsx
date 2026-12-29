// Le mois choisi dans une page Fuel reste choisi dans les autres ; sans choix, le mois en cours.
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { choisirPeriode, moisEntier, useMoisPartage, usePeriodeBilan, usePeriodeChoisie } from "@/features/fuel-tracking/periodePartagee";

const { periodes } = vi.hoisted(() => ({ periodes: vi.fn() }));
vi.mock("@/services/fuelTracking", () => ({ getConsommationsPeriodes: periodes }));

const NOV = { debut: "2026-11-01", fin: "2026-11-30" }, DEC = { debut: "2026-12-01", fin: "2026-12-31" };
const wrapper = ({ children }: { children: ReactNode }) =>
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;
const page = () => renderHook(() => ({ choix: usePeriodeChoisie(), mois: useMoisPartage(), bilan: usePeriodeBilan() }), { wrapper });

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 29) });
  periodes.mockReset().mockResolvedValue({ periodes: [], defaut: DEC });
});
afterEach(() => { vi.useRealTimers(); });

it("sans choix : le mois en cours partout", async () => {
  const p = page();
  expect(p.result.current.bilan.prete).toBe(false);
  await waitFor(() => expect(p.result.current.bilan).toEqual({ periode: DEC, prete: true }));
  expect([p.result.current.choix, p.result.current.mois[0]]).toEqual([null, "2026-12"]);
});

it("sans choix, début janvier : les bilans restent sur décembre tant que janvier n'est pas calculable", async () => {
  vi.setSystemTime(new Date(2027, 0, 2));
  const p = page();
  await waitFor(() => expect(p.result.current.bilan).toEqual({ periode: DEC, prete: true }));
  expect(p.result.current.mois[0]).toBe("2027-01");
});

it("un mois choisi dans une page est repris par les autres, ouvertes ou non, et après un rechargement", async () => {
  const a = page(), b = page();
  act(() => a.result.current.mois[1]("2026-11"));
  for (const x of [a, b, page()]) expect([x.result.current.choix, x.result.current.mois[0], x.result.current.bilan]).toEqual([NOV, "2026-11", { periode: NOV, prete: true }]);
  act(() => choisirPeriode(DEC));
  expect(b.result.current.mois[0]).toBe("2026-12");
  expect(sessionStorage.getItem("fuel-periode-choisie")).toBe("2026-12-01|2026-12-31");
});

it("période libre : gardée telle quelle, les pages au mois prennent celui de la fin ; une valeur illisible est ignorée", async () => {
  const p = page();
  act(() => choisirPeriode({ debut: "2026-10-20", fin: "2026-11-10" }));
  expect([p.result.current.bilan.periode, p.result.current.mois[0]]).toEqual([{ debut: "2026-10-20", fin: "2026-11-10" }, "2026-11"]);
  act(() => choisirPeriode({ debut: "", fin: "2026-11-10" }));
  expect(p.result.current.choix).toEqual({ debut: "2026-10-20", fin: "2026-11-10" });
  sessionStorage.setItem("fuel-periode-choisie", "n'importe quoi");
  expect(page().result.current.choix).toBeNull();
  expect(moisEntier("2028-02")).toEqual({ debut: "2028-02-01", fin: "2028-02-29" });
});

it("liste des périodes illisible : le mois en cours, sans blocage", async () => {
  periodes.mockRejectedValue(new Error("réseau"));
  const p = page();
  await waitFor(() => expect(p.result.current.bilan).toEqual({ periode: DEC, prete: true }));
});
