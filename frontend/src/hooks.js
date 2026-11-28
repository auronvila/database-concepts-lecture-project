import {useCallback, useEffect, useState} from 'react';
import {api} from './api.js';

// Loads data from an endpoint and exposes a reload function
export function useFetch(url) {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);

    const reload = useCallback(async () => {
        try {
            setData(await api.get(url));
            setError(null);
        } catch (e) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    }, [url]);

    useEffect(() => {
        reload();
    }, [reload]);

    return {data, error, loading, reload};
}
