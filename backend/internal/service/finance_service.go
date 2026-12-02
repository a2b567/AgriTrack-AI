package service

import (
	"backend/internal/domain"
	"backend/internal/repository"
)

type FinanceService struct {
	repo *repository.FinanceRepository
}

func NewFinanceService(repo *repository.FinanceRepository) *FinanceService {
	return &FinanceService{repo: repo}
}

func (s *FinanceService) CreateRecord(f *domain.Finance) error {
	return s.repo.Create(f)
}

func (s *FinanceService) GetAllRecords() ([]domain.Finance, error) {
	return s.repo.GetAll()
}

func (s *FinanceService) UpdateRecord(id uint, input *domain.Finance) (*domain.Finance, error) {
	existing, err := s.repo.FindByID(id)
	if err != nil {
		return nil, err
	}

	if input.Type != "" {
		existing.Type = input.Type
	}
	if input.Category != "" {
		existing.Category = input.Category
	}
	existing.Amount = input.Amount
	existing.Description = input.Description
	if !input.Date.IsZero() {
		existing.Date = input.Date
	}

	if err := s.repo.Update(existing); err != nil {
		return nil, err
	}
	return existing, nil
}

func (s *FinanceService) DeleteRecord(id uint) error {
	return s.repo.Delete(id)
}
