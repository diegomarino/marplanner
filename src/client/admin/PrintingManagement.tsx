/** Printer admin page (FR-012/FR-013/FR-016/FR-017). Two local-state tabs — never URL sub-routes:
 * `resolveHouseholdRoute` only matches exact admin paths, so a sub-path would relock admin on every
 * switch. Settings is the default (reference parity); only the open tab is mounted, so each tab
 * reads fresh data when opened. */
import { useState } from "react";

import { AdminPanel } from "@/components/AdminPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useT } from "@/i18n";
import { PrinterDiagnosticsTab } from "./printer/PrinterDiagnosticsTab";
import { PrinterSettingsTab } from "./printer/PrinterSettingsTab";

type PrinterTab = "settings" | "diagnostics";

export function PrintingManagement(): React.JSX.Element {
  const t = useT();
  const [tab, setTab] = useState<PrinterTab>("settings");
  const tabs: Array<{ id: PrinterTab; label: string }> = [
    { id: "settings", label: t("admin.printer.tab.settings") },
    { id: "diagnostics", label: t("admin.printer.tab.diagnostics") },
  ];

  return (
    <AdminPanel
      title={t("admin.sidebar.printer")}
      description={t("admin.printer.description")}
      data-testid="printing-management"
    >
      <Tabs value={tab} onValueChange={(value) => setTab(value as PrinterTab)} className="gap-4">
        <TabsList aria-label={t("admin.printer.tabs")}>
          {tabs.map((entry) => (
            <TabsTrigger key={entry.id} value={entry.id} data-testid={`printing-tab-${entry.id}`}>
              {entry.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="settings">
          <PrinterSettingsTab />
        </TabsContent>
        <TabsContent value="diagnostics">
          <PrinterDiagnosticsTab />
        </TabsContent>
      </Tabs>
    </AdminPanel>
  );
}
