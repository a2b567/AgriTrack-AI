package configs

import (
	"fmt"
	"log"
	"os"
	"strings"
	"sync"
	"time"

	"backend/internal/domain"
	"backend/internal/repository"
	"backend/pkg/utils"

	"github.com/glebarez/sqlite"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

var (
	DB   *gorm.DB
	dbMu sync.Mutex
)

func fallbackSQLite() (*gorm.DB, error) {
	dbPath := os.Getenv("DB_PATH")
	if dbPath == "" {
		dbPath = "agritrack.db" // local development fallback
	}
	return gorm.Open(sqlite.Open(dbPath), &gorm.Config{})
}

func SeedDefaultRoles(db *gorm.DB) error {
	roles := []domain.Role{
		{ID: 1, Name: "SuperAdmin", Description: "Full administrative access"},
		{ID: 2, Name: "FarmWorker", Description: "Standard farm operations access"},
	}
	for _, role := range roles {
		var existing domain.Role
		if err := db.Where("id = ? OR name = ?", role.ID, role.Name).First(&existing).Error; err == nil {
			continue
		}
		if err := db.Create(&role).Error; err != nil {
			return err
		}
	}
	return nil
}

func SeedDefaultUsers(db *gorm.DB) error {
	if err := SeedDefaultRoles(db); err != nil {
		return err
	}

	var workerRole domain.Role
	workerRoleID := uint(2)
	if err := db.Where("name = ?", "FarmWorker").First(&workerRole).Error; err == nil {
		workerRoleID = workerRole.ID
	}

	var adminRole domain.Role
	adminRoleID := uint(1)
	if err := db.Where("name = ?", "SuperAdmin").First(&adminRole).Error; err == nil {
		adminRoleID = adminRole.ID
	}

	defaultAccounts := []struct {
		FirstName string
		LastName  string
		Email     string
		Password  string
		RoleID    uint
	}{
		{
			FirstName: "Farmer",
			LastName:  "Demo",
			Email:     "farmer@agritrack.ai",
			Password:  "Password123",
			RoleID:    workerRoleID,
		},
		{
			FirstName: "AgriTrack",
			LastName:  "Admin",
			Email:     "agritrackai@gmail.com",
			Password:  "12231998agritrack",
			RoleID:    adminRoleID,
		},
	}

	for _, acc := range defaultAccounts {
		var count int64
		if err := db.Model(&domain.User{}).Where("LOWER(email) = LOWER(?)", acc.Email).Count(&count).Error; err == nil && count > 0 {
			continue
		}
		hashedPassword, err := utils.HashPassword(acc.Password)
		if err != nil {
			return err
		}
		u := &domain.User{
			FirstName:    acc.FirstName,
			LastName:     acc.LastName,
			Email:        acc.Email,
			PasswordHash: hashedPassword,
			RoleID:       acc.RoleID,
		}
		if err := db.Create(u).Error; err != nil {
			return err
		}
	}

	return nil
}

func SeedDefaultMedicines(db *gorm.DB) error {
	exp1 := time.Now().AddDate(1, 4, 0)
	exp2 := time.Now().AddDate(0, 11, 0)
	exp3 := time.Now().AddDate(2, 0, 0)
	exp4 := time.Now().AddDate(1, 1, 0)
	exp5 := time.Now().AddDate(0, 8, 0)
	exp6 := time.Now().AddDate(1, 6, 0)

	medicines := []domain.MedicineStock{
		{
			ItemName:     "Oxytetracycline 20% LA (Pang-Kambing at Baka)",
			Category:     "Antibiotics",
			Quantity:     15,
			Unit:         "vials (100ml)",
			MinStock:     5,
			CostPerUnit:  0,
			Supplier:     "Zoetis Animal Health",
			BatchNumber:  "OXY-2026-08",
			ExpiryDate:   &exp1,
			Location:     "Medicine Cabinet A",
			DosageAmount: 0.5,
			DosageWeight: 10,
			DosageUnit:   "ml",
			Notes:        "[DOSE: 0.5ml/10kg] Long-acting antibiotic para sa ubo, sipon, at impeksyon sa kambing at baka. Dosis: 0.5 ml kada 10 kg.",
		},
		{
			ItemName:     "Ivermectin 1% Injectable (Purga sa Bulate at Galis)",
			Category:     "Dewormers (Purga)",
			Quantity:     20,
			Unit:         "vials (50ml)",
			MinStock:     5,
			CostPerUnit:  0,
			Supplier:     "Univet Agri",
			BatchNumber:  "IVM-2026-12",
			ExpiryDate:   &exp3,
			Location:     "Medicine Cabinet A",
			DosageAmount: 0.5,
			DosageWeight: 10,
			DosageUnit:   "ml",
			Notes:        "[DOSE: 0.5ml/10kg] Pang-purga sa gastrointestinal worms, garapata, at galis ng kambing. Dosis: 0.5 ml bawat 10 kg.",
		},
		{
			ItemName:     "Oxytetracycline 20% LA (Terramycin)",
			Category:     "Antibiotics",
			Quantity:     15,
			Unit:         "vials (100ml)",
			MinStock:     5,
			CostPerUnit:  0,
			Supplier:     "Zoetis Animal Health",
			BatchNumber:  "OXY-2026-08",
			ExpiryDate:   &exp1,
			Location:     "Medicine Cabinet A",
			DosageAmount: 0.5,
			DosageWeight: 10,
			DosageUnit:   "ml",
			Notes:        "[DOSE: 0.5ml/10kg] Broad-spectrum long-acting antibiotic para sa respiratory and systemic infections. Dosis: 0.5 ml kada 10 kg.",
		},
		{
			ItemName:     "Pen-Strep (Penicillin + Streptomycin)",
			Category:     "Antibiotics",
			Quantity:     8,
			Unit:         "vials (100ml)",
			MinStock:     4,
			CostPerUnit:  0,
			Supplier:     "Univet Agri",
			BatchNumber:  "PNS-2026-11",
			ExpiryDate:   &exp2,
			Location:     "Clinic Refrigerator",
			DosageAmount: 1.0,
			DosageWeight: 10,
			DosageUnit:   "ml",
			Notes:        "[DOSE: 1ml/10kg] Treatment for bacterial enteritis, mastitis, and wound infections. Dosis: 1 ml kada 10 kg.",
		},
		{
			ItemName:    "Hemorrhagic Septicemia Vaccine (HS)",
			Category:    "Vaccines",
			Quantity:    25,
			Unit:        "doses (50ml)",
			MinStock:    10,
			CostPerUnit: 850,
			Supplier:    "Bureau of Animal Industry",
			BatchNumber: "HSV-2026-03",
			ExpiryDate:  &exp3,
			Location:    "Clinic Refrigerator",
			Notes:       "Mandatory annual vaccination for cattle and water buffalo",
		},
		{
			ItemName:    "Clostridial 8-Way (Blackleg Vaccine)",
			Category:    "Vaccines",
			Quantity:    12,
			Unit:        "doses (100ml)",
			MinStock:    5,
			CostPerUnit: 1200,
			Supplier:    "Boehringer Ingelheim",
			BatchNumber: "CLO-2026-09",
			ExpiryDate:  &exp1,
			Location:    "Clinic Refrigerator",
			Notes:       "Protects against Blackleg, malignant edema, and enterotoxemia",
		},
		{
			ItemName:    "Vitamin B-Complex + Iron Injection",
			Category:    "Vitamins & Supplements",
			Quantity:    20,
			Unit:        "vials (100ml)",
			MinStock:    5,
			CostPerUnit: 390,
			Supplier:    "Belman Agri",
			BatchNumber: "VBC-2026-05",
			ExpiryDate:  &exp3,
			Location:    "Medicine Cabinet B",
			Notes:       "Appetite stimulant, recovery from illness and anemia prevention",
		},
		{
			ItemName:    "Calcium Borogluconate 25%",
			Category:    "Vitamins & Supplements",
			Quantity:    6,
			Unit:        "bottles (500ml)",
			MinStock:    3,
			CostPerUnit: 520,
			Supplier:    "Progressive Vet",
			BatchNumber: "CAL-2026-02",
			ExpiryDate:  &exp4,
			Location:    "Medicine Cabinet B",
			Notes:       "Emergency treatment for milk fever and hypocalcemia in pregnant/lactating ruminants",
		},
		{
			ItemName:    "Ivermectin 1% Injectable",
			Category:    "Dewormers (Purga)",
			Quantity:    14,
			Unit:        "vials (50ml)",
			MinStock:    4,
			CostPerUnit: 650,
			Supplier:    "Merial Animal Health",
			BatchNumber: "IVM-2026-12",
			ExpiryDate:  &exp3,
			Location:    "Medicine Cabinet A",
			Notes:       "Broad spectrum parasite control for gastrointestinal worms and mange/ticks",
		},
		{
			ItemName:    "Albendazole 10% Oral Suspension",
			Category:    "Dewormers (Purga)",
			Quantity:    5,
			Unit:        "liters (1L)",
			MinStock:    2,
			CostPerUnit: 950,
			Supplier:    "Univet Agri",
			BatchNumber: "ALB-2026-07",
			ExpiryDate:  &exp4,
			Location:    "Storage Shelf 1",
			Notes:       "Oral dewormer against liver flukes and roundworms",
		},
		{
			ItemName:    "Flunixin Meglumine (Banamine)",
			Category:    "Anti-inflammatory & Pain",
			Quantity:    7,
			Unit:        "vials (50ml)",
			MinStock:    3,
			CostPerUnit: 780,
			Supplier:    "Zoetis Animal Health",
			BatchNumber: "FNX-2026-04",
			ExpiryDate:  &exp5,
			Location:    "Medicine Cabinet A",
			Notes:       "Potent non-steroidal anti-inflammatory for acute fever and visceral pain",
		},
		{
			ItemName:    "Povidone Iodine 10% Antiseptic Solution",
			Category:    "Wound Care & Antiseptics",
			Quantity:    10,
			Unit:        "gallons (1gal)",
			MinStock:    2,
			CostPerUnit: 480,
			Supplier:    "PhilPharma Supply",
			BatchNumber: "PVI-2026-01",
			ExpiryDate:  &exp6,
			Location:    "Storage Shelf 2",
			Notes:       "Navel dipping for newborns, surgical scrub, and wound disinfection",
		},
		{
			ItemName:    "Antibacterial Topical Wound Spray",
			Category:    "Wound Care & Antiseptics",
			Quantity:    18,
			Unit:        "spray cans (400ml)",
			MinStock:    5,
			CostPerUnit: 320,
			Supplier:    "AgriPro Vet",
			BatchNumber: "WSP-2026-06",
			ExpiryDate:  &exp6,
			Location:    "Treatment Area Shelf",
			Notes:       "Fly repellent and antiseptic barrier for cuts, castrations, and dehorning",
		},
		{
			ItemName:    "Disposable Syringes with Needle (10ml, 18G)",
			Category:    "General Supplies",
			Quantity:    150,
			Unit:        "pcs",
			MinStock:    50,
			CostPerUnit: 12,
			Supplier:    "Terumo Med",
			BatchNumber: "SYR-2026-20",
			Location:    "Storage Cabinet C",
			Notes:       "Sterile single-use veterinary syringes",
		},
	}

	for _, m := range medicines {
		var existing domain.MedicineStock
		if err := db.Where("item_name = ?", m.ItemName).First(&existing).Error; err == nil {
			if existing.DosageWeight == 0 && m.DosageWeight > 0 {
				db.Model(&existing).Updates(map[string]interface{}{
					"dosage_amount": m.DosageAmount,
					"dosage_weight": m.DosageWeight,
					"dosage_unit":   m.DosageUnit,
					"notes":         m.Notes,
				})
			}
			continue
		}
		_ = db.Create(&m)
	}
	return nil
}

func resolvePostgresDSN() string {
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		databaseURL = os.Getenv("POSTGRES_URL")
	}
	if databaseURL == "" {
		databaseURL = os.Getenv("DIRECT_URL")
	}
	if databaseURL != "" {
		// Use port 6543 (Supabase Transaction Pooler) to avoid EMAXCONNSESSION max client limits in serverless
		if strings.Contains(databaseURL, "supabase.com:5432") || strings.Contains(databaseURL, "supabase.co:5432") {
			databaseURL = strings.Replace(databaseURL, ":5432", ":6543", 1)
		}
		if !strings.Contains(databaseURL, "default_query_exec_mode") {
			if strings.Contains(databaseURL, "?") {
				databaseURL += "&default_query_exec_mode=simple_protocol"
			} else {
				databaseURL += "?default_query_exec_mode=simple_protocol"
			}
		}
		return databaseURL
	}

	host := os.Getenv("DB_HOST")
	if host == "" {
		return ""
	}
	user := os.Getenv("DB_USER")
	password := os.Getenv("DB_PASSWORD")
	dbname := os.Getenv("DB_NAME")
	port := os.Getenv("DB_PORT")
	if (port == "5432" || port == "") && (strings.Contains(host, "pooler.supabase.com") || strings.Contains(host, "supabase.com") || strings.Contains(host, "supabase.co")) {
		port = "6543"
	}
	sslmode := os.Getenv("DB_SSLMODE")
	if sslmode == "" {
		if strings.Contains(host, "supabase") {
			sslmode = "require"
		} else {
			sslmode = "disable"
		}
	}
	return fmt.Sprintf("host=%s user=%s password=%s dbname=%s port=%s sslmode=%s default_query_exec_mode=simple_protocol TimeZone=Asia/Shanghai",
		host, user, password, dbname, port, sslmode)
}

