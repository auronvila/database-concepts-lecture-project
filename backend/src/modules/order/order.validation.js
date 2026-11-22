
const MAX_INT = 2147483647;

function isPositiveInteger(value) {
    return (
        Number.isInteger(value) &&
        value > 0 &&
        value <= MAX_INT
    );
}

export function validateCreateOrder(body) {
    if (
        body === null ||
        typeof body !== 'object' ||
        Array.isArray(body)
    ) {
        return {
            error: 'Invalid request body',
        };
    }

    const { customer_id, items } = body;

    if (!isPositiveInteger(customer_id)) {
        return {
            error: 'customer_id must be a positive integer',
        };
    }

    if (!Array.isArray(items) || items.length === 0) {
        return {
            error: 'items must be a non-empty array',
        };
    }

    const productIds = new Set();

    for (const item of items) {
        if (
            item === null ||
            typeof item !== 'object' ||
            Array.isArray(item)
        ) {
            return {
                error: 'Each item must be an object',
            };
        }

        if (!isPositiveInteger(item.product_id)) {
            return {
                error: 'product_id must be a positive integer',
            };
        }

        if (!isPositiveInteger(item.quantity)) {
            return {
                error: 'quantity must be a positive integer',
            };
        }

        if (productIds.has(item.product_id)) {
            return {
                error: `Duplicate product_id: ${item.product_id}`,
            };
        }

        productIds.add(item.product_id);
    }

    return {
        value: {
            customerId: customer_id,
            items: items
                .map(item => ({
                    product_id: item.product_id,
                    quantity: item.quantity,
                }))
                .sort((a, b) => a.product_id - b.product_id),
        },
    };
}
