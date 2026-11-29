package service

import (
	"backend/internal/domain"
	"backend/internal/repository"
	"errors"
	"strings"
)

type MedicineService struct {
	repo *repository.MedicineRepository
}

func NewMedicineService(repo *repository.MedicineRepository) *MedicineService {
	return &MedicineService{repo: repo}
}

func (s *MedicineService) Create(m *domain.MedicineStock) error {
	m.ItemName = strings.TrimSpace(m.ItemName)
	if m.ItemName == "" {
		return errors.New("medicine item name is required")
	}
	m.Category = strings.TrimSpace(m.Category)
	if m.Category == "" {
		m.Category = "General Supplies"
	}
	if m.Unit == "" {
		m.Unit = "bottles"
	}
	return s.repo.Create(m)
}

func (s *MedicineService) GetAll() ([]domain.MedicineStock, error) {
	return s.repo.GetAll()
}

func (s *MedicineService) GetByID(id uint) (*domain.MedicineStock, error) {
	return s.repo.GetByID(id)
}

func (s *MedicineService) GetByCategory(category string) ([]domain.MedicineStock, error) {
	return s.repo.GetByCategory(category)
}

func (s *MedicineService) Update(m *domain.MedicineStock) error {
	m.ItemName = strings.TrimSpace(m.ItemName)
	if m.ItemName == "" {
		return errors.New("medicine item name is required")
	}
	return s.repo.Update(m)
}

func (s *MedicineService) Delete(id uint) error {
	return s.repo.Delete(id)
}

func (s *MedicineService) AdjustStock(id uint, delta float64) (*domain.MedicineStock, error) {
	return s.repo.AdjustQuantity(id, delta)
}
