package main

import (
	"context" // Добавляем этот импорт
	"log"
	"time"

	"github.com/akhilsharma90/go-graphql-microservice/catalog"
	"github.com/kelseyhightower/envconfig"
	"github.com/tinrab/retry"
)

type Config struct {
	DatabaseURL string `envconfig:"DATABASE_URL"`
}

func main() {
	var cfg Config
	err := envconfig.Process("", &cfg)
	if err != nil {
		log.Fatal(err)
	}

	var r catalog.Repository
	retry.ForeverSleep(2*time.Second, func(_ int) (err error) {
		// Используем PostgreSQL вместо Elasticsearch
		r, err = catalog.NewPostgresRepository(cfg.DatabaseURL)
		if err != nil {
			log.Println("Failed to connect to PostgreSQL:", err)
		}
		return
	})
	defer r.Close()

	// Добавляем демо-номера если база пустая
	service := catalog.NewService(r)
	ctx := context.Background()
	products, _ := service.GetProducts(ctx, 0, 10)
	if len(products) == 0 {
		log.Println("Seeding demo rooms...")
		demoRooms := []struct {
			name, desc string
			price      float64
			capacity   int
		}{
			{"2-местный Стандарт", "Уютный номер для двоих. Кровать queen-size, рабочая зона, душ с тропической лейкой, завтрак включен.", 7600, 2},
			{"4-местный Семейный", "Две спальни, общая гостиная, детская зона, ванна, мини-кухня. Идеально для семьи.", 15800, 4},
			{"6-местный Люкс для компании", "Три изолированные спальни, большая гостиная, две ванные, панорамные окна.", 23800, 6},
			{"8-местный Президентский", "Четыре спальни, отдельная кухня, терраса, SPA-доступ, трансфер и консьерж.", 35800, 8},
			{"2-местный Эконом", "Компактный номер с необходимой мебелью. Wi-Fi, завтрак.", 4900, 2},
			{"4-местный Студио", "Студия с кухонной зоной и диваном-кроватью. Подходит для друзей.", 12900, 4},
		}

		for _, room := range demoRooms {
			if _, err := service.PostProduct(ctx, room.name, room.desc, room.price, room.capacity); err != nil {
				log.Printf("Failed to seed room %s: %v", room.name, err)
			} else {
				log.Printf("Seeded room: %s", room.name)
			}
		}
		log.Println("Demo rooms seeded successfully")
	}

	log.Println("Listening on port 8080...")
	log.Fatal(catalog.ListenGRPC(service, 8080))
}
