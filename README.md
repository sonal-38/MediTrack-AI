# MedAware – AI-Powered Medication Monitoring

MedAware is an AI-powered medication management platform designed to improve medication adherence, simplify medicine scheduling, and assist users in identifying potential medication-related side effects.

## Problem Statement

Patients taking multiple medications often face challenges such as:

- Forgetting to take medicines on time.
- Manually managing complex medication schedules.
- Difficulty understanding potential medication side effects.
- Lack of organized medication history for medical consultations.

MedAware aims to address these challenges through AI-assisted medication management and automated communication.

## Key Features

- **AI-Powered OCR:** Extracts medicine information from uploaded prescriptions or medical bills using Groq-powered vision capabilities.
- **Medication Scheduling:** Allows users to configure medication timings and recurring schedules.
- **WhatsApp Reminders:** Sends automated medication reminders through Twilio.
- **Two-Way Communication:** Allows users to confirm medication intake through WhatsApp responses.
- **Medication Tracking:** Maintains records of taken and missed medications.
- **AI Side-Effect Assistant:** Analyzes user-reported symptoms and identifies potential medication-related side effects.
- **Centralized Data Management:** Stores medication schedules, intake records and user information using Supabase.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Tailwind CSS |
| Backend | Flask |
| AI Integration | Groq API |
| Database | Supabase, PostgreSQL |
| Messaging | Twilio WhatsApp API |
| Task Scheduling | APScheduler |
| Communication | REST APIs, Webhooks |
| Development Tools | Git, GitHub, ngrok |

## System Architecture

```mermaid
flowchart TD
    A[User] --> B[React Frontend]
    B --> C[Flask Backend]
    C --> D[Groq AI]
    C --> E[Supabase Database]
    C --> F[APScheduler]
    F --> G[Twilio WhatsApp API]
    G --> H[WhatsApp Reminder]
    H --> I[User Response]
    I --> J[Webhook]
    J --> C
```

## Application Workflow

### 1. Medicine Extraction

- The user uploads a prescription or medical bill.
- The AI extracts available medication information.
- The user reviews and confirms the extracted details.
- Medication information is stored in the database.

### 2. Medication Scheduling

- The user selects medication frequency and timings.
- The backend stores the configured schedule.
- APScheduler triggers reminder tasks at scheduled times.
- Twilio delivers reminders through WhatsApp.

### 3. Medication Intake Tracking

- The user receives a WhatsApp reminder.
- The user confirms whether the medicine has been taken.
- A webhook processes the incoming response.
- The database is updated with the medication intake status.

### 4. Side-Effect Monitoring

- The user reports symptoms through the AI assistant.
- The system evaluates symptoms against available medication information.
- Potential medication-related side effects are highlighted.
- Users are encouraged to seek professional medical advice when appropriate.

## Technical Highlights

- Integrated AI-based information extraction with structured database storage.
- Implemented event-driven communication using WhatsApp webhooks.
- Combined scheduled background tasks with automated messaging.
- Designed a centralized medication management workflow.
- Integrated AI capabilities with conventional backend services rather than relying solely on a chatbot.

## Product Value

MedAware combines medication scheduling, conversational AI and automated reminders within a single platform.

Unlike a basic reminder application, it is designed to support interactive medication tracking through WhatsApp and assist users in recognizing potential medication-related concerns.

## Future Enhancements

- Automated medication history reports for doctors.
- Caregiver notifications for missed medications.
- Multilingual WhatsApp communication.
- Integration with verified pharmaceutical databases.
- Personalized medication adherence analytics.
- Drug interaction screening.

## Limitations and Disclaimer

MedAware is an educational and assistive healthcare project. It does not provide medical diagnoses, prescribe medications or replace professional medical advice.

AI-generated information may be inaccurate and should be verified by qualified healthcare professionals. Users should not discontinue or modify prescribed medication based solely on the application's recommendations.

## Author

**Sonal Patil**

Computer Engineering Student