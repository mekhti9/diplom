package catalog

import (
	"context"
	"database/sql"
	"log"

	_ "github.com/lib/pq"
)

type postgresRepository struct {
	db *sql.DB
}

func NewPostgresRepository(dbURL string) (Repository, error) {
	db, err := sql.Open("postgres", dbURL)
	if err != nil {
		return nil, err
	}

	if err = db.Ping(); err != nil {
		return nil, err
	}

	// Создаем таблицу если её нет
	_, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS products (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			description TEXT,
			price REAL NOT NULL,
			capacity INTEGER DEFAULT 2
		)
	`)
	if err != nil {
		return nil, err
	}

	// Создаем индексы для поиска
	_, err = db.Exec(`
		CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
		CREATE INDEX IF NOT EXISTS idx_products_capacity ON products(capacity);
	`)
	if err != nil {
		log.Printf("Warning: could not create indexes: %v", err)
	}

	return &postgresRepository{db}, nil
}

func (r *postgresRepository) Close() {
	if r.db != nil {
		r.db.Close()
	}
}

func (r *postgresRepository) PutProduct(ctx context.Context, p Product) error {
	_, err := r.db.ExecContext(ctx, `
		INSERT INTO products (id, name, description, price, capacity)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (id) DO UPDATE SET
			name = EXCLUDED.name,
			description = EXCLUDED.description,
			price = EXCLUDED.price,
			capacity = EXCLUDED.capacity
	`, p.ID, p.Name, p.Description, p.Price, p.Capacity)
	return err
}

func (r *postgresRepository) GetProductByID(ctx context.Context, id string) (*Product, error) {
	var p Product
	err := r.db.QueryRowContext(ctx, `
		SELECT id, name, description, price, capacity
		FROM products
		WHERE id = $1
	`, id).Scan(&p.ID, &p.Name, &p.Description, &p.Price, &p.Capacity)

	if err == sql.ErrNoRows {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *postgresRepository) ListProducts(ctx context.Context, skip, take uint64) ([]Product, error) {
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, name, description, price, capacity
		FROM products
		ORDER BY name
		OFFSET $1 LIMIT $2
	`, skip, take)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var products []Product
	for rows.Next() {
		var p Product
		if err := rows.Scan(&p.ID, &p.Name, &p.Description, &p.Price, &p.Capacity); err != nil {
			log.Println(err)
			continue
		}
		products = append(products, p)
	}
	return products, nil
}

func (r *postgresRepository) ListProductsWithIDs(ctx context.Context, ids []string) ([]Product, error) {
	if len(ids) == 0 {
		return []Product{}, nil
	}

	// Строим запрос с плейсхолдерами
	query := `SELECT id, name, description, price, capacity FROM products WHERE id IN (`
	args := make([]interface{}, len(ids))
	for i, id := range ids {
		if i > 0 {
			query += ", "
		}
		query += "$" + string(rune(i+1))
		args[i] = id
	}
	query += ")"

	rows, err := r.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var products []Product
	for rows.Next() {
		var p Product
		if err := rows.Scan(&p.ID, &p.Name, &p.Description, &p.Price, &p.Capacity); err != nil {
			log.Println(err)
			continue
		}
		products = append(products, p)
	}
	return products, nil
}

func (r *postgresRepository) SearchProducts(ctx context.Context, query string, skip, take uint64) ([]Product, error) {
	// Поиск по имени и описанию
	searchQuery := "%" + query + "%"
	rows, err := r.db.QueryContext(ctx, `
		SELECT id, name, description, price, capacity
		FROM products
		WHERE name ILIKE $1 OR description ILIKE $1
		ORDER BY name
		OFFSET $2 LIMIT $3
	`, searchQuery, skip, take)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var products []Product
	for rows.Next() {
		var p Product
		if err := rows.Scan(&p.ID, &p.Name, &p.Description, &p.Price, &p.Capacity); err != nil {
			log.Println(err)
			continue
		}
		products = append(products, p)
	}
	return products, nil
}
