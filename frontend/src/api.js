async function request(method, url, body) {
    const res = await fetch(`/api${url}`, {
        method,
        headers: body ? {'Content-Type': 'application/json'} : undefined,
        body: body ? JSON.stringify(body) : undefined,
    });

    if (res.status === 204) return null;

    const data = await res.json().catch(() => null);

    if (!res.ok) {
        throw new Error(data?.message || `Request failed (${res.status})`);
    }

    return data;
}

export const api = {
    get: (url) => request('GET', url),
    post: (url, body) => request('POST', url, body),
    put: (url, body) => request('PUT', url, body),
    patch: (url, body) => request('PATCH', url, body),
    del: (url) => request('DELETE', url),
};

export const money = (value) =>
    Number(value).toLocaleString('en-US', {style: 'currency', currency: 'USD'});

export const dateTime = (value) =>
    new Date(value).toLocaleString('en-US', {dateStyle: 'medium', timeStyle: 'short'});

export const ORDER_STATUSES = ['PLACED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

export const NEXT_STATUSES = {
    PLACED: ['SHIPPED', 'CANCELLED'],
    SHIPPED: ['DELIVERED'],
    DELIVERED: [],
    CANCELLED: [],
};
