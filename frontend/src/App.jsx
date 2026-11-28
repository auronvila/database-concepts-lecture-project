import {NavLink, Navigate, Route, Routes} from 'react-router-dom';
import {ToastProvider} from './components.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Products from './pages/Products.jsx';
import Categories from './pages/Categories.jsx';
import Customers from './pages/Customers.jsx';
import Orders from './pages/Orders.jsx';
import NewOrder from './pages/NewOrder.jsx';

const NAV = [
    {
        section: 'Overview',
        items: [{to: '/', label: 'Dashboard'}],
    },
    {
        section: 'Sales',
        items: [
            {to: '/orders', label: 'Orders'},
            {to: '/customers', label: 'Customers'},
        ],
    },
    {
        section: 'Inventory',
        items: [
            {to: '/products', label: 'Products'},
            {to: '/categories', label: 'Categories'},
        ],
    },
];

export default function App() {
    return (
        <ToastProvider>
            <div className="layout">
                <aside className="sidebar">
                    <div className="brand">
                        <span className="brand-mark">IO</span>
                        <div>
                            <strong>Inventory</strong>
                            <small>Order Management</small>
                        </div>
                    </div>
                    <nav>
                        {NAV.map((group) => (
                            <div key={group.section} className="nav-group">
                                <span className="nav-section">{group.section}</span>
                                {group.items.map((n) => (
                                    <NavLink key={n.to} to={n.to} end className="nav-link">
                                        {n.label}
                                    </NavLink>
                                ))}
                            </div>
                        ))}
                    </nav>
                    <NavLink to="/orders/new" className="btn btn-primary sidebar-cta">New order</NavLink>
                </aside>
                <main className="content">
                    <Routes>
                        <Route path="/" element={<Dashboard/>}/>
                        <Route path="/orders" element={<Orders/>}/>
                        <Route path="/orders/new" element={<NewOrder/>}/>
                        <Route path="/products" element={<Products/>}/>
                        <Route path="/categories" element={<Categories/>}/>
                        <Route path="/customers" element={<Customers/>}/>
                        <Route path="*" element={<Navigate to="/" replace/>}/>
                    </Routes>
                </main>
            </div>
        </ToastProvider>
    );
}
