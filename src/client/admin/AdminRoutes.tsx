import { appUrl, appPathname } from "@/lib/base-path";
import type { ComponentType } from "react";
import {
  Bell,
  CalendarDays,
  Clock,
  Database,
  KeyRound,
  ListChecks,
  LayoutDashboard,
  Lock,
  Menu,
  MessageSquare,
  Monitor,
  Newspaper,
  Printer,
  Puzzle,
  ScrollText,
  Settings,
  Users,
  Utensils,
  Wifi,
  type LucideIcon,
} from "lucide-react";

import { useState } from "react";

import { AdminPage } from "@/components/AdminPage";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useT } from "@/i18n";
import { guardLeave } from "@/lib/leaveGuard";
import { cn } from "@/lib/utils";
import { AdminOverview } from "./AdminOverview";
import { BackupsManagement } from "./BackupsManagement";
import { CalendarManagement } from "./CalendarManagement";
import { DailyBriefingManagement } from "./DailyBriefingManagement";
import { DailyMessagesManagement } from "./DailyMessagesManagement";
import { DeviceCredentialsManagement } from "./DeviceCredentialsManagement";
import { DeviceScreenSettings } from "./DeviceScreenSettings";
import { UnsavedChangesProvider } from "./unsavedChanges";
import { MealsManagement } from "./MealsManagement";
import { MembersManagement } from "./MembersManagement";
import { NetworkDevicesManagement } from "./NetworkDevicesManagement";
import { PrintingManagement } from "./PrintingManagement";
import { RemindersManagement } from "./RemindersManagement";
import { RoutinesManagement } from "./RoutinesManagement";
import { SettingsManagement } from "./SettingsManagement";
import { TelemetryManagement } from "./TelemetryManagement";
import { TimeAnnouncementsManagement } from "./TimeAnnouncementsManagement";
import { PluginCatalogNotice } from "@/plugins/PluginCatalogNotice";
import { PluginManagement } from "@/plugins/PluginManagement";
import { PluginContribution, usePluginContributionActive } from "@/plugins/contributions";
import type { PluginId } from "../../shared/plugins";

type AdminRoute = {
  path: string;
  label: Parameters<ReturnType<typeof useT>>[0];
  testId: string;
  Component: ComponentType;
  pluginId?: PluginId;
  contributionId?: string;
};

/** The complete, ordered protected-capability inventory for the admin subtree. */
export const adminRoutes: readonly AdminRoute[] = [
  {
    path: "/admin/calendar",
    label: "admin.page.calendar",
    testId: "admin-nav-calendar",
    Component: CalendarManagement,
  },
  {
    path: "/admin/members",
    label: "admin.page.members",
    testId: "admin-nav-members-management",
    Component: MembersManagement,
  },
  {
    path: "/admin/routines",
    label: "admin.page.routines",
    testId: "admin-nav-routines-management",
    Component: RoutinesManagement,
  },
  {
    path: "/admin/reminders",
    label: "admin.page.reminders",
    testId: "admin-nav-reminders-management",
    Component: RemindersManagement,
    pluginId: "reminders",
    contributionId: "reminders",
  },
  {
    path: "/admin/meals",
    label: "admin.page.meals",
    testId: "admin-nav-meals-management",
    Component: MealsManagement,
    pluginId: "meals-recipes",
    contributionId: "meals",
  },
  {
    path: "/admin/daily-messages",
    label: "admin.page.dailyMessages",
    testId: "admin-nav-daily-messages-management",
    Component: DailyMessagesManagement,
    pluginId: "daily-messages",
    contributionId: "daily-messages",
  },
  {
    path: "/admin/daily-briefing",
    label: "admin.page.dailyBriefing",
    testId: "admin-nav-daily-briefing-management",
    Component: DailyBriefingManagement,
    pluginId: "daily-briefing",
    contributionId: "daily-briefing",
  },
  {
    path: "/admin/telemetry",
    label: "admin.page.telemetry",
    testId: "admin-nav-telemetry",
    Component: TelemetryManagement,
  },
  {
    path: "/admin/backups",
    label: "admin.page.backups",
    testId: "admin-nav-backups",
    Component: BackupsManagement,
    pluginId: "backups",
    contributionId: "backups",
  },
  {
    path: "/admin/time-announcements",
    label: "admin.page.timeAnnouncements",
    testId: "admin-nav-time-announcements",
    Component: TimeAnnouncementsManagement,
    pluginId: "time-announcements",
    contributionId: "time-announcements",
  },
  {
    path: "/admin/network-devices",
    label: "admin.page.networkDevices",
    testId: "admin-nav-network-devices",
    Component: NetworkDevicesManagement,
    pluginId: "network-devices",
    contributionId: "network-devices",
  },
  {
    path: "/admin/access-keys",
    label: "admin.page.accessKeys",
    testId: "admin-nav-access-keys",
    Component: DeviceCredentialsManagement,
  },
  {
    path: "/admin/plugins",
    label: "admin.page.plugins",
    testId: "admin-nav-plugins",
    Component: PluginManagement,
  },
  {
    path: "/admin/screen",
    label: "admin.page.screen",
    testId: "admin-nav-screen",
    Component: DeviceScreenSettings,
  },
  {
    path: "/admin/printing",
    label: "admin.page.printing",
    testId: "admin-nav-printing",
    Component: PrintingManagement,
    pluginId: "printing",
    contributionId: "printing",
  },
  {
    path: "/admin/settings",
    label: "admin.page.settings",
    testId: "admin-nav-settings",
    Component: SettingsManagement,
  },
];

