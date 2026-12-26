import Link from "next/link";
import { SiteShell } from "@/components/layout/site-shell";
import { stallAnalytics } from "@/lib/accounts/analytics";
import { orderList } from "@/lib/accounts/orders";
import { formatINR } from "@/lib/currency";
import s from "./analytics.module.css";

export const metadata = {
  title: "Stall analytics",
  robots: { index: false, follow: false },
};

export default async function Analytics({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const choice = (await searchParams).days;
  const days = choice === "7" ? 7 : choice === "90" ? 90 : 30;
  const orders = (await orderList(true)).slice(0, 500);
  const report = stallAnalytics(orders, days);
  return (
    <SiteShell currentPath="/vendor/analytics">
      <div className={`container ${s.page}`}>
        <Link href="/vendor">← Back to inventory</Link>
        <header>
          <p className="eyebrow">Vendor / Analytics</p>
          <h1>Stall performance</h1>
          <nav aria-label="Orders placed in the last">
            {[7, 30, 90].map((period) => (
              <Link
                key={period}
                aria-current={period === days ? "page" : undefined}
                href={`/vendor/analytics?days=${period}`}
              >
                {period} days
              </Link>
            ))}
          </nav>
        </header>
        <p>
          Orders placed in the last {days} days
          {orders.length === 500 ? " · Limited to the latest 500 orders" : ""}.
          Completed values use order prices before refunds or fees. These are
          not payout totals.
        </p>
        {report.total === 0 ? (
          <section>
            <h2>No orders in this period</h2>
            <p>Try a longer period or check that your produce is published.</p>
          </section>
        ) : (
          <>
            <dl className={s.stats}>
              {Object.entries({
                "Orders placed": report.total,
                Completed: report.completed,
                "Completed value": formatINR(report.value),
                "Average completed order": report.completed
                  ? formatINR(report.average)
                  : "—",
              }).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className={s.columns}>
              <section>
                <h2>Order breakdown</h2>
                <dl>
                  <div>
                    <dt>In progress</dt>
                    <dd>{report.open}</dd>
                  </div>
                  <div>
                    <dt>Picked up</dt>
                    <dd>{report.pickup}</dd>
                  </div>
                  <div>
                    <dt>Delivered</dt>
                    <dd>{report.delivery}</dd>
                  </div>
                  <div>
                    <dt>Cancelled, declined or expired</dt>
                    <dd>{report.closed}</dd>
                  </div>
                </dl>
                <Link href="/vendor/orders">Manage orders →</Link>
              </section>
              <section>
                <h2>Top produce by completed value</h2>
                {report.top.length ? (
                  <dl>
                    {report.top.map(([name, amount]) => (
                      <div key={name}>
                        <dt>{name}</dt>
                        <dd>
                          {formatINR(amount)}
                          <meter
                            min="0"
                            max={report.value}
                            value={amount}
                            aria-label={name + " share of completed value"}
                          />
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p>
                    Complete a pickup or delivery to see your top produce here.
                  </p>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </SiteShell>
  );
}
