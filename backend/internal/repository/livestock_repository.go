package repository

import (
	"strings"
	"time"

	"backend/internal/domain"
	"gorm.io/gorm"
)

type LivestockRepository interface {
	Create(livestock *domain.Livestock) error
	FindAll() ([]domain.Livestock, error)
	FindByID(id uint) (*domain.Livestock, error)
	FindByRFID(rfid string) (*domain.Livestock, error)
	Update(livestock *domain.Livestock) error
	Delete(id uint) error
}

type livestockRepository struct {
	db *gorm.DB
}

func NewLivestockRepository(db *gorm.DB) LivestockRepository {
	return &livestockRepository{db}
}

func (r *livestockRepository) Create(livestock *domain.Livestock) error {
	if strings.Contains(strings.ToLower(livestock.HealthStatus), "pregnant") {
		livestock.BreedingStatus = "Pregnant"
	}
	err := r.db.Create(livestock).Error
	if err == nil && (strings.Contains(strings.ToLower(livestock.HealthStatus), "pregnant") || strings.Contains(strings.ToLower(livestock.BreedingStatus), "pregnant")) {
		_ = SyncPregnantLivestock(r.db)
	}
	return err
}

func (r *livestockRepository) FindAll() ([]domain.Livestock, error) {
	var livestock []domain.Livestock
	err := r.db.Where("deleted_at IS NULL").Order("created_at DESC").Find(&livestock).Error
	return livestock, err
}

func (r *livestockRepository) FindByID(id uint) (*domain.Livestock, error) {
	var livestock domain.Livestock
	err := r.db.Where("deleted_at IS NULL").First(&livestock, id).Error
	if err != nil {
		return nil, err
	}
	return &livestock, nil
}

func (r *livestockRepository) FindByRFID(rfid string) (*domain.Livestock, error) {
	var livestock domain.Livestock
	clean := strings.TrimSpace(rfid)
	err := r.db.Where("deleted_at IS NULL").
		Where("LOWER(TRIM(rf_id_number)) = LOWER(?) OR LOWER(TRIM(animal_code)) = LOWER(?) OR LOWER(TRIM(barcode_number)) = LOWER(?)", clean, clean, clean).
		First(&livestock).Error
	if err != nil {
		return nil, err
	}
	return &livestock, nil
}

func (r *livestockRepository) Update(livestock *domain.Livestock) error {
	isPregnant := strings.Contains(strings.ToLower(livestock.HealthStatus), "pregnant") ||
		strings.Contains(strings.ToLower(livestock.BreedingStatus), "pregnant")

	if strings.Contains(strings.ToLower(livestock.HealthStatus), "pregnant") {
		livestock.BreedingStatus = "Pregnant"
	}

	err := r.db.Save(livestock).Error
	if err == nil {
		if isPregnant {
			_ = SyncPregnantLivestock(r.db)
		} else {
			statusLower := strings.ToLower(livestock.HealthStatus)
			now := time.Now()
			if statusLower == "sold" || statusLower == "deceased" || statusLower == "dead" || statusLower == "namatay" {
				r.db.Model(&domain.BreedingRecord{}).
					Where("female_animal_id = ? AND deleted_at IS NULL AND actual_birth_date IS NULL", livestock.ID).
					Updates(map[string]interface{}{
						"pregnancy_status": "Failed",
						"updated_at":       now,
					})
			} else if statusLower == "nagpapasuso" {
				r.db.Model(&domain.BreedingRecord{}).
					Where("female_animal_id = ? AND deleted_at IS NULL AND actual_birth_date IS NULL AND LOWER(pregnancy_status) IN ('confirmed', 'pregnant')", livestock.ID).
					Updates(map[string]interface{}{
						"pregnancy_status":  "Delivered",
						"actual_birth_date": &now,
						"updated_at":        now,
					})
			}
		}
	}
	return err
}

func (r *livestockRepository) Delete(id uint) error {
	// Also mark any active breeding cycles as Failed or delete them
	r.db.Model(&domain.BreedingRecord{}).
		Where("female_animal_id = ? AND deleted_at IS NULL AND actual_birth_date IS NULL", id).
		Updates(map[string]interface{}{
			"pregnancy_status": "Failed",
			"updated_at":       time.Now(),
		})
	return r.db.Unscoped().Delete(&domain.Livestock{}, id).Error
}
