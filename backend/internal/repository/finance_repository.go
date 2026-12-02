package repository

import (
	"backend/internal/domain"
	"gorm.io/gorm"
)

type FinanceRepository struct {
	db *gorm.DB
}

func NewFinanceRepository(db *gorm.DB) *FinanceRepository {
	return &FinanceRepository{db: db}
}

func (r *FinanceRepository) Create(f *domain.Finance) error {
	return r.db.Create(f).Error
}

func (r *FinanceRepository) GetAll() ([]domain.Finance, error) {
	var records []domain.Finance
	err := r.db.Order("date desc, id desc").Find(&records).Error
	return records, err
}

func (r *FinanceRepository) FindByID(id uint) (*domain.Finance, error) {
	var f domain.Finance
	err := r.db.First(&f, id).Error
	if err != nil {
		return nil, err
	}
	return &f, nil
}

func (r *FinanceRepository) Update(f *domain.Finance) error {
	return r.db.Save(f).Error
}

func (r *FinanceRepository) Delete(id uint) error {
	return r.db.Delete(&domain.Finance{}, id).Error
}
