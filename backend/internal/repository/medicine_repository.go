package repository

import (
	"backend/internal/domain"
	"gorm.io/gorm"
)

type MedicineRepository struct {
	db *gorm.DB
}

func NewMedicineRepository(db *gorm.DB) *MedicineRepository {
	return &MedicineRepository{db: db}
}

func (r *MedicineRepository) Create(m *domain.MedicineStock) error {
	return r.db.Create(m).Error
}

func (r *MedicineRepository) GetAll() ([]domain.MedicineStock, error) {
	var records []domain.MedicineStock
	err := r.db.Order("category ASC, item_name ASC").Find(&records).Error
	return records, err
}

func (r *MedicineRepository) GetByID(id uint) (*domain.MedicineStock, error) {
	var m domain.MedicineStock
	err := r.db.First(&m, id).Error
	if err != nil {
		return nil, err
	}
	return &m, nil
}

func (r *MedicineRepository) GetByCategory(category string) ([]domain.MedicineStock, error) {
	var records []domain.MedicineStock
	err := r.db.Where("category = ?", category).Order("item_name ASC").Find(&records).Error
	return records, err
}

func (r *MedicineRepository) Update(m *domain.MedicineStock) error {
	return r.db.Save(m).Error
}

func (r *MedicineRepository) Delete(id uint) error {
	return r.db.Delete(&domain.MedicineStock{}, id).Error
}

func (r *MedicineRepository) AdjustQuantity(id uint, delta float64) (*domain.MedicineStock, error) {
	var m domain.MedicineStock
	if err := r.db.First(&m, id).Error; err != nil {
		return nil, err
	}
	newQty := m.Quantity + delta
	if newQty < 0 {
		newQty = 0
	}
	m.Quantity = newQty
	if err := r.db.Save(&m).Error; err != nil {
		return nil, err
	}
	return &m, nil
}
