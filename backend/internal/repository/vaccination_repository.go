package repository

import (
	"backend/internal/domain"
	"gorm.io/gorm"
)

type VaccinationRepository struct {
	db *gorm.DB
}

func NewVaccinationRepository(db *gorm.DB) *VaccinationRepository {
	return &VaccinationRepository{db: db}
}

func (r *VaccinationRepository) Create(v *domain.Vaccination) error {
	return r.db.Create(v).Error
}

func (r *VaccinationRepository) GetAll() ([]domain.Vaccination, error) {
	var vaccinations []domain.Vaccination
	err := r.db.Preload("Animal").Preload("Medicine").Order("date_given DESC, created_at DESC").Find(&vaccinations).Error
	return vaccinations, err
}

func (r *VaccinationRepository) GetByAnimalID(animalID uint) ([]domain.Vaccination, error) {
	var vaccinations []domain.Vaccination
	err := r.db.Preload("Animal").Preload("Medicine").
		Where("animal_id = ?", animalID).
		Order("date_given DESC, created_at DESC").
		Find(&vaccinations).Error
	return vaccinations, err
}

func (r *VaccinationRepository) FindByID(id uint) (*domain.Vaccination, error) {
	var v domain.Vaccination
	err := r.db.Preload("Animal").Preload("Medicine").First(&v, id).Error
	if err != nil {
		return nil, err
	}
	return &v, nil
}

func (r *VaccinationRepository) Update(v *domain.Vaccination) error {
	return r.db.Save(v).Error
}

func (r *VaccinationRepository) Delete(id uint) error {
	return r.db.Delete(&domain.Vaccination{}, id).Error
}
