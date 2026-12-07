package handler

import (
	"backend/internal/domain"
	"backend/internal/service"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

type VaccinationHandler struct {
	service *service.VaccinationService
}

func NewVaccinationHandler(service *service.VaccinationService) *VaccinationHandler {
	return &VaccinationHandler{service: service}
}

func (h *VaccinationHandler) Create(c *gin.Context) {
	var v domain.Vaccination
	if err := c.ShouldBindJSON(&v); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := h.service.CreateVaccination(&v); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create vaccination", "details": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, v)
}

func (h *VaccinationHandler) GetAll(c *gin.Context) {
	if animalIDStr := c.Query("animal_id"); animalIDStr != "" {
		id, err := strconv.ParseUint(animalIDStr, 10, 32)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid animal_id"})
			return
		}
		records, err := h.service.GetVaccinationsByAnimalID(uint(id))
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch animal vaccinations"})
			return
		}
		c.JSON(http.StatusOK, records)
		return
	}

	vaccinations, err := h.service.GetAllVaccinations()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch vaccinations"})
		return
	}
	c.JSON(http.StatusOK, vaccinations)
}

func (h *VaccinationHandler) GetByAnimalID(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid animal ID"})
		return
	}

	records, err := h.service.GetVaccinationsByAnimalID(uint(id))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch animal vaccinations"})
		return
	}
	c.JSON(http.StatusOK, records)
}

func (h *VaccinationHandler) Update(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid vaccination ID"})
		return
	}

	var input domain.Vaccination
	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	updated, err := h.service.UpdateVaccination(uint(id), &input)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update vaccination record", "details": err.Error()})
		return
	}

	c.JSON(http.StatusOK, updated)
}

func (h *VaccinationHandler) Delete(c *gin.Context) {
	idStr := c.Param("id")
	id, err := strconv.ParseUint(idStr, 10, 32)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid vaccination ID"})
		return
	}

	if err := h.service.DeleteVaccination(uint(id)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete vaccination", "details": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Vaccination record deleted successfully"})
}
