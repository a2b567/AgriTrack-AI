package repository

import (
	"fmt"
	"strings"
	"sync"
	"time"

	"backend/internal/domain"
	"gorm.io/gorm"
)

var (
	lastAlertSync time.Time
	alertSyncMu   sync.Mutex
)

type NotificationRepository struct {
	db *gorm.DB
}

func NewNotificationRepository(db *gorm.DB) *NotificationRepository {
	return &NotificationRepository{db: db}
}

func (r *NotificationRepository) Create(n *domain.Notification) error {
	return r.db.Create(n).Error
}

func (r *NotificationRepository) GetAllUnread() ([]domain.Notification, error) {
	var notifications []domain.Notification
	err := r.db.Where("is_read = ?", false).Order("created_at desc").Find(&notifications).Error
	return notifications, err
}

func (r *NotificationRepository) MarkAsRead(id uint) error {
	return r.db.Model(&domain.Notification{}).Where("id = ?", id).Update("is_read", true).Error
}

func (r *NotificationRepository) MarkAllAsRead() error {
	return r.db.Model(&domain.Notification{}).Where("is_read = ?", false).Update("is_read", true).Error
}

// SyncAutomatedAlerts runs real-time checks across medicines, breeding, and livestock.
// Throttled to at most once every 3 minutes, and uses batch in-memory checks to avoid N+1 queries.
func (r *NotificationRepository) SyncAutomatedAlerts() error {
	alertSyncMu.Lock()
	if time.Since(lastAlertSync) < 3*time.Minute {
		alertSyncMu.Unlock()
		return nil
	}
	lastAlertSync = time.Now()
	alertSyncMu.Unlock()

	now := time.Now()

	// 1. Fetch unread or recent titles in 1 fast query to do all duplicate checks in-memory
	var existingTitles []string
	r.db.Model(&domain.Notification{}).
		Where("is_read = false OR created_at > ?", now.Add(-24*time.Hour)).
		Pluck("title", &existingTitles)

	existingMap := make(map[string]bool, len(existingTitles))
	for _, t := range existingTitles {
		existingMap[t] = true
	}

	var newNotifs []domain.Notification
	ensureNotif := func(title, message string) {
		if existingMap[title] {
			return
		}
		existingMap[title] = true
		newNotifs = append(newNotifs, domain.Notification{
			Title:     title,
			Message:   message,
			IsRead:    false,
			CreatedAt: now,
		})
	}

	// 2. Check Medicine Stocks
	var medicines []domain.MedicineStock
	if err := r.db.Where("deleted_at IS NULL").Find(&medicines).Error; err == nil {
		var restockedNames []string
		for _, med := range medicines {
			minStock := med.MinStock
			if minStock <= 0 {
				minStock = 5
			}

			if med.Quantity <= 0 {
				ensureNotif(
					"🚨 Out of Stock: "+med.ItemName,
					fmt.Sprintf("Wala nang natitirang stock ang gamot na %s (%s). Agad na mag-restock upang may magamit sa panggagamot.", med.ItemName, med.Category),
				)
			} else if med.Quantity <= minStock {
				ensureNotif(
					"⚠️ Paubos na ang Gamot: "+med.ItemName,
					fmt.Sprintf("Ang gamot na %s (%s) ay may natitirang %.1f %s na lamang (Minimum Stock: %.1f %s). Mag-restock na bago tuluyang maubusan.", med.ItemName, med.Category, med.Quantity, med.Unit, minStock, med.Unit),
				)
			} else {
				restockedNames = append(restockedNames, med.ItemName)
			}

			// Expiry checks
			if med.ExpiryDate != nil {
				exp := *med.ExpiryDate
				if exp.Before(now) {
					ensureNotif(
						"🚨 Expired na ang Gamot: "+med.ItemName,
						fmt.Sprintf("Nag-expire na noong %s ang batch %s ng gamot na %s (%s). Huwag nang iturok o ipainom sa mga alagang hayop para sa kanilang kaligtasan.", exp.Format("Jan 02, 2006"), med.BatchNumber, med.ItemName, med.Category),
					)
				} else if exp.Before(now.AddDate(0, 0, 30)) {
					daysLeft := int(exp.Sub(now).Hours() / 24)
					if daysLeft <= 0 {
						daysLeft = 1
					}
					ensureNotif(
						fmt.Sprintf("⏳ Malapit nang Ma-expire: %s", med.ItemName),
						fmt.Sprintf("Ang batch %s ng gamot na %s ay mag-eexpire sa darating na %s (%d araw na lamang ang natitira). Gamitin agad o i-check ang shelf life.", med.BatchNumber, med.ItemName, exp.Format("Jan 02, 2006"), daysLeft),
					)
				}
			}
		}

		if len(restockedNames) > 0 {
			// Fast batch auto-resolve of restocked medicines in one query
			var patterns []string
			for _, name := range restockedNames {
				patterns = append(patterns, "%Paubos na ang Gamot: "+name+"%", "%Out of Stock: "+name+"%")
			}
			r.db.Model(&domain.Notification{}).
				Where("is_read = false AND (title LIKE ?)", patterns[0]).
				Update("is_read", true)
		}
	}

	// 3. Check Breeding Records
	var breedings []domain.BreedingRecord
	if err := r.db.Preload("Female").Where("deleted_at IS NULL AND actual_birth_date IS NULL").Find(&breedings).Error; err == nil {
		for _, b := range breedings {
			femaleCode := "Female Animal"
			species := "Livestock"
			if b.Female != nil {
				if b.Female.AnimalCode != "" {
					femaleCode = b.Female.AnimalCode
				}
				if b.Female.Species != "" {
					species = b.Female.Species
				}
			}

			if b.ExpectedBirthDate != nil {
				expBirth := *b.ExpectedBirthDate
				diffHours := expBirth.Sub(now).Hours()
				diffDays := int(diffHours / 24)

				if diffHours < 0 {
					ensureNotif(
						fmt.Sprintf("🚨 Overdue sa Panganganak: %s (%s)", femaleCode, species),
						fmt.Sprintf("Lampas na sa inaasahang araw ng panganganak (%s) si %s (%s). Bantayan nang maigi sa kural at suriin kung nangangailangan ng tulong ng beterinaryo.", expBirth.Format("Jan 02, 2006"), femaleCode, species),
					)
				} else if diffDays <= 7 {
					ensureNotif(
						fmt.Sprintf("🔔 Manganganak na: %s (%s)", femaleCode, species),
						fmt.Sprintf("Inaasahang manganganak si %s (%s) sa darating na %s (%d araw na lang). Ihanda na ang malinis na kural, tuyong sapin, at mga gamit pampaanak.", femaleCode, species, expBirth.Format("Jan 02, 2006"), diffDays),
					)
				} else if diffDays <= 14 {
					ensureNotif(
						fmt.Sprintf("⏳ Paalala: Manganganak si %s (%s)", femaleCode, species),
						fmt.Sprintf("May %d araw na lamang bago ang inaasahang panganganak ni %s (%s, Petsa: %s). Siguraduhing maayos ang nutrisyon at ihanda ang maternity pen.", diffDays, femaleCode, species, expBirth.Format("Jan 02, 2006")),
					)
				}
			}

			if strings.EqualFold(b.PregnancyStatus, "Pending") && now.Sub(b.BreedingDate).Hours() > 24*21 {
				ensureNotif(
					fmt.Sprintf("📋 Pregnancy Check: %s (%s)", femaleCode, species),
					fmt.Sprintf("Nalipasan na ng mahigit 21 araw mula noong pinalahian si %s (%s, Petsa: %s). Suriin kung nagbuntis (Confirmed) o bumalik sa init upang maitala ang tamang status.", femaleCode, species, b.BreedingDate.Format("Jan 02, 2006")),
				)
			}
		}
	}

	// 4. Check Livestock Status: Ready for Breeding / Pregnant without active record
	var livestocks []domain.Livestock
	if err := r.db.Where("deleted_at IS NULL").Find(&livestocks).Error; err == nil {
		// Fetch all female animal IDs with active breeding records in ONE query
		var activeFemaleIDs []uint
		r.db.Model(&domain.BreedingRecord{}).
			Where("deleted_at IS NULL AND actual_birth_date IS NULL").
			Pluck("female_animal_id", &activeFemaleIDs)
		activeFemaleMap := make(map[uint]bool, len(activeFemaleIDs))
		for _, fid := range activeFemaleIDs {
			activeFemaleMap[fid] = true
		}

		for _, a := range livestocks {
			statusLower := strings.ToLower(strings.TrimSpace(a.BreedingStatus))
			healthLower := strings.ToLower(strings.TrimSpace(a.HealthStatus))

			if strings.Contains(statusLower, "for breeding") || strings.Contains(healthLower, "for breeding") {
				ensureNotif(
					fmt.Sprintf("🐄 Ready for Breeding: %s (%s)", a.AnimalCode, a.Species),
					fmt.Sprintf("Ang %s na si %s (%s, Kasarian: %s, Timbang: %.1f kg) ay nakatala bilang 'For Breeding'. Maaari nang i-schedule para sa pagpapalahi o artificial insemination.", a.Species, a.AnimalCode, a.Breed, a.Gender, a.Weight),
				)
			}

			if strings.Contains(statusLower, "pregnant") || strings.Contains(healthLower, "pregnant") {
				if !activeFemaleMap[a.ID] {
					ensureNotif(
						fmt.Sprintf("🤰 Buntis na Hayop: %s (%s)", a.AnimalCode, a.Species),
						fmt.Sprintf("Nakatala si %s (%s) bilang Pregnant. Siguraduhing maayos ang nutrisyon, iwasan ang labis na stress, at i-log sa Breeding Cycles upang ma-monitor ang panganganak.", a.AnimalCode, a.Species),
					)
				}
			}
		}
	}

	// 5. Check Vaccinations
	var vaccinations []domain.Vaccination
	if err := r.db.Preload("Animal").Where("deleted_at IS NULL AND next_due_date IS NOT NULL").Find(&vaccinations).Error; err == nil {
		for _, v := range vaccinations {
			if v.NextDueDate != nil {
				animalCode := "Livestock"
				species := "Hayop"
				if v.Animal != nil {
					if v.Animal.AnimalCode != "" {
						animalCode = v.Animal.AnimalCode
					}
					if v.Animal.Species != "" {
						species = v.Animal.Species
					}
				}
				nextDue := *v.NextDueDate
				diffDays := int(nextDue.Sub(now).Hours() / 24)

				if now.After(nextDue) {
					ensureNotif(
						fmt.Sprintf("💉 Overdue na Bakuna: %s (%s)", animalCode, v.VaccineName),
						fmt.Sprintf("Ang bakunang %s para kay %s (%s) ay dapat naibigay noong %s. Agad na mag-schedule ng pagtuturok upang mapanatili ang kalusugan.", v.VaccineName, animalCode, species, nextDue.Format("Jan 02, 2006")),
					)
				} else if diffDays <= 7 && diffDays >= 0 {
					ensureNotif(
						fmt.Sprintf("🔔 Paparating na Bakuna: %s (%s)", animalCode, v.VaccineName),
						fmt.Sprintf("Nakatakda ang susunod na bakunang %s para kay %s (%s) sa darating na %s (%d araw na lang). Ihanda ang gamot mula sa Medicine Stock.", v.VaccineName, animalCode, species, nextDue.Format("Jan 02, 2006"), diffDays),
					)
				}
			}
		}
	}

	// 6. Batch Insert All New Notifications in ONE fast query
	if len(newNotifs) > 0 {
		_ = r.db.CreateInBatches(newNotifs, 50).Error
	}

	return nil
}
