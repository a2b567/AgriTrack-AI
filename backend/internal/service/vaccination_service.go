package service

import (
	"backend/internal/domain"
	"backend/internal/repository"
)

type VaccinationService struct {
	repo         *repository.VaccinationRepository
	financeRepo  *repository.FinanceRepository
	medicineRepo *repository.MedicineRepository
}

func NewVaccinationService(repo *repository.VaccinationRepository, financeRepo *repository.FinanceRepository, medicineRepo *repository.MedicineRepository) *VaccinationService {
	return &VaccinationService{repo: repo, financeRepo: financeRepo, medicineRepo: medicineRepo}
}

func (s *VaccinationService) CreateVaccination(v *domain.Vaccination) error {
	// If linked to a MedicineStock, automatically deduct administered dose
	if v.MedicineID != nil && *v.MedicineID > 0 && s.medicineRepo != nil {
		dose := v.Dose
		if dose <= 0 {
			dose = 1
		}
		// Deduct stock from inventory
		if updatedMed, err := s.medicineRepo.AdjustQuantity(*v.MedicineID, -dose); err == nil && updatedMed != nil {
			if v.VaccineName == "" {
				v.VaccineName = updatedMed.ItemName
			}
			if v.VaccineType == "" {
				v.VaccineType = updatedMed.Category
			}
			if v.Cost <= 0 && updatedMed.CostPerUnit > 0 {
				v.Cost = updatedMed.CostPerUnit * dose
			}
			if v.DoseUnit == "" {
				v.DoseUnit = updatedMed.Unit
			}
		}
	}

	err := s.repo.Create(v)
	if err != nil {
		return err
	}

	if v.Cost > 0 {
		category := v.VaccineType
		if category == "" {
			category = "Medical"
		}
		financeRecord := &domain.Finance{
			Type:        "Expense",
			Category:    category,
			Amount:      v.Cost,
			Description: v.VaccineName + " treatment",
			Date:        v.DateGiven,
		}
		_ = s.financeRepo.Create(financeRecord)
	}

	return nil
}

func (s *VaccinationService) GetAllVaccinations() ([]domain.Vaccination, error) {
	return s.repo.GetAll()
}

func (s *VaccinationService) DeleteVaccination(id uint) error {
	return s.repo.Delete(id)
}
