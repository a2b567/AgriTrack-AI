package handler

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"backend/internal/domain"
	"backend/internal/service"
	"backend/pkg/utils"
	"github.com/gin-gonic/gin"
)

const (
	// Official Google reCAPTCHA v2 Checkbox test keys (used only when no production keys are configured)
	googleRecaptchaV2TestSiteKey   = "6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI"
	googleRecaptchaV2TestSecretKey = "6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe"
)

type AuthHandler struct {
	authService service.AuthService
}

func NewAuthHandler(authService service.AuthService) *AuthHandler {
	return &AuthHandler{authService}
}

type RegisterRequest struct {
	FirstName string `json:"first_name" binding:"required"`
	LastName  string `json:"last_name" binding:"required"`
	Email     string `json:"email" binding:"required,email"`
	Password  string `json:"password" binding:"required,min=6"`
	RoleID    uint   `json:"role_id"`
}

type LoginRequest struct {
	Email          string `json:"email" binding:"required,email"`
	Password       string `json:"password" binding:"required"`
	RecaptchaToken string `json:"recaptcha_token"`
}

type GoogleLoginRequest struct {
	AccessToken     string `json:"access_token"`
	IDToken         string `json:"id_token"`
	FirebaseIDToken string `json:"firebase_id_token"`
	RecaptchaToken  string `json:"recaptcha_token"`
}

type firebasePublicConfig struct {
	APIKey     string `json:"api_key"`
	AuthDomain string `json:"auth_domain"`
	ProjectID  string `json:"project_id"`
	AppID      string `json:"app_id"`
}

func getGoogleClientID() string {
	if id := strings.TrimSpace(os.Getenv("GOOGLE_CLIENT_ID")); id != "" {
		return id
	}
	return strings.TrimSpace(os.Getenv("VITE_GOOGLE_CLIENT_ID"))
}

func getFirebaseConfig() firebasePublicConfig {
	readEnv := func(primary, fallback string) string {
		if v := strings.TrimSpace(os.Getenv(primary)); v != "" {
			return v
		}
		return strings.TrimSpace(os.Getenv(fallback))
	}
	return firebasePublicConfig{
		APIKey:     readEnv("FIREBASE_API_KEY", "VITE_FIREBASE_API_KEY"),
		AuthDomain: readEnv("FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_AUTH_DOMAIN"),
		ProjectID:  readEnv("FIREBASE_PROJECT_ID", "VITE_FIREBASE_PROJECT_ID"),
		AppID:      readEnv("FIREBASE_APP_ID", "VITE_FIREBASE_APP_ID"),
	}
}

func getRecaptchaKeys() (siteKey string, secretKey string, isTestKey bool) {
	siteKey = strings.TrimSpace(os.Getenv("RECAPTCHA_SITE_KEY"))
	if siteKey == "" {
		siteKey = strings.TrimSpace(os.Getenv("VITE_RECAPTCHA_SITE_KEY"))
	}
	secretKey = strings.TrimSpace(os.Getenv("RECAPTCHA_SECRET_KEY"))

	if siteKey == "" && secretKey == "" {
		return googleRecaptchaV2TestSiteKey, googleRecaptchaV2TestSecretKey, true
	}
	if siteKey == "" {
		siteKey = googleRecaptchaV2TestSiteKey
		isTestKey = true
	}
	if secretKey == "" && siteKey == googleRecaptchaV2TestSiteKey {
		secretKey = googleRecaptchaV2TestSecretKey
		isTestKey = true
	}
	return siteKey, secretKey, isTestKey
}

type recaptchaVerifyResponse struct {
	Success    bool     `json:"success"`
	ErrorCodes []string `json:"error-codes"`
}

