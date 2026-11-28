import {createContext, useCallback, useContext, useEffect, useState} from 'react';

const ToastContext = createContext(() => {});

export function ToastProvider({children}) {
    const [toasts, setToasts] = useState([]);

    const notify = useCallback((message, type = 'success') => {
        const id = Math.random();
        setToasts((t) => [...t, {id, message, type}]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
    }, []);

    return (
        <ToastContext.Provider value={notify}>
            {children}
            <div className="toasts">
                {toasts.map((t) => (
                    <div key={t.id} className={`toast toast-${t.type}`}>{t.message}</div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export const useToast = () => useContext(ToastContext);

export function Modal({title, onClose, children, wide}) {
    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    return (
        <div className="modal-backdrop" onMouseDown={onClose}>
            <div className={`modal ${wide ? 'modal-wide' : ''}`} onMouseDown={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>{title}</h2>
                    <button className="icon-btn" onClick={onClose} aria-label="Close">×</button>
                </div>
                {children}
            </div>
        </div>
    );
}

export function ConfirmModal({title, message, confirmLabel = 'Delete', onConfirm, onClose}) {
    const [busy, setBusy] = useState(false);
    return (
        <Modal title={title} onClose={onClose}>
            <p className="muted">{message}</p>
            <div className="modal-actions">
                <button className="btn" onClick={onClose}>Cancel</button>
                <button
                    className="btn btn-danger"
                    disabled={busy}
                    onClick={async () => {
                        setBusy(true);
                        await onConfirm();
                        setBusy(false);
                    }}
                >
                    {confirmLabel}
                </button>
            </div>
        </Modal>
    );
}

export function StatusBadge({status}) {
    return (
        <span className={`badge badge-${status.toLowerCase()}`}>
            {status.charAt(0) + status.slice(1).toLowerCase()}
        </span>
    );
}

export function PageHeader({title, subtitle, children}) {
    return (
        <div className="page-header">
            <div>
                <h1>{title}</h1>
                {subtitle && <p className="muted">{subtitle}</p>}
            </div>
            <div className="page-actions">{children}</div>
        </div>
    );
}

export function Loader({loading, error, children}) {
    if (error) return <div className="card error-box">{error}</div>;
    if (loading) return <div className="card muted">Loading…</div>;
    return children;
}

export function Empty({children}) {
    return <div className="empty">{children}</div>;
}
