import {useState} from 'react';
import {api} from '../api.js';
import {useFetch} from '../hooks.js';
import {ConfirmModal, Empty, Loader, Modal, PageHeader, useToast} from '../components.jsx';

function CategoryForm({category, onSaved, onClose}) {
    const notify = useToast();
    const [name, setName] = useState(category?.name ?? '');
    const [error, setError] = useState(null);

    async function submit(e) {
        e.preventDefault();
        try {
            if (category) await api.put(`/categories/${category.id}`, {name});
            else await api.post('/categories', {name});
            notify(category ? 'Category updated' : 'Category created');
            onSaved();
        } catch (err) {
            setError(err.message);
        }
    }

    return (
        <Modal title={category ? 'Edit category' : 'New category'} onClose={onClose}>
            <form onSubmit={submit} className="form">
                <label>Name<input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} autoFocus/></label>
                {error && <div className="error-box">{error}</div>}
                <div className="modal-actions">
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary">Save</button>
                </div>
            </form>
        </Modal>
    );
}

export default function Categories() {
    const notify = useToast();
    const categories = useFetch('/categories');
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);

    async function remove() {
        try {
            await api.del(`/categories/${deleting.id}`);
            notify('Category deleted');
            categories.reload();
        } catch (e) {
            notify(e.message, 'error');
        }
        setDeleting(null);
    }

    return (
        <>
            <PageHeader title="Categories" subtitle="Group products into categories">
                <button className="btn btn-primary" onClick={() => setEditing('new')}>New category</button>
            </PageHeader>

            <Loader loading={categories.loading} error={categories.error}>
                <div className="card no-pad">
                    {categories.data?.length ? (
                        <table className="table">
                            <thead><tr><th>#</th><th>Name</th><th className="num">Products</th><th/></tr></thead>
                            <tbody>
                            {categories.data.map((c) => (
                                <tr key={c.id}>
                                    <td className="muted">{c.id}</td>
                                    <td><strong>{c.name}</strong></td>
                                    <td className="num">{c.product_count}</td>
                                    <td className="row-actions">
                                        <button className="btn btn-sm" onClick={() => setEditing(c)}>Edit</button>
                                        <button className="btn btn-sm btn-ghost-danger" onClick={() => setDeleting(c)}>Delete</button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    ) : <Empty>No categories yet</Empty>}
                </div>
            </Loader>

            {editing && (
                <CategoryForm
                    category={editing === 'new' ? null : editing}
                    onClose={() => setEditing(null)}
                    onSaved={() => { setEditing(null); categories.reload(); }}
                />
            )}
            {deleting && (
                <ConfirmModal
                    title="Delete category"
                    message={`Delete "${deleting.name}"? Categories that still have products cannot be deleted.`}
                    onConfirm={remove}
                    onClose={() => setDeleting(null)}
                />
            )}
        </>
    );
}
