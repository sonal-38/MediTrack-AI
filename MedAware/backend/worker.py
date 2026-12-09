"""Dedicated background worker entry point for APScheduler medication jobs.

Run separately from the Flask/Gunicorn web server:
    python worker.py
"""

import logging
import os

from app import create_app
from app.jobs.medication_jobs import (
    create_medication_scheduler,
    run_reminder_dispatch_job,
    run_rolling_generation_job,
    run_status_reconciliation_job,
)

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("medaware.worker")


def main() -> None:
    """Initialize Flask app context and start the standalone APScheduler worker."""
    app = create_app()
    logger.info("Starting MedGuardian AI medication background worker...")
    run_status_reconciliation_job(app)
    run_rolling_generation_job(app)
    run_reminder_dispatch_job(app)
    scheduler = create_medication_scheduler(app, blocking=True)
    try:
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        logger.info("Medication background worker stopped cleanly.")


if __name__ == "__main__":
    main()
