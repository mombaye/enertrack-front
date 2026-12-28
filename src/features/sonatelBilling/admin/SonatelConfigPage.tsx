import { EnTetePage } from "@/components/EnTetePage";
import { Outlet, NavLink } from "react-router-dom";
import { cn } from "@/features/sonatelBilling/ui";

function TabLink({ to, label }: { to: string; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "px-3.5 py-1.5 text-[13px] rounded-lg border font-semibold transition",
          isActive ? "bg-[#0B1F4D] text-white border-[#0B1F4D]" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
        )
      }
    >
      {label}
    </NavLink>
  );
}

export default function SonatelConfigPage() {
  return (
    <div>
      <EnTetePage titre="Configuration facturation" sousTitre="Tarifs, paramètres SENELEC, correspondance contrat ↔ site, import et statuts des factures, calcul" style={{ marginBottom: 12 }} />
      <div className="rounded-[10px] border border-slate-200 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <TabLink to="/billing/sonatel/config/tariffs" label="Tarifs" />
          <TabLink to="/billing/sonatel/config/grid-parameters" label="Paramètres SENELEC" />
          <TabLink to="/billing/sonatel/config/contract-sites" label="Mapping Contrat ↔ Site" />

          <TabLink to="/billing/sonatel/config/compute" label="Compute" />
      
          <TabLink to="/billing/sonatel/config/import-invoices" label="Import factures" />
          <TabLink to="/billing/sonatel/config/status-update" label="Maj statuts" />

        </div>
      </div>

      <div className="mt-4">
        <Outlet />
      </div>
    </div>
  );
}
