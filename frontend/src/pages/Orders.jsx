import {useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {api, dateTime, money, NEXT_STATUSES, ORDER_STATUSES} from '../api.js';
import {useFetch} from '../hooks.js';
import {ConfirmModal, Empty, Loader, Modal, PageHeader, StatusBadge, useToast} from '../components.jsx';

const ACTION_LABEL = {SHIPPED: 'Mark shipped', DELIVERED: 'Mark delivered', CANCELLED: 'Cancel order'};

function OrderDetail({orderId, onClose, onChanged}) {
    const notify = useToast();
    const order = useFetch(`/orders/${orderId}`);
    const [deleting, setDeleting] = useState(false);
    const o = order.data;

    async function changeStatus(status) {
        try {
            await api.patch(`/orders/${orderId}/status`, {status});
            notify(`Order #${orderId} → ${status}`);
            order.reload();
            onChanged();
        } catch (e) {
            notify(e.message, 'error');
        }
    }

    async function remove() {
        try {
            await api.del(`/orders/${orderId}`);
            notify(`Order #${orderId} deleted`);
            onChanged();
            onClose();
        } catch (e) {
            notify(e.message, 'error');
            setDeleting(false);
        }
    }

    return (
        <Modal title={`Order #${orderId}`} onClose={onClose} wide>
            <Loader loading={order.loading} error={order.error}>
                {o && (
                    <>
                        <div className="detail-grid">
                            <div><span className="muted small">Customer</span><div><strong>{o.customer_name}</strong></div><div className="muted small">{o.customer_email}</div></div>
                            <div><span className="muted small">Ordered at</span><div>{dateTime(o.ordered_at)}</div></div>
                            <div><span className="muted small">Status</span><div><StatusBadge status={o.status}/></div></div>
                        </div>

                        <table className="table">
                            <thead><tr><th>Product</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Line total</th></tr></thead>
                            <tbody>
                            {o.products.map((p) => (
                                <tr key={p.product_id}>
                                    <td>{p.product_name}</td>
                                    <td className="num">{p.quantity}</td>
                                    <td className="num">{money(p.unit_price)}</td>
                                    <td className="num">{money(p.line_total)}</td>
                                </tr>
                            ))}
                            </tbody>
                            <tfoot>
                            <tr><td colSpan={3} className="num"><strong>Total</strong></td><td className="num"><strong>{money(o.total_amount)}</strong></td></tr>
                            </tfoot>
                        </table>

                        {o.status === 'PLACED' && (
                            <p className="muted small">Cancelling a placed order returns its items to stock.</p>
                        )}

                        <div className="modal-actions spread">
                            <button className="btn btn-ghost-danger" onClick={() => setDeleting(true)}>Delete order</button>
                            <div className="row-actions">
                                {NEXT_STATUSES[o.status].map((st) => (
                                    <button key={st}
                                            className={`btn ${st === 'CANCELLED' ? 'btn-danger' : 'btn-primary'}`}
                                            onClick={() => changeStatus(st)}>
                                        {ACTION_LABEL[st]}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </>
                )}
            </Loader>
            {deleting && (
                <ConfirmModal
                    title="Delete order"
                    message={`Permanently delete order #${orderId}?${o?.status === 'PLACED' ? ' Its items will be returned to stock.' : ''}`}
                    onConfirm={remove}
                    onClose={() => setDeleting(false)}
                />
            )}
        </Modal>
    );
}

export default function Orders() {
    const [params, setParams] = useSearchParams();
    const status = params.get('status') ?? '';
    const customerId = params.get('customer_id') ?? '';
    const [openId, setOpenId] = useState(null);

    const query = new URLSearchParams();
    if (status) query.set('status', status);
    if (customerId) query.set('customer_id', customerId);
    const orders = useFetch(`/orders${query.size ? `?${query}` : ''}`);
    const customers = useFetch('/customers');

    const setFilter = (key, value) => {
        const next = new URLSearchParams(params);
        if (value) next.set(key, value);
        else next.delete(key);
        setParams(next);
    };

    return (
        <>
            <PageHeader title="Orders" subtitle="Track and update customer orders">
                <Link to="/orders/new" className="btn btn-primary">New order</Link>
            </PageHeader>

            <div className="toolbar">
                <div className="segmented">
                    <button className={!status ? 'active' : ''} onClick={() => setFilter('status', '')}>All</button>
                    {ORDER_STATUSES.map((st) => (
                        <button key={st} className={status === st ? 'active' : ''} onClick={() => setFilter('status', st)}>
                            {st.charAt(0) + st.slice(1).toLowerCase()}
                        </button>
                    ))}
                </div>
                <select value={customerId} onChange={(e) => setFilter('customer_id', e.target.value)}>
                    <option value="">All customers</option>
                    {customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </div>

            <Loader loading={orders.loading} error={orders.error}>
                <div className="card no-pad">
                    {orders.data?.length ? (
                        <table className="table clickable">
                            <thead>
                            <tr><th>Order</th><th>Customer</th><th>Date</th><th>Items</th><th>Status</th><th className="num">Total</th></tr>
                            </thead>
                            <tbody>
                            {orders.data.map((o) => (
                                <tr key={o.order_id} onClick={() => setOpenId(o.order_id)}>
                                    <td><strong>#{o.order_id}</strong></td>
                                    <td>{o.customer_name}</td>
                                    <td className="muted">{dateTime(o.ordered_at)}</td>
                                    <td className="muted small">
                                        {o.products.map((p) => `${p.quantity}× ${p.product_name}`).join(', ')}
                                    </td>
                                    <td><StatusBadge status={o.status}/></td>
                                    <td className="num"><strong>{money(o.total_amount)}</strong></td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    ) : <Empty>No orders match these filters</Empty>}
                </div>
            </Loader>

            {openId && (
                <OrderDetail orderId={openId} onClose={() => setOpenId(null)} onChanged={orders.reload}/>
            )}
        </>
    );
}
