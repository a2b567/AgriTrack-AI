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
			if v.DoseUnit == "" {
				v.DoseUnit = updatedMed.Unit
			}
		}
	}

	err := s.repo.Create(v)
	if err != nil {
		return err
	}

	// Only log to Finance if an explicit cost > 0 was provided
	if v.Cost > 0 && s.financeRepo != nil {
		category := v.VaccineType
		if category == "" {
			category = "Medicine"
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

func (s *VaccinationService) GetVaccinationsByAnimalID(animalID uint) ([]domain.Vaccination, error) {
	return s.repo.GetByAnimalID(animalID)
}

func (s *VaccinationService) UpdateVaccination(id uint, input *domain.Vaccination) (*domain.Vaccination, error) {
	existing, err := s.repo.FindByID(id)
	if err != nil {
		return nil, err
	}

	// Reconcile medicine stock quantities if medicine or dose changed
	if s.medicineRepo != nil {
		oldMedID := uint(0)
		if existing.MedicineID != nil {
			oldMedID = *existing.MedicineID
		}
		newMedID := uint(0)
		if input.MedicineID != nil {
			newMedID = *input.MedicineID
		}

		oldDose := existing.Dose
		if oldDose <= 0 {
			oldDose = 1
		}
		newDose := input.Dose
		if newDose <= 0 {
			newDose = 1
		}

		if oldMedID == newMedID && newMedID > 0 {
			// Same medicine: adjust by difference (positive restores stock, negative deducts extra)
			diff := oldDose - newDose
			if diff != 0 {
				_, _ = s.medicineRepo.AdjustQuantity(newMedID, diff)
			}
		} else {
			// Different medicine: restore old stock and deduct from new stock
			if oldMedID > 0 {
				_, _ = s.medicineRepo.AdjustQuantity(oldMedID, oldDose)
			}
			if newMedID > 0 {
				if updatedMed, adjErr := s.medicineRepo.AdjustQuantity(newMedID, -newDose); adjErr == nil && updatedMed != nil {
					if input.VaccineName == "" {
						input.VaccineName = updatedMed.ItemName
					}
					if input.VaccineType == "" {
						input.VaccineType = updatedMed.Category
					}
					if input.DoseUnit == "" {
						input.DoseUnit = updatedMed.Unit
					}
				}
			}
		}
	}

	if input.AnimalID > 0 {
		existing.AnimalID = input.AnimalID
	}
	existing.MedicineID = input.MedicineID
	existing.Dose = input.Dose
	if existing.Dose <= 0 {
		existing.Dose = 1
	}
	existing.DoseUnit = input.DoseUnit
	if input.VaccineName != "" {
		existing.VaccineName = input.VaccineName
	}
	if input.VaccineType != "" {
		existing.VaccineType = input.VaccineType
	}
	if !input.DateGiven.IsZero() {
		existing.DateGiven = input.DateGiven
	}
	existing.NextDueDate = input.NextDueDate
	existing.Notes = input.Notes
	// Clear preloaded associations before Save so GORM updates foreign keys cleanly
	existing.Animal = nil
	existing.Medicine = nil

	if err := s.repo.Update(existing); err != nil {
		return nil, err
	}

	return s.repo.FindByID(id)
}

func (s *VaccinationService) DeleteVaccination(id uint) error {
	return s.repo.Delete(id)
}