export function navigateAdmin(path: string): void {
  if (appPathname() === path) return;
  // A page with unsaved changes asks first (pattern contract S-3).
  guardLeave(() => {
    window.history.pushState(null, "", appUrl(path));
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
}

const OVERVIEW_PATH = "/admin";

type SidebarItem = { path: string; Icon: LucideIcon };
type SidebarSection = { id: string; label?: AdminRoute["label"]; items: readonly SidebarItem[] };

/** The sidebar's groups, in order. An item names a registered page by its path; its label is
 * that page's own label, so the sidebar, the breadcrumb and the page title cannot drift apart
 * (pattern contract N-4). */
export const adminSidebar: readonly SidebarSection[] = [
  { id: "general", items: [{ path: OVERVIEW_PATH, Icon: LayoutDashboard }] },
  {
    id: "household",
    label: "admin.sidebar.household",
    items: [
      { path: "/admin/members", Icon: Users },
      { path: "/admin/routines", Icon: ListChecks },
      { path: "/admin/meals", Icon: Utensils },
      { path: "/admin/calendar", Icon: CalendarDays },
    ],
  },
  {
    id: "daily-briefing",
    label: "admin.sidebar.dailyBriefing",
    items: [
      { path: "/admin/daily-briefing", Icon: Newspaper },
      { path: "/admin/daily-messages", Icon: MessageSquare },
      { path: "/admin/reminders", Icon: Bell },
    ],
  },
  {
    id: "screen-and-devices",
    label: "admin.sidebar.screenAndDevices",
    items: [
      { path: "/admin/screen", Icon: Monitor },
      { path: "/admin/printing", Icon: Printer },
      { path: "/admin/time-announcements", Icon: Clock },
      { path: "/admin/network-devices", Icon: Wifi },
    ],
  },
  {
    id: "system",
    label: "admin.sidebar.system",
    items: [
      { path: "/admin/settings", Icon: Settings },
      { path: "/admin/backups", Icon: Database },
      { path: "/admin/access-keys", Icon: KeyRound },
      { path: "/admin/plugins", Icon: Puzzle },
      { path: "/admin/telemetry", Icon: ScrollText },
    ],
  },
];

/** The one label of an admin page: sidebar entry, breadcrumb step and page title. */
export function adminPageLabel(path: string): AdminRoute["label"] | undefined {
  if (path === OVERVIEW_PATH) return "admin.page.overview";
  return adminRoutes.find((route) => route.path === path)?.label;
}

/** The trail for the admin top bar after its "Admin" root: the overview, or every registered
 * page on the way to `pathname`. */
export function adminBreadcrumb(pathname: string): { path: string; label: AdminRoute["label"] }[] {
  if (pathname === OVERVIEW_PATH) return [{ path: OVERVIEW_PATH, label: "admin.page.overview" }];
  return adminRoutes
    .filter((route) => pathname === route.path || pathname.startsWith(`${route.path}/`))
    .sort((a, b) => a.path.length - b.path.length)
    .map(({ path, label }) => ({ path, label }));
}

/** One sidebar entry. An entry owned by a plugin disappears with it. */
function SidebarEntry({
  item,
  pathname,
  onNavigate,
}: {
  item: SidebarItem;
  pathname: string;
  onNavigate?: () => void;
}) {
  const t = useT();
  const route = adminRoutes.find((candidate) => candidate.path === item.path);
  // The hook needs a contribution either way; a core page is always shown.
  const pluginActive = usePluginContributionActive(
    route?.pluginId ?? "printing",
    "admin",
    route?.contributionId ?? ""
  );
  // The overview is the one entry without a registered route.
  const label = route?.label ?? "admin.page.overview";
  if (route?.pluginId && route.contributionId && !pluginActive) return null;
  const { Icon } = item;
  return (
    <a
      href={appUrl(item.path)}
      aria-current={pathname === item.path ? "page" : undefined}
      data-testid={route?.testId}
      className={cn(
        "text-control text-muted-foreground hover:bg-primary/10 hover:text-foreground flex min-h-[var(--control-height)] items-center gap-3 rounded-xl px-3 font-medium",
        "aria-[current=page]:bg-primary/10 aria-[current=page]:text-foreground aria-[current=page]:font-semibold"
      )}
      onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onNavigate?.();
        navigateAdmin(item.path);
      }}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {t(label)}
    </a>
  );
}