func verifyRecaptchaV2(token, remoteIP string) error {
	cleanToken := strings.TrimSpace(token)
	if cleanToken == "" {
		return errors.New("Pakikumpleto ang reCAPTCHA v2 verification bago mag-login.")
	}

	_, secretKey, _ := getRecaptchaKeys()
	if secretKey == "" {
		return errors.New("reCAPTCHA secret key is not configured on the server")
	}

	form := url.Values{}
	form.Set("secret", secretKey)
	form.Set("response", cleanToken)
	if remoteIP != "" {
		form.Set("remoteip", remoteIP)
	}

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.PostForm("https://www.google.com/recaptcha/api/siteverify", form)
	if err != nil {
		return fmt.Errorf("failed to contact Google reCAPTCHA service: %w", err)
	}
	defer resp.Body.Close()

	var result recaptchaVerifyResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return errors.New("invalid response from Google reCAPTCHA service")
	}
	if !result.Success {
		return errors.New("reCAPTCHA verification failed or expired. Please try again.")
	}
	return nil
}

// GetAuthConfig exposes public client IDs and site keys to the frontend at runtime
func (h *AuthHandler) GetAuthConfig(c *gin.Context) {
	googleClientID := getGoogleClientID()
	fb := getFirebaseConfig()
	firebaseEnabled := fb.APIKey != "" && fb.AuthDomain != "" && fb.ProjectID != ""
	siteKey, _, isTestKey := getRecaptchaKeys()
	smtpCfg := utils.GetSMTPConfig()

	c.JSON(http.StatusOK, gin.H{
		"google_client_id":      googleClientID,
		"google_enabled":        googleClientID != "" || firebaseEnabled,
		"firebase_enabled":      firebaseEnabled,
		"firebase_config":       fb,
		"recaptcha_site_key":    siteKey,
		"recaptcha_is_test_key": isTestKey,
		"smtp_enabled":          smtpCfg.User != "" && smtpCfg.Pass != "",
	})
}

func (h *AuthHandler) Register(c *gin.Context) {
	var req RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	user := &domain.User{
		FirstName: req.FirstName,
		LastName:  req.LastName,
		Email:     req.Email,
		RoleID:    req.RoleID,
	}

	if err := h.authService.Register(user, req.Password); err != nil {
		if errors.Is(err, service.ErrEmailAlreadyExists) {
			c.JSON(http.StatusConflict, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Hindi mai-register ang account: " + err.Error()})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message": "Matagumpay na na-register ang bagong account sa system!",
		"user": gin.H{
			"id":         user.ID,
			"first_name": user.FirstName,
			"last_name":  user.LastName,
			"email":      user.Email,
			"role_id":    user.RoleID,
		},
	})
}

func (h *AuthHandler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := verifyRecaptchaV2(req.RecaptchaToken, c.ClientIP()); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	token, user, err := h.authService.Login(req.Email, req.Password)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"token": token,
		"user": gin.H{
			"id":         user.ID,
			"first_name": user.FirstName,
			"last_name":  user.LastName,
			"email":      user.Email,
			"role_id":    user.RoleID,
		},
	})
}

type googleUserInfo struct {
	Sub           string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified any    `json:"email_verified"`
	Name          string `json:"name"`
	GivenName     string `json:"given_name"`
	FamilyName    string `json:"family_name"`
	Picture       string `json:"picture"`
	Aud           string `json:"aud"`
}

func isEmailVerified(v any) bool {
	switch val := v.(type) {
	case bool:
		return val
	case string:
		return strings.EqualFold(val, "true")
	default:
		return false
	}
}

