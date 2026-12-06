package configs

import (
	"os"
	"strings"
)

const (
	AppName        = "AgriTrack AI"
	AppVersion     = "2.6.0"
	APIVersion     = "v1"
	AppReleaseDate = "2026-12-06"
	AppDeveloper   = "Rey Tristan Salvador"
)

type SystemVersionInfo struct {
	Name        string `json:"name"`
	Version     string `json:"version"`
	Tag         string `json:"tag"`
	APIVersion  string `json:"api_version"`
	ReleaseDate string `json:"release_date"`
	Environment string `json:"environment"`
	BuildCommit string `json:"build_commit"`
	Developer   string `json:"developer"`
}

func GetSystemVersionInfo() SystemVersionInfo {
	env := strings.TrimSpace(os.Getenv("VERCEL_ENV"))
	if env == "" {
		if strings.TrimSpace(os.Getenv("VERCEL")) != "" {
			env = "production"
		} else {
			env = "development"
		}
	}

	commit := strings.TrimSpace(os.Getenv("VERCEL_GIT_COMMIT_SHA"))
	if len(commit) > 7 {
		commit = commit[:7]
	}
	if commit == "" {
		commit = "local"
	}

	return SystemVersionInfo{
		Name:        AppName,
		Version:     AppVersion,
		Tag:         "v" + AppVersion,
		APIVersion:  APIVersion,
		ReleaseDate: AppReleaseDate,
		Environment: env,
		BuildCommit: commit,
		Developer:   AppDeveloper,
	}
}
