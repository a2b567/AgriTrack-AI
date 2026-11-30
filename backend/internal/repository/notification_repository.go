package repository

import (
	"fmt"
	"strings"
	"time"

	"backend/internal/domain"
	"gorm.io/gorm"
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

func (r *NotificationRepository) ensureNotification(title, message string) {
	var count int64
	// Don't add duplicate unread notification with identical title
	r.db.Model(&domain.Notification{}).
		Where("title = ? AND is_read = false", title).
		Count(&count)
	if count > 0 {
		return
	}

	// If marked as read within the last 24 hours, don't spam the user immediately
	r.db.Model(&domain.Notification{}).
		Where("title = ? AND is_read = true AND created_at > ?", title, time.Now().Add(-24*time.Hour)).
		Count(&count)
	if count > 0 {
		return
	}

	notif := domain.Notification{
		Title:     title,
		Message:   message,
		IsRead:    false,
		CreatedAt: time.Now(),
	}
	_ = r.db.Create(&notif)
}

// SyncAutomatedAlerts runs real-time checks across medicines, breeding, and livestock
func (r *NotificationRepository) SyncAutomatedAlerts() error {
	now := time.Now()

	// 1. Check Medicine Stocks: Paubos na gamot (Low stock), Out of stock, Expired, and Expiring soon
	var medicines []domain.MedicineStock
	if err := r.db.Where("deleted_at IS NULL").Find(&medicines).Error; err == nil {
		for _, med := range medicines {
			minStock := med.MinStock
			if minStock <= 0 {
				minStock = 5
			}

			if med.Quantity <= 0 {
				r.ensureNotification(
					"🚨 Out of Stock: "+med.ItemName,
					fmt.Sprintf("Wala nang natitirang stock ang gamot na %s (%s). Agad na mag-restock upang may magamit sa panggagamot.", med.ItemName, med.Category),
				)
			} else if med.Quantity <= minStock {
				r.ensureNotification(
					"⚠️ Paubos na ang Gamot: "+med.ItemName,
					fmt.Sprintf("Ang gamot na %s (%s) ay may natitirang %.1f %s na lamang (Minimum Stock: %.1f %s). Mag-restock na bago tuluyang maubusan.", med.ItemName, med.Category, med.Quantity, med.Unit, minStock, med.Unit),
				)
			} else {
				// Auto-resolve: if medicine has been restocked, mark old low stock alerts as read
				r.db.Model(&domain.Notification{}).
					Where("(title LIKE ? OR title LIKE ?) AND is_read = false", "%Paubos na ang Gamot: "+med.ItemName+"%", "%Out of Stock: "+med.ItemName+"%").
					Update("is_read", true)
			}

			// Expiry checks
			if med.ExpiryDate != nil {
				exp := *med.ExpiryDate
				if exp.Before(now) {
					r.ensureNotification(
						"🚨 Expired na ang Gamot: "+med.ItemName,
						fmt.Sprintf("Nag-expire na noong %s ang batch %s ng gamot na %s (%s). Huwag nang iturok o ipainom sa mga alagang hayop para sa kanilang kaligtasan.", exp.Format("Jan 02, 2006"), med.BatchNumber, med.ItemName, med.Category),
					)
				} else if exp.Before(now.AddDate(0, 0, 30)) {
					daysLeft := int(exp.Sub(now).Hours() / 24)
					if daysLeft <= 0 {
						daysLeft = 1
					}
					r.ensureNotification(
						fmt.Sprintf("⏳ Malapit nang Ma-expire: %s", med.ItemName),
						fmt.Sprintf("Ang batch %s ng gamot na %s ay mag-eexpire sa darating na %s (%d araw na lamang ang natitira). Gamitin agad o i-check ang shelf life.", med.BatchNumber, med.ItemName, exp.Format("Jan 02, 2006"), daysLeft),
					)
				}
			}
		}
	}

	// 2. Check Breeding Records: Manganganak na (Calving / Kidding / Due soon), Overdue births, and Pregnancy checks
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
					// Overdue birth
					r.ensureNotification(
						fmt.Sprintf("🚨 Overdue sa Panganganak: %s (%s)", femaleCode, species),
						fmt.Sprintf("Lampas na sa inaasahang araw ng panganganak (%s) si %s (%s). Bantayan nang maigi sa kural at suriin kung nangangailangan ng tulong ng beterinaryo.", expBirth.Format("Jan 02, 2006"), femaleCode, species),
					)
				} else if diffDays <= 7 {
					// Due in 7 days or less
					r.ensureNotification(
						fmt.Sprintf("🔔 Manganganak na: %s (%s)", femaleCode, species),
						fmt.Sprintf("Inaasahang manganganak si %s (%s) sa darating na %s (%d araw na lang). Ihanda na ang malinis na kural, tuyong sapin, at mga gamit pampaanak.", femaleCode, species, expBirth.Format("Jan 02, 2006"), diffDays),
					)
				} else if diffDays <= 14 {
					// Due in 14 days
					r.ensureNotification(
						fmt.Sprintf("⏳ Paalala: Manganganak si %s (%s)", femaleCode, species),
						fmt.Sprintf("May %d araw na lamang bago ang inaasahang panganganak ni %s (%s, Petsa: %s). Siguraduhing maayos ang nutrisyon at ihanda ang maternity pen.", diffDays, femaleCode, species, expBirth.Format("Jan 02, 2006")),
					)
				}
			}

			// Pregnancy check if status is still pending after 21 days
			if strings.EqualFold(b.PregnancyStatus, "Pending") && now.Sub(b.BreedingDate).Hours() > 24*21 {
				r.ensureNotification(
					fmt.Sprintf("📋 Pregnancy Check: %s (%s)", femaleCode, species),
					fmt.Sprintf("Nalipasan na ng mahigit 21 araw mula noong pinalahian si %s (%s, Petsa: %s). Suriin kung nagbuntis (Confirmed) o bumalik sa init upang maitala ang tamang status.", femaleCode, species, b.BreedingDate.Format("Jan 02, 2006")),
				)
			}
		}
	}

	// 3. Check Livestock Status: Ready for Breeding (For breeding / Barako), Pregnant without record
	var livestocks []domain.Livestock
	if err := r.db.Where("deleted_at IS NULL").Find(&livestocks).Error; err == nil {
		for _, a := range livestocks {
			statusLower := strings.ToLower(strings.TrimSpace(a.BreedingStatus))
			healthLower := strings.ToLower(strings.TrimSpace(a.HealthStatus))

			if strings.Contains(statusLower, "for breeding") || strings.Contains(healthLower, "for breeding") {
				r.ensureNotification(
					fmt.Sprintf("🐄 Ready for Breeding: %s (%s)", a.AnimalCode, a.Species),
					fmt.Sprintf("Ang %s na si %s (%s, Kasarian: %s, Timbang: %.1f kg) ay nakatala bilang 'For Breeding'. Maaari nang i-schedule para sa pagpapalahi o artificial insemination.", a.Species, a.AnimalCode, a.Breed, a.Gender, a.Weight),
				)
			}

			if strings.Contains(statusLower, "pregnant") || strings.Contains(healthLower, "pregnant") {
				var bCount int64
				r.db.Model(&domain.BreedingRecord{}).
					Where("female_animal_id = ? AND deleted_at IS NULL AND actual_birth_date IS NULL", a.ID).
					Count(&bCount)
				if bCount == 0 {
					r.ensureNotification(
						fmt.Sprintf("🤰 Buntis na Hayop: %s (%s)", a.AnimalCode, a.Species),
						fmt.Sprintf("Nakatala si %s (%s) bilang Pregnant. Siguraduhing maayos ang nutrisyon, iwasan ang labis na stress, at i-log sa Breeding Cycles upang ma-monitor ang panganganak.", a.AnimalCode, a.Species),
					)
				}
			}
		}
	}

	// 4. Check Vaccinations: Overdue & Upcoming vaccinations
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
					r.ensureNotification(
						fmt.Sprintf("💉 Overdue na Bakuna: %s (%s)", animalCode, v.VaccineName),
						fmt.Sprintf("Ang bakunang %s para kay %s (%s) ay dapat naibigay noong %s. Agad na mag-schedule ng pagtuturok upang mapanatili ang kalusugan.", v.VaccineName, animalCode, species, nextDue.Format("Jan 02, 2006")),
					)
				} else if diffDays <= 7 && diffDays >= 0 {
					r.ensureNotification(
						fmt.Sprintf("🔔 Paparating na Bakuna: %s (%s)", animalCode, v.VaccineName),
						fmt.Sprintf("Nakatakda ang susunod na bakunang %s para kay %s (%s) sa darating na %s (%d araw na lang). Ihanda ang gamot mula sa Medicine Stock.", v.VaccineName, animalCode, species, nextDue.Format("Jan 02, 2006"), diffDays),
					)
				}
			}
		}
	}

	return nil
}
