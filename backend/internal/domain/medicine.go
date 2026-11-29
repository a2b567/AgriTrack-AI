package domain

import (
	"time"

	"gorm.io/gorm"
)

type MedicineStock struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	ItemName    string         `gorm:"not null" json:"item_name"`
	Category    string         `gorm:"index;not null" json:"category"`
	Quantity    float64        `gorm:"not null;default:0" json:"quantity"`
	Unit        string         `gorm:"default:'units'" json:"unit"`
	MinStock    float64        `gorm:"default:5" json:"min_stock"`
	CostPerUnit float64        `gorm:"default:0" json:"cost_per_unit"`
	Supplier    string         `json:"supplier"`
	BatchNumber string         `json:"batch_number"`
	ExpiryDate  *time.Time     `json:"expiry_date"`
	Location     string         `json:"location"`
	Notes        string         `json:"notes"`
	DosageAmount float64        `gorm:"default:0" json:"dosage_amount"`
	DosageWeight float64        `gorm:"default:0" json:"dosage_weight"`
	DosageUnit   string         `gorm:"default:'ml'" json:"dosage_unit"`
	CreatedAt    time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}
