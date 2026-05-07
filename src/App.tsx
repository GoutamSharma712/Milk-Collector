import { Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { DashboardPage } from "./pages/DashboardPage";
import { FarmersPage } from "./pages/FarmersPage";
import { QuickMilkPage } from "./pages/QuickMilkPage";
import { RatesPage } from "./pages/RatesPage";
import { SettlementPage } from "./pages/SettlementPage";
import { SupplierSettingsPage } from "./pages/SupplierSettingsPage";
import { PashuAaharPage } from "./pages/PashuAaharPage";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="farmers" element={<FarmersPage />} />
        <Route path="milk" element={<QuickMilkPage />} />
        <Route path="rates" element={<RatesPage />} />
        <Route path="payments" element={<SettlementPage />} />
        <Route path="pashu-aahar" element={<PashuAaharPage />} />
        <Route path="supplier" element={<SupplierSettingsPage />} />
      </Route>
    </Routes>
  );
}
