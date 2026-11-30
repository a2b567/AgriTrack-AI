package repository

import (
	"strings"
	"time"

	"backend/internal/domain"
	"gorm.io/gorm"
)

type BreedingRepository struct {
	db *gorm.DB
}

func NewBreedingRepository(db *gorm.DB) *BreedingRepository {
	return &BreedingRepository{db: db}
}

// GetSpeciesGestationDays returns average gestation period in days for given species
func GetSpeciesGestationDays(species string) int {
	switch strings.ToLower(strings.TrimSpace(species)) {
	case "goat", "kambing":
		return 150
	case "sheep", "tupa":
		return 147
	case "cattle", "cow", "baka":
		return 283
	case "carabao", "kalabaw", "water buffalo":
		return 310
	case "swine", "pig", "baboy":
		return 114
	case "horse", "kabayo":
		return 336
	default:
		return 150
	}
}

// SyncPregnantLivestock ensures every animal marked as Pregnant in livestock table
// has an active confirmed breeding record so they appear in Breeding and Dashboard counts.
func SyncPregnantLivestock(db *gorm.DB) error {
	var pregnantAnimals []domain.Livestock
	err := db.Where("deleted_at IS NULL").
		Where("(LOWER(health_status) LIKE '%pregnant%' OR LOWER(breeding_status) LIKE '%pregnant%')").
		Where("health_status NOT IN ('Sold', 'Deceased', 'Dead')").
		Find(&pregnantAnimals).Error
	if err != nil {
		return err
	}

	now := time.Now()
	for _, animal := range pregnantAnimals {
		var activeCount int64
		db.Model(&domain.BreedingRecord{}).
			Where("female_animal_id = ? AND deleted_at IS NULL AND actual_birth_date IS NULL AND LOWER(pregnancy_status) IN ('pending', 'confirmed')", animal.ID).
			Count(&activeCount)

		if activeCount == 0 {
			gestDays := GetSpeciesGestationDays(animal.Species)
			breedingDate := now.AddDate(0, 0, -30)
			expectedBirth := breedingDate.AddDate(0, 0, gestDays)

			record := domain.BreedingRecord{
				FemaleAnimalID:    animal.ID,
				BreedingDate:      breedingDate,
				PregnancyStatus:   "Confirmed",
				ExpectedBirthDate: &expectedBirth,
				Notes:             "Awtomatikong naitalang Buntis mula sa Livestock list",
				CreatedAt:         now,
				UpdatedAt:         now,
			}
			_ = db.Create(&record)
		}
	}
	return nil
}

func (r *BreedingRepository) Create(b *domain.BreedingRecord) error {
	err := r.db.Create(b).Error
	if err == nil && (strings.EqualFold(b.PregnancyStatus, "Confirmed") || strings.EqualFold(b.PregnancyStatus, "Pregnant")) {
		r.db.Model(&domain.Livestock{}).Where("id = ?", b.FemaleAnimalID).Updates(map[string]interface{}{
			"health_status":   "Pregnant",
			"breeding_status": "Pregnant",
		})
	}
	return err
}

func (r *BreedingRepository) GetAll() ([]domain.BreedingRecord, error) {
	_ = SyncPregnantLivestock(r.db)
	var records []domain.BreedingRecord
	err := r.db.Preload("Female").Preload("Male").Order("breeding_date DESC, created_at DESC").Find(&records).Error
	return records, err
}

func (r *BreedingRepository) Update(b *domain.BreedingRecord) error {
	err := r.db.Save(b).Error
	if err == nil {
		if strings.EqualFold(b.PregnancyStatus, "Confirmed") || strings.EqualFold(b.PregnancyStatus, "Pregnant") {
			r.db.Model(&domain.Livestock{}).Where("id = ?", b.FemaleAnimalID).Updates(map[string]interface{}{
				"health_status":   "Pregnant",
				"breeding_status": "Pregnant",
			})
		} else if strings.EqualFold(b.PregnancyStatus, "Delivered") {
			r.db.Model(&domain.Livestock{}).Where("id = ?", b.FemaleAnimalID).Updates(map[string]interface{}{
				"health_status":   "Nagpapasuso",
				"breeding_status": "Nagpapasuso",
			})
		} else if strings.EqualFold(b.PregnancyStatus, "Failed") {
			r.db.Model(&domain.Livestock{}).Where("id = ?", b.FemaleAnimalID).Updates(map[string]interface{}{
				"health_status":   "Healthy",
				"breeding_status": "Open",
			})
		}
	}
	return err
}

func (r *BreedingRepository) Delete(id uint) error {
	var record domain.BreedingRecord
	if err := r.db.First(&record, id).Error; err == nil {
		var otherActive int64
		r.db.Model(&domain.BreedingRecord{}).
			Where("female_animal_id = ? AND id != ? AND deleted_at IS NULL AND actual_birth_date IS NULL AND LOWER(pregnancy_status) IN ('confirmed', 'pregnant')", record.FemaleAnimalID, id).
			Count(&otherActive)
		if otherActive == 0 {
			r.db.Model(&domain.Livestock{}).
				Where("id = ? AND LOWER(health_status) = 'pregnant'", record.FemaleAnimalID).
				Updates(map[string]interface{}{
					"health_status":   "Healthy",
					"breeding_status": "Open",
				})
		}
	}
	return r.db.Unscoped().Delete(&domain.BreedingRecord{}, id).Error
}
