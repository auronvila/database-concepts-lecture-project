import {Link} from 'react-router-dom';
import {dateTime, money, ORDER_STATUSES} from '../api.js';
import {useFetch} from '../hooks.js';
import {Empty, Loader, PageHeader, StatusBadge} from '../components.jsx';

const LOW_STOCK_THRESHOLD = 10;

const STATUS_LABEL = {
    PLACED: 'Placed',
    SHIPPED: 'Shipped',
    DELIVERED: 'Delivered',
    CANCELLED: 'Cancelled',
};

function Kpi({label, value, detail}) {
    return (
        <div className="kpi">
            <span className="kpi-label">{label}</span>
            <span className="kpi-value">{value}</span>
            <span className="kpi-detail">{detail}</span>
        </div>
    );
}

function Panel({title, action, children, flush}) {
    return (
        <section className={`panel ${flush ? 'panel-flush' : ''}`}>
            <header className="panel-header">
                <h3>{title}</h3>
                {action}
            </header>
            <div className="panel-body">{children}</div>
        </section>
    );
}

// One whole split into parts: share of orders per status
function StatusBreakdown({rows, total}) {
    if (!total) return <Empty>No orders yet</Empty>;

    const parts = ORDER_STATUSES
        .map((status) => ({status, count: rows.find((r) => r.status === status)?.count ?? 0}))
        .map((p) => ({...p, share: p.count / total}));

    const describe = (p) => `${STATUS_LABEL[p.status]}: ${p.count} orders (${Math.round(p.share * 100)}%)`;

    return (
        <>
            <div className="segmented-bar" role="img"
                 aria-label={parts.filter((p) => p.count).map(describe).join(', ')}>
                {parts.filter((p) => p.count > 0).map((p) => (
                    <div key={p.status}
                         className={`segment seg-${p.status.toLowerCase()}`}
                         style={{flexGrow: p.count}}
                         title={describe(p)}>
                        {p.share >= 0.12 && <span>{Math.round(p.share * 100)}%</span>}
                    </div>
                ))}
            </div>
            <table className="table legend-table">
                <tbody>
                {parts.map((p) => (
                    <tr key={p.status}>
                        <td>
                            <span className={`swatch seg-${p.status.toLowerCase()}`}/>
                            <Link to={`/orders?status=${p.status}`} className="legend-link">{STATUS_LABEL[p.status]}</Link>
                        </td>
                        <td className="num">{p.count}</td>
                        <td className="num muted">{Math.round(p.share * 100)}%</td>
                    </tr>
                ))}
                </tbody>
            </table>
        </>
    );
}

// Horizontal bars, single series, one hue
function RankedBars({rows, label, value, format}) {
    const max = Math.max(...rows.map((r) => Number(value(r))), 1);
    return (
        <ol className="ranked">
            {rows.map((r, i) => (
                <li key={r.id} title={`${label(r)}: ${format(value(r))}`}>
                    <span className="rank">{i + 1}</span>
                    <div className="ranked-main">
                        <div className="ranked-row">
                            <span className="ranked-label">{label(r)}</span>
                            <span className="ranked-value">{format(value(r))}</span>
                        </div>
                        <div className="track">
                            <div className="fill" style={{width: `${(Number(value(r)) / max) * 100}%`}}/>
                        </div>
                    </div>
                </li>
            ))}
        </ol>
    );
}

