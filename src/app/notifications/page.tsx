import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteShell } from "@/components/layout/site-shell";
import { notifications, markRead } from "@/lib/accounts/operations";
import s from "../orders/board.module.css";
import { PushToggle } from "./push-toggle";
import { pushKey } from "@/lib/push";
import { mode } from "@/lib/accounts/session";
export const metadata = {
  title: "Notifications",
  robots: { index: false, follow: false },
};
const when = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
export default async function Notifications({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string }>;
}) {
  const events = await notifications();
  if (!events) redirect("/account");
  const unread = events.filter((e) => !e.read_at).length;
  const key = mode() === "supabase" ? pushKey() : undefined;
  return (
    <SiteShell currentPath="/notifications">
      <div className={s.board}>
        <p className="eyebrow">Account / Order updates</p>
        <h1>Notifications</h1>
        <div className={s.row}>
          <Link className="text-link" href="/account">
            My account
          </Link>
          <Link className="text-link" href="/orders">
            My orders
          </Link>
          <a className="text-link" href="/notifications">
            Refresh
          </a>
        </div>
        {key && <PushToggle publicKey={key} />}
        {(await searchParams).failed && (
          <p role="alert">Couldn’t mark updates as read. Try again.</p>
        )}
        <div className={s.row}>
          <strong>{unread} unread</strong>
          {unread > 0 && (
            <form action={markRead}>
              <button className="button">Mark all as read</button>
            </form>
          )}
        </div>
        {!events.length && (
          <p>New orders, status changes and issue updates will appear here.</p>
        )}
        {events.map((e) => (
          <article key={e.id} className={s.event} data-unread={!e.read_at}>
            <div className={s.row}>
              <strong>
                {!e.read_at ? "New · " : ""}Order #{e.order_id.slice(0, 8)}
              </strong>
              <time dateTime={e.created_at}>
                {when.format(new Date(e.created_at))} IST
              </time>
            </div>
            <p>{e.message}</p>
          </article>
        ))}
      </div>
    </SiteShell>
  );
}
