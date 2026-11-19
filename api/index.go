package handler

import (
	"encoding/json"
	"net/http"
	"sync"

	"backend/configs"
	"github.com/gin-gonic/gin"
)

var (
	routerMu sync.Mutex
	router   *gin.Engine
)

func getRouter() (*gin.Engine, error) {
	if router != nil {
		return router, nil
	}
	routerMu.Lock()
	defer routerMu.Unlock()
	if router != nil {
		return router, nil
	}

	if err := configs.EnsureDatabase(); err != nil {
		return nil, err
	}

	gin.SetMode(gin.ReleaseMode)
	router = configs.NewRouter(false)
	return router, nil
}

func Handler(w http.ResponseWriter, r *http.Request) {
	engine, err := getRouter()
	if err != nil {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusServiceUnavailable)
		_ = json.NewEncoder(w).Encode(map[string]string{
			"error":   "Database initialization failed",
			"details": err.Error(),
		})
		return
	}
	engine.ServeHTTP(w, r)
}

