import {useMemo, useState} from 'react';
import {api, money} from '../api.js';
import {useFetch} from '../hooks.js';
import {ConfirmModal, Empty, Loader, Modal, PageHeader, useToast} from '../components.jsx';

function ProductForm({product, categories, onSaved, onClose}) {
    const notify = useToast();
    const [form, setForm] = useState({
        name: product?.name ?? '',
        price: product?.price ?? '',
        stock: product?.stock ?? 0,
        category_id: product?.category_id ?? categories[0]?.id ?? '',
    });
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setForm({...form, [k]: e.target.value});

    async function submit(e) {
        e.preventDefault();
        setBusy(true);
        const body = {
            name: form.name,
            price: String(form.price),
            stock: Number(form.stock),
            category_id: Number(form.category_id),
        };
        try {
            if (product) await api.put(`/products/${product.id}`, body);
            else await api.post('/products', body);
            notify(product ? 'Product updated' : 'Product created');
            onSaved();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <Modal title={product ? 'Edit product' : 'New product'} onClose={onClose}>
            <form onSubmit={submit} className="form">
                <label>Name<input value={form.name} onChange={set('name')} required maxLength={150} autoFocus/></label>
                <div className="form-row">
                    <label>Price<input type="number" step="0.01" min="0" value={form.price} onChange={set('price')} required/></label>
                    <label>Stock<input style={{width:'100%'}} type="number" step="1" min="0" value={form.stock} onChange={set('stock')} required/></label>
                </div>
                <label>Category
                    <select value={form.category_id} onChange={set('category_id')} required>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                </label>
                {error && <div className="error-box">{error}</div>}
                <div className="modal-actions">
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={busy}>Save</button>
                </div>
            </form>
        </Modal>
    );
}

export default function Products() {
    const notify = useToast();
    const products = useFetch('/products');
    const categories = useFetch('/categories');
    const [editing, setEditing] = useState(null); // null | 'new' | product
    const [deleting, setDeleting] = useState(null);
    const [search, setSearch] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');

    const rows = useMemo(() => (products.data ?? []).filter((p) =>
        p.name.toLowerCase().includes(search.toLowerCase()) &&
        (!categoryFilter || p.category_id === Number(categoryFilter))
    ), [products.data, search, categoryFilter]);

    async function remove() {
        try {
            await api.del(`/products/${deleting.id}`);
            notify('Product deleted');
            products.reload();
        } catch (e) {
            notify(e.message, 'error');
        }
        setDeleting(null);
    }

    return (
        <>
            <PageHeader title="Products" subtitle="Manage items, prices and stock levels">
                <button className="btn btn-primary" onClick={() => setEditing('new')}
                        disabled={!categories.data?.length}>New product</button>
            </PageHeader>

            <div className="toolbar">
                <input placeholder="Search products…" value={search} onChange={(e) => setSearch(e.target.value)}/>
                <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                    <option value="">All categories</option>
                    {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
            </div>

            <Loader loading={products.loading} error={products.error}>
                <div className="card no-pad">
                    {rows.length ? (
                        <table className="table">
                            <thead>
                            <tr><th>#</th><th>Name</th><th>Category</th><th className="num">Price</th><th className="num">Stock</th><th/></tr>
                            </thead>
                            <tbody>
                            {rows.map((p) => (
                                <tr key={p.id}>
                                    <td className="muted">{p.id}</td>
                                    <td><strong>{p.name}</strong></td>
                                    <td><span className="chip">{p.category_name}</span></td>
                                    <td className="num">{money(p.price)}</td>
                                    <td className="num">
                                        <span className={p.stock === 0 ? 'text-danger' : p.stock <= 10 ? 'text-warn' : ''}>
                                            {p.stock}
                                        </span>
                                    </td>
                                    <td className="row-actions">
                                        <button className="btn btn-sm" onClick={() => setEditing(p)}>Edit</button>
                                        <button className="btn btn-sm btn-ghost-danger" onClick={() => setDeleting(p)}>Delete</button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    ) : <Empty>No products found</Empty>}
                </div>
            </Loader>

            {editing && (
                <ProductForm
                    product={editing === 'new' ? null : editing}
                    categories={categories.data ?? []}
                    onClose={() => setEditing(null)}
                    onSaved={() => { setEditing(null); products.reload(); }}
                />
            )}
            {deleting && (
                <ConfirmModal
                    title="Delete product"
                    message={`Delete "${deleting.name}"? Products that appear in orders cannot be deleted.`}
                    onConfirm={remove}
                    onClose={() => setDeleting(null)}
                />
            )}
        </>
    );
}
