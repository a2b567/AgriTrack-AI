package utils

import (
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"net/smtp"
	"net/url"
	"os"
	"strings"
	"time"
)

type SMTPConfig struct {
	Host    string
	Port    string
	User    string
	Pass    string
	From    string
	BaseURL string
}

func GetSMTPConfig() SMTPConfig {
	host := strings.TrimSpace(os.Getenv("SMTP_HOST"))
	if host == "" {
		host = "smtp.gmail.com"
	}

	port := strings.TrimSpace(os.Getenv("SMTP_PORT"))
	if port == "" {
		port = "587"
	}

	user := strings.TrimSpace(os.Getenv("SMTP_USER"))
	pass := strings.TrimSpace(os.Getenv("SMTP_PASS"))
	// Google App Passwords are often copied as "xxxx xxxx xxxx xxxx"; strip spaces for Gmail SMTP
	if strings.Contains(strings.ToLower(host), "gmail.com") && strings.Count(pass, " ") >= 3 {
		pass = strings.ReplaceAll(pass, " ", "")
	}

	from := strings.TrimSpace(os.Getenv("SMTP_FROM"))
	if from == "" && user != "" {
		from = fmt.Sprintf("AgriTrack AI <%s>", user)
	}

	baseURL := strings.TrimRight(strings.TrimSpace(os.Getenv("APP_BASE_URL")), "/")
	if baseURL == "" {
		baseURL = "https://agritrack-ai.vercel.app"
	}

	return SMTPConfig{
		Host:    host,
		Port:    port,
		User:    user,
		Pass:    pass,
		From:    from,
		BaseURL: baseURL,
	}
}

func SendPasswordResetEmail(toEmail, firstName, code string) error {
	cfg := GetSMTPConfig()
	if cfg.User == "" || cfg.Pass == "" {
		return errors.New("SMTP email service is not configured on the server (missing SMTP_USER or SMTP_PASS)")
	}

	recipientName := strings.TrimSpace(firstName)
	if recipientName == "" {
		recipientName = "Farm Operator"
	}

	resetURL := fmt.Sprintf(
		"%s/login?reset_email=%s&reset_code=%s",
		cfg.BaseURL,
		url.QueryEscape(toEmail),
		url.QueryEscape(code),
	)

	subject := "AgriTrack AI - Password Reset Verification Code"
	boundary := "AgriTrackResetBoundary2026"

	plainBody := fmt.Sprintf(
		"Kumusta %s,\n\n"+
			"Nakatanggap kami ng kahilingan na i-reset ang iyong password sa AgriTrack AI.\n\n"+
			"Iyong 6-Digit Verification Code: %s\n"+
			"(Valid sa loob ng 15 minuto)\n\n"+
			"Pwede mo ring buksan ang link na ito para direktang magpalit ng password:\n%s\n\n"+
			"Kung hindi ikaw ang humiling nito, balewalain lamang ang email na ito.\n\n"+
			"— AgriTrack AI Security",
		recipientName, code, resetURL,
	)

	htmlBody := fmt.Sprintf(`<!DOCTYPE html>
<html>
<body style="margin:0;padding:24px;background-color:#0f172a;font-family:Arial,Helvetica,sans-serif;color:#e2e8f0;">
  <div style="max-width:480px;margin:0 auto;background-color:#1e293b;border:1px solid #10b98140;border-radius:16px;padding:28px;">
    <div style="text-align:center;margin-bottom:20px;">
      <div style="display:inline-block;padding:8px 14px;border-radius:999px;background-color:#10b98120;color:#34d399;font-size:12px;font-weight:bold;letter-spacing:1px;">
        AGRITRACK AI SECURITY
      </div>
      <h2 style="margin:12px 0 4px;color:#ffffff;font-size:22px;">Password Reset Code</h2>
      <p style="margin:0;color:#94a3b8;font-size:13px;">Kumusta %s, gamitin ang code sa ibaba upang i-reset ang iyong password.</p>
    </div>
    <div style="background-color:#0f172a;border:1px solid #334155;border-radius:12px;padding:20px;text-align:center;margin:20px 0;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:2px;color:#94a3b8;margin-bottom:8px;">6-Digit Verification Code</div>
      <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#34d399;font-family:monospace;">%s</div>
      <div style="font-size:11px;color:#64748b;margin-top:8px;">Valid sa loob ng 15 minuto</div>
    </div>
    <div style="text-align:center;margin:22px 0;">
      <a href="%s" style="display:inline-block;background-color:#10b981;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 24px;border-radius:10px;">
        Reset Password Now
      </a>
    </div>
    <p style="font-size:12px;color:#64748b;line-height:1.6;margin:18px 0 0;border-top:1px solid #334155;padding-top:14px;">
      Kung hindi ikaw ang humiling ng password reset, ligtas ang iyong account at maaari mong balewalain ang email na ito.
    </p>
  </div>
</body>
</html>`, recipientName, code, resetURL)

	headers := []string{
		fmt.Sprintf("From: %s", cfg.From),
		fmt.Sprintf("To: %s", toEmail),
		fmt.Sprintf("Subject: %s", subject),
		"MIME-Version: 1.0",
		fmt.Sprintf("Content-Type: multipart/alternative; boundary=%q", boundary),
	}

	msg := strings.Join(headers, "\r\n") + "\r\n\r\n" +
		"--" + boundary + "\r\n" +
		"Content-Type: text/plain; charset=\"UTF-8\"\r\n\r\n" +
		plainBody + "\r\n\r\n" +
		"--" + boundary + "\r\n" +
		"Content-Type: text/html; charset=\"UTF-8\"\r\n\r\n" +
		htmlBody + "\r\n\r\n" +
		"--" + boundary + "--\r\n"

	if err := sendViaSMTP(cfg, toEmail, []byte(msg)); err != nil {
		errText := err.Error()
		if strings.Contains(errText, "535") || strings.Contains(errText, "534") || strings.Contains(errText, "BadCredentials") {
			return errors.New("Hindi tinanggap ng Gmail SMTP ang password. Tandaan: Kailangan ng 16-character Google App Password (mula sa Google Account -> Security -> 2-Step Verification -> App passwords) para sa agritrackai@gmail.com.")
		}
		return fmt.Errorf("failed to send reset email: %w", err)
	}

	return nil
}

