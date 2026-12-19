import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import reviewService from "../../services/reviewService";
import { useToast } from "../../context/ToastContext";

const card = "space-y-3 rounded-2xl border border-line bg-cream p-4 shadow-sm sm:p-6";
const input = "w-full rounded-xl border border-line bg-white px-4 py-3 text-sm";
const button =
  "shrink-0 rounded-xl bg-primary-dark px-5 py-3 text-sm font-semibold text-white";

export default function ExtensionsAndPickup() {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [pickup, setPickup] = useState("");
  const [notes, setNotes] = useState({});

  const fail = useCallback(
    (error) => showToast(error.response?.data?.message || "Something went wrong.", "error"),
    [showToast]
  );

  const load = useCallback(async () => {
    try {
      const [extensions, location] = await Promise.all([
        reviewService.getExtensions(),
        reviewService.getPickupLocation(),
      ]);
      setRequests(extensions.data?.requests || []);
      setPickup(location.data?.pickup_location || "");
    } catch (error) {
      fail(error);
    }
  }, [fail]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (call) => {
    try {
      const response = await call();
      showToast(response.message, "success");
      await load();
    } catch (error) {
      fail(error);
    }
  };

  return (
    <>
      <section className={card}>
        <h2 className="text-xl font-extrabold text-text">Extension requests</h2>
        {requests.length === 0 && <p className="text-sm text-text-muted">No requests waiting.</p>}
        {requests.map((item) => (
          <div key={item.id} className="space-y-3 rounded-2xl border border-line bg-white p-4">
            <Link to={`/admin/groups/${item.group_id}`} className="font-bold text-text underline">
              {item.group_name}
            </Link>
            <p className="text-sm text-text-muted">
              From {item.current_deadline} to {item.requested_date}. {item.reason}
            </p>
            <input value={notes[item.id] || ""} maxLength={500} placeholder="Note (optional)"
              className={input}
              onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })} />
            <div className="flex gap-3">
              {["approve", "reject"].map((decision) => (
                <button key={decision} type="button" className={`${button} capitalize`}
                  onClick={() => run(() => reviewService.decideExtension(item.id, {
                    decision,
                    note: notes[item.id] || null,
                  }))}>
                  {decision}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className={card}>
        <h2 className="text-xl font-extrabold text-text">Pickup location</h2>
        <form className="flex flex-col gap-3 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => reviewService.setPickupLocation(pickup));
          }}>
          <input required minLength={3} maxLength={300} value={pickup} aria-label="Pickup location"
            onChange={(e) => setPickup(e.target.value)} className={input} />
          <button type="submit" className={button}>Save</button>
        </form>
      </section>
    </>
  );
}