func InitDatabase() error {
	dsn := resolvePostgresDSN()

	var database *gorm.DB
	var err error
	usingPostgres := false
	if dsn != "" {
		database, err = gorm.Open(postgres.New(postgres.Config{
			DSN:                  dsn,
			PreferSimpleProtocol: true,
		}), &gorm.Config{})
		if err == nil {
			usingPostgres = true
		}
	} else {
		err = fmt.Errorf("no PostgreSQL connection string configured")
	}

	if err != nil {
		if os.Getenv("VERCEL") != "" {
			return fmt.Errorf("postgresql connection failed in Vercel environment: %w", err)
		}
		log.Println("PostgreSQL connection failed, falling back to SQLite for testing...")
		database, err = fallbackSQLite()
		if err != nil {
			return fmt.Errorf("failed to connect to database: %w", err)
		}
	}

	if sqlDB, err := database.DB(); err == nil {
		sqlDB.SetMaxOpenConns(10)
		sqlDB.SetMaxIdleConns(4)
		sqlDB.SetConnMaxLifetime(5 * time.Minute)
	}

	shouldMigrate := !usingPostgres || os.Getenv("RUN_MIGRATIONS") == "true"
	if usingPostgres && !shouldMigrate {
		var tableCount int64
		checkErr := database.Raw(`
			SELECT count(*) FROM information_schema.tables
			WHERE table_schema = CURRENT_SCHEMA()
			AND table_type = 'BASE TABLE'
			AND table_name IN (
				'roles','permissions','role_permissions','users','livestocks','rf_id_tags',
				'health_records','vaccinations','breeding_records','feed_records',
				'finances','weight_records','notifications','rf_id_activities',
				'medicine_stocks'
			)
		`).Scan(&tableCount).Error
		if checkErr != nil || tableCount < 15 {
			shouldMigrate = true
		}
	}

	if shouldMigrate {
		err = database.AutoMigrate(
			&domain.Role{},
			&domain.Permission{},
			&domain.User{},
			&domain.Livestock{},
			&domain.RFIDTag{},
			&domain.HealthRecord{},
			&domain.Vaccination{},
			&domain.BreedingRecord{},
			&domain.FeedRecord{},
			&domain.Finance{},
			&domain.WeightRecord{},
			&domain.Notification{},
			&domain.RFIDActivity{},
			&domain.MedicineStock{},
		)
		if err != nil {
			return fmt.Errorf("failed to migrate database: %w", err)
		}
	}

	// Ensure dosage columns exist on medicine_stocks table and password reset columns exist on users table
	_ = database.Exec(`
		ALTER TABLE medicine_stocks ADD COLUMN IF NOT EXISTS dosage_amount NUMERIC DEFAULT 0;
		ALTER TABLE medicine_stocks ADD COLUMN IF NOT EXISTS dosage_weight NUMERIC DEFAULT 0;
		ALTER TABLE medicine_stocks ADD COLUMN IF NOT EXISTS dosage_unit VARCHAR(50) DEFAULT 'ml';
		ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_code_hash VARCHAR(255) DEFAULT '';
		ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_code_expires_at TIMESTAMPTZ;
		ALTER TABLE users ADD COLUMN IF NOT EXISTS reset_attempts INTEGER DEFAULT 0;
	`).Error

	DB = database
	if err := SeedDefaultUsers(database); err != nil {
		return fmt.Errorf("failed to seed default users: %w", err)
	}
	if err := SeedDefaultMedicines(database); err != nil {
		log.Printf("Warning: failed to seed default medicines: %v", err)
	}
	if err := repository.SyncPregnantLivestock(database); err != nil {
		log.Printf("Warning: failed to sync pregnant livestock breeding cycles: %v", err)
	}
	log.Println("Database connection established and migrated successfully")
	return nil
}

func EnsureDatabase() error {
	if DB != nil {
		return nil
	}
	dbMu.Lock()
	defer dbMu.Unlock()
	if DB != nil {
		return nil
	}
	return InitDatabase()
}

func ConnectDatabase() {
	if err := InitDatabase(); err != nil {
		log.Fatal(err)
	}
}
