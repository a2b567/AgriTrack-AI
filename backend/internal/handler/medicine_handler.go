package handler

import (
	"backend/internal/domain"
	"backend/internal/service"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type MedicineHandler struct {
	service *service.MedicineService
}

func NewMedicineHandler(service *service.MedicineService) *MedicineHandler {
	return &MedicineHandler{service: service}
}

func (h *MedicineHandler) Create(c *gin.Context) {
	var m domain.MedicineStock
	if err := c.ShouldBindJSON(&m); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload", "details": err.Error()})
		return
	}

	if err := h.service.Create(&m); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Failed to create medicine stock", "details": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, m)
}

func (h *MedicineHandler) GetAll(c *gin.Context) {
	category := c.Query("category")
	var records []domain.MedicineStock
	var err error

	if category != "" && category != "ALL" {
		records, err = h.service.GetByCategory(category)
	} else {
		records, err = h.service.GetAll()
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch medicine stocks", "details": err.Error()})
		return
	}

	c.JSON(http.StatusOK, records)
}

func (h *MedicineHandler) GetByID(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid medicine ID"})
		return
	}

	m, err := h.service.GetByID(uint(id))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Medicine stock not found"})
		return
	}

	c.JSON(http.StatusOK, m)
}

func (h *MedicineHandler) Update(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid medicine ID"})
		return
	}

	var m domain.MedicineStock
	if err := c.ShouldBindJSON(&m); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request payload", "details": err.Error()})
		return
	}

	m.ID = uint(id)
	if err := h.service.Update(&m); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update medicine stock", "details": err.Error()})
		return
	}

	c.JSON(http.StatusOK, m)
}

func (h *MedicineHandler) Delete(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid medicine ID"})
		return
	}

	if err := h.service.Delete(uint(id)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete medicine stock", "details": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Medicine stock deleted successfully"})
}

type AdjustStockRequest struct {
	Delta float64 `json:"delta"`
}

func (h *MedicineHandler) AdjustStock(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid medicine ID"})
		return
	}

	var req AdjustStockRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid adjustment payload", "details": err.Error()})
		return
	}

	updated, err := h.service.AdjustStock(uint(id), req.Delta)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to adjust stock", "details": err.Error()})
		return
	}

	c.JSON(http.StatusOK, updated)
}
