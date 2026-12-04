package service

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"strings"

	"backend/internal/domain"
	"backend/internal/repository"
	"backend/pkg/utils"
)

type AuthService interface {
	Register(user *domain.User, password string) error
	Login(email, password string) (string, *domain.User, error)
	LoginWithGoogle(email, firstName, lastName string) (string, *domain.User, error)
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