func sendViaSMTP(cfg SMTPConfig, recipient string, message []byte) error {
	addr := net.JoinHostPort(cfg.Host, cfg.Port)
	dialer := &net.Dialer{Timeout: 12 * time.Second}

	var client *smtp.Client
	if cfg.Port == "465" {
		tlsConn, err := tls.DialWithDialer(dialer, "tcp", addr, &tls.Config{ServerName: cfg.Host})
		if err != nil {
			return err
		}
		defer tlsConn.Close()
		_ = tlsConn.SetDeadline(time.Now().Add(15 * time.Second))
		c, err := smtp.NewClient(tlsConn, cfg.Host)
		if err != nil {
			return err
		}
		client = c
	} else {
		conn, err := dialer.Dial("tcp", addr)
		if err != nil {
			return err
		}
		defer conn.Close()
		_ = conn.SetDeadline(time.Now().Add(15 * time.Second))
		c, err := smtp.NewClient(conn, cfg.Host)
		if err != nil {
			return err
		}
		if ok, _ := c.Extension("STARTTLS"); ok {
			if err := c.StartTLS(&tls.Config{ServerName: cfg.Host}); err != nil {
				_ = c.Close()
				return err
			}
		}
		client = c
	}
	defer client.Close()

	auth := smtp.PlainAuth("", cfg.User, cfg.Pass, cfg.Host)
	if err := client.Auth(auth); err != nil {
		return err
	}
	if err := client.Mail(cfg.User); err != nil {
		return err
	}
	if err := client.Rcpt(recipient); err != nil {
		return err
	}
	w, err := client.Data()
	if err != nil {
		return err
	}
	if _, err := w.Write(message); err != nil {
		_ = w.Close()
		return err
	}
	if err := w.Close(); err != nil {
		return err
	}
	return client.Quit()
}
