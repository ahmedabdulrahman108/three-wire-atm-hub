import { createFileRoute, Link, Navigate, notFound } from "@tanstack/react-router";
import { DashboardView } from "@/components/threewire/DashboardView";
import { PhotosView } from "@/components/threewire/PhotosView";
import { ReportView } from "@/components/threewire/ReportView";
import { SettingsView, type SettingsMode } from "@/components/threewire/SettingsView";
import { SetupMachinesView, SimpleSetupView } from "@/components/threewire/SetupViews";
import { useAccount } from "@/components/threewire/ui";
import { CreateVisitView, QueueView } from "@/components/threewire/VisitViews";
import { categoryOf, routeMeta } from "@/lib/nav";
import { can, canOpenRoute, homeRoute } from "@/lib/permissions";

export const Route = createFileRoute("/_authenticated/app/$page")({
  validateSearch: (s: Record<string, unknown>): { serial?: string } => {
    const serial = s["serial"];
    return typeof serial === "string" && serial ? { serial } : {};
  },
  beforeLoad: ({ params }) => {
    if (!routeMeta[params.page]) throw notFound();
  },
  head: ({ params }) => {
    const title = `Three Wire ATM | ${routeMeta[params.page]?.title ?? "Portal"}`;
    return {
      meta: [
        { title },
        { name: "description", content: "Three Wire ATM operations portal." },
        { name: "robots", content: "noindex" },
        { property: "og:title", content: title },
        { property: "og:description", content: "Three Wire ATM operations portal." },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: PortalPage,
});

function PortalPage() {
  const { page } = Route.useParams();
  const { serial } = Route.useSearch();
  const account = useAccount();
  const title = routeMeta[page]?.title ?? "";
  const category = categoryOf(page);

  if (!canOpenRoute(account.role, page)) {
    if (page === "dashboard") return <Navigate to="/app/$page" params={{ page: homeRoute(account.role) }} replace />;
    return (
      <section className="surface-card">
        <div className="empty-state">
          <h4>You don't have access to this page</h4>
          <p>Your account type cannot open {title}.</p>
          <Link to="/app/$page" params={{ page: homeRoute(account.role) }} className="btn btn-primary" style={{ marginTop: 12, textDecoration: "none" }}>Go back</Link>
        </div>
      </section>
    );
  }

  if (page === "dashboard") return <DashboardView />;
  if (page === "photos-review") return <PhotosView />;
  if (page === "setup-machines") return <SetupMachinesView initialSerial={serial ?? ""} />;
  if (page === "setup-clients" || page === "setup-location") return <SimpleSetupView kind={page} />;
  if (page === "pending-visits") return <QueueView title={title} kind="pending" category={null} />;
  if (page === "followup-visits") return <QueueView title={title} kind="followup" category={null} />;
  if (page === "followup-comments") return <QueueView title={title} kind="comments" category={null} />;
  if (category) {
    if (page.startsWith("create-")) return <CreateVisitView category={category} />;
    if (page.startsWith("confirm-")) return <QueueView title={title} kind="confirm" category={category} />;
    if (page.startsWith("control-")) return <QueueView title={title} kind="control" category={category} />;
    if (can(account.role, "view_reports")) {
      if (page.startsWith("report-")) return <ReportView title={title} kind="visits" category={category} />;
      if (page.startsWith("monthly-")) return <ReportView title={title} kind="monthly" category={category} />;
      if (page.startsWith("daily-")) return <ReportView title={title} kind="daily" category={category} />;
    }
  }
  return <SettingsView mode={page as SettingsMode} title={title} />;
}
