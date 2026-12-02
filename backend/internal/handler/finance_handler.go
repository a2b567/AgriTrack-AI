package handler

import (
	"backend/internal/domain"
	"backend/internal/service"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type FinanceHandler struct {
	service *service.FinanceService
}

func NewFinanceHandler(service *service.FinanceService) *FinanceHandler {
	return &FinanceHandler{service: service}
}

func (h *FinanceHandler) Create(c *gin.Context) {
	var f domain.Finance
	if err := c.ShouldBindJSON(&f); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.CreateRecord(&f); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create finance record"})
		return
	}

	c.JSON(http.StatusCreated, f)
}

func (h *FinanceHandler) GetAll(c *gin.Context) {
	records, err := h.service.GetAllRecords()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch finance records"})
		return
	}
	c.JSON(http.StatusOK, records)
}

func (h *FinanceHandler) Update(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid finance record ID"})
		return
	}

	var input domain.Finance
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updated, err := h.service.UpdateRecord(uint(id), &input)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update finance record"})
		return
	}
	c.JSON(http.StatusOK, updated)
}

func (h *FinanceHandler) Delete(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid finance record ID"})
		return
	}

	if err := h.service.DeleteRecord(uint(id)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete finance record"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Finance record deleted successfully"})
}