/** The grouped entries, then Lock admin pinned below them: the entries scroll, Lock never does
 * (pattern contract N-5). */
function SidebarBody({
  pathname,
  onLock,
  onNavigate,
}: {
  pathname: string;
  onLock: () => void;
  onNavigate?: () => void;
}) {
  const t = useT();
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
        <PluginCatalogNotice />
        <nav aria-label={t("admin.sidebar.label")} className="flex flex-col gap-4">
          {adminSidebar.map((section) => (
            // A group whose every entry belongs to a switched-off plugin hides its heading too.
            <div key={section.id} className="flex flex-col gap-1 not-has-[a]:hidden">
              {section.label && (
                <h2 className="text-foreground px-3 pb-1 text-sm font-semibold">
                  {t(section.label)}
                </h2>
              )}
              {section.items.map((item) => (
                <SidebarEntry
                  key={item.path}
                  item={item}
                  pathname={pathname}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          ))}
        </nav>
      </div>
      <div className="shrink-0 border-t p-3">
        <Button
          variant="ghost"
          className="text-muted-foreground w-full justify-start gap-3 px-3"
          data-testid="admin-lock-button"
          onClick={onLock}
        >
          <Lock aria-hidden="true" />
          {t("admin.nav.lock")}
        </Button>
      </div>
    </>
  );
}

/** The admin sidebar beside the page from the `lg` breakpoint. */
export function AdminSidebar({ pathname, onLock }: { pathname: string; onLock: () => void }) {
  return (
    <aside
      data-testid="admin-sidebar"
      className="bg-card sticky top-0 hidden h-[calc(100dvh-3.5rem)] w-60 shrink-0 flex-col self-start border-r lg:flex"
    >
      <SidebarBody pathname={pathname} onLock={onLock} />
    </aside>
  );
}

/** Below `lg`, a "Sections" button opens the same sidebar as a sheet, so the page starts at the
 * top instead of below every entry (pattern contract N-6). */
export function AdminSectionsSheet({ pathname, onLock }: { pathname: string; onLock: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="px-4 pt-4 lg:hidden">
      <Sheet open={open} onOpenChange={setOpen}>
        {/* A trigger, so closing the sheet returns the focus to it. */}
        <SheetTrigger asChild>
          <Button variant="outline" data-testid="admin-sections-button">
            <Menu aria-hidden="true" />
            {t("admin.sidebar.sections")}
          </Button>
        </SheetTrigger>
        <SheetContent
          side="left"
          closeLabel={t("admin.sidebar.close")}
          className="gap-0"
          data-testid="admin-sections-sheet"
          aria-describedby={undefined}
          // Start on the page that is open, not on the first entry of the list.
          onOpenAutoFocus={(event) => {
            const entry = document.querySelector<HTMLElement>(
              '[data-testid="admin-sections-sheet"] [aria-current="page"]'
            );
            if (!entry) return;
            event.preventDefault();
            entry.focus();
          }}
        >
          <SheetHeader className="border-b">
            <SheetTitle>{t("admin.sidebar.sections")}</SheetTitle>
          </SheetHeader>
          <SidebarBody
            pathname={pathname}
            onNavigate={() => setOpen(false)}
            onLock={() => {
              setOpen(false);
              onLock();
            }}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}

export function AdminRoutes({ pathname, onLock }: { pathname: string; onLock: () => void }) {
  const t = useT();
  const route = adminRoutes.find((candidate) => candidate.path === pathname);
  const Panel = route?.Component;
  // Locking leaves the page too, so unsaved changes ask first (pattern contract S-3).
  const lock = () => guardLeave(onLock);

  return (
    <UnsavedChangesProvider>
      <div className="flex w-full flex-col lg:min-h-[calc(100dvh-3.5rem)] lg:flex-row">
        <AdminSidebar pathname={pathname} onLock={lock} />
        <AdminSectionsSheet pathname={pathname} onLock={lock} />
        <div className="min-w-0 flex-1 p-4 lg:p-6">
          {pathname === OVERVIEW_PATH ? (
            <AdminOverview onOpenTelemetry={() => navigateAdmin("/admin/telemetry")} />
          ) : !route || !Panel ? (
            <AdminPage
              title={t("admin.notFound.title")}
              description={t("admin.notFound.description")}
              data-testid="admin-route-not-found"
            >
              <Button asChild variant="outline" className="self-start">
                <a
                  href={appUrl(OVERVIEW_PATH)}
                  onClick={(event) => {
                    event.preventDefault();
                    navigateAdmin(OVERVIEW_PATH);
                  }}
                >
                  {t("admin.page.overview")}
                </a>
              </Button>
            </AdminPage>
          ) : route.pluginId && route.contributionId ? (
            <PluginContribution
              pluginId={route.pluginId}
              group="admin"
              contributionId={route.contributionId}
              direct
            >
              <Panel />
            </PluginContribution>
          ) : (
            <Panel />
          )}
        </div>
      </div>
    </UnsavedChangesProvider>
  );
}
