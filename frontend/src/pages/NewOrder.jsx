import {useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {api, money} from '../api.js';
import {useFetch} from '../hooks.js';
import {Empty, Loader, PageHeader, useToast} from '../components.jsx';

export default function NewOrder() {
    const notify = useToast();
    const navigate = useNavigate();
    const products = useFetch('/products');
    const customers = useFetch('/customers');
    const [customerId, setCustomerId] = useState('');
    const [cart, setCart] = useState({}); // product_id -> quantity
    const [search, setSearch] = useState('');
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);

    const byId = useMemo(
        () => Object.fromEntries((products.data ?? []).map((p) => [p.id, p])),
        [products.data]
    );

    const lines = Object.entries(cart).map(([id, qty]) => ({product: byId[id], quantity: qty})).filter((l) => l.product);
    const total = lines.reduce((sum, l) => sum + l.quantity * Number(l.product.price), 0);

    const setQty = (id, qty) => {
        const max = byId[id].stock;
        const next = {...cart};
        const q = Math.max(0, Math.min(max, Math.floor(qty) || 0));
        if (q === 0) delete next[id];
        else next[id] = q;
        setCart(next);
    };

    const visible = (products.data ?? []).filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));

    async function submit() {
        setError(null);
        if (!customerId) return setError('Choose a customer');
        if (!lines.length) return setError('Add at least one product');
        setBusy(true);
        try {
            const res = await api.post('/orders', {
                customer_id: Number(customerId),
                items: lines.map((l) => ({product_id: l.product.id, quantity: l.quantity})),
            });
            notify(`Order #${res.order_id} created`);
            navigate('/orders');
        } catch (e) {
            setError(e.message);
            products.reload(); // stock may have changed
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <PageHeader title="New order" subtitle="Pick a customer and add products — stock is reserved when the order is placed"/>

            <div className="grid order-layout">
                <div className="card">
                    <div className="toolbar tight">
                        <h3>Products</h3>
                        <input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)}/>
                    </div>
                    <Loader loading={products.loading} error={products.error}>
                        {visible.length ? (
                            <div className="product-grid">
                                {visible.map((p) => {
                                    const inCart = cart[p.id] ?? 0;
                                    return (
                                        <div key={p.id} className={`product-card ${p.stock === 0 ? 'disabled' : ''}`}>
                                            <span className="chip">{p.category_name}</span>
                                            <strong>{p.name}</strong>
                                            <div className="bar-row">
                                                <span>{money(p.price)}</span>
                                                <span className={`small ${p.stock <= 10 ? 'text-warn' : 'muted'}`}>
                                                    {p.stock === 0 ? 'Out of stock' : `${p.stock - inCart} available`}
                                                </span>
                                            </div>
                                            <button className="btn btn-sm btn-primary"
                                                    disabled={inCart >= p.stock}
                                                    onClick={() => setQty(p.id, inCart + 1)}>
                                                {inCart ? `Add one more (${inCart})` : 'Add to order'}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : <Empty>No products</Empty>}
                    </Loader>
                </div>

                <div className="card sticky">
                    <h3>Order summary</h3>
                    <label className="form">Customer
                        <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                            <option value="">Select a customer…</option>
                            {customers.data?.map((c) => <option key={c.id} value={c.id}>{c.name} — {c.email}</option>)}
                        </select>
                    </label>

                    {lines.length ? (
                        <ul className="cart">
                            {lines.map(({product, quantity}) => (
                                <li key={product.id}>
                                    <div>
                                        <strong>{product.name}</strong>
                                        <div className="muted small">{money(product.price)} each</div>
                                    </div>
                                    <div className="qty">
                                        <button className="icon-btn" onClick={() => setQty(product.id, quantity - 1)}>−</button>
                                        <input type="number" value={quantity} min={1} max={product.stock}
                                               onChange={(e) => setQty(product.id, Number(e.target.value))}/>
                                        <button className="icon-btn" disabled={quantity >= product.stock}
                                                onClick={() => setQty(product.id, quantity + 1)}>+</button>
                                    </div>
                                    <span className="num">{money(quantity * Number(product.price))}</span>
                                </li>
                            ))}
                        </ul>
                    ) : <Empty>Cart is empty</Empty>}

                    <div className="cart-total">
                        <span>Total</span>
                        <strong>{money(total)}</strong>
                    </div>
                    {error && <div className="error-box">{error}</div>}
                    <button className="btn btn-primary btn-block" disabled={busy} onClick={submit}>
                        {busy ? 'Placing…' : 'Place order'}
                    </button>
                </div>
            </div>
        </>
    );
}
