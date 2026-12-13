# MedAware – AI-Powered Medication Monitoring

MedAware is an AI-powered healthcare assistance platform designed to improve medication adherence, automate medication reminders, monitor symptoms, identify potential medication-related side effects and generate comprehensive reports for medical consultations.

## Problem Statement

Patients taking multiple medications often face challenges such as:

- Forgetting to take medications on time.
- Managing complex medication schedules manually.
- Difficulty identifying potential medication-related side effects.
- Maintaining daily symptom and medication intake records.
- Providing accurate medication history during medical consultations.

MedAware addresses these challenges by combining artificial intelligence, automated communication and centralized healthcare data management.

## Key Features

- **AI-Powered OCR:** Extracts medication information from uploaded prescriptions or medical bills using Groq-powered vision capabilities.
- **Manual Medication Entry:** Allows users to manually enter or modify medication details.
- **Medication Scheduling:** Enables users to configure medication frequency, timings and recurring schedules.
- **Automated WhatsApp Reminders:** Sends scheduled medication reminders using Twilio.
- **Two-Way WhatsApp Communication:** Allows users to confirm medication intake directly through WhatsApp responses.
- **Medication Adherence Tracking:** Maintains records of taken and missed medications.
- **Symptom Tracking:** Records user-reported symptoms and maintains symptom history.
- **AI Side-Effect Assistant:** Analyzes reported symptoms against current medications to identify potential side effects.
- **Risk Assessment:** Highlights potential medication-related concerns.
- **Doctor Report Generation:** Generates consolidated reports containing medication history, adherence records and reported symptoms.
- **Centralized Data Management:** Stores and manages healthcare information using Supabase.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js, Tailwind CSS |
| Backend | Flask |
| AI Integration | Groq API |
| Database | Supabase, PostgreSQL |
| Messaging | Twilio WhatsApp API |
| Task Scheduling | APScheduler |
| API Communication | REST APIs |
| Event-Driven Communication | Webhooks |
| Local Webhook Testing | ngrok |
| Version Control | Git, GitHub |

## System Architecture

```mermaid
flowchart TD
    A[User] --> B[React Frontend]
    B --> C[Flask Backend]

    C --> D[AI OCR and Medicine Extraction]
    C --> E[Medication Scheduling]
    C --> F[Symptom Tracking]
    C --> G[Doctor Report Generation]

    D --> H[Groq API]
    D --> I[(Supabase Database)]

    E --> I
    E --> J[APScheduler]
    J --> K[Twilio WhatsApp API]
    K --> L[WhatsApp Reminder]
    L --> M[User Response]
    M --> N[Webhook]
    N --> C
    C --> I

    F --> O[AI Side-Effect Analysis]
    I --> O
    O --> H
    O --> P[Potential Side-Effect Alert]
    F --> I
    O --> I

    I --> G
    G --> Q[Medication and Symptom Report]
    Q --> R[User / Doctor]
```

## Application Workflow

### 1. AI-Powered Medicine Extraction

- The user uploads a prescription or medical bill.
- The Groq vision model extracts available medication information.
- Extracted information is presented to the user for verification.
- The user can modify incorrect or incomplete information.
- Confirmed medication details are stored in Supabase.

### 2. Medication Scheduling

- The user selects medication frequency, dosage information and timings.
- The configured medication schedule is stored in the database.
- APScheduler manages scheduled reminder tasks.
- Twilio sends WhatsApp reminders at the configured times.

### 3. Medication Intake Tracking

- The user receives a medication reminder through WhatsApp.
- The user responds to confirm whether the medication has been taken.
- The incoming response is received through a webhook.
- The Flask backend processes the response.
- Medication intake status and timestamps are updated in Supabase.
- Users can review their medication adherence history.

### 4. Symptom Tracking

- The user reports experienced symptoms through the application.
- The system records reported symptoms along with relevant timestamps.
- Current medication information is retrieved from the database.
- Symptom records are maintained for monitoring and future medical consultations.

### 5. AI-Powered Side-Effect Analysis

- The user describes symptoms through the AI assistant.
- The system retrieves relevant medication information.
- The AI analyzes reported symptoms against potential medication side effects.
- Potential medication-related concerns are highlighted.
- The system provides appropriate guidance to seek professional medical advice.
- Analysis results are maintained for future reference.

### 6. Doctor Report Generation

- The system retrieves medication history, intake records and symptom logs from Supabase.
- Medication adherence and missed doses are summarized.
- Reported symptoms and potential medication-related concerns are consolidated.
- A structured healthcare report is generated.
- Users can share the report with their healthcare professionals during medical consultations.

## Technical Highlights

- Integrated AI-powered vision capabilities for medication information extraction.
- Combined artificial intelligence with structured healthcare data management.
- Implemented automated background task scheduling using APScheduler.
- Integrated two-way WhatsApp communication using Twilio and webhooks.
- Designed a centralized medication and symptom tracking system.
- Connected AI-assisted symptom analysis with existing medication records.
- Implemented structured report generation for medical consultations.
- Integrated multiple backend services into a unified healthcare assistance workflow.

## Product Value

Unlike traditional medication reminder applications, MedAware combines medication management, conversational AI, automated reminders, symptom monitoring and healthcare report generation within a single platform.

Its WhatsApp-based communication approach allows users to confirm medication intake without repeatedly opening the application.

The platform aims to bridge the gap between daily medication management and medical consultations by maintaining structured medication and symptom records.

## Target Users

- Patients managing multiple medications.
- Individuals following long-term medication schedules.
- Elderly individuals requiring medication reminders.
- Caregivers assisting with medication management.
- Healthcare professionals reviewing patient-provided medication and symptom histories.

## Future Enhancements

- Caregiver notifications for missed medications.
- Multilingual WhatsApp communication.
- Integration with verified pharmaceutical databases.
- Drug interaction screening.
- Personalized medication adherence analytics.
- Integration with electronic health record systems.
- Voice-based symptom reporting.
- Advanced medication adherence dashboards.

## Security and Privacy

- Sensitive credentials are managed through environment variables.
- API keys and database credentials should never be committed to version control.
- Healthcare information should be protected through appropriate authentication and access controls.
- Public demonstrations should use synthetic or anonymized healthcare data.

## Limitations and Disclaimer

MedAware is an educational and assistive healthcare project.

The application does not provide medical diagnoses, prescribe medications or replace professional medical advice.

AI-generated side-effect analysis may be inaccurate and does not establish a causal relationship between medication and symptoms. Users should consult qualified healthcare professionals before making any changes to prescribed medications.

## Author

**Sonal Patil**

B.Tech. Computer Engineering