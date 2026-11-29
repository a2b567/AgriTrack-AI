package handler

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	"backend/internal/service"
	"github.com/gin-gonic/gin"
)

type AIHandler struct {
	analyticsService *service.AnalyticsService
	livestockService service.LivestockService
	httpClient       *http.Client
}

type chatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type groqChatRequest struct {
	Model       string        `json:"model"`
	Messages    []chatMessage `json:"messages"`
	Temperature float64       `json:"temperature,omitempty"`
	MaxTokens   int           `json:"max_tokens,omitempty"`
}

type groqChatResponse struct {
	Choices []struct {
		Message chatMessage `json:"message"`
	} `json:"choices"`
	Error *struct {
		Message string `json:"message"`
		Type    string `json:"type"`
	} `json:"error,omitempty"`
}

func NewAIHandler(analyticsService *service.AnalyticsService, livestockService service.LivestockService) *AIHandler {
	return &AIHandler{
		analyticsService: analyticsService,
		livestockService: livestockService,
		httpClient: &http.Client{
			Timeout: 30 * time.Second,
		},
	}
}

func (h *AIHandler) buildSystemPrompt() string {
	var b strings.Builder
	b.WriteString("You are the AgriTrack AI Assistant for a livestock farm management platform. ")
	b.WriteString("Help farmers with questions about their livestock inventory, animal health, vaccinations, breeding, feed costs, and finances. ")
	b.WriteString("Be concise, practical, and friendly. Reply in the same language the user uses (English, Filipino/Tagalog, or Taglish). ")
	b.WriteString("Use only the farm records below when stating facts about the user's farm; do not invent farm data.\n\n")

	if h.analyticsService != nil {
		if stats, err := h.analyticsService.GetDashboardStats(); err == nil && stats != nil {
			b.WriteString("Current Farm Summary:\n")
			b.WriteString(fmt.Sprintf("- Total Livestock: %d\n", stats.TotalLivestock))
			b.WriteString(fmt.Sprintf("- Total Health/Vaccination Records: %d\n", stats.TotalVaccinations))
			b.WriteString(fmt.Sprintf("- Active Pregnancies: %d\n", stats.ActivePregnancies))
			b.WriteString(fmt.Sprintf("- Total Feed Cost: PHP %.2f\n", stats.TotalFeedCost))
			b.WriteString(fmt.Sprintf("- Total Expenses: PHP %.2f\n", stats.TotalExpenses))

			if len(stats.SpeciesData) > 0 {
				var speciesParts []string
				for _, s := range stats.SpeciesData {
					speciesParts = append(speciesParts, fmt.Sprintf("%s: %d", s.Species, s.Count))
				}
				b.WriteString("- Species Breakdown: ")
				b.WriteString(strings.Join(speciesParts, ", "))
				b.WriteString("\n")
			}

			if len(stats.HealthStatusData) > 0 {
				var healthParts []string
				for _, hs := range stats.HealthStatusData {
					healthParts = append(healthParts, fmt.Sprintf("%s: %d", hs.Status, hs.Count))
				}
				b.WriteString("- Health Breakdown: ")
				b.WriteString(strings.Join(healthParts, ", "))
				b.WriteString("\n")
			}
		}
	}

	if h.livestockService != nil {
		if animals, err := h.livestockService.GetAllLivestock(); err == nil && len(animals) > 0 {
			b.WriteString("\nLivestock Inventory (up to 25 records):\n")
			limit := len(animals)
			if limit > 25 {
				limit = 25
			}
			for i := 0; i < limit; i++ {
				a := animals[i]
				name := a.AnimalName
				if name == "" {
					name = "Unnamed"
				}
				b.WriteString(fmt.Sprintf("- %s (%s): Species=%s, Breed=%s, Health=%s, Weight=%.2fkg\n",
					a.AnimalCode, name, a.Species, a.Breed, a.HealthStatus, a.Weight))
			}
		}
	}

	return b.String()
}

func (h *AIHandler) Chat(c *gin.Context) {
	apiKey := strings.TrimSpace(os.Getenv("GROQ_API_KEY"))
	if apiKey == "" || apiKey == "ilagay_dito_ang_bagong_key" {
		c.JSON(http.StatusServiceUnavailable, gin.H{
			"error": "GROQ_API_KEY is not configured",
		})
		return
	}

	var req struct {
		Message  string        `json:"message"`
		Messages []chatMessage `json:"messages"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload"})
		return
	}

	var conversation []chatMessage
	for _, msg := range req.Messages {
		content := strings.TrimSpace(msg.Content)
		if content == "" {
			continue
		}
		role := strings.ToLower(strings.TrimSpace(msg.Role))
		if role != "assistant" {
			role = "user"
		}
		conversation = append(conversation, chatMessage{
			Role:    role,
			Content: content,
		})
	}

	if len(conversation) == 0 && strings.TrimSpace(req.Message) != "" {
		conversation = append(conversation, chatMessage{
			Role:    "user",
			Content: strings.TrimSpace(req.Message),
		})
	}

	if len(conversation) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Message is required"})
		return
	}

	if len(conversation) > 10 {
		conversation = conversation[len(conversation)-10:]
	}

	model := strings.TrimSpace(os.Getenv("GROQ_MODEL"))
	if model == "" {
		model = "openai/gpt-oss-120b"
	}

	groqMessages := make([]chatMessage, 0, len(conversation)+1)
	groqMessages = append(groqMessages, chatMessage{
		Role:    "system",
		Content: h.buildSystemPrompt(),
	})
	groqMessages = append(groqMessages, conversation...)

	payload := groqChatRequest{
		Model:       model,
		Messages:    groqMessages,
		Temperature: 0.4,
		MaxTokens:   2048,
	}

	bodyBytes, err := json.Marshal(payload)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to prepare AI request"})
		return
	}

	httpReq, err := http.NewRequestWithContext(c.Request.Context(), http.MethodPost, "https://api.groq.com/openai/v1/chat/completions", bytes.NewReader(bodyBytes))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to build AI request"})
		return
	}
	httpReq.Header.Set("Authorization", "Bearer "+apiKey)
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := h.httpClient.Do(httpReq)
	if err != nil {
		log.Printf("Groq API request error: %v", err)
		c.JSON(http.StatusBadGateway, gin.H{"error": "Failed to reach Groq API"})
		return
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(resp.Body)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Failed to read Groq API response"})
		return
	}

	var groqResp groqChatResponse
	if err := json.Unmarshal(respBytes, &groqResp); err != nil {
		log.Printf("Groq API JSON parse error (status %d): %v | body: %s", resp.StatusCode, err, string(respBytes))
		c.JSON(http.StatusBadGateway, gin.H{"error": "Invalid response from Groq API"})
		return
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		errMsg := fmt.Sprintf("Groq API returned status %d", resp.StatusCode)
		if groqResp.Error != nil && groqResp.Error.Message != "" {
			errMsg = groqResp.Error.Message
		}
		log.Printf("Groq API error (%d): %s", resp.StatusCode, errMsg)
		c.JSON(http.StatusBadGateway, gin.H{"error": errMsg})
		return
	}

	if len(groqResp.Choices) == 0 || strings.TrimSpace(groqResp.Choices[0].Message.Content) == "" {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Groq API returned an empty response"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status": "ok",
		"reply":  strings.TrimSpace(groqResp.Choices[0].Message.Content),
	})
}
