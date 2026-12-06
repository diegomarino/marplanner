import { appUrl } from "@/lib/base-path";
import { AdminPage } from "@/components/AdminPage";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { navigateHousehold } from "@/shell/routes";

export function PluginUnavailable(): React.JSX.Element {
  const t = useT();

  return (
    <AdminPage
      title={t("plugins.unavailable.title")}
      description={t("plugins.unavailable.description")}
      data-testid="plugin-unavailable"
    >
      <Button asChild variant="outline" className="w-fit">
        <a
          href={appUrl("/admin/plugins")}
          onClick={(event) => {
            event.preventDefault();
            navigateHousehold("/admin/plugins");
          }}
        >
          {t("plugins.unavailable.return")}
        </a>
      </Button>
    </AdminPage>
  );
}
