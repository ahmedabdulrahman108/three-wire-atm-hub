import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { listPhotoVisits } from "@/lib/db";
import { can } from "@/lib/permissions";
import { Pagination, useAccount, useDebounced } from "./ui";
import { PhotoStrip, ReportButton, VisitNotes } from "./VisitViews";

export function PhotosView() {
  const account = useAccount();
  const isBank = account.role === "bank";
  const [serial, setSerial] = useState("");
  const [page, setPage] = useState(1);
  const debounced = useDebounced(serial);
  useEffect(() => setPage(1), [debounced]);

  const visits = useQuery({
    queryKey: ["photo-visits", page, debounced, isBank],
    queryFn: () => listPhotoVisits(page, debounced, isBank),
    placeholderData: keepPreviousData,
  });
  const rows = visits.data?.rows ?? [];
  const total = visits.data?.total ?? 0;

  return (
    <div className="stack-layout">
      <section className="surface-card">
        <div className="card-head">
          <div>
            <h2 className="card-title">Photos Review</h2>
            <p className="card-subtitle">{isBank ? "Photos of confirmed visits to your bank's machines" : "Photos attached to confirmed visits"}</p>
          </div>
          <div className="field" style={{ minWidth: 220 }}>
            <label className="field-label" htmlFor="photoSerial">Machine Serial</label>
            <input id="photoSerial" className="control" type="search" placeholder="Filter by serial..." value={serial} onChange={(e) => setSerial(e.target.value)} />
          </div>
        </div>

        {visits.isPending ? <div className="row-loading">Loading…</div> : rows.length === 0 ? (
          <div className="empty-state">
            <h4>No photos to review</h4>
            <p>{isBank ? "No confirmed visit to your machines has photos yet." : "No confirmed visits yet. Confirm a visit to add its photos."}</p>
          </div>
        ) : (
          <div className="photo-visit-grid">
            {rows.map((v) => (
              <article key={v.id} className="photo-visit-card">
                <div className="photo-visit-head">
                  <div>
                    <h4 dir="auto">{v.machine}</h4>
                    <p><span className="mono-code">{v.serial}</span> • {v.location} • {v.date}</p>
                    <p>{v.visitType} • Inspector: {v.inspector || "—"}</p>
                  </div>
                  <span className="mono-code">{v.visitId}</span>
                </div>
                <VisitNotes notes={v.notes} />
                <PhotoStrip visitId={v.id} canUpload={can(account.role, "upload_photos")} canDelete={can(account.role, "delete_records")} />
                {can(account.role, "update_visits") ? <div className="btn-row" style={{ marginTop: 10 }}><ReportButton visit={v} /></div> : null}
              </article>
            ))}
          </div>
        )}
        <div className="table-footer">
          <span className="table-meta">{total.toLocaleString("en-US")} visits</span>
          <Pagination page={page} total={total} size={visits.data?.size ?? 9} onPage={setPage} />
        </div>
      </section>
    </div>
  );
}
