package service

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
	"strings"
	"time"

	"backend/internal/domain"
	"backend/internal/repository"
	"backend/pkg/utils"
)

var (
	ErrUserNotFound             = errors.New("Walang nakitang account na nakarehistro sa email na ito.")
	ErrGoogleEmailNotRegistered = errors.New("Hindi nakarehistro ang Google email na ito sa system.")
	ErrEmailAlreadyExists       = errors.New("Nakarehistro na ang email address na ito sa system.")
)

type AuthService interface {
	Register(user *domain.User, password string) error
	Login(email, password string) (string, *domain.User, error)
	LoginWithGoogle(email, firstName, lastName string) (string, *domain.User, error)
	RequestPasswordReset(email string) error
	ResetPassword(email, code, newPassword string) error
	ListUsers() ([]domain.User, error)
	DeleteUser(targetID, requesterID uint) error
	ChangePassword(userID uint, currentPassword, newPassword string) error
}

type authService struct {
	repo repository.UserRepository
}

func NewAuthService(repo repository.UserRepository) AuthService {
	return &authService{repo}
}

func (s *authService) Register(user *domain.User, password string) error {
	cleanEmail := strings.ToLower(strings.TrimSpace(user.Email))
	if cleanEmail == "" {
		return errors.New("email is required")
	}
	if existing, err := s.repo.FindByEmail(cleanEmail); err == nil && existing != nil {
		return ErrEmailAlreadyExists
	}

	hashedPassword, err := utils.HashPassword(password)
	if err != nil {
		return err
	}
	user.Email = cleanEmail
	user.FirstName = strings.TrimSpace(user.FirstName)
	user.LastName = strings.TrimSpace(user.LastName)
	user.PasswordHash = hashedPassword

	// Assign default role (Farm Worker) if not provided
	if user.RoleID == 0 {
		user.RoleID = 2
	}

	return s.repo.CreateUser(user)
}

func (s *authService) Login(email, password string) (string, *domain.User, error) {
	user, err := s.repo.FindByEmail(strings.TrimSpace(email))
	if err != nil {
		return "", nil, errors.New("invalid email or password")
	}

	if !utils.CheckPasswordHash(password, user.PasswordHash) {
		return "", nil, errors.New("invalid email or password")
	}

	token, err := utils.GenerateToken(user.ID, user.RoleID)
	if err != nil {
		return "", nil, err
	}

	return token, user, nil
}

func (s *authService) LoginWithGoogle(email, firstName, lastName string) (string, *domain.User, error) {
	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	if cleanEmail == "" {
		return "", nil, errors.New("google account did not provide an email address")
	}

	// Strictly require the Google email to already be registered in the system
	user, err := s.repo.FindByEmail(cleanEmail)
	if err != nil || user == nil {
		return "", nil, ErrGoogleEmailNotRegistered
	}

	token, err := utils.GenerateToken(user.ID, user.RoleID)
	if err != nil {
		return "", nil, err
	}

	return token, user, nil
}

func (s *authService) ListUsers() ([]domain.User, error) {
	return s.repo.GetAllUsers()
}

func (s *authService) DeleteUser(targetID, requesterID uint) error {
	if targetID == 0 {
		return errors.New("invalid user id")
	}
	if targetID == requesterID {
		return errors.New("hindi maaaring burahin ang sarili mong kasalukuyang naka-login na account")
	}
	users, err := s.repo.GetAllUsers()
	if err == nil && len(users) <= 1 {
		return errors.New("hindi maaaring burahin ang huling natitirang account sa system")
	}
	return s.repo.DeleteUser(targetID)
}

func (s *authService) ChangePassword(userID uint, currentPassword, newPassword string) error {
	if len(newPassword) < 6 {
		return errors.New("dapat ay hindi bababa sa 6 characters ang bagong password")
	}
	user, err := s.repo.FindByID(userID)
	if err != nil {
		return ErrUserNotFound
	}
	if !utils.CheckPasswordHash(currentPassword, user.PasswordHash) {
		return errors.New("mali ang kasalukuyang password na inilagay mo")
	}
	hashed, err := utils.HashPassword(newPassword)
	if err != nil {
		return errors.New("hindi ma-encrypt ang bagong password")
	}
	return s.repo.UpdatePasswordAndClearReset(user.ID, hashed)
}

func hashResetCode(email, code string) string {
	sum := sha256.Sum256([]byte(strings.ToLower(strings.TrimSpace(email)) + ":" + strings.TrimSpace(code)))
	return hex.EncodeToString(sum[:])
}

func generateSixDigitCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(900000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", n.Int64()+100000), nil
}

func (s *authService) RequestPasswordReset(email string) error {
	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	if cleanEmail == "" {
		return errors.New("pakilagay ang iyong email address")
	}

	user, err := s.repo.FindByEmail(cleanEmail)
	if err != nil {
		return ErrUserNotFound
	}

	code, err := generateSixDigitCode()
	if err != nil {
		return errors.New("hindi makabuo ng verification code")
	}

	codeHash := hashResetCode(user.Email, code)
	expiresAt := time.Now().Add(15 * time.Minute)

	if err := s.repo.SaveResetCode(user.ID, codeHash, expiresAt); err != nil {
		return errors.New("hindi mai-save ang password reset code")
	}

	if err := utils.SendPasswordResetEmail(user.Email, user.FirstName, code); err != nil {
		_ = s.repo.ClearResetCode(user.ID)
		return err
	}

	return nil
}

func (s *authService) ResetPassword(email, code, newPassword string) error {
	cleanEmail := strings.ToLower(strings.TrimSpace(email))
	cleanCode := strings.TrimSpace(code)

	if len(newPassword) < 6 {
		return errors.New("dapat ay hindi bababa sa 6 characters ang bagong password")
	}

	user, err := s.repo.FindByEmail(cleanEmail)
	if err != nil {
		return ErrUserNotFound
	}

	if user.ResetCodeHash == "" || user.ResetCodeExpiresAt == nil {
		return errors.New("walang aktibong verification code para sa account na ito. Humiling muna ng bagong code")
	}

	if time.Now().After(*user.ResetCodeExpiresAt) {
		_ = s.repo.ClearResetCode(user.ID)
		return errors.New("nag-expire na ang 6-digit verification code. Humiling muna ng bagong code")
	}

	if user.ResetAttempts >= 5 {
		_ = s.repo.ClearResetCode(user.ID)
		return errors.New("lumampas na sa 5 maling pagsubok. Humiling muna ng bagong verification code")
	}

	expectedHash := hashResetCode(user.Email, cleanCode)
	if subtle.ConstantTimeCompare([]byte(expectedHash), []byte(user.ResetCodeHash)) != 1 {
		_ = s.repo.IncrementResetAttempts(user.ID)
		return errors.New("mali ang inilagay na 6-digit verification code. Pakisubukang muli")
	}

	hashedPassword, err := utils.HashPassword(newPassword)
	if err != nil {
		return errors.New("hindi ma-encrypt ang bagong password")
	}

	return s.repo.UpdatePasswordAndClearReset(user.ID, hashedPassword)
}
