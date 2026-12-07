package configs

import (
	"backend/internal/handler"
	"backend/internal/middleware"
	"backend/internal/repository"
	"backend/internal/service"
	"github.com/gin-gonic/gin"
)

func NewRouter(serveStatic bool) *gin.Engine {
	r := gin.Default()

	r.Use(func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", "*")
		c.Writer.Header().Set("Access-Control-Allow-Credentials", "true")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization, accept, origin, Cache-Control, X-Requested-With")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS, GET, PUT, DELETE")

		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}

		c.Next()
	})

	// Root Route
	r.GET("/", func(c *gin.Context) {
		info := GetSystemVersionInfo()
		c.JSON(200, gin.H{
			"message": "Welcome to AgriTrack AI Backend. Access API at /api/v1/health",
			"version": info.Tag,
		})
	})

	r.GET("/api/v1/health", func(c *gin.Context) {
		info := GetSystemVersionInfo()
		c.JSON(200, gin.H{
			"status":       "ok",
			"message":      "AgriTrack AI API is running",
			"version":      info.Version,
			"version_tag":  info.Tag,
			"environment":  info.Environment,
			"build_commit": info.BuildCommit,
		})
	})

	r.GET("/api/v1/version", func(c *gin.Context) {
		c.JSON(200, GetSystemVersionInfo())
	})

	if serveStatic {
		// Serve React frontend static files in production
		r.Static("/assets", "./static/assets")
		r.StaticFile("/favicon.ico", "./static/favicon.ico")
		r.NoRoute(func(c *gin.Context) {
			// If the route is not an API route, serve the React app
			if len(c.Request.URL.Path) < 4 || c.Request.URL.Path[:4] != "/api" {
				c.File("./static/index.html")
			} else {
				c.JSON(404, gin.H{"error": "Not found"})
			}
		})
	} else {
		r.NoRoute(func(c *gin.Context) {
			c.JSON(404, gin.H{"error": "Not found"})
		})
	}

	// Setup Repositories
	userRepo := repository.NewUserRepository(DB)
	livestockRepo := repository.NewLivestockRepository(DB)
	vaccinationRepo := repository.NewVaccinationRepository(DB)
	breedingRepo := repository.NewBreedingRepository(DB)
	feedRepo := repository.NewFeedRepository(DB)
	analyticsRepo := repository.NewAnalyticsRepository(DB)
	financeRepo := repository.NewFinanceRepository(DB)
	weightRepo := repository.NewWeightRepository(DB)
	notificationRepo := repository.NewNotificationRepository(DB)
	activityRepo := repository.NewActivityRepository(DB)
	medicineRepo := repository.NewMedicineRepository(DB)

	// Setup Services
	authService := service.NewAuthService(userRepo)
	livestockService := service.NewLivestockService(livestockRepo)
	vaccinationService := service.NewVaccinationService(vaccinationRepo, financeRepo, medicineRepo)
	breedingService := service.NewBreedingService(breedingRepo)
	feedService := service.NewFeedService(feedRepo, financeRepo)
	analyticsService := service.NewAnalyticsService(analyticsRepo)
	financeService := service.NewFinanceService(financeRepo)
	weightService := service.NewWeightService(weightRepo)
	notificationService := service.NewNotificationService(notificationRepo)
	activityService := service.NewActivityService(activityRepo)
	medicineService := service.NewMedicineService(medicineRepo)

	// Setup Handlers
	authHandler := handler.NewAuthHandler(authService)
	livestockHandler := handler.NewLivestockHandler(livestockService)
	vaccinationHandler := handler.NewVaccinationHandler(vaccinationService)
	breedingHandler := handler.NewBreedingHandler(breedingService)
	feedHandler := handler.NewFeedHandler(feedService)
	analyticsHandler := handler.NewAnalyticsHandler(analyticsService)
	financeHandler := handler.NewFinanceHandler(financeService)
	weightHandler := handler.NewWeightHandler(weightService)
	notificationHandler := handler.NewNotificationHandler(notificationService)
	activityHandler := handler.NewActivityHandler(activityService)
	medicineHandler := handler.NewMedicineHandler(medicineService)
	aiHandler := handler.NewAIHandler(analyticsService, livestockService)

	// Routes
	v1 := r.Group("/api/v1")
	{
		v1.POST("/ai/chat", middleware.JWTAuth(), aiHandler.Chat)

		authRoutes := v1.Group("/auth")
		{
			authRoutes.GET("/config", authHandler.GetAuthConfig)
			authRoutes.POST("/login", authHandler.Login)
			authRoutes.POST("/google", authHandler.GoogleLogin)
			authRoutes.POST("/forgot-password", authHandler.ForgotPassword)
			authRoutes.POST("/reset-password", authHandler.ResetPassword)

			// Protected account management routes (only authenticated system users can register/manage accounts)
			authRoutes.POST("/register", middleware.JWTAuth(), authHandler.Register)
			authRoutes.GET("/users", middleware.JWTAuth(), authHandler.ListUsers)
			authRoutes.DELETE("/users/:id", middleware.JWTAuth(), authHandler.DeleteUser)
			authRoutes.PUT("/change-password", middleware.JWTAuth(), authHandler.ChangePassword)
		}

		// Analytics Routes
		analyticsRoutes := v1.Group("/analytics")
		{
			analyticsRoutes.GET("/dashboard", analyticsHandler.GetDashboard)
		}

		// Livestock Routes
		livestockRoutes := v1.Group("/livestock")
		{
			livestockRoutes.POST("/", livestockHandler.Create)
			livestockRoutes.GET("/", livestockHandler.GetAll)
			livestockRoutes.GET("/:id", livestockHandler.GetByID)
			livestockRoutes.GET("/rfid/:rfid", livestockHandler.GetByRFID)
			livestockRoutes.PUT("/:id", livestockHandler.Update)
			livestockRoutes.DELETE("/:id", livestockHandler.Delete)

			// Weight Monitoring routes
			livestockRoutes.POST("/:id/weight", weightHandler.Create)
			livestockRoutes.GET("/:id/weight", weightHandler.GetByAnimalID)
		}

		// Vaccination Routes
		vaccinationRoutes := v1.Group("/vaccinations")
		{
			vaccinationRoutes.POST("/", vaccinationHandler.Create)
			vaccinationRoutes.GET("/", vaccinationHandler.GetAll)
			vaccinationRoutes.GET("/animal/:id", vaccinationHandler.GetByAnimalID)
			vaccinationRoutes.PUT("/:id", vaccinationHandler.Update)
			vaccinationRoutes.DELETE("/:id", vaccinationHandler.Delete)
		}

		// Breeding Routes
		breedingRoutes := v1.Group("/breeding")
		{
			breedingRoutes.POST("/", breedingHandler.Create)
			breedingRoutes.GET("/", breedingHandler.GetAll)
			breedingRoutes.PUT("/:id", breedingHandler.Update)
			breedingRoutes.DELETE("/:id", breedingHandler.Delete)
		}

		// Feed Routes
		feedGroup := v1.Group("/feed")
		{
			feedGroup.POST("/", feedHandler.Create)
			feedGroup.GET("/", feedHandler.GetAll)
		}

		financeGroup := v1.Group("/finance")
		{
			financeGroup.POST("/", financeHandler.Create)
			financeGroup.GET("/", financeHandler.GetAll)
			financeGroup.PUT("/:id", financeHandler.Update)
			financeGroup.DELETE("/:id", financeHandler.Delete)
		}

		notificationGroup := v1.Group("/notifications")
		{
			notificationGroup.GET("/", notificationHandler.GetUnread)
			notificationGroup.PUT("/:id/read", notificationHandler.MarkAsRead)
			notificationGroup.PUT("/read-all", notificationHandler.MarkAllAsRead)
		}

		activityGroup := v1.Group("/activities")
		{
			activityGroup.POST("/", activityHandler.Create)
			activityGroup.GET("/", activityHandler.GetAll)
			activityGroup.GET("/livestock/:id", activityHandler.GetByAnimalID)
		}

		medicineGroup := v1.Group("/medicines")
		{
			medicineGroup.POST("/", medicineHandler.Create)
			medicineGroup.GET("/", medicineHandler.GetAll)
			medicineGroup.GET("/:id", medicineHandler.GetByID)
			medicineGroup.PUT("/:id", medicineHandler.Update)
			medicineGroup.DELETE("/:id", medicineHandler.Delete)
			medicineGroup.POST("/:id/adjust", medicineHandler.AdjustStock)
		}
	}

	return r
}

