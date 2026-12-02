package repository

import (
	"backend/internal/domain"
	"gorm.io/gorm"
)

type AnalyticsRepository struct {
	db *gorm.DB
}

func NewAnalyticsRepository(db *gorm.DB) *AnalyticsRepository {
	return &AnalyticsRepository{db: db}
}

func (r *AnalyticsRepository) GetDashboardStats() (*domain.DashboardStats, error) {
	var stats domain.DashboardStats

	// Ensure any livestock marked as Pregnant has a synced confirmed breeding cycle
	_ = SyncPregnantLivestock(r.db)

	// Count Total Livestock (excluding soft-deleted)
	r.db.Model(&domain.Livestock{}).Where("deleted_at IS NULL").Count(&stats.TotalLivestock)

	// Count Vaccinations
	r.db.Model(&domain.Vaccination{}).Where("deleted_at IS NULL").Count(&stats.TotalVaccinations)

	// Count Active Pregnancies:
	// Count distinct female animals that are pregnant (health_status or breeding_status)
	// OR have an active pending/confirmed breeding cycle without actual_birth_date.
	var activePregnancies int64
	r.db.Model(&domain.Livestock{}).
		Where("deleted_at IS NULL AND health_status NOT IN ('Sold', 'Deceased', 'Dead')").
		Where("(LOWER(health_status) LIKE '%pregnant%' OR LOWER(breeding_status) LIKE '%pregnant%' OR id IN (SELECT female_animal_id FROM breeding_records WHERE LOWER(pregnancy_status) IN ('pending', 'confirmed') AND actual_birth_date IS NULL AND deleted_at IS NULL))").
		Count(&activePregnancies)
	stats.ActivePregnancies = activePregnancies

	// Sum Feed Cost (from Finance Feed expenses or FeedRecords, whichever is larger)
	var feedRecCost float64
	r.db.Model(&domain.FeedRecord{}).Select("COALESCE(SUM(cost), 0)").Scan(&feedRecCost)
	var financeFeedCost float64
	r.db.Model(&domain.Finance{}).
		Where("type = ? AND (LOWER(category) LIKE '%feed%' OR LOWER(category) LIKE '%pakain%')", "Expense").
		Select("COALESCE(SUM(amount), 0)").Scan(&financeFeedCost)
	if financeFeedCost > feedRecCost {
		stats.TotalFeedCost = financeFeedCost
	} else {
		stats.TotalFeedCost = feedRecCost
	}

	// Sum Total Expenses (Finance Expenses)
	r.db.Model(&domain.Finance{}).Where("type = ?", "Expense").Select("COALESCE(SUM(amount), 0)").Scan(&stats.TotalExpenses)

	// Expense Breakdown
	r.db.Model(&domain.Finance{}).Where("type = ?", "Expense").Select("category as category, COALESCE(SUM(amount), 0) as amount").Group("category").Scan(&stats.ExpenseBreakdown)

	// Health Status Breakdown
	r.db.Model(&domain.Livestock{}).Where("deleted_at IS NULL").Select("health_status as status, count(id) as count").Group("health_status").Scan(&stats.HealthStatusData)

	// Species Breakdown
	r.db.Model(&domain.Livestock{}).Where("deleted_at IS NULL").Select("species as species, count(id) as count").Group("species").Scan(&stats.SpeciesData)

	return &stats, nil
}
