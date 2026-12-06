package repository

import (
	"time"

	"backend/internal/domain"
	"gorm.io/gorm"
)

type UserRepository interface {
	CreateUser(user *domain.User) error
	FindByEmail(email string) (*domain.User, error)
	FindByID(id uint) (*domain.User, error)
	GetAllUsers() ([]domain.User, error)
	DeleteUser(id uint) error
	SaveResetCode(userID uint, codeHash string, expiresAt time.Time) error
	IncrementResetAttempts(userID uint) error
	ClearResetCode(userID uint) error
	UpdatePasswordAndClearReset(userID uint, newPasswordHash string) error
}

type userRepository struct {
	db *gorm.DB
}

func NewUserRepository(db *gorm.DB) UserRepository {
	return &userRepository{db}
}

func (r *userRepository) CreateUser(user *domain.User) error {
	return r.db.Create(user).Error
}

func (r *userRepository) FindByEmail(email string) (*domain.User, error) {
	var user domain.User
	err := r.db.Preload("Role").Where("LOWER(email) = LOWER(?)", email).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *userRepository) FindByID(id uint) (*domain.User, error) {
	var user domain.User
	err := r.db.Preload("Role").First(&user, id).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

func (r *userRepository) GetAllUsers() ([]domain.User, error) {
	var users []domain.User
	err := r.db.Preload("Role").Order("id ASC").Find(&users).Error
	return users, err
}

func (r *userRepository) DeleteUser(id uint) error {
	return r.db.Unscoped().Delete(&domain.User{}, id).Error
}

func (r *userRepository) SaveResetCode(userID uint, codeHash string, expiresAt time.Time) error {
	return r.db.Model(&domain.User{}).Where("id = ?", userID).Updates(map[string]interface{}{
		"reset_code_hash":       codeHash,
		"reset_code_expires_at": expiresAt,
		"reset_attempts":        0,
	}).Error
}

func (r *userRepository) IncrementResetAttempts(userID uint) error {
	return r.db.Model(&domain.User{}).Where("id = ?", userID).
		UpdateColumn("reset_attempts", gorm.Expr("COALESCE(reset_attempts, 0) + 1")).Error
}

func (r *userRepository) ClearResetCode(userID uint) error {
	return r.db.Model(&domain.User{}).Where("id = ?", userID).Updates(map[string]interface{}{
		"reset_code_hash":       "",
		"reset_code_expires_at": nil,
		"reset_attempts":        0,
	}).Error
}

func (r *userRepository) UpdatePasswordAndClearReset(userID uint, newPasswordHash string) error {
	return r.db.Model(&domain.User{}).Where("id = ?", userID).Updates(map[string]interface{}{
		"password_hash":         newPasswordHash,
		"reset_code_hash":       "",
		"reset_code_expires_at": nil,
		"reset_attempts":        0,
	}).Error
}
