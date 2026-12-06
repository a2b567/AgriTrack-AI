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

var ErrUserNotFound = errors.New("Walang nakitang account na nakarehistro sa email na ito.")

type AuthService interface {
	Register(user *domain.User, password string) error
	Login(email, password string) (string, *domain.User, error)
	LoginWithGoogle(email, firstName, lastName string) (string, *domain.User, error)
	RequestPasswordReset(email string) error
	ResetPassword(email, code, newPassword string) error
}

type authService struct {
	repo repository.UserRepository
}

func NewAuthService(repo repository.UserRepository) AuthService {
	return &authService{repo}
}

func (s *authService) Register(user *domain.User, password string) error {
	hashedPassword, err := utils.HashPassword(password)
	if err != nil {
		return err
	}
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

	user, err := s.repo.FindByEmail(cleanEmail)
	if err != nil {
		// Auto-provision user account on first Google sign-in
		randomBytes := make([]byte, 24)
		_, _ = rand.Read(randomBytes)
		randomSecret := hex.EncodeToString(randomBytes)
		hashedPassword, hashErr := utils.HashPassword(randomSecret)
		if hashErr != nil {
			return "", nil, hashErr
		}

		fName := strings.TrimSpace(firstName)
		if fName == "" {
			fName = strings.Split(cleanEmail, "@")[0]
		}
		lName := strings.TrimSpace(lastName)

		newUser := &domain.User{
			FirstName:    fName,
			LastName:     lName,
			Email:        cleanEmail,
			PasswordHash: hashedPassword,
			RoleID:       2, // Default FarmWorker role
		}
		if createErr := s.repo.CreateUser(newUser); createErr != nil {
			return "", nil, createErr
		}
		user = newUser
	}

	token, err := utils.GenerateToken(user.ID, user.RoleID)
	if err != nil {
		return "", nil, err
	}

	return token, user, nil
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
