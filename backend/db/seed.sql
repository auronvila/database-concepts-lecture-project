-- 1. Categories
INSERT INTO category (name)
VALUES ('Electronics'),
       ('Clothing'),
       ('Books');

-- 2. Customers
INSERT INTO customer (name, email)
VALUES ('John Smith', 'john@example.com'),
       ('Jane Doe', 'jane@example.com'),
       ('Michael Brown', 'michael@example.com');

-- 3. Products
INSERT INTO product (name, price, stock, category_id)
VALUES ('Keyboard', 750.00, 20,
        (SELECT id FROM category WHERE name = 'Electronics')),

       ('Mouse', 400.00, 30,
        (SELECT id FROM category WHERE name = 'Electronics')),

       ('T-Shirt', 350.00, 50,
        (SELECT id FROM category WHERE name = 'Clothing')),

       ('SQL Fundamentals', 500.00, 15,
        (SELECT id FROM category WHERE name = 'Books'));