func verifyFirebaseGoogleToken(client *http.Client, firebaseIDToken string) (*googleUserInfo, error) {
	fb := getFirebaseConfig()
	if fb.APIKey == "" {
		return nil, errors.New("Firebase authentication is not configured on the server")
	}

	payload, err := json.Marshal(map[string]string{
		"idToken": strings.TrimSpace(firebaseIDToken),
	})
	if err != nil {
		return nil, errors.New("failed to encode Firebase token request")
	}

	endpoint := "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + url.QueryEscape(fb.APIKey)
	resp, err := client.Post(endpoint, "application/json", bytes.NewReader(payload))
	if err != nil {
		return nil, errors.New("failed to verify Google sign-in token with Firebase")
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, errors.New("invalid or expired Google sign-in session. Please try again.")
	}

	var lookup struct {
		Users []struct {
			LocalID          string `json:"localId"`
			Email            string `json:"email"`
			EmailVerified    bool   `json:"emailVerified"`
			DisplayName      string `json:"displayName"`
			PhotoURL         string `json:"photoUrl"`
			Disabled         bool   `json:"disabled"`
			ProviderUserInfo []struct {
				ProviderID  string `json:"providerId"`
				DisplayName string `json:"displayName"`
				PhotoURL    string `json:"photoUrl"`
				Email       string `json:"email"`
			} `json:"providerUserInfo"`
		} `json:"users"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&lookup); err != nil || len(lookup.Users) == 0 {
		return nil, errors.New("failed to decode verified Google account")
	}

	u := lookup.Users[0]
	if u.Disabled {
		return nil, errors.New("this Google account is disabled")
	}

	hasGoogleProvider := false
	displayName := u.DisplayName
	photoURL := u.PhotoURL
	email := u.Email
	for _, p := range u.ProviderUserInfo {
		if p.ProviderID == "google.com" {
			hasGoogleProvider = true
			if displayName == "" {
				displayName = p.DisplayName
			}
			if photoURL == "" {
				photoURL = p.PhotoURL
			}
			if email == "" {
				email = p.Email
			}
		}
	}
	if !hasGoogleProvider {
		return nil, errors.New("sign-in token is not associated with a Google account")
	}
	if email == "" || !u.EmailVerified {
		return nil, errors.New("Google account email is not verified")
	}

	return &googleUserInfo{
		Sub:           u.LocalID,
		Email:         email,
		EmailVerified: u.EmailVerified,
		Name:          displayName,
		Picture:       photoURL,
	}, nil
}

func verifyGoogleAccountToken(accessToken, idToken, firebaseIDToken string) (*googleUserInfo, error) {
	client := &http.Client{Timeout: 10 * time.Second}

	if strings.TrimSpace(firebaseIDToken) != "" {
		return verifyFirebaseGoogleToken(client, firebaseIDToken)
	}

	expectedClientID := getGoogleClientID()
	if expectedClientID == "" {
		return nil, errors.New("Google OAuth client is not configured on the server")
	}

	if strings.TrimSpace(accessToken) != "" {
		tiResp, err := client.Get("https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=" + url.QueryEscape(accessToken))
		if err != nil {
			return nil, errors.New("failed to verify Google access token")
		}
		defer tiResp.Body.Close()
		if tiResp.StatusCode != http.StatusOK {
			return nil, errors.New("invalid or expired Google access token")
		}
		var ti struct {
			Aud string `json:"aud"`
			Azp string `json:"azp"`
		}
		if err := json.NewDecoder(tiResp.Body).Decode(&ti); err != nil {
			return nil, errors.New("failed to parse Google tokeninfo")
		}
		if ti.Aud != expectedClientID && ti.Azp != expectedClientID {
			return nil, errors.New("Google token audience mismatch")
		}

		req, err := http.NewRequest(http.MethodGet, "https://www.googleapis.com/oauth2/v3/userinfo", nil)
		if err != nil {
			return nil, err
		}
		req.Header.Set("Authorization", "Bearer "+accessToken)
		resp, err := client.Do(req)
		if err != nil {
			return nil, errors.New("failed to fetch Google user profile")
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			return nil, errors.New("Google account verification failed")
		}
		var info googleUserInfo
		if err := json.NewDecoder(resp.Body).Decode(&info); err != nil {
			return nil, errors.New("failed to decode Google user profile")
		}
		if info.Email == "" || !isEmailVerified(info.EmailVerified) {
			return nil, errors.New("Google account email is not verified")
		}
		return &info, nil
	}

	if strings.TrimSpace(idToken) != "" {
		resp, err := client.Get("https://oauth2.googleapis.com/tokeninfo?id_token=" + url.QueryEscape(idToken))
		if err != nil {
			return nil, errors.New("failed to verify Google ID token")
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			return nil, errors.New("invalid or expired Google ID token")
		}
		var info googleUserInfo
		if err := json.NewDecoder(resp.Body).Decode(&info); err != nil {
			return nil, errors.New("failed to decode Google ID token")
		}
		if info.Aud != expectedClientID {
			return nil, errors.New("Google ID token audience mismatch")
		}
		if info.Email == "" || !isEmailVerified(info.EmailVerified) {
			return nil, errors.New("Google account email is not verified")
		}
		return &info, nil
	}

	return nil, errors.New("missing Google token")
}

func (h *AuthHandler) GoogleLogin(c *gin.Context) {
	var req GoogleLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := verifyRecaptchaV2(req.RecaptchaToken, c.ClientIP()); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	info, err := verifyGoogleAccountToken(req.AccessToken, req.IDToken, req.FirebaseIDToken)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}

	firstName := info.GivenName
	lastName := info.FamilyName
	if firstName == "" && info.Name != "" {
		parts := strings.Fields(info.Name)
		firstName = parts[0]
		if len(parts) > 1 {
			lastName = strings.Join(parts[1:], " ")
		}
	}

	token, user, err := h.authService.LoginWithGoogle(info.Email, firstName, lastName)
	if err != nil {
		if errors.Is(err, service.ErrGoogleEmailNotRegistered) {
			c.JSON(http.StatusForbidden, gin.H{
				"error": fmt.Sprintf(
					"Hindi nakarehistro ang Google email na '%s' sa AgriTrack AI. Kailangang i-register muna ang email sa system (Settings -> Security & Login) bago mag-Continue with Google.",
					info.Email,
				),
			})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to sign in with Google account", "details": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"token": token,
		"user": gin.H{
			"id":         user.ID,
			"first_name": user.FirstName,
			"last_name":  user.LastName,
			"email":      user.Email,
			"role_id":    user.RoleID,
			"picture":    info.Picture,
		},
	})
}

type ForgotPasswordRequest struct {
	Email          string `json:"email" binding:"required,email"`
	RecaptchaToken string `json:"recaptcha_token"`
}

type ResetPasswordRequest struct {
	Email       string `json:"email" binding:"required,email"`
	Code        string `json:"code" binding:"required"`
	NewPassword string `json:"new_password" binding:"required,min=6"`
}

func (h *AuthHandler) ForgotPassword(c *gin.Context) {
	var req ForgotPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pakilagay ang tamang email address."})
		return
	}

	if err := verifyRecaptchaV2(req.RecaptchaToken, c.ClientIP()); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.authService.RequestPasswordReset(req.Email); err != nil {
		if errors.Is(err, service.ErrUserNotFound) {
			c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
			return
		}
		c.JSON(http.StatusBadGateway, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Naipadala na ang 6-digit verification code sa iyong email! Pakisuri ang iyong Inbox o Spam folder.",
	})
}

func (h *AuthHandler) ResetPassword(c *gin.Context) {
	var req ResetPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Siguraduhing kumpleto ang email, 6-digit code, at bagong password (min. 6 characters)."})
		return
	}

	if err := h.authService.ResetPassword(req.Email, req.Code, req.NewPassword); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Matagumpay na nabago ang iyong password! Maaari ka nang mag-sign in.",
	})
}

type ChangePasswordRequest struct {
	CurrentPassword string `json:"current_password" binding:"required"`
	NewPassword     string `json:"new_password" binding:"required,min=6"`
}

func getAuthenticatedUserID(c *gin.Context) uint {
	val, exists := c.Get("user_id")
	if !exists {
		return 0
	}
	switch v := val.(type) {
	case float64:
		return uint(v)
	case uint:
		return v
	case int:
		return uint(v)
	default:
		return 0
	}
}

func (h *AuthHandler) ListUsers(c *gin.Context) {
	users, err := h.authService.ListUsers()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Hindi ma-load ang listahan ng mga rehistradong account."})
		return
	}
	c.JSON(http.StatusOK, users)
}

func (h *AuthHandler) DeleteUser(c *gin.Context) {
	idNum, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || idNum == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid user ID"})
		return
	}
	requesterID := getAuthenticatedUserID(c)
	if err := h.authService.DeleteUser(uint(idNum), requesterID); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Matagumpay na tinanggal ang account sa system."})
}

func (h *AuthHandler) ChangePassword(c *gin.Context) {
	requesterID := getAuthenticatedUserID(c)
	if requesterID == 0 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}
	var req ChangePasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Pakilagay ang kasalukuyang password at bagong password (min. 6 characters)."})
		return
	}
	if err := h.authService.ChangePassword(requesterID, req.CurrentPassword, req.NewPassword); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Matagumpay na nabago ang iyong account password!"})
}