export default function Dashboard() {
    const summary = useFetch('/reports/summary');
    const top = useFetch('/reports/top-products');
    const byCategory = useFetch('/reports/revenue-by-category');
    const customers = useFetch('/reports/top-customers');
    const orders = useFetch('/orders');
    const s = summary.data;

    const count = (status) => s?.orders_by_status.find((x) => x.status === status)?.count ?? 0;
    const activeOrders = s ? s.order_count - count('CANCELLED') : 0;
    const openOrders = count('PLACED') + count('SHIPPED');
    const lowStock = s?.low_stock ?? [];
    const outOfStock = lowStock.filter((p) => p.stock === 0).length;

    const today = new Date().toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'});

    return (
        <>
            <PageHeader title="Dashboard" subtitle={today}>
                <Link to="/orders" className="btn">View orders</Link>
                <Link to="/orders/new" className="btn btn-primary">New order</Link>
            </PageHeader>

            <Loader loading={summary.loading} error={summary.error}>
                {s && (
                    <div className="kpi-strip">
                        <Kpi label="Revenue" value={money(s.revenue)}
                             detail={`From ${activeOrders} non-cancelled order${activeOrders === 1 ? '' : 's'}`}/>
                        <Kpi label="Average order value"
                             value={money(activeOrders ? Number(s.revenue) / activeOrders : 0)}
                             detail="Revenue per non-cancelled order"/>
                        <Kpi label="Open orders" value={openOrders}
                             detail={`${count('PLACED')} placed, ${count('SHIPPED')} shipped`}/>
                        <Kpi label="Inventory value" value={money(s.inventory_value)}
                             detail={`${s.units_in_stock.toLocaleString()} units across ${s.product_count} products`}/>
                        <Kpi label="Stock alerts" value={lowStock.length}
                             detail={`${outOfStock} out of stock, ≤ ${LOW_STOCK_THRESHOLD} units threshold`}/>
                    </div>
                )}
            </Loader>

            <div className="dash-grid">
                <Panel title="Recent orders" flush
                       action={<Link to="/orders" className="link small">View all</Link>}>
                    <Loader loading={orders.loading} error={orders.error}>
                        {orders.data?.length ? (
                            <table className="table">
                                <thead>
                                <tr><th>Order</th><th>Customer</th><th>Date</th><th>Status</th><th className="num">Total</th></tr>
                                </thead>
                                <tbody>
                                {orders.data.slice(0, 6).map((o) => (
                                    <tr key={o.order_id}>
                                        <td className="mono">#{o.order_id}</td>
                                        <td>{o.customer_name}</td>
                                        <td className="muted">{dateTime(o.ordered_at)}</td>
                                        <td><StatusBadge status={o.status}/></td>
                                        <td className="num">{money(o.total_amount)}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        ) : <Empty>No orders yet</Empty>}
                    </Loader>
                </Panel>

                <Panel title="Order status">
                    {s && <StatusBreakdown rows={s.orders_by_status} total={s.order_count}/>}
                </Panel>

                <Panel title="Top products by units sold">
                    <Loader loading={top.loading} error={top.error}>
                        {top.data?.length
                            ? <RankedBars rows={top.data} label={(r) => r.name} value={(r) => r.units_sold}
                                          format={(v) => `${v} ${Number(v) === 1 ? 'unit' : 'units'}`}/>
                            : <Empty>No sales yet</Empty>}
                    </Loader>
                </Panel>

                <Panel title="Revenue by category">
                    <Loader loading={byCategory.loading} error={byCategory.error}>
                        {byCategory.data?.length
                            ? <RankedBars rows={byCategory.data} label={(r) => r.name} value={(r) => r.revenue}
                                          format={money}/>
                            : <Empty>No categories</Empty>}
                    </Loader>
                </Panel>

                <Panel title="Stock alerts" flush
                       action={<Link to="/products" className="link small">Manage products</Link>}>
                    {lowStock.length ? (
                        <table className="table">
                            <thead><tr><th>Product</th><th>Category</th><th className="num">On hand</th></tr></thead>
                            <tbody>
                            {lowStock.map((p) => (
                                <tr key={p.id}>
                                    <td>{p.name}</td>
                                    <td className="muted">{p.category_name}</td>
                                    <td className="num">
                                        <span className={p.stock === 0 ? 'text-danger' : 'text-warn'}>
                                            {p.stock === 0 ? 'Out of stock' : p.stock}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    ) : <Empty>All products are above {LOW_STOCK_THRESHOLD} units</Empty>}
                </Panel>

                <Panel title="Top customers" flush
                       action={<Link to="/customers" className="link small">All customers</Link>}>
                    <Loader loading={customers.loading} error={customers.error}>
                        {customers.data?.length ? (
                            <table className="table">
                                <thead><tr><th>Customer</th><th className="num">Orders</th><th className="num">Total spent</th></tr></thead>
                                <tbody>
                                {customers.data.map((c) => (
                                    <tr key={c.id}>
                                        <td>{c.name}<div className="muted small">{c.email}</div></td>
                                        <td className="num">{c.order_count}</td>
                                        <td className="num">{money(c.total_spent)}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        ) : <Empty>No customers with orders yet</Empty>}
                    </Loader>
                </Panel>
            </div>
        </>
    );
}
