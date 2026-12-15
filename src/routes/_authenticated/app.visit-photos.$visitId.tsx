import { createFileRoute, Link } from "@tanstack/react-router";
import { VisitPhotosView } from "@/components/threewire/VisitPhotosView";

export const Route = createFileRoute("/_authenticated/app/visit-photos/$visitId")({
  head: () => ({
    meta: [
      { title: "Three Wire ATM | Visit Photos" },
      { name: "description", content: "Upload the before and after photos of an ATM visit." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Three Wire ATM | Visit Photos" },
      { property: "og:description", content: "Upload the before and after photos of an ATM visit." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VisitPhotosPage,
});

function VisitPhotosPage() {
  const { visitId } = Route.useParams();
  const id = Number(visitId);
  if (!Number.isInteger(id) || id <= 0) {
    return (
      <section className="surface-card">
        <div className="empty-state">
          <h4>Visit not found</h4>
          <p>This link does not point to a visit.</p>
          <Link to="/app/$page" params={{ page: "dashboard" }} className="btn btn-primary" style={{ marginTop: 12, textDecoration: "none" }}>Go back</Link>
        </div>
      </section>
    );
  }
  return <VisitPhotosView visitId={id} />;
}
