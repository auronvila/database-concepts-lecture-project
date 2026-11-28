import {useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {api} from '../api.js';
import {useFetch} from '../hooks.js';
import {ConfirmModal, Empty, Loader, Modal, PageHeader, useToast} from '../components.jsx';

function CustomerForm({customer, onSaved, onClose}) {
    const notify = useToast();
    const [form, setForm] = useState({name: customer?.name ?? '', email: customer?.email ?? ''});
    const [error, setError] = useState(null);
    const set = (k) => (e) => setForm({...form, [k]: e.target.value});

    async function submit(e) {
        e.preventDefault();
        try {
            if (customer) await api.put(`/customers/${customer.id}`, form);
            else await api.post('/customers', form);
            notify(customer ? 'Customer updated' : 'Customer created');
            onSaved();
        } catch (err) {
            setError(err.message);
        }
    }

    return (
        <Modal title={customer ? 'Edit customer' : 'New customer'} onClose={onClose}>
            <form onSubmit={submit} className="form">
                <label>Name<input value={form.name} onChange={set('name')} required maxLength={150} autoFocus/></label>
                <label>Email<input type="email" value={form.email} onChange={set('email')} required maxLength={255}/></label>
                {error && <div className="error-box">{error}</div>}
                <div className="modal-actions">
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary">Save</button>
                </div>
            </form>
        </Modal>
    );
}

export default function Customers() {
    const notify = useToast();
    const customers = useFetch('/customers');
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [search, setSearch] = useState('');

    const rows = useMemo(() => (customers.data ?? []).filter((c) =>
        `${c.name} ${c.email}`.toLowerCase().includes(search.toLowerCase())
    ), [customers.data, search]);

    async function remove() {
        try {
            await api.del(`/customers/${deleting.id}`);
            notify('Customer deleted');
            customers.reload();
        } catch (e) {
            notify(e.message, 'error');
        }
        setDeleting(null);
    }

    return (
        <>
            <PageHeader title="Customers" subtitle="People who place orders">
                <button className="btn btn-primary" onClick={() => setEditing('new')}>New customer</button>
            </PageHeader>

            <div className="toolbar">
                <input placeholder="Search by name or email…" value={search} onChange={(e) => setSearch(e.target.value)}/>
            </div>

            <Loader loading={customers.loading} error={customers.error}>
                <div className="card no-pad">
                    {rows.length ? (
                        <table className="table">
                            <thead><tr><th>#</th><th>Name</th><th>Email</th><th/></tr></thead>
                            <tbody>
                            {rows.map((c) => (
                                <tr key={c.id}>
                                    <td className="muted">{c.id}</td>
                                    <td><strong>{c.name}</strong></td>
                                    <td className="muted">{c.email}</td>
                                    <td className="row-actions">
                                        <Link className="btn btn-sm" to={`/orders?customer_id=${c.id}`}>Orders</Link>
                                        <button className="btn btn-sm" onClick={() => setEditing(c)}>Edit</button>
                                        <button className="btn btn-sm btn-ghost-danger" onClick={() => setDeleting(c)}>Delete</button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    ) : <Empty>No customers found</Empty>}
                </div>
            </Loader>

            {editing && (
                <CustomerForm
                    customer={editing === 'new' ? null : editing}
                    onClose={() => setEditing(null)}
                    onSaved={() => { setEditing(null); customers.reload(); }}
                />
            )}
            {deleting && (
                <ConfirmModal
                    title="Delete customer"
                    message={`Delete "${deleting.name}"? Customers with orders cannot be deleted.`}
                    onConfirm={remove}
                    onClose={() => setDeleting(null)}
                />
            )}
        </>
    );
}
