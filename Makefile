PID_FILE ?= data/its-mytabs.pid
LOG_FILE ?= data/its-mytabs.log
PORT ?= 47777
START_TIMEOUT ?= 30
STOP_TIMEOUT ?= 30
HEALTH_TIMEOUT ?= 2

.PHONY: start stop

start:
	@set -eu; \
	mkdir -p "$(dir $(PID_FILE))"; \
	if [ -f "$(PID_FILE)" ]; then \
		pid=$$(cat "$(PID_FILE)"); \
		if kill -0 "$$pid" 2>/dev/null; then \
			echo "It's MyTabs is already running (PID $$pid)."; \
			exit 0; \
		fi; \
		rm -f "$(PID_FILE)"; \
	fi; \
	if curl --max-time "$(HEALTH_TIMEOUT)" -fsS "http://localhost:$(PORT)/api/is-finish-setup" >/dev/null 2>&1; then \
		echo "Port $(PORT) is already serving an application not started by this Makefile." >&2; \
		exit 1; \
	fi; \
	: > "$(LOG_FILE)"; \
	MYTABS_PORT="$(PORT)" MYTABS_LAUNCH_BROWSER=false \
		deno run --allow-all backend/main.ts > "$(LOG_FILE)" 2>&1 & \
	pid=$$!; \
	echo "$$pid" > "$(PID_FILE)"; \
	i=0; \
	while [ "$$i" -lt "$(START_TIMEOUT)" ]; do \
		if ! kill -0 "$$pid" 2>/dev/null; then \
			echo "It's MyTabs failed to start. See $(LOG_FILE):" >&2; \
			cat "$(LOG_FILE)" >&2; \
			rm -f "$(PID_FILE)"; \
			exit 1; \
		fi; \
		if curl --max-time "$(HEALTH_TIMEOUT)" -fsS "http://localhost:$(PORT)/api/is-finish-setup" >/dev/null 2>&1; then \
			echo "It's MyTabs started at http://localhost:$(PORT) (PID $$pid)."; \
			exit 0; \
		fi; \
		i=$$((i + 1)); \
		sleep 1; \
	done; \
	echo "It's MyTabs did not become ready within $(START_TIMEOUT) seconds." >&2; \
	kill "$$pid" 2>/dev/null || true; \
	rm -f "$(PID_FILE)"; \
	exit 1

stop:
	@set -eu; \
	if [ ! -f "$(PID_FILE)" ]; then \
		echo "It's MyTabs is already stopped."; \
		exit 0; \
	fi; \
	pid=$$(cat "$(PID_FILE)"); \
	if ! kill -0 "$$pid" 2>/dev/null; then \
		rm -f "$(PID_FILE)"; \
		echo "Removed stale PID file; It's MyTabs is already stopped."; \
		exit 0; \
	fi; \
	command=$$(ps -p "$$pid" -o command= 2>/dev/null || true); \
	case "$$command" in \
		*backend/main.ts*) ;; \
		*) echo "Refusing to stop PID $$pid because it is not It's MyTabs: $$command" >&2; exit 1 ;; \
	esac; \
	kill "$$pid"; \
	i=0; \
	while kill -0 "$$pid" 2>/dev/null && [ "$$i" -lt "$(STOP_TIMEOUT)" ]; do \
		i=$$((i + 1)); \
		sleep 1; \
	done; \
	if kill -0 "$$pid" 2>/dev/null; then \
		echo "It's MyTabs did not stop within $(STOP_TIMEOUT) seconds." >&2; \
		exit 1; \
	fi; \
	rm -f "$(PID_FILE)"; \
	echo "It's MyTabs stopped."